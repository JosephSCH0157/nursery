import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { act, createElement, Fragment, useState } from "react";
import { useHammerWorkspaceShellSourceDeskPreviews } from "../src/editor/hammerWorkspaceShellSourceDeskPreviews";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { hashLocalMediaInWorker } from "../src/media/verifyLocalMedia";
import { useHammerLocalPlayback, type HammerLocalPlayback } from "../src/editor/useHammerLocalPlayback";
import { HammerLocalPlaybackControl } from "../src/editor/HammerLocalPlaybackControl";
import { HammerAudibleMedia } from "../src/editor/HammerAudibleMedia";
import type { MediaRef } from "../../../packages/contracts/hammer/media-resolver.contract";

type WorkerReply = { bytes?: number; hash?: string; error?: string };
class ControlledWorker {
  static instances: ControlledWorker[] = [];
  static postingError: Error | null = null;
  onmessage: ((event: MessageEvent<WorkerReply>) => void) | null = null;
  onerror: (() => void) | null = null;
  terminated = 0;
  file: File | null = null;
  constructor(url: URL, options: WorkerOptions) {
    assert.ok(url.pathname.endsWith("hashLocalMedia.worker.ts"));
    assert.equal(options.type, "module");
    ControlledWorker.instances.push(this);
  }
  postMessage(file: File) {
    if (ControlledWorker.postingError) throw ControlledWorker.postingError;
    this.file = file;
  }
  terminate() { this.terminated++; }
  reply(data: WorkerReply) { this.onmessage?.({ data } as MessageEvent<WorkerReply>); }
}
function latestWorker() {
  const worker = ControlledWorker.instances.at(-1);
  assert.ok(worker);
  return worker;
}
function installGlobals(values: Record<string, unknown>) {
  const previous = Object.entries(values).map(([key, value]) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    return { key, descriptor };
  });
  return () => {
    for (const { key, descriptor } of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  };
}
const file = new File(["disposable original bytes"], "original.webm");
const digest = createHash("sha256").update("disposable original bytes").digest("hex");

test("worker verification forwards progress and releases resources on completion, cancellation and errors", async () => {
  const restore = installGlobals({ Worker: ControlledWorker });
  ControlledWorker.instances = [];
  try {
    const controller = new AbortController();
    const progress: number[] = [];
    const pending = hashLocalMediaInWorker(file, controller.signal, (bytes) => progress.push(bytes));
    const worker = latestWorker();
    assert.equal(worker.file, file);
    worker.reply({ bytes: 0 }); worker.reply({ bytes: file.size }); worker.reply({ hash: digest });
    assert.equal(await pending, digest);
    assert.deepEqual(progress, [0, file.size]);
    assert.equal(worker.terminated, 1);
    controller.abort();
    assert.equal(worker.terminated, 1, "settlement removes the abort listener");

    const alreadyAborted = new AbortController(); alreadyAborted.abort();
    const count = ControlledWorker.instances.length;
    await assert.rejects(hashLocalMediaInWorker(file, alreadyAborted.signal, () => {}), { name: "AbortError" });
    assert.equal(ControlledWorker.instances.length, count, "pre-cancellation creates no worker");

    const cancellation = new AbortController();
    const cancelled = hashLocalMediaInWorker(file, cancellation.signal, () => {});
    const cancelledWorker = latestWorker();
    cancellation.abort();
    await assert.rejects(cancelled, { name: "AbortError" });
    assert.equal(cancelledWorker.terminated, 1);
    cancelledWorker.reply({ hash: digest }); // A queued message cannot reverse rejection.

    for (const failure of ["read", "runtime", "post"] as const) {
      ControlledWorker.postingError = failure === "post" ? new DOMException("File inaccessible", "DataCloneError") : null;
      const failed = hashLocalMediaInWorker(file, new AbortController().signal, () => {});
      const failedWorker = latestWorker();
      if (failure === "read") failedWorker.reply({ error: "File became unreadable" });
      if (failure === "runtime") failedWorker.onerror?.();
      await assert.rejects(failed, failure === "read" ? /unreadable/ : failure === "runtime" ? /could not run/ : /inaccessible/);
      assert.equal(failedWorker.terminated, 1);
    }
  } finally {
    ControlledWorker.postingError = null;
    restore();
  }
});

test("overlapping Source Desk loads release discarded results and retain mounted media until replacement", async () => {
  const dom = new JSDOM('<div id="app"></div>', { url: "http://localhost" });
  const restore = installGlobals({ window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = dom.window.document.getElementById("app")!;
  const root = createRoot(container);
  const pending: Array<(url: string) => void> = [];
  const revoke = URL.revokeObjectURL;
  const releases: Array<[string, string | null]> = [];
  URL.revokeObjectURL = url => releases.push([url, container.querySelector("video")?.getAttribute("src") ?? null]);
  function Fixture({ revision }: { revision: number }) {
    const [urls, setUrls] = useState<Record<string, string>>({});
    const [failures, setFailures] = useState<Record<string, true>>({});
    useHammerWorkspaceShellSourceDeskPreviews({
      workpieceId: "fixture", previewPaths: ["a"], requestedPreviewPathCount: 1,
      fetchKey: String(revision), maxItems: 1, concurrency: 1,
      loadWorkpieceMediaPreviewUrl: () => new Promise<string>(resolve => pending.push(resolve)),
      readHammerMediaPreviewErrorDiagnostics: () => null,
      normalizeWorkpieceRelativePath: (_, path) => path,
      setPreviewUrls: setUrls, setPreviewFailures: setFailures, previewFailures: failures, previewUrls: urls,
    });
    return createElement("video", { src: urls.a });
  }
  const render = (key: string, revision: number) => act(async () => root.render(createElement(Fixture, { key, revision })));
  try {
    await render("first", 1);
    await render("first", 2);
    await act(async () => pending[1]!("blob:current"));
    await act(async () => pending[0]!("blob:stale"));
    assert.deepEqual(releases, [["blob:stale", "blob:current"]]);
    await render("second", 3);
    assert.deepEqual(releases[1], ["blob:current", null]);
    await act(async () => pending[2]!("blob:next"));
    await act(async () => root.render(null));
    assert.deepEqual(releases[2], ["blob:next", null]);
    assert.equal(releases.length, 3);
  } finally {
    await act(async () => root.unmount());
    URL.revokeObjectURL = revoke;
    restore();
    dom.window.close();
  }
});

test("mounted local selection verifies authority, exposes explicit recovery, and revokes owned URLs", async () => {
  const dom = new JSDOM('<div id="app"></div>', { url: "http://localhost" });
  const restore = installGlobals({ window: dom.window, document: dom.window.document,
    localStorage: dom.window.localStorage, HTMLMediaElement: dom.window.HTMLMediaElement,
    Worker: ControlledWorker, IS_REACT_ACT_ENVIRONMENT: true });
  const originalFetch = globalThis.fetch;
  const createUrl = URL.createObjectURL, revokeUrl = URL.revokeObjectURL;
  const created: string[] = [], revoked: string[] = [], requests: string[] = [];
  URL.createObjectURL = (blob) => { assert.equal(blob, file); const url = `blob:verified-${created.length}`; created.push(url); return url; };
  URL.revokeObjectURL = (url) => { revoked.push(url); };
  dom.window.localStorage.setItem("forge-auth", "disposable-fixture-token");
  globalThis.fetch = async (input, init) => {
    requests.push(String(input));
    assert.ok(String(input).endsWith("/hammer/playable-media"), "only authority metadata is requested");
    assert.equal(init?.method, "POST");
    const request = JSON.parse(String(init?.body)) as Record<string, string>;
    assert.equal(request.source_sha256, digest);
    return new Response(JSON.stringify({ ok: true, data: { ...request, byte_size: file.size, duration_ms: 2500,
      media_id: "fixture", media_path: "recordings/fixture.webm", content_type: "video/webm",
      url: "https://unused.invalid/media", expires_at: "2099-01-01T00:00:00Z" } }), { status: 200 });
  };
  const media: MediaRef = { media_id: "fixture", kind: "recording_video", source_hint: "cloud",
    local_relpath: "recordings/fixture.webm", byte_size: file.size, sha256: digest, duration_ms: 2500 };
  const state: { current: HammerLocalPlayback | null } = { current: null };
  function Harness({ revision = "revision", mediaRef = media }: { revision?: string; mediaRef?: MediaRef | null }) {
    const playback = useHammerLocalPlayback({ workspaceId: "workspace", workpieceId: "workpiece",
      canonicalRecordingId: "recording", recordingRevisionId: revision, mediaRef });
    state.current = playback;
    return createElement(Fragment, null, createElement(HammerLocalPlaybackControl, { playback }),
      createElement(HammerAudibleMedia, { src: playback.source?.url }));
  }
  const local = () => { assert.ok(state.current); return state.current; };
  const container = dom.window.document.getElementById("app")!;
  const root = createRoot(container);
  let mounted = true;
  const render = async (revision = "revision", mediaRef: MediaRef | null = media) => {
    await act(async () => { root.render(createElement(Harness, { revision, mediaRef })); });
  };
  const select = async () => {
    const input = container.querySelector("input")!;
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new dom.window.Event("change", { bubbles: true })); });
    assert.equal(input.value, "", "the same file can be selected again");
    return latestWorker();
  };
  const complete = async (worker: ControlledWorker) => {
    await act(async () => { worker.reply({ hash: digest }); await new Promise<void>((resolve) => setImmediate(resolve)); });
  };
  const cloud = async () => {
    const button = container.querySelector("button")!;
    assert.equal(button.textContent, "Use cloud playback");
    await act(async () => { button.click(); });
    assert.equal(local().mode, "cloud"); assert.equal(local().source, null);
  };
  try {
    await render("revision", null);
    assert.equal(container.querySelector("input"), null, "incomplete canonical identity cannot offer selection");
    await render();
    assert.equal(local().mode, "cloud"); assert.equal(requests.length, 0);
    const worker = await select();
    assert.equal(local().mode, "verifying"); assert.equal(created.length, 0); assert.equal(requests.length, 0);
    await act(async () => { worker.reply({ bytes: file.size / 2 }); });
    assert.equal(container.querySelector("progress")?.value, 0.5);
    await complete(worker);
    assert.equal(local().mode, "local"); assert.equal(local().source?.kind, "verified_local");
    assert.equal(local().source?.authority?.recordingRevisionId, "revision");
    assert.equal(local().source?.authority?.sourceSha256, digest);
    assert.equal(local().source?.authority?.durationSec, 2.5);
    assert.equal(requests.length, 1);
    const video = container.querySelector("video")!;
    assert.equal(video.crossOrigin, "anonymous"); assert.equal(video.getAttribute("src"), created[0]);
    const unrelated = dom.window.document.createElement("video"); unrelated.src = "blob:unrelated"; container.append(unrelated);
    await act(async () => { unrelated.dispatchEvent(new dom.window.Event("error")); });
    assert.equal(local().mode, "local"); assert.deepEqual(revoked, []);
    unrelated.remove();
    await act(async () => { video.dispatchEvent(new dom.window.Event("error")); });
    assert.equal(local().mode, "error"); assert.equal(local().source, null);
    assert.match(container.textContent ?? "", /inaccessible/); assert.deepEqual(revoked, [created[0]]);
    assert.equal(requests.length, 1, "failure does not silently download cloud media");
    await cloud();

    await complete(await select());
    await render("next-revision");
    assert.equal(local().mode, "error"); assert.equal(local().source, null);
    assert.match(local().message, /revision changed/); assert.deepEqual(revoked, created);
    await cloud();

    const cancelled = await select();
    await cloud();
    assert.equal(cancelled.terminated, 1);
    await complete(cancelled);
    assert.equal(local().mode, "cloud"); assert.equal(requests.length, 2);

    const stale = await select();
    await render("third-revision");
    assert.equal(stale.terminated, 1);
    await complete(stale);
    assert.equal(local().mode, "error"); assert.equal(requests.length, 2);
    await cloud();

    const mismatch = await select();
    await act(async () => { mismatch.reply({ hash: "a".repeat(64) }); });
    assert.equal(local().mode, "error"); assert.match(local().message, /SHA-256/);
    assert.equal(requests.length, 2); assert.equal(created.length, 2);
    await cloud();

    await complete(await select());
    assert.equal(local().source?.authority?.recordingRevisionId, "third-revision");
    await act(async () => { root.unmount(); }); mounted = false;
    assert.deepEqual(revoked, created, "unmount releases every owned URL exactly once");
    assert.ok(ControlledWorker.instances.every((w) => w.terminated >= 1));
  } finally {
    if (mounted) await act(async () => { root.unmount(); });
    globalThis.fetch = originalFetch; URL.createObjectURL = createUrl; URL.revokeObjectURL = revokeUrl;
    restore(); dom.window.close();
  }
});
