import type { tongsFetch } from "../../../hammer/src/lib/tongsFetch";
import { hashLocalMedia } from "../../../hammer/src/media/hashLocalMedia";

export type MasterRef = {
  workspace: string;
  workpiece: string;
  kind: "audio" | "video";
  asset: string;
  hash: string;
};

export function finalMaster(workspace: string, workpiece: string, kind: MasterRef["kind"], value: unknown): MasterRef | null {
  const row = value as Record<string, unknown> | null;
  const asset = row?.canonical_asset_id;
  const hash = row?.canonical_content_hash;
  if (!workspace || !workpiece || row?.kind !== "final_master" || typeof asset !== "string"
      || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(asset)
      || typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return null;
  return {workspace, workpiece, kind, asset, hash};
}

export async function verifiedMaster(ref: MasterRef, request: typeof tongsFetch, read = fetch) {
  const {workspace, workpiece, kind, asset, hash} = ref;
  const required = `hammer_${kind}_master`;
  const resolved = await request(`/tongs/workspaces/${encodeURIComponent(workspace)}/assets/${asset}/resolve-authority`, {
    method: "POST", timeoutMs: 45000,
    json: {expected_workpiece_id: workpiece, required_asset_kind: required, expected_content_hash: hash},
  });
  if (!resolved.ok) throw new Error("Master unavailable");
  const a = (await resolved.json())?.data?.authority;
  if (a?.state !== "ready" || a.assetKind !== required || a.canonicalAssetId !== asset
      || a.workspaceId !== workspace || a.scope?.kind !== "workpiece" || a.scope.workpieceId !== workpiece
      || a.contentHash !== hash || !a.path || !Number.isSafeInteger(a.bytes) || a.bytes <= 0
      || a.storageBucket !== "forge-workpieces" || a.storageObjectKey !== `workpieces/${workpiece}/${a.path}`) {
    throw new Error("Master identity mismatch");
  }
  const signed = await request(`/tongs/workpieces/${encodeURIComponent(workpiece)}/media-url?path=${encodeURIComponent(a.path)}`, {method:"GET"});
  if (!signed.ok) throw new Error("Download denied");
  const url = (await signed.json())?.data?.url;
  if (typeof url !== "string" || new URL(url).protocol !== "https:") throw new Error("Invalid media URL");
  // The signed URL is short lived. Never forward the user's Tongs token.
  const response = await read(url, {credentials:"omit", redirect:"error", cache:"no-store", referrerPolicy:"no-referrer"});
  if (!response.ok) throw new Error("Download failed");
  const file = await response.blob();
  if (file.size !== a.bytes) throw new Error("Incomplete download");
  if (await hashLocalMedia(file) !== hash) throw new Error("Hash mismatch");
  const header = new Uint8Array(await file.slice(0,12).arrayBuffer());
  const marker = (offset: number) => String.fromCharCode(...header.subarray(offset,offset+4));
  if (kind === "audio" ? marker(0) !== "RIFF" || marker(8) !== "WAVE" : marker(4) !== "ftyp") throw new Error("Unexpected master format");
  return file.slice(0,file.size,kind === "audio" ? "audio/wav" : "video/mp4");
}

export function episodeNotes(title: string, description: string, tags: string[]) {
  if (!title.trim() || !description.trim() || description === "Canonical release metadata is incomplete."
      || /^Release [0-9a-f]{8}$/i.test(title)) return null;
  return [title.trim(), description.trim(), tags.length ? "Tags: " + tags.join(", ") : ""].filter(Boolean).join("\n\n");
}
