import {test} from "node:test";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";
import {inspectHammerInput,repairHammerInput} from "../server/tongs/hammer-metadata-repair";

test("only decoded authorized input bytes may repair missing metadata, with safe lost-ack replay",async()=>{
  const bytes = await sharp({create:{width:1536,height:1024,channels:3,background:"blue"}}).png().toBuffer();
  const hash = createHash("sha256").update(bytes).digest("hex");
  const worker = {} as Parameters<typeof inspectHammerInput>[3];
  await assert.rejects(inspectHammerInput(bytes,"image/png","a".repeat(64),worker),/Changed/);
  await assert.rejects(inspectHammerInput(bytes,"image/jpeg",hash,worker),/Ambiguous/);
  const partial = bytes.subarray(0,bytes.length-180);
  await assert.rejects(inspectHammerInput(partial,"image/png",createHash("sha256").update(partial).digest("hex"),worker));
  const scope = {workspace:"w",workpiece:"piece",asset:"id",bucket:"forge-workpieces",path:"intro.png",kind:"image_map_candidate_image",
    hash,key:"workpieces/piece/intro.png",mime:"image/png",bytes:bytes.length,original:{width:1536,height:null,duration_ms:null,has_duration:false}};
  const asset = {width:1536,height:null as number|null,metadata_json:{},storage_bucket:scope.bucket,path:scope.path,storage_key:scope.key,
    content_hash:hash,bytes:scope.bytes,asset_kind:scope.kind,mime_type:scope.mime};
  const calls:unknown[]=[];
  let role="editor";
  const db = {
    from(table:string) {
      const query = {select:()=>query,eq:()=>query,in:()=>query,single:async()=>({data:table==="assets"?asset:{role}})};
      return query;
    },
    async rpc(name:string,args:Record<string,unknown>) {
      if(name==="require_account_admission")return {};
      if(name==="resolve_canonical_asset_authority")return {data:{canonical_asset_id:"id",state:"ready",intrinsic_width:1536,intrinsic_height:1024}};
      assert.equal(name,"repair_missing_asset_metadata");
      assert.equal(args.p_actor,"actor");
      assert.deepEqual(args.p_measured,{width:1536,height:1024});
      calls.push(args);asset.height=1024;
      return {data:calls.length===1?null:"operation"};
    }
  };
  const service = {schema:()=>db,auth:{getUser:async()=>({data:{user:{id:"actor"}}})},
    storage:{from:()=>({download:async()=>({data:new Blob([new Uint8Array(bytes)])})})}} as unknown as Parameters<typeof repairHammerInput>[0];
  const repair=()=>repairHammerInput(service,"fixture",scope,"operation",worker);
  role="viewer"; await assert.rejects(repair(),/Editor/);
  role="editor"; asset.storage_key="workpieces/other/intro.png"; await assert.rejects(repair(),/relationship/);
  asset.storage_key=scope.key;
  await assert.rejects(repair(),/acknowledged/);
  assert.equal(await repair(),"operation");
  assert.deepEqual(calls[0],calls[1]);
  asset.height=512; await assert.rejects(repair(),/drift/);
  assert.equal(calls.length,2);
});
