import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, mkdtemp, rm, writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type Plugin } from "vite";
import { chromium } from "playwright";

test("production playback source effects verify local bytes, reject stale identity and recover to cloud", async () => {
  const fixture = Buffer.from((await readFile(new URL("./fixtures/hammer-playback-spoken.webm.base64", import.meta.url), "utf8")).trim(), "base64");
  let origin = "";
  let mediaRequests = 0;
  let receiptRequests = 0;
  let holdReceipt = false;
  let releaseReceipt: (() => void) | null = null;
  const plugin: Plugin = { name: "disposable-local-playback", configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (request.url?.endsWith("/hammer/playable-media")) {
        receiptRequests++;
        response.setHeader("content-type", "application/json");
        const sendReceipt = () => response.end(JSON.stringify({ ok: true, data: { canonical_recording_id: "fixture-recording", recording_revision_id: "fixture-revision",
          source_sha256: "b2ae8de86c34f29650d162c099a9cd6b3aacc63ea70cb21af05538387126726e", byte_size: fixture.length, duration_ms: 2528,
          content_type: "video/webm", media_id: "disposable", media_path: "recordings/fixture.webm", url: `${origin}/fixture-media.webm`, expires_at: new Date(Date.now() + 3_600_000).toISOString() } }));
        if (holdReceipt) releaseReceipt = () => { holdReceipt = false; sendReceipt(); }; else sendReceipt();
        return;
      }
      if (request.url !== "/fixture-media.webm") { next(); return; }
      mediaRequests++;
      const start = Number(request.headers.range?.match(/^bytes=(\d+)-/)?.[1] ?? 0);
      response.statusCode = request.headers.range ? 206 : 200;
      response.setHeader("content-type", "video/webm"); response.setHeader("accept-ranges", "bytes"); response.setHeader("cache-control", "no-store");
      if (request.headers.range) response.setHeader("content-range", `bytes ${start}-${fixture.length - 1}/${fixture.length}`);
      response.setHeader("content-length", fixture.length - start); response.end(fixture.subarray(start));
    });
  } };
  const cacheRoot = await mkdtemp(join(tmpdir(), "forge-local-playback-"));
  const server = await createServer({ cacheDir: cacheRoot, optimizeDeps: { exclude: ["@noble/hashes"] }, root: fileURLToPath(new URL("../../..", import.meta.url)), configFile: false, logLevel: "error", plugins: [plugin], server: { host: "127.0.0.1", port: 0 } });
  await server.listen(); const address = server.httpServer!.address(); assert.ok(address && typeof address !== "string"); origin = `http://127.0.0.1:${address.port}`;
  const browser = await chromium.launch({ headless: true }); const page = await browser.newPage({ serviceWorkers: "block" });
  const cdp = await page.context().newCDPSession(page); await cdp.send("Network.enable"); await cdp.send("Network.setBlockedURLs", { urls: ["https://*"] });
  let stage = "cloud_initial";
  type Transfer = { stage: string; kind: "media" | "metadata"; range: string | null; status?: number; cached?: boolean; contentRange?: string; bytes?: number };
  const requestStages = new Map<string, Transfer>(); const transfers: Transfer[] = [];
  cdp.on("Network.requestWillBeSent", (event) => {
    const kind = event.request.url.endsWith("/fixture-media.webm") ? "media" : event.request.url.endsWith("/hammer/playable-media") ? "metadata" : null;
    if (kind) requestStages.set(event.requestId, { stage, kind, range: event.request.headers.Range ?? null });
  });
  cdp.on("Network.responseReceived", (event) => {
    const entry = requestStages.get(event.requestId);
    if (entry) Object.assign(entry, { status: event.response.status, cached: event.response.fromDiskCache || false, contentRange: event.response.headers["Content-Range"] });
  });
  cdp.on("Network.loadingFinished", (event) => { const entry = requestStages.get(event.requestId); if (entry) transfers.push({ ...entry, bytes: event.encodedDataLength }); });
  await page.addInitScript(() => {
    localStorage.setItem("forge-auth", JSON.stringify({ access_token: "disposable-test-token" }));
    const state = { created: [] as string[], revoked: [] as string[] };
    Object.assign(window, { localUrlEvidence: state });
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (value) => { const url = create(value); state.created.push(url); return url; };
    URL.revokeObjectURL = (url) => { state.revoked.push(url); revoke(url); };
  });
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message)); page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  try {
    await page.goto(`${origin}/apps/nursery/tests/fixtures/hammer-local-playback-harness.html`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
    assert.equal(await page.getByTestId("source-kind").textContent(), "canonical_signed");
    await page.waitForLoadState("networkidle");
    const cloudCount = mediaRequests;
    stage = "verified_local";
    const choose = () => page.locator('input[type="file"]').setInputFiles({ name: "fixture.webm", mimeType: "video/webm", buffer: fixture });
    await choose(); await page.getByRole("status").filter({ hasText: "Playing verified local" }).waitFor();
    await page.waitForFunction(() => document.querySelector("video")!.currentSrc.startsWith("blob:") && document.querySelector("video")!.readyState >= 2);
    assert.equal(await page.getByTestId("source-kind").textContent(), "verified_local");
    for (const time of [0, 1.8, .2]) {
      await page.locator("video").evaluate(async (video, target) => { video.currentTime = target; await video.play(); }, time);
      await page.waitForTimeout(200);
      await page.locator("video").evaluate((video) => video.pause());
    }
    assert.equal(mediaRequests, cloudCount, "local selection and seeks must not retrieve cloud media");
    assert.equal(transfers.filter((entry) => entry.stage === "verified_local" && entry.kind === "media").length, 0);

    stage = "rejection_and_cleanup_tests";
    await page.locator('input[type="file"]').setInputFiles({ name: "wrong.webm", mimeType: "video/webm", buffer: Buffer.from("wrong-size") });
    await page.getByRole("status").filter({ hasText: "size does not match" }).waitFor();
    const changed = Buffer.from(fixture); changed[100] ^= 1;
    await page.locator('input[type="file"]').setInputFiles({ name: "changed.webm", mimeType: "video/webm", buffer: changed });
    await page.getByRole("status").filter({ hasText: "SHA-256 does not match" }).waitFor();
    await choose(); await page.getByRole("status").filter({ hasText: "Playing verified local" }).waitFor();
    await page.getByRole("button", { name: "Change revision" }).click();
    await page.getByRole("status").filter({ hasText: "Recording or revision changed" }).waitFor();
    await choose(); await page.getByRole("status").filter({ hasText: "did not match" }).waitFor();
    await page.getByRole("button", { name: "Change revision" }).click();
    await choose(); await page.getByRole("status").filter({ hasText: "Playing verified local" }).waitFor();
    const diskFile = join(cacheRoot, "disposable-recording.webm");
    await writeFile(diskFile, fixture);
    holdReceipt = true;
    await page.locator('input[type="file"]').setInputFiles(diskFile);
    await page.waitForFunction(() => document.querySelector('[role="status"]')?.textContent?.includes("Verifying"));
    for (let attempt = 0; !releaseReceipt && attempt < 100; attempt++) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(releaseReceipt, "hash must finish before simulating a missing backing file");
    await unlink(diskFile);
    (releaseReceipt as () => void)();
    await page.getByRole("status").filter({ hasText: "became inaccessible" }).waitFor();
    assert.equal(mediaRequests, cloudCount, "errors must offer cloud, not silently load another source");
    stage = "cloud_fallback";
    await page.getByRole("button", { name: "Use cloud playback" }).click();
    await page.waitForFunction(() => document.querySelector("video")!.currentSrc.endsWith("/fixture-media.webm") && document.querySelector("video")!.readyState >= 2);
    await page.locator("video").evaluate((video) => video.play()); await page.waitForTimeout(200);
    assert.ok(receiptRequests > 1, "cloud fallback rechecks canonical authority"); assert.equal(await page.getByTestId("source-kind").textContent(), "canonical_signed");
    stage = "unmount_cleanup";
    await choose(); await page.getByRole("status").filter({ hasText: "Playing verified local" }).waitFor();
    await page.getByRole("button", { name: "Close playback" }).click();
    const urls = await page.evaluate(() => (window as typeof window & { localUrlEvidence: { created: string[]; revoked: string[] } }).localUrlEvidence);
    assert.ok(urls.created.length >= 3 && urls.created.every((url) => urls.revoked.includes(url)), "all selected-file URLs must be released");
    console.log("Local playback HTTP evidence", JSON.stringify({ fixtureBytes: fixture.length, transfers, mediaRequests, receiptRequests, providerBillingMeasured: false }));
  } catch (error) { throw new Error(`${error instanceof Error ? error.stack : String(error)}\n${errors.join("\n")}\n${await page.locator("body").innerText()}`); } finally { await browser.close(); await server.close(); await rm(cacheRoot, { recursive: true, force: true }); }
});
