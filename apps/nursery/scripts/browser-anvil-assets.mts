import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isolateDisposableHtml } from "./browser-disposable-isolation.mts";

// Read only these public Git blobs, once, before the disposable server starts.
// A URL never selects a Git object, file, working tree or fallback filesystem.
const assets = [
  "teleprompter_pro.html", "teleprompter_pro.css", "manifest.json", "index.js",
  "adapters/obsBridge.js", "adapters/obs.js", "adapters/bridge.js", "adapters/hotkey.js",
  "assets/anvil-favicon.png", "assets/anvil_teleprompter_logo.png", "assets/watermark.png",
  "features/scroll-router.js", "index-hooks/asr.js", "hud/debug.js", "recorders.js",
  "speech/matcher.js", "speech/matcher.real.js", "speech/orchestrator.js",
  "speech/orchestrator.real.js", "speech/recognizer.js", "speech/recognizer.real.js",
] as const;
const types = new Map([
  ["html", "text/html; charset=utf-8"], ["css", "text/css"], ["json", "application/json"],
  ["js", "text/javascript"], ["png", "image/png"],
]);

export function disposableAnvilAssets(candidate: string) {
  assert.match(candidate, /^[0-9a-f]{40}$/);
  const options = { timeout: 10000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 };
  assert.equal(execFileSync("git", ["rev-parse", "HEAD"], options).toString().trim(), candidate);
  const input = assets.map(name => candidate + ":apps/nursery/public/anvil/" + name + "\n").join("");
  const data = execFileSync("git", ["--no-replace-objects", "cat-file", "--batch"], { ...options, input });
  const responses = new Map<string, { body: Buffer; type: string }>();
  let offset = 0;
  for (const name of assets) {
    const end = data.indexOf(10, offset);
    assert(end > offset && end - offset < 80);
    const match = /^[a-f0-9]{40} blob ([1-9][0-9]*)$/.exec(data.toString("ascii", offset, end));
    assert(match);
    const size = Number(match[1]);
    assert(size <= 8 * 1024 * 1024);
    const bytes = data.subarray(end + 1, end + 1 + size);
    offset = end + 1 + size;
    assert.equal(data[offset++], 10);
    const type = types.get(name.split(".").pop()!);
    assert(type);
    const body = name.endsWith(".html") ? Buffer.from(isolateDisposableHtml(bytes.toString("utf8"))) : bytes;
    responses.set("/anvil/" + name, { body, type });
  }
  assert.equal(offset, data.length);
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const asset = responses.get((req.url ?? "").split("?")[0]);
    if (!asset) return next(); // Existing namespace guard denies every other Anvil path.
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": asset.type, "Content-Length": asset.body.length,
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : asset.body);
  };
}
