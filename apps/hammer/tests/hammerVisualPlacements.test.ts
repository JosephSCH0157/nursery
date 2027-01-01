import assert from "node:assert/strict";
import type { HammerTranscriptSegment } from "../../../packages/contracts/hammer/transcript.contract";
import type { WorkpieceVisualPackageResponseData } from "../../../packages/tongs/src/workpiece-commit-api";
import {
  deriveHammerVisualPlacements,
  isReusableHammerVisualPlacements,
} from "../src/lib/hammerVisualPlacements";

const transcriptSourceId = "hammer_transcript_ready";

function buildTranscriptSegments(): HammerTranscriptSegment[] {
  return [
    {
      segment_id: "turn_001",
      start_sec: 0,
      end_sec: 2,
      speaker: "S1",
      text: "Jackson faced overwhelming odds.",
    },
    {
      segment_id: "turn_002",
      start_sec: 2,
      end_sec: 4.5,
      speaker: "S1",
      text: "The skyline held at dawn.",
    },
    {
      segment_id: "turn_003",
      start_sec: 4.5,
      end_sec: 7,
      speaker: "G1",
      text: "Florida was announcing itself.",
    },
  ];
}

function buildVisualPackage(): WorkpieceVisualPackageResponseData {
  return {
    workspace_id: "11111111-1111-4111-8111-111111111111",
    workpiece_id: "22222222-2222-4222-8222-222222222222",
    script_path: "script/script.md",
    script_updated_at: "2026-03-14T10:00:00.000Z",
    image_map_updated_at: "2026-03-14T10:05:00.000Z",
    image_map_asset_updated_at: "2026-03-14T10:05:30.000Z",
    visuals: [
      {
        asset_class: "image",
        entry_id: "image-map-01",
        beat_order: 1,
        paragraph_beat_order: 1,
        status: "selected",
        script_anchor: {
          section_id: "s1",
          paragraph_id: "s1:p1",
          paragraph_order: 1,
          sentence_start: 1,
          sentence_end: 1,
          char_start: 0,
          char_end: 32,
          span_text: "Jackson faced overwhelming odds.",
          speaker_block_id: null,
        },
        visual_mode: "comparison",
        selected_asset_id: "asset_01",
        selected_asset: {
          asset_id: "asset_01",
          path: "assets/image-map/candidates/workpiece/image-map-01/explainer.png",
          storage_bucket: "forge-workpieces",
          storage_key: "workpieces/example/assets/image-map/candidates/workpiece/image-map-01/explainer.png",
          mime_type: "image/png",
          bytes: 3210,
          created_at: "2026-03-14T10:06:00.000Z",
          updated_at: "2026-03-14T10:06:00.000Z",
          variant_label: "explainer",
          visual_mode: "comparison",
        },
      },
    ],
  };
}

function testPreservesReferenceClipClassWithoutInference() {
  const visualPackage = buildVisualPackage();
  visualPackage.visuals[0] = {
    ...visualPackage.visuals[0],
    asset_class: "reference_clip",
    visual_mode: null,
  };
  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: buildTranscriptSegments(),
    visualPackage,
  });
  assert.equal(placements.placements[0]?.visual_mode, "reference_clip");
}

function testPreservesReferenceVisualClassAndTreatment() {
  const visualPackage = buildVisualPackage();
  visualPackage.visuals[0] = {
    ...visualPackage.visuals[0],
    asset_class: "reference_visual",
    visual_mode: "stat_card",
  };
  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: buildTranscriptSegments(),
    visualPackage,
  });
  assert.equal(placements.placements[0]?.visual_mode, "stat_card");
  assert.equal(placements.placements[0]?.asset_id, "asset_01");
}

function testDerivesDeterministicPlacementFromMatchingAnchor() {
  const visualPackage = buildVisualPackage();
  visualPackage.source_script_approval_id = "approval_01";
  visualPackage.source_script_approval_revision = 7;
  visualPackage.source_script_content_hash = "sha256:oranges";
  visualPackage.anchor_contract_version = "hearth.anchor.v1";
  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: buildTranscriptSegments(),
    visualPackage,
    transcriptIdentity: { transcript_id: "transcript_01", media_id: "recording_01", media_signature: "sig_01" },
  });

  assert.equal(placements.status, "prepared");
  assert.equal(placements.placements.length, 1);
  assert.equal(placements.placements[0]?.anchor_segment_id, "turn_001");
  assert.equal(placements.placements[0]?.status, "placed");
  assert.equal(placements.placements[0]?.timing_source, "transcript_match");
  assert.equal(placements.placements[0]?.placement_authority, "hammer_timeline_anchor");
  assert.equal(placements.placements[0]?.script_cue_id, "image-map-01");
  assert.equal(placements.placements[0]?.alignment?.match_method, "deterministic_phrase");
  assert.equal(placements.placements[0]?.alignment?.state, "aligned");
  assert.equal(placements.placements[0]?.alignment?.transcript_segment_id, "turn_001");
  assert.equal(placements.placements[0]?.asset_ref, "asset_01");
  assert.equal(placements.placements[0]?.script_approval_id, "approval_01");
  assert.equal(placements.placements[0]?.transcript_id, "transcript_01");
  assert.deepEqual(placements.placements[0]?.asset_roles, ["timeline_visual"]);
  assert.equal(placements.source_refs.includes(`transcript:${transcriptSourceId}`), true);
}

function testFloridaOrangesExactRecoveryNormalizesMarkupAndUnicode() {
  const visualPackage = buildVisualPackage();
  visualPackage.visuals[0]!.script_anchor = {
    ...visualPackage.visuals[0]!.script_anchor!,
    span_text: "<em>Florida’s oranges</em> — announced themselves.",
  };
  const transcript = buildTranscriptSegments();
  transcript[0] = { ...transcript[0]!, text: "Florida's oranges announced themselves." };
  const placements = deriveHammerVisualPlacements({ transcriptSourceId, transcriptSegments: transcript, visualPackage });
  assert.equal(placements.placements[0]?.confidence, 1);
  assert.equal(placements.placements[0]?.alignment?.match_method, "deterministic_phrase");
  assert.equal(placements.placements[0]?.status, "placed");
}

function testRepeatedExactPhraseIsAmbiguous() {
  const visualPackage = buildVisualPackage();
  const transcript = buildTranscriptSegments();
  transcript[1] = { ...transcript[1]!, text: transcript[0]!.text };
  const placements = deriveHammerVisualPlacements({ transcriptSourceId, transcriptSegments: transcript, visualPackage });
  assert.equal(placements.placements[0]?.status, "uncertain");
  assert.equal(placements.placements[0]?.uncertainty_flags.includes("anchor_match_ambiguous"), true);
  assert.equal(placements.placements[0]?.alignment?.state, "review_needed");
}

function testFallsBackToReviewableUncertainPlacementWhenMatchIsWeak() {
  const visualPackage = buildVisualPackage();
  visualPackage.visuals[0] = {
    ...visualPackage.visuals[0],
    script_anchor: {
      ...visualPackage.visuals[0].script_anchor!,
      span_text: "Completely unrelated visual anchor text",
    },
  };

  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: buildTranscriptSegments(),
    visualPackage,
  });

  assert.equal(placements.status, "prepared");
  assert.equal(placements.placements.length, 1);
  assert.equal(placements.placements[0]?.status, "uncertain");
  assert.equal(placements.placements[0]?.uncertainty_flags.includes("ordered_fallback"), true);
  assert.equal(placements.placements[0]?.alignment?.match_method, "ordered_fallback");
  assert.equal(placements.placements[0]?.alignment?.state, "review_needed");
  assert.equal(placements.uncertainty_flags.includes("match_missing:image-map-01"), true);
}

function testReportsNoSelectedVisualsWithoutFakePlacements() {
  const visualPackage = buildVisualPackage();
  visualPackage.visuals[0] = {
    ...visualPackage.visuals[0],
    status: "candidates_generated",
    selected_asset_id: "asset_01",
    selected_asset: {
      ...visualPackage.visuals[0].selected_asset!,
      storage_key: "",
      created_at: "",
      updated_at: "",
    },
  };

  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: buildTranscriptSegments(),
    visualPackage,
  });

  assert.equal(placements.status, "prepared");
  assert.equal(placements.placements.length, 1);
  assert.equal(placements.placements[0]?.status, "placed");
  assert.equal(placements.placements[0]?.uncertainty_flags.includes("image_map_candidate_promoted"), true);
}

function testResolvesAnchorAcrossLongTranscriptWindow() {
  const longTranscript: HammerTranscriptSegment[] = [
    {
      segment_id: "turn_001",
      start_sec: 0,
      end_sec: 1,
      speaker: "S1",
      text: "Jackson faced",
    },
    {
      segment_id: "turn_002",
      start_sec: 1,
      end_sec: 2,
      speaker: "S1",
      text: "overwhelming odds while",
    },
    {
      segment_id: "turn_003",
      start_sec: 2,
      end_sec: 3,
      speaker: "S1",
      text: "the skyline held",
    },
    {
      segment_id: "turn_004",
      start_sec: 3,
      end_sec: 4,
      speaker: "S1",
      text: "steady at dawn",
    },
  ];

  const visualPackage = buildVisualPackage();
  visualPackage.visuals[0] = {
    ...visualPackage.visuals[0],
    script_anchor: {
      ...visualPackage.visuals[0].script_anchor!,
      span_text: "Jackson faced overwhelming odds while the skyline held steady at dawn",
    },
  };

  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: longTranscript,
    visualPackage,
  });

  assert.equal(placements.status, "prepared");
  assert.equal(placements.placements.length, 1);
  assert.equal(placements.placements[0]?.status, "placed");
  assert.equal(placements.placements[0]?.anchor_segment_id, "turn_001");
  assert.equal(placements.placements[0]?.timing_source, "transcript_match");
}

function testReportsNoSelectedVisualsWhenNoCandidateAssetExists() {
  const visualPackage = buildVisualPackage();
  visualPackage.visuals[0] = {
    ...visualPackage.visuals[0],
    status: "mapped",
    selected_asset_id: null,
    selected_asset: null,
  };

  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: buildTranscriptSegments(),
    visualPackage,
  });

  assert.equal(placements.status, "not_started");
  assert.equal(placements.placements.length, 0);
  assert.equal(placements.uncertainty_flags.includes("no_selected_visuals"), true);
}

function testCandidatePresenceNeverCreatesSelectionAuthority() {
  for (const candidateCount of [1, 10]) {
    const visualPackage = buildVisualPackage();
    const selected = visualPackage.visuals[0]!.selected_asset!;
    visualPackage.visuals[0] = {
      ...visualPackage.visuals[0]!,
      status: "mapped",
      selected_asset_id: null,
      selected_asset: null,
      candidate_assets: Array.from({ length: candidateCount }, (_, index) => ({
        ...selected,
        asset_id: `candidate_${index + 1}`,
      })),
    } as unknown as typeof visualPackage.visuals[0];
    const placements = deriveHammerVisualPlacements({
      transcriptSourceId,
      transcriptSegments: buildTranscriptSegments(),
      visualPackage,
    });
    assert.equal(placements.status, "not_started");
    assert.equal(placements.placements.length, 0);
  }
}

function testReusesPlacementArtifactWhenVisualSourcesHaveNotChanged() {
  const visualPackage = buildVisualPackage();
  const placements = deriveHammerVisualPlacements({
    transcriptSourceId,
    transcriptSegments: buildTranscriptSegments(),
    visualPackage,
  });

  assert.equal(isReusableHammerVisualPlacements(placements, transcriptSourceId, visualPackage), true);

  const changedPackage = buildVisualPackage();
  changedPackage.visuals[0] = {
    ...changedPackage.visuals[0],
    selected_asset_id: "asset_02",
    selected_asset: {
      ...changedPackage.visuals[0].selected_asset!,
      asset_id: "asset_02",
      storage_key: "workpieces/example/assets/image-map/candidates/workpiece/image-map-01/alternate.png",
    },
  };

  assert.equal(isReusableHammerVisualPlacements(placements, transcriptSourceId, changedPackage), false);
}

function testGroupedSourceLengths() {
  const pkg = buildVisualPackage();
  const a = pkg.visuals[0]!;
  a.asset_class = "broll";
  a.selected_asset = { ...a.selected_asset!, duration_ms: 18000, mime_type: "video/mp4" };
  const b = structuredClone(a);
  b.asset_class = "reference_clip";
  b.entry_id = "second";
  b.selected_asset!.asset_id = "asset_02";
  b.selected_asset!.duration_ms = 12000;
  b.script_anchor!.span_text = "The skyline held at dawn.";
  pkg.visuals = [b,a];
  pkg.visual_cues = [a,b].map((visual,index) => ({ id: visual.entry_id, kind: visual.asset_class, start: index * 25, group: "decision" }));
  const derive = () => deriveHammerVisualPlacements({ transcriptSourceId, transcriptSegments: buildTranscriptSegments(), visualPackage: pkg });
  const result = derive();
  assert.deepEqual(result.placements.map(p => [p.start_sec,p.end_sec]), [[0,18],[0,12]]);
  pkg.visual_cues.forEach(c => { c.group = null; });
  assert.equal(isReusableHammerVisualPlacements(result, transcriptSourceId, pkg), false);
  assert.deepEqual(derive().placements.map(p => [p.start_sec,p.end_sec]), [[0,18],[2,14]]);
  a.selected_asset.duration_ms = null;
  assert.equal(derive().placements[0]?.status, "uncertain");
}

try {
  testGroupedSourceLengths();
  testDerivesDeterministicPlacementFromMatchingAnchor();
  testFallsBackToReviewableUncertainPlacementWhenMatchIsWeak();
  testReportsNoSelectedVisualsWithoutFakePlacements();
  testResolvesAnchorAcrossLongTranscriptWindow();
  testReportsNoSelectedVisualsWhenNoCandidateAssetExists();
  testCandidatePresenceNeverCreatesSelectionAuthority();
  testReusesPlacementArtifactWhenVisualSourcesHaveNotChanged();
  testPreservesReferenceClipClassWithoutInference();
  testPreservesReferenceVisualClassAndTreatment();
  testFloridaOrangesExactRecoveryNormalizesMarkupAndUnicode();
  testRepeatedExactPhraseIsAmbiguous();
  console.log("Hammer visual placement tests passed.");
} catch (error) {
  console.error("Hammer visual placement tests failed:", error);
  process.exitCode = 1;
}
