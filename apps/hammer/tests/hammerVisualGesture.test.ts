import test from "node:test";
import assert from "node:assert/strict";
import { visualWindow } from "../src/editor/hammerVisualGesture";
import { fullVideoEnd, verifiedVideoSeconds } from "../src/editor/hammerBrollDuration";
import { resolvePackagingTransport } from "../src/editor/hammerPackagingTransport";
import { createHammerAutoPlacementFixtureTimeline } from "../src/dev/hammerAutoPlacementFixture";
import { hammerVisualTimelineReducer } from "../src/visuals/state/hammerVisualReducer";

test("movement snaps the origin only, independent of intro and outro length", () => {
  const transport = resolvePackagingTransport({ introDurationSec: 7.168, compositionDurationSec: 100, outroDurationSec: 2.501, playheadSec: 7.168 });
  assert.equal(transport.compositionPlayheadSec, 0);
  let start = 10, end = 14.067;
  for (let i = 0; i < 30; i++) {
    const result = visualWindow(start, end, transport.totalDurationSec / 100, 100, "move", i % 2 === 0)!;
    start = result.startSec;
    end = result.endSec;
    assert.equal((end - start).toFixed(3), "4.067");
  }
  assert.equal(visualWindow(10, 14.067, 500, 100, "move")?.endSec, 100);
  assert.deepEqual(visualWindow(10, 14, -5, 100, "resize_start"), { startSec: 5, endSec: 14 });
  assert.deepEqual(visualWindow(10, 14, -2, 100, "resize_end"), { startSec: 10, endSec: 12 });
});

test("the reducer rejects trims of moving assets even without a governed graph", () => {
  for (const kind of ["broll", "reference_clip", "image"] as const) {
    const timeline = createHammerAutoPlacementFixtureTimeline();
    timeline.assets[0]!.kind = kind;
    const clip = timeline.clips[0]!;
    Object.assign(clip, { locked: false, start_sec: 10, end_sec: 14.067 });
    const action = { type: "UPDATE_CLIP_TIMING" as const, clip_id: clip.clip_id,
      start_sec: 11, end_sec: 14, updated_at: "2026-12-21T00:00:00.000Z" };
    const edited = hammerVisualTimelineReducer(timeline, action);
    assert.equal(edited.clips[0]?.end_sec, kind === "image" ? 14 : 14.067);
    const moved = hammerVisualTimelineReducer(timeline, { ...action, end_sec: 15.067 });
    assert.equal(moved.clips[0]?.end_sec, 15.067);
  }
});

test("video placement uses registered milliseconds and never shortens to fit", async () => {
  assert.throws(() => fullVideoEnd(9, 4.067, 10), /more room/);
  assert.equal(fullVideoEnd(2, 4.067, 10), 6.067);
  await assert.rejects(verifiedVideoSeconds({ state: "invalid" } as never, "fixture", "clip.mp4"), /registration/);
});
