import type { HammerRawPlaybackSource } from "../editor/hammerCanonicalPlayback";
import { loadHammerCanonicalPlayableMedia, type HammerCanonicalPlayableMedia } from "../lib/hammerSourceDeskMediaApi";

export type LocalMediaIdentity = Readonly<{
  workspaceId: string;
  workpieceId: string;
  canonicalRecordingId: string;
  recordingRevisionId: string;
  sourceSha256: string;
  byteSize: number;
  durationMs: number | null;
}>;

export function localMediaIdentityKey(identity: LocalMediaIdentity): string {
  return JSON.stringify(identity);
}

export function hashLocalMediaInWorker(file: File, signal: AbortSignal, progress: (bytes: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Cancelled", "AbortError")); return; }
    const worker = new Worker(new URL("./hashLocalMedia.worker.ts", import.meta.url), { type: "module" });
    const finish = () => { worker.terminate(); signal.removeEventListener("abort", cancel); };
    const cancel = () => { finish(); reject(new DOMException("Cancelled", "AbortError")); };
    signal.addEventListener("abort", cancel, { once: true });
    worker.onerror = () => { finish(); reject(new Error("Local verification could not run. Select the file again or use cloud playback.")); };
    worker.onmessage = (event: MessageEvent<{ hash?: string; bytes?: number; error?: string }>) => {
      if (event.data.error) { finish(); reject(new Error(event.data.error)); }
      else if (event.data.hash) { finish(); resolve(event.data.hash); }
      else if (typeof event.data.bytes === "number") progress(event.data.bytes);
    };
    try { worker.postMessage(file); } catch (error) { finish(); reject(error); }
  });
}

export async function verifyLocalMedia(
  file: File,
  identity: LocalMediaIdentity,
  signal: AbortSignal,
  progress: (bytes: number) => void,
  dependencies: {
    hash?: typeof hashLocalMediaInWorker;
    receipt?: (identity: LocalMediaIdentity) => Promise<HammerCanonicalPlayableMedia>;
  } = {},
): Promise<NonNullable<HammerRawPlaybackSource["authority"]>> {
  if (!identity.workspaceId || !identity.workpieceId || !identity.canonicalRecordingId || !identity.recordingRevisionId
    || !/^[a-f0-9]{64}$/i.test(identity.sourceSha256) || !Number.isSafeInteger(identity.byteSize) || identity.byteSize <= 0) {
    throw new Error("Canonical recording identity is incomplete. Use cloud playback or reopen this recording.");
  }
  if (file.size !== identity.byteSize) throw new Error("This file's size does not match the active recording. Select the original file or use cloud playback.");
  const hash = await (dependencies.hash ?? hashLocalMediaInWorker)(file, signal, progress);
  signal.throwIfAborted();
  if (hash.toLowerCase() !== identity.sourceSha256.toLowerCase()) throw new Error("This file's SHA-256 does not match the active recording. It may be a different or changed file. Use the original file or cloud playback.");
  // Revalidate authority after the potentially long hash, without retrieving media.
  const receipt = await (dependencies.receipt ?? loadHammerCanonicalPlayableMedia)(identity);
  signal.throwIfAborted();
  if (receipt.canonicalRecordingId !== identity.canonicalRecordingId || receipt.recordingRevisionId !== identity.recordingRevisionId
    || receipt.sourceSha256.toLowerCase() !== identity.sourceSha256.toLowerCase() || receipt.byteSize !== file.size) {
    throw new Error("The active recording or revision changed. Reopen it before selecting local media again.");
  }
  if (identity.durationMs !== null && receipt.durationMs !== null && Math.abs(identity.durationMs - receipt.durationMs) > 1000) {
    throw new Error("Canonical duration is inconsistent. Reopen the recording or use cloud playback.");
  }
  const duration = receipt.durationMs ?? identity.durationMs;
  return { canonicalRecordingId: identity.canonicalRecordingId, recordingRevisionId: identity.recordingRevisionId,
    sourceSha256: hash, durationSec: duration !== null && Number.isFinite(duration) && duration > 0 ? duration / 1000 : null };
}
