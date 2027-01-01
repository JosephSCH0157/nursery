import {promises as fs,openAsBlob} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import { request as requestHttp } from "node:http";
import { request as requestHttps } from "node:https";
import type { IncomingMessage } from "node:http";
import { buildHammerForgeFfmpegRequestHeaders, type HammerForgeFfmpegClientConfig } from "../../scripts/hammer-forge-ffmpeg-client";

// Node's built-in fetch has a separate five-minute deadline for response
// headers. A full render only sends headers after the output has been probed.
// Use the render deadline throughout, without automatic redirects or retries.
async function openVideo(client: HammerForgeFfmpegClientConfig, parts: readonly Uint8Array[], contentType:string, deadline?:number) {
  const url = new URL(client.baseUrl + "/render/background-effect");
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Invalid media worker protocol.");
  const request = url.protocol === "https:" ? requestHttps : requestHttp;
  const headers = buildHammerForgeFfmpegRequestHeaders(client, {
    "content-type": contentType,
    "content-length": String(parts.reduce((sum, part) => sum + part.byteLength, 0)),
  });
  const remaining=deadline===undefined ? 30*60_000 : Math.min(30*60_000,deadline-Date.now());
  if(remaining<=0)throw Error("Video attempt expired.");
  const signal = AbortSignal.timeout(remaining);
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const req = request(url, { method: "POST", headers, signal }, resolve);
    req.on("error", reject);
    for (const part of parts) if (part.byteLength) req.write(part);
    req.end();
  });
  try {
    if (response.statusCode === 413) throw new Error("This edit exceeds the media worker size limit. No master was registered.");
    if (response.statusCode !== 200) {
      let detail = "";
      for await (const chunk of response) {
        detail += chunk.toString("utf8");
        if (detail.length > 8192) break;
      }
      if (detail.includes("background_effect_audio_timeline_mismatch"))
        throw new Error("The audio master and video cuts have different lengths. Check the timeline and prepare the audio again.");
      throw new Error("Forge final video render failed (" + response.statusCode + ").");
    }
    const length = Number(response.headers["content-length"]);
    const encodedEvidence = response.headers["x-forge-render-evidence"];
    if (response.headers["content-type"] !== "video/mp4" || typeof encodedEvidence !== "string"
        || !Number.isSafeInteger(length) || length <= 0 || length > 1024 ** 3)
      throw new Error("Invalid video master response.");
    return {response,length,encodedEvidence,signal};
  } catch(error){response.destroy();throw error;}
}

export async function requestHammerVideoMaster(client: HammerForgeFfmpegClientConfig, parts: readonly Uint8Array[]) {
  const {response,length,encodedEvidence}=await openVideo(client,parts,"application/vnd.forge.background-v1");
  try {
    const output = Buffer.allocUnsafe(length);
    let cursor = 0;
    for await (const chunk of response) {
      if (cursor + chunk.length > length) throw new Error("Video master exceeds its declared length.");
      cursor += chunk.copy(output, cursor);
    }
    if (cursor !== length || !response.complete) throw new Error("Video master download was incomplete.");
    return { output, encodedEvidence };
  } finally {
    response.destroy();
  }
}


export async function requestHammerReferencedMaster(client: HammerForgeFfmpegClientConfig, envelope: Buffer,deadline:number) {
  if(envelope.length>1024**2 || !client.baseUrl.startsWith("https://"))throw Error("Invalid render references.");
  const {response,length,encodedEvidence,signal}=await openVideo(client,[envelope],"application/vnd.forge.hammer-references-v1",deadline);
  let dir:string|undefined;
  try{
    const {bavail,bsize}=await fs.statfs(tmpdir());
    if(bavail*bsize<length)throw Error("Insufficient download space.");
    dir=await fs.mkdtemp(join(tmpdir(),"hammer-delivery-"));
    const file=join(dir,"master.mp4");
    const handle=await fs.open(file,"wx",0o600);
    const hash=createHash("sha256");
    let size=0;
    try{
      for await(const part of response){
        signal.throwIfAborted();
        size+=part.length;
        if(size>length)throw Error("Excess video data.");
        hash.update(part);
        await handle.writeFile(part);
      }
    }finally{await handle.close();}
    const contentHash=hash.digest("hex");
    const evidence=JSON.parse(Buffer.from(encodedEvidence,"base64url").toString("utf8"));
    if(!response.complete || size!==length || evidence.output_sha256!==contentHash)
      throw Error("Video identity verification failed.");
    const folder=dir;
    return {output:await openAsBlob(file,{type:"video/mp4"}),encodedEvidence,contentHash,
      close:()=>fs.rm(folder,{recursive:true,force:true})};
  }catch(error){
    if(dir)await fs.rm(dir,{recursive:true,force:true});
    throw error;
  }finally{response.destroy();}
}