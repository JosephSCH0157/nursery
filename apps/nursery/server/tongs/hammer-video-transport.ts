import { request as requestHttp } from "node:http";
import { request as requestHttps } from "node:https";
import type { IncomingMessage } from "node:http";
import { buildHammerForgeFfmpegRequestHeaders, type HammerForgeFfmpegClientConfig } from "../../scripts/hammer-forge-ffmpeg-client";

// Node's built-in fetch has a separate five-minute deadline for response
// headers. A full render only sends headers after the output has been probed.
// Use the render deadline throughout, without automatic redirects or retries.
export async function requestHammerVideoMaster(client: HammerForgeFfmpegClientConfig, parts: readonly Uint8Array[]) {
  const url = new URL(client.baseUrl + "/render/background-effect");
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Invalid media worker protocol.");
  const request = url.protocol === "https:" ? requestHttps : requestHttp;
  const headers = buildHammerForgeFfmpegRequestHeaders(client, {
    "content-type": "application/vnd.forge.background-v1",
    "content-length": String(parts.reduce((sum, part) => sum + part.byteLength, 0)),
  });
  const signal = AbortSignal.timeout(30 * 60_000);
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const req = request(url, { method: "POST", headers, signal }, resolve);
    req.on("error", reject);
    for (const part of parts) if (part.byteLength) req.write(part);
    req.end();
  });
  try {
    if (response.statusCode === 413) throw new Error("This edit exceeds the media worker size limit. No master was registered.");
    if (response.statusCode !== 200) {
      let detail = "";
      for await (const chunk of response) {
        detail += chunk.toString("utf8");
        if (detail.length > 8192) break;
      }
      if (detail.includes("background_effect_audio_timeline_mismatch"))
        throw new Error("The audio master and video cuts have different lengths. Check the timeline and prepare the audio again.");
      throw new Error("Forge final video render failed (" + response.statusCode + ").");
    }
    const length = Number(response.headers["content-length"]);
    const encodedEvidence = response.headers["x-forge-render-evidence"];
    if (response.headers["content-type"] !== "video/mp4" || typeof encodedEvidence !== "string"
        || !Number.isSafeInteger(length) || length <= 0 || length > 1024 ** 3)
      throw new Error("Invalid video master response.");
    const output = Buffer.allocUnsafe(length);
    let cursor = 0;
    for await (const chunk of response) {
      if (cursor + chunk.length > length) throw new Error("Video master exceeds its declared length.");
      cursor += chunk.copy(output, cursor);
    }
    if (cursor !== length || !response.complete) throw new Error("Video master download was incomplete.");
    return { output, encodedEvidence };
  } finally {
    response.destroy();
  }
}
