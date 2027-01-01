// File-backed lane for an explicitly linear recording excerpt. Call only with
// server-resolved authority. Arbitrary filter graphs and input paths are never
// accepted. The caller owns the lease and acknowledges verified outputs.
import {createHash} from "node:crypto";
import {createReadStream,createWriteStream,promises as fs} from "node:fs";
import {pipeline} from "node:stream/promises";
import {Transform} from "node:stream";
import {join} from "node:path";
import {identifyMedia,mediaInputArgs} from "./media-input.mjs";
import {runMediaCommand} from "./media-command.mjs";

const hash=()=>createHash("sha256");
const requireOk=(condition,message)=>{if(!condition)throw Error(message);};
const natural=n=>Number.isSafeInteger(n)&&n>0;
const MiB=1024**2;
const profiles={proxy:[640,360],hd:[1280,720],fullhd:[1920,1080]};
const options=["-nostdin","-v","error","-xerror","-threads","2","-filter_threads","1"];
const output=["-c:v","libx264","-threads","2","-preset","ultrafast","-crf","20","-pix_fmt","yuv420p","-bf","0"];
const fmt=format=>mediaInputArgs({format});
const clock=30*60_000;
let active=null;
export async function hashFile(file,signal){
 const h=hash();
 for await(const chunk of createReadStream(file,{signal}))h.update(chunk);
 return h.digest("hex");
}
export async function stage(source,file,signal,report,options){
 const h=hash();
 let count=0;
 const limit=new Transform({transform(chunk,enc,done){
   count+=chunk.length;
   if(count>source.bytes)return done(Error("Source overflow"));
   h.update(chunk);
   report("retrieving",count,source.bytes);
   done(null,chunk);
 }});
 await pipeline(await source.open(signal),limit,createWriteStream(file,{flags:"wx",mode:0o600}),{signal});
 requireOk(count===source.bytes&&h.digest("hex")===source.sha256,"Source identity changed");
 const head=Buffer.alloc(Math.min(count,65536));
 const fd=await fs.open(file,"r");
 try{await fd.read(head,0,head.length,0);}finally{await fd.close();}
 return identifyMedia(head,options);
}
async function probe(path,format,signal){
 const raw=await runMediaCommand("ffprobe",["-v","error",...fmt(format),"-show_streams","-show_format","-of","json",path],30000,signal);
 return JSON.parse(raw.stdout);
}
async function decode(path,format,signal){
 await runMediaCommand("ffmpeg",[...options,...fmt(format),"-i",path,"-map","0:v?","-map","0:a?","-f","null","-"],clock,signal);
}
export async function processLinearMedia({source,edit,operation,scratchBytes,maxDuration=7200000,signal,report=()=>{},deliver}){
 requireOk(/^[a-f0-9]{64}$/.test(operation)&&natural(source?.bytes)&&/^[a-f0-9]{64}$/.test(source.sha256),"Invalid recording identity");
 const fullProxy=edit?.profile==="proxy" && edit.frames===undefined && edit.startFrame===0 && edit.fadeFrames===0;
 requireOk(edit?.kind==="linear-v1"&&["proxy","audio","hd","fullhd"].includes(edit.profile)&&
    Object.keys(edit).every(k=>["kind","profile","startFrame","frames","fadeFrames"].includes(k))&&
    Number.isSafeInteger(edit.startFrame)&&edit.startFrame>=0&&Number.isSafeInteger(edit.fadeFrames)&&edit.fadeFrames>=0&&
    (fullProxy || (natural(edit.frames)&&edit.frames+edit.startFrame<=216000&&edit.fadeFrames*2<=edit.frames)),
    "Unsupported linear edit");
 if(active)throw Error(active===operation?"Duplicate operation":"Media capacity busy");
 active=operation;
 let dir;
 try{
   signal.throwIfAborted();
   const {bavail,bsize}=await fs.statfs("/tmp");
   const proxy=edit.profile==="proxy",audioOnly=edit.profile==="audio";
   requireOk(natural(scratchBytes)&&scratchBytes<=bavail*bsize&&scratchBytes-source.bytes>MiB,"Insufficient reserved scratch");
   dir=await fs.mkdtemp("/tmp/hammer-file-");
   const original=join(dir,"original"),wav=join(dir,"audio.wav");
   const input=await stage(source,original,signal,report);
   const info=await probe(original,input.format,signal);
   const video=info.streams.filter(s=>s.codec_type==="video"),audio=info.streams.filter(s=>s.codec_type==="audio");
   requireOk(audio.length===1&&Number(audio[0].channels)<=2&&Math.abs(Number(audio[0].start_time||0))<=1/30,"Ambiguous or offset soundtrack");
   const frames=fullProxy ? Math.round(Number(video[0]?.duration)*30) : edit.frames;
   requireOk(natural(frames)&&frames<=216000&&frames*1000/30<=maxDuration,"Unsupported timeline span");
   if(fullProxy)requireOk(video.length===1 && video[0].codec_name==="h264" && audio[0].codec_name==="aac" &&
     ["30/1","60/1"].includes(video[0].avg_frame_rate) && Number(video[0].start_time)===0 &&
     Number(audio[0].start_time)===0 && Math.abs(Number(video[0].duration)-frames/30)<1e-5 &&
     Math.abs(Number(audio[0].duration)-frames/30)<1/48000, "Proxy requires matching track clocks");
   const wavSize=frames*6400+4096;
   const space=scratchBytes-source.bytes-wavSize;
   requireOk(space>MiB,"Insufficient reserved scratch");
   const start=edit.startFrame/30,seconds=frames/30,fade=edit.fadeFrames/30;
   requireOk(start+seconds<=Number(audio[0].duration??info.format.duration)+1/48000,"Audio span exceeds source");
   const ff=args=>runMediaCommand("ffmpeg",[...options,...args],clock,signal);
   const take=at=>["-ss",String(at),...mediaInputArgs(input),"-i",original];
   const finish=async(kind,file,format,meta)=>{
     const bytes=(await fs.stat(file)).size;
     report("verifying",0,1);
     await decode(file,format,signal);
     const sha256=await hashFile(file,signal);
     signal.throwIfAborted();
     await deliver({kind,bytes,sha256,sourceHash:source.sha256,operation,...meta},range=>createReadStream(file,{...range,signal}));
     report("verified",1,1);
   };
   report("audio",0,frames);
   const af=["aresample=48000","atrim=end_sample="+frames*1600,"asetpts=PTS-STARTPTS"];
   if(fade)af.push("afade=t=in:d="+fade,"afade=t=out:st="+(seconds-fade)+":d="+fade);
   await ff([...take(start),"-map","0:a:0","-af",af.join(","),"-ac","2","-c:a","pcm_s16le","-fs",String(wavSize),wav]);
   const wave=(await probe(wav,"wav",signal)).streams[0];
   requireOk(Number(wave.duration_ts)===frames*1600&&Number(wave.sample_rate)===48000,"Incomplete audio");
   if(!proxy)await finish("audio",wav,"wav",{samples:frames*1600});
   if(audioOnly)return;
   const v=video[0];
   requireOk(video.length===1&&!v.disposition?.attached_pic&&v.width*v.height<=4096*2160&&
     !v.side_data_list?.some(x=>x.rotation)&&[undefined,"1:1","N/A"].includes(v.sample_aspect_ratio)&&
     Number(v.start_time)===0&&Number(audio[0].start_time)===0&&
     ["30/1","60/1"].includes(v.avg_frame_rate)&&v.r_frame_rate===v.avg_frame_rate&&
     Number(v.nb_frames)===Math.round(Number(v.duration)*parseInt(v.avg_frame_rate,10))&&
     start+seconds<=Number(v.duration)+1e-6,
     "Unsupported video layout or source span");
   const [width,height]=profiles[edit.profile];
   const vf="setpts=PTS-STARTPTS,fps=30,scale="+width+":"+height+":force_original_aspect_ratio=decrease:force_divisible_by=2,pad="+width+":"+height+":(ow-iw)/2:(oh-ih)/2,setsar=1";
   // Only the video is segmented. Closed GOPs, no B frames, monotonically
   // regenerated 30 Hz timestamps and one continuous PCM track avoid AAC priming at joins.
   const raw=join(dir,"video.h264"),master=join(dir,"master.mp4");
   let written=0;
   for(let first=0;first<frames;){
     signal.throwIfAborted();
     const count=Math.min(1800,frames-first);
     const file=join(dir,"part.h264");
     const cap=Math.floor(space/2)-written;
     requireOk(cap>0,"Scratch exhausted");
     await ff([...take((edit.startFrame+first)/30),"-map","0:v:0","-vf",vf,"-frames:v",String(count),
       ...output,"-fs",String(cap),"-f","h264",file]);
     const size=(await fs.stat(file)).size;
     requireOk(size>0&&size<cap,"Video segment overflow");
     await pipeline(createReadStream(file),createWriteStream(raw,{flags:"a",mode:0o600}),{signal});
     await fs.unlink(file);
     written+=size;
     first+=count;
     report("video",first,frames);
   }
   await ff(["-fflags","+genpts","-r","30","-protocol_whitelist","file","-f","h264","-i",raw,
     ...fmt("wav"),"-i",wav,"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-fs",String(space-written),master]);
   const result=await probe(master,"mov",signal);
   const [picture,track]=result.streams;
   requireOk(picture.width===width&&picture.height===height&&picture.avg_frame_rate==="30/1"&&Number(picture.nb_frames)===frames&&
     [picture,track].every(s=>Math.abs(Number(s.start_time))<0.001&&Math.abs(Number(s.duration)-seconds)<1/30),
     "Incomplete video or audio synchronization");
   await finish(proxy?"proxy":"video",master,"mov",{frames,width,height,fps:30});
 }finally{
   try{if(dir)await fs.rm(dir,{recursive:true,force:true});}finally{active=null;}
 }
}
