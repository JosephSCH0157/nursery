import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {TongsCommitService} from "../dist/workpiece-commit-api.js";

test("file-backed master checks scope, immutable Storage, readback, authorization and registration order",async t=>{
  const workspace=randomUUID(),episode=randomUUID(),userId=randomUUID();
  const path="hammer/render/studio-rack/"+episode+"/podcast--aaaabbbbcccc.wav";
  const key="workpieces/"+episode+"/"+path;
  const bytes=Buffer.alloc(65536,54),file=new Blob([bytes],{type:"audio/wav"});
  const sha256=createHash("sha256").update(bytes).digest("hex");
  const signal=new globalThis.AbortController().signal;
  let calls=[],corrupt=false,existing=false,revoked=false;
  const table={from(){return this;},select(){return this;},eq(){return this;},
    async single(){return {data:{hash_value:sha256,bytes:file.size,storage_key:key,storage_bucket:"forge-workpieces",path,workpiece_id:episode,content_type:file.type}};}};
  const writer=Object.assign(Object.create(TongsCommitService.prototype),{
    bucket:"forge-workpieces",
    supabase:{schema:()=>table},
    async authorizeWorkpieceRole(id,role,token){
      assert.equal(id,episode);assert.equal(role,"editor");
      if(token!=="editor" || (revoked && calls.includes("verify")))throw Error("denied");
      calls.push("auth");
      return {userId};
    },
    async getCradleOrThrow(){return {workspace_id:workspace,id:episode};},
    fileStorage(s){
      assert.equal(s,signal);
      return {from:()=>({
        async upload(name,data,opts){
          calls.push("upload");
          assert.equal(opts.upsert,false);assert.equal(name,key);assert.equal(data,file);
          assert.deepEqual(opts.metadata.forge_user_authority,{actor_user_id:userId,workspace_id:workspace});
          return {error:existing?{message:"already exists"}:null};
        },
        async createSignedUrl(name){assert.equal(name,key);return {data:{signedUrl:"https://storage.invalid/check"}};},
      })};
    },
    async upsertWorkpieceFile([row]){
      calls.push("registry");assert.equal(row.hash_value,sha256);assert.equal(row.bytes,file.size);
    },
    async loadManifestOrDefault(){return {files:{},pointers:{}};},
    async publishManifest(m){assert.ok(m.files[path]);calls.push("manifest");},
    async insertEvent(ev){assert.equal(ev.payload.actor_user_id,userId);calls.push("event");return {};},
  });
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    assert.equal(url,"https://storage.invalid/check");assert.equal(options.redirect,"error");
    calls.push("verify");
    return new Response(corrupt?Buffer.alloc(bytes.length):bytes,{headers:{"content-type":file.type}});
  });
  const commit=(token="editor",scope=workspace,name=path)=>writer.commitHammerWave(episode,scope,token,name,{file,sha256,signal,revalidate:async()=>{calls.push("revision");}},{});
  await assert.rejects(commit("viewer"),/denied/);
  await assert.rejects(commit("editor",randomUUID()),/scope/);
  await assert.rejects(commit("editor",workspace,"script/script.md"));
  assert.ok(!calls.includes("upload"));
  corrupt=true;
  await assert.rejects(commit(),/verification/);
  assert.ok(!calls.includes("registry"));
  calls=[];existing=true;corrupt=false;revoked=true;
  await assert.rejects(commit(),/denied/);
  assert.deepEqual(calls,["auth","upload","verify"]);
  revoked=false;calls=[];
  const receipt=await commit();
  assert.equal(receipt.bytes,file.size);
  assert.equal(receipt.hash,sha256);
  assert.deepEqual(calls,["auth","upload","verify","auth","revision","registry","manifest","event"]);
});
