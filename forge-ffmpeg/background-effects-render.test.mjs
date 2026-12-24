import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./background-effects-render.py", import.meta.url), "utf8");
const server = readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
assert.match(source, /segment_for_video/);
assert.match(source, /timestamp_ms = int\(round\(frame_count \* 1000 \/ fps\)\)/);
assert.match(source, /background_effect_mask_confidence_low/);
assert.match(source, /background_effect_model_sha_mismatch/);
assert.match(source, /temporal_reset_frame_indices/);
assert.match(source, /replacement_image/);
assert.doesNotMatch(source, /http[s]?:\/\//);
assert.match(server, /\/render\/background-effect/);
assert.match(server, /x-forge-render-evidence/);
console.log("forge-ffmpeg background-effects renderer contract tests passed");

process.env.FORGE_FFMPEG_DISABLE_LISTEN = "1";
const { unpackBackgroundRender } = await import("./server.mjs");
function envelope(offset = 0) {
  const header = Buffer.from(JSON.stringify({
    lengths: [1, 1, 0], plan: {}, timeline: { images: [], layers: [], clips: [{ asset: -1, start: 0, end: 30, offset }] },
  }));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(header.length);
  return Buffer.concat([size, header, Buffer.from([1, 2])]);
}
assert.deepEqual(unpackBackgroundRender(envelope()).parts, [1, 1, 0]);
assert.throws(() => unpackBackgroundRender(envelope(-1)), /Invalid background/);
assert.throws(() => unpackBackgroundRender(envelope().subarray(0, -1)), /Invalid background/);
assert.throws(() => unpackBackgroundRender(Buffer.concat([envelope(), envelope()])), /Invalid background/);
