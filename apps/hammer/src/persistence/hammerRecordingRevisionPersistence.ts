import { tongsFetch } from "../lib/tongsFetch";
import { HAMMER_RUNTIME_WRITTEN_BY } from "../prep/hammerPrep";
import type {
  HammerPersistedAudioPolish,
  HammerPersistedEditorSession,
  HammerPersistedSpeakerMap,
  HammerPersistedStructuredTranscript,
  HammerPersistenceTarget,
  HammerPersistedVisualPlacements,
} from "./hammerPersistenceContract";
import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import { assertValidTimelineState } from "../visuals/model/hammerVisualGuards";
import { normalizeLegacyCanonicalVisualTimelineV1, normalizePackagingIntent } from "../visuals/persistence/hammerVisualTimelinePersistence";
import type { HammerCompositionV2, HammerCompositionHistoryV2 } from "../composition/hammerCompositionV2";
import type { HammerCompositionTransactionV2 } from "../composition/hammerCompositionTransactionV2";
import type { HammerMediaProvenanceManifest } from "../composition/hammerMediaProvenance";
import type { HammerRenderJobV1 } from "../composition/hammerRenderJobV1";
import type { HammerReleasePacketV2 } from "../composition/hammerReleasePacketV2";
import { parseTongsReadFileResponse } from "../lib/tongsReadFileResponse";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";

type JsonObject = Record<string, unknown>;

type PersistedAssemblyAiTranscript = {
  recording: { canonical_recording_id: string; recording_revision_id: string; media_sha256: string; duration_ms: number };
  provider: { provider: "assemblyai"; model: "universal-3-5-pro"; provider_request_id: string; speaker_labels: true };
  segments: Array<{ id: string; speaker: string; start_ms: number; end_ms: number; text: string }>;
};

function validatePersistedAssemblyAiTranscript(value: unknown): PersistedAssemblyAiTranscript {
  const transcript = readJsonObject(value);
  const recording = readJsonObject(transcript?.recording);
  const provider = readJsonObject(transcript?.provider);
  const segments = Array.isArray(transcript?.segments) ? transcript.segments : [];
  const schemaVersion = transcript?.schema_version === 2 || transcript?.schema_version === "2";
  if (!schemaVersion || transcript?.schema !== "forge.hammer.canonical-transcript.v2" || !recording || !provider
    || provider.provider !== "assemblyai" || provider.model !== "universal-3-5-pro" || provider.speaker_labels !== true
    || !readString(provider.provider_request_id) || !readString(recording.canonical_recording_id)
    || !readString(recording.recording_revision_id) || !/^[0-9a-f]{64}$/.test(readString(recording.media_sha256) ?? "")
    || !Number.isSafeInteger(recording.duration_ms) || Number(recording.duration_ms) <= 0 || segments.length === 0) {
    throw new Error("The saved transcript does not satisfy the AssemblyAI canonical writer contract.");
  }
  const ids = new Set<string>();
  let priorStart = -1;
  const normalized = segments.map((value, index) => {
    const segment = readJsonObject(value);
    const id = readString(segment?.id);
    const speaker = readString(segment?.speaker);
    const text = readString(segment?.text);
    const startMs = segment?.start_ms;
    const endMs = segment?.end_ms;
    if (!id || !speaker || !text || ids.has(id) || !Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs)
      || Number(startMs) < priorStart || Number(startMs) < 0 || Number(endMs) <= Number(startMs)
      || Number(endMs) > Number(recording.duration_ms) + 1000) {
      throw new Error(`Saved transcript segment ${index + 1} is invalid.`);
    }
    ids.add(id);
    priorStart = Number(startMs);
    return { id, speaker, text, start_ms: Number(startMs), end_ms: Number(endMs) };
  });
  return {
    recording: {
      canonical_recording_id: readString(recording.canonical_recording_id)!,
      recording_revision_id: readString(recording.recording_revision_id)!,
      media_sha256: readString(recording.media_sha256)!,
      duration_ms: Number(recording.duration_ms),
    },
    provider: {
      provider: "assemblyai",
      model: "universal-3-5-pro",
      provider_request_id: readString(provider.provider_request_id)!,
      speaker_labels: true,
    },
    segments: normalized,
  };
}

function isHammerCompositionHistoryV2(value: unknown): value is HammerCompositionHistoryV2 {
  if (!value || typeof value !== "object") return false;
  const row = value as { schema_version?: unknown; base?: { schema_version?: unknown }; entries?: unknown; head_index?: unknown };
  return row.schema_version === 2
    && row.base?.schema_version === 2
    && Array.isArray(row.entries)
    && typeof row.head_index === "number";
}

const LEGACY_STRUCTURED_TRANSCRIPT_PATH = "hammer/transcript/structured.v1.json";
const LEGACY_SPEAKER_MAP_PATH = "hammer/transcript/speaker-map.v1.json";
const canonicalVisualTimelinePath = (revisionId: string) => `hammer/revisions/${revisionId}/visual-timeline.v1.json`;

export function validateCanonicalVisualTimelineArtifact(value: unknown):
  | { ok: true; timeline: HammerVisualTimelineState }
  | { ok: false; classification: "malformed_json" | "schema_invalid"; error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, classification: "malformed_json", error: "Canonical visual timeline JSON must be an object." };
  }
  const version = (value as { version?: unknown }).version;
  try {
    if (version === 2) {
      const timeline = value as HammerVisualTimelineState;
      // Early v2 artifacts stored intro/outro intent only on the clips.
      // Preserve explicit intent (including malformed versions for rejection).
      const candidate = !("packaging" in value) && Array.isArray(timeline.clips)
        ? { ...timeline, packaging: normalizePackagingIntent(undefined, timeline.clips) }
        : timeline;
      return { ok: true, timeline: assertValidTimelineState(candidate) };
    }
    if (version === 1) {
      const normalized = normalizeLegacyCanonicalVisualTimelineV1(value);
      if (!normalized) throw new Error("Legacy visual timeline v1 is structurally invalid.");
      return { ok: true, timeline: assertValidTimelineState(normalized) };
    }
    throw new Error(`Unsupported visual timeline version: ${String(version)}.`);
  } catch (error) {
    return { ok: false, classification: "schema_invalid", error: toErrorMessage(error, "validation failed") };
  }
}

export type HammerCanonicalRecordingStatus = "draft" | "sealed" | "archived";

export type HammerCanonicalRecordingRecord = {
  id: string;
  workspace_id: string;
  workpiece_id: string;
  status: HammerCanonicalRecordingStatus;
  media_path: string;
  media_id?: string | null;
  media_signature?: string | null;
  media_bytes?: number | null;
  media_content_type?: string | null;
  media_duration_ms?: number | null;
  sealed_at: string | null;
  baseline_transcript_path: string | null;
  baseline_speaker_map_path: string | null;
  baseline_timing_path: string | null;
};

export type HammerRecordingRevisionStatus = "active" | "superseded" | "discarded";

export type HammerRecordingRevisionRecord = {
  id: string;
  workspace_id: string;
  workpiece_id: string;
  canonical_recording_id: string;
  status: HammerRecordingRevisionStatus;
  label: string | null;
  editor_session_path: string | null;
  revision_transcript_path: string | null;
  audio_polish_path: string | null;
  visual_timeline_path: string | null;
  visual_placements_path: string | null;
  history_path: string | null;
  snapshots_manifest_path: string | null;
  composition_v2_path?: string | null;
  media_provenance_path?: string | null;
  render_jobs_path?: string | null;
  release_packet_path?: string | null;
  composition_revision?: number | null;
  composition_fingerprint?: string | null;
  composition_history_head_id?: string | null;
  editorial_authority_path: string | null;
  editorial_authority_fingerprint: string | null;
  editorial_authority_revision: number;
  updated_at: string;
};

type PersistenceResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; error_code?: string | null; error_details?: unknown };

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readJsonObject(value: unknown): JsonObject | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as JsonObject;
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  return fallback;
}

async function readJsonBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { raw: text };
  }
}

function readErrorMessage(payload: unknown, fallback: string): string {
  const root = readJsonObject(payload);
  const error = readJsonObject(root?.error);
  return readString(error?.message) ?? fallback;
}

function readErrorInfo(payload: unknown, fallback: string): { message: string; code: string | null; details?: unknown } {
  const root = readJsonObject(payload);
  const error = readJsonObject(root?.error);
  return {
    message: readString(error?.message) ?? fallback,
    code: readString(error?.code),
    ...(typeof error?.details === "undefined" ? {} : { details: error?.details }),
  };
}

async function readWorkpieceJsonFile<T>(
  workpieceId: string,
  path: string,
  timeoutMs = 30_000,
): Promise<{ ok: true; exists: boolean; data: T | null } | { ok: false; error: string; status: number }> {
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workpieces/${encodeURIComponent(workpieceId)}/read-file?path=${encodeURIComponent(path)}`,
      { method: "GET", timeoutMs },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Tongs read-file timed out.") };
  }

  const payload = await readJsonBody(response);
  const parsed = parseTongsReadFileResponse<T>({ status: response.status, responseOk: response.ok, payload });
  if (parsed.kind === "absent") return { ok: true, exists: false, data: null };
  if (parsed.kind === "failure") return { ok: false, status: response.status, error: parsed.message };
  return { ok: true, exists: true, data: parsed.data };
}

export type OpenHammerRecordingSessionResult = {
  canonical_recording: HammerCanonicalRecordingRecord;
  revision: HammerRecordingRevisionRecord;
};

export type HammerPreparationAttemptRecord = {
  id: string; workspace_id: string; workpiece_id: string; canonical_recording_id: string;
  recording_revision_id: string; source_kind: "anvil_capture" | "hammer_import" | "legacy_unresolved";
  source_authority_id: string | null; source_capture_authority_id: string | null;
  media_path: string; media_id: string; media_hash: string | null;
  transcript_policy: "reuse_only" | "allow_ai_fallback";
  state: "reserved" | "resolving_recording" | "resolving_transcript" | "awaiting_transcript_choice" | "transcribing" | "hydrating" | "ready" | "recoverable_failure" | "blocked" | "superseded";
  state_version: number; transcript_job_id: string | null; transcript_artifact_path: string | null;
  failure_code: string | null; failure_detail: string | null; retry_count: number; updated_at: string;
};

export type OpenHammerAuthorityResult = OpenHammerRecordingSessionResult & {
  preparation_attempt: HammerPreparationAttemptRecord;
};

function normalizeCanonicalSourceSha256(value: string | null | undefined): string | null {
  const normalized = value?.trim().toLowerCase().replace(/^sha256:/, "") ?? "";
  return /^[0-9a-f]{64}$/.test(normalized) ? normalized : null;
}

export function validateHammerOpenAuthorityIdentity(args: {
  target: HammerPersistenceTarget;
  canonical: HammerCanonicalRecordingRecord;
  revision: HammerRecordingRevisionRecord;
  preparationAttempt: HammerPreparationAttemptRecord;
}): { ok: true; sourceSha256: string } | { ok: false; error: string; error_code: string } {
  const { target, canonical, revision, preparationAttempt } = args;
  const sourceSha256 = normalizeCanonicalSourceSha256(canonical.media_signature);
  const preparationSha256 = preparationAttempt.media_hash == null
    ? null
    : normalizeCanonicalSourceSha256(preparationAttempt.media_hash);
  if (!canonical.id || !canonical.media_id || !canonical.media_path.trim() || !sourceSha256) {
    return {
      ok: false,
      error: "Hammer canonical playback identity is incomplete (recording, media, path, or SHA-256 is missing).",
      error_code: "hammer_canonical_playback_identity_incomplete",
    };
  }
  if (
    canonical.workspace_id !== target.workspaceId
    || canonical.workpiece_id !== target.workpieceId
    || revision.workspace_id !== target.workspaceId
    || revision.workpiece_id !== target.workpieceId
    || revision.canonical_recording_id !== canonical.id
    || revision.status !== "active"
    || preparationAttempt.workspace_id !== target.workspaceId
    || preparationAttempt.workpiece_id !== target.workpieceId
    || preparationAttempt.canonical_recording_id !== canonical.id
    || preparationAttempt.recording_revision_id !== revision.id
    || preparationAttempt.media_id !== canonical.media_id
    || preparationAttempt.media_path !== canonical.media_path
    || (preparationAttempt.media_hash !== null && preparationSha256 === null)
    || (preparationSha256 !== null && preparationSha256 !== sourceSha256)
  ) {
    return {
      ok: false,
      error: "Hammer canonical playback identity is inconsistent across the open authority response.",
      error_code: "hammer_canonical_playback_identity_mismatch",
    };
  }
  return { ok: true, sourceSha256 };
}

export async function openHammerRecordingSession(
  target: HammerPersistenceTarget,
  args?: { revision_label?: string | null; operation_key?: string },
): Promise<PersistenceResult<OpenHammerAuthorityResult>> {
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/hammer/open-authority`,
      {
        method: "POST",
        json: {
          operation_key: args?.operation_key ?? `hammer-open:${crypto.randomUUID()}`,
          transcript_policy: "reuse_only",
          ...(typeof args?.revision_label === "undefined" ? {} : { revision_label: args.revision_label }),
        },
        timeoutMs: 45_000,
      },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Failed to open Hammer session.") };
  }

  const payload = await readJsonBody(response);
  if (!response.ok) {
    const info = readErrorInfo(payload, "Failed to open Hammer session.");
    return {
      ok: false,
      status: response.status,
      error: info.message,
      error_code: info.code,
      ...(typeof info.details === "undefined" ? {} : { error_details: info.details }),
    };
  }

  const root = readJsonObject(payload);
  const data = readJsonObject(root?.data);
  const canonical = (data?.canonical_recording ?? null) as HammerCanonicalRecordingRecord | null;
  const revision = (data?.revision ?? null) as HammerRecordingRevisionRecord | null;
  const preparationAttempt = (data?.preparation_attempt ?? null) as HammerPreparationAttemptRecord | null;
  if (!canonical?.id || !revision?.id || !preparationAttempt?.id) {
    return { ok: false, status: response.status, error: "Hammer session response was invalid." };
  }

  const identity = validateHammerOpenAuthorityIdentity({ target, canonical, revision, preparationAttempt });
  if (!identity.ok) {
    return { ok: false, status: 409, error: identity.error, error_code: identity.error_code };
  }

  return { ok: true, status: response.status, data: { canonical_recording: canonical, revision, preparation_attempt: preparationAttempt } };
}

export type HammerCanonicalTranscriptDiscovery =
  | { outcome: "absent" }
  | { outcome: "found"; transcript: HammerPersistedStructuredTranscript; speaker_map: HammerPersistedSpeakerMap; operation_id: string; artifact_path: string };

export async function readHammerCanonicalTranscriptV2(
  target: HammerPersistenceTarget,
  canonical: HammerCanonicalRecordingRecord,
  revision: HammerRecordingRevisionRecord,
): Promise<PersistenceResult<HammerCanonicalTranscriptDiscovery>> {
  const sourceSha256 = canonical.media_signature?.trim().toLowerCase().replace(/^sha256:/, "") ?? "";
  if (!/^[0-9a-f]{64}$/.test(sourceSha256)) {
    return { ok: false, status: 409, error: "The canonical recording fingerprint is unavailable.", error_code: "hammer_canonical_transcript_fingerprint_unverifiable" };
  }
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/hammer/canonical-transcript`,
      { method: "POST", json: { canonical_recording_id: canonical.id, recording_revision_id: revision.id, source_sha256: sourceSha256 }, timeoutMs: 30_000 },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Saved transcript discovery timed out."), error_code: "hammer_canonical_transcript_read_failed" };
  }
  const payload = await readJsonBody(response);
  if (!response.ok) {
    const info = readErrorInfo(payload, "Saved transcript discovery failed.");
    return { ok: false, status: response.status, error: info.message, error_code: info.code, error_details: info.details };
  }
  const data = readJsonObject(readJsonObject(payload)?.data);
  if (data?.outcome === "absent") return { ok: true, status: response.status, data: { outcome: "absent" } };
  const row = readJsonObject(data?.canonical_transcript);
  if (data?.outcome !== "found" || !row) {
    return { ok: false, status: 502, error: "Tongs returned an invalid saved transcript outcome.", error_code: "hammer_canonical_transcript_response_invalid" };
  }
  try {
    const canonicalTranscript = validatePersistedAssemblyAiTranscript(row.transcript_json);
    const transcriptId = readString(row.id);
    const persistedAt = readString(row.persisted_at);
    if (!transcriptId || !persistedAt
      || canonicalTranscript.recording.canonical_recording_id !== canonical.id
      || canonicalTranscript.recording.recording_revision_id !== revision.id
      || canonicalTranscript.recording.media_sha256 !== sourceSha256) {
      throw new Error("The saved transcript identity does not match the active recording.");
    }
    const speakers = [...new Set(canonicalTranscript.segments.map((segment) => segment.speaker))];
    const projectedSegments = canonicalTranscript.segments.map((segment) => ({
      segment_id: segment.id,
      start_sec: segment.start_ms / 1000,
      end_sec: segment.end_ms / 1000,
      speaker: segment.speaker,
      text: segment.text,
    }));
    const speakerMap: HammerPersistedSpeakerMap = {
      schema_version: 1,
      default_labels: speakers,
      mappings: speakers.map((speaker) => ({ speaker_label: speaker, display_name: null, source: "default" })),
    };
    return {
      ok: true,
      status: response.status,
      data: {
        outcome: "found",
        transcript: {
          schema_version: 1,
          transcript_id: transcriptId,
          media_id: canonical.media_id ?? null,
          media_signature: canonical.media_signature ?? null,
          prepared_at: persistedAt,
          structure: "speaker_turns",
          source_media_ref: null,
          diarization: {
            label_scheme: "forge-neutral-speakers.v1",
            labels: speakerMap.default_labels,
            raw_labels: speakers,
            version: "speaker_labels",
            provider: "assemblyai",
            provider_request_id: canonicalTranscript.provider.provider_request_id,
            model: canonicalTranscript.provider.model,
          },
          confidence_flags: [],
          segments: projectedSegments,
        },
        speaker_map: speakerMap,
        operation_id: readString(row.operation_id) ?? "",
        artifact_path: readString(row.artifact_path) ?? "",
      },
    };
  } catch (error) {
    return { ok: false, status: 409, error: toErrorMessage(error, "The saved transcript is invalid."), error_code: "hammer_canonical_transcript_validation_failed" };
  }
}

export type HammerCanonicalBaselineArtifacts = {
  structured_transcript: HammerPersistedStructuredTranscript | null;
  speaker_map: HammerPersistedSpeakerMap | null;
  timing_baseline: unknown | null;
};

export async function loadHammerCanonicalBaselineArtifacts(
  canonical: HammerCanonicalRecordingRecord,
): Promise<PersistenceResult<HammerCanonicalBaselineArtifacts>> {
  const workpieceId = canonical.workpiece_id;
  const transcriptPath = canonical.baseline_transcript_path;
  const speakerMapPath = canonical.baseline_speaker_map_path;
  const timingPath = canonical.baseline_timing_path;

  const [transcriptResult, speakerMapResult, timingResult] = await Promise.all([
    transcriptPath
      ? readWorkpieceJsonFile<HammerPersistedStructuredTranscript>(workpieceId, transcriptPath, 30_000)
      : Promise.resolve({ ok: true as const, exists: false, data: null }),
    speakerMapPath
      ? readWorkpieceJsonFile<HammerPersistedSpeakerMap>(workpieceId, speakerMapPath, 30_000)
      : Promise.resolve({ ok: true as const, exists: false, data: null }),
    timingPath
      ? readWorkpieceJsonFile<unknown>(workpieceId, timingPath, 20_000)
      : Promise.resolve({ ok: true as const, exists: false, data: null }),
  ]);

  const failures = [transcriptResult, speakerMapResult, timingResult].filter((entry) => !entry.ok) as Array<{
    ok: false;
    status: number;
    error: string;
  }>;
  if (failures.length > 0) {
    return { ok: false, status: failures[0].status, error: failures[0].error };
  }

  return {
    ok: true,
    status: 200,
    data: {
      structured_transcript: transcriptResult.ok ? transcriptResult.data : null,
      speaker_map: speakerMapResult.ok ? speakerMapResult.data : null,
      timing_baseline: timingResult.ok ? timingResult.data : null,
    },
  };
}

export type HammerRevisionArtifacts = {
  editor_session: HammerPersistedEditorSession | null;
  revision_transcript: HammerPersistedStructuredTranscript | null;
  audio_polish: HammerPersistedAudioPolish | null;
  visual_timeline: HammerVisualTimelineState | null;
  visual_timeline_authority: "canonical" | "absent";
  visual_placements: HammerPersistedVisualPlacements | null;
  composition_v2: HammerCompositionV2 | null;
  composition_transaction: HammerCompositionTransactionV2 | null;
  history_v2: HammerCompositionHistoryV2 | null;
  media_provenance: HammerMediaProvenanceManifest | null;
  render_jobs: readonly HammerRenderJobV1[] | null;
  release_packet: HammerReleasePacketV2 | null;
  editorial_authority: HammerEditorialAuthorityGraph | null;
};

export async function readHammerRecordingRevision(
  target: HammerPersistenceTarget,
  revisionId: string,
): Promise<PersistenceResult<OpenHammerRecordingSessionResult>> {
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/hammer/revisions/${encodeURIComponent(revisionId)}`,
      { method: "GET", timeoutMs: 30_000 },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Failed to read Hammer revision.") };
  }
  const payload = await readJsonBody(response);
  if (!response.ok) return { ok: false, status: response.status, error: readErrorMessage(payload, "Failed to read Hammer revision.") };
  const root = readJsonObject(payload);
  const data = readJsonObject(root?.data);
  const canonical = (data?.canonical_recording ?? null) as HammerCanonicalRecordingRecord | null;
  const revision = (data?.revision ?? null) as HammerRecordingRevisionRecord | null;
  if (!canonical?.id || !revision?.id) return { ok: false, status: response.status, error: "Hammer revision response was invalid." };
  return { ok: true, status: response.status, data: { canonical_recording: canonical, revision } };
}

export async function advanceHammerPreparation(args: {
  target: HammerPersistenceTarget; attempt: HammerPreparationAttemptRecord;
  action: "await_transcript_choice" | "begin_hydration" | "mark_ready" | "retry" | "fail_recoverable" | "block";
  transcriptArtifactPath?: string | null; failureCode?: string | null; failureDetail?: string | null;
}): Promise<PersistenceResult<HammerPreparationAttemptRecord>> {
  let response: Response;
  try {
    response = await tongsFetch(`/tongs/workspaces/${encodeURIComponent(args.target.workspaceId)}/workpieces/${encodeURIComponent(args.target.workpieceId)}/hammer/preparations/${encodeURIComponent(args.attempt.id)}/advance`, {
      method:"POST", json:{ expected_state_version:args.attempt.state_version, action:args.action,
        transcript_artifact_path:args.transcriptArtifactPath ?? null, failure_code:args.failureCode ?? null,
        failure_detail:args.failureDetail ?? null }, timeoutMs:20_000,
    });
  } catch (error) { return { ok:false,status:504,error:toErrorMessage(error,"Failed to update Hammer preparation.") }; }
  const payload=await readJsonBody(response);
  if(!response.ok) { const info=readErrorInfo(payload,"Failed to update Hammer preparation."); return {ok:false,status:response.status,error:info.message,error_code:info.code}; }
  const root=readJsonObject(payload),data=readJsonObject(root?.data);
  const attempt=(data?.preparation_attempt??null) as HammerPreparationAttemptRecord|null;
  return attempt?.id?{ok:true,status:response.status,data:attempt}:{ok:false,status:502,error:"Preparation response was invalid."};
}

type HammerRevisionEditorialAuthorityArtifactV1 = {
  schema_version: 1;
  workspace_id: string;
  workpiece_id: string;
  canonical_recording_id: string;
  recording_revision_id: string;
  authority: HammerEditorialAuthorityGraph;
};

function validateRevisionEditorialAuthorityArtifact(args: {
  value: unknown;
  revision: HammerRecordingRevisionRecord;
}): HammerRevisionEditorialAuthorityArtifactV1 | null {
  const artifact = readJsonObject(args.value);
  const authority = readJsonObject(artifact?.authority);
  if (
    artifact?.schema_version !== 1
    || artifact.workspace_id !== args.revision.workspace_id
    || artifact.workpiece_id !== args.revision.workpiece_id
    || artifact.canonical_recording_id !== args.revision.canonical_recording_id
    || artifact.recording_revision_id !== args.revision.id
    || authority?.schema_version !== 1
    || typeof authority.graph_id !== "string"
    || !Number.isSafeInteger(authority.graph_version)
    || !Array.isArray(authority.operation_order)
    || !Array.isArray(authority.operations)
    || typeof authority.created_at !== "string"
    || typeof authority.updated_at !== "string"
  ) return null;
  if (authority.workspace_id != null && authority.workspace_id !== args.revision.workspace_id) return null;
  if (authority.workpiece_id != null && authority.workpiece_id !== args.revision.workpiece_id) return null;
  return artifact as unknown as HammerRevisionEditorialAuthorityArtifactV1;
}

async function readRevisionEditorialAuthority(
  revision: HammerRecordingRevisionRecord,
): Promise<PersistenceResult<HammerEditorialAuthorityGraph | null>> {
  if (!revision.editorial_authority_path) return { ok: true, status: 200, data: null };
  const expectedPath = `hammer/revisions/${revision.id}/editorial-authority.v1.json`;
  if (revision.editorial_authority_path !== expectedPath) {
    return { ok: false, status: 409, error: "The active revision editorial-authority pointer is not revision-scoped." };
  }
  if (!revision.editorial_authority_fingerprint) {
    return { ok: false, status: 409, error: "The active revision editorial-authority pointer has no fingerprint." };
  }
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workpieces/${encodeURIComponent(revision.workpiece_id)}/read-file?path=${encodeURIComponent(revision.editorial_authority_path)}`,
      { method: "GET", timeoutMs: 20_000 },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Failed to read revision editorial authority.") };
  }
  const payload = await readJsonBody(response);
  const parsed = parseTongsReadFileResponse<unknown>({ status: response.status, responseOk: response.ok, payload });
  if (parsed.kind === "absent") {
    return { ok: false, status: 409, error: "The active revision points to an editorial-authority artifact that is missing." };
  }
  if (parsed.kind === "failure") {
    return { ok: false, status: response.status || 502, error: parsed.message };
  }
  const committedFingerprint = readString(parsed.fileRow?.hash_value)?.toLowerCase() ?? null;
  if (committedFingerprint !== revision.editorial_authority_fingerprint.toLowerCase()) {
    return { ok: false, status: 409, error_code: "hammer_editorial_fingerprint_mismatch", error: "The revision editorial-authority artifact fingerprint does not match its canonical pointer." };
  }
  const artifact = validateRevisionEditorialAuthorityArtifact({ value: parsed.data, revision });
  if (!artifact) {
    return { ok: false, status: 422, error: "The revision editorial-authority artifact is malformed or belongs to stale authority." };
  }
  return { ok: true, status: 200, data: artifact.authority };
}

export async function loadHammerRecordingRevisionArtifacts(
  revision: HammerRecordingRevisionRecord,
): Promise<PersistenceResult<HammerRevisionArtifacts>> {
  const workpieceId = revision.workpiece_id;
  const pointerTimelinePath = revision.visual_timeline_path;
  const standardTimelinePath = canonicalVisualTimelinePath(revision.id);
  const pointerTimelineResult = pointerTimelinePath
    ? await readWorkpieceJsonFile<HammerVisualTimelineState>(workpieceId, pointerTimelinePath, 20_000)
    : null;
  if (pointerTimelineResult && (!pointerTimelineResult.ok || !pointerTimelineResult.exists || !pointerTimelineResult.data)) {
    return {
      ok: false,
      status: pointerTimelineResult.ok ? 409 : pointerTimelineResult.status,
      error: pointerTimelineResult.ok
        ? "The active revision points to a canonical visual timeline that is missing. Legacy fallback is forbidden."
        : pointerTimelineResult.error,
    };
  }
  const standardTimelineResult = !pointerTimelinePath
    ? await readWorkpieceJsonFile<HammerVisualTimelineState>(workpieceId, standardTimelinePath, 20_000)
    : null;
  if (standardTimelineResult && !standardTimelineResult.ok) {
    return { ok: false, status: standardTimelineResult.status, error: standardTimelineResult.error };
  }
  const rawVisualTimeline = pointerTimelineResult?.data ?? standardTimelineResult?.data ?? null;
  let canonicalVisualTimeline: HammerVisualTimelineState | null = null;
  if (rawVisualTimeline) {
    const validation = validateCanonicalVisualTimelineArtifact(rawVisualTimeline);
    if (!validation.ok) {
      return {
        ok: false,
        status: 422,
        error: `The active revision canonical visual timeline is invalid (${validation.classification}): ${validation.error}`,
      };
    }
    canonicalVisualTimeline = validation.timeline;
  }

  const editorialAuthorityResult = await readRevisionEditorialAuthority(revision);
  if (!editorialAuthorityResult.ok) return editorialAuthorityResult;

  const [
    editorSessionResult,
    transcriptResult,
    audioPolishResult,
    visualPlacementsResult,
    compositionResult,
    historyResult,
    provenanceResult,
    renderJobsResult,
    releasePacketResult,
  ] = await Promise.all([
    revision.editor_session_path
      ? readWorkpieceJsonFile<HammerPersistedEditorSession>(workpieceId, revision.editor_session_path, 20_000)
      : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.revision_transcript_path
      ? readWorkpieceJsonFile<HammerPersistedStructuredTranscript>(workpieceId, revision.revision_transcript_path, 30_000)
      : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.audio_polish_path
      ? readWorkpieceJsonFile<HammerPersistedAudioPolish>(workpieceId, revision.audio_polish_path, 30_000)
      : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.visual_placements_path
      ? readWorkpieceJsonFile<HammerPersistedVisualPlacements>(workpieceId, revision.visual_placements_path, 20_000)
      : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.composition_v2_path ? readWorkpieceJsonFile<HammerCompositionTransactionV2>(workpieceId, revision.composition_v2_path) : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.history_path ? readWorkpieceJsonFile<unknown>(workpieceId, revision.history_path) : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.media_provenance_path ? readWorkpieceJsonFile<HammerMediaProvenanceManifest>(workpieceId, revision.media_provenance_path) : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.render_jobs_path ? readWorkpieceJsonFile<readonly HammerRenderJobV1[]>(workpieceId, revision.render_jobs_path) : Promise.resolve({ ok: true as const, exists: false, data: null }),
    revision.release_packet_path ? readWorkpieceJsonFile<HammerReleasePacketV2>(workpieceId, revision.release_packet_path) : Promise.resolve({ ok: true as const, exists: false, data: null }),
  ]);

  const failures = [
    editorSessionResult,
    transcriptResult,
    audioPolishResult,
    visualPlacementsResult,
    compositionResult,
    historyResult,
    provenanceResult,
    renderJobsResult,
    releasePacketResult,
  ].filter((entry) => !entry.ok) as Array<{ ok: false; status: number; error: string }>;
  if (failures.length > 0) {
    return { ok: false, status: failures[0].status, error: failures[0].error };
  }

  return {
    ok: true,
    status: 200,
    data: {
      editor_session: editorSessionResult.ok ? editorSessionResult.data : null,
      revision_transcript: transcriptResult.ok ? transcriptResult.data : null,
      audio_polish: audioPolishResult.ok ? audioPolishResult.data : null,
      visual_timeline: canonicalVisualTimeline,
      visual_timeline_authority: canonicalVisualTimeline ? "canonical" : "absent",
      visual_placements: visualPlacementsResult.ok ? visualPlacementsResult.data : null,
      composition_v2: compositionResult.ok && compositionResult.data?.schema_version === 2 ? compositionResult.data.composition : null,
      composition_transaction: compositionResult.ok ? compositionResult.data : null,
      history_v2: compositionResult.ok && compositionResult.data?.history?.schema_version === 2
        ? compositionResult.data.history
        : historyResult.ok && isHammerCompositionHistoryV2(historyResult.data) ? historyResult.data : null,
      media_provenance: provenanceResult.ok ? provenanceResult.data : null,
      render_jobs: renderJobsResult.ok ? renderJobsResult.data : null,
      release_packet: releasePacketResult.ok ? releasePacketResult.data : null,
      editorial_authority: editorialAuthorityResult.data,
    },
  };
}

export async function loadLegacyHammerTranscriptArtifacts(
  workpieceId: string,
): Promise<PersistenceResult<{ structured_transcript: HammerPersistedStructuredTranscript | null; speaker_map: HammerPersistedSpeakerMap | null }>> {
  const [transcriptResult, speakerMapResult] = await Promise.all([
    readWorkpieceJsonFile<HammerPersistedStructuredTranscript>(workpieceId, LEGACY_STRUCTURED_TRANSCRIPT_PATH, 30_000),
    readWorkpieceJsonFile<HammerPersistedSpeakerMap>(workpieceId, LEGACY_SPEAKER_MAP_PATH, 20_000),
  ]);

  const failures = [transcriptResult, speakerMapResult].filter((entry) => !entry.ok) as Array<{ ok: false; status: number; error: string }>;
  if (failures.length > 0) {
    return { ok: false, status: failures[0].status, error: failures[0].error };
  }

  return {
    ok: true,
    status: 200,
    data: {
      structured_transcript: transcriptResult.ok ? transcriptResult.data : null,
      speaker_map: speakerMapResult.ok ? speakerMapResult.data : null,
    },
  };
}

export type SaveHammerRecordingRevisionRequest = {
  written_by: typeof HAMMER_RUNTIME_WRITTEN_BY;
  expected_revision_updated_at?: string;
  label?: string | null;
  editor_session?: { data: unknown; expected_previous_updated_at?: string | null };
  revision_transcript?: { data: unknown; expected_previous_updated_at?: string | null };
  audio_polish?: { data: unknown; expected_previous_updated_at?: string | null };
  visual_timeline?: { data: unknown; expected_previous_updated_at?: string | null };
  visual_placements?: { data: unknown; expected_previous_updated_at?: string | null };
  history?: { data: unknown; expected_previous_updated_at?: string | null };
  snapshots_manifest?: { data: unknown; expected_previous_updated_at?: string | null };
  composition_v2?: { data: HammerCompositionTransactionV2; expected_previous_updated_at?: string | null };
  media_provenance?: { data: HammerMediaProvenanceManifest; expected_previous_updated_at?: string | null };
  render_jobs?: { data: readonly HammerRenderJobV1[]; expected_previous_updated_at?: string | null };
  release_packet?: { data: HammerReleasePacketV2; expected_previous_updated_at?: string | null };
};

export async function saveHammerRecordingRevision(
  target: HammerPersistenceTarget,
  revisionId: string,
  request: Omit<SaveHammerRecordingRevisionRequest, "written_by">,
): Promise<PersistenceResult<{ revision: HammerRecordingRevisionRecord }>> {
  if (request.composition_v2 && !request.expected_revision_updated_at) {
    return { ok: false, status: 428, error: "Composition V2 writes require the last acknowledged recording revision timestamp." };
  }
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/hammer/revisions/${encodeURIComponent(revisionId)}`,
      {
        method: "PUT",
        json: {
          written_by: { ...HAMMER_RUNTIME_WRITTEN_BY },
          ...request,
        },
        timeoutMs: 45_000,
      },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Failed to save Hammer revision.") };
  }

  const payload = await readJsonBody(response);
  if (!response.ok) {
    return { ok: false, status: response.status, error: readErrorMessage(payload, "Failed to save Hammer revision.") };
  }

  const root = readJsonObject(payload);
  const data = readJsonObject(root?.data);
  const revision = (data?.revision ?? null) as HammerRecordingRevisionRecord | null;
  if (!revision?.id) {
    return { ok: false, status: response.status, error: "Hammer revision save response was invalid." };
  }

  return { ok: true, status: response.status, data: { revision } };
}

export async function resetHammerRecordingRevision(
  target: HammerPersistenceTarget,
  revisionId: string,
  args?: { reason?: string | null },
): Promise<PersistenceResult<{ result: { reset_at: string; discarded_revision_id: string; new_revision_id: string } }>> {
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/hammer/revisions/${encodeURIComponent(revisionId)}/reset`,
      {
        method: "POST",
        json: {
          written_by: { ...HAMMER_RUNTIME_WRITTEN_BY },
          ...(typeof args?.reason === "undefined" ? {} : { reason: args.reason }),
        },
        timeoutMs: 45_000,
      },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Failed to reset Hammer revision.") };
  }

  const payload = await readJsonBody(response);
  if (!response.ok) {
    return { ok: false, status: response.status, error: readErrorMessage(payload, "Failed to reset Hammer revision.") };
  }

  const root = readJsonObject(payload);
  const data = readJsonObject(root?.data);
  const result = readJsonObject(data?.result);
  const resetAt = readString(result?.reset_at);
  const discardedRevisionId = readString(result?.discarded_revision_id);
  const newRevisionId = readString(result?.new_revision_id);
  if (!resetAt || !discardedRevisionId || !newRevisionId) {
    return { ok: false, status: response.status, error: "Hammer revision reset response was invalid." };
  }

  return {
    ok: true,
    status: response.status,
    data: { result: { reset_at: resetAt, discarded_revision_id: discardedRevisionId, new_revision_id: newRevisionId } },
  };
}

export async function sealHammerCanonicalBaseline(
  target: HammerPersistenceTarget,
  canonicalRecordingId: string,
  input: {
    structured_transcript: HammerPersistedStructuredTranscript;
    speaker_map: HammerPersistedSpeakerMap;
    timing_baseline?: unknown;
  },
): Promise<PersistenceResult<{ canonical_recording: HammerCanonicalRecordingRecord }>> {
  let response: Response;
  try {
    response = await tongsFetch(
      `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/hammer/canonical-recording/${encodeURIComponent(canonicalRecordingId)}/seal-baseline`,
      {
        method: "POST",
        json: {
          written_by: { ...HAMMER_RUNTIME_WRITTEN_BY },
          structured_transcript: { data: input.structured_transcript },
          speaker_map: { data: input.speaker_map },
          ...(typeof input.timing_baseline === "undefined"
            ? {}
            : { timing_baseline: { data: input.timing_baseline } }),
        },
        timeoutMs: 60_000,
      },
    );
  } catch (error) {
    return { ok: false, status: 504, error: toErrorMessage(error, "Failed to seal canonical baseline.") };
  }

  const payload = await readJsonBody(response);
  if (!response.ok) {
    const info = readErrorInfo(payload, "Failed to seal canonical baseline.");
    return {
      ok: false,
      status: response.status,
      error: info.message,
      error_code: info.code,
      ...(typeof info.details === "undefined" ? {} : { error_details: info.details }),
    };
  }

  const root = readJsonObject(payload);
  const data = readJsonObject(root?.data);
  const result = readJsonObject(data?.result);
  const canonical = (result?.canonical_recording ?? null) as HammerCanonicalRecordingRecord | null;
  if (!canonical?.id) {
    return { ok: false, status: response.status, error: "Seal canonical baseline response was invalid." };
  }

  return { ok: true, status: response.status, data: { canonical_recording: canonical } };
}
