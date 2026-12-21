import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCanonicalAssetAuthority } from "@forge/tongs/canonical-asset-authority";
import { readHammerAssetAuthorityResponse } from "../src/lib/hammerAssetAuthorityResponse";

const expected = { canonicalAssetId: "intro", workspaceId: "workspace", workpieceId: "episode", expectedPath: "assets/intro.webm" };
const rpc = {
  canonical_asset_id: expected.canonicalAssetId, workspace_id: expected.workspaceId,
  scope: { kind: "workpiece", workpiece_id: expected.workpieceId, workspace_reuse_policy: "not_applicable" },
  state: "ready", code: null, path: expected.expectedPath, duration_ms: 1604, mime_type: "video/webm",
  provenance: { source_type: "upload" },
};
const http = normalizeCanonicalAssetAuthority(rpc);

test("a Tongs service response round-trips with its scope and media metadata", () => {
  assert.ok(http);
  assert.deepEqual(readHammerAssetAuthorityResponse(JSON.parse(JSON.stringify(http)), expected), http);
  assert.equal(readHammerAssetAuthorityResponse({ ...http, state: "processing" }, expected)?.state, "processing");
});

test("ambiguous, contradictory or unrelated authority cannot approve a placement", () => {
  for (const change of [
    { canonical_asset_id: "other" }, { canonicalAssetId: "other" }, { workspaceId: "other" },
    { path: "other" }, { scope: null }, { scope: { ...http?.scope, workpieceId: "other" } },
    { code: "canonical_asset_not_ready" }, { state: "unknown" },
  ]) assert.equal(readHammerAssetAuthorityResponse({ ...http, ...change }, expected), null);
});
