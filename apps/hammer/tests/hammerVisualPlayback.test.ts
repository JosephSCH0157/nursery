import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { getPassStatus, type HammerPassSelectorContext } from "../src/editor/hammerPassSelectors";
import { loadVisualPlayback, visualPlaybackId } from "../src/lib/hammerVisualPlayback";
import { resolvePlaybackWindowProgress } from "../src/editor/hammerWorkspaceShellPlaybackUtils";
import { selectEnabledClipsAtTimeSorted } from "../src/visuals/state/hammerVisualSelectors";
import type { HammerVisualAsset, HammerVisualClip, HammerVisualTimelineState } from "../src/visuals/model/hammerVisualTypes";

const target = { workspaceId: "workspace", workpieceId: "episode" };
const id = "436dcc29-3181-4869-8a34-2c6b72b29406";
const bytes = new Uint8Array([1, 2, 3]);
const asset: HammerVisualAsset = {
  asset_id: "derived", asset_ref: id, kind: "image", path: "assets/clip.mp4",
  label: null, storage_key: "assets/key", mime_type: null, source_mode: "manual",
  roles: ["timeline_visual"], updated_at: "2026-01-01", authority_state: "legacy_unresolved",
};
const clip = { asset_id: asset.asset_id, clip_id: "a", enabled: true, start_sec: 0.25, end_sec: 1.25, z_index: 2 } as HammerVisualClip;
const row = {
  workspace_id: target.workspaceId, canonical_asset_id: id, state: "ready",
  scope: { kind: "workpiece", workpiece_id: target.workpieceId, workspace_reuse_policy: "not_applicable" },
  path: asset.path, storage_bucket: "forge-workpieces", storage_object_key: "workpieces/episode/assets/key",
  content_hash: createHash("sha256").update(bytes).digest("hex"), mime_type: "video/mp4",
  asset_status: "ready", ready_at: "2026-01-01", bytes: bytes.length,
};

test("legacy references need a registered identity and cannot override conflicting evidence", () => {
  assert.equal(visualPlaybackId(clip, asset), id);
  assert.equal(visualPlaybackId(clip, { ...asset, asset_ref: "derived" }), null);
  assert.equal(visualPlaybackId({ ...clip, canonical_asset_state: "conflicting_evidence" }, asset), null);
  assert.equal(visualPlaybackId(clip, { ...asset, canonical_asset_id: id.replace("43", "53") }), null);
});

test("preview uses the scoped object key and registered MIME without upgrading historical authority", async () => {
  for (const canonical of [false, true]) {
    const media = await loadVisualPlayback(target, canonical ? { ...asset, canonical_asset_id: id,
      authority_state: "canonical_proven", authority_content_hash: row.content_hash } : asset, id, {
      rpc: async (_, args) => {
        assert.equal(args.p_expected_path, asset.path);
        assert.equal(args.p_expected_workpiece_id, target.workpieceId);
        return { data: row, error: null };
      },
    }, async url => {
      assert.equal(new URL(String(url), "https://example.test").searchParams.get("path"), "assets/key");
      return new Response(bytes);
    });
    URL.revokeObjectURL(media.url);
    assert.equal(media.kind, "broll");
    assert.equal(media.previewOnly, !canonical);
    assert.equal(asset.authority_state, "legacy_unresolved");
  }
});

test("preview rejects conflicting registrations before fetching and rejects altered media", async () => {
  let reads = 0;
  const load = (change: object, error: unknown = null) => loadVisualPlayback(target, asset, id,
    { rpc: async () => ({ data: { ...row, ...change }, error }) },
    async () => { reads++; return new Response(new Uint8Array([3, 2, 1])); });
  await assert.rejects(load({}, "denied"));
  for (const change of [{ workspace_id: "other" }, { scope: null }, { asset_status: "processing" },
    { provenance_classification: "conflicting_evidence" }, { provenance_classification: "legacy_unresolved" },
    { storage_object_key: "workpieces/episode/assets/other" }, { path: "other" }, { canonical_asset_id: "other" }]) {
    await assert.rejects(load(change));
  }
  assert.equal(reads, 0);
  await assert.rejects(load({}), /hash mismatch/);
  await assert.rejects(load({ bytes: 1 }), /size mismatch/);
});

test("transport preserves fractional cuts with half-open ordered layers on forward and reverse seeks", () => {
  const timeline = { clips: [clip, { ...clip, clip_id: "b", start_sec: 1, end_sec: 2, z_index: 1 }] } as HammerVisualTimelineState;
  const at = (nextTimeSec: number) => selectEnabledClipsAtTimeSorted(timeline,
    resolvePlaybackWindowProgress({ nextTimeSec, timelineDurationSec: 3, playbackWindow: null }).nextPlayheadSec
  ).map(c => c.clip_id);
  assert.deepEqual(at(0.249), []);
  assert.deepEqual(at(0.25), ["a"]);
  assert.deepEqual(at(1.25), ["b"]);
  assert.deepEqual(at(2), []);
  assert.deepEqual(at(1.249), ["b", "a"]);
});

test("Visual Polish distinguishes packaging metadata from reviewable timing", () => {
  const status = (flags: string[], uncertain = false) => getPassStatus("visual_finishing", {
    currentPass: "visual_finishing", passStatus: null,
    structuredTranscript: { segments: [{}] },
    visualPlacements: { uncertainty_flags: flags, placements: [{ status: uncertain ? "uncertain" : "placed" }] },
  } as HammerPassSelectorContext);
  assert.equal(status(["packaging:intro", "anchor_script_current"]).isDegraded, false);
  assert.equal(status(["packaging:intro"], true).isDegraded, true);
  assert.match(status(["low_confidence_match"]).humanLabel, /Review flagged placement timing/);
});
