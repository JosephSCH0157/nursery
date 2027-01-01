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
  const options = { headers, redirect: "error" as const, signal: AbortSignal.timeout(config.timeoutMs) };
  try {
    if (req.method === "GET") {
      const probe = await transport(endpoint, options);
      if (!probe.ok || (await probe.json()).engine !== "hammer-studio-rack") return error(503, "Exact audio unavailable.");
      return Response.json({ ok: true, engine: "hammer-studio-rack", ffmpeg: true, ffprobe: true }, { headers: { "cache-control": "no-store" } });
    }
    if (req.method !== "POST") return error(405, "Unsupported audio method.");
    if (!context.userAuthorization || !context.tongs) return error(401, "Sign in to render.");
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 512 * 1024) return error(413, "Audio request too large.");
    const request = normalizeStudioRackRenderRequest(JSON.parse(raw));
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
    const result = await transport(endpoint, { ...options, method: "POST", body: new Uint8Array(body) });
    if (!result.ok) return error(result.status, "Linux audio processing unavailable. Check the source and render duration.");
    const packet = unpackAudio(Buffer.from(await result.arrayBuffer()));
    const data = packet.metadata as HammerStudioRackRenderResponse;
    if (data.status !== "processed" || data.canonical_audio_master || !data.exact_audio_receipt ||
        !validateHammerExactAudioReleaseReceipt({ receipt: data.exact_audio_receipt, plan: request.dsp_plan,
          renderIdentity: request.render_identity }).ok) return error(502, "Invalid audio processing receipt.");
    const registered = await registerHammerOutput(request, context, packet.bytes, data);
    if (registered.commitError) return error(409, "Tongs did not acknowledge this audio master. Check editing access and Storage before retrying.");
    data.exact_audio_receipt = registered.exactAudioReceipt;
    data.canonical_audio_master = registered.canonicalAudioMaster;
    if (request.monitor_only) data.monitor_wav = packet.bytes.toString("base64");
    return Response.json({ ok: true, data }, { headers: { "cache-control": "no-store" } });
  } catch {
    return error(502, "Cannot verify source access or exact audio processing. Reopen Hammer and check Storage.");
  }
}
