import { hashLocalMedia } from "./hashLocalMedia";

// MediaRecorder WebMs may have no duration header. Measure the end of the
// verified original, never the last transcript word or a processed audio file.
export async function measureImportedWebm(
  url: string, bytes: number, sha256: string, signal: AbortSignal,
): Promise<{ url: string; durationSec: number }> {
  const response = await fetch(url, { signal, credentials: "omit" });
  if (!response.ok || Number(response.headers.get("content-length")) !== bytes) {
    await response.body?.cancel();
    throw new Error("The imported recording size could not be verified.");
  }
  const blob = await response.blob();
  if (blob.size !== bytes || await hashLocalMedia(blob) !== sha256.toLowerCase()) {
    throw new Error("The imported recording does not match its registered SHA-256.");
  }
  signal.throwIfAborted();
  const video = document.createElement("video");
  const objectUrl = URL.createObjectURL(blob);
  try {
    const durationSec = await new Promise<number>((resolve, reject) => {
      const fail = () => reject(new Error("Hammer could not measure the original WebM duration."));
      signal.addEventListener("abort", fail, { once: true });
      video.onerror = fail;
      video.onloadedmetadata = () => {
        if (video.duration === Infinity) {
          // Seeking past EOF forces the browser to scan unindexed WebM.
          video.currentTime = Number.MAX_SAFE_INTEGER;
        } else if (Number.isFinite(video.duration) && video.duration > 0) resolve(video.duration);
        else fail();
      };
      video.onseeked = () => {
        if (Number.isFinite(video.duration) && video.duration > 0) resolve(video.duration);
        else fail();
      };
      video.preload = "auto";
      video.src = objectUrl;
    });
    return { url: objectUrl, durationSec };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
