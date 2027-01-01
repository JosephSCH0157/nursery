import {audioBookends,checkedBookends,matchesBookends} from "../src/lib/hammerAudioBookends";
import {releaseCues} from "../src/lib/hammerSubtitleExports";
import assert from "node:assert/strict";
import { createDefaultSemanticAnchor, createDefaultVisualAnimation, createDefaultVisualGeometry, createEmptyVisualTimelineState } from "../src/visuals/model/hammerVisualDefaults";
import { normalizeVisualTimelineForFingerprint } from "../src/lib/hammerVisualEditIdentity";
import { resolvePackagingTransport } from "../src/editor/hammerPackagingTransport";
import { projectHammerPackagingIntent } from "../src/lib/hammerPackageMediaAuthority";
import { buildHammerVisualTimelineSaveRequest, loadHammerVisualTimelineStateFromSnapshot } from "../src/visuals/persistence/hammerVisualTimelinePersistence";

const assetId = "11111111-1111-4111-8111-111111111111";
const timeline = createEmptyVisualTimelineState({
  updated_at: "2026-08-26T12:00:00.000Z",
  packaging: {
    version: 1,
    intro_asset_id: assetId,
    outro_asset_id: null,
    intro_source: "manual",
    outro_source: null,
  },
  assets: [{
    asset_id: assetId, asset_ref: "assets/uploads/introoutro/intro.mp4", kind: "broll",
    label: "Intro", path: "assets/uploads/introoutro/intro.mp4", storage_key: null,
    mime_type: "video/mp4", source_mode: "packaging", roles: ["timeline_visual"],
    updated_at: "2026-08-26T12:00:00.000Z",
  }],
  clips: [{
    clip_id: "packaging:intro:projection", asset_id: assetId, lane_id: "lane:primary",
    entry_id: "packaging:intro", system_managed: true, system_type: "intro",
    system_source: "manual", system_asset_id: assetId, label: "Packaging Intro",
    visual_mode: "packaging_intro", confidence: null, placement_status: "placed",
    ingest_state: "approved", uncertainty_flags: [], start_sec: 0, end_sec: 1.25,
    geometry: createDefaultVisualGeometry(), animation: createDefaultVisualAnimation(),
    opacity: 1, z_index: 1, enabled: true, locked: true, source_mode: "packaging",
    anchor_hint: { anchor_segment_id: null, matched_segment_ids: [], anchor_text: null, anchor_label: null, detached: false },
    semantic_anchor: createDefaultSemanticAnchor(), divergence: { state: "not_comparable", start_delta_sec: null, end_delta_sec: null },
    updated_at: "2026-08-26T12:00:00.000Z",
  }],
  lanes: [{ lane_id: "lane:primary", label: "Visuals", clip_ids: ["packaging:intro:projection"] }],
});

const saved = buildHammerVisualTimelineSaveRequest({ timeline }).visual_timeline.data;
assert.equal(saved.packaging.intro_asset_id, assetId);
assert.equal(saved.clips.length, 0);
assert.deepEqual(saved.lanes[0]?.clip_ids, []);
const scope = { workspaceId: "workspace", workpieceId: "episode" };
assert.deepEqual(projectHammerPackagingIntent({ ...scope, timeline: saved }).readiness.blockingPlacementIds, ["packaging:intro"]);

for (const role of ["intro", "outro"] as const) {
  for (const [span, chosen] of [[7.168, undefined], [6, 6000], [6, undefined]] as const) {
    const id = role + "-placement";
    const complete = createEmptyVisualTimelineState({
      ...timeline, selected_clip_id: id,
      packaging: { ...timeline.packaging, intro_asset_id: null, intro_source: null,
        [role + "_asset_id"]: assetId, [role + "_source"]: "manual" },
      assets: [{ ...timeline.assets[0]!, asset_ref: assetId, canonical_asset_id: assetId,
        authority_state: "canonical_proven", authority_content_hash: "a".repeat(64) }],
      clips: [{ ...timeline.clips[0]!, clip_id: id, entry_id: "packaging:" + role, system_type: role,
        visual_mode: "packaging_" + role, end_sec: span, canonical_asset_state: "canonical_proven",
        canonical_asset_id: assetId, ...(chosen ? { package_end_ms: chosen } : {}) }],
      lanes: [{ ...timeline.lanes[0]!, clip_ids: [id] }],
    });
    const request = buildHammerVisualTimelineSaveRequest({ timeline: complete });
    const restored = loadHammerVisualTimelineStateFromSnapshot(JSON.parse(JSON.stringify({
      ...request, visual_placements: { data: null }, editor_session: { data: null },
    })));
    assert.deepEqual(normalizeVisualTimelineForFingerprint(restored), normalizeVisualTimelineForFingerprint(complete));
    assert.equal(restored.selected_clip_id, id);
    assert.equal(restored.clips[0]?.package_end_ms, chosen);
    assert.equal(restored.clips[0]?.end_sec, span);
    const mix = audioBookends(restored);
    assert.equal(mix?.[0]?.durationMs,Math.round(span*1000));
    assert.equal(mix?.[0]?.fullSource,chosen == null);
    assert.ok(mix && matchesBookends(mix,JSON.parse(JSON.stringify(mix))));
    const override = {id:"22222222-2222-4222-8222-222222222222",hash:"b".repeat(64),durationMs:2456};
    const next = {...restored,clips:[{...restored.clips[0]!,audio_override:override}]};
    const reloaded = loadHammerVisualTimelineStateFromSnapshot(JSON.parse(JSON.stringify({
      ...buildHammerVisualTimelineSaveRequest({timeline:next}),visual_placements:{data:null},editor_session:{data:null}
    })));
    const replacement = audioBookends(reloaded);
    assert.deepEqual(replacement,[{...override,role,fullSource:true,override:true}]);
    assert.equal(matchesBookends(mix,replacement),false);
    assert.throws(()=>checkedBookends([{...replacement?.[0],durationMs:.5}]));
    assert.throws(()=>checkedBookends([{...replacement?.[0],hash:"invalid"}]));
    assert.throws(()=>checkedBookends([replacement?.[0],replacement?.[0]]));
    const end = (role === "intro" ? 0 : 2) + restored.clips[0]!.end_sec;
    const timing = { introDurationSec: role === "intro" ? span : 0, outroDurationSec: role === "outro" ? span : 0, compositionDurationSec: 2 };
    assert.equal(resolvePackagingTransport({ ...timing, playheadSec: end - 0.001 }).phase, role);
    assert.equal(resolvePackagingTransport({ ...timing, playheadSec: end }).phase, role === "intro" ? "composition" : "complete");
    assert.equal(projectHammerPackagingIntent({ ...scope, timeline: restored }).readiness.state, "ready");
    assert.notDeepEqual(normalizeVisualTimelineForFingerprint({ ...restored, clips: [{ ...restored.clips[0], end_sec: span + 1 }] }),
      normalizeVisualTimelineForFingerprint(restored));
  }
}
for (const format of ["srt","vtt"] as const) {
  const srt = format === "srt";
  const content = (srt ? "1\n" : "WEBVTT\n\n") + "00:00:01,000 --> 00:00:02,000\ndeleted\n\n"
    + (srt ? "2\n" : "") + "00:00:03,500 --> 00:00:04,000\nkept\n";
  const original = {format,content:srt ? content : content.replaceAll(",","."),entry_count:2,
    source_kind:"raw" as const,generated_at:"now",source_transcript_id:"t",source_layer_id:null,
    source_recipe_ref:null,approximate_timing:false};
  const result = releaseCues(original,7.168,[{start_sec:1,end_sec:2}]);
  assert.equal(result?.entry_count,1);
  assert.equal(result?.content,srt ? "1\n00:00:09,668 --> 00:00:10,168\nkept\n"
    : "WEBVTT\n\n00:00:09.668 --> 00:00:10.168\nkept\n");
  assert.equal(releaseCues(original,0,[]),original);
  assert.throws(()=>releaseCues({...original,content:"invalid"},7,[]));
}
console.log("Hammer packaging intent persistence tests passed.");
