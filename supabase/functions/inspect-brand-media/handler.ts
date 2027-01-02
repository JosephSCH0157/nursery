import { storageReleasePauseResponse } from "../_shared/storage-release-pause.ts";

type Result = { data: unknown; error: unknown };
type Options = {auth:{persistSession:boolean;autoRefreshToken:boolean};global?:{headers?:Record<string,string>;fetch?:typeof fetch}};
type Client = {
 auth:{getUser(token:string):PromiseLike<{data:{user:{id:string}|null};error:unknown}>};
 schema(name:string):{rpc(name:string,args:Record<string,unknown>):PromiseLike<Result>};
 storage:{from(bucket:string):{createSignedUrl(key:string,expiresIn:number):PromiseLike<{data:{signedUrl:string}|null;error:unknown}>}};
};
type Dependencies = {readEnv(name:string):string|undefined;createClient(url:string,key:string,options:Options):Client;fetchImpl?:typeof fetch;timeoutMs?:number};
export const MAX_BRAND_VIDEO_BYTES=32*1024*1024;
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(status:number,body:unknown)=>Response.json(body,{status,headers:cors});
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const hex=(bytes:ArrayBuffer)=>[...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,"0")).join("");

/** Decoded bytes, finite block count, and abortable body reads. */
async function readBounded(response:Response,cap:number,signal:AbortSignal):Promise<ArrayBuffer>{
 const cancel=()=>{void response.body?.cancel().catch(()=>{});};
 if(Number(response.headers.get("content-length"))>cap){cancel();throw Error("inspection_response_size_limit");}
 if(!response.body)throw Error("inspection_response_missing");
 const reader=response.body.getReader();const blocks:Uint8Array[]=[];let block:Uint8Array|undefined,used=0,total=0;
 const abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener("abort",abort,{once:true});
 try{
  signal.throwIfAborted();
  while(true){const {done,value}=await reader.read();signal.throwIfAborted();if(done)break;
   if(value.byteLength>cap-total)throw Error("inspection_response_size_limit");
   let pos=0;while(pos<value.length){if(!block||used===block.length){block=new Uint8Array(Math.min(65536,cap-total));blocks.push(block);used=0;}const n=Math.min(block.length-used,value.length-pos);block.set(value.subarray(pos,pos+n),used);used+=n;pos+=n;total+=n;}
  }
  const output=new Uint8Array(total);let offset=0;for(const part of blocks){const n=Math.min(part.length,total-offset);output.set(part.subarray(0,n),offset);offset+=n;}return output.buffer;
 }catch(error){abort();throw error;}finally{signal.removeEventListener("abort",abort);reader.releaseLock();}
}

export function createBrandMediaInspector(deps:Dependencies){
 return async(request:Request):Promise<Response>=>{
  if(request.method==="OPTIONS")return new Response("ok",{headers:cors});
  const paused = storageReleasePauseResponse(deps.readEnv("FORGE_STORAGE_RELEASE_MODE"), cors);
  if (paused) return paused;
  if(request.method!=="POST")return json(405,{ok:false,error:{message:"POST required."}});
  const authorization=request.headers.get("authorization");const token=/^Bearer ([^\s,]+)$/.exec(authorization??"")?.[1];
  if(!token)return json(401,{ok:false,error:{message:"Authentication required."}});
  const url=deps.readEnv("SUPABASE_URL")??"",anon=deps.readEnv("SUPABASE_ANON_KEY")??"",key=deps.readEnv("SUPABASE_SERVICE_ROLE_KEY")??"";
  const probeUrl=(deps.readEnv("FORGE_FFMPEG_BASE_URL")??"").replace(/\/+$/,"");const probeToken=deps.readEnv("FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_CURRENT")?.trim()??"";
  if(!url||!anon||!key||!probeUrl||probeToken.length<32)return json(503,{ok:false,retryable:true,error:{message:"Canonical media inspection is temporarily unavailable."}});
  const network=deps.fetchImpl??fetch;
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(Math.min(deps.timeoutMs??60000,60000))]);
  let rpcSignal=signal;
  const rpcFetch:typeof fetch=(input,init)=>network(input,{...init,signal:AbortSignal.any([rpcSignal,...(init?.signal?[init.signal]:[])])});
  let service:Client|undefined,claim:{worker:string;revision:string;actor:string}|undefined;
  // Unknown remote outcomes retain their fixed lease until expiry. HTTP abort
  // alone does not prove that the remote native process stopped.
  let uncertain=false;
  try{
   const caller=deps.createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization!},fetch:rpcFetch}});
   const authenticated=await caller.auth.getUser(token);
   if(authenticated.error||!authenticated.data.user?.id)return json(401,{ok:false,error:{message:"Authentication required."}});
   const body=record(await readBounded(new Response(request.body),4096,signal).then(bytes=>JSON.parse(new TextDecoder().decode(bytes))).catch(()=>null));const revisionId=body?.revision_id;
   if(typeof revisionId!=="string"||!revisionId)return json(400,{ok:false,error:{message:"revision_id is required."}});
   const allowed=await caller.schema("tongs").rpc("get_brand_asset_revision_for_inspection",{p_revision_id:revisionId});
   if(allowed.error||!record(allowed.data))return json(404,{ok:false,error:{message:"Brand asset revision is unavailable."}});
   service=deps.createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:rpcFetch}});
   const actorId=authenticated.data.user.id,workerId=crypto.randomUUID();
   const args={p_revision_id:revisionId,p_actor_id:actorId,p_worker_id:workerId};
   const admitted=await service.schema("tongs").rpc("claim_brand_video_inspection",args);
   const admission=record(admitted.data),revision=record(admission?.revision);
   if(!admitted.error&&admission?.acquired===false)return json(429,{ok:false,retryable:true,error:{message:"Video inspection is busy. Retry shortly."}});
   if(admitted.error||!admission||!revision||revision.id!==revisionId)return json(409,{ok:false,retryable:true,error:{message:"This brand video cannot be inspected yet."}});
   if(admission.already_finalized===true&&revision.state==="ready"&&revision.inspection_verified_at)return json(200,{ok:true,disposition:"already_finalized",revision});
   if(admission.acquired!==true)return json(429,{ok:false,retryable:true,error:{message:"Video inspection is busy. Retry shortly."}});
   claim={worker:workerId,revision:revisionId,actor:actorId};
   const expected=admission.expected_bytes;
   if(typeof expected!=="number"||!Number.isSafeInteger(expected)||expected<1||expected>MAX_BRAND_VIDEO_BYTES||typeof revision.storage_bucket!=="string"||typeof revision.storage_key!=="string"||typeof revision.inspection_object_id!=="string"||typeof revision.inspection_object_version!=="string")return json(409,{ok:false,error:{message:"Invalid inspection object."}});
   signal.throwIfAborted();
   const signed=await caller.storage.from(revision.storage_bucket).createSignedUrl(revision.storage_key,60);
   if(signed.error||!signed.data)return json(503,{ok:false,retryable:true,error:{message:"Storage readback could not be completed."}});
   const signedUrl=new URL(signed.data.signedUrl);
   if(signedUrl.origin!==new URL(url).origin||!signedUrl.pathname.startsWith("/storage/v1/object/sign/"))throw Error("inspection_storage_origin_invalid");
   const downloadSignal=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
   const stored=await network(signedUrl,{signal:downloadSignal,redirect:"error"});
   if(!stored.ok){void stored.body?.cancel().catch(()=>{});throw Error("inspection_storage_unavailable");}
   const bytes=await readBounded(stored,expected,downloadSignal);
   if(bytes.byteLength!==expected)throw Error("inspection_object_size_changed");
   const digest=hex(await crypto.subtle.digest("SHA-256",bytes));
   const recheck=await service.schema("tongs").rpc("recheck_brand_video_inspection",args);const pinned=record(recheck.data);
   if(recheck.error||pinned?.inspection_object_id!==revision.inspection_object_id||pinned?.inspection_object_version!==revision.inspection_object_version)return json(409,{ok:false,error:{message:"Inspection authority changed."}});
   signal.throwIfAborted();uncertain=true;
   const probeSignal=AbortSignal.any([signal,AbortSignal.timeout(35000)]);
   const response=await network(`${probeUrl}/probe/media`,{method:"POST",signal:probeSignal,redirect:"error",headers:{authorization:`Bearer ${probeToken}`,"content-type":"application/octet-stream","x-forge-brand-inspection":"1","x-file-name":revision.storage_key.split("/").at(-1)??"brand-video"},body:bytes});
   const probe=record(JSON.parse(new TextDecoder().decode(await readBounded(response,65536,probeSignal))));const inspection=record(probe?.inspection);
   if(!response.ok||probe?.ok!==true)return json(503,{ok:false,retryable:true,error:{message:"Video inspection could not be completed."}});
   const width=inspection?.width,height=inspection?.height,duration=inspection?.duration_ms,hasAudio=inspection?.has_audio;
   if(typeof width!=="number"||!Number.isInteger(width)||width<=0||typeof height!=="number"||!Number.isInteger(height)||height<=0||typeof duration!=="number"||!Number.isSafeInteger(duration)||duration<0||typeof hasAudio!=="boolean")return json(502,{ok:false,error:{message:"Video inspection returned incomplete metadata."}});
   uncertain=false;
   const finalized=await service.schema("tongs").rpc("complete_brand_video_inspection",{...args,p_object_id:revision.inspection_object_id,p_object_version:revision.inspection_object_version,p_content_hash:digest,p_bytes:bytes.byteLength,p_width:width,p_height:height,p_duration_ms:duration,p_has_audio:hasAudio});
   if(finalized.error)return json(409,{ok:false,retryable:true,error:{message:"The inspected revision could not be finalized."}});
   return json(200,{ok:true,disposition:"inspected_and_finalized",revision:finalized.data,inspection:{implementation:inspection?.implementation??"forge-ffprobe-json-v1",storage_revision_id:revisionId}});
  }catch{return json(503,{ok:false,retryable:true,error:{message:"Brand video inspection is temporarily unavailable."}});}
  finally{
   if(claim&&!uncertain&&service){rpcSignal=AbortSignal.timeout(5000);try{await service.schema("tongs").rpc("release_brand_video_inspection",{p_worker_id:claim.worker,p_revision_id:claim.revision,p_actor_id:claim.actor});}catch{/* Fixed expiry recovers failed cleanup. */}}
  }
 };
}
