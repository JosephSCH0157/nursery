import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { hammerAudioGateway } from "../../server/hammer-audio-gateway";
import { masterRegistrar } from "../../server/hammer-register-master";
import { createDefaultHammerStudioRackState } from "../../../hammer/src/editor/hammerStudioRack";
import { applyHammerVoicePolishPreset } from "../../../hammer/src/editor/hammerVoicePolish";
import { buildHammerAudioDspPlan, buildHammerAudioRenderIdentity } from "../../../hammer/src/editor/hammerAudioDspPlan";
import {createReadStream,statSync,readFileSync} from "node:fs";
import {Readable} from "node:stream";
import {randomUUID} from "node:crypto";
// No production data. Only Storage and the registrar RPC responses are simulated.
const entry="/app/server.mjs";
const token="file-worker-disposable-token".repeat(2);
const episode=randomUUID(),workspace=randomUUID(),revision=randomUUID();
const asyncLane=process.argv[4]==="poll";
const route=asyncLane?"/render/hammer-transfer":"/render/studio-rack";
if(asyncLane)process.env.FORGE_HAMMER_ASYNC_AUDIO="1";
const origin="https://storage.invalid";
const minutes=Number(process.argv[2]);
const camera=[15,30,60].includes(minutes);
const long=process.argv[2]==="extended";
const startSec=camera ? 0.1 : 0;
const endSec=camera?minutes*60-.1:long?1860:18;
const path=long?"recordings/program.wav":"recordings/test.mp4";
const url=origin+"/storage/v1/object/sign/forge-workpieces/workpieces/"+episode+"/"+path+"?token=disposable";
const discontinuous="/tmp/repeated.mp4";
execFileSync("ffmpeg",["-nostdin","-v","error","-stream_loop","2","-i","/fixture/sync60.mp4","-c","copy",discontinuous]);
const file=camera?"/fixture/"+minutes+".mp4":long?"/tmp/program.wav":"/tmp/program.mp4";
if(long)execFileSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","sine=frequency=486:sample_rate=48000:duration=1862","-ac","2",file]);
else if(!camera)execFileSync("ffmpeg",["-nostdin","-v","error","-stream_loop","2","-i","/fixture/sync60.mp4","-f","lavfi","-i","sine=frequency=486:sample_rate=48000:duration=24","-map","0:v","-map","1:a","-c:v","copy","-c:a","aac",file]);
async function reference(file:string){
const digest=createHash("sha256");
for await(const chunk of createReadStream(file))digest.update(chunk);
return {url,path,sha256:digest.digest("hex"),bytes:statSync(file).size};
}
const source=camera ? {...JSON.parse(readFileSync(file+".json","utf8")),path,url} as Awaited<ReturnType<typeof reference>> : await reference(file);
let current=file;
assert.ok(source.bytes>64*1024**2);
Object.assign(process.env,{FORGE_FFMPEG_DISABLE_LISTEN:"1",FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT:token,
 FORGE_HAMMER_IMPORT_SCRATCH_BYTES:String(1024**3),FORGE_HAMMER_STORAGE_ORIGIN:origin,FORGE_HAMMER_FILE_ONLY:"1",FORGE_HAMMER_SCRATCH_BYTES:String((camera?6:2)*1024**3),
 FORGE_HAMMER_FILE_URL:"https://file.invalid",FORGE_HAMMER_FILE_SERVICE_TOKEN:token});
const http=globalThis.fetch;
globalThis.fetch=async(target,opts)=>{
 assert.equal(String(target),url);
 assert.equal(opts?.redirect,"error");
 assert.equal(opts?.credentials,"omit");
 return new Response(Readable.toWeb(createReadStream(current)) as ReadableStream);
};
const {server}=await import(entry);
await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
const transport:typeof fetch=async(target,init)=>{
 assert.equal(String(target),"https://file.invalid"+route);
 assert.equal(new Headers(init?.headers).has("x-forge-user-authorization"),false);
 assert.ok(String(init?.body).length<524288);
 return http("http://127.0.0.1:"+server.address().port+route,init);
};
const hash=(value:string|Buffer)=>createHash("sha256").update(value).digest("hex");
const rack = createDefaultHammerStudioRackState();
rack.is_enabled = true;
if(!long&&!camera)rack.voice_polish = applyHammerVoicePolishPreset(rack.voice_polish!, "warm_full");
const advanced=process.argv[3]==="plain"?undefined:process.argv[3];
if(advanced){
  assert.ok(["gain","combined","selective"].includes(advanced));
  rack.voice_polish=applyHammerVoicePolishPreset(rack.voice_polish!,advanced==="gain"?"warm_full":advanced==="combined"?"clean_bright":"podcast_voice_balanced");
  rack.voice_polish.advanced.de_esser_strength=advanced==="selective"?"high":"medium";
}
const dsp = buildHammerAudioDspPlan(rack);
if(advanced){
  assert.equal(dsp.operations.some(op=>op.enabled&&op.parameters.static_gain===true),advanced!=="selective");
  assert.equal(dsp.operations.some(op=>op.enabled&&op.parameters.selective===true),advanced!=="gain");
}
const plan = hash("plan");
const identity = buildHammerAudioRenderIdentity({ sourceIdentity: revision, timelineIdentity: plan, historyHead: "head", dspFingerprint: dsp.dspFingerprint });
const body = {
  workspace_id: workspace, workpiece_id: episode, media_kind: "audio", requested_backend: "ffmpeg",
  timeline_segments: [{segment_id: "segment", start_sec:startSec, end_sec:endSec}], rack_state: rack, dsp_plan: dsp, render_identity: identity,
  source_sha256: source.sha256, canonical_workpiece_path: path, monitor_only: true,
};
const id = { render_job_id: "hammer-audio:" + plan, composition_fingerprint: hash("composition"), render_plan_fingerprint: plan };
const final = { ...body, monitor_only: false, render_purpose: "final", final_audio_identity: {
  ...id, operation_fingerprint: hash(JSON.stringify(id)), recording_revision_id: revision, composition_revision: 1,
  renderer_version: identity.rendererVersion, output_profile_id: "hammer-audio-master-wav-v1",
}};
const writes: {length:number;digest:string}[] = [], calls: string[] = [];

let live:Record<string,unknown>|undefined;
const registrar = masterRegistrar({
  auth: { getUser: async token => ({ data: {user: token === "fixture" ? { id:"actor" } : null}, error: null }) },
  schema: () => ({ rpc: async (name: string, args: Record<string,unknown>) => {
    calls.push(name);
    if (name === "begin_hammer_audio_render") return { data: { disposition:"started",operation:{
      ...Object.fromEntries(Object.entries(args).map(([key,value])=>[key.slice(2),value])),
      created_by:args.p_actor_id,state:"rendering",
    }} };
    if(name==="resolve_hammer_audio_master")return {data:{disposition:"resolved",operation:{output_asset_id:"asset"},asset:live}};
    assert.equal(args.p_content_hash, writes.at(-1)!.digest);
    live={id:"asset",status:"ready",asset_kind:"hammer_audio_master",metadata_json:{recording_revision_id:revision,output_profile_id:"hammer-audio-master-wav-v1",duration_ms:args.p_duration_ms}, content_hash: args.p_content_hash, storage_key:args.p_storage_key,
      operation_id: args.p_operation_id, operation_fingerprint: args.p_operation_fingerprint,
      path:args.p_path, bytes:args.p_byte_size, mime_type:args.p_mime_type, storage_bucket:args.p_storage_bucket, workspace_id:workspace, workpiece_id:episode };
    return {data:{asset:live}};
  }}),
}, "Bearer fixture");
try {
 let transfer_poll:string|undefined;
 const call=(ref:typeof source,expected=ref.sha256,expired=false)=>hammerAudioGateway(new Request("https://app.invalid",{method:"POST",body:JSON.stringify({...final,source_sha256:expected,transfer_poll})}),
   {baseUrl:"https://general.invalid",serviceToken:"not-shared",callerId:"netlify",timeoutMs:120000,maxAttempts:1,retryDelayMs:0},
   {origin:"https://app.invalid",authorization:null,userAuthorization:"Bearer fixture",commitFinalAudioMaster:registrar,
    fileInputs:async()=>{
      // Simulate a stalled event loop without extending any timeout.
      if(expired){const now=Date.now();Date.now=()=>now+121_000;}
      return [ref];
    },
    commitWave:async(request,path,wave)=>{
      assert.deepEqual(calls,["begin_hammer_audio_render"]);
      assert.equal(request.workpiece_id,episode);
      assert.match(path,/^hammer\/render\/studio-rack\//);
      const h=createHash("sha256");
      for await(const chunk of Readable.fromWeb(wave.file.stream() as never))h.update(chunk);
      const digest=h.digest("hex");
      assert.equal(digest,wave.sha256);
      if(long)assert.ok(wave.file.size>256*1024**2);
      writes.push({length:wave.file.size,digest});
    },
    tongs:async (target,init)=>{
      throw Error("Unexpected legacy transfer");
    }},transport);
 if(!long&&!camera){
 const clock=Date.now;
 try{assert.equal((await call(source,source.sha256,true)).status,504);}finally{Date.now=clock;}
 assert.deepEqual(calls,[]);
 assert.equal((await call(source,hash("changed"))).status,409);
 if(asyncLane){
 transfer_poll=hash("other");
 assert.equal((await call(source)).status,502);
 transfer_poll=undefined;
 }else{
 assert.equal((await call({...source,sha256:hash("changed")})).status,422);
 current=discontinuous;
 assert.equal((await call(await reference(current))).status,422);
 current=file;
 }
 }
 assert.equal(writes.length,0);
 const start=Date.now();
 let latest=start;
 let response=await call(source);
 while(response.status===202){
   assert.ok(asyncLane && Date.now()-latest<120000 && Date.now()-start<1800000);
   const state=await response.json();
   if(transfer_poll)assert.equal(state.operation,transfer_poll);
   transfer_poll=state.operation;
   assert.match(transfer_poll!,/^[a-f0-9]{64}$/);
   await new Promise(resolve=>setTimeout(resolve,5000));
   latest=Date.now();
   response=await call(source);
 }
 if(asyncLane)console.log("Total asynchronous wall ms",Date.now()-start);
 const elapsed=Date.now()-latest;
 console.log("Gateway result",response.status,elapsed,"ms peak",readFileSync("/sys/fs/cgroup/memory.peak","utf8"));
 const result=await response.json();
 if(response.status===504){
   assert.equal(writes.length,0);
   assert.equal(calls.includes("commit_hammer_audio_master"),false);
   console.log("Deadline enforced before registration");
 }
 assert.ok(elapsed<120000,"Exceeded the original audio gateway deadline");
 assert.equal(result.data?.canonical_audio_master?.canonical_asset_id,"asset",JSON.stringify(result.error));
 assert.deepEqual(calls,["begin_hammer_audio_render","commit_hammer_audio_master","resolve_hammer_audio_master"]);
 assert.equal(writes.length,1);
 assert.equal(result.data.exact_audio_receipt.output.contentHash,writes[0]!.digest);
 assert.equal(result.data.exact_audio_receipt.output.durationMs,Math.round((endSec-startSec)*1000));
 console.log("Verified referenced audio",source.bytes,writes[0]!.length,writes[0]!.digest);
}finally{server.closeAllConnections();server.close();}
