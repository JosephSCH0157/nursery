import type { CanonicalAssetAuthority } from "@forge/tongs/canonical-asset-authority";
import type { HammerVisualClip } from "./hammerVisualTypes";

export type OriginalVideoWindow = Readonly<{ assetId: string; seconds: number; authority: CanonicalAssetAuthority }>;

// Historical clips keep their exact saved span until the creator explicitly
// restores a duration checked against the selected registered video.
export function acceptsVideoWindow(clip: HammerVisualClip, start: number, end: number, restore?: OriginalVideoWindow) {
  const expected = restore?.seconds ?? (clip.end_sec - clip.start_sec);
  if (clip.locked || start < 0 || expected < 0.25 - 1e-7 || !Number.isFinite(start + end + expected)
    || Math.abs(end - start - expected) > 1e-7) return false;
  if (!restore) return true;
  const { authority } = restore;
  return start === clip.start_sec && restore.assetId === clip.asset_id
    && authority.state === "ready" && authority.canonicalAssetId === (clip.canonical_asset_id ?? clip.asset_id)
    && (!authority.durationMs || authority.durationMs === Math.round(expected * 1000));
}
