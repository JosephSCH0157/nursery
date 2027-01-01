import { matchesBookends } from "./hammerAudioBookends";
import { normalizeVisualTimelineForFingerprint } from "./hammerVisualEditIdentity";
import type { HammerReleasePrepPackage } from "./hammerReleasePrepPackage";
import type { HammerPackagingIntent } from "./hammerPackageMediaAuthority";
import type { HammerFinalAudioMasterAuthority } from "../composition/hammerFinalAudioAuthority";
import type { HammerFinalVideoMasterAuthority } from "../../../../packages/contracts/hammer/final-video-master.contract";
import type { HammerExactAudioRenderReceiptV1 } from "../editor/hammerExactAudioReceipt";

export const HAMMER_PREPARED_RELEASE_PACKAGE_PATH = "hammer/release-prep/package.v1.json";
export const HAMMER_PREPARED_RELEASE_SRT_PATH = "hammer/release-prep/subtitles/current.srt";
export const HAMMER_PREPARED_RELEASE_VTT_PATH = "hammer/release-prep/subtitles/current.vtt";

export type HammerPreparedReleaseUnitStatus = "ready" | "missing" | "stale";
export type HammerPreparedReleaseOverallStatus = "ready" | "partial" | "stale" | "missing";
export type HammerPreparedReleaseSource = "editor-current" | "saved-transcript" | "generated";
export type HammerPreparedReleaseMediaSourceKind = "raw" | "polished" | "proxy" | "mixed" | "unknown";
export interface HammerBrandApplicationProvenance { bindingId: string; bindingRevision: number; profileRevisionId: string | null; profileContentHash: string | null; assetRevisionIds: string[] }

export interface HammerPreparedReleasePackage {
  version: 1;
  releaseProfileAuthority: HammerReleasePrepPackage["release_profile_authority"];
  workpieceId: string;
  workspaceId: string | null;
  recordingRevisionId: string | null;
  preparedAt: string;
  preparedBy: string | null;
  transcript: {
    status: HammerPreparedReleaseUnitStatus;
    fingerprint: string | null;
    revisionId: string | null;
    charCount: number | null;
    source: HammerPreparedReleaseSource;
  };
  subtitles: {
    srt: {
      status: HammerPreparedReleaseUnitStatus;
      fingerprint: string | null;
      artifactPath: string | null;
    };
    vtt: {
      status: HammerPreparedReleaseUnitStatus;
      fingerprint: string | null;
      artifactPath: string | null;
    };
  };
  media: {
    status: HammerPreparedReleaseUnitStatus;
    sourceMediaId: string | null;
    sourceKind: HammerPreparedReleaseMediaSourceKind;
    fingerprint: string | null;
    durationMs: number | null;
  };
  provenance: {
    editorSessionId: string | null;
    timelineRevision: string | null;
    activeAudioFocus: string | null;
  };
  finalAudioMaster: HammerFinalAudioMasterAuthority | null;
  exactAudioReceipt: HammerExactAudioRenderReceiptV1 | null;
  finalVideoMaster: HammerFinalVideoMasterAuthority | null;
  packagingMedia?: HammerPackagingIntent;
  brandProvenance?: HammerBrandApplicationProvenance | null;
  overallStatus: HammerPreparedReleaseOverallStatus;
}

export interface HammerPreparedReleasePackageComparison {
  preparedStatus: "current" | "stale" | "partial" | "missing";
  currentPackage: HammerPreparedReleasePackage;
  staleReasons: string[];
  changed: {
    transcript: boolean;
    subtitles: boolean;
    media: boolean;
  };
}

function normalizeText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.replace(/\r\n/g, "\n");
}

function stableHashString(value: string | null): string | null {
  if (!value) return null;
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `fnv1a32:${hash.toString(16).padStart(8, "0")}`;
}

function toStableJson(value: unknown): string {
  if (value == null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" || typeof value === "boolean") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((entry) => toStableJson(entry)).join(",")}]`;
  }

  const row = value as Record<string, unknown>;
  const keys = Object.keys(row).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${toStableJson(row[key])}`).join(",")}}`;
}

function mapReleaseStatus(
  status: "ready" | "missing" | "stale" | "failed" | "unsupported" | "requires_future_ffmpeg",
): HammerPreparedReleaseUnitStatus {
  switch (status) {
    case "ready":
      return "ready";
    case "stale":
    case "requires_future_ffmpeg":
      return "stale";
    default:
      return "missing";
  }
}

function resolveMediaSourceKind(current: HammerReleasePrepPackage): HammerPreparedReleaseMediaSourceKind {
  switch (current.media_prep_outputs.audio.preferred_playback.kind) {
    case "polished":
      return "polished";
    case "raw":
      return "raw";
    default:
      return "unknown";
  }
}

function resolveOverallStatus(statuses: HammerPreparedReleaseUnitStatus[]): HammerPreparedReleaseOverallStatus {
  if (statuses.every((status) => status === "missing")) {
    return "missing";
  }
  if (statuses.some((status) => status === "stale")) {
    return "stale";
  }
  if (statuses.every((status) => status === "ready")) {
    return "ready";
  }
  return "partial";
}

export function buildHammerPreparedReleasePackage(args: {
  current: HammerReleasePrepPackage;
  preparedAt?: string;
  preparedBy?: string | null;
  timelineRevision?: string | null;
  recordingRevisionId?: string | null;
  finalAudioMaster?: HammerFinalAudioMasterAuthority | null;
  exactAudioReceipt?: HammerExactAudioRenderReceiptV1 | null;
  finalVideoMaster?: HammerFinalVideoMasterAuthority | null;
}): HammerPreparedReleasePackage {
  const preparedAt = args.preparedAt ?? new Date().toISOString();
  const transcriptText = normalizeText(args.current.text_outputs?.resolved_output.full_text ?? null);
  const transcriptRevisionId = args.current.text_outputs?.output_selection.layer_id
    ?? args.current.text_outputs?.transcript_source.transcript_id
    ?? null;
  const transcriptFingerprint = stableHashString(toStableJson({
    transcript_source_id: args.current.identity.transcript_source_id,
    revision_id: transcriptRevisionId,
    segment_count: args.current.text_outputs?.resolved_output.segment_count ?? 0,
    full_text: transcriptText,
  }));
  const srtContent = normalizeText(args.current.text_outputs?.subtitles.srt.artifact?.content ?? null);
  const vttContent = normalizeText(args.current.text_outputs?.subtitles.vtt.artifact?.content ?? null);
  const mediaFingerprint = stableHashString(toStableJson({
    ...(args.current.edit_evidence ? { edit: JSON.parse(JSON.stringify({
      ...args.current.edit_evidence, timeline: normalizeVisualTimelineForFingerprint(args.current.edit_evidence.timeline),
    })) } : {}),
    media_id: args.current.media_prep_outputs.audio.raw_source.media_id,
    media_signature: args.current.media_prep_outputs.audio.raw_source.media_signature,
    preferred_playback_kind: args.current.media_prep_outputs.audio.preferred_playback.kind,
    preferred_playback_reason: args.current.media_prep_outputs.audio.preferred_playback.reason,
    preferred_playback_workpiece_path: args.current.media_prep_outputs.audio.preferred_playback.workpiece_path,
    preferred_playback_local_relpath: args.current.media_prep_outputs.audio.preferred_playback.local_relpath,
    source_kind: resolveMediaSourceKind(args.current),
  }));

  const transcriptStatus = mapReleaseStatus(args.current.readiness.transcript_output);
  const srtStatus = mapReleaseStatus(args.current.readiness.subtitles.srt);
  const vttStatus = mapReleaseStatus(args.current.readiness.subtitles.vtt);
  const mediaStatus = mapReleaseStatus(args.current.readiness.audio_polish);

  const video = args.current.release_profile_authority.profile === "video_episode";
  const status = resolveOverallStatus(video ? [transcriptStatus, srtStatus, mediaStatus] : [transcriptStatus, mediaStatus]);
  const requiresVisuals = video || args.current.release_profile_authority.audio_visual_intent === "visual_deliverable";
  const complete = matchesBookends(args.current.audio_bookends, args.exactAudioReceipt?.bookends) && !args.current.requires_package_mix && args.finalAudioMaster && args.exactAudioReceipt
    && (video ? args.finalVideoMaster?.readiness === "ready" : !args.finalVideoMaster)
    && (!requiresVisuals || (args.current.readiness.visuals === "ready" && args.current.packaging_media.readiness.state === "ready"));
  return {
    version: 1,
    releaseProfileAuthority: structuredClone(args.current.release_profile_authority),
    workpieceId: args.current.identity.workpiece_id ?? "",
    workspaceId: args.current.identity.workspace_id,
    recordingRevisionId: args.recordingRevisionId ?? null,
    preparedAt,
    preparedBy: args.preparedBy ?? null,
    transcript: {
      status: transcriptStatus,
      fingerprint: transcriptFingerprint,
      revisionId: transcriptRevisionId,
      charCount: transcriptText?.length ?? null,
      source: "editor-current",
    },
    subtitles: {
      srt: {
        status: srtStatus,
        fingerprint: stableHashString(toStableJson({
          content: srtContent,
          source_layer_id: args.current.text_outputs?.subtitles.srt.artifact?.source_layer_id ?? null,
          source_kind: args.current.text_outputs?.subtitles.srt.artifact?.source_kind ?? null,
        })),
        artifactPath: srtContent ? HAMMER_PREPARED_RELEASE_SRT_PATH : null,
      },
      vtt: {
        status: vttStatus,
        fingerprint: stableHashString(toStableJson({
          content: vttContent,
          source_layer_id: args.current.text_outputs?.subtitles.vtt.artifact?.source_layer_id ?? null,
          source_kind: args.current.text_outputs?.subtitles.vtt.artifact?.source_kind ?? null,
        })),
        artifactPath: vttContent ? HAMMER_PREPARED_RELEASE_VTT_PATH : null,
      },
    },
    media: {
      status: mediaStatus,
      sourceMediaId: args.current.media_prep_outputs.audio.raw_source.media_id,
      sourceKind: resolveMediaSourceKind(args.current),
      fingerprint: mediaFingerprint,
      durationMs: args.current.media_prep_outputs.audio.polish.output_duration_ms
        ?? args.current.media_prep_outputs.audio.raw_source.duration_ms
        ?? null,
    },
    provenance: {
      editorSessionId: args.current.identity.editor_session_id,
      timelineRevision: args.timelineRevision ?? null,
      activeAudioFocus: args.current.media_prep_outputs.audio.preferred_playback.reason,
    },
    finalAudioMaster: args.finalAudioMaster ?? null,
    exactAudioReceipt: args.exactAudioReceipt ?? null,
    finalVideoMaster: args.finalVideoMaster ?? null,
    packagingMedia: structuredClone(args.current.packaging_media),
    overallStatus: status === "ready" && !complete ? "partial" : status,
  };
}

export function compareHammerPreparedReleasePackageToCurrent(
  prepared: HammerPreparedReleasePackage | null | undefined,
  current: HammerReleasePrepPackage,
  options?: {
    timelineRevision?: string | null;
  },
): HammerPreparedReleasePackageComparison {
  const currentPackage = buildHammerPreparedReleasePackage({
    current,
    preparedAt: prepared?.preparedAt ?? new Date().toISOString(),
    preparedBy: prepared?.preparedBy ?? null,
    timelineRevision: options?.timelineRevision ?? null,
  });

  if (!prepared) {
    return {
      preparedStatus: "missing",
      currentPackage,
      staleReasons: [],
      changed: {
        transcript: false,
        subtitles: false,
        media: false,
      },
    };
  }

  const transcriptChanged = prepared.transcript.fingerprint !== currentPackage.transcript.fingerprint
    || prepared.transcript.revisionId !== currentPackage.transcript.revisionId;
  const subtitlesChanged = prepared.subtitles.srt.fingerprint !== currentPackage.subtitles.srt.fingerprint
    || prepared.subtitles.vtt.fingerprint !== currentPackage.subtitles.vtt.fingerprint;
  const mediaChanged = prepared.media.fingerprint !== currentPackage.media.fingerprint
    || prepared.media.sourceMediaId !== currentPackage.media.sourceMediaId
    || prepared.media.sourceKind !== currentPackage.media.sourceKind;

  const staleReasons: string[] = [];
  if (transcriptChanged) staleReasons.push("Transcript changed");
  if (subtitlesChanged) staleReasons.push("Subtitles changed");
  if (mediaChanged) staleReasons.push("Media source changed");
  if (toStableJson(prepared.releaseProfileAuthority) !== toStableJson(currentPackage.releaseProfileAuthority)) {
    staleReasons.push("Release profile changed");
  }

  if (options?.timelineRevision && prepared.provenance.timelineRevision !== options.timelineRevision) {
    staleReasons.push("Timeline changed");
  }
  const audio = prepared.finalAudioMaster;
  const verified = matchesBookends(current.audio_bookends, prepared.exactAudioReceipt?.bookends) && !current.requires_package_mix && audio?.readiness === "ready" && prepared.exactAudioReceipt
    && audio.workspace_id === current.identity.workspace_id && audio.workpiece_id === current.identity.workpiece_id
    && audio.recording_revision_id === prepared.recordingRevisionId
    && audio.exact_audio_receipt_fingerprint === prepared.exactAudioReceipt.receiptFingerprint
    && (current.release_profile_authority.profile === "audio_episode" ? !prepared.finalVideoMaster
      : prepared.finalVideoMaster?.readiness === "ready"
        && (!current.edit_evidence?.deliveryHeight || (
          prepared.finalVideoMaster.output_profile_id === "hammer-video-"+current.edit_evidence.deliveryHeight+"p30-v1"
          && prepared.finalVideoMaster.height === current.edit_evidence.deliveryHeight
          && prepared.finalVideoMaster.width === (current.edit_evidence.deliveryHeight===720?1280:1920)
          && prepared.finalVideoMaster.fps === 30))
        && prepared.finalVideoMaster.workspace_id === audio.workspace_id
        && prepared.finalVideoMaster.workpiece_id === audio.workpiece_id
        && prepared.finalVideoMaster.recording_revision_id === audio.recording_revision_id
        && prepared.finalVideoMaster.audio_master_asset_id === audio.canonical_asset_id)
    && ((current.release_profile_authority.profile === "audio_episode" && current.release_profile_authority.audio_visual_intent === "none")
      || (current.readiness.visuals === "ready"
        && current.packaging_media.readiness.state === "ready" && prepared.packagingMedia?.readiness.state === "ready"));
  const preparedStatus = staleReasons.length > 0
    ? "stale"
    : prepared.overallStatus === "ready"
    ? verified ? "current" : "partial"
    : prepared.overallStatus;

  return {
    preparedStatus,
    currentPackage,
    staleReasons,
    changed: {
      transcript: transcriptChanged,
      subtitles: subtitlesChanged,
      media: mediaChanged,
    },
  };
}

export function resolveHammerPreparedPackageForRecording(
  prepared: HammerPreparedReleasePackage | null | undefined,
  recordingRevisionId: string | null | undefined,
): HammerPreparedReleasePackage | null {
  if (!prepared || !recordingRevisionId) return null;
  return prepared.recordingRevisionId === recordingRevisionId ? prepared : null;
}
