// Run from repository root. Use Git objects by default. No checkout, network, DB or emitted build.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto, { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const ts = createRequire(new URL("../apps/nursery/package.json", import.meta.url))("typescript");
const published = "bbafc93db6d02109264efbb75cada045f926c404";
const accepted = "dac66f09cecb304e0eaaece6d93642289c433cee";
const git = (...args) => execFileSync("git", args, { maxBuffer: 8_000_000 });
const oid = (ref) => git("rev-parse", "--verify", ref).toString().trim();
const candidate = oid("HEAD");
git("merge-base", "--is-ancestor", accepted, candidate);
const source = (ref, path) => git("cat-file", "blob", ref + ":" + path).toString();
const hammer = "apps/hammer/src";
const tongs = "packages/tongs/src/workpiece-commit-api.ts";
const digest = (s) => createHash("sha256").update(s).digest("hex");
const plain = (x) => JSON.parse(JSON.stringify(x));

// Recalculate the proposed tree using the original binary entries. Only the
// indicated directory's child OID changes at each level. Never write objects.
let overlay = oid(published + ":" + hammer);
for (const [dir, name] of [["apps/hammer", "src"], ["apps", "hammer"], ["", "apps"]]) {
  const tree = git("cat-file", "tree", candidate + ":" + dir);
  const child = oid(candidate + ":" + (dir ? dir + "/" : "") + name);
  const entry = Buffer.from("40000 " + name + "\0");
  const index = tree.indexOf(Buffer.concat([entry, Buffer.from(child, "hex")]));
  assert.ok(index >= 0, name);
  Buffer.from(overlay, "hex").copy(tree, index + entry.length);
  overlay = createHash("sha1").update("tree " + tree.length + "\0").update(tree).digest("hex");
}
console.log({ published, accepted, candidate, candidateTree: oid(candidate + "^{tree}"),
  hammerSource: oid(published + ":" + hammer), proposedRecoveryTree: overlay });

// Evaluate just the modules under test. Unused editor imports are empty and
// fail if called. All external I/O is supplied explicitly by the fixture.
function compile(code, dependencies = {}, globals = {}) {
  const exports = {};
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  runInNewContext(outputText, { exports, ...globals, require: (name) => dependencies[name] ?? {} });
  return exports;
}
const timestamp = "2027-01-01T00:00:00Z";
const target = { workspaceId: "workspace", workpieceId: "episode" };
const scope = { workspace_id: target.workspaceId, workpiece_id: target.workpieceId };
const authority = { ...scope, schema_version: 1, graph_id: "graph", graph_version: 3,
  operation_order: ["cut"], operations: [{ id: "cut" }], created_at: timestamp, updated_at: timestamp };
const artifact = { ...scope, schema_version: 1, canonical_recording_id: "recording",
  recording_revision_id: "revision", authority };
const revision = { ...scope, id: "revision", canonical_recording_id: "recording",
  editorial_authority_path: "hammer/revisions/revision/editorial-authority.v1.json",
  editorial_authority_fingerprint: digest(JSON.stringify(artifact)) };
const snapshot = {
  state: { ...scope, last_opened_at: timestamp, updated_at: timestamp, updated_by: "editor" },
  edit_plan: { path: "hammer/edit-plan.json", data: { edits: [{ cut: 17 }] } },
  editorial_authority: { path: revision.editorial_authority_path, data: authority },
  visual_timeline: { path: "hammer/timeline.json", data: { clips: [{ start: 5 }] } },
};
const { state, ...edits } = snapshot;
const request = { written_by: { tool: "hammer", tool_version: "forge-v1.2.0/hammer-runtime", lane: "forge-managed" }, ...edits };
let saved, expected, successorClient;
const api = source(candidate, tongs);
for (const ref of new Set([accepted, candidate, published])) {
  const read = (path) => source(ref, hammer + "/" + path + ".ts");
  let file = { ok: true, data: artifact, file_row: { hash_value: revision.editorial_authority_fingerprint } };
  const fetch = async (url, options) => {
    if (url.includes("/read-file?")) {
      assert.equal(url, "/tongs/workpieces/episode/read-file?path=" + encodeURIComponent(revision.editorial_authority_path));
      assert.equal(options.method, "GET");
      return Response.json(file);
    }
    assert.equal(url, "/tongs/workspaces/workspace/workpieces/episode/hammer/state");
    if (options.method === "PUT") {
      assert.deepEqual(plain(options.json), request);
      const { written_by, ...received } = plain(options.json);
      saved = { state, ...received };
    } else assert.equal(options.method, "GET");
    return Response.json({ data: { snapshot: saved } });
  };
  const deps = {
    "../lib/tongsFetch": { tongsFetch: fetch },
    "../lib/tongsReadFileResponse": compile(read("lib/tongsReadFileResponse")),
    "../lib/hammerVisualPlacements": { normalizeHammerVisualPlacementsState: (v) => {
      assert.equal(v, null);
      return null;
    } },
    "../../../../packages/tongs/src/hammer-orchestration-contract":
      compile(source(candidate, "packages/tongs/src/hammer-orchestration-contract.ts")),
  };
  if (ref !== published) deps["./hammerSnapshotRead"] = compile(read("persistence/hammerSnapshotRead"), deps);
  const client = compile(read("persistence/hammerPersistence"), deps);
  if (ref === candidate) successorClient = client;
  const revisionApi = compile(read("persistence/hammerRecordingRevisionPersistence") +
    "\nexport { readRevisionEditorialAuthority };", deps);
  const check = (result) => {
    assert.equal(result.ok, true, result.error);
    assert.equal(result.data.state.workpiece_id, scope.workpiece_id);
    for (const key of ["edit_plan", "editorial_authority", "visual_timeline"]) {
      assert.deepEqual(plain(result.data[key].data), snapshot[key].data);
    }
    expected ??= plain(result);
    assert.deepEqual(plain(result), expected);
  };
  if (saved) check(await client.loadHammerPersistenceSnapshot(target));
  check(await client.saveHammerPersistenceSnapshot(target, plain(request)));
  check(await client.loadHammerPersistenceSnapshot(target));
  if (ref === published) check(await successorClient.loadHammerPersistenceSnapshot(target));
  const readGraph = () => revisionApi.readRevisionEditorialAuthority(revision);
  assert.deepEqual(plain((await readGraph()).data), authority);
  file.file_row.hash_value = "0".repeat(64);
  assert.equal((await readGraph()).status, 409);
  file.data = { ...artifact, workspace_id: "other" };
  file.file_row.hash_value = digest(JSON.stringify(file.data));
  assert.equal((await revisionApi.readRevisionEditorialAuthority({
    ...revision, editorial_authority_fingerprint: file.file_row.hash_value,
  })).status, 422);
  console.log(ref, "PASS synthetic save/read, editorial graph, mismatched fingerprint, cross-workspace rejection");
}

function method(text, name) {
  const start = text.search(new RegExp("^  (?:private )?(?:async )?" + name + "\\(", "m"));
  const end = text.indexOf("\n  }\n", start);
  assert.ok(start >= 0 && end > start, name);
  return text.slice(start, end + 4);
}
const old = source(published, tongs);
for (const name of ["startHammerHistoryEpoch", "advanceHammerHistoryEpochHead", "commitHammerHistoryAtomicComponentHead"]) {
  assert.equal(digest(method(api, name)), digest(method(old, name)), name);
}
assert.equal(oid(candidate + ":" + tongs), oid(accepted + ":" + tongs));
console.log("PASS unchanged Tongs history methods and accepted Tongs service", digest(api));

async function restore(text) {
  const path = "script/script.md";
  const paths = text.match(/const READY_SCRIPT_PATH_CANDIDATES = [\s\S]*?const READY_SCRIPT_PATH_SET =[\s\S]*?\n\);/)[0];
  const { Service } = compile(paths + "\nexport class Service {" + method(text, "clearReadyEligibilityOnRestore") + "}", {}, {
    DEFAULT_WRITTEN_BY: {}, SHA256_ALGO: "sha256", MANIFEST_PATH: "manifest.json", buildStorageKey: () => "manifest",
  });
  const service = new Service();
  const ops = [];
  const manifest = { files: { [path]: {} }, pointers: { script: path } };
  service.loadManifestOrDefault = async () => manifest;
  service.publishManifest = async () => { ops.push("manifest"); return {}; };
  service.upsertWorkpieceFile = async () => ops.push("upsert");
  service.supabase = {
    schema: () => ({ from: table => ({
      select() { return this; }, eq() { return this; }, in() { return this; },
      delete() { ops.push("delete:" + table); return this; },
      then(resolve) { resolve({ data: [{ script_path: path, path, storage_key: "body", storage_bucket: "bucket" }] }); },
    }) }),
    storage: { from: () => ({ remove: async keys => { ops.push("remove:" + keys.join()); return {}; } }) },
  };
  const result = await service.clearReadyEligibilityOnRestore({ ...scope, id: scope.workpiece_id });
  assert.equal(result.clearedReadyMetaCount, 1);
  assert.deepEqual(plain(result.clearedPaths), [path]);
  return ops;
}
const clear = "delete:workpiece_ready_script_meta";
assert.deepEqual(await restore(api), [clear]);
assert.deepEqual(await restore(old), ["manifest", "upsert", "delete:workpiece_files", "remove:body", clear]);
console.log("PASS restore keeps scripts and bodies. Full published rollback fails this invariant as expected.");

const { combinedUsage } = compile(source(candidate, "apps/nursery/src/routes/episodeInventory.ts"));
const rows = [{ inventory: { bytes: 100, shared: [{ group: 1, bytes: 80 }] } },
  { inventory: { bytes: 90, shared: [{ group: 1, bytes: 80 }] } }, {}];
assert.deepEqual(plain(combinedUsage(rows)), { bytes: 110, unknown: 1 });
const { reviewConsent } = compile(source(candidate, "apps/nursery/server/publishing/youtube-retention.ts"));
const events = [];
const day = 86_400_000;
assert.equal(await reviewConsent({ lastAuthorized: day, oldestObservation: day, disconnected: 2 * day }, 3 * day, {
  block: async () => events.push("blocked"),
  requestErasure: async deadline => events.push(deadline),
  readRemaining: async () => ({ accounts: 0 }),
}), "escalate");
assert.deepEqual(events, ["blocked", 9 * day]);
console.log("PASS shared asset accounting, missing inventory, withdrawal deadline and incomplete proof escalation");
// Before committing a successor, allow explicitly marked local policy and asset probes.
// Overlay identity above always refers to HEAD alone.
const preview = process.argv.includes("--preview-consent");
if (preview || candidate !== accepted) {
  const current = path => preview ? readFileSync(path, "utf8").replaceAll("\r\n", "\n") : source(candidate, path);
  const manifest = current("scripts/forge-475-assets.json");
  assert.equal(digest(manifest.replaceAll("\r\n", "\n")), "c8dfb1b758f2efed20a3c5504f440192c5a1a070e392e9629578f498164e62ce");
  const entries = Object.entries(JSON.parse(manifest));
  assert.equal(new Set(entries.map(([name]) => name.toLowerCase())).size, 99);
  for (const [name, hash] of entries) {
    assert.match(name, /^[\w-]+(?:\.worker-[\w-]+)?\.(js|css|woff|png)$/);
    assert.match(hash, /^[a-f0-9]{64}$/);
  }
  // These four public files are already supplied by the repository, independently
  // of the legacy chunk manifest. Compare to the published provider file hashes.
  for (const [file, hash] of Object.entries({
    "anvil-favicon.png": "39f9e01dbd2be35a31fef5af26816c4a40fa24c4",
    "anvil_teleprompter_logo.png": "327e52b0b31e8737371e2fe3fc80654652e8bd79",
    "forge-splash.png": "bb366101730cc555e207a0987d5fdfca5c56328d",
    "login.png": "da175a6a5284f2fddc7dfd89b1751fee08232954",
  })) {
    const bytes = git("cat-file", "blob", candidate + ":apps/nursery/public/assets/" + file);
    assert.equal(createHash("sha1").update(bytes).digest("hex"), hash);
  }
  console.log(preview ? "UNCOMMITTED" : "HEAD", "PASS published manifest (99 entries) and four static files. No chunk download.");
  const retainScript = "scripts/retain-forge-assets.mjs";
  assert.equal(digest(readFileSync(retainScript, "utf8").replaceAll("\r\n", "\n")),
    digest(current(retainScript).replaceAll("\r\n", "\n")));
  const retention = await import("./retain-forge-assets.mjs");
  assert.deepEqual(retention.published, JSON.parse(manifest));
  const releaseAsset = "release-abcdefgh.js", recoveryAsset = "recovery-12345678.js";
  const first = await retention.overlap(new Map([...entries, [releaseAsset, digest(releaseAsset)]]),
    retention.published, async () => assert.fail("No missing chunks expected"));
  const deploy = "a".repeat(24);
  const receipt = Buffer.from(JSON.stringify({ assets: Object.fromEntries(first), commit: candidate, deploy }));
  const prior = retention.verifyInventory(receipt, digest(receipt), candidate, deploy);
  assert.throws(() => retention.verifyInventory(receipt, digest(receipt), published, deploy));
  const overlap = await retention.overlap(new Map([...entries, [recoveryAsset, digest(recoveryAsset)]]),
    prior, async name => { assert.equal(name, releaseAsset); return Buffer.from(name); });
  assert.equal(overlap.size, 101);
  for (const [name, hash] of first) assert.equal(overlap.get(name), hash);
  assert.equal(overlap.get(recoveryAsset), digest(recoveryAsset));
  for (const bad of ["../unsafe-abcdefgh.js", "index.html", "RELEASE-abcdefgh.js", releaseAsset]) {
    await assert.rejects(retention.overlap(first, { [bad]: digest("other") }, async () => Buffer.from("other")));
  }
  await assert.rejects(retention.overlap(new Map(), { [releaseAsset]: digest(releaseAsset) },
    async () => Buffer.from("wrong bytes")));
  console.log("PASS three-generation asset overlap, parent, path, case, collision and digest guards");
  const policy = name => {
    const path = "apps/nursery/server/publishing/" + name + ".ts";
    const code = current(path);
    console.log(preview ? "UNCOMMITTED consent preview" : "HEAD consent", name, digest(code));
    return code;
  };
  const deps = {
    "node:crypto": { default: crypto },
    "../../../../packages/tongs/src/server/publishing-credential-crypto": {
      decryptPublishingCredential: () => "synthetic",
      encryptPublishingCredential: () => ({ ciphertext: "synthetic", encryptionKeyVersion: "fixture", ciphertextVersion: "fixture" }),
    },
  };
  deps["./youtube-oauth-browser-binding"] = compile(policy("youtube-oauth-browser-binding"), deps, { Buffer });
  const service = compile(policy("youtube-connection-service"), deps, { URLSearchParams, AbortSignal });
  const state = "a".repeat(43);
  const calls = [];
  const rpc = { rpc: async (fn, params) => {
    calls.push(fn);
    if (fn === "consume_publishing_oauth_connection_attempt") return {
      data: { disposition: "consumed", oauth_attempt_id: "attempt", connection_id: "old", owner_user_id: "owner" },
    };
    if (fn === "get_publishing_credential_execution_authority") return {
      data: { connection_id: "old", owner_user_id: "owner", provider: "google", credential_authority_id: "authority",
        connection_state: "pending_authorization", credential_state: "unavailable", generation: 2 },
    };
    if (fn === "complete_publishing_oauth_connection_attempt" && params.p_success === false) return {
      data: { disposition: "completed" },
    };
    throw Error("Unexpected RPC " + fn);
  } };
  const args = { rpc, code: "synthetic", state, browserState: state, config: {
    fetchImpl: async () => { calls.push("unexpected provider call"); throw Error("no network"); },
  } };
  await assert.rejects(service.completeYoutubeConnection({ ...args, browserState: null }), { code: "oauth_browser_binding_required" });
  assert.deepEqual(calls, []);
  await assert.rejects(service.completeYoutubeConnection(args), { code: "oauth_state_new_connection_required" });
  assert.deepEqual(calls, ["consume_publishing_oauth_connection_attempt",
    "get_publishing_credential_execution_authority", "complete_publishing_oauth_connection_attempt"]);
  calls.length = 0;
  const handler = compile(policy("create-youtube-connection-handler"), {
    ...deps, "./youtube-connection-service": service,
    "@supabase/supabase-js": { createClient: () => ({
      schema: () => rpc, auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) },
    }) },
  }, { Response, URL, fetch: async url => {
    assert.equal(url, "https://fixture.invalid/rest/v1/rpc/read_my_storage_capacity");
    return Response.json({ term: "forge.owner-storage.v1" });
  } }).createYoutubeConnectionHandler({ supabaseUrl: "https://fixture.invalid" });
  const response = await handler(new Request("https://fixture.invalid/.netlify/functions/publishing-youtube-connect", {
    method: "POST", headers: { authorization: "Bearer synthetic" },
    body: JSON.stringify({ reconnect_connection_id: "old" }),
  }));
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, "youtube_new_connection_required");
  assert.deepEqual(calls, []);
  console.log("PASS stale consent callback, browser binding and connection reuse rejection");

  // Interleave local withdrawal after provider refresh but before the generation
  // commit. The RPC is simulated from the historical SQL guard, never executed.
  const sql = source(candidate, "supabase/migrations/20260827230000_tongs_publishing_destination_authority_s5_2b.sql");
  assert.ok(sql.includes("if v_connection.state in('revoked','disconnected','invalid') or v_authority.state in('revoked','invalid') then"));
  const sequence = [];
  let status = "active";
  const race = { connectionId: "old", ownerUserId: "owner", rpc: { rpc: async (fn, params) => {
    if (fn === "get_publishing_credential_execution_authority") return {
      data: { connection_id: "old", owner_user_id: "owner", provider: "google", credential_authority_id: "authority",
        connection_state: status, credential_state: status === "active" ? "available" : "revoked", generation: 2,
        granted_scopes: ["readonly", "upload", "force-ssl"].map(s => "https://www.googleapis.com/auth/youtube." + s) },
    };
    if (fn === "set_publishing_provider_connection_state") {
      sequence.push(params.p_connection_state);
      status = params.p_connection_state;
      return { data: { disposition: "committed", connection_id: "old", connection_state: status, credential_state: status } };
    }
    if (fn === "commit_publishing_credential_generation") {
      assert.equal(status, "revoked");
      assert.equal(params.p_expected_generation, 2);
      sequence.push("generation blocked");
      return { data: { disposition: "blocked", code: "connection_reauthorization_required" } };
    }
    throw Error("Unexpected RPC " + fn);
  } }, config: { fetchImpl: async url => {
    if (url === "https://oauth2.googleapis.com/token") {
      sequence.push("refresh");
      return Response.json({ access_token: "synthetic" });
    }
    if (url === "https://oauth2.googleapis.com/revoke") {
      sequence.push("remote revocation simulated");
      return new Response(null, { status: 200 });
    }
    assert.equal(url, "https://openidconnect.googleapis.com/v1/userinfo");
    assert.equal((await service.disconnectYoutubeConnection(race)).providerRevocationConfirmed, true);
    return Response.json({ sub: "fixture" });
  } } };
  await assert.rejects(service.refreshYoutubeConnection(race), { code: "connection_reauthorization_required" });
  assert.deepEqual(sequence, ["refresh", "revoked", "remote revocation simulated", "generation blocked"]);
  assert.equal(status, "revoked");
  console.log("PASS simulated withdrawal before generation commit blocks stale refresh");
} else console.log("Accepted baseline only. Successor consent protections not certified.");
console.log("Local contract fixtures only. No DB, hosted I/O, browser, actual erasure or recovery executed.");
