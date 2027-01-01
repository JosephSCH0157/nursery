import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { hammerAudioGateway } from "../../server/hammer-audio-gateway";
import { masterRegistrar } from "../../server/hammer-register-master";
import { createDefaultHammerStudioRackState } from "../../../hammer/src/editor/hammerStudioRack";
import { applyHammerVoicePolishPreset } from "../../../hammer/src/editor/hammerVoicePolish";
import { buildHammerAudioDspPlan, buildHammerAudioRenderIdentity } from "../../../hammer/src/editor/hammerAudioDspPlan";

// Run in the offline Linux runtime with the production worker entry and no remote credentials.
const entry = "/app/server.mjs";
const token = "disposable-audio-worker-test".repeat(2);
process.env.FORGE_FFMPEG_DISABLE_LISTEN = "1";
process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT = token;
const { server } = await import(entry);
// In an isolated shared loopback namespace the worker can have its own
// memory limit, separate from the gateway and simulated Tongs registrar.
const separate = process.env.HAMMER_ISOLATED_WORKER === "1";
if (!separate) await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
const endpoint = "http://127.0.0.1:" + (separate ? 8080 : server.address().port);
const transport: typeof fetch = async (input, init) => {
  assert.equal(String(input), "https://worker.invalid/render/studio-rack");
  assert.equal(new Headers(init?.headers).has("x-forge-user-authorization"), false);
  return fetch(endpoint + "/render/studio-rack", init);
};
const hash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const input = Buffer.alloc(44 + 48000 * 4);
input.write("RIFF"); input.writeUInt32LE(input.length - 8, 4); input.write("WAVEfmt ", 8);
input.writeUInt32LE(16, 16); input.writeUInt16LE(1, 20); input.writeUInt16LE(1, 22);
input.writeUInt32LE(48000, 24); input.writeUInt32LE(96000, 28); input.writeUInt16LE(2, 32);
input.writeUInt16LE(16, 34); input.write("data", 36); input.writeUInt32LE(input.length - 44, 40);
for (let i = 44; i < input.length; i += 2) input.writeInt16LE(Math.round(5500 * Math.sin(i * .054)), i);
const rack = createDefaultHammerStudioRackState();
rack.is_enabled = true;
rack.voice_polish = applyHammerVoicePolishPreset(rack.voice_polish!, "warm_full");
const dsp = buildHammerAudioDspPlan(rack);
const plan = hash("plan");
const identity = buildHammerAudioRenderIdentity({ sourceIdentity: "recording", timelineIdentity: plan, historyHead: "head", dspFingerprint: dsp.dspFingerprint });
const body = {
  workspace_id: "workspace", workpiece_id: "episode", media_kind: "audio", requested_backend: "ffmpeg",
  timeline_segments: [{segment_id: "segment", start_sec: 0, end_sec: 2}], rack_state: rack, dsp_plan: dsp, render_identity: identity,
  source_sha256: hash(input), canonical_workpiece_path: "recordings/test.wav", monitor_only: true,
};
const id = { render_job_id: "hammer-audio:" + plan, composition_fingerprint: hash("composition"), render_plan_fingerprint: plan };
const final = { ...body, monitor_only: false, render_purpose: "final", final_audio_identity: {
  ...id, operation_fingerprint: hash(JSON.stringify(id)), recording_revision_id: "recording", composition_revision: 1,
  renderer_version: identity.rendererVersion, output_profile_id: "hammer-audio-master-wav-v1",
}};
const book = execFileSync("ffmpeg",["-loglevel","error","-f","lavfi","-i","color=blue:s=64x64:r=30",
  "-f","lavfi","-i","sine=frequency=880:sample_rate=48000","-t","7.168","-c:v","libx264","-c:a","aac",
  "-movflags","frag_keyframe+empty_moov","-f","mp4","pipe:1"]);
const writes: Buffer[] = [], calls: string[] = [];
let reject = false;
const registrar = masterRegistrar({
  auth: { getUser: async token => ({ data: {user: token === "fixture" ? { id:"actor" } : null}, error: null }) },
  schema: () => ({ rpc: async (name: string, args: Record<string,unknown>) => {
    calls.push(name);
    if (name === "begin_hammer_audio_render") return { data: { disposition:"started" } };
    assert.equal(args.p_content_hash, hash(writes.at(-1)!));
    return {data: {asset: { id:"asset", content_hash: args.p_content_hash, storage_key:args.p_storage_key,
      operation_id: args.p_operation_id, operation_fingerprint: args.p_operation_fingerprint,
      path:args.p_path, bytes:args.p_byte_size, mime_type:args.p_mime_type, storage_bucket:args.p_storage_bucket, workspace_id:"workspace", workpiece_id:"episode" }}};
  }}),
}, "Bearer fixture");
let program = input, introMedia=book, outroMedia=input;
function call(data: unknown, user: string | null = "Bearer fixture", credential = token) {
  return hammerAudioGateway(new Request("https://app.invalid", data ? {method:"POST",body:JSON.stringify(data)} : {}),
    {baseUrl:"https://worker.invalid", serviceToken:credential, callerId:"netlify", timeoutMs:120000, maxAttempts:1,retryDelayMs:0},
    {origin:"https://app.invalid",authorization:null,userAuthorization:user,commitFinalAudioMaster:registrar,
      packagePath: async (_,p)=>p.role === "intro" ? "intro.mp4" : "outro.wav",
      tongs:async (url, init) => {
        assert.equal(new Headers(init.headers).get("x-forge-user-authorization"), "Bearer fixture");
        if (url.pathname.endsWith("/read-file")) return new Response(new Uint8Array(url.searchParams.get("path")==="intro.mp4"?introMedia:url.searchParams.get("path")==="outro.wav"?outroMedia:program));
        assert.equal(url.pathname, "/tongs/workpieces/episode/commit-file");
        if (reject) return new Response(null,{status:403});
        writes.push(Buffer.from(JSON.parse(String(init.body)).bytes_base64,"base64"));
        return Response.json({ok:true});
      }},transport);
}
try {
  assert.equal((await call(null)).status,200);
  assert.equal((await call(body,null)).status,401);
  assert.equal((await call({...body,local_root_abs:"/tmp"})).status,400);
  assert.equal((await call({...body,source_sha256:hash("other")})).status,409);
  assert.equal((await call({...body,dsp_plan:{...dsp,operations:[]}})).status,400);
  assert.equal((await call(body,"Bearer fixture","x".repeat(48))).status,401);
  const preview = await (await call(body)).json();
  assert.ok(preview.data?.monitor_wav, JSON.stringify(preview.error));
  assert.equal(writes.length,0);
  reject = true;
  assert.equal((await call(final)).status,409);
  assert.equal(calls.length,0);
  reject = false;
  const result = await (await call(final)).json();
  assert.equal(result.data?.canonical_audio_master?.canonical_asset_id,"asset",JSON.stringify(result.error));
  assert.deepEqual(calls,["begin_hammer_audio_render","commit_hammer_audio_master"]);
  assert.deepEqual(writes,[Buffer.from(preview.data.monitor_wav,"base64")]);
  const muted = await (await call({...body, timeline_segments:[
    {segment_id:"before",start_sec:0,end_sec:.5},
    {segment_id:"mute",start_sec:.5,end_sec:1.5,is_muted:true},
    {segment_id:"after",start_sec:1.5,end_sec:2},
  ],render_identity:buildHammerAudioRenderIdentity({sourceIdentity:"recording",
    timelineIdentity:hash("muted"), historyHead:"head",dspFingerprint:dsp.dspFingerprint})})).json();
  assert.ok(muted.data?.monitor_wav, JSON.stringify(muted.error));
  const samples = execFileSync("ffmpeg",["-loglevel","error","-i","pipe:0","-ar","48000","-ac","1","-f","s16le","pipe:1"],
    {input:Buffer.from(muted.data.monitor_wav,"base64")});
  assert.ok(Math.abs(samples.length/96000 - 2) < .02);
  const peak = (at:number) => {
    let p = 0;
    for (let i = 0; i < 4800; i++) p = Math.max(p, Math.abs(samples.readInt16LE(2*(Math.round(at*48000)+i))));
    return p;
  };
  assert.ok(peak(.2)>100 && peak(.95)<5 && peak(1.75)>100, "Mute must preserve time and silence only the selected interval.");
  const plain = createDefaultHammerStudioRackState();
  const neutral = buildHammerAudioDspPlan(plain);
  const joinRequest = {...body,rack_state:plain,dsp_plan:neutral,
    timeline_segments:[{segment_id:"left",start_sec:0,end_sec:1},{segment_id:"right",start_sec:1,end_sec:2,is_muted:true}],
    render_identity:buildHammerAudioRenderIdentity({sourceIdentity:"recording",timelineIdentity:hash("join"),historyHead:"head",dspFingerprint:neutral.dspFingerprint}),
    crossfades:[{startSec:.6,endSec:1}]};
  const joined = await (await call(joinRequest)).json();
  assert.ok(joined.data?.monitor_wav,JSON.stringify(joined.error));
  const joinPcm = execFileSync("ffmpeg",["-loglevel","error","-i","pipe:0","-ar","48000","-ac","1","-f","s16le","pipe:1"],
    {input:Buffer.from(joined.data.monitor_wav,"base64")});
  assert.equal(joinPcm.length,1600*96);
  const amp = (ms:number)=>Math.max(...Array.from({length:240},(_,i)=>Math.abs(joinPcm.readInt16LE(ms*96+2*i))));
  assert.ok(amp(100)>100 && Math.abs(amp(800)/amp(100)-.5)<.025 && amp(1010)<5);
  const bad = await call({...joinRequest,crossfades:[{startSec:1,endSec:1.8}]});
  assert.ok(!bad.ok);
  // With identical input, each live module must leave an independent,
  // measurable signature without moving the join or lengthening the show.
  const reference=async(module?:keyof typeof rack.modules)=>{
    const testRack=createDefaultHammerStudioRackState();
    testRack.is_enabled=true;
    if(module) testRack.modules[module].is_enabled=true;
    testRack.modules.gate.threshold_db=-6;
    testRack.modules.eq.mid_hz=825;
    testRack.modules.eq.mid_gain_db=6;
    testRack.modules.reverb.mix=.25;
    const plan=buildHammerAudioDspPlan(testRack);
    const rendered=await (await call({...body,rack_state:testRack,dsp_plan:plan,crossfades:[{startSec:.6,endSec:1}],
      render_identity:buildHammerAudioRenderIdentity({sourceIdentity:"recording",timelineIdentity:hash("rack-join"),historyHead:"head",dspFingerprint:plan.dspFingerprint})})).json();
    assert.ok(rendered.data?.monitor_wav,module+" "+JSON.stringify(rendered.error));
    const bytes=execFileSync("ffmpeg",["-loglevel","error","-i","pipe:0","-ar","48000","-ac","1","-f","s16le","pipe:1"],
      {input:Buffer.from(rendered.data.monitor_wav,"base64")});
    assert.equal(bytes.length,1600*96,module);
    let sum=0;
    for(let i=24000;i<48000;i+=2) sum+=bytes.readInt16LE(i)**2;
    return Math.sqrt(sum/12000);
  };
  // Six measurements plus preview and package tests exceed a single
  // worker admission window. Respect its ordinary rate limit.
  await new Promise(resolve=>setTimeout(resolve,60050));
  const baseline=await reference();
  for(const name of ["eq","gate","compressor","tubeMicCharacter","reverb"] as const){
    const ratio=await reference(name)/baseline;
    assert.ok(Number.isFinite(ratio) && ratio>0 && Math.abs(ratio-1)>.005,name+" "+ratio);
    if(name==="eq") assert.ok(Math.abs(ratio-2)<.08);
    if(name==="gate" || name==="compressor") assert.ok(ratio<1);
    console.log("Rack RMS / reference",name,ratio);
  }
  for (const curve of ["linear","log"]) {
    const originalRack = createDefaultHammerStudioRackState();
    const bypass = buildHammerAudioDspPlan(originalRack);
    const faded = await (await call({...body,rack_state:originalRack,dsp_plan:bypass,
      render_identity:buildHammerAudioRenderIdentity({sourceIdentity:"recording",timelineIdentity:hash(curve),historyHead:"head",dspFingerprint:bypass.dspFingerprint}),fades:[{start:.5,end:1.5,curve}]})).json();
    assert.ok(faded.data?.monitor_wav,JSON.stringify(faded.error));
    const data=execFileSync("ffmpeg",["-loglevel","error","-i","pipe:0","-ac","1","-f","s16le","pipe:1"],
      {input:Buffer.from(faded.data.monitor_wav,"base64")});
    const level=(at:number)=>Math.max(...Array.from({length:200},(_,i)=>Math.abs(data.readInt16LE(at*96+2*i))));
    assert.ok(level(1000)<level(400)*.05 && level(1600)>level(400)*.95);
    const ratio=level(750)/level(400);
    assert.ok(Math.abs(ratio-(curve==="log"?Math.log10(5.5):.5))<.03);
  }
  const bookends = [
    {role:"intro",id:"11111111-1111-4111-8111-111111111111",hash:hash(book),durationMs:7168,fullSource:true,override:false},
    {role:"outro",id:"22222222-2222-4222-8222-222222222222",hash:hash(input),durationMs:2000,fullSource:true,override:true},
  ];
  const mixedPlan = hash(JSON.stringify(bookends));
  const mixedId = {...id,render_plan_fingerprint:mixedPlan,render_job_id:"hammer-audio:"+mixedPlan};
  const mix = {...final,bookends,final_audio_identity:{...final.final_audio_identity,...mixedId,operation_fingerprint:hash(JSON.stringify(mixedId))},
    render_identity:buildHammerAudioRenderIdentity({sourceIdentity:"recording",timelineIdentity:mixedPlan,historyHead:"head",dspFingerprint:dsp.dspFingerprint})};
  assert.equal((await call({...mix,bookends:[{...bookends[0],hash:hash("wrong")}]})).status,409);
  const packaged = await (await call(mix)).json();
  assert.deepEqual(packaged.data?.exact_audio_receipt?.bookends,bookends,JSON.stringify(packaged.error));
  assert.equal(writes.length,2);
  const pcm = execFileSync("ffmpeg",["-loglevel","error","-i","pipe:0","-ar","48000","-ac","1","-f","s16le","pipe:1"],
    {input:writes[1],maxBuffer:2**21});
  assert.equal(pcm.length,11168*96);
  const hz=(ms:number)=>{
    let changes=0;
    for(let i=96*ms;i<96*(ms+100);i+=2) if(pcm.readInt16LE(i)<0 && pcm.readInt16LE(i+2)>=0) changes++;
    return changes*10;
  };
  assert.ok(Math.abs(hz(7000)-880)<=20 && Math.abs(hz(7300)-825)<=20 && Math.abs(hz(9500)-825)<=20);
  console.log("PASS decoded standalone 11168ms WAV with 7168ms MP4 soundtrack and independent audio override");
  console.log("PASS protected Linux audio preview, final, Tongs fixture and denials");
  if(process.env.HAMMER_LONG_FORM==="1") {
    const {rehearse}=await import("./hammer-long-form.mts");
    await rehearse(endpoint,token,async(source,length,crossfades,pack)=>{
      program=source;
      if (pack) {introMedia=pack.intro;outroMedia=pack.outro;}
      const proof=hash(JSON.stringify([hash(source),crossfades,pack?.bookends]));
      const key={...id,render_plan_fingerprint:proof,render_job_id:"hammer-audio:"+proof};
      const result=await (await call({...final,media_kind:"video",canonical_workpiece_path:"recordings/test.mp4",
        source_sha256:hash(source),bookends:pack?.bookends,timeline_segments:[{segment_id:"program",start_sec:0,end_sec:length}],
        rack_state:plain,dsp_plan:neutral,crossfades,final_audio_identity:{...final.final_audio_identity,...key,operation_fingerprint:hash(JSON.stringify(key))},
        render_identity:buildHammerAudioRenderIdentity({sourceIdentity:"recording",timelineIdentity:proof,historyHead:"head",dspFingerprint:neutral.dspFingerprint})})).json();
      assert.equal(result.data?.canonical_audio_master?.canonical_asset_id,"asset",JSON.stringify(result.error));
      return writes.pop()!;
    });
  }
} finally { if (!separate) server.close(); }
