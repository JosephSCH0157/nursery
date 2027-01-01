import { tongsFetch } from "../lib/tongsFetch";
import type { HammerLaunchContext } from "../../../../packages/contracts/hammer/launch-context.contract";
import type { MediaKind, WorkspaceMediaMapping } from "../../../../packages/contracts/hammer/media-resolver.contract";
import { loadHammerProjectState } from "../persistence/hammerSnapshotRead";

const WORKSPACE_CACHE_KEY = "forge_workspaces_cache_v1";
const HAMMER_ACTIVE_WORKSPACE_KEY = "hammer_workspace_id_v1";
const ACTIVE_WORKSPACE_STORAGE_KEYS = [
  HAMMER_ACTIVE_WORKSPACE_KEY,
  "forge_workspace_id_v1",
  "barstock_workspace_id",
] as const;
const MANIFEST_PATH = "manifest.json";

type JsonRecord = Record<string, unknown>;

type HammerWorkspaceCacheRow = {
  id: string;
  name: string;
};

type HammerWorkspaceEpisodeRow = {
  id: string;
  workspace_id: string;
  label: string;
  created_at: string | null;
  updated_at: string | null;
  archived_at: string | null;
  recorded: boolean;
  selection_unavailable?:boolean;
  latest_kept_take: unknown | null;
  canonical_recording: unknown | null;
  recording_decision_status: "none" | "completed_pending" | "kept" | "discarded";
};

const workspaceProjectsInFlight = new Map<string, Promise<HammerRuntimeProjectCard[]>>();

export type HammerRuntimeReadinessTone = "ready" | "active" | "blocked";

export type HammerRuntimeReadiness = {
  statusLabel: string;
  tone: HammerRuntimeReadinessTone;
  indicators: string[];
};

export type HammerRuntimeProjectCard = {
  workpieceId: string;
  workspaceId: string;
  label: string;
  createdAt: string | null;
  updatedAt: string | null;
  archivedAt: string | null;
  isEditReady: boolean;
  readiness: HammerRuntimeReadiness;
  recording: {
    hasRecording: boolean;
    hasCanonicalRecording: boolean;
    hasKeptTake: boolean;
    hasNewerKeptTake: boolean;
    mediaPath: string | null;
    mediaKind: "recording_video" | "recording_audio" | "unknown";
    mediaDurationMs: number | null;
    keptTakePath: string | null;
    keptTakeKind: "recording_video" | "recording_audio" | "unknown";
    keptTakeDurationMs: number | null;
    thumbnailPath: string | null;
  };
};

export type HammerRuntimeProjectSignals = {
  hasCanonicalRecording: boolean;
  hasKeptTake: boolean;
  hasEditorSession: boolean;
  hasStructuredTranscript: boolean;
  hasVisualPlacements: boolean;
  hasAudioPolish: boolean;
  hasEditPlan: boolean;
};

export type HammerWorkpieceRecordingTruth = {
  hasRecording: boolean;
  hasCanonicalRecording: boolean;
  hasKeptTake: boolean;
  canonicalRecording: {
    id: string;
    status: string;
    mediaId: string;
    mediaPath: string;
    contentType: string | null;
    bytes: number | null;
    durationMs: number | null;
    sealedAt: string | null;
  } | null;
  latestKeptTakePath: string | null;
  latestKeptTake: {
    completionId: string | null;
    eventId: number | null;
    createdAt: string | null;
    filePath: string | null;
    recordingSessionId: string | null;
    anvilCaptureSessionId: string | null;
    contentType: string | null;
    bytes: number | null;
    durationMs: number | null;
    originalName: string | null;
  } | null;
};

export type HammerWorkpieceManifestContext = {
  workspaceId: string | null;
};

export function classifyHammerRuntimeProject(
  signals: HammerRuntimeProjectSignals,
): { isEditReady: boolean; editReadyReasons: string[] } {
  const editReadyReasons: string[] = [];

  if (signals.hasCanonicalRecording) {
    editReadyReasons.push("Canonical recording available");
  }
  if (signals.hasKeptTake) {
    editReadyReasons.push("Kept take available");
  }
  if (signals.hasEditorSession) {
    editReadyReasons.push("Hammer session saved");
  }
  if (signals.hasStructuredTranscript) {
    editReadyReasons.push("Transcript artifact saved");
  }
  if (signals.hasVisualPlacements) {
    editReadyReasons.push("Visual prep saved");
  }
  if (signals.hasAudioPolish) {
    editReadyReasons.push("Audio prep saved");
  }
  if (signals.hasEditPlan) {
    editReadyReasons.push("Edit plan saved");
  }

  return {
    isEditReady: editReadyReasons.length > 0,
    editReadyReasons,
  };
}

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readJsonRecord(value: unknown): JsonRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as JsonRecord;
}

function readFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readBrowserStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return readString(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

function readWorkspaceIdFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  return readString(
    params.get("workspace_id") ?? params.get("workspaceId") ?? params.get("workspace"),
  );
}

export function readHammerRouteWorkspaceId(search: string): string | null {
  return readWorkspaceIdFromSearch(search);
}

export function resolveHammerRouteWorkpieceId(search: string): string | null {
  const params = new URLSearchParams(search);
  return readString(
    params.get("workpiece_id") ?? params.get("workpieceId") ?? params.get("workpiece") ?? params.get("cradle_id"),
  );
}

export function readHammerStoredActiveWorkspaceId(): string | null {
  for (const key of ACTIVE_WORKSPACE_STORAGE_KEYS) {
    const value = readBrowserStorage(key);
    if (value) return value;
  }
  return null;
}

export function persistHammerStoredActiveWorkspaceId(workspaceId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (workspaceId) {
      window.localStorage.setItem(HAMMER_ACTIVE_WORKSPACE_KEY, workspaceId);
      return;
    }
    window.localStorage.removeItem(HAMMER_ACTIVE_WORKSPACE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function resolveHammerRouteWorkspaceId(search: string): string | null {
  return readHammerRouteWorkspaceId(search) ?? readHammerStoredActiveWorkspaceId();
}

export function readHammerWorkspaceCache(): HammerWorkspaceCacheRow[] {
  if (typeof window === "undefined") return [];
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(WORKSPACE_CACHE_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => {
        const row = readJsonRecord(entry);
        const id = readString(row?.id);
        const name = readString(row?.name);
        if (!id || !name) return null;
        return { id, name };
      })
      .filter((row): row is HammerWorkspaceCacheRow => Boolean(row));
  } catch {
    return [];
  }
}

export function buildHammerCanonicalEditorHref(
  baseSearch: string,
  target: { workspaceId: string; workpieceId: string },
): string {
  const params = new URLSearchParams(baseSearch);
  params.set("workspace_id", target.workspaceId);
  params.set("workpiece_id", target.workpieceId);
  for (const key of ["canonical_recording_id", "recording_revision_id", "revision_id"]) params.delete(key);
  params.delete("hammer_stub");
  params.delete("output");
  const nextSearch = params.toString();
  return nextSearch ? `/app/hammer/editor?${nextSearch}` : "/app/hammer/editor";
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

async function listHammerWorkspaceEpisodes(workspaceId: string): Promise<HammerWorkspaceEpisodeRow[]> {
  const response = await tongsFetch(
    `/tongs/workspaces/${encodeURIComponent(workspaceId)}/episodes`,
    {
      method: "GET",
      headers: {
        accept: "application/json",
      },
    },
  );
  const payload = await readJsonBody(response);
  if (!response.ok) {
    const message = readString(readJsonRecord(readJsonRecord(payload)?.error)?.message)
      ?? "Hammer could not load projects for this workspace.";
    throw new Error(message);
  }

  const data = readJsonRecord(readJsonRecord(payload)?.data);
  const episodes = Array.isArray(data?.episodes)
    ? data.episodes as unknown[]
    : [];

  return episodes
    .map((entry): HammerWorkspaceEpisodeRow | null => {
      const row = readJsonRecord(entry);
      const id = readString(row?.id);
      const workspaceIdValue = readString(row?.workspace_id);
      if (!id || !workspaceIdValue) return null;
      return {
        id,
        workspace_id: workspaceIdValue,
        label: readString(row?.label) ?? "Untitled episode",
        created_at: readString(row?.created_at),
        updated_at: readString(row?.updated_at),
        archived_at: readString(row?.archived_at),
        selection_unavailable:row?.selection_unavailable===true,
        recorded: row?.recorded === true,
        latest_kept_take: (row?.latest_kept_take as unknown) ?? null,
        canonical_recording: (row?.canonical_recording as unknown) ?? null,
        recording_decision_status: row?.recording_decision_status === "completed_pending" || row?.recording_decision_status === "kept" || row?.recording_decision_status === "discarded"
          ? row.recording_decision_status
          : "none",
      };
    })
    .filter((row): row is HammerWorkspaceEpisodeRow => Boolean(row));
}

function recordingTruthFromEpisodeRow(episode: HammerWorkspaceEpisodeRow): HammerWorkpieceRecordingTruth {
  return extractHammerWorkpieceRecordingTruth({
    recorded: episode.recorded,
    latest_kept_take: episode.latest_kept_take,
    canonical_recording: episode.canonical_recording,
  });
}

function buildRuntimeReadiness(args: {
  editReadyReasons: string[];
  prepStatus: string | null;
  editInstructionCount: number;
  stateUnavailable: boolean;
  recordingDecisionStatus: HammerWorkspaceEpisodeRow["recording_decision_status"];
}): HammerRuntimeReadiness {
  const indicators = [...args.editReadyReasons];
  if (args.editInstructionCount > 0) {
    indicators.push(`${args.editInstructionCount} staged edit${args.editInstructionCount === 1 ? "" : "s"}`);
  }
  if (indicators.length === 0 && args.recordingDecisionStatus === "completed_pending") indicators.push("Recording saved · Keep decision missing");
  if (indicators.length === 0 && args.recordingDecisionStatus === "discarded") indicators.push("Take discarded in Anvil");
  if (args.stateUnavailable && indicators.length === 0) {
    indicators.push("Hammer state unavailable");
  }

  switch (args.prepStatus) {
    case "prepared":
      return {
        statusLabel: "Ready",
        tone: "ready",
        indicators: indicators.length > 0 ? indicators : ["Hammer state saved"],
      };
    case "preparing":
      return {
        statusLabel: "Preparing",
        tone: "active",
        indicators: indicators.length > 0 ? indicators : ["Transcript prep in progress"],
      };
    case "prep_failed":
      return {
        statusLabel: "Needs attention",
        tone: "blocked",
        indicators: indicators.length > 0 ? indicators : ["Prep failed"],
      };
    default:
      if (indicators.length > 0) {
        return {
          statusLabel: "In progress",
          tone: "active",
          indicators,
        };
      }
      return {
        statusLabel: "Not started",
        tone: "blocked",
        indicators: ["No kept take or Hammer-editable state yet"],
      };
  }
}

export function extractHammerWorkpieceRecordingTruth(
  value: unknown,
): HammerWorkpieceRecordingTruth {
  const truth = readJsonRecord(value);
  const canonicalRow = readJsonRecord(truth?.canonical_recording);
  const canonicalMediaPath = readString(canonicalRow?.media_path);
  const canonicalRecording = canonicalRow && canonicalMediaPath && readString(canonicalRow.id) && readString(canonicalRow.media_id)
    && ["draft","sealed"].includes(String(canonicalRow.status)) && (readFiniteNumber(canonicalRow.media_bytes) ?? 0) > 0
    ? {
      id: readString(canonicalRow.id) ?? "",
      status: readString(canonicalRow.status) ?? "unknown",
      mediaId: readString(canonicalRow.media_id) ?? "",
      mediaPath: canonicalMediaPath,
      contentType: readString(canonicalRow.media_content_type),
      bytes: readFiniteNumber(canonicalRow.media_bytes),
      durationMs: readFiniteNumber(canonicalRow.media_duration_ms),
      sealedAt: readString(canonicalRow.sealed_at),
    }
    : null;
  const latestKeptTake = readJsonRecord(truth?.latest_kept_take);
  const keptTake = latestKeptTake && readString(latestKeptTake.file_path) && (readFiniteNumber(latestKeptTake.bytes) ?? 0) > 0
    && (readString(latestKeptTake.keep_id) || (!latestKeptTake.source_kind && readFiniteNumber(latestKeptTake.event_id)) || (latestKeptTake.source_kind === "hammer_import" && readString(latestKeptTake.source_authority_id)))
    ? {
      completionId: readString(latestKeptTake.completion_id) ?? readString(latestKeptTake.source_authority_id),
      eventId: readFiniteNumber(latestKeptTake.event_id),
      createdAt: readString(latestKeptTake.created_at),
      filePath: readString(latestKeptTake.file_path),
      recordingSessionId: readString(latestKeptTake.recording_session_id),
      anvilCaptureSessionId: readString(latestKeptTake.anvil_capture_session_id),
      contentType: readString(latestKeptTake.content_type),
      bytes: readFiniteNumber(latestKeptTake.bytes),
      durationMs: readFiniteNumber(latestKeptTake.duration_ms),
      originalName: readString(latestKeptTake.original_name),
    }
    : null;
  return {
    hasRecording: Boolean(canonicalRecording) || Boolean(keptTake),
    hasCanonicalRecording: Boolean(canonicalRecording),
    hasKeptTake: Boolean(keptTake),
    canonicalRecording,
    latestKeptTakePath: keptTake?.filePath ?? null,
    latestKeptTake: keptTake,
  };
}

function inferKeptTakeMediaKind(
  receipt: NonNullable<HammerWorkpieceRecordingTruth["latestKeptTake"]>,
): MediaKind {
  const contentType = receipt.contentType?.trim().toLowerCase() ?? "";
  if (contentType.startsWith("audio/")) return "recording_audio";
  if (contentType.startsWith("video/")) return "recording_video";

  const filePath = receipt.filePath?.trim().toLowerCase() ?? "";
  if (/\.(wav|mp3|m4a|aac|flac|ogg|opus)$/i.test(filePath)) {
    return "recording_audio";
  }

  return "recording_video";
}

function inferRecordingKindFromTruth(truth: HammerWorkpieceRecordingTruth): "recording_video" | "recording_audio" | "unknown" {
  if (truth.canonicalRecording) {
    const kind = inferMediaKind(truth.canonicalRecording.contentType, truth.canonicalRecording.mediaPath);
    return kind;
  }
  if (!truth.hasKeptTake || !truth.latestKeptTake) return "unknown";
  const kind = inferKeptTakeMediaKind(truth.latestKeptTake);
  if (kind === "recording_audio") return "recording_audio";
  if (kind === "recording_video") return "recording_video";
  return "unknown";
}

export function describeHammerRecordingDecisionStatus(status: HammerWorkspaceEpisodeRow["recording_decision_status"]): string | null {
  if (status === "completed_pending") return "Recording saved; Keep decision missing";
  if (status === "discarded") return "Take discarded in Anvil";
  return null;
}

export function projectHammerRecordingTruth(
  truth: HammerWorkpieceRecordingTruth,
): HammerRuntimeProjectCard["recording"] {
  const latestAuthorityId = truth.latestKeptTake?.completionId;
  const canonicalMatchesLatest = Boolean(truth.canonicalRecording && latestAuthorityId) && (
    truth.canonicalRecording?.mediaId === `anvil-completion:${latestAuthorityId}`
    || truth.canonicalRecording?.mediaId === `hammer-import:${latestAuthorityId}`
  );
  return {
    hasRecording: truth.hasRecording,
    hasCanonicalRecording: truth.hasCanonicalRecording,
    hasKeptTake: truth.hasKeptTake,
    hasNewerKeptTake: Boolean(truth.canonicalRecording && truth.latestKeptTake) && !canonicalMatchesLatest,
    mediaPath: truth.canonicalRecording?.mediaPath ?? truth.latestKeptTakePath,
    mediaKind: inferRecordingKindFromTruth(truth),
    mediaDurationMs: truth.canonicalRecording ? truth.canonicalRecording.durationMs : truth.latestKeptTake?.durationMs ?? null,
    keptTakePath: truth.latestKeptTakePath,
    keptTakeKind: truth.latestKeptTake
      ? (inferKeptTakeMediaKind(truth.latestKeptTake) as "recording_video" | "recording_audio")
      : "unknown",
    keptTakeDurationMs: truth.latestKeptTake?.durationMs ?? null,
    thumbnailPath: null,
  };
}

function inferMediaKind(contentType: string | null, filePath: string): "recording_video" | "recording_audio" | "unknown" {
  const normalizedType = contentType?.trim().toLowerCase() ?? "";
  if (normalizedType.startsWith("audio/")) return "recording_audio";
  if (normalizedType.startsWith("video/")) return "recording_video";
  if (/\.(wav|mp3|m4a|aac|flac|ogg|opus)$/i.test(filePath)) return "recording_audio";
  if (/\.(webm|mp4|mov|mkv|avi|m4v)$/i.test(filePath)) return "recording_video";
  return "unknown";
}

function buildKeptTakeMediaId(
  workpieceId: string,
  receipt: NonNullable<HammerWorkpieceRecordingTruth["latestKeptTake"]>,
): string {
  if (receipt.recordingSessionId) {
    return `recording-session:${receipt.recordingSessionId}`;
  }
  if (receipt.anvilCaptureSessionId) {
    return `capture-session:${receipt.anvilCaptureSessionId}`;
  }
  if (receipt.eventId != null) {
    return `kept-take:${workpieceId}:${receipt.eventId}`;
  }
  return `kept-take:${workpieceId}`;
}

export function buildHammerLaunchContextFromRecordingTruth(args: {
  workspaceId: string;
  workpieceId: string;
  recordingTruth: HammerWorkpieceRecordingTruth;
  workspaceMapping: WorkspaceMediaMapping | null;
}): HammerLaunchContext | null {
  const canonical = args.recordingTruth.canonicalRecording;
  const keptTake = canonical ? null : args.recordingTruth.latestKeptTake;
  if (!canonical && (!args.recordingTruth.hasKeptTake || !keptTake)) {
    return null;
  }

  const filePath = canonical?.mediaPath.trim() ?? keptTake?.filePath?.trim() ?? "";
  if (!filePath) {
    return null;
  }

  const mediaId = canonical?.mediaId || (keptTake ? buildKeptTakeMediaId(args.workpieceId, keptTake) : "");
  const contentType = canonical?.contentType ?? keptTake?.contentType ?? null;
  const byteSize = canonical?.bytes ?? keptTake?.bytes ?? null;
  const durationMs = canonical?.durationMs ?? keptTake?.durationMs ?? null;
  const hasLocalWorkspaceMapping = Boolean(args.workspaceMapping?.local_root_abs);
  return {
    workspace_id: args.workspaceId,
    workpiece_id: args.workpieceId,
    source_mode: "tongs",
    transcript: {
      kind: "tongs-stub",
      transcript_id: `transcript_seed:${args.workpieceId}`,
      segments: [],
      label: "pending transcript",
    },
    media: {
      kind: "tongs-stub",
      ref: {
        media_id: mediaId,
        kind: inferMediaKind(contentType, filePath) === "recording_audio" ? "recording_audio" : "recording_video",
        source_hint: hasLocalWorkspaceMapping ? "local" : "cloud",
        local_relpath: filePath,
        ...(!hasLocalWorkspaceMapping
          ? { cloud_uri: `tongs://workpieces/${args.workpieceId}/${filePath}` }
          : {}),
        ...(byteSize != null ? { byte_size: byteSize } : {}),
        ...(durationMs != null ? { duration_ms: durationMs } : {}),
      },
      ...(args.workspaceMapping ? { workspace_mapping: { ...args.workspaceMapping } } : {}),
      label: canonical ? `tongs:${mediaId}` : keptTake?.originalName?.trim() || `tongs:${mediaId}`,
    },
    preview_mode: "edit-aware",
  };
}

export function extractHammerWorkpieceManifestContext(
  manifestValue: unknown,
): HammerWorkpieceManifestContext {
  const manifest = readJsonRecord(manifestValue);
  return {
    workspaceId: readString(manifest?.workspace_id),
  };
}

export async function loadHammerWorkpieceManifestContext(
  workpieceId: string,
): Promise<HammerWorkpieceManifestContext> {
  const response = await tongsFetch(
    `/tongs/workpieces/${encodeURIComponent(workpieceId)}/read-file?path=${encodeURIComponent(MANIFEST_PATH)}`,
    {
      method: "GET",
      headers: {
        accept: "application/json",
      },
    },
  );

  if (response.status === 404) {
    return {
      workspaceId: null,
    };
  }

  const payload = await readJsonBody(response);
  if (!response.ok) {
    throw new Error(
      readString(readJsonRecord(readJsonRecord(payload)?.error)?.message)
        ?? "Hammer could not read workpiece manifest state.",
    );
  }

  const manifest = readJsonRecord(readJsonRecord(payload)?.data);
  return extractHammerWorkpieceManifestContext(manifest);
}

export async function loadHammerWorkpieceRecordingTruth(
  workpieceId: string,
): Promise<HammerWorkpieceRecordingTruth> {
  const response = await tongsFetch(
    `/tongs/workpieces/${encodeURIComponent(workpieceId)}/recording-truth`,
    {
      method: "GET",
      headers: {
        accept: "application/json",
      },
    },
  );

  if (response.status === 404) {
    return {
      hasRecording: false,
      hasCanonicalRecording: false,
      hasKeptTake: false,
      canonicalRecording: null,
      latestKeptTakePath: null,
      latestKeptTake: null,
    };
  }

  const payload = await readJsonBody(response);
  if (!response.ok) {
    throw new Error(
      readString(readJsonRecord(readJsonRecord(payload)?.error)?.message)
        ?? "Hammer could not read recording truth.",
    );
  }

  const truth = readJsonRecord(readJsonRecord(payload)?.data)?.truth;
  return extractHammerWorkpieceRecordingTruth(truth);
}

export async function loadHammerWorkspaceProjects(
  workspaceId: string,
): Promise<HammerRuntimeProjectCard[]> {
  const existing = workspaceProjectsInFlight.get(workspaceId);
  if (existing) {
    return existing;
  }

  const loadPromise = (async (): Promise<HammerRuntimeProjectCard[]> => {
    const episodes = await listHammerWorkspaceEpisodes(workspaceId);
    const detailResults = await Promise.allSettled(
      episodes.map(async (episode) => {
        const recordingTruth = recordingTruthFromEpisodeRow(episode);

        const persistenceResult = recordingTruth.hasRecording
          ? await Promise.allSettled([
              loadHammerProjectState({
                workspaceId,
                workpieceId: episode.id,
              }),
            ])
          : [{ status: "fulfilled" as const, value: null }];

        return {
          persistenceResult: persistenceResult[0]?.status === "fulfilled" ? persistenceResult[0].value : null,
          recordingTruth,
          recordingTruthUnavailable: false,
        };
      }),
    );

    return episodes.map((episode, index) => {
      const detailResult = detailResults[index];
      const persistenceResult = detailResult?.status === "fulfilled"
        ? detailResult.value.persistenceResult
        : null;
      const recordingTruth = detailResult?.status === "fulfilled"
        ? detailResult.value.recordingTruth
        : {
          hasRecording: false,
          hasCanonicalRecording: false,
          hasKeptTake: false,
          canonicalRecording: null,
          latestKeptTakePath: null,
          latestKeptTake: null,
        };
      const snapshotState = persistenceResult?.ok ? persistenceResult.data : null;
      const prepStatus = snapshotState?.prep_status ?? null;
      const hasEditorSession = Boolean(snapshotState?.editor_session_path);
      const hasStructuredTranscript = Boolean(snapshotState?.transcript_artifact_path);
      const hasVisualPlacements = Boolean(snapshotState?.visual_placement_artifact_path);
      const hasAudioPolish = Boolean(snapshotState?.audio_polish_artifact_path);
      const hasEditPlan = false;
      const editReadiness = classifyHammerRuntimeProject({
        hasCanonicalRecording: recordingTruth.hasCanonicalRecording,
        hasKeptTake: recordingTruth.hasKeptTake,
        hasEditorSession,
        hasStructuredTranscript,
        hasVisualPlacements,
        hasAudioPolish,
        hasEditPlan,
      });
      const editInstructionCount = 0;
      const stateUnavailable = detailResult?.status === "rejected"
        || (detailResult?.status === "fulfilled" && (!persistenceResult?.ok || detailResult.value.recordingTruthUnavailable));

      return {
        workpieceId: episode.id,
        workspaceId: episode.workspace_id,
        label: episode.label,
        createdAt: episode.created_at,
        updatedAt: episode.updated_at,
        archivedAt: episode.archived_at,
        isEditReady: !episode.selection_unavailable && editReadiness.isEditReady && recordingTruth.hasRecording,
        readiness: episode.selection_unavailable ? {statusLabel:"Check source",tone:"blocked" as const,indicators:["Select a verified recording before editing"]} : buildRuntimeReadiness({
          editReadyReasons: editReadiness.editReadyReasons,
          prepStatus,
          editInstructionCount,
          stateUnavailable,
          recordingDecisionStatus: episode.recording_decision_status,
        }),
        recording: projectHammerRecordingTruth(recordingTruth),
      };
    });
  })();

  workspaceProjectsInFlight.set(workspaceId, loadPromise);
  try {
    return await loadPromise;
  } finally {
    if (workspaceProjectsInFlight.get(workspaceId) === loadPromise) {
      workspaceProjectsInFlight.delete(workspaceId);
    }
  }
}

export async function loadHammerWorkspaceWorkpieceLabel(
  workspaceId: string,
  workpieceId: string,
): Promise<string | null> {
  const episodes = await listHammerWorkspaceEpisodes(workspaceId);
  const match = episodes.find((episode) => episode.id === workpieceId);
  return match?.label ?? null;
}
