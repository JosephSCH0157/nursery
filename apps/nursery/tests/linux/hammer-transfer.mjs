// Isolated Linux service test. Uses real bearer authentication, native sandbox,
// HTTP range delivery and media bytes. Only the Storage origin is simulated.
import assert from "node:assert/strict";
import {createReadStream,readFileSync,readdirSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {storageSource} from "/app/hammer-transfer.mjs";
import {Readable} from "node:stream";
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const token=()=>randomBytes(32).toString("hex");
const secret=token(),other=token(),origin="https://storage.invalid";
const episode=randomUUID(),workspace=randomUUID(),revision=randomUUID();
const path="recordings/imports/"+randomUUID()+"/camera.mp4";
const url=origin+"/storage/v1/object/sign/forge-workpieces/workpieces/"+episode+"/"+path+"?token=fixture";
const rate=Number(process.argv[2]);
assert.ok([30,60].includes(rate));
const file="/fixture/sync"+rate+".mp4";
const info=JSON.parse(readFileSync(file+".json"));
const source={...info,path,url};
for(const invalid of [url.replace(origin,"https://example.com"),url.replace(episode,randomUUID()),url+"&more=1",
  url.replace("https:","http:"),url.replace("token","x")]){
  assert.throws(()=>storageSource(origin,episode,{...source,url:invalid}));
}
Object.assign(process.env,{FORGE_FFMPEG_DISABLE_LISTEN:"1",FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT:secret,
 FORGE_FFMPEG_WORKER_SERVICE_TOKEN_CURRENT:other,FORGE_HAMMER_STORAGE_ORIGIN:origin,
 FORGE_HAMMER_FILE_ONLY:"1",FORGE_HAMMER_SCRATCH_BYTES:String(256*1024**2)});
const http=globalThis.fetch;
let reads=0;
globalThis.fetch=async(target,options)=>{
  assert.equal(String(target),url);
  assert.equal(options.redirect,"error");
  assert.equal(options.credentials,"omit");
  assert.equal(options.headers.authorization,undefined);
  reads++;
  return new Response(Readable.toWeb(createReadStream(file)),{headers:{"content-length":String(source.bytes)}});
};
const {server}=await import("/app/server.mjs");
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const endpoint="http://127.0.0.1:"+server.address().port;
const post=(payload,key=secret,route="/render/hammer-transfer")=>http(endpoint+route,{method:"POST",headers:{
  authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify(payload)});
const edit={kind:"linear-v1",profile:"proxy",startFrame:0,fadeFrames:0};
const job={workspace,episode,revision,source,edit,operation:token(),action:"start"};
async function waitFor(operation,stage) {
 for(let i=0;i<85;i++){
   await delay(900);
   const status=await post({operation,action:"status"});
   assert.equal(status.status,200);
   const data=await status.json();
   if(data.stage===stage)return data;
   assert.ok(!["failed","cancelled","complete"].includes(data.stage),"Unexpected state: "+data.stage);
 }
 throw Error("Timed out: "+stage);
}
try{
 assert.equal((await post(job,"invalid")).status,401);
 assert.equal((await post(job,secret,"/transcode/wav")).status,404);
 assert.equal((await post({...job,edit:{...edit,profile:"audio",frames:240}})).status,403);
 const first={...job,operation:token()};
 assert.equal((await post(first)).status,200);
 assert.equal((await post(first)).status,200);
 assert.equal((await post(job)).status,429);
 assert.equal((await post({...first,action:"status"},other)).status,404);
 assert.equal((await post({...first,action:"cancel"})).status,200);
 await waitFor(first.operation,"cancelled");
 assert.equal(reads,1);
 const corrupt={...job,operation:token(),source:{...source,sha256:token()}};
 assert.equal((await post(corrupt)).status,200);
 await waitFor(corrupt.operation,"failed");
 assert.equal((await post(job)).status,200);
 const {operation}=job;
 const {receipt}=await waitFor(operation,"ready");
 assert.deepEqual([receipt.width,receipt.height,receipt.frames,receipt.fps,receipt.sourceHash],[640,360,240,30,info.sha256]);
 const parts=[];
 for(let offset=0;offset<receipt.bytes;) {
   const r=await post({operation,action:"read",sha256:receipt.sha256,offset});
   assert.equal(r.status,206);
   const b=Buffer.from(await r.arrayBuffer());
   assert.ok(b.length>0 && b.length<=2*1024**2);
   assert.equal(r.headers.get("content-range"),"bytes "+offset+"-"+(offset+b.length-1)+"/"+receipt.bytes);
   parts.push(b);
   offset+=b.length;
 }
 const body=Buffer.concat(parts);
 assert.equal(sha(body),receipt.sha256);
 assert.equal((await post({operation,action:"ack",sha256:token()})).status,409);
 assert.equal((await post({operation,action:"ack",sha256:receipt.sha256})).status,200);
 await waitFor(operation,"complete");
 writeFileSync("/tmp/preview.mp4",body);
 for(const at of ["0.1","3.9","4.1","7.8"]){
   const pixels=file=>execFileSync("ffmpeg",["-nostdin","-v","error","-threads","2","-ss",at,"-i",file,
     "-frames:v","1","-vf","scale=64:36","-pix_fmt","rgb24","-f","rawvideo","-"]);
   const a=pixels(file),b=pixels("/tmp/preview.mp4");
   assert.equal(a.length,6912);assert.equal(a.length,b.length);
   assert.ok(a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0)/a.length<12);
 }

 assert.equal(sha(readFileSync(file)),info.sha256);
 assert.equal(reads,3);
 assert.ok(!readdirSync("/tmp").some(s=>s.startsWith("hammer-file-")));
 if(process.argv[3]==="playback")writeFileSync("/playback/preview"+rate+".mp4",body,{flag:"wx"});
 console.log("Verified proxy",rate,body.length,receipt.sha256);
} finally {server.closeAllConnections();server.close();}
