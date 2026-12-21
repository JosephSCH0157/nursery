import assert from "node:assert/strict";
import { canSuggestPosition, dragBox, neighbors, previewBox, toFrameRect } from "../src/editor/hammerOverlayLayout";
import type { HammerVisualClip } from "../src/visuals/model/hammerVisualTypes";
import { intersectionArea } from "../src/features/auto-placement/reservedZones";
import test from "node:test";
import type { PlacementFrameEvidence } from "../src/features/auto-placement/placementFrameAnalysisAuthority";
import { resolveTimelinePlacementResult, timelinePlacementEntriesEqual } from "../src/editor/useHammerTimelineAutomaticPlacement";

const frameRef = Object.freeze({ captureEpoch: "epoch", captureRevision: 1, sourceIdentity: "media", sourcePresentationTimeSec: 20,
  inferenceTimestampMs: 1, width: 1000, height: 1000, coordinateSpace: "placement_source_pixels" as const, geometricRevision: "1000x1000" });
const alphaMask = new Uint8ClampedArray(1000 * 1000);
for (let y = 300; y < 700; y += 1) for (let x = 300; x < 700; x += 1) alphaMask[(y * 1000) + x] = 255;
const evidence: PlacementFrameEvidence = Object.freeze({ requestId: "p:r1", placementId: "p", expectedMediaRevision: "m1", frameRef,
  faceResult: { kind: "success", frameRef, faces: [], warnings: [] }, matteResult: { kind: "success", frameRef,
    matte: { width: 1000, height: 1000, alphaMask, featherPx: 0, temporalWeight: 0, quality: "medium",
      metadata: { providerName: "test", confidenceScore: 1, warnings: [] } },
    speakerMaskBounds: [{ x: 300, y: 300, width: 400, height: 400 }] } });

const base = { enabled: true, locked: false, opacity: 1, clip_id: "a", start_sec: 2, end_sec: 6,
  placement_status: "placed", source_mode: "seeded", ingest_state: "suggested",
  geometry: { x: 0.5, y: 0.5, width: 0.4, height: 0.4, anchor: "center" } } as HammerVisualClip;

test("only visible interval neighbors reserve space, excluding full-frame video", () => {
  const full = { ...base, clip_id: "full", geometry: { ...base.geometry, width: 1, height: 1 } };
  const fixed = { ...base, clip_id: "fixed", locked: true, start_sec: 5 };
  assert.deepEqual(neighbors([base, fixed, full, { ...fixed, start_sec: 6 }, { ...fixed, end_sec: 2 },
    { ...fixed, opacity: 0 }, { ...fixed, enabled: false }], base), [fixed]);
  assert.equal(canSuggestPosition(full, true), false);
  assert.deepEqual(previewBox(full), { leftPct: 0, topPct: 0, widthPct: 100, heightPct: 100 });
});

test("saved decisions, locks and custom boxes survive automatic analysis", () => {
  assert.equal(canSuggestPosition(base, false), true);
  assert.equal(canSuggestPosition({ ...base, locked: true }, true), false);
  assert.equal(canSuggestPosition({ ...base, ingest_state: "approved" }, false), false);
  assert.equal(canSuggestPosition({ ...base, source_mode: "manual" }, false), false);
  assert.equal(canSuggestPosition({ ...base, geometry: { ...base.geometry, x: 0.15 } }, false), false);
});

test("separate corners stay fixed, a collision uses a free corner and preserves subject clearance", () => {
  const box = { leftPct: 4, topPct: 4, widthPct: 20, heightPct: 20 };
  const other = { ...box, leftPct: 76 };
  assert.equal(resolveTimelinePlacementResult(box, evidence, [other]).status, "safe-existing");
  const result = resolveTimelinePlacementResult(box, evidence, [box, other]);
  assert.equal(result.status, "resolved-safe");
  if (result.status !== "resolved-safe") return;
  const rect = toFrameRect(result.transform, frameRef);
  assert.ok(result.transform.topPct > 50);
  for (const obstacle of [toFrameRect(box, frameRef), toFrameRect(other, frameRef), { x: 300, y: 300, width: 400, height: 400 }]) {
    assert.equal(intersectionArea(rect, obstacle), 0);
  }
  assert.equal(resolveTimelinePlacementResult(box, evidence, [
    { leftPct: 0, topPct: 0, widthPct: 100, heightPct: 100 },
  ]).status, "needs-review");
});

test("manual drag uses rendered dimensions and keeps proportional size at frame edges", () => {
  const origin = { leftPct: 4, topPct: 6, widthPct: 32, heightPct: 16 };
  const drag = { placementId: "x", origin, originAspectRatio: 2, mode: "move" as const, pointerStartX: 100, pointerStartY: 50 };
  for (const width of [640, 1280]) {
    const height = width * 9 / 16;
    const point = { clientX: 100 + width / 4, clientY: 50 + height / 2 };
    const moved = dragBox(drag, point, { width, height })!;
    assert.ok(Math.abs(moved.leftPct - 29) < 0.001 && Math.abs(moved.topPct - 56) < 0.001);
    const sized = dragBox({ ...drag, mode: "resize" }, point, { width, height })!;
    assert.equal(sized.widthPct / sized.heightPct, 2);
    assert.ok(sized.widthPct + sized.leftPct <= 100);
  }
});

test("timeline analysis leaves safe canonical geometry unchanged", () => {
  assert.deepEqual(resolveTimelinePlacementResult({ leftPct: 4, topPct: 4, widthPct: 20, heightPct: 20 }, evidence), { status: "safe-existing" });
});

test("timeline analysis resolves unsafe canonical geometry without mutating it", () => {
  const canonical = { leftPct: 35, topPct: 35, widthPct: 20, heightPct: 20 };
  const result = resolveTimelinePlacementResult(canonical, evidence);
  assert.equal(result.status, "resolved-safe");
  assert.deepEqual(canonical, { leftPct: 35, topPct: 35, widthPct: 20, heightPct: 20 });
  if (result.status === "resolved-safe") assert.notDeepEqual(result.transform, canonical);
});

test("same-reference tail item publishes waiting-evidence to resolved-safe transition", () => {
  const item = Object.freeze({ placementId: "tail", sessionIdentity: "session", sourceIdentity: "media", compositionPresentationTimeSec: 20,
    canonicalRevision: "c1", mediaRevision: "m1", geometryRevision: "g1" });
  const waiting = Object.freeze([{ item, status: "waiting-evidence" as const }]);
  const resolved = Object.freeze([{ item, status: "resolved-safe" as const,
    resolvedTransform: { leftPct: 5, topPct: 5, widthPct: 20, heightPct: 20 } }]);
  assert.equal(timelinePlacementEntriesEqual(waiting, resolved), false);
  assert.equal(timelinePlacementEntriesEqual(resolved, resolved), true);
});
