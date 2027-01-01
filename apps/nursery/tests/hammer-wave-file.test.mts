import assert from "node:assert/strict";
import test from "node:test";
import {waveLayout,readAudioEnvelope,waveLimit} from "../server/hammer-wave-file";
import {masterRegistrar} from "../server/hammer-register-master";
import {packAudio} from "../server/hammer-audio-wire";

function header(n:number){
  const wav=Buffer.alloc(44);
  wav.write("RIFF");
  wav.writeUInt32LE(n+36,4);
  wav.write("WAVEfmt ",8);
  wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);
  wav.writeUInt16LE(2,22);
  wav.writeUInt32LE(48000,24);
  wav.writeUInt32LE(192000,28);
  wav.writeUInt16LE(4,32);
  wav.writeUInt16LE(16,34);
  wav.write("data",36);
  wav.writeUInt32LE(n,40);
  return wav;
}

test("full-length PCM layout checks the file length, framing, channels and sample rate without buffering the recording",()=>{
  for(const seconds of [900,1800,3600]){
    const n=seconds*192000;
    const head=header(n);
    assert.equal(waveLayout(head,n+44).durationMs,seconds*1000);
    assert.throws(()=>waveLayout(head,n+43));
    for(const i of [0,4,8,16,20,22,24,28,32,34,36,40]){
      const wrong=Buffer.from(head);
      wrong[i]^=1;
      assert.throws(()=>waveLayout(wrong,n+44));
    }
  }
  assert.throws(()=>waveLayout(header(waveLimit),waveLimit+44));
});

test("a fragmented envelope preserves every byte after its receipt and refuses invalid lengths",async()=>{
  const bytes=Buffer.concat([header(192),Buffer.alloc(192,11)]);
  const receipt={ok:true};
  const packet=packAudio(receipt,bytes);
  const {signal}=new AbortController();
  for(const cut of [1,3,4,5,14,15,16,packet.length]){
    const response=new Response(new ReadableStream({start(c){
      c.enqueue(packet.subarray(0,cut));c.enqueue(packet.subarray(cut));c.close();
    }}));
    const result=await readAudioEnvelope(response,packet.length,signal);
    try {
      assert.deepEqual(result.metadata,receipt);
      assert.equal(result.bytes,bytes.length);
      assert.deepEqual(Buffer.from(await new Response(result.stream).arrayBuffer()),bytes);
    }finally{await result.cancel();}
  }
  await assert.rejects(readAudioEnvelope(new Response(packet.subarray(0,6)),packet.length,signal));
  await assert.rejects(readAudioEnvelope(new Response(packet),waveLimit+1000,signal));
  await assert.rejects(readAudioEnvelope(new Response(packet),packet.length,AbortSignal.abort()));
});

test("an immutable replay checks Storage without rewriting and rejects stale, displaced, and foreign masters",async()=>{
  const request={workpiece_id:"episode",workspace_id:"workspace",dsp_plan:{dspFingerprint:"dsp"},render_identity:{renderFingerprint:"mix"}};
  const identity={render_job_id:"job",operation_fingerprint:"fingerprint",composition_revision:2,
    recording_revision_id:"rev",composition_fingerprint:"cut",render_plan_fingerprint:"plan",
    renderer_version:"exact",output_profile_id:"profile"};
  let author="user",state="ready",revision="rev",readbacks=0;
  const hash="e".repeat(64);
  const asset={id:"my-wave",operation_id:"job",operation_fingerprint:"fingerprint",bytes:236,content_hash:hash,
    storage_key:"workpieces/episode/wave.wav",storage_bucket:"forge-workpieces",workspace_id:"workspace",
    workpiece_id:"episode",mime_type:"audio/wav",asset_kind:"hammer_audio_master",path:"wave.wav"};
  const commit=masterRegistrar({
    auth:{getUser:async()=>({data:{user:{id:"user"}},error:null})},
    schema:()=>({rpc:async(name:string)=>{
      if(name==="begin_hammer_audio_render")return {data:{disposition:"replay",operation:{
        ...identity,operation_id:"job",state:"completed",created_by:author,workpiece_id:"episode",workspace_id:"workspace",
        receipt_json:{asset},
      }}};
      if(name==="commit_hammer_audio_master")return {data:{asset}};
      assert.equal(name,"resolve_hammer_audio_master");
      return {data:{disposition:"resolved",operation:{output_asset_id:asset.id},asset:{...asset,status:state,
        metadata_json:{recording_revision_id:revision,duration_ms:1,output_profile_id:"profile"}}}};
    }}),
  },"Bearer fixture");
  const run=()=>commit({
    request,identity,outputWorkpiecePath:"wave.wav",durationMs:1,mimeType:"audio/wav",renderEvidence:{},
    bytes:{checkTime:()=>{},file:new Blob([new Uint8Array(236)]),sha256:hash,durationMs:1,signal:new AbortController().signal},
    publishWave:async(checkOnly:boolean)=>{assert.equal(checkOnly,true);readbacks++;},
  } as Parameters<typeof commit>[0]);
  assert.equal((await run()).canonical_asset_id,asset.id);
  state="deleted";
  await assert.rejects(run(),/no longer ready/);
  state="ready";revision="other";
  await assert.rejects(run(),/no longer ready/);
  author="other";
  await assert.rejects(run(),/identity changed/);
  assert.equal(readbacks,3);
});
