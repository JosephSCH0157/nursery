import { hashLocalMedia } from "./hashLocalMedia";

self.onmessage = async (event: MessageEvent<File>) => {
  try {
    const hash = await hashLocalMedia(event.data, (bytes) => self.postMessage({ bytes }));
    self.postMessage({ hash });
  } catch {
    self.postMessage({ error: "The selected file changed or is no longer readable. Select it again or use cloud playback." });
  }
};
