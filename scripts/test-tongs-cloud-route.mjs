// Browser -> real HTTP handler -> Miniflare private binding -> worker.
 // Only the access session, SQL functions and manifest writes are substituted here.
import {randomUUID,createHash} from "node:crypto";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {TongsCommitService,createTongsCommitApiHandlerWithService} from "../packages/tongs/dist/workpiece-commit-api.js";
import {isolatedR2} from "./test-forge-r2.mjs";
import {storageSource} from "../forge-ffmpeg/hammer-transfer.mjs";
const {tsImport}=createRequire(new URL("../apps/nursery/package.json",import.meta.url))("tsx/esm/api");
const {uploadCloudRecording}=await tsImport("../apps/hammer/src/lib/hammerCloudImport.ts",import.meta.url);

const actor=randomUUID(),workspace=randomUUID(),episode=randomUUID(),id=randomUUID();
const file=new File([Buffer.alloc(8388608+78,17)],"camera.mp4",{type:"video/mp4"});
const hash=createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
const fields={operation_id:randomUUID(),original_filename:file.name,media_hash:hash,media_bytes:file.size,
 media_content_type:file.type,hammer_version:"fixture",provenance:{source:"hammer.intake"}};
let reservation,g;
const service=Object.assign(Object.create(TongsCommitService.prototype),{
 bucket:"forge-workpieces",
 async authorizeWorkpieceRole(w,role,token){assert.equal(w,episode);assert.ok(["viewer","editor"].includes(role));assert.equal(token,"editor");return {userId:actor};},
 async getCradleOrThrow(){return {id:episode,workspace_id:workspace};},
 async assertWorkspaceRoleFromAccessToken(w,r,t){assert.deepEqual([w,r,t],[workspace,"editor","editor"]);},
 userClientFactory:()=>({schema:()=>({rpc:async(name,args)=>{
  if(name==="reserve_hammer_recording_import"){
    const outcome=reservation?.state==="committed"?"duplicate":reservation?"resumable":"reserved";
    reservation??={...Object.fromEntries(Object.entries(args).map(([k,v])=>[k.slice(2),v])),id,imported_by:actor,state:"reserved"};
    return {data:{outcome,import:reservation}};
  }
  assert.equal(name,"finalize_hammer_recording_import");
  assert.equal(g.phase,"verified");
  const outcome=reservation.state==="committed"?"duplicate":"committed";
  Object.assign(reservation,{state:"committed",verified_media_hash:hash,verified_media_bytes:file.size});
  return {data:{outcome,import:reservation}};
 }})}),
 async loadManifestOrDefault(){return {files:{},pointers:{}};},
 async publishManifest(){return {finalBytes:23,finalHash:"a".repeat(64)};},
 async upsertWorkpieceFile(){},
 async readWorkpieceFileMetadata(){return {storage_key:reservation.storage_key,storage_bucket:"forge-workpieces",content_type:file.type};},
 supabase:{schema:()=>({from:()=>({update:()=>({eq:async()=>({})})}),rpc:async(name,args)=>{
  assert.equal(args.p_actor,actor);
  if(name==="resolve_media_generation")return {data:g};
  assert.equal(name,"media_transition");assert.equal(args.p_operation,id);
  const {p_action:a,p_data:d}=args;
  g??={id:randomUUID(),phase:"reserved",operation:id,workpiece_id:episode,byte_count:file.size,sha256:hash,
    logical_key:reservation.storage_key,scope:d.scope,revision:d.revision,part_receipts:{}};
  if(a==="open"){g.upload_id=d.upload;g.phase="uploading";}
  if(a==="part"){assert.equal(d.generation,g.id);g.part_receipts[d.part]=d.receipt;}
  if(a==="seal"){assert.equal(Object.keys(g.part_receipts).length,2);g.phase="sealing";}
  if(a==="verify"){g.object_version=d.version;g.phase="verified";}
  return {data:structuredClone(g)};
 }})}
});
const handle=createTongsCommitApiHandlerWithService(service);
const post=(cloud,token="editor")=>handle(new Request("https://app.invalid/tongs/workspaces/"+workspace+"/workpieces/"+episode+"/hammer/recording-import",{
 method:"POST",headers:{"x-forge-user-token":token,"content-type":"application/json"},body:JSON.stringify({...fields,cloud})}));
const coordinate=async action=>{
 const res=await post(action);
 const payload=await res.json();
 assert.equal(res.status,200,JSON.stringify(payload.error));
 const raw=JSON.stringify(payload);
 assert.ok(!raw.includes(process.env.FORGE_MEDIA_KEY)&&!raw.includes("upload_id"));
 return payload.data;
};
await isolatedR2(async({config,browser})=>{
 const original=globalThis.fetch;
 Object.assign(process.env,{FORGE_MEDIA_ENDPOINT:config.endpoint,FORGE_MEDIA_KEY:config.secret,FORGE_MEDIA_SCOPE:config.scope,FORGE_MEDIA_CLOUD:"1"});
 const counts=[];
 globalThis.fetch=async(url,req)=>{
  url=String(url);assert.equal(url,config.endpoint);
  assert.equal(req.redirect,"error");
  const body=req.body instanceof Blob?Buffer.from(await req.body.arrayBuffer()):req.body;
  const headers={...req.headers,...(body?{"content-length":String(body.length)}:{})};
  if(req.body instanceof Blob)headers.origin="https://forge.invalid";
  counts.push(body?.length??0);
  return browser(url,{method:req.method,body,headers});
 };
 try{
  assert.equal((await post({action:"begin"},"")).status,401);
  const start=()=>uploadCloudRecording(file,AbortSignal.timeout(60000),undefined,coordinate);
  assert.equal((await start()).outcome,"committed");
  const total=counts.length;
  assert.equal((await start()).outcome,"duplicate");
  assert.equal(counts.length,total);
  const {url}=await service.createWorkpieceMediaUrl(episode,reservation.media_path,"camera.mp4",{userAccessToken:"editor"});
  const link=await browser(url,{method:"HEAD"});
  assert.equal(link.headers.get("content-type"),"video/mp4");
  assert.equal(link.headers.get("content-disposition"),'attachment; filename="camera.mp4"');
  const reference={url,path:reservation.media_path,bytes:file.size,sha256:hash};
  const open=ep=>storageSource("https://storage.invalid",ep,reference,u=>browser(u.href,{method:"GET"})).open(AbortSignal.timeout(10000));
  await assert.rejects(open(randomUUID()),/incomplete/);
  const digest=createHash("sha256");
  for await(const chunk of await open(episode))digest.update(chunk);
  assert.equal(digest.digest("hex"),hash);
  console.log("Verified private multipart HTTP route, replay, denied substitution and worker read",counts);
 }finally{globalThis.fetch=original;}
});
