import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL("../../../supabase/migrations/20261206050000_hearth_stt_upload_object_authority.sql", import.meta.url),
  "utf8",
);
const handler = readFileSync(
  new URL("../../../apps/nursery/server/hearth/create-hearth-ai-handler.ts", import.meta.url),
  "utf8",
);
const client = readFileSync(
  new URL("../../../apps/hearth/src/lib/hearth-chat-api.ts", import.meta.url),
  "utf8",
);
const matrix = readFileSync(
  new URL("../../../apps/nursery/tests/forge-money-path-matrix.test.mts", import.meta.url),
  "utf8",
);

function functionBody(name) {
  return migration.match(new RegExp(`create or replace function tongs\\.${name}[\\s\\S]*?\\n\\$\\$;`))?.[0] ?? "";
}

test("canonical STT uploads bind uploader, workspace, workpiece, key, size, and state", () => {
  assert.match(migration, /create table tongs\.hearth_stt_uploads/);
  assert.match(migration, /uploaded_by uuid not null references auth\.users\(id\)/);
  assert.match(migration, /foreign key \(workpiece_id, workspace_id\)[\s\S]*references tongs\.episodes\(id, workspace_id\)/);
  assert.match(migration, /storage_key = format\([\s\S]*workpieces\/%s\/stt\/%s\.%s/);
  assert.match(migration, /state in \('prepared', 'ready', 'consumed'\)/);
  assert.match(migration, /byte_size between 1 and 10485760/);
  assert.match(migration, /alter table tongs\.hearth_stt_uploads enable row level security/);
  assert.match(migration, /revoke all on table tongs\.hearth_stt_uploads[\s\S]*from public, anon, authenticated, service_role/);
});

test("user JWT RPCs enforce uploader membership and exact object state", () => {
  const prepare = functionBody("prepare_hearth_stt_upload");
  const finalize = functionBody("finalize_hearth_stt_upload");
  const resolve = functionBody("resolve_hearth_stt_upload");
  const consume = functionBody("consume_hearth_stt_upload");
  assert.match(prepare, /auth\.uid\(\)/);
  assert.match(prepare, /tongs\.has_workspace_role\(v_workspace_id, 'viewer'\)/);
  for (const body of [finalize, resolve, consume]) {
    assert.match(body, /uploaded_by is distinct from v_actor/);
    assert.match(body, /tongs\.has_workspace_role\(v_upload\.workspace_id, 'viewer'\)/);
    assert.match(body, /e\.id = v_upload\.workpiece_id[\s\S]*e\.workspace_id = v_upload\.workspace_id/);
  }
  assert.match(finalize, /select \(o\.metadata ->> 'size'\)::bigint, o\.owner_id/);
  assert.match(finalize, /from storage\.objects o[\s\S]*v_object_size is distinct from v_upload\.byte_size/);
  assert.match(resolve, /v_upload\.state <> 'ready'/);
  assert.match(consume, /from storage\.objects o[\s\S]*v_object_owner_id is distinct from v_actor::text/);
  assert.match(consume, /set state = 'consumed', consumed_at = now\(\)/);
});

test("handler resolves authority before a caller-scoped Storage download", () => {
  const resolveAt = handler.indexOf('fn: "resolve_hearth_stt_upload"');
  const downloadAt = handler.indexOf(".download(storageKey)", resolveAt);
  assert.ok(resolveAt >= 0 && downloadAt > resolveAt);
  const boundary = handler.slice(resolveAt, downloadAt + 32);
  assert.match(boundary, /createClient<Database>\(supabaseUrl, supabaseRpcKey/);
  assert.match(boundary, /authorization: `Bearer \$\{bearerToken\}`/);
  assert.doesNotMatch(boundary, /bodyRaw\.(?:storage_key|workpiece_id|workspace_id|mime_type)/);
});

test("browser upload preserves the prepare, upload, finalize, transcript flow", () => {
  const prepareAt = client.indexOf("/rest/v1/rpc/prepare_hearth_stt_upload");
  const uploadAt = client.indexOf("/storage/v1/object/", prepareAt);
  const finalizeAt = client.indexOf("/rest/v1/rpc/finalize_hearth_stt_upload", uploadAt);
  const transcriptAt = client.indexOf("upload_id: uploadId", finalizeAt);
  assert.ok(prepareAt >= 0 && uploadAt > prepareAt && finalizeAt > uploadAt && transcriptAt > finalizeAt);
  assert.match(client.slice(prepareAt, finalizeAt), /authorization: `Bearer \$\{accessToken\}`/);
  assert.doesNotMatch(client.slice(finalizeAt, transcriptAt + 32), /storage_key: storageKey/);
});

test("privileged deletion requires an authorized consumed transition", () => {
  const consumeAt = handler.indexOf('fn: "consume_hearth_stt_upload"');
  const removeAt = handler.indexOf(".remove([consumedAuthority.storageKey])", consumeAt);
  assert.ok(consumeAt >= 0 && removeAt > consumeAt);
  assert.match(handler.slice(consumeAt, removeAt), /consumedAuthority\.storageKey === uploadAuthority\.storageKey/);
});

test("cross-tenant denial precedes Storage and provider calls in every rollout mode", () => {
  assert.match(matrix, /\["inactive", "shadow", "enforce", "halt_new"\]/);
  assert.match(matrix, /response\.status, 403/);
  assert.match(matrix, /sttStorageReads\.length, 0/);
  assert.match(matrix, /sttCalls, 0/);
});
