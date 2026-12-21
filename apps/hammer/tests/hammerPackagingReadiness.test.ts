import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { verifiedPackageSeconds } from "../src/editor/hammerPackagingTiming";

test("registered timing requires matching byte length, digest and valid duration", async () => {
  const bytes = Uint8Array.from([1, 2, 3]).buffer;
  const contentHash = createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
  const file = { bytes: bytes.byteLength, contentHash, durationMs: 7168 };
  assert.equal(await verifiedPackageSeconds(file, bytes), 7.168);
  await assert.rejects(verifiedPackageSeconds(file, bytes.slice(1)));
  await assert.rejects(verifiedPackageSeconds(file, Uint8Array.from([3, 2, 1]).buffer));
  for (const durationMs of [undefined, 0, -10, Infinity, NaN, 0.001]) {
    await assert.rejects(verifiedPackageSeconds({ ...file, durationMs }, bytes));
  }
});
