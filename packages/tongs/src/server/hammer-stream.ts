import fsNode, { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";

let active = false;

// Staging is private to the authenticated Tongs process. No browser ever
// receives write permission to the canonical recording key.
export async function stageRecording<T>(stream: ReadableStream<Uint8Array>, bytes: number, hash: string, mime: string,
  signal: AbortSignal, publish: (file:Blob)=>Promise<T>) {
  const capacity=Number(process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES);
  if (active || !Number.isSafeInteger(capacity) || capacity<bytes || !Number.isSafeInteger(bytes) || bytes<=0)
    throw Object.assign(Error("Staging unavailable"),{code:active?"STAGE_BUSY":"STAGE_SPACE"});
  active=true;
  let dir:string|undefined;
  try {
    const {bavail,bsize}=await fs.statfs(tmpdir());
    if (bavail*bsize<capacity) throw Object.assign(Error("Insufficient import space"),{code:"STAGE_SPACE"});
    dir=await fs.mkdtemp(join(tmpdir(),"forge-recording-"));
    const path=join(dir,"original");
    const reader=stream.getReader();
    const abort=()=>{void reader.cancel().catch(()=>undefined);};
    signal.addEventListener("abort",abort,{once:true});
    try {
      const handle=await fs.open(path,"wx",0o600);
      try {
        const digest=createHash("sha256");
        let size=0;
        while(true) {
          signal.throwIfAborted();
          const part=await reader.read();
          if(part.done)break;
          size+=part.value.byteLength;
          if(size>bytes)throw Error("Recording size mismatch");
          digest.update(part.value);
          await handle.writeFile(part.value);
        }
        if(size!==bytes || digest.digest("hex")!==hash)throw Error("Recording identity mismatch");
      }finally{await handle.close();}
    }finally{
      signal.removeEventListener("abort",abort);
      await reader.cancel().catch(()=>undefined);
    }
    signal.throwIfAborted();
    return await publish(await fsNode.openAsBlob(path,{type:mime}));
  }finally{
    try{if(dir)await fs.rm(dir,{recursive:true,force:true});}finally{active=false;}
  }
}

// Re-read the immutable object, including after a lost upload acknowledgement.
// Never finalize from client-supplied metadata or an upload response alone.
export async function verifyRecordingStream(response: Response, bytes: number, hash: string, mime: string) {
  const reader = response.body?.getReader();
  if (!reader) return false;
  try {
    if (response.status !== 200 || response.headers.has("content-range") ||
        response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== mime ||
        (response.headers.has("content-length") && Number(response.headers.get("content-length")) !== bytes))
      return false;
    const digest = createHash("sha256");
    let size = 0;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.length;
      if (size > bytes) return false;
      digest.update(next.value);
    }
    return size === bytes && digest.digest("hex") === hash;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
