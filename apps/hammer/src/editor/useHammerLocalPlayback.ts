import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaRef } from "../../../../packages/contracts/hammer/media-resolver.contract";
import type { HammerRawPlaybackSource } from "./hammerCanonicalPlayback";
import { localMediaIdentityKey, verifyLocalMedia, type LocalMediaIdentity } from "../media/verifyLocalMedia";

type Selection = { key: string; mode: "verifying" | "local" | "error"; message: string; progress: number; source: HammerRawPlaybackSource | null };
export function useHammerLocalPlayback(args: {
  workspaceId: string; workpieceId: string; canonicalRecordingId: string | null;
  recordingRevisionId: string | null; mediaRef: MediaRef | null;
}) {
  const identity: LocalMediaIdentity = {
    workspaceId: args.workspaceId, workpieceId: args.workpieceId,
    canonicalRecordingId: args.canonicalRecordingId ?? "", recordingRevisionId: args.recordingRevisionId ?? "",
    sourceSha256: args.mediaRef?.sha256?.trim().toLowerCase().replace(/^sha256:/, "") ?? "",
    byteSize: args.mediaRef?.byte_size ?? -1, durationMs: args.mediaRef?.duration_ms ?? null,
  };
  const key = localMediaIdentityKey(identity);
  const currentKey = useRef(key); currentKey.current = key;
  const operation = useRef<AbortController | null>(null);
  const ownedUrl = useRef<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const release = useCallback(() => {
    operation.current?.abort(); operation.current = null;
    if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
    ownedUrl.current = null;
  }, []);
  useEffect(() => {
    setSelection((old) => old && old.key !== key ? { key, mode: "error", message: "Recording or revision changed. Select its local file or use cloud playback.", progress: 0, source: null } : old);
    return release;
  }, [key, release]);
  const useCloud = useCallback(() => { release(); setSelection(null); }, [release]);
  const selectFile = async (file: File) => {
    release();
    const controller = new AbortController(); operation.current = controller;
    setSelection({ key, mode: "verifying", message: "Verifying local media…", progress: 0, source: null });
    try {
      const authority = await verifyLocalMedia(file, identity, controller.signal, (bytes) => {
        if (!controller.signal.aborted && currentKey.current === key) setSelection((old) => old?.key === key ? { ...old, progress: bytes / file.size } : old);
      });
      if (controller.signal.aborted || currentKey.current !== key) return;
      const url = URL.createObjectURL(file); ownedUrl.current = url;
      setSelection({ key, mode: "local", message: "Playing verified local original. Use cloud playback for prepared audio previews. The cloud recording is unchanged.", progress: 1,
        source: { url, kind: "verified_local", authority, expiresAt: null } });
    } catch (error) {
      if (controller.signal.aborted || currentKey.current !== key) return;
      release();
      setSelection({ key, mode: "error", message: error instanceof Error ? error.message : "Local media is unavailable. Select it again or use cloud playback.", progress: 0, source: null });
    }
  };
  const source = selection?.key === key ? selection.source : null;
  useEffect(() => {
    if (!source) return;
    const onError = (event: Event) => {
      const media = event.target;
      if (!(media instanceof HTMLMediaElement) || (media.currentSrc !== source.url && media.src !== source.url)) return;
      release();
      setSelection({ key, mode: "error", message: "The local file changed, became inaccessible, or could not be decoded. Select it again or use cloud playback.", progress: 0, source: null });
    };
    window.addEventListener("error", onError, true);
    return () => window.removeEventListener("error", onError, true);
  }, [source, key, release]);
  return { selectFile, useCloud, source, active: selection !== null, mode: selection?.mode ?? "cloud",
    message: selection?.message ?? "Cloud playback", progress: selection?.progress ?? 0,
    available: Boolean(identity.canonicalRecordingId && identity.recordingRevisionId && /^[a-f0-9]{64}$/.test(identity.sourceSha256) && identity.byteSize > 0) };
}
export type HammerLocalPlayback = ReturnType<typeof useHammerLocalPlayback>;
