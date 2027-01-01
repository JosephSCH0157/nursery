// Server-side bridge for assemblePicture. Native code receives scratch paths
// only. A checkpoint is eligible for reuse after BOTH durable commits.
import {createHash} from "node:crypto";
import {open} from "node:fs/promises";
import {mediaTransfer,mediaPartBytes} from "./media-transfer.js";
type Frame={operation:string;start:number;end:number};
type Segment=Frame&{sha256:string;bytes:number};
type Lease={job:string;runner:string;epoch:number;attempt:string;actor:string;workspace:string;episode:string;revision:string};
type Fence=(fields:Record<string,unknown>,signal:AbortSignal)=>Promise<Partial<Segment>&{state?:string}>;
export function cloudCheckpoints(config:Parameters<typeof mediaTransfer>[0],lease:Lease,authority:Fence){
 const {job,runner,attempt,actor,epoch,revision,episode,workspace}=lease;
 function check(value:unknown):asserts value{if(!value)throw Error("Checkpoint verification failed.");}
 const fence=async(signal:AbortSignal,action:string,s?:Frame,proof?:Segment)=>{
  const limited=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
  limited.throwIfAborted();
  check(!s||(s.operation===revision&&Number.isSafeInteger(s.start)&&s.start>=0&&Number.isSafeInteger(s.end)&&s.end>s.start));
  let stop!:()=>void;
  const timeout=new Promise<never>((_,reject)=>{
   stop=()=>reject(Error("Checkpoint lease interrupted."));
   limited.addEventListener("abort",stop,{once:true});
  });
  try{return await Promise.race([timeout,authority({p_job:job,p_runner:runner,p_epoch:epoch,p_attempt:attempt,p_action:action,
   p_start:s?.start??null,p_end:s?.end??null,p_sha:proof?.sha256??null,p_bytes:proof?.bytes??null},limited)]);}
  finally{limited.removeEventListener("abort",stop);}
 };
 function transfer({start,bytes,sha256}:Segment,signal:AbortSignal){
  const id=createHash("sha256").update(job+":"+start).digest("hex").slice(0,32)
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,"$1-$2-$3-$4-$5");
  return mediaTransfer({...config,transition:args=>config.transition(args,signal)},actor,id,{purpose:"checkpoint",key:"workpieces/"+episode+"/media/checkpoint/"+id,
    scope:config.scope,bytes,sha256,episode,workspace,revision,job,runner,epoch,attempt,start});
 }
 return {
  async pulse(signal:AbortSignal){
   signal.throwIfAborted();
   check((await fence(signal,"pulse")).state==="active");
  },
  async lookup(s:Frame,signal:AbortSignal){
   signal.throwIfAborted();
   const proof=await fence(signal,"lookup",s);
   if(proof.end===null&&proof.bytes===null&&proof.sha256===null)return null;
   check(proof.end===s.end&&proof.bytes&&proof.sha256);
   return {...s,bytes:proof.bytes,sha256:proof.sha256};
  },
  async record(s:Segment,file:string,signal:AbortSignal){
   signal.throwIfAborted();
   check(s.operation===revision);
   const input=await open(file,"r");
   try{
    check((await input.stat()).size===s.bytes);
    await transfer(s,signal).publish(async(offset,n)=>{
     const b=Buffer.alloc(n);
     check((await input.read(b,0,n,offset)).bytesRead===n);
     return b;
    },signal);
    signal.throwIfAborted();
    check((await fence(signal,"record",s,s)).state==="active");
   }finally{await input.close();}
  },
  async retrieve(s:Frame,prior:Segment,file:string,signal:AbortSignal){
   signal.throwIfAborted();
   check(prior.operation===revision&&prior.start===s.start&&prior.end===s.end);
   const source=transfer(prior,signal),digest=createHash("sha256"),output=await open(file,"wx",0o600);
   try{
    for(let i=0;i<prior.bytes;i+=mediaPartBytes){
     const n=Math.min(mediaPartBytes,prior.bytes-i);
     const bytes=new Uint8Array(await new Response(await source.read(i,n,signal)).arrayBuffer());
     check(bytes.length===n);
     digest.update(bytes);
     await output.writeFile(bytes);
    }
    check(digest.digest("hex")===prior.sha256);
   }finally{await output.close();}
  }
 };
}
