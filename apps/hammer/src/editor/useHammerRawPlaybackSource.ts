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
    const controller = new AbortController();
    let ownedUrl: string | null = null;
    let polishedUrl: string | null = null;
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
      const source = await resolveHammerRawPlaybackSourceWithDiagnostics({ workspaceId, workpieceId, canonicalRecordingId, recordingRevisionId, mediaRef: rawMediaRef, path, mimeType: inferMime({ path, kind: rawMediaRef.kind }), signal: controller.signal });
      if (!source) { if (active) { setRawPlaybackSource(null); setPreviewVideoSrc(null); } return null; }
      const url = source.url;
      if (!active || !rawPlaybackResolutionGuardRef.current!.accepts(resolutionToken)) { if (url.startsWith("blob:")) URL.revokeObjectURL(url); return null; }
      if (source.expiresAt) refreshTimer = window.setTimeout(() => setCanonicalPlaybackRefreshEpoch((value) => value + 1), resolveHammerSignedMediaRefreshDelayMs(source.expiresAt));
      if (url.startsWith("blob:")) ownedUrl = url;
      setRawPlaybackSource(source); setPreviewVideoSrc(url); return url;
    };
    void (async () => {
      const raw = await resolveRaw();
      if (!active) return;
      if (!raw && (canonicalRecordingId || recordingRevisionId)) {
        setPlaybackMediaSrc(null);
        return;
      }
      if (preferredPlayback.kind === "polished") {
        if (preferredPlayback.local_relpath && localRootAbs) {
          polishedUrl = buildHammerDevMediaUrl(localRootAbs, preferredPlayback.local_relpath);
        } else if (preferredPlayback.workpiece_path) {
          try {
            polishedUrl = await loadCanonicalAudioPolishPreviewUrl({
              workpieceId, workpiecePath: preferredPlayback.workpiece_path, mimeType: preferredPlayback.mime_type,
            });
          } catch { polishedUrl = null; }
        }
      }
      if (!active) {
        if (polishedUrl?.startsWith("blob:")) URL.revokeObjectURL(polishedUrl);
        return;
      }
      setPlaybackMediaSrc(selectHammerEffectivePlaybackUrl({
        rawUrl: raw, processedUrl: previewSrc, polishedUrl, useProcessed: shouldUseProcessed,
        preferPolished: preferredPlayback.kind === "polished",
      }));
    })();
    return () => {
      active = false;
      controller.abort();
      if (ownedUrl) URL.revokeObjectURL(ownedUrl);
      if (polishedUrl?.startsWith("blob:")) URL.revokeObjectURL(polishedUrl);
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
    };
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
