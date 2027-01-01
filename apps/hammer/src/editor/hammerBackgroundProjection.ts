import {cutTime, keptSpans, overlaySkips, type WaveCut} from "./hammerWaveformCuts";
import { missingPackageRoles } from "../lib/hammerVisualEditIdentity";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import type { HammerLegacyCompositionProjectionInput } from "../composition/hammerLegacyCompositionProjection";
import type { HammerCompositionTrackV2 } from "../composition/hammerCompositionV2";
import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import { geometryToPercentBox } from "../visuals/model/visualPlacementGeometry";
import type { CanonicalAssetId } from "@forge/tongs/canonical-asset-authority";
import { requireReadyHammerCanonicalAssetAuthority } from "../lib/hammerCanonicalAssetAuthority";
import { visualPlaybackId } from "../lib/hammerVisualPlayback";

export function presenterRanges(duration: number, graph: HammerEditorialAuthorityGraph) {
  if (graph.operations.some(o => o.lifecycle === "active" && o.instruction.type === "cut_range"))
    throw Error("Review the legacy range cut before exporting. Its source mapping cannot be verified.");
  return rippleRanges(duration,graph);
}

export function previewProgram(duration: number, graph: HammerEditorialAuthorityGraph | null) {
  const ranges = graph ? rippleRanges(duration,graph) : [{start:0,end:duration}];
  const length = ranges.reduce((sum,r) => sum + (r.end-r.start),0);
  return {
    length, changed: length < duration - .000001,
    sourceAt(time:number) {
      let remaining = Math.max(0,time);
      for (const r of ranges) {
        if (remaining < r.end-r.start-.000001) return r.start+remaining;
        remaining = Math.max(0,remaining-(r.end-r.start));
      }
      return ranges.at(-1)?.end ?? 0;
    },
    programAt(time:number) {
      let at = 0;
      for (const r of ranges) {
        if (time < r.start) return at;
        if (time < r.end) return at+time-r.start;
        at += r.end-r.start;
      }
      return at;
    },
  };
}

function rippleRanges(duration: number, graph: HammerEditorialAuthorityGraph) {
  let ranges = [{ start: 0, end: duration }];
  for (const operation of [...graph.operations].sort((a,b) => a.sequence-b.sequence)) {
    const cut = operation.instruction;
    if (operation.lifecycle !== "active" || cut.type !== "ripple_delete") continue;
    let cursor = 0;
    ranges = ranges.flatMap(({start, end}) => {
      const from = Math.max(start, Math.min(end, start + cut.start_sec - cursor));
      const to = Math.max(from, Math.min(end, start + cut.end_sec - cursor));
      cursor += end - start;
      return [{start, end: from}, {start: to, end}].filter(r => r.end > r.start);
    });
  }
  return ranges;
}

// Build a first composition only from the acknowledged recording and saved clips.
// Existing compositions always retain their own tracks, media and history.
export async function projectBackgroundTracks(base: HammerLegacyCompositionProjectionInput,
  graph: HammerEditorialAuthorityGraph, visual: HammerVisualTimelineState | null, cuts: WaveCut[] = []) {
  if (graph.operations.some(o => o.lifecycle === "active" && o.instruction.type === "overlay_graphic"))
    throw Error("Review the legacy graphic instruction before rendering. Its placement cannot be verified.");
  const missing = missingPackageRoles(visual);
  if (missing.length) throw Error(`Review the selected ${missing.join(" and ")} before rendering.`);
  const target = { workspaceId: base.workspace_id, workpieceId: base.workpiece_id };
  const media = [...base.source_media];
  const ranges = keptSpans(presenterRanges(base.projected_tracks[0].clips[0].source_end_sec, graph),cuts);
  const program = ranges.reduce((sum,r) => sum + r.end - r.start, 0);
  const tracks: HammerCompositionTrackV2[] = [];
  let intro = 0, introId: string | null = null, outroId: string | null = null;
  // The composition and render plan are both fingerprinted before Tongs
  // serializes them. Omit undefined optional properties exactly as JSON does.
  const clips = (visual?.clips ?? []).filter(c => c.enabled)
    .map(c => JSON.parse(JSON.stringify(c)) as typeof c)
    .sort((a,b) => a.z_index-b.z_index || a.start_sec-b.start_sec || a.clip_id.localeCompare(b.clip_id));
  const registered = await Promise.all(clips.map(async clip => {
    if (clip.placement_status === "uncertain") throw Error("Confirm the timing of " + (clip.label || clip.clip_id) + " before rendering.");
    const asset = visual?.assets.find(a => a.asset_id === clip.asset_id);
    const id = asset && visualPlaybackId(clip, asset);
    // A path or a legacy playback reference alone is not an export identity.
    if (!asset?.path || !id || !(asset.canonical_asset_id ?? clip.canonical_asset_id))
      throw new Error("Resolve the visual registration before exporting.");
    if (clip.system_type && (clip.animation.preset !== "none" || clip.opacity !== 1))
      throw new Error("Animated or translucent layers require a matching video compositor.");
    const proof = await requireReadyHammerCanonicalAssetAuthority({ ...target, canonicalAssetId: id as CanonicalAssetId,
      expectedPath: asset.path, expectedContentHash: asset.authority_content_hash });
    if (!proof.contentHash || proof.canonicalAssetId !== id || (!proof.durationMs && clip.system_type)
      || proof.scope?.kind !== "workpiece" || proof.scope.workpieceId !== target.workpieceId
      || proof.provenanceClassification === "conflicting_evidence" || proof.provenanceClassification === "legacy_unresolved"
      || !proof.mimeType?.startsWith(!clip.system_type && asset.kind === "image" ? "image/" : "video/"))
      throw new Error("Package duration or media identity is unavailable.");
    const span = clip.end_sec - clip.start_sec;
    const extended = !clip.system_type && asset.kind !== "image" && (clip.footage_extension === "hold" || clip.footage_extension === "loop");
    if (clip.footage_extension && (!extended || !proof.durationMs || span*1000 <= proof.durationMs))
      throw Error("Review the extended footage range.");
    if ((clip.system_type || asset.kind !== "image") && (!proof.durationMs || (!extended && span * 1000 > proof.durationMs + 0.5)
        || (clip.system_type && Math.abs(span * 1000 - (clip.package_end_ms ?? proof.durationMs)) > 0.5)))
      throw new Error(`Review ${clip.label || clip.clip_id}: saved ${span.toFixed(3)}s, source ${proof.durationMs ? proof.durationMs / 1000 + "s" : "unverified"}.`);
    return { clip, asset, proof, path: asset.path, hash: proof.contentHash };
  }));
  for (const {clip, proof} of registered) {
    if (clip.system_type === "intro") {
      if (introId) throw new Error("Multiple intros are unresolved.");
      introId = clip.clip_id;
      intro = Number(clip.package_end_ms ?? proof.durationMs)/1000;
    }
    if (clip.system_type === "outro") {
      if (outroId) throw new Error("Multiple outros are unresolved.");
      outroId = clip.clip_id;
    }
  }
  for (const track of base.projected_tracks) {
    let cursor = intro;
    const first = track.clips[0];
    tracks.push({ ...track, clips: ranges.map(({start,end},i) => {
      const at = cursor;
      cursor += end - start;
      const dipCuts = cuts.length && !i && graph.operations.some(o=>o.lifecycle==="active" && ["dip_to_black","crossfade"].includes(o.instruction.type))
        ? {payload:{...first.payload,dip_cuts:cuts}} : {};
      return { ...first, ...dipCuts, clip_id: first.clip_id + "-" + i, linked_group_id: first.linked_group_id + "-" + i,
        source_start_sec: start, source_end_sec: end, timeline_start_sec: at, timeline_end_sec: cursor };
    }) });
  }
  for (const {clip, asset, proof, path, hash} of registered) {
    const id = "visual:" + clip.clip_id;
    const start = clip.system_type === "intro" ? 0 : clip.system_type === "outro" ? intro + program : intro + cutTime(clip.start_sec,cuts);
    const length = clip.system_type ? Number(clip.package_end_ms ?? proof.durationMs)/1000 : cutTime(clip.end_sec,cuts)-cutTime(clip.start_sec,cuts);
    const skips = clip.system_type ? [] : overlaySkips(clip.start_sec,clip.end_sec,cuts,intro);
    if (!clip.system_type && length <= 0)
      throw Error("Review the waveform cut through " + (clip.label || clip.clip_id) + " before rendering.");
    media.push({ schema_version: 1, media_id: id, canonical_asset_id: proof.canonicalAssetId,
      role: clip.system_type ?? (asset.kind === "image" ? "image" : "broll"), content_fingerprint: hash,
      canonical_path: path, mime_type: proof.mimeType ?? null, duration_ms: proof.durationMs ?? null,
      availability: "available", relinked_from_path: null, derived_from_fingerprint: null, generator_version: null });
    tracks.push({ track_id: id, role: "visual", kind: "video", locked: clip.locked, muted: false, solo: false, visible: true,
      clips: [{ clip_id: clip.clip_id, track_id: id, kind: "media", source_media_id: id, source_start_sec: 0,
        source_end_sec: clip.footage_extension ? Number(proof.durationMs)/1000 : length, timeline_start_sec: start, timeline_end_sec: start + length, enabled: true,
        linked_group_id: null, payload: { asset_ref: asset.asset_ref, saved_clip: clip, ...(skips.length ? {frame_skips:skips} : {}), ...(clip.package_end_ms ? { package_trim: true } : {}),
          transform: clip.geometry.width === 1 && clip.geometry.height === 1
            ? {leftPct:0,topPct:0,widthPct:100,heightPct:100} : geometryToPercentBox(clip.geometry), fit: clip.fit_mode ?? "contain" } }] });
  }
  return { ...base, source_media: media, projected_tracks: tracks, intro_clip_id: introId, outro_clip_id: outroId };
}
