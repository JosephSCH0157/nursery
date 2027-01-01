import { useEffect, useMemo, useRef, useState } from "react";
import type { VisualPreviewOverlayModel } from "../visuals/components/VisualPreviewComposer";
import { resolveImageAnimationClass, type HammerImagePlacementTransform } from "./hammerWorkspaceShellVisualUtils";
import { fullFrame, previewBox } from "./hammerOverlayLayout";
import { loadVisualPlayback, visualPlaybackId, type PreviewMedia } from "../lib/hammerVisualPlayback";
import type { HammerVisualAsset, HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import { selectEnabledClipsAtTimeSorted } from "../visuals/state/hammerVisualSelectors";

type Entry = { media?: PreviewMedia; failed?: boolean };
type Request = { key: string; id: string; asset: HammerVisualAsset };

// Native timeupdate is often 250 ms apart. Wake the existing transport only
// at a cut, keeping its short mapping, edit skips and loop handling authoritative.
export function useVisualCutClock(timeline: HammerVisualTimelineState | null, playing: boolean,
  time: number, offset: number, source: React.RefObject<HTMLMediaElement | null>,
  toTransport: (seconds: number) => number, progress: (seconds: number) => void) {
  const cuts = useMemo(() => timeline?.clips.filter(c => c.enabled)
    .flatMap(c => [c.start_sec, c.end_sec]).sort((a, b) => a - b) ?? [], [timeline]);
  const next = cuts.find(t => t > time);
  useEffect(() => {
    if (!playing || next == null) return;
    let frame: number;
    function check() {
      const node = source.current;
      if (node && !node.paused && !node.seeking && next != null && toTransport(node.currentTime) >= offset + next) {
        progress(node.currentTime);
        return;
      }
      frame = requestAnimationFrame(check);
    }
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [next, playing, source, offset, toTransport, progress]);
}

export function useDisplayedFrameSettled(previewVideoRef: React.RefObject<HTMLVideoElement | null>,
  sourceUrl: string | null, isPlaybackActive: boolean, isScrubbing: boolean) {
  const [paused, setPaused] = useState(true);
  useEffect(() => {
    setPaused(true);
    const video = previewVideoRef.current;
    if (isPlaybackActive || isScrubbing || !video || !sourceUrl) return;
    let timer = 0;
    const suspend = () => {
      clearTimeout(timer);
      setPaused(true);
    };
    const settle = () => {
      suspend();
      if (video.seeking || !video.paused || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
      // Give the displayed frame priority over seeking a second decoder.
      timer = window.setTimeout(() => setPaused(false), 1200);
    };
    const events = ["canplay", "seeked", "pause"];
    for (const event of events) video.addEventListener(event, settle);
    video.addEventListener("seeking", suspend);
    video.addEventListener("emptied", suspend);
    settle();
    return () => {
      clearTimeout(timer);
      for (const event of events) video.removeEventListener(event, settle);
      video.removeEventListener("seeking", suspend);
      video.removeEventListener("emptied", suspend);
    };
  }, [previewVideoRef, isPlaybackActive, isScrubbing, sourceUrl]);
  return !paused;
}

// Delay speculative downloads until the first displayed source is usable.
// Keep the warm window across intro transitions and subsequent seeks.
export function useVisualPrefetchReady(workpieceId: string, source: string | null,
  videoRef: React.RefObject<HTMLVideoElement | null>, playing: boolean) {
  const [readyFor, setReadyFor] = useState<string>();
  useEffect(() => {
    const video = videoRef.current;
    if (readyFor === workpieceId || !video || !source) return;
    const ready = () => setReadyFor(workpieceId);
    if (playing || (!video.seeking && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA)) ready();
    else {
      video.addEventListener("canplay", ready);
      video.addEventListener("error", ready);
      return () => {
        video.removeEventListener("canplay", ready);
        video.removeEventListener("error", ready);
      };
    }
  }, [workpieceId, videoRef, source, readyFor, playing]);
  return playing || readyFor === workpieceId;
}

export function useHammerVisualPlayback(workspaceId: string, workpieceId: string,
  timeline: HammerVisualTimelineState | null, time: number, inProgram: boolean) {
  const [loaded, setLoaded] = useState(new Map<string, Entry>());
  const cache = useRef(new Map<string, Entry>());
  const requests = useMemo(() => {
    const result = new Map<string, Request>();
    if (!timeline) return result;
    const assets = new Map(timeline.assets.map(asset => [asset.asset_id, asset]));
    for (const clip of timeline.clips) {
      const asset = clip.asset_id && assets.get(clip.asset_id);
      if (!asset || !clip.enabled) continue;
      const id = visualPlaybackId(clip, asset);
      if (!id) continue;
      const key = JSON.stringify([workspaceId, workpieceId, id, asset.path, asset.storage_key,
        asset.authority_content_hash, asset.authority_workspace_id, asset.authority_workpiece_id, asset.authority_state]);
      result.set(clip.clip_id, { key, id, asset });
    }
    return result;
  }, [timeline, workspaceId, workpieceId]);
  const active = useMemo(() => timeline && inProgram ? selectEnabledClipsAtTimeSorted(timeline, time) : [], [timeline, time, inProgram]);
  // Keep the playhead and the next few cuts warm independently of the paused library queue.
  const upcoming = useMemo(() => timeline?.clips.filter(c => c.enabled && (c.start_sec > time || (!inProgram && c.start_sec === time)))
    .sort((a,b) => a.start_sec - b.start_sec).slice(0, 4) ?? [], [timeline, time, inProgram]);
  const windowKey = JSON.stringify([...active, ...upcoming].map(c => c.clip_id));
  useEffect(() => () => {
    for (const entry of cache.current.values()) if (entry.media) URL.revokeObjectURL(entry.media.url);
    cache.current.clear();
  }, []);
  useEffect(() => {
    const ids: string[] = JSON.parse(windowKey);
    const wanted = new Map<string, Request>();
    for (const clipId of ids) {
      const request = requests.get(clipId);
      if (request) wanted.set(request.key, request);
    }
    const entries = cache.current;
    let evicted = false;
    for (const [key, entry] of entries) {
      if (wanted.has(key)) continue;
      if (entry.media) URL.revokeObjectURL(entry.media.url);
      entries.delete(key);
      evicted = true;
    }
    if (evicted) setLoaded(new Map(entries));
    for (const [key, request] of wanted) {
      if (entries.has(key)) continue;
      const entry: Entry = {};
      entries.set(key, entry);
      void loadVisualPlayback({workspaceId, workpieceId}, request.asset, request.id).then(media => {
        if (entries.get(key) !== entry) { URL.revokeObjectURL(media.url); return; }
        entry.media = media;
        setLoaded(new Map(entries));
      }, () => {
        if (entries.get(key) !== entry) return;
        entry.failed = true;
        setLoaded(new Map(entries));
      });
    }
  }, [requests, windowKey, workspaceId, workpieceId]);

  return useMemo(() => [...active, ...upcoming].map((clip, index) => {
    const request = requests.get(clip.clip_id);
    const entry = request && loaded.get(request.key);
    return { clip, preload: index >= active.length, media: entry?.media, failed: !request || entry?.failed };
  }), [active, upcoming, requests, loaded]);
}

export function projectPlaybackLayers(playbackLayers: ReturnType<typeof useHammerVisualPlayback>, options: {
  compositionOffsetSec: number; compositionPlayheadSec: number;
  isPlaybackActive: boolean; isScrubbing: boolean; scrubRate: number;
  imagePlacementTransforms: Record<string, HammerImagePlacementTransform>;
  previewAutoPositionOverrides: Record<string, HammerImagePlacementTransform>;
  linkedPrimaryVisualId: string | null; linkedVisualIdSet: ReadonlySet<string>;
  visualAssetsById: ReadonlyMap<string, HammerVisualAsset>;
}): VisualPreviewOverlayModel[] {
  const { compositionOffsetSec, compositionPlayheadSec, isPlaybackActive, isScrubbing, scrubRate,
    imagePlacementTransforms, previewAutoPositionOverrides, linkedPrimaryVisualId, linkedVisualIdSet, visualAssetsById } = options;
  return playbackLayers.map(({ clip, media, failed, preload }) => {
    const asset = clip.asset_id ? visualAssetsById.get(clip.asset_id) : null;
    const transform = imagePlacementTransforms[clip.clip_id]
      ?? previewAutoPositionOverrides[clip.clip_id] ?? previewBox(clip);
    return {
      clip_id: clip.clip_id,
      label: asset
        ? `${asset.label || clip.label || asset.path?.split("/").pop() || "Visual"} · ${(asset.canonical_asset_id || asset.asset_ref || asset.asset_id).slice(0, 8)}`
        : clip.label || clip.entry_id || clip.clip_id,
      kind: media?.kind ?? "image",
      src: media?.url ?? null,
      failed, previewOnly: media?.previewOnly,
      startSec: compositionOffsetSec + clip.start_sec,
      endSec: compositionOffsetSec + clip.end_sec,
      extension: clip.footage_extension, sourceSeconds: media?.duration,
      localTime: Math.max(0, compositionPlayheadSec - clip.start_sec),
      preload, playing: !preload && (isPlaybackActive || isScrubbing), rate: isScrubbing ? scrubRate : 1,
      asset_path: asset?.path ?? null, asset_id: clip.asset_id,
      left_pct: transform.leftPct, top_pct: transform.topPct,
      width_pct: transform.widthPct, height_pct: transform.heightPct,
      z_index: clip.z_index, opacity: clip.opacity, fit_mode: clip.fit_mode ?? "contain",
      motion: clip.animation.preset, animation_class: resolveImageAnimationClass(clip.animation.preset),
      locked: clip.locked || fullFrame(clip),
      positionSource: imagePlacementTransforms[clip.clip_id] ? "draft" : previewAutoPositionOverrides[clip.clip_id] ? "automatic" : "saved",
      fullFrame: fullFrame(clip),
      selected: clip.clip_id === linkedPrimaryVisualId,
      dimmed: linkedVisualIdSet.size > 0 && !linkedVisualIdSet.has(clip.clip_id),
    };
  });
}
