import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { episodeNotes, finalMaster, verifiedMaster } from "../src/lib/quench-master";

const id = "1394c981-4a61-48ac-9acd-90fe16b32bf9";
// The size field contains a two-byte UTF-8 sequence and must be read as binary.
const data = "RIFF\u00a012WAVEedited";
const hash = createHash("sha256").update(data).digest("hex");
const manifest = {kind:"final_master", canonical_asset_id:id, canonical_content_hash:hash};
const ref = finalMaster("workspace", "episode", "audio", manifest)!;
const authority = {
  state:"ready", assetKind:"hammer_audio_master", canonicalAssetId:id, contentHash:hash,
  workspaceId:"workspace", scope:{kind:"workpiece",workpieceId:"episode"}, path:"final.wav",
  storageBucket:"forge-workpieces", storageObjectKey:"workpieces/episode/final.wav", bytes:Buffer.byteLength(data),
};

test("manual notes preserve selected metadata and reject placeholders and source takes", () => {
  assert.equal(episodeNotes("Title","Notes",["one","two"]), "Title\n\nNotes\n\nTags: one, two");
  assert.equal(episodeNotes("Title","Canonical release metadata is incomplete.",[]), null);
  assert.equal(finalMaster("w","p","audio",{...manifest,kind:"source"}), null);
  assert.equal(finalMaster("w","p","audio",{...manifest,canonical_content_hash:null}), null);
});

test("reopening checks authority again and uses only a signed read for the verified bytes", async () => {
  let count = 0;
  for (const kind of ["audio","audio","video"] as const) {
    const payload = kind === "audio" ? data : "1234ftypmp42edited";
    const current = {...ref,kind,hash:createHash("sha256").update(payload).digest("hex")};
    const blob = await verifiedMaster(current, async (path, options) => {
      if (path.endsWith("/resolve-authority")) {
        count++;
        assert.deepEqual(options?.json, {expected_workpiece_id:"episode",required_asset_kind:"hammer_"+kind+"_master",expected_content_hash:current.hash});
        return Response.json({data:{authority:{...authority,contentHash:current.hash,assetKind:"hammer_"+kind+"_master"}}});
      }
      assert.equal(path, "/tongs/workpieces/episode/media-url?path=final.wav");
      return Response.json({data:{url:"https://storage.example/test"}});
    }, async (url, options) => {
      assert.equal(url,"https://storage.example/test");
      assert.equal(options?.credentials,"omit");
      assert.equal(options?.headers,undefined);
      return new Response(payload);
    });
    assert.equal(await blob.text(), payload);
  }
  assert.equal(count,3);
});

test("denial, stale workpiece, wrong tenant, substituted path and failed render stop before signing", async () => {
  for (const change of [null,{scope:{}},{workspaceId:"other"},{path:"take.wav"},{state:"processing"},
    {contentHash:"bad"},{assetKind:"recording"},{canonicalAssetId:"other"}]) {
    let calls = 0;
    await assert.rejects(verifiedMaster(ref,async () => {
      calls++;
      return change ? Response.json({data:{authority:{...authority,...change}}}) : new Response(null,{status:403});
    }, async () => {calls++; throw Error();}));
    assert.equal(calls,1);
  }
});

test("truncated and substituted content cannot be exported",async () => {
  for (const bytes of ["RIFF",data.replace("edited","source")]) {
    await assert.rejects(verifiedMaster(ref,async path => Response.json({data:path.endsWith("authority")
      ? {authority} : {url:"https://storage.example/test"}}),async ()=>new Response(bytes)),/Incomplete|Hash/);
  }
});
