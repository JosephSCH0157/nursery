// Internal runner primitive only. Never forward native arguments, directories
// or checkpoint locations from an HTTP client. The caller owns staged inputs,
// a private empty scratch directory and an authenticated Tongs lease.
import {createReadStream,createWriteStream,promises as fs} from "node:fs";
import {pipeline} from "node:stream/promises";
import {setTimeout as wait} from "node:timers/promises";
import {join} from "node:path";
import {hashFile} from "./hammer-file.mjs";
import {runMediaCommand} from "./media-command.mjs";

const requireOk=value=>{if(!value)throw Error("Picture checkpoint validation failed.");};
const positive=n=>Number.isSafeInteger(n)&&n>0;
const hex=n=>typeof n==="string"&&/^[a-f0-9]{64}$/.test(n);
const stageLimit=1800000;
async function inspect(file,format,signal){
 const inspection=await runMediaCommand("ffprobe",["-v","error","-protocol_whitelist","file","-f",format,
   "-count_frames","-show_streams","-of","json",file],stageLimit,signal);
 return JSON.parse(inspection.stdout).streams;
}
export async function assemblePicture(options){
 const stop=new AbortController();
 const signal=AbortSignal.any([options.signal,stop.signal]);
 let pending;
 const pulse=()=>{
   signal.throwIfAborted();
   pending??=Promise.resolve().then(()=>options.checkpoint.pulse(signal)).finally(()=>{pending=undefined;});
   return pending;
 };
 await pulse();
 const timer=setInterval(()=>{if(!signal.aborted)void pulse().catch(()=>stop.abort());},30000);
 try{
   const master=await processPicture({...options,signal,pulse});
   clearInterval(timer);
   await pending;
   signal.throwIfAborted();
   return master;
 }finally{clearInterval(timer);stop.abort();await pending?.catch(()=>{});}
}
async function processPicture({args,operation,frames,width,height,dir,checkpoint,interval,
                                      scratch,outputLimit,signal,pulse}){
 requireOk(hex(operation)&&positive(frames)&&frames<=216000&&positive(interval)&&
   positive(outputLimit)&&positive(scratch)&&signal && args[0]==="background-effects-render.py"&&
   !args.some(v=>["--output","--picture-start","--picture-end","--picture-interval","--assemble-picture","--output-limit"].includes(v)));
 const joined=join(dir,"picture.h264"),master=join(dir,"master.mp4");
 const free=await fs.statfs(dir);
 requireOk(free.bavail*free.bsize>=scratch && scratch>outputLimit);
 let written=0, rendering, error, finished=false;
 const cancel=new AbortController();
 try{
 for(let start=0;start<frames;start+=interval){
   signal.throwIfAborted();
   const end=Math.min(start+interval,frames),file=join(dir,"part-"+start+".h264");
   const cap=Math.min(1024**3,Math.floor((scratch-written)/2),scratch-outputLimit-written);
   requireOk(positive(cap));
   const span={operation,start,end,width,height,fps:30};
   const prior=await checkpoint.lookup(span,signal);
   if(prior){
     requireOk(!rendering);
     requireOk(prior.end===end&&prior.operation===operation&&prior.start===start&&
        hex(prior.sha256)&&positive(prior.bytes)&&prior.bytes<cap);
     await checkpoint.retrieve(span,prior,file,signal);
   }else{
     if(!rendering){
       rendering=runMediaCommand("python",[...args,"--output",file,"--output-limit",String(cap),
         "--picture-start",String(start),"--picture-end",String(frames),"--picture-interval",String(interval)],
         stageLimit,AbortSignal.any([signal,cancel.signal])).then(rendered=>{
           const evidence=JSON.parse(rendered.stdout).evidence;
           requireOk(evidence.kernel===5&&evidence.frame_start===start&&evidence.frame_end===frames&&evidence.frame_count===frames-start);
         }).catch(e=>{error=e;}).finally(()=>{finished=true;});
     }else{
       await fs.writeFile(file+".next",String(cap),{flag:"wx",mode:0o600});
       await fs.rename(file+".next",file+".permit");
     }
     while(true){
       if(error)throw error;
       const done=finished;
       try{await fs.unlink(file+".ready");break;}
       catch(e){if(e.code!=="ENOENT"||done)throw error??e;}
       await wait(40);
     }
     if(end===frames){await rendering;if(error)throw error;}
   }
   const stat=await fs.lstat(file);
   requireOk(stat.isFile()&&stat.size>0&&stat.size<cap);
   const sha256=await hashFile(file,signal);
   if(prior)requireOk(prior.bytes===stat.size&&prior.sha256===sha256);
   const [picture,...rest]=await inspect(file,"h264",signal);
   // A raw elementary stream carries no container timebase. Count decoded
   // pictures here and require exactly 30 fps on the timestamped MP4 below.
   requireOk(!rest.length&&Number(picture.nb_read_frames)===end-start&&picture.width===width&&picture.height===height&&
     picture.has_b_frames===0&&picture.codec_name==="h264");
   if(!prior)await checkpoint.record({...span,bytes:stat.size,sha256},file,signal);
   await pipeline(createReadStream(file),createWriteStream(joined,{flags:start?"a":"wx",mode:0o600}),{signal});
   await fs.unlink(file);
   written+=stat.size;
 }
 }finally{cancel.abort();await rendering;}
 await pulse();
 await runMediaCommand("python",[...args,"--output",master,"--output-limit",String(outputLimit),
   "--assemble-picture",joined],stageLimit,signal);
 const [picture,track,...other]=await inspect(master,"mov",signal);
 requireOk(!other.length&&track?.codec_type==="audio"&&picture?.codec_type==="video"&&
   picture.width===width&&picture.height===height&&picture.avg_frame_rate==="30/1"&&
   Number(picture.nb_read_frames)===frames&&[picture,track].every(stream=>
     Math.abs(Number(stream.start_time))<0.001&&Math.abs(Number(stream.duration)-frames/30)<1/30));
 await runMediaCommand("ffmpeg",["-v","error","-nostdin","-xerror","-threads","2","-protocol_whitelist","file",
   "-f","mov","-enable_drefs","0","-use_absolute_path","0","-i",master,"-map","0:v","-map","0:a","-f","null","-"],stageLimit,signal);
 const bytes=(await fs.stat(master)).size;
 requireOk(bytes>0&&bytes<outputLimit);
 const sha256=await hashFile(master,signal);
 await pulse();
 return {file:master,bytes,sha256,frames,width,height,fps:30,operation};
}
