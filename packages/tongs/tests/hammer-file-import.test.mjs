import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID,createHash} from "node:crypto";
import {TongsCommitService,createTongsCommitApiHandlerWithService} from "../dist/workpiece-commit-api.js";

test("Hammer import streams the exact original through authenticated Tongs and the reservation protocol",async t=>{
  const old=process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES;
  t.after(()=>{if(old===undefined)delete process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES;else process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES=old;});
  const actor=randomUUID(),workspace=randomUUID(),episode=randomUUID(),id=randomUUID();
  const bytes=Buffer.alloc(3145729,31);
  const sha=createHash("sha256").update(bytes).digest("hex");
  const details={operation_id:randomUUID(),original_filename:"camera.mp4",media_hash:sha,media_bytes:bytes.length,
    media_content_type:"video/mp4",hammer_version:"fixture",provenance:{source:"hammer.intake"}};
  const key="workpieces/"+episode+"/recordings/imports/"+details.operation_id+"/"+sha+".mp4";
  const calls=[];
  let reservation,object,corrupt=true,manifest;
  const service=Object.assign(Object.create(TongsCommitService.prototype),{
    bucket:"forge-workpieces",
    async authorizeWorkpieceRole(workpiece,role,token){
      assert.equal(workpiece,episode);assert.equal(role,"editor");assert.equal(token,"editor");
      return {userId:actor};
    },
    async getCradleOrThrow(){return {id:episode,workspace_id:workspace};},
    async assertWorkspaceRoleFromAccessToken(w,r,token){assert.deepEqual([w,r,token],[workspace,"editor","editor"]);},
    userClientFactory:()=>({schema:()=>({rpc:async(name,args)=>{
      calls.push(name);
      if(name==="reserve_hammer_recording_import"){
        const outcome=reservation?.state==="committed"?"duplicate":reservation?"resumable":"reserved";
        reservation??={...Object.fromEntries(Object.entries(args).map(([k,v])=>[k.slice(2),v])),id,imported_by:actor,state:"reserved"};
        assert.equal(reservation.storage_key,key);
        return {data:{outcome,import:reservation}};
      }
      if(name==="mark_hammer_recording_import_failure")return {data:{}};
      assert.equal(name,"finalize_hammer_recording_import");
      assert.equal(args.p_verified_media_hash,sha);
      assert.equal(args.p_verified_media_bytes,bytes.length);
      assert.equal(args.p_import_id,id);
      const outcome=reservation.state==="committed"?"duplicate":"committed";
      Object.assign(reservation,{state:"committed",verified_media_hash:sha,verified_media_bytes:bytes.length});
      return {data:{outcome,import:reservation}};
    }})}),
    fileStorage:()=>({from:()=>({
      async upload(k,file,opts){
        calls.push("upload");
        assert.equal(opts.upsert,false);assert.equal(k,key);
        assert.equal(opts.metadata.forge_user_authority.actor_user_id,actor);
        if(object)return {error:{message:"already exists"}};
        object=Buffer.from(await file.arrayBuffer());
        return {};
      },
      async createSignedUrl(k){assert.equal(k,key);return {data:{signedUrl:"https://storage.invalid/fixture"}};},
    })}),
    async loadManifestOrDefault(){return {files:{},pointers:{}};},
    async publishManifest(m){manifest=m;return {finalBytes:23,finalHash:"a".repeat(64)};},
    async upsertWorkpieceFile(){},
    supabase:{schema:()=>({from:()=>({update:()=>({eq:async()=>({})})})})},
  });
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    assert.equal(url,"https://storage.invalid/fixture");assert.equal(opts.redirect,"error");
    return new Response(corrupt?Buffer.alloc(bytes.length):object,{headers:{"content-type":"video/mp4"}});
  });
  const handle=createTongsCommitApiHandlerWithService(service);
  const send=(token="editor")=>handle(new globalThis.Request("https://app.invalid/tongs/workspaces/"+workspace+"/workpieces/"+episode+"/hammer/recording-import",{
    method:"POST",body:bytes,headers:{"x-forge-user-token":token,"content-type":"application/octet-stream","x-forge-recording":encodeURIComponent(JSON.stringify(details))},
  }));
  delete process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES;
  assert.equal((await send("")).status,401);
  assert.equal((await send()).status,503);
  process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES="1024";
  assert.equal((await send()).status,413);
  assert.deepEqual(calls,[]);
  process.env.FORGE_HAMMER_IMPORT_SCRATCH_BYTES=String(2*bytes.length);
  assert.equal((await send()).status,409);
  assert.ok(!calls.includes("finalize_hammer_recording_import"));
  corrupt=false;
  for(const outcome of ["committed","duplicate"]){
    const result=await send();
    const body=await result.json();
    assert.equal(result.status,200,JSON.stringify(body.error));
    assert.equal(body.data.outcome,outcome);
    assert.equal(body.data.manifest_projection,"projected");
    assert.equal(body.data.import.verified_media_hash,sha);
    assert.ok(manifest.files[reservation.media_path]);
    assert.deepEqual(object,bytes);
  }
  assert.equal(calls.filter(name=>name==="upload").length,2);
});
