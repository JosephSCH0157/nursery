import type { HammerEditPlan, HammerPreviewMode } from "../../../../packages/contracts/hammer/edit-plan.contract";
import type { HammerLaunchContext, HammerLaunchSourceMode } from "../../../../packages/contracts/hammer/launch-context.contract";
import type { MediaRef, WorkspaceMediaMapping } from "../../../../packages/contracts/hammer/media-resolver.contract";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";
import { cloneHammerEditorialAuthorityGraph, type HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import { createSemanticEditPlanSignature } from "../lib/editPlanSignature";
import { buildHammerCaptionPreviewModel } from "../lib/hammerCaptionPreview";
import { buildHammerReleasePrepPackage, type HammerReleasePrepPackage, type HammerReleaseProfileAuthority } from "../lib/hammerReleasePrepPackage";
import type {
  HammerPersistedAudioPolish, HammerPersistedStructuredTranscript,
  HammerPersistedVisualPlacements, HammerPersistedVisualPreviewSettings,
} from "../persistence/hammerPersistenceContract";
import { preserveTranscriptMetadata } from "../prep/hammerPrep";
import { cloneHammerStructuredTranscript, setHammerDerivedTextLayerOutput } from "../macros/hammerDerivedTranscriptLayers";
import { deriveLegacyVisualPlacementsFromTimeline } from "../visuals/persistence/hammerVisualTimelineLegacyAdapter";
import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import {
  buildHammerRenderAssembly,
  projectEditPlanFromEditorialAuthorityGraph,
  projectEditorialAuthorityGraphFromEditPlan,
  type HammerRenderAssemblyResult,
} from "./hammerRenderAssembly";
import { projectHammerCaptionsForRelease } from "./useHammerWorkspaceShellCaptions";
import type { HammerCaptionBuildState, HammerCaptionEditedState, HammerCaptionFormattingState } from "./hammerWorkspaceShellCaptionUtils";
import { createFallbackEditPlan } from "./hammerWorkspaceShellMediaUtils";
import { projectHammerPackagingIntent } from "../lib/hammerPackageMediaAuthority";
import { applyWaveformCuts } from "./hammerWaveformCuts";
import { releaseCues } from "../lib/hammerSubtitleExports";
import { audioBookends } from "../lib/hammerAudioBookends";
import { checkReleaseTiming, packageReleaseTimeline } from "./hammerPackagingTiming";

import { releaseCapabilities, HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES } from "./hammerReleaseRuntimeCapabilities";
export { HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES };

export interface HammerWorkspaceShellReleasePackageInput {
  packageTiming?: import("./hammerPackagingTiming").PackageTiming;
  releaseProfileAuthority: HammerReleaseProfileAuthority; workspaceId: string;
  workpieceId: string;
  sessionId: string | null;
  sourceMode: HammerLaunchSourceMode;
  previewMode: HammerPreviewMode;
  transcriptSourceId: string;
  editPlan: HammerEditPlan;
  transcriptSegments: HammerTranscriptSegment[];
  structuredTranscript: HammerPersistedStructuredTranscript | null;
  transcriptPreparedAt: string;
  outputSelection: { layerId: string | null; sourceRecipeRef: string | null };
  captionFormatting: HammerCaptionFormattingState;
  selectedCaptionArtifactFormat: "srt" | "vtt";
  captionBuildState: HammerCaptionBuildState | null;
  captionEditedState: HammerCaptionEditedState | null;
  editorialAuthorityGraph: HammerEditorialAuthorityGraph | null;
  canonicalGraphUpdatedAt: string;
  visualTimeline: HammerVisualTimelineState | null;
  visualPlacements: HammerPersistedVisualPlacements | null;
  audioPolish: HammerPersistedAudioPolish | null;
  selectedSegmentId: string | null;
  selectedClipId: string | null;
  mediaRef: MediaRef | null;
  workspaceMapping: WorkspaceMediaMapping | null;
  mediaSourceLabel: string | null;
  visualPreview: HammerPersistedVisualPreviewSettings;
  editorLastOpenedAt: string;
  ffmpegAvailable: boolean;
}

export interface HammerWorkspaceShellReleasePackageProjection {
  transcriptForRelease: HammerPersistedStructuredTranscript;
  currentReleasePackage: HammerReleasePrepPackage;
  timelineRevision: string;
  canonicalGraph: HammerEditorialAuthorityGraph;
  renderAssembly: HammerRenderAssemblyResult;
  subtitles: { srt: string | null; vtt: string | null }; }
export interface HammerWorkspaceShellReleaseBasisInput {
  packageTiming?: import("./hammerPackagingTiming").PackageTiming;
  releaseProfileAuthority: HammerReleaseProfileAuthority;
  launchContext: HammerLaunchContext;
  previewMode: HammerPreviewMode;
  transcriptSourceId: string;
  transcriptSegments: HammerTranscriptSegment[];
  structuredTranscript: HammerPersistedStructuredTranscript | null;
  outputSelection: { layerId: string | null; sourceRecipeRef: string | null };
  captionFormatting: HammerCaptionFormattingState;
  selectedCaptionArtifactFormat: "srt" | "vtt";
  captionBuildState: HammerCaptionBuildState | null;
  captionEditedState: HammerCaptionEditedState | null;
  editorialAuthorityGraph: HammerEditorialAuthorityGraph | null;
  visualTimeline: HammerVisualTimelineState | null;
  visualPlacements: HammerPersistedVisualPlacements | null;
  audioPolish: HammerPersistedAudioPolish | null;
  selectedSegmentId: string | null;
  selectedClipId: string | null;
  mediaRef: MediaRef | null;
  workspaceMapping: WorkspaceMediaMapping | null;
  mediaSourceLabel: string | null;
  deliveryHeight?: 720 | 1080;
  visualWhiteBalance: HammerPersistedVisualPreviewSettings["white_balance"];
  visualColorAmount: HammerPersistedVisualPreviewSettings["color_amount"];
  visualBackgroundBlur: boolean;
  visualEyeContactAssistEnabled: boolean;
  visualEyeContactAssistStrength: number;
  visualBackgroundBlurPx: number;
  visualBackgroundBlurFeatherPx: number;
  visualBackgroundBlurTemporalSmoothing: number;
  visualBackgroundBlurSubjectExpansionPx: number;
  visualBackgroundBlurQualityMode: HammerPersistedVisualPreviewSettings["background_blur_quality_mode"];
  visualBackgroundBlurFallbackMode: HammerPersistedVisualPreviewSettings["background_blur_fallback_mode"];
  visualBackgroundBlurProviderId: string | null;
  visualBackgroundReplaceEnabled: boolean;
  visualBackgroundReplaceMode: HammerPersistedVisualPreviewSettings["background_replace_mode"];
  visualBackgroundReplaceColor: string;
  visualBackgroundReplaceImageUrl: string;
  visualBackgroundReplaceImageAssetPath: string | null;
  selectedBackgroundReplacementAssetId: string | null;
  visualBackgroundWashEnabled: boolean;
  visualBackgroundWashDimAmount: number;
  visualBackgroundWashDesaturateAmount: number;
  ffmpegAvailable: boolean;
}

export function buildHammerWorkspaceShellReleaseBasis(
  input: HammerWorkspaceShellReleaseBasisInput,
  now: () => string = () => new Date().toISOString(),
): HammerWorkspaceShellReleasePackageProjection {
  const editPlan = input.launchContext.edit_plan
    ? {
      ...input.launchContext.edit_plan,
      instructions: input.launchContext.edit_plan.instructions.map((instruction) => ({ ...instruction })),
    }
    : createFallbackEditPlan(input.launchContext, input.transcriptSourceId, input.previewMode);
  const transcriptPreparedAt = input.structuredTranscript?.transcript_id === input.transcriptSourceId
    ? input.structuredTranscript.prepared_at ?? now()
    : now();
  return buildHammerWorkspaceShellReleasePackage({
    packageTiming: input.packageTiming, releaseProfileAuthority: input.releaseProfileAuthority,
    workspaceId: input.launchContext.workspace_id,
    workpieceId: input.launchContext.workpiece_id,
    sessionId: input.launchContext.session_id ?? null,
    sourceMode: input.launchContext.source_mode,
    previewMode: input.previewMode,
    transcriptSourceId: input.transcriptSourceId,
    editPlan,
    transcriptSegments: input.transcriptSegments,
    structuredTranscript: input.structuredTranscript,
    transcriptPreparedAt,
    outputSelection: input.outputSelection,
    captionFormatting: input.captionFormatting,
    selectedCaptionArtifactFormat: input.selectedCaptionArtifactFormat,
    captionBuildState: input.captionBuildState,
    captionEditedState: input.captionEditedState,
    editorialAuthorityGraph: input.editorialAuthorityGraph,
    canonicalGraphUpdatedAt: input.editorialAuthorityGraph?.updated_at ?? editPlan.updated_at,
    visualTimeline: input.visualTimeline,
    visualPlacements: input.visualPlacements,
    audioPolish: input.audioPolish,
    selectedSegmentId: input.selectedSegmentId,
    selectedClipId: input.selectedClipId,
    mediaRef: input.mediaRef,
    workspaceMapping: input.workspaceMapping,
    mediaSourceLabel: input.mediaSourceLabel,
    visualPreview: {
      delivery_height: input.deliveryHeight,
      white_balance: input.visualWhiteBalance,
      color_amount: input.visualColorAmount,
      background_blur: input.visualBackgroundBlur,
      eye_contact_assist_enabled: input.visualEyeContactAssistEnabled,
      eye_contact_assist_strength: input.visualEyeContactAssistStrength,
      background_blur_px: input.visualBackgroundBlurPx,
      background_blur_feather_px: input.visualBackgroundBlurFeatherPx,
      background_blur_temporal_smoothing: input.visualBackgroundBlurTemporalSmoothing,
      background_blur_subject_expansion_px: input.visualBackgroundBlurSubjectExpansionPx,
      background_blur_quality_mode: input.visualBackgroundBlurQualityMode,
      background_blur_fallback_mode: input.visualBackgroundBlurFallbackMode,
      background_blur_provider: input.visualBackgroundBlurProviderId ?? "mediapipe_selfie_segmentation",
      background_replace_enabled: input.visualBackgroundReplaceEnabled,
      background_replace_mode: input.visualBackgroundReplaceMode,
      background_replace_color: input.visualBackgroundReplaceColor,
      background_replace_image_url: input.visualBackgroundReplaceImageUrl.trim() ? input.visualBackgroundReplaceImageUrl.trim() : null,
      background_replace_image_asset_path: input.visualBackgroundReplaceImageAssetPath,
      background_replace_image_asset_id: input.selectedBackgroundReplacementAssetId,
      background_replace_image_asset_type: input.visualBackgroundReplaceImageAssetPath ? "image" : null,
      background_wash_enabled: input.visualBackgroundWashEnabled,
      background_wash_dim_amount: input.visualBackgroundWashDimAmount,
      background_wash_desaturate_amount: input.visualBackgroundWashDesaturateAmount,
    },
    editorLastOpenedAt: now(),
    ffmpegAvailable: input.ffmpegAvailable,
  });
}

export function buildHammerWorkspaceShellReleasePackage(
  input: HammerWorkspaceShellReleasePackageInput,
): HammerWorkspaceShellReleasePackageProjection {
  const exportTranscriptSegments = input.transcriptSegments
    .filter((segment) => !segment.is_disabled)
    .map((segment) => ({ ...segment }));
  let transcriptForRelease = preserveTranscriptMetadata(
    exportTranscriptSegments,
    cloneHammerStructuredTranscript(input.structuredTranscript),
    input.mediaRef,
    input.transcriptSourceId,
  );
  transcriptForRelease = {
    ...transcriptForRelease,
    prepared_at: input.transcriptPreparedAt,
  };
  transcriptForRelease = setHammerDerivedTextLayerOutput(
    transcriptForRelease,
    input.outputSelection.layerId,
  );
  const selectedLayer = transcriptForRelease.derived_text_layers?.layers.find(
    (layer) => layer.layer_id === input.outputSelection.layerId && layer.status !== "discarded",
  ) ?? null;
  if (
    selectedLayer?.macro_kind === "speaker_solo"
    || selectedLayer?.macro_kind === "speaker_interview"
    || selectedLayer?.macro_kind === "speaker_monologue"
  ) {
    const suppressedSegmentIds = new Set(
      selectedLayer.changes
        .filter((change) => change.cleaned_text.trim().length === 0)
        .map((change) => change.segment_id),
    );
    transcriptForRelease = {
      ...transcriptForRelease,
      segments: transcriptForRelease.segments.filter((segment) => !suppressedSegmentIds.has(segment.segment_id)),
    };
  }
  const priorOutputs = transcriptForRelease.subtitle_outputs;
  transcriptForRelease = projectHammerCaptionsForRelease({
    transcript: transcriptForRelease,
    outputLayerId: input.outputSelection.layerId,
    outputRecipeRef: input.outputSelection.sourceRecipeRef,
    formatting: input.captionFormatting,
    selectedFormat: input.selectedCaptionArtifactFormat,
    buildState: input.captionBuildState,
    editedState: input.captionEditedState,
  });

  const editPlan = structuredClone(input.editPlan);
  const canonicalGraph = input.editorialAuthorityGraph
    ? {
      ...cloneHammerEditorialAuthorityGraph(structuredClone(input.editorialAuthorityGraph)),
      updated_at: input.canonicalGraphUpdatedAt,
    }
    : projectEditorialAuthorityGraphFromEditPlan({
      editPlan,
      workspaceId: input.workspaceId,
      workpieceId: input.workpieceId,
      sessionId: input.sessionId ?? editPlan.session_id ?? `${input.workpieceId}:session`,
    });
  const canonicalEditPlan = projectEditPlanFromEditorialAuthorityGraph({ graph: canonicalGraph, fallback: editPlan });
  const timelineRevision = createSemanticEditPlanSignature(
    input.transcriptSourceId,
    input.previewMode,
    canonicalEditPlan.instructions,
  );
  const runtimeCapabilities = releaseCapabilities(input.ffmpegAvailable);
  const mix = input.releaseProfileAuthority?.profile === "audio_episode" ? audioBookends(input.visualTimeline) : undefined;
  const timing = mix ? {
    introDurationSec:(mix.find(p=>p.role==="intro")?.durationMs ?? 0)/1000,
    outroDurationSec:(mix.find(p=>p.role==="outro")?.durationMs ?? 0)/1000,
    issue:undefined, compositionDurationSec:(input.mediaRef?.duration_ms ?? 0)/1000 || input.packageTiming?.compositionDurationSec || 0,
  } : input.packageTiming;
  const renderAssembly = buildHammerRenderAssembly({
    packageTiming: timing, canonicalGraph, captionClock: "edited",
    runtimeCapabilities,
    transcriptSegments: transcriptForRelease.segments.map((segment) => ({
      segment_id: segment.segment_id,
      start_sec: segment.start_sec,
      end_sec: segment.end_sec,
    })),
    captionChunks: buildHammerCaptionPreviewModel(transcriptForRelease.segments, transcriptForRelease).chunks.map((chunk) => ({
      chunk_id: chunk.chunk_id,
      start_sec: chunk.start_sec,
      end_sec: chunk.end_sec,
      segment_ids: [...chunk.segment_ids],
    })),
  });
  // A current build already follows the edited transcript. Only source cues require remapping.
  const cuts: {start_sec:number;end_sec:number}[] = priorOutputs !== transcriptForRelease.subtitle_outputs ? [] : canonicalGraph.operations.filter(op => op.lifecycle === "active").sort((a,b)=>a.sequence-b.sequence)
    .flatMap(({instruction}) => instruction.type === "ripple_delete" ? [instruction] : []);
  cuts.push(...applyWaveformCuts(renderAssembly,input.audioPolish?.audio_edit,canonicalGraph,input.transcriptSegments));
  const intro = timing && !timing.issue ? timing.introDurationSec : 0;
  const outputs = transcriptForRelease.subtitle_outputs;
  if (outputs && (intro || cuts.length)) {
    try {
      transcriptForRelease = { ...transcriptForRelease, subtitle_outputs: { ...outputs,
        srt: outputs.srt && releaseCues(outputs.srt,intro,cuts),
        vtt: outputs.vtt && releaseCues(outputs.vtt,intro,cuts),
      }};
    } catch {
      // Keep the editable artifacts intact. Never offer mistimed subtitles for release.
      transcriptForRelease = { ...transcriptForRelease, subtitle_outputs: { ...outputs,srt:null,vtt:null } };
    }
  }
  const visualPlacements = input.visualTimeline
    ? deriveLegacyVisualPlacementsFromTimeline(packageReleaseTimeline(input.visualTimeline, timing, renderAssembly.export_timeline.final_duration_sec, renderAssembly.export_timeline.waveformCuts))
    : input.visualPlacements;
  const currentReleasePackage = buildHammerReleasePrepPackage({
    releaseProfileAuthority: input.releaseProfileAuthority,
    workspaceId: input.workspaceId,
    workpieceId: input.workpieceId,
    prepStatus: transcriptForRelease.segments.length > 0 ? "prepared" : "idle",
    alignmentStatus: transcriptForRelease.segments.length > 0 ? "aligned" : "not_started",
    structuredTranscript: transcriptForRelease,
    visualPlacements,
    editEvidence: {timeline: input.visualTimeline, rack: input.audioPolish?.studio_rack,
      operations: input.editorialAuthorityGraph?.operations},
    confirmedPresenterOnly: input.visualTimeline?.clips.length === 0,
    packagingMedia: projectHammerPackagingIntent({ workspaceId: input.workspaceId, workpieceId: input.workpieceId, timeline: input.visualTimeline }),
    audioPolish: input.audioPolish,
    editorSession: {
      schema_version: 1,
      session_id: input.sessionId ?? editPlan.session_id ?? `${input.workpieceId}:session`,
      source_mode: input.sourceMode,
      preview_mode: input.previewMode,
      transcript_source_id: input.transcriptSourceId,
      selected_segment_id: input.selectedSegmentId,
      selected_overlay_row_id: input.selectedClipId,
      media_ref: input.mediaRef ? { ...input.mediaRef } : null,
      workspace_mapping: input.workspaceMapping ? { ...input.workspaceMapping } : null,
      media_source_label: input.mediaSourceLabel,
      visual_preview: { ...input.visualPreview },
      last_opened_at: input.editorLastOpenedAt,
    },
  });

  checkReleaseTiming(currentReleasePackage, timing);
  return {
    transcriptForRelease,
    currentReleasePackage,
    timelineRevision,
    canonicalGraph,
    renderAssembly,
    subtitles: {
      srt: currentReleasePackage.text_outputs?.subtitles.srt.artifact?.content ?? null,
      vtt: currentReleasePackage.text_outputs?.subtitles.vtt.artifact?.content ?? null,
    },
  };
}
