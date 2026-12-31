import { normalizeHammerOrchestrationState } from "../../../../packages/tongs/src/hammer-orchestration-contract";
import { tongsFetch } from "../lib/tongsFetch";
import type { HammerPersistenceTarget, HammerPersistedStateRecord } from "./hammerPersistenceContract";

// Shared read boundary. Keep editor hydration, visual and save dependencies
// out of this module: even a library with recorded episodes needs only state.
export type PersistenceResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string };

const HAMMER_PERSISTENCE_LOAD_TIMEOUT_MS = 30_000;

export function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function readJsonObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function readJsonBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { raw: text };
  }
}

export function readErrorMessage(payload: unknown, fallback: string): string {
  const row = readJsonObject(payload);
  const error = readJsonObject(row?.error);
  const message = readString(error?.message)
    ?? readString(row?.message)
    ?? readString((row?.raw));
  return message ?? fallback;
}

export function toRequestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return fallback;
}

export function normalizeStateRecord(value: unknown): HammerPersistedStateRecord | null {
  const row = readJsonObject(value);
  if (!row) return null;
  const workspaceId = readString(row.workspace_id);
  const workpieceId = readString(row.workpiece_id);
  const lastOpenedAt = readString(row.last_opened_at);
  const updatedAt = readString(row.updated_at);
  const updatedBy = readString(row.updated_by);
  if (!workspaceId || !workpieceId || !lastOpenedAt || !updatedAt || !updatedBy) {
    return null;
  }
  const orchestration = normalizeHammerOrchestrationState(row);

  return {
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    active_session_id: readString(row.active_session_id),
    current_pass: orchestration.current_pass,
    pass_order_version: orchestration.pass_order_version,
    pass_status: orchestration.pass_status,
    editor_session_path: readString(row.editor_session_path),
    transcript_artifact_path: readString(row.transcript_artifact_path),
    transcript_versions_artifact_path: readString(row.transcript_versions_artifact_path),
    speaker_map_artifact_path: readString(row.speaker_map_artifact_path),
    visual_placement_artifact_path: readString(row.visual_placement_artifact_path),
    visual_timeline_artifact_path: readString(row.visual_timeline_artifact_path),
    audio_polish_artifact_path: readString(row.audio_polish_artifact_path),
    edit_plan_artifact_path: readString(row.edit_plan_artifact_path),
    editorial_authority_artifact_path: readString(row.editorial_authority_artifact_path),
    edit_plan_signature: orchestration.edit_plan_signature,
    prep_status: orchestration.prep_status,
    alignment_status: orchestration.alignment_status,
    macro_recipe_ref: orchestration.macro_recipe_ref,
    last_macro_run_ref: orchestration.last_macro_run_ref,
    last_opened_at: lastOpenedAt,
    updated_at: updatedAt,
    updated_by: updatedBy,
  };
}

export function readSnapshotRecord(payload: unknown): Record<string, unknown> | null {
  const root = readJsonObject(payload);
  const data = readJsonObject(root?.data);
  return readJsonObject(data?.snapshot);
}

export function buildStateUrl(target: HammerPersistenceTarget): string {
  return `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/hammer/state`;
}

export async function loadHammerSnapshotRecord(
  target: HammerPersistenceTarget,
): Promise<PersistenceResult<Record<string, unknown>>> {
  let response: Response;
  try {
    response = await tongsFetch(buildStateUrl(target), {
      method: "GET",
      timeoutMs: HAMMER_PERSISTENCE_LOAD_TIMEOUT_MS,
    });
  } catch (error) {
    return {
      ok: false,
      status: 504,
      error: toRequestErrorMessage(error, "Hammer persistence load timed out."),
    };
  }
  const payload = await readJsonBody(response);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: readErrorMessage(payload, "Failed to load Hammer persistence."),
    };
  }

  const snapshot = readSnapshotRecord(payload);
  if (!snapshot) {
    return {
      ok: false,
      status: response.status,
      error: "Hammer persistence response was invalid.",
    };
  }

  return {
    ok: true,
    status: response.status,
    data: snapshot,
  };
}

export async function loadHammerProjectState(
  target: HammerPersistenceTarget,
): Promise<PersistenceResult<HammerPersistedStateRecord | null>> {
  const result = await loadHammerSnapshotRecord(target);
  if (!result.ok) return result;
  const state = normalizeStateRecord(result.data.state);
  if (state && (state.workspace_id !== target.workspaceId || state.workpiece_id !== target.workpieceId)) {
    return { ok: false, status: result.status, error: "Hammer project state does not match the requested workpiece." };
  }
  return { ...result, data: state };
}
