import {pollWave} from "./hammer-async-wave";
import {stageRecording} from "../../../packages/tongs/src/server/hammer-stream";
import {readAudioEnvelope,waveLayout,waveLimit} from "./hammer-wave-file";
import { createHash } from "node:crypto";
import { loadCanonicalWorkpieceFile, normalizeStudioRackRenderRequest, registerHammerOutput, type HammerRenderRequestContext } from "../scripts/hammer-studio-rack-render";
import { validateHammerExactAudioReleaseReceipt } from "../../hammer/src/editor/hammerExactAudioReceipt";
import type { HammerStudioRackRenderResponse } from "../../hammer/src/editor/hammerStudioRackRenderApi";
import type { ForgeFfmpegClientConfig } from "./forge-ffmpeg-client";
import { packAudio, unpackAudio } from "./hammer-audio-wire";

const error = (status: number, message: string) => Response.json({ ok: false, error: { message } }, { status, headers: { "cache-control": "no-store" } });
export async function hammerAudioGateway(req: Request, config: ForgeFfmpegClientConfig, context: HammerRenderRequestContext,
  transport: typeof fetch = fetch): Promise<Response> {
  if (!/^https:\/\//i.test(config.baseUrl) || config.callerId !== "netlify") return error(503, "Linux audio service unavailable.");
  const endpoint = config.baseUrl + "/render/studio-rack";
  const headers = { authorization: "Bearer " + config.serviceToken, "content-type": "application/octet-stream" };
  // Timers alone can be late under load or after a suspended worker.
  // Recheck elapsed time at every publication boundary as well.
  const deadline=Date.now()+config.timeoutMs;
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  const timer=setTimeout(cancel,config.timeoutMs);
  const options = { headers, redirect: "error" as const, signal: controller.signal };
  const checkTime=()=>{
    if(req.signal.aborted || Date.now()>=deadline)cancel();
    options.signal.throwIfAborted();
  };
  req.signal.addEventListener("abort",cancel,{once:true});
  try {
    checkTime();
    if (req.method === "GET") {
      const probe = await transport(endpoint, options);
      if (!probe.ok || (await probe.json()).engine !== "hammer-studio-rack") return error(503, "Exact audio unavailable.");
      return Response.json({ ok: true, engine: "hammer-studio-rack", ffmpeg: true, ffprobe: true }, { headers: { "cache-control": "no-store" } });
    }
    if (req.method !== "POST") return error(405, "Unsupported audio method.");
    if (!context.userAuthorization || !context.tongs) return error(401, "Sign in to render.");
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 512 * 1024) return error(413, "Audio request too large.");
    const parsed=JSON.parse(raw);
    const previous=parsed?.transfer_poll;
    if(previous!==undefined)delete parsed.transfer_poll;
    const request = normalizeStudioRackRenderRequest(parsed);
    if (!request?.canonical_workpiece_path || request.local_root_abs || request.requested_backend !== "ffmpeg" ||
        !/^[a-zA-Z0-9_-]+$/.test(request.workpiece_id) ||
        (!request.monitor_only && request.render_purpose !== "final")) return error(400, "Expected a canonical preview or final audio request.");
    request.local_relpath = null;
    const final = request.final_audio_identity;
    if (request.render_purpose === "final" && (!context.commitFinalAudioMaster || !final ||
        final.render_job_id !== "hammer-audio:" + final.render_plan_fingerprint ||
        final.output_profile_id !== "hammer-audio-master-wav-v1" ||
        final.operation_fingerprint !== createHash("sha256").update(JSON.stringify({
          render_job_id: final.render_job_id, composition_fingerprint: final.composition_fingerprint,
          render_plan_fingerprint: final.render_plan_fingerprint,
        })).digest("hex"))) return error(400, "Invalid master identity.");
    let result:Response;
    let ack:(()=>Promise<void>)|undefined;
    // Polished derivatives use the established authenticated bounded path.
    // Never fall back following a failed reference or authority check.
    const resolveInputs=request.render_purpose==="final" && request.source_sha256 &&
      request.canonical_workpiece_path.startsWith("recordings/") ? context.fileInputs : undefined;
    const asyncAudio=process.env.FORGE_HAMMER_ASYNC_AUDIO==="1" && !!resolveInputs;
    if(previous!==undefined && !asyncAudio)return error(409,"Audio processing is no longer available.");
    if(resolveInputs){
      const url=process.env.FORGE_HAMMER_FILE_URL,token=process.env.FORGE_HAMMER_FILE_SERVICE_TOKEN;
      if(!url || !token || token.length<32 || !url.startsWith("https://") || new URL(url).origin!==url ||
         new URL(config.baseUrl).origin===url || token===config.serviceToken || token===process.env.FORGE_HAMMER_FILE_WORKER_TOKEN)
        return error(503,"Dedicated audio processing unavailable.");
      const references=await resolveInputs(request);
      checkTime();
      if(!references[0] || request.source_sha256!==references[0].sha256 ||
          references[0].path!==request.canonical_workpiece_path)return error(409,"Recording changed. Reopen Hammer.");
      if(asyncAudio){
        const transfer=await pollWave(url,token,request,references,previous,options.signal,transport);
        result=transfer.response;
        if(result.status===202)return result;
        ack=transfer.ack;
      }else result=await transport(url+"/render/studio-rack",{...options,method:"POST",
        headers:{authorization:"Bearer "+token,"content-type":"application/vnd.forge.hammer-audio-references-v1"},
        body:JSON.stringify({metadata:request,references})});
    }else{
    const source = await loadCanonicalWorkpieceFile({ context, request, workpiecePath: request.canonical_workpiece_path });
    const digest = createHash("sha256").update(source).digest("hex");
    if (request.source_sha256 && request.source_sha256 !== digest) return error(409, "Recording changed. Reopen Hammer.");
    const inputs = [source];
    for (const part of request.bookends ?? []) {
      if (!context.packagePath || !final || request.render_purpose !== "final") return error(400, "Unverified audio package.");
      const workpiecePath = await context.packagePath(request,part);
      const bytes = await loadCanonicalWorkpieceFile({ context, request, workpiecePath });
      if (createHash("sha256").update(bytes).digest("hex") !== part.hash) return error(409, "Package media changed.");
      inputs.push(bytes);
    }
    const lengths = inputs.map(input => input.length);
    if (lengths.reduce((a,b) => a+b,0) > 256*1024*1024) return error(413, "Audio inputs exceed worker capacity.");
    const body = packAudio({ ...request, source_sha256: digest, lengths }, Buffer.concat(inputs));
    result = await transport(endpoint, { ...options, method: "POST", body: new Uint8Array(body) });
    }
    checkTime();
    if(!result.ok){await result.body?.cancel();}
    if(!result.ok && resolveInputs && result.status===413)return error(413,"This mix exceeds available processing space. Your original recording is unchanged.");
    if (!result.ok) return error(result.status, "Linux audio processing unavailable. Check the source and render duration.");
    const length=Number(result.headers.get("content-length"));
    if(resolveInputs &&
      (!Number.isSafeInteger(length)||length<5||length>waveLimit+512*1024+4||
       result.headers.get("content-type")!=="application/octet-stream"||result.headers.has("content-encoding"))){
      await result.body?.cancel();return error(502,"Invalid audio transfer.");
    }
    const envelope=resolveInputs ? await readAudioEnvelope(result,length,options.signal) : undefined;
    try{
    const packet=envelope ? undefined : unpackAudio(Buffer.from(await result.arrayBuffer()));
    const data = (envelope ?? packet!).metadata as HammerStudioRackRenderResponse;
    if (data.status !== "processed" || data.canonical_audio_master || !data.exact_audio_receipt ||
        !validateHammerExactAudioReleaseReceipt({ receipt: data.exact_audio_receipt, plan: request.dsp_plan,
          renderIdentity: request.render_identity }).ok) return error(502, "Invalid audio processing receipt.");
    const hash=data.exact_audio_receipt.output.contentHash;
    if(!/^[a-f0-9]{64}$/.test(hash))return error(502,"Invalid master digest.");
    const registered=envelope ? await stageRecording(envelope.stream,envelope.bytes,hash,"audio/wav",options.signal,async file=>{
      const head=Buffer.from(await file.slice(0,65536).arrayBuffer());
      const {durationMs}=waveLayout(head,file.size);
      checkTime();
      return registerHammerOutput(request,context,{file,sha256:hash,durationMs,signal:options.signal,checkTime},data);
    }) : await registerHammerOutput(request,context,packet!.bytes,data);
    if(envelope)checkTime();
    if (registered.commitError) return error(409, "Tongs did not acknowledge this audio master. Check editing access and Storage before retrying.");
    await ack?.().catch(()=>undefined); // A lost cleanup acknowledgment never repeats registration.
    data.exact_audio_receipt = registered.exactAudioReceipt;
    data.canonical_audio_master = registered.canonicalAudioMaster;
    if (request.monitor_only && packet) data.monitor_wav = packet.bytes.toString("base64");
    return Response.json({ ok: true, data }, { headers: { "cache-control": "no-store" } });
    }finally{await envelope?.cancel();}
  } catch (failure) {
    if(Date.now()>=deadline)cancel();
    const code=(failure as {code?:string})?.code;
    if(code==="STAGE_BUSY")return error(429,"The media transfer slot is occupied. Try again when the current transfer finishes.");
    if(code==="STAGE_SPACE")return error(413,"There is not enough temporary space to verify this audio master.");
    if(options.signal.aborted)return error(504,"Audio delivery timed out. Check for a saved master before retrying.");
    return error(502, "Cannot verify source access or exact audio processing. Reopen Hammer and check Storage.");
  }finally{clearTimeout(timer);req.signal.removeEventListener("abort",cancel);}
}
