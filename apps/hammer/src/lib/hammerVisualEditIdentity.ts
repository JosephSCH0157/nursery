import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";

export function missingPackageRoles(timeline?: HammerVisualTimelineState | null) {
  return (["intro", "outro"] as const).filter(role => {
    const selected = timeline?.packaging?.[`${role}_asset_id`];
    if (!selected) return false;
    const clips = timeline?.clips.filter(c => c.enabled && c.system_type === role) ?? [];
    const clip = clips[0];
    return clips.length !== 1 || !clip || clip.asset_id !== selected
      || (clip.system_asset_id != null && clip.system_asset_id !== selected);
  });
}

// Selection and load diagnostics are not editorial decisions. Keep timing, roles,
// authority, layers and every other saved instruction in the comparison.
export function normalizeVisualTimelineForFingerprint(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const row = value as Record<string, unknown>;
  const assets = Array.isArray(row.assets)
    ? row.assets.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
      const asset = entry as Record<string, unknown>;
      return { ...asset, updated_at: null };
    })
    : row.assets;
  const clips = Array.isArray(row.clips)
    ? row.clips.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
      const clip = entry as Record<string, unknown>;
      return { ...clip, updated_at: null };
    })
    : row.clips;
  return {
    ...row,
    updated_at: null,
    debug_origin: null,
    debug_migration_hash: null,
    selected_clip_id: null,
    assets,
    clips,
  };
}
