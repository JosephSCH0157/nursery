import assert from "node:assert/strict";
import {
  buildHammerLaunchContextFromPersistence,
  buildHammerPersistenceSaveRequest,
  loadHammerPersistenceSnapshot,
  saveHammerPersistenceSnapshot,
  readHammerPersistenceTarget,
} from "../src/persistence/hammerPersistence";
import { loadHammerProjectState } from "../src/persistence/hammerSnapshotRead";
import { loadHammerWorkspaceProjects } from "../src/app/hammerRuntimeData";
import { useNewTakeThenOpen as selectTake } from "../src/app/hammerTakeAdoption";
import { projectEditorialAuthorityGraphFromEditPlan } from "../src/editor/hammerRenderAssembly";
import type { HammerWorkspaceSnapshot } from "../src/editor/hammerWorkspaceSnapshot";
import type { HammerPersistenceSnapshot } from "../src/persistence/hammerPersistenceContract";

const target = {
  workspaceId: "11111111-1111-4111-8111-111111111111",
  workpieceId: "22222222-2222-4222-8222-222222222222",
};

const snapshot: HammerWorkspaceSnapshot = {
  workspaceId: target.workspaceId,
  workpieceId: target.workpieceId,
  sessionId: "session_hammer_01",
  sourceMode: "tongs",
  previewMode: "edit-aware",
  editPlanStatus: "dirty",
  editPlanSignature: "sig_abc",
  transcriptSourceId: "transcript_01",
  currentPass: "transcript_cleanup",
  passOrderVersion: 2,
  passStatus: {
    transcript_cleanup: "in_progress",
    retakes: "not_started",
  },
  transcriptSegments: [
    {
      segment_id: "seg_001",
      start_sec: 0,
      end_sec: 4,
      speaker: "S1",
      text: "Line one.",
    },
    {
      segment_id: "seg_002",
      start_sec: 4,
      end_sec: 8,
      speaker: "G1",
      text: "Line two.",
    },
  ],
  selectedSegmentId: "seg_001",
  selectedOverlayRowId: "row_001",
  visualPreviewSettings: {
    white_balance: 12,
    color_amount: 18,
    background_blur: true,
  },
  mediaRef: {
    media_id: "media_01",
    kind: "recording_video",
    source_hint: "local",
    local_relpath: "recordings/episode-1.mp4",
  },
  workspaceMapping: {
    workspace_id: target.workspaceId,
    local_root_abs: "D:\\ForgeMedia\\workspace",
  },
  mediaSourceLabel: "tongs:media_01",
  selectedMacroRecipeRef: "macro:podcast_cleanup.v1",
  lastMacroRunRef: null,
  structuredTranscript: {
    schema_version: 1,
    transcript_id: "transcript_01",
    media_id: "media_01",
    media_signature: "media_sig_01",
    prepared_at: "2026-03-13T10:00:00.000Z",
    structure: "speaker_turns",
    source_media_ref: {
      media_id: "media_01",
      kind: "recording_video",
      source_hint: "local",
      local_relpath: "recordings/episode-1.mp4",
    },
    diarization: {
      label_scheme: "forge-neutral-speakers.v1",
      labels: ["S1", "G1"],
      raw_labels: ["host", "guest"],
      version: "gpt-4o-transcribe",
      provider: "openai",
      provider_request_id: "req_01",
      model: "gpt-4o-transcribe",
    },
    confidence_flags: [],
    segments: [
      {
        segment_id: "seg_001",
        start_sec: 0,
        end_sec: 4,
        speaker: "S1",
        text: "Um line one.",
      },
      {
        segment_id: "seg_002",
        start_sec: 4,
        end_sec: 8,
        speaker: "G1",
        text: "Line two.",
      },
    ],
    derived_text_layers: {
      schema_version: 1,
      active_layer_id: null,
      output_layer_id: "macro_run_01",
      layers: [
        {
          layer_id: "macro_run_01",
          recipe_ref: "macro:podcast_cleanup.v1",
          macro_kind: "filler_cleanup",
          status: "review",
          created_at: "2026-03-13T10:12:00.000Z",
          based_on_transcript_id: "transcript_01",
          summary: {
            changed_segment_count: 1,
            removal_count: 1,
            untouched_segment_count: 1,
          },
          changes: [
            {
              segment_id: "seg_001",
              original_text: "Um line one.",
              cleaned_text: "line one.",
              operations: [
                {
                  kind: "filler_removed",
                  value: "Um",
                  start: 0,
                  end: 3,
                },
              ],
            },
          ],
        },
      ],
    },
    subtitle_outputs: {
      schema_version: 1,
      last_generated_format: "srt",
      srt: {
        format: "srt",
        generated_at: "2026-03-13T10:14:00.000Z",
        source_transcript_id: "transcript_01",
        source_layer_id: "macro_run_01",
        source_kind: "derived",
        source_recipe_ref: "macro:podcast_cleanup.v1",
        approximate_timing: false,
        entry_count: 2,
        content: "1\n00:00:00,000 --> 00:00:04,000\nline one.\n\n2\n00:00:04,000 --> 00:00:08,000\nLine two.",
      },
      vtt: null,
    },
  },
  editPlan: {
    edit_plan_id: "plan_01",
    version: "1",
    created_at: "2026-03-13T10:00:00.000Z",
    updated_at: "2026-03-13T10:05:00.000Z",
    source_transcript_id: "transcript_01",
    preview_mode: "edit-aware",
    instructions: [],
  },
  editorialAuthorityGraph: projectEditorialAuthorityGraphFromEditPlan({
    editPlan: {
      edit_plan_id: "plan_01",
      version: "1",
      created_at: "2026-03-13T10:00:00.000Z",
      updated_at: "2026-03-13T10:05:00.000Z",
      source_transcript_id: "transcript_01",
      preview_mode: "edit-aware",
      instructions: [],
    },
    workspaceId: target.workspaceId,
    workpieceId: target.workpieceId,
    sessionId: "session_hammer_01",
    nowIso: "2026-03-13T10:05:00.000Z",
  }),
  visualPlacements: {
    schema_version: 1,
    status: "prepared",
    source_refs: [
      "transcript:transcript_01",
      "script:2026-03-13T10:00:00.000Z",
      "image-map:2026-03-13T10:05:00.000Z",
    ],
    uncertainty_flags: ["match_missing:image-map-02"],
    placements: [
      {
        placement_id: "placement_image-map-01",
        entry_id: "image-map-01",
        anchor_segment_id: "seg_001",
        matched_segment_ids: ["seg_001"],
        anchor_text: "Line one.",
        asset_ref: "asset_01",
        asset_id: "asset_01",
        asset_path: "assets/image-map/candidates/example.png",
        storage_key: "workpieces/example/assets/image-map/candidates/example.png",
        label: "explainer",
        visual_mode: "comparison",
        start_sec: 0,
        end_sec: 4,
        confidence: 0.91,
        timing_source: "transcript_match",
        status: "placed",
        uncertainty_flags: [],
      },
    ],
  },
  audioPolish: {
    schema_version: 1,
    status: "prepared",
    prepared_passes: ["studio_sound", "level_consistency"],
    source_artifact_paths: ["recordings/episode-1.wav"],
    settings_summary: {
      supported_source: true,
      source_extension: ".wav",
    },
    analysis: {
      schema_version: 1,
      source_ref: "workpiece:recordings/episode-1.wav",
      analyzed_at: "2026-03-25T12:00:00.000Z",
      loudness: {
        integrated_lufs: -18.2,
        loudness_range_lu: 3.1,
        true_peak_dbtp: -1.4,
        rms_dbfs: -20.5,
      },
      segmentation: {
        strategy: "ffmpeg_silencedetect_v1",
        noise_floor_db: -35,
        min_silence_sec: 0.25,
        regions: [
          {
            id: "speech_1",
            start_sec: 0,
            end_sec: 8,
            kind: "speech",
            confidence: 0.99,
          },
        ],
        speech_region_count: 1,
        silence_region_count: 0,
      },
      transcript_prep: {
        strategy: "fixed_chunk_with_silence_bias_v1",
        target_chunk_sec: 60,
        max_chunk_sec: 90,
        chunks: [
          {
            id: "chunk_1",
            chunk_index: 0,
            start_sec: 0,
            end_sec: 8,
            duration_sec: 8,
            boundary_reason: "short_file",
            source: "short_file",
          },
        ],
        chunk_count: 1,
      },
      channel_characterization: {
        channel_count: 1,
        silent_channel: null,
        dual_mono: false,
        phase_correlation: 1,
        phase_concern: false,
      },
      waveform_proxy: {
        version: "v1",
        duration_sec: 8,
        bucket_count: 4,
        bucket_duration_sec: 2,
        channel_mode: "mono_mixdown",
        peaks: [0.1, 0.45, 0.35, 0.7],
      },
    },
    audio_edit: {
      version: "v1",
      operations: [
        {
          id: "cut_01",
          type: "cut",
          start_sec: 1.25,
          end_sec: 2.5,
        },
        {
          id: "cut_02",
          type: "cut",
          start_sec: 6,
          end_sec: 7,
        },
      ],
    },
    source_media_id: "media_01",
    source_media_signature: "media_sig_01",
    processor_version: "forge-v1.2.0/audio-polish.v4",
    prepared_at: "2026-03-13T10:10:05.000Z",
    output_local_relpath: "hammer/prep/audio-polish/episode-1--abcd1234.wav",
    output_workpiece_path: null,
    output_mime_type: "audio/wav",
    output_duration_ms: 8_000,
    failure_code: null,
    failure_reason: null,
  },
};

const saveRequest = buildHammerPersistenceSaveRequest(snapshot);
assert.equal(saveRequest.active_session_id, "session_hammer_01");
assert.equal(saveRequest.edit_plan_signature, "sig_abc");
assert.equal(saveRequest.current_pass, "transcript_cleanup");
assert.equal(saveRequest.pass_order_version, 2);
assert.equal(saveRequest.pass_status?.transcript_cleanup, "in_progress");
assert.equal(saveRequest.macro_recipe_ref, "macro:podcast_cleanup.v1");
assert.equal(saveRequest.last_macro_run_ref, null);
assert.equal(saveRequest.structured_transcript?.data.derived_text_layers?.layers[0]?.layer_id, "macro_run_01");
assert.equal(saveRequest.structured_transcript?.data.derived_text_layers?.output_layer_id, "macro_run_01");
assert.equal(saveRequest.structured_transcript?.data.subtitle_outputs?.last_generated_format, "srt");
assert.equal(saveRequest.structured_transcript?.data.subtitle_outputs?.srt?.source_layer_id, "macro_run_01");
assert.deepEqual(
  saveRequest.speaker_map?.data.default_labels,
  ["S1", "S2", "S3", "G1", "G2"],
);
assert.deepEqual(
  saveRequest.speaker_map?.data.mappings.map((entry) => entry.speaker_label),
  ["S1", "G1"],
);
assert.deepEqual(
  saveRequest.audio_polish?.data.prepared_passes,
  ["studio_sound", "level_consistency"],
);
assert.equal(
  saveRequest.audio_polish?.data.output_local_relpath,
  "hammer/prep/audio-polish/episode-1--abcd1234.wav",
);
assert.equal(
  saveRequest.audio_polish?.data.analysis?.loudness.integrated_lufs,
  -18.2,
);
assert.equal(
  saveRequest.audio_polish?.data.analysis?.transcript_prep.chunks[0]?.source,
  "short_file",
);
assert.equal(
  saveRequest.audio_polish?.data.analysis?.waveform_proxy?.version,
  "v1",
);
assert.equal(
  saveRequest.audio_polish?.data.analysis?.waveform_proxy?.peaks.length,
  saveRequest.audio_polish?.data.analysis?.waveform_proxy?.bucket_count,
);
assert.notEqual(saveRequest.audio_polish?.data.audio_edit, snapshot.audioPolish?.audio_edit);
assert.notEqual(
  saveRequest.audio_polish?.data.audio_edit?.operations,
  snapshot.audioPolish?.audio_edit?.operations,
);
assert.deepEqual(
  saveRequest.audio_polish?.data.audio_edit,
  snapshot.audioPolish?.audio_edit,
);
assert.equal(saveRequest.visual_placements?.data.placements[0]?.asset_ref, "asset_01");
assert.deepEqual(
  saveRequest.visual_placements?.data.uncertainty_flags,
  ["match_missing:image-map-02"],
);
assert.deepEqual(saveRequest.editor_session?.data.visual_preview, {
  white_balance: 12,
  color_amount: 18,
  background_blur: true,
  eye_contact_assist_enabled: false,
  eye_contact_assist_strength: 0.25,
  background_blur_px: 14,
  background_blur_feather_px: 3,
  background_blur_temporal_smoothing: 0.25,
  background_blur_subject_expansion_px: 5,
  background_blur_quality_mode: "medium",
  background_blur_fallback_mode: "disable",
  background_blur_provider: "mediapipe_selfie_segmentation",
  background_replace_enabled: false,
  background_replace_mode: "solid",
  background_replace_color: "#2b2b2b",
  background_replace_image_url: null,
  background_replace_image_asset_path: null,
  background_replace_image_asset_id: null,
  background_replace_image_asset_type: null,
  background_wash_enabled: false,
  background_wash_dim_amount: 0.35,
  background_wash_desaturate_amount: 0.25,
});
assert.equal(saveRequest.editorial_authority?.data.graph_id, "plan_01:authority");

const persistedSnapshot: HammerPersistenceSnapshot = {
  schema_version: 1,
  state: {
    workspace_id: target.workspaceId,
    workpiece_id: target.workpieceId,
    active_session_id: "session_hammer_01",
    current_pass: "transcript_cleanup",
    pass_order_version: 2,
    pass_status: {
      transcript_cleanup: "in_progress",
      retakes: "not_started",
    },
    editor_session_path: "hammer/session/editor-state.v1.json",
    transcript_artifact_path: "hammer/transcript/structured.v1.json",
    transcript_versions_artifact_path: null,
    speaker_map_artifact_path: "hammer/transcript/speaker-map.v1.json",
    visual_placement_artifact_path: "hammer/prep/visual-placements.v1.json",
    audio_polish_artifact_path: "hammer/prep/audio-polish.v1.json",
    edit_plan_artifact_path: "hammer/edit-plan/current.v1.json",
    editorial_authority_artifact_path: "hammer/session/editorial-authority.v1.json",
    edit_plan_signature: "sig_abc",
    prep_status: "prepared",
    alignment_status: "aligned",
    macro_recipe_ref: "macro:podcast_cleanup.v1",
    last_macro_run_ref: null,
    last_opened_at: "2026-03-13T10:10:00.000Z",
    updated_at: "2026-03-13T10:10:05.000Z",
    updated_by: "33333333-3333-4333-8333-333333333333",
  },
  editor_session: {
    path: "hammer/session/editor-state.v1.json",
    updated_at: "2026-03-13T10:10:01.000Z",
    data: saveRequest.editor_session?.data ?? null,
  },
  structured_transcript: {
    path: "hammer/transcript/structured.v1.json",
    updated_at: "2026-03-13T10:10:02.000Z",
    data: saveRequest.structured_transcript?.data ?? null,
  },
  speaker_map: {
    path: "hammer/transcript/speaker-map.v1.json",
    updated_at: "2026-03-13T10:10:03.000Z",
    data: saveRequest.speaker_map?.data ?? null,
  },
  transcript_version_registry: {
    path: null,
    updated_at: null,
    data: null,
  },
  visual_placements: {
    path: "hammer/prep/visual-placements.v1.json",
    updated_at: "2026-03-13T10:10:04.000Z",
    data: saveRequest.visual_placements?.data ?? null,
  },
  visual_timeline: {
    path: null,
    updated_at: null,
    data: null,
  },
  audio_polish: {
    path: "hammer/prep/audio-polish.v1.json",
    updated_at: "2026-03-13T10:10:05.000Z",
    data: saveRequest.audio_polish?.data ?? null,
  },
  edit_plan: {
    path: "hammer/edit-plan/current.v1.json",
    updated_at: "2026-03-13T10:10:06.000Z",
    data: saveRequest.edit_plan?.data ?? null,
  },
  editorial_authority: {
    path: "hammer/session/editorial-authority.v1.json",
    updated_at: "2026-03-13T10:10:06.500Z",
    data: saveRequest.editorial_authority?.data ?? null,
  },
  macro_hooks: {
    recipe_ref: "macro:podcast_cleanup.v1",
    last_run_ref: null,
  },
};

const hydrated = buildHammerLaunchContextFromPersistence(target, persistedSnapshot);
assert.ok(hydrated);
assert.equal(hydrated?.source, "persistence");
assert.equal(hydrated?.launchContext.session_id, "session_hammer_01");
assert.equal(hydrated?.launchContext.transcript.kind, "tongs-stub");
assert.equal(hydrated?.launchContext.media.kind, "tongs-stub");
assert.equal(hydrated?.launchContext.edit_plan, undefined);
assert.equal(
  persistedSnapshot.audio_polish.data?.analysis?.segmentation.regions[0]?.kind,
  "speech",
);
assert.deepEqual(
  persistedSnapshot.audio_polish.data?.analysis?.waveform_proxy?.peaks,
  [0.1, 0.45, 0.35, 0.7],
);
assert.deepEqual(
  persistedSnapshot.audio_polish.data?.audio_edit?.operations,
  [
    {
      id: "cut_01",
      type: "cut",
      start_sec: 1.25,
      end_sec: 2.5,
    },
    {
      id: "cut_02",
      type: "cut",
      start_sec: 6,
      end_sec: 7,
    },
  ],
);

const legacyOnlySnapshot: HammerPersistenceSnapshot = {
  ...persistedSnapshot,
  edit_plan: { ...persistedSnapshot.edit_plan, data: snapshot.editPlan },
  editorial_authority: { path: null, updated_at: null, data: null },
};
const hydratedLegacyOnly = buildHammerLaunchContextFromPersistence(target, legacyOnlySnapshot);
assert.equal(hydratedLegacyOnly, null);

const canonicalOnlySnapshot: HammerPersistenceSnapshot = {
  ...persistedSnapshot,
  edit_plan: { path: null, updated_at: null, data: null },
  editorial_authority: {
    path: "hammer/session/editorial-authority.v1.json",
    updated_at: "2026-03-13T10:10:06.500Z",
    data: saveRequest.editorial_authority?.data ?? null,
  },
};
const hydratedCanonicalOnly = buildHammerLaunchContextFromPersistence(target, canonicalOnlySnapshot);
assert.equal(hydratedCanonicalOnly?.launchContext.edit_plan, undefined);

const fallbackLaunchContextForProjection = {
  workspace_id: target.workspaceId,
  workpiece_id: target.workpieceId,
  session_id: "session_fallback_projection",
  source_mode: "tongs" as const,
  transcript: {
    kind: "tongs-stub" as const,
    transcript_id: "transcript_fallback",
    segments: [],
    label: "transcript_fallback",
  },
  media: {
    kind: "tongs-stub" as const,
    ref: {
      media_id: "media_fallback",
      kind: "recording_video" as const,
      source_hint: "local" as const,
    },
    label: "tongs:media_fallback",
  },
  edit_plan: snapshot.editPlan,
  preview_mode: "edit-aware" as const,
};
const hydratedCanonicalOnlyWithFallback = buildHammerLaunchContextFromPersistence(
  target,
  canonicalOnlySnapshot,
  fallbackLaunchContextForProjection,
);
assert.equal(hydratedCanonicalOnlyWithFallback?.launchContext.edit_plan, undefined);

const hydratedCanonicalOnlyWithGate = buildHammerLaunchContextFromPersistence(
  target,
  canonicalOnlySnapshot,
  fallbackLaunchContextForProjection,
  { allowLegacyEditPlanProjection: true },
);
assert.equal(hydratedCanonicalOnlyWithGate?.launchContext.edit_plan?.source_transcript_id, "transcript_01");

assert.deepEqual(
  readHammerPersistenceTarget("?workspace_id=aaa&workpiece_id=bbb"),
  { workspaceId: "aaa", workpieceId: "bbb" },
);

type GlobalWithRuntime = typeof globalThis & {
  window?: unknown;
  localStorage?: unknown;
  location?: unknown;
};

const originalFetch = globalThis.fetch;
const originalWindow = (globalThis as GlobalWithRuntime).window;
const originalLocalStorage = (globalThis as GlobalWithRuntime).localStorage;
const originalLocation = (globalThis as GlobalWithRuntime).location;
const toApiArtifact = <T,>(artifact: { path: string | null; updated_at: string | null; data: T | null }) => ({
  path: artifact.path,
  file_updated_at: artifact.updated_at,
  data: artifact.data,
});

try {
  const runtimeStorage = {
    getItem: () => "hammer_user_token",
    key: () => null,
    length: 0,
    clear: () => undefined,
    removeItem: () => undefined,
    setItem: () => undefined,
  } as Storage;
  const runtimeLocation = { search: "" } as Location;
  const runtimeGlobals = globalThis as unknown as {
    window?: Window & typeof globalThis;
    localStorage?: Storage;
    location?: Location;
  };
  runtimeGlobals.window = {
    location: runtimeLocation,
    localStorage: runtimeStorage,
  } as Window & typeof globalThis;
  runtimeGlobals.localStorage = runtimeStorage;
  runtimeGlobals.location = runtimeLocation;

  // A populated library must read the same state as the full editor without
  // ever converting its compact card into a persistence write.
  async function verifyRetainedRecordingRoundTrip() {
    const base = "/tongs/workspaces/" + target.workspaceId;
    const hammer = base + "/workpieces/" + target.workpieceId + "/hammer";
    const original = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const replacement = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    let active = original;
    const takes = new Map([original, replacement].map(id => [id, structuredClone(persistedSnapshot)]));
    let saves = 0;
    globalThis.fetch = async (input, init) => {
      const path = new URL(String(input), "http://local.invalid").pathname;
      if (path === base + "/episodes") {
        return Response.json({data:{episodes:[{
          id:target.workpieceId, workspace_id:target.workspaceId, label:"Recorded interview", recorded:true,
          canonical_recording:{id:active,status:"sealed",media_id:active,media_bytes:1234,media_path:active+".wav",media_content_type:"audio/wav"},
        }, {id:"unrecorded",workspace_id:target.workspaceId,label:"Draft"}]}});
      }
      if (path === hammer + "/canonical-recording/retained-takes" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        assert.equal(body.expected_current_id,active);
        assert.ok(takes.has(body.keep_id));
        active = body.keep_id;
        return Response.json({data:{outcome:"adopted",canonical_recording:{id:active}}});
      }
      assert.equal(path,hammer + "/state");
      const current = takes.get(active)!;
      if (init?.method === "PUT") {
        saves++;
        const request = JSON.parse(String(init.body));
        assert.equal(active,replacement);
        assert.equal(request.active_session_id,snapshot.sessionId);
        assert.ok(request.editorial_authority.data);
        for (const key of ["editor_session","structured_transcript","speaker_map","visual_placements",
          "audio_polish","edit_plan","editorial_authority"] as const) {
          current[key].data = request[key].data;
        }
      } else assert.equal(init?.method,"GET");
      return Response.json({data:{snapshot:current}});
    };
    async function select(keepId:string) {
      let opened = "";
      await selectTake({target:{...target,selection:{keepId,currentId:active}},
        open:(_target,receipt)=>{opened=receipt.canonicalRecordingId;}});
      assert.equal(opened,keepId);
    }
    async function reopen(expectedText:string) {
      const [cards, duplicate] = await Promise.all([loadHammerWorkspaceProjects(target.workspaceId),
        loadHammerWorkspaceProjects(target.workspaceId)]);
      assert.deepEqual(cards,duplicate);
      assert.equal(cards.length,2);
      assert.equal(cards[0].recording.mediaPath,active+".wav");
      assert.equal(cards[0].readiness.statusLabel,"Ready");
      assert.equal(cards[1].isEditReady,false);
      const state = await loadHammerProjectState(target);
      const full = await loadHammerPersistenceSnapshot(target);
      assert.ok(state.ok && full.ok);
      assert.deepEqual(state.data,full.data.state);
      assert.equal(full.data.structured_transcript.data?.segments[0].text,expectedText);
      assert.deepEqual(full.data.audio_polish.data?.audio_edit,persistedSnapshot.audio_polish.data?.audio_edit);
      assert.equal(buildHammerLaunchContextFromPersistence(target,full.data)?.source,"persistence");
    }
    await reopen("Line one.");
    await select(replacement);
    const edited = structuredClone(snapshot);
    edited.transcriptSegments[0].text = "Edited second recording.";
    const saved = await saveHammerPersistenceSnapshot(target,buildHammerPersistenceSaveRequest(edited));
    assert.ok(saved.ok);
    assert.equal(saved.data.structured_transcript.data?.segments[0].text,"Edited second recording.");
    await reopen("Edited second recording.");
    await select(original);
    await reopen("Line one.");
    await select(replacement);
    await reopen("Edited second recording.");
    assert.equal(saves,1);
  }
  await verifyRetainedRecordingRoundTrip();

  for (const mismatch of [{workspace_id: "other"}, {workpiece_id: "other"}]) {
    globalThis.fetch = async () => Response.json({data: {snapshot: {state: {...persistedSnapshot.state, ...mismatch}}}});
    assert.equal((await loadHammerProjectState(target)).ok, false);
  }
  for (const failure of [
    async () => Response.json({error: {message: "Denied"}}, {status: 403}),
    async () => new Response("invalid snapshot"),
    async (): Promise<Response> => { throw new Error("Connection interrupted"); },
  ]) {
    globalThis.fetch = failure;
    const card = await loadHammerProjectState(target);
    assert.equal(card.ok, false);
    assert.deepEqual(card, await loadHammerPersistenceSnapshot(target));
  }
  globalThis.fetch = async () => Response.json({data: {snapshot: {state: null}}});
  assert.deepEqual(await loadHammerProjectState(target), {ok: true, status: 200, data: null});

  async function assertInvalidAudioEditPersistsAsCanonicalNull(): Promise<void> {
    globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
      ok: true,
      data: {
        snapshot: {
          schema_version: 1,
          state: persistedSnapshot.state,
          editor_session: toApiArtifact(persistedSnapshot.editor_session),
          structured_transcript: toApiArtifact(persistedSnapshot.structured_transcript),
          speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
          visual_placements: toApiArtifact(persistedSnapshot.visual_placements),
          audio_polish: {
            path: persistedSnapshot.audio_polish.path,
            file_updated_at: persistedSnapshot.audio_polish.updated_at,
            data: {
              ...persistedSnapshot.audio_polish.data,
              audio_edit: {
                version: "v1",
                operations: [
                  {
                    id: "cut_invalid",
                    type: "cut",
                    start_sec: 5,
                    end_sec: 5,
                  },
                ],
              },
            },
          },
          edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
          editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
          macro_hooks: persistedSnapshot.macro_hooks,
        },
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

    const invalidEditResult = await loadHammerPersistenceSnapshot(target);
    assert.equal(invalidEditResult.ok, true);
    assert.equal(invalidEditResult.ok && invalidEditResult.data.audio_polish.data?.audio_edit, null);

    if (!invalidEditResult.ok) {
      throw new Error("Expected invalid audio_edit payload to normalize to a successful null load.");
    }

    const roundTripSaveRequest = buildHammerPersistenceSaveRequest({
      ...snapshot,
      audioPolish: invalidEditResult.data.audio_polish.data,
    });
    assert.equal(roundTripSaveRequest.audio_polish?.data.audio_edit, null);
  }

  await assertInvalidAudioEditPersistsAsCanonicalNull();

  async function assertStructuredTranscriptRoundTripsToCanonicalShape(): Promise<void> {
    globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
      ok: true,
      data: {
        snapshot: {
          schema_version: 1,
          state: persistedSnapshot.state,
          editor_session: toApiArtifact(persistedSnapshot.editor_session),
          structured_transcript: {
            path: persistedSnapshot.structured_transcript.path,
            file_updated_at: persistedSnapshot.structured_transcript.updated_at,
            data: {
              ...persistedSnapshot.structured_transcript.data,
              derived_text_layers: {
                schema_version: 1,
                active_layer_id: "missing_active_layer",
                output_layer_id: "missing_output_layer",
                layers: [
                  {
                    layer_id: "legacy_macro_run",
                    recipe_ref: "macro:podcast_cleanup.v1",
                    macro_kind: "filler_cleanup",
                    status: "review",
                    created_at: "2026-03-13T10:15:00.000Z",
                    based_on_transcript_id: "transcript_01",
                    summary: {
                      changed_segment_count: 1,
                      removal_count: 1,
                      untouched_segment_count: 1,
                    },
                    changes: [
                      {
                        segment_id: "seg_001",
                        original_text: "Um line one.",
                        cleaned_text: "line one.",
                        removed_fillers: [
                          {
                            value: "Um",
                            start: 0,
                            end: 2,
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
              subtitle_outputs: {
                schema_version: 1,
                last_generated_format: "srt",
                srt: {
                  format: "srt",
                  generated_at: "2026-03-13T10:14:00.000Z",
                  source_transcript_id: "transcript_01",
                  source_layer_id: null,
                  source_kind: "raw",
                  source_recipe_ref: null,
                  approximate_timing: false,
                  entry_count: 2,
                  content: "canonical subtitle body",
                },
                vtt: "not-an-artifact",
              },
            },
          },
          speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
          visual_placements: toApiArtifact(persistedSnapshot.visual_placements),
          audio_polish: toApiArtifact(persistedSnapshot.audio_polish),
          edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
          editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
          macro_hooks: persistedSnapshot.macro_hooks,
        },
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

    const result = await loadHammerPersistenceSnapshot(target);
    assert.equal(result.ok, true);
    if (!result.ok) {
      throw new Error("Expected malformed structured_transcript payload to normalize on load.");
    }

    const normalizedTranscript = result.data.structured_transcript.data;
    assert.equal(normalizedTranscript?.derived_text_layers?.active_layer_id, null);
    assert.equal(normalizedTranscript?.derived_text_layers?.output_layer_id, null);
    assert.deepEqual(
      normalizedTranscript?.derived_text_layers?.layers[0]?.changes[0]?.operations,
      [
        {
          kind: "filler_removed",
          value: "Um",
          start: 0,
          end: 2,
        },
      ],
    );
    assert.equal(normalizedTranscript?.subtitle_outputs?.last_generated_format, "srt");
    assert.equal(normalizedTranscript?.subtitle_outputs?.srt?.content, "canonical subtitle body");
    assert.equal(normalizedTranscript?.subtitle_outputs?.vtt, null);

    const roundTripSaveRequest = buildHammerPersistenceSaveRequest({
      ...snapshot,
      structuredTranscript: normalizedTranscript,
    });
    assert.equal(roundTripSaveRequest.structured_transcript?.data.derived_text_layers?.active_layer_id, null);
    assert.equal(roundTripSaveRequest.structured_transcript?.data.derived_text_layers?.output_layer_id, null);
    assert.deepEqual(
      roundTripSaveRequest.structured_transcript?.data.derived_text_layers?.layers[0]?.changes[0]?.operations,
      [
        {
          kind: "filler_removed",
          value: "Um",
          start: 0,
          end: 2,
        },
      ],
    );
    assert.equal(roundTripSaveRequest.structured_transcript?.data.subtitle_outputs?.vtt, null);
  }

  await assertStructuredTranscriptRoundTripsToCanonicalShape();

  async function assertCanonicalTranscriptSegmentsWinOverStructuredTranscriptSegments(): Promise<void> {
    const truncatedStructuredTranscript = {
      ...(snapshot.structuredTranscript ?? {
        schema_version: 1,
        transcript_id: snapshot.transcriptSourceId,
        media_id: null,
        media_signature: null,
        prepared_at: "2026-04-11T00:00:00.000Z",
        structure: "speaker_turns",
        source_media_ref: null,
        diarization: {
          label_scheme: "forge-neutral-speakers.v1",
          labels: ["S1"],
          raw_labels: [],
          version: null,
          provider: "openai",
          provider_request_id: null,
          model: null,
        },
        confidence_flags: [],
        segments: [],
        derived_text_layers: {
          schema_version: 1,
          active_layer_id: null,
          output_layer_id: null,
          layers: [],
        },
        subtitle_outputs: {
          schema_version: 1,
          last_generated_format: null,
          srt: null,
          vtt: null,
        },
      }),
      segments: [
        {
          segment_id: snapshot.transcriptSegments[0]?.segment_id ?? "seg_001",
          start_sec: 0,
          end_sec: 4,
          speaker: "S1",
          text: "Truncated",
        },
      ],
    };

    const saveRequest = buildHammerPersistenceSaveRequest({
      ...snapshot,
      structuredTranscript: truncatedStructuredTranscript,
      transcriptSegments: [
        ...snapshot.transcriptSegments,
        {
          segment_id: "seg_disabled",
          start_sec: 8,
          end_sec: 10,
          speaker: "S1",
          text: "Disabled segment",
          is_disabled: true,
        },
      ],
    });

    assert.equal(saveRequest.structured_transcript?.data.segments.length, 3);
    assert.equal(
      saveRequest.structured_transcript?.data.segments.some((segment) => segment.segment_id === "seg_disabled" && segment.is_disabled === true),
      true,
    );
  }

  await assertCanonicalTranscriptSegmentsWinOverStructuredTranscriptSegments();

  async function assertVisualPlacementsRoundTripToCanonicalShape(): Promise<void> {
    globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
      ok: true,
      data: {
        snapshot: {
          schema_version: 1,
          state: persistedSnapshot.state,
          editor_session: toApiArtifact(persistedSnapshot.editor_session),
          structured_transcript: toApiArtifact(persistedSnapshot.structured_transcript),
          speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
          visual_placements: {
            path: persistedSnapshot.visual_placements.path,
            file_updated_at: persistedSnapshot.visual_placements.updated_at,
            data: {
              ...persistedSnapshot.visual_placements.data,
              source_refs: ["transcript:transcript_01", "", "transcript:transcript_01"],
              uncertainty_flags: ["match_missing:image-map-02", "", "match_missing:image-map-02"],
              placements: [
                {
                  placement_id: "placement_invalid",
                  entry_id: "image-map-invalid",
                  anchor_segment_id: "seg_001",
                  asset_ref: "asset_invalid",
                  start_sec: 5,
                  end_sec: 4,
                  timing_source: "weird",
                  status: "bad",
                  matched_segment_ids: ["seg_001", ""],
                  uncertainty_flags: ["timeline_remap_review", ""],
                },
                {
                  ...persistedSnapshot.visual_placements.data?.placements[0],
                  matched_segment_ids: ["seg_001", "", "seg_001"],
                  uncertainty_flags: ["", "timeline_remap_review", "timeline_remap_review"],
                  overlay_geometry: {
                    x: -1,
                    y: 2,
                    width: 0.01,
                    height: 9,
                    anchor: "nonsense",
                  },
                  animation_preset: "bad-preset",
                  overlay_opacity: 2,
                },
              ],
            },
          },
          audio_polish: toApiArtifact(persistedSnapshot.audio_polish),
          edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
          editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
          macro_hooks: persistedSnapshot.macro_hooks,
        },
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

    const result = await loadHammerPersistenceSnapshot(target);
    assert.equal(result.ok, true);
    if (!result.ok) {
      throw new Error("Expected malformed visual_placements payload to normalize on load.");
    }

    const normalizedVisualPlacements = result.data.visual_placements.data;
    assert.deepEqual(normalizedVisualPlacements?.source_refs, [
      "transcript:transcript_01",
    ]);
    assert.deepEqual(normalizedVisualPlacements?.uncertainty_flags, [
      "match_missing:image-map-02",
    ]);
    assert.equal(normalizedVisualPlacements?.placements.length, 1);
    assert.deepEqual(normalizedVisualPlacements?.placements[0]?.matched_segment_ids, [
      "seg_001",
    ]);
    assert.deepEqual(normalizedVisualPlacements?.placements[0]?.uncertainty_flags, [
      "timeline_remap_review",
    ]);
    assert.deepEqual(normalizedVisualPlacements?.placements[0]?.overlay_geometry, {
      x: 0,
      y: 1,
      width: 0.05,
      height: 1,
      anchor: "top_left",
    });
    assert.equal(normalizedVisualPlacements?.placements[0]?.animation_preset, null);
    assert.equal(normalizedVisualPlacements?.placements[0]?.overlay_opacity, 1);

    const roundTripSaveRequest = buildHammerPersistenceSaveRequest({
      ...snapshot,
      visualPlacements: normalizedVisualPlacements,
    });
    assert.deepEqual(roundTripSaveRequest.visual_placements?.data.source_refs, [
      "transcript:transcript_01",
    ]);
    assert.deepEqual(roundTripSaveRequest.visual_placements?.data.placements[0]?.matched_segment_ids, [
      "seg_001",
    ]);
    assert.equal(roundTripSaveRequest.visual_placements?.data.placements.length, 1);
    assert.equal(roundTripSaveRequest.visual_placements?.data.placements[0]?.animation_preset, null);
    assert.equal(roundTripSaveRequest.visual_placements?.data.placements[0]?.overlay_opacity, 1);
  }

  await assertVisualPlacementsRoundTripToCanonicalShape();

  async function assertOrchestrationStateRoundTripsToCanonicalShape(): Promise<void> {
    globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
      ok: true,
      data: {
        snapshot: {
          schema_version: 1,
          state: {
            ...persistedSnapshot.state,
            current_pass: "bogus_pass",
            pass_order_version: 0,
            pass_status: {
              retakes: "completed",
              ready: "bad_state",
              unknown_pass: "in_progress",
            },
            prep_status: "mystery",
            alignment_status: "drifted",
            edit_plan_signature: " ",
            macro_recipe_ref: " ",
            last_macro_run_ref: "macro_run_02",
          },
          editor_session: toApiArtifact(persistedSnapshot.editor_session),
          structured_transcript: toApiArtifact(persistedSnapshot.structured_transcript),
          speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
          visual_placements: toApiArtifact(persistedSnapshot.visual_placements),
          audio_polish: toApiArtifact(persistedSnapshot.audio_polish),
          edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
          editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
          macro_hooks: {
            recipe_ref: " ",
            last_run_ref: "macro_run_02",
          },
        },
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

    const result = await loadHammerPersistenceSnapshot(target);
    assert.equal(result.ok, true);
    if (!result.ok) {
      throw new Error("Expected malformed orchestration state to normalize on load.");
    }

    assert.equal(result.data.state?.current_pass, "transcript_cleanup");
    assert.equal(result.data.state?.pass_order_version, 3);
    assert.equal(result.data.state?.prep_status, "idle");
    assert.equal(result.data.state?.alignment_status, "not_started");
    assert.equal(result.data.state?.pass_status.transcript_cleanup, "in_progress");
    assert.equal(result.data.state?.pass_status.retakes, "completed");
    assert.equal(result.data.state?.pass_status.ready, "not_started");
    assert.equal(result.data.state?.edit_plan_signature, null);
    assert.equal(result.data.state?.macro_recipe_ref, null);
    assert.equal(result.data.state?.last_macro_run_ref, "macro_run_02");
    assert.equal(result.data.macro_hooks.recipe_ref, null);
    assert.equal(result.data.macro_hooks.last_run_ref, "macro_run_02");

    const roundTripSaveRequest = buildHammerPersistenceSaveRequest({
      ...snapshot,
      transcriptSegments: [],
      currentPass: result.data.state?.current_pass ?? "transcript_cleanup",
      passOrderVersion: result.data.state?.pass_order_version ?? 2,
      passStatus: result.data.state?.pass_status ?? {},
      editPlanSignature: result.data.state?.edit_plan_signature ?? "",
      selectedMacroRecipeRef: result.data.macro_hooks.recipe_ref ?? null,
      lastMacroRunRef: result.data.macro_hooks.last_run_ref ?? null,
    });
    assert.equal(roundTripSaveRequest.current_pass, "transcript_cleanup");
    assert.equal(roundTripSaveRequest.pass_order_version, 3);
    assert.equal(roundTripSaveRequest.prep_status, "idle");
    assert.equal(roundTripSaveRequest.alignment_status, "not_started");
    assert.equal(roundTripSaveRequest.pass_status?.transcript_cleanup, "in_progress");
    assert.equal(roundTripSaveRequest.pass_status?.retakes, "completed");
    assert.equal(roundTripSaveRequest.pass_status?.ready, "not_started");
    assert.equal(roundTripSaveRequest.edit_plan_signature, null);
    assert.equal(roundTripSaveRequest.macro_recipe_ref, null);
    assert.equal(roundTripSaveRequest.last_macro_run_ref, "macro_run_02");
  }

  await assertOrchestrationStateRoundTripsToCanonicalShape();

  async function assertVisualPreviewSettingsRoundTripToCanonicalShape(): Promise<void> {
    globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
      ok: true,
      data: {
        snapshot: {
          schema_version: 1,
          state: persistedSnapshot.state,
          editor_session: {
            path: persistedSnapshot.editor_session.path,
            file_updated_at: persistedSnapshot.editor_session.updated_at,
            data: {
              ...persistedSnapshot.editor_session.data,
              visual_preview: {
                white_balance: 140.6,
                color_amount: -181.2,
                background_blur: "yes",
              },
            },
          },
          structured_transcript: toApiArtifact(persistedSnapshot.structured_transcript),
          speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
          visual_placements: toApiArtifact(persistedSnapshot.visual_placements),
          audio_polish: toApiArtifact(persistedSnapshot.audio_polish),
          edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
          editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
          macro_hooks: persistedSnapshot.macro_hooks,
        },
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

    const result = await loadHammerPersistenceSnapshot(target);
    assert.equal(result.ok, true);
    if (!result.ok) {
      throw new Error("Expected malformed visual_preview payload to normalize on load.");
    }

    assert.deepEqual(result.data.editor_session.data?.visual_preview, {
      white_balance: 100,
      color_amount: -100,
      background_blur: false,
      eye_contact_assist_enabled: false,
      eye_contact_assist_strength: 0.25,
      background_blur_px: 14,
      background_blur_feather_px: 3,
      background_blur_temporal_smoothing: 0.25,
      background_blur_subject_expansion_px: 5,
      background_blur_quality_mode: "medium",
      background_blur_fallback_mode: "disable",
      background_blur_provider: "mediapipe_selfie_segmentation",
      background_replace_enabled: false,
      background_replace_mode: "solid",
      background_replace_color: "#2b2b2b",
      background_replace_image_url: null,
      background_replace_image_asset_path: null,
      background_replace_image_asset_id: null,
      background_replace_image_asset_type: null,
      background_wash_enabled: false,
      background_wash_dim_amount: 0.35,
      background_wash_desaturate_amount: 0.25,
    });

    const roundTripSaveRequest = buildHammerPersistenceSaveRequest({
      ...snapshot,
      visualPreviewSettings: result.data.editor_session.data?.visual_preview ?? snapshot.visualPreviewSettings,
    });
    assert.deepEqual(roundTripSaveRequest.editor_session?.data.visual_preview, {
      white_balance: 100,
      color_amount: -100,
      background_blur: false,
      eye_contact_assist_enabled: false,
      eye_contact_assist_strength: 0.25,
      background_blur_px: 14,
      background_blur_feather_px: 3,
      background_blur_temporal_smoothing: 0.25,
      background_blur_subject_expansion_px: 5,
      background_blur_quality_mode: "medium",
      background_blur_fallback_mode: "disable",
      background_blur_provider: "mediapipe_selfie_segmentation",
      background_replace_enabled: false,
      background_replace_mode: "solid",
      background_replace_color: "#2b2b2b",
      background_replace_image_url: null,
      background_replace_image_asset_path: null,
      background_replace_image_asset_id: null,
      background_replace_image_asset_type: null,
      background_wash_enabled: false,
      background_wash_dim_amount: 0.35,
      background_wash_desaturate_amount: 0.25,
    });
  }

  await assertVisualPreviewSettingsRoundTripToCanonicalShape();

  for(const height of [720,1080,2160,null] as const) {
    globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
      ok: true,
      data: {
        snapshot: {
          schema_version: 1,
          state: persistedSnapshot.state,
          editor_session: {
            path: persistedSnapshot.editor_session.path,
            file_updated_at: persistedSnapshot.editor_session.updated_at,
            data: {
              ...persistedSnapshot.editor_session.data,
              visual_preview: {
                delivery_height: height,
              },
            },
          },
          structured_transcript: toApiArtifact(persistedSnapshot.structured_transcript),
          speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
          visual_placements: toApiArtifact(persistedSnapshot.visual_placements),
          audio_polish: toApiArtifact(persistedSnapshot.audio_polish),
          edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
          editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
          macro_hooks: persistedSnapshot.macro_hooks,
        },
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

    const loaded=await loadHammerPersistenceSnapshot(target);
    if(!loaded.ok)throw Error("Expected a saved editor session.");
    const settings=loaded.data.editor_session.data?.visual_preview;
    const expected=height===720||height===1080?height:undefined;
    assert.equal(settings?.delivery_height,expected);
    const saved=buildHammerPersistenceSaveRequest({...snapshot,visualPreviewSettings:settings??snapshot.visualPreviewSettings});
    assert.equal(saved.editor_session?.data.visual_preview?.delivery_height,expected);
  }

  async function assertVisualPreviewCheckerboardReplacementRoundTrip(): Promise<void> {
    globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
      ok: true,
      data: {
        snapshot: {
          schema_version: 1,
          state: persistedSnapshot.state,
          editor_session: {
            path: persistedSnapshot.editor_session.path,
            file_updated_at: persistedSnapshot.editor_session.updated_at,
            data: {
              ...persistedSnapshot.editor_session.data,
              visual_preview: {
                white_balance: 0,
                color_amount: 0,
                background_blur: false,
                background_replace_enabled: true,
                background_replace_mode: "checkerboard",
                background_replace_color: "#2b2b2b",
              },
            },
          },
          structured_transcript: toApiArtifact(persistedSnapshot.structured_transcript),
          speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
          visual_placements: toApiArtifact(persistedSnapshot.visual_placements),
          audio_polish: toApiArtifact(persistedSnapshot.audio_polish),
          edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
          editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
          macro_hooks: persistedSnapshot.macro_hooks,
        },
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

    const loaded = await loadHammerPersistenceSnapshot(target);
    assert.equal(loaded.ok, true);
    if (!loaded.ok) {
      throw new Error("Expected visual_preview checkerboard to load.");
    }

    assert.deepEqual(loaded.data.editor_session.data?.visual_preview, {
      white_balance: 0,
      color_amount: 0,
      background_blur: false,
      eye_contact_assist_enabled: false,
      eye_contact_assist_strength: 0.25,
      background_blur_px: 14,
      background_blur_feather_px: 3,
      background_blur_temporal_smoothing: 0.25,
      background_blur_subject_expansion_px: 5,
      background_blur_quality_mode: "medium",
      background_blur_fallback_mode: "disable",
      background_blur_provider: "mediapipe_selfie_segmentation",
      background_replace_enabled: true,
      background_replace_mode: "checkerboard",
      background_replace_color: "#2b2b2b",
      background_replace_image_url: null,
      background_replace_image_asset_path: null,
      background_replace_image_asset_id: null,
      background_replace_image_asset_type: null,
      background_wash_enabled: false,
      background_wash_dim_amount: 0.35,
      background_wash_desaturate_amount: 0.25,
    });

    const roundTripSaveRequest = buildHammerPersistenceSaveRequest({
      ...snapshot,
      visualPreviewSettings: loaded.data.editor_session.data?.visual_preview ?? snapshot.visualPreviewSettings,
    });
    assert.deepEqual(roundTripSaveRequest.editor_session?.data.visual_preview, {
      white_balance: 0,
      color_amount: 0,
      background_blur: false,
      eye_contact_assist_enabled: false,
      eye_contact_assist_strength: 0.25,
      background_blur_px: 14,
      background_blur_feather_px: 3,
      background_blur_temporal_smoothing: 0.25,
      background_blur_subject_expansion_px: 5,
      background_blur_quality_mode: "medium",
      background_blur_fallback_mode: "disable",
      background_blur_provider: "mediapipe_selfie_segmentation",
      background_replace_enabled: true,
      background_replace_mode: "checkerboard",
      background_replace_color: "#2b2b2b",
      background_replace_image_url: null,
      background_replace_image_asset_path: null,
      background_replace_image_asset_id: null,
      background_replace_image_asset_type: null,
      background_wash_enabled: false,
      background_wash_dim_amount: 0.35,
      background_wash_desaturate_amount: 0.25,
    });
  }

  await assertVisualPreviewCheckerboardReplacementRoundTrip();

  globalThis.fetch = async (): Promise<Response> => new Response(JSON.stringify({
    ok: true,
    data: {
      snapshot: {
        schema_version: 1,
        state: persistedSnapshot.state,
        editor_session: toApiArtifact(persistedSnapshot.editor_session),
        structured_transcript: toApiArtifact(persistedSnapshot.structured_transcript),
        speaker_map: toApiArtifact(persistedSnapshot.speaker_map),
        visual_placements: toApiArtifact(persistedSnapshot.visual_placements),
        audio_polish: {
          path: persistedSnapshot.audio_polish.path,
          file_updated_at: persistedSnapshot.audio_polish.updated_at,
          data: {
            ...persistedSnapshot.audio_polish.data,
            audio_edit: undefined,
          },
        },
        edit_plan: toApiArtifact(persistedSnapshot.edit_plan),
        editorial_authority: toApiArtifact(persistedSnapshot.editorial_authority),
        macro_hooks: persistedSnapshot.macro_hooks,
      },
    },
  }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

  const legacyEditResult = await loadHammerPersistenceSnapshot(target);
  assert.equal(legacyEditResult.ok, true);
  assert.equal(legacyEditResult.ok && legacyEditResult.data.audio_polish.data?.audio_edit, null);
} finally {
  globalThis.fetch = originalFetch;
  const runtimeGlobals = globalThis as unknown as {
    window?: Window & typeof globalThis;
    localStorage?: Storage;
    location?: Location;
  };
  if (originalWindow === undefined) {
    delete runtimeGlobals.window;
  } else {
    runtimeGlobals.window = originalWindow as Window & typeof globalThis;
  }
  if (originalLocalStorage === undefined) {
    delete runtimeGlobals.localStorage;
  } else {
    runtimeGlobals.localStorage = originalLocalStorage as Storage;
  }
  if (originalLocation === undefined) {
    delete runtimeGlobals.location;
  } else {
    runtimeGlobals.location = originalLocation as Location;
  }
}



