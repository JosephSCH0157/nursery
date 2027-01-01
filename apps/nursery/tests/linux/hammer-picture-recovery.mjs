// Disposable Linux fault injection. The test parent models a remote checkpoint
// service. No file in the worker scratch directory is trusted after a crash.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,promises as fs} from "node:fs";
import {assemblePicture} from "/app/hammer-picture.mjs";
import {runMediaCommand} from "/app/media-command.mjs";
import {hashFile} from "/app/hammer-file.mjs";
const input="/fixture/sync60.mp4",audio="/tmp/program.wav",plan="/tmp/plan.json";
const ff=(...args)=>execFileSync("ffmpeg",["-v","error","-nostdin","-xerror","-threads","2",...args]);
ff("-i",input,"-map","0:a","-t","4","-ar","48000","-ac","2",audio);
const state=JSON.stringify({effect_kind:"none",timeline:{audioMix:"packaged",
 assets:[{format:"mov",path:input}],clips:[{start:0,end:120,offset:5,asset:-1}],
 layers:[{asset:0,start:15,end:111,offset:8,rect:[15,28,34,34],opacity:.7}],
 blends:[{start:50,end:72,offset:12}],dips:[{start:85,end:95}]}});
await fs.writeFile(plan,state);
const original=await hashFile(input);
const operation=createHash("sha256").update(JSON.stringify([original,await hashFile(audio),state,1280,720,30,5])).digest("hex");
const args=["background-effects-render.py","--input",input,"--audio",audio,"--plan",plan,
 "--width","1280","--height","720","--container","mov"];
const receipts=new Map();
let restored=0;
const checkpoint={
 lookup:async span=>receipts.get(span.start),
 async record(receipt,file){
   assert.ok(!receipts.has(receipt.start));
   const key="/tmp/"+receipt.sha256;
   await fs.copyFile(file,key,1);
   assert.equal(await hashFile(key),receipt.sha256);
   receipts.set(receipt.start,receipt);
 },
 async retrieve(span,prior,file){
   assert.equal(prior.operation,operation);
   await fs.copyFile("/tmp/"+prior.sha256,file,1);
   restored++;
 },
 async pulse(){}
};
async function attempt(fault){
 const dir=await fs.mkdtemp("/tmp/run-");
 const abort=new AbortController();
 let interrupted=false;
 const target=dir+(fault==="render"?"/part-60.h264":"/master.mp4");
 const timer=setInterval(()=>{
   if(fault&&existsSync(target)){
     interrupted=true;
     // The native launcher kills its own process group and waits for exit.
     abort.abort();
   }
 },2);
 try{
   const result=await assemblePicture({args,dir,operation,frames:120,width:1280,height:720,interval:60,
    scratch:256*1024**2,outputLimit:96*1024**2,signal:AbortSignal.any([abort.signal,AbortSignal.timeout(120000)]),checkpoint});
   assert.equal(fault,null);
   assert.equal(result.sha256,await hashFile(result.file));
   assert.equal(await hashFile(input),original);
   assert.equal(await fs.readFile(plan,"utf8"),state);
   return result;
 }catch(error){
   if(!fault||!interrupted||!abort.signal.aborted||error.statusCode!==409)throw error;
   console.log("Native process terminated during",fault,receipts.size,"saved");
 }finally{clearInterval(timer);}
}
await attempt("render");
assert.equal(receipts.size,1);
const first=receipts.get(0);
receipts.set(0,{...first,bytes:first.bytes+1});
await assert.rejects(attempt(null),/checkpoint validation/);
receipts.set(0,first);
await attempt("assembly");
assert.equal(receipts.size,2);
const recovered=await attempt(null);
const replay=await attempt(null);
assert.equal(recovered.sha256,replay.sha256);
assert.equal(restored,6);
const reference="/tmp/uninterrupted.mp4";
await runMediaCommand("python",[...args,"--output",reference],120000);
const pcm=file=>ff("-i",file,"-map","0:a","-f","s16le","-");
assert.deepEqual(pcm(reference),pcm(recovered.file));
// Independently encoded GOPs can differ slightly. Compare decoded luma at
// every frame, including the crossfade spanning the interruption at frame 60.
const pixels=file=>ff("-i",file,"-vf","scale=96:54","-pix_fmt","gray","-f","rawvideo","-");
const a=pixels(reference),b=pixels(recovered.file),size=96*54;
assert.equal(a.length,120*size);
assert.equal(b.length,a.length);
let peak=0;
for(let frame=0;frame<120;frame++){
 let sum=0;
 for(let i=frame*size;i<(frame+1)*size;i++)sum+=Math.abs(a[i]-b[i]);
 peak=Math.max(peak,sum/size);
}
assert.ok(peak<2,"Unexpected picture discontinuity "+peak);
console.log("Uninterrupted PCM match, peak frame mean luma delta",peak);
console.log("Verified resumed and replayed",JSON.stringify(recovered),await fs.readFile("/sys/fs/cgroup/memory.peak","utf8"));
