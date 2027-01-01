import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {stageRecording,verifyRecordingStream} from "../dist/server/hammer-stream.js";
import {proxyResponse} from "../dist/server/hammer-proxy.js";
const data=Buffer.alloc(5*1024**2+11,57);
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const hash=digest(data);
const signal=new globalThis.AbortController().signal;
const input=()=>new Blob([data]).stream();
const mime="video/mp4";

test("private import staging admits immutable matching bytes and releases on abort, overflow and publication failure",async()=>{
  const old=process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES;
  let published=0;
  const start=(stream=input(),n=data.length,h=hash,s=signal,commit=async file=>{
    published++;
    assert.equal(file.size,data.length);
    assert.equal(file.type,mime);
    assert.equal(digest(Buffer.from(await file.arrayBuffer())),hash);
    await assert.rejects(start(),/unavailable/);
    return true;
  })=>stageRecording(stream,n,h,mime,s,commit);
  try{
    delete process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES;
    await assert.rejects(start(),/unavailable/);
    process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES=String(10*1024**2);
    await assert.rejects(start(input(),data.length-1),/size mismatch/);
    await assert.rejects(start(input(),data.length+1),/identity mismatch/);
    await assert.rejects(start(input(),data.length,"c".repeat(64)),/identity mismatch/);
    await assert.rejects(start(input(),data.length,hash,globalThis.AbortSignal.abort()));
    await assert.rejects(start(input(),data.length,hash,signal,async()=>{throw Error("capacity");}),/capacity/);
    assert.equal(published,0);
    assert.equal(await start(),true);
    assert.equal(published,1);
  }finally{if(old===undefined)delete process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES;else process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES=old;}
});
test("signed streaming readback rejects partial, mislabeled, short, overlong or changed originals",async()=>{
  for(const [body,status,headers,pass] of [[data,200,{},true],[data,206,{},false],[data,200,{"content-range":"bytes 0-12/22"},false],
    [data,200,{"content-type":"audio/wav"},false],[data,200,{"content-length":"9"},false],
    [data.subarray(1),200,{},false],[Buffer.concat([data,data]),200,{},false],[Buffer.alloc(data.length),200,{},false]]){
    assert.equal(await verifyRecordingStream(new Response(body,{status,headers:{"content-type":mime,...headers}}),data.length,hash,mime),pass);
  }
});
test("proxy transfer is session and tenant bound, refuses stale metadata, returns no service material",async()=>{
  const workspace=randomUUID(),episode=randomUUID(),nonce=randomUUID();
  const media={source_sha256:hash,content_type:mime,byte_size:data.length,canonical_recording_id:randomUUID(),
    recording_revision_id:randomUUID(),url:"https://storage.invalid/never-return",duration_ms:8000,media_path:"recordings/file.mp4"};
  const keys=["FORGE_HAMMER_PROXIES","FORGE_HAMMER_FILE_SERVICE_TOKEN","FORGE_HAMMER_FILE_URL","FORGE_FFMPEG_BASE_URL"];
  const old=keys.map(k=>process.env[k]);
  const ids=[];
  const call=(ws,token,duration_ms=8000)=>proxyResponse(ws,episode,{...media,duration_ms},{nonce,action:"start"},signal,token,
    async(url,options)=>{
      assert.equal(url.origin,"https://file.invalid");
      assert.equal(options.redirect,"error");
      const {operation}=JSON.parse(options.body);
      ids.push(operation);
      return Response.json({stage:"ready",operation,version:"hammer-transfer-v1",receipt:{operation,
        sourceHash:hash,kind:"proxy",width:640,height:360,fps:30,frames:240,bytes:30,sha256:hash,private:media.url}});
    });
  try{
    Object.assign(process.env,{FORGE_HAMMER_PROXIES:"1",FORGE_HAMMER_FILE_SERVICE_TOKEN:randomUUID(),
      FORGE_HAMMER_FILE_URL:"https://file.invalid",FORGE_FFMPEG_BASE_URL:"https://file.invalid"});
    assert.equal((await call(workspace,"one")).status,409);
    process.env.FORGE_FFMPEG_BASE_URL="https://general.invalid";
    const result=await call(workspace,"one");
    assert.equal(result.status,200);
    assert.ok(!(await result.text()).includes("never-return"));
    assert.equal((await call(workspace,"two")).status,200);
    assert.equal((await call(randomUUID(),"one")).status,200);
    assert.equal(new Set(ids).size,3);
    assert.equal((await call(workspace,"one",9000)).status,409);
  }finally{keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});
