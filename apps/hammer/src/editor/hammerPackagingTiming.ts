import {cutTime, type WaveCut} from "./hammerWaveformCuts";
import { useEffect, useMemo, useState } from "react";
import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import { readPackageRegistration } from "../lib/hammerVisualPlayback";
import { loadWorkpieceMediaPreviewUrl } from "../lib/hammerSourceDeskMediaApi";
import { resolvePackagingTransport, compositionTimeToTransportTime } from "./hammerPackagingTransport";

export function beginPackageSelection(requests: Map<string, object>, entry: string, restore: boolean) {
  if (restore && requests.has(entry)) return null;
  const token = {};
  requests.set(entry, token);
  return token;
}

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

type PackagePart = { path: string; id?: string | null; hash?: string | null };
type Registration = { durationMs?: number; contentHash?: string; bytes?: number };

export async function verifiedPackageSeconds(registration: Registration, bytes: ArrayBuffer) {
  const { durationMs, contentHash } = registration;
  if (!durationMs || durationMs <= 0 || !Number.isSafeInteger(durationMs) || !contentHash
    || registration.bytes !== bytes.byteLength) throw new Error("Invalid package metadata");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") !== contentHash)
    throw new Error("Package content mismatch");
  return durationMs / 1000;
}

export async function resolvePackageLength(url: string, pending: Promise<Registration | null>,
  signal: AbortSignal, legacyPreview: boolean) {
  const registration = await pending;
  signal.throwIfAborted();
  if (registration) {
    if (!url.startsWith("blob:")) throw Error("Package bytes unavailable");
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error("Package bytes unavailable");
    return verifiedPackageSeconds(registration, await response.arrayBuffer());
  }
  if (!legacyPreview) throw Error("Package registration unavailable");
  return measurePackageMedia(url, signal);
}

// Resolve alongside the download. Never wait for the whole library or infer
// duration from a saved placement. Older system IDs may be local edit keys.
function useMediaLength(workspaceId: string, workpieceId: string, part: PackagePart | null, urls: Record<string, string>) {
  const path = part?.path;
  const id = part?.id;
  const hash = part?.hash;
  const url = path ? urls[path] : undefined;
  const proof = useMemo(() => ({
    target: { workspaceId, workpieceId }, path, id, hash, pending: undefined as Promise<Registration | null> | undefined,
  }), [workspaceId, workpieceId, path, id, hash]);
  const [result, setResult] = useState<{ url: string; proof: typeof proof; seconds: number | null }>();
  useEffect(() => {
    if (!proof.path) return;
    proof.pending = readPackageRegistration(proof.target, proof.path, proof.id, proof.hash)
      .then(({ durationMs, bytes, contentHash }) => ({ durationMs: durationMs ?? undefined,
        bytes: bytes ?? undefined, contentHash: contentHash ?? undefined }), () => null);
  }, [proof]);

  useEffect(() => {
    if (!url || !proof.pending) return;
    const controller = new AbortController();
    const signal = controller.signal;
    // A cached URL can arrive first. Wait for the scoped proof and verify the downloaded bytes.
    const duration = resolvePackageLength(url, proof.pending, signal, !proof.id && !proof.hash);
    void duration.then(seconds => {
      if (!signal.aborted) setResult({ url, proof, seconds });
    }, () => {
      if (!signal.aborted) setResult({ url, proof, seconds: null });
    });
    return () => controller.abort();
  }, [url, proof]);
  return result && result.url === url && result.proof === proof ? result.seconds : undefined;
}

export function usePackagingTiming(timeline: HammerVisualTimelineState | null, urls: Record<string, string>,
  failures: Record<string, true>, compositionDurationSec: number, workspaceId: string, workpieceId: string) {
  const parts = useMemo(() => {
    const part = (role: "intro" | "outro") => {
      const clip = timeline?.clips.find(c => c.enabled && c.system_type === role);
      if (!clip) return null;
      const asset = timeline?.assets.find(a => a.asset_id === clip.asset_id);
      return { chosen: clip.package_end_ms, span: clip.end_sec - clip.start_sec, path: asset?.path ?? "", id: asset?.canonical_asset_id, hash: asset?.authority_content_hash };
    };
    return { intro: part("intro"), outro: part("outro") };
  }, [timeline]);
  const intro = useMediaLength(workspaceId, workpieceId, parts.intro, urls);
  const outro = useMediaLength(workspaceId, workpieceId, parts.outro, urls);
  return useMemo(() => {
    const problem = (part: typeof parts.intro, length: number | null | undefined, role: string) => {
      if (!part) return;
      if (!part.path || failures[part.path] || length === null)
        return `Cannot load ${role}. Check the media in Source Desk and retry.`;
      if (!urls[part.path]) return `Loading ${role} media…`;
      if (!length) return `Reading ${role} duration…`;
      if (part.chosen && part.chosen <= Math.round(length * 1000) && Math.round(part.span * 1000) === part.chosen) return;
      if (part.chosen || Math.abs(part.span - length) > 0.0005)
        return `Review ${role}: saved ${part.span.toFixed(3)}s, source ${length.toFixed(3)}s. Confirm the intended range in Source Desk.`;
    };
    const issue = problem(parts.intro, intro, "intro") ?? problem(parts.outro, outro, "outro");
    return { intro: parts.intro?.path ?? null, outro: parts.outro?.path ?? null, issue,
      introDurationSec: parts.intro?.span ?? intro ?? 0, outroDurationSec: parts.outro?.span ?? outro ?? 0, compositionDurationSec };
  }, [parts, urls, failures, intro, outro, compositionDurationSec]);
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
export function packageReleaseTimeline(timeline: HammerVisualTimelineState | null, timing?: PackageTiming, renderedDuration?: number, cuts:WaveCut[]=[]) {
  if (!timeline || !timing || timing.issue || !(timing.introDurationSec || timing.outroDurationSec || cuts.length)) return timeline;
  const compositionDurationSec = renderedDuration == null ? timing.compositionDurationSec
    : renderedDuration - timing.introDurationSec - timing.outroDurationSec;
  const t = resolvePackagingTransport({ ...timing, compositionDurationSec, playheadSec: 0 });
  const shift = (sec: number) => compositionTimeToTransportTime(cutTime(sec,cuts), t.compositionOffsetSec);
  return { ...timeline, clips: timeline.clips.map(clip => {
    if (clip.system_type === "intro") return { ...clip, start_sec: 0, end_sec: t.introDurationSec };
    if (clip.system_type === "outro") return { ...clip, start_sec: t.outroStartTransportSec, end_sec: t.totalDurationSec };
    return { ...clip, start_sec: shift(clip.start_sec), end_sec: shift(clip.end_sec) };
  }) };
}
