import {createHmac} from "node:crypto";
import type {ReadHammerPlayableMediaResult} from "../workpiece-commit-api.js";

// Capability is derived afresh on each authorized request. No worker token,
// signed original URL or writable storage destination goes into a proxy receipt.
export function proxyConfigured() {
  const endpoint=process.env.FORGE_HAMMER_FILE_URL;
  const secret=process.env.FORGE_HAMMER_FILE_SERVICE_TOKEN;
  if(process.env.FORGE_HAMMER_PROXIES!=="1" || !endpoint || !secret || secret.length<32 ||
     [process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT,process.env.FORGE_FFMPEG_WORKER_SERVICE_TOKEN_CURRENT].includes(secret))return false;
  try {
    const target=new URL(endpoint);
    return target.protocol==="https:" && target.origin===endpoint &&
      ![process.env.FORGE_FFMPEG_BASE_URL,process.env.HAMMER_FORGE_FFMPEG_BASE_URL].some(x=>x&&new URL(x).origin===target.origin);
  }catch{return false;}
}
export async function proxyResponse(workspace:string,episode:string,source:ReadHammerPlayableMediaResult,
  params:unknown,signal:AbortSignal,actorToken:string,transport=fetch) {
  const failed=(status:number)=>Response.json({ok:false},{status,headers:{"cache-control":"no-store"}});
  if (!proxyConfigured() || !source.content_type.startsWith("video/mp4") ||
      !source.byte_size || !params || typeof params!=="object") return failed(409);
  const {action,nonce,sha256,offset}=params as Record<string,unknown>;
  if (typeof action!=="string" || !["start","status","cancel","read","ack"].includes(action) ||
      typeof nonce!=="string" || !/^[a-f0-9-]{36}$/.test(nonce)) return failed(400);
  const secret=process.env.FORGE_HAMMER_FILE_SERVICE_TOKEN!;
  const operation=createHmac("sha256",secret).update(JSON.stringify(["proxy-v1",actorToken,workspace,episode,
    source.canonical_recording_id,source.recording_revision_id,source.source_sha256,nonce])).digest("hex");
  const frame={operation,action,workspace,episode,revision:source.recording_revision_id,
    source:{url:source.url,path:source.media_path,sha256:source.source_sha256,bytes:source.byte_size},
    edit:{kind:"linear-v1",profile:"proxy",startFrame:0,fadeFrames:0}};
  const endpoint=new URL("/render/hammer-transfer",process.env.FORGE_HAMMER_FILE_URL);
  if (endpoint.protocol!=="https:" || endpoint.username || endpoint.password) return failed(503);
  try {
    const result=await transport(endpoint,{method:"POST",redirect:"error",
      headers:{authorization:"Bearer "+secret,"content-type":"application/json"},
      signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),
      body:JSON.stringify(action==="start"?frame:{operation,action,sha256,offset})});
    if (!result.ok) {await result.body?.cancel();return failed(result.status===429?429:409);}
    if (action==="read") {
      const bytes=Number(result.headers.get("content-length"));
      if(!Number.isSafeInteger(bytes)||bytes<1||bytes>2097152||result.status!==206||
        typeof sha256!=="string"||result.headers.get("x-forge-sha256")!==sha256){
        await result.body?.cancel();return failed(502);
      }
      return new Response(result.body,{headers:{"content-type":"application/octet-stream","cache-control":"no-store",
        "content-length":String(bytes),"x-forge-range":result.headers.get("content-range")??""}});
    }
    const reply=await result.json();
    if(reply.version!=="hammer-transfer-v1" || reply.operation!==operation) return failed(502);
    const receipt=reply.receipt;
    if(receipt && (receipt.operation!==operation || receipt.kind!=="proxy" || receipt.sourceHash!==source.source_sha256 ||
       receipt.width!==640 || receipt.height!==360 || receipt.fps!==30 ||
       source.duration_ms && Math.abs(source.duration_ms-receipt.frames*1000/30)>1))return failed(409);
    if(!["accepted","retrieving","audio","video","verifying","ready","complete","failed","cancelled"].includes(reply.stage) ||
       receipt && (!(Number.isSafeInteger(receipt.bytes)&&receipt.bytes>0&&receipt.bytes<=1024**3) ||
         !(Number.isSafeInteger(receipt.frames)&&receipt.frames>0&&receipt.frames<=216000) ||
         !/^[a-f0-9]{64}$/.test(receipt.sha256)))return failed(502);
    return Response.json({stage:reply.stage,receipt:receipt?{kind:"proxy",width:640,height:360,fps:30,
      bytes:receipt.bytes,sha256:receipt.sha256,frames:receipt.frames,sourceHash:receipt.sourceHash}:null},{headers:{"cache-control":"no-store"}});
  }catch{return failed(503);}
}
