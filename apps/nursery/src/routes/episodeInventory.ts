import { tongsApiRequest } from "../lib/tongs-api";
export type Episode = {
  workspace_id: string;
  id: string;
  label: string | null;
  updated_at: string;
  created_at?: string;
  archived_at?: string | null;
  selection_unavailable?: boolean;
  recording_decision_status?: string;
  canonical_recording?: unknown;
  latest_kept_take?: unknown;
};
export function selectedSource(row: Episode) {
  if (row.selection_unavailable) return false;
  const media = row.canonical_recording as Record<string, unknown> | null;
  return Boolean(
    media?.id &&
    media.media_path &&
    media.media_id &&
    (media.status === "sealed" || media.status === "draft") &&
    Number(media.media_bytes) > 0,
  );
}
export function savedSource(row: Episode) {
  const take = row.latest_kept_take as Record<string, unknown> | null;
  return Boolean(
    take?.file_path &&
    Number(take.bytes) > 0 &&
    (take.keep_id || (take.source_kind === "hammer_import" && take.source_authority_id)),
  );
}
type Inventory = {
  editing?: number;
  shared?: {group:number;bytes:number}[];
  categoryBytes?: Record<"scripts"|"recordings"|"editing"|"assets"|"renders"|"exports"|"other",number>;
  bytes: number | null;
  reusableBytes: number;
  recordings: number;
  assets: number;
  scripts: number;
  exports: number;
  renders: number;
  other: number;
};
export type LibraryRow = {
  id: string;
  workspace_id: string;
  label: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  selection_unavailable?:boolean;
  archive_reason?: string | null;
  inventory?: Inventory;
  canonical_recording?: unknown;
  latest_kept_take?: unknown;
  recording_decision_status?: string;
};
export async function loadLibrary(workspace: string) {
  const result = await tongsApiRequest<{ episodes: LibraryRow[] }>(
    "/tongs/workspaces/" + encodeURIComponent(workspace) + "/episodes?include_archived=1",
    { method: "GET" },
  );
  if (
    !Array.isArray(result.episodes) ||
    result.episodes.some((row) => row.workspace_id !== workspace || !row.id) ||
    new Set(result.episodes.map((row) => row.id)).size !== result.episodes.length
  )
    throw Error("Check library access");
  return result.episodes.filter((row) => !row.archive_reason?.startsWith("deleted:"));
}

/** Alias numbers are meaningful only inside one authorized inventory response. */
export function combinedUsage(rows:LibraryRow[]) {
  const groups = new Set<number>();
  let bytes=0, unknown=0;
  for (const row of rows) {
    const item=row.inventory;
    if (item?.bytes == null || !Number.isSafeInteger(item.bytes) || item.bytes<0) {
      unknown++;
      continue;
    }
    bytes+=item.bytes;
    for(const shared of item.shared??[]) {
      if(groups.has(shared.group)) bytes-=shared.bytes;
      groups.add(shared.group);
    }
  }
  return Number.isSafeInteger(bytes) && bytes>=0 ? {bytes,unknown} : {bytes:0,unknown:rows.length};
}
