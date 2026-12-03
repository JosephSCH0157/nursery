import assert from "node:assert/strict";
import { prepareRecordingDownload } from "../src/lib/recordingDownload";
import type { tongsFetch } from "../src/lib/tongsFetch";

const target = { workspaceId: "workspace", workpieceId: "episode" };
const receipt = { download_filename: "Florida Oranges.webm", url: "https://storage.example/original?token=private&download=Florida%20Oranges.webm", byte_size: 100, source_sha256: "a".repeat(64) };
const requests: Array<{ url: string; options: RequestInit }> = [];
const authorized = (async (url: string, options: RequestInit) => {
  requests.push({ url, options }); return Response.json({ data: receipt });
}) as typeof tongsFetch;
let cancelled = false;
const ranged: typeof fetch = async (_input, init) => {
  assert.equal(new Headers(init?.headers).get("Range"), "bytes=0-0");
  return new Response(new ReadableStream({ cancel() { cancelled = true; } }), { status: 206, headers: { "content-range": "bytes 0-0/100" } });
};
const r = await prepareRecordingDownload(target, authorized, ranged);
assert.equal(r.filename, "Florida Oranges.webm");
assert.equal(r.sha256, receipt.source_sha256);
assert.ok(cancelled, "The preflight stream must be cancelled rather than buffered");
assert.equal(requests[0]?.options.method, "GET");
assert.match(requests[0]!.url, /\/recording-download$/);
let mediaRequests = 0;
await assert.rejects(prepareRecordingDownload(target, (async () => Response.json({ error: { message: "Workspace access denied" } }, { status: 403 })) as typeof tongsFetch,
  async () => { mediaRequests++; throw new Error("must not contact storage"); }), /Workspace access denied/);
assert.equal(mediaRequests, 0);
await assert.rejects(prepareRecordingDownload(target, authorized, async () => new Response(null, { status: 404 })), /unavailable.*404/);
await assert.rejects(prepareRecordingDownload(target, authorized, async () => new Response(null, { status: 206, headers: { "content-range": "bytes 0-0/101" } })), /size does not match/);
await assert.rejects(prepareRecordingDownload(target, (async () => Response.json({ data: { ...receipt, byte_size: null } })) as typeof tongsFetch, ranged), /identity or size/);
console.log("Original recording download tests passed: authorization, byte range, cancellation, missing bytes, and size mismatch.");
