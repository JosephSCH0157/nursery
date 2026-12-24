import { createServer } from "node:http";
import { requestHammerVideoMaster } from "../../nursery/server/tongs/hammer-video-transport";

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { kernelSigma } from "../src/features/visual-effects/effects/backgroundBlurRenderer";
import { buildHammerBaseMediaProjection } from "../src/composition/hammerBaseMediaComposition";
import { projectLegacyHammerCompositionV2 } from "../src/composition/hammerLegacyCompositionProjection";
import { compileHammerRenderPlan } from "../src/composition/hammerRenderPlanV1";
import { projectBackgroundTracks } from "../src/editor/hammerBackgroundProjection";
import { backgroundRenderBody, buildBackgroundTimeline } from "../../nursery/server/tongs/hammer-background-timeline";
import type { HammerEditorialAuthorityGraph } from "../../../packages/contracts/hammer/editorial-authority.contract";

test("reference kernel uses the same apparent radius across backing sizes", () => {
  assert.equal(kernelSigma(14, 960), 14/3);
  assert.equal(kernelSigma(14, 480), 7/3);
  assert.equal(kernelSigma(14, 1920), 28/3);
  assert.equal(kernelSigma(0, 960), 0);
});

test("saved ripple edits retain source offsets and reject changed bytes", async () => {
  const bytes = Buffer.from("disposable identity");
  const base = buildHammerBaseMediaProjection({ workspaceId:"ws", workpieceId:"episode",
    recordingRevisionId:"revision", canonicalRecordingId:"recording", mediaId:"camera", mediaPath:"camera.webm",
    mediaSha256:createHash("sha256").update(bytes).digest("hex"), mimeType:"video/webm",
    durationMs:10000, transcriptId:null, createdAt:"2026-01-01T00:00:00Z" });
  const graph = { operations: [ { sequence:1, lifecycle:"active", instruction:{ type:"ripple_delete", start_sec:2, end_sec:4 } },
    { sequence:2, lifecycle:"active", instruction:{ type:"ripple_delete", start_sec:3, end_sec:4 } }] } as unknown as HammerEditorialAuthorityGraph;
  const projection = await projectBackgroundTracks(base, graph, null);
  const composition = projectLegacyHammerCompositionV2(projection);
  const plan = compileHammerRenderPlan(composition);
  const timeline = buildBackgroundTimeline(composition, plan);
  assert.deepEqual(timeline.clips.map(c => [c.start,c.end,c.offset]), [[0,60,0],[60,90,120],[90,210,180]]);
  assert.throws(() => backgroundRenderBody(timeline, {}, Buffer.from("changed"), bytes, null, []), /identity mismatch/);
  const wire = Buffer.concat(backgroundRenderBody(timeline, {}, bytes, bytes, null, []));
  const offset = wire.readUInt32BE() + 4;
  assert.deepEqual(wire.subarray(offset), Buffer.concat([bytes, bytes]));
  assert.throws(() => buildBackgroundTimeline(composition, { ...plan, duration_sec: 8 }), /timeline/);
});

test("video transport binds the worker token and rejects incomplete, redirected and unverified results", async () => {
  const received: string[] = [];
  const server = createServer(async (req, res) => {
    const parts: Buffer[] = [];
    for await (const chunk of req) parts.push(chunk);
    const mode = Buffer.concat(parts).toString();
    received.push(mode);
    if (req.headers.authorization !== "Bearer disposable" || req.url !== "/render/background-effect"
        || req.headers["content-type"] !== "application/vnd.forge.background-v1"
        || req.headers["content-length"] !== String(mode.length)) {
      res.writeHead(401).end();
      return;
    }
    if (mode === "redirect") {
      res.writeHead(307, { location: "/disallowed" }).end();
      return;
    }
    if (mode === "oversize") {
      res.writeHead(413).end();
      return;
    }
    res.writeHead(200, { "content-type": "video/mp4", "content-length": mode === "short" ? 5 : 4,
      ...(mode !== "missing" ? { "x-forge-render-evidence": "fixture" } : {}), connection: "close" });
    res.end("data");
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const client = { baseUrl: "http://127.0.0.1:" + address.port, serviceToken: "disposable",
      callerId: "worker" as const, timeoutMs: 1000, maxAttempts: 1, retryDelayMs: 0 };
    const send = (mode: string) => requestHammerVideoMaster(client, [Buffer.from(mode.slice(0, 1)), Buffer.from(mode.slice(1))]);
    const result = await send("valid");
    assert.equal(result.output.toString(), "data");
    assert.equal(result.encodedEvidence, "fixture");
    await assert.rejects(send("missing"), /Invalid video master/);
    await assert.rejects(send("redirect"), /307/);
    await assert.rejects(send("oversize"), /size limit/);
    await assert.rejects(send("short"));
    assert.deepEqual(received, ["valid", "missing", "redirect", "oversize", "short"]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("visual plan survives JSON reopening without promoting a legacy playback reference", async t => {
  const base = buildHammerBaseMediaProjection({ workspaceId:"ws", workpieceId:"episode",
    recordingRevisionId:"revision", canonicalRecordingId:"recording", mediaId:"camera", mediaPath:"camera.webm",
    mediaSha256:"a".repeat(64), mimeType:"video/webm", durationMs:10000, transcriptId:null, createdAt:"2026-01-01T00:00:00Z" });
  const graph = { operations: [] } as unknown as HammerEditorialAuthorityGraph;
  const id = "e2510035-058f-47a3-ade9-bb928f86a423";
  const path = "assets/still.png";
  const asset = { asset_id:"still", asset_ref:id, path, kind:"image", canonical_asset_id:id as string | undefined };
  const clip = { asset_id:"still", clip_id:"image-1", system_type:undefined, locked:false, enabled:true,
    z_index:0, animation:{ preset:"none" }, opacity:1, start_sec:1, end_sec:5,
    geometry:{ x:0, y:0, width:0.3, height:0.3, anchor:"top_left" } };
  const visual = { assets:[asset], clips:[clip] } as unknown as Parameters<typeof projectBackgroundTracks>[2];
  const globals = { window:globalThis, __forge_supabase_client__:{
    auth:{ getSession: async () => ({ access_token:"fixture" }) },
  } };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable:true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  t.mock.method(globalThis, "fetch", async () => Response.json({ data:{ authority:{
    state:"ready", code:null, canonicalAssetId:id, workspaceId:"ws", assetKind:"image", path,
    scope:{ kind:"workpiece", workpieceId:"episode", workspaceReusePolicy:"not_applicable" },
    contentHash:"b".repeat(64), storageBucket:"forge-workpieces", storageObjectKey:"workpieces/episode/" + path,
    assetStatus:"ready", readyAt:"2026-01-01T00:00:00Z", mimeType:"image/png", bytes:10,
  } } }));
  const projection = await projectBackgroundTracks(base, graph, visual);
  const composition = projectLegacyHammerCompositionV2(projection);
  const reopened = JSON.parse(JSON.stringify(composition));
  assert.equal(compileHammerRenderPlan(composition).fingerprint, compileHammerRenderPlan(reopened).fingerprint);
  assert.equal(composition.fingerprint, projectLegacyHammerCompositionV2(JSON.parse(JSON.stringify(projection))).fingerprint);
  asset.canonical_asset_id = undefined;
  await assert.rejects(projectBackgroundTracks(base, graph, visual), /registration/);
});
