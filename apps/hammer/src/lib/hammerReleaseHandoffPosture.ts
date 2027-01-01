import type { HammerReleasePrepPackage, HammerReleasePrepStatus } from "./hammerReleasePrepPackage";
import type { HammerReadinessGateResult } from "../editor/hammerReadinessGate";
import {
  buildHammerReadinessVerdict,
  createHammerReadinessReason,
  type HammerReadinessReason,
  type HammerReadinessReasonCode,
  type HammerReadinessVerdictStatus,
} from "../editor/hammerReadinessTypes";

export type HammerReleaseHandoffStatus = HammerReadinessVerdictStatus;

export interface HammerReleaseHandoffPosture {
  artifact_status: HammerReleasePrepStatus;
  verdict: HammerReadinessGateResult;
  handoff_status: HammerReleaseHandoffStatus;
  ready_for_quench: boolean;
  artifact_reason_codes: HammerReadinessReasonCode[];
  artifact_reason_details: HammerReadinessReason[];
  artifact_reasons: string[];
  blocking_reason_codes: HammerReadinessReasonCode[];
  blocking_reason_details: HammerReadinessReason[];
  blocking_reasons: string[];
  review_reason_codes: HammerReadinessReasonCode[];
  review_reason_details: HammerReadinessReason[];
  review_reasons: string[];
  reason_codes: HammerReadinessReasonCode[];
  reason_details: HammerReadinessReason[];
  reasons: string[];
}

function resolveArtifactReason(args: {
  label: string;
  linkingVerb?: "is" | "are";
  status: HammerReleasePrepStatus;
  codes: {
    missing?: HammerReadinessReasonCode;
    stale?: HammerReadinessReasonCode;
    failed?: HammerReadinessReasonCode;
    unsupported?: HammerReadinessReasonCode;
    requiresFutureFfmpeg?: HammerReadinessReasonCode;
  };
}): HammerReadinessReason | null {
  const { status, codes, label } = args;
  if (status === "ready") return null;
  const code = status === "requires_future_ffmpeg" ? codes.requiresFutureFfmpeg : codes[status];
  const detail = status === "failed" ? "failed during preparation"
    : status === "requires_future_ffmpeg" ? "requires future FFmpeg-backed preparation"
    : status === "unsupported" ? "is unsupported in the current runtime"
    : status === "missing" || status === "stale" ? `${args.linkingVerb ?? "is"} ${status}`
    : "could not be verified";
  return createHammerReadinessReason({ code: code ?? "export_posture_unavailable",
    label: `${label} ${detail}.`, severity: "blocking", source: "artifact" });
}

function blockedMedia(pkg: HammerReleasePrepPackage) {
  if (!visualsRequired(pkg)) return [];
  const media = pkg.packaging_media;
  if (!media) return [null];
  const ids = new Set([...media.readiness.blockingPlacementIds,
    ...media.media.filter(item => item.state !== "validated").map(item => item.placementId)]);
  return ids.size ? [...ids] : media.readiness.state === "ready" ? [] : [null];
}

export function resolveHammerReleasePrepOverallStatus(pkg: HammerReleasePrepPackage): HammerReleasePrepStatus {
  if (pkg.requires_package_mix) return "unsupported";
  if (blockedMedia(pkg).length) return "failed";
  const relevant = profileRelevantStatuses(pkg);
  return relevant.find((status) => status !== "ready") ?? "ready";
}

function visualsRequired(pkg: HammerReleasePrepPackage): boolean {
  return pkg.release_profile_authority.profile === "video_episode"
    || pkg.release_profile_authority.audio_visual_intent === "visual_deliverable";
}

function profileRelevantStatuses(pkg: HammerReleasePrepPackage): HammerReleasePrepStatus[] {
  return [
    pkg.readiness.transcript_output,
    ...(pkg.release_profile_authority.profile === "video_episode" ? [pkg.readiness.subtitles.srt] : []),
    ...(visualsRequired(pkg) ? [pkg.readiness.visuals] : []),
    pkg.readiness.audio_polish,
  ];
}

export function buildHammerReleasePrepArtifactReasonDetails(pkg: HammerReleasePrepPackage): HammerReadinessReason[] {
  return [
    resolveArtifactReason({
      label: "Transcript output",
      linkingVerb: "is",
      status: pkg.readiness.transcript_output,
      codes: {
        missing: "artifact_transcript_missing",
        stale: "artifact_transcript_stale",
        failed: "artifact_transcript_failed",
      },
    }),
    pkg.release_profile_authority.profile === "video_episode" ? resolveArtifactReason({
      label: "SRT captions",
      linkingVerb: "are",
      status: pkg.readiness.subtitles.srt,
      codes: {
        missing: "artifact_subtitles_srt_missing",
        stale: "artifact_subtitles_srt_stale",
      },
    }) : null,
    pkg.requires_package_mix ? createHammerReadinessReason({
      code: "artifact_audio_unsupported", severity: "blocking", source: "artifact",
      label: "Check the selected intro or outro and its registered duration before preparing standalone audio. Download program WAV for the edited recording alone.",
    }) : null,
    ...blockedMedia(pkg).map(clipId => createHammerReadinessReason({
      code: "export_posture_unavailable", clipId, severity: "blocking", source: "artifact",
      label: clipId ? `Verify visual media for placement ${clipId}.` : "Verify the visual media before rendering.",
    })),
    visualsRequired(pkg) ? resolveArtifactReason({
      label: "Visual placements",
      linkingVerb: "are",
      status: pkg.readiness.visuals,
      codes: {
        missing: "artifact_visuals_missing",
        stale: "artifact_visuals_stale",
      },
    }) : null,
    resolveArtifactReason({
      label: "Audio prep",
      linkingVerb: "is",
      status: pkg.readiness.audio_polish,
      codes: {
        missing: "artifact_audio_missing",
        stale: "artifact_audio_stale",
        failed: "artifact_audio_failed",
        unsupported: "artifact_audio_unsupported",
        requiresFutureFfmpeg: "artifact_audio_requires_future_ffmpeg",
      },
    }),
  ].filter((reason): reason is HammerReadinessReason => Boolean(reason));
}

export function buildHammerReleasePrepArtifactReasons(pkg: HammerReleasePrepPackage): string[] {
  return buildHammerReleasePrepArtifactReasonDetails(pkg).map((reason) => reason.label);
}

export function deriveHammerReleaseHandoffPosture(args: {
  releasePrepPackage: HammerReleasePrepPackage;
  readinessGate: HammerReadinessGateResult;
}): HammerReleaseHandoffPosture {
  const artifactReasonDetails = buildHammerReleasePrepArtifactReasonDetails(args.releasePrepPackage);
  const blockingReasonDetails = [...artifactReasonDetails, ...args.readinessGate.blockingReasons];
  const reviewReasonDetails = blockingReasonDetails.length > 0 ? [] : args.readinessGate.reviewReasons;
  const verdict = buildHammerReadinessVerdict({
    blockingReasons: blockingReasonDetails,
    reviewReasons: reviewReasonDetails,
  });
  const handoffStatus: HammerReleaseHandoffStatus = verdict.status;
  const artifactReasons = artifactReasonDetails.map((reason) => reason.label);
  const blockingReasons = verdict.blockingReasons.map((reason) => reason.label);
  const reviewReasons = verdict.reviewReasons.map((reason) => reason.label);
  const reasons = verdict.reasons.map((reason) => reason.label);

  return {
    artifact_status: resolveHammerReleasePrepOverallStatus(args.releasePrepPackage),
    verdict,
    handoff_status: handoffStatus,
    ready_for_quench: verdict.readyForQuench,
    artifact_reason_codes: artifactReasonDetails.map((reason) => reason.code),
    artifact_reason_details: artifactReasonDetails,
    artifact_reasons: artifactReasons,
    blocking_reason_codes: verdict.blockingReasons.map((reason) => reason.code),
    blocking_reason_details: verdict.blockingReasons,
    blocking_reasons: blockingReasons,
    review_reason_codes: verdict.reviewReasons.map((reason) => reason.code),
    review_reason_details: verdict.reviewReasons,
    review_reasons: reviewReasons,
    reason_codes: verdict.reasons.map((reason) => reason.code),
    reason_details: verdict.reasons,
    reasons,
  };
}
