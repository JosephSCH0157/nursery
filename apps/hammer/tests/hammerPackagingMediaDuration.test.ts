import assert from "node:assert/strict";
import test from "node:test";
import { HAMMER_COMPOSITION_FIXTURES } from "../src/composition/hammerCompositionFixtures";
import { applyHammerCompositionCommand } from "../src/composition/hammerCompositionV2";
import { compileHammerRenderPlan, selectHammerPreviewOperations } from "../src/composition/hammerRenderPlanV1";
import { resolvePackagingTransport } from "../src/editor/hammerPackagingTransport";
import { packageReleaseTimeline } from "../src/editor/hammerPackagingTiming";
import type { HammerVisualTimelineState } from "../src/visuals/model/hammerVisualTypes";

function packaged(intro: number, outro: number) {
  const base = HAMMER_COMPOSITION_FIXTURES.packaged;
  return { ...base, source_media: base.source_media.map(m => ({ ...m,
    duration_ms: m.role === "intro" ? intro : m.role === "outro" ? outro : m.duration_ms })) };
}

for (const [intro, outro] of [[7168, 1200], [1240, 8930], [5000, 5000], [111, 115]]) {
  test(`transport, release and render use full ${intro}ms intro and ${outro}ms outro`, () => {
    const timing = { introDurationSec: intro / 1000, outroDurationSec: outro / 1000, compositionDurationSec: 60, issue: undefined };
    const plan = compileHammerRenderPlan(packaged(intro, outro));
    const raw = { clips: [{ system_type: "intro", start_sec: 0, end_sec: 6 },
      { system_type: "outro", start_sec: 54, end_sec: 60 }, { start_sec: 0, end_sec: 60 }] } as HammerVisualTimelineState;
    const projected = packageReleaseTimeline(raw, timing)!;
    for (const [index, role] of ["intro", "outro", "program"].entries()) {
      const clip = projected.clips[index]!;
      const op = plan.operations.find(o => o.kind === "video" && o.package_role === role)!;
      assert.deepEqual([op.start_sec, op.end_sec], [clip.start_sec, clip.end_sec]);
      assert.equal(op.source_end_sec, [intro / 1000, outro / 1000, 60][index]);
      for (const playheadSec of [op.start_sec, op.end_sec - 0.001]) {
        assert.equal(resolvePackagingTransport({ ...timing, playheadSec }).phase, role === "program" ? "composition" : role);
        assert.ok(selectHammerPreviewOperations(plan, playheadSec).includes(op));
      }
    }
    assert.equal(raw.clips[0]?.end_sec, 6);
    assert.equal(plan.duration_sec, (intro + 60000 + outro) / 1000);
  });
}

test("only an explicit trim shortens the package and the boundaries still touch", () => {
  const reduced = applyHammerCompositionCommand({ ...packaged(7168, 8000),
    automated_placements: [{ placement_id: "overlay", payload: { start_sec: 6, end_sec: 8 } }] },
    { type: "trim_clip", clip_id: "intro", start_sec: 1, end_sec: 4 });
  const plan = compileHammerRenderPlan(reduced);
  const videos = plan.operations.filter(o => o.kind === "video");
  assert.deepEqual(videos.map(o => [o.start_sec, o.end_sec]), [[0, 3], [3, 63], [63, 71]]);
  assert.equal(videos[0]?.source_start_sec, 1);
  assert.deepEqual(reduced.automated_placements[0]?.payload, { start_sec: 4, end_sec: 6 });
  assert.throws(() => compileHammerRenderPlan(packaged(0, 2500)), /duration_unavailable/);
});

test("outro trims use displayed boundaries and intro trims respect locked tracks", () => {
  const base = packaged(7000, 8000);
  const trimmed = applyHammerCompositionCommand(base,
    { type: "trim_clip", clip_id: "outro", start_sec: 68, end_sec: 71 });
  const last = compileHammerRenderPlan(trimmed).operations.find(op => op.kind === "video" && op.package_role === "outro");
  assert.deepEqual([last?.start_sec, last?.end_sec, last?.source_start_sec], [67, 70, 1]);
  const [track] = base.tracks;
  const locked = { ...base, tracks: [
    { ...track!, clips: track!.clips.slice(0, 1) },
    { ...track!, track_id: "locked", locked: true, clips: track!.clips.slice(1) },
  ] };
  assert.throws(() => applyHammerCompositionCommand(locked,
    { type: "trim_clip", clip_id: "intro", start_sec: 1, end_sec: 4 }), /track_locked/);
});
