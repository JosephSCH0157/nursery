/* global Request */

import test from "node:test";
import assert from "node:assert/strict";
import { TextEncoder } from "node:util";
import { createHash } from "node:crypto";
import { HAMMER_TRANSCRIPT_CREATION_HALTED_MESSAGE, TongsCommitService, buildImageMapPromptSourceContext, classifyWorkpieceJobInsertError, createTongsCommitApiHandlerWithService, extractPdfTextParserA, extractPdfTextParserB, extractPdfTextFallbackChain, imageMapPromptAuthorityBasis, resolveCanonicalGeneratedImageDimensions, resolveCanonicalMediaVerificationEvidence, resolvePriorCandidateAssetIdsToSupersede } from "../dist/workpiece-commit-api.js";
import { ImageProviderRequestError } from "../dist/providers/image-provider.js";
import { deflateSync } from "node:zlib";

const registryJsonSha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function hammerOpenRetryFixture(errors) {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const calls = [];
  const receipt = {
    outcome: "opened",
    canonical_recording: { id: "33333333-3333-4333-8333-333333333333", workspace_id: workspaceId, workpiece_id: workpieceId },
    revision: { id: "44444444-4444-4444-8444-444444444444" },
    preparation_attempt: { id: "55555555-5555-4555-8555-555555555555" },
  };
  const authority = {
    async rpc(name, args) {
      calls.push({ name, args: structuredClone(args) });
      const error = errors.shift() ?? null;
      return error ? { data: null, error } : { data: receipt, error: null };
    },
  };
  const service = new TongsCommitService({}, "forge-workpieces", null, () => ({ schema: () => authority }));
  service.checkHammerSelection = async (ws,id) => {assert.equal(ws,workspaceId);assert.equal(id,workpieceId);};
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => undefined;
  service.assertWorkspaceRoleFromAccessToken = async () => undefined;
  return { service, calls, workspaceId, workpieceId };
}

test("Hammer open retries one PostgreSQL deadlock with the identical idempotency authority", async () => {
  const fixture = hammerOpenRetryFixture([{ code: "40P01", message: "deadlock detected" }]);
  const result = await fixture.service.openHammerAuthority(
    fixture.workspaceId,
    fixture.workpieceId,
    { operation_key: "hammer-open:stable-retry", transcript_policy: "reuse_only" },
    { userAccessToken: "authorized" },
  );
  assert.equal(result.outcome, "opened");
  assert.equal(fixture.calls.length, 2);
  assert.deepEqual(fixture.calls[1], fixture.calls[0]);
});

test("Hammer open does not retry non-deadlock failures or loop on repeated deadlocks", async () => {
  const ordinary = hammerOpenRetryFixture([{ code: "42501", message: "permission denied" }]);
  await assert.rejects(
    ordinary.service.openHammerAuthority(
      ordinary.workspaceId,
      ordinary.workpieceId,
      { operation_key: "hammer-open:ordinary-failure", transcript_policy: "reuse_only" },
      { userAccessToken: "authorized" },
    ),
    (error) => error?.code === "hammer_open_authority_failed" && error?.message === "permission denied",
  );
  assert.equal(ordinary.calls.length, 1);

  const repeated = hammerOpenRetryFixture([
    { code: "40P01", message: "deadlock detected" },
    { code: "40P01", message: "deadlock detected" },
  ]);
  await assert.rejects(
    repeated.service.openHammerAuthority(
      repeated.workspaceId,
      repeated.workpieceId,
      { operation_key: "hammer-open:repeated-deadlock", transcript_policy: "reuse_only" },
      { userAccessToken: "authorized" },
    ),
    (error) => error?.code === "hammer_open_authority_failed" && error?.message === "deadlock detected",
  );
  assert.equal(repeated.calls.length, 2);
});

function canonicalTranscriptReadFixture({ rows = [], operation = null, roleError = null } = {}) {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const recordingId = "33333333-3333-4333-8333-333333333333";
  const revisionId = "44444444-4444-4444-8444-444444444444";
  const sha = "a".repeat(64);
  const results = {
    episodes: { data: { canonical_recording_id: recordingId, active_revision_id: revisionId }, error: null },
    canonical_recordings: { data: { id: recordingId, workspace_id: workspaceId, workpiece_id: workpieceId, media_signature: sha }, error: null },
    recording_revisions: { data: { id: revisionId, workspace_id: workspaceId, workpiece_id: workpieceId, canonical_recording_id: recordingId, status: "active" }, error: null },
    hammer_canonical_transcripts_v2: { data: rows, error: null },
    hammer_transcription_operations: { data: operation, error: null },
  };
  const schema = {
    from(table) {
      const result = results[table];
      const builder = {
        select() { return builder; }, eq() { return builder; },
        maybeSingle() { return Promise.resolve(result); },
        limit() { return Promise.resolve(result); },
      };
      return builder;
    },
  };
  const service = new TongsCommitService({ schema: () => schema }, "forge-workpieces");
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => undefined;
  service.assertWorkspaceRoleFromAccessToken = async (_id, role) => {
    assert.equal(role, "viewer");
    if (roleError) throw roleError;
    return { userId: "viewer", role: "viewer" };
  };
  return { service, workspaceId, workpieceId, recordingId, revisionId, sha };
}

test("canonical transcript ordinary-open read is viewer-authorized, identity-bound, and mutation-free", async () => {
  const base = canonicalTranscriptReadFixture();
  const transcriptId = "55555555-5555-4555-8555-555555555555";
  const operationId = "66666666-6666-4666-8666-666666666666";
  const transcript = {
    schema: "forge.hammer.canonical-transcript.v2", schema_version: "2",
    recording: { canonical_recording_id: base.recordingId, recording_revision_id: base.revisionId, completion_id: "77777777-7777-4777-8777-777777777777", media_sha256: base.sha, duration_ms: 603848 },
    provider: { provider: "assemblyai", model: "universal-3-5-pro", provider_request_id: "provider-1", speaker_labels: true },
    text: "Why is gasoline so expensive?",
    segments: [{ id: "segment-1", speaker: "A", start_ms: 5320, end_ms: 7900, text: "Why is gasoline so expensive?" }],
  };
  const fixture = canonicalTranscriptReadFixture({
    rows: [{ id: transcriptId, operation_id: operationId, workspace_id: base.workspaceId, workpiece_id: base.workpieceId, canonical_recording_id: base.recordingId, recording_revision_id: base.revisionId, source_sha256: base.sha, persisted_at: "2026-11-06T00:00:00Z", artifact_path: `hammer/recordings/${base.recordingId}/baseline/transcript.v2.json`, transcript_json: transcript }],
    operation: { id: operationId, canonical_transcript_id: transcriptId, workspace_id: base.workspaceId, workpiece_id: base.workpieceId, canonical_recording_id: base.recordingId, recording_revision_id: base.revisionId, media_sha256: base.sha },
  });
  const result = await fixture.service.readHammerCanonicalTranscript(fixture.workspaceId, fixture.workpieceId, { canonical_recording_id: fixture.recordingId, recording_revision_id: fixture.revisionId, source_sha256: fixture.sha }, { userAccessToken: "viewer-token" });
  assert.equal(result.outcome, "found");
  assert.equal(result.canonical_transcript.id, transcriptId);
  assert.equal(result.canonical_transcript.transcript_json.structure, undefined);
});

test("canonical transcript read rejects a genuine embedded identity mismatch", async () => {
  const base = canonicalTranscriptReadFixture();
  const transcriptId = "55555555-5555-4555-8555-555555555555";
  const operationId = "66666666-6666-4666-8666-666666666666";
  const fixture = canonicalTranscriptReadFixture({
    rows: [{ id: transcriptId, operation_id: operationId, workspace_id: base.workspaceId, workpiece_id: base.workpieceId, canonical_recording_id: base.recordingId, recording_revision_id: base.revisionId, source_sha256: base.sha, persisted_at: "2026-11-06T00:00:00Z", artifact_path: "transcript.v2.json", transcript_json: {
      schema: "forge.hammer.canonical-transcript.v2", schema_version: "2",
      recording: { canonical_recording_id: base.recordingId, recording_revision_id: "00000000-0000-4000-8000-000000000000", media_sha256: base.sha, duration_ms: 603848 },
      provider: { provider: "assemblyai", model: "universal-3-5-pro", provider_request_id: "provider-1", speaker_labels: true },
      segments: [{ id: "segment-1", speaker: "A", start_ms: 5320, end_ms: 7900, text: "Why is gasoline so expensive?" }],
    } }],
    operation: { id: operationId, canonical_transcript_id: transcriptId, workspace_id: base.workspaceId, workpiece_id: base.workpieceId, canonical_recording_id: base.recordingId, recording_revision_id: base.revisionId, media_sha256: base.sha },
  });
  await assert.rejects(
    fixture.service.readHammerCanonicalTranscript(fixture.workspaceId, fixture.workpieceId, { canonical_recording_id: fixture.recordingId, recording_revision_id: fixture.revisionId, source_sha256: fixture.sha }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_canonical_transcript_identity_invalid",
  );
});

test("canonical transcript read distinguishes absence, identity mismatch, ambiguity, and unrelated users", async () => {
  const absent = canonicalTranscriptReadFixture();
  assert.equal((await absent.service.readHammerCanonicalTranscript(absent.workspaceId, absent.workpieceId, { canonical_recording_id: absent.recordingId, recording_revision_id: absent.revisionId, source_sha256: absent.sha }, { userAccessToken: "viewer" })).outcome, "absent");
  await assert.rejects(
    absent.service.readHammerCanonicalTranscript(absent.workspaceId, absent.workpieceId, { canonical_recording_id: absent.recordingId, recording_revision_id: absent.revisionId, source_sha256: "b".repeat(64) }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_canonical_transcript_identity_changed",
  );
  const duplicate = canonicalTranscriptReadFixture({ rows: [{}, {}] });
  await assert.rejects(duplicate.service.readHammerCanonicalTranscript(duplicate.workspaceId, duplicate.workpieceId, { canonical_recording_id: duplicate.recordingId, recording_revision_id: duplicate.revisionId, source_sha256: duplicate.sha }, { userAccessToken: "viewer" }), (error) => error?.code === "hammer_canonical_transcript_ambiguous");
  const denied = canonicalTranscriptReadFixture({ roleError: Object.assign(new Error("denied"), { code: "workspace_access_denied" }) });
  await assert.rejects(denied.service.readHammerCanonicalTranscript(denied.workspaceId, denied.workpieceId, { canonical_recording_id: denied.recordingId, recording_revision_id: denied.revisionId, source_sha256: denied.sha }, { userAccessToken: "unrelated" }), (error) => error?.code === "workspace_access_denied");
});

function canonicalPlayableMediaFixture({
  roleError = null,
  verifiedAuthority = false,
  canonicalDurationMs = 603848,
  verifiedDurationMs = 603848,
  canonicalOverrides = {},
  receiptOverrides = {},
  receiptError = null,
  completionOverrides = {},
} = {}) {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const recordingId = "33333333-3333-4333-8333-333333333333";
  const revisionId = "44444444-4444-4444-8444-444444444444";
  const sha = "a".repeat(64);
  const completionId = "55555555-5555-4555-8555-555555555555";
  const captureAuthorityId = "66666666-6666-4666-8666-666666666666";
  const receiptId = "77777777-7777-4777-8777-777777777777";
  const mediaId = verifiedAuthority
    ? `anvil-completion:${completionId}`
    : "recording-session:brad";
  const results = {
    episodes: { data: { canonical_recording_id: recordingId, active_revision_id: revisionId, label: "Florida Oranges" }, error: null },
    workpiece_files: { data: { bytes: 120617428, hash_algo: "sha256", hash_value: sha,
      storage_bucket: "forge-workpieces", storage_key: `workpieces/${workpieceId}/${canonicalOverrides.media_path ?? "recordings/brad.webm"}` }, error: null },
    canonical_recordings: { data: {
      id: recordingId, workspace_id: workspaceId, workpiece_id: workpieceId,
      media_id: mediaId, media_path: "recordings/brad.webm",
      media_content_type: "video/webm;codecs=vp9,opus", media_bytes: 120617428,
      media_duration_ms: canonicalDurationMs, media_signature: sha,
      source_kind: verifiedAuthority ? "anvil_capture" : null,
      source_authority_id: verifiedAuthority ? completionId : null,
      source_capture_authority_id: verifiedAuthority ? captureAuthorityId : null,
      ...canonicalOverrides,
    }, error: null },
    recording_revisions: { data: { id: revisionId, workspace_id: workspaceId, workpiece_id: workpieceId, canonical_recording_id: recordingId, status: "active" }, error: null },
    anvil_recording_completion_requests: { data: verifiedAuthority ? {
      id: completionId, workspace_id: workspaceId, workpiece_id: workpieceId,
      capture_authority_id: captureAuthorityId, media_path: "recordings/brad.webm",
      media_hash: sha, media_bytes: 120617428,
      media_content_type: "video/webm;codecs=vp9,opus",
      media_verification_receipt_id: receiptId,
      ...completionOverrides,
    } : null, error: null },
    recording_media_verification_receipts: { data: verifiedAuthority ? {
      id: receiptId, workspace_id: workspaceId, workpiece_id: workpieceId,
      recording_capture_authority_id: captureAuthorityId,
      media_path: "recordings/brad.webm", media_hash: sha,
      media_bytes: 120617428, media_content_type: "video/webm;codecs=vp9,opus",
      duration_ms: verifiedDurationMs,
      ...receiptOverrides,
    } : null, error: receiptError },
  };
  const schema = { from(table) {
    const builder = { select() { return builder; }, eq() { return builder; }, maybeSingle() { return Promise.resolve(results[table]); }, limit() { return Promise.resolve(results[table]); } };
    return builder;
  } };
  const signedPaths = [];
  const supabase = {
    schema: () => schema,
    storage: { from: () => ({ async createSignedUrl(path, expiresIn, options) {
      signedPaths.push({ path, expiresIn, ...(options ? { options } : {}) });
      return { data: { signedUrl: "https://storage.example/brad.webm?token=private" }, error: null };
    } }) },
  };
  const service = new TongsCommitService(supabase, "forge-workpieces");
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => undefined;
  service.getCradleOrThrow = async () => ({ id: workpieceId });
  service.assertWorkspaceRoleFromAccessToken = async (_id, role) => {
    assert.equal(role, "viewer");
    if (roleError) throw roleError;
    return { userId: "viewer", role: "viewer" };
  };
  return { service, workspaceId, workpieceId, recordingId, revisionId, sha, signedPaths, completionId, receiptId, results };
}

test("original recording download uses current authority, attachment filename, and no state writes", async () => {
  const f = canonicalPlayableMediaFixture();
  const before = structuredClone(f.results);
  const r = await f.service.readOriginalRecordingDownload(f.workspaceId, f.workpieceId, { userAccessToken: "viewer" });
  assert.equal(r.download_filename, "Florida Oranges.webm");
  assert.equal(r.source_sha256, f.sha);
  assert.equal(r.byte_size, 120617428);
  assert.deepEqual(f.signedPaths, [{ path: `workpieces/${f.workpieceId}/recordings/brad.webm`, expiresIn: 3600, options: { download: "Florida Oranges.webm" } }]);
  assert.deepEqual(f.results, before);
});

test("original download rejects unauthorized users and unverifiable size before signing", async () => {
  const denied = canonicalPlayableMediaFixture({ roleError: Object.assign(new Error("denied"), { code: "workspace_access_denied" }) });
  await assert.rejects(denied.service.readOriginalRecordingDownload(denied.workspaceId, denied.workpieceId, { userAccessToken: "unrelated" }), { code: "workspace_access_denied" });
  assert.equal(denied.signedPaths.length, 0);
  const unknown = canonicalPlayableMediaFixture({ canonicalOverrides: { media_bytes: null } });
  await assert.rejects(unknown.service.readOriginalRecordingDownload(unknown.workspaceId, unknown.workpieceId, { userAccessToken: "viewer" }), { code: "recording_download_identity_unverified" });
  assert.equal(unknown.signedPaths.length, 0);
});

test("download filename sanitizes episode text and preserves the original extension", async () => {
  const f = canonicalPlayableMediaFixture({ canonicalOverrides: { media_path: "recordings/original.MOV" } });
  f.results.episodes.data.label = 'Florida/Oranges: \r\n"original"';
  const r = await f.service.readOriginalRecordingDownload(f.workspaceId, f.workpieceId, { userAccessToken: "viewer" });
  assert.match(r.download_filename, /\.MOV$/);
  assert.doesNotMatch(r.download_filename, /[\r\n/\\:"]/);
});

test("sealed legacy playback and transcript discovery use the same registered original", async () => {
  for (const kind of [null, "hammer_import"]) {
    const f = canonicalPlayableMediaFixture({ canonicalOverrides: {
      media_signature: null, status: "sealed", source_kind: kind, source_authority_id: kind ? "import-id" : null,
    } });
    const file = f.results.workpiece_files.data;
    const canonical = f.results.canonical_recordings.data;
    f.results.hammer_recording_import_requests = { data: {
      state: "committed", verified_media_hash: f.sha, verified_media_bytes: file.bytes,
      media_path: canonical.media_path, storage_bucket: file.storage_bucket, storage_key: file.storage_key,
    } };
    const request = { canonical_recording_id: f.recordingId, recording_revision_id: f.revisionId, source_sha256: f.sha };
    const read = () => f.service.readHammerPlayableMedia(f.workspaceId, f.workpieceId, request, { userAccessToken: "viewer" });
    f.results.hammer_canonical_transcripts_v2 = { data: [] };
    assert.equal((await f.service.readHammerCanonicalTranscript(f.workspaceId, f.workpieceId, request, { userAccessToken: "viewer" })).outcome, "absent");
    assert.equal((await read()).source_sha256, f.sha);
    assert.equal(canonical.media_signature, null);
    if (kind) f.results.hammer_recording_import_requests.data.verified_media_hash = "b".repeat(64);
    else file.storage_key = "workpieces/unrelated/original.webm";
    await assert.rejects(read(), { code: "hammer_playable_media_authority_invalid" });
    assert.equal(f.signedPaths.length, 1);
  }
});

test("legacy originals require an exact registry binding without relaxing canonical playback", async () => {
  const f = canonicalPlayableMediaFixture({ canonicalOverrides: { media_signature: null } });
  const r = await f.service.readOriginalRecordingDownload(f.workspaceId, f.workpieceId, { userAccessToken: "viewer" });
  assert.equal(r.source_sha256, f.sha);
  f.results.workpiece_files.data.storage_key = "workpieces/unrelated/original.webm";
  await assert.rejects(f.service.readOriginalRecordingDownload(f.workspaceId, f.workpieceId, { userAccessToken: "viewer" }), { code: "recording_download_identity_unverified" });
  await assert.rejects(f.service.readHammerPlayableMedia(f.workspaceId, f.workpieceId, { canonical_recording_id: f.recordingId, recording_revision_id: f.revisionId, source_sha256: f.sha }, { userAccessToken: "viewer" }), { code: "hammer_playable_media_authority_invalid" });
});

test("download HTTP route is read-only, requires user authorization, and never caches signed receipts", async () => {
  const f = canonicalPlayableMediaFixture();
  const handler = createTongsCommitApiHandlerWithService(f.service);
  const url = `http://localhost/tongs/workspaces/${f.workspaceId}/workpieces/${f.workpieceId}/recording-download`;
  const unauthorized = await handler(new Request(url));
  assert.equal(unauthorized.status, 401);
  assert.equal(f.signedPaths.length, 0);
  const response = await handler(new Request(url, { headers: { "x-forge-user-authorization": "Bearer viewer" } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).data.download_filename, "Florida Oranges.webm");
  const post = await handler(new Request(url, { method: "POST", headers: { "x-forge-user-authorization": "Bearer viewer" } }));
  assert.equal(post.status, 405);
  assert.equal(f.signedPaths.length, 1);
});

test("canonical playable media is viewer-authorized and signs only the server-resolved active source", async () => {
  const fixture = canonicalPlayableMediaFixture();
  const result = await fixture.service.readHammerPlayableMedia(
    fixture.workspaceId,
    fixture.workpieceId,
    { canonical_recording_id: fixture.recordingId, recording_revision_id: fixture.revisionId, source_sha256: fixture.sha },
    { userAccessToken: "viewer" },
  );
  assert.equal(result.duration_ms, 603848);
  assert.equal(result.byte_size, 120617428);
  assert.equal(result.media_path, "recordings/brad.webm");
  assert.deepEqual(fixture.signedPaths, [{ path: `workpieces/${fixture.workpieceId}/recordings/brad.webm`, expiresIn: 3600 }]);
});

test("canonical playable media rejects stale browser identity and unrelated users before signing", async () => {
  const stale = canonicalPlayableMediaFixture();
  await assert.rejects(
    stale.service.readHammerPlayableMedia(stale.workspaceId, stale.workpieceId, { canonical_recording_id: stale.recordingId, recording_revision_id: stale.revisionId, source_sha256: "b".repeat(64) }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_playable_media_identity_changed",
  );
  assert.equal(stale.signedPaths.length, 0);
  const denied = canonicalPlayableMediaFixture({ roleError: Object.assign(new Error("denied"), { code: "workspace_access_denied" }) });
  await assert.rejects(
    denied.service.readHammerPlayableMedia(denied.workspaceId, denied.workpieceId, { canonical_recording_id: denied.recordingId, recording_revision_id: denied.revisionId, source_sha256: denied.sha }, { userAccessToken: "unrelated" }),
    (error) => error?.code === "workspace_access_denied",
  );
  assert.equal(denied.signedPaths.length, 0);
});

test("canonical playable media recovers a null duration only from the exact immutable Anvil receipt", async () => {
  const fixture = canonicalPlayableMediaFixture({
    verifiedAuthority: true,
    canonicalDurationMs: null,
  });
  const result = await fixture.service.readHammerPlayableMedia(
    fixture.workspaceId,
    fixture.workpieceId,
    { canonical_recording_id: fixture.recordingId, recording_revision_id: fixture.revisionId, source_sha256: fixture.sha },
    { userAccessToken: "viewer" },
  );
  assert.equal(result.media_id, `anvil-completion:${fixture.completionId}`);
  assert.equal(result.duration_ms, 603848);
  assert.equal(fixture.signedPaths.length, 1);
});

test("canonical playable media rejects mismatched and contradictory duration authority before signing", async () => {
  const mismatch = canonicalPlayableMediaFixture({
    verifiedAuthority: true,
    canonicalDurationMs: null,
    receiptOverrides: { media_hash: "b".repeat(64) },
  });
  await assert.rejects(
    mismatch.service.readHammerPlayableMedia(mismatch.workspaceId, mismatch.workpieceId, { canonical_recording_id: mismatch.recordingId, recording_revision_id: mismatch.revisionId, source_sha256: mismatch.sha }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_playable_media_duration_authority_mismatch",
  );
  assert.equal(mismatch.signedPaths.length, 0);

  const conflict = canonicalPlayableMediaFixture({
    verifiedAuthority: true,
    canonicalDurationMs: 600000,
    verifiedDurationMs: 603848,
  });
  await assert.rejects(
    conflict.service.readHammerPlayableMedia(conflict.workspaceId, conflict.workpieceId, { canonical_recording_id: conflict.recordingId, recording_revision_id: conflict.revisionId, source_sha256: conflict.sha }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_playable_media_duration_conflict",
  );
  assert.equal(conflict.signedPaths.length, 0);

  const identity = canonicalPlayableMediaFixture({
    verifiedAuthority: true,
    canonicalDurationMs: null,
    canonicalOverrides: { media_id: "anvil-completion:88888888-8888-4888-8888-888888888888" },
  });
  await assert.rejects(
    identity.service.readHammerPlayableMedia(identity.workspaceId, identity.workpieceId, { canonical_recording_id: identity.recordingId, recording_revision_id: identity.revisionId, source_sha256: identity.sha }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_playable_media_source_identity_invalid",
  );
  assert.equal(identity.signedPaths.length, 0);

  const missing = canonicalPlayableMediaFixture({
    verifiedAuthority: true,
    canonicalDurationMs: null,
    completionOverrides: { media_verification_receipt_id: null },
  });
  await assert.rejects(
    missing.service.readHammerPlayableMedia(missing.workspaceId, missing.workpieceId, { canonical_recording_id: missing.recordingId, recording_revision_id: missing.revisionId, source_sha256: missing.sha }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_playable_media_duration_authority_missing",
  );
  assert.equal(missing.signedPaths.length, 0);

  const ambiguous = canonicalPlayableMediaFixture({
    verifiedAuthority: true,
    canonicalDurationMs: null,
    receiptError: { code: "PGRST116", message: "JSON object requested, multiple rows returned" },
  });
  await assert.rejects(
    ambiguous.service.readHammerPlayableMedia(ambiguous.workspaceId, ambiguous.workpieceId, { canonical_recording_id: ambiguous.recordingId, recording_revision_id: ambiguous.revisionId, source_sha256: ambiguous.sha }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_playable_media_duration_authority_ambiguous",
  );
  assert.equal(ambiguous.signedPaths.length, 0);

  const invalid = canonicalPlayableMediaFixture({
    verifiedAuthority: true,
    canonicalDurationMs: null,
    verifiedDurationMs: 0,
  });
  await assert.rejects(
    invalid.service.readHammerPlayableMedia(invalid.workspaceId, invalid.workpieceId, { canonical_recording_id: invalid.recordingId, recording_revision_id: invalid.revisionId, source_sha256: invalid.sha }, { userAccessToken: "viewer" }),
    (error) => error?.code === "hammer_playable_media_duration_authority_invalid",
  );
  assert.equal(invalid.signedPaths.length, 0);
});

test("canonical completion projection accepts only server-injected media verification bound to the same object", () => {
  const sha = "a".repeat(64);
  const evidence = {
    artifact_validation: { path: "recordings/brad.webm" },
    canonical_media_verification: {
      source: "trusted_tongs_storage_readback",
      sha256: sha,
      bytes: 120617428,
      content_type: "video/webm;codecs=vp9,opus",
      duration_ms: 603848,
    },
  };
  assert.equal(resolveCanonicalMediaVerificationEvidence({
    completionEvidence: evidence,
    mediaPath: "recordings/brad.webm",
    mediaHash: sha,
    mediaBytes: 120617428,
    mediaContentType: "video/webm;codecs=vp9,opus",
  })?.duration_ms, 603848);
  assert.equal(resolveCanonicalMediaVerificationEvidence({
    completionEvidence: evidence,
    mediaPath: "recordings/brad.webm",
    mediaHash: "b".repeat(64),
    mediaBytes: 120617428,
    mediaContentType: "video/webm;codecs=vp9,opus",
  }), null);
});

test("future canonical creation projects the server-verified completion duration and identity", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const completionId = "33333333-3333-4333-8333-333333333333";
  const sha = "a".repeat(64);
  const evidence = {
    artifact_validation: { path: "recordings/future.webm", original_name: "future.webm" },
    canonical_media_verification: {
      source: "trusted_tongs_storage_readback",
      sha256: sha,
      bytes: 4096,
      content_type: "video/webm;codecs=vp9,opus",
      duration_ms: 603848,
    },
  };
  const { ...projectionSupabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [{
      id: workpieceId, workspace_id: workspaceId, label: "Future verified take",
      updated_at: "2026-11-09T00:00:00.000Z", created_at: "2026-11-09T00:00:00.000Z",
      archived_at: null, archived_by: null, archive_reason: null,
    }],
    files:[{workpiece_id:workpieceId,path:"recordings/future.webm",bytes:4096,hash_algo:"sha256",hash_value:sha,storage_bucket:"forge-workpieces",storage_key:`workpieces/${workpieceId}/recordings/future.webm`}],
    recordedRows: [{
      workpiece_id: workpieceId,
      completion_id: completionId,
      keep_id: "44444444-4444-4444-8444-444444444444",
      capture_session_id: "55555555-5555-4555-8555-555555555555",
      media_path: "recordings/future.webm",
      media_hash: sha,
      media_content_type: "video/webm;codecs=vp9,opus",
      media_bytes: 4096,
      completion_evidence: evidence,
      completed_at: "2026-11-09T00:00:00.000Z",
      kept_at: "2026-11-09T00:01:00.000Z",
      source_kind: "anvil_capture",
      source_authority_id: completionId,
    }],
  });
  const projectionService = new TongsCommitService(projectionSupabase, "forge-workpieces");
  projectionService.getCradleOrThrow = async () => ({ workspace_id: workspaceId });
  projectionService.authorizeWorkpieceRole = async (id, role, token) => {
    assert.equal(id, workpieceId); assert.equal(role, "viewer"); assert.equal(token, "projection-viewer");
    return { userId: "projection-viewer", role: "viewer" };
  };
  const truth = await projectionService.getWorkpieceRecordingTruth(workpieceId, { userAccessToken: "projection-viewer" });
  assert.equal(truth.latest_kept_take?.duration_ms, 603848);
  assert.equal(truth.latest_kept_take?.source_sha256, sha);
  assert.equal(truth.latest_kept_take?.source_authority_id, completionId);

  let inserted = null;
  const creationSchema = {
    from(table) {
      if (table === "canonical_recordings") return {
        select() {
          const builder = { eq() { return builder; }, async maybeSingle() { return { data: null, error: null }; } };
          return builder;
        },
        insert(row) {
          inserted = structuredClone(row);
          return { select() { return { async single() { return { data: { id: "66666666-6666-4666-8666-666666666666", ...row }, error: null }; } }; } };
        },
      };
      if (table === "episodes") return {
        update() {
          const builder = { eq() { return builder; }, async or() { return { error: null }; } };
          return builder;
        },
      };
      if (table === "workpiece_events") return {
        insert(row) {
          return { select() { return { async single() { return { data: { id: 1, created_at: "2026-11-09T00:02:00.000Z", ...row }, error: null }; } }; } };
        },
      };
      throw new Error(`Unexpected creation table: ${table}`);
    },
  };
  const creationService = new TongsCommitService({ schema: () => creationSchema }, "forge-workpieces");
  creationService.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  creationService.assertWorkpieceInWorkspace = async () => undefined;
  creationService.assertWorkspaceRole = async () => ({ userId: "77777777-7777-4777-8777-777777777777", role: "editor" });
  creationService.getWorkpieceRecordingTruth = async () => truth;
  const canonical = await creationService.ensureHammerCanonicalRecording(
    workspaceId,
    workpieceId,
    { written_by: { tool: "hammer", tool_version: "test", lane: "forge-managed" } },
  );
  assert.equal(inserted.media_duration_ms, 603848);
  assert.equal(inserted.media_signature, sha);
  assert.equal(inserted.media_id, `anvil-completion:${completionId}`);
  assert.equal(inserted.source_kind, "anvil_capture");
  assert.equal(inserted.source_authority_id, completionId);
  assert.equal(canonical.media_duration_ms, 603848);
});

test("future imported canonical creation preserves the committed import hash", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const completionId = "33333333-3333-4333-8333-333333333333";
  const sha = "a".repeat(64);
  const { ...projectionSupabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [{
      id: workpieceId, workspace_id: workspaceId, label: "Future verified take",
      updated_at: "2026-11-09T00:00:00.000Z", created_at: "2026-11-09T00:00:00.000Z",
      archived_at: null, archived_by: null, archive_reason: null,
    }],
    files:[{workpiece_id:workpieceId,path:"recordings/future.webm",bytes:4096,hash_algo:"sha256",hash_value:sha,storage_bucket:"forge-workpieces",storage_key:`workpieces/${workpieceId}/recordings/future.webm`}],
    recordedRows: [{
      workpiece_id: workpieceId,
      completion_id: completionId,
      keep_id: null,
      capture_session_id: "55555555-5555-4555-8555-555555555555",
      media_path: "recordings/future.webm",
      media_hash: sha,
      media_content_type: "video/webm;codecs=vp9,opus",
      media_bytes: 4096,
      completion_evidence: { artifact_validation: { sha256: "b".repeat(64) } },
      completed_at: "2026-11-09T00:00:00.000Z",
      kept_at: "2026-11-09T00:01:00.000Z",
      source_kind: "hammer_import",
      source_authority_id: completionId,
    }],
  });
  const projectionService = new TongsCommitService(projectionSupabase, "forge-workpieces");
  projectionService.getCradleOrThrow = async () => ({ workspace_id: workspaceId });
  projectionService.authorizeWorkpieceRole = async (id, role, token) => {
    assert.equal(id, workpieceId); assert.equal(role, "viewer"); assert.equal(token, "projection-viewer");
    return { userId: "projection-viewer", role: "viewer" };
  };
  const truth = await projectionService.getWorkpieceRecordingTruth(workpieceId, { userAccessToken: "projection-viewer" });
  assert.equal(truth.latest_kept_take?.duration_ms, null);
  assert.equal(truth.latest_kept_take?.source_sha256, sha);
  assert.equal(truth.latest_kept_take?.source_authority_id, completionId);

  let inserted = null;
  const creationSchema = {
    from(table) {
      if (table === "canonical_recordings") return {
        select() {
          const builder = { eq() { return builder; }, async maybeSingle() { return { data: null, error: null }; } };
          return builder;
        },
        insert(row) {
          inserted = structuredClone(row);
          return { select() { return { async single() { return { data: { id: "66666666-6666-4666-8666-666666666666", ...row }, error: null }; } }; } };
        },
      };
      if (table === "episodes") return {
        update() {
          const builder = { eq() { return builder; }, async or() { return { error: null }; } };
          return builder;
        },
      };
      if (table === "workpiece_events") return {
        insert(row) {
          return { select() { return { async single() { return { data: { id: 1, created_at: "2026-11-09T00:02:00.000Z", ...row }, error: null }; } }; } };
        },
      };
      throw new Error(`Unexpected creation table: ${table}`);
    },
  };
  const creationService = new TongsCommitService({ schema: () => creationSchema }, "forge-workpieces");
  creationService.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  creationService.assertWorkpieceInWorkspace = async () => undefined;
  creationService.assertWorkspaceRole = async () => ({ userId: "77777777-7777-4777-8777-777777777777", role: "editor" });
  creationService.getWorkpieceRecordingTruth = async () => truth;
  const canonical = await creationService.ensureHammerCanonicalRecording(
    workspaceId,
    workpieceId,
    { written_by: { tool: "hammer", tool_version: "test", lane: "forge-managed" } },
  );
  assert.equal(inserted.media_duration_ms, null);
  assert.equal(inserted.media_signature, sha);
  assert.equal(inserted.media_id, `hammer-import:${completionId}`);
  assert.equal(inserted.source_kind, "hammer_import");
  assert.equal(inserted.source_authority_id, completionId);
  assert.equal(canonical.media_duration_ms, null);
});

test("workpiece job insert classifies only the exact financial halt as non-retryable", () => {
  const classified = classifyWorkpieceJobInsertError({
    code: "42501",
    message: "paid_submissions_halted: existing evidence can reconcile; no transcription job may start",
  });

  assert.deepEqual(classified, {
    status: 423,
    code: "paid_submissions_halted",
    message: HAMMER_TRANSCRIPT_CREATION_HALTED_MESSAGE,
    details: {
      financial_state: "halt_new",
      retryable: false,
      provider_execution_started: false,
      customer_charge_created: false,
    },
  });
});

test("unrelated SQLSTATE 42501 remains a generic database write failure", () => {
  const classified = classifyWorkpieceJobInsertError({
    code: "42501",
    message: "permission denied for relation workpiece_jobs",
  });

  assert.equal(classified.status, 502);
  assert.equal(classified.code, "db_write_failed");
  assert.equal(classified.message, "Failed to create workpiece job");
});

test("transient workpiece job database failures retain retryable 502 classification", () => {
  const classified = classifyWorkpieceJobInsertError({
    code: "08006",
    message: "connection failure",
  });

  assert.equal(classified.status, 502);
  assert.equal(classified.code, "db_write_failed");
  assert.deepEqual(classified.details, { reason: "connection failure" });
});

// Real HTTP routing and lifecycle service, with deterministic canonical file IO
// and conditional database writes. No provider, live database or wall-clock races.
function thumbnailReconciliationFixture({ pointer = null, acknowledged = false, attached = false, stored = Buffer.from("thumbnail"), kind = "thumbnail_image" } = {}) {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const assetId = "55555555-5555-4555-8555-555555555555";
  const referencePointer = "/episode/thumbnail/base_versions/0/asset_id";
  const document = { episode: { thumbnail: { base_versions: [{ asset_id: assetId }] } } };
  let revision = 1;
  const timestamp = () => `2026-09-13T00:00:${String(revision++).padStart(2, "0")}.000Z`;
  const row = {
    id: assetId, workspace_id: workspaceId, workpiece_id: workpieceId,
    asset_kind: kind, status: "pending", operation_id: "66666666-6666-4666-8666-666666666666",
    operation_fingerprint: "a".repeat(64), content_hash: registryJsonSha256(Buffer.from("thumbnail")),
    path: "assets/thumbnails/fixture.png", mime_type: "image/png", bytes: 9,
    storage_bucket: "forge-workpieces", storage_key: "fixture", updated_at: timestamp(),
    created_at: "2000-01-01T00:00:00.000Z", reference_committed_at: acknowledged ? timestamp() : null,
    ready_at: null, failed_at: null, failure_code: null, failure_message: null,
    metadata_json: { reference_pointer: pointer, provenance: { immutable: "fixture" } },
  };
  const state = { row, metadata: attached ? structuredClone(document) : {}, metadataRevision: timestamp(), writes: [], commits: [], settlements: [], downloads: [], beforeWrite: null, afterCommit: null, failWrite: false };
  const supabase = {
    schema(name) {
      assert.equal(name, "tongs");
      return { from(table) {
        if (table === "episodes") return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: { workspace_id: workspaceId }, error: null }; } };

        if (table === "workpiece_files") return {
          select() { return this; }, eq() { return this; },
          async maybeSingle() { return { data: { updated_at: state.metadataRevision }, error: null }; },
        };
        assert.equal(table, "assets");
        const filters = []; let patch;
        const query = {
          select() { return this; },
          eq(key, value) { filters.push((candidate) => candidate[key] === value); return this; },
          in(key, values) { filters.push((candidate) => values.includes(candidate[key])); return this; },
          update(value) { patch = value; return this; },
          async execute(single) {
            if (patch && state.beforeWrite) await state.beforeWrite(patch);
            if (patch && state.failWrite) return { data: null, error: { message: "fixture write unavailable" } };
            const matches = filters.every((filter) => filter(row));
            if (matches && patch) {
              state.writes.push(structuredClone(patch));
              Object.assign(row, structuredClone(patch), { updated_at: timestamp() });
            }
            return { data: single ? (matches ? structuredClone(row) : null) : (matches ? [structuredClone(row)] : []), error: null };
          },
          maybeSingle() { return this.execute(true); },
          single() { return this.execute(true); },
          then(resolve, reject) { return this.execute(false).then(resolve, reject); },
        };
        return query;
      } };
    },
    storage: { from() { return { async download(key) {
      state.downloads.push(key);
      return stored === null ? { data: null, error: { message: "not found", statusCode: 404 } } : { data: new Blob([stored]), error: null };
    } }; } },
  };
  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getCradleOrThrow = async () => ({ id: workpieceId, workspace_id: workspaceId });
  service.resolveUserIdFromAccessToken = async (token) => token === "authorized" ? "fixture-editor" : null;
  service.resolveWorkspaceRoleForUser = async () => "editor";
  service.readWorkpieceJson = async () => ({ found: state.metadata !== null, data: structuredClone(state.metadata), file_row: { updated_at: state.metadataRevision } });
  service.commitFile = async (_workpieceId, input) => {
    assert.equal(input.expected_previous_updated_at, state.metadataRevision, "metadata CAS must be retained");
    state.commits.push(structuredClone(input));
    state.metadata = structuredClone(input.json);
    state.metadataRevision = timestamp();
    if (state.afterCommit) await state.afterCommit();
    return { file_row: { updated_at: state.metadataRevision } };
  };
  service.recoverPaidImageSettlement = async (id, receipt) => state.settlements.push({ id, receipt });
  const handler = createTongsCommitApiHandlerWithService(service);
  const post = async (action, body = {}, token = "authorized") => {
    const response = await handler(new Request(`http://localhost/tongs/workpieces/${workpieceId}/thumbnail-assets/${action}`, {
      method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": `Bearer ${token}` },
      body: JSON.stringify({ workspace_id: workspaceId, ...body }),
    }));
    return { status: response.status, body: await response.json() };
  };
  const attach = () => post("commit-reference", { asset_id: assetId, reference_pointer: referencePointer, metadata_document: document, expected_metadata_updated_at: state.metadataRevision });
  return { state, service, post, attach, document, referencePointer, assetId, workspaceId, workpieceId };
}

function thumbnailBarrier() {
  let enter, release;
  const entered = new Promise((resolve) => { enter = resolve; });
  const held = new Promise((resolve) => { release = resolve; });
  return { entered, release, async wait() { enter(); await held; } };
}

test("thumbnail reconciliation leaves ancient unacknowledged staging pending, with or without intended pointers", async () => {
  for (const pointer of [null, "/episode/thumbnail/base_versions/0/asset_id"]) {
    for (const metadata of [null, {}, { episode: { thumbnail: { base_versions: [{ asset_id: "another-asset" }] } } }]) {
      const f = thumbnailReconciliationFixture({ pointer });
      f.state.metadata = metadata;
      const before = structuredClone(f.state.row);
      const result = await f.post("reconcile");
      assert.equal(result.status, 200);
      assert.equal(result.body.data.reconciled_count, 0);
      assert.deepEqual(f.state.row, before);
      assert.equal(f.state.writes.length + f.state.settlements.length + f.state.downloads.length, 0);
    }
  }
});

test("thumbnail reconciliation recovers lost attachment acknowledgements and settles exactly once", async () => {
  for (const pointer of [null, "/episode/thumbnail/base_versions/0/asset_id"]) {
    const f = thumbnailReconciliationFixture({ pointer, attached: true });
    assert.equal((await f.post("reconcile")).status, 200);
    assert.equal(f.state.row.status, "ready");
    assert.equal(f.state.row.reference_committed_at, f.state.metadataRevision);
    assert.equal(f.state.row.metadata_json.reference_pointer, f.referencePointer);
    assert.deepEqual(f.state.row.metadata_json.provenance, { immutable: "fixture" });
    assert.equal(f.state.writes.length, 2);
    assert.equal(f.state.settlements.length, 1);
    assert.equal((await f.post("reconcile")).body.data.reconciled_count, 0);
    assert.equal((await f.attach()).status, 200);
    assert.equal(f.state.commits.length, 0);
    assert.equal(f.state.writes.length, 2);
    assert.equal(f.state.settlements.length, 1);
  }
});

test("thumbnail reconciliation preserves authoritative integrity failures and never settles them", async () => {
  const cases = [
    { metadata: null, code: "package_reference_missing" },
    { metadata: {}, code: "package_reference_missing" },
    { metadata: { episode: { thumbnail: { base_versions: [{ asset_id: "other" }] } } }, code: "package_reference_missing" },
    { stored: null, code: "asset_bytes_missing" },
    { stored: Buffer.from("corrupt"), code: "asset_hash_mismatch" },
  ];
  for (const scenario of cases) {
    const f = thumbnailReconciliationFixture({ pointer: "/episode/thumbnail/base_versions/0/asset_id", acknowledged: true, attached: true, ...scenario });
    if ("metadata" in scenario) f.state.metadata = scenario.metadata;
    const evidence = [f.state.row.content_hash, f.state.row.operation_fingerprint, f.state.row.metadata_json];
    assert.equal((await f.post("reconcile")).status, 200);
    assert.equal(f.state.row.status, "failed");
    assert.equal(f.state.row.failure_code, scenario.code);
    assert.equal(f.state.settlements.length, 0);
    assert.deepEqual([f.state.row.content_hash, f.state.row.operation_fingerprint, f.state.row.metadata_json], evidence);
    await f.post("reconcile");
    assert.equal(f.state.writes.length, 1);
  }
  const unacknowledged = thumbnailReconciliationFixture({ attached: true, stored: Buffer.from("bad") });
  await unacknowledged.post("reconcile");
  assert.equal(unacknowledged.state.row.failure_code, "asset_hash_mismatch");
  assert.equal(unacknowledged.state.row.reference_committed_at, null);
});

test("thumbnail reconciliation and attachment converge whichever acknowledgement wins", async () => {
  for (const winner of ["attachment", "reconciliation"]) {
    const f = thumbnailReconciliationFixture({ pointer: "/episode/thumbnail/base_versions/0/asset_id", attached: winner === "attachment" });
    const barrier = thumbnailBarrier();
    if (winner === "attachment") {
      let first = true;
      f.state.beforeWrite = async () => { if (first) { first = false; await barrier.wait(); } };
      const reconciliation = f.post("reconcile");
      await barrier.entered;
      assert.equal((await f.attach()).status, 200);
      barrier.release();
      assert.equal((await reconciliation).status, 200);
    } else {
      f.state.afterCommit = () => barrier.wait();
      const attachment = f.attach();
      await barrier.entered;
      assert.equal((await f.post("reconcile")).status, 200);
      barrier.release();
      assert.equal((await attachment).status, 200);
    }
    assert.equal(f.state.row.status, "ready");
    assert.equal(f.state.writes.filter((patch) => patch.status === "ready").length, 1);
    assert.equal(f.state.writes.filter((patch) => patch.status === "failed").length, 0);
    assert.equal(f.state.settlements.length, 1);
  }
});

test("thumbnail reconciliation concurrent replay cannot duplicate lifecycle writes or settlement", async () => {
  const f = thumbnailReconciliationFixture({ pointer: "/episode/thumbnail/base_versions/0/asset_id", acknowledged: true, attached: true });
  const barrier = thumbnailBarrier(); let first = true;
  f.state.beforeWrite = async () => { if (first) { first = false; await barrier.wait(); } };
  const firstRun = f.post("reconcile");
  await barrier.entered;
  assert.equal((await f.post("reconcile")).status, 200);
  barrier.release();
  assert.equal((await firstRun).status, 200);
  assert.equal(f.state.writes.length, 1);
  assert.equal(f.state.settlements.length, 1);
});

test("thumbnail reconciliation cannot overwrite a newer terminal state after CAS loss", async () => {
  const f = thumbnailReconciliationFixture({ pointer: "/episode/thumbnail/base_versions/0/asset_id", acknowledged: true, attached: true });
  const barrier = thumbnailBarrier(); let first = true;
  f.state.beforeWrite = async () => { if (first) { first = false; await barrier.wait(); } };
  const run = f.post("reconcile");
  await barrier.entered;
  assert.equal((await f.post("transition", { asset_id: f.assetId, target_status: "superseded" })).status, 200);
  barrier.release();
  assert.equal((await run).status, 200);
  assert.equal(f.state.row.status, "superseded");
  assert.equal(f.state.writes.length, 1);
  assert.equal(f.state.settlements.length, 0);
});

test("thumbnail reconciliation excludes non-thumbnail rows, wrong authority and speculative metadata IDs", async () => {
  for (const kind of ["image_map_json", "image_map_candidate_image"]) {
    const f = thumbnailReconciliationFixture({ kind });
    assert.equal((await f.post("reconcile")).body.data.reconciled_count, 0);
    assert.equal(f.state.writes.length, 0);
  }
  const f = thumbnailReconciliationFixture();
  assert.equal((await f.post("reconcile", {}, "invalid")).status, 401);
  assert.equal((await f.post("reconcile", { workspace_id: "77777777-7777-4777-8777-777777777777" })).status, 400);
  f.state.metadata = { notes: { asset_id: f.assetId } };
  await f.post("reconcile");
  f.state.metadata = structuredClone(f.document);
  f.state.metadata.episode.thumbnail.base_versions.push({ asset_id: f.assetId });
  await f.post("reconcile");
  assert.equal(f.state.writes.length + f.state.settlements.length, 0);
});

test("thumbnail reconciliation persistence errors leave pending evidence recoverable", async () => {
  const f = thumbnailReconciliationFixture({ attached: true });
  f.state.failWrite = true;
  assert.equal((await f.post("reconcile")).status, 502);
  assert.equal(f.state.row.status, "pending");
  assert.equal(f.state.settlements.length, 0);
  f.state.failWrite = false;
  assert.equal((await f.post("reconcile")).status, 200);
  assert.equal(f.state.row.status, "ready");
  assert.equal(f.state.settlements.length, 1);
});

test("thumbnail reconciliation staging completes later without a failed intermediate transition", async () => {
  const f = thumbnailReconciliationFixture();
  await f.post("reconcile");
  assert.equal(f.state.writes.length, 0);
  await f.attach();
  await f.post("reconcile");
  assert.equal(f.state.row.status, "ready");
  assert.deepEqual(f.state.writes.map((patch) => patch.status).filter(Boolean), ["ready"]);
});

test("thumbnail reconciliation supports composites without retargeting stale acknowledged pointers", async () => {
  const f = thumbnailReconciliationFixture({ kind: "thumbnail_composite", attached: true });
  await f.post("reconcile");
  assert.equal(f.state.row.status, "ready");
  const stale = thumbnailReconciliationFixture({ acknowledged: true, pointer: "/episode/thumbnail/base_versions/9/asset_id", attached: true });
  await stale.post("reconcile");
  assert.equal(stale.state.row.failure_code, "package_reference_missing");
  assert.equal(stale.state.row.metadata_json.reference_pointer, "/episode/thumbnail/base_versions/9/asset_id");
});

test("thumbnail reconciliation remains bounded under repeated revision contention", async () => {
  const f = thumbnailReconciliationFixture({ attached: true });
  let changes = 0;
  f.state.beforeWrite = async () => { f.state.row.updated_at = `concurrent-${++changes}`; };
  const result = await f.post("reconcile");
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, "thumbnail_asset_changed");
  assert.equal(changes, 3);
  assert.equal(f.state.row.status, "pending");
  assert.equal(f.state.writes.length + f.state.settlements.length, 0);
});

test("thumbnail reconciliation does not acknowledge failed metadata CAS or caller-supplied authority", async () => {
  const f = thumbnailReconciliationFixture();
  // Exercise the real commitFile pre-write CAS, not the fixture's successful IO.
  f.service.commitFile = TongsCommitService.prototype.commitFile;
  const result = await f.post("commit-reference", {
    asset_id: f.assetId, reference_pointer: f.referencePointer,
    metadata_document: f.document, expected_metadata_updated_at: "2000-01-01T00:00:00.000Z",
  });
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, "file_conflict");
  await f.post("reconcile", { reference_committed_at: "2026-09-13T00:00:00Z", attachment_complete: true });
  assert.equal(f.state.row.status, "pending");
  assert.equal(f.state.row.reference_committed_at, null);
  f.service.resolveWorkspaceRoleForUser = async () => null;
  assert.equal((await f.post("reconcile")).status, 403);
  f.service.resolveWorkspaceRoleForUser = async () => "viewer";
  assert.equal((await f.post("reconcile")).status, 403);
  assert.equal(f.state.writes.length + f.state.settlements.length, 0);
});

test("recovered ready image-map candidates are never superseded by idempotent cleanup", () => {
  assert.deepEqual(
    resolvePriorCandidateAssetIdsToSupersede(["recovered-a", "recovered-b", "old-c"], ["recovered-a", "recovered-b"]),
    ["old-c"],
  );
  assert.deepEqual(resolvePriorCandidateAssetIdsToSupersede(["same-a", "same-b"], ["same-a", "same-b"]), []);
});

test("generated image sizes become canonical intrinsic dimensions", () => {
  assert.deepEqual(resolveCanonicalGeneratedImageDimensions("1536x1024"), { width: 1536, height: 1024 });
  assert.deepEqual(resolveCanonicalGeneratedImageDimensions("1024x1024"), { width: 1024, height: 1024 });
  assert.throws(() => resolveCanonicalGeneratedImageDimensions("auto"), /canonical intrinsic dimensions/i);
});

function registryAuthoritativeJsonFixture({
  workpieceId = "22222222-2222-4222-8222-222222222222",
  path = "hammer/revisions/33333333-3333-4333-8333-333333333333/visual-placements.v1.json",
  storageKey,
  bytes = Buffer.from('{"placements":["current"]}'),
  row = {},
  objectBytes = bytes,
} = {}) {
  const downloads = [];
  const mutations = [];
  const registryRow = row === null ? null : {
    path,
    hash_algo: "sha256",
    hash_value: registryJsonSha256(bytes),
    bytes: bytes.length,
    revision: 2,
    updated_at: "2026-08-23T08:00:33.854Z",
    storage_bucket: "forge-workpieces",
    storage_key: storageKey ?? `workpieces/${workpieceId}/${path}`,
    ...row,
  };
  const supabase = {
    schema() {
      return {
        from(table) {
          const query = {
            select() { return this; },
            eq() { return this; },
            async single() {
              assert.equal(table, "episodes");
              return { data: { id: workpieceId, workspace_id: "11111111-1111-4111-8111-111111111111" }, error: null };
            },
            async maybeSingle() {
              assert.equal(table, "workpiece_files");
              return { data: registryRow, error: null };
            },
            insert() { mutations.push({ table, kind: "insert" }); return this; },
            update() { mutations.push({ table, kind: "update" }); return this; },
            upsert() { mutations.push({ table, kind: "upsert" }); return this; },
            delete() { mutations.push({ table, kind: "delete" }); return this; },
          };
          return query;
        },
      };
    },
    storage: {
      from(bucket) {
        return {
          async download(key) {
            downloads.push({ bucket, key });
            return objectBytes === null
              ? { data: null, error: { message: "Object not found", statusCode: 404 } }
              : { data: new Blob([objectBytes]), error: null };
          },
          async upload() { mutations.push({ kind: "upload" }); throw new Error("unexpected upload"); },
          async remove() { mutations.push({ kind: "remove" }); throw new Error("unexpected remove"); },
        };
      },
    },
  };
  return { service: new TongsCommitService(supabase, "forge-workpieces", null), downloads, mutations, registryRow, workpieceId, path };
}

function thumbnailAssetFixture(workpieceId, workspaceId, operationId, status) {
  return {
    id: "55555555-5555-4555-8555-555555555555",
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    operation_id: operationId,
    asset_kind: "thumbnail_image",
    status,
    path: `assets/thumbnails/${workpieceId}/${operationId}.png`,
    mime_type: "image/png",
    bytes: 8,
    content_hash: "a".repeat(64),
    storage_bucket: "forge-workpieces",
    storage_key: `workpieces/${workpieceId}/assets/thumbnails/${operationId}.png`,
    reference_committed_at: null,
    ready_at: status === "ready" ? "2026-07-15T12:00:00.000Z" : null,
    failed_at: status === "failed" ? "2026-07-15T12:00:00.000Z" : null,
    failure_code: status === "failed" ? "test_failure" : null,
    failure_message: status === "failed" ? "Test failure" : null,
    metadata: {},
  };
}

function mockService() {
  const calls = {
    createCradle: [],
    commitFile: [],
    getCanonicalScriptApproval: [],
    commitCanonicalScriptApproval: [],
    transitionHearthScriptReady: [],
    reconcileHearthApprovedScriptReady: [],
    getCanonicalHearthResearchArtifact: [],
    commitCanonicalHearthResearchArtifact: [],
    getCurrentHearthEditorialPreflight: [],
    commitHearthEditorialPreflight: [],
    acknowledgeHearthPreflightFinding: [],
    reviewHearthEditorialPreflight: [],
    getReadyProductionScript: [],
    transitionAnvilTakeCompletedV2: [],
    establishAnvilCaptureAuthority: [],
    transitionAnvilTakeCompletedV3: [],
    transitionAnvilTakeDecisionV2: [],
    importHammerRecording: [],
    createHearthAttachment: [],
    listHearthAttachments: [],
    updateHearthAttachmentExtractedText: [],
    generateEpisodeThumbnail: [],
    stageThumbnailAsset: [],
    commitThumbnailAssetReference: [],
    transitionThumbnailAsset: [],
    readThumbnailAsset: [],
    reconcileThumbnailAssets: [],
    renderThumbnailComposite: [],
    getThumbnailBrandStatus: [],
    recoverBrandedThumbnailCandidateSet: [],
    getQuenchCanonicalReleaseProjection: [],
    generateImageMapCandidates: [],
    createRecordingSessionRecord: [],
    listRecordingSessionsForPlanner: [],
    getRecordingSessionRecord: [],
    replaceRecordingSessionItems: [],
    createRecordingSession: [],
    updateRecordingSession: [],
    listRecordingSessions: [],
    attachEpisodeToSession: [],
    detachEpisodeFromSession: [],
    listSessionEpisodes: [],
    listWorkspaceSparks: [],
    listWorkspaceEpisodes: [],
    listWorkspaceStorage: [],
    listWorkpieceStorage: [],
    listWorkspaceCanonicalRecordings: [],
    archiveWorkpiece: [],
    renameWorkpiece: [],
    restoreWorkpiece: [],
    resolveWorkpieceAssetVariant: [],
    listWorkspaceReadyScripts: [],
    getWorkpieceVisualPackage: [],
    getWorkpieceImageMap: [],
    repairWorkpieceImageMap: [],
    saveWorkpieceImageMap: [],
    updateWorkspaceReadyQueueState: [],
    deleteReadyScript: [],
    readHammerWorkpieceState: [],
    saveHammerWorkpieceState: [],
    ensureHammerCanonicalRecording: [],
    sealHammerCanonicalBaseline: [],
    createHammerRecordingRevision: [],
    readHammerRecordingRevision: [],
    saveHammerRecordingRevision: [],
    acknowledgeHammerEditorialAuthority: [],
    deleteHammerEditorialAuthorityArtifact: [],
    resetHammerRecordingRevision: [],
    openHammerRecordingSession: [],
    resetHammerWorkpieceToRaw: [],
    listHammerWorkpiecePresence: [],
    upsertHammerWorkpiecePresence: [],
    getWorkpieceRecordingTruth: [],
    appendEvent: [],
    readWorkpieceBinary: [],
    authorizeWorkpieceRead: [],
    createWorkpieceMediaUrl: [],
    readWorkpieceText: [],
  };

  const service = {
    async authorizeWorkpieceRead(workpieceId, options) { calls.authorizeWorkpieceRead.push({ workpieceId, options }); },
    async createCradle(input) {
      calls.createCradle.push(input);
      return {
        cradle: {
          id: "11111111-1111-4111-8111-111111111111",
          workspace_id: input.workspace_id,
          status: input.status || "draft",
          manifest_path: "manifest.json",
          metadata: {},
          created_by: null,
          created_at: "2026-02-21T00:00:00.000Z",
          updated_at: "2026-02-21T00:00:00.000Z",
        },
        manifest_hash: "hash-manifest",
        manifest_bytes: 123,
        files_indexed: 3,
        event: {
          id: 1,
          workpiece_id: "11111111-1111-4111-8111-111111111111",
          event_name: "workpiece.created",
          payload: {},
          correlation_id: null,
          written_by_tool: "tongs",
          written_by_tool_version: "0.1.0",
          written_by_lane: "forge-managed",
          created_at: "2026-02-21T00:00:00.000Z",
        },
      };
    },
    async commitFile(workpieceId, input) {
      calls.commitFile.push({ workpieceId, input });
      return {
        workpiece_id: workpieceId,
        path: input.path,
        storage_key: `workpieces/${workpieceId}/${input.path}`,
        hash: "hash-file",
        bytes: 77,
        content_type: input.content_type || "application/json",
        manifest_hash: "hash-manifest-2",
        manifest_bytes: 456,
        file_row: {
          workpiece_id: workpieceId,
          path: input.path,
          file_type: "json",
          content_type: input.content_type || "application/json",
          bytes: 77,
          hash_algo: "sha256",
          hash_value: "hash-file",
          storage_bucket: "forge-workpieces",
          storage_key: `workpieces/${workpieceId}/${input.path}`,
          written_by_tool: input.written_by.tool,
          written_by_tool_version: input.written_by.tool_version,
          written_by_lane: input.written_by.lane,
          created_at: "2026-02-21T00:00:00.000Z",
          updated_at: "2026-02-21T00:00:00.000Z",
        },
        manifest_row: {
          workpiece_id: workpieceId,
          path: "manifest.json",
          file_type: "manifest",
          content_type: "application/json",
          bytes: 456,
          hash_algo: "sha256",
          hash_value: "hash-manifest-2",
          storage_bucket: "forge-workpieces",
          storage_key: `workpieces/${workpieceId}/manifest.json`,
          written_by_tool: input.written_by.tool,
          written_by_tool_version: input.written_by.tool_version,
          written_by_lane: input.written_by.lane,
          created_at: "2026-02-21T00:00:00.000Z",
          updated_at: "2026-02-21T00:00:00.000Z",
        },
        event: {
          id: 2,
          workpiece_id: workpieceId,
          event_name: input.event_name || "workpiece.file.committed",
          payload: {},
          correlation_id: null,
          written_by_tool: input.written_by.tool,
          written_by_tool_version: input.written_by.tool_version,
          written_by_lane: input.written_by.lane,
          created_at: "2026-02-21T00:00:00.000Z",
        },
      };
    },
    async getCanonicalScriptApproval(workpieceId, options) {
      calls.getCanonicalScriptApproval.push({ workpieceId, options });
      return { current_revision: 0, current_approval: null };
    },
    async commitCanonicalScriptApproval(workpieceId, input, options) {
      calls.commitCanonicalScriptApproval.push({ workpieceId, input, options });
      return {
        disposition: "committed",
        approval: {
          id: "77777777-7777-4777-8777-777777777777",
          approval_revision: 1,
          source_file_revision: input.expected_source_file_revision,
          script_content_hash: input.expected_source_content_hash,
        },
      };
    },
    async transitionHearthScriptReady(workpieceId, input) {
      calls.transitionHearthScriptReady.push({ workpieceId, input });
      return {
        outcome: "saved",
        reason: null,
        ready: { transition_id: "22222222-2222-4222-8222-222222222222" },
      };
    },
    async reconcileHearthApprovedScriptReady(workpieceId, workspaceId, options) {
      calls.reconcileHearthApprovedScriptReady.push({ workpieceId, workspaceId, options });
      return {
        outcome: "duplicate",
        reason: null,
        ready: { transition_id: "22222222-2222-4222-8222-222222222222" },
      };
    },
    async getCanonicalHearthResearchArtifact(workpieceId, workspaceId, options) {
      calls.getCanonicalHearthResearchArtifact.push({ workpieceId, workspaceId, options });
      return { disposition: "empty", artifact: null };
    },
    async commitCanonicalHearthResearchArtifact(workpieceId, input, options) {
      calls.commitCanonicalHearthResearchArtifact.push({ workpieceId, input, options });
      return { disposition: "committed", artifact: { id: "33333333-3333-4333-8333-333333333333", revision: 1 } };
    },
    async getCurrentHearthEditorialPreflight(workpieceId, workspaceId, options) {
      calls.getCurrentHearthEditorialPreflight.push({ workpieceId, workspaceId, options });
      return { disposition: "empty", report: null };
    },
    async commitHearthEditorialPreflight(workpieceId, input, options) {
      calls.commitHearthEditorialPreflight.push({ workpieceId, input, options });
      return { disposition: "committed", report: { id: "44444444-4444-4444-8444-444444444444", revision: 1 } };
    },
    async acknowledgeHearthPreflightFinding(workpieceId, input, options) {
      calls.acknowledgeHearthPreflightFinding.push({ workpieceId, input, options });
      return { disposition: "saved" };
    },
    async reviewHearthEditorialPreflight(workpieceId, input, options) {
      calls.reviewHearthEditorialPreflight.push({ workpieceId, input, options });
      return { disposition: "reviewed" };
    },
    async getReadyProductionScript(workpieceId, options) {
      calls.getReadyProductionScript.push({ workpieceId, options });
      return { workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", workpiece_id: workpieceId, ready_transition_id: "22222222-2222-4222-8222-222222222222", script_approval_id: "77777777-7777-4777-8777-777777777777", script_approval_revision: 7, script_content_hash: "a".repeat(64), source_file_path: "script/script.md", source_file_revision: 9, script_text: "Approved words" };
    },
    async transitionAnvilTakeCompletedV2(workpieceId, input) {
      calls.transitionAnvilTakeCompletedV2.push({ workpieceId, input });
      return { outcome: "saved", completion: { id: "33333333-3333-4333-8333-333333333333" } };
    },
    async establishAnvilCaptureAuthority(workpieceId, input) {
      calls.establishAnvilCaptureAuthority.push({ workpieceId, input });
      return { outcome: "established", capture_authority: { id: "77777777-7777-4777-8777-777777777777" } };
    },
    async transitionAnvilTakeCompletedV3(workpieceId, input) {
      calls.transitionAnvilTakeCompletedV3.push({ workpieceId, input });
      return { outcome: "saved", completion: { id: "33333333-3333-4333-8333-333333333333" } };
    },
    async transitionAnvilTakeDecisionV2(workpieceId, input) {
      calls.transitionAnvilTakeDecisionV2.push({ workpieceId, input });
      return { outcome: "saved", [input.decision]: { id: "66666666-6666-4666-8666-666666666666" } };
    },
    async importHammerRecording(workpieceId, input) {
      calls.importHammerRecording.push({ workpieceId, input });
      return { outcome: "committed", import: { id: "44444444-4444-4444-8444-444444444444" } };
    },
    async createHearthAttachment(input, options) {
      calls.createHearthAttachment.push({ input, options: options ?? null });
      if ((input.mime_type ?? "").includes("javascript")) {
        throw new Error("unsupported_attachment_type");
      }
      return {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        workspace_id: input.workspace_id,
        episode_id: input.episode_id,
        filename: input.filename,
        mime_type: input.mime_type,
        size_bytes: input.size_bytes,
        storage_bucket: "forge-workpieces",
        storage_path: "hearth/attachments/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/file.txt",
        storage_key: "hearth/attachments/workspace/episode/id/file.txt",
        extracted_text: "hello",
        parse_status: "attached",
        parse_error: null,
        text_source: null,
        created_by: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        created_at: "2026-05-05T00:00:00.000Z",
        updated_at: "2026-05-05T00:00:00.000Z",
      };
    },
    async listHearthAttachments(input, options) {
      calls.listHearthAttachments.push({ input, options: options ?? null });
      return [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          workspace_id: input.workspace_id,
          episode_id: input.episode_id,
          filename: "notes.txt",
          mime_type: "text/plain",
          size_bytes: 22,
          storage_bucket: "forge-workpieces",
          storage_path: "hearth/attachments/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/notes.txt",
          storage_key: "hearth/attachments/workspace/episode/id/notes.txt",
          extracted_text: "hello",
          parse_status: "attached",
          parse_error: null,
          text_source: null,
          created_by: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          created_at: "2026-05-05T00:00:00.000Z",
          updated_at: "2026-05-05T00:00:00.000Z",
        },
      ];
    },
    async updateHearthAttachmentExtractedText(input, options) {
      calls.updateHearthAttachmentExtractedText = calls.updateHearthAttachmentExtractedText ?? [];
      calls.updateHearthAttachmentExtractedText.push({ input, options: options ?? null });
      return {
        id: input.attachment_id,
        workspace_id: input.workspace_id,
        episode_id: "22222222-2222-4222-8222-222222222222",
        filename: "doc.pdf",
        mime_type: "application/pdf",
        size_bytes: 1024,
        storage_bucket: "forge-workpieces",
        storage_path: "hearth/attachments/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/doc.pdf",
        storage_key: "hearth/attachments/workspace/episode/id/doc.pdf",
        extracted_text: input.extracted_text,
        parse_status: "attached",
        parse_error: null,
        text_source: "manual",
        created_by: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        created_at: "2026-05-05T00:00:00.000Z",
        updated_at: "2026-05-05T00:00:00.000Z",
      };
    },
    async generateEpisodeThumbnail(workpieceId, input) {
      calls.generateEpisodeThumbnail.push({ workpieceId, input });
      return {
        version: {
          id: "44444444-4444-4444-8444-444444444444",
          concept_id: input.concept_id ?? "concept-01",
          created_at: "2026-02-28T01:00:00.000Z",
          provider: "openai",
          prompt: input.prompt ?? "Prompt",
          provider_request_id: "req_provider_123",
          asset_id: "55555555-5555-4555-8555-555555555555",
          status: "ready",
          error: null,
        },
        asset: {
          id: "55555555-5555-4555-8555-555555555555",
          workspace_id: input.workspace_id,
          episode_id: workpieceId,
          path: "assets/thumbnails/111/222.png",
          storage_bucket: "forge-workpieces",
          storage_key: "workpieces/111/assets/thumbnails/111/222.png",
          mime_type: "image/png",
          bytes: 1234,
          provider: "openai",
          provider_request_id: "req_provider_123",
          request_id: "req_local_123",
        },
        updated_episode_package: {
          schema: "forge.episode.package.v2",
          seo: {
            titles: [],
            tags: [],
            description_short: null,
            description_long: null,
          },
          thumbnail: {
            concepts: [],
            versions: [],
            primary_version_id: "44444444-4444-4444-8444-444444444444",
          },
          image_map: {
            entries: [],
          },
        },
        primary_version_id: "44444444-4444-4444-8444-444444444444",
      };
    },
    async stageThumbnailAsset(workpieceId, input, options) {
      calls.stageThumbnailAsset.push({ workpieceId, input, options: options ?? null });
      return thumbnailAssetFixture(workpieceId, input.workspace_id, input.operation_id, "pending");
    },
    async commitThumbnailAssetReference(workpieceId, input, options) {
      calls.commitThumbnailAssetReference.push({ workpieceId, input, options: options ?? null });
      return { ...thumbnailAssetFixture(workpieceId, input.workspace_id, "22222222-2222-4222-8222-222222222222", "pending"), reference_committed_at: "2026-07-15T12:00:00.000Z" };
    },
    async transitionThumbnailAsset(workpieceId, input, options) {
      calls.transitionThumbnailAsset.push({ workpieceId, input, options: options ?? null });
      return thumbnailAssetFixture(workpieceId, input.workspace_id, "22222222-2222-4222-8222-222222222222", input.target_status);
    },
    async readThumbnailAsset(workpieceId, assetId, options) {
      calls.readThumbnailAsset.push({ workpieceId, assetId, options: options ?? null });
      return thumbnailAssetFixture(workpieceId, "33333333-3333-4333-8333-333333333333", "22222222-2222-4222-8222-222222222222", "ready");
    },
    async reconcileThumbnailAssets(workpieceId, input, options) {
      calls.reconcileThumbnailAssets.push({ workpieceId, input, options: options ?? null });
      return { assets: [], reconciled_count: 0 };
    },
    async renderThumbnailComposite(workpieceId, input, options) {
      calls.renderThumbnailComposite.push({ workpieceId, input, options: options ?? null });
      return { ...thumbnailAssetFixture(workpieceId, input.workspace_id, input.operation_id, "pending"), asset_kind: "thumbnail_composite" };
    },
    async getThumbnailBrandStatus(workpieceId, input, options) {
      calls.getThumbnailBrandStatus.push({ workpieceId, input, options: options ?? null });
      return { state: "unresolved", binding: null, profile_label: null, message: "Branding will be resolved on render." };
    },
    async getQuenchCanonicalReleaseProjection(workpieceId, workspaceId, options) {
      calls.getQuenchCanonicalReleaseProjection.push({ workpieceId, workspaceId, options });
      return { contract_version:"forge.quench-release-projection.v2", workspace_id:workspaceId, workpiece_id:workpieceId,
        hammer:{manifest_snapshot_id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",manifest_path:"hammer/release-packet/manifest.v1.json",manifest_version:1,manifest_content_hash:"a".repeat(64),manifest:{},readiness:{}},
        metadata:{revision:1,content_hash:"b".repeat(64),episode:{}},thumbnails:{candidate_set:null,active_binding_id:null,active_binding_revision:null,candidates:[]},destination_capabilities:[],current_decisions:[],projected_at:"2026-07-19T00:00:00.000Z" };
    },
    async generateImageMapCandidates(workpieceId, input, options) {
      calls.generateImageMapCandidates.push({ workpieceId, input, options: options ?? null });
      return {
        image_map: {
          workpiece_id: workpieceId,
          workspace_id: input.workspace_id,
          entries: [
            {
              id: input.image_map_entry_id,
              anchor: "s1:p1#sent1",
              script_anchor: {
                section_id: "s1",
                paragraph_id: "s1:p1",
                paragraph_order: 1,
                sentence_start: 1,
                sentence_end: 1,
                char_start: 0,
                char_end: 27,
                span_text: "Jackson faced overwhelming odds.",
                speaker_block_id: null,
              },
              description: "Jackson faced overwhelming odds.",
              visual_intent: "Strategic troop comparison",
              prompt_basis: "Strategic troop comparison near New Orleans",
              intent: "broll",
              source_type: "ai",
              beat_order: 1,
              paragraph_beat_order: 1,
              candidate_assets: [
                {
                  asset_id: "candidate-01",
                  path: `assets/image-map/candidates/${workpieceId}/${input.image_map_entry_id}/explainer.png`,
                  variant_label: "explainer",
                  visual_mode: "comparison",
                  mime_type: "image/png",
                },
                {
                  asset_id: "candidate-02",
                  path: `assets/image-map/candidates/${workpieceId}/${input.image_map_entry_id}/illustrative.png`,
                  variant_label: "illustrative",
                  visual_mode: "comparison",
                  mime_type: "image/png",
                },
              ],
              selected_asset_id: null,
              status: "candidates_generated",
              placement_hint: null,
            },
          ],
          metadata_updated_at: "2026-03-11T19:05:00.000Z",
        },
        asset: {
          id: "77777777-7777-4777-8777-777777777777",
          asset_kind: "image_map_json",
          status: "ready",
          path: "assets/image-map/image-map.v1.json",
          storage_bucket: "forge-workpieces",
          storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
          metadata_json: {
            schema: "forge.image-map.v1",
            entry_count: 1,
          },
          created_at: "2026-03-11T19:05:00.000Z",
          updated_at: "2026-03-11T19:05:00.000Z",
          supersedes_asset_id: null,
        },
        generated_assets: [
          {
            id: "candidate-01",
            workspace_id: input.workspace_id,
            episode_id: workpieceId,
            image_map_entry_id: input.image_map_entry_id,
            path: `assets/image-map/candidates/${workpieceId}/${input.image_map_entry_id}/explainer.png`,
            storage_bucket: "forge-workpieces",
            storage_key: `workpieces/${workpieceId}/assets/image-map/candidates/${workpieceId}/${input.image_map_entry_id}/explainer.png`,
            mime_type: "image/png",
            bytes: 1234,
            provider: "openai",
            provider_request_id: "req_provider_01",
            request_id: "req_local_01",
            variant_label: "explainer",
            visual_mode: "comparison",
            prompt: "Prompt explainer",
            status: "ready",
          },
          {
            id: "candidate-02",
            workspace_id: input.workspace_id,
            episode_id: workpieceId,
            image_map_entry_id: input.image_map_entry_id,
            path: `assets/image-map/candidates/${workpieceId}/${input.image_map_entry_id}/illustrative.png`,
            storage_bucket: "forge-workpieces",
            storage_key: `workpieces/${workpieceId}/assets/image-map/candidates/${workpieceId}/${input.image_map_entry_id}/illustrative.png`,
            mime_type: "image/png",
            bytes: 1266,
            provider: "openai",
            provider_request_id: "req_provider_02",
            request_id: "req_local_02",
            variant_label: "illustrative",
            visual_mode: "comparison",
            prompt: "Prompt illustrative",
            status: "ready",
          },
        ],
        credits_warning: null,
        token_balance: 777,
      };
    },
    async repairWorkpieceImageMap(workpieceId, input, options) {
      calls.repairWorkpieceImageMap.push({ workpieceId, input, options: options ?? null });
      return { image_map: { workpiece_id: workpieceId, workspace_id: input.workspace_id, entries: [] } };
    },
    async createRecordingSessionRecord(input) {
      calls.createRecordingSessionRecord.push({ input });
      return {
        id: "22222222-2222-4222-8222-222222222222",
        workspace_id: input.workspace_id,
        title: input.title ?? "Recording Session",
        calendar_event_id: input.calendar_event_id ?? null,
        starts_at: "2026-03-01T10:00:00.000Z",
        ends_at: null,
        status: "planned",
        created_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        created_at: "2026-02-28T00:00:00.000Z",
        updated_at: "2026-02-28T00:00:00.000Z",
      };
    },
    async listRecordingSessionsForPlanner(options) {
      calls.listRecordingSessionsForPlanner.push({ options: options ?? null });
      return [
        {
          id: "22222222-2222-4222-8222-222222222222",
          workspace_id: options?.workspace_id ?? "11111111-1111-4111-8111-111111111111",
          title: "Session A",
          calendar_event_id: null,
          starts_at: "2026-03-01T10:00:00.000Z",
          ends_at: null,
          status: "planned",
          created_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          created_at: "2026-02-28T00:00:00.000Z",
          updated_at: "2026-02-28T00:00:00.000Z",
        },
      ];
    },
    async getRecordingSessionRecord(sessionId) {
      calls.getRecordingSessionRecord.push({ sessionId });
      return {
        id: sessionId,
        workspace_id: "11111111-1111-4111-8111-111111111111",
        title: "Session A",
        calendar_event_id: null,
        items: [
          {
            position: 1,
            episode_id: "33333333-3333-4333-8333-333333333333",
            script_path: "script/script.md",
          },
        ],
      };
    },
    async replaceRecordingSessionItems(sessionId, input) {
      calls.replaceRecordingSessionItems.push({ sessionId, input });
      return input.items.map((item, index) => ({
        position: index + 1,
        episode_id: item.episode_id,
        script_path: item.script_path,
      }));
    },
    async createRecordingSession(workspaceId, input) {
      calls.createRecordingSession.push({ workspaceId, input });
      return {
        id: "22222222-2222-4222-8222-222222222222",
        workspace_id: workspaceId,
        title: input.title,
        calendar_event_id: input.calendar_event_id ?? null,
        starts_at: input.starts_at,
        ends_at: input.ends_at ?? null,
        status: "planned",
        created_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        created_at: "2026-02-28T00:00:00.000Z",
        updated_at: "2026-02-28T00:00:00.000Z",
      };
    },
    async updateRecordingSession(sessionId, patch) {
      calls.updateRecordingSession.push({ sessionId, patch });
      return {
        id: sessionId,
        workspace_id: "11111111-1111-4111-8111-111111111111",
        title: patch.title ?? "Session",
        calendar_event_id: null,
        starts_at: patch.starts_at ?? "2026-03-01T10:00:00.000Z",
        ends_at: Object.prototype.hasOwnProperty.call(patch, "ends_at")
          ? patch.ends_at
          : "2026-03-01T11:00:00.000Z",
        status: patch.status ?? "planned",
        created_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        created_at: "2026-02-28T00:00:00.000Z",
        updated_at: "2026-02-28T00:10:00.000Z",
      };
    },
    async listRecordingSessions(workspaceId, range) {
      calls.listRecordingSessions.push({ workspaceId, range: range ?? null });
      return [
        {
          id: "22222222-2222-4222-8222-222222222222",
          workspace_id: workspaceId,
          title: "Session A",
          calendar_event_id: null,
          starts_at: "2026-03-01T10:00:00.000Z",
          ends_at: null,
          status: "planned",
          created_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          created_at: "2026-02-28T00:00:00.000Z",
          updated_at: "2026-02-28T00:00:00.000Z",
        },
      ];
    },
    async attachEpisodeToSession(sessionId, input) {
      calls.attachEpisodeToSession.push({ sessionId, input });
      return {
        recording_session_id: sessionId,
        episode_id: input.episode_id,
        position: input.position ?? 0,
        notes: input.notes ?? null,
        created_at: "2026-02-28T00:00:00.000Z",
        updated_at: "2026-02-28T00:00:00.000Z",
      };
    },
    async detachEpisodeFromSession(sessionId, episodeId) {
      calls.detachEpisodeFromSession.push({ sessionId, episodeId });
    },
    async listSessionEpisodes(sessionId) {
      calls.listSessionEpisodes.push({ sessionId });
      return [
        {
          recording_session_id: sessionId,
          episode_id: "33333333-3333-4333-8333-333333333333",
          position: 0,
          notes: null,
          created_at: "2026-02-28T00:00:00.000Z",
          updated_at: "2026-02-28T00:00:00.000Z",
          episode: {
            id: "33333333-3333-4333-8333-333333333333",
            workspace_id: "11111111-1111-4111-8111-111111111111",
            label: "Episode 3",
            created_at: "2026-02-20T00:00:00.000Z",
            updated_at: "2026-02-21T00:00:00.000Z",
          },
        },
      ];
    },
    async listWorkspaceSparks(workspaceId, options) {
      calls.listWorkspaceSparks.push({ workspaceId, options: options ?? null });
      return [
        {
          id: "77777777-7777-4777-8777-777777777777",
          workspace_id: workspaceId,
          assignment_id: "88888888-8888-4888-8888-888888888888",
          title: "Spark 1",
          body: "Spark body",
          tags: ["community"],
          status: "forged",
          created_at: "2026-03-10T10:00:00.000Z",
          updated_at: "2026-03-10T11:00:00.000Z",
          linked_workpiece_id: "99999999-9999-4999-8999-999999999999",
        },
      ];
    },
    async listWorkspaceEpisodes(workspaceId, options) {
      calls.listWorkspaceEpisodes.push({ workspaceId, options: options ?? null });
      return [
        {
          id: "11111111-1111-4111-8111-111111111111",
          workspace_id: workspaceId,
          label: "Episode 1",
          created_at: "2026-02-20T00:00:00.000Z",
          updated_at: "2026-02-21T00:00:00.000Z",
          archived_at: null,
          archived_by: null,
          archive_reason: null,
        },
      ];
    },
    async listWorkspaceStorage(workspaceId, role, options) {
      calls.listWorkspaceStorage.push({ workspaceId, role, options: options ?? null });
      return {
        source: {
          kind: "cloud_canonical",
          bucket: "forge-workpieces",
          workspace_id: workspaceId,
          role,
          prefix: options?.prefix ?? null,
          root_path: options?.prefix ? `${role}/${options.prefix}` : role,
        },
        nodes: [
          {
            name: "session-01",
            kind: "directory",
            path: `${role}/session-01`,
            children: [
              {
                name: "take.wav",
                kind: "file",
                path: `${role}/session-01/take.wav`,
                bytes: 4096,
                updated_at: "2026-03-18T10:00:00.000Z",
              },
            ],
          },
        ],
      };
    },
    async listWorkpieceStorage(workpieceId, options) {
      calls.listWorkpieceStorage.push({ workpieceId, options: options ?? null });
      return {
        source: {
          kind: "cloud_workpiece",
          bucket: "forge-workpieces",
          workspace_id: "11111111-1111-4111-8111-111111111111",
          workpiece_id: workpieceId,
          prefix: options?.prefix ?? null,
          root_path: options?.prefix
            ? `workpieces/${workpieceId}/${options.prefix}`
            : `workpieces/${workpieceId}`,
        },
        nodes: [
          {
            name: "script",
            kind: "directory",
            path: `workpieces/${workpieceId}/script`,
            children: [
              {
                name: "script.md",
                kind: "file",
                path: `workpieces/${workpieceId}/script/script.md`,
                bytes: 2048,
                updated_at: "2026-03-18T10:00:00.000Z",
              },
            ],
          },
          {
            name: "manifest.json",
            kind: "file",
            path: `workpieces/${workpieceId}/manifest.json`,
            bytes: 512,
            updated_at: "2026-03-18T09:00:00.000Z",
          },
        ],
      };
    },
    async listWorkspaceCanonicalRecordings(workspaceId, options) {
      calls.listWorkspaceCanonicalRecordings.push({ workspaceId, options: options ?? null });
      return {
        source: {
          kind: "cloud_workpiece_recordings",
          bucket: "forge-workpieces",
          workspace_id: workspaceId,
          root_path: "workpieces/{workpiece_id}/recordings",
        },
        nodes: [
          {
            name: "Episode 1",
            kind: "directory",
            path: "workpieces/11111111-1111-4111-8111-111111111111",
            note: "11111111-1111-4111-8111-111111111111",
            children: [
              {
                name: "recordings",
                kind: "directory",
                path: "workpieces/11111111-1111-4111-8111-111111111111/recordings",
                children: [
                  {
                    name: "episode-kept.webm",
                    kind: "file",
                    path: "workpieces/11111111-1111-4111-8111-111111111111/recordings/episode-kept.webm",
                    bytes: 2048,
                    updated_at: "2026-03-17T12:00:00.000Z",
                  },
                ],
              },
            ],
          },
        ],
      };
    },
    async archiveWorkpiece(workpieceId, input, options) {
      calls.archiveWorkpiece.push({ workpieceId, input, options: options ?? null });
      return {
        id: workpieceId,
        workspace_id: input.workspace_id,
        label: "Episode 1",
        created_at: "2026-02-20T00:00:00.000Z",
        updated_at: "2026-02-21T00:00:00.000Z",
        archived_at: "2026-03-11T14:00:00.000Z",
        archived_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        archive_reason: input.reason ?? null,
      };
    },
    async recoverBrandedThumbnailCandidateSet(workpieceId, workspaceId, options) {
      calls.recoverBrandedThumbnailCandidateSet.push({ workpieceId, workspaceId, options });
      return { disposition: "committed", revision: 2 };
    },
    async renameWorkpiece(workpieceId, input, options) {
      calls.renameWorkpiece.push({ workpieceId, input, options: options ?? null });
      return { id: workpieceId, workspace_id: input.workspace_id, label: input.label, created_at: "2026-02-20T00:00:00.000Z", updated_at: "2026-08-11T20:00:00.000Z", archived_at: null, archived_by: null, archive_reason: null };
    },
    async restoreWorkpiece(workpieceId, input, options) {
      calls.restoreWorkpiece.push({ workpieceId, input, options: options ?? null });
      return {
        id: workpieceId,
        workspace_id: input.workspace_id,
        label: "Episode 1",
        created_at: "2026-02-20T00:00:00.000Z",
        updated_at: "2026-02-21T00:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      };
    },
    async resolveWorkpieceAssetVariant(workpieceId, input, options) {
      calls.resolveWorkpieceAssetVariant.push({ workpieceId, input, options: options ?? null });
      return {
        status: "resolved",
        resolved: {
          asset_id: input.asset_id,
          variant_kind: input.purpose === "list" ? "thumb" : "preview",
          variant_version: 1,
          path: "assets/image-map/thumb_v1.webp",
          storage_key: `workpieces/${workpieceId}/assets/image-map/thumb_v1.webp`,
          bytes: 1024,
          width: 320,
          height: 180,
          cache_control: "public, max-age=31536000, immutable",
          mime_type: "image/webp",
          identity_key: `${workpieceId}:${input.asset_id}:thumb:v1`,
          public_url_path: `/storage/episode-media/${workpieceId}/${input.asset_id}/thumb_v1.webp`,
          purpose: input.purpose,
          requested_variant_kind: input.purpose === "export" ? "original" : (input.purpose === "list" ? "thumb" : "preview"),
          fallback_used: input.purpose === "preview",
        },
        message: "resolved",
      };
    },
    async listWorkspaceReadyScripts(workspaceId, options) {
      calls.listWorkspaceReadyScripts.push({ workspaceId, options: options ?? null });
      return [
        {
          workspace_id: workspaceId,
          workpiece_id: "11111111-1111-4111-8111-111111111111",
          path: "script/script.md",
          primary_script_path: "script/script.md",
          script_paths: ["script/script.md", "scripts/script.anvil.txt"],
          title: "Episode 1",
          updated_at: "2026-02-21T00:00:00.000Z",
          content_category: "evergreen",
          marked_ready_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          marked_ready_at: "2026-02-21T00:00:00.000Z",
          queue_rank: 0,
          hidden_at: null,
          hidden_by: null,
        },
      ];
    },
    async getWorkpieceVisualPackage(workpieceId, options) {
      calls.getWorkpieceVisualPackage.push({ workpieceId, options: options ?? null });
      return {
        workspace_id: "11111111-1111-4111-8111-111111111111",
        workpiece_id: workpieceId,
        script_path: "script/script.md",
        script_updated_at: "2026-03-10T14:59:00.000Z",
        image_map_updated_at: "2026-03-10T15:00:00.000Z",
        image_map_asset_updated_at: "2026-03-10T15:05:00.000Z",
        visuals: [
          {
            entry_id: "image-map-01",
            beat_order: 1,
            paragraph_beat_order: 1,
            status: "selected",
            script_anchor: {
              section_id: "s1",
              paragraph_id: "s1:p1",
              paragraph_order: 1,
              sentence_start: 1,
              sentence_end: 1,
              char_start: 0,
              char_end: 27,
              span_text: "Jackson faced overwhelming odds.",
              speaker_block_id: null,
            },
            visual_mode: "comparison",
            selected_asset_id: "candidate-01",
            selected_asset: {
              asset_id: "candidate-01",
              path: `assets/image-map/candidates/${workpieceId}/image-map-01/explainer.png`,
              storage_bucket: "forge-workpieces",
              storage_key: `workpieces/${workpieceId}/assets/image-map/candidates/${workpieceId}/image-map-01/explainer.png`,
              mime_type: "image/png",
              bytes: 1234,
              created_at: "2026-03-10T15:01:00.000Z",
              updated_at: "2026-03-10T15:01:00.000Z",
              variant_label: "explainer",
              visual_mode: "comparison",
            },
          },
        ],
      };
    },
    async getWorkpieceImageMap(workpieceId, options) {
      calls.getWorkpieceImageMap.push({ workpieceId, options: options ?? null });
      return {
        image_map: {
          workpiece_id: workpieceId,
          workspace_id: "11111111-1111-4111-8111-111111111111",
          entries: [
            {
              id: "image-map-01",
              anchor: "s1:para1",
              description: "city skyline",
              intent: "broll",
              source_type: "stock",
              placement_hint: null,
            },
          ],
          metadata_updated_at: "2026-03-10T15:00:00.000Z",
        },
        asset: {
          id: "66666666-6666-4666-8666-666666666666",
          asset_kind: "image_map_json",
          status: "ready",
          path: "assets/image-map/image-map.v1.json",
          storage_bucket: "forge-workpieces",
          storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
          metadata_json: {
            schema: "forge.image-map.v1",
            entry_count: 1,
          },
          created_at: "2026-03-10T15:00:00.000Z",
          updated_at: "2026-03-10T15:00:00.000Z",
          supersedes_asset_id: null,
        },
      };
    },
    async saveWorkpieceImageMap(workpieceId, input, options) {
      calls.saveWorkpieceImageMap.push({ workpieceId, input, options: options ?? null });
      return {
        image_map: {
          workpiece_id: workpieceId,
          workspace_id: input.workspace_id,
          entries: input.entries,
          metadata_updated_at: "2026-03-10T15:05:00.000Z",
        },
        asset: {
          id: "77777777-7777-4777-8777-777777777777",
          asset_kind: "image_map_json",
          status: "ready",
          path: "assets/image-map/image-map.v1.json",
          storage_bucket: "forge-workpieces",
          storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
          metadata_json: {
            schema: "forge.image-map.v1",
            entry_count: input.entries.length,
          },
          created_at: "2026-03-10T15:05:00.000Z",
          updated_at: "2026-03-10T15:05:00.000Z",
          supersedes_asset_id: "66666666-6666-4666-8666-666666666666",
        },
      };
    },
    async updateWorkspaceReadyQueueState(workspaceId, input, options) {
      calls.updateWorkspaceReadyQueueState.push({ workspaceId, input, options: options ?? null });
      return {
        updated_count: input.entries.length,
        deleted_count: 0,
      };
    },
    async deleteReadyScript(workpieceId, path, options) {
      calls.deleteReadyScript.push({ workpieceId, path, options: options ?? null });
      return {
        deleted: true,
        already_deleted: false,
        workpiece_id: workpieceId,
        path,
        removed_session_item_count: 0,
        ready_meta_deleted: true,
        warnings: [],
      };
    },
    async readHammerWorkpieceState(workspaceId, workpieceId, options) {
      calls.readHammerWorkpieceState.push({ workspaceId, workpieceId, options: options ?? null });
      return {
        schema_version: 1,
        state: {
          workspace_id: workspaceId,
          workpiece_id: workpieceId,
          active_session_id: "session_hammer_01",
          editor_session_path: "hammer/session/editor-state.v1.json",
          transcript_artifact_path: "hammer/transcript/structured.v1.json",
          speaker_map_artifact_path: "hammer/transcript/speaker-map.v1.json",
          visual_placement_artifact_path: "hammer/prep/visual-placements.v1.json",
          audio_polish_artifact_path: "hammer/prep/audio-polish.v1.json",
          edit_plan_artifact_path: "hammer/edit-plan/current.v1.json",
          edit_plan_signature: "sig_123",
          prep_status: "prepared",
          alignment_status: "aligned",
          macro_recipe_ref: "macro_podcast_cleanup",
          last_macro_run_ref: "macro_run_01",
          last_opened_at: "2026-03-13T12:00:00.000Z",
          updated_at: "2026-03-13T12:00:05.000Z",
          updated_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        },
        editor_session: {
          path: "hammer/session/editor-state.v1.json",
          file_updated_at: "2026-03-13T12:00:01.000Z",
          data: { session_id: "session_hammer_01" },
        },
        structured_transcript: {
          path: "hammer/transcript/structured.v1.json",
          file_updated_at: "2026-03-13T12:00:02.000Z",
          data: { transcript_id: "transcript_01", segments: [] },
        },
        speaker_map: {
          path: "hammer/transcript/speaker-map.v1.json",
          file_updated_at: "2026-03-13T12:00:03.000Z",
          data: { mappings: [] },
        },
        visual_placements: {
          path: "hammer/prep/visual-placements.v1.json",
          file_updated_at: "2026-03-13T12:00:04.000Z",
          data: { placements: [] },
        },
        audio_polish: {
          path: "hammer/prep/audio-polish.v1.json",
          file_updated_at: "2026-03-13T12:00:04.000Z",
          data: {
            prepared_passes: [],
            audio_edit: {
              version: "v1",
              operations: [
                {
                  id: "cut_01",
                  type: "cut",
                  start_sec: 1.25,
                  end_sec: 2.5,
                },
              ],
            },
          },
        },
        edit_plan: {
          path: "hammer/edit-plan/current.v1.json",
          file_updated_at: "2026-03-13T12:00:05.000Z",
          data: { edit_plan_id: "plan_01", instructions: [] },
        },
        macro_hooks: {
          recipe_ref: "macro_podcast_cleanup",
          last_run_ref: "macro_run_01",
        },
      };
    },
    async saveHammerWorkpieceState(workspaceId, workpieceId, input, options) {
      calls.saveHammerWorkpieceState.push({ workspaceId, workpieceId, input, options: options ?? null });
      return service.readHammerWorkpieceState(workspaceId, workpieceId, options);
    },
    async ensureHammerCanonicalRecording(workspaceId, workpieceId, input, options) {
      calls.ensureHammerCanonicalRecording.push({ workspaceId, workpieceId, input, options: options ?? null });
      return {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        status: "draft",
        kept_take_event_id: 101,
        media_path: "recordings/episode-kept.webm",
        media_content_type: "video/webm",
        media_bytes: 2048,
        media_duration_ms: 42000,
        recording_session_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        anvil_capture_session_id: "capture-session-1",
        media_id: `kept-take:${workpieceId}:101`,
        media_signature: null,
        baseline_transcript_path: null,
        baseline_timing_path: null,
        baseline_speaker_map_path: null,
        created_at: "2026-03-13T12:00:00.000Z",
        created_by: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        sealed_at: null,
        updated_at: "2026-03-13T12:00:00.000Z",
        updated_by: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      };
    },
    async sealHammerCanonicalBaseline(workspaceId, workpieceId, canonicalRecordingId, input, options) {
      calls.sealHammerCanonicalBaseline.push({ workspaceId, workpieceId, canonicalRecordingId, input, options: options ?? null });
      return {
        sealed_at: "2026-03-13T12:01:00.000Z",
        canonical_recording: await service.ensureHammerCanonicalRecording(workspaceId, workpieceId, { written_by: input.written_by }, options),
      };
    },
    async createHammerRecordingRevision(workspaceId, workpieceId, input, options) {
      calls.createHammerRecordingRevision.push({ workspaceId, workpieceId, input, options: options ?? null });
      return {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        canonical_recording_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        status: "active",
        label: input.label ?? null,
        editor_session_path: null,
        revision_transcript_path: null,
        audio_polish_path: null,
        visual_timeline_path: null,
        visual_placements_path: null,
        history_path: null,
        snapshots_manifest_path: null,
        created_at: "2026-03-13T12:05:00.000Z",
        created_by: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        updated_at: "2026-03-13T12:05:00.000Z",
        updated_by: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      };
    },
    async readHammerRecordingRevision(workspaceId, workpieceId, revisionId, options) {
      calls.readHammerRecordingRevision.push({ workspaceId, workpieceId, revisionId, options: options ?? null });
      return {
        canonical_recording: await service.ensureHammerCanonicalRecording(workspaceId, workpieceId, { written_by: { tool: "tongs", tool_version: "0.1.0", lane: "forge-managed" } }, options),
        revision: {
          id: revisionId,
          workspace_id: workspaceId,
          workpiece_id: workpieceId,
          canonical_recording_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          status: "active",
          label: null,
          editor_session_path: null,
          revision_transcript_path: null,
          audio_polish_path: null,
          visual_timeline_path: null,
          visual_placements_path: null,
          history_path: null,
          snapshots_manifest_path: null,
          created_at: "2026-03-13T12:05:00.000Z",
          created_by: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          updated_at: "2026-03-13T12:05:00.000Z",
          updated_by: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        },
      };
    },
    async saveHammerRecordingRevision(workspaceId, workpieceId, revisionId, input, options) {
      calls.saveHammerRecordingRevision.push({ workspaceId, workpieceId, revisionId, input, options: options ?? null });
      return (await service.readHammerRecordingRevision(workspaceId, workpieceId, revisionId, options)).revision;
    },
    async acknowledgeHammerEditorialAuthority(workspaceId, workpieceId, revisionId, input, options) {
      calls.acknowledgeHammerEditorialAuthority.push({ workspaceId, workpieceId, revisionId, input, options: options ?? null });
      return { acknowledgement: { path: input.artifact_path }, revision: (await service.readHammerRecordingRevision(workspaceId, workpieceId, revisionId, options)).revision };
    },
    async deleteHammerEditorialAuthorityArtifact(workspaceId, workpieceId, revisionId, path, expectedUpdatedAt, options) {
      calls.deleteHammerEditorialAuthorityArtifact.push({ workspaceId, workpieceId, revisionId, path, expectedUpdatedAt, options: options ?? null });
    },
    async resetHammerRecordingRevision(workspaceId, workpieceId, revisionId, input, options) {
      calls.resetHammerRecordingRevision.push({ workspaceId, workpieceId, revisionId, input, options: options ?? null });
      return {
        reset_at: "2026-03-13T12:10:00.000Z",
        discarded_revision_id: revisionId,
        new_revision_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      };
    },
    async openHammerRecordingSession(workspaceId, workpieceId, input, options) {
      calls.openHammerRecordingSession.push({ workspaceId, workpieceId, input, options: options ?? null });
      return {
        canonical_recording: await service.ensureHammerCanonicalRecording(workspaceId, workpieceId, { written_by: input.written_by }, options),
        revision: await service.createHammerRecordingRevision(workspaceId, workpieceId, { written_by: input.written_by, label: input.revision_label ?? null }, options),
      };
    },
    async resetHammerWorkpieceToRaw(workspaceId, workpieceId, input, options) {
      calls.resetHammerWorkpieceToRaw.push({ workspaceId, workpieceId, input, options: options ?? null });
      return {
        reset_at: "2026-03-13T12:00:00.000Z",
        deleted_file_count: 0,
        deleted_paths: [],
        deleted_hammer_state: true,
        cleared_presence: true,
        warnings: [],
      };
    },
    async listHammerWorkpiecePresence(workspaceId, workpieceId, options) {
      calls.listHammerWorkpiecePresence.push({ workspaceId, workpieceId, options: options ?? null });
      return [
        {
          workspace_id: workspaceId,
          workpiece_id: workpieceId,
          user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          session_id: "session_hammer_01",
          display_name: "Forge Editor",
          mode: "editing",
          last_seen_at: "2026-03-13T12:00:00.000Z",
          created_at: "2026-03-13T11:59:00.000Z",
        },
      ];
    },
    async upsertHammerWorkpiecePresence(workspaceId, workpieceId, input, options) {
      calls.upsertHammerWorkpiecePresence.push({ workspaceId, workpieceId, input, options: options ?? null });
      return {
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        session_id: input.session_id ?? null,
        display_name: input.display_name ?? null,
        mode: input.mode,
        last_seen_at: "2026-03-13T12:00:30.000Z",
        created_at: "2026-03-13T11:59:00.000Z",
      };
    },
    async getWorkpieceRecordingTruth(workpieceId) {
      calls.getWorkpieceRecordingTruth.push({ workpieceId });
      return {
        workpiece_id: workpieceId,
        recorded: true,
        latest_kept_take: {
          event_id: 101,
          created_at: "2026-03-17T12:00:00.000Z",
          file_path: "recordings/episode-kept.webm",
          recording_session_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          anvil_capture_session_id: "capture-session-1",
          content_type: "video/webm",
          bytes: 2048,
          duration_ms: 42000,
          original_name: "episode-kept.webm",
        },
      };
    },
    async appendEvent(workpieceId, input) {
      calls.appendEvent.push({ workpieceId, input });
      return {
        id: 3,
        workpiece_id: workpieceId,
        event_name: input.event_name,
        payload: input.payload || {},
        correlation_id: input.correlation_id || null,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-02-21T00:00:00.000Z",
      };
    },
    async readWorkpieceBinary(workpieceId, path) {
      calls.readWorkpieceBinary.push({ workpieceId, path });
      return {
        found: true,
        bytes_base64: "AQID",
        content_type: "image/png",
      };
    },
    async createWorkpieceMediaUrl(workpieceId, path) {
      calls.createWorkpieceMediaUrl.push({ workpieceId, path });
      return {
        url: "https://storage.example.test/object/sign/forge-workpieces/video.mp4?token=signed",
        content_type: "video/mp4",
        expires_at: "2026-08-04T13:00:00.000Z",
      };
    },
    async readWorkpieceText(workpieceId, path) {
      calls.readWorkpieceText.push({ workpieceId, path });
      return {
        found: true,
        text: "# Script",
        file_row: {
          updated_at: "2026-02-21T00:00:00.000Z",
        },
      };
    },
  };

  return { service, calls };
}

test("POST branded thumbnail recovery forwards canonical scope and user authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workpieces/22222222-2222-4222-8222-222222222222/thumbnail-candidates/recover-branded-set", {
    method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer thumbnail_user_token" },
    body: JSON.stringify({ workspace_id: "11111111-1111-4111-8111-111111111111" }),
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, data: { disposition: "committed", revision: 2 } });
  assert.deepEqual(calls.recoverBrandedThumbnailCandidateSet, [{ workpieceId: "22222222-2222-4222-8222-222222222222", workspaceId: "11111111-1111-4111-8111-111111111111", options: { userAccessToken: "thumbnail_user_token" } }]);
});

test("GET /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/state returns persisted Hammer snapshot", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/state",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.data?.snapshot?.state?.active_session_id, "session_hammer_01");
  assert.equal(body.data?.snapshot?.structured_transcript?.path, "hammer/transcript/structured.v1.json");
  assert.deepEqual(body.data?.snapshot?.audio_polish?.data?.audio_edit?.operations, [
    {
      id: "cut_01",
      type: "cut",
      start_sec: 1.25,
      end_sec: 2.5,
    },
  ]);
  assert.equal(calls.readHammerWorkpieceState.length, 1);
  assert.equal(calls.readHammerWorkpieceState[0]?.options?.userAccessToken, "hammer_user_token");
});

test("PUT /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/state forwards save payload and token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/state",
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        active_session_id: "session_hammer_02",
        prep_status: "prepared",
        alignment_status: "aligned",
        edit_plan_signature: "sig_next",
        editor_session: {
          data: {
            session_id: "session_hammer_02",
          },
        },
        audio_polish: {
          data: {
            audio_edit: {
              version: "v1",
              operations: [
                {
                  id: "cut_02",
                  type: "cut",
                  start_sec: 4,
                  end_sec: 5.5,
                },
              ],
            },
          },
        },
        edit_plan: {
          path: "hammer/edit-plan/current.v1.json",
          data: {
            edit_plan_id: "plan_next",
            instructions: [],
          },
        },
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.saveHammerWorkpieceState.length, 1);
  assert.equal(calls.saveHammerWorkpieceState[0]?.options?.userAccessToken, "hammer_user_token");
  assert.equal(calls.saveHammerWorkpieceState[0]?.input?.active_session_id, "session_hammer_02");
  assert.equal(calls.saveHammerWorkpieceState[0]?.input?.editor_session?.data?.session_id, "session_hammer_02");
  assert.deepEqual(calls.saveHammerWorkpieceState[0]?.input?.audio_polish?.data?.audio_edit?.operations, [
    {
      id: "cut_02",
      type: "cut",
      start_sec: 4,
      end_sec: 5.5,
    },
  ]);
  assert.equal(calls.saveHammerWorkpieceState[0]?.input?.edit_plan?.path, "hammer/edit-plan/current.v1.json");
});

test("PUT /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/state normalizes invalid audio_edit to null before save", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/state",
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        audio_polish: {
          data: {
            audio_edit: {
              version: "v1",
              operations: [
                {
                  id: "cut_invalid",
                  type: "cut",
                  start_sec: 5,
                  end_sec: 5,
                },
              ],
            },
          },
        },
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.saveHammerWorkpieceState.length, 1);
  assert.equal(calls.saveHammerWorkpieceState[0]?.input?.audio_polish?.data?.audio_edit, null);
});

test("POST /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/reset-to-raw forwards reset request and token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/reset-to-raw",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        reason: "user_requested_reset",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.resetHammerWorkpieceToRaw.length, 1);
  assert.equal(calls.resetHammerWorkpieceToRaw[0]?.options?.userAccessToken, "hammer_user_token");
  assert.equal(calls.resetHammerWorkpieceToRaw[0]?.input?.reason, "user_requested_reset");
  assert.equal(calls.resetHammerWorkpieceToRaw[0]?.input?.written_by?.tool, "hammer");
});

test("POST /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/canonical-recording/ensure forwards request and token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/canonical-recording/ensure",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
      }),
    },
  );
  const response = await handler(request);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.ensureHammerCanonicalRecording.length, 1);
  assert.equal(calls.ensureHammerCanonicalRecording[0]?.options?.userAccessToken, "hammer_user_token");
});

test("POST /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/revisions forwards create and token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/revisions",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        label: "First revision",
      }),
    },
  );
  const response = await handler(request);
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.ok, true);
  assert.equal(calls.createHammerRecordingRevision.length, 1);
  assert.equal(calls.createHammerRecordingRevision[0]?.options?.userAccessToken, "hammer_user_token");
  assert.equal(calls.createHammerRecordingRevision[0]?.input?.label, "First revision");
});

test("POST /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/session opens canonical+revision and forwards token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/session",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        revision_label: "Auto session revision",
      }),
    },
  );
  const response = await handler(request);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.openHammerRecordingSession.length, 1);
  assert.equal(calls.openHammerRecordingSession[0]?.options?.userAccessToken, "hammer_user_token");
  assert.equal(calls.openHammerRecordingSession[0]?.input?.revision_label, "Auto session revision");
});

test("PUT /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/revisions/:revisionId forwards save and token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        editor_session: { data: { session_id: "session_01" } },
      }),
    },
  );
  const response = await handler(request);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.saveHammerRecordingRevision.length, 1);
  assert.equal(calls.saveHammerRecordingRevision[0]?.options?.userAccessToken, "hammer_user_token");
});

test("POST revision editorial-authority forwards the exact CAS tuple and user token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const path = "hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/editorial-authority.v1.json";
  const response = await handler(new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/editorial-authority",
    { method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer hammer_user_token" }, body: JSON.stringify({ artifact_path: path, artifact_fingerprint: "a".repeat(64), expected_revision_updated_at: "2026-08-19 03:19:38.999674+00", expected_authority_revision: 0, expected_authority_path: null }) },
  ));
  assert.equal(response.status, 200);
  assert.equal(calls.acknowledgeHammerEditorialAuthority.length, 1);
  assert.equal(calls.acknowledgeHammerEditorialAuthority[0].input.artifact_path, path);
  assert.equal(calls.acknowledgeHammerEditorialAuthority[0].input.expected_revision_updated_at, "2026-08-19 03:19:38.999674+00");
  assert.equal(calls.acknowledgeHammerEditorialAuthority[0].options.userAccessToken, "hammer_user_token");
});

test("DELETE revision editorial-authority forwards compensation CAS and user token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const path = "hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/editorial-authority.v1.json";
  const response = await handler(new Request(
    `http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/editorial-authority?path=${encodeURIComponent(path)}&expected_updated_at=${encodeURIComponent("2026-08-19 03:19:38.999674+00")}`,
    { method: "DELETE", headers: { "x-forge-user-authorization": "Bearer hammer_user_token" } },
  ));
  assert.equal(response.status, 200);
  assert.equal(calls.deleteHammerEditorialAuthorityArtifact.length, 1);
  assert.equal(calls.deleteHammerEditorialAuthorityArtifact[0].path, path);
  assert.equal(calls.deleteHammerEditorialAuthorityArtifact[0].expectedUpdatedAt, "2026-08-19 03:19:38.999674+00");
  assert.equal(calls.deleteHammerEditorialAuthorityArtifact[0].options.userAccessToken, "hammer_user_token");
});

test("editorial-authority CAS tokens accept timezone-bearing forms unchanged and reject invalid tokens", async () => {
  const path = "hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/editorial-authority.v1.json";
  for (const token of ["2026-08-19T03:19:38.999Z", "2026-08-19T03:19:38.999674+00:00", "2026-08-19 03:19:38.999674+00"]) {
    const { service, calls } = mockService();
    const handler = createTongsCommitApiHandlerWithService(service);
    const response = await handler(new Request(
      "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/editorial-authority",
      { method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer hammer_user_token" }, body: JSON.stringify({ artifact_path: path, artifact_fingerprint: "a".repeat(64), expected_revision_updated_at: token, expected_authority_revision: 0, expected_authority_path: null }) },
    ));
    assert.equal(response.status, 200);
    assert.equal(calls.acknowledgeHammerEditorialAuthority[0].input.expected_revision_updated_at, token);
  }
  for (const token of [undefined, null, "", "   ", "2026-08-19T03:19:38.999674", "not-a-timestamp", 123]) {
    const { service } = mockService();
    const handler = createTongsCommitApiHandlerWithService(service);
    const response = await handler(new Request(
      "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/editorial-authority",
      { method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer hammer_user_token" }, body: JSON.stringify({ artifact_path: path, artifact_fingerprint: "a".repeat(64), expected_revision_updated_at: token, expected_authority_revision: 0, expected_authority_path: null }) },
    ));
    assert.equal(response.status, 400);
  }
});

test("POST /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/revisions/:revisionId/reset forwards reset and token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/revisions/dddddddd-dddd-4ddd-8ddd-dddddddddddd/reset",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        reason: "user_requested_reset",
      }),
    },
  );
  const response = await handler(request);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.resetHammerRecordingRevision.length, 1);
  assert.equal(calls.resetHammerRecordingRevision[0]?.options?.userAccessToken, "hammer_user_token");
  assert.equal(calls.resetHammerRecordingRevision[0]?.input?.reason, "user_requested_reset");
});

test("POST /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/canonical-recording/:id/seal-baseline forwards seal and token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/canonical-recording/cccccccc-cccc-4ccc-8ccc-cccccccccccc/seal-baseline",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        written_by: {
          tool: "hammer",
          tool_version: "forge-v1.2.0",
          lane: "forge-managed",
        },
        structured_transcript: { data: { schema_version: 1, transcript_id: "t1", segments: [] } },
        speaker_map: { data: { schema_version: 1, default_labels: [], mappings: [] } },
      }),
    },
  );
  const response = await handler(request);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.sealHammerCanonicalBaseline.length, 1);
  assert.equal(calls.sealHammerCanonicalBaseline[0]?.options?.userAccessToken, "hammer_user_token");
  assert.equal(calls.sealHammerCanonicalBaseline[0]?.canonicalRecordingId, "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
});

test("TongsCommitService.readHammerWorkpieceState normalizes malformed structured_transcript on read", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const stateRow = {
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    active_session_id: "session_hammer_01",
    editor_session_path: null,
    transcript_artifact_path: "hammer/transcript/structured.v1.json",
    speaker_map_artifact_path: null,
    visual_placement_artifact_path: null,
    audio_polish_artifact_path: null,
    edit_plan_artifact_path: null,
    edit_plan_signature: null,
    prep_status: "prepared",
    alignment_status: "aligned",
    current_pass: "transcript_cleanup",
    pass_order_version: 2,
    pass_status: {},
    macro_recipe_ref: null,
    last_macro_run_ref: null,
    last_opened_at: "2026-03-13T12:00:00.000Z",
    updated_at: "2026-03-13T12:00:05.000Z",
    updated_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  };
  const supabase = {
    schema() {
      return {
        from(table) {
          if (table !== "hammer_workpiece_state") {
            throw new Error(`Unexpected table ${table}`);
          }
          return {
            select() {
              return this;
            },
            eq() {
              return this;
            },
            async maybeSingle() {
              return { data: stateRow, error: null };
            },
          };
        },
      };
    },
  };

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => ({ id: workpieceId, workspace_id: workspaceId });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "editor" });
  service.readWorkpieceJson = async (_workpieceId, path) => {
    if (path !== "hammer/transcript/structured.v1.json") {
      return { found: false };
    }
    return {
      found: true,
      data: {
        schema_version: 1,
        transcript_id: "transcript_01",
        media_id: "media_01",
        media_signature: "media_sig_01",
        prepared_at: "2026-03-13T10:00:00.000Z",
        structure: "speaker_turns",
        source_media_ref: null,
        diarization: {
          label_scheme: "forge-neutral-speakers.v1",
          labels: ["S1"],
          raw_labels: ["host"],
          version: "gpt-4o-transcribe",
          provider: "openai",
          provider_request_id: "req_01",
          model: "gpt-4o-transcribe",
        },
        confidence_flags: [],
        segments: [],
        derived_text_layers: {
          schema_version: 1,
          active_layer_id: "missing_active",
          output_layer_id: "missing_output",
          layers: [
            {
              layer_id: "legacy_macro_run",
              recipe_ref: "macro:podcast_cleanup.v1",
              macro_kind: "filler_cleanup",
              status: "review",
              created_at: "2026-03-13T10:15:00.000Z",
              based_on_transcript_id: "transcript_01",
              summary: {
                changed_segment_count: 1,
                removal_count: 1,
                untouched_segment_count: 0,
              },
              changes: [
                {
                  segment_id: "seg_001",
                  original_text: "Um line one.",
                  cleaned_text: "line one.",
                  removed_fillers: [
                    {
                      value: "Um",
                      start: 0,
                      end: 2,
                    },
                  ],
                },
              ],
            },
          ],
        },
        subtitle_outputs: {
          schema_version: 1,
          last_generated_format: "srt",
          srt: {
            format: "srt",
            generated_at: "2026-03-13T10:14:00.000Z",
            source_transcript_id: "transcript_01",
            source_layer_id: null,
            source_kind: "raw",
            source_recipe_ref: null,
            approximate_timing: false,
            entry_count: 1,
            content: "subtitle body",
          },
          vtt: "not-an-artifact",
        },
      },
      file_row: { updated_at: "2026-03-13T12:00:02.000Z" },
    };
  };

  const result = await service.readHammerWorkpieceState(workspaceId, workpieceId, { userAccessToken: "hammer_user_token" });

  assert.equal(result.structured_transcript.data?.derived_text_layers?.active_layer_id, null);
  assert.equal(result.structured_transcript.data?.derived_text_layers?.output_layer_id, null);
  assert.deepEqual(result.structured_transcript.data?.derived_text_layers?.layers[0]?.changes[0]?.operations, [
    {
      kind: "filler_removed",
      value: "Um",
      start: 0,
      end: 2,
    },
  ]);
  assert.equal(result.structured_transcript.data?.subtitle_outputs?.vtt, null);
});

test("TongsCommitService.saveHammerWorkpieceState normalizes malformed structured_transcript before commit", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const committed = [];
  const upserts = [];
  const existingState = {
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    active_session_id: null,
    editor_session_path: null,
    transcript_artifact_path: null,
    speaker_map_artifact_path: null,
    visual_placement_artifact_path: null,
    audio_polish_artifact_path: null,
    edit_plan_artifact_path: null,
    edit_plan_signature: null,
    prep_status: "idle",
    alignment_status: "not_started",
    current_pass: "transcript_cleanup",
    pass_order_version: 2,
    pass_status: {},
    macro_recipe_ref: null,
    last_macro_run_ref: null,
    last_opened_at: "2026-03-13T12:00:00.000Z",
    updated_at: "2026-03-13T12:00:05.000Z",
    updated_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  };
  const supabase = {
    schema() {
      return {
        from(table) {
          if (table !== "hammer_workpiece_state") {
            throw new Error(`Unexpected table ${table}`);
          }
          return {
            select() {
              return this;
            },
            eq() {
              return this;
            },
            async maybeSingle() {
              return { data: existingState, error: null };
            },
            async upsert(row) {
              upserts.push(row);
              return { error: null };
            },
          };
        },
      };
    },
  };

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => ({ id: workpieceId, workspace_id: workspaceId });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "editor" });
  service.commitFile = async (_workpieceId, input) => {
    committed.push(input);
    return {
      workpiece_id: workpieceId,
      path: input.path,
      storage_key: `workpieces/${workpieceId}/${input.path}`,
      hash: "hash-file",
      bytes: 77,
      content_type: input.content_type || "application/json",
      manifest_hash: "hash-manifest",
      manifest_bytes: 456,
      file_row: {
        updated_at: "2026-03-13T12:00:02.000Z",
      },
    };
  };
  service.readHammerWorkpieceState = async () => ({
    schema_version: 1,
    state: existingState,
    editor_session: { path: null, file_updated_at: null, data: null },
    structured_transcript: { path: "hammer/transcript/structured.v1.json", file_updated_at: "2026-03-13T12:00:02.000Z", data: committed[0]?.json ?? null },
    speaker_map: { path: null, file_updated_at: null, data: null },
    visual_placements: { path: null, file_updated_at: null, data: null },
    audio_polish: { path: null, file_updated_at: null, data: null },
    edit_plan: { path: null, file_updated_at: null, data: null },
    macro_hooks: { recipe_ref: null, last_run_ref: null },
  });

  await service.saveHammerWorkpieceState(workspaceId, workpieceId, {
    written_by: {
      tool: "hammer",
      tool_version: "forge-v1.2.0",
      lane: "forge-managed",
    },
    structured_transcript: {
      data: {
        schema_version: 1,
        transcript_id: "transcript_01",
        media_id: "media_01",
        media_signature: "media_sig_01",
        prepared_at: "2026-03-13T10:00:00.000Z",
        structure: "speaker_turns",
        source_media_ref: null,
        diarization: {
          label_scheme: "forge-neutral-speakers.v1",
          labels: ["S1"],
          raw_labels: ["host"],
          version: "gpt-4o-transcribe",
          provider: "openai",
          provider_request_id: "req_01",
          model: "gpt-4o-transcribe",
        },
        confidence_flags: [],
        segments: [],
        derived_text_layers: {
          schema_version: 1,
          active_layer_id: "missing_active",
          output_layer_id: "missing_output",
          layers: [
            {
              layer_id: "legacy_macro_run",
              recipe_ref: "macro:podcast_cleanup.v1",
              macro_kind: "filler_cleanup",
              status: "review",
              created_at: "2026-03-13T10:15:00.000Z",
              based_on_transcript_id: "transcript_01",
              summary: {
                changed_segment_count: 1,
                removal_count: 1,
                untouched_segment_count: 0,
              },
              changes: [
                {
                  segment_id: "seg_001",
                  original_text: "Um line one.",
                  cleaned_text: "line one.",
                  removed_fillers: [
                    {
                      value: "Um",
                      start: 0,
                      end: 2,
                    },
                  ],
                },
              ],
            },
          ],
        },
        subtitle_outputs: {
          schema_version: 1,
          last_generated_format: "srt",
          srt: {
            format: "srt",
            generated_at: "2026-03-13T10:14:00.000Z",
            source_transcript_id: "transcript_01",
            source_layer_id: null,
            source_kind: "raw",
            source_recipe_ref: null,
            approximate_timing: false,
            entry_count: 1,
            content: "subtitle body",
          },
          vtt: "not-an-artifact",
        },
      },
    },
  }, { userAccessToken: "hammer_user_token" });

  assert.equal(committed.length, 1);
  assert.equal(committed[0]?.path, "hammer/transcript/structured.v1.json");
  assert.equal(committed[0]?.json?.derived_text_layers?.active_layer_id, null);
  assert.equal(committed[0]?.json?.derived_text_layers?.output_layer_id, null);
  assert.deepEqual(committed[0]?.json?.derived_text_layers?.layers[0]?.changes[0]?.operations, [
    {
      kind: "filler_removed",
      value: "Um",
      start: 0,
      end: 2,
    },
  ]);
  assert.equal(committed[0]?.json?.subtitle_outputs?.vtt, null);
  assert.equal(upserts.length, 1);
});

test("TongsCommitService.readHammerWorkpieceState normalizes malformed orchestration state on read", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const stateRow = {
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    active_session_id: "session_hammer_01",
    editor_session_path: null,
    transcript_artifact_path: null,
    speaker_map_artifact_path: null,
    visual_placement_artifact_path: null,
    audio_polish_artifact_path: null,
    edit_plan_artifact_path: null,
    edit_plan_signature: " ",
    prep_status: "drifted",
    alignment_status: "sideways",
    current_pass: "bogus_pass",
    pass_order_version: 0,
    pass_status: {
      retakes: "completed",
      ready: "weird",
      unknown_pass: "in_progress",
    },
    macro_recipe_ref: " ",
    last_macro_run_ref: "macro_run_02",
    last_opened_at: "2026-03-13T12:00:00.000Z",
    updated_at: "2026-03-13T12:00:05.000Z",
    updated_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  };
  const supabase = {
    schema() {
      return {
        from() {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() { return { data: stateRow, error: null }; },
          };
        },
      };
    },
  };

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => ({ id: workpieceId, workspace_id: workspaceId });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "editor" });

  const result = await service.readHammerWorkpieceState(workspaceId, workpieceId, { userAccessToken: "hammer_user_token" });

  assert.equal(result.state?.prep_status, "idle");
  assert.equal(result.state?.alignment_status, "not_started");
  assert.equal(result.state?.current_pass, "transcript_cleanup");
  assert.equal(result.state?.pass_order_version, 3);
  assert.equal(result.state?.pass_status.transcript_cleanup, "in_progress");
  assert.equal(result.state?.pass_status.retakes, "completed");
  assert.equal(result.state?.pass_status.ready, "not_started");
  assert.equal(result.state?.edit_plan_signature, null);
  assert.equal(result.state?.macro_recipe_ref, null);
  assert.equal(result.state?.last_macro_run_ref, "macro_run_02");
  assert.equal(result.macro_hooks.recipe_ref, null);
  assert.equal(result.macro_hooks.last_run_ref, "macro_run_02");
});

test("TongsCommitService.saveHammerWorkpieceState normalizes malformed stored orchestration state before upsert", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const upserts = [];
  const existingState = {
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    active_session_id: "session_hammer_01",
    editor_session_path: null,
    transcript_artifact_path: null,
    speaker_map_artifact_path: null,
    visual_placement_artifact_path: null,
    audio_polish_artifact_path: null,
    edit_plan_artifact_path: null,
    edit_plan_signature: " ",
    prep_status: "drifted",
    alignment_status: "sideways",
    current_pass: "bogus_pass",
    pass_order_version: 0,
    pass_status: {
      retakes: "completed",
      ready: "weird",
      unknown_pass: "in_progress",
    },
    macro_recipe_ref: " ",
    last_macro_run_ref: "macro_run_02",
    last_opened_at: "2026-03-13T12:00:00.000Z",
    updated_at: "2026-03-13T12:00:05.000Z",
    updated_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  };
  const supabase = {
    schema() {
      return {
        from() {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() { return { data: existingState, error: null }; },
            async upsert(row) {
              upserts.push(row);
              return { error: null };
            },
          };
        },
      };
    },
  };

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => ({ id: workpieceId, workspace_id: workspaceId });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "editor" });
  service.readHammerWorkpieceState = async () => ({
    schema_version: 1,
    state: upserts[0] ?? null,
    editor_session: { path: null, file_updated_at: null, data: null },
    structured_transcript: { path: null, file_updated_at: null, data: null },
    speaker_map: { path: null, file_updated_at: null, data: null },
    visual_placements: { path: null, file_updated_at: null, data: null },
    audio_polish: { path: null, file_updated_at: null, data: null },
    edit_plan: { path: null, file_updated_at: null, data: null },
    macro_hooks: {
      recipe_ref: upserts[0]?.macro_recipe_ref ?? null,
      last_run_ref: upserts[0]?.last_macro_run_ref ?? null,
    },
  });

  await service.saveHammerWorkpieceState(workspaceId, workpieceId, {
    written_by: {
      tool: "hammer",
      tool_version: "forge-v1.2.0",
      lane: "editor",
    },
    last_opened_at: "2026-03-13T12:05:00.000Z",
  }, { userAccessToken: "hammer_user_token" });

  assert.equal(upserts.length, 1);
  assert.equal(upserts[0]?.prep_status, "idle");
  assert.equal(upserts[0]?.alignment_status, "not_started");
  assert.equal(upserts[0]?.current_pass, "transcript_cleanup");
  assert.equal(upserts[0]?.pass_order_version, 3);
  assert.equal(upserts[0]?.pass_status.transcript_cleanup, "in_progress");
  assert.equal(upserts[0]?.pass_status.retakes, "completed");
  assert.equal(upserts[0]?.pass_status.ready, "not_started");
  assert.equal(upserts[0]?.edit_plan_signature, null);
  assert.equal(upserts[0]?.macro_recipe_ref, null);
  assert.equal(upserts[0]?.last_macro_run_ref, "macro_run_02");
});

test("TongsCommitService.readHammerWorkpieceState normalizes malformed visual_placements on read", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const stateRow = {
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    active_session_id: "session_hammer_01",
    editor_session_path: null,
    transcript_artifact_path: null,
    speaker_map_artifact_path: null,
    visual_placement_artifact_path: "hammer/prep/visual-placements.v1.json",
    audio_polish_artifact_path: null,
    edit_plan_artifact_path: null,
    edit_plan_signature: null,
    prep_status: "prepared",
    alignment_status: "aligned",
    current_pass: "image_placement",
    pass_order_version: 2,
    pass_status: {},
    macro_recipe_ref: null,
    last_macro_run_ref: null,
    last_opened_at: "2026-03-13T12:00:00.000Z",
    updated_at: "2026-03-13T12:00:05.000Z",
    updated_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  };
  const supabase = {
    schema() {
      return {
        from() {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() { return { data: stateRow, error: null }; },
          };
        },
      };
    },
  };
  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => ({ id: workpieceId, workspace_id: workspaceId });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "editor" });
  service.readWorkpieceJson = async (_workpieceId, path) => ({
    found: path === "hammer/prep/visual-placements.v1.json",
    data: {
      schema_version: 1,
      status: "prepared",
      source_refs: ["transcript:tx_01", "transcript:tx_01", "", null],
      uncertainty_flags: ["match_missing:image-map-01", "", "match_missing:image-map-01"],
      placements: [
        {
          placement_id: "placement_01",
          entry_id: "image-map-01",
          anchor_segment_id: "seg_001",
          matched_segment_ids: ["seg_001", "", "seg_001"],
          anchor_text: "Anchor",
          asset_ref: "asset_01",
          asset_id: "asset_01",
          asset_path: "assets/example.png",
          storage_key: "workpieces/example/assets/example.png",
          label: "explainer",
          visual_mode: "comparison",
          start_sec: 1,
          end_sec: 3,
          timing_source: "weird",
          status: "bad",
          uncertainty_flags: ["timeline_remap_review", "", "timeline_remap_review"],
          overlay_geometry: {
            x: -2,
            y: 3,
            width: 0.01,
            height: 2,
            anchor: "nonsense",
          },
          animation_preset: "bad",
          overlay_opacity: 4,
        },
        {
          placement_id: "placement_02",
          entry_id: "image-map-invalid",
          anchor_segment_id: "seg_002",
          asset_ref: "asset_02",
          start_sec: 5,
          end_sec: 4,
          timing_source: "ordered_fallback",
          status: "uncertain",
          uncertainty_flags: [],
          matched_segment_ids: ["seg_002"],
        },
      ],
    },
    file_row: { updated_at: "2026-03-13T12:00:02.000Z" },
  });

  const result = await service.readHammerWorkpieceState(workspaceId, workpieceId, { userAccessToken: "hammer_user_token" });
  assert.deepEqual(result.visual_placements.data?.source_refs, ["transcript:tx_01"]);
  assert.deepEqual(result.visual_placements.data?.uncertainty_flags, ["match_missing:image-map-01"]);
  assert.equal(result.visual_placements.data?.placements.length, 1);
  assert.deepEqual(result.visual_placements.data?.placements[0]?.overlay_geometry, {
    x: 0,
    y: 1,
    width: 0.05,
    height: 1,
    anchor: "top_left",
  });
  assert.equal(result.visual_placements.data?.placements[0]?.animation_preset, null);
  assert.equal(result.visual_placements.data?.placements[0]?.overlay_opacity, 1);
});

test("TongsCommitService.saveHammerWorkpieceState normalizes malformed visual_placements before commit", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const committed = [];
  const supabase = {
    schema() {
      return {
        from() {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() { return { data: null, error: null }; },
            async upsert() { return { error: null }; },
          };
        },
      };
    },
  };
  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
  service.assertWorkpieceInWorkspace = async () => ({ id: workpieceId, workspace_id: workspaceId });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "editor" });
  service.commitFile = async (_workpieceId, input) => {
    committed.push(input);
    return {
      workpiece_id: workpieceId,
      path: input.path,
      storage_key: `workpieces/${workpieceId}/${input.path}`,
      hash: "hash-file",
      bytes: 77,
      content_type: "application/json",
      manifest_hash: "hash-manifest",
      manifest_bytes: 456,
      file_row: { updated_at: "2026-03-13T12:00:02.000Z" },
    };
  };
  service.readHammerWorkpieceState = async () => ({
    schema_version: 1,
    state: null,
    editor_session: { path: null, file_updated_at: null, data: null },
    structured_transcript: { path: null, file_updated_at: null, data: null },
    speaker_map: { path: null, file_updated_at: null, data: null },
    visual_placements: { path: "hammer/prep/visual-placements.v1.json", file_updated_at: "2026-03-13T12:00:02.000Z", data: committed[0]?.json ?? null },
    audio_polish: { path: null, file_updated_at: null, data: null },
    edit_plan: { path: null, file_updated_at: null, data: null },
    macro_hooks: { recipe_ref: null, last_run_ref: null },
  });

  await service.saveHammerWorkpieceState(workspaceId, workpieceId, {
    written_by: {
      tool: "hammer",
      tool_version: "forge-v1.2.0",
      lane: "forge-managed",
    },
    visual_placements: {
      data: {
        schema_version: 1,
        status: "prepared",
        source_refs: ["transcript:tx_01", "", "transcript:tx_01"],
        uncertainty_flags: ["match_missing:image-map-01", "", "match_missing:image-map-01"],
        placements: [
          {
            placement_id: "placement_01",
            entry_id: "image-map-01",
            anchor_segment_id: "seg_001",
            matched_segment_ids: ["seg_001", "", "seg_001"],
            anchor_text: "Anchor",
            asset_ref: "asset_01",
            asset_id: "asset_01",
            asset_path: "assets/example.png",
            storage_key: "workpieces/example/assets/example.png",
            label: "explainer",
            visual_mode: "comparison",
            start_sec: 1,
            end_sec: 3,
            timing_source: "weird",
            status: "bad",
            uncertainty_flags: ["timeline_remap_review", "", "timeline_remap_review"],
            overlay_geometry: {
              x: -2,
              y: 3,
              width: 0.01,
              height: 2,
              anchor: "nonsense",
            },
            animation_preset: "bad",
            overlay_opacity: 4,
          },
        ],
      },
    },
  }, { userAccessToken: "hammer_user_token" });

  assert.equal(committed.length, 1);
  assert.deepEqual(committed[0]?.json?.source_refs, ["transcript:tx_01"]);
  assert.deepEqual(committed[0]?.json?.uncertainty_flags, ["match_missing:image-map-01"]);
  assert.deepEqual(committed[0]?.json?.placements[0]?.matched_segment_ids, ["seg_001"]);
  assert.equal(committed[0]?.json?.placements[0]?.timing_source, "transcript_match");
  assert.equal(committed[0]?.json?.placements[0]?.status, "placed");
  assert.deepEqual(committed[0]?.json?.placements[0]?.overlay_geometry, {
    x: 0,
    y: 1,
    width: 0.05,
    height: 1,
    anchor: "top_left",
  });
  assert.equal(committed[0]?.json?.placements[0]?.animation_preset, null);
  assert.equal(committed[0]?.json?.placements[0]?.overlay_opacity, 1);
});

test("GET /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/presence returns Hammer presence rows", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/presence",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.data?.presence?.[0]?.session_id, "session_hammer_01");
  assert.equal(calls.listHammerWorkpiecePresence.length, 1);
  assert.equal(calls.listHammerWorkpiecePresence[0]?.options?.userAccessToken, "hammer_user_token");
});

test("PUT /tongs/workspaces/:workspaceId/workpieces/:workpieceId/hammer/presence forwards session-aware presence payload", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/workpieces/22222222-2222-4222-8222-222222222222/hammer/presence",
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer hammer_user_token",
      },
      body: JSON.stringify({
        mode: "editing",
        display_name: "Forge Editor",
        session_id: "session_hammer_02",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.upsertHammerWorkpiecePresence.length, 1);
  assert.equal(calls.upsertHammerWorkpiecePresence[0]?.options?.userAccessToken, "hammer_user_token");
  assert.equal(calls.upsertHammerWorkpiecePresence[0]?.input?.session_id, "session_hammer_02");
  assert.equal(body.data?.presence?.mode, "editing");
});

function createRoleGateSupabase({ userId, workspaceId, workspaceOwnerId, memberRole }) {
  return {
    auth: {
      async getUser(token) {
        if (!token || token === "bad_token") {
          return { data: { user: null }, error: null };
        }
        return { data: { user: { id: userId } }, error: null };
      },
    },
    schema(schemaName) {
      assert.equal(schemaName, "tongs");
      return {
        from(tableName) {
          if (tableName === "episodes") return {
            select() { return this; }, eq() { return this; },
            async maybeSingle() { return { data: { workspace_id: workspaceId }, error: null }; },
          };

          if (tableName === "workspaces") {
            return {
              select() {
                return {
                  eq() {
                    return {
                      async maybeSingle() {
                        return {
                          data: {
                            id: workspaceId,
                            created_by: workspaceOwnerId,
                          },
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
            };
          }

          if (tableName === "workspace_members") {
            return {
              select() {
                return {
                  eq() {
                    return {
                      eq() {
                        return {
                          async maybeSingle() {
                            return {
                              data: memberRole ? { role: memberRole } : null,
                              error: null,
                            };
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          }

          if (tableName === "workpiece_ready_script_meta" || tableName === "current_workpiece_ready_scripts") {
            return {
              async upsert() {
                return { data: null, error: null };
              },
              select() {
                return {
                  eq() {
                    return {
                      eq() {
                        return {
                          async in() {
                            return { data: [], error: null };
                          },
                        };
                      },
                    };
                  },
                };
              },
              delete() {
                return {
                  eq() {
                    return {
                      eq() {
                        return {
                          eq() {
                            return {
                              async select() {
                                return {
                                  data: [
                                    {
                                      workpiece_id: "11111111-1111-4111-8111-111111111111",
                                      script_path: "script/script.md",
                                    },
                                  ],
                                  error: null,
                                };
                              },
                            };
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          }

          if (tableName === "workpiece_files") {
            return {
              select() {
                return {
                  eq() {
                    return {
                      eq() {
                        return {
                          async maybeSingle() {
                            return {
                              data: {
                                workpiece_id: "11111111-1111-4111-8111-111111111111",
                                path: "script/script.md",
                                file_type: "script_markdown",
                                content_type: "text/markdown; charset=utf-8",
                                bytes: 123,
                                hash_algo: "sha256",
                                hash_value: "abc",
                                storage_bucket: "forge-workpieces",
                                storage_key: "workpieces/11111111-1111-4111-8111-111111111111/script/script.md",
                                written_by_tool: "hearth",
                                written_by_tool_version: "0.0.0",
                                written_by_lane: "forge-managed",
                                created_at: "2026-03-02T00:00:00.000Z",
                                updated_at: "2026-03-02T00:00:00.000Z",
                              },
                              error: null,
                            };
                          },
                        };
                      },
                    };
                  },
                };
              },
              delete() {
                return {
                  eq() {
                    return {
                      async eq() {
                        return { data: null, error: null };
                      },
                    };
                  },
                };
              },
            };
          }

          throw new Error(`Unexpected table: ${tableName}`);
        },
      };
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "forge-workpieces");
        return {
          async upload() {
            return { data: {}, error: null };
          },
          async remove() {
            return { data: null, error: { message: "storage remove failed" } };
          },
        };
      },
    },
  };
}

function createReadyQueueSupabase({
  episodes = [],
  files = [],
  assets = [],
  readyMeta = [],
  queueState = [],
  events = [],
  recordedRows = [],
  canonicalRows = [],
} = {}) {
  const state = {
    fileRows: files.map((row) => ({ ...row })),
    readyMetaRows: readyMeta.map((row) => ({ ...row })),
    queueStateRows: queueState.map((row) => ({ ...row })),
    upsertCalls: [],
    deleteCalls: [],
  };

  function compareNullableValues(a, b, ascending = true) {
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    if (a < b) return ascending ? -1 : 1;
    if (a > b) return ascending ? 1 : -1;
    return 0;
  }

  function sortRows(rows, field, ascending = true) {
    return rows.slice().sort((left, right) => compareNullableValues(left[field], right[field], ascending));
  }

  function matchesFilters(row, filters) {
    return Object.entries(filters).every(([key, value]) => (
      value === null ? row[key] == null : row[key] === value
    ));
  }

  return {
    state,
    schema(schemaName) {
      assert.equal(schemaName, "tongs");
      return {
        from(tableName) {
          const paged=(rows)=>{
            const result={
              select(){return result;},
              in(field,values){rows=rows.filter(r=>values.includes(r[field]));return result;},
              eq(field,value){rows=rows.filter(r=>r[field]===value);return result;},
              or(filters){assert.equal(filters,"keep_id.not.is.null,source_kind.eq.hammer_import");rows=rows.filter(r=>r.keep_id||r.source_kind==="hammer_import");return result;},
              order(){return result;},
              range(lo,hi){return Promise.resolve({data:rows.slice(lo,hi+1),error:null});},
            };return result;
          };
          if(tableName==="assets") return paged(assets);
          if(tableName==="current_workpiece_recorded_takes")return paged(recordedRows);
          if (tableName === "episodes") {
            return {
              select() {
                const filters = {};
                const mapEpisodeRows = (rows) => rows.map((row) => ({
                  id: row.id,
                  workspace_id: row.workspace_id,
                  label: row.label ?? null,
                  updated_at: row.updated_at ?? null,
                  created_at: row.created_at ?? null,
                  archived_at: row.archived_at ?? null,
                  archived_by: row.archived_by ?? null,
                  archive_reason: row.archive_reason ?? null,
                }));
                const buildOrderChain = (rows) => ({
                  async range(lo,hi){return {data:mapEpisodeRows(rows.slice(lo,hi+1)),error:null};},
                  order(nextOrderField, nextOptions) {
                    return buildOrderChain(
                      sortRows(rows, nextOrderField, nextOptions?.ascending ?? true),
                    );
                  },
                  async limit(limit) {
                    return {
                      data: mapEpisodeRows(rows.slice(0, limit)),
                      error: null,
                    };
                  },
                });
                return {
                  eq(field, value) {
                    filters[field] = value;
                    return this;
                  },
                  is(field, value) {
                    filters[field] = value;
                    return this;
                  },
                  async single() {
                    const row = episodes.find((candidate) => (
                      matchesFilters(candidate, filters)
                    )) ?? null;
                    if (!row) {
                      return { data: null, error: { code: "PGRST116", message: "No rows" } };
                    }
                    return { data: { ...row }, error: null };
                  },
                  async maybeSingle() {
                    const row = episodes.find((candidate) => (
                      matchesFilters(candidate, filters)
                    )) ?? null;
                    return { data: row ? { ...row } : null, error: null };
                  },
                  async in(innerField, values) {
                    assert.equal(innerField, "id");
                    const idSet = new Set(values);
                    return {
                      data: episodes
                        .filter((row) => matchesFilters(row, filters) && idSet.has(row.id))
                        .map((row) => ({
                          id: row.id, workspace_id:row.workspace_id,
                          canonical_recording_id: canonicalRows.find(
                            (canonical) => canonical.workpiece_id === row.id,
                          )?.id ?? null,
                        })),
                      error: null,
                    };
                  },
                  order(orderField, options) {
                    return buildOrderChain(
                      sortRows(
                        episodes.filter((row) => matchesFilters(row, filters)),
                        orderField,
                        options?.ascending ?? true,
                      ),
                    );
                  },
                };
              },
              update(patch) {
                const filters = {};
                const applyEpisodePatch = () => {
                  const index = episodes.findIndex((candidate) => (
                    matchesFilters(candidate, filters)
                  ));
                  if (index < 0) {
                    return { data: null, error: { code: "PGRST116", message: "No rows" } };
                  }
                  episodes[index] = {
                    ...episodes[index],
                    ...patch,
                    updated_at: "2026-03-11T14:00:00.000Z",
                  };
                  return {
                    data: { ...episodes[index] },
                    error: null,
                  };
                };
                // A conditional update runs once, after every predicate has been applied.
                return {
                  eq(field, value) {
                    filters[field] = value;
                    return this;
                  },
                  is(field, value) {
                    assert.equal(value, null);
                    filters[field] = value;
                    return this;
                  },
                  select() { return this; },
                  async single() { return applyEpisodePatch(); },
                  async maybeSingle() {
                    const result = applyEpisodePatch();
                    return result.data ? result : { data: null, error: null };
                  },
                  then(resolve, reject) {
                    return Promise.resolve(applyEpisodePatch()).then(resolve, reject);
                  },
                };
              },
            };
          }

          if (tableName === "workpiece_files") {
            return {
              select(cols) {
                if(cols?.includes("storage_key"))return paged(state.fileRows);
                let workpieceFilter = null;
                const withWorkpieceFilter = {
                  async in(innerField, innerValues) {
                    assert.equal(innerField, "path");
                    const pathFilter = new Set(innerValues);
                    return {
                      data: state.fileRows.filter(
                        (row) => workpieceFilter.has(row.workpiece_id) && pathFilter.has(row.path),
                      ),
                      error: null,
                    };
                  },
                  like(innerField, pattern) {
                    assert.equal(innerField, "path");
                    const prefix = String(pattern).replace(/%$/, "");
                    return {
                      async limit(limit) {
                        return {
                          data: state.fileRows
                            .filter(
                              (row) => workpieceFilter.has(row.workpiece_id) && row.path.startsWith(prefix),
                            )
                            .slice(0, limit),
                          error: null,
                        };
                      },
                    };
                  },
                };
                return {
                  eq(field, value) {
                    assert.equal(field, "workpiece_id");
                    workpieceFilter = new Set([value]);
                    return withWorkpieceFilter;
                  },
                  in(field, values) {
                    assert.equal(field, "workpiece_id");
                    workpieceFilter = new Set(values);
                    return withWorkpieceFilter;
                  },
                };
              },
              delete() {
                return {
                  eq(field, value) {
                    assert.equal(field, "workpiece_id");
                    const workpieceId = value;
                    return {
                      async in(innerField, values) {
                        assert.equal(innerField, "path");
                        const pathSet = new Set(values);
                        const deletedRows = [];
                        state.fileRows = state.fileRows.filter((row) => {
                          const shouldDelete = row.workpiece_id === workpieceId && pathSet.has(row.path);
                          if (shouldDelete) deletedRows.push({ ...row });
                          return !shouldDelete;
                        });
                        return {
                          data: deletedRows,
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
            };
          }

          if (tableName === "workpiece_ready_script_meta" || tableName === "current_workpiece_ready_scripts") {
            return {
              select() {
                let workspaceFilter = null;
                return {
                  eq(field, value) {
                    assert.equal(field, "workspace_id");
                    workspaceFilter = value;
                    return {
                      async in(innerField, values) {
                        assert.equal(innerField, "workpiece_id");
                        const idSet = new Set(values);
                        return {
                          data: state.readyMetaRows
                            .filter((row) => row.workspace_id === workspaceFilter && idSet.has(row.workpiece_id))
                            .map((row, index) => ({
                              script_revision: 1,
                              script_hash: "a".repeat(64),
                              transition_id: `11111111-1111-4111-8111-${String(index + 1).padStart(12, "0")}`,
                              ...row,
                            })),
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
              delete() {
                let workspaceFilter = null;
                return {
                  eq(field, value) {
                    assert.equal(field, "workspace_id");
                    workspaceFilter = value;
                    return {
                      eq(innerField, innerValue) {
                        assert.equal(innerField, "workpiece_id");
                        const workpieceId = innerValue;
                        return {
                          async select() {
                            const deletedRows = [];
                            state.readyMetaRows = state.readyMetaRows.filter((row) => {
                              const shouldDelete = row.workspace_id === workspaceFilter && row.workpiece_id === workpieceId;
                              if (shouldDelete) {
                                deletedRows.push({
                                  workpiece_id: row.workpiece_id,
                                  script_path: row.script_path,
                                });
                              }
                              return !shouldDelete;
                            });
                            return {
                              data: deletedRows,
                              error: null,
                            };
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          }

          if (tableName === "workspace_ready_queue_state") {
            return {
              select() {
                let workspaceFilter = null;
                return {
                  eq(field, value) {
                    assert.equal(field, "workspace_id");
                    workspaceFilter = value;
                    return {
                      async in(innerField, values) {
                        assert.equal(innerField, "workpiece_id");
                        const idSet = new Set(values);
                        return {
                          data: state.queueStateRows.filter(
                            (row) => row.workspace_id === workspaceFilter && idSet.has(row.workpiece_id),
                          ),
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
              async upsert(rows, options) {
                state.upsertCalls.push({
                  rows: rows.map((row) => ({ ...row })),
                  options: options ?? null,
                });
                for (const row of rows) {
                  const index = state.queueStateRows.findIndex(
                    (existing) => existing.workspace_id === row.workspace_id && existing.workpiece_id === row.workpiece_id,
                  );
                  const nextRow = {
                    updated_at: "2026-03-10T14:45:00.000Z",
                    ...row,
                  };
                  if (index >= 0) {
                    state.queueStateRows[index] = {
                      ...state.queueStateRows[index],
                      ...nextRow,
                    };
                  } else {
                    state.queueStateRows.push(nextRow);
                  }
                }
                return { data: null, error: null };
              },
              delete() {
                let workspaceFilter = null;
                return {
                  eq(field, value) {
                    assert.equal(field, "workspace_id");
                    workspaceFilter = value;
                    return {
                      async in(innerField, values) {
                        assert.equal(innerField, "workpiece_id");
                        const idSet = new Set(values);
                        const deletedRows = [];
                        state.queueStateRows = state.queueStateRows.filter((row) => {
                          const shouldDelete = row.workspace_id === workspaceFilter && idSet.has(row.workpiece_id);
                          if (shouldDelete) deletedRows.push({ ...row });
                          return !shouldDelete;
                        });
                        state.deleteCalls.push({
                          workspace_id: workspaceFilter,
                          workpiece_ids: [...idSet],
                        });
                        return { data: deletedRows, error: null };
                      },
                    };
                  },
                };
              },
            };
          }

          if (tableName === "workpiece_events") {
            return {
              insert(row) {
                const inserted = {
                  id: events.length + 1,
                  created_at: "2026-03-11T14:05:00.000Z",
                  ...row,
                };
                return {
                  select() {
                    return {
                      async single() {
                        events.push({ ...inserted });
                        return {
                          data: { ...inserted },
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
              select(cols) {
                if(cols?.includes("completion:"))return paged(events.map(row=>({...row,completion:row.payload?.completion_id})));
                let workpieceFilter = null;
                let eventNameFilter = null;
                let ordered = events.slice();
                const buildEventFilterChain = () => ({
                  eq(innerField, innerValue) {
                    assert.equal(innerField, "event_name");
                    eventNameFilter = new Set([innerValue]);
                    return buildEventOrderChain();
                  },
                  in(innerField, innerValues) {
                    assert.equal(innerField, "event_name");
                    eventNameFilter = new Set(innerValues);
                    return buildEventOrderChain();
                  },
                });
                const buildEventOrderChain = () => ({
                  order(orderField, options) {
                    ordered = sortRows(
                      events.filter(
                        (row) => workpieceFilter.has(row.workpiece_id) && eventNameFilter.has(row.event_name),
                      ),
                      orderField,
                      options?.ascending ?? true,
                    );
                    return Object.assign(Promise.resolve({ data: ordered, error: null }), {
                      order(nextOrderField, nextOptions) {
                        ordered = sortRows(ordered, nextOrderField, nextOptions?.ascending ?? true);
                        return {
                          async limit(limit) {
                            return {
                              data: ordered.slice(0, limit),
                              error: null,
                            };
                          },
                        };
                      },
                    });
                  },
                });
                return {
                  in(field, values) {
                    assert.equal(field, "workpiece_id");
                    workpieceFilter = new Set(values);
                    return buildEventFilterChain();
                  },
                };
              },
            };
          }

          if (tableName === "canonical_recordings") {
            return {
              select() {
                return {
                  async in(field, values) {
                    assert.equal(field, "id");
                    const idSet = new Set(values);
                    return {
                      data: canonicalRows.filter((row) => idSet.has(row.id)),
                      error: null,
                    };
                  },
                };
              },
            };
          }

          throw new Error(`Unexpected table: ${tableName}`);
        },
      };
    },
    storage: {
      from() {
        return {
          async upload() {
            return { data: {}, error: null };
          },
          async remove() {
            return { data: null, error: null };
          },
        };
      },
    },
  };
}

function createImageMapAssetSupabase({ assets = [], brollPlan = null, referencePackage = null } = {}) {
  const state = {
    assetRows: assets.map((row) => ({ ...row })),
    insertCalls: [],
    updateCalls: [],
  };

  function matchesFilters(row, filters, containsFilters) {
    const basicMatch = Object.entries(filters).every(([key, value]) => row[key] === value);
    if (!basicMatch) return false;
    return containsFilters.every(({ field, value }) => {
      const rowValue = row[field];
      if (!rowValue || typeof rowValue !== "object") return false;
      return Object.entries(value).every(([innerKey, innerValue]) => rowValue[innerKey] === innerValue);
    });
  }

  return {
    state,
    schema(schemaName) {
      assert.equal(schemaName, "tongs");
      return {
        async rpc(name) {
          if (name === "read_reference_clip_visual_package") return { data: referencePackage, error: null };
          if (name === "read_current_broll_plan") return { data: brollPlan, error: null };
          throw new Error(`Unexpected RPC: ${name}`);
        },
        from(tableName) {
          if (tableName === "episodes") return { select(columns) {
            assert.equal(columns,"workspace_id");
            return {eq(field,id){assert.equal(field,"id");return {async maybeSingle(){
              const asset=state.assetRows.find(row=>row.workpiece_id===id);
              assert.ok(asset,"Canonical synthetic asset/workpiece fixture required");
              return {data:{workspace_id:asset.workspace_id},error:null};
            }}}};
          }};
          if (tableName === "workpiece_image_map_sequences") {
            return {
              select() {
                return {
                  eq() { return this; },
                  async maybeSingle() { return { data: null, error: null }; },
                };
              },
            };
          }
          if (tableName === "workpiece_files") {
            return {
              select() {
                return {
                  eq() { return this; },
                  like() { return this; },
                  order() { return this; },
                  async limit() { return { data: [], error: null }; },
                };
              },
            };
          }
          if (tableName !== "assets") {
            throw new Error(`Unexpected table: ${tableName}`);
          }

          return {
            select() {
              const filters = {};
              const containsFilters = [];
              return {
                eq(field, value) {
                  filters[field] = value;
                  return this;
                },
                contains(field, value) {
                  containsFilters.push({ field, value });
                  return this;
                },
                async maybeSingle() {
                  const rows = state.assetRows.filter((row) => matchesFilters(row, filters, containsFilters));
                  return { data: rows[0] ? { ...rows[0] } : null, error: null };
                },
                order(field, options) {
                  const rows = state.assetRows
                    .filter((row) => matchesFilters(row, filters, containsFilters))
                    .sort((left, right) => {
                      const leftValue = left[field] ?? null;
                      const rightValue = right[field] ?? null;
                      if (leftValue === rightValue) return 0;
                      if (leftValue == null) return 1;
                      if (rightValue == null) return -1;
                      return options?.ascending === false
                        ? String(rightValue).localeCompare(String(leftValue))
                        : String(leftValue).localeCompare(String(rightValue));
                    });
                  return {
                    data: rows.map((row) => ({ ...row })),
                    error: null,
                    async limit(limit) {
                      return {
                        data: rows.slice(0, limit).map((row) => ({ ...row })),
                        error: null,
                      };
                    },
                  };
                },
              };
            },
            insert(row) {
              const inserted = {
                created_at: row.created_at ?? "2026-03-10T16:05:00.000Z",
                updated_at: row.updated_at ?? "2026-03-10T16:05:00.000Z",
                ...row,
              };
              return {
                select() {
                  return {
                    async single() {
                      state.insertCalls.push({ ...inserted });
                      state.assetRows.push({ ...inserted });
                      return {
                        data: { ...inserted },
                        error: null,
                      };
                    },
                  };
                },
              };
            },
            update(patch) {
              return {
                async eq(field, value) {
                  state.updateCalls.push({ patch: { ...patch }, [field]: value });
                  state.assetRows = state.assetRows.map((row) => (
                    row[field] === value
                      ? {
                        ...row,
                        ...patch,
                        updated_at: "2026-03-10T16:05:00.000Z",
                      }
                      : row
                  ));
                  return { data: null, error: null };
                },
                async in(field, values) {
                  state.updateCalls.push({ patch: { ...patch }, [field]: [...values] });
                  state.assetRows = state.assetRows.map((row) => (
                    values.includes(row[field])
                      ? {
                        ...row,
                        ...patch,
                        updated_at: "2026-03-10T16:05:00.000Z",
                      }
                      : row
                  ));
                  return { data: null, error: null };
                },
              };
            },
          };
        },
      };
    },
  };
}

function installPaidImageRpcMock(supabase) {
  const calls = [];
  const originalSchema = supabase.schema.bind(supabase);
  supabase.schema = (schemaName) => {
    const client = originalSchema(schemaName);
    const originalRpc = typeof client.rpc === "function" ? client.rpc.bind(client) : null;
    const originalFrom = typeof client.from === "function" ? client.from.bind(client) : null;
    return {
      ...client,
      async rpc(name, args) {
        calls.push({ name, args });
        if (name === "create_paid_media_authorization_quote") {
          return { data: { quote: { id: args.p_quote_id, authorized_customer_ceiling: 44_460 } }, error: null };
        }
        if (name === "approve_and_reserve_paid_media_operation") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: "reserved" } }, error: null };
        }
        if (name === "begin_paid_media_provider_attempt") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: "submitting" }, attempt: { id: args.p_attempt_id, state: "submitting" } }, error: null };
        }
        if (name === "record_paid_media_provider_result") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: "provider_completed" }, attempt: { id: args.p_attempt_id, state: "completed" } }, error: null };
        }
        if (name === "record_paid_media_provider_reconciliation") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: "provider_completed", reconciliation_required: true }, attempt: { id: args.p_attempt_id, state: "evidence_recorded" } }, error: null };
        }
        if (name === "mark_paid_media_delivery") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: "delivered" } }, error: null };
        }
        if (name === "settle_paid_media_operation") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: "settled" }, receipt: { settled_customer_charge: 1_000 } }, error: null };
        }
        if (name === "record_paid_media_terminal_failure") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: args.p_failure_kind === "delivery_failure" ? "delivery_failed" : "provider_failed" } }, error: null };
        }
        if (name === "record_paid_media_definitive_rejection" || name === "mark_paid_media_submission_unknown") {
          return { data: { operation: { id: args.p_paid_media_operation_id, state: name === "mark_paid_media_submission_unknown" ? "submission_unknown" : "provider_failed" } }, error: null };
        }
        if (originalRpc) return originalRpc(name, args);
        throw new Error(`Unexpected RPC: ${name}`);
      },
      from(tableName) {
        if (tableName === "paid_media_operations") {
          return { select() { return { eq() { return { async maybeSingle() { return { data: null, error: null }; } }; } }; } };
        }
        if (originalFrom) return originalFrom(tableName);
        throw new Error(`Unexpected table: ${tableName}`);
      },
    };
  };
  return calls;
}

function paidImageExecutionArgs(overrides = {}) {
  return {
    userId: "33333333-3333-4333-8333-333333333333",
    workspaceId: "11111111-1111-4111-8111-111111111111",
    workpieceId: "22222222-2222-4222-8222-222222222222",
    operationId: "test:paid-image:unit",
    tool: "hearth_episode_images",
    originatingEntityId: "moment-1",
    promptRevisionId: null,
    promptContentHash: "a".repeat(64),
    prompt: "A concrete documentary frame",
    size: "1536x1024",
    quality: "high",
    creatorApproved: true,
    ...overrides,
  };
}

test("paid image quote-only preflight never reaches the provider", async () => {
  let providerCalls = 0;
  const supabase = { schema() { return { from() { throw new Error("Unexpected table"); } }; } };
  const calls = installPaidImageRpcMock(supabase);
  const service = new TongsCommitService(supabase, "forge-workpieces", { async generateImage() { providerCalls += 1; throw new Error("must not run"); } });
  await assert.rejects(() => service.executePaidImageGeneration(paidImageExecutionArgs({ creatorApproved: false })), (error) => error?.code === "paid_image_authorization_required");
  assert.equal(providerCalls, 0);
  assert.deepEqual(calls.map((call) => call.name), ["create_paid_media_authorization_quote"]);
});

test("ambiguous paid image submission is recorded once and never converted into a safe rejection", async () => {
  let providerCalls = 0;
  const supabase = { schema() { return { from() { throw new Error("Unexpected table"); } }; } };
  const calls = installPaidImageRpcMock(supabase);
  const service = new TongsCommitService(supabase, "forge-workpieces", { async generateImage() {
    providerCalls += 1;
    throw new ImageProviderRequestError("response lost", { delivery: "ambiguous_transport", evidence: { transmitted: true } });
  } });
  await assert.rejects(() => service.executePaidImageGeneration(paidImageExecutionArgs()), (error) => {
    assert.equal(error?.status, 409);
    assert.equal(error?.code, "paid_image_submission_unknown");
    assert.match(error?.message ?? "", /do not generate again yet/i);
    return true;
  });
  assert.equal(providerCalls, 1);
  assert.equal(calls.filter((call) => call.name === "begin_paid_media_provider_attempt").length, 1);
  assert.equal(calls.filter((call) => call.name === "mark_paid_media_submission_unknown").length, 1);
  assert.equal(calls.filter((call) => call.name === "record_paid_media_definitive_rejection").length, 0);
});

test("successful image bytes with missing usage are persisted for reconciliation without settlement", async () => {
  const supabase = { schema() { return { from() { throw new Error("Unexpected table"); } }; } };
  const calls = installPaidImageRpcMock(supabase);
  const service = new TongsCommitService(supabase, "forge-workpieces", { async generateImage() {
    return { bytesBase64: "AQID", mimeType: "image/png", provider: "openai", providerRequestId: "req-missing-usage",
      providerResponseId: "resp-missing-usage", revisedPrompt: null, tokensUsed: null, usage: null,
      responseEvidence: { id: "resp-missing-usage", data: [{ b64_json: "AQID" }], usage: null } };
  } });
  const context = await service.executePaidImageGeneration(paidImageExecutionArgs());
  assert.equal(context.settlementBlocked, true);
  assert.equal(calls.filter((call) => call.name === "record_paid_media_provider_reconciliation").length, 1);
  assert.equal(calls.filter((call) => call.name === "record_paid_media_provider_result").length, 0);
});

function installCurrentImageMapAuthority(service, workspaceId, workpieceId) {
  let committedEntries = null;
  const promptRevision = {
    id: "77777777-7777-4777-8777-777777777777",
    revision: 1,
    content_hash: "d".repeat(64),
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    image_moment_id: "image-map-01",
    image_map_revision_id: "88888888-8888-4888-8888-888888888888",
    image_map_revision: 1,
    script_approval_id: "99999999-9999-4999-8999-999999999999",
    script_approval_revision: 1,
    final_prompt: "Canonical creator-visible image prompt with exact historical context.",
  };
  service.readCanonicalImageMapProjection = async () => {
    const state = await service.readWorkpieceImageMapState(workpieceId, workspaceId);
    return {
      entries: (committedEntries ?? state.episodePackage.image_map.entries).map((entry) => ({ ...entry, canonical_anchor_assessment: { state: "current", reason: null, exact_anchor: entry.script_anchor, evidence: { match_count: 1 } } })),
      authority: { source: "canonical", revisionId: "88888888-8888-4888-8888-888888888888", revision: 1, scriptApprovalId: "99999999-9999-4999-8999-999999999999", scriptApprovalRevision: 1, scriptContentHash: "a".repeat(64), anchorContractVersion: "forge.image-map-anchor.v1", provenanceState: "current", semanticStateHash: "b".repeat(64), immutableRevisionHash: "c".repeat(64) },
    };
  };
  service.commitCanonicalImageMap = async ({ entries }) => {
    committedEntries = entries;
    return { disposition: "committed" };
  };
  service.readCurrentImageMapPrompt = async () => {
    const state = await service.readWorkpieceImageMapState(workpieceId, workspaceId);
    const entries = committedEntries ?? state.episodePackage.image_map.entries;
    const index = entries.findIndex((entry) => entry.id === promptRevision.image_moment_id);
    assert.notEqual(index, -1, "Current image moment is required for prompt authority");
    const entry = entries[index];
    const sourceContext = buildImageMapPromptSourceContext(entries, index, entry.description, null);
    return {
      prompt_revision: {
        ...promptRevision,
        interpretation_request_json: {
          image_moment_id: entry.id,
          script_approval_id: promptRevision.script_approval_id,
          script_approval_revision: promptRevision.script_approval_revision,
          source_context: {
            before: sourceContext.before,
            focus: sourceContext.focus,
            after: sourceContext.after,
          },
          creator_direction: entry.description,
          visual_style: entry.style_preset ?? null,
        },
      },
    };
  };
  return promptRevision;
}

test("image prompt authority ignores candidate selection history but not prompt inputs", () => {
  const original = {
    id: "moment-1",
    anchor: "Growers moved south.",
    description: "Florida orange growers relocating farther south in Florida.",
    status: "candidates_generated",
    candidate_assets: [{ asset_id: "asset-a" }],
    selected_asset_id: null,
  };
  const selected = {
    ...original,
    status: "selected",
    candidate_assets: [{ asset_id: "asset-a" }, { asset_id: "asset-b" }],
    selected_asset_id: "asset-b",
  };
  assert.deepEqual(imageMapPromptAuthorityBasis(selected), imageMapPromptAuthorityBasis(original));
  assert.deepEqual(
    buildImageMapPromptSourceContext([selected], 0, original.description),
    {
      before: null,
      focus: original.description,
      after: null,
      image_direction: original.description,
      editorial_purpose: null,
      placement_hint: null,
    },
  );
  assert.notDeepEqual(
    imageMapPromptAuthorityBasis({ ...selected, description: "A materially different image direction." }),
    imageMapPromptAuthorityBasis(original),
  );
});

function createManifestFixture(workpieceId, workspaceId) {
  const now = "2026-03-02T00:00:00.000Z";
  return {
    schema: "forge.manifest.v1",
    workpiece_id: workpieceId,
    workspace_id: workspaceId,
    created_at: now,
    updated_at: now,
    status: "draft",
    pointers: {
      script_primary: "script/script.md",
      script_format: null,
      script_sources: null,
      assets_registry: null,
      session_current: null,
      edit_current: null,
      export_current: null,
      publish_intent: null,
    },
    hashing: {
      algo: "sha256",
      text_newlines: "LF",
      json: {
        sorted_keys: true,
        minified: true,
        preserve_array_order: true,
      },
    },
    origin: {
      created_by: {
        user_id: null,
        display_name: null,
      },
      tool: {
        name: "tongs",
        version: "0.1.0",
      },
    },
    files: {
      "script/script.md": {
        type: "script_markdown",
        content_type: "text/markdown; charset=utf-8",
        bytes: 123,
        hash: {
          algo: "sha256",
          value: "abc",
        },
        written_by: {
          tool: "hearth",
          tool_version: "0.0.0",
          lane: "forge-managed",
        },
        updated_at: now,
      },
    },
  };
}

test("token guard rejects missing bearer token", async () => {
  const { service } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "secret-token");

  const request = new Request("http://localhost/tongs/cradles", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspace_id: "11111111-1111-4111-8111-111111111111" }),
  });

  const response = await handler(request);
  assert.equal(response.status, 401);
});

test("POST /tongs/cradles dispatches createCradle", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/cradles", {
    method: "POST",
    headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
    body: JSON.stringify({ workspace_id: "11111111-1111-4111-8111-111111111111" }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(calls.createCradle.length, 1);
  assert.equal(calls.createCradle[0].workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(body.ok, true);
});

test("GET /tongs/hearth/attachments dispatches listHearthAttachments", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/hearth/attachments?workspace_id=11111111-1111-4111-8111-111111111111&episode_id=22222222-2222-4222-8222-222222222222",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listHearthAttachments.length, 1);
  assert.equal(calls.listHearthAttachments[0].input.workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listHearthAttachments[0].input.episode_id, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.listHearthAttachments[0].options.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.attachments), true);
});

test("POST /tongs/hearth/attachments dispatches createHearthAttachment", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const formData = new FormData();
  formData.set("workspace_id", "11111111-1111-4111-8111-111111111111");
  formData.set("episode_id", "22222222-2222-4222-8222-222222222222");
  formData.set("original_filename", "notes.txt");
  formData.set("mime_type", "text/plain");
  formData.set("file", new Blob(["hello world"], { type: "text/plain" }), "notes.txt");

  const request = new Request("http://localhost/tongs/hearth/attachments", {
    method: "POST",
    headers: {
      "x-forge-user-authorization": "Bearer user_token_abc",
    },
    body: formData,
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(calls.createHearthAttachment.length, 1);
  assert.equal(calls.createHearthAttachment[0].input.workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.createHearthAttachment[0].input.episode_id, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.createHearthAttachment[0].input.filename, "notes.txt");
  assert.equal(calls.createHearthAttachment[0].input.mime_type, "text/plain");
  assert.equal(calls.createHearthAttachment[0].options.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.attachment?.filename, "notes.txt");
});

test("POST /tongs/hearth/attachments returns 415 for unsupported MIME type", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const formData = new FormData();
  formData.set("workspace_id", "11111111-1111-4111-8111-111111111111");
  formData.set("episode_id", "22222222-2222-4222-8222-222222222222");
  formData.set("original_filename", "malware.js");
  formData.set("mime_type", "application/javascript");
  formData.set("file", new Blob(["alert(1)"], { type: "application/javascript" }), "malware.js");

  const request = new Request("http://localhost/tongs/hearth/attachments", {
    method: "POST",
    headers: {
      "x-forge-user-authorization": "Bearer user_token_abc",
    },
    body: formData,
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 415);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "unsupported_attachment_type");
  assert.equal(calls.createHearthAttachment.length, 0, "service should not be called for unsupported type");
});

test("POST /tongs/hearth/attachments returns 413 when file exceeds size limit", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  // Create a blob that reports a size > 10MB via the File API
  const oversizedBlob = new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: "text/plain" });
  const formData = new FormData();
  formData.set("workspace_id", "11111111-1111-4111-8111-111111111111");
  formData.set("episode_id", "22222222-2222-4222-8222-222222222222");
  formData.set("original_filename", "big.txt");
  formData.set("mime_type", "text/plain");
  formData.set("file", oversizedBlob, "big.txt");

  const request = new Request("http://localhost/tongs/hearth/attachments", {
    method: "POST",
    headers: {
      "x-forge-user-authorization": "Bearer user_token_abc",
    },
    body: formData,
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 413);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "attachment_too_large");
  assert.equal(calls.createHearthAttachment.length, 0, "service should not be called for oversized file");
});

// ─── PDF V1.5 Fallback Chain – Acceptance Criteria Tests ────────────────────

// AC1: Parser A extracts text from uncompressed PDFs with literal Tj strings.
test("AC1: extractPdfTextParserA extracts text from uncompressed PDF with literal Tj strings", async () => {
  const pdfContent = [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog >> endobj",
    "BT",
    "(Section 14: Appropriations) Tj",
    "(The Committee shall allocate funding.) Tj",
    "ET",
  ].join("\n");
  const bytes = new TextEncoder().encode(pdfContent);
  const text = await extractPdfTextParserA(bytes);
  assert.ok(text.includes("Section 14"), "should extract first literal Tj string");
  assert.ok(text.includes("Committee shall allocate"), "should extract second literal Tj string");
});

// AC2: Parser A returns empty for FlateDecode PDFs (doesn't crash, just yields nothing).
test("AC2: extractPdfTextParserA returns empty string when PDF uses FlateDecode", async () => {
  const pdfContent = "%PDF-1.6\n/Filter /FlateDecode\nstream\nskip-compressed\nendstream";
  const bytes = new TextEncoder().encode(pdfContent);
  const text = await extractPdfTextParserA(bytes);
  assert.equal(text, "", "parser A should return empty for FlateDecode PDF");
});

// AC3: Parser B decompresses FlateDecode streams and extracts text.
test("AC3: extractPdfTextParserB extracts text from FlateDecode-compressed content stream", async () => {
  // Build a minimal PDF with a real FlateDecode content stream.
  const contentStream = "BT (Annual Budget Report 2025) Tj (Total: $4.2 billion) Tj ET";
  const compressedStream = deflateSync(Buffer.from(contentStream, "latin1"));

  // Build the stream dictionary and body manually.
  const dictLine = "<< /Filter /FlateDecode /Length " + compressedStream.length + " >>";
  const enc = new TextEncoder();
  const parts = [
    enc.encode("%PDF-1.5\n1 0 obj\n"),
    enc.encode(dictLine + "\nstream\n"),
    compressedStream,
    enc.encode("\nendstream\nendobj"),
  ];
  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const fileBytes = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of parts) {
    fileBytes.set(part, offset);
    offset += part.length;
  }

  const text = await extractPdfTextParserB(fileBytes);
  assert.ok(text.includes("Annual Budget Report"), "should extract text from decompressed stream");
  assert.ok(text.includes("4.2 billion"), "should extract second text token");
});

// AC4: Both parsers fail → fallback chain throws pdf_needs_text_extraction.
test("AC4: extractPdfTextFallbackChain throws pdf_needs_text_extraction when both parsers yield no text", async () => {
  // A PDF that claims to be FlateDecode but has corrupted/unrecoverable content.
  const fakePdf = "%PDF-1.5\n<< /Filter /FlateDecode >>\nstream\n\xDE\xAD\xBE\xEF\nendstream";
  const bytes = new TextEncoder().encode(fakePdf);
  let threw = false;
  let code = null;
  try {
    await extractPdfTextFallbackChain(bytes);
  } catch (err) {
    threw = true;
    code = err?.code ?? null;
  }
  assert.ok(threw, "should throw when no text can be extracted");
  assert.equal(code, "pdf_needs_text_extraction", "error code should be pdf_needs_text_extraction");
});

// AC5: PATCH /tongs/hearth/attachments/:id/extracted-text calls updateHearthAttachmentExtractedText
//      and returns 200 with parse_status "attached".
test("AC5: PATCH /tongs/hearth/attachments/:id/extracted-text dispatches updateHearthAttachmentExtractedText", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/hearth/attachments/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/extracted-text",
    {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        workspace_id: "11111111-1111-4111-8111-111111111111",
        extracted_text: "Section 1. All appropriations shall be subject to annual review by the Committee.",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.data?.attachment?.parse_status, "attached");
  assert.equal(body.data?.attachment?.text_source, "manual");
  assert.equal(calls.updateHearthAttachmentExtractedText.length, 1);
  assert.equal(calls.updateHearthAttachmentExtractedText[0].input.attachment_id, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(calls.updateHearthAttachmentExtractedText[0].input.workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.ok(
    calls.updateHearthAttachmentExtractedText[0].input.extracted_text.includes("appropriations"),
    "should pass through the extracted_text",
  );
  assert.equal(calls.updateHearthAttachmentExtractedText[0].options.userAccessToken, "user_token_abc");
});

test("POST /tongs/workpieces/:id/commit-file dispatches commitFile", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/commit-file", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forge-user-authorization": "Bearer user_token_abc",
    },
    body: JSON.stringify({
      path: "script/script.md",
      content_type: "text/markdown; charset=utf-8",
      text: "Hello world",
      expected_previous_updated_at: "2026-03-01T00:00:00.000Z",
      written_by: {
        tool: "anvil",
        tool_version: "1.8.5",
        lane: "forge-managed",
      },
    }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.commitFile.length, 1);
  assert.equal(calls.commitFile[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.commitFile[0].input.path, "script/script.md");
  assert.equal(calls.commitFile[0].input.user_access_token, "user_token_abc");
  assert.equal(calls.commitFile[0].input.expected_previous_updated_at, "2026-03-01T00:00:00.000Z");
  assert.equal(body.ok, true);
});

test("POST /tongs/workpieces/:id/ready-transition forwards explicit approval authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "test-token");
  const response = await handler(new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/ready-transition",
    {
      method: "POST",
      headers: {
        authorization: "Bearer test-token",
        "x-forge-user-authorization": "Bearer user-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        script_approval_id: "77777777-7777-4777-8777-777777777777",
        idempotency_key: "hearth-approved-ready-v4:workpiece:approval",
        publish_evidence: {
          transition: "hearth.approved-script.ready.v4",
          script_approval_id: "77777777-7777-4777-8777-777777777777",
          script_approval_revision: 7,
          script_approval_hash: "a".repeat(64),
        },
      }),
    },
  ));
  assert.equal(response.status, 200);
  assert.equal(calls.transitionHearthScriptReady.length, 1);
  assert.equal(calls.transitionHearthScriptReady[0].input.script_approval_id, "77777777-7777-4777-8777-777777777777");
  assert.equal("preflight_report_id" in calls.transitionHearthScriptReady[0].input, false);
  assert.equal(calls.transitionHearthScriptReady[0].input.user_access_token, "user-token");
});

test("POST /tongs/workpieces/:id/recording-readiness reconciles an existing approval through user authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "test-token");
  const response = await handler(new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/recording-readiness",
    {
      method: "POST",
      headers: {
        authorization: "Bearer test-token",
        "x-forge-user-authorization": "Bearer user-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }),
    },
  ));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data.outcome, "duplicate");
  assert.deepEqual(calls.reconcileHearthApprovedScriptReady, [{
    workpieceId: "11111111-1111-4111-8111-111111111111",
    workspaceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    options: { userAccessToken: "user-token" },
  }]);
});

test("script approval rejects an invalid API token as 401 before creator authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "expected-api-token");
  const response = await handler(new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/script-approval",
    {
      method: "POST",
      headers: {
        authorization: "Bearer rejected-api-token",
        "x-forge-user-authorization": "Bearer user-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    },
  ));
  const body = await response.json();
  assert.equal(response.status, 401);
  assert.equal(body.error?.code, "unauthorized");
  assert.equal(calls.commitCanonicalScriptApproval.length, 0);
  assert.equal(calls.commitFile.length, 0);
  assert.equal(calls.transitionHearthScriptReady.length, 0);
});

test("script approval forwards exact creator authority to the v4-backed service", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "expected-api-token");
  const hash = "a".repeat(64);
  const response = await handler(new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/script-approval",
    {
      method: "POST",
      headers: {
        authorization: "Bearer expected-api-token",
        "x-forge-user-authorization": "Bearer user-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        expected_current_revision: 0,
        expected_source_file_revision: 3,
        expected_source_content_hash: hash,
        creator_version_label: "v1",
        operation_id: "forge:script-approval:hearth-v4:fixture-operation",
      }),
    },
  ));
  assert.equal(response.status, 200);
  assert.equal(calls.commitCanonicalScriptApproval.length, 1);
  assert.deepEqual(calls.commitCanonicalScriptApproval[0], {
    workpieceId: "11111111-1111-4111-8111-111111111111",
    input: {
      workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      expected_current_revision: 0,
      expected_source_file_revision: 3,
      expected_source_content_hash: hash,
      creator_version_label: "v1",
      operation_id: "forge:script-approval:hearth-v4:fixture-operation",
    },
    options: { userAccessToken: "user-token" },
  });
  assert.equal(calls.commitFile.length, 0);
  assert.equal(calls.transitionHearthScriptReady.length, 0);
});

test("Hearth research and preflight routes preserve workpiece scope and authenticated user authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "test-token");
  const base = "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111";
  const headers = {
    authorization: "Bearer test-token",
    "x-forge-user-authorization": "Bearer user-token",
    "content-type": "application/json",
  };
  const research = await handler(new Request(`${base}/hearth-research`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      expected_revision: 0,
      expected_revision_id: null,
      artifact_json: { schema: "forge.hearth.research-artifact.v1", result: { artifact: { status: "partial" } } },
      contract_version: "forge.hearth.research-artifact.v1",
      operation_id: "forge:hearth-research:commit:11111111-1111-4111-8111-111111111111:payload1234",
    }),
  }));
  assert.equal(research.status, 200);
  assert.equal(calls.commitCanonicalHearthResearchArtifact.length, 1);
  assert.equal(calls.commitCanonicalHearthResearchArtifact[0].input.workspace_id, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(calls.commitCanonicalHearthResearchArtifact[0].options.userAccessToken, "user-token");

  const preflight = await handler(new Request(`${base}/hearth-preflight`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      expected_revision: 0,
      expected_revision_id: null,
      expected_source_file_revision: 4,
      expected_script_hash: "a".repeat(64),
      research_artifact_id: null,
      research_artifact_hash: null,
      checker_contract_version: "forge.hearth.editorial-preflight.deterministic.v1",
      report_json: { schema: "forge.hearth.editorial-preflight.v1", usedPaidAi: false, findings: [] },
      operation_id: "forge:hearth-preflight:review:11111111-1111-4111-8111-111111111111:revision4",
    }),
  }));
  assert.equal(preflight.status, 200);
  assert.equal(calls.commitHearthEditorialPreflight.length, 1);
  assert.equal(calls.commitHearthEditorialPreflight[0].input.expected_source_file_revision, 4);
  assert.equal(calls.commitHearthEditorialPreflight[0].options.userAccessToken, "user-token");

  const finding = await handler(new Request(`${base}/hearth-preflight/finding`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      report_id: "44444444-4444-4444-8444-444444444444",
      finding_key: "finding-1",
      action: "acknowledge",
      note: "Creator accepts this uncertainty.",
      operation_id: "forge:hearth-preflight-finding:44444444-4444-4444-8444-444444444444:finding-1:acknowledge",
    }),
  }));
  assert.equal(finding.status, 200);
  assert.equal(calls.acknowledgeHearthPreflightFinding.length, 1);
  assert.equal(calls.acknowledgeHearthPreflightFinding[0].input.action, "acknowledge");

  const review = await handler(new Request(`${base}/hearth-preflight/review`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      report_id: "44444444-4444-4444-8444-444444444444",
      operation_id: "forge:hearth-preflight-review:11111111-1111-4111-8111-111111111111:44444444-4444-4444-8444-444444444444",
    }),
  }));
  assert.equal(review.status, 200);
  assert.equal(calls.reviewHearthEditorialPreflight.length, 1);
  assert.equal(calls.reviewHearthEditorialPreflight[0].options.userAccessToken, "user-token");
});

test("GET /tongs/workpieces/:id/production-script returns Ready approval content", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "test-token");
  const response = await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/production-script", {
    headers: { authorization: "Bearer test-token", "x-forge-user-authorization": "Bearer user-token" },
  }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(calls.getReadyProductionScript.length, 1);
  assert.equal(calls.getReadyProductionScript[0].options.userAccessToken, "user-token");
  assert.equal(body.data.script_approval_id, "77777777-7777-4777-8777-777777777777");
  assert.equal(body.data.script_text, "Approved words");
});

test("POST recording-completion-v2 forwards media verification and does not require ASR evidence", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/recording-completion-v2", {
    method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user-token" },
    body: JSON.stringify({ workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", capture_session_id: "22222222-2222-4222-8222-222222222222",
      script_path: "script/script.md", expected_script_revision: 2, expected_script_hash: "a".repeat(64), media_path: "recordings/take.webm",
      expected_media_revision: 1, expected_media_hash: "b".repeat(64), expected_media_bytes: 4096, expected_media_content_type: "video/webm",
      idempotency_key: "anvil-complete:test:1", completion_evidence: { schema: "anvil.recording-completion.v2", capture_session_id: "22222222-2222-4222-8222-222222222222", artifact_validation: { ok: true, sha256: "b".repeat(64) } } }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.transitionAnvilTakeCompletedV2.length, 1);
  assert.equal(calls.transitionAnvilTakeCompletedV2[0].input.expected_media_bytes, 4096);
  assert.equal(calls.transitionAnvilTakeCompletedV2[0].input.user_access_token, "user-token");
});

test("POST capture authority freezes explicit episode identity before recording", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/recording-capture-authority", {
    method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user-token" },
    body: JSON.stringify({ workspace_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", capture_session_id: "22222222-2222-4222-8222-222222222222", operation_key: "anvil-capture:22222222-2222-4222-8222-222222222222" }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.establishAnvilCaptureAuthority.length, 1);
  assert.equal(calls.establishAnvilCaptureAuthority[0].input.user_access_token, "user-token");
});

test("POST recording-completion-v3 forwards capture authority without browser script identity", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/recording-completion-v3", {
    method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user-token" },
    body: JSON.stringify({ capture_authority_id: "77777777-7777-4777-8777-777777777777", media_path: "recordings/take.webm", expected_media_revision: 1,
      expected_media_hash: "b".repeat(64), expected_media_bytes: 4096, expected_media_content_type: "video/webm", idempotency_key: "anvil-complete:test:1",
      completion_evidence: { schema: "anvil.recording-completion.v3", capture_authority_id: "77777777-7777-4777-8777-777777777777" } }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.transitionAnvilTakeCompletedV3[0].input.capture_authority_id, "77777777-7777-4777-8777-777777777777");
  assert.equal(calls.transitionAnvilTakeCompletedV3[0].input.user_access_token, "user-token");
});

test("POST recording-decision-v2 forwards only capture/completion decision authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/recording-decision-v2", {
    method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user-token" },
    body: JSON.stringify({ capture_authority_id: "77777777-7777-4777-8777-777777777777", completion_id: "33333333-3333-4333-8333-333333333333",
      decision: "keep", idempotency_key: "anvil-keep:test:1", decision_evidence: { schema: "anvil.take-decision.v2" } }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.transitionAnvilTakeDecisionV2[0].input.decision, "keep");
  assert.equal(calls.transitionAnvilTakeDecisionV2[0].input.user_access_token, "user-token");
});

test("POST Hammer recording-import forwards explicit import provenance", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workspaces/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/workpieces/11111111-1111-4111-8111-111111111111/hammer/recording-import", {
    method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer hammer-token" },
    body: JSON.stringify({ operation_id: "22222222-2222-4222-8222-222222222222", original_filename: "external.mp4", media_hash: "c".repeat(64),
      media_bytes: 3, media_content_type: "video/mp4", hammer_version: "forge-v1.2.0", provenance: { schema: "hammer.recording-import.v1", deliberate_attach: true }, bytes_base64: "AQID" }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.importHammerRecording.length, 1);
  assert.equal(calls.importHammerRecording[0].input.provenance.deliberate_attach, true);
  assert.equal(calls.importHammerRecording[0].input.user_access_token, "hammer-token");
});

test("POST /tongs/workpieces/:id/commit-file returns controlled error payload for upstream db/storage failures", async () => {
  const { service } = mockService();
  service.commitFile = async () => {
    throw new Error("db_write_failed: insert denied by policy");
  };
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/commit-file", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forge-user-authorization": "Bearer user_token_abc",
    },
    body: JSON.stringify({
      path: "recordings/audio.webm",
      content_type: "audio/webm",
      bytes_base64: "SGVsbG8=",
      written_by: {
        tool: "hammer",
        tool_version: "1.8.5",
        lane: "forge-managed",
      },
    }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 502);
  assert.equal(body.ok, false);
  assert.equal(body.code, "tongs_commit_file_failed");
  assert.equal(body.error?.code, "tongs_commit_file_failed");
  assert.equal(typeof body.details?.route, "string");
  assert.equal(body.details?.workpiece_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(body.details?.requested_path, "recordings/audio.webm");
});

test("POST /tongs/workpieces/:id/commit-file preserves 404/403 style upstream failures with controlled payload", async () => {
  const { service } = mockService();
  service.commitFile = async () => {
    throw {
      status: 404,
      code: "workpiece_not_found",
      message: "Workpiece was not found",
      details: { workpiece_id: "11111111-1111-4111-8111-111111111111" },
    };
  };
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/commit-file", {
    method: "POST",
    headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
    body: JSON.stringify({
      path: "recordings/audio.webm",
      content_type: "audio/webm",
      bytes_base64: "SGVsbG8=",
      written_by: {
        tool: "hammer",
        tool_version: "1.8.5",
        lane: "forge-managed",
      },
    }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.equal(body.ok, false);
  assert.equal(body.code, "tongs_commit_file_failed");
  assert.equal(body.details?.error_code, "workpiece_not_found");
});

test("POST /tongs/workpieces/:id/append-event dispatches appendEvent", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/append-event", {
    method: "POST",
    headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
    body: JSON.stringify({
      event_name: "workpiece.note",
      payload: { message: "hello" },
      written_by: {
        tool: "nursery",
        tool_version: "0.0.0",
        lane: "forge-managed",
      },
    }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(calls.appendEvent.length, 1);
  assert.equal(calls.appendEvent[0].input.event_name, "workpiece.note");
  assert.equal(body.ok, true);
});

test("GET /tongs/workpieces/:id/recording-truth dispatches getWorkpieceRecordingTruth", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/recording-truth", { headers: { "x-forge-user-authorization": "Bearer authorized_fixture" },
    method: "GET",
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.getWorkpieceRecordingTruth.length, 1);
  assert.equal(calls.getWorkpieceRecordingTruth[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(body.ok, true);
  assert.equal(body.data?.truth?.recorded, true);
  assert.equal(body.data?.truth?.latest_kept_take?.file_path, "recordings/episode-kept.webm");
});

test("POST /tongs/workpieces/:id/generate-thumbnail rejects legacy package mutation", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/generate-thumbnail", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forge-user-authorization": "Bearer user_token_abc",
    },
    body: JSON.stringify({
      workspace_id: "11111111-1111-4111-8111-111111111111",
      episode_id: "11111111-1111-4111-8111-111111111111",
      operation_id: "22222222-2222-4222-8222-222222222222",
      concept_id: "concept-01",
      confirm_spend: true,
    }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 410);
  assert.equal(calls.generateEpisodeThumbnail.length, 0);
  assert.equal(body.error.code, "legacy_thumbnail_generation_removed");
});

test("canonical thumbnail generation forwards exact v3 authority and stage-only intent", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/generate-thumbnail", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user-token" },
    body: JSON.stringify({
      workspace_id: "33333333-3333-4333-8333-333333333333",
      operation_id: "22222222-2222-4222-8222-222222222222",
      prompt: "derived prompt export",
      canonical_stage_only: true,
      concept_revision_id: "concept-revision-7",
      render_recipe_id: "recipe-9",
      render_recipe_revision: 4,
      aspect: "16:9",
      prompt_package_hash: "a".repeat(64),
      prompt_serialization_version: "hearth-thumbnail-base-prompt-canonical-v2",
      provider_settings: {},
    }),
  });
  const response = await handler(request);
  assert.equal(response.status, 200);
  assert.equal(calls.generateEpisodeThumbnail[0].input.canonical_stage_only, true);
  assert.equal(calls.generateEpisodeThumbnail[0].input.concept_revision_id, "concept-revision-7");
  assert.equal(calls.generateEpisodeThumbnail[0].input.render_recipe_id, "recipe-9");
  assert.equal(calls.generateEpisodeThumbnail[0].input.render_recipe_revision, 4);
  assert.equal(calls.generateEpisodeThumbnail[0].input.prompt_package_hash, "a".repeat(64));
  assert.equal(calls.generateEpisodeThumbnail[0].input.prompt_serialization_version, "hearth-thumbnail-base-prompt-canonical-v2");
  assert.deepEqual(calls.generateEpisodeThumbnail[0].input.provider_settings, {});
});

test("canonical thumbnail generation rejects missing prompt authority before dispatch", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/generate-thumbnail", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user-token" },
    body: JSON.stringify({
      workspace_id: "33333333-3333-4333-8333-333333333333",
      operation_id: "22222222-2222-4222-8222-222222222222",
      prompt: "derived prompt export",
      canonical_stage_only: true,
      concept_revision_id: "concept-revision-7",
      render_recipe_id: "recipe-9",
      render_recipe_revision: 4,
      aspect: "16:9",
      prompt_serialization_version: "hearth-thumbnail-base-prompt-canonical-v2",
    }),
  }));
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error.code, "invalid_string");
  assert.equal(calls.generateEpisodeThumbnail.length, 0);
});

test("POST /tongs/workpieces/:id/image-map/generate-candidates dispatches generateImageMapCandidates", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/image-map/generate-candidates",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        workspace_id: "11111111-1111-4111-8111-111111111111",
        image_map_entry_id: "image-map-01",
        prompt_revision_id: "77777777-7777-4777-8777-777777777777",
        prompt_revision: 1,
        prompt_content_hash: "d".repeat(64),
        expected_metadata_updated_at: "2026-03-11T19:00:00.000Z",
        context_before: "Jackson's men watched the British column advance.",
        context_after: "The Mississippi delta made retreat impossible.",
        confirm_spend: true,
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.generateImageMapCandidates.length, 1);
  assert.equal(calls.generateImageMapCandidates[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.generateImageMapCandidates[0]?.input.image_map_entry_id, "image-map-01");
  assert.equal(calls.generateImageMapCandidates[0]?.input.context_before, "Jackson's men watched the British column advance.");
  assert.equal(calls.generateImageMapCandidates[0]?.input.user_access_token, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.generated_assets?.length, 2);
  assert.equal(body.data?.image_map?.entries?.[0]?.candidate_assets?.length, 2);
});

test("GET /tongs/workpieces/:id/image-map dispatches getWorkpieceImageMap", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/image-map",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.getWorkpieceImageMap.length, 1);
  assert.equal(calls.getWorkpieceImageMap[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.getWorkpieceImageMap[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.image_map?.workpiece_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(body.data?.asset?.asset_kind, "image_map_json");
});

test("POST image-map repair forwards selected moment and exact concurrency authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/image-map/repair",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user_token_abc" },
      body: JSON.stringify({
        workspace_id: "22222222-2222-4222-8222-222222222222",
        entry_id: "image-map-01",
        expected_current_revision: 7,
        expected_current_revision_id: "33333333-3333-4333-8333-333333333333",
        expected_script_approval_id: "44444444-4444-4444-8444-444444444444",
        expected_script_approval_revision: 3,
        operation_id: `forge:image-map:repair:${"a".repeat(64)}`,
      }),
    },
  );
  const response = await handler(request);
  assert.equal(response.status, 200);
  assert.deepEqual(calls.repairWorkpieceImageMap[0], {
    workpieceId: "11111111-1111-4111-8111-111111111111",
    input: {
      workspace_id: "22222222-2222-4222-8222-222222222222",
      entry_id: "image-map-01",
      expected_current_revision: 7,
      expected_current_revision_id: "33333333-3333-4333-8333-333333333333",
      expected_script_approval_id: "44444444-4444-4444-8444-444444444444",
      expected_script_approval_revision: 3,
      operation_id: `forge:image-map:repair:${"a".repeat(64)}`,
    },
    options: { userAccessToken: "user_token_abc" },
  });
});

test("POST image-map repair rejects missing expected approval concurrency", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/image-map/repair",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user_token_abc" },
      body: JSON.stringify({
        workspace_id: "22222222-2222-4222-8222-222222222222",
        entry_id: "image-map-01",
        expected_current_revision: 7,
        expected_current_revision_id: "33333333-3333-4333-8333-333333333333",
        expected_script_approval_id: "44444444-4444-4444-8444-444444444444",
        operation_id: `forge:image-map:repair:${"a".repeat(64)}`,
      }),
    },
  ));
  assert.equal(response.status, 400);
  assert.equal(calls.repairWorkpieceImageMap.length, 0);
});

test("GET /tongs/workpieces/:id/visual-package dispatches getWorkpieceVisualPackage", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/visual-package",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.getWorkpieceVisualPackage.length, 1);
  assert.equal(calls.getWorkpieceVisualPackage[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.getWorkpieceVisualPackage[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.script_path, "script/script.md");
  assert.equal(body.data?.visuals?.length, 1);
  assert.equal(body.data?.visuals?.[0]?.selected_asset?.storage_key.includes("/image-map-01/"), true);
});

test("PUT /tongs/workpieces/:id/image-map dispatches saveWorkpieceImageMap", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/image-map",
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        workspace_id: "11111111-1111-4111-8111-111111111111",
        entries: [
          {
            id: "image-map-01",
            anchor: "s1:para1",
            description: "city skyline",
            intent: "broll",
            source_type: "stock",
            placement_hint: null,
          },
        ],
        expected_metadata_updated_at: "2026-03-10T15:00:00.000Z",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.saveWorkpieceImageMap.length, 1);
  assert.equal(calls.saveWorkpieceImageMap[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.saveWorkpieceImageMap[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(calls.saveWorkpieceImageMap[0]?.input?.workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.saveWorkpieceImageMap[0]?.input?.expected_metadata_updated_at, "2026-03-10T15:00:00.000Z");
  assert.equal(body.ok, true);
  assert.equal(body.data?.asset?.metadata_json?.entry_count, 1);
});

test("PUT /tongs/workpieces/:id/image-map rejects selected_asset_id outside candidate_assets", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/image-map",
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        workspace_id: "11111111-1111-4111-8111-111111111111",
        entries: [
          {
            id: "image-map-01",
            anchor: "s1:p1#sent1",
            script_anchor: {
              section_id: "s1",
              paragraph_id: "s1:p1",
              paragraph_order: 1,
              sentence_start: 1,
              sentence_end: 1,
              char_start: 0,
              char_end: 12,
              span_text: "city skyline",
              speaker_block_id: null,
            },
            description: "city skyline",
            visual_intent: "city skyline",
            prompt_basis: "city skyline",
            intent: "broll",
            source_type: "ai",
            beat_order: 1,
            paragraph_beat_order: 1,
            candidate_assets: [
              {
                asset_id: "candidate-a",
                path: "assets/image-map/candidates/a.png",
                variant_label: "explainer",
                visual_mode: "comparison",
                mime_type: "image/png",
              },
            ],
            selected_asset_id: "candidate-b",
            status: "selected",
            placement_hint: null,
          },
        ],
        expected_metadata_updated_at: "2026-03-10T15:00:00.000Z",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "invalid_selected_asset");
  assert.equal(calls.saveWorkpieceImageMap.length, 0);
});

test("GET /tongs/workpieces/:id/image-map requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/image-map",
    { method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(calls.getWorkpieceImageMap.length, 0);
});

test("readWorkpieceJson reads canonical bytes selected by the registry and returns matching metadata", async () => {
  const fixture = registryAuthoritativeJsonFixture();
  const result = await fixture.service.readWorkpieceJson(fixture.workpieceId, fixture.path);
  assert.equal(result.found, true);
  assert.deepEqual(result.data, { placements: ["current"] });
  assert.deepEqual(result.file_row, fixture.registryRow);
  assert.deepEqual(fixture.downloads, [{ bucket: "forge-workpieces", key: fixture.registryRow.storage_key }]);
  assert.deepEqual(fixture.mutations, []);
});

test("readWorkpieceJson follows promoted atomic component authority and never probes stale canonical bytes", async () => {
  const headId = "44444444-4444-4444-8444-444444444444";
  const fixture = registryAuthoritativeJsonFixture({
    storageKey: `workpieces/22222222-2222-4222-8222-222222222222/hammer/staging/history-atomic/${headId}/visual_placements.json`,
  });
  const result = await fixture.service.readWorkpieceJson(fixture.workpieceId, fixture.path);
  assert.equal(result.found, true);
  assert.deepEqual(result.data, { placements: ["current"] });
  assert.deepEqual(fixture.downloads.map(({ key }) => key), [fixture.registryRow.storage_key]);
  assert.notEqual(fixture.downloads[0].key, `workpieces/${fixture.workpieceId}/${fixture.path}`);
  assert.deepEqual(fixture.mutations, []);
});

test("readWorkpieceJson treats a missing registry row as not found without Storage access", async () => {
  const fixture = registryAuthoritativeJsonFixture({ row: null });
  assert.deepEqual(await fixture.service.readWorkpieceJson(fixture.workpieceId, fixture.path), { found: false });
  assert.deepEqual(fixture.downloads, []);
  assert.deepEqual(fixture.mutations, []);
});

test("readWorkpieceJson rejects foreign, malformed, unpromoted, and lane-mismatched registry keys before Storage", async () => {
  const keys = [
    "workpieces/99999999-9999-4999-8999-999999999999/hammer/staging/history-atomic/44444444-4444-4444-8444-444444444444/visual_placements.json",
    "workpieces/22222222-2222-4222-8222-222222222222/hammer/staging/history-atomic/not-a-uuid/visual_placements.json",
    "workpieces/22222222-2222-4222-8222-222222222222/hammer/staging/history-atomic/44444444-4444-4444-8444-444444444444/../visual_placements.json",
    "workpieces/22222222-2222-4222-8222-222222222222/hammer/staging/editorial-authority/44444444-4444-4444-8444-444444444444/visual_placements.json",
    "workpieces/22222222-2222-4222-8222-222222222222/hammer/staging/history-atomic/44444444-4444-4444-8444-444444444444/visual_timeline.json",
  ];
  for (const storageKey of keys) {
    const fixture = registryAuthoritativeJsonFixture({ storageKey });
    await assert.rejects(
      fixture.service.readWorkpieceJson(fixture.workpieceId, fixture.path),
      (error) => error?.code === "workpiece_json_registry_authority_invalid",
    );
    assert.deepEqual(fixture.downloads, []);
    assert.deepEqual(fixture.mutations, []);
  }
});

test("readWorkpieceJson fails closed for unsupported buckets and registry-selected object integrity failures", async () => {
  const validBytes = Buffer.from('{"placements":["current"]}');
  const cases = [
    { row: { storage_bucket: "foreign-bucket" }, objectBytes: validBytes, code: "workpiece_json_registry_authority_invalid", downloads: 0 },
    { objectBytes: null, code: "workpiece_json_registry_object_missing", downloads: 1 },
    { objectBytes: Buffer.from("{}"), code: "workpiece_json_registry_size_mismatch", downloads: 1 },
    { row: { hash_value: "f".repeat(64) }, objectBytes: validBytes, code: "workpiece_json_registry_hash_mismatch", downloads: 1 },
  ];
  for (const testCase of cases) {
    const fixture = registryAuthoritativeJsonFixture(testCase);
    await assert.rejects(
      fixture.service.readWorkpieceJson(fixture.workpieceId, fixture.path),
      (error) => error?.code === testCase.code,
    );
    assert.equal(fixture.downloads.length, testCase.downloads);
    assert.deepEqual(fixture.mutations, []);
  }
});

test("readWorkpieceJson verifies bytes before rejecting invalid JSON", async () => {
  const invalidJson = Buffer.from("{not-json");
  const fixture = registryAuthoritativeJsonFixture({ bytes: invalidJson, objectBytes: invalidJson });
  await assert.rejects(
    fixture.service.readWorkpieceJson(fixture.workpieceId, fixture.path),
    (error) => error?.code === "invalid_json",
  );
  assert.equal(fixture.downloads.length, 1);
  assert.deepEqual(fixture.mutations, []);
});

test("GET /tongs/workpieces/:id/read-file?encoding=base64 dispatches readWorkpieceBinary", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=assets%2Fthumbnails%2F111%2F222.png&encoding=base64",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.readWorkpieceBinary.length, 1);
  assert.equal(calls.readWorkpieceBinary[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.readWorkpieceBinary[0].path, "assets/thumbnails/111/222.png");
  assert.equal(body.ok, true);
  assert.equal(body.data?.content_type, "image/png");
  assert.equal(body.data?.bytes_base64, "AQID");
  assert.deepEqual(calls.authorizeWorkpieceRead, [{
    workpieceId: "11111111-1111-4111-8111-111111111111",
    options: { userAccessToken: "user_token_abc" },
  }]);
});

test("GET /tongs/workpieces/:id/read-file requires authenticated workspace authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=script%2Fscript.md",
  ));
  const body = await response.json();
  assert.equal(response.status, 401);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(calls.authorizeWorkpieceRead.length, 0);
  assert.equal(calls.readWorkpieceText.length, 0);
});

test("GET /tongs/workpieces/:id/media-url returns a short-lived canonical storage URL", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service, "secret");
  const response = await handler(new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/media-url?path=assets%2Fbroll-v2%2Fbeat%2Fvideo.mp4",
    { headers: { "x-forge-user-authorization": "Bearer authorized_fixture", authorization: "Bearer secret" } },
  ));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    data: {
      url: "https://storage.example.test/object/sign/forge-workpieces/video.mp4?token=signed",
      content_type: "video/mp4",
      expires_at: "2026-08-04T13:00:00.000Z",
    },
  });
  assert.deepEqual(calls.createWorkpieceMediaUrl, [{
    workpieceId: "11111111-1111-4111-8111-111111111111",
    path: "assets/broll-v2/beat/video.mp4",
  }]);
});

test("thumbnail asset lifecycle routes require and forward canonical operation identity", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const workspaceId = "33333333-3333-4333-8333-333333333333";
  const operationId = "22222222-2222-4222-8222-222222222222";
  const response = await handler(new Request(`http://localhost/tongs/workpieces/${workpieceId}/thumbnail-assets/stage`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user_token_abc" },
    body: JSON.stringify({
      workspace_id: workspaceId,
      operation_id: operationId,
      asset_kind: "thumbnail_image",
      mime_type: "image/png",
      bytes_base64: "iVBORw0KGgo=",
      provider: "upload",
      reference_pointer: "/episode/thumbnail/base_versions/0/asset_id",
    }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.stageThumbnailAsset.length, 1);
  assert.equal(calls.stageThumbnailAsset[0].input.operation_id, operationId);
  assert.equal(calls.stageThumbnailAsset[0].options.userAccessToken, "user_token_abc");
  const body = await response.json();
  assert.equal(body.data.status, "pending");
  assert.equal(body.data.operation_id, operationId);
});

test("thumbnail package reference route preserves optimistic concurrency input", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const assetId = "55555555-5555-4555-8555-555555555555";
  const pointer = "/episode/thumbnail/base_versions/0/asset_id";
  const response = await handler(new Request(`http://localhost/tongs/workpieces/${workpieceId}/thumbnail-assets/commit-reference`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user_token_abc" },
    body: JSON.stringify({
      workspace_id: "33333333-3333-4333-8333-333333333333",
      asset_id: assetId,
      expected_metadata_updated_at: "2026-07-15T10:00:00.000Z",
      metadata_document: { episode: { thumbnail: { base_versions: [{ asset_id: assetId }] } } },
      reference_pointer: pointer,
    }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.commitThumbnailAssetReference.length, 1);
  assert.equal(calls.commitThumbnailAssetReference[0].input.reference_pointer, pointer);
  assert.equal(calls.commitThumbnailAssetReference[0].input.expected_metadata_updated_at, "2026-07-15T10:00:00.000Z");
});

test("thumbnail composite route carries versioned deterministic render inputs", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const response = await handler(new Request(`http://localhost/tongs/workpieces/${workpieceId}/thumbnail-assets/render-composite`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user_token_abc" },
    body: JSON.stringify({
      workspace_id: "33333333-3333-4333-8333-333333333333",
      operation_id: "22222222-2222-4222-8222-222222222222",
      base_asset_id: "55555555-5555-4555-8555-555555555555",
      recipe_snapshot_hash: "a".repeat(64),
      recipe_snapshot: {
        title_text: "Canonical title", title_revision: 2, template_revision: 3,
        text_color: "#FFFFFF", shadow_color: "#000000", shadow_opacity: 0.7,
        placement: "bottom", max_lines: 2, horizontal_padding_percent: 8,
      },
      width: 1280, height: 720, encoding: { format: "png", quality: 100 },
    }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.renderThumbnailComposite.length, 1);
  assert.equal(calls.renderThumbnailComposite[0].input.recipe_snapshot.title_revision, 2);
  assert.equal(calls.renderThumbnailComposite[0].input.encoding.format, "png");
});

test("GET optional base64 read returns a non-error missing payload", async () => {
  const { service, calls } = mockService();
  service.readWorkpieceBinary = async (workpieceId, path) => {
    calls.readWorkpieceBinary.push({ workpieceId, path });
    return { found: false };
  };
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=assets%2Foptional.png&encoding=base64&optional=1",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.exists, false);
  assert.equal(calls.readWorkpieceBinary.length, 1);
});

test("GET optional JSON read returns a non-error missing payload", async () => {
  const { service, calls } = mockService();
  service.readWorkpieceJson = async (workpieceId, path) => {
    calls.readWorkpieceText.push({ workpieceId, path });
    return { found: false };
  };
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=production%2Fv2%2Fpack.json&optional=1",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.exists, false);
  assert.equal(calls.readWorkpieceText.length, 1);
  assert.equal(calls.readWorkpieceText[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.readWorkpieceText[0].path, "production/v2/pack.json");
});

test("GET optional text read returns a non-error missing payload", async () => {
  const { service, calls } = mockService();
  service.readWorkpieceText = async (workpieceId, path) => {
    calls.readWorkpieceText.push({ workpieceId, path });
    return { found: false };
  };
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=production%2Fv2%2Fpack.txt&optional=1",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.exists, false);
  assert.equal(calls.readWorkpieceText.length, 1);
  assert.equal(calls.readWorkpieceText[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.readWorkpieceText[0].path, "production/v2/pack.txt");
});

test("GET /tongs/workpieces/:id/read-file?encoding=binary returns raw bytes", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=assets%2Fthumbnails%2F111%2F222.png&encoding=binary",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = new Uint8Array(await response.arrayBuffer());

  assert.equal(response.status, 200);
  assert.equal(calls.readWorkpieceBinary.length, 1);
  assert.equal(calls.readWorkpieceBinary[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.readWorkpieceBinary[0].path, "assets/thumbnails/111/222.png");
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.deepEqual(Array.from(body), [1, 2, 3]);
});

test("GET /tongs/workpieces/:id/read-file returns bootstrap-empty payload for missing primary script", async () => {
  const { service, calls } = mockService();
  service.readWorkpieceText = async (workpieceId, path) => {
    calls.readWorkpieceText.push({ workpieceId, path });
    return { found: false };
  };
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=script%2Fscript.md",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.readWorkpieceText.length, 1);
  assert.equal(calls.readWorkpieceText[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.readWorkpieceText[0].path, "script/script.md");
  assert.equal(body.ok, true);
  assert.equal(body.exists, false);
  assert.equal(body.data, null);
});

test("GET /tongs/workpieces/:id/read-file returns bootstrap-empty payload for missing Hearth chat snapshot", async () => {
  const { service, calls } = mockService();
  service.readWorkpieceJson = async (workpieceId, path) => {
    calls.readWorkpieceText.push({ workpieceId, path });
    return { found: false };
  };
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=hearth%2Fchat.v1.json",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.readWorkpieceText.length, 1);
  assert.equal(calls.readWorkpieceText[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.readWorkpieceText[0].path, "hearth/chat.v1.json");
  assert.equal(body.ok, true);
  assert.equal(body.exists, false);
  assert.equal(body.data, null);
});

test("GET /tongs/workpieces/:id/read-file returns bootstrap-empty payload for missing Hearth media map", async () => {
  const { service, calls } = mockService();
  service.readWorkpieceJson = async (workpieceId, path) => {
    calls.readWorkpieceText.push({ workpieceId, path });
    return { found: false };
  };
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/read-file?path=hearth%2Fmedia_map.v1.json",
    { method: "GET", headers: { "x-forge-user-authorization": "Bearer user_token_abc" } },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.readWorkpieceText.length, 1);
  assert.equal(calls.readWorkpieceText[0].workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.readWorkpieceText[0].path, "hearth/media_map.v1.json");
  assert.equal(body.ok, true);
  assert.equal(body.exists, false);
  assert.equal(body.data, null);
});

test("TongsCommitService.generateEpisodeThumbnail stages only the authorized canonical v3 base", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const userId = "33333333-3333-4333-8333-333333333333";
  const providerCalls = [];
  const assetInsertCalls = [];
  const commitCalls = [];
  const stageCalls = [];
  const referenceCalls = [];
  const transitionCalls = [];

  const imageProvider = {
    async generateImage(input) {
      providerCalls.push(input);
      return {
        bytesBase64: "AQID",
        mimeType: "image/png",
        provider: "openai",
        providerRequestId: "req_provider_abc",
        providerResponseId: "resp_provider_abc",
        revisedPrompt: null,
        tokensUsed: 123,
        usage: {
          textInputTokens: 100,
          cachedTextInputTokens: null,
          imageInputTokens: null,
          cachedImageInputTokens: null,
          imageOutputTokens: 5488,
          totalTokens: 5588,
          raw: { input_tokens: 100, output_tokens: 5488, total_tokens: 5588 },
        },
        responseEvidence: { id: "resp_provider_abc", usage: { input_tokens: 100, output_tokens: 5488, total_tokens: 5588 }, data: [{ b64_json: "AQID" }] },
      };
    },
  };

  const supabase = {
    schema(schemaName) {
      assert.equal(schemaName, "tongs");
      return {
        from(tableName) {
          assert.equal(tableName, "assets");
          return {
            insert(payload) {
              assetInsertCalls.push(payload);
              return {
                select() {
                  return {
                    async single() {
                      return {
                        data: {
                          ...payload,
                          created_at: "2026-02-28T02:00:00.000Z",
                          updated_at: "2026-02-28T02:00:00.000Z",
                        },
                        error: null,
                      };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  const paidRpcCalls = installPaidImageRpcMock(supabase);
  const service = new TongsCommitService(supabase, "forge-workpieces", imageProvider);
  service.getThumbnailAssetByOperation = async () => null;
  const stagedAsset = {
    id: "55555555-5555-4555-8555-555555555555",
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    operation_id: "44444444-4444-4444-8444-444444444444",
    asset_kind: "thumbnail_image",
    status: "pending",
    path: `assets/thumbnails/${workpieceId}/44444444-4444-4444-8444-444444444444.png`,
    mime_type: "image/png",
    bytes: 3,
    content_hash: "a".repeat(64),
    storage_bucket: "forge-workpieces",
    storage_key: `workpieces/${workpieceId}/assets/thumbnails/44444444-4444-4444-8444-444444444444.png`,
    reference_committed_at: null,
    ready_at: null,
    failed_at: null,
    failure_code: null,
    failure_message: null,
    metadata: {},
  };
  service.stageThumbnailAsset = async (inputWorkpieceId, input) => {
    stageCalls.push({ inputWorkpieceId, input });
    return stagedAsset;
  };
  service.commitThumbnailAssetReference = async (inputWorkpieceId, input) => {
    referenceCalls.push({ inputWorkpieceId, input });
    return { ...stagedAsset, reference_committed_at: "2026-02-28T02:00:00.000Z" };
  };
  service.transitionThumbnailAsset = async (inputWorkpieceId, input) => {
    transitionCalls.push({ inputWorkpieceId, input });
    return { ...stagedAsset, status: "ready", ready_at: "2026-02-28T02:00:01.000Z" };
  };

  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_at: "2026-02-28T00:00:00.000Z",
    updated_at: "2026-02-28T00:00:00.000Z",
    storage_profile: null,
  });
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-02-28T00:00:00.000Z",
    updated_at: "2026-02-28T00:00:00.000Z",
  });
  service.resolveUserIdFromAccessToken = async () => userId;
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    file_row: { updated_at: "2026-02-28T01:59:00.000Z" },
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      created_at: "2026-02-28T00:00:00.000Z",
      updated_at: "2026-02-28T00:00:00.000Z",
      status: "draft",
      episode: {
        schema: "forge.episode.package.v3",
        seo: {
          titles: [
            { id: "seo-title-a", revision: 1, label: "A", text: "Launch title", thumbnail_text: "Launch title", is_primary: true },
          ],
          tags: [],
          description_short: null,
          description_long: null,
        },
        thumbnail: {
          concept_revisions: [
            {
              concept_revision_id: "concept-revision-1",
            },
          ],
          render_recipes: [
            {
              id: "recipe-1",
              revision: 2,
              concept_revision_id: "concept-revision-1",
              title_id: "seo-title-a",
              title_revision: 1,
              title_text: "Launch title",
              prompt_review_state: "reviewed",
              prompt_template_version: "hearth-thumbnail-base-prompt-v2",
            },
          ],
          active_render_recipe_id: "recipe-1",
          base_versions: [],
          launch_variant_revisions: [],
        },
        image_map: {
          entries: [],
        },
      },
    },
  });
  service.commitFile = async (inputWorkpieceId, input) => {
    commitCalls.push({ inputWorkpieceId, input });
    return {
      workpiece_id: inputWorkpieceId,
      path: input.path,
      storage_key: `workpieces/${inputWorkpieceId}/${input.path}`,
      hash: "hash_abc",
      bytes: 3,
      content_type: input.content_type ?? "application/octet-stream",
      manifest_hash: "manifest_hash",
      manifest_bytes: 123,
      file_row: {
        workpiece_id: inputWorkpieceId,
        path: input.path,
        file_type: input.file_type ?? "json",
        content_type: input.content_type ?? "application/octet-stream",
        bytes: 3,
        hash_algo: "sha256",
        hash_value: "hash_abc",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${inputWorkpieceId}/${input.path}`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-02-28T02:00:00.000Z",
        updated_at: "2026-02-28T02:00:00.000Z",
      },
      manifest_row: {
        workpiece_id: inputWorkpieceId,
        path: "manifest.json",
        file_type: "manifest",
        content_type: "application/json",
        bytes: 120,
        hash_algo: "sha256",
        hash_value: "manifest_hash",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${inputWorkpieceId}/manifest.json`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-02-28T02:00:00.000Z",
        updated_at: "2026-02-28T02:00:00.000Z",
      },
      event: {
        id: 99,
        workpiece_id: inputWorkpieceId,
        event_name: input.event_name ?? "workpiece.file.committed",
        payload: {},
        correlation_id: null,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-02-28T02:00:00.000Z",
      },
    };
  };
  service.applyAiTokenDelta = async () => ({
    tokenBalance: 777,
  });
  service.runAIRequest = async (args) => {
    const executed = await args.execute();
    return {
      ...executed,
      estimatedCostUsd: 0,
      actualCostUsd: 0,
      billableTokens: 0,
      providerRequestId: executed.providerRequestId ?? null,
    };
  };

  const result = await service.generateEpisodeThumbnail(workpieceId, {
    workspace_id: workspaceId,
    episode_id: workpieceId,
    operation_id: "44444444-4444-4444-8444-444444444444",
    prompt: "Canonical base art without title text",
    canonical_stage_only: true,
    concept_revision_id: "concept-revision-1",
    render_recipe_id: "recipe-1",
    render_recipe_revision: 2,
    aspect: "16:9",
    prompt_package_hash: "b".repeat(64),
    prompt_serialization_version: "hearth-thumbnail-base-prompt-canonical-v2",
    provider_settings: {},
    confirm_spend: true,
    lane: "byo",
    user_access_token: "token_abc",
  });

  assert.equal(providerCalls.length, 1);
  assert.equal(providerCalls[0].size, "1536x1024");
  assert.equal(providerCalls[0].quality, "high");
  assert.equal(providerCalls[0].model, "gpt-image-2-2026-04-21");
  assert.equal(providerCalls[0].prompt, "Canonical base art without title text");
  assert.doesNotMatch(providerCalls[0].prompt, /Launch title/);
  assert.equal(assetInsertCalls.length, 0);
  assert.equal(commitCalls.length, 0);
  assert.equal(stageCalls.length, 1);
  assert.equal(stageCalls[0].input.operation_id, "44444444-4444-4444-8444-444444444444");
  assert.equal(stageCalls[0].input.asset_kind, "thumbnail_image");
  assert.equal(stageCalls[0].input.prompt, null);
  assert.equal(stageCalls[0].input.metadata.authority, "episode_package_v3");
  assert.equal(stageCalls[0].input.metadata.concept_revision_id, "concept-revision-1");
  assert.equal(stageCalls[0].input.metadata.render_recipe_id, "recipe-1");
  assert.equal(stageCalls[0].input.metadata.render_recipe_revision, 2);
  assert.equal(stageCalls[0].input.metadata.prompt_persisted, false);
  assert.equal(referenceCalls.length, 0);
  assert.equal(transitionCalls.length, 0);
  assert.equal(result.canonical_stage_only, true);
  assert.equal(result.asset.storage_bucket, "forge-workpieces");
  assert.equal(paidRpcCalls.length, 0, "BYO canonical staging unexpectedly entered paid execution");

  await assert.rejects(
    service.generateEpisodeThumbnail(workpieceId, {
      workspace_id: workspaceId, episode_id: workpieceId,
      operation_id: "77777777-7777-4777-8777-777777777777",
      prompt: "Canonical base art without title text", canonical_stage_only: true,
      concept_revision_id: "concept-revision-1", render_recipe_id: "recipe-1",
      render_recipe_revision: 3, aspect: "16:9", prompt_package_hash: "b".repeat(64),
      prompt_serialization_version: "hearth-thumbnail-base-prompt-canonical-v2",
      provider_settings: {}, confirm_spend: true, lane: "byo", user_access_token: "token_abc",
    }),
    (error) => {
      assert.equal(error?.status, 409);
      assert.equal(error?.code, "thumbnail_base_preflight_stale_authority");
      return true;
    },
  );
  assert.equal(providerCalls.length, 1, "Mismatched thumbnail authority reached the provider");

  service.getThumbnailAssetByOperation = async () => ({
    id: stagedAsset.id, workspace_id: workspaceId, workpiece_id: workpieceId,
    operation_id: "66666666-6666-4666-8666-666666666666", asset_kind: "thumbnail_image", status: "pending",
    path: stagedAsset.path, mime_type: "image/png", bytes: 3, content_hash: "b".repeat(64),
    storage_bucket: stagedAsset.storage_bucket, storage_key: stagedAsset.storage_key,
    reference_committed_at: null, ready_at: null, failed_at: null, failure_code: null, failure_message: null,
    metadata_json: { concept_revision_id: "concept-revision-1", render_recipe_id: "recipe-1", render_recipe_revision: 2 },
  });
  const replayResult = await service.generateEpisodeThumbnail(workpieceId, {
    workspace_id: workspaceId, episode_id: workpieceId,
    operation_id: "66666666-6666-4666-8666-666666666666", prompt: "derived prompt",
    canonical_stage_only: true, concept_revision_id: "concept-revision-1",
    render_recipe_id: "recipe-1", render_recipe_revision: 2, aspect: "16:9",
    prompt_package_hash: "b".repeat(64),
    prompt_serialization_version: "hearth-thumbnail-base-prompt-canonical-v2", provider_settings: {},
    confirm_spend: true, lane: "forge", user_access_token: "token_abc",
  });
  assert.equal(replayResult.canonical_stage_only, true);
  assert.equal(replayResult.asset.id, stagedAsset.id);
  assert.equal(providerCalls.length, 1, "Canonical operation replay called the image provider again");
});

test("TongsCommitService.generateImageMapCandidates writes candidate assets and canonical image-map refs", async () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const workpieceId = "22222222-2222-4222-8222-222222222222";
  const userId = "33333333-3333-4333-8333-333333333333";
  const providerCalls = [];
  const commitCalls = [];
  const { state, ...supabase } = createImageMapAssetSupabase({
    assets: [
      {
        id: "asset-old-image-map",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: "assets/image-map/image-map.v1.json",
        mime_type: "application/json",
        bytes: 111,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
        provider: "hearth",
        provider_request_id: null,
        request_id: "req-old-image-map",
        prompt: null,
        created_by: userId,
        created_at: "2026-03-11T18:00:00.000Z",
        updated_at: "2026-03-11T18:00:00.000Z",
        asset_kind: "image_map_json",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map.v1",
          entry_count: 1,
        },
        supersedes_asset_id: null,
      },
      {
        id: "asset-old-candidate-a",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: `assets/image-map/candidates/${workpieceId}/image-map-01/explainer-old.png`,
        mime_type: "image/png",
        bytes: 222,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/candidates/${workpieceId}/image-map-01/explainer-old.png`,
        provider: "openai",
        provider_request_id: "req-old-a",
        request_id: "req-local-old-a",
        prompt: "old prompt",
        created_by: userId,
        created_at: "2026-03-11T18:01:00.000Z",
        updated_at: "2026-03-11T18:01:00.000Z",
        asset_kind: "image_map_candidate_image",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map-candidate.v1",
          image_map_entry_id: "image-map-01",
          variant_label: "explainer",
          visual_mode: "comparison",
        },
        supersedes_asset_id: null,
      },
      {
        id: "asset-old-candidate-b",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: `assets/image-map/candidates/${workpieceId}/image-map-01/illustrative-old.png`,
        mime_type: "image/png",
        bytes: 223,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/candidates/${workpieceId}/image-map-01/illustrative-old.png`,
        provider: "openai",
        provider_request_id: "req-old-b",
        request_id: "req-local-old-b",
        prompt: "old prompt",
        created_by: userId,
        created_at: "2026-03-11T18:02:00.000Z",
        updated_at: "2026-03-11T18:02:00.000Z",
        asset_kind: "image_map_candidate_image",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map-candidate.v1",
          image_map_entry_id: "image-map-01",
          variant_label: "illustrative",
          visual_mode: "comparison",
        },
        supersedes_asset_id: null,
      },
    ],
  });
  const paidRpcCalls = installPaidImageRpcMock(supabase);

  const imageProvider = {
    async generateImage(input) {
      providerCalls.push(input);
      const index = providerCalls.length;
      return {
        bytesBase64: index === 1 ? "AQID" : "BAUG",
        mimeType: "image/png",
        provider: "openai",
        providerRequestId: `req_provider_${index}`,
        providerResponseId: `resp_provider_${index}`,
        revisedPrompt: null,
        tokensUsed: 120 + index,
        usage: {
          textInputTokens: 100,
          cachedTextInputTokens: null,
          imageInputTokens: null,
          cachedImageInputTokens: null,
          imageOutputTokens: 5488,
          totalTokens: 5588,
          raw: { input_tokens: 100, output_tokens: 5488, total_tokens: 5588 },
        },
        responseEvidence: { id: `resp_provider_${index}`, usage: { input_tokens: 100, output_tokens: 5488, total_tokens: 5588 }, data: [{ b64_json: index === 1 ? "AQID" : "BAUG" }] },
      };
    },
  };

  const service = new TongsCommitService(supabase, "forge-workpieces", imageProvider);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: userId,
    created_at: "2026-03-11T17:00:00.000Z",
    updated_at: "2026-03-11T17:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-11T17:00:00.000Z",
    updated_at: "2026-03-11T17:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v2",
        image_map: {
          entries: [
            {
              id: "image-map-01",
              anchor: "s1:p1#sent1-2",
              script_anchor: {
                section_id: "s1",
                paragraph_id: "s1:p1",
                paragraph_order: 1,
                sentence_start: 1,
                sentence_end: 2,
                char_start: 0,
                char_end: 72,
                span_text: "Jackson faced 8,000 British troops against 3,500 defenders near New Orleans.",
                speaker_block_id: null,
              },
              description: "Strategic troop comparison near New Orleans",
              visual_intent: "Strategic troop comparison",
              prompt_basis: "Troop-count comparison near New Orleans",
              style_preset: "oil on canvas",
              intent: "broll",
              source_type: "script",
              beat_order: 1,
              paragraph_beat_order: 1,
              candidate_assets: [],
              selected_asset_id: null,
              status: "mapped",
              placement_hint: null,
            },
          ],
        },
      },
    },
    file_row: { updated_at: "2026-03-11T18:30:00.000Z" },
  });
  service.commitFile = async (inputWorkpieceId, input) => {
    commitCalls.push({ inputWorkpieceId, input });
    return {
      workpiece_id: inputWorkpieceId,
      path: input.path,
      storage_key: `workpieces/${inputWorkpieceId}/${input.path}`,
      hash: "hash_abc",
      bytes: input.path.endsWith(".png") ? 3 : 200,
      content_type: input.content_type ?? "application/octet-stream",
      manifest_hash: "manifest_hash",
      manifest_bytes: 123,
      file_row: {
        workpiece_id: inputWorkpieceId,
        path: input.path,
        file_type: input.file_type ?? "json",
        content_type: input.content_type ?? "application/octet-stream",
        bytes: input.path.endsWith(".png") ? 3 : 200,
        hash_algo: "sha256",
        hash_value: "hash_abc",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${inputWorkpieceId}/${input.path}`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-11T19:00:00.000Z",
        updated_at: input.path === "metadata.json"
          ? "2026-03-11T19:00:00.000Z"
          : "2026-03-11T19:00:01.000Z",
      },
      manifest_row: {
        workpiece_id: inputWorkpieceId,
        path: "manifest.json",
        file_type: "manifest",
        content_type: "application/json",
        bytes: 120,
        hash_algo: "sha256",
        hash_value: "manifest_hash",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${inputWorkpieceId}/manifest.json`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-11T19:00:00.000Z",
        updated_at: "2026-03-11T19:00:00.000Z",
      },
      event: {
        id: 99,
        workpiece_id: inputWorkpieceId,
        event_name: input.event_name ?? "workpiece.file.committed",
        payload: {},
        correlation_id: null,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-11T19:00:00.000Z",
      },
    };
  };
  service.applyAiTokenDelta = async () => ({
    tokenBalance: 777,
  });
  service.runAIRequest = async (args) => {
    const executed = await args.execute();
    return {
      ...executed,
      estimatedCostUsd: 0,
      actualCostUsd: 0,
      billableTokens: 0,
      providerRequestId: executed.providerRequestId ?? null,
    };
  };

  const promptRevision = installCurrentImageMapAuthority(service, workspaceId, workpieceId);
  const generationInput = {
    workspace_id: workspaceId,
    image_map_entry_id: "image-map-01",
    prompt_revision_id: promptRevision.id,
    prompt_revision: promptRevision.revision,
    prompt_content_hash: promptRevision.content_hash,
    context_before: "British forces regrouped after Napoleon's defeat.",
    context_after: "The Mississippi delta made New Orleans strategically decisive.",
    confirm_spend: true,
    lane: "byo",
    user_access_token: "token_abc",
  };
  const readCurrentImageMapPrompt = service.readCurrentImageMapPrompt;
  service.readCurrentImageMapPrompt = async (...args) => {
    const projection = await readCurrentImageMapPrompt(...args);
    return {
      prompt_revision: {
        ...projection.prompt_revision,
        interpretation_request_json: {
          ...projection.prompt_revision.interpretation_request_json,
          creator_direction: "Stale creator direction that no longer matches the image map.",
        },
      },
    };
  };
  await assert.rejects(
    service.generateImageMapCandidates(workpieceId, generationInput),
    (error) => {
      assert.equal(error?.status, 409);
      assert.equal(error?.code, "prompt_authority_mismatch");
      return true;
    },
  );
  assert.equal(providerCalls.length, 0, "Stale prompt authority reached the image provider");
  service.readCurrentImageMapPrompt = readCurrentImageMapPrompt;
  const result = await service.generateImageMapCandidates(workpieceId, generationInput);

  assert.equal(providerCalls.length, 2);
  assert.equal(paidRpcCalls.length, 0, "BYO prompt-authority fixture unexpectedly entered paid execution");
  assert.equal(providerCalls[0]?.size, "1536x1024");
  assert.equal(providerCalls[0]?.quality, "high");
  assert.equal(providerCalls[0]?.model, "gpt-image-2-2026-04-21");
  assert.equal(providerCalls[0]?.prompt, promptRevision.final_prompt);
  assert.equal(providerCalls[1]?.prompt, promptRevision.final_prompt);

  assert.equal(commitCalls.length, 4);
  assert.equal(commitCalls[0]?.input.path.includes("assets/image-map/candidates/"), true);
  assert.equal(commitCalls[1]?.input.path.includes("assets/image-map/candidates/"), true);
  assert.equal(commitCalls[2]?.input.path, "metadata.json");
  assert.equal(commitCalls[3]?.input.path, "assets/image-map/revisions/88888888-8888-4888-8888-888888888888.json");

  const candidateInserts = state.insertCalls.filter((row) => row.asset_kind === "image_map_candidate_image");
  assert.equal(candidateInserts.length, 2);
  assert.equal(candidateInserts[0]?.status, "ready");
  assert.equal(candidateInserts[0]?.ready_at, "2026-03-11T19:00:01.000Z");
  assert.equal(candidateInserts[0]?.content_hash, "hash_abc");
  assert.equal(candidateInserts[0]?.width, 1536);
  assert.equal(candidateInserts[0]?.height, 1024);
  assert.match(candidateInserts[0]?.operation_fingerprint ?? "", /^[0-9a-f]{64}$/);
  assert.match(candidateInserts[0]?.operation_id ?? "", /^[0-9a-f-]{36}:explainer$/);
  assert.equal(candidateInserts[1]?.ready_at, "2026-03-11T19:00:01.000Z");
  assert.equal(candidateInserts[0]?.metadata_json?.schema, "forge.image-map-candidate.v1");
  assert.equal(candidateInserts[0]?.metadata_json?.image_map_entry_id, "image-map-01");
  assert.equal(candidateInserts[0]?.metadata_json?.variant_label, "explainer");
  assert.equal(candidateInserts[0]?.metadata_json?.style_preset, "oil_painting");
  assert.equal(candidateInserts[1]?.metadata_json?.variant_label, "illustrative");
  assert.equal(candidateInserts[0]?.prompt, promptRevision.final_prompt);
  assert.equal(candidateInserts[0]?.metadata_json?.prompt_revision_id, promptRevision.id);
  assert.equal(candidateInserts[0]?.metadata_json?.prompt_revision, promptRevision.revision);
  assert.equal(candidateInserts[0]?.metadata_json?.prompt_content_hash, promptRevision.content_hash);
  assert.match(
    candidateInserts[0]?.path ?? "",
    new RegExp(`/image-map-01/${candidateInserts[0]?.id}-explainer\\.png$`),
  );
  assert.match(
    candidateInserts[1]?.path ?? "",
    new RegExp(`/image-map-01/${candidateInserts[1]?.id}-illustrative\\.png$`),
  );
  assert.notEqual(
    candidateInserts[0]?.path,
    `assets/image-map/candidates/${workpieceId}/image-map-01/explainer-old.png`,
    "Regenerated explainer candidates should use a fresh storage path",
  );
  assert.notEqual(
    candidateInserts[1]?.path,
    `assets/image-map/candidates/${workpieceId}/image-map-01/illustrative-old.png`,
    "Regenerated illustrative candidates should use a fresh storage path",
  );

  assert.equal(result.generated_assets.length, 2);
  assert.equal(result.generated_assets[0]?.variant_label, "explainer");
  assert.equal(result.generated_assets[1]?.variant_label, "illustrative");
  assert.equal(result.image_map.entries[0]?.candidate_assets.length, 2);
  assert.equal(result.image_map.entries[0]?.candidate_assets[0]?.variant_label, "explainer");
  assert.equal(result.image_map.entries[0]?.candidate_assets[1]?.variant_label, "illustrative");
  assert.equal(result.image_map.entries[0]?.status, "candidates_generated");
  assert.equal(result.image_map.entries[0]?.selected_asset_id, null);
  assert.equal(result.image_map.entries[0]?.style_preset, "oil_painting");
  assert.equal(result.token_balance, undefined, "Paid image settlement no longer uses the legacy postpaid token delta");

  const candidateSupersedeCall = state.updateCalls.find((row) => Array.isArray(row.id));
  assert.deepEqual([...candidateSupersedeCall.id].sort(), ["asset-old-candidate-a", "asset-old-candidate-b"]);
  assert.equal(candidateSupersedeCall?.patch?.status, "superseded");
  const imageMapSupersedeCall = state.updateCalls.find((row) => row.id === "asset-old-image-map");
  assert.equal(imageMapSupersedeCall?.patch?.status, "superseded");
});

test("TongsCommitService.generateImageMapCandidates accepts beat anchors for bullet scripts", async () => {
  const workspaceId = "12111111-1111-4111-8111-111111111111";
  const workpieceId = "23222222-2222-4222-8222-222222222222";
  const userId = "34333333-3333-4333-8333-333333333333";
  const providerCalls = [];
  const commitCalls = [];
  const { ...supabase } = createImageMapAssetSupabase();
  installPaidImageRpcMock(supabase);

  const imageProvider = {
    async generateImage(input) {
      providerCalls.push(input);
      const index = providerCalls.length;
      return {
        bytesBase64: index === 1 ? "AQID" : "BAUG",
        mimeType: "image/png",
        provider: "openai",
        providerRequestId: `req_provider_bullet_${index}`,
        providerResponseId: `resp_provider_bullet_${index}`,
        revisedPrompt: null,
        tokensUsed: 80 + index,
        usage: {
          textInputTokens: 80,
          cachedTextInputTokens: null,
          imageInputTokens: null,
          cachedImageInputTokens: null,
          imageOutputTokens: 5488,
          totalTokens: 5568,
          raw: { input_tokens: 80, output_tokens: 5488, total_tokens: 5568 },
        },
        responseEvidence: { id: `resp_provider_bullet_${index}`, usage: { input_tokens: 80, output_tokens: 5488, total_tokens: 5568 }, data: [{ b64_json: index === 1 ? "AQID" : "BAUG" }] },
      };
    },
  };

  const service = new TongsCommitService(supabase, "forge-workpieces", imageProvider);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: userId,
    created_at: "2026-03-11T17:00:00.000Z",
    updated_at: "2026-03-11T17:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-11T17:00:00.000Z",
    updated_at: "2026-03-11T17:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v2",
        spoken_beats: [
          {
            id: "beat-s1-01",
            speaker: "s1",
            format: "bullet_outline",
            order: 1,
            speaker_order: 1,
            speaker_turn: 1,
            text: "Open with crowd estimates varying widely from outlet to outlet.",
            normalized_label: "open with crowd estimates varying widely from outlet to outlet",
            cue_phrase: "crowd estimates varying widely",
          },
          {
            id: "beat-s1-02",
            speaker: "s1",
            format: "bullet_outline",
            order: 2,
            speaker_order: 2,
            speaker_turn: 1,
            text: "Police response changed after dark and that shift matters visually.",
            normalized_label: "police response changed after dark and that shift matters visually",
            cue_phrase: "police response changed after dark",
          },
        ],
        image_map: {
          entries: [
            {
              id: "image-map-01",
              anchor: "s1 beat 2: police response changed after dark",
              script_anchor: null,
              beat_anchor: {
                mode: "bullet_beat",
                beat_id: "beat-s1-02",
                speaker: "s1",
                beat_index: 2,
                speaker_order: 2,
                speaker_turn: 1,
                beat_label: "police response changed after dark",
                cue_phrase: "police response changed after dark",
                purpose: "coverage",
              },
              description: "Street-level police response after dark",
              visual_intent: "Street-level police response after dark",
              prompt_basis: "Police response changed after dark",
              style_preset: "photographic",
              intent: "cutaway",
              source_type: "stock",
              beat_order: 2,
              paragraph_beat_order: 2,
              candidate_assets: [],
              selected_asset_id: null,
              status: "mapped",
              placement_hint: null,
            },
          ],
        },
      },
    },
    file_row: { updated_at: "2026-03-11T18:30:00.000Z" },
  });
  service.commitFile = async (inputWorkpieceId, input) => {
    commitCalls.push({ inputWorkpieceId, input });
    return {
      workpiece_id: inputWorkpieceId,
      path: input.path,
      storage_key: `workpieces/${inputWorkpieceId}/${input.path}`,
      hash: "hash_bullet",
      bytes: input.path.endsWith(".png") ? 3 : 200,
      content_type: input.content_type ?? "application/octet-stream",
      manifest_hash: "manifest_hash",
      manifest_bytes: 123,
      file_row: {
        workpiece_id: inputWorkpieceId,
        path: input.path,
        file_type: input.file_type ?? "json",
        content_type: input.content_type ?? "application/octet-stream",
        bytes: input.path.endsWith(".png") ? 3 : 200,
        hash_algo: "sha256",
        hash_value: "hash_bullet",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${inputWorkpieceId}/${input.path}`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-11T19:00:00.000Z",
        updated_at: input.path === "metadata.json"
          ? "2026-03-11T19:00:00.000Z"
          : "2026-03-11T19:00:01.000Z",
      },
      manifest_row: {
        workpiece_id: inputWorkpieceId,
        path: "manifest.json",
        file_type: "manifest",
        content_type: "application/json",
        bytes: 120,
        hash_algo: "sha256",
        hash_value: "manifest_hash",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${inputWorkpieceId}/manifest.json`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-11T19:00:00.000Z",
        updated_at: "2026-03-11T19:00:00.000Z",
      },
      event: {
        id: 109,
        workpiece_id: inputWorkpieceId,
        event_name: input.event_name ?? "workpiece.file.committed",
        payload: {},
        correlation_id: null,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-11T19:00:00.000Z",
      },
    };
  };
  service.applyAiTokenDelta = async () => ({
    tokenBalance: 555,
  });
  service.runAIRequest = async (args) => {
    const executed = await args.execute();
    return {
      ...executed,
      estimatedCostUsd: 0,
      actualCostUsd: 0,
      billableTokens: 0,
      providerRequestId: executed.providerRequestId ?? null,
    };
  };

  const promptRevision = installCurrentImageMapAuthority(service, workspaceId, workpieceId);
  const result = await service.generateImageMapCandidates(workpieceId, {
    workspace_id: workspaceId,
    image_map_entry_id: "image-map-01",
    prompt_revision_id: promptRevision.id,
    prompt_revision: promptRevision.revision,
    prompt_content_hash: promptRevision.content_hash,
    confirm_spend: true,
    lane: "byo",
    user_access_token: "token_bullet",
  });

  assert.equal(providerCalls.length, 2);
  assert.equal(providerCalls[0]?.prompt, promptRevision.final_prompt);
  assert.equal(providerCalls[1]?.prompt, promptRevision.final_prompt);
  assert.equal(result.generated_assets.length, 2);
  assert.equal(result.image_map.entries[0]?.beat_anchor?.beat_id, "beat-s1-02");
  assert.equal(result.image_map.spoken_beats[1]?.id, "beat-s1-02");
  assert.equal(commitCalls[2]?.input.json?.episode?.spoken_beats?.[1]?.cue_phrase, "police response changed after dark");
  assert.equal(commitCalls[3]?.input.json?.spoken_beats?.[0]?.id, "beat-s1-01");
});

test("POST /tongs/workspaces/:id/recording-sessions dispatches createRecordingSession", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/recording-sessions",
    {
      method: "POST",
      headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
      body: JSON.stringify({
        title: "Session One",
        starts_at: "2026-03-01T10:00:00.000Z",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(calls.createRecordingSession.length, 1);
  assert.equal(calls.createRecordingSession[0].workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.createRecordingSession[0].input.title, "Session One");
  assert.equal(body.ok, true);
});

test("GET /tongs/workspaces/:id/recording-sessions dispatches listRecordingSessions", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/recording-sessions?starts_at=2026-03-01T00:00:00.000Z&limit=20",
    { headers: { "x-forge-user-authorization": "Bearer authorized_fixture" }, method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listRecordingSessions.length, 1);
  assert.equal(calls.listRecordingSessions[0].workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listRecordingSessions[0].range.starts_at, "2026-03-01T00:00:00.000Z");
  assert.equal(calls.listRecordingSessions[0].range.limit, 20);
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.sessions), true);
});

test("POST /api/recording-sessions dispatches createRecordingSessionRecord", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/api/recording-sessions", {
    method: "POST",
    headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
    body: JSON.stringify({
      workspace_id: "11111111-1111-4111-8111-111111111111",
    }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(calls.createRecordingSessionRecord.length, 1);
  assert.equal(calls.createRecordingSessionRecord[0].input.workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(typeof calls.createRecordingSessionRecord[0].input.title, "undefined");
  assert.equal(body.ok, true);
  assert.equal(body.data?.title, "Recording Session");
});

test("GET /api/recording-sessions dispatches listRecordingSessionsForPlanner", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/api/recording-sessions?workspace_id=11111111-1111-4111-8111-111111111111&limit=20",
    { headers: { "x-forge-user-authorization": "Bearer authorized_fixture" }, method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listRecordingSessionsForPlanner.length, 1);
  assert.equal(calls.listRecordingSessionsForPlanner[0].options.workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listRecordingSessionsForPlanner[0].options.limit, 20);
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.sessions), true);
});

test("GET /api/recording-sessions/:id dispatches getRecordingSessionRecord", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/api/recording-sessions/22222222-2222-4222-8222-222222222222",
    { headers: { "x-forge-user-authorization": "Bearer authorized_fixture" }, method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.getRecordingSessionRecord.length, 1);
  assert.equal(calls.getRecordingSessionRecord[0].sessionId, "22222222-2222-4222-8222-222222222222");
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.items), true);
  assert.equal(body.data?.items[0]?.position, 1);
});

test("PUT /api/recording-sessions/:id/items dispatches replaceRecordingSessionItems", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/api/recording-sessions/22222222-2222-4222-8222-222222222222/items",
    {
      method: "PUT",
      headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
      body: JSON.stringify({
        items: [
          {
            episode_id: "33333333-3333-4333-8333-333333333333",
            script_path: "script/script.md",
          },
          {
            episode_id: "44444444-4444-4444-8444-444444444444",
            script_path: "script/alt.md",
          },
        ],
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.replaceRecordingSessionItems.length, 1);
  assert.equal(calls.replaceRecordingSessionItems[0].sessionId, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.replaceRecordingSessionItems[0].input.items.length, 2);
  assert.equal(calls.replaceRecordingSessionItems[0].input.items[0].script_path, "script/script.md");
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.items), true);
  assert.equal(body.data.items[0]?.position, 1);
  assert.equal(body.data.items[1]?.position, 2);
});

test("PUT /api/recording-sessions/:id/items rejects duplicate episode_id", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/api/recording-sessions/22222222-2222-4222-8222-222222222222/items",
    {
      method: "PUT",
      headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
      body: JSON.stringify({
        items: [
          {
            episode_id: "33333333-3333-4333-8333-333333333333",
            script_path: "script/script.md",
          },
          {
            episode_id: "33333333-3333-4333-8333-333333333333",
            script_path: "script/script-2.md",
          },
        ],
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(calls.replaceRecordingSessionItems.length, 0);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "duplicate_episode");
});

test("PATCH /tongs/recording-sessions/:id dispatches updateRecordingSession", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/recording-sessions/22222222-2222-4222-8222-222222222222",
    {
      method: "PATCH",
      headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
      body: JSON.stringify({
        status: "active",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.updateRecordingSession.length, 1);
  assert.equal(calls.updateRecordingSession[0].sessionId, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.updateRecordingSession[0].patch.status, "active");
  assert.equal(body.ok, true);
});

test("POST /tongs/recording-sessions/:id/episodes dispatches attachEpisodeToSession", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/recording-sessions/22222222-2222-4222-8222-222222222222/episodes",
    {
      method: "POST",
      headers: { "x-forge-user-authorization": "Bearer authorized_fixture", "content-type": "application/json" },
      body: JSON.stringify({
        episode_id: "33333333-3333-4333-8333-333333333333",
        position: 1,
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(calls.attachEpisodeToSession.length, 1);
  assert.equal(calls.attachEpisodeToSession[0].sessionId, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.attachEpisodeToSession[0].input.episode_id, "33333333-3333-4333-8333-333333333333");
  assert.equal(body.ok, true);
});

test("GET /tongs/recording-sessions/:id/episodes dispatches listSessionEpisodes", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/recording-sessions/22222222-2222-4222-8222-222222222222/episodes",
    { headers: { "x-forge-user-authorization": "Bearer authorized_fixture" }, method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listSessionEpisodes.length, 1);
  assert.equal(calls.listSessionEpisodes[0].sessionId, "22222222-2222-4222-8222-222222222222");
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.episodes), true);
});

test("DELETE /tongs/recording-sessions/:id/episodes/:episodeId dispatches detachEpisodeFromSession", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/recording-sessions/22222222-2222-4222-8222-222222222222/episodes/33333333-3333-4333-8333-333333333333",
    { headers: { "x-forge-user-authorization": "Bearer authorized_fixture" }, method: "DELETE" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.detachEpisodeFromSession.length, 1);
  assert.equal(calls.detachEpisodeFromSession[0].sessionId, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.detachEpisodeFromSession[0].episodeId, "33333333-3333-4333-8333-333333333333");
  assert.equal(body.ok, true);
});

test("GET /tongs/workspaces/:id/sparks dispatches listWorkspaceSparks", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/sparks",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceSparks.length, 1);
  assert.equal(calls.listWorkspaceSparks[0]?.workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listWorkspaceSparks[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.sparks), true);
  assert.equal(body.data.sparks.length, 1);
  assert.equal(body.data.sparks[0]?.linked_workpiece_id, "99999999-9999-4999-8999-999999999999");
});

test("GET /tongs/workspaces/:id/sparks requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/sparks",
    { method: "GET" },
  );

  const response = await handler(request);

  assert.equal(response.status, 401);
  assert.equal(calls.listWorkspaceSparks.length, 0);
});

test("GET /tongs/workspaces/:id/ready-scripts dispatches listWorkspaceReadyScripts", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/ready-scripts",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceReadyScripts.length, 1);
  assert.equal(calls.listWorkspaceReadyScripts[0]?.workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listWorkspaceReadyScripts[0]?.options?.unrecordedOnly, undefined);
  assert.equal(calls.listWorkspaceReadyScripts[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.scripts), true);
  assert.equal(body.data.scripts.length, 1);
  assert.equal(body.data.scripts[0]?.content_category, "evergreen");
  assert.equal(body.data.scripts[0]?.primary_script_path, "script/script.md");
  assert.equal(Array.isArray(body.data.scripts[0]?.script_paths), true);
  assert.equal(body.data.scripts[0]?.marked_ready_by, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(body.data.scripts[0]?.marked_ready_at, "2026-02-21T00:00:00.000Z");
});

test("GET /tongs/workspaces/:id/episodes dispatches listWorkspaceEpisodes", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/episodes",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceEpisodes.length, 1);
  assert.equal(calls.listWorkspaceEpisodes[0]?.workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listWorkspaceEpisodes[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(calls.listWorkspaceEpisodes[0]?.options?.includeArchived, false);
  assert.equal(body.ok, true);
  assert.equal(Array.isArray(body.data?.episodes), true);
  assert.equal(body.data.episodes.length, 1);
  assert.equal(body.data.episodes[0]?.workspace_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(body.data.episodes[0]?.label, "Episode 1");
  assert.equal(body.data.episodes[0]?.archived_at, null);
});

test("GET /tongs/workspaces/:id/episodes requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/episodes",
    {
      method: "GET",
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(calls.listWorkspaceEpisodes.length, 0);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
});

test("GET /tongs/workspaces/:id/episodes?include_archived=1 enables archived rows", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/episodes?include_archived=1",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceEpisodes.length, 1);
  assert.equal(calls.listWorkspaceEpisodes[0]?.options?.includeArchived, true);
  assert.equal(body.ok, true);
});

test("GET /tongs/workspaces/:id/storage/:role dispatches listWorkspaceStorage", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/storage/recordings?prefix=2026/march&depth=2",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceStorage.length, 1);
  assert.equal(calls.listWorkspaceStorage[0]?.workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listWorkspaceStorage[0]?.role, "recordings");
  assert.equal(calls.listWorkspaceStorage[0]?.options?.prefix, "2026/march");
  assert.equal(calls.listWorkspaceStorage[0]?.options?.depth, 2);
  assert.equal(calls.listWorkspaceStorage[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.listing?.source?.kind, "cloud_canonical");
  assert.equal(body.data?.listing?.source?.root_path, "recordings/2026/march");
  assert.equal(body.data?.listing?.nodes?.[0]?.path, "recordings/session-01");
});

test("GET /tongs/workspaces/:id/storage/:role requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/storage/recordings",
    { method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(calls.listWorkspaceStorage.length, 0);
});

test("GET /tongs/workspaces/:id/canonical-recordings dispatches listWorkspaceCanonicalRecordings", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/canonical-recordings?include_archived=1",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceCanonicalRecordings.length, 1);
  assert.equal(calls.listWorkspaceCanonicalRecordings[0]?.workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listWorkspaceCanonicalRecordings[0]?.options?.includeArchived, true);
  assert.equal(calls.listWorkspaceCanonicalRecordings[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.listing?.source?.kind, "cloud_workpiece_recordings");
  assert.equal(body.data?.listing?.nodes?.[0]?.children?.[0]?.path, "workpieces/11111111-1111-4111-8111-111111111111/recordings");
});

test("GET /tongs/workspaces/:id/canonical-recordings requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/canonical-recordings",
    { method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(calls.listWorkspaceCanonicalRecordings.length, 0);
});

test("GET /tongs/workpieces/:id/storage dispatches listWorkpieceStorage", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/storage?prefix=script&depth=2",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkpieceStorage.length, 1);
  assert.equal(calls.listWorkpieceStorage[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listWorkpieceStorage[0]?.options?.prefix, "script");
  assert.equal(calls.listWorkpieceStorage[0]?.options?.depth, 2);
  assert.equal(calls.listWorkpieceStorage[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.listing?.source?.kind, "cloud_workpiece");
  assert.equal(body.data?.listing?.source?.root_path, "workpieces/11111111-1111-4111-8111-111111111111/script");
  assert.equal(body.data?.listing?.nodes?.[0]?.path, "workpieces/11111111-1111-4111-8111-111111111111/script");
});

test("GET /tongs/workpieces/:id/storage requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/storage",
    { method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(calls.listWorkpieceStorage.length, 0);
});

test("POST /tongs/workpieces/:id/archive dispatches archiveWorkpiece", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/archive",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        workspace_id: "22222222-2222-4222-8222-222222222222",
        reason: "duplicate cleanup",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.archiveWorkpiece.length, 1);
  assert.equal(calls.archiveWorkpiece[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.archiveWorkpiece[0]?.input?.workspace_id, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.archiveWorkpiece[0]?.input?.reason, "duplicate cleanup");
  assert.equal(calls.archiveWorkpiece[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.workpiece?.archived_at, "2026-03-11T14:00:00.000Z");
});

test("successful paid image submits token unit evidence required by the shared media contract", async () => {
  const supabase = { schema() { return { from() { throw new Error("Unexpected table"); } }; } };
  const calls = installPaidImageRpcMock(supabase);
  const usage = { textInputTokens: 100, cachedTextInputTokens: 20, imageInputTokens: 30, cachedImageInputTokens: 5, imageOutputTokens: 5488, totalTokens: 5643 };
  const service = new TongsCommitService(supabase, "forge-workpieces", { async generateImage() {
    return { bytesBase64: "AQID", mimeType: "image/png", provider: "openai", providerRequestId: "req-complete",
      providerResponseId: "resp-complete", revisedPrompt: null, tokensUsed: usage.totalTokens, usage,
      responseEvidence: { id: "resp-complete", data: [{ b64_json: "AQID" }], usage: {} } };
  } });
  const context = await service.executePaidImageGeneration(paidImageExecutionArgs());
  assert.equal(context.settlementBlocked, false);
  const recorded = calls.find((call) => call.name === "record_paid_media_provider_result");
  assert.deepEqual(recorded?.args.p_usage_components, [
    { component_kind: "text_input", unit_kind: "token", quantity: 100 },
    { component_kind: "cached_text_input", unit_kind: "token", quantity: 20 },
    { component_kind: "image_input", unit_kind: "token", quantity: 30 },
    { component_kind: "cached_image_input", unit_kind: "token", quantity: 5 },
    { component_kind: "image_output", unit_kind: "token", quantity: 5488 },
  ]);
});

test("POST /tongs/workpieces/:id/title updates the canonical episode label", async () => {
  const { service, calls } = mockService(); const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/title", { method: "POST", headers: { "content-type": "application/json", "x-forge-user-authorization": "Bearer user_token_abc" }, body: JSON.stringify({ workspace_id: "22222222-2222-4222-8222-222222222222", label: "Florida Oranges" }) });
  const response = await handler(request); const body = await response.json();
  assert.equal(response.status, 200); assert.equal(calls.renameWorkpiece.length, 1);
  assert.equal(calls.renameWorkpiece[0].input.label, "Florida Oranges"); assert.equal(calls.renameWorkpiece[0].options.userAccessToken, "user_token_abc");
  assert.equal(body.data.workpiece.label, "Florida Oranges");
});

test("GET /tongs/workpieces/:id/assets/:assetId/variant dispatches resolveWorkpieceAssetVariant", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/assets/22222222-2222-4222-8222-222222222222/variant?workspace_id=33333333-3333-4333-8333-333333333333&purpose=preview",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.resolveWorkpieceAssetVariant.length, 1);
  assert.equal(calls.resolveWorkpieceAssetVariant[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.resolveWorkpieceAssetVariant[0]?.input?.asset_id, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.resolveWorkpieceAssetVariant[0]?.input?.workspace_id, "33333333-3333-4333-8333-333333333333");
  assert.equal(calls.resolveWorkpieceAssetVariant[0]?.input?.purpose, "preview");
  assert.equal(calls.resolveWorkpieceAssetVariant[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.status, "resolved");
});

test("POST /tongs/workpieces/:id/archive preserves successful archive payload", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/archive",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        workspace_id: "22222222-2222-4222-8222-222222222222",
        reason: "archive for later",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.archiveWorkpiece.length, 1);
  assert.equal(body.ok, true);
  assert.equal(body.data?.workpiece?.archived_at, "2026-03-11T14:00:00.000Z");
  assert.equal(body.data?.workpiece?.archive_reason, "archive for later");
});

test("POST /tongs/workpieces/:id/restore dispatches restoreWorkpiece", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/restore",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        workspace_id: "22222222-2222-4222-8222-222222222222",
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.restoreWorkpiece.length, 1);
  assert.equal(calls.restoreWorkpiece[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.restoreWorkpiece[0]?.input?.workspace_id, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls.restoreWorkpiece[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.workpiece?.archived_at, null);
});

test("GET /tongs/workspaces/:id/ready-scripts?unrecorded=1 ignores unrecorded filter", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/ready-scripts?unrecorded=1",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceReadyScripts.length, 1);
  assert.equal(calls.listWorkspaceReadyScripts[0]?.workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.listWorkspaceReadyScripts[0]?.options?.unrecordedOnly, undefined);
  assert.equal(calls.listWorkspaceReadyScripts[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
});

test("GET /tongs/workspaces/:id/ready-scripts?include_hidden=1 enables hidden queue rows", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/ready-scripts?include_hidden=1",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceReadyScripts.length, 1);
  assert.equal(calls.listWorkspaceReadyScripts[0]?.options?.includeHidden, true);
  assert.equal(body.ok, true);
  assert.equal(body.data.scripts[0]?.queue_rank, 0);
  assert.equal(body.data.scripts[0]?.hidden_at, null);
  assert.equal(body.data.scripts[0]?.hidden_by, null);
});

test("GET /tongs/workspaces/:id/ready-scripts forwards x-forge-user-authorization token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/ready-scripts",
    {
      method: "GET",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_123",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.listWorkspaceReadyScripts.length, 1);
  assert.equal(calls.listWorkspaceReadyScripts[0]?.options?.userAccessToken, "user_token_123");
  assert.equal(body.ok, true);
});

test("GET /tongs/workspaces/:id/ready-scripts requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/ready-scripts",
    { method: "GET" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(typeof body.error?.request_id, "string");
  assert.equal(calls.listWorkspaceReadyScripts.length, 0);
});

test("DELETE /tongs/workpieces/:id/ready-script dispatches deleteReadyScript", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/ready-script?path=script%2Fscript.md",
    {
      method: "DELETE",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.deleteReadyScript.length, 1);
  assert.equal(calls.deleteReadyScript[0]?.workpieceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.deleteReadyScript[0]?.path, "script/script.md");
  assert.equal(calls.deleteReadyScript[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
  assert.equal(body.data?.deleted, true);
  assert.equal(body.data?.path, "script/script.md");
  assert.equal(body.data?.already_deleted, false);
  assert.equal(body.data?.removed_session_item_count, 0);
  assert.equal(body.data?.ready_meta_deleted, true);
  assert.equal(Array.isArray(body.data?.warnings), true);
});

test("POST /tongs/workspaces/:id/ready-queue-state dispatches updateWorkspaceReadyQueueState", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/ready-queue-state",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
      body: JSON.stringify({
        entries: [
          {
            workpiece_id: "22222222-2222-4222-8222-222222222222",
            queue_rank: 0,
          },
          {
            workpiece_id: "33333333-3333-4333-8333-333333333333",
            hidden: true,
          },
        ],
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.updateWorkspaceReadyQueueState.length, 1);
  assert.equal(calls.updateWorkspaceReadyQueueState[0]?.workspaceId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls.updateWorkspaceReadyQueueState[0]?.options?.userAccessToken, "user_token_abc");
  assert.deepEqual(calls.updateWorkspaceReadyQueueState[0]?.input?.entries, [
    {
      workpiece_id: "22222222-2222-4222-8222-222222222222",
      queue_rank: 0,
    },
    {
      workpiece_id: "33333333-3333-4333-8333-333333333333",
      hidden: true,
    },
  ]);
  assert.equal(body.ok, true);
  assert.equal(body.data?.updated_count, 2);
  assert.equal(body.data?.deleted_count, 0);
});

test("POST /tongs/workspaces/:id/ready-queue-state requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workspaces/11111111-1111-4111-8111-111111111111/ready-queue-state",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        entries: [{ workpiece_id: "22222222-2222-4222-8222-222222222222", hidden: true }],
      }),
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(calls.updateWorkspaceReadyQueueState.length, 0);
});

test("TongsCommitService.listWorkspaceReadyScripts hides hidden and archived queue rows by default and ignores orphan queue state", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const otherWorkspaceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceA = "11111111-1111-4111-8111-111111111111";
  const workpieceB = "22222222-2222-4222-8222-222222222222";
  const workpieceC = "33333333-3333-4333-8333-333333333333";
  const workpieceD = "44444444-4444-4444-8444-444444444444";

  const { state, ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Ready Alpha",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
      {
        id: workpieceB,
        workspace_id: workspaceId,
        label: "Ready Beta",
        updated_at: "2026-03-08T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
      {
        id: workpieceC,
        workspace_id: workspaceId,
        label: "Ready Gamma",
        updated_at: "2026-03-07T10:00:00.000Z",
        created_at: "2026-03-01T08:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
      {
        id: workpieceD,
        workspace_id: workspaceId,
        label: "Ready Delta",
        updated_at: "2026-03-06T10:00:00.000Z",
        created_at: "2026-03-01T07:00:00.000Z",
        archived_at: "2026-03-10T15:00:00.000Z",
        archived_by: viewerId,
        archive_reason: "sent back to archive",
      },
    ],
    files: [
      {
        workpiece_id: workpieceA,
        path: "script/script.md",
        updated_at: "2026-03-09T10:30:00.000Z",
        created_at: "2026-03-09T10:00:00.000Z",
      },
      {
        workpiece_id: workpieceB,
        path: "scripts/script.anvil.txt",
        updated_at: "2026-03-08T10:30:00.000Z",
        created_at: "2026-03-08T10:00:00.000Z",
      },
      {
        workpiece_id: workpieceD,
        path: "script/script.md",
        updated_at: "2026-03-06T10:30:00.000Z",
        created_at: "2026-03-06T10:00:00.000Z",
      },
    ],
    readyMeta: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-09T10:30:00.000Z",
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceB,
        script_path: "scripts/script.anvil.txt",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-08T10:30:00.000Z",
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceD,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-06T10:30:00.000Z",
      },
    ],
    queueState: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        queue_rank: 5,
        hidden_at: null,
        hidden_by: null,
        updated_at: "2026-03-10T12:00:00.000Z",
        updated_by: viewerId,
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceB,
        queue_rank: 0,
        hidden_at: "2026-03-10T12:30:00.000Z",
        hidden_by: viewerId,
        updated_at: "2026-03-10T12:30:00.000Z",
        updated_by: viewerId,
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceC,
        queue_rank: 99,
        hidden_at: null,
        hidden_by: null,
        updated_at: "2026-03-10T13:00:00.000Z",
        updated_by: viewerId,
      },
      {
        workspace_id: otherWorkspaceId,
        workpiece_id: workpieceA,
        queue_rank: 0,
        hidden_at: "2026-03-09T00:00:00.000Z",
        hidden_by: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        updated_at: "2026-03-09T00:00:00.000Z",
        updated_by: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });
  service.readCanonicalImageMapProjection = async () => null;

  const result = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.length, 1);
  assert.equal(result[0]?.workpiece_id, workpieceA);
  assert.equal(result[0]?.queue_rank, 5);
  assert.equal(result[0]?.hidden_at, null);
  assert.equal(result[0]?.hidden_by, null);
  assert.equal(result[0]?.primary_script_path, "script/script.md");
  assert.deepEqual(result[0]?.script_paths, ["script/script.md"]);
  assert.equal(result.some((row) => row.workpiece_id === workpieceB), false);
  assert.equal(result.some((row) => row.workpiece_id === workpieceC), false);
  assert.equal(result.some((row) => row.workpiece_id === workpieceD), false);
  assert.equal(state.queueStateRows.length, 4);
});

test("TongsCommitService.listWorkspaceEpisodes returns workspace-scoped summaries ordered by freshness", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const otherWorkspaceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        workspace_id: workspaceId,
        label: "Newest Episode",
        updated_at: "2026-03-10T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        workspace_id: workspaceId,
        label: "Older Episode",
        updated_at: "2026-03-08T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
        archived_at: "2026-03-11T09:00:00.000Z",
        archived_by: viewerId,
        archive_reason: "duplicate cleanup",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        workspace_id: otherWorkspaceId,
        label: "Other Workspace Episode",
        updated_at: "2026-03-11T10:00:00.000Z",
        created_at: "2026-03-01T08:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
    ],
    files:[{workpiece_id:"11111111-1111-4111-8111-111111111111",path:"recordings/legacy-sealed.webm",bytes:4096,hash_algo:"sha256",hash_value:"a".repeat(64),storage_bucket:"forge-workpieces",storage_key:"workpieces/11111111-1111-4111-8111-111111111111/recordings/legacy-sealed.webm"}],
    canonicalRows: [{
      workspace_id:workspaceId,source_kind:null,source_authority_id:null,media_signature:null,
      id: "44444444-4444-4444-8444-444444444444",
      workpiece_id: "11111111-1111-4111-8111-111111111111",
      status: "sealed",
      media_id: "capture-session:55555555-5555-4555-8555-555555555555",
      media_path: "recordings/legacy-sealed.webm",
      media_content_type: "video/webm",
      media_bytes: 4096,
      media_duration_ms: 20_000,
      sealed_at: "2026-03-10T09:00:00.000Z",
    }],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceEpisodes(workspaceId, {
    userAccessToken: "viewer_token",
  });

  assert.deepEqual(
    result.map((row) => row.id),
    [
      "11111111-1111-4111-8111-111111111111",
    ],
  );
  assert.equal(result[0]?.workspace_id, workspaceId);
  assert.equal(result[0]?.label, "Newest Episode");
  assert.equal(result[0]?.recorded, true);
  assert.equal(result[0]?.latest_kept_take, null);
  assert.equal(result[0]?.canonical_recording?.media_path, "recordings/legacy-sealed.webm");
  assert.equal(result.some((row) => row.workspace_id === otherWorkspaceId), false);
  assert.equal(result.some((row) => row.archived_at != null), false);
});

test("TongsCommitService.listWorkspaceEpisodes includes archived rows when requested", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        workspace_id: workspaceId,
        label: "Active Episode",
        updated_at: "2026-03-10T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        workspace_id: workspaceId,
        label: "Archived Episode",
        updated_at: "2026-03-11T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
        archived_at: "2026-03-11T09:00:00.000Z",
        archived_by: viewerId,
        archive_reason: "cleanup",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceEpisodes(workspaceId, {
    userAccessToken: "viewer_token",
    includeArchived: true,
  });

  assert.deepEqual(
    result.map((row) => row.id),
    [
      "22222222-2222-4222-8222-222222222222",
      "11111111-1111-4111-8111-111111111111",
    ],
  );
  assert.equal(result[0]?.archived_at, "2026-03-11T09:00:00.000Z");
});

test("TongsCommitService.listWorkspaceEpisodes excludes deleted tombstones even when archived rows are requested", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        workspace_id: workspaceId,
        label: "Archived Episode",
        updated_at: "2026-03-11T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        archived_at: "2026-03-11T09:00:00.000Z",
        archived_by: viewerId,
        archive_reason: "cleanup",
        deleted_at: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        workspace_id: workspaceId,
        label: "Deleted Tombstone",
        updated_at: "2026-03-12T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
        archived_at: "2026-03-12T09:00:00.000Z",
        archived_by: viewerId,
        archive_reason: "deleted:full_delete",
        deleted_at: "2026-03-12T09:01:00.000Z",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceEpisodes(workspaceId, {
    userAccessToken: "viewer_token",
    includeArchived: true,
  });

  assert.deepEqual(
    result.map((row) => row.id),
    ["11111111-1111-4111-8111-111111111111"],
  );
});

test("TongsCommitService.archiveWorkpiece marks episode archived in-place", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const editorId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const events = [];

  const { state, ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceId,
        workspace_id: workspaceId,
        label: "Archivable Episode",
        updated_at: "2026-03-10T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
    ],
    events,
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });

  const archived = await service.archiveWorkpiece(workpieceId, {
    workspace_id: workspaceId,
    reason: "duplicate cleanup",
  }, {
    userAccessToken: "editor_token",
  });

  assert.ok(archived.archived_at);
  assert.equal(archived.archive_reason, "duplicate cleanup");
  assert.equal(state.readyMetaRows.length, 0);
  assert.equal(events.length, 0);
});

test("TongsCommitService.deleteWorkpiece requires archived episode state", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const editorId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceId = "11111111-1111-4111-8111-111111111111";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceId,
        workspace_id: workspaceId,
        label: "Delete Guard Episode",
        updated_at: "2026-03-10T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });

  await assert.rejects(
    service.deleteWorkpiece(workpieceId, {
      workspace_id: workspaceId,
      deletion_mode: "delete_keep_performance",
    }, {
      userAccessToken: "editor_token",
    }),
    (error) => {
      assert.equal(error?.status, 409);
      assert.equal(error?.code, "archive_required");
      assert.equal(error?.message, "Archive this episode before deleting it.");
      return true;
    },
  );
});

test("TongsCommitService.restoreWorkpiece clears readiness but preserves scripts and planner history", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const editorId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const events = [];
  const scriptFiles = [
    ["script/script.md", "script/publications/saved-operation/script.md"],
    ["scripts/script.source.md", "scripts/script.source.md"],
    ["scripts/script.anvil.txt", "scripts/script.anvil.txt"],
    ["script/script.published.md", "script/script.published.md"],
  ].map(([path, key]) => ({
    workpiece_id: workpieceId, path,
    updated_at: "2026-03-10T10:30:00.000Z", created_at: "2026-03-10T10:00:00.000Z",
    file_type: "script_markdown", content_type: "text/markdown; charset=utf-8",
    bytes: Buffer.byteLength(path), hash_algo: "sha256", hash_value: registryJsonSha256(path),
    storage_bucket: "forge-workpieces", storage_key: `workpieces/${workpieceId}/${key}`,
  }));

  const { state, ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceId,
        workspace_id: workspaceId,
        label: "Restorable Ready Episode",
        updated_at: "2026-03-10T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
        archived_at: "2026-03-11T09:00:00.000Z",
        archived_by: editorId,
        archive_reason: "pause work",
      },
    ],
    files: scriptFiles,
    readyMeta: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        script_path: "script/script.md",
        marked_ready_by: editorId,
        marked_ready_at: "2026-03-10T10:30:00.000Z",
      },
    ],
    events,
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });
  supabase.storage.from = () => assert.fail("Restoring readiness must never touch Storage");
  service.publishManifest = async () => assert.fail("Restoring readiness must not rewrite the manifest");

  const beforeRestore = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "editor_token",
  });
  assert.equal(beforeRestore.length, 0, "Archived workpieces are excluded before restore");

  const restored = await service.restoreWorkpiece(workpieceId, {
    workspace_id: workspaceId,
  }, {
    userAccessToken: "editor_token",
  });

  assert.equal(restored.archived_at, null);
  assert.deepEqual(state.fileRows, scriptFiles, "Restore must preserve every script, registry hash and key");
  assert.equal(state.readyMetaRows.some((row) => row.workpiece_id === workpieceId), false);

  const afterRestore = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "editor_token",
  });
  assert.deepEqual(afterRestore, [], "Restore should not silently reinstate Ready candidacy");

  assert.equal(events.at(-1)?.event_name, "hearth.workpiece.restored.v1");
  assert.deepEqual(events.at(-1)?.payload?.cleared_ready_paths, ["script/script.md"]);
  assert.equal(events.at(-1)?.payload?.ready_revalidation_required, true);
});

test("A stale restore cannot change an active or deleted episode or clear its readiness", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "11111111-1111-4111-8111-111111111111";
  const at = "2026-03-10T10:00:00.000Z";
  for (const state of [
    { archived_at: null, lifecycle_state: "active" },
    { archived_at: at, deleted_at: at },
    { archived_at: at, archive_reason: "deleted:delete_keep_performance" },
  ]) {
    const episodes = [{ id, workspace_id, created_at: at, updated_at: at, ...state }];
    const original = structuredClone(episodes);
    const events = [];
    const db = createReadyQueueSupabase({ episodes, events });
    const service = new TongsCommitService(db, "forge-workpieces", null);
    service.getWorkspaceOrThrow = async () => ({ id: workspace_id });
    service.assertWorkspaceRoleFromAccessToken = async (ws, role, token) => {
      assert.deepEqual([ws, role, token], [workspace_id, "editor", "fixture"]);
      return { userId: "editor", role };
    };
    service.clearReadyEligibilityOnRestore = async () => assert.fail("Readiness must be preserved");
    await assert.rejects(
      service.restoreWorkpiece(id, { workspace_id }, { userAccessToken: "fixture" }),
      { status: 409, code: "restore_target_changed" },
    );
    assert.deepEqual(episodes, original);
    assert.deepEqual(events, []);
  }
});

test("Restore refuses an episode changed between the eligibility read and the lifecycle update", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "11111111-1111-4111-8111-111111111111";
  const at = "2026-03-10T10:00:00.000Z";
  const later = "2026-03-11T10:00:00.000Z";
  for (const change of [{ archived_at: null }, { updated_at: later }, { deleted_at: later }]) {
    const episodes = [{ id, workspace_id, created_at: at, updated_at: at, archived_at: at }];
    const events = [];
    const db = createReadyQueueSupabase({ episodes, events });
    const service = new TongsCommitService(db, "forge-workpieces", null);
    service.getWorkspaceOrThrow = async () => ({ id: workspace_id });
    service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "editor", role: "editor" });
    const otherWriter = { ...episodes[0], ...change };
    service.clearReadyEligibilityOnRestore = async () => {
      episodes[0] = { ...otherWriter };
      return { clearedPaths: [], clearedReadyMetaCount: 0, warnings: [] };
    };
    await assert.rejects(service.restoreWorkpiece(id, { workspace_id }, { userAccessToken: "fixture" }),
      { status: 409, code: "restore_target_changed" });
    assert.deepEqual(episodes, [otherWriter]);
    assert.deepEqual(events, []);
  }
});

test("TongsCommitService.getWorkpieceImageMap returns normalized semantic entries plus current asset summary", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const { ...supabase } = createImageMapAssetSupabase({
    assets: [
      {
        id: "asset-current",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: "assets/image-map/image-map.v1.json",
        mime_type: "application/json",
        bytes: 123,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
        provider: "hearth",
        provider_request_id: null,
        request_id: "req-current",
        prompt: null,
        created_by: viewerId,
        created_at: "2026-03-10T16:00:00.000Z",
        updated_at: "2026-03-10T16:00:00.000Z",
        asset_kind: "image_map_json",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map.v1",
          entry_count: 1,
        },
        supersedes_asset_id: null,
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.readCanonicalImageMapProjection = async () => null;
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      episode: {
        schema: "forge.episode.package.v2",
        image_map: {
          entries: [
            {
              id: "image-map-01",
              anchor: "s1:p1#sent1",
              script_anchor: {
                section_id: "s1",
                paragraph_id: "s1:p1",
                paragraph_order: 1,
                sentence_start: 1,
                sentence_end: 1,
                char_start: 0,
                char_end: 18,
                span_text: "wide city skyline",
                speaker_block_id: null,
              },
              description: "wide city skyline",
              visual_intent: "wide city skyline",
              prompt_basis: "wide city skyline",
              intent: "broll",
              source_type: "script",
              beat_order: 1,
              paragraph_beat_order: 1,
              candidate_assets: [],
              selected_asset_id: null,
              status: "mapped",
              placement_hint: "after-hook",
            },
          ],
        },
      },
    },
    file_row: { updated_at: "2026-03-10T15:59:00.000Z" },
  });

  const result = await service.getWorkpieceImageMap(workpieceId, {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.image_map.workpiece_id, workpieceId);
  assert.equal(result.image_map.workspace_id, workspaceId);
  assert.equal(result.image_map.authority_source, "legacy");
  assert.equal(result.image_map.provenance_state, "provenance_unknown");
  assert.equal(result.image_map.metadata_updated_at, "2026-03-10T15:59:00.000Z");
  assert.equal(result.image_map.entries.length, 1);
  assert.equal(result.image_map.entries[0]?.source_type, "stock");
  assert.equal(result.image_map.entries[0]?.script_anchor?.paragraph_id, "s1:p1");
  assert.equal(result.image_map.entries[0]?.beat_order, 1);
  assert.equal(result.asset?.asset_kind, "image_map_json");
  assert.equal(result.asset?.metadata_json.entry_count, 1);
});

test("TongsCommitService.readCanonicalImageMapProjection returns typed 503 when canonical infrastructure is unavailable", async () => {
  const service = new TongsCommitService({
    schema(schemaName) {
      assert.equal(schemaName, "tongs");
      return {
        from(tableName) {
          if (tableName !== "workpiece_image_map_sequences") {
            throw new Error(`Unexpected table: ${tableName}`);
          }
          return {
            select() {
              return {
                eq() {
                  return this;
                },
                async maybeSingle() {
                  return {
                    data: null,
                    error: {
                      code: "42P01",
                      message: "relation \"tongs.workpiece_image_map_sequences\" does not exist",
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  }, "forge-workpieces", null);

  await assert.rejects(
    () => service.readCanonicalImageMapProjection(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "11111111-1111-4111-8111-111111111111",
    ),
    (error) => {
      assert.equal(error?.status, 503);
      assert.equal(error?.code, "canonical_image_map_authority_unavailable");
      assert.equal(error?.message, "Canonical image-map authority is unavailable.");
      assert.equal(error?.details ?? null, null);
      return true;
    },
  );
});

test("TongsCommitService.getCanonicalScriptApproval returns typed 503 when canonical authority infrastructure is unavailable", async () => {
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const service = new TongsCommitService({
    schema(schemaName) {
      assert.equal(schemaName, "tongs");
      return {
        from(tableName) {
          if (tableName === "episodes") return {select(columns){assert.equal(columns,"workspace_id");return {eq(field,id){assert.equal(field,"id");assert.equal(id,workpieceId);return {async maybeSingle(){return {data:{workspace_id:workspaceId},error:null};}};}};}};
          if (tableName !== "workpiece_script_approval_sequences") {
            throw new Error(`Unexpected table: ${tableName}`);
          }
          return {
            select() {
              return {
                eq() {
                  return this;
                },
                async maybeSingle() {
                  return {
                    data: null,
                    error: {
                      code: "42P01",
                      message: "relation \"tongs.workpiece_script_approval_sequences\" does not exist",
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  }, "forge-workpieces", null);

  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
    archived_at: null,
    archived_by: null,
    archive_reason: null,
  });
  service.assertWorkspaceRole = async () => ({ userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", role: "viewer" });

  await assert.rejects(
    () => service.getCanonicalScriptApproval(workpieceId, { userAccessToken: "viewer_token" }),
    (error) => {
      assert.equal(error?.status, 503);
      assert.equal(error?.code, "canonical_script_approval_authority_unavailable");
      assert.equal(error?.message, "Canonical script-approval authority is unavailable.");
      return true;
    },
  );
});

test("TongsCommitService.getWorkpieceVisualPackage returns Hammer-ready ordering plus selected asset retrieval info", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const { ...supabase } = createImageMapAssetSupabase({
    assets: [
      {
        id: "asset-current",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: "assets/image-map/image-map.v1.json",
        mime_type: "application/json",
        bytes: 123,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
        provider: "hearth",
        provider_request_id: null,
        request_id: "req-current",
        prompt: null,
        created_by: viewerId,
        created_at: "2026-03-10T16:00:00.000Z",
        updated_at: "2026-03-10T16:00:00.000Z",
        asset_kind: "image_map_json",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map.v1",
          entry_count: 2,
        },
        supersedes_asset_id: null,
      },
      {
        id: "candidate-01",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: `assets/image-map/candidates/${workpieceId}/image-map-01/explainer.png`,
        mime_type: "image/png",
        bytes: 4567,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/candidates/${workpieceId}/image-map-01/explainer.png`,
        provider: "openai",
        provider_request_id: "req-provider-01",
        request_id: "req-local-01",
        prompt: "Prompt explainer",
        created_by: viewerId,
        created_at: "2026-03-10T16:01:00.000Z",
        updated_at: "2026-03-10T16:01:00.000Z",
        asset_kind: "image_map_candidate_image",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map-candidate.v1",
          image_map_entry_id: "image-map-01",
          visual_mode: "comparison",
          variant_label: "explainer",
          beat_order: 1,
          paragraph_beat_order: 1,
        },
        supersedes_asset_id: null,
      },
    ],
    referencePackage: {
      clips: [{
        opportunity_id: "reference-opportunity-1", opportunity_revision_id: "reference-opportunity-revision-2", opportunity_revision: 2,
        plan_revision_id: "reference-plan-1", plan_revision: 1, placement_hint: "during-breakfast-line", duration_target_ms: 7000,
        script_anchor: { span_text: "Breakfast in America came with Florida orange juice." }, media_range: { start_ms: 1200, end_ms: 8200 },
        source_revision_id: "source-revision-1", source_revision: 1, source_link_revision_id: "source-link-revision-1", source_link_revision: 1,
        candidate_revision_id: "reference-candidate-revision-1", candidate_revision: 1, asset_id: "reference-video-1", asset_content_hash: "b".repeat(64),
        asset_path: "assets/reference-clips/breakfast.webm", storage_bucket: "forge-workpieces", storage_key: "workpieces/episode/assets/reference-clips/breakfast.webm",
        mime_type: "video/webm", duration_ms: 75720, poster_asset_id: "reference-poster-1",
        rights: { rights_basis: "public_domain", rights_holder: "State Library and Archives of Florida" },
        provenance: { source_url: "https://commons.wikimedia.org/example.webm", acquisition_type: "external_fetch" },
      }],
    },
    brollPlan: {
      plan_revision: { id: "broll-plan-1", revision: 1 },
      beats: [{
        membership: { ordinal: 1 },
        beat_revision: {
          id: "broll-beat-revision-1", beat_id: "broll-beat-1", revision: 1,
          context_focus: "Orange growers moved farther south in Florida.", placement_hint: "after-sentence",
          duration_target_ms: 5000, narrative_purpose: "Show geographic movement", trim_guidance_json: { preferred_in_ms: 200 },
          canonical_anchor_assessment: { state: "verified", exact_anchor: { section_id: "s2", paragraph_id: "s2:p1", paragraph_order: 2, sentence_start: 1, sentence_end: 1, char_start: 0, char_end: 45, span_text: "Orange growers moved farther south in Florida." } },
        },
        prompt_revision: { id: "broll-prompt-1", revision: 2, content_hash: "a".repeat(64) },
        selected_candidate_revision: {
          id: "broll-candidate-revision-1", asset_id: "broll-video-1", asset_path: "assets/broll/south.mp4",
          storage_bucket: "forge-workpieces", storage_key: "workpieces/episode/assets/broll/south.mp4",
          mime_type: "video/mp4", provider: "openai", source_kind: "generated", created_at: "2026-03-10T16:02:00.000Z", license_json: { license: "provider" },
        },
      }],
    },
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });
  service.loadManifestOrDefault = async () => {
    const manifest = createManifestFixture(workpieceId, workspaceId);
    manifest.pointers.script_primary = "script/script.md";
    manifest.files["script/script.md"] = {
      type: "script",
      content_type: "text/markdown; charset=utf-8",
      bytes: 321,
      hash: {
        algo: "sha256",
        value: "hash-script",
      },
      written_by: {
        tool: "hearth",
        tool_version: "0.0.0",
        lane: "forge-managed",
      },
      updated_at: "2026-03-10T15:58:00.000Z",
    };
    return manifest;
  };
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      episode: {
        schema: "forge.episode.package.v2",
        image_map: {
          entries: [
            {
              id: "image-map-02",
              anchor: "s1:p1#sent2",
              script_anchor: {
                section_id: "s1",
                paragraph_id: "s1:p1",
                paragraph_order: 1,
                sentence_start: 2,
                sentence_end: 2,
                char_start: 28,
                char_end: 55,
                span_text: "The skyline held at dawn.",
                speaker_block_id: null,
              },
              description: "The skyline held at dawn.",
              visual_intent: "wide skyline hold",
              prompt_basis: "wide skyline hold",
              intent: "broll",
              source_type: "stock",
              beat_order: 2,
              paragraph_beat_order: 2,
              candidate_assets: [],
              selected_asset_id: null,
              status: "mapped",
              placement_hint: "after-scene",
            },
            {
              id: "image-map-01",
              anchor: "s1:p1#sent1",
              script_anchor: {
                section_id: "s1",
                paragraph_id: "s1:p1",
                paragraph_order: 1,
                sentence_start: 1,
                sentence_end: 1,
                char_start: 0,
                char_end: 27,
                span_text: "Jackson faced overwhelming odds.",
                speaker_block_id: null,
              },
              description: "Jackson faced overwhelming odds.",
              visual_intent: "Strategic troop comparison",
              prompt_basis: "Strategic troop comparison near New Orleans",
              intent: "broll",
              source_type: "ai",
              beat_order: 1,
              paragraph_beat_order: 1,
              candidate_assets: [
                {
                  asset_id: "candidate-01",
                  path: `assets/image-map/candidates/${workpieceId}/image-map-01/explainer.png`,
                  variant_label: "explainer",
                  visual_mode: "comparison",
                  mime_type: "image/png",
                },
              ],
              selected_asset_id: "candidate-01",
              status: "selected",
              placement_hint: null,
            },
          ],
        },
      },
    },
    file_row: { updated_at: "2026-03-10T15:59:00.000Z" },
  });

  const result = await service.getWorkpieceVisualPackage(workpieceId, {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.workspace_id, workspaceId);
  assert.equal(result.workpiece_id, workpieceId);
  assert.equal(result.script_path, "script/script.md");
  assert.equal(result.script_updated_at, "2026-03-10T15:58:00.000Z");
  assert.equal(result.image_map_updated_at, "2026-03-10T15:59:00.000Z");
  assert.equal(result.image_map_asset_updated_at, "2026-03-10T16:00:00.000Z");
  assert.equal(result.visuals.length, 4);
  assert.equal(result.visuals[0]?.entry_id, "image-map-01");
  assert.equal(result.visuals[0]?.visual_mode, "comparison");
  assert.equal(result.visuals[0]?.selected_asset?.asset_id, "candidate-01");
  assert.equal(result.visuals[0]?.selected_asset?.storage_key.endsWith("/image-map-01/explainer.png"), true);
  assert.equal(result.visuals[1]?.entry_id, "image-map-02");
  assert.equal(result.visuals[1]?.selected_asset, null);
  assert.equal(result.visuals[2]?.asset_class, "reference_clip");
  assert.equal(result.visuals[2]?.selected_asset?.mime_type, "video/webm");
  assert.equal(result.visuals[2]?.reference_clip_evidence?.source_revision_id, "source-revision-1");
  assert.equal(result.visuals[2]?.reference_clip_evidence?.rights?.rights_basis, "public_domain");
  assert.equal(result.visuals[2]?.reference_clip_evidence?.provenance?.acquisition_type, "external_fetch");
  assert.equal(result.visuals[3]?.asset_class, "broll");
  assert.equal(result.visuals[3]?.selected_asset?.path, "assets/broll/south.mp4");
  assert.equal(result.visuals[3]?.script_anchor?.paragraph_id, "s2:p1");
  assert.equal(result.visuals[3]?.broll_evidence?.prompt_revision_id, "broll-prompt-1");
});

test("TongsCommitService.saveWorkpieceImageMap writes metadata and reuses matching immutable image-map evidence", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const commitCalls = [];
  const { state, ...supabase } = createImageMapAssetSupabase({
    assets: [
      {
        id: "asset-old",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: "assets/image-map/image-map.v1.json",
        mime_type: "application/json",
        bytes: 111,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
        provider: "hearth",
        provider_request_id: null,
        request_id: "req-old",
        prompt: null,
        created_by: editorId,
        created_at: "2026-03-10T15:00:00.000Z",
        updated_at: "2026-03-10T15:00:00.000Z",
        asset_kind: "image_map_json",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map.v1",
          entry_count: 1,
        },
        supersedes_asset_id: null,
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v3",
        thumbnail: {
          authority_version: "forge.thumbnail-authority.v3",
          creative_strategies: [{ id: "strategy-preserved" }],
          concept_revisions: [{ concept_revision_id: "concept-preserved" }],
          render_recipes: [{ id: "recipe-preserved", revision: 3 }],
          launch_variant_revisions: [{ launch_variant_id: "launch-preserved", revision: 2 }],
          candidate_sets: [{ candidate_set_id: "set-preserved", revision: 4 }],
          active_candidate_set_id: "set-preserved",
        },
        image_map: {
          entries: [],
        },
      },
    },
    file_row: { updated_at: "2026-03-10T15:30:00.000Z" },
  });
  service.commitFile = async (targetWorkpieceId, input) => {
    commitCalls.push({ targetWorkpieceId, input });
    return {
      workpiece_id: targetWorkpieceId,
      path: input.path,
      storage_key: `workpieces/${targetWorkpieceId}/${input.path}`,
      hash: "hash-file",
      bytes: input.path === "metadata.json" ? 222 : 333,
      content_type: input.content_type || "application/json",
      manifest_hash: "hash-manifest",
      manifest_bytes: 456,
      file_row: {
        workpiece_id: targetWorkpieceId,
        path: input.path,
        file_type: "json",
        content_type: input.content_type || "application/json",
        bytes: input.path === "metadata.json" ? 222 : 333,
        hash_algo: "sha256",
        hash_value: "hash-file",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${targetWorkpieceId}/${input.path}`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-10T16:05:00.000Z",
        updated_at: input.path === "metadata.json"
          ? "2026-03-10T16:05:00.000Z"
          : "2026-03-10T16:05:01.000Z",
      },
      manifest_row: {
        workpiece_id: targetWorkpieceId,
        path: "manifest.json",
        file_type: "manifest",
        content_type: "application/json",
        bytes: 456,
        hash_algo: "sha256",
        hash_value: "hash-manifest",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${targetWorkpieceId}/manifest.json`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-10T16:05:00.000Z",
        updated_at: "2026-03-10T16:05:00.000Z",
      },
      event: {
        id: 900,
        workpiece_id: targetWorkpieceId,
        event_name: input.event_name || "workpiece.file.committed",
        payload: {},
        correlation_id: "corr-123",
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-10T16:05:00.000Z",
      },
    };
  };

  const result = await service.saveWorkpieceImageMap(
    workpieceId,
    {
      workspace_id: workspaceId,
      entries: [
        {
          id: "image-map-01",
          anchor: "s1:p1#sent1",
          script_anchor: {
            section_id: "s1",
            paragraph_id: "s1:p1",
            paragraph_order: 1,
            sentence_start: 1,
            sentence_end: 1,
            char_start: 0,
            char_end: 18,
            span_text: "wide city skyline",
            speaker_block_id: null,
          },
          description: "wide city skyline",
          visual_intent: "wide city skyline",
          prompt_basis: "wide city skyline",
          intent: "broll",
          source_type: "stock",
          beat_order: 1,
          paragraph_beat_order: 1,
          candidate_assets: [],
          selected_asset_id: null,
          status: "mapped",
          placement_hint: "after-hook",
        },
      ],
      spoken_beats: [
        {
          id: "beat-s1-01",
          speaker: "s1",
          format: "bullet_outline",
          order: 1,
          speaker_order: 1,
          speaker_turn: 1,
          text: "Open with the skyline establishing shot.",
          normalized_label: "open with the skyline establishing shot",
          cue_phrase: "Open with the skyline",
        },
      ],
      expected_metadata_updated_at: "2026-03-10T15:30:00.000Z",
    },
    { userAccessToken: "editor_token" },
  );

  assert.equal(commitCalls.length, 2);
  assert.equal(commitCalls[0]?.input.path, "metadata.json");
  assert.equal(commitCalls[1]?.input.path, "assets/image-map/image-map.v1.json");
  assert.equal(commitCalls[0]?.input.json?.episode?.image_map?.entries?.length, 1);
  assert.equal(commitCalls[0]?.input.json?.episode?.image_map?.entries?.[0]?.script_anchor?.paragraph_id, "s1:p1");
  assert.equal(commitCalls[0]?.input.json?.episode?.spoken_beats?.[0]?.id, "beat-s1-01");
  assert.equal(commitCalls[0]?.input.json?.episode?.schema, "forge.episode.package.v3");
  assert.equal(commitCalls[0]?.input.json?.episode?.thumbnail?.creative_strategies?.[0]?.id, "strategy-preserved");
  assert.equal(commitCalls[0]?.input.json?.episode?.thumbnail?.concept_revisions?.[0]?.concept_revision_id, "concept-preserved");
  assert.equal(commitCalls[0]?.input.json?.episode?.thumbnail?.render_recipes?.[0]?.id, "recipe-preserved");
  assert.equal(commitCalls[0]?.input.json?.episode?.thumbnail?.launch_variant_revisions?.[0]?.launch_variant_id, "launch-preserved");
  assert.equal(commitCalls[0]?.input.json?.episode?.thumbnail?.active_candidate_set_id, "set-preserved");
  assert.equal(commitCalls[1]?.input.json?.spoken_beats?.[0]?.cue_phrase, "Open with the skyline");
  assert.equal(commitCalls[1]?.input.json?.schema, "forge.image-map.v1");
  assert.equal(commitCalls[1]?.input.json?.workpiece_id, workpieceId);
  assert.equal(state.updateCalls.length, 0);
  assert.equal(state.insertCalls.length, 0);
  assert.equal(result.image_map.metadata_updated_at, "2026-03-10T16:05:00.000Z");
  assert.equal(result.asset?.supersedes_asset_id, null);
});

test("TongsCommitService.saveWorkpieceImageMap reactivates matching immutable evidence without rewriting it", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const commitCalls = [];
  const { state, ...supabase } = createImageMapAssetSupabase({
    assets: [
      {
        id: "asset-superseded",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: "assets/image-map/image-map.v1.json",
        mime_type: "application/json",
        bytes: 111,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
        provider: "hearth",
        provider_request_id: null,
        request_id: "req-old",
        prompt: null,
        created_by: editorId,
        created_at: "2026-03-10T15:00:00.000Z",
        updated_at: "2026-03-10T15:00:00.000Z",
        asset_kind: "image_map_json",
        status: "superseded",
        metadata_json: {
          schema: "forge.image-map.v1",
          entry_count: 1,
        },
        supersedes_asset_id: null,
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v2",
        image_map: {
          entries: [],
        },
      },
    },
    file_row: { updated_at: "2026-03-10T15:30:00.000Z" },
  });
  service.commitFile = async (targetWorkpieceId, input) => {
    commitCalls.push({ targetWorkpieceId, input });
    return {
      workpiece_id: targetWorkpieceId,
      path: input.path,
      storage_key: `workpieces/${targetWorkpieceId}/${input.path}`,
      hash: "hash-file",
      bytes: input.path === "metadata.json" ? 222 : 333,
      content_type: input.content_type || "application/json",
      manifest_hash: "hash-manifest",
      manifest_bytes: 456,
      file_row: {
        workpiece_id: targetWorkpieceId,
        path: input.path,
        file_type: "json",
        content_type: input.content_type || "application/json",
        bytes: input.path === "metadata.json" ? 222 : 333,
        hash_algo: "sha256",
        hash_value: "hash-file",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${targetWorkpieceId}/${input.path}`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-10T16:05:00.000Z",
        updated_at: input.path === "metadata.json"
          ? "2026-03-10T16:05:00.000Z"
          : "2026-03-10T16:05:01.000Z",
      },
      manifest_row: {
        workpiece_id: targetWorkpieceId,
        path: "manifest.json",
        file_type: "manifest",
        content_type: "application/json",
        bytes: 456,
        hash_algo: "sha256",
        hash_value: "hash-manifest",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${targetWorkpieceId}/manifest.json`,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-10T16:05:00.000Z",
        updated_at: "2026-03-10T16:05:00.000Z",
      },
      event: {
        id: 901,
        workpiece_id: targetWorkpieceId,
        event_name: input.event_name || "workpiece.file.committed",
        payload: {},
        correlation_id: "corr-456",
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-10T16:05:00.000Z",
      },
    };
  };

  const result = await service.saveWorkpieceImageMap(
    workpieceId,
    {
      workspace_id: workspaceId,
      entries: [],
      expected_metadata_updated_at: "2026-03-10T15:30:00.000Z",
    },
    { userAccessToken: "editor_token" },
  );

  assert.equal(commitCalls.length, 2);
  assert.equal(state.insertCalls.length, 0);
  assert.equal(state.updateCalls.length, 1);
  assert.equal(state.updateCalls[0]?.id, "asset-superseded");
  assert.equal(state.updateCalls[0]?.patch?.status, "ready");
  assert.equal(state.updateCalls[0]?.patch?.status, "ready");
  assert.equal(state.updateCalls[0]?.patch?.storage_key, undefined);
  assert.equal(result.asset?.id, "asset-superseded");
  assert.equal(result.asset?.status, "ready");
});

test("TongsCommitService.saveWorkpieceImageMap reuses the asset row that already owns the committed storage location", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const { state, ...supabase } = createImageMapAssetSupabase({
    assets: [
      {
        id: "asset-fixed-path",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: "assets/image-map/image-map.v1.json",
        mime_type: "application/json",
        bytes: 111,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v1.json`,
        provider: "hearth",
        provider_request_id: null,
        request_id: "req-old-fixed",
        prompt: null,
        created_by: editorId,
        created_at: "2026-03-10T15:00:00.000Z",
        updated_at: "2026-03-10T15:00:00.000Z",
        asset_kind: "image_map_json",
        status: "superseded",
        metadata_json: {
          schema: "forge.image-map.v1",
          entry_count: 1,
        },
        supersedes_asset_id: null,
      },
      {
        id: "asset-ready-other-key",
        workspace_id: workspaceId,
        workpiece_id: workpieceId,
        path: "assets/image-map/image-map.v1.json",
        mime_type: "application/json",
        bytes: 222,
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${workpieceId}/assets/image-map/image-map.v2.json`,
        provider: "hearth",
        provider_request_id: null,
        request_id: "req-old-ready",
        prompt: null,
        created_by: editorId,
        created_at: "2026-03-10T15:30:00.000Z",
        updated_at: "2026-03-10T15:30:00.000Z",
        asset_kind: "image_map_json",
        status: "ready",
        metadata_json: {
          schema: "forge.image-map.v1",
          entry_count: 1,
        },
        supersedes_asset_id: null,
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v2",
        image_map: {
          entries: [],
        },
      },
    },
    file_row: { updated_at: "2026-03-10T15:30:00.000Z" },
  });
  service.commitFile = async (targetWorkpieceId, input) => ({
    workpiece_id: targetWorkpieceId,
    path: input.path,
    storage_key: `workpieces/${targetWorkpieceId}/${input.path}`,
    hash: "hash-file",
    bytes: input.path === "metadata.json" ? 222 : 333,
    content_type: input.content_type || "application/json",
    manifest_hash: "hash-manifest",
    manifest_bytes: 456,
    file_row: {
      workpiece_id: targetWorkpieceId,
      path: input.path,
      file_type: "json",
      content_type: input.content_type || "application/json",
      bytes: input.path === "metadata.json" ? 222 : 333,
      hash_algo: "sha256",
      hash_value: "hash-file",
      storage_bucket: "forge-workpieces",
      storage_key: `workpieces/${targetWorkpieceId}/${input.path}`,
      written_by_tool: input.written_by.tool,
      written_by_tool_version: input.written_by.tool_version,
      written_by_lane: input.written_by.lane,
      created_at: "2026-03-10T16:05:00.000Z",
      updated_at: input.path === "metadata.json"
        ? "2026-03-10T16:05:00.000Z"
        : "2026-03-10T16:05:01.000Z",
    },
    manifest_row: {
      workpiece_id: targetWorkpieceId,
      path: "manifest.json",
      file_type: "manifest",
      content_type: "application/json",
      bytes: 456,
      hash_algo: "sha256",
      hash_value: "hash-manifest",
      storage_bucket: "forge-workpieces",
      storage_key: `workpieces/${targetWorkpieceId}/manifest.json`,
      written_by_tool: input.written_by.tool,
      written_by_tool_version: input.written_by.tool_version,
      written_by_lane: input.written_by.lane,
      created_at: "2026-03-10T16:05:00.000Z",
      updated_at: "2026-03-10T16:05:00.000Z",
    },
    event: {
      id: 902,
      workpiece_id: targetWorkpieceId,
      event_name: input.event_name || "workpiece.file.committed",
      payload: {},
      correlation_id: "corr-789",
      written_by_tool: input.written_by.tool,
      written_by_tool_version: input.written_by.tool_version,
      written_by_lane: input.written_by.lane,
      created_at: "2026-03-10T16:05:00.000Z",
    },
  });

  const result = await service.saveWorkpieceImageMap(
    workpieceId,
    {
      workspace_id: workspaceId,
      entries: [],
      expected_metadata_updated_at: "2026-03-10T15:30:00.000Z",
    },
    { userAccessToken: "editor_token" },
  );

  assert.equal(state.insertCalls.length, 0);
  assert.equal(state.updateCalls.length, 2);
  assert.equal(state.updateCalls[0]?.id, "asset-ready-other-key");
  assert.equal(state.updateCalls[0]?.patch?.status, "superseded");
  assert.equal(state.updateCalls[1]?.id, "asset-fixed-path");
  assert.equal(state.updateCalls[1]?.patch?.status, "ready");
  assert.equal(state.updateCalls[1]?.patch?.status, "ready");
  assert.equal(state.updateCalls[1]?.patch?.storage_key, undefined);
  assert.equal(result.asset?.id, "asset-fixed-path");
  assert.equal(result.asset?.status, "ready");
});

test("TongsCommitService.saveWorkpieceImageMap rejects stale metadata timestamps with image_map_conflict", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const commitCalls = [];
  const { state, ...supabase } = createImageMapAssetSupabase();

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v2",
        image_map: { entries: [] },
      },
    },
    file_row: { updated_at: "2026-03-10T16:10:00.000Z" },
  });
  service.commitFile = async (...args) => {
    commitCalls.push(args);
    throw new Error("commitFile should not be called on stale conflict");
  };

  await assert.rejects(
    () => service.saveWorkpieceImageMap(
      workpieceId,
      {
        workspace_id: workspaceId,
        entries: [],
        expected_metadata_updated_at: "2026-03-10T16:00:00.000Z",
      },
      { userAccessToken: "editor_token" },
    ),
    (error) => {
      assert.equal(error.status, 409);
      assert.equal(error.code, "image_map_conflict");
      assert.equal(error.details?.expected_metadata_updated_at, "2026-03-10T16:00:00.000Z");
      assert.equal(error.details?.current_metadata_updated_at, "2026-03-10T16:10:00.000Z");
      return true;
    },
  );

  assert.equal(commitCalls.length, 0);
  assert.equal(state.insertCalls.length, 0);
  assert.equal(state.updateCalls.length, 0);
});

test("TongsCommitService.saveWorkpieceImageMap accepts matching metadata timestamps with different precision", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const commitCalls = [];
  const { state, ...supabase } = createImageMapAssetSupabase();

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v2",
        image_map: { entries: [] },
      },
    },
    file_row: { updated_at: "2026-03-10T16:00:00.123456+00:00" },
  });
  service.commitFile = async (...args) => {
    commitCalls.push(args);
    const [episodeId, input] = args;
    return {
      file_row: {
        id: "file-row-precision",
        workpiece_id: episodeId,
        path: input.path,
        size_bytes: 512,
        content_type: input.content_type,
        sha256: "sha-precision",
        storage_bucket: "forge-workpieces",
        storage_key: `workpieces/${episodeId}/${input.path}`,
        file_type: "json",
        created_at: "2026-03-10T16:05:00.000Z",
        updated_at: "2026-03-10T16:05:00.789654+00:00",
        created_by: editorId,
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
      },
      storage_key: `workpieces/${episodeId}/${input.path}`,
      event: {
        id: 901,
        workpiece_id: episodeId,
        event_name: input.event_name || "workpiece.file.committed",
        payload: {},
        correlation_id: "corr-precision",
        written_by_tool: input.written_by.tool,
        written_by_tool_version: input.written_by.tool_version,
        written_by_lane: input.written_by.lane,
        created_at: "2026-03-10T16:05:00.000Z",
      },
    };
  };

  const result = await service.saveWorkpieceImageMap(
    workpieceId,
    {
      workspace_id: workspaceId,
      entries: [],
      expected_metadata_updated_at: "2026-03-10T16:00:00.123Z",
    },
    { userAccessToken: "editor_token" },
  );

  assert.equal(commitCalls.length, 2);
  assert.equal(commitCalls[0]?.[1]?.expected_previous_updated_at, "2026-03-10T16:00:00.123Z");
  assert.equal(result.image_map.metadata_updated_at, "2026-03-10T16:05:00.789Z");
  assert.equal(state.insertCalls.length, 1);
});

test("TongsCommitService.generateImageMapCandidates fails closed without canonical image-map authority", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const { ...supabase } = createImageMapAssetSupabase();

  const service = new TongsCommitService(supabase, "forge-workpieces", {
    generateImage: async () => ({
      bytesBase64: "ZmFrZQ==",
      mimeType: "image/png",
      provider: "test-provider",
      providerRequestId: "provider-req-1",
      revisedPrompt: null,
      tokensUsed: 1,
    }),
  });
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkpieceInWorkspace = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });
  service.readCanonicalImageMapProjection = async () => null;
  service.readWorkpieceJson = async () => ({
    found: true,
    data: {
      schema: "forge.metadata.v1",
      workpiece_id: workpieceId,
      workspace_id: workspaceId,
      episode: {
        schema: "forge.episode.package.v2",
        image_map: {
          entries: [
            {
              id: "image-map-01",
              anchor: "s1:p1#sent1",
              script_anchor: null,
              description: "wide city skyline",
              visual_intent: "wide city skyline",
              prompt_basis: "wide city skyline",
              intent: "broll",
              source_type: "stock",
              beat_order: 1,
              paragraph_beat_order: 1,
              candidate_assets: [],
              selected_asset_id: null,
              status: "draft",
              placement_hint: null,
            },
          ],
        },
      },
    },
    file_row: { updated_at: "2026-03-10T16:10:00.123456+00:00" },
  });

  await assert.rejects(
    () => service.generateImageMapCandidates(
      workpieceId,
      {
        workspace_id: workspaceId,
        image_map_entry_id: "image-map-01",
        expected_metadata_updated_at: "2026-03-10T16:10:00.123Z",
        confirm_spend: true,
      },
      { userAccessToken: "editor_token" },
    ),
    (error) => {
      assert.equal(error.status, 409);
      assert.equal(error.code, "canonical_image_map_required");
      return true;
    },
  );
});

test("TongsCommitService.listWorkspaceReadyScripts includes hidden ranked entries and preserves queue state across ready-path changes", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceA = "11111111-1111-4111-8111-111111111111";
  const workpieceB = "22222222-2222-4222-8222-222222222222";
  const workpieceC = "33333333-3333-4333-8333-333333333333";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Ready Alpha",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
      },
      {
        id: workpieceB,
        workspace_id: workspaceId,
        label: "Ready Beta",
        updated_at: "2026-03-08T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
      },
      {
        id: workpieceC,
        workspace_id: workspaceId,
        label: "Ready Gamma",
        updated_at: "2026-03-07T10:00:00.000Z",
        created_at: "2026-03-01T08:00:00.000Z",
      },
    ],
    files: [
      {
        workpiece_id: workpieceA,
        path: "script/script.md",
        updated_at: "2026-03-09T10:30:00.000Z",
        created_at: "2026-03-09T10:00:00.000Z",
      },
      {
        workpiece_id: workpieceB,
        path: "scripts/script.anvil.txt",
        updated_at: "2026-03-08T10:30:00.000Z",
        created_at: "2026-03-08T10:00:00.000Z",
      },
    ],
    readyMeta: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-09T10:30:00.000Z",
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceB,
        script_path: "scripts/script.anvil.txt",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-08T10:30:00.000Z",
      },
    ],
    queueState: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        queue_rank: 5,
        hidden_at: null,
        hidden_by: null,
        updated_at: "2026-03-10T12:00:00.000Z",
        updated_by: viewerId,
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceB,
        queue_rank: 0,
        hidden_at: "2026-03-10T12:30:00.000Z",
        hidden_by: viewerId,
        updated_at: "2026-03-10T12:30:00.000Z",
        updated_by: viewerId,
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceC,
        queue_rank: 99,
        hidden_at: "2026-03-10T13:00:00.000Z",
        hidden_by: viewerId,
        updated_at: "2026-03-10T13:00:00.000Z",
        updated_by: viewerId,
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "viewer_token",
    includeHidden: true,
  });

  assert.deepEqual(
    result.map((row) => row.workpiece_id),
    [workpieceB, workpieceA],
  );
  assert.equal(result[0]?.primary_script_path, "scripts/script.anvil.txt");
  assert.deepEqual(result[0]?.script_paths, ["scripts/script.anvil.txt"]);
  assert.equal(result[0]?.queue_rank, 0);
  assert.equal(result[0]?.hidden_at, "2026-03-10T12:30:00.000Z");
  assert.equal(result[0]?.hidden_by, viewerId);
  assert.equal(result.some((row) => row.workpiece_id === workpieceC), false);
});

test("TongsCommitService.listWorkspaceReadyScripts keeps take_kept episodes in the Ready list", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceA = "11111111-1111-4111-8111-111111111111";
  const workpieceB = "22222222-2222-4222-8222-222222222222";
  const workpieceC = "33333333-3333-4333-8333-333333333333";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Ready Alpha",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
      },
      {
        id: workpieceB,
        workspace_id: workspaceId,
        label: "Ready Beta",
        updated_at: "2026-03-08T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
      },
      {
        id: workpieceC,
        workspace_id: workspaceId,
        label: "Ready Gamma",
        updated_at: "2026-03-07T10:00:00.000Z",
        created_at: "2026-03-01T08:00:00.000Z",
      },
    ],
    files: [
      {
        workpiece_id: workpieceA,
        path: "script/script.md",
        updated_at: "2026-03-09T10:30:00.000Z",
        created_at: "2026-03-09T10:00:00.000Z",
      },
      {
        workpiece_id: workpieceB,
        path: "script/script.md",
        updated_at: "2026-03-08T10:30:00.000Z",
        created_at: "2026-03-08T10:00:00.000Z",
      },
      {
        workpiece_id: workpieceC,
        path: "script/script.md",
        updated_at: "2026-03-07T10:30:00.000Z",
        created_at: "2026-03-07T10:00:00.000Z",
      },
    ],
    readyMeta: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-09T10:30:00.000Z",
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceB,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-08T10:30:00.000Z",
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceC,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-07T10:30:00.000Z",
      },
    ],
    events: [
      {
        id: 11,
        workpiece_id: workpieceB,
        event_name: "take_completed",
        payload: { file_path: "recordings/beta.webm" },
        correlation_id: null,
        written_by_tool: "anvil",
        written_by_tool_version: "1.8.5",
        written_by_lane: "forge-managed",
        created_at: "2026-03-10T12:00:00.000Z",
      },
      {
        id: 12,
        workpiece_id: workpieceC,
        event_name: "take_kept",
        payload: { file_path: "recordings/gamma.webm" },
        correlation_id: null,
        written_by_tool: "anvil",
        written_by_tool_version: "1.8.5",
        written_by_lane: "forge-managed",
        created_at: "2026-03-10T13:00:00.000Z",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "viewer_token",
  });

  assert.deepEqual(
    result.map((row) => row.workpiece_id),
    [workpieceA, workpieceB, workpieceC],
  );
  assert.equal(result.some((row) => row.workpiece_id === workpieceC), true);
});

test("TongsCommitService.listWorkspaceReadyScripts emits one canonical row per workpiece across duplicate ready metadata and file revisions", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceA = "11111111-1111-4111-8111-111111111111";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Canonical Episode",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
      },
    ],
    files: [
      {
        workpiece_id: workpieceA,
        path: "script/script.md",
        updated_at: "2026-03-09T10:30:00.000Z",
        created_at: "2026-03-09T10:00:00.000Z",
      },
      {
        workpiece_id: workpieceA,
        path: "script/script.md",
        updated_at: "2026-03-09T11:30:00.000Z",
        created_at: "2026-03-09T11:00:00.000Z",
      },
      {
        workpiece_id: workpieceA,
        path: "script/script.published.md",
        updated_at: "2026-03-09T11:35:00.000Z",
        created_at: "2026-03-09T11:10:00.000Z",
      },
    ],
    readyMeta: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-09T11:30:00.000Z",
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        script_path: "script/script.published.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-09T11:30:00.000Z",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.length, 1);
  assert.equal(result[0]?.workpiece_id, workpieceA);
  assert.equal(result[0]?.primary_script_path, "script/script.published.md");
  assert.deepEqual(result[0]?.script_paths, ["script/script.published.md", "script/script.md"]);
});

test("TongsCommitService.listWorkspaceReadyScripts never synthesizes Ready rows from script paths", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceA = "11111111-1111-4111-8111-111111111111";
  const workpieceB = "22222222-2222-4222-8222-222222222222";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Same Title",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
      },
      {
        id: workpieceB,
        workspace_id: workspaceId,
        label: "Same Title",
        updated_at: "2026-03-08T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
      },
    ],
    files: [
      {
        workpiece_id: workpieceA,
        path: "script/script.md",
        updated_at: "2026-03-09T10:30:00.000Z",
        created_at: "2026-03-09T10:00:00.000Z",
      },
      {
        workpiece_id: workpieceB,
        path: "script/script.md",
        updated_at: "2026-03-08T10:30:00.000Z",
        created_at: "2026-03-08T10:00:00.000Z",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "viewer_token",
  });

  assert.deepEqual(result, []);
});

test("TongsCommitService.listWorkspaceReadyScripts falls back to Untitled Episode instead of script tags", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const workpieceA = "11111111-1111-4111-8111-111111111111";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Untitled Episode",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
      },
    ],
    files: [
      {
        workpiece_id: workpieceA,
        path: "script/script.md",
        updated_at: "2026-03-09T10:30:00.000Z",
        created_at: "2026-03-09T10:00:00.000Z",
      },
    ],
    readyMeta: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        script_path: "script/script.md",
        marked_ready_by: viewerId,
        marked_ready_at: "2026-03-09T10:30:00.000Z",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceReadyScripts(workspaceId, {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.length, 1);
  assert.equal(result[0]?.title, "Untitled Episode");
});

test("TongsCommitService.updateWorkspaceReadyQueueState upserts rank and hide state while clearing empty rows", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const otherWorkspaceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const workpieceA = "11111111-1111-4111-8111-111111111111";
  const workpieceB = "22222222-2222-4222-8222-222222222222";
  const workpieceC = "33333333-3333-4333-8333-333333333333";

  const { state, ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Ready Alpha",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
      },
      {
        id: workpieceB,
        workspace_id: workspaceId,
        label: "Ready Beta",
        updated_at: "2026-03-08T10:00:00.000Z",
        created_at: "2026-03-01T09:00:00.000Z",
      },
      {
        id: workpieceC,
        workspace_id: workspaceId,
        label: "Ready Gamma",
        updated_at: "2026-03-07T10:00:00.000Z",
        created_at: "2026-03-01T08:00:00.000Z",
      },
    ],
    queueState: [
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceA,
        queue_rank: 7,
        hidden_at: null,
        hidden_by: null,
        updated_at: "2026-03-09T10:00:00.000Z",
        updated_by: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      },
      {
        workspace_id: workspaceId,
        workpiece_id: workpieceB,
        queue_rank: null,
        hidden_at: "2026-03-09T11:00:00.000Z",
        hidden_by: "ffffffff-ffff-4fff-8fff-ffffffffffff",
        updated_at: "2026-03-09T11:00:00.000Z",
        updated_by: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      },
      {
        workspace_id: otherWorkspaceId,
        workpiece_id: workpieceA,
        queue_rank: 55,
        hidden_at: null,
        hidden_by: null,
        updated_at: "2026-03-09T12:00:00.000Z",
        updated_by: "99999999-9999-4999-8999-999999999999",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });

  const result = await service.updateWorkspaceReadyQueueState(
    workspaceId,
    {
      entries: [
        { workpiece_id: workpieceA, hidden: true },
        { workpiece_id: workpieceB, queue_rank: null, hidden: false },
        { workpiece_id: workpieceC, queue_rank: 0 },
      ],
    },
    { userAccessToken: "editor_token" },
  );

  assert.deepEqual(result, {
    updated_count: 2,
    deleted_count: 1,
  });
  assert.equal(state.upsertCalls.length, 1);
  assert.equal(state.deleteCalls.length, 1);
  assert.deepEqual(state.deleteCalls[0], {
    workspace_id: workspaceId,
    workpiece_ids: [workpieceB],
  });

  const updatedA = state.queueStateRows.find(
    (row) => row.workspace_id === workspaceId && row.workpiece_id === workpieceA,
  );
  const insertedC = state.queueStateRows.find(
    (row) => row.workspace_id === workspaceId && row.workpiece_id === workpieceC,
  );
  const preservedOtherWorkspace = state.queueStateRows.find(
    (row) => row.workspace_id === otherWorkspaceId && row.workpiece_id === workpieceA,
  );

  assert.equal(updatedA?.queue_rank, 7);
  assert.equal(typeof updatedA?.hidden_at, "string");
  assert.equal(updatedA?.hidden_by, editorId);
  assert.equal(updatedA?.updated_by, editorId);
  assert.equal(insertedC?.queue_rank, 0);
  assert.equal(insertedC?.hidden_at, null);
  assert.equal(insertedC?.hidden_by, null);
  assert.equal(insertedC?.updated_by, editorId);
  assert.equal(
    state.queueStateRows.some((row) => row.workspace_id === workspaceId && row.workpiece_id === workpieceB),
    false,
  );
  assert.equal(preservedOtherWorkspace?.queue_rank, 55);
  assert.equal(preservedOtherWorkspace?.hidden_at, null);
});

test("TongsCommitService.updateWorkspaceReadyQueueState rejects workpieces outside the workspace", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const editorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const workpieceA = "11111111-1111-4111-8111-111111111111";
  const foreignWorkpiece = "44444444-4444-4444-8444-444444444444";

  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: workpieceA,
        workspace_id: workspaceId,
        label: "Ready Alpha",
        updated_at: "2026-03-09T10:00:00.000Z",
        created_at: "2026-03-01T10:00:00.000Z",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: editorId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: editorId, role: "editor" });

  await assert.rejects(
    () => service.updateWorkspaceReadyQueueState(
      workspaceId,
      {
        entries: [
          { workpiece_id: workpieceA, queue_rank: 0 },
          { workpiece_id: foreignWorkpiece, hidden: true },
        ],
      },
      { userAccessToken: "editor_token" },
    ),
    (error) => {
      assert.equal(error.status, 400);
      assert.equal(error.code, "workspace_mismatch");
      assert.equal(error.details?.workpiece_id, foreignWorkpiece);
      return true;
    },
  );
});

test("DELETE /tongs/workpieces/:id/ready-script returns idempotent payload", async () => {
  const { service } = mockService();
  service.deleteReadyScript = async (workpieceId, path) => ({
    deleted: true,
    already_deleted: true,
    workpiece_id: workpieceId,
    path,
    removed_session_item_count: 2,
    ready_meta_deleted: false,
    warnings: ["storage_delete_failed"],
  });

  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/ready-script?path=script%2Fscript.md",
    {
      method: "DELETE",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.data?.deleted, true);
  assert.equal(body.data?.already_deleted, true);
  assert.equal(body.data?.removed_session_item_count, 2);
  assert.equal(body.data?.ready_meta_deleted, false);
  assert.deepEqual(body.data?.warnings, ["storage_delete_failed"]);
});

test("DELETE /tongs/workpieces/:id/ready-script forwards x-forge-user-authorization token", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/ready-script?path=script%2Fscript.md",
    {
      method: "DELETE",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.deleteReadyScript.length, 1);
  assert.equal(calls.deleteReadyScript[0]?.options?.userAccessToken, "user_token_abc");
  assert.equal(body.ok, true);
});

test("DELETE /tongs/workpieces/:id/ready-script requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/ready-script?path=script%2Fscript.md",
    { method: "DELETE" },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(typeof body.error?.request_id, "string");
  assert.equal(calls.deleteReadyScript.length, 0);
});

test("POST /tongs/workpieces/:id/quench/release-projection forwards canonical identity and user authority", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);
  const response = await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/quench/release-projection", {
    method:"POST",headers:{"content-type":"application/json","x-forge-user-authorization":"Bearer user_token_abc"},
    body:JSON.stringify({workspace_id:"33333333-3333-4333-8333-333333333333"}),
  }));
  const body=await response.json();assert.equal(response.status,200);assert.equal(body.data?.contract_version,"forge.quench-release-projection.v2");
  assert.deepEqual(calls.getQuenchCanonicalReleaseProjection[0],{workpieceId:"11111111-1111-4111-8111-111111111111",workspaceId:"33333333-3333-4333-8333-333333333333",options:{userAccessToken:"user_token_abc"}});
});

test("POST /tongs/workpieces/:id/quench/release-projection requires user authority", async () => {
  const {service,calls}=mockService();const handler=createTongsCommitApiHandlerWithService(service);const response=await handler(new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/quench/release-projection",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({workspace_id:"33333333-3333-4333-8333-333333333333"})}));
  assert.equal(response.status,401);assert.equal(calls.getQuenchCanonicalReleaseProjection.length,0);
});

test("POST /tongs/workpieces/:id/commit-file for ready path requires x-forge-user-authorization header", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request("http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/commit-file", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      path: "script/script.md",
      content_type: "text/markdown; charset=utf-8",
      text: "Hello world",
      written_by: {
        tool: "anvil",
        tool_version: "1.8.5",
        lane: "forge-managed",
      },
    }),
  });

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "missing_user_token_header");
  assert.equal(typeof body.error?.request_id, "string");
  assert.equal(calls.commitFile.length, 0);
});

test("DELETE /tongs/workpieces/:id/ready-script rejects traversal path before dispatch", async () => {
  const { service, calls } = mockService();
  const handler = createTongsCommitApiHandlerWithService(service);

  const request = new Request(
    "http://localhost/tongs/workpieces/11111111-1111-4111-8111-111111111111/ready-script?path=..%2Fscript%2Fscript.md",
    {
      method: "DELETE",
      headers: {
        "x-forge-user-authorization": "Bearer user_token_abc",
      },
    },
  );

  const response = await handler(request);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.equal(body.error?.code, "invalid_path");
  assert.equal(calls.deleteReadyScript.length, 0);
});

test("TongsCommitService.deleteReadyScript denies viewer role", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const supabase = createRoleGateSupabase({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    workspaceId,
    workspaceOwnerId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    memberRole: "viewer",
  });
  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });

  await assert.rejects(
    () => service.deleteReadyScript(workpieceId, "script/script.md", { userAccessToken: "viewer_token" }),
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "insufficient_role");
      assert.equal(error.details?.required, "editor");
      assert.equal(error.details?.actual, "viewer");
      return true;
    },
  );
});

test("TongsCommitService.deleteReadyScript denies non-members", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const supabase = createRoleGateSupabase({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    workspaceId,
    workspaceOwnerId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    memberRole: null,
  });
  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });

  await assert.rejects(
    () => service.deleteReadyScript(workpieceId, "script/script.md", { userAccessToken: "memberless_token" }),
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "workspace_access_denied");
      return true;
    },
  );
});

test("TongsCommitService.commitFile requires user token for ready-script paths", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const supabase = createRoleGateSupabase({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    workspaceId,
    workspaceOwnerId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    memberRole: "editor",
  });
  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });

  await assert.rejects(
    () => service.commitFile(workpieceId, {
      path: "script/script.md",
      text: "ready script text",
      written_by: {
        tool: "hearth",
        tool_version: "0.0.0",
        lane: "forge-managed",
      },
    }),
    (error) => {
      assert.equal(error.status, 401);
      assert.equal(error.code, "missing_user_token_header");
      return true;
    },
  );
});

test("TongsCommitService.commitFile denies viewer role for ready-script paths", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const supabase = createRoleGateSupabase({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    workspaceId,
    workspaceOwnerId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    memberRole: "viewer",
  });
  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });

  await assert.rejects(
    () => service.commitFile(workpieceId, {
      path: "script/script.md",
      text: "ready script text",
      user_access_token: "viewer_token",
      written_by: {
        tool: "hearth",
        tool_version: "0.0.0",
        lane: "forge-managed",
      },
    }),
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "insufficient_role");
      assert.equal(error.details?.required, "editor");
      assert.equal(error.details?.actual, "viewer");
      return true;
    },
  );
});

test("TongsCommitService.commitWorkspaceFile maps oversized storage uploads to 413", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const service = new TongsCommitService({
    storage: {
      from(bucket) {
        assert.equal(bucket, "forge-workpieces");
        return {
          async upload() {
            return {
              data: null,
              error: {
                message: "The object exceeded the maximum allowed size",
                status: 400,
                statusCode: "413",
              },
            };
          },
        };
      },
    },
  }, "forge-workpieces", null);

  service.assertWorkspaceRoleFromAccessToken = async (id, role, token) => {
    assert.equal(id, workspaceId); assert.equal(token, "io-fixture-owner");
    assert.equal(role, "editor");
    return { userId: "io-fixture-owner", role: "owner" };
  };
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
    storage_profile: null,
  });

  await assert.rejects(
    () => service.commitWorkspaceFile(workspaceId, {
      user_access_token: "io-fixture-owner",
      path: "metadata.json",
      json: { title: "Episode" },
      written_by: {
        tool: "anvil",
        tool_version: "0.0.0",
        lane: "forge-managed",
      },
    }),
    (error) => {
      assert.equal(error.status, 413);
      assert.equal(error.code, "storage_object_too_large");
      assert.equal(error.details?.bucket, "forge-workpieces");
      assert.equal(error.details?.key, `workspaces/${workspaceId}/metadata.json`);
      return true;
    },
  );
});

test("TongsCommitService.commitWorkspaceFile writes canonical role-root keys when path starts with a storage role", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const uploadCalls = [];
  const service = new TongsCommitService({
    storage: {
      from(bucket) {
        assert.equal(bucket, "forge-workpieces");
        return {
          async upload(key) {
            uploadCalls.push(key);
            return { data: { path: key }, error: null };
          },
        };
      },
    },
  }, "forge-workpieces", null);

  service.assertWorkspaceRoleFromAccessToken = async (id, role, token) => {
    assert.equal(id, workspaceId); assert.equal(token, "io-fixture-owner");
    assert.equal(role, "editor");
    return { userId: "io-fixture-owner", role: "owner" };
  };
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
    storage_profile: null,
  });

  const result = await service.commitWorkspaceFile(workspaceId, {
      user_access_token: "io-fixture-owner",
    path: "recordings/session-index.json",
    json: { takes: 3 },
    written_by: {
      tool: "anvil",
      tool_version: "0.0.0",
      lane: "forge-managed",
    },
  });

  assert.equal(uploadCalls.length, 1);
  assert.equal(uploadCalls[0], `workspaces/${workspaceId}/recordings/session-index.json`);
  assert.equal(result.storage_key, `workspaces/${workspaceId}/recordings/session-index.json`);
});

test("TongsCommitService.readWorkspaceJson falls back to owner-prefixed legacy role-root key when canonical object is absent", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const ownerUserId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const downloadCalls = [];
  const service = new TongsCommitService({
    storage: {
      from(bucket) {
        assert.equal(bucket, "forge-workpieces");
        return {
          async download(key) {
            downloadCalls.push(key);
            if (key === `workspaces/${workspaceId}/recordings/index.json`) {
              return {
                data: null,
                error: { message: "Object not found", statusCode: "404" },
              };
            }

            if (key === `${ownerUserId}/${workspaceId}/recordings/index.json`) {
              return {
                data: {
                  async arrayBuffer() {
                    return new TextEncoder().encode(JSON.stringify({ legacy: true })).buffer;
                  },
                },
                error: null,
              };
            }

            return {
              data: null,
              error: { message: "Object not found", statusCode: "404" },
            };
          },
        };
      },
    },
  }, "forge-workpieces", null);

  service.assertWorkspaceRoleFromAccessToken = async (id, role, token) => {
    assert.equal(id, workspaceId); assert.equal(token, "io-fixture-owner");
    assert.equal(role, "viewer");
    return { userId: "io-fixture-owner", role: "owner" };
  };
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: ownerUserId,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
    storage_profile: null,
  });

  const result = await service.readWorkspaceJson(workspaceId, "recordings/index.json", { userAccessToken: "io-fixture-owner" });

  assert.equal(downloadCalls.length, 2);
  assert.equal(downloadCalls[0], `workspaces/${workspaceId}/recordings/index.json`);
  assert.equal(downloadCalls[1], `${ownerUserId}/${workspaceId}/recordings/index.json`);
  assert.equal(result.found, true);
  assert.deepEqual(result.data, { legacy: true });
});

test("TongsCommitService.deleteReadyScript returns warning when storage delete fails", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const supabase = createRoleGateSupabase({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    workspaceId,
    workspaceOwnerId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    memberRole: "editor",
  });
  const service = new TongsCommitService(supabase, "forge-workpieces", null);

  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.removeRecordingSessionItemsForScript = async () => 3;
  service.loadManifestOrDefault = async () => createManifestFixture(workpieceId, workspaceId);
  service.upsertWorkpieceFile = async () => {};
  service.insertEvent = async () => ({
    id: 777,
    workpiece_id: workpieceId,
    event_name: "workpiece.file.deleted",
    payload: {},
    correlation_id: null,
    written_by_tool: "tongs",
    written_by_tool_version: "0.1.0",
    written_by_lane: "forge-managed",
    created_at: "2026-03-02T00:00:00.000Z",
  });

  const result = await service.deleteReadyScript(workpieceId, "scripts/script.anvil.txt", {
    userAccessToken: "editor_token",
  });

  assert.equal(result.deleted, true);
  assert.equal(result.already_deleted, false);
  assert.equal(result.removed_session_item_count, 3);
  assert.equal(result.ready_meta_deleted, true);
  assert.deepEqual(result.warnings, ["storage_delete_failed"]);
});

test("TongsCommitService.deleteReadyScript does not touch ready queue state", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpieceId = "11111111-1111-4111-8111-111111111111";
  const queueStateAccesses = [];
  const baseSupabase = createRoleGateSupabase({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    workspaceId,
    workspaceOwnerId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    memberRole: "editor",
  });
  const supabase = {
    ...baseSupabase,
    schema(schemaName) {
      const scoped = baseSupabase.schema(schemaName);
      return {
        from(tableName) {
          if (tableName === "workspace_ready_queue_state") {
            queueStateAccesses.push(tableName);
          }
          return scoped.from(tableName);
        },
      };
    },
  };
  const service = new TongsCommitService(supabase, "forge-workpieces", null);

  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-02T00:00:00.000Z",
    updated_at: "2026-03-02T00:00:00.000Z",
  });
  service.removeRecordingSessionItemsForScript = async () => 0;
  service.loadManifestOrDefault = async () => createManifestFixture(workpieceId, workspaceId);
  service.upsertWorkpieceFile = async () => {};
  service.insertEvent = async () => ({
    id: 778,
    workpiece_id: workpieceId,
    event_name: "workpiece.file.deleted",
    payload: {},
    correlation_id: null,
    written_by_tool: "tongs",
    written_by_tool_version: "0.1.0",
    written_by_lane: "forge-managed",
    created_at: "2026-03-02T00:00:00.000Z",
  });

  const result = await service.deleteReadyScript(workpieceId, "scripts/script.anvil.txt", {
    userAccessToken: "editor_token",
  });

  assert.equal(result.deleted, true);
  assert.deepEqual(queueStateAccesses, []);
});

test("TongsCommitService.listWorkspaceStorage returns nested canonical cloud nodes", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const storageCalls = [];
  const service = new TongsCommitService({
    storage: {
      from(bucket) {
        assert.equal(bucket, "forge-workpieces");
        return {
          async list(path, options) {
            storageCalls.push({ path, options });

            if (path === `workspaces/${workspaceId}/recordings`) {
              return {
                data: [
                  { name: "session-a" },
                  {
                    name: "mixdown.wav",
                    id: "file-mixdown",
                    metadata: { size: 8192 },
                    updated_at: "2026-03-18T12:00:00.000Z",
                  },
                ],
                error: null,
              };
            }

            if (path === `workspaces/${workspaceId}/recordings/session-a`) {
              return {
                data: [
                  {
                    name: "take-01.wav",
                    id: "file-take-01",
                    metadata: { size: 2048 },
                    updated_at: "2026-03-18T12:05:00.000Z",
                  },
                ],
                error: null,
              };
            }

            return { data: [], error: null };
          },
        };
      },
    },
  }, "forge-workpieces", null);

  service.assertWorkspaceRoleFromAccessToken = async () => ({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    role: "viewer",
  });
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    created_at: "2026-03-18T00:00:00.000Z",
    updated_at: "2026-03-18T00:00:00.000Z",
    storage_profile: null,
  });

  const result = await service.listWorkspaceStorage(workspaceId, "recordings", {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.source.kind, "cloud_canonical");
  assert.equal(result.source.root_path, `workspaces/${workspaceId}/recordings`);
  assert.equal(storageCalls.length, 2);
  assert.equal(storageCalls[0]?.path, `workspaces/${workspaceId}/recordings`);
  assert.equal(storageCalls[1]?.path, `workspaces/${workspaceId}/recordings/session-a`);
  assert.equal(result.nodes.length, 2);
  assert.equal(result.nodes[0]?.kind, "directory");
  assert.equal(result.nodes[0]?.path, `workspaces/${workspaceId}/recordings/session-a`);
  assert.equal(result.nodes[0]?.children?.[0]?.path, `workspaces/${workspaceId}/recordings/session-a/take-01.wav`);
  assert.equal(result.nodes[1]?.kind, "file");
  assert.equal(result.nodes[1]?.bytes, 8192);
});

test("Deletion checks reusable aliases beyond the first 500 assets before making any change", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workpiece_id = "11111111-1111-4111-8111-111111111111";
  const assets = Array.from({length:501},(_,index)=>({
    id:index, workspace_id, workpiece_id, path:"assets/"+index, storage_bucket:"forge-workpieces",
    storage_key:"workpieces/"+workpiece_id+"/assets/"+index, metadata_json:{is_reusable:index===500},
  }));
  const db = createReadyQueueSupabase({assets, files:[assets[500]]});
  const service = new TongsCommitService(db, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async()=>({id:workspace_id});
  service.assertWorkpieceInWorkspace = async()=>({archived_at:"2026-12-01T00:00:00Z"});
  service.assertWorkspaceRoleFromAccessToken = async()=>({role:"editor"});
  await assert.rejects(service.deleteWorkpiece(workpiece_id,{workspace_id,deletion_mode:"delete_keep_reusable_media"}),
    error=>error.code==="retention_overlap");
  assert.equal(db.state.deleteCalls.length,0);
});

test("Archive, restore and deletion each require current edit permission", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "11111111-1111-4111-8111-111111111111";
  const episodes = [{ id, workspace_id, archived_at: "2026-12-01T00:00:00Z" }];
  const service = new TongsCommitService(createReadyQueueSupabase({ episodes }), "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspace_id });
  service.resolveUserIdFromAccessToken = async token => token;
  service.resolveWorkspaceRoleForUser = async (ws, user) => {
    assert.equal(ws, workspace_id);
    return user === "viewer" ? "viewer" : null;
  };
  service.clearReadyEligibilityOnRestore = async () => assert.fail("Unauthorized restore");
  for (const userAccessToken of ["viewer", "revoked"]) {
    const options = { userAccessToken };
    const error = { status: 403, code: userAccessToken === "viewer" ? "insufficient_role" : "workspace_access_denied" };
    await assert.rejects(service.archiveWorkpiece(id, { workspace_id }, options), error);
    await assert.rejects(service.restoreWorkpiece(id, { workspace_id }, options), error);
    await assert.rejects(service.deleteWorkpiece(id, { workspace_id, deletion_mode: "full_delete" }, options), error);
  }
});

test("Archive and delete reject a stale target with a deletion timestamp even without a reason", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "11111111-1111-4111-8111-111111111111";
  const at = "2026-12-01T00:00:00Z";
  const episodes = [{ id, workspace_id, archived_at: at, deleted_at: at, archive_reason: null }];
  const before = structuredClone(episodes);
  const service = new TongsCommitService(createReadyQueueSupabase({ episodes }), "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspace_id });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "owner", role: "owner" });
  const options = { userAccessToken: "fixture" };
  const error = { status: 409, code: "already_deleted" };
  await assert.rejects(service.archiveWorkpiece(id, { workspace_id }, options), error);
  await assert.rejects(service.deleteWorkpiece(id, { workspace_id, deletion_mode: "full_delete" }, options), error);
  assert.deepEqual(episodes, before);
});

test("Deletion requires a script publication role before performance retention or asset promotion", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "11111111-1111-4111-8111-111111111111";
  const service = new TongsCommitService({}, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({ id: workspace_id });
  service.assertWorkpieceInWorkspace = async () => ({ archived_at: "2026-12-01T00:00:00Z" });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "admin", role: "admin" });
  service.captureWorkpiecePerformanceRetention = async () => assert.fail("Retention must not start");
  for (const deletion_mode of ["full_delete", "delete_keep_performance", "delete_keep_reusable_media"]) {
    await assert.rejects(
      service.deleteWorkpiece(id, { workspace_id, deletion_mode }, { userAccessToken: "fixture" }),
      { status: 403, code: "publication_role_required" },
    );
  }
});

test("Deletion preserves files that another episode references in the registry or asset catalog", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const at = "2026-12-01T00:00:00Z";
  const files = Array.from({ length: 501 }, (_, index) => ({
    workpiece_id: id, path: "recordings/" + index, storage_bucket: "forge-workpieces",
    storage_key: "workpieces/" + id + "/recordings/" + index, bytes: index + 1,
  }));
  const alias = { ...files[500], workpiece_id: other, path: "assets/kept", workspace_id, status: "ready" };
  for (const aliasIn of ["assets", "workpiece_files"]) {
    const db = createReadyQueueSupabase({
      episodes: [{ workspace_id, id, archived_at: at, updated_at: at }, { workspace_id, id: other }],
      files: aliasIn === "assets" ? files : [...files, alias],
      assets: aliasIn === "assets" ? [alias] : [],
    });
    // No publication closure RPC is available. A known alias must block it first.
    const before = structuredClone(db.state);
    const service = new TongsCommitService(db, "forge-workpieces", null);
    service.getWorkspaceOrThrow = async () => ({ id: workspace_id });
    service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "editor", role: "editor" });
    service.captureWorkpiecePerformanceRetention = async () => assert.fail("Retention must not start");
    for (const deletion_mode of ["full_delete", "delete_keep_performance", "delete_keep_reusable_media"]) {
      await assert.rejects(
        service.deleteWorkpiece(id, { workspace_id, deletion_mode }, { userAccessToken: "fixture" }),
        { status: 409, code: "retention_overlap" },
      );
      assert.deepEqual(db.state, before);
    }
  }
});

test("Script cleanup keys cannot remove retained assets or files shared with another episode", async () => {
  const workspace_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const storage_key = "workpieces/" + id + "/script/publications/previous/script.md";
  const at = "2026-12-01T00:00:00Z";
  for (const workpiece_id of [id, other]) {
    const db = createReadyQueueSupabase({
      episodes: [{ workspace_id, id, archived_at: at, updated_at: at }, { workspace_id, id: other }],
      assets: [{
        id: "asset", workspace_id, workpiece_id, path: "assets/reusable", storage_key,
        storage_bucket: "forge-workpieces", metadata_json: { is_reusable: true },
      }],
    });
    const schema = db.schema;
    let closures = 0;
    db.schema = name => ({
      ...schema(name),
      async rpc(operation, input) {
        assert.equal(operation, "close_episode_script_publications");
        assert.deepEqual(input, { p_actor: "editor", p_workspace: workspace_id, p_workpiece: id });
        closures++;
        return { data: [storage_key], error: null };
      },
    });
    db.storage.from = () => assert.fail("A shared object must not be removed");
    const service = new TongsCommitService(db, "forge-workpieces", null);
    service.getWorkspaceOrThrow = async () => ({ id: workspace_id });
    service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "editor", role: "editor" });
    await assert.rejects(
      service.deleteWorkpiece(id, { workspace_id, deletion_mode: "delete_keep_reusable_media" },
        { userAccessToken: "fixture" }),
      { status: 409, code: "retention_overlap" },
    );
    assert.equal(closures, 1);
    assert.equal(db.state.deleteCalls.length, 0);
  }
});

test("Workspace inventory spans pages, separates discarded decisions, and rechecks membership", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const at = "2026-03-10T10:00:00.000Z";
  const episodes = Array.from({length:173}, (_,i)=>({
    id:"11111111-1111-4111-8111-"+String(i).padStart(12,"0"),workspace_id:workspaceId,
    label:"Show",updated_at:at,created_at:at,archived_at:i===0?at:null,
  }));
  const id = episodes[172].id;
  const events = [["take_completed","one"],["take_completed","two"],["take_discarded","two"]]
    .map(([event_name,completion_id])=>({workpiece_id:id,event_name,payload:{completion_id}}));
  const files=Array.from({length:503},(_,i)=>({workpiece_id:id,path:"recordings/"+i,
    bytes:3,storage_bucket:"forge-workpieces",storage_key:"workpieces/"+id+"/recordings/"+i}));
  const db=createReadyQueueSupabase({episodes,files,events});
  const service=new TongsCommitService(db,"forge-workpieces",null);
  let checks=0;
  service.getWorkspaceOrThrow=async()=>({id:workspaceId});
  service.assertWorkspaceRoleFromAccessToken=async(ws,role,token)=>{
    assert.deepEqual([ws,role,token],[workspaceId,"viewer","fixture"]);checks++;
  };
  const list=()=>service.listWorkspaceEpisodes(workspaceId,{userAccessToken:"fixture",includeArchived:true});
  const rows=await list();
  assert.equal(checks,2);
  assert.equal(rows.length,173);
  assert.equal(rows.filter(r=>r.archived_at).length,1);
  const last=rows.find(r=>r.id===id);
  assert.equal(last.inventory.bytes,1509);
  assert.equal(last.inventory.recordings,503);
  assert.equal(last.recording_decision_status,"completed_pending");
  assert.equal(last.recorded,false);
  events.push({workpiece_id:id,event_name:"take_discarded",payload:{completion_id:"one"}});
  assert.equal((await list()).find(r=>r.id===id).recording_decision_status,"discarded");
  service.assertWorkspaceRoleFromAccessToken=async()=>{if(++checks===6)throw Error("membership revoked");};
  await assert.rejects(list,/membership revoked/);
});

function storageInventoryFixture(count = 1) {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const at = "2026-03-10T10:00:00.000Z";
  const episodes = Array.from({ length: count }, (_, index) => ({
    id: "11111111-1111-4111-8111-" + String(index).padStart(12, "0"),
    workspace_id: workspaceId, label: "Episode " + index, updated_at: at, created_at: at,
  }));
  const file = (index, path, bytes, key) => ({
    workpiece_id: episodes[index].id, path, bytes, storage_bucket: "forge-workpieces",
    storage_key: key ?? "workpieces/" + episodes[index].id + "/" + path,
  });
  const asset = (index, path, bytes, key) => ({
    ...file(index, path, bytes, key), workspace_id: workspaceId,
    id: path, status: "ready", metadata_json: { is_reusable: true },
  });
  const read = async (files, assets = []) => {
    const db = createReadyQueueSupabase({ episodes, files, assets });
    const service = new TongsCommitService(db, "forge-workpieces", null);
    service.getWorkspaceOrThrow = async () => ({ id: workspaceId });
    service.assertWorkspaceRoleFromAccessToken = async (ws, role, token) => {
      assert.deepEqual([ws, role, token], [workspaceId, "viewer", "fixture"]);
      return { userId: "reader", role };
    };
    const rows = await service.listWorkspaceEpisodes(workspaceId, {
      userAccessToken: "fixture", includeArchived: true,
    });
    return episodes.map(({ id }) => rows.find(row => row.id === id).inventory);
  };
  return { file, asset, read };
}

test("Episode storage accounts for category bytes without exposing paths or counting placeholders and aliases", async () => {
  const { file, asset, read } = storageInventoryFixture();
  const files = [
    file(0, "script/script.md", 11),
    file(0, "recordings/take.webm", 13),
    file(0, "hammer/session/editor-state.v1.json", 17),
    file(0, "renders/finished.mp4", 19),
    file(0, "exports/episode.mp3", 23),
    file(0, "metadata/titles.json", 29),
    file(0, "recordings/.emptyFolderPlaceholder", 0),
    file(0, "recordings/.keep", 0),
    file(0, "recordings/.gitkeep", 0),
  ];
  const [inventory] = await read(files, [
    asset(0, "assets/cover.png", 31),
    asset(0, "assets/take-alias.webm", 13, files[1].storage_key),
    { ...asset(0, "assets/in-progress.png", 37), status: "pending" },
    { ...asset(0, "assets/foreign.png", 41), workspace_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
  ]);
  assert.deepEqual(inventory.categoryBytes, {
    scripts: 11, recordings: 13, editing: 17, renders: 19, exports: 23, other: 29, assets: 31,
  });
  assert.equal(inventory.bytes, 143);
  assert.equal(inventory.reusableBytes, 44);
  for (const category of Object.keys(inventory.categoryBytes)) assert.equal(inventory[category], 1, category);
  assert.doesNotMatch(JSON.stringify(inventory), /workpieces|titles\.json|editor-state|emptyFolderPlaceholder|storage_key/);
});

test("Episode storage keeps partial byte evidence separate from unavailable totals", async () => {
  const { file, read } = storageInventoryFixture(3);
  const [partial, conflicting, zero] = await read([
    file(0, "recordings/a.wav", 123),
    file(0, "recordings/b.wav", null),
    file(0, "scripts/intro.md", 8),
    file(1, "assets/original", 17),
    file(1, "assets/alias", 22, file(1, "assets/original").storage_key),
  ]);
  assert.equal(partial.bytes, null);
  assert.equal(partial.categoryBytes.recordings, 123);
  assert.equal(partial.categoryBytes.scripts, 8);
  assert.equal(conflicting.bytes, null);
  assert.equal(zero.bytes, 0);
});

test("Ready Hammer masters are rendered media even when the registry labels them as assets", async () => {
  const { asset, read } = storageInventoryFixture();
  const [inventory] = await read([], [
    { ...asset(0, "assets/audio.wav", 43), asset_kind: "hammer_audio_master" },
    { ...asset(0, "assets/video.mp4", 59), asset_kind: "hammer_video_master" },
  ]);
  assert.equal(inventory.renders, 2);
  assert.equal(inventory.categoryBytes.renders, 102);
  assert.equal(inventory.assets, 0);
  assert.equal(inventory.bytes, 102);
});

test("Contradictory sizes for a shared object prevent claiming exact episode or workspace totals", async () => {
  const { file, asset, read } = storageInventoryFixture(2);
  const take = file(0, "recordings/episode.webm", 123);
  const [first, second] = await read([take], [asset(1, "assets/alias", 124, take.storage_key)]);
  assert.equal(first.bytes, null);
  assert.equal(second.bytes, null);
  assert.equal(first.shared.length, 1);
  assert.equal(first.shared[0].group, second.shared[0].group);
});

test("Shared objects get one opaque group per identity across episode and file pages", async () => {
  const { file, asset, read } = storageInventoryFixture(76);
  const files = Array.from({ length: 500 }, (_, i) => file(0, "recordings/" + i, 3));
  const key = files[0].storage_key;
  files.push(
    file(0, "recordings/alias", 3, key),
    { ...file(1, "recordings/different-bucket", 3, key), storage_bucket: "distinct" },
    file(2, "recordings/second-group", 3),
    file(3, "recordings/second-alias", 3, file(2, "recordings/second-group").storage_key),
    file(75, "recordings/shared", 3, key),
  );
  const assets = [asset(75, "assets/alias", 3, key)];
  const rows = await read(files, assets);
  assert.deepEqual(await read(files, assets), rows, "Unchanged input yields stable alias groups");
  assert.equal(rows[0].bytes, 1500);
  assert.equal(rows[0].recordings, 500);
  assert.equal(rows[75].bytes, 3);
  assert.equal(rows[0].shared.length, 1);
  const [{ group }] = rows[0].shared;
  assert.ok(Number.isSafeInteger(group));
  assert.deepEqual(rows[0].shared, [{ group, bytes: 3 }]);
  assert.deepEqual(rows[75].shared, rows[0].shared);
  assert.deepEqual(rows[2].shared, rows[3].shared);
  assert.notEqual(rows[2].shared[0].group, group, "Equal byte counts do not merge distinct objects");
  assert.equal(rows[1].bytes, 3);
  assert.equal(rows[1].shared?.length ?? 0, 0);
  assert.doesNotMatch(JSON.stringify(rows), /forge-workpieces|recordings\/alias|distinct/);
});

test("A missing newest take cannot replace a selected edit or hide a registered older choice", async () => {
  const workspaceId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id="11111111-1111-4111-8111-111111111111";
  const hash="a".repeat(64);
  const path="recordings/good.webm";
  const recordedRows=["broken","good"].map(keep_id=>({workpiece_id:id,keep_id,
    media_path:"recordings/"+keep_id+".webm",media_bytes:1234,media_hash:hash,kept_at:"2026-12-01T00:00:00Z"}));
  const db=createReadyQueueSupabase({recordedRows,files:[{workpiece_id:id,path,bytes:1234,
    storage_bucket:"forge-workpieces",storage_key:"workpieces/"+id+"/"+path,hash_algo:"sha256",hash_value:hash}]});
  const calls=[];
  const authority={rpc:async(name,args)=>{
    calls.push(name);
    return {data:args.p_keep_id?{outcome:"adopted"}:{takes:recordedRows.map(({keep_id})=>({keep_id}))},error:null};
  }};
  const service=new TongsCommitService(db,"forge-workpieces",null,()=>({schema:()=>authority}));
  service.getWorkspaceOrThrow=async()=>({id:workspaceId});
  service.assertWorkpieceInWorkspace=async()=>undefined;
  service.assertWorkspaceRoleFromAccessToken=async()=>undefined;
  const select=keepId=>service.retainedHammerTakes(workspaceId,id,"editor",{keepId,key:"one-operation",expectedId:null});
  assert.deepEqual((await service.retainedHammerTakes(workspaceId,id,"editor")).takes,[{keep_id:"good"}]);
  await assert.rejects(select("broken"),e=>e.code==="recording_unavailable");
  await assert.rejects(service.adoptLatestKeptTakeForHammer(workspaceId,id,{operation_key:"operation-key"},{userAccessToken:"editor"}),e=>e.code==="recording_unavailable");
  assert.equal((await select("good")).outcome,"adopted");
  assert.deepEqual(calls,["list_hammer_retained_takes","select_hammer_retained_take"]);
});

test("TongsCommitService.listWorkspaceCanonicalRecordings returns kept takes grouped by workpiece", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const viewerId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const { ...supabase } = createReadyQueueSupabase({
    workspaceId,
    episodes: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        workspace_id: workspaceId,
        label: "Episode Beta",
        updated_at: "2026-03-18T09:00:00.000Z",
        created_at: "2026-03-10T09:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        workspace_id: workspaceId,
        label: "Episode Alpha",
        updated_at: "2026-03-17T09:00:00.000Z",
        created_at: "2026-03-09T09:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        workspace_id: workspaceId,
        label: "No Take Yet",
        updated_at: "2026-03-16T09:00:00.000Z",
        created_at: "2026-03-08T09:00:00.000Z",
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      },
    ],
    files: [
      {workpiece_id:"11111111-1111-4111-8111-111111111111",path:"recordings/beta/episode-beta.mp4",bytes:4096},
      {workpiece_id:"22222222-2222-4222-8222-222222222222",path:"recordings/episode-alpha.wav",bytes:2048},
    ].map(file=>({...file,hash_algo:"sha256",hash_value:"a".repeat(64),storage_bucket:"forge-workpieces",storage_key:"workpieces/"+file.workpiece_id+"/"+file.path})),
    recordedRows: [
      {
        workpiece_id: "11111111-1111-4111-8111-111111111111",
        completion_id: "44444444-4444-4444-8444-444444444444",
        keep_id: "55555555-5555-4555-8555-555555555555",
        capture_session_id: "66666666-6666-4666-8666-666666666666",
        media_bytes: 4096, media_hash: "a".repeat(64),
        media_path: "recordings/beta/episode-beta.mp4",
        completion_evidence: { artifact_validation: { bytes: 4096, content_type: "video/mp4", original_name: "episode-beta.mp4" } },
        completed_at: "2026-03-18T11:59:00.000Z",
        kept_at: "2026-03-18T12:00:00.000Z",
      },
      {
        workpiece_id: "22222222-2222-4222-8222-222222222222",
        completion_id: "77777777-7777-4777-8777-777777777777",
        keep_id: "88888888-8888-4888-8888-888888888888",
        capture_session_id: "99999999-9999-4999-8999-999999999999",
        media_bytes: 2048, media_hash: "a".repeat(64),
        media_path: "recordings/episode-alpha.wav",
        completion_evidence: { artifact_validation: { bytes: 2048, content_type: "audio/wav", original_name: "episode-alpha.wav" } },
        completed_at: "2026-03-17T11:59:00.000Z",
        kept_at: "2026-03-17T12:00:00.000Z",
      },
    ],
  });

  const service = new TongsCommitService(supabase, "forge-workpieces", null);
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: viewerId,
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
    storage_profile: null,
  });
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: viewerId, role: "viewer" });

  const result = await service.listWorkspaceCanonicalRecordings(workspaceId, {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.source.kind, "cloud_workpiece_recordings");
  assert.equal(result.source.root_path, "workpieces/{workpiece_id}/recordings");
  assert.equal(result.nodes.length, 2);
  assert.equal(result.nodes[0]?.name, "Episode Beta");
  assert.equal(result.nodes[0]?.note, "11111111-1111-4111-8111-111111111111");
  assert.equal(
    result.nodes[0]?.children?.[0]?.path,
    "workpieces/11111111-1111-4111-8111-111111111111/recordings",
  );
  assert.equal(
    result.nodes[0]?.children?.[0]?.children?.[0]?.path,
    "workpieces/11111111-1111-4111-8111-111111111111/recordings/beta",
  );
  assert.equal(
    result.nodes[0]?.children?.[0]?.children?.[0]?.children?.[0]?.path,
    "workpieces/11111111-1111-4111-8111-111111111111/recordings/beta/episode-beta.mp4",
  );
  assert.equal(
    result.nodes[1]?.children?.[0]?.children?.[0]?.path,
    "workpieces/22222222-2222-4222-8222-222222222222/recordings/episode-alpha.wav",
  );
});

test("TongsCommitService.listWorkspaceStorage falls back to owner-prefixed legacy role-root prefix when canonical root is empty", async () => {
  const workspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const ownerUserId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const storageCalls = [];
  const service = new TongsCommitService({
    storage: {
      from(bucket) {
        assert.equal(bucket, "forge-workpieces");
        return {
          async list(path) {
            storageCalls.push(path);

            if (path === `workspaces/${workspaceId}/exports`) {
              return { data: [], error: null };
            }

            if (path === `${ownerUserId}/${workspaceId}/exports`) {
              return {
                data: [
                  {
                    name: "final.mp4",
                    id: "legacy-export",
                    metadata: { size: 16384 },
                    updated_at: "2026-03-18T16:00:00.000Z",
                  },
                ],
                error: null,
              };
            }

            return { data: [], error: null };
          },
        };
      },
    },
  }, "forge-workpieces", null);

  service.assertWorkspaceRoleFromAccessToken = async () => ({
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    role: "viewer",
  });
  service.getWorkspaceOrThrow = async () => ({
    id: workspaceId,
    created_by: ownerUserId,
    created_at: "2026-03-18T00:00:00.000Z",
    updated_at: "2026-03-18T00:00:00.000Z",
    storage_profile: null,
  });

  const result = await service.listWorkspaceStorage(workspaceId, "exports", {
    userAccessToken: "viewer_token",
  });

  assert.deepEqual(storageCalls, [
    `workspaces/${workspaceId}/exports`,
    `${ownerUserId}/${workspaceId}/exports`,
  ]);
  assert.equal(result.source.root_path, `${ownerUserId}/${workspaceId}/exports`);
  assert.equal(result.nodes.length, 1);
  assert.equal(result.nodes[0]?.path, `${ownerUserId}/${workspaceId}/exports/final.mp4`);
});

test("TongsCommitService.listWorkpieceStorage returns nested canonical workpiece nodes", async () => {
  const workpieceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const workspaceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const storageCalls = [];
  const service = new TongsCommitService({
    schema(schemaName) {
      assert.equal(schemaName, "tongs");
      return {
        from(tableName) {
          if (tableName === "episodes") return {select(columns){assert.equal(columns,"workspace_id");return {eq(field,id){assert.equal(field,"id");assert.equal(id,workpieceId);return {async maybeSingle(){return {data:{workspace_id:workspaceId},error:null};}};}};}};
          assert.equal(tableName, "assets");
          return {
            select() {
              return {
                eq(field, value) {
                  assert.equal(field, "workpiece_id");
                  assert.equal(value, workpieceId);
                  return {
                    async eq(innerField, innerValue) {
                      assert.equal(innerField, "status");
                      assert.equal(innerValue, "ready");
                      return { data: [], error: null };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "forge-workpieces");
        return {
          async list(path, options) {
            storageCalls.push({ path, options });

            if (path === `workpieces/${workpieceId}`) {
              return {
                data: [
                  { name: "script" },
                  {
                    name: "manifest.json",
                    id: "file-manifest",
                    metadata: { size: 512 },
                    updated_at: "2026-03-18T12:00:00.000Z",
                  },
                ],
                error: null,
              };
            }

            if (path === `workpieces/${workpieceId}/script`) {
              return {
                data: [
                  {
                    name: "script.md",
                    id: "file-script",
                    metadata: { size: 2048 },
                    updated_at: "2026-03-18T12:05:00.000Z",
                  },
                ],
                error: null,
              };
            }

            return { data: [], error: null };
          },
        };
      },
    },
  }, "forge-workpieces", null);

  service.assertWorkspaceRoleFromAccessToken = async () => ({
    userId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    role: "viewer",
  });
  service.getCradleOrThrow = async () => ({
    id: workpieceId,
    workspace_id: workspaceId,
    label: "Episode A",
    status: "draft",
    manifest_path: "manifest.json",
    metadata: {},
    created_by: null,
    created_at: "2026-03-18T00:00:00.000Z",
    updated_at: "2026-03-18T00:00:00.000Z",
    archived_at: null,
    archived_by: null,
    archive_reason: null,
  });

  const result = await service.listWorkpieceStorage(workpieceId, {
    userAccessToken: "viewer_token",
  });

  assert.equal(result.source.kind, "cloud_workpiece");
  assert.equal(result.source.workspace_id, workspaceId);
  assert.equal(result.source.root_path, `workpieces/${workpieceId}`);
  assert.equal(storageCalls.length, 2);
  assert.equal(storageCalls[0]?.path, `workpieces/${workpieceId}`);
  assert.equal(storageCalls[1]?.path, `workpieces/${workpieceId}/script`);
  assert.equal(result.nodes.length, 2);
  assert.equal(result.nodes[0]?.kind, "directory");
  assert.equal(result.nodes[0]?.path, `workpieces/${workpieceId}/script`);
  assert.equal(result.nodes[0]?.children?.[0]?.path, `workpieces/${workpieceId}/script/script.md`);
  assert.equal(result.nodes[1]?.kind, "file");
  assert.equal(result.nodes[1]?.path, `workpieces/${workpieceId}/manifest.json`);
  assert.equal(result.nodes[1]?.bytes, 512);
});
