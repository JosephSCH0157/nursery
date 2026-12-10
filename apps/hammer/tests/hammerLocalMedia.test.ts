import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { hashLocalMedia } from "../src/media/hashLocalMedia";
import { verifyLocalMedia, type LocalMediaIdentity } from "../src/media/verifyLocalMedia";
import type { HammerCanonicalPlayableMedia } from "../src/lib/hammerSourceDeskMediaApi";

const bytes = new Uint8Array(2 * 1024 * 1024 + 71).map((_, index) => index % 251);
const digest = createHash("sha256").update(bytes).digest("hex");
const identity: LocalMediaIdentity = { workspaceId: "workspace", workpieceId: "workpiece", canonicalRecordingId: "recording", recordingRevisionId: "revision", sourceSha256: digest, byteSize: bytes.length, durationMs: 2500 };
const receipt: HammerCanonicalPlayableMedia = { ...identity, url: "https://unused.invalid/media", contentType: "video/webm", expiresAt: "2099-01-01T00:00:00Z", mediaId: "media", mediaPath: "recordings/test.webm" };
const signal = () => new AbortController().signal;
const deps = { hash: (file: File) => hashLocalMedia(file), receipt: async () => receipt };

test("bounded incremental hashing agrees with independent SHA-256 across chunk boundaries", async () => {
  const progress: number[] = [];
  assert.equal(await hashLocalMedia(new Blob([bytes]), (n) => progress.push(n)), digest);
  assert.deepEqual(progress, [1048576, 2097152, bytes.length]);
  assert.equal(await hashLocalMedia(new Blob([])), createHash("sha256").digest("hex"));
});
test("matching file preserves canonical identity and duration", async () => {
  const result = await verifyLocalMedia(new File([bytes], "test.webm"), identity, signal(), () => {}, deps);
  assert.deepEqual(result, { canonicalRecordingId: "recording", recordingRevisionId: "revision", sourceSha256: digest, durationSec: 2.5 });
});
test("wrong size is rejected before any hash or authority request", async () => {
  await assert.rejects(verifyLocalMedia(new File(["wrong"], "test.webm"), identity, signal(), () => {}, {
    hash: async () => { assert.fail("must not hash"); }, receipt: async () => { assert.fail("must not fetch"); },
  }), /size/);
});
test("same-size changed file fails integrity", async () => {
  const changed = bytes.slice(); changed[100] ^= 1;
  await assert.rejects(verifyLocalMedia(new File([changed], "test.webm"), identity, signal(), () => {}, deps), /SHA-256/);
});
test("wrong recording, revision, hash, byte count and contradictory duration receipts are rejected", async () => {
  for (const patch of [{ canonicalRecordingId: "other" }, { recordingRevisionId: "other" }, { sourceSha256: "a".repeat(64) }, { byteSize: 1 }, { durationMs: 9000 }]) {
    await assert.rejects(verifyLocalMedia(new File([bytes], "test.webm"), identity, signal(), () => {}, { ...deps, receipt: async () => ({ ...receipt, ...patch }) }));
  }
});
test("read errors and cancelled work cannot authorize a local source", async () => {
  await assert.rejects(verifyLocalMedia(new File([bytes], "test.webm"), identity, signal(), () => {}, { ...deps, hash: async () => { throw new DOMException("File unavailable", "NotReadableError"); } }), /unavailable/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(verifyLocalMedia(new File([bytes], "test.webm"), identity, controller.signal, () => {}, deps), { name: "AbortError" });
});

test("cancellation during hashing prevents metadata lookup and source acceptance", async () => {
  const controller = new AbortController();
  let finish: (hash: string) => void = () => {};
  const pending = verifyLocalMedia(new File([bytes], "test.webm"), identity, controller.signal, () => {}, {
    hash: () => new Promise((resolve) => { finish = resolve; }),
    receipt: async () => { assert.fail("cancelled verification must not read authority"); },
  });
  controller.abort(); finish(digest);
  await assert.rejects(pending, { name: "AbortError" });
});
