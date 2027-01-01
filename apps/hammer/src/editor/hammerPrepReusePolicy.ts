import type { HammerPersistenceSnapshot } from "../persistence/hammerPersistenceContract";

export function shouldEnsureVisualPlacementsOnTranscriptReuse(
  snapshot: HammerPersistenceSnapshot | null,
  transcriptId?: string,
): boolean {
  if (snapshot?.visual_timeline.data != null) return false;
  // Reopening a saved revision must not republish its visual artifacts.
  // Explicit visual refresh still uses the full package reconciliation.
  const saved = snapshot?.visual_placements?.data;
  if (saved?.status === "not_started" && saved.source_refs?.some(ref => ref.startsWith("visual-package:"))) return true;
  return !(transcriptId && saved?.schema_version === 1
    && Array.isArray(saved.placements) && Array.isArray(saved.source_refs)
    && saved.source_refs.includes(`transcript:${transcriptId}`));
}

export async function reconcileTranscriptReuseVisualPlacements(args: {
  snapshot: HammerPersistenceSnapshot | null;
  transcriptId?: string;
  ensure: () => Promise<HammerPersistenceSnapshot>;
}): Promise<HammerPersistenceSnapshot> {
  if (!shouldEnsureVisualPlacementsOnTranscriptReuse(args.snapshot, args.transcriptId)) return args.snapshot!;
  return args.ensure();
}
