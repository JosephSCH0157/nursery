import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {loadEditingProxy} from "../src/media/hammerProxy";
import type {tongsFetch} from "../src/lib/tongsFetch";

const original=Object.freeze({
  proxyAvailable:true,url:"https://storage.invalid/original",contentType:"video/mp4",byteSize:30_000_000,
  durationMs:8000,expiresAt:"",mediaId:"media",mediaPath:"recordings/sample.mp4",
  sourceSha256:"a".repeat(64),canonicalRecordingId:"rec",recordingRevisionId:"revision",
});
const bytes=Buffer.alloc(2*1024**2+41,17);
const sha256=createHash("sha256").update(bytes).digest("hex");
const receipt={kind:"proxy",frames:240,bytes:bytes.length,fps:30,width:640,height:360,
  sha256,sourceHash:original.sourceSha256};
const seen=new Set<string>();
async function check(mode:string){
  const trace:string[]=[];
  const controller=new AbortController();
  const transport:typeof tongsFetch=async(_,opts)=>{
    const json=opts?.json as {recording_revision_id:string;proxy:{action:string;offset:number;nonce:string}};
    assert.equal(json.recording_revision_id,"revision");
    const {action,offset,nonce}=json.proxy;
    trace.push(action);
    if(action==="start"){
      assert.equal(seen.has(nonce),false);
      seen.add(nonce);
      return Response.json({stage:"ready",receipt:{...receipt,...(
        mode==="stale"?{sourceHash:"b".repeat(64)}:mode==="drift"?{frames:239}:{})}});
    }
    assert.ok(seen.has(nonce));
    if(action!=="read")return Response.json({ok:true});
    if(mode==="abort")controller.abort();
    const slice=bytes.subarray(offset,offset+2*1024**2);
    return new Response(new Uint8Array(slice),{headers:{
      "x-forge-range":"bytes "+(mode==="offset"?offset+1:offset)+"-"+(offset+slice.length-1)+"/"+bytes.length,
    }});
  };
  const request=loadEditingProxy("team","show",original,controller.signal,transport,async file=>
    mode==="corrupt"?"b".repeat(64):createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex"));
  if(mode==="ok"){
    const result=await request;
    try {
      assert.equal(result.durationSec,8);
      assert.match(result.url,/^blob:/);
      assert.deepEqual(trace,["start","read","read","ack"]);
    }finally{URL.revokeObjectURL(result.url);}
  }else{
    await assert.rejects(request);
    assert.equal(trace.at(-1),"cancel");
    assert.ok(!trace.includes("ack"));
  }
  assert.equal(original.url,"https://storage.invalid/original");
}
for(const mode of ["ok","abort","offset","corrupt","stale","drift","ok"])await check(mode);
