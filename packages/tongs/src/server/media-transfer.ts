import {createHash,createHmac} from "node:crypto";

// Server-only. The caller derives actor from verified authentication, and
// resolves this description from the operation, never arbitrary browser JSON.
export type MediaIdentity={
  workspace:string;episode:string;key:string;revision:string;bytes:number;sha256:string;
  attempt?:string;runner?:string;epoch?:number;render?:string;job?:string;start?:number;
  purpose:"import"|"asset"|"video"|"wave"|"checkpoint"|"proxy";scope:string
};
type Receipt={hash:string;etag:string;bytes:number};
type Generation={id:string;operation:string;workpiece_id:string;byte_count:number;logical_key:string;
  scope:string;sha256:string;revision:string;phase:string;upload_id?:string;
  object_version?:string;part_receipts:Record<string,Receipt>};
type Transition=(args:{p_actor:string;p_operation:string;p_action:string;p_data:Record<string,unknown>},signal?:AbortSignal)=>Promise<Generation>;
type Options={endpoint:string;secret:string;scope:string;transition:Transition;transport?:typeof fetch;remoteDigest?:boolean};
const hash=(data:Uint8Array)=>createHash("sha256").update(data).digest("hex");
export const mediaPartBytes=8*1024**2;
const check=(ok:unknown)=>{if(!ok)throw Error("Unverified media transfer.");};
const writeable=(g:Generation)=>check(g.phase==="uploading"&&g.upload_id);

export function mediaTransfer(options:Options,actor:string,operation:string,media:MediaIdentity) {
 const url=new URL(options.endpoint);
 check(url.protocol==="https:"&&url.href===url.origin+"/transfer"&&options.secret.length>=48&&options.scope===media.scope);
 check(Number.isSafeInteger(media.bytes)&&media.bytes>0&&media.bytes<=10000*mediaPartBytes&&/^[a-f0-9]{64}$/.test(media.sha256));
 const parts=Math.ceil(media.bytes/mediaPartBytes);
 const step=async(action:string,extra:Record<string,unknown>={})=>{
  const g=await options.transition({p_actor:actor,p_operation:operation,p_action:action,p_data:{...media,...extra}});
  check(g.operation===operation&&g.logical_key===media.key&&g.byte_count===media.bytes&&g.workpiece_id===media.episode&&
    g.scope===media.scope&&g.sha256===media.sha256&&g.revision===media.revision);
  return g;
 };
 function grant(g:Generation,action:string,fields:Record<string,unknown>={}){
  const payload=Buffer.from(JSON.stringify({scope:media.scope,id:g.id,operation,episode:media.episode,
    bytes:media.bytes,digest:media.sha256,expires:Date.now()+60000,action,...fields})).toString("base64url");
  return "Bearer "+payload+"."+createHmac("sha256",options.secret).update(payload).digest("hex");
 }
 async function request(token:string,signal:AbortSignal,data?:Uint8Array){
  const res=await (options.transport??fetch)(url.href,{method:"POST",redirect:"error",credentials:"omit",
    headers:{authorization:token},body:data?new Uint8Array(data):undefined,
    signal:AbortSignal.any([signal,AbortSignal.timeout(90000)])});
  if(!res.ok){await res.body?.cancel();throw Error("Transfer needs reconciliation ("+res.status+").");}
  return res;
 }
 async function command(g:Generation,action:string,signal:AbortSignal,body?:Uint8Array,fields:Record<string,unknown>={}){
  const token=grant(g,action,{upload:g.upload_id,...fields,...(body?{hash:hash(body),size:body.length}:{})});
  const res=await request(token,signal,body);
  return await res.json() as {upload?:string;version?:string;aborted?:boolean;etag?:string;hash?:string;bytes?:number};
 }
 async function range(g:Generation,version:string,offset:number,size:number,signal:AbortSignal){
  check(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(size)&&size>0&&size<=mediaPartBytes&&offset+size<=media.bytes);
  const res=await request(grant(g,"read",{offset,size,version}),signal);
  if(res.status!==206||(res.headers.has("content-length")&&res.headers.get("content-length")!==String(size))||res.headers.has('content-encoding')||res.headers.get("x-generation")!==g.id||
   res.headers.get("content-range")!=="bytes "+offset+"-"+(offset+size-1)+"/"+media.bytes||!res.body){
    await res.body?.cancel();throw Error("Wrong media range.");
  }
  let bytes=0;
  return res.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
    transform(chunk,controller){bytes+=chunk.length;check(bytes<=size);controller.enqueue(chunk);},
    flush(){check(bytes===size);}
  }));
 }
 async function begin(signal:AbortSignal){
  signal.throwIfAborted();
  const g=await step("reserve");
  if(g.phase!=="reserved")return g;
  const {upload}=await command(g,"open",signal);
  check(upload);
  // Only the SQL winner may issue parts. A lost create response is not
  // proof of cancellation. Unbound uploads expire under bucket lifecycle.
  return step("open",{upload});
 }
 async function part(number:number,data:Uint8Array,signal:AbortSignal){
  check(Number.isInteger(number)&&number>0&&number<=parts&&data.length===Math.min(mediaPartBytes,media.bytes-(number-1)*mediaPartBytes));
  const g=await step("claim",{part:number,hash:hash(data)});writeable(g);
  const prior=g.part_receipts[number];
  if(prior){check(prior.hash===hash(data)&&prior.bytes===data.length);return;}
  const receipt=await command(g,"part",signal,data,{part:number});
  check(receipt.hash===hash(data)&&receipt.bytes===data.length&&receipt.etag);
  await step("part",{part:number,receipt});
 }
 async function finish(signal:AbortSignal){
  let g=await step("reserve");
  if(g.phase==="verified")return g.id;
  if(g.phase==="uploading")g=await step("seal");
  check(g.phase==="sealing");
  let {version}=await command(g,"inspect",signal);
  if(!version){
   const list=Array.from({length:parts},(_,i)=>({partNumber:i+1,etag:g.part_receipts[i+1]!.etag}));
   version=(await command(g,"complete",signal,Buffer.from(JSON.stringify(list)))).version;
  }
  if(!version)throw Error("Missing immutable version.");
  if(options.remoteDigest){
   const proof=await command(g,"digest",signal,undefined,{version});
   check(proof.version===version&&proof.hash===media.sha256&&proof.bytes===media.bytes);
  }else{
  const digest=createHash("sha256");
  for(let offset=0;offset<media.bytes;offset+=mediaPartBytes){
   const size=Math.min(mediaPartBytes,media.bytes-offset);
   const stream=await range(g,version,offset,size,signal);
   const reader=stream.getReader();let n=0;
   try{
    for(;;){const {done,value}=await reader.read();if(done)break;
     n+=value.length;check(n<=size);digest.update(value);}
   }finally{await reader.cancel();}
   check(n===size);
  }
  check(digest.digest("hex")===media.sha256);
  }
  signal.throwIfAborted();
  const verified=await step("verify",{version});
  check(verified.phase==="verified"&&verified.object_version===version);
  return verified.id;
 }
 return {
  begin,part,finish,
  async cancel(signal:AbortSignal){
   const g=await step("cancel");check(g.phase==="aborting");
   if(g.upload_id)check((await command(g,"abort",signal)).aborted);
   check(!(await command(g,"inspect",signal)).version);
   await step("aborted");
  },
  async read(offset:number,size:number,signal:AbortSignal){
   const g=await step("read");
   if(g.phase!=="verified"||!g.object_version)throw Error("No verified media.");
   return range(g,g.object_version,offset,size,signal);
  },
  // Random access avoids downloading previously committed parts on resume.
  async publish(source:(offset:number,size:number)=>Promise<Uint8Array>,signal:AbortSignal){
   const g=await begin(signal);
   if(g.phase==="uploading")for(let i=0;i<parts;i++){
    signal.throwIfAborted();
    if(!g.part_receipts[i+1]){
     const pos=i*mediaPartBytes;
     await part(i+1,await source(pos,Math.min(mediaPartBytes,media.bytes-pos)),signal);
    }
   }
   return finish(signal);
  }
 };
}
