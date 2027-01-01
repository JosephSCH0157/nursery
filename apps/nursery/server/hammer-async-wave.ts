import {createHash} from "node:crypto";

import type {HammerFileReference,normalizeStudioRackRenderRequest} from "../scripts/hammer-studio-rack-render";
import {packAudio} from "./hammer-audio-wire";
import {waveLimit} from "./hammer-wave-file";

// Polls carry only a correlation digest. Reauthorize all inputs before every
// status call. Refreshed signed read URLs never become part of job identity.
export async function pollWave(url:string,token:string,metadata:NonNullable<ReturnType<typeof normalizeStudioRackRenderRequest>>,
  references:HammerFileReference[],previous:unknown,signal:AbortSignal,transport:typeof fetch) {
  const operation=createHash("sha256").update(JSON.stringify([metadata,references.map(({path,sha256,bytes})=>[path,sha256,bytes])])).digest("hex");
  if(previous!==undefined && previous!==operation)throw Error("Stale audio operation.");
  const cancel=new AbortController();
  const transferSignal=AbortSignal.any([signal,cancel.signal]);
  const send=(action:string,data:Record<string,unknown>={})=>transport(url+"/render/hammer-transfer",{
    method:"POST",headers:{authorization:"Bearer "+token,"content-type":action==="start"?"application/vnd.forge.hammer-async-audio-v1":"application/json"},
    redirect:"error",credentials:"omit",signal:transferSignal,body:JSON.stringify({action,operation,...data})});
  const response=previous?await send("status"):await send("start",{
    episode:metadata.workpiece_id,workspace:metadata.workspace_id,
    revision:metadata.final_audio_identity!.recording_revision_id,
    edit:{kind:"studio-v1",profile:"wave",metadata,references}});
  if([413,429].includes(response.status))return {response};
  if(!response.ok){await response.body?.cancel();throw Error("Worker not available.");}
  const state=await response.json();
  if(state.version!=="hammer-transfer-v1"||state.operation!==operation)throw Error("Operation conflict.");
  if(["accepted","input","mix"].includes(state.stage))return {response:Response.json({operation,stage:state.stage},{status:202,headers:{"cache-control":"no-store"}})};
  if(state.stage==="capacity")return {response:new Response(null,{status:413})};
  const receipt=state.receipt;
  if(state.stage!=="ready"||receipt?.kind!=="wave"||!Number.isSafeInteger(receipt.bytes)||
    receipt.bytes<44||receipt.bytes>waveLimit||!receipt.metadata?.exact_audio_receipt||
    receipt.sha256!==receipt.metadata.exact_audio_receipt.output?.contentHash||
    !/^[0-9a-f]{64}$/.test(receipt.sha256))throw Error("Incomplete audio result.");
  const {bytes,sha256}=receipt;
  const header=packAudio(receipt.metadata,Buffer.alloc(0));
  if(process.env.FORGE_MEDIA_CLOUD==="1"){
    // Preserve backpressure between the parser and the existing authenticated
    // WAV route. Each response contains at most eight 2 MiB native reads.
    // Even a full GiB needs only 64 calls under the 120/minute ceiling.
    let offset=0;
    const stream=new ReadableStream<Uint8Array>({
      start(c){c.enqueue(new Uint8Array(header));},
      async pull(c){
        signal.throwIfAborted();
        const end=Math.min(bytes,offset+16*1024**2);
        const part=await send("wave",{sha256,offset,length:end-offset});
        if(part.status!==206||part.headers.get("content-range")!=="bytes "+offset+"-"+(end-1)+"/"+bytes||
          part.headers.get("x-forge-sha256")!==sha256||part.headers.get("content-length")!==String(end-offset)||
          part.headers.has("content-encoding")||!part.body){
          await part.body?.cancel();throw Error("Wrong audio range.");
        }
        const reader=part.body.getReader();
        try{
          for(;;){
            const {done,value}=await reader.read();
            if(done)break;
            offset+=value.byteLength;
            if(offset>end)throw Error("Excess audio bytes.");
            c.enqueue(value);
          }
          if(offset!==end)throw Error("Short audio read.");
          if(end===bytes)c.close();
        }finally{await reader.cancel();}
      },
      cancel(){cancel.abort();}
    });
    return {response:new Response(stream,{headers:{"content-type":"application/octet-stream","content-length":String(bytes+header.length)}}),
      ack:async()=>{const done=await send("ack",{sha256});await done.body?.cancel();}};
  }
  const part=await send("wave",{sha256,offset:0});
  if(part.status!==206||part.headers.get("content-range")!=="bytes 0-"+(bytes-1)+"/"+bytes||
    part.headers.get("x-forge-sha256")!==sha256||part.headers.get("content-length")!==String(bytes)||
    part.headers.has("content-encoding")||!part.body){
    await part.body?.cancel();throw Error("Wrong audio range.");
  }
  const reader=part.body.getReader();
  let count=0;
  const stream=new ReadableStream<Uint8Array>({
    start(controller){controller.enqueue(new Uint8Array(header));},
    async pull(controller){
      try{
        signal.throwIfAborted();
        const chunk=await reader.read();
        if(chunk.done){
          if(count!==bytes)throw Error("Short audio read.");
          controller.close();
          return;
        }
        count+=chunk.value.length;
        if(count>bytes)throw Error("Excess audio bytes.");
        controller.enqueue(chunk.value);
      }catch(error){await reader.cancel().catch(()=>undefined);throw error;}
    },
    cancel(){return reader.cancel();}
  });
  return {response:new Response(stream,{headers:{"content-type":"application/octet-stream","content-length":String(bytes+header.length)}}),
    ack:async()=>{const done=await send("ack",{sha256});await done.body?.cancel();}};
}
