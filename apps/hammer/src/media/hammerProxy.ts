import {tongsFetch} from "../lib/tongsFetch";
import type {HammerCanonicalPlayableMedia} from "../lib/hammerSourceDeskMediaApi";
import {hashLocalMediaInWorker} from "./verifyLocalMedia";

function wait(signal:AbortSignal){
  return new Promise<void>((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(signal.reason);};
    const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},3000);
    signal.addEventListener("abort",abort,{once:true});
    if(signal.aborted)abort();
  });
}

export async function loadEditingProxy(workspace:string,episode:string,media:HammerCanonicalPlayableMedia,
  signal:AbortSignal,fetcher=tongsFetch,verify=hashLocalMediaInWorker) {
  const nonce=crypto.randomUUID();
  const send=async(action:string,fields:Record<string,unknown>={})=>{
    const res=await fetcher("/tongs/workspaces/"+encodeURIComponent(workspace)+"/workpieces/"+encodeURIComponent(episode)+"/hammer/playable-media",{
      method:"POST",json:{canonical_recording_id:media.canonicalRecordingId,recording_revision_id:media.recordingRevisionId,
        source_sha256:media.sourceSha256,proxy:{nonce,action,...fields}},timeoutMs:25000,
      signal:action==="cancel"?undefined:signal});
    if(!res.ok) throw Error("Editing copy unavailable.");
    return res;
  };
  let started=false;
  try{
    signal.throwIfAborted();
    let status=await (await send("start")).json();
    started=true;
    while(!status.receipt){
      if(!["accepted","retrieving","audio","video","verifying"].includes(status.stage))throw Error("Editing copy stopped.");
      await wait(signal);
      status=await (await send("status")).json();
    }
    const {bytes,sha256,sourceHash,frames,fps,kind,width,height}=status.receipt;
    if(kind!=="proxy" || sourceHash!==media.sourceSha256 || !Number.isSafeInteger(bytes) || bytes<1 ||
       bytes>1024**3 || !/^[a-f0-9]{64}$/.test(sha256) || fps!==30 || width!==640 || height!==360 ||
       !Number.isSafeInteger(frames) || frames<=0 || (media.durationMs && Math.abs(frames*1000/30-media.durationMs)>1))
      throw Error("Editing copy doesn't match the recording.");
    const chunks:Blob[]=[];
    for(let offset=0;offset<bytes;){
      signal.throwIfAborted();
      const response=await send("read",{offset,sha256});
      const blob=await response.blob();
      if(!blob.size || blob.size>2097152 || blob.size+offset>bytes ||
          response.headers.get("x-forge-range")!=="bytes "+offset+"-"+(offset+blob.size-1)+"/"+bytes)
        throw Error("Incomplete editing copy.");
      offset+=blob.size;
      chunks.push(blob);
    }
    const file=new File(chunks,"preview.mp4",{type:"video/mp4"});
    if(await verify(file,signal,()=>{})!==sha256)throw Error("Editing copy verification failed.");
    await send("ack",{sha256});
    started=false;
    signal.throwIfAborted();
    return {url:URL.createObjectURL(file),durationSec:frames/30};
  }finally{
    if(started) void send("cancel").catch(()=>undefined);
  }
}
