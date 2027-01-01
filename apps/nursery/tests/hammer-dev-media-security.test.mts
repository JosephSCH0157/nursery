import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { once } from "node:events";
import { randomUUID, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createHammerDevMediaMiddleware } from "../scripts/mw-hammer-dev-media.ts";
import { RecordingAccessError, recordingSelector, recordingRelativePath } from "../scripts/hammer-dev-media-guard.ts";

// Every request, link target, and deletion in this suite is a generated fixture.
// It deliberately never uses a real repository administration or inspection path.
const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const fixtureParent = path.join(workspace, "artifacts", "tmp");
const runId = randomUUID();
const fixture = path.join(fixtureParent, `hammer-dev-media-security-${runId}`);
const media = path.join(fixture, "media");
const outside = path.join(fixture, "elsewhere");
const validBytes = Buffer.from("SYNTHETIC-MEDIA-0123456789");
const deniedBytes = Buffer.from("SYNTHETIC-OUTSIDE-CANARY-DO-NOT-SERVE");
const hash = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
let fixtureIdentity: { device: bigint; inode: bigint } | undefined;

async function noReparseAncestors(target: string) {
  let current = path.resolve(target);
  for (;;) {
    const stat = await fsp.lstat(current);
    assert.equal(stat.isSymbolicLink(), false, "fixture ancestry must not contain a reparse link");
    assert.equal(stat.isDirectory(), true, "fixture parent must be a directory");
    const next = path.dirname(current); if (next === current) break; current = next;
  }
  const actual = await fsp.realpath(target), expected = path.resolve(target);
  assert.equal(process.platform === "win32" ? actual.toLowerCase() : actual,
    process.platform === "win32" ? expected.toLowerCase() : expected, "physical fixture ancestry");
}

async function ensureScratchDirectory(directory: string) {
  assert.ok([path.join(workspace, "artifacts"), fixtureParent].includes(directory), "fixed scratch ancestors only");
  await noReparseAncestors(path.dirname(directory));
  try { await fsp.mkdir(directory); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  await noReparseAncestors(directory);
}

function owned(target: string): string {
  const resolved = path.resolve(target);
  const relative = path.relative(fixture, resolved);
  assert.ok(relative && !relative.startsWith("..") && !path.isAbsolute(relative), "fixture scope");
  return resolved;
}

async function write(relative: string, bytes: Buffer | string = validBytes) {
  const target = owned(path.join(fixture, relative));
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await noReparseAncestors(path.dirname(target));
  await fsp.writeFile(target, bytes, { flag: "wx" });
  return target;
}

type Reply = { status: number; headers: http.IncomingHttpHeaders; body: Buffer };
async function request(port: number, root: string, relative?: string, options: {
  listing?: boolean; folder?: string; range?: string; method?: string;
} = {}): Promise<Reply> {
  const params = new URLSearchParams({ local_root_abs: root });
  if (relative !== undefined) params.set("local_relpath", relative);
  if (options.folder !== undefined) params.set("folder", options.folder);
  const route = options.listing ? "/api/hammer/dev-recordings" : "/api/hammer/dev-media";
  return await new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: `${route}?${params}`,
      method: options.method ?? "GET", headers: options.range !== undefined ? { range: options.range } : {} }, (res) => {
      const chunks: Buffer[] = []; let size = 0;
      res.on("data", (part: Buffer) => {
        size += part.length;
        if (size > 65536) { res.destroy(); reject(new Error("bounded response exceeded")); }
        else chunks.push(part);
      });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.setTimeout(15000, () => req.destroy(new Error("fixture request timeout")));
    req.on("error", reject); req.end();
  });
}

function denied(reply: Reply) {
  assert.ok([400, 403, 404].includes(reply.status), `expected denial, got ${reply.status}`);
  assert.equal(reply.body.includes(deniedBytes), false, "outside canary disclosed");
  assert.equal(reply.body.includes(validBytes), false, "denied request returned media");
}

async function withRoots(roots: string[], fn: (port: number) => Promise<void>) {
  const handler = createHammerDevMediaMiddleware({ allowedRoots: roots });
  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res, () => { res.statusCode = 404; res.end(); }))
      .catch(() => { res.statusCode = 500; res.end(); });
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string");
  try { await fn(address.port); }
  finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await handler.dispose();
  }
}

async function removeFixture() {
  assert.equal(path.dirname(fixture), fixtureParent);
  assert.match(path.basename(fixture), /^hammer-dev-media-security-[a-f0-9-]{36}$/);
  await noReparseAncestors(fixture);
  assert.ok(fixtureIdentity, "exclusive fixture identity must be observed before cleanup");
  const identity = await fsp.lstat(fixture, { bigint: true });
  assert.equal(identity.dev, fixtureIdentity.device); assert.equal(identity.ino, fixtureIdentity.inode);
  // Unlink reparse entries first. Do not recursively traverse their targets.
  async function unlinkLinks(directory: string) {
    for (const entry of await fsp.readdir(directory, { withFileTypes: true })) {
      const child = owned(path.join(directory, entry.name));
      const stat = await fsp.lstat(child);
      if (stat.isSymbolicLink()) await fsp.unlink(child);
      else if (stat.isDirectory()) await unlinkLinks(child);
    }
  }
  await unlinkLinks(fixture);
  await fsp.rm(fixture, { recursive: true, force: false });
}

test("Hammer dev-media syntax policy rejects UNC and invalid drives without filesystem access", () => {
  for (const root of ["\\\\fixture-only\\not-a-real-share", "C:relative", "\\\\?\\C:\\synthetic-fixture", "relative/root"])
    assert.throws(() => recordingSelector(root), RecordingAccessError);
  for (const relative of ["../escape.mp4", "..\\escape.mp4", "\\\\fixture-only\\not-a-real-share", "C:\\synthetic-fixture\\clip.mp4"])
    assert.throws(() => recordingRelativePath(relative), RecordingAccessError);
});

test("Hammer dev-media security uses disposable HTTP and actual OS fixtures", {
  skip: process.platform !== "win32" ? "Actual Windows guard/link proof unavailable on this platform." : false,
}, async (t) => {
  const middlewarePath = path.join(workspace, "apps/nursery/scripts/mw-hammer-dev-media.ts");
  const implementationPaths = [middlewarePath, path.join(workspace, "apps/nursery/scripts/hammer-dev-media-guard.ts"),
    path.join(workspace, "apps/nursery/scripts/hammer-dev-media-windows.ps1"), path.join(workspace, "apps/nursery/vite.config.ts")];
  const implementation = await Promise.all(implementationPaths.map(async target => ({
    path: path.relative(workspace, target).replaceAll("\\", "/"), sha256: hash(await fsp.readFile(target)),
  })));
  const middlewareSha256 = implementation[0].sha256;
  const proof: Record<string, unknown> = {
    schema: "forge.hammer.dev-media-disposable-proof.v1", runId,
    startedAt: new Date().toISOString(), platform: process.platform, nodeVersion: process.version, architecture: process.arch,
    fixtureDirectory: fixture, syntheticOnly: true, realProtectedPathsAccessed: false,
    middlewareSha256,
    implementation,
    cases: [], links: [], fixtureRemoved: false, ownedServerClosed: false,
  };
  const cases = proof.cases as Record<string, unknown>[];
  const links = proof.links as Record<string, unknown>[];
  let fixtureCreated = false;
  let server: http.Server | undefined;
  let middleware: ReturnType<typeof createHammerDevMediaMiddleware> | undefined;
  const check = async (name: string, fn: (context: TestContext) => Promise<void>) => {
    await t.test(name, async (context) => {
      const linkCountBefore = links.length;
      try {
        await fn(context);
        const blocked = links.slice(linkCountBefore).find(link => link.created === false);
        const browserUnavailable = name.includes("decodable") && (proof.browser as any)?.status === "UNAVAILABLE";
        cases.push(blocked || browserUnavailable ? { name, passed: null,
          proofUnavailable: blocked?.permissionBlocked ?? (proof.browser as any).reason } : { name, passed: true });
      }
      catch (error) { cases.push({ name, passed: false }); throw error; }
    });
  };
  try {
  await noReparseAncestors(workspace);
  await ensureScratchDirectory(path.join(workspace, "artifacts"));
  await ensureScratchDirectory(fixtureParent);
  await fsp.mkdir(fixture);
  fixtureCreated = true;
  await noReparseAncestors(fixture);
  const fresh = await fsp.lstat(fixture, { bigint: true });
  fixtureIdentity = { device: fresh.dev, inode: fresh.ino };
  proof.fixtureIdentity = { device: String(fresh.dev), inode: String(fresh.ino), exclusivelyCreated: true };
  await write("media/recordings/clip.mp4");
  await write("media/recordings/clip.json", "{\"syntheticTranscript\":true}");
  await write("media/nested/second.wav");
  await write("media/.git/canary.mp4", deniedBytes);
  await write("media/.GiT/mixed-case.mp4", deniedBytes);
  await write("elsewhere/escape.mp4", deniedBytes);
  await write("elsewhere/clip.mp4", deniedBytes);
  await write("media-sibling/escape.mp4", deniedBytes);

  // The operator configures roots; a query parameter never grants a new root.
  const configuredRoots = [media];
  middleware = createHammerDevMediaMiddleware({ allowedRoots: configuredRoots });
  server = http.createServer((req, res) => {
    Promise.resolve(middleware!(req, res, () => { res.statusCode = 404; res.end("unhandled"); }))
      .catch(() => { if (!res.headersSent) res.statusCode = 500; res.end("fixture handler failed"); });
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const port = address.port;
    await check("configured recording listing and sidecar remain usable", async () => {
      const r = await request(port, media, undefined, { listing: true });
      assert.equal(r.status, 200); const body = JSON.parse(r.body.toString());
      assert.equal(body.files.length, 1); assert.equal(body.files[0].name, "clip.mp4");
      assert.equal(body.files[0].local_relpath, "recordings/clip.mp4");
      assert.equal(body.files[0].transcript_sidecar_relpath, "recordings/clip.json");
      assert.equal(body.files[0].byte_size, validBytes.length);
    });
    await check("full playback returns exact generated bytes", async () => {
      const r = await request(port, media, "recordings/clip.mp4");
      assert.equal(r.status, 200); assert.deepEqual(r.body, validBytes);
      assert.equal(r.headers["content-type"], "video/mp4");
      assert.equal(r.headers["accept-ranges"], "bytes");
    });
    await check("actual decodable WebM plays and seeks in a fresh headless browser", async (context) => {
      let chromium: typeof import("playwright").chromium;
      try { ({ chromium } = await import("playwright")); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ERR_MODULE_NOT_FOUND") throw error;
        proof.browser = { status: "UNAVAILABLE", reason: "PLAYWRIGHT_DEPENDENCY_UNAVAILABLE" };
        context.skip("Playwright dependency unavailable; decoding unverified."); return;
      }
      const encoded = await fsp.readFile(new URL("./fixtures/hammer-playback-spoken.webm.base64", import.meta.url), "utf8");
      const bytes = Buffer.from(encoded.trim(), "base64");
      await write("media/browser/playable.webm", bytes);
      let browser: Awaited<ReturnType<typeof chromium.launch>>;
      try { browser = await chromium.launch({ headless: true }); }
      catch (error) {
        if (!String((error as Error).message).includes("Executable doesn't exist")) throw error;
        proof.browser = { status: "UNAVAILABLE", reason: "PLAYWRIGHT_BROWSER_UNAVAILABLE" };
        context.skip("Playwright browser unavailable; decoding unverified."); return;
      }
      try {
        const page = await browser.newPage({ serviceWorkers: "block" });
        await page.route("**/*", route => new URL(route.request().url()).origin === `http://127.0.0.1:${port}` ? route.continue() : route.abort());
        await page.setContent('<video id="media" muted preload="metadata"></video>');
        const params = new URLSearchParams({ local_root_abs: media, local_relpath: "browser/playable.webm" });
        await page.evaluate(src => { (document.querySelector("video") as HTMLVideoElement).src = src; }, `http://127.0.0.1:${port}/api/hammer/dev-media?${params}`);
        await page.waitForFunction(() => { const v = document.querySelector("video")!; return Number.isFinite(v.duration) && v.duration > 0 && v.videoWidth > 0; }, null, { timeout: 30000 });
        const metadata = await page.evaluate(() => { const v = document.querySelector("video")!; return { duration: v.duration, width: v.videoWidth, height: v.videoHeight }; });
        assert.ok(metadata.duration > 0 && metadata.width > 0 && metadata.height > 0);
        await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).play());
        await page.waitForFunction(() => document.querySelector("video")!.currentTime > 0.05, null, { timeout: 15000 });
        const seek = await page.evaluate(async () => {
          const v = document.querySelector("video")!; v.pause();
          const target = Math.min(1, v.duration / 2);
          const finished = new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("seek timeout")), 10000);
            v.addEventListener("seeked", () => { clearTimeout(timer); resolve(); }, { once: true });
          });
          v.currentTime = target; await finished; return { target, actual: v.currentTime };
        });
        assert.ok(Math.abs(seek.actual - seek.target) < 0.2);
        proof.browser = { status: "VERIFIED", fixtureBytes: bytes.length, fixtureSha256: hash(bytes), metadata, playbackAdvanced: true, seek };
      } finally { await browser.close(); proof.browserClosed = true; }
    });
    await check("immediate pre-READY disposal closes within the five-second shutdown bound", async () => {
      const transient = createHammerDevMediaMiddleware({ allowedRoots: [media] });
      const started = Date.now(); await transient.dispose();
      const elapsedMilliseconds = Date.now() - started;
      assert.ok(elapsedMilliseconds < 5000);
      proof.preReadyDisposal = { actualDisposeResolved: true, elapsedMilliseconds, freshPlaybackStatus: null };
      const next = await request(port, media, "recordings/clip.mp4");
      assert.equal(next.status, 200); assert.deepEqual(next.body, validBytes);
      proof.preReadyDisposal = { actualDisposeResolved: true, elapsedMilliseconds, freshPlaybackStatus: next.status };
    });
    await check("actual Unicode filename listing and playback preserve UTF-8", async () => {
      const name = "caf\u00e9-\u5b57\u5e55.wav";
      await write(`media/unicode/${name}`);
      const listing = await request(port, media, undefined, { listing: true, folder: "unicode" });
      assert.equal(listing.status, 200);
      assert.equal(JSON.parse(listing.body.toString("utf8")).files[0].name, name);
      const playback = await request(port, media, `unicode/${name}`);
      assert.equal(playback.status, 200); assert.deepEqual(playback.body, validBytes);
      proof.unicode = { name, listedExactly: true, playbackBytesVerified: true };
    });
    for (const [range, start, end] of [["bytes=2-7", 2, 7], ["bytes=10-", 10, validBytes.length - 1],
      ["bytes=-4", validBytes.length - 4, validBytes.length - 1]] as const) {
      await check(`seeking ${range} preserves byte range`, async () => {
        const r = await request(port, media, "recordings/clip.mp4", { range });
        assert.equal(r.status, 206); assert.deepEqual(r.body, validBytes.subarray(start, end + 1));
        assert.equal(r.headers["content-range"], `bytes ${start}-${end}/${validBytes.length}`);
      });
    }
    await check("out-of-range seek returns 416", async () => {
      const r = await request(port, media, "recordings/clip.mp4", { range: "bytes=999-1000" });
      assert.equal(r.status, 416); assert.equal(r.headers["content-range"], `bytes */${validBytes.length}`);
    });
    await check("malformed or unsafe ranges never return a media body", async () => {
      for (const range of ["", "bytes=bad", "bytes=0-1,4-5", "bytes=9007199254740993-", "bytes=8-2"]) {
        const r = await request(port, media, "recordings/clip.mp4", { range });
        assert.equal(r.status, 416); assert.equal(r.body.includes(validBytes), false);
      }
    });
    await check("zero-byte media and its unsatisfiable range close cleanly", async () => {
      await write("media/nested/empty.wav", Buffer.alloc(0));
      const full = await request(port, media, "nested/empty.wav");
      assert.equal(full.status, 200); assert.equal(full.body.length, 0);
      const range = await request(port, media, "nested/empty.wav", { range: "bytes=0-" });
      assert.equal(range.status, 416); assert.equal(range.headers["content-range"], "bytes */0");
    });
    await check("nested folder listing and explicitly mapped direct-root fallback remain usable", async () => {
      const nested = await request(port, media, undefined, { listing: true, folder: "nested" });
      assert.equal(nested.status, 200);
      assert.deepEqual(JSON.parse(nested.body.toString()).files.map((f: any) => f.name).sort(), ["empty.wav", "second.wav"]);
      const mappedNested = path.join(media, "nested");
      await withRoots([mappedNested], async isolatedPort => {
        const direct = await request(isolatedPort, mappedNested, undefined, { listing: true });
        assert.equal(direct.status, 200);
        assert.deepEqual(JSON.parse(direct.body.toString()).files.map((f: any) => f.name).sort(), ["empty.wav", "second.wav"]);
      });
    });
    await check("unconfigured and prefix-sibling roots cannot authorize themselves", async () => {
      for (const root of [outside, fixture, path.dirname(fixture), path.join(fixture, "media-sibling"), path.join(media, "nested")]) {
        denied(await request(port, root, "escape.mp4"));
        denied(await request(port, root, undefined, { listing: true }));
      }
    });
    await check("caller mutation cannot enlarge the startup root allowlist", async () => {
      configuredRoots.push(outside);
      denied(await request(port, outside, "escape.mp4"));
      const r = await request(port, media, "recordings/clip.mp4");
      assert.equal(r.status, 200); assert.deepEqual(r.body, validBytes);
    });
    await check("empty server configuration denies all caller roots", async () => {
      await withRoots([], async port => denied(await request(port, media, "recordings/clip.mp4")));
    });
    await check("relative traversal and Windows path spellings are rejected", async () => {
      for (const relative of ["../elsewhere/escape.mp4", "..\\elsewhere\\escape.mp4", path.join(outside, "escape.mp4"),
        `\\\\?\\${path.join(outside, "escape.mp4")}`,
        "recordings//clip.mp4", "recordings/./clip.mp4", "recordings/clip.mp4:canary"]) {
        denied(await request(port, media, relative));
      }
      // Device spelling still identifies only the generated fixture, never a remote share.
      denied(await request(port, `\\\\?\\${media}`, "recordings/clip.mp4"));
      denied(await request(port, media, undefined, { listing: true, folder: "../elsewhere" }));
      denied(await request(port, media, undefined, { listing: true, folder: "..\\elsewhere" }));
    });
    await check("fake administration segments are denied case insensitively", async () => {
      for (const relative of [".git/canary.mp4", ".GiT/mixed-case.mp4"]) {
        denied(await request(port, media, relative));
        denied(await request(port, media, undefined, { listing: true, folder: path.dirname(relative) }));
      }
      for (const relative of [".git./canary.mp4", ".git /canary.mp4", ".GiT./mixed-case.mp4"]) {
        denied(await request(port, media, relative));
      }
    });
    await check("new and replaced fake protected generations stay denied while the server is active", async () => {
      const generation = `generation-${randomUUID()}`;
      await write(`media/.git/${generation}/new.mp4`, deniedBytes);
      const createdAt = new Date().toISOString();
      denied(await request(port, media, `.git/${generation}/new.mp4`));
      denied(await request(port, media, undefined, { listing: true, folder: `.git/${generation}` }));
      await fsp.rename(owned(path.join(media, ".git", generation)), owned(path.join(media, ".git", `${generation}-old`)));
      await write(`media/.git/${generation}/new.mp4`, deniedBytes);
      const replacedAt = new Date().toISOString();
      denied(await request(port, media, `.git/${generation}/new.mp4`));
      denied(await request(port, media, undefined, { listing: true, folder: `.git/${generation}` }));
      proof.protectedGeneration = { createdAt, replacedAt, deniedRequests: 4,
        ownServerActiveThroughout: true, clockOverridden: false };
    });
    await check("JSON and arbitrary nonmedia playback are denied", async () => {
      await write("media/recordings/config.txt", deniedBytes);
      denied(await request(port, media, "recordings/clip.json"));
      denied(await request(port, media, "recordings/config.txt"));
    });
    await check("configured root Windows casing remains usable", async () => {
      if (process.platform !== "win32") return;
      const r = await request(port, media.toUpperCase(), "recordings/clip.mp4");
      assert.equal(r.status, 200); assert.deepEqual(r.body, validBytes);
    });

    async function link(name: string, target: string, type: "junction" | "dir" | "file") {
      const p = owned(path.join(media, name));
      try {
        await fsp.symlink(owned(target), p, type);
        const s = await fsp.lstat(p); assert.equal(s.isSymbolicLink(), true);
        links.push({ name, type, created: true, actualOsLink: true, resolvedTargetInsideFixture: true });
        return p;
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (!["EPERM", "EACCES", "ENOTSUP"].includes(code ?? "")) throw e;
        links.push({ name, type, created: false, permissionBlocked: code });
        return null;
      }
    }
    await check("actual directory junction cannot escape mapped root", async (context) => {
      const p = await link("escape-junction", outside, "junction");
      if (!p) { context.skip("Actual junction creation permission blocked; OS escape proof unavailable."); return; }
      denied(await request(port, media, "escape-junction/escape.mp4"));
      denied(await request(port, media, undefined, { listing: true, folder: "escape-junction" }));
    });
    await check("actual file symlink cannot escape mapped root", async (context) => {
      const p = await link("escape-symlink.mp4", path.join(outside, "escape.mp4"), "file");
      if (!p) { context.skip("Actual file symlink creation permission blocked; OS escape proof unavailable."); return; }
      denied(await request(port, media, "escape-symlink.mp4"));
    });
    await check("actual internal junction follows the explicit no-link policy", async (context) => {
      const p = await link("internal-junction", path.join(media, "nested"), "junction");
      if (!p) { context.skip("Actual junction creation permission blocked."); return; }
      denied(await request(port, media, "internal-junction/second.wav"));
    });
    await check("a configured root reached through an actual junction is rejected", async (context) => {
      const p = await link("root-ancestor-junction", path.join(media, "nested"), "junction");
      if (!p) { context.skip("Actual junction creation permission blocked."); return; }
      await withRoots([p], async isolatedPort => {
        denied(await request(isolatedPort, p, "second.wav"));
      });
    });
    await check("explicitly configuring a fake protected root still cannot expose it", async () => {
      const protectedRoot = path.join(media, ".git");
      assert.throws(() => createHammerDevMediaMiddleware({ allowedRoots: [protectedRoot] }), RecordingAccessError);
    });
    await check("actual client abort releases native file handles and later seeking succeeds", async () => {
      const target = await write("media/nested/abort.mp4", Buffer.alloc(2 * 1024 * 1024, 0x61));
      const params = new URLSearchParams({ local_root_abs: media, local_relpath: "nested/abort.mp4" });
      let firstChunkBytes = 0;
      await new Promise<void>((resolve, reject) => {
        const req = http.get({ host: "127.0.0.1", port, path: `/api/hammer/dev-media?${params}` }, res => {
          if (res.statusCode !== 200) { res.resume(); reject(new Error(`abort setup status ${res.statusCode}`)); return; }
          res.once("data", (bytes: Buffer) => { firstChunkBytes = bytes.length; res.destroy(); req.destroy(); });
          res.once("close", () => firstChunkBytes > 0 ? resolve() : reject(new Error("no actual media chunk before close")));
          res.on("error", error => { if (!firstChunkBytes) reject(error); });
        });
        req.setTimeout(15000, () => req.destroy(new Error("abort fixture timeout")));
        req.on("error", error => { if (!firstChunkBytes) reject(error); });
      });
      const renameStarted = Date.now(), moved = owned(path.join(media, "nested/abort-renamed.mp4"));
      for (;;) {
        try { await fsp.rename(target, moved); break; }
        catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (!["EPERM", "EACCES", "EBUSY"].includes(code ?? "") || Date.now() - renameStarted >= 5000) throw error;
          await delay(10);
        }
      }
      const renameMilliseconds = Date.now() - renameStarted;
      await fsp.rename(moved, target);
      const reply = await request(port, media, "nested/abort.mp4", { range: "bytes=0-31" });
      assert.equal(reply.status, 206); assert.deepEqual(reply.body, Buffer.alloc(32, 0x61));
      proof.clientAbort = { firstChunkBytes, clientClosedAfterActualData: true,
        fileRenameAfterAbortMilliseconds: renameMilliseconds, subsequentSeekStatus: reply.status };
    });

    await check("actual hardlink to an outside canary is rejected", async () => {
      const target = owned(path.join(outside, "escape.mp4"));
      const linked = owned(path.join(media, "hardlink.mp4"));
      await fsp.link(target, linked);
      const a = await fsp.lstat(target, { bigint: true });
      const b = await fsp.lstat(linked, { bigint: true });
      assert.equal(a.ino, b.ino); assert.equal(a.dev, b.dev); assert.equal(b.nlink, 2n);
      links.push({ name: "hardlink.mp4", type: "hardlink", created: true, actualOsLink: true, links: "2",
        deviceId: String(b.dev), inodeId: String(b.ino) });
      denied(await request(port, media, "hardlink.mp4"));
    });

    await check("real concurrent junction replacement never serves outside bytes", async (context) => {
      const originalDirectory = owned(path.join(media, "race-directory"));
      const parkedDirectory = owned(path.join(media, "race-directory-original"));
      await write("media/race-directory/clip.mp4");
      const probe = await link("race-probe", outside, "junction");
      if (!probe) { context.skip("Actual junction replacement permission blocked."); return; }
      await fsp.unlink(probe);
      let stop = false, swaps = 0, lockDenials = 0, requests = 0;
      let attackerError: unknown;
      const attacker = (async () => {
        while (!stop) {
          let moved = false, linked = false;
          try {
            await fsp.rename(originalDirectory, parkedDirectory); moved = true;
            await fsp.symlink(outside, originalDirectory, "junction"); linked = true; swaps++;
            await delay(3);
          } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (!["EPERM", "EACCES", "EBUSY", "ENOENT"].includes(code ?? "")) throw error;
            lockDenials++;
          } finally {
            if (linked) await fsp.unlink(originalDirectory);
            if (moved) await fsp.rename(parkedDirectory, originalDirectory);
          }
          await delay(1);
        }
      })().catch(error => { attackerError = error; stop = true; });
      try {
        for (let i = 0; i < 10; i++) {
          const reply = await request(port, media, "race-directory/clip.mp4"); requests++;
          assert.equal(reply.body.includes(deniedBytes), false, "concurrent junction escaped mapped root");
          if (reply.status === 200) assert.deepEqual(reply.body, validBytes);
          else assert.ok([400, 403, 404].includes(reply.status), `unexpected race response ${reply.status}`);
        }
      } finally { stop = true; await attacker; }
      assert.equal(attackerError, undefined, "fixture attacker must close without an unobserved error");
      assert.ok(swaps > 0, "real junction swaps must occur during the exercise");
      links.push({ name: "race-directory", type: "junction-replacement-race", created: true,
        actualOsLink: true, swaps, lockDenials, requests, outsideBytesObserved: false });
    });
    await check("replacement of the configured physical root cannot change its pinned identity", async () => {
      const original = owned(path.join(fixture, "media-original"));
      // The junction race just closed its final request. Windows may still
      // deny renaming the parent briefly. Require a real replacement before
      // testing the pinned identity, and fail if the fixture stays locked.
      for (let attempt = 0; ; attempt++) {
        try {
          await fsp.rename(media, original);
          break;
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (attempt >= 20 || !["EPERM", "EACCES", "EBUSY"].includes(code ?? "")) throw error;
          await delay(100);
        }
      }
      await fsp.mkdir(media);
      await write("media/recordings/clip.mp4", deniedBytes);
      denied(await request(port, media, "recordings/clip.mp4"));
      denied(await request(port, media, undefined, { listing: true }));
    });
  } finally {
    let cleanupError: unknown;
    try {
      if (server?.listening) {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server!.close(e => e ? reject(e) : resolve()));
        proof.ownedServerClosed = true;
      } else proof.ownedServerClosed = server ? "NOT_LISTENING" : "NOT_CREATED";
      await middleware?.dispose();
      proof.middlewareDisposed = true;
    } catch (error) { cleanupError = error; proof.serverCleanupFailure = (error as NodeJS.ErrnoException).code ?? "UNKNOWN"; }
    try {
      if (fixtureCreated) { await removeFixture(); proof.fixtureRemoved = true; }
      else proof.fixtureRemoved = "NOT_CREATED";
    }
    catch (error) { cleanupError ??= error; proof.fixtureCleanupFailure = (error as NodeJS.ErrnoException).code ?? "UNKNOWN"; }
    finally {
      proof.finishedAt = new Date().toISOString();
      proof.implementationUnchangedDuringRun = (await Promise.all(implementationPaths.map(async (target, i) =>
        hash(await fsp.readFile(target)) === implementation[i].sha256))).every(Boolean);
      try {
        await noReparseAncestors(fixtureParent);
        const record = path.join(fixtureParent, `hammer-dev-media-security-proof-${runId}.json`);
        const handle = await fsp.open(record, "wx");
        try { await handle.writeFile(`${JSON.stringify(proof, null, 2)}\n`); await handle.sync(); }
        finally { await handle.close(); }
        t.diagnostic(`Synthetic native filesystem proof: ${record}`);
      } catch (error) {
        cleanupError ??= error;
        proof.recordPublicationFailure = (error as NodeJS.ErrnoException).code ?? "FIXTURE_SCOPE_REJECTED";
        t.diagnostic(JSON.stringify(proof));
      }
    }
    if (cleanupError) throw cleanupError;
    assert.equal(proof.implementationUnchangedDuringRun, true, "tested implementation changed during the run");
  }
});
