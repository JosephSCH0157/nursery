import { useEffect, useMemo, useState } from "react";
import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import { loadWorkpieceMediaPreviewUrl } from "../lib/hammerSourceDeskMediaApi";
import { resolvePackagingTransport, compositionTimeToTransportTime } from "./hammerPackagingTransport";

export function measurePackageMedia(url: string, signal?: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    const media = document.createElement("video");
    const fail = () => finish(null);
    const timer = window.setTimeout(fail, 15000);
    function finish(duration: number | null) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", fail);
      media.onloadedmetadata = media.onerror = null;
      media.removeAttribute("src");
      media.load();
      if (duration !== null && Number.isFinite(duration) && duration > 0) resolve(Math.round(duration * 1000) / 1000);
      else reject(new Error("Cannot read the full media duration. Check the intro or outro in Source Desk."));
    }
    signal?.addEventListener("abort", fail, { once: true });
    media.onloadedmetadata = () => finish(media.duration);
    media.onerror = fail;
    media.preload = "metadata";
    media.src = url;
  });
}

export async function measureRegisteredPackageMedia(workpieceId: string, assetId: string, path: string) {
  const url = await loadWorkpieceMediaPreviewUrl({ workpieceId, assetId, path, surface: "source_desk_preview" });
  try { return await measurePackageMedia(url); }
  finally { URL.revokeObjectURL(url); }
}

function useMediaLength(url?: string) {
  const [result, setResult] = useState<{ url: string; seconds: number | null }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    void measurePackageMedia(url, controller.signal).then(seconds => {
      if (!controller.signal.aborted) setResult({ url, seconds });
    }, () => {
      if (!controller.signal.aborted) setResult({ url, seconds: null });
    });
    return () => controller.abort();
  }, [url]);
  return result && result.url === url ? result.seconds : undefined;
}

export function usePackagingTiming(timeline: HammerVisualTimelineState | null, urls: Record<string, string>,
  failures: Record<string, true>, compositionDurationSec: number) {
  const parts = useMemo(() => {
    const part = (role: "intro" | "outro") => {
      const clip = timeline?.clips.find(c => c.enabled && c.system_type === role);
      if (!clip) return null;
      return timeline?.assets.find(a => a.asset_id === clip.asset_id)?.path ?? "";
    };
    return { intro: part("intro"), outro: part("outro") };
  }, [timeline]);
  const intro = useMediaLength(parts.intro ? urls[parts.intro] : undefined);
  const outro = useMediaLength(parts.outro ? urls[parts.outro] : undefined);
  return useMemo(() => {
    const problem = (path: string | null, length: number | null | undefined, role: string) =>
      path === null || length ? undefined : !path || failures[path] || length === null
        ? `Cannot read ${role} duration. Check the media in Source Desk.` : `Reading ${role} duration…`;
    const issue = problem(parts.intro, intro, "intro") ?? problem(parts.outro, outro, "outro");
    return { ...parts, issue, introDurationSec: intro ?? 0, outroDurationSec: outro ?? 0, compositionDurationSec };
  }, [parts, failures, intro, outro, compositionDurationSec]);
}

export type PackageTiming = Pick<ReturnType<typeof usePackagingTiming>, "introDurationSec" | "outroDurationSec" | "compositionDurationSec" | "issue">;

export function checkReleaseTiming(pkg: import("../lib/hammerReleasePrepPackage").HammerReleasePrepPackage, timing?: PackageTiming) {
  if (!timing?.issue) return;
  const readiness = pkg.readiness;
  readiness.visuals = "failed";
  readiness.fully_prepared = false;
  readiness.status_flags = { ...readiness.status_flags, ready: false, failed: true };
  if (!readiness.blocking_statuses.includes("failed")) readiness.blocking_statuses.push("failed");
}

// Release placements use program time. The editable timeline remains source-relative.
export function packageReleaseTimeline(timeline: HammerVisualTimelineState | null, timing?: PackageTiming, renderedDuration?: number) {
  if (!timeline || !timing || timing.issue || !(timing.introDurationSec || timing.outroDurationSec)) return timeline;
  const compositionDurationSec = renderedDuration == null ? timing.compositionDurationSec
    : renderedDuration - timing.introDurationSec - timing.outroDurationSec;
  const t = resolvePackagingTransport({ ...timing, compositionDurationSec, playheadSec: 0 });
  const shift = (sec: number) => compositionTimeToTransportTime(sec, t.compositionOffsetSec);
  return { ...timeline, clips: timeline.clips.map(clip => {
    if (clip.system_type === "intro") return { ...clip, start_sec: 0, end_sec: t.introDurationSec };
    if (clip.system_type === "outro") return { ...clip, start_sec: t.outroStartTransportSec, end_sec: t.totalDurationSec };
    return { ...clip, start_sec: shift(clip.start_sec), end_sec: shift(clip.end_sec) };
  }) };
}
