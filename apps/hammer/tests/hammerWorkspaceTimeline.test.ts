import assert from "node:assert/strict";
import type { HammerTranscriptSegment } from "../../../packages/contracts/hammer/transcript.contract";
import {
  DEFAULT_PLAYHEAD_SNAP_TOLERANCE_SEC,
  LARGE_PLAYHEAD_NUDGE_SEC,
  SMALL_PLAYHEAD_NUDGE_SEC,
  cutSegmentRangeAndRipple,
  deleteSegmentAndRipple,
  moveSegmentTiming,
  resolveAdjacentBoundaryTime,
  resolveAdjacentJumpPointTime,
  resolveAdjacentSegmentSelection,
  resolveEffectivePlaybackTime,
  resolveFocusAfterPlayheadChange,
  resolvePlayheadAfterRangeCut,
  remapPlacementForRippleDelete,
  resolveSelectedSegmentAfterDelete,
  resolveTranscriptSegmentRange,
  resolveTimelineBoundaryTimes,
  resolvePlayheadAfterDelete,
  resolvePreviewLabel,
  resolvePlayheadSegment,
  resolveWorkspaceFocusMode,
  snapPlayheadToBoundary,
  splitSegmentAtTime,
  toggleSegmentDisabled,
  trimSegmentEndTiming,
  trimSegmentStartTiming,
  updateSegmentGain,
  updateSegmentInTimeline,
} from "../src/editor/hammerWorkspaceTimeline";
import {
  doesTimeRangeOverlapCuts,
  getEffectiveCutRegions,
  getNextPlayableTime,
  isTimeRangeFullyCoveredByCuts,
  isTimeInsideCut,
  normalizeCutOperations,
  resolveNextAudiblePlaybackTime,
} from "../src/editor/hammerAudioEditPlayback";
import {
  commitAudioCutSelection,
  normalizeAudioCutSelection,
} from "../src/editor/hammerAudioEditOperations";
import {
  buildSilenceCutSuggestions,
  DEFAULT_SILENCE_CUT_SUGGESTION_MIN_DURATION_SEC,
  filterDismissedSilenceCutSuggestions,
} from "../src/editor/hammerSilenceCutSuggestions";
import { resolveWaveformCutOverlaySpans } from "../src/editor/hammerWaveformCutOverlay";
import type { HammerPersistedAudioPolish } from "../src/persistence/hammerPersistenceContract";

function buildSegment(overrides?: Partial<HammerTranscriptSegment>): HammerTranscriptSegment {
  return {
    segment_id: "seg_001",
    speaker: "Host",
    text: "Welcome back.",
    start_sec: 10,
    end_sec: 12,
    ...overrides,
  };
}

function buildPreparedAudioPolish(overrides?: Partial<HammerPersistedAudioPolish>): HammerPersistedAudioPolish {
  return {
    schema_version: 1,
    status: "prepared",
    prepared_passes: ["studio_sound"],
    source_artifact_paths: ["workpiece/audio.wav"],
    settings_summary: {},
    analysis: null,
    audio_edit: {
      version: "v1",
      operations: [],
    },
    source_media_id: "media_001",
    source_media_signature: "sig_001",
    processor_version: "test",
    prepared_at: "2026-03-29T00:00:00.000Z",
    output_local_relpath: null,
    output_workpiece_path: null,
    output_mime_type: null,
    output_duration_ms: null,
    failure_code: null,
    failure_reason: null,
    ...overrides,
  };
}

async function testFocusModeDefaults() {
  assert.equal(resolveWorkspaceFocusMode("polish"), "source-focus");
  assert.equal(resolveWorkspaceFocusMode("audio"), "tool-focus");
  assert.equal(resolveWorkspaceFocusMode("video"), "tool-focus");
  assert.equal(resolveWorkspaceFocusMode("details"), "balanced");
}

async function testMoveAndTrimTiming() {
  const movedLeft = moveSegmentTiming(buildSegment({ start_sec: 0.2, end_sec: 2.2 }), -0.5);
  assert.equal(movedLeft.start_sec, 0);
  assert.equal(movedLeft.end_sec, 2);

  const movedRight = moveSegmentTiming(buildSegment(), 0.5);
  assert.equal(movedRight.start_sec, 10.5);
  assert.equal(movedRight.end_sec, 12.5);

  const trimmedStart = trimSegmentStartTiming(buildSegment(), 0.1);
  assert.equal(trimmedStart.start_sec, 10.1);
  assert.equal(trimmedStart.end_sec, 12.1);

  const trimmedEnd = trimSegmentEndTiming(buildSegment(), -1.95);
  assert.equal(trimmedEnd.end_sec, 10.1);
}

async function testPlayheadResolution() {
  const segments = [
    buildSegment({ segment_id: "a", start_sec: 1, end_sec: 2 }),
    buildSegment({ segment_id: "b", start_sec: 3, end_sec: 4 }),
  ];

  assert.equal(resolvePlayheadSegment(segments, 1.5)?.segment_id, "a");
  assert.equal(resolvePlayheadSegment(segments, 3.2)?.segment_id, "b");
  assert.equal(resolvePlayheadSegment(segments, 2.5), null);
}

async function testFocusAndPreviewResolution() {
  assert.equal(resolveFocusAfterPlayheadChange("auto"), "time-focus");
  assert.equal(resolveFocusAfterPlayheadChange("tool-focus"), "tool-focus");

  const segment = buildSegment({ speaker: "Guest", text: "Testing one two." });
  assert.equal(resolvePreviewLabel(segment, 10.4), "Guest: Testing one two.");
  assert.equal(resolvePreviewLabel(null, 9.9), "Timeline gap at 9.9s");
  assert.equal(resolvePreviewLabel(null, 5.32, true), "Source media at 5.3s");
}

async function testSegmentListUpdate() {
  const segments = [
    buildSegment({ segment_id: "a", text: "A" }),
    buildSegment({ segment_id: "b", text: "B" }),
  ];

  const updated = updateSegmentInTimeline(segments, "b", (segment) => ({
    ...segment,
    text: "B updated",
  }));

  assert.equal(updated[0]?.text, "A");
  assert.equal(updated[1]?.text, "B updated");
}

async function testSplitSegmentAtPlayhead() {
  const segments = [
    buildSegment({ segment_id: "seg_a", start_sec: 0, end_sec: 2, text: "Part A" }),
    buildSegment({ segment_id: "seg_b", start_sec: 2, end_sec: 4, text: "Part B" }),
  ];

  const split = splitSegmentAtTime(segments, "seg_a", 1.2);
  assert.equal(split.changed, true);
  assert.equal(split.segments.length, 3);
  assert.equal(split.segments[0]?.start_sec, 0);
  assert.equal(split.segments[0]?.end_sec, 1.2);
  assert.equal(split.segments[1]?.start_sec, 1.2);
  assert.equal(split.segments[1]?.end_sec, 2);
  assert.equal(split.segments[2]?.segment_id, "seg_b");
}

async function testDeleteSegmentAndRipple() {
  const segments = [
    buildSegment({ segment_id: "seg_a", start_sec: 0, end_sec: 1 }),
    buildSegment({ segment_id: "seg_b", start_sec: 1, end_sec: 2 }),
    buildSegment({ segment_id: "seg_c", start_sec: 2, end_sec: 3 }),
  ];

  const deleted = deleteSegmentAndRipple(segments, "seg_b");
  assert.equal(deleted.changed, true);
  assert.equal(deleted.segments.length, 2);
  assert.equal(deleted.shiftSec, 1);
  assert.equal(deleted.segments[0]?.segment_id, "seg_a");
  assert.equal(deleted.segments[0]?.start_sec, 0);
  assert.equal(deleted.segments[0]?.end_sec, 1);
  assert.equal(deleted.segments[1]?.segment_id, "seg_c");
  assert.equal(deleted.segments[1]?.start_sec, 1);
  assert.equal(deleted.segments[1]?.end_sec, 2);
}

async function testResolvePlayheadAfterDelete() {
  const removed = buildSegment({ segment_id: "seg_b", start_sec: 2, end_sec: 3 });
  assert.equal(resolvePlayheadAfterDelete(1.5, removed, 1), 1.5);
  assert.equal(resolvePlayheadAfterDelete(2.5, removed, 1), 2);
  assert.equal(resolvePlayheadAfterDelete(4.2, removed, 1), 3.2);
}

async function testPlayheadSnapAndNavigation() {
  const segments = [
    buildSegment({ segment_id: "a", start_sec: 0, end_sec: 1 }),
    buildSegment({ segment_id: "b", start_sec: 1, end_sec: 2 }),
    buildSegment({ segment_id: "c", start_sec: 2, end_sec: 3 }),
  ];
  const boundaries = resolveTimelineBoundaryTimes(segments);
  assert.deepEqual(boundaries, [0, 1, 2, 3]);
  assert.equal(
    snapPlayheadToBoundary({
      nextPlayheadSec: 1.16,
      boundaryTimesSec: boundaries,
      toleranceSec: DEFAULT_PLAYHEAD_SNAP_TOLERANCE_SEC,
    }),
    1,
  );
  assert.equal(
    snapPlayheadToBoundary({
      nextPlayheadSec: 1.6,
      boundaryTimesSec: boundaries,
      toleranceSec: 0.1,
    }),
    1.6,
  );
  assert.equal(resolveAdjacentSegmentSelection(segments, "b", "previous"), "a");
  assert.equal(resolveAdjacentSegmentSelection(segments, "b", "next"), "c");
}

async function testBoundaryNavigation() {
  const boundaries = [0, 1, 2.5, 4];
  assert.equal(resolveAdjacentBoundaryTime({ boundaryTimesSec: boundaries, playheadSec: 2.5, direction: "previous" }), 1);
  assert.equal(resolveAdjacentBoundaryTime({ boundaryTimesSec: boundaries, playheadSec: 2.5, direction: "next" }), 4);
  assert.equal(resolveAdjacentBoundaryTime({ boundaryTimesSec: boundaries, playheadSec: 0.1, direction: "previous" }), 0);
  assert.equal(resolveAdjacentBoundaryTime({ boundaryTimesSec: boundaries, playheadSec: 3.9, direction: "next" }), 4);
}

async function testGenericJumpPointNavigation() {
  const points = [0.5, 1.2, 1.2, 3.7];
  assert.equal(resolveAdjacentJumpPointTime({ jumpPointsSec: points, playheadSec: 1.2, direction: "previous" }), 0.5);
  assert.equal(resolveAdjacentJumpPointTime({ jumpPointsSec: points, playheadSec: 1.2, direction: "next" }), 3.7);
  assert.equal(resolveAdjacentJumpPointTime({ jumpPointsSec: points, playheadSec: 0, direction: "previous" }), 0.5);
  assert.equal(resolveAdjacentJumpPointTime({ jumpPointsSec: points, playheadSec: 9, direction: "next" }), 3.7);
}

async function testDeleteSelectionHandoff() {
  const segments = [
    buildSegment({ segment_id: "a", start_sec: 0, end_sec: 1 }),
    buildSegment({ segment_id: "c", start_sec: 1, end_sec: 2 }),
  ];
  assert.equal(resolveSelectedSegmentAfterDelete({ segmentsAfterDelete: segments, removedIndex: 0 }), "a");
  assert.equal(resolveSelectedSegmentAfterDelete({ segmentsAfterDelete: segments, removedIndex: 1 }), "c");
  assert.equal(resolveSelectedSegmentAfterDelete({ segmentsAfterDelete: [], removedIndex: 0 }), null);
}

async function testDisableAndGainEdits() {
  const segment = buildSegment({ segment_id: "a", start_sec: 0, end_sec: 1 });
  const toggled = toggleSegmentDisabled(segment);
  assert.equal(toggled.is_disabled, true);
  const untoggled = toggleSegmentDisabled(toggled);
  assert.equal(untoggled.is_disabled, false);

  const louder = updateSegmentGain(segment, LARGE_PLAYHEAD_NUDGE_SEC);
  assert.equal(louder.gain_db, LARGE_PLAYHEAD_NUDGE_SEC);
  const quieter = updateSegmentGain(louder, -SMALL_PLAYHEAD_NUDGE_SEC);
  assert.equal(quieter.gain_db, 0.9);
}

async function testDisabledSegmentsExcludedFromEffectivePlaybackTime() {
  const segments = [
    buildSegment({ segment_id: "a", start_sec: 0, end_sec: 1 }),
    buildSegment({ segment_id: "b", start_sec: 1, end_sec: 2, is_disabled: true }),
    buildSegment({ segment_id: "c", start_sec: 2, end_sec: 3 }),
  ];
  assert.equal(resolveEffectivePlaybackTime(segments, 0.5), 0.5);
  assert.equal(resolveEffectivePlaybackTime(segments, 0.547), 0.547);
  assert.equal(resolveEffectivePlaybackTime(segments, 1.4), 2);
}

async function testAudioEditCutNormalization() {
  const normalized = normalizeCutOperations([
    { id: "cut_start", type: "cut", start_sec: -2, end_sec: 0.8 },
    { id: "cut_outer", type: "cut", start_sec: 2, end_sec: 3.5 },
    { id: "cut_overlap", type: "cut", start_sec: 3.4, end_sec: 4.5 },
    { id: "cut_nested", type: "cut", start_sec: 2.4, end_sec: 2.9 },
    { id: "cut_adjacent", type: "cut", start_sec: 4.5004, end_sec: 5 },
    { id: "cut_tiny_gap", type: "cut", start_sec: 5.0008, end_sec: 5.6 },
    { id: "cut_separate_gap", type: "cut", start_sec: 5.6022, end_sec: 6.1 },
    { id: "cut_duplicate", type: "cut", start_sec: 2, end_sec: 3.5 },
    { id: "cut_tail", type: "cut", start_sec: 8.2, end_sec: 15 },
    { id: "cut_zero", type: "cut", start_sec: 6, end_sec: 6 },
  ], 10);

  assert.deepEqual(normalized, [
    { startSec: 0, endSec: 0.8 },
    { startSec: 2, endSec: 5.6 },
    { startSec: 5.6022, endSec: 6.1 },
    { startSec: 8.2, endSec: 10 },
  ]);

  assert.deepEqual(normalizeCutOperations([
    { id: "cut_all", type: "cut", start_sec: -5, end_sec: 20 },
    { id: "cut_duplicate", type: "cut", start_sec: 0, end_sec: 10 },
  ], 10), [
    { startSec: 0, endSec: 10 },
  ]);
}

async function testAudioCutSelectionCommitFlow() {
  assert.equal(normalizeAudioCutSelection({
    selection: {
      startSec: null,
      endSec: 2,
    },
    durationSec: 10,
  }), null);
  assert.equal(normalizeAudioCutSelection({
    selection: {
      startSec: 3,
      endSec: 3,
    },
    durationSec: 10,
  }), null);
  assert.deepEqual(normalizeAudioCutSelection({
    selection: {
      startSec: 6.4,
      endSec: 2.2,
    },
    durationSec: 5,
  }), {
    startSec: 2.2,
    endSec: 5,
  });

  const committed = commitAudioCutSelection({
    audioPolish: buildPreparedAudioPolish({
      audio_edit: {
        version: "v1",
        operations: [
          { id: "cut_existing", type: "cut", start_sec: 1, end_sec: 1.5 },
        ],
      },
    }),
    selection: {
      startSec: 4.2,
      endSec: 2.8,
    },
    durationSec: 6,
    operationId: "cut_new",
  });

  assert.ok(committed);
  assert.equal(committed?.operation.id, "cut_new");
  assert.equal(committed?.operation.start_sec, 2.8);
  assert.equal(committed?.operation.end_sec, 4.2);
  assert.deepEqual(committed?.clearedSelection, {
    startSec: null,
    endSec: null,
  });
  assert.deepEqual(committed?.audioPolish.audio_edit, {
    version: "v1",
    operations: [
      { id: "cut_existing", type: "cut", start_sec: 1, end_sec: 1.5 },
      { id: "cut_new", type: "cut", start_sec: 2.8, end_sec: 4.2 },
    ],
  });

  const overlappingCommit = commitAudioCutSelection({
    audioPolish: buildPreparedAudioPolish({
      audio_edit: {
        version: "v1",
        operations: [
          { id: "cut_existing", type: "cut", start_sec: 1, end_sec: 3.5 },
        ],
      },
    }),
    selection: {
      startSec: 3.2,
      endSec: 4.2,
    },
    durationSec: 6,
    operationId: "cut_overlap_tail",
  });
  assert.ok(overlappingCommit);
  assert.deepEqual(overlappingCommit?.audioPolish.audio_edit, {
    version: "v1",
    operations: [
      { id: "cut_existing", type: "cut", start_sec: 1, end_sec: 3.5 },
      { id: "cut_overlap_tail", type: "cut", start_sec: 3.2, end_sec: 4.2 },
    ],
  });

  const fullyCoveredCommit = commitAudioCutSelection({
    audioPolish: buildPreparedAudioPolish({
      audio_edit: {
        version: "v1",
        operations: [
          { id: "cut_existing", type: "cut", start_sec: 1, end_sec: 5 },
        ],
      },
    }),
    selection: {
      startSec: 2.5,
      endSec: 3,
    },
    durationSec: 6,
    operationId: "cut_duplicate",
  });
  assert.equal(fullyCoveredCommit, null);
}

async function testAudioEditNextPlayableTimeResolution() {
  const effectiveCutRegions = getEffectiveCutRegions({
    version: "v1",
    operations: [
      { id: "cut_start", type: "cut", start_sec: 0, end_sec: 1 },
      { id: "cut_mid_a", type: "cut", start_sec: 2, end_sec: 3 },
      { id: "cut_mid_b", type: "cut", start_sec: 3, end_sec: 4 },
      { id: "cut_mid_c", type: "cut", start_sec: 4.0005, end_sec: 4.4 },
      { id: "cut_tail", type: "cut", start_sec: 7.5, end_sec: 9 },
    ],
  }, 9);

  assert.equal(getNextPlayableTime({ effectiveCutRegions, timeSec: 1.4, durationSec: 9 }), 1.4);
  assert.equal(getNextPlayableTime({ effectiveCutRegions, timeSec: 0.2, durationSec: 9 }), 1);
  assert.equal(getNextPlayableTime({ effectiveCutRegions, timeSec: 2.2, durationSec: 9 }), 4.4);
  assert.equal(getNextPlayableTime({ effectiveCutRegions, timeSec: 8.1, durationSec: 9 }), null);

  const startResolved = getNextPlayableTime({ effectiveCutRegions, timeSec: 0, durationSec: 9 });
  assert.equal(startResolved, 1);
  assert.equal(startResolved != null && isTimeInsideCut(effectiveCutRegions, startResolved), false);
  assert.equal(isTimeInsideCut(effectiveCutRegions, 2.5), true);
  assert.equal(isTimeInsideCut(effectiveCutRegions, 4.2), true);
  assert.equal(isTimeInsideCut(effectiveCutRegions, 4.4), false);
  assert.equal(doesTimeRangeOverlapCuts({
    effectiveCutRegions,
    startSec: 3.9,
    endSec: 4.6,
  }), true);
  assert.equal(doesTimeRangeOverlapCuts({
    effectiveCutRegions,
    startSec: 4.4,
    endSec: 5.2,
  }), false);
  assert.equal(isTimeRangeFullyCoveredByCuts({
    effectiveCutRegions,
    startSec: 2.2,
    endSec: 4.1,
  }), true);
  assert.equal(isTimeRangeFullyCoveredByCuts({
    effectiveCutRegions,
    startSec: 1.8,
    endSec: 4.1,
  }), false);

  const fullyCut = getEffectiveCutRegions({
    version: "v1",
    operations: [
      { id: "cut_all", type: "cut", start_sec: 0, end_sec: 20 },
    ],
  }, 9);
  assert.deepEqual(fullyCut, [{ startSec: 0, endSec: 9 }]);
  assert.equal(getNextPlayableTime({ effectiveCutRegions: fullyCut, timeSec: 0, durationSec: 9 }), null);

  const tinyPlayableTail = getEffectiveCutRegions({
    version: "v1",
    operations: [
      { id: "cut_almost_all", type: "cut", start_sec: 0, end_sec: 9.999 },
    ],
  }, 10);
  const tinyTailTime = getNextPlayableTime({
    effectiveCutRegions: tinyPlayableTail,
    timeSec: 0,
    durationSec: 10,
  });
  assert.equal(tinyTailTime, 9.999);
  assert.equal(tinyTailTime != null && isTimeInsideCut(tinyPlayableTail, tinyTailTime), false);

  const almostFullyCut = getEffectiveCutRegions({
    version: "v1",
    operations: [
      { id: "cut_all_but_epsilon", type: "cut", start_sec: 0, end_sec: 9.99995 },
    ],
  }, 10);
  assert.equal(getNextPlayableTime({
    effectiveCutRegions: almostFullyCut,
    timeSec: 0,
    durationSec: 10,
  }), null);
}

async function testResolveNextAudiblePlaybackTimeWithCuts() {
  const segments = [
    buildSegment({ segment_id: "a", start_sec: 0, end_sec: 2 }),
    buildSegment({ segment_id: "b", start_sec: 2, end_sec: 4, is_disabled: true }),
    buildSegment({ segment_id: "c", start_sec: 4, end_sec: 8 }),
  ];
  const effectiveCutRegions = getEffectiveCutRegions({
    version: "v1",
    operations: [
      { id: "cut_start", type: "cut", start_sec: 0, end_sec: 0.6 },
      { id: "cut_mid_a", type: "cut", start_sec: 4, end_sec: 5 },
      { id: "cut_mid_b", type: "cut", start_sec: 5, end_sec: 6 },
      { id: "cut_tail", type: "cut", start_sec: 7.5, end_sec: 8 },
    ],
  }, 8);

  assert.equal(resolveNextAudiblePlaybackTime({
    requestedTimeSec: 0.2,
    durationSec: 8,
    effectiveCutRegions,
    transcriptSegments: segments,
  }), 0.6);
  assert.equal(resolveNextAudiblePlaybackTime({
    requestedTimeSec: 0.5,
    durationSec: 8,
    effectiveCutRegions,
    transcriptSegments: segments,
  }), 0.6);
  assert.equal(resolveNextAudiblePlaybackTime({
    requestedTimeSec: 2.2,
    durationSec: 8,
    effectiveCutRegions,
    transcriptSegments: segments,
  }), 6);
  assert.equal(resolveNextAudiblePlaybackTime({
    requestedTimeSec: 4.4,
    durationSec: 8,
    effectiveCutRegions,
    transcriptSegments: segments,
  }), 6);
  assert.equal(resolveNextAudiblePlaybackTime({
    requestedTimeSec: 7.7,
    durationSec: 8,
    effectiveCutRegions,
    transcriptSegments: segments,
  }), null);

  const committed = commitAudioCutSelection({
    audioPolish: buildPreparedAudioPolish(),
    selection: {
      startSec: 0,
      endSec: 1.2,
    },
    durationSec: 8,
    operationId: "cut_from_selection",
  });
  assert.ok(committed);
  assert.equal(resolveNextAudiblePlaybackTime({
    requestedTimeSec: 0.2,
    durationSec: 8,
    audioEdit: committed?.audioPolish.audio_edit ?? null,
    transcriptSegments: segments,
  }), 1.2);
}

async function testWaveformCutOverlaySpanMapping() {
  assert.deepEqual(resolveWaveformCutOverlaySpans({
    cutRegions: null,
    durationSec: 10,
  }), []);
  assert.deepEqual(resolveWaveformCutOverlaySpans({
    cutRegions: [
      { startSec: 5, endSec: 6 },
      { startSec: 0.5, endSec: 1.5 },
      { startSec: 8, endSec: 12 },
    ],
    durationSec: 10,
  }), [
    {
      startSec: 0.5,
      endSec: 1.5,
      startRatio: 0.05,
      endRatio: 0.15,
      startPct: 5,
      widthPct: 10,
    },
    {
      startSec: 5,
      endSec: 6,
      startRatio: 0.5,
      endRatio: 0.6,
      startPct: 50,
      widthPct: 10,
    },
    {
      startSec: 8,
      endSec: 10,
      startRatio: 0.8,
      endRatio: 1,
      startPct: 80,
      widthPct: 20,
    },
  ]);

  const normalizedOverlaySpans = resolveWaveformCutOverlaySpans({
    cutRegions: normalizeCutOperations([
      { id: "cut_a", type: "cut", start_sec: 2, end_sec: 3 },
      { id: "cut_b", type: "cut", start_sec: 3, end_sec: 4.5 },
      { id: "cut_c", type: "cut", start_sec: 6.2, end_sec: 6.7 },
    ], 8),
    durationSec: 8,
  });
  assert.deepEqual(normalizedOverlaySpans, [
    {
      startSec: 2,
      endSec: 4.5,
      startRatio: 0.25,
      endRatio: 0.5625,
      startPct: 25,
      widthPct: 31.25,
    },
    {
      startSec: 6.2,
      endSec: 6.7,
      startRatio: 0.775,
      endRatio: 0.8375,
      startPct: 77.5,
      widthPct: 6.25,
    },
  ]);
}

async function testBuildSilenceCutSuggestions() {
  assert.deepEqual(buildSilenceCutSuggestions({
    segmentation: null,
    durationSec: 12,
  }), []);

  const suggestions = buildSilenceCutSuggestions({
    segmentation: {
      strategy: "ffmpeg_silencedetect_v1",
      noise_floor_db: -40,
      min_silence_sec: 0.3,
      speech_region_count: 2,
      silence_region_count: 5,
      regions: [
        { id: "speech_a", start_sec: 0, end_sec: 2, kind: "speech", confidence: 0.9 },
        { id: "silence_short", start_sec: 2, end_sec: 2.8, kind: "silence", confidence: 0.95 },
        { id: "silence_middle", start_sec: 6.2, end_sec: 8.1, kind: "silence", confidence: 0.99 },
        { id: "silence_start", start_sec: 0, end_sec: 1.6, kind: "silence", confidence: 0.8 },
        { id: "silence_end", start_sec: 10.5, end_sec: 13, kind: "silence", confidence: 0.75 },
        { id: "silence_covered", start_sec: 4, end_sec: 5.8, kind: "silence", confidence: 0.88 },
        { id: "silence_overlap", start_sec: 5.6, end_sec: 7.4, kind: "silence", confidence: 0.92 },
      ],
    },
    durationSec: 12,
    effectiveCutRegions: [
      { startSec: 4, endSec: 5.8 },
    ],
  });

  assert.deepEqual(suggestions, [
    {
      id: "silence-cut:silence_start",
      startSec: 0,
      endSec: 1.6,
      durationSec: 1.6,
      reason: "long_silence",
      sourceRegionId: "silence_start",
    },
    {
      id: "silence-cut:silence_middle",
      startSec: 6.2,
      endSec: 8.1,
      durationSec: 1.9,
      reason: "long_silence",
      sourceRegionId: "silence_middle",
    },
    {
      id: "silence-cut:silence_end",
      startSec: 10.5,
      endSec: 12,
      durationSec: 1.5,
      reason: "long_silence",
      sourceRegionId: "silence_end",
    },
  ]);
  assert.deepEqual(filterDismissedSilenceCutSuggestions({
    suggestions,
    dismissedSuggestionIds: new Set(["silence-cut:silence_middle"]),
  }).map((suggestion) => suggestion.id), [
    "silence-cut:silence_start",
    "silence-cut:silence_end",
  ]);

  assert.deepEqual(buildSilenceCutSuggestions({
    segmentation: {
      strategy: "ffmpeg_silencedetect_v1",
      noise_floor_db: -40,
      min_silence_sec: 0.3,
      speech_region_count: 1,
      silence_region_count: 2,
      regions: [
        { id: "silence_a", start_sec: 4, end_sec: 5.6, kind: "silence", confidence: 0.9 },
        { id: "silence_b", start_sec: 1, end_sec: 2.6, kind: "silence", confidence: 0.85 },
      ],
    },
    durationSec: 8,
    minDurationSec: DEFAULT_SILENCE_CUT_SUGGESTION_MIN_DURATION_SEC,
  }).map((suggestion) => suggestion.id), [
    "silence-cut:silence_b",
    "silence-cut:silence_a",
  ]);
}

async function testAcceptedSilenceSuggestionCommitsRealCut() {
  const suggestions = buildSilenceCutSuggestions({
    segmentation: {
      strategy: "ffmpeg_silencedetect_v1",
      noise_floor_db: -42,
      min_silence_sec: 0.3,
      speech_region_count: 2,
      silence_region_count: 1,
      regions: [
        { id: "speech_a", start_sec: 0, end_sec: 3, kind: "speech", confidence: 0.9 },
        { id: "silence_candidate", start_sec: 3, end_sec: 4.8, kind: "silence", confidence: 0.98 },
        { id: "speech_b", start_sec: 4.8, end_sec: 8, kind: "speech", confidence: 0.9 },
      ],
    },
    durationSec: 8,
  });
  assert.equal(suggestions.length, 1);

  const accepted = commitAudioCutSelection({
    audioPolish: buildPreparedAudioPolish(),
    selection: {
      startSec: suggestions[0]?.startSec ?? null,
      endSec: suggestions[0]?.endSec ?? null,
    },
    durationSec: 8,
    operationId: "accepted_silence_cut",
  });
  assert.ok(accepted);
  assert.deepEqual(accepted?.audioPolish.audio_edit, {
    version: "v1",
    operations: [
      { id: "accepted_silence_cut", type: "cut", start_sec: 3, end_sec: 4.8 },
    ],
  });

  const effectiveCuts = getEffectiveCutRegions(accepted?.audioPolish.audio_edit ?? null, 8);
  assert.equal(resolveNextAudiblePlaybackTime({
    requestedTimeSec: 3.2,
    durationSec: 8,
    effectiveCutRegions: effectiveCuts,
    transcriptSegments: [
      buildSegment({ segment_id: "seg_a", start_sec: 0, end_sec: 8 }),
    ],
  }), 4.8);
  assert.deepEqual(buildSilenceCutSuggestions({
    segmentation: {
      strategy: "ffmpeg_silencedetect_v1",
      noise_floor_db: -42,
      min_silence_sec: 0.3,
      speech_region_count: 2,
      silence_region_count: 1,
      regions: [
        { id: "speech_a", start_sec: 0, end_sec: 3, kind: "speech", confidence: 0.9 },
        { id: "silence_candidate", start_sec: 3, end_sec: 4.8, kind: "silence", confidence: 0.98 },
        { id: "speech_b", start_sec: 4.8, end_sec: 8, kind: "speech", confidence: 0.9 },
      ],
    },
    durationSec: 8,
    effectiveCutRegions: effectiveCuts,
  }), []);
  assert.deepEqual(resolveWaveformCutOverlaySpans({
    cutRegions: effectiveCuts,
    durationSec: 8,
  }), [
    {
      startSec: 3,
      endSec: 4.8,
      startRatio: 0.375,
      endRatio: 0.6,
      startPct: 37.5,
      widthPct: 22.5,
    },
  ]);

  const duplicateAccept = commitAudioCutSelection({
    audioPolish: accepted?.audioPolish ?? null,
    selection: {
      startSec: suggestions[0]?.startSec ?? null,
      endSec: suggestions[0]?.endSec ?? null,
    },
    durationSec: 8,
    operationId: "accepted_silence_cut_duplicate",
  });
  assert.equal(duplicateAccept, null);

  const overlappingSuppressed = buildSilenceCutSuggestions({
    segmentation: {
      strategy: "ffmpeg_silencedetect_v1",
      noise_floor_db: -42,
      min_silence_sec: 0.3,
      speech_region_count: 2,
      silence_region_count: 2,
      regions: [
        { id: "silence_overlap_left", start_sec: 2.8, end_sec: 4.1, kind: "silence", confidence: 0.95 },
        { id: "silence_overlap_right", start_sec: 4.6, end_sec: 6.2, kind: "silence", confidence: 0.95 },
      ],
    },
    durationSec: 8,
    effectiveCutRegions: effectiveCuts,
  });
  assert.deepEqual(overlappingSuppressed, []);
}

async function testResolveTranscriptRange() {
  const segments = [
    buildSegment({ segment_id: "a", start_sec: 0, end_sec: 1 }),
    buildSegment({ segment_id: "b", start_sec: 1, end_sec: 2 }),
    buildSegment({ segment_id: "c", start_sec: 2, end_sec: 3 }),
  ];
  const range = resolveTranscriptSegmentRange({
    segments,
    anchorSegmentId: "c",
    focusSegmentId: "b",
  });
  assert.deepEqual(range.segmentIds, ["b", "c"]);
  assert.equal(range.startSec, 1);
  assert.equal(range.endSec, 3);
}

async function testCutRangeAndRipple() {
  const segments = [
    buildSegment({ segment_id: "a", start_sec: 0, end_sec: 1 }),
    buildSegment({ segment_id: "b", start_sec: 1, end_sec: 2 }),
    buildSegment({ segment_id: "c", start_sec: 2, end_sec: 3 }),
    buildSegment({ segment_id: "d", start_sec: 3, end_sec: 4 }),
  ];
  const cut = cutSegmentRangeAndRipple({
    segments,
    segmentIds: ["b", "c"],
  });
  assert.equal(cut.changed, true);
  assert.deepEqual(cut.removedSegmentIds, ["b", "c"]);
  assert.equal(cut.shiftSec, 2);
  assert.equal(cut.segments.length, 2);
  assert.equal(cut.segments[0]?.segment_id, "a");
  assert.equal(cut.segments[1]?.segment_id, "d");
  assert.equal(cut.segments[1]?.start_sec, 1);
  assert.equal(cut.segments[1]?.end_sec, 2);
  assert.equal(
    resolvePlayheadAfterRangeCut({
      playheadSec: 2.4,
      removedStartSec: cut.removedStartSec ?? 0,
      removedEndSec: cut.removedEndSec ?? 0,
      shiftSec: cut.shiftSec,
    }),
    1,
  );
}

async function testRippleDeletePlacementRemapMatrix() {
  const removedStartSec = 10;
  const removedEndSec = 14;

  const before = remapPlacementForRippleDelete({
    startSec: 6,
    endSec: 9,
    removedStartSec,
    removedEndSec,
  });
  assert.equal(before.kind, "unchanged");
  assert.equal(before.startSec, 6);
  assert.equal(before.endSec, 9);

  const after = remapPlacementForRippleDelete({
    startSec: 16,
    endSec: 18,
    removedStartSec,
    removedEndSec,
  });
  assert.equal(after.kind, "shifted");
  assert.equal(after.startSec, 12);
  assert.equal(after.endSec, 14);

  const inside = remapPlacementForRippleDelete({
    startSec: 10.2,
    endSec: 13.5,
    removedStartSec,
    removedEndSec,
  });
  assert.equal(inside.kind, "removed");

  const leftOverlap = remapPlacementForRippleDelete({
    startSec: 8,
    endSec: 11,
    removedStartSec,
    removedEndSec,
  });
  assert.equal(leftOverlap.kind, "trimmed");
  assert.equal(leftOverlap.startSec, 8);
  assert.equal(leftOverlap.endSec, 10);

  const rightOverlap = remapPlacementForRippleDelete({
    startSec: 12,
    endSec: 16,
    removedStartSec,
    removedEndSec,
  });
  assert.equal(rightOverlap.kind, "trimmed");
  assert.equal(rightOverlap.startSec, 10);
  assert.equal(rightOverlap.endSec, 12);

  const spanning = remapPlacementForRippleDelete({
    startSec: 7,
    endSec: 18,
    removedStartSec,
    removedEndSec,
  });
  assert.equal(spanning.kind, "bridged");
  assert.equal(spanning.startSec, 7);
  assert.equal(spanning.endSec, 14);
  assert.equal(spanning.needsAttention, true);
}

async function run() {
  await testFocusModeDefaults();
  await testMoveAndTrimTiming();
  await testPlayheadResolution();
  await testFocusAndPreviewResolution();
  await testSegmentListUpdate();
  await testSplitSegmentAtPlayhead();
  await testDeleteSegmentAndRipple();
  await testResolvePlayheadAfterDelete();
  await testPlayheadSnapAndNavigation();
  await testBoundaryNavigation();
  await testGenericJumpPointNavigation();
  await testDeleteSelectionHandoff();
  await testDisableAndGainEdits();
  await testDisabledSegmentsExcludedFromEffectivePlaybackTime();
  await testAudioEditCutNormalization();
  await testAudioCutSelectionCommitFlow();
  await testAudioEditNextPlayableTimeResolution();
  await testResolveNextAudiblePlaybackTimeWithCuts();
  await testWaveformCutOverlaySpanMapping();
  await testBuildSilenceCutSuggestions();
  await testAcceptedSilenceSuggestionCommitsRealCut();
  await testResolveTranscriptRange();
  await testCutRangeAndRipple();
  await testRippleDeletePlacementRemapMatrix();
  // eslint-disable-next-line no-console
  console.log("Hammer workspace timeline tests passed.");
}

run().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Hammer workspace timeline tests failed:", error);
  process.exit(1);
});
