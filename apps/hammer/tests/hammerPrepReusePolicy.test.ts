import assert from "node:assert/strict";
import test from "node:test";
import {
  reconcileTranscriptReuseVisualPlacements,
  shouldEnsureVisualPlacementsOnTranscriptReuse,
} from "../src/editor/hammerPrepReusePolicy";
import type { HammerPersistenceSnapshot } from "../src/persistence/hammerPersistenceContract";

test("an unavailable service projection requires authenticated refresh and survives failure intact", async () => {
  const snapshot = {visual_timeline:{data:null}, visual_placements:{data:{
    schema_version:1,status:"not_started",placements:[],source_refs:["transcript:saved","visual-package:visual_package_unavailable"],
  }}} as unknown as HammerPersistenceSnapshot;
  const before = structuredClone(snapshot);
  await assert.rejects(reconcileTranscriptReuseVisualPlacements({snapshot,transcriptId:"saved",ensure:async () => {
    throw Error("group authority missing");
  }}),/group authority/);
  assert.deepEqual(snapshot,before);
});

test("a saved revision without a timeline can reopen without publishing placements", async () => {
  const snapshot = {
    visual_timeline: { data: null },
    visual_placements: { data: { schema_version: 1, placements: [], source_refs: ["transcript:saved"] } },
  } as unknown as HammerPersistenceSnapshot;
  assert.equal(await reconcileTranscriptReuseVisualPlacements({
    snapshot, transcriptId: "saved", ensure: async () => { throw new Error("Storage additions paused"); },
  }), snapshot);
  assert.equal(shouldEnsureVisualPlacementsOnTranscriptReuse(snapshot, "changed"), true);
  await assert.rejects(reconcileTranscriptReuseVisualPlacements({
    snapshot, transcriptId: "changed", ensure: async () => { throw new Error("Storage additions paused"); },
  }), /Storage additions paused/);
});

test("the transcript-reuse path with a canonical timeline performs zero compatibility placement work or writes", async () => {
  let ensureCalls = 0;
  let artifactWrites = 0;
  const snapshot = { visual_timeline: { data: { version: 2 } } } as unknown as HammerPersistenceSnapshot;
  const result = await reconcileTranscriptReuseVisualPlacements({
    snapshot,
    ensure: async () => {
      ensureCalls += 1;
      artifactWrites += 1;
      return snapshot;
    },
  });
  assert.equal(result, snapshot);
  assert.equal(ensureCalls, 0);
  assert.equal(artifactWrites, 0);
});

test("placement derivation remains available only when canonical timeline authority is absent", () => {
  assert.equal(shouldEnsureVisualPlacementsOnTranscriptReuse(null), true);
  assert.equal(shouldEnsureVisualPlacementsOnTranscriptReuse({ visual_timeline: { data: null } } as unknown as HammerPersistenceSnapshot), true);
});
