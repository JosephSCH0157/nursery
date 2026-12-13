/** Per-process bounds on buffers owned by active response readers. Completed
 * payload lifetimes belong to their acquisition/parser callers. */
export function createBoundedBodyReader(limits={active:8,bufferedBytes:512*1024*1024}) {
 let active=0,buffered=0;
 return async(response:Response,maxBytes:number,options:{signal?:AbortSignal;errorCode?:string;timeoutMs?:number}={}):Promise<Uint8Array<ArrayBuffer>>=>{
  const code=options.errorCode??"external_response_too_large";
  const signal=AbortSignal.any([options.signal??new AbortController().signal,AbortSignal.timeout(options.timeoutMs??30_000)]);
  let owned=0,admitted=false,reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
  let abort:()=>void=()=>{};
  const reserve=(bytes:number)=>{if(buffered+bytes>limits.bufferedBytes)throw new Error("external_response_capacity_unavailable");buffered+=bytes;owned+=bytes;};
  try {
   if(!Number.isSafeInteger(maxBytes)||maxBytes<=0)throw new Error("external_response_limit_invalid");
   if(active>=limits.active)throw new Error("external_response_capacity_unavailable");active++;admitted=true;
   if(Number(response.headers.get("content-length")??0)>maxBytes)throw new Error(code);
   if(!response.body)throw new Error(code);reader=response.body.getReader();
   abort=()=>{void reader?.cancel(signal.reason).catch(()=>{});};
   signal.addEventListener("abort",abort,{once:true});if(signal.aborted)abort();
   const chunks:Uint8Array[]=[];let size=0,filled=0;
   for(;;){signal.throwIfAborted();const next=await reader.read();signal.throwIfAborted();if(next.done)break;
    if(!(next.value instanceof Uint8Array)||next.value.byteLength>maxBytes-size)throw new Error(code);
    let offset=0;
    while(offset<next.value.byteLength){
     if(!chunks.length||filled===chunks[chunks.length-1]!.length){const allocated=Math.min(64*1024,maxBytes-size);reserve(allocated);chunks.push(new Uint8Array(allocated));filled=0;}
     const block=chunks[chunks.length-1]!;const copied=Math.min(block.length-filled,next.value.byteLength-offset);
     block.set(next.value.subarray(offset,offset+copied),filled);filled+=copied;offset+=copied;size+=copied;
    }
   }
   if(!size)throw new Error(code);
   // Account for the final copy while retained chunks are still live.
   reserve(size);const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){const used=Math.min(chunk.length,size-offset);bytes.set(chunk.subarray(0,used),offset);offset+=used;}chunks.length=0;
   return bytes;
  } finally {
   signal.removeEventListener("abort",abort);
   if(reader){void reader.cancel().catch(()=>{});try{reader.releaseLock();}catch{/* Cancellation is best effort after the stream is already closed. */}}
   else {try{void response.body?.cancel().catch(()=>{});}catch{/* Cancellation is best effort after the stream is already closed. */}}
   buffered-=owned;if(admitted)active--;
  }
 };
}
export const readBoundedResponse=createBoundedBodyReader();
export async function discardResponse(response:Response):Promise<void>{try{void response.body?.cancel().catch(()=>{});}catch{/* Cancellation is best effort after the stream is already closed. */}}
