import assert from "node:assert/strict";
import {createReadStream,readFileSync,statfsSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {processLinearMedia} from "/app/hammer-file.mjs";
const [name,profile,span]=process.argv.slice(2);
assert.match(name,/^(u30|u60|15|30|60)$/);
const key="/fixture/"+name+".mp4";
const info=JSON.parse(readFileSync(key+".json"));
const source={...info,open:()=>createReadStream(key)};
const operation=createHash("sha256").update(JSON.stringify([info,profile,span])).digest("hex");
const signal=new AbortController().signal;
const edit={kind:"linear-v1",profile,startFrame:3,frames:(Number(span)||info.seconds)*30-6,fadeFrames:3};
const read=path=>readFileSync("/sys/fs/cgroup/"+path,"utf8");
const cpu=()=>Number(read("cpu.stat").match(/usage_usec (\d+)/)[1]);
const free=()=>{const f=statfsSync("/tmp");return f.bavail*f.bsize;};
const space=free(),before=cpu(),start=Date.now();
let maxDisk=0,last=0,previous="";
const sampler=setInterval(()=>{maxDisk=Math.max(maxDisk,space-free());},200);
const receipts=[];
try{
 const report=(stage,n,total)=>{
   if(stage!==previous||Date.now()-last>60000){
     console.log(name,stage,n,total,"elapsed",Date.now()-start);
     previous=stage;last=Date.now();
   }
 };
 await processLinearMedia({source,operation,edit,signal,report,scratchBytes:Math.min(32*1024**3,space-1024**3),
   deliver:async(receipt,open)=>{
     const h=createHash("sha256");
     let size=0;
     for await(const chunk of open()){h.update(chunk);size+=chunk.length;}
     assert.equal(size,receipt.bytes);
     assert.equal(h.digest("hex"),receipt.sha256);
     receipts.push(receipt);
   }});
 assert.deepEqual(receipts.map(x=>x.kind),profile==="audio"?["audio"]:profile==="proxy"?["proxy"]:["audio","video"]);
 assert.ok(!readdirSync("/tmp").some(n=>n.startsWith("hammer-file-")));
 console.log("MEDIA_RESULT",JSON.stringify({name,profile,source:info,edit,receipts,elapsed:Date.now()-start,cpu_us:cpu()-before,
   maxDisk,peakBytes:Number(read("memory.peak")),events:read("memory.events")}));
}finally{clearInterval(sampler);}
