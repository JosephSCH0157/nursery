import { readFileSync } from "node:fs";
import { createEmptyVisualTimelineState } from "../src/visuals/model/hammerVisualDefaults";
import { buildHammerVisualTimelineSaveRequest, loadHammerVisualTimelineStateFromSnapshot } from "../src/visuals/persistence/hammerVisualTimelinePersistence";
import { migrateLegacyPlacementRecordToAsset, migrateLegacyPlacementRecordToClip } from "../src/visuals/model/hammerVisualMigrations";
import { resolvePackagingTransport } from "../src/editor/hammerPackagingTransport";
import { evaluateHammerBrollConsistency } from "../src/editor/hammerBrollConsistency";
import { createServer } from "node:http";
import { requestHammerVideoMaster } from "../../nursery/server/tongs/hammer-video-transport";

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { buildProgramSegments, canRenderProgramAudio } from "../src/editor/hammerFinalAudioRenderExecution";
import { buildHammerTimelineAudioRenderPlan } from "../src/editor/hammerAudioTimelineRenderPlan";
import { kernelSigma } from "../src/features/visual-effects/effects/backgroundBlurRenderer";
import { buildHammerBaseMediaProjection } from "../src/composition/hammerBaseMediaComposition";
import { projectLegacyHammerCompositionV2 } from "../src/composition/hammerLegacyCompositionProjection";
import { compileHammerRenderPlan } from "../src/composition/hammerRenderPlanV1";
import { applyWaveformCuts,keptSpans,overlaySkips,waveformCuts,rebaseWaveformEdit } from "../src/editor/hammerWaveformCuts";
import { previewProgram,presenterRanges, projectBackgroundTracks } from "../src/editor/hammerBackgroundProjection";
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
  const dipGraph = {operations:[{lifecycle:"active",instruction:{type:"dip_to_black",start_sec:4,end_sec:5}}]} as unknown as HammerEditorialAuthorityGraph;
  const projected = await projectBackgroundTracks(base,dipGraph,null,[{startSec:1,endSec:2}]);
  const dipped = {...projectLegacyHammerCompositionV2(projected),editorial_authority:{...dipGraph}};
  const timed = buildBackgroundTimeline(dipped,compileHammerRenderPlan(dipped));
  assert.deepEqual(timed.dips,[{start:90,end:120}]);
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
  const legacy = (type:string, lifecycle="active") => ({operations:[{instruction:{type},lifecycle}]}) as unknown as HammerEditorialAuthorityGraph;
  assert.throws(()=>presenterRanges(10,legacy("cut_range")),/range cut/);
  await assert.rejects(projectBackgroundTracks(base,legacy("cut_range"),null),/range cut/);
  await assert.rejects(projectBackgroundTracks(base,legacy("overlay_graphic"),null),/legacy graphic/);
  assert.deepEqual(presenterRanges(10,legacy("overlay_graphic")),[{start:0,end:10}]);
  for (const type of ["cut_range","overlay_graphic"]) await projectBackgroundTracks(base,legacy(type,"superseded"),null);
  const id = "e2510035-058f-47a3-ade9-bb928f86a423";
  const path = "assets/still.png";
  const asset = { asset_id:"still", asset_ref:id, path, kind:"image", canonical_asset_id:id as string | undefined };
  const clip = { asset_id:"still", clip_id:"image-1", system_type:undefined, locked:false, enabled:true,
    z_index:0, animation:{ preset:"none" }, opacity:1, start_sec:1, end_sec:5,
    geometry:{ x:0, y:0, width:0.3, height:0.3, anchor:"top_left" } };
  const visual = { assets:[asset], clips:[clip] } as unknown as Parameters<typeof projectBackgroundTracks>[2];
  await assert.rejects(projectBackgroundTracks(base, graph, {
    ...visual!, packaging: {version:1, intro_asset_id:id, outro_asset_id:null, intro_source:"manual", outro_source:null},
  }), /selected intro/);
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
  let intro = false;
  t.mock.method(globalThis, "fetch", async () => Response.json({ data:{ authority:{
    state:"ready", code:null, canonicalAssetId:id, workspaceId:"ws", assetKind:intro ? "source_desk_video" : "image", path, durationMs:intro ? 7168 : null,
    scope:{ kind:"workpiece", workpieceId:"episode", workspaceReusePolicy:"not_applicable" },
    contentHash:"b".repeat(64), storageBucket:"forge-workpieces", storageObjectKey:"workpieces/episode/" + path,
    assetStatus:"ready", readyAt:"2026-01-01T00:00:00Z", mimeType:intro ? "video/mp4" : "image/png", bytes:10,
  } } }));
  const projection = await projectBackgroundTracks(base, graph, visual);
  const composition = projectLegacyHammerCompositionV2(projection);
  const reopened = JSON.parse(JSON.stringify(composition));
  assert.equal(compileHammerRenderPlan(composition).fingerprint, compileHammerRenderPlan(reopened).fingerprint);
  assert.equal(composition.fingerprint, projectLegacyHammerCompositionV2(JSON.parse(JSON.stringify(projection))).fingerprint);
  asset.canonical_asset_id = undefined;
  await assert.rejects(projectBackgroundTracks(base, graph, visual), /registration/);
  asset.canonical_asset_id = id;
  Object.assign(clip,{placement_status:"uncertain"});
  await assert.rejects(projectBackgroundTracks(base, graph, visual), /Confirm/);
  intro = true;
  for (const extension of ["hold","loop"] as const) {
    const extended = {...visual!,assets:[{...visual!.assets[0]!,kind:"broll" as const}],
      clips:[{...visual!.clips[0]!,placement_status:"placed" as const,footage_extension:extension,start_sec:0,end_sec:9}]};
    const cut = await projectBackgroundTracks(base,graph,extended,[{startSec:1,endSec:2}]);
    const reloaded = JSON.parse(JSON.stringify(projectLegacyHammerCompositionV2(cut)));
    const layer = buildBackgroundTimeline(reloaded,compileHammerRenderPlan(reloaded)).layers[0]!;
    assert.equal(layer.extension,extension);
    assert.deepEqual(layer.skips,[{at:30,frames:30}]);
    assert.equal(layer.end,240);
  }
  Object.assign(clip,{placement_status:"placed",system_type:"intro",start_sec:0,end_sec:7.168});
  const intervals = async () => {
    const projected = await projectBackgroundTracks(base, graph, visual);
    const saved = JSON.parse(JSON.stringify(projectLegacyHammerCompositionV2(projected)));
    return buildBackgroundTimeline(saved,compileHammerRenderPlan(saved)).clips.map(c => [c.start,c.end]);
  };
  assert.deepEqual(await intervals(),[[0,215],[215,515]]);
  clip.end_sec=6;
  await assert.rejects(intervals(),/Review/);
  Object.assign(clip,{package_end_ms:6000});
  assert.deepEqual(await intervals(),[[0,180],[180,480]]);

  // The offline Linux decoder consumes the exact same frame manifests.
  const cases = JSON.parse(readFileSync(new URL("../../../forge-ffmpeg/packaging.test.json", import.meta.url), "utf8"));
  const outroId = "91a78ee0-1223-4638-bc34-1bff317a9331";
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const isOutro = String(input).includes(outroId);
    const file = isOutro ? "assets/outro.mp4" : "assets/intro.mp4";
    return Response.json({data:{authority:{
      state:"ready", code:null, canonicalAssetId:isOutro ? outroId : id, workspaceId:"ws",
      assetKind:"source_desk_video", path:file, durationMs:isOutro ? 1000 : 7168,
      scope:{kind:"workpiece",workpieceId:"episode",workspaceReusePolicy:"not_applicable"},
      contentHash:"b".repeat(64), storageBucket:"forge-workpieces", storageObjectKey:"workpieces/episode/" + file,
      assetStatus:"ready", readyAt:"2026-01-01T00:00:00Z", mimeType:"video/mp4",bytes:10,
    }}});
  });
  const source = buildHammerBaseMediaProjection({ workspaceId:"ws", workpieceId:"episode",
    recordingRevisionId:"revision", canonicalRecordingId:"recording", mediaId:"camera", mediaPath:"camera.webm",
    mediaSha256:"a".repeat(64), mimeType:"video/webm", durationMs:2000, transcriptId:null, createdAt:"2026-01-01T00:00:00Z" });
  assert.deepEqual(cases.map((c:{duration:number}) => c.duration), [7168,6000]);
  for (const expected of cases) {
    const parts = (["intro","outro"] as const).map((role, index) => {
      const assetId = index ? outroId : id;
      const record = {placement_id:role, entry_id:"packaging:" + role, anchor_segment_id:"seg",
        matched_segment_ids:["seg"], anchor_text:null, asset_id:assetId, asset_ref:assetId,
        canonical_asset_id:assetId, canonical_asset_state:"canonical_proven" as const, canonical_asset_content_hash:"b".repeat(64),
        asset_path:"assets/" + role + ".mp4", storage_key:null, label:role, visual_mode:"packaging_" + role,
        start_sec:index ? 2 : 0, end_sec:index ? 3 : expected.duration/1000, confidence:null,
        timing_source:"ordered_fallback" as const, status:"placed" as const, ingest_state:"approved" as const,
        uncertainty_flags:[], overlay_z_index:index+1, overlay_opacity:1, animation_preset:"none" as const,
        overlay_geometry:{x:0,y:0,width:1,height:1,anchor:"top_left" as const}};
      const input = {record, asset_id:assetId};
      return {asset:{...migrateLegacyPlacementRecordToAsset(input),kind:"broll" as const},
        clip:{...migrateLegacyPlacementRecordToClip(input),system_type:role,system_asset_id:assetId,system_managed:true,
          ...(!index && expected.duration === 6000 ? {package_end_ms:6000} : {})}};
    });
    const timeline = createEmptyVisualTimelineState({ assets:parts.map(p=>p.asset), clips:parts.map(p=>p.clip),
      packaging:{version:1,intro_asset_id:id,outro_asset_id:outroId,intro_source:"manual",outro_source:"manual"},
      lanes:[{lane_id:"lane:primary", label:"Visuals",clip_ids:["intro","outro"]}] });
    const restored = loadHammerVisualTimelineStateFromSnapshot(JSON.parse(JSON.stringify({
      ...buildHammerVisualTimelineSaveRequest({timeline}), visual_placements:{data:null}, editor_session:{data:null},
    })));
    const consistency = () => evaluateHammerBrollConsistency({graph, visualTimeline:restored}).findings;
    assert.deepEqual(consistency(), []);
    const first = restored.clips[0]!;
    restored.clips.push({...first, clip_id:"second-use", system_type:undefined, visual_mode:"broll"});
    assert.deepEqual(consistency().map(f=>f.clipId),["second-use"]);
    restored.clips.pop();
    const selection = restored.packaging.intro_asset_id;
    restored.packaging.intro_asset_id = outroId;
    assert.equal(consistency()[0]?.code,"timeline_clip_without_operation");
    restored.packaging.intro_asset_id = selection;
    const timing = resolvePackagingTransport({introDurationSec:restored.clips[0]!.end_sec, compositionDurationSec:2,
      outroDurationSec:1, playheadSec:expected.duration/1000});
    assert.equal(timing.phase,"composition");
    const projection = await projectBackgroundTracks(source, graph, restored);
    const saved = JSON.parse(JSON.stringify(projectLegacyHammerCompositionV2(projection)));
    const compiled = buildBackgroundTimeline(saved,compileHammerRenderPlan(saved));
    assert.deepEqual(compiled.assets.map(a=>a.id),[id,outroId]);
    assert.deepEqual(compiled.clips,expected.clips);
    assert.equal(compiled.clips[1]!.start,Math.round(timing.compositionOffsetSec*30));
  }
});

test("program audio keeps silence and muted time, removes only ripple cuts and shifts ducking past intro", () => {
  const primary = {kind:"primary_dialogue",start_sec:7.168,end_sec:10.168,posture:"authoritative"};
  const duck = {kind:"duck_region",start_sec:9.168,end_sec:10.168,posture:"authoritative",meta:{duck_gain_db:-6}};
  const assembly = {export_timeline:{audio_layers:[primary,duck],unsupported_or_degraded_ops:[]}} as unknown as Parameters<typeof buildProgramSegments>[1];
  const cut = {operations:[{sequence:1,lifecycle:"active",instruction:{type:"ripple_delete",start_sec:2,end_sec:3}}]} as unknown as HammerEditorialAuthorityGraph;
  const spans = buildProgramSegments([{start_sec:1,end_sec:2,is_disabled:true}] as Parameters<typeof buildProgramSegments>[0],assembly,cut,4000);
  const plan = buildHammerTimelineAudioRenderPlan({segments:spans});
  assert.deepEqual(plan?.activeSegments.map(s => [s.start_sec,s.end_sec,s.gain_db]),[[0,1,0],[1,2,0],[3,4,-6]]);
  assert.equal(plan?.activeSegments[1]?.gain_linear,0);
  assert.match(plan!.filterComplex,/volume=0\.000000/);
  const laterCut = {operations:[{sequence:1,lifecycle:"active",instruction:{type:"ripple_delete",start_sec:1,end_sec:3}}]} as unknown as HammerEditorialAuthorityGraph;
  const batch = {operations:[1,4].map((start_sec,sequence)=>({sequence,lifecycle:"active",instruction:{type:"ripple_delete",start_sec,end_sec:start_sec+1}}))} as unknown as HammerEditorialAuthorityGraph;
  const clean = waveformCuts({version:"v1",operations:[1,5].map((start_sec,k)=>({id:"cleanup:fixture:"+k,type:"cut",start_sec,end_sec:start_sec+1}))},8,batch);
  assert.deepEqual(clean,[]);
  const rebased = rebaseWaveformEdit({version:"v1",operations:[{id:"audio-cut:fixture",type:"cut",start_sec:4,end_sec:5}]},[{startSec:1,endSec:3}]);
  assert.deepEqual(waveformCuts(rebased,3,laterCut),[{startSec:2,endSec:3}]);
  const clock = previewProgram(5,laterCut);
  assert.equal(clock.length,3);
  assert.equal(clock.sourceAt(1),3);
  assert.equal(clock.sourceAt(clock.programAt(2)),3);
  assert.equal(clock.programAt(4),2);
  const wave = structuredClone(assembly);
  Object.assign(wave.export_timeline,{visual_layers:[],transition_layers:[],caption_timing_map:[],final_duration_sec:10.168});
  assert.deepEqual(overlaySkips(0,1,[{startSec:.1,endSec:.25}],7.168),[{at:3,frames:4}]);
  for (const intro of [0,.01,.033,6,7.168]) {
    const cuts = [{startSec:.1,endSec:.25},{startSec:.6,endSec:.69}];
    const skipped = overlaySkips(0,1,cuts,intro).reduce((sum,s)=>sum+s.frames,0);
    assert.equal(Math.round((intro+.76)*30)-Math.round(intro*30)+skipped,30);
  }
  assert.deepEqual(overlaySkips(2,5,[{startSec:1,endSec:2.5},{startSec:3,endSec:3.5},{startSec:4,endSec:6}]),
    [{at:0,frames:15},{at:15,frames:15},{at:30,frames:30}]);
  const manual = applyWaveformCuts(wave,{version:"v1",operations:[
    {type:"cut",id:"composition:transcript-delete-range:0",start_sec:1,end_sec:3},
    {type:"cut",id:"trim",start_sec:.25,end_sec:.75},
  ]},laterCut);
  assert.deepEqual(manual,[{start_sec:.25,end_sec:.75}]);
  assert.equal(wave.export_timeline.final_duration_ms,9668);
  const ranges = keptSpans(presenterRanges(5,laterCut),wave.export_timeline.waveformCuts!);
  assert.deepEqual(ranges.map(r=>[r.start,r.end]),[[0,.25],[.75,1],[3,5]]);
  const partial = buildProgramSegments([{start_sec:2,end_sec:3,is_disabled:true}] as Parameters<typeof buildProgramSegments>[0],wave,laterCut,5000);
  assert.deepEqual(partial.map(s=>[s.start_sec,s.end_sec,s.is_muted]),[[0,.25,false],[.75,1,false],[3,4,false],[4,5,true]]);
  const muted = buildProgramSegments([{start_sec:2,end_sec:3,is_disabled:true},{start_sec:1,end_sec:2,gain_db:2}] as Parameters<typeof buildProgramSegments>[0],assembly,laterCut,5000);
  assert.deepEqual(muted.map(s=>[s.start_sec,s.end_sec,s.gain_db,s.is_muted]),[[0,1,0,false],[3,4,2,false],[4,5,-6,true]]);
  assert.equal(canRenderProgramAudio(assembly,{blockingReasons:[{code:"broll_linked_duck_divergence"}],reviewReasons:[]}),false);
  const review = {blockingReasons:[],reviewReasons:[{code:"podcast_master_export_only"}]};
  assert.equal(canRenderProgramAudio(assembly,review),false);
  const master = {kind:"podcast_master_pass",meta:{preview_mode:"export_only"},posture:"authoritative"};
  const mastered = {export_timeline:{...assembly.export_timeline,audio_layers:[primary,master]}} as unknown as typeof assembly;
  assert.equal(canRenderProgramAudio(mastered,review),true);
  master.posture="degraded";
  assert.equal(canRenderProgramAudio(mastered,review),false);
  assert.equal(canRenderProgramAudio(assembly,{blockingReasons:[{code:"operation_unavailable"}],reviewReasons:[]}),false);
  assert.equal(canRenderProgramAudio(assembly,{blockingReasons:[{code:"broll_asset_binding_mismatch"}],reviewReasons:[]}),true);
});
