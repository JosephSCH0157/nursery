import type { CanonicalAssetAuthority } from "@forge/tongs/canonical-asset-authority";
import type { HammerVisualClip } from "./hammerVisualTypes";

export type OriginalVideoWindow = Readonly<{ assetId: string; seconds: number; extension?: "hold" | "loop"; trimEndMs?: number; authority: CanonicalAssetAuthority }>;

// Historical clips keep their exact saved span until the creator explicitly
// restores a duration checked against the selected registered video.
export function acceptsVideoWindow(clip: HammerVisualClip, start: number, end: number, restore?: OriginalVideoWindow) {
  const extension = restore?.extension;
  if (extension && (!restore || !["hold","loop"].includes(extension) || clip.system_type
    || restore.trimEndMs != null || !restore.authority.durationMs || end-start <= restore.seconds)) return false;
  const expected = extension ? end-start : restore?.trimEndMs === undefined ? restore?.seconds ?? (clip.end_sec - clip.start_sec) : restore.trimEndMs / 1000;
  if (restore && (!Number.isFinite(restore.seconds) || restore.seconds <= 0 || (!extension && expected > restore.seconds)
    || (restore.trimEndMs !== undefined && !Number.isSafeInteger(restore.trimEndMs)))) return false;
  if (clip.locked || start < 0 || expected <= 0 || !Number.isFinite(start + end + expected)
    || Math.abs(end - start - expected) > 1e-7) return false;
  if (!restore) return true;
  const { authority } = restore;
  return start === clip.start_sec && restore.assetId === clip.asset_id
    && authority.state === "ready" && authority.canonicalAssetId === (clip.canonical_asset_id ?? clip.asset_id)
    && (!authority.durationMs || authority.durationMs === Math.round(restore.seconds * 1000));
}
