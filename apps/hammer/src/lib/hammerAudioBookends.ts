import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import { missingPackageRoles } from "./hammerVisualEditIdentity";

export type Bookend = {
  role: "intro" | "outro";
  id: string;
  hash: string;
  durationMs: number;
  fullSource: boolean;
  override: boolean;
};

export function checkedBookends(input: unknown): Bookend[] {
  if (!Array.isArray(input) || !input.length || input.length > 2) throw Error("Invalid package");
  return input.map(({role,id,hash,durationMs,fullSource,override}, i) => {
    if (!["intro","outro"].includes(role) || input.length === 2 && role !== (i ? "outro" : "intro")
      || typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
      || typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash) || !Number.isSafeInteger(durationMs) || durationMs <= 0
      || typeof fullSource !== "boolean" || typeof override !== "boolean" || override && !fullSource)
      throw Error("Unverified audio bookend");
    return {role,id,hash,durationMs,fullSource,override};
  });
}

export function audioBookends(timeline?: HammerVisualTimelineState | null): Bookend[] | undefined {
  if (!timeline || missingPackageRoles(timeline).length) return;
  const result = [];
  for (const role of ["intro","outro"] as const) {
    const clips = timeline.clips.filter(c => c.enabled && c.system_type === role);
    const clip = clips[0];
    if (!clip) continue;
    if (clips.length !== 1 || clip.asset_id !== timeline.packaging?.[role === "intro" ? "intro_asset_id" : "outro_asset_id"]) return;
    const asset = timeline.assets.find(a => a.asset_id === clip.asset_id);
    const override = clip.audio_override;
    const span = Math.round(1000 * (clip.end_sec - clip.start_sec));
    if (!override && (!asset || clip.canonical_asset_state === "conflicting_evidence" || asset.authority_state === "conflicting_evidence"
      || clip.canonical_asset_id && clip.canonical_asset_id !== asset.canonical_asset_id
      || clip.package_end_ms != null && span !== clip.package_end_ms)) return;
    result.push({role,id:override ? override.id : asset?.canonical_asset_id,hash:override ? override.hash : asset?.authority_content_hash,
      durationMs:override ? override.durationMs : span,fullSource:Boolean(override || clip.package_end_ms == null),override:Boolean(override)});
  }
  try { return checkedBookends(result); } catch { return; }
}

export function matchesBookends(expected?: Bookend[], actual?: readonly Bookend[]) {
  if (!expected || !actual) return expected === actual;
  try { return JSON.stringify(checkedBookends(expected)) === JSON.stringify(checkedBookends(actual)); }
  catch { return false; }
}
