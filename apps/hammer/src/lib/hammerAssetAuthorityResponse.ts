import { normalizeCanonicalAssetAuthority } from "@forge/tongs/canonical-asset-authority";

// The Tongs HTTP route returns the service model. Only the RPC uses snake case.
export function readHammerAssetAuthorityResponse(value: unknown, expected: {
  canonicalAssetId: string;
  workspaceId: string;
  workpieceId: string;
  expectedPath?: string | null;
  expectedContentHash?: string | null;
  requiredAssetKind?: string | null;
}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.canonicalAssetId !== expected.canonicalAssetId || "canonical_asset_id" in row) return null;
  const scope = row.scope as Record<string, unknown> | undefined;
  const authority = normalizeCanonicalAssetAuthority({
    canonical_asset_id: row.canonicalAssetId, state: row.state, code: row.code,
    workspace_id: row.workspaceId, asset_kind: row.assetKind, content_hash: row.contentHash,
    scope: { kind: scope?.kind, workpiece_id: scope?.workpieceId, workspace_reuse_policy: scope?.workspaceReusePolicy },
    storage_bucket: row.storageBucket, storage_object_key: row.storageObjectKey,
    path: row.path, mime_type: row.mimeType, bytes: row.bytes, duration_ms: row.durationMs,
    intrinsic_width: row.intrinsicWidth, intrinsic_height: row.intrinsicHeight,
    asset_status: row.assetStatus, provenance_classification: row.provenanceClassification,
    provenance: row.provenance, ready_at: row.readyAt,
  });
  if (authority?.state === "ready" && (
    row.code !== null || authority.workspaceId !== expected.workspaceId || !authority.scope
    || (authority.scope.kind === "workpiece" && authority.scope.workpieceId !== expected.workpieceId)
    || (authority.scope.kind === "workspace" && authority.scope.workspaceReusePolicy !== "allowed")
    || (expected.expectedPath && authority.path !== expected.expectedPath)
    || (expected.expectedContentHash && authority.contentHash !== expected.expectedContentHash)
    || (expected.requiredAssetKind && authority.assetKind !== expected.requiredAssetKind)
  )) return null;
  return authority;
}
