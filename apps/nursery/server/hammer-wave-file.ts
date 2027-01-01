import {createHash} from "node:crypto";
import {createReadStream,promises as fs} from "node:fs";

// Same one-GiB per-master transfer boundary as the file service. Never allocate
// an output-sized Buffer. Only the worker's actual stereo PCM format is valid.
export const waveLimit = 1024 ** 3;

export function waveLayout(head:Buffer,bytes:number) {
  if(bytes<=44 || bytes>waveLimit || head.length<44 || head.toString("ascii",0,4)!=="RIFF"
    || head.readUInt32LE(4)+8!==bytes || head.toString("ascii",8,16)!=="WAVEfmt "
    || head.readUInt32LE(16)!==16 || head.readUInt16LE(20)!==1 || head.readUInt16LE(22)!==2
    || head.readUInt32LE(24)!==48000 || head.readUInt32LE(28)!==192000
    || head.readUInt16LE(32)!==4 || head.readUInt16LE(34)!==16)throw Error("Unexpected WAV profile.");
  for(let i=36;i+8<=head.length;){
    const size=head.readUInt32LE(i+4);
    if(head.toString("ascii",i,i+4)==="data"){
      if(size%4 || size===0 || size+i+8!==bytes)throw Error("Incomplete WAV.");
      return {offset:i+8,durationMs:Math.round(size/192)};
    }
    i+=size+8+(size%2);
  }
  throw Error("No audio payload.");
}
// Only for internally generated FFmpeg float intermediates. Public master
// verification always calls waveLayout and requires signed PCM16.
function floatLayout(head:Buffer,bytes:number){
  if(bytes>2*waveLimit || head.length<68 || head.toString('ascii',0,4)!=='RIFF'
    || head.readUInt32LE(4)+8!==bytes || head.toString('ascii',8,16)!=='WAVEfmt '
    || head.readUInt32LE(16)!==40 || head.readUInt16LE(20)!==65534 || head.readUInt16LE(22)!==2
    || head.readUInt32LE(24)!==48000 || head.readUInt32LE(28)!==384000 || head.readUInt16LE(32)!==8
    || head.readUInt16LE(34)!==32 || head.readUInt16LE(36)!==22 || head.readUInt16LE(38)!==32
    || head.toString("hex",44,60)!=="0300000000001000800000aa00389b71")throw Error("Unexpected float layout.");
  for(let i=60;i+8<=head.length;){
    const size=head.readUInt32LE(i+4);
    if(head.toString("ascii",i,i+4)==="data"){
      if(!size || size%8 || size+i+8!==bytes)throw Error("Incomplete float output.");
      return {offset:i+8,durationMs:Math.round(size/384)};
    }
    i+=size+8+(size%2);
  }
  throw Error("Missing float output.");
}
export async function inspectWave(path:string,signal:AbortSignal,floating=false) {
  const fd=await fs.open(path,"r");
  const bytes=(await fd.stat()).size;
  const head=Buffer.alloc(Math.min(bytes,65536));
  try {await fd.read(head,0,head.length,0);} finally {await fd.close();}
  const {offset,durationMs}=floating?floatLayout(head,bytes):waveLayout(head,bytes);
  const hash=createHash("sha256");
  hash.update(head.subarray(0,offset));
  let count=offset,peak=0;
  for await(const chunk of createReadStream(path,{start:offset,signal})){
    if(chunk.length%(floating?4:2))throw Error("Invalid sample boundary.");
    hash.update(chunk);
    count+=chunk.length;
    if(floating){
      for(let i=0;i<chunk.length;i+=4)if(!Number.isFinite(chunk.readFloatLE(i)))throw Error("Nonfinite audio.");
    }else for(let i=0;i<chunk.length;i+=2)peak=Math.max(peak,Math.abs(chunk.readInt16LE(i)));
  }
  if(count!==bytes)throw Error("Wave size changed.");
  return {path,bytes,head,offset,stride:floating?8:4,sha256:hash.digest("hex"),durationMs,peak:peak ? 20*Math.log10(peak/32768) : null};
}
export type WaveReceipt=Awaited<ReturnType<typeof inspectWave>>;

export async function readAudioEnvelope(response:Response,total:number,signal:AbortSignal) {
  const reader=response.body?.getReader();
  if(!reader)throw Error("Missing master.");
  const abort=()=>void reader.cancel().catch(()=>undefined);
  signal.addEventListener("abort",abort,{once:true});
  let buffered:Uint8Array=new Uint8Array();
  async function read(size:number) {
    const out=Buffer.alloc(size);
    for(let i=0;i<size;){
      signal.throwIfAborted();
      if(!buffered.length) {
        const part=await reader!.read();
        if(part.done)throw Error("Missing receipt.");
        buffered=part.value;
      }
      const n=Math.min(buffered.length,size-i);
      out.set(buffered.subarray(0,n),i);
      buffered=buffered.subarray(n);
      i+=n;
    }
    return out;
  }
  const cancel=async()=>{signal.removeEventListener("abort",abort);await reader.cancel().catch(()=>undefined);};
  try{
    const length=(await read(4)).readUInt32BE(0);
    const bytes=total-length-4;
    if(length<2 || length>512*1024 || bytes<44 || bytes>waveLimit)throw Error("Invalid audio receipt.");
    const metadata:unknown=JSON.parse((await read(length)).toString("utf8"));
    const stream=new ReadableStream<Uint8Array>({
      async pull(controller){
        if(buffered.length){controller.enqueue(buffered);buffered=new Uint8Array();return;}
        const part=await reader.read();
        if(!part.done)controller.enqueue(part.value);
        else controller.close();
      },cancel,
    });
    return {metadata,stream,bytes,cancel};
  }catch(error){await cancel();throw error;}
}
