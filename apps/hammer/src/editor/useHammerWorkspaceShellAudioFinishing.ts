import type { HammerLocalPlayback } from "./useHammerLocalPlayback";
import { useEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { MediaRef } from "../../../../packages/contracts/hammer/media-resolver.contract";
import type { HammerEditInstruction } from "../../../../packages/contracts/hammer/edit-instruction.contract";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";
import type { HammerPersistedAudioPolish } from "../persistence/hammerPersistenceContract";
import { cloneHammerAudioPolish } from "../prep/hammerAudioPolish";
import type { HammerMediaBackboneRuntimeSummary } from "../media/hammerMediaBackbone";
import { executeDialogueAudioRenderWithBackend, processDialogueAudioWithBackend, resolveHammerAudioProcessingBackend, type HammerDialogueRenderExecutionResult } from "./hammerAudioProcessingBackend";
import { requestHammerStudioRackRender } from "./hammerStudioRackRenderApi";
import { resolveHammerActiveTimelineAudioSegments } from "./hammerAudioTimelineRenderPlan";
import type { HammerRawPlaybackSource } from "./hammerCanonicalPlayback";
import { useHammerRawPlaybackSource } from "./useHammerRawPlaybackSource";
import { applyHammerStudioRackNativePreview, inspectHammerStudioRackNativePreview, monitorHammerExactAudio, watchHammerAudioContext } from "./hammerStudioRackNativePreview";
import { buildHammerAudioDspPlan, buildHammerAudioRenderIdentity, fingerprintHammerAudio } from "./hammerAudioDspPlan";
import { validateHammerExactAudioReleaseReceipt } from "./hammerExactAudioReceipt";
import { cloneHammerStudioRackState, createDefaultHammerStudioRackState, isHammerStudioRackIdentity, normalizeHammerStudioRackState, type HammerStudioRackState } from "./hammerStudioRack";
import { applyHammerVoicePolishPreset, createDefaultHammerVoicePolishState, setHammerVoiceCleanupEnabled, setHammerVoicePolishDeEsserStrength, setHammerVoicePolishEqProfile, setHammerVoicePolishFixEnabled, type HammerVoicePolishDeEsserStrength, type HammerVoicePolishEqProfile, type HammerVoicePolishFixId, type HammerVoicePolishPresetId } from "./hammerVoicePolish";
import type { HammerEditorStateSerializable, HammerHistoryEntry } from "./hammerWorkspaceHistory";
import { createPodcastMasterPassInstruction } from "./hammerAuthorityOps";
import type { HammerHistoryMutationArgs } from "./hammerWorkspaceShellHistoryController";

/**
 * Audio finishing exposes coordinated slot-specific hooks solely to preserve the
 * legacy React hook/effect registration order during behavior-neutral decomposition.
 * Together these entry points are the single Studio Rack and audio-polish authority.
 */
export type HammerAudioFinalizationCompareMode = "before" | "after";

export function createHammerPodcastMasterCommands(args: {
  applyHistoryMutation: (mutation: HammerHistoryMutationArgs) => HammerHistoryEntry | null;
  appendAuthorityInstruction: (state: HammerEditorStateSerializable, instruction: HammerEditInstruction) =>
    HammerEditorStateSerializable["editorialAuthorityGraph"];
}) {
  const applyPodcastMasterPass = (): void => {
    args.applyHistoryMutation({
      label: "Apply Podcast Master pass",
      kind: "editor_state_change",
      toolId: "audio",
      immediatePersist: true,
      computeAfter: (before) => {
        const graph = before.editorialAuthorityGraph;
        if (!graph) return before;
        const existingActive = graph.operations.find((operation) => (
          operation.lifecycle === "active" && operation.instruction.type === "podcast_master_pass"
        ));
        if (existingActive) return before;
        const segment = before.selectedSegmentId
          ? before.transcriptSegments.find((item) => item.segment_id === before.selectedSegmentId) ?? null
          : before.transcriptSegments[0] ?? null;
        if (!segment) return before;
        const instruction = createPodcastMasterPassInstruction({
          segmentId: segment.segment_id,
          noiseCleanup: "light",
          normalizationLufs: -16,
          compressionAmount: "medium",
          limiterCeilingDbtp: -1,
        });
        return { ...before, editorialAuthorityGraph: args.appendAuthorityInstruction(before, instruction) };
      },
    });
  };
  return { applyPodcastMasterPass };
}

export function createHammerAudioFinishingRequestLifecycle(initialIdentity: string) {
  let identity = initialIdentity;
  let generation = 0;
  let requestId = 0;
  return {
    syncIdentity(nextIdentity: string) { if (nextIdentity !== identity) { identity = nextIdentity; generation += 1; } },
    begin() { requestId += 1; return Object.freeze({ identity, generation, requestId }); },
    accepts(token: { identity: string; generation: number; requestId: number }) { return token.identity === identity && token.generation === generation && token.requestId === requestId; },
    invalidate() { generation += 1; },
  };
}

export function useHammerAudioFinishingStudioRackState() {
  const [editableStudioRack, setEditableStudioRack] = useState<HammerStudioRackState>(() => createDefaultHammerStudioRackState());
  const [studioRackOpen, setStudioRackOpen] = useState(false);
  return { editableStudioRack, setEditableStudioRack, studioRackOpen, setStudioRackOpen };
}

export function useHammerAudioFinishingPolishState(initial: HammerPersistedAudioPolish | null | undefined) {
  const [editableAudioPolish, setEditableAudioPolish] = useState<HammerPersistedAudioPolish | null>(() => cloneHammerAudioPolish(initial));
  const [audioLevelingEnabled, setAudioLevelingEnabled] = useState(true);
  const [audioNoiseReductionEnabled, setAudioNoiseReductionEnabled] = useState(true);
  const [audioFinalizationCompareMode, setAudioFinalizationCompareMode] = useState<HammerAudioFinalizationCompareMode>("after");
  return { editableAudioPolish, setEditableAudioPolish, audioLevelingEnabled, setAudioLevelingEnabled, audioNoiseReductionEnabled, setAudioNoiseReductionEnabled, audioFinalizationCompareMode, setAudioFinalizationCompareMode };
}

export function useHammerAudioFinishingRenderStatusState() {
  return useState<HammerDialogueRenderExecutionResult | null>(null);
}

export function useHammerAudioFinishingBackendDerivedState(args: { rack: HammerStudioRackState; runtime: HammerMediaBackboneRuntimeSummary }) {
  const playbackBackendResolution = useMemo(() => resolveHammerAudioProcessingBackend({ requestedBackend: args.rack.backend_preference, mode: "playback", runtimeSummary: args.runtime }), [args.rack.backend_preference, args.runtime]);
  const renderBackendResolution = useMemo(() => resolveHammerAudioProcessingBackend({ requestedBackend: args.rack.backend_preference, mode: "render", runtimeSummary: args.runtime }), [args.rack.backend_preference, args.runtime]);
  const playbackConfig = useMemo(() => processDialogueAudioWithBackend({ rackState: args.rack, mode: "playback", runtimeSummary: args.runtime }), [args.rack, args.runtime]);
  const renderConfig = useMemo(() => processDialogueAudioWithBackend({ rackState: args.rack, mode: "render", runtimeSummary: args.runtime }), [args.rack, args.runtime]);
  return { playbackBackendResolution, renderBackendResolution, playbackConfig, renderConfig };
}

export function useHammerAudioFinishingRackDerivedState(rack: HammerStudioRackState) {
  const voicePolish = useMemo(() => rack.voice_polish ?? createDefaultHammerVoicePolishState(), [rack.voice_polish]);
  const voicePolishHasAnyFixEnabled = useMemo(() => Object.values(voicePolish.fixes).some(Boolean), [voicePolish.fixes]);
  const hasAudibleProcessing = useMemo(() => rack.is_enabled && !rack.is_bypassed && !isHammerStudioRackIdentity(rack), [rack]);
  return { voicePolish, voicePolishHasAnyFixEnabled, hasAudibleProcessing };
}

export function useHammerAudioFinishingEnabledModuleCount(rack: HammerStudioRackState) {
  return useMemo(() => Object.values(rack.modules).filter((module) => module.is_enabled && !module.is_bypassed).length, [rack.modules]);
}

type Monitor = { key: string; buffer?: AudioBuffer; failed?: boolean; segments: ReturnType<typeof resolveHammerActiveTimelineAudioSegments> };

export function useHammerAudioFinishingNativePreviewEffect(args: { mode: HammerAudioFinalizationCompareMode; rack: HammerStudioRackState; mediaSrc: string | null; videoRef: MutableRefObject<HTMLVideoElement | null>; audioRef: MutableRefObject<HTMLVideoElement | null>; monitor?: Monitor | null }) {
  const [ready, setReady] = useState(false);
  const [exact, setExact] = useState(false);
  const { audioRef, mediaSrc, mode, rack, monitor } = args;
  useEffect(() => {
    const element = audioRef.current;
    if (!element || !mediaSrc) { setReady(false); return; }
    const attached = applyHammerStudioRackNativePreview(element, mode === "before" ? { ...rack, is_bypassed: true } : rack);
    const refresh = () => {
      const source = new URL(mediaSrc, document.baseURI).href;
      setReady(attached && element.currentSrc === source && !element.muted && !element.error && element.readyState >= 2
        && inspectHammerStudioRackNativePreview(element).contextState === "running");
    };
    const events = ["playing", "loadeddata", "emptied", "volumechange", "error", "canplay"];
    for (const event of events) element.addEventListener(event, refresh);
    const unwatch = watchHammerAudioContext(element, refresh);
    refresh();
    return () => {
      unwatch();
      for (const event of events) element.removeEventListener(event, refresh);
    };
  }, [audioRef, mediaSrc, mode, rack]);
  useEffect(() => {
    const element = audioRef.current;
    if (ready && mode === "after" && element && monitor?.buffer && mediaSrc && element.currentSrc === new URL(mediaSrc, document.baseURI).href)
      return monitorHammerExactAudio(element, monitor.buffer, monitor.segments, setExact);
  }, [audioRef, ready, monitor, mode, mediaSrc]);
  if (!ready) return "Unavailable · Start playback or check the audio source";
  if (!rack.is_enabled || rack.is_bypassed) return "Original · Rack disabled or bypassed";
  if (mode === "before" || isHammerStudioRackIdentity(rack)) return "Original";
  if (monitor?.buffer && exact) return "Exact preview";
  if (monitor?.failed) return "Live preview · Exact preview unavailable";
  if (monitor?.buffer) return "Live preview · Exact preview ready for dialogue";
  return monitor ? "Preparing exact audio · Live preview" : "Live preview";
}

export function useHammerAudioFinishingCompareResetEffect(args: { rackBypassed: boolean; setMode: Dispatch<SetStateAction<HammerAudioFinalizationCompareMode>> }) {
  const { rackBypassed, setMode } = args;
  useEffect(() => setMode(rackBypassed ? "before" : "after"), [rackBypassed, setMode]);
}

type ApplyMutation = (args: { label: string; kind: "editor_state_change"; toolId: "audio"; immediatePersist: boolean; transactionId: string; allowCoalesce: boolean; computeAfter: (before: HammerEditorStateSerializable) => HammerEditorStateSerializable }) => HammerHistoryEntry | null;

export function createHammerAudioFinishingCommands(args: { rack: HammerStudioRackState; applyHistoryMutation: ApplyMutation; focusTool: () => void; setCompareMode: Dispatch<SetStateAction<HammerAudioFinalizationCompareMode>>; hasHistoryController: () => boolean }) {
  const applyStudioRackMutation = (label: string, updater: (current: HammerStudioRackState) => HammerStudioRackState) => {
    const continuous = label.startsWith("Adjust ");
    const accepted = args.applyHistoryMutation({ label, kind: "editor_state_change", toolId: "audio", transactionId: "rack:" + label, allowCoalesce: false, immediatePersist: !continuous, computeAfter: (before) => ({ ...before, studioRack: normalizeHammerStudioRackState(updater(cloneHammerStudioRackState(before.studioRack))) }) });
    if (accepted) args.focusTool();
    return Boolean(accepted);
  };
  const setStudioRackEnabled = (next: boolean) => applyStudioRackMutation(next ? "Enable Studio Rack" : "Disable Studio Rack", (current) => ({ ...current, is_enabled: next }));
  const setStudioRackBypassed = (next: boolean) => applyStudioRackMutation(next ? "Bypass Studio Rack" : "Un-bypass Studio Rack", (current) => ({ ...current, is_bypassed: next }));
  const setStudioRackBackend = (next: "native" | "ffmpeg") => applyStudioRackMutation(next === "ffmpeg" ? "Set Studio Rack backend to FFmpeg" : "Set Studio Rack backend to native", (current) => ({ ...current, backend_preference: next }));
  const setStudioRackModuleEnabled = (id: keyof HammerStudioRackState["modules"], next: boolean) => applyStudioRackMutation(next ? `Enable ${id}` : `Disable ${id}`, (current) => ({ ...current, modules: { ...current.modules, [id]: { ...current.modules[id], is_enabled: next } } }));
  const setStudioRackModuleBypassed = (id: keyof HammerStudioRackState["modules"], next: boolean) => applyStudioRackMutation(next ? `Bypass ${id}` : `Un-bypass ${id}`, (current) => ({ ...current, modules: { ...current.modules, [id]: { ...current.modules[id], is_bypassed: next } } }));
  const setAudioFinalizationCompare = (next: HammerAudioFinalizationCompareMode) => { if (import.meta.env?.DEV) console.info("[Hammer][AudioFinalization] compare", { nextMode: next, hasHistoryController: args.hasHistoryController() }); args.setCompareMode(next); };
  const applyVoicePolishPreset = (id: HammerVoicePolishPresetId) => { if (import.meta.env?.DEV) console.info("[Hammer][AudioFinalization] preset", { nextPresetId: id, hasHistoryController: args.hasHistoryController(), currentVoicePolish: args.rack.voice_polish ?? null }); if (applyStudioRackMutation("Apply audio preset", (current) => ({ ...current, is_enabled: true, is_bypassed: false, voice_polish: applyHammerVoicePolishPreset(current.voice_polish ?? createDefaultHammerVoicePolishState(), id) }))) args.setCompareMode("after"); };
  const setVoicePolishFixEnabled = (id: HammerVoicePolishFixId, next: boolean) => { if (import.meta.env?.DEV) console.info("[Hammer][AudioFinalization] fix", { fixId: id, nextEnabled: next, hasHistoryController: args.hasHistoryController(), currentVoicePolish: args.rack.voice_polish ?? null }); if (applyStudioRackMutation(next ? `Enable ${id}` : `Disable ${id}`, (current) => ({ ...current, is_enabled: true, is_bypassed: false, voice_polish: setHammerVoicePolishFixEnabled(current.voice_polish ?? createDefaultHammerVoicePolishState(), id, next) }))) args.setCompareMode("after"); };
  const setVoicePolishDeEsserStrength = (next: HammerVoicePolishDeEsserStrength) => { applyStudioRackMutation("Update de-esser strength", (current) => ({ ...current, is_enabled: true, is_bypassed: false, voice_polish: setHammerVoicePolishDeEsserStrength(current.voice_polish ?? createDefaultHammerVoicePolishState(), next) })); args.setCompareMode("after"); };
  const setVoicePolishEqProfile = (next: HammerVoicePolishEqProfile) => { applyStudioRackMutation("Update EQ profile", (current) => ({ ...current, is_enabled: true, is_bypassed: false, voice_polish: setHammerVoicePolishEqProfile(current.voice_polish ?? createDefaultHammerVoicePolishState(), next) })); args.setCompareMode("after"); };
  const setVoiceCleanupEnabled = (next: boolean) => {
    const accepted = applyStudioRackMutation(next ? "Enable voice cleanup" : "Disable voice cleanup", current => {
      // Activate an empty rack, but never turn other disabled processing back on.
      const neutral = isHammerStudioRackIdentity({ ...current, is_enabled: true, is_bypassed: false });
      return { ...current, is_enabled: current.is_enabled || (next && neutral && !current.is_bypassed),
        voice_polish: setHammerVoiceCleanupEnabled(current.voice_polish ?? createDefaultHammerVoicePolishState(), next) };
    });
    if (accepted && next && !args.rack.is_bypassed) args.setCompareMode("after");
  };
  return { applyStudioRackMutation, setStudioRackEnabled, setStudioRackBypassed, setStudioRackBackend, setStudioRackModuleEnabled, setStudioRackModuleBypassed, setAudioFinalizationCompare, applyVoicePolishPreset, setVoicePolishFixEnabled, setVoicePolishDeEsserStrength, setVoicePolishEqProfile, setVoiceCleanupEnabled };
}

export function useHammerAudioFinishingPreviewSourceState() {
  return useState<Monitor | null>(null);
}

export function useHammerAudioFinishingPreviewRefs() {
  return useRef(createHammerAudioFinishingRequestLifecycle("audio-preview:initial"));
}

export type HammerAudioFinishingPreviewRuntimeArgs = {
  localPlayback?: Pick<HammerLocalPlayback, "active" | "source">;
  activeTool: string; currentPass: string; compareMode: HammerAudioFinalizationCompareMode;
  rack: HammerStudioRackState; transcriptSegments: HammerTranscriptSegment[];
  workspaceId: string; workpieceId: string; historyHeadEntryId: string | null; canonicalRecordingId: string | null; recordingRevisionId: string | null;
  runtime: HammerMediaBackboneRuntimeSummary; mediaRef: MediaRef | null; localRootAbs: string | null;
  preferredPlayback: { kind: string; local_relpath?: string | null; workpiece_path?: string | null; mime_type?: string | null };
  hasAudibleProcessing: boolean; ffmpegAvailable: boolean;
  playbackMediaSrc: string | null; previewVideoSrc: string | null;
  setPlaybackMediaSrc: Dispatch<SetStateAction<string | null>>; setPreviewVideoSrc: Dispatch<SetStateAction<string | null>>; setRawPlaybackSource: Dispatch<SetStateAction<HammerRawPlaybackSource | null>>;
  setRenderStatus: Dispatch<SetStateAction<HammerDialogueRenderExecutionResult | null>>;
  inferMime: (args: { path: string; kind: MediaRef["kind"] }) => string;
};

export function useHammerAudioFinishingPreviewEffects(
  args: HammerAudioFinishingPreviewRuntimeArgs,
  monitor: Monitor | null,
  setMonitor: Dispatch<SetStateAction<Monitor | null>>,
  lifecycle: ReturnType<typeof useHammerAudioFinishingPreviewRefs>,
) {
  // Keep transport on its original clock, even while auditioning a concatenated render.
  useHammerRawPlaybackSource(args, null, false);
  const { activeTool, rack, transcriptSegments, workspaceId, workpieceId, mediaRef,
    localRootAbs, preferredPlayback, runtime, setRenderStatus, recordingRevisionId, historyHeadEntryId } = args;
  const enabled = activeTool === "audio" && args.hasAudibleProcessing
    && rack.backend_preference === "ffmpeg" && !args.localPlayback?.active && args.ffmpegAvailable && !!mediaRef;
  const localRelpath = preferredPlayback.kind === "polished" ? preferredPlayback.local_relpath : mediaRef?.local_relpath;
  const path = preferredPlayback.kind === "polished" ? preferredPlayback.workpiece_path : mediaRef?.local_relpath;
  const mime = preferredPlayback.kind === "polished" ? preferredPlayback.mime_type : null;
  const sourceSha256 = preferredPlayback.kind === "polished" ? null : mediaRef?.sha256;
  const mediaKind = mediaRef?.kind;
  const request = useMemo(() => {
    if (!enabled || !mediaKind || !(path || localRelpath)) return null;
    const timelineSegments = transcriptSegments.map(({ segment_id, start_sec, end_sec, is_disabled, gain_db }) =>
      ({ segment_id, start_sec, end_sec, is_disabled, gain_db }));
    const plan = buildHammerAudioDspPlan(rack);
    const identity = buildHammerAudioRenderIdentity({
      sourceIdentity: fingerprintHammerAudio({ workspaceId, workpieceId, recordingRevisionId, sourceSha256, path, localRelpath, localRootAbs }),
      timelineIdentity: fingerprintHammerAudio(timelineSegments), historyHead: historyHeadEntryId ?? "head:preview", dspFingerprint: plan.dspFingerprint,
    });
    return { timelineSegments, plan, identity, mediaKind };
  }, [enabled, mediaKind, sourceSha256, path, localRelpath, transcriptSegments, rack, workspaceId, workpieceId, recordingRevisionId, localRootAbs, historyHeadEntryId]);
  const key = request?.identity.renderFingerprint;
  useEffect(() => {
    const guard = lifecycle.current;
    if (!request || !key) { setMonitor(null); return; }
    guard.syncIdentity(key);
    const token = guard.begin();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 180000);
    setRenderStatus(null);
    const segments = resolveHammerActiveTimelineAudioSegments(request.timelineSegments);
    setMonitor({ key, segments });
    const prepare = async () => {
      const result = await executeDialogueAudioRenderWithBackend({
        workspaceId, workpieceId, mediaKind: request.mediaKind, timelineSegments: request.timelineSegments, rackState: rack,
        sourceSha256, localRootAbs: localRelpath ? localRootAbs : null, localRelpath, canonicalWorkpiecePath: path, mimeType: mime, runtimeSummary: runtime, renderIdentity: request.identity,
        executor: body => requestHammerStudioRackRender({ ...body, monitor_only: true }, controller.signal),
      });
      if (!guard.accepts(token)) return;
      const encoded = result.rawResponse?.monitor_wav;
      if (result.rawResponse) delete result.rawResponse.monitor_wav;
      if (!encoded || result.status !== "processed" || !result.exactAudioReceipt) {
        setRenderStatus(result);
        throw new Error("No exact audio");
      }
      const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
      const bytes = new ArrayBuffer(encoded.length / 4 * 3 - padding);
      const view = new Uint8Array(bytes);
      for (let i = 0; i < encoded.length; i += 262144) {
        if (!guard.accepts(token)) return;
        const chunk = atob(encoded.slice(i, i + 262144));
        for (let j = 0; j < chunk.length; j++) view[i / 4 * 3 + j] = chunk.charCodeAt(j);
        if (i % 4194304 === 0) await new Promise(resolve => window.setTimeout(resolve, 0));
      }
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const contentHash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
      const verification = validateHammerExactAudioReleaseReceipt({ receipt: result.exactAudioReceipt, plan: request.plan, renderIdentity: request.identity, contentHash });
      if (!verification.ok || !guard.accepts(token)) throw new Error("Exact preview failed verification");
      const buffer = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes);
      if (guard.accepts(token)) { setRenderStatus(result); setMonitor({ key, segments, buffer }); }
    };
    const timer = window.setTimeout(() => void prepare().catch(() => {
      if (guard.accepts(token)) setMonitor({ key, segments, failed: true });
    }).finally(() => window.clearTimeout(timeout)), 500);
    return () => { guard.invalidate(); controller.abort(); window.clearTimeout(timeout); window.clearTimeout(timer); };
  }, [key, lifecycle, sourceSha256, localRelpath, localRootAbs, mime, path, rack, request, runtime, setMonitor, setRenderStatus, workpieceId, workspaceId]);
  return monitor?.key === key ? monitor : null;
}
