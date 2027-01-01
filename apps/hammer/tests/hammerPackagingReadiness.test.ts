import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { beginPackageSelection, verifiedPackageSeconds, resolvePackageLength } from "../src/editor/hammerPackagingTiming";

test("latest explicit trim supersedes pending placement, even for the same file", () => {
  const requests = new Map<string, object>();
  const original = beginPackageSelection(requests, "intro", true);
  const outro = beginPackageSelection(requests, "outro", false);
  const full = beginPackageSelection(requests, "intro", false);
  const trim = beginPackageSelection(requests, "intro", false);
  assert.ok(trim && full && original && outro);
  assert.equal(beginPackageSelection(requests, "intro", true), null);
  assert.notEqual(requests.get("intro"), original);
  assert.notEqual(requests.get("intro"), full);
  assert.equal(requests.get("intro"), trim);
  assert.equal(requests.get("outro"), outro);
});

test("registered timing requires matching byte length, digest and valid duration", async () => {
  const bytes = Uint8Array.from([1, 2, 3]).buffer;
  const contentHash = createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
  const file = { bytes: bytes.byteLength, contentHash, durationMs: 7168 };
  assert.equal(await verifiedPackageSeconds(file, bytes), 7.168);
  await assert.rejects(verifiedPackageSeconds(file, bytes.slice(1)));
  await assert.rejects(verifiedPackageSeconds(file, Uint8Array.from([3, 2, 1]).buffer));
  const url = URL.createObjectURL(new Blob([bytes]));
  try {
    const controller = new AbortController();
    const delayed = new Promise<typeof file>(resolve => setImmediate(() => resolve(file)));
    assert.equal(await resolvePackageLength(url, delayed, controller.signal, false), 7.168);
    await assert.rejects(resolvePackageLength(url, Promise.resolve(null), controller.signal, false), /registration/);
    await assert.rejects(resolvePackageLength(url, Promise.resolve({ ...file, contentHash: "0".repeat(64) }),
      controller.signal, true), /content mismatch/);
    controller.abort();
    await assert.rejects(resolvePackageLength(url, delayed, controller.signal, false), /abort/i);
  } finally { URL.revokeObjectURL(url); }
  for (const durationMs of [undefined, 0, -10, Infinity, NaN, 0.001]) {
    await assert.rejects(verifiedPackageSeconds({ ...file, durationMs }, bytes));
  }
});
