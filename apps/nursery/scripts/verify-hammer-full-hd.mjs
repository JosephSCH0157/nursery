// Independent checks on the three synthetic masters saved by hammer-long-form.mts.
// No app session, worker or external media required.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const fixture = process.argv[2];
assert.match(fixture, /^hammer-rehearsal-[0-9]+$/);
const base = fileURLToPath(new URL("../node_modules/" + fixture + "/", import.meta.url));
const videoWidth = 1920;
const fps = 30;

function decode(file, seconds, args) {
  return execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-xerror", "-ss", String(seconds),
    "-protocol_whitelist", "file,pipe", "-i", file, ...args, "pipe:1"], { maxBuffer: 8 * 1024 * 1024 });
}

function scan(file, frame, length, y) {
  const bytes = decode(file, frame / fps, ["-an", "-frames:v", String(length), "-vf",
    "crop=1920:2:0:" + y, "-pix_fmt", "rgb24", "-f", "rawvideo"]);
  assert.equal(bytes.length, length * videoWidth * 6);
  return (n, x, channel) => bytes[(2 * n * videoWidth + x) * 3 + channel];
}

function checkTone(file, time, expected) {
  const pcm = decode(file, time, ["-vn", "-ac", "1", "-ar", "48000", "-t", "0.100", "-f", "s16le"]);
  assert.equal(pcm.length, 9600);
  const magnitude = frequency => Math.hypot(...[Math.sin, Math.cos].map(fn => {
    let sum = 0;
    for (let i = 0; i < 4800; ++i) sum += pcm.readInt16LE(i * 2) * fn(2 * Math.PI * frequency * i / 48000);
    return sum / 4800;
  }));
  const signal = magnitude(expected);
  assert.ok(signal > 300 && [400, 600, 900].every(hz => hz === expected || magnitude(hz) < signal / 10),
    file + " at " + time + " expected " + expected + " Hz");
}

const cases = [["legacy-A", 420, 6, 30], ["legacy-B", 300, 7.168, 3], ["current", 360, 7.168, 4]];
const selected = process.argv[3];
if (selected) assert.ok(cases.some(([name]) => name === selected));
for (const [name, seconds, intro, layers] of cases) {
  if (selected && name !== selected) continue;
  const file = base + name + ".mp4";
  const start = Math.round(intro * fps);
  const seam = seconds * fps / 2;
  const end = start + seconds * fps - 18;
  for (const [boundary, before, after] of [[start, 2, 0], [end, 1, 2]]) {
    const pixel = scan(file, boundary - 1, 2, 540);
    assert.ok(pixel(0, 960, before) > 215 && pixel(1, 960, after) > 215, name + " bookend");
  }
  for (const audio of [file, base + name + "-standalone.wav"]) {
    for (const [at, hz] of [[intro - .2, 600], [intro + .1, 400], [end / fps - .2, 900], [end / fps + .1, 600]])
      checkTone(audio, at, hz);
  }
  const join = scan(file, start + seam - 20, 23, 540);
  for (let i = 0; i < 18; i++) {
    const incoming = 255 * i / 17;
    assert.ok(Math.abs(join(i + 2, 960, 1) - incoming) < 10 &&
      Math.abs(join(i + 2, 960, 0) - (255 - incoming)) < 10, name + " dissolve " + i);
  }
  // FFmpeg overlay numbers the first camera frame 1. A white marker moves
  // 12 pixels per frame. At the final blend frame the incoming head is opaque.
  const marker = scan(file, start + seam - 21, 27, 880);
  for (const index of [0, 1, 2, 3, 20, 21, 22, 23, 24, 25, 26]) {
    const sourceFrame = seam - 21 + index + (index >= 20 ? 18 : 0);
    const expected = (sourceFrame + 1) * 12 % 1740;
    let first = 0;
    while (first < videoWidth && marker(index, first, 2) < 180) first++;
    assert.ok(Math.abs(first - expected) <= 3, name + " source frame " + sourceFrame + " marker " + first + " vs " + expected);
  }
  // Probe every simultaneous pair, including the final two B-roll positions.
  for (let i = 0; i < layers; i += 2) {
    const line = scan(file, start + (12 + 10 * (i / 2)) * fps, 1, 156);
    for (let k = i; k < Math.min(layers, i + 2); k++) {
      const x = k % 2 ? 1632 : 288;
      assert.ok(line(0, x, k < layers - 2 ? 2 : 1) > 190, name + " visual " + k);
    }
    assert.ok(line(0, 960, 0) > 210 && line(0, 960, 1) < 25, name + " presenter region");
  }
  console.log("PASS", name, "bookends, soundtracks, all dissolve frames, moving source continuity and", layers, "placements");
}
