import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { once } from "node:events";
import { randomUUID, createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createRecordingGuard } from "../scripts/hammer-dev-media-guard.ts";
import { createHammerPrepMiddleware } from "../scripts/mw-hammer-prep.ts";
import { createAnvilSourceMiddleware, anvilAssetFsDenyPatterns } from "../scripts/mw-anvil-source.ts";
import { createDefaultHammerStudioRackState } from "../../hammer/src/editor/hammerStudioRack.ts";
import { buildHammerAudioDspPlan, buildHammerAudioRenderIdentity } from "../../hammer/src/editor/hammerAudioDspPlan.ts";

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const scratch = path.join(workspace, "artifacts", "tmp");
const sha = (v: Buffer | string) => createHash("sha256").update(v).digest("hex");
const ids = { workspace: "33333333-3333-4333-8333-333333333333", workpiece: "44444444-4444-4444-8444-444444444444",
  user: "11111111-1111-4111-8111-111111111111", org: "22222222-2222-4222-8222-222222222222" };
const routes = ["/api/hammer/prep/transcript", "/api/hammer/prep/audio-polish", "/api/hammer/render/studio-rack"] as const;

test("unsupported Anvil asset admission permits server startup and denies its complete namespace", {
  skip: process.platform === "win32" ? "Exercises the unsupported-platform branch only" : false,
  timeout: 10000,
}, async (t) => {
  // Nonexistent generated names: constructing the unsupported adapter must not
  // attempt filesystem admission or read a real asset on this platform.
  const handler = createAnvilSourceMiddleware({ allowedRoots: [path.join("/tmp", `forge-unopened-assets-${randomUUID()}`)] });
  let fallthrough = 0;
  const server = http.createServer((req, res) => { void handler(req, res, () => { fallthrough++; res.end("unrelated route"); }); });
  t.after(async () => { server.closeAllConnections(); await new Promise<void>((yes, no) => server.close(e => e ? no(e) : yes())); await handler.dispose(); });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert(address && typeof address === "object");
  for (const target of ["/anvil", "/anvil/teleprompter_pro.html", "/ANVIL/main.js", "/%61nvil/main.js", "/anvil%252fmain.js", "/anvil./main.js", "/anvil%20/main.js", "/anvil/%ZZ", "/unrelated/../anvil/main.js"]) {
    const reply = await get(address.port, target);
    assert.equal(reply.status, 503, target); assert.equal(reply.headers["cache-control"], "no-store");
    assert.deepEqual(JSON.parse(reply.bytes.toString("utf8")), { ok: false, error: "Asset access denied." });
  }
  assert.equal(fallthrough, 0);
  const head = await new Promise<{ status: number; bytes: number }>((yes, no) => {
    const req = http.request({ host: "127.0.0.1", port: address.port, path: "/anvil/main.js", method: "HEAD" }, res => {
      let bytes = 0; res.on("data", (b: Buffer) => { bytes += b.length; }); res.on("end", () => yes({ status: res.statusCode ?? 0, bytes })); res.on("error", no);
    }); req.setTimeout(2000, () => req.destroy(new Error("generated HEAD timeout"))); req.on("error", no); req.end();
  });
  assert.deepEqual(head, { status: 503, bytes: 0 }); assert.equal(fallthrough, 0);
  for (const target of ["/", "/hearth", "/anvil-other"]) { const reply = await get(address.port, target); assert.equal(reply.status, 200); assert.equal(reply.bytes.toString("utf8"), "unrelated route"); }
  assert.equal(fallthrough, 3);
});

async function ancestry(directory: string) {
  for (let p = path.resolve(directory);; p = path.dirname(p)) {
    const s = await fs.lstat(p); assert(s.isDirectory() && !s.isSymbolicLink(), "nonreparse scratch ancestry");
    if (path.dirname(p) === p) break;
  }
  assert.equal((await fs.realpath(directory)).toLowerCase(), path.resolve(directory).toLowerCase());
}

function wav() {
  const b = Buffer.alloc(44 + 96000); b.write("RIFF"); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24);
  b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(96000, 40);
  for (let i = 0; i < 48000; i++) b.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 440 / 48000) * 5000), 44 + i * 2);
  return b;
}

async function post(port: number, route: string, value: unknown, authenticated = true) {
  const body = Buffer.from(JSON.stringify(value));
  return await new Promise<{ status: number; body: any }>((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method: "POST", headers: {
      "content-type": "application/json", "content-length": body.length,
      ...(authenticated ? { "x-forge-user-authorization": "Bearer SYNTHETIC-TEST-ONLY", authorization: "Bearer SYNTHETIC-TEST-ONLY" } : {}),
    } }, res => {
      const parts: Buffer[] = []; let count = 0;
      res.on("data", (b: Buffer) => { count += b.length; if (count > 4 * 1024 * 1024) res.destroy(new Error("response bound")); else parts.push(b); });
      res.on("end", () => { try { resolve({ status: res.statusCode ?? 0, body: JSON.parse(Buffer.concat(parts).toString("utf8")) }); } catch (e) { reject(e); } });
      res.on("error", reject);
    });
    req.setTimeout(30000, () => req.destroy(new Error("fixture POST timeout"))); req.on("error", reject); req.end(body);
  });
}

async function get(port: number, target: string, range?: string) {
  return await new Promise<{ status: number; bytes: Buffer; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port, path: target, headers: range ? { range } : {} }, res => {
      const chunks: Buffer[] = []; let length = 0;
      res.on("data", (b: Buffer) => { length += b.length; if (length > 4 * 1024 * 1024) res.destroy(new Error("asset response bound")); else chunks.push(b); });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, bytes: Buffer.concat(chunks), headers: res.headers })); res.on("error", reject);
    }); req.setTimeout(30000, () => req.destroy(new Error("asset timeout"))); req.on("error", reject);
  });
}

test("physical-file processing admission uses only generated Windows fixtures", {
  skip: process.platform !== "win32" ? "Actual Windows physical admission proof unavailable on this platform." : false,
}, async t => {
  const runId = randomUUID(), fixture = path.join(scratch, `forge-physical-file-admission-${runId}`);
  const media = path.join(fixture, "media"), other = path.join(fixture, "other"), canary = Buffer.from("GENERATED-PRIVATE-CANARY-NOT-A-REAL-SECRET");
  const inside = (p: string) => { const x = path.resolve(p), r = path.relative(fixture, x); assert(r && !r.startsWith("..") && !path.isAbsolute(r)); return x; };
  const proof: any = { schema: "forge.physical-file-admission-disposable-proof.v1", runId, startedAt: new Date().toISOString(),
    platform: process.platform, syntheticOnly: true, realProtectedPathsAccessed: false, cases: [], links: [] };
  proof.testSourceSha256 = sha(await fs.readFile(fileURLToPath(import.meta.url)));
  const sources = ["apps/nursery/scripts/hammer-dev-media-guard.ts", "apps/nursery/scripts/hammer-dev-media-windows.ps1", "apps/nursery/scripts/mw-anvil-source.ts",
    "apps/nursery/scripts/mw-hammer-prep.ts", "apps/nursery/scripts/hammer-audio-polish.ts", "apps/nursery/scripts/hammer-studio-rack-render.ts", "apps/nursery/vite.config.ts"];
  proof.implementation = await Promise.all(sources.map(async p => ({ path: p, sha256: sha(await fs.readFile(path.join(workspace, p))) })));
  let identity: { dev: bigint; ino: bigint } | undefined, server: http.Server | undefined;
  let guard: ReturnType<typeof createRecordingGuard> | undefined;
  let anvil: ReturnType<typeof createAnvilSourceMiddleware> | undefined;
  const previousEnv = Object.fromEntries(["TEMP", "TMP", "TMPDIR", "FORGE_HAMMER_TRANSCRIPTION_PROVIDER"].map(k => [k, process.env[k]]));
  const originalFetch = globalThis.fetch;
  const consoleInfo = console.info, consoleWarn = console.warn; let stageDiagnostics = 0;
  const quietStages = (original: typeof console.info) => (...args: unknown[]) => {
    if (typeof args[0] === "string" && args[0].startsWith("[HammerTranscriptPrep:")) stageDiagnostics++;
    else original(...args);
  };
  console.info = quietStages(consoleInfo); console.warn = quietStages(consoleWarn);
  let admitted = 0, rejected = 0, providerCalls = 0, canonicalCalls = 0, commitCalls = 0, unknownCalls = 0;
  const admissions: any[] = [];
  async function put(relative: string, bytes: Buffer | string) {
    const target = inside(path.join(fixture, relative)); await fs.mkdir(path.dirname(target), { recursive: true });
    await ancestry(path.dirname(target)); await fs.writeFile(target, bytes, { flag: "wx" }); return target;
  }
  const check = async (name: string, fn: () => Promise<void>) => await t.test(name, async () => {
    try { await fn(); proof.cases.push({ name, passed: true }); } catch (e) { proof.cases.push({ name, passed: false }); throw e; }
  });
  try {
    await ancestry(workspace);
    for (const p of [path.join(workspace, "artifacts"), scratch]) {
      await ancestry(path.dirname(p)); try { await fs.mkdir(p); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; } await ancestry(p);
    }
    await fs.mkdir(fixture); await ancestry(fixture); const s = await fs.lstat(fixture, { bigint: true }); identity = { dev: s.dev, ino: s.ino };
    await put("media/recordings/source.wav", wav()); await put("media/.git/generated.wav", canary); await put("other/escape.wav", canary); await put("other/source.wav", canary);
    await put("assets/panel.html", '<!doctype html><link rel="stylesheet" href="/anvil/styles.css"><link rel="manifest" href="/anvil/site.webmanifest"><body>SYNTHETIC_ANVIL_ASSET<img src="/anvil/pixel.png"><script src="/anvil/main.js"></script></body>');
    await put("assets/main.js", "globalThis.syntheticFixtureOnly = true;");
    await put("assets/styles.css", "body { color: rgb(1, 2, 3); }");
    await put("assets/site.webmanifest", '{"name":"Generated Anvil fixture","icons":[]}');
    await put("assets/pixel.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH2cAAAAASUVORK5CYII=", "base64"));
    await put("assets/tone.wav", wav()); await put("assets/.git/canary.js", canary);
    await put("asset-mirror/mirror.js", "globalThis.syntheticMirrorOnly = true;");
    await put("other/output-sentinel.txt", "SYNTHETIC-UNCHANGED"); await fs.mkdir(inside(path.join(media, "hammer")));
    let outputLinkCreated = false;
    try { await fs.symlink(other, inside(path.join(media, "hammer/prep")), "junction"); outputLinkCreated = true; }
    catch (e) { if (!["EPERM", "EACCES", "ENOTSUP"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e; }
    const outputSinkBefore = (await fs.readdir(other)).sort();
    await fs.mkdir(inside(path.join(fixture, "temp"))); for (const k of ["TEMP", "TMP", "TMPDIR"]) process.env[k] = path.join(fixture, "temp");
    process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "openai";
    const roots = [media]; guard = createRecordingGuard(roots);
    const readLocalMedia = async (args: any) => {
      try { const out = await guard!.readMedia(args); admitted++; admissions.push({ admitted: true, relativePath: out.relativePath, bytesSha256: sha(out.bytes), bytes: out.bytes.length }); return out; }
      catch (e) { rejected++; admissions.push({ admitted: false }); throw e; }
    };
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
      if (url.endsWith("/auth/v1/user")) return json({ id: ids.user });
      if (url.includes("/rest/v1/workspaces?id=eq.")) return json([{ org_id: ids.org }]);
      if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) return json([{ decision_type: "ALLOW", reason_code: null }]);
      if (url.includes("api.openai.com")) { providerCalls++; return json({ text: "synthetic transcript", segments: [{ id: "s1", start: 0, end: 1, text: "synthetic transcript" }] }); }
      if (url.includes("/read-file") || url.includes("synthetic-canonical.invalid")) { canonicalCalls++; return json({ error: "SYNTHETIC_CANONICAL_UNAVAILABLE" }, 503); }
      if ((init?.method ?? "GET").toUpperCase() === "POST" && url.includes("/tongs/")) { commitCalls++; return json({ ok: true, data: {} }); }
      unknownCalls++; throw new Error("Unrecognized transport blocked by generated fixture");
    }) as typeof fetch;
    const runtimeConfig: any = { textApiKey: "SYNTHETIC-NOT-A-CREDENTIAL", apiKey: null, model: "gpt-5.3", sttModel: "gpt-4o-mini-transcribe",
      configuredBillingMode: "forge", initialTokenBalance: null, supabaseUrl: "https://synthetic-policy.invalid", supabaseRpcKey: "SYNTHETIC-ONLY",
      supabaseServiceRoleKey: null, sttBucket: "synthetic-only", disableForgeLaneAi: false, disableUserKeys: false, disableExpensiveAiActions: false, disableCdcGeneration: true };
    let middleware = createHammerPrepMiddleware({ runtimeConfig, readLocalMedia } as any);
    let anvilFallbacks = 0;
    anvil = createAnvilSourceMiddleware({ allowedRoots: [path.join(fixture, "assets"), path.join(fixture, "asset-mirror")],
      transformHtml: html => html + "<!--SYNTHETIC_TRANSFORM-->" });
    server = http.createServer((req, res) => { Promise.resolve(anvil!(req, res, () => {
      void Promise.resolve(middleware(req, res, () => { anvilFallbacks++; res.statusCode = 404; res.end('{}'); }))
        .catch(() => { if (!res.headersSent) res.statusCode = 500; res.end('{}'); }); }))
      .catch(() => { if (!res.headersSent) res.statusCode = 500; res.end('{}'); }); });
    server.listen(0, "127.0.0.1"); await once(server, "listening"); const address = server.address(); assert(address && typeof address !== "string"); const port = address.port;
    const rack = createDefaultHammerStudioRackState(); rack.is_enabled = true; rack.modules.eq.is_enabled = true; rack.modules.eq.mid_gain_db = 5;
    const common: any = { workspace_id: ids.workspace, workpiece_id: ids.workpiece, media_kind: "recording_audio", mime_type: "audio/wav",
      local_root_abs: media, local_relpath: "recordings/source.wav", canonical_workpiece_path: "recordings/source.wav" };
    const body = (route: string, overrides: any = {}) => route === routes[2] ? { ...common, requested_backend: "ffmpeg", rack_state: rack,
      timeline_segments: [{ segment_id: "s1", start_sec: 0, end_sec: 1, gain_db: 0 }], dsp_plan: buildHammerAudioDspPlan(rack),
      render_identity: buildHammerAudioRenderIdentity({ sourceIdentity: "recordings/source.wav", timelineIdentity: "synthetic", historyHead: "synthetic", dspFingerprint: buildHammerAudioDspPlan(rack).dspFingerprint }), ...overrides } : { ...common, ...overrides };

    const denied = (route: string, reply: { status: number; body: any }) => {
      if (route === routes[0]) { assert.equal(reply.status, 403); assert.equal(reply.body.error?.code, "MEDIA_READ_FORBIDDEN"); }
      else { assert.equal(reply.status, 200); assert.equal(reply.body.data?.status, "failed"); assert.equal(reply.body.data?.failure_reason, "Hammer local media access was denied."); }
      assert.equal(JSON.stringify(reply.body).includes(canary.toString()), false);
    };
    const unsafeVariants: any[] = [
      { label: "protected", local_root_abs: media, local_relpath: ".git/generated.wav" },
      { label: "mixed-case protected", local_root_abs: media, local_relpath: ".GiT/generated.wav" },
      { label: "root spoof", local_root_abs: other, local_relpath: "escape.wav" },
      { label: "traversal", local_root_abs: media, local_relpath: "../other/escape.wav" },
    ];
    await check("bounded native read enforces caller cap, API ceiling and exact fixture size", async () => {
      const selected = { root: media, relativePath: "recordings/source.wav" };
      await assert.rejects(() => guard!.readMedia({ ...selected, maximumBytes: 1 }), (error: any) => error?.status === 413);
      await assert.rejects(() => guard!.readMedia({ ...selected, maximumBytes: 256 * 1024 * 1024 + 1 }), (error: any) => error?.status === 400);
      const exact = await guard!.readMedia({ ...selected, maximumBytes: wav().length });
      assert.deepEqual(exact.bytes, wav());
      proof.boundedRead = { tinyCap: 1, tinyCapRejectionStatus: 413, overApiCeilingRejectionStatus: 400,
        exactCapBytes: wav().length, exactBytesReturnedUnchanged: true, hugeAllocationAttempted: false };
    });
    await check("transcript authentication still rejects before the physical reader", async () => {
      const before = { admitted, rejected, providerCalls, canonicalCalls };
      const reply = await post(port, routes[0], body(routes[0]), false);
      assert.equal(reply.status, 401); assert.equal(admitted, before.admitted); assert.equal(rejected, before.rejected);
      assert.equal(providerCalls, before.providerCalls); assert.equal(canonicalCalls, before.canonicalCalls);
      proof.authGatePrecedesReader = true;
    });
    await check("AssemblyAI transcript mode preserves canonical-source-only local rejection", async () => {
      const previous = process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
      process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "assemblyai";
      const scoped = createHammerPrepMiddleware({ runtimeConfig, readLocalMedia } as any);
      process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = previous;
      const original = middleware, before = { admitted, rejected, providerCalls, canonicalCalls }; middleware = scoped;
      try {
        const reply = await post(port, routes[0], body(routes[0]));
        assert.equal(reply.status, 409); assert.equal(reply.body.error?.code, "canonical_source_required");
        assert.equal(admitted, before.admitted); assert.equal(rejected, before.rejected); assert.equal(providerCalls, before.providerCalls); assert.equal(canonicalCalls, before.canonicalCalls);
      } finally { middleware = original; }
      proof.assemblyAiCanonicalSourceGatePreserved = true;
    });
    for (const kind of ["junction", "file", "hardlink"] as const) {
      const name = kind === "junction" ? "escape-junction" : `escape-${kind}.wav`, target = inside(path.join(media, name));
      try {
        if (kind === "junction") await fs.symlink(other, target, "junction");
        else if (kind === "file") await fs.symlink(inside(path.join(other, "escape.wav")), target, "file");
        else await fs.link(inside(path.join(other, "escape.wav")), target);
        const s = await fs.lstat(target, { bigint: true });
        if (kind === "hardlink") assert.equal(s.nlink, 2n); else assert(s.isSymbolicLink());
        proof.links.push({ kind, created: true, actualOsLink: true, device: String(s.dev), inode: String(s.ino), links: String(s.nlink) });
        unsafeVariants.push({ label: kind, local_root_abs: media, local_relpath: kind === "junction" ? `${name}/escape.wav` : name });
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code; if (!["EPERM", "EACCES", "ENOTSUP"].includes(code ?? "")) throw e;
        proof.links.push({ kind, created: false, proofUnavailable: code });
      }
    }

    for (const route of routes) {
      await check(`${route} admits the generated approved media before downstream work`, async () => {
        const before = admitted; const reply = await post(port, route, body(route));
        assert.ok(admitted > before, "actual guarded local read must be reached");
        assert.equal(reply.status, 200); assert.equal(reply.body.ok, true);
        if (route !== routes[0]) assert.equal(reply.body.data?.output_local_relpath, null);
        (proof.allowedOutcomes ??= []).push({ route, status: reply.status, processingStatus: reply.body.data?.status ?? null });
      });
      for (const variant of unsafeVariants) await check(`${route} denies ${variant.label} before provider or canonical fallback`, async () => {
        const before = { rejected, providerCalls, canonicalCalls, commitCalls, unknownCalls };
        const reply = await post(port, route, body(route, variant));
        if (route === routes[1] && variant.label === "traversal") {
          assert.equal(rejected, before.rejected); assert.equal(reply.status, 200);
          assert.equal(reply.body.data?.status, "failed"); assert.equal(reply.body.data?.failure_code, "unsupported_source");
          assert.equal(reply.body.data?.failure_reason, "unresolvable_source"); proof.earlyLexicalTraversalRejected = true;
        } else { assert.ok(rejected > before.rejected, "native admission must reject this request"); denied(route, reply); }
        assert.equal(providerCalls, before.providerCalls); assert.equal(canonicalCalls, before.canonicalCalls);
        assert.equal(commitCalls, before.commitCalls); assert.equal(unknownCalls, before.unknownCalls);
      });
    }
    for (const alias of ["absolute", "file-url"] as const) await check(`audio-polish ${alias} cannot bypass protected source admission`, async () => {
      const absolute = inside(path.join(media, ".git/generated.wav"));
      const input = alias === "absolute" ? { type: "local_path", value: absolute } : { type: "url", value: pathToFileURL(absolute).href };
      const before = { rejected, providerCalls, canonicalCalls, commitCalls };
      const reply = await post(port, routes[1], body(routes[1], { input }));
      denied(routes[1], reply); assert.ok(rejected > before.rejected);
      assert.equal(providerCalls, before.providerCalls); assert.equal(canonicalCalls, before.canonicalCalls); assert.equal(commitCalls, before.commitCalls);
    });
    await check("failed canonical audio URL cannot downgrade into an unadmitted local fallback", async () => {
      const before = { rejected, providerCalls, canonicalCalls, commitCalls };
      const reply = await post(port, routes[1], body(routes[1], { input: { type: "url", value: "https://synthetic-canonical.invalid/unavailable.wav" }, local_relpath: ".git/generated.wav" }));
      denied(routes[1], reply); assert.ok(rejected > before.rejected); assert.equal(canonicalCalls, before.canonicalCalls + 1);
      assert.equal(providerCalls, before.providerCalls); assert.equal(commitCalls, before.commitCalls);
    });
    await check("mutating caller root configuration cannot grant new authority", async () => {
      roots.push(other); const before = rejected;
      const reply = await post(port, routes[0], body(routes[0], { local_root_abs: other, local_relpath: "escape.wav" }));
      assert.equal(reply.status, 403); assert.ok(rejected > before);
    });
    await check("new and replaced protected generations remain denied on every POST", async () => {
      const generation = `generation-${randomUUID()}`;
      await put(`media/.git/${generation}/source.wav`, canary);
      for (let version = 0; version < 2; version++) {
        for (const route of routes) denied(route, await post(port, route, body(route, { local_relpath: `.git/${generation}/source.wav` })));
        if (version === 0) { await fs.rename(inside(path.join(media, ".git", generation)), inside(path.join(media, ".git", `${generation}-old`))); await put(`media/.git/${generation}/source.wav`, canary); }
      }
      proof.protectedGenerations = { createdAfterServerStart: true, replacements: 1, deniedPostRequests: 6, clockOverridden: false };
    });
    await check("concurrent actual junction replacement cannot admit outside bytes through POST routes", async () => {
      if (!proof.links.some((x: any) => x.kind === "junction" && x.created)) {
        proof.race = { status: "UNAVAILABLE", reason: "JUNCTION_PERMISSION_BLOCKED" }; t.diagnostic("Native junction race unavailable."); return;
      }
      const selected = inside(path.join(media, "race")), parked = inside(path.join(media, "race-original"));
      await put("media/race/source.wav", wav());
      let stop = false, swaps = 0, locks = 0; let attackerError: unknown;
      const restoreOwnedFixture = async (action: () => Promise<void>) => {
        const deadline = Date.now() + 5000;
        for (;;) {
          try { await action(); return; }
          catch (e) {
            if (!["EPERM", "EACCES", "EBUSY"].includes((e as NodeJS.ErrnoException).code ?? "") || Date.now() >= deadline) throw e;
            locks++; await delay(10);
          }
        }
      };
      const attacker = (async () => {
        while (!stop) {
          let moved = false, linked = false;
          try { await fs.rename(selected, parked); moved = true; await fs.symlink(other, selected, "junction"); linked = true; swaps++; await delay(3); }
          catch (e) { if (!["EPERM", "EACCES", "EBUSY", "ENOENT"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e; locks++; }
          finally {
            if (linked) await restoreOwnedFixture(() => fs.unlink(selected));
            if (moved) await restoreOwnedFixture(() => fs.rename(parked, selected));
          }
          await delay(1);
        }
      })().catch(e => { attackerError = e; stop = true; });
      const firstAdmission = admissions.length;
      try { for (let i = 0; i < 6; i++) {
        const route = routes[i % routes.length], reply = await post(port, route, body(route, { local_relpath: "race/source.wav" }));
        assert.ok([200, 403, 404].includes(reply.status));
      } } finally { stop = true; await attacker; }
      assert.equal(attackerError, undefined); assert.ok(swaps > 0);
      for (const record of admissions.slice(firstAdmission)) if (record.admitted) assert.equal(record.bytesSha256, sha(wav()));
      proof.race = { status: "VERIFIED", swaps, lockDenials: locks, requests: 6, outsideBytesAdmitted: false };
    });
    await check("Anvil serves actual allowed HTML, JavaScript, mirrored assets and seekable media", async () => {
      const publicInventory = [];
      for (const file of ["teleprompter_pro.html", "index.html"]) {
        const bytes = await fs.readFile(path.join(workspace, "apps/anvil", file)); assert.ok(bytes.length < 1024 * 1024);
        const references = [...bytes.toString().matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]).filter(x => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(x));
        publicInventory.push({ path: `apps/anvil/${file}`, sha256: sha(bytes), bytes: bytes.length,
          directAssetExtensions: [...new Set(references.map(x => path.posix.extname(x.split(/[?#]/)[0])).filter(Boolean))].sort() });
      }
      const html = await get(port, "/anvil/panel.html"); assert.equal(html.status, 200);
      assert.match(html.bytes.toString(), /SYNTHETIC_ANVIL_ASSET/); assert.match(html.bytes.toString(), /SYNTHETIC_TRANSFORM/);
      const js = await get(port, "/anvil/main.js"); assert.equal(js.status, 200); assert.match(js.bytes.toString(), /syntheticFixtureOnly/);
      const mirror = await get(port, "/anvil/mirror.js"); assert.equal(mirror.status, 200); assert.match(mirror.bytes.toString(), /syntheticMirrorOnly/);
      const seek = await get(port, "/anvil/tone.wav", "bytes=0-31"); assert.equal(seek.status, 206); assert.deepEqual(seek.bytes, wav().subarray(0, 32));
      for (const name of ["styles.css", "site.webmanifest", "pixel.png"]) assert.equal((await get(port, `/anvil/${name}`)).status, 200);
      proof.anvilCompatibility = { publicInventory, generatedReferencedAssetTypes: [".html", ".js", ".css", ".webmanifest", ".png", ".wav"],
        actualPublicApplicationBootClaimed: false, generatedAssetsActuallyServed: true };
    });
    await check("Anvil fake protected and traversal requests are terminal before fallback", async () => {
      const before = anvilFallbacks;
      for (const name of [".git/canary.js", ".GiT/canary.js", "%2e%67%69%74/canary.js", ".git./canary.js", "%2e%2e/other/escape.wav", "..%5cother%5cescape.wav"]) {
        const r = await get(port, `/anvil/${name}`); assert.ok([400, 403, 404].includes(r.status)); assert.equal(r.bytes.includes(canary), false);
      }
      for (const target of ["/anvil%252f.git/canary.js", "/%61nvil/%zz", "/%61nvil%2f.git/%zz", "/anvil/%2e%2e/%2e%2e/other/escape.wav",
        "/anvil./main.js", "/anvil%20/main.js", "/anvil%2e/main.js"]) {
        const r = await get(port, target); assert.ok([400, 403, 404].includes(r.status)); assert.equal(r.bytes.includes(canary), false);
      }
      assert.equal(anvilFallbacks, before);
    });
    await check("Anvil rejects actual reparse and hardlinked source assets", async () => {
      for (const kind of ["junction", "hardlink"] as const) {
        const target = inside(path.join(fixture, "assets", kind === "junction" ? "outside-link" : "hardlink.wav"));
        try {
          if (kind === "junction") await fs.symlink(other, target, "junction"); else await fs.link(inside(path.join(other, "source.wav")), target);
          const reply = await get(port, kind === "junction" ? "/anvil/outside-link/source.wav" : "/anvil/hardlink.wav");
          assert.ok([400, 403, 404].includes(reply.status)); assert.equal(reply.bytes.includes(canary), false);
          proof.links.push({ kind: `anvil-${kind}`, created: true, actualOsLink: true });
        } catch (e) { if (!["EPERM", "EACCES", "ENOTSUP"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e;
          proof.links.push({ kind: `anvil-${kind}`, created: false, proofUnavailable: (e as NodeJS.ErrnoException).code }); }
      }
    });
    await check("a missing optional Anvil mirror stays unapproved when it appears later", async () => {
      const late = inside(path.join(fixture, "late-mirror"));
      const handler = createAnvilSourceMiddleware({ allowedRoots: [path.join(fixture, "assets"), late] });
      const isolated = http.createServer((req, res) => { void handler(req, res, () => { res.statusCode = 404; res.end(); }); });
      isolated.listen(0, "127.0.0.1"); await once(isolated, "listening"); const a = isolated.address(); assert(a && typeof a !== "string");
      try {
        assert.equal((await get(a.port, "/anvil/main.js")).status, 200);
        await put("late-mirror/late.js", "globalThis.shouldNotBeAdopted = true;");
        assert.equal((await get(a.port, "/anvil/main.js")).status, 200);
        assert.equal((await get(a.port, "/anvil/late.js")).status, 404);
      } finally { isolated.closeAllConnections(); await new Promise<void>((yes, no) => isolated.close(e => e ? no(e) : yes())); await handler.dispose(); }
    });
    await check("actual Vite aliases cannot bypass the guarded Anvil namespace", async () => {
      const { createServer } = await import("vite");
      await put("vite-public/anvil/public-alias.js", canary);
      const assetRoots = [path.join(fixture, "assets"), path.join(fixture, "asset-mirror")];
      const handler = createAnvilSourceMiddleware({ allowedRoots: assetRoots });
      const vite = await createServer({ configFile: false, root: fixture, publicDir: path.join(fixture, "vite-public"),
        cacheDir: path.join(fixture, "vite-cache"), logLevel: "silent", plugins: [{ name: "generated-physical-boundary",
          configureServer(server) { server.middlewares.use(handler); } }],
        server: { host: "127.0.0.1", port: 0, fs: { strict: true, allow: [fixture],
          deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", ...anvilAssetFsDenyPatterns(assetRoots)] } } });
      try {
        await vite.listen(); const address = vite.httpServer!.address(); assert(address && typeof address !== "string");
        let ancestorAliasMatchers = 0;
        for (const root of assetRoots) {
          const components = path.resolve(root).replaceAll("\\", "/").split("/");
          for (let i = 1; i < components.length; i++) for (const suffix of [".", " "]) {
            const aliased = [...components]; aliased[i] += suffix;
            assert.equal((vite.config as any).fsDenyGlob(aliased.join("/") + "/main.js"), true);
            ancestorAliasMatchers++;
          }
        }
        assert.equal((await get(address.port, "/anvil/main.js")).status, 200);
        for (const target of [`/@fs/${path.join(fixture, "assets/main.js").replaceAll("\\", "/")}`, `/@fs/${path.join(fixture, "assets./main.js").replaceAll("\\", "/")}`,
          "/assets/main.js", "/assets./main.js", "/anvil/public-alias.js", "/anvil./public-alias.js", "/anvil%20/public-alias.js", "/anvil%252f.git/canary.js"]) {
          const reply = await get(address.port, target); assert.ok([400, 403, 404].includes(reply.status)); assert.equal(reply.bytes.includes(canary), false);
        }
        proof.viteAliases = { actualViteServer: true, configFile: false, helperDenyPatternsApplied: true, guardedAssetStatus: 200, deniedAliases: 8, ancestorAliasMatchers };
      } finally { await vite.close(); await handler.dispose(); }
    });
    proof.admissionCounters = { admitted, rejected, providerCalls, canonicalCalls, commitCalls, unknownCalls };
    proof.admissions = admissions;
    await check("processing does not create optional caller-root mirrors through an output junction", async () => {
      assert.deepEqual((await fs.readdir(other)).sort(), outputSinkBefore);
      proof.outputMirror = { actualJunctionCreated: outputLinkCreated, sinkUnchanged: true, optionalLocalOutputPathsNull: true };
    });
  } finally {
    let cleanupError: unknown;
    try { if (server?.listening) { server.closeAllConnections(); await new Promise<void>((yes, no) => server!.close(e => e ? no(e) : yes())); } proof.serverClosed = true; }
    catch (e) { cleanupError = e; proof.serverClosed = false; }
    try { await guard?.dispose(); proof.guardDisposed = true; } catch (e) { cleanupError ??= e; proof.guardDisposed = false; }
    try { await anvil?.dispose(); proof.anvilDisposed = true; } catch (e) { cleanupError ??= e; proof.anvilDisposed = false; }
    globalThis.fetch = originalFetch; console.info = consoleInfo; console.warn = consoleWarn; proof.stageDiagnosticCount = stageDiagnostics;
    for (const [k, v] of Object.entries(previousEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    try {
      if (identity) {
        await ancestry(fixture); const current = await fs.lstat(fixture, { bigint: true }); assert.equal(current.dev, identity.dev); assert.equal(current.ino, identity.ino);
        const unlinkLinks = async (dir: string) => { for (const e of await fs.readdir(dir, { withFileTypes: true })) { const p = inside(path.join(dir, e.name)), s = await fs.lstat(p); if (s.isSymbolicLink()) await fs.unlink(p); else if (s.isDirectory()) await unlinkLinks(p); } };
        await unlinkLinks(fixture); await fs.rm(fixture, { recursive: true, force: false }); proof.fixtureRemoved = true;
      } else proof.fixtureRemoved = "NOT_CREATED";
    } catch (e) { cleanupError ??= e; proof.fixtureRemoved = false; }
    proof.finishedAt = new Date().toISOString(); proof.implementationUnchanged = (await Promise.all(sources.map(async (p, i) => sha(await fs.readFile(path.join(workspace, p))) === proof.implementation[i].sha256))).every(Boolean);
    proof.testSourceUnchanged = sha(await fs.readFile(fileURLToPath(import.meta.url))) === proof.testSourceSha256;
    try { await ancestry(scratch); const record = path.join(scratch, `forge-physical-file-admission-proof-${runId}.json`); const f = await fs.open(record, "wx");
      try { await f.writeFile(JSON.stringify(proof, null, 2) + "\n"); await f.sync(); } finally { await f.close(); } t.diagnostic(`Generated physical-file admission proof: ${record}`);
    } catch (e) { cleanupError ??= e; t.diagnostic(JSON.stringify(proof)); }
    if (cleanupError) throw cleanupError;
    assert.equal(proof.implementationUnchanged, true);
    assert.equal(proof.testSourceUnchanged, true);
  }
});
