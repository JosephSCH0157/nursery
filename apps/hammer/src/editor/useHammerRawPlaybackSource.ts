import { useEffect, useRef, useState } from "react";
import type { HammerAudioFinishingPreviewRuntimeArgs } from "./useHammerWorkspaceShellAudioFinishing";
import { buildHammerDevMediaUrl, loadCanonicalAudioPolishPreviewUrl } from "../lib/previewSource";
import { createHammerPlaybackSourceResolutionGuard, resolveHammerRawPlaybackSourceWithDiagnostics, resolveHammerSignedMediaRefreshDelayMs, selectHammerEffectivePlaybackUrl } from "./hammerCanonicalPlayback";

export function useHammerRawPlaybackSource(args: HammerAudioFinishingPreviewRuntimeArgs, previewSrc: string | null, shouldUseProcessed: boolean) {
  const [canonicalPlaybackRefreshEpoch, setCanonicalPlaybackRefreshEpoch] = useState(0);
  const rawPlaybackResolutionGuardRef = useRef(createHammerPlaybackSourceResolutionGuard());
  const { workspaceId, workpieceId, canonicalRecordingId, recordingRevisionId, mediaRef, localRootAbs, preferredPlayback, inferMime,
    setRawPlaybackSource, setPlaybackMediaSrc, setPreviewVideoSrc, activeTool, compareMode, currentPass } = args;
  const localSelected = args.localPlayback?.active ?? false;
  const localSource = args.localPlayback?.source ?? null;
  useEffect(() => {
    let active = true;
    let refreshTimer: number | null = null;
    const resolutionToken = rawPlaybackResolutionGuardRef.current!.begin(); setRawPlaybackSource(null);
    if (localSelected) {
      setRawPlaybackSource(localSource); setPreviewVideoSrc(localSource?.url ?? null); setPlaybackMediaSrc(localSource?.url ?? null);
      return () => { active = false; };
    }
    const resolveRaw = async () => {
      const rawMediaRef = mediaRef; const path = rawMediaRef?.local_relpath ?? null;
      if (!path || !rawMediaRef) { setPreviewVideoSrc(null); return null; }
      if (localRootAbs) { const url = buildHammerDevMediaUrl(localRootAbs, path); setPreviewVideoSrc(url); return url; }
      const source = await resolveHammerRawPlaybackSourceWithDiagnostics({ workspaceId, workpieceId, canonicalRecordingId, recordingRevisionId, mediaRef: rawMediaRef, path, mimeType: inferMime({ path, kind: rawMediaRef.kind }) });
      if (!source) { if (active) { setRawPlaybackSource(null); setPreviewVideoSrc(null); } return null; }
      const url = source.url;
      if (!active || !rawPlaybackResolutionGuardRef.current!.accepts(resolutionToken)) { if (url.startsWith("blob:")) URL.revokeObjectURL(url); return null; }
      if (source.expiresAt) refreshTimer = window.setTimeout(() => setCanonicalPlaybackRefreshEpoch((value) => value + 1), resolveHammerSignedMediaRefreshDelayMs(source.expiresAt));
      setRawPlaybackSource(source); setPreviewVideoSrc(url); return url;
    };
    void (async () => { const raw = await resolveRaw(); if (!active) return; let polished: string | null = null; if (preferredPlayback.kind === "polished") { if (preferredPlayback.local_relpath && localRootAbs) polished = buildHammerDevMediaUrl(localRootAbs, preferredPlayback.local_relpath); else if (preferredPlayback.workpiece_path) { try { polished = await loadCanonicalAudioPolishPreviewUrl({ workpieceId: workpieceId, workpiecePath: preferredPlayback.workpiece_path, mimeType: preferredPlayback.mime_type }); } catch { polished = null; } } } if (!active) { if (polished?.startsWith("blob:")) URL.revokeObjectURL(polished); return; } setPlaybackMediaSrc(selectHammerEffectivePlaybackUrl({ rawUrl: raw, processedUrl: previewSrc, polishedUrl: polished, useProcessed: shouldUseProcessed, preferPolished: preferredPlayback.kind === "polished" })); })();
    return () => { active = false; if (refreshTimer !== null) window.clearTimeout(refreshTimer); };
  }, [
    localSelected, localSource, previewSrc, canonicalPlaybackRefreshEpoch, activeTool, compareMode, currentPass, inferMime, localRootAbs, mediaRef,
    preferredPlayback.kind,
    preferredPlayback.local_relpath,
    preferredPlayback.mime_type,
    preferredPlayback.workpiece_path,
    setPlaybackMediaSrc, setPreviewVideoSrc, setRawPlaybackSource,
    workpieceId, workspaceId, canonicalRecordingId, recordingRevisionId,
    shouldUseProcessed,
  ]);
}
