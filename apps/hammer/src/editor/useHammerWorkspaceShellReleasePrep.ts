import { offerHenryActivity } from "../../../../packages/shared/henry/contract";
import { executeBackgroundVideo } from "./hammerBackgroundVideoExecution";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { HammerPreparedNextStepActionId } from "./hammerPreparedHandoff";
import type { HammerPassId } from "../persistence/hammerPersistenceContract";
import type { HammerWorkspaceFocusOverride } from "./hammerWorkspaceTimeline";
import { HAMMER_QUENCH_HANDOFF_PACKAGE_SAVED_MESSAGE, decideHammerQuenchHandoff, type HammerQuenchHandoffStatus, validateHammerQuenchPacketForHandoff } from "./hammerQuenchHandoff";
import type { HammerDialogueRenderExecutionResult } from "./hammerAudioProcessingBackend";
import { buildHammerAudioDspPlan } from "./hammerAudioDspPlan";
import { validateHammerExactAudioReleaseReceipt } from "./hammerExactAudioReceipt";
import { audioBookends, matchesBookends } from "../lib/hammerAudioBookends";
import { canRenderProgramAudio, executeHammerFinalAudioRender } from "./hammerFinalAudioRenderExecution";
import type { HammerReadinessGateResult } from "./hammerReadinessGate";
import type { HammerRenderAssemblyResult } from "./hammerRenderAssembly";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";
import type { HammerStudioRackState } from "./hammerStudioRack";
import type { HammerMediaBackboneRuntimeSummary } from "../media/hammerMediaBackbone";
import type { MediaRef } from "../../../../packages/contracts/hammer/media-resolver.contract";
import {
  type HammerPreparedReleaseOverallStatus,
  type HammerPreparedReleasePackage,
  buildHammerPreparedReleasePackage,
  resolveHammerPreparedPackageForRecording,
} from "../lib/hammerPreparedReleasePackage";
import { loadHammerPreparedReleasePackage, saveHammerPreparedReleasePackage } from "../lib/hammerPreparedReleasePackageApi";
import type { HammerReleasePrepPackage } from "../lib/hammerReleasePrepPackage";
import { buildHammerQuenchReleasePacket } from "../lib/hammerQuenchReleasePacket";
import { saveHammerQuenchReleasePacket } from "../lib/hammerQuenchReleasePacketApi";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import { validateHammerReleasePrepPackageMedia } from "../lib/hammerPackageMediaAuthority";
export { useHammerWorkspaceShellReleaseBasis } from "./useHammerWorkspaceShellReleaseBasis";

export type HammerReleasePrepSaveState = {
  preparedAt: string;
  overallStatus: HammerPreparedReleaseOverallStatus;
  subtitleArtifactCount: number;
};

export type UseHammerWorkspaceShellReleasePrepArgs = {
  workpieceId: string;
  workspaceId: string;
  recordingRevisionId: string | null;
  prepHandoffAction?: {
    id: Exclude<HammerPreparedNextStepActionId, "export_later">;
    token: number;
  } | null;
  setStudioRackRenderStatus: Dispatch<SetStateAction<HammerDialogueRenderExecutionResult | null>>;
  selectPass: (passId: HammerPassId) => void;
  setFocusOverride: Dispatch<SetStateAction<HammerWorkspaceFocusOverride>>;
  toErrorMessage: (error: unknown, fallback: string) => string;
};

export type SendToQuenchArgs = {
  programOnly?: boolean | "standalone";
  isCurrent: () => boolean;
  releasePrepPackage: HammerReleasePrepPackage;
  renderAssembly: HammerRenderAssemblyResult;
  canonicalGraph: HammerEditorialAuthorityGraph | null;
  subtitles: {
    srt: string | null;
    vtt: string | null;
  };
  timelineRevision: string | null;
  readinessGate: HammerReadinessGateResult;
  mediaRef: MediaRef | null;
  editableStudioRack: HammerStudioRackState;
  preferredPlayback: {
    kind: "raw" | "polished" | "none";
    local_relpath: string | null;
    workpiece_path: string | null;
    mime_type: string | null;
  };
  playbackLocalRootAbs: string | null;
  editableTranscriptSegments: HammerTranscriptSegment[];
  mediaBackboneRuntime: HammerMediaBackboneRuntimeSummary;
};

export type UseHammerWorkspaceShellReleasePrepResult = {
  releasePrepSaving: boolean;
  releasePrepLoading: boolean;
  releasePrepError: string | null;
  releasePrepSaved: HammerReleasePrepSaveState | null;
  quenchHandoffStatus: {
    status: HammerQuenchHandoffStatus;
    message: string;
  } | null;
  loadedPreparedPackage: HammerPreparedReleasePackage | null;
  sendToQuench: (args: SendToQuenchArgs) => Promise<void>;
};

export function useHammerWorkspaceShellReleasePrep(
  args: UseHammerWorkspaceShellReleasePrepArgs,
): UseHammerWorkspaceShellReleasePrepResult {
  const inFlight = useRef(false);
  const [rendering, setRendering] = useState(false);
  const [releasePrepSaving, setReleasePrepSaving] = useState(false);
  const [releasePrepLoading, setReleasePrepLoading] = useState(false);
  const [releasePrepError, setReleasePrepError] = useState<string | null>(null);
  useEffect(() => offerHenryActivity({ workspaceId: args.workspaceId, workpieceId: args.workpieceId },
    rendering && "rendering", Boolean(releasePrepError) && "renderFailed"),
    [args.workspaceId, args.workpieceId, rendering, releasePrepError]);
  const [releasePrepSaved, setReleasePrepSaved] = useState<HammerReleasePrepSaveState | null>(null);
  const [quenchHandoffStatus, setQuenchHandoffStatus] = useState<{
    status: HammerQuenchHandoffStatus;
    message: string;
  } | null>(null);
  const [loadedPreparedPackage, setLoadedPreparedPackage] = useState<HammerPreparedReleasePackage | null>(null);

  const lastHandledHandoffTokenRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setReleasePrepLoading(true);
    setReleasePrepError(null);
    setLoadedPreparedPackage(null);
    setReleasePrepSaved(null);
    args.setStudioRackRenderStatus(null);

    void loadHammerPreparedReleasePackage(args.workpieceId)
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setReleasePrepError(result.error);
          setReleasePrepLoading(false);
          return;
        }
        setLoadedPreparedPackage(result.exists
          ? resolveHammerPreparedPackageForRecording(result.data, args.recordingRevisionId)
          : null);
        setReleasePrepLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setReleasePrepError(args.toErrorMessage(error, "Hammer could not load prepared release package state."));
        setReleasePrepLoading(false);
      });

    return () => {
      active = false;
    };
  }, [args.recordingRevisionId, args.setStudioRackRenderStatus, args.toErrorMessage, args.workpieceId]);

  const sendToQuench = useCallback(async (sendArgs: SendToQuenchArgs): Promise<void> => {
    if (releasePrepSaving || inFlight.current || !sendArgs.isCurrent()) return;
    inFlight.current = true;
    const requireCurrent = () => {
      if (!sendArgs.isCurrent()) throw new Error("The edit changed. Prepare the current recording again.");
    };

    setReleasePrepSaving(true);
    setReleasePrepError(null);
    setReleasePrepSaved(null);
    setQuenchHandoffStatus(null);

    try {
      const releasePrepPackageSnapshot = sendArgs.programOnly ? sendArgs.releasePrepPackage
        : await validateHammerReleasePrepPackageMedia(sendArgs.releasePrepPackage);
      requireCurrent();
      const renderAssemblySnapshot = sendArgs.renderAssembly;
      const canonicalGraphSnapshot = sendArgs.canonicalGraph;
      const subtitlesSnapshot = sendArgs.subtitles;
      const timelineRevisionSnapshot = sendArgs.timelineRevision;
      const handoffDecision = decideHammerQuenchHandoff({
        releasePrepPackage: releasePrepPackageSnapshot,
        readinessGate: sendArgs.readinessGate,
      });
      if (!sendArgs.programOnly && handoffDecision.status === "blocked") {
        setQuenchHandoffStatus({
          status: "blocked",
          message: handoffDecision.reasons.join(" "),
        });
        return;
      }
      if (!sendArgs.programOnly && handoffDecision.status === "requires_confirmation") {
        const proceed = window.confirm(
          `This episode still needs review (${sendArgs.readinessGate.review_count} item${sendArgs.readinessGate.review_count === 1 ? "" : "s"}). Send to Quench anyway?`,
        );
        if (!proceed) {
          setQuenchHandoffStatus({
            status: "blocked",
            message: "Handoff cancelled. Resolve review items before sending.",
          });
          return;
        }
      }

      if (sendArgs.programOnly && (releasePrepPackageSnapshot.readiness.audio_polish !== "ready"
        || !canRenderProgramAudio(renderAssemblySnapshot, sendArgs.readinessGate)))
        throw new Error("Resolve the audio preparation issues before downloading the program WAV.");
      setRendering(true);
      const standalone = sendArgs.programOnly === "standalone";
      const bookends = standalone ? audioBookends(releasePrepPackageSnapshot.edit_evidence?.timeline)
        : sendArgs.programOnly ? undefined : releasePrepPackageSnapshot.audio_bookends;
      if (standalone && !bookends) throw Error("Verify the selected intro and outro soundtracks in Source Desk.");
      if (!sendArgs.programOnly && releasePrepPackageSnapshot.release_profile_authority.profile === "video_episode" &&
        !releasePrepPackageSnapshot.edit_evidence?.deliveryHeight) throw Error("Choose a video resolution before preparing the handoff.");
      const renderExecution = await executeHammerFinalAudioRender({ bookends, workspaceId: args.workspaceId, workpieceId: args.workpieceId,
        recordingRevisionId: args.recordingRevisionId, timelineRevision: sendArgs.timelineRevision, mediaRef: sendArgs.mediaRef,
        preferredPlayback: sendArgs.preferredPlayback, playbackLocalRootAbs: sendArgs.playbackLocalRootAbs,
        transcriptSegments: sendArgs.editableTranscriptSegments, studioRack: sendArgs.editableStudioRack,
        canonicalGraph: sendArgs.canonicalGraph, renderAssembly: sendArgs.renderAssembly, runtimeSummary: sendArgs.mediaBackboneRuntime });
      requireCurrent();
      args.setStudioRackRenderStatus(renderExecution);

      const finalAudioMaster = renderExecution.rawResponse?.canonical_audio_master ?? null;
      if (finalAudioMaster && !matchesBookends(bookends, renderExecution.exactAudioReceipt?.bookends))
        throw Error("The returned audio does not match the selected intro and outro.");
      if (!finalAudioMaster) {
        throw new Error(renderExecution.message || "Hammer did not produce a canonical final-audio master.");
      }
      if (bookends && !standalone && Math.abs((renderExecution.exactAudioReceipt?.output.durationMs ?? 0)
        - renderAssemblySnapshot.export_timeline.final_duration_ms) > 2)
        throw Error("Standalone WAV length differs from the saved episode. Check the package timing.");
      const masterOperation = canonicalGraphSnapshot?.operations.find((operation) => operation.lifecycle === "active" && operation.instruction.type === "podcast_master_pass");
      const podcastMaster = masterOperation?.instruction.type === "podcast_master_pass" ? { normalization_lufs: masterOperation.instruction.normalization_lufs, limiter_ceiling_dbtp: masterOperation.instruction.limiter_ceiling_dbtp, noise_cleanup: masterOperation.instruction.noise_cleanup, compression_amount: masterOperation.instruction.compression_amount } : null;
      const exactPlan = buildHammerAudioDspPlan(sendArgs.editableStudioRack, { podcastMaster });
      const exactReceiptValidation = validateHammerExactAudioReleaseReceipt({ receipt: renderExecution.exactAudioReceipt, plan: exactPlan, renderIdentity: renderExecution.exactAudioReceipt?.renderIdentity ?? { sourceIdentity: "missing", timelineIdentity: "missing", historyHead: "missing", dspFingerprint: "missing", rendererVersion: "missing", algorithmVersions: {}, renderFingerprint: "missing" }, canonicalAssetId: finalAudioMaster.canonical_asset_id, contentHash: finalAudioMaster.canonical_content_hash, renderFingerprint: finalAudioMaster.render_fingerprint, receiptFingerprint: finalAudioMaster.exact_audio_receipt_fingerprint });
      if (!exactReceiptValidation.ok) throw new Error(exactReceiptValidation.reasons.map((reason) => reason.label).join(" "));

      if (sendArgs.programOnly) {
        const { verifiedMaster, finalMaster } = await import("../lib/verifiedMaster");
        const { tongsFetch } = await import("../lib/tongsFetch");
        const ref = finalMaster(args.workspaceId, args.workpieceId, "audio", { ...finalAudioMaster, kind: "final_master" });
        if (!ref || finalAudioMaster.recording_revision_id !== args.recordingRevisionId
          || finalAudioMaster.readiness !== "ready") throw Error("The edited WAV could not be verified.");
        const file = await verifiedMaster(ref, tongsFetch);
        requireCurrent();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = args.workpieceId + (standalone ? "-standalone.wav" : "-program.wav");
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        return;
      }
      const finalVideoMaster = releasePrepPackageSnapshot.release_profile_authority.profile === "video_episode"
        && args.recordingRevisionId && canonicalGraphSnapshot && sendArgs.mediaRef?.sha256
        ? await executeBackgroundVideo({ requireCurrent, edit: releasePrepPackageSnapshot.edit_evidence, workspaceId: args.workspaceId, workpieceId: args.workpieceId,
          recordingRevisionId: args.recordingRevisionId, audioMasterAssetId: finalAudioMaster.canonical_asset_id, audioHash: finalAudioMaster.canonical_content_hash,
          graph: canonicalGraphSnapshot, timeline: renderAssemblySnapshot.export_timeline, sourceSha: sendArgs.mediaRef.sha256 })
        : null;
      requireCurrent();
      const preparedPackage = buildHammerPreparedReleasePackage({
        finalVideoMaster,
        current: releasePrepPackageSnapshot,
        timelineRevision: timelineRevisionSnapshot,
        recordingRevisionId: args.recordingRevisionId,
        finalAudioMaster,
        exactAudioReceipt: renderExecution.exactAudioReceipt,
      });

      const quenchPacket = buildHammerQuenchReleasePacket({
        finalVideoMaster,
        releasePrepPackage: releasePrepPackageSnapshot,
        readinessGate: sendArgs.readinessGate,
        preparedAt: preparedPackage.preparedAt,
        canonicalGraph: canonicalGraphSnapshot,
        renderAssembly: renderAssemblySnapshot,
        finalAudioMaster,
        exactAudioReceipt: renderExecution.exactAudioReceipt,
      });
      const packetValidation = validateHammerQuenchPacketForHandoff({
        releasePrepPackage: releasePrepPackageSnapshot,
        packet: quenchPacket,
        renderAssembly: renderAssemblySnapshot,
        readinessGate: sendArgs.readinessGate,
      });
      if (!packetValidation.ok) {
        setQuenchHandoffStatus({
          status: "failed_validation",
          message: packetValidation.reasons.join(" "),
        });
        return;
      }
      requireCurrent();
      const result = await saveHammerPreparedReleasePackage({
        workpieceId: args.workpieceId,
        pkg: preparedPackage,
        subtitles: subtitlesSnapshot,
      });
      requireCurrent();
      if (!result.ok) throw new Error(result.error);
      const packetSave = await saveHammerQuenchReleasePacket({
        workpieceId: args.workpieceId,
        packet: quenchPacket,
      });
      requireCurrent();
      if (!packetSave.ok) {
        setQuenchHandoffStatus({
          status: "failed_handoff",
          message: packetSave.error,
        });
        return;
      }

      const subtitleArtifactCount = Number(Boolean(preparedPackage.subtitles.srt.artifactPath))
        + Number(Boolean(preparedPackage.subtitles.vtt.artifactPath));

      setReleasePrepSaved({
        preparedAt: preparedPackage.preparedAt,
        overallStatus: preparedPackage.overallStatus,
        subtitleArtifactCount,
      });
      setLoadedPreparedPackage(result.data ?? preparedPackage);
      setQuenchHandoffStatus({
        status: "sent",
        message: HAMMER_QUENCH_HANDOFF_PACKAGE_SAVED_MESSAGE,
      });
    } catch (error) {
      if (!sendArgs.isCurrent()) return;
      const message = args.toErrorMessage(error, "Hammer could not send the Quench release packet.");
      setReleasePrepError(message);
      setQuenchHandoffStatus({
        status: "failed_persistence",
        message,
      });
    } finally {
      inFlight.current = false;
      setRendering(false);
      setReleasePrepSaving(false);
    }
  }, [args.recordingRevisionId, args.setStudioRackRenderStatus, args.toErrorMessage, args.workpieceId, args.workspaceId, releasePrepSaving]);

  useEffect(() => {
    if (!args.prepHandoffAction) return;
    if (args.prepHandoffAction.token === lastHandledHandoffTokenRef.current) return;

    lastHandledHandoffTokenRef.current = args.prepHandoffAction.token;

    switch (args.prepHandoffAction.id) {
      case "review_transcript":
      case "begin_manual_editing":
        args.selectPass("transcript_cleanup");
        args.setFocusOverride("source-focus");
        break;
      case "review_visuals":
        args.selectPass("image_placement");
        args.setFocusOverride("tool-focus");
        break;
      case "review_audio":
        args.selectPass("audio_finalization");
        args.setFocusOverride("tool-focus");
        break;
      case "review_macros":
        args.selectPass("packaging");
        args.setFocusOverride("tool-focus");
        break;
      default:
        break;
    }
  }, [args.prepHandoffAction, args.selectPass, args.setFocusOverride]);

  return {
    releasePrepSaving,
    releasePrepLoading,
    releasePrepError,
    releasePrepSaved,
    quenchHandoffStatus,
    loadedPreparedPackage,
    sendToQuench,
  };
}
