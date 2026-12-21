import type { CanonicalAssetAuthority } from "@forge/tongs/canonical-asset-authority";
import { measureRegisteredPackageMedia } from "./hammerPackagingTiming";
import { HAMMER_VISUAL_DEFAULT_MIN_DURATION_SEC } from "../visuals/model/hammerVisualTypes";

export async function verifiedVideoSeconds(authority: CanonicalAssetAuthority, workpieceId: string, path: string) {
  if (authority.state !== "ready" || !authority.canonicalAssetId || authority.path !== path
    || (authority.mimeType && !authority.mimeType.startsWith("video/"))) throw Error("Check the video registration in Source Desk.");
  const ms = authority.durationMs;
  const duration = ms && Number.isSafeInteger(ms) && ms > 0 ? ms / 1000
    : await measureRegisteredPackageMedia(workpieceId, authority.canonicalAssetId, path)
      .catch(() => { throw Error("Cannot verify video length. Check the original in Source Desk."); });
  if (!Number.isFinite(duration) || duration < HAMMER_VISUAL_DEFAULT_MIN_DURATION_SEC) throw Error("Video is shorter than the timeline minimum.");
  return duration;
}

export function fullVideoEnd(start: number, duration: number, limit: number) {
  const end = Number((start + duration).toFixed(3));
  if (!Number.isFinite(end) || start < 0 || end > limit) throw Error("The full video needs more room. Move the start earlier.");
  return end;
}
