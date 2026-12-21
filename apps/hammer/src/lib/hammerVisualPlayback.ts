import { normalizeCanonicalAssetAuthority } from "@forge/tongs/canonical-asset-authority";
import type { HammerVisualAsset, HammerVisualClip } from "../visuals/model/hammerVisualTypes";
import { tongsFetch } from "./tongsFetch";

type Target = { workspaceId: string; workpieceId: string };
type Reader = { rpc(name: "resolve_canonical_asset_authority", args: Record<string, string>): PromiseLike<{ data: unknown; error: unknown }> };
export type PreviewMedia = { url: string; kind: "image" | "broll"; duration: number; previewOnly: boolean };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function visualPlaybackId(clip: HammerVisualClip, asset: HammerVisualAsset) {
  if (clip.asset_id !== asset.asset_id || !asset.path || asset.authority_state === "conflicting_evidence"
    || clip.canonical_asset_state === "conflicting_evidence") return null;
  const id = asset.canonical_asset_id ?? asset.asset_ref;
  if (!uuid.test(id) || (clip.canonical_asset_id && clip.canonical_asset_id !== id)
    || (uuid.test(asset.asset_ref) && asset.asset_ref !== id)) return null;
  return id;
}

// Read the same scoped Tongs RPC without invoking the editor's metadata repair.
// The result is ephemeral. Never promote a preview proof into a saved asset or release.
type PreviewReference = Pick<HammerVisualAsset, "canonical_asset_id" | "asset_ref" | "path" | "storage_key"
  | "authority_state" | "authority_workspace_id" | "authority_workpiece_id" | "authority_content_hash">;

export async function loadVisualPlayback(target: Target, asset: PreviewReference, id: string,
  reader = (window as Window & { __forge_supabase_tongs_client__?: Reader }).__forge_supabase_tongs_client__,
  fetcher = tongsFetch): Promise<PreviewMedia> {
  const { proof, path } = await scopedProof(target, asset, id, reader);
  if (!proof.mimeType) throw Error("Missing media type");
  if (path.split("/").some(part => !part || part === "." || part === "..")
    || (asset.storage_key && asset.storage_key !== proof.storageObjectKey && asset.storage_key !== path)) throw Error("Asset object mismatch");
  const image = proof.mimeType.startsWith("image/");
  const missingSize = !asset.canonical_asset_id && image && proof.assetKind === "image_map_candidate_image"
    && proof.state === "invalid" && proof.code === "canonical_asset_intrinsic_metadata_missing";
  if (!missingSize && proof.state !== "ready") throw Error("Asset not ready");
  const response = await fetcher(`/tongs/workpieces/${target.workpieceId}/read-file?encoding=binary&path=${encodeURIComponent(path)}`,
    { method: "GET", timeoutMs: 45_000 });
  if (!response.ok) throw Error("Media unavailable");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== proof.bytes) throw Error("Media size mismatch");
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    byte => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== proof.contentHash) throw Error("Media hash mismatch");
  const url = URL.createObjectURL(new Blob([bytes], { type: proof.mimeType }));
  try {
    if (image) {
      const still = new Image();
      still.src = url;
      await still.decode();
      if (!still.naturalWidth || !still.naturalHeight) throw Error("Image dimensions unavailable");
    }
    return { url, kind: image ? "image" : "broll", duration: (proof.durationMs ?? 0) / 1000,
      previewOnly: missingSize || asset.authority_state !== "canonical_proven" };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

// The library lists logical names. Some registered videos have extensionless
// object keys. Use the same evidence and byte checks as the timeline.
export async function loadRegisteredDeskVisual(target: Target, path: string, assets: readonly HammerVisualAsset[]) {
  const matches = assets.filter(asset => asset.path === path);
  const saved = matches[0];
  if (saved) {
    const id = saved.canonical_asset_id ?? saved.asset_ref;
    if (matches.some(a => (a.canonical_asset_id ?? a.asset_ref) !== id
      || a.authority_state === "conflicting_evidence" || (uuid.test(a.asset_ref) && a.asset_ref !== id))) {
      throw Error("Conflicting visual registration");
    }
    return (await loadVisualPlayback(target, saved, id)).url;
  }
  const id = await registeredAssetId(target, path);
  return (await loadVisualPlayback(target, { path, canonical_asset_id: id, asset_ref: id, storage_key: null }, id)).url;
}

async function registeredAssetId(target: Target, path: string) {
  const reader = (window as Window & { __forge_supabase_tongs_client__?: {
    from(table: "assets"): { select(columns: "id"): AssetQuery };
  } }).__forge_supabase_tongs_client__;
  if (!reader) throw Error("Visual registry unavailable");
  const { data, error } = await reader.from("assets").select("id").eq("workspace_id", target.workspaceId)
    .eq("workpiece_id", target.workpieceId).eq("path", path).maybeSingle();
  if (error || !data || !uuid.test(data.id)) throw Error("Visual registration unavailable");
  return data.id;
}

async function scopedProof(target: Target, asset: PreviewReference, id: string, reader?: Reader) {
  if (!reader || !asset.path || !uuid.test(id) || id !== (asset.canonical_asset_id ?? asset.asset_ref)
    || asset.authority_state === "conflicting_evidence"
    || (asset.authority_workspace_id && asset.authority_workspace_id !== target.workspaceId)
    || (asset.authority_workpiece_id && asset.authority_workpiece_id !== target.workpieceId)) throw Error("Asset scope unavailable");
  const { data, error } = await reader.rpc("resolve_canonical_asset_authority", {
    p_workspace_id: target.workspaceId, p_expected_workpiece_id: target.workpieceId,
    p_canonical_asset_id: id, p_expected_path: asset.path,
    ...(asset.authority_content_hash ? { p_expected_content_hash: asset.authority_content_hash } : {}),
  });
  const proof = normalizeCanonicalAssetAuthority(data);
  const prefix = `workpieces/${target.workpieceId}/`;
  if (error || !proof || proof.canonicalAssetId !== id || proof.workspaceId !== target.workspaceId
    || proof.scope?.kind !== "workpiece" || proof.scope.workpieceId !== target.workpieceId
    || proof.provenanceClassification === "conflicting_evidence" || proof.provenanceClassification === "legacy_unresolved"
    || proof.path !== asset.path || proof.storageBucket !== "forge-workpieces"
    || !proof.storageObjectKey?.startsWith(prefix) || proof.assetStatus !== "ready" || !proof.readyAt
    || !proof.contentHash || (asset.authority_content_hash && asset.authority_content_hash !== proof.contentHash)
    || !proof.bytes || !proof.mimeType || !/^(image|video)\//.test(proof.mimeType)) throw Error("Asset registration mismatch");
  const path = proof.storageObjectKey.slice(prefix.length);
  return { proof, path };
}

export async function readPackageRegistration(target: Target, path: string, assetId?: string | null, hash?: string | null) {
  const id = assetId || await registeredAssetId(target, path);
  const reader = (window as Window & { __forge_supabase_tongs_client__?: Reader }).__forge_supabase_tongs_client__;
  const { proof } = await scopedProof(target, { path, canonical_asset_id: id, asset_ref: id, storage_key: null,
    authority_content_hash: hash }, id, reader);
  if (proof.state !== "ready") throw Error("Package registration unavailable");
  return proof;
}

interface AssetQuery {
  eq(column: string, value: string): AssetQuery;
  maybeSingle(): PromiseLike<{ data: { id: string } | null; error: unknown }>;
}
