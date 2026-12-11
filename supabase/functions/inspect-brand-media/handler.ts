type Result = { data: unknown; error: unknown };
type Client = {
  auth: { getUser(token: string): PromiseLike<{data:{user:{id:string}|null};error:unknown}> };
  schema(name: string): {rpc(name:string,args:Record<string,unknown>):PromiseLike<Result>};
  storage: {from(bucket:string):{download(key:string):PromiseLike<{data:Blob|null;error:unknown}>}};
};
type Dependencies = {
  readEnv(name:string):string|undefined;
  createClient(url:string,key:string,options: {auth:{persistSession:boolean;autoRefreshToken:boolean};global?:{headers:Record<string,string>}}):Client;
  fetchImpl?: typeof fetch;
};
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(status:number,body:unknown)=>Response.json(body,{status,headers:cors});
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const hex=(bytes:ArrayBuffer)=>[...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,"0")).join("");

export function createBrandMediaInspector(deps:Dependencies) {
 return async (request:Request):Promise<Response>=>{
  if(request.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(request.method!=="POST")return json(405,{ok:false,error:{message:"POST required."}});
  const authorization=request.headers.get("authorization");
  const token=/^Bearer ([^\s,]+)$/.exec(authorization??"")?.[1];
  if(!token)return json(401,{ok:false,error:{message:"Authentication required."}});
  const url=deps.readEnv("SUPABASE_URL")??"",anon=deps.readEnv("SUPABASE_ANON_KEY")??"";
  const key=deps.readEnv("SUPABASE_SERVICE_ROLE_KEY")??"";
  const probeUrl=(deps.readEnv("FORGE_FFMPEG_BASE_URL")??"").replace(/\/+$/,"");
  const probeToken=deps.readEnv("FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_CURRENT")?.trim()??"";
  if(!url||!anon||!key||!probeUrl||probeToken.length<32)return json(503,{ok:false,retryable:true,error:{message:"Canonical media inspection is temporarily unavailable."}});
  try {
   const caller=deps.createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization!}}});
   const authenticated=await caller.auth.getUser(token);
   if(authenticated.error||!authenticated.data.user?.id)return json(401,{ok:false,error:{message:"Authentication required."}});
   const body=record(await request.json().catch(()=>null));const revisionId=body?.revision_id;
   if(typeof revisionId!=="string"||!revisionId)return json(400,{ok:false,error:{message:"revision_id is required."}});
   const allowed=await caller.schema("tongs").rpc("get_brand_asset_revision_for_inspection",{p_revision_id:revisionId});
   if(allowed.error||!record(allowed.data))return json(404,{ok:false,error:{message:"Brand asset revision is unavailable."}});
   // Privileged construction and object pinning occur only after verified caller
   // identity and caller-scoped workspace authority. SQL rechecks current scope.
   const service=deps.createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
   const actorId=authenticated.data.user.id;
   const begin=()=>service.schema("tongs").rpc("begin_brand_video_inspection",{p_revision_id:revisionId,p_actor_id:actorId});
   const admitted=await begin();const revision=record(admitted.data);
   if(admitted.error||!revision||revision.id!==revisionId)return json(409,{ok:false,error:{message:"This brand video cannot be inspected."}});
   if(revision.state==="ready"&&revision.inspection_verified_at)return json(200,{ok:true,disposition:"already_finalized",revision});
   if((revision.state!=="pending"&&!(revision.state==="ready"&&!revision.inspection_verified_at))||typeof revision.storage_bucket!=="string"||typeof revision.storage_key!=="string"||typeof revision.inspection_object_id!=="string"||typeof revision.inspection_object_version!=="string")return json(409,{ok:false,error:{message:"This brand asset is not awaiting inspection."}});
   const stored=await caller.storage.from(revision.storage_bucket).download(revision.storage_key);
   if(stored.error||!stored.data)return json(503,{ok:false,retryable:true,error:{message:"Storage readback could not be completed."}});
   const bytes=await stored.data.arrayBuffer();const digest=hex(await crypto.subtle.digest("SHA-256",bytes));
   // Reject revocation, staleness or object substitution before native work.
   const recheck=await begin();const pinned=record(recheck.data);
   if(recheck.error||pinned?.inspection_object_id!==revision.inspection_object_id||pinned?.inspection_object_version!==revision.inspection_object_version)return json(409,{ok:false,error:{message:"Inspection authority changed."}});
   const response=await (deps.fetchImpl??fetch)(`${probeUrl}/probe/media`,{method:"POST",headers:{authorization:`Bearer ${probeToken}`,"content-type":"application/octet-stream","x-file-name":revision.storage_key.split("/").at(-1)??"brand-video"},body:bytes});
   const probe=record(await response.json().catch(()=>null));const inspection=record(probe?.inspection);
   const width=inspection?.width,height=inspection?.height,duration=inspection?.duration_ms,hasAudio=inspection?.has_audio;
   if(!response.ok||probe?.ok!==true)return json(503,{ok:false,retryable:true,error:{message:"Video inspection could not be completed."}});
   if(typeof width!=="number"||!Number.isInteger(width)||width<=0||typeof height!=="number"||!Number.isInteger(height)||height<=0||typeof duration!=="number"||!Number.isSafeInteger(duration)||duration<0||typeof hasAudio!=="boolean")return json(502,{ok:false,error:{message:"Video inspection returned incomplete metadata."}});
   const finalized=await service.schema("tongs").rpc("finalize_inspected_brand_video",{p_revision_id:revisionId,p_actor_id:actorId,p_object_id:revision.inspection_object_id,p_object_version:revision.inspection_object_version,p_content_hash:digest,p_bytes:bytes.byteLength,p_width:width,p_height:height,p_duration_ms:duration,p_has_audio:hasAudio});
   if(finalized.error)return json(409,{ok:false,retryable:true,error:{message:"The inspected revision could not be finalized."}});
   return json(200,{ok:true,disposition:"inspected_and_finalized",revision:finalized.data,inspection:{implementation:inspection?.implementation??"forge-ffprobe-json-v1",storage_revision_id:revisionId}});
  }catch{return json(503,{ok:false,retryable:true,error:{message:"Brand video inspection is temporarily unavailable."}});}
 };
}
