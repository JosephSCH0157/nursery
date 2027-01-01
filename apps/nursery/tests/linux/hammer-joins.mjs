// Generate two distinct frames at every cut using a moving pattern and check
// decoded source/output correspondence on both sides of the minute join.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createReadStream,statSync,writeFileSync,readFileSync,readdirSync} from "node:fs";
import {randomBytes} from "node:crypto";
import {hashFile,processLinearMedia} from "/app/hammer-file.mjs";
const ff=(...args)=>execFileSync("ffmpeg",["-nostdin","-v","error","-threads","2","-filter_threads","1",...args]);
const video="/tmp/join.mp4";
ff("-f","lavfi","-i","testsrc2=size=640x360:rate=30:duration=62","-f","lavfi","-i",
   "sine=frequency=397:sample_rate=48000:duration=62","-c:v","libx264","-threads","2","-preset","ultrafast","-g","47","-c:a","aac",video);
const source={open:()=>createReadStream(video),sha256:await hashFile(video),bytes:statSync(video).size};
const request=()=>({source,operation:randomBytes(32).toString("hex"),signal:new AbortController().signal,scratchBytes:512*1024**2,
 edit:{kind:"linear-v1",profile:"hd",startFrame:7,frames:1830,fadeFrames:0}});
await assert.rejects(processLinearMedia({...request(),scratchBytes:1}),/Insufficient reserved scratch/);
await assert.rejects(processLinearMedia({...request(),edit:{...request().edit,blur:true}}),/Unsupported linear edit/);
const control=new AbortController();
await assert.rejects(processLinearMedia({...request(),signal:control.signal,report:stage=>{
  if(stage==="audio")setTimeout(()=>control.abort(),30);
}}),/cancelled|abort/i);
const files={audio:"/tmp/wave.wav",video:"/tmp/program.mp4"};
await processLinearMedia({...request(),deliver:async(receipt,open)=>{
 const parts=[];
 for await(const part of open())parts.push(part);
 writeFileSync(files[receipt.kind],Buffer.concat(parts));
 assert.equal(await hashFile(files[receipt.kind]),receipt.sha256);
}});
const frames=(file,first)=>ff("-i",file,"-vf","trim=start_frame="+first+":end_frame="+(first+8)+",scale=80:45",
 "-pix_fmt","gray","-vsync","0","-f","rawvideo","-");
const original=frames(video,1803),output=frames(files.video,1796),stride=80*45;
assert.equal(original.length,8*stride);assert.equal(output.length,original.length);
const nearest=[];
for(let i=0;i<8;i++){
 const errors=Array.from({length:8},(_,j)=>output.subarray(i*stride,(i+1)*stride)
   .reduce((total,x,k)=>total+Math.abs(x-original[j*stride+k]),0)/stride);
 nearest.push(errors.indexOf(Math.min(...errors)));
}
assert.deepEqual(nearest,[0,1,2,3,4,5,6,7]);
const samples=file=>ff("-ss","59.9","-i",file,"-map","0:a","-t","0.2","-ac","1","-ar","48000","-f","s16le","-");
const a=samples(files.audio),b=samples(files.video);
assert.equal(a.length,19200);assert.equal(b.length,a.length);
let dot=0,aa=0,bb=0;
for(let i=0;i<a.length;i+=2){const x=a.readInt16LE(i),y=b.readInt16LE(i);dot+=x*y;aa+=x*x;bb+=y*y;}
const corr=dot/Math.sqrt(aa*bb);
assert.ok(corr>.99);
assert.equal(await hashFile(video),source.sha256);
assert.ok(!readdirSync("/tmp").some(s=>s.startsWith("hammer-file-")));
console.log("Join verified",nearest,corr,readFileSync("/sys/fs/cgroup/memory.events","utf8"));
