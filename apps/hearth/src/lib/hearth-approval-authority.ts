import type { Revision } from "../domain/revision";
import type { MediaContentHash, ScriptDerivativeBasis } from "@forge/tongs/canonical-asset-authority";
import { tongsFetch } from "./tongs-fetch";
import { canonicalHearthApprovalText } from "./hearth-script-approval";

export type ScriptApprovalState = Readonly<{
  hasApprovedScript: boolean;
  approvedScriptVersion: number | null;
  approvedAt: number | null;
  // Verified current Tongs approval content, held in memory. A milestone's
  // timestamp is history, not evidence that the current draft changed.
  approvedScriptText?: string;
  approvedScriptHash?: string;
  approvedSourceFileRevision?: number;
}>;

export const NO_CANONICAL_SCRIPT_APPROVAL: ScriptApprovalState = Object.freeze({
  hasApprovedScript: false,
  approvedScriptVersion: null,
  approvedAt: null,
});

export type CanonicalApprovedScript = Readonly<{
  approvalId: string;
  approvalRevision: number;
  contentHash: string;
  text: string;
}>;

export async function readTongsCanonicalApprovedScript(workpieceId: string): Promise<CanonicalApprovedScript | null> {
  const response = await tongsFetch(`/tongs/workpieces/${encodeURIComponent(workpieceId)}/script-approval`, { method: "GET" });
  if (!response.ok) return null;
  const body = await response.json().catch(() => null) as {
    data?: { current_approval?: { id?: unknown; approval_revision?: unknown; script_content_hash?: unknown; script_text?: unknown } };
  } | null;
  const approval = body?.data?.current_approval;
  const approvalId = typeof approval?.id === "string" ? approval.id.trim() : "";
  const approvalRevision = Number(approval?.approval_revision ?? 0);
  const contentHash = typeof approval?.script_content_hash === "string" ? approval.script_content_hash.trim() : "";
  const text = typeof approval?.script_text === "string" ? approval.script_text : "";
  if (!approvalId || !Number.isInteger(approvalRevision) || approvalRevision < 1 || !contentHash || !text.trim()) return null;
  return { approvalId, approvalRevision, contentHash, text };
}

export async function readTongsProductionScriptDerivativeBasis(
  workspaceId: string,
  workpieceId: string,
): Promise<ScriptDerivativeBasis | null> {
  const response = await tongsFetch(`/tongs/workpieces/${encodeURIComponent(workpieceId)}/production-script`, { method: "GET" });
  if (!response.ok) return null;
  const body = await response.json().catch(() => null) as { data?: Record<string, unknown> } | null;
  const data = body?.data;
  const responseWorkspaceId = typeof data?.workspace_id === "string" ? data.workspace_id.trim() : "";
  const responseWorkpieceId = typeof data?.workpiece_id === "string" ? data.workpiece_id.trim() : "";
  const scriptApprovalId = typeof data?.script_approval_id === "string" ? data.script_approval_id.trim() : "";
  const scriptApprovalRevision = Number(data?.script_approval_revision ?? 0);
  const scriptContentHash = typeof data?.script_content_hash === "string" ? data.script_content_hash.trim().toLowerCase() : "";
  if (responseWorkspaceId !== workspaceId || responseWorkpieceId !== workpieceId || !scriptApprovalId
    || !Number.isInteger(scriptApprovalRevision) || scriptApprovalRevision < 1 || !/^[a-f0-9]{64}$/.test(scriptContentHash)) return null;
  return { workspaceId, workpieceId, scriptApprovalId, scriptApprovalRevision, scriptContentHash: scriptContentHash as MediaContentHash };
}

export async function readTongsCanonicalScriptApproval(workpieceId: string): Promise<ScriptApprovalState> {
  const response = await tongsFetch(`/tongs/workpieces/${encodeURIComponent(workpieceId)}/script-approval`, { method: "GET" });
  if (!response.ok) return NO_CANONICAL_SCRIPT_APPROVAL;
  const body = await response.json().catch(() => null) as {
    ok?: unknown;
    data?: { current_approval?: {
      approval_revision?: unknown; created_at?: unknown; script_text?: unknown;
      script_content_hash?: unknown; source_file_revision?: unknown;
    } };
  } | null;
  const approval = body?.ok === true ? body.data?.current_approval : null;
  const version = Number(approval?.approval_revision ?? 0);
  const hash = approval?.script_content_hash;
  const sourceRevision = Number(approval?.source_file_revision ?? 0);
  if (!Number.isSafeInteger(version) || version < 1 || typeof approval?.script_text !== "string" || !approval.script_text.trim()
    || typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash) || !Number.isSafeInteger(sourceRevision) || sourceRevision < 1) {
    return NO_CANONICAL_SCRIPT_APPROVAL;
  }
  const approvedAt = Date.parse(String(approval.created_at ?? ""));
  return {
    hasApprovedScript: true, approvedScriptVersion: version,
    approvedAt: Number.isFinite(approvedAt) ? approvedAt : null,
    approvedScriptText: approval.script_text, approvedScriptHash: hash,
    approvedSourceFileRevision: sourceRevision,
  };
}

export function hasHearthDraftChangedSinceApproval(
  approval: ScriptApprovalState,
  body: string | null,
  ready: { scriptHash: string; scriptRevision: number } | null = null,
): boolean {
  if (body === null || !approval.hasApprovedScript) return Boolean(ready);
  if (typeof approval.approvedScriptText !== "string") return true;
  if (ready && (ready.scriptHash !== approval.approvedScriptHash || ready.scriptRevision !== approval.approvedSourceFileRevision)) return true;
  return canonicalHearthApprovalText(body) !== canonicalHearthApprovalText(approval.approvedScriptText);
}

export function parseApprovedVersionFromNote(note: string | undefined): number | null {
  if (!note) return null;
  const normalized = note.trim();
  if (!normalized) return null;
  const tagged = normalized.match(/script_version_approved:v(\d+)/i);
  if (tagged) {
    const parsed = Number.parseInt(tagged[1] ?? "", 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  const plain = normalized.match(/script\s+version\s+(\d+)\s+approved/i);
  if (plain) {
    const parsed = Number.parseInt(plain[1] ?? "", 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export function nextApprovedScriptVersion(revisions: readonly Revision[]): number {
  const maxVersion = revisions.reduce((max, revision) => {
    if (revision.kind !== "milestone") return max;
    const parsed = parseApprovedVersionFromNote(revision.note);
    return parsed && parsed > max ? parsed : max;
  }, 0);
  return maxVersion + 1;
}

export function resolveCanonicalScriptApproval(
  revisions: readonly Revision[],
  draftId: string | null | undefined,
): ScriptApprovalState {
  const normalizedDraftId = draftId?.trim() ?? "";
  if (!normalizedDraftId) return NO_CANONICAL_SCRIPT_APPROVAL;

  let latest: { version: number; approvedAt: number } | null = null;
  for (const revision of revisions) {
    if (revision.draftId !== normalizedDraftId || revision.kind !== "milestone") continue;
    const version = parseApprovedVersionFromNote(revision.note);
    if (!version) continue;
    if (!latest || version > latest.version || (version === latest.version && revision.createdAt > latest.approvedAt)) {
      latest = { version, approvedAt: revision.createdAt };
    }
  }
  return latest
    ? {
        hasApprovedScript: true,
        approvedScriptVersion: latest.version,
        approvedAt: latest.approvedAt,
      }
    : NO_CANONICAL_SCRIPT_APPROVAL;
}

export function isScriptApprovalStateEqual(
  left: ScriptApprovalState,
  right: ScriptApprovalState,
): boolean {
  return left.hasApprovedScript === right.hasApprovedScript
    && left.approvedScriptVersion === right.approvedScriptVersion
    && left.approvedAt === right.approvedAt
    && left.approvedScriptText === right.approvedScriptText
    && left.approvedScriptHash === right.approvedScriptHash
    && left.approvedSourceFileRevision === right.approvedSourceFileRevision;
}
