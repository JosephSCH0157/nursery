// Pure compiler/dispatch contract for an owner-authorized SYNTHETIC native
// fixture. No filesystem, credentials, decryption, transport or execution.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const NATIVE_FIXTURE_CANDIDATE = '2205f33d080581bea019728b64e63358b2a769f3';
export const NATIVE_FIXTURE_SCHEMA = 'forge.h444-er1-synthetic-native-plan.v1';
export const NATIVE_DRAFTS = Object.freeze([
  {path: 'docs/database/proposals/h444-er1-recovery-bindings.draft.sql', bytes: 15491,
    sha256: '734e25bc6621fe21a5c75678cc548742a17c442e5102327a0c797f93cc23b731', label: ''},
  {path: 'docs/database/proposals/h444-er1-control-integration.draft.sql', bytes: 33914,
    sha256: '61f78549319128ccc4fb37c7c629347296f0fea4d5eb81b345da62d45c6c7861', label: ' CONTROL'},
  {path: 'docs/database/proposals/h444-er1-media-integration.draft.sql', bytes: 36922,
    sha256: '1c967cf5751bbef8e996782bf6a726252cd2bf5077d78ee8e396728493f397e4', label: ' MEDIA'},
]);
export const NATIVE_IMAGE_PINS = Object.freeze({
  postgres: 'sha256:965e2dfb5a23a0d6541b6106541e777b303656ebabd4e878746b189d550c0a66',
  storage: 'sha256:1955b9c9196d3c4b18fd673809d09d5dd5169c6a76782244eca1c2ab9ea6b0b0',
  auth: 'sha256:87db8c737af49a64236c461882ed3925f8b1e5c2c47176c64694dedc65153573',
  rest: 'sha256:8b53afca2e239bc90a0facdb880710232886c38dae5743a57d66056e96d5596a',
});
const TABLES = Object.freeze(['storage_recovery_snapshots', 'storage_recovery_runs',
  'storage_recovery_generations', 'storage_recovery_seals', 'storage_recovery_local_target',
  'storage_recovery_run_phases', 'storage_recovery_candidate_intents', 'storage_recovery_attempts',
  'storage_recovery_placements', 'storage_recovery_manifest_receipts',
  'storage_recovery_brand_inspection_leases', 'storage_recovery_brand_inspections']);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = (value, name) => assert.match(value ?? '', /^[a-f0-9]{64}$/, name);
const id = (value, name) => assert.match(value ?? '', /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/, name);
function canonical(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') { assert.ok(Number.isFinite(value), 'finite_json_number');return value; }
  assert.ok(value && typeof value === 'object', 'json_data_only');
  if (Array.isArray(value)) {
    assert.deepEqual(Reflect.ownKeys(value), [...value.keys()].map(String).concat('length'), 'dense_json_array');
    for (let i = 0; i < value.length; i++) assert.ok('value' in Object.getOwnPropertyDescriptor(value, String(i)), 'data_array');
    return value.map(canonical);
  }
  assert.equal(Object.getPrototypeOf(value), Object.prototype, 'plain_json_object');
  const keys = Reflect.ownKeys(value);
  assert.ok(keys.every(key => typeof key === 'string'), 'no_symbol_keys');
  for (const key of keys) { const d = Object.getOwnPropertyDescriptor(value, key);assert.ok(d.enumerable && 'value' in d, 'enumerable_data_keys'); }
  return Object.fromEntries(keys.sort().map(key => [key, canonical(value[key])]));
}
export const nativeCanonicalJson = value => JSON.stringify(canonical(value));
export const nativePlanSha256 = value => hash(nativeCanonicalJson(value));
function exact(value, fields, name) {
  canonical(value);
  assert.ok(value && !Array.isArray(value) && typeof value === 'object', name);
  assert.deepEqual(Object.keys(value).sort(), [...fields].sort(), name);
}
function reference(value, name) { assert.ok(typeof value === 'string' && value.length > 0 && value.length <= 512 && !/[\x00-\x1f*?]/.test(value), name); }
function utc(value, name) {
  assert.match(value ?? '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, name);
  const n = Date.parse(value);assert.ok(Number.isFinite(n) && new Date(n).toISOString() === value, name);return n;
}

/** Expected hashes are independently reviewed inputs, not values authenticated
 * by caller booleans. This validator never creates approval/journal evidence. */
export function validateNativeFixturePlan(plan, expected, now) {
  exact(expected, ['candidate', 'planSha256', 'independentReviewSha256', 'attemptJournalSha256'], 'expected_bindings');
  exact(plan, ['schema', 'candidate', 'evidenceKind', 'operationId', 'target', 'images', 'preflight',
    'resources', 'controls', 'review', 'window', 'attempt'], 'native_plan');
  assert.equal(plan.schema, NATIVE_FIXTURE_SCHEMA);
  assert.equal(plan.candidate, NATIVE_FIXTURE_CANDIDATE);
  assert.equal(plan.candidate, expected.candidate);
  assert.equal(plan.evidenceKind, 'synthetic-native-fixture-only');
  id(plan.operationId, 'operation_uuid');
  exact(plan.target, ['kind', 'name', 'containerId', 'systemIdentifier', 'database'], 'target');
  assert.equal(plan.target.kind, 'isolated-local-docker');
  assert.match(plan.target.name, /^forge-h444-er1-2205f33d-native-[a-z0-9-]+$/);
  assert.match(plan.target.containerId, /^[a-f0-9]{64}$/);
  assert.match(plan.target.systemIdentifier, /^[0-9]{1,20}$/);
  assert.match(plan.target.database, /^[a-z][a-z0-9_]{0,62}$/);
  assert.deepEqual(plan.images, NATIVE_IMAGE_PINS, 'runtime_pins');
  exact(plan.preflight, ['lineage', 'head', 'historyCount', 'historyVersionsSha256', 'cliVersion',
    'isolationReceiptSha256', 'emptyDataReceiptSha256', 'frozenEvidenceReceiptSha256'], 'preflight');
  assert.equal(plan.preflight.lineage, 'baseline-v1');
  assert.equal(plan.preflight.head, '20261211234322');
  assert.equal(plan.preflight.historyCount, 55);
  assert.equal(plan.preflight.cliVersion, '2.84.2');
  for (const field of ['historyVersionsSha256', 'isolationReceiptSha256', 'emptyDataReceiptSha256', 'frozenEvidenceReceiptSha256']) digest(plan.preflight[field], field);
  exact(plan.resources, ['concurrentLanes', 'cpuCeiling', 'memoryMiBCeiling', 'reserveMiB', 'pidsLimit', 'publishedPorts', 'externalRoutes'], 'resources');
  assert.equal(plan.resources.concurrentLanes, 1);
  assert.ok(plan.resources.cpuCeiling > 0 && plan.resources.cpuCeiling <= 3);
  assert.ok(Number.isInteger(plan.resources.memoryMiBCeiling) && plan.resources.memoryMiBCeiling > 0 && plan.resources.memoryMiBCeiling <= 5632);
  assert.ok(Number.isInteger(plan.resources.reserveMiB) && plan.resources.reserveMiB >= 2048);
  assert.ok(Number.isInteger(plan.resources.pidsLimit) && plan.resources.pidsLimit > 0 && plan.resources.pidsLimit <= 256);
  assert.deepEqual(plan.resources.publishedPorts, []);assert.deepEqual(plan.resources.externalRoutes, []);
  exact(plan.controls, ['sourceCredentialsAbsent', 'sourceVaultKeyAbsent', 'isolationBeforeDdl',
    'writersDrained', 'noPersistentData', 'noContainerLogs', 'authenticInput', 'authenticRestoration',
    'productionAccess', 'hostedChanges', 'spending', 'financialActivation', 'deployment', 'certificationPass'], 'controls');
  for (const field of ['sourceCredentialsAbsent', 'sourceVaultKeyAbsent', 'isolationBeforeDdl', 'writersDrained', 'noPersistentData', 'noContainerLogs']) assert.equal(plan.controls[field], true, field);
  for (const field of ['authenticInput', 'authenticRestoration', 'productionAccess', 'hostedChanges', 'spending', 'financialActivation', 'deployment', 'certificationPass']) assert.equal(plan.controls[field], false, field);
  exact(plan.review, ['operator', 'reviewer', 'ownerAuthorizationReference', 'independentReviewSha256'], 'review');
  for (const field of ['operator', 'reviewer', 'ownerAuthorizationReference']) reference(plan.review[field], field);
  assert.notEqual(plan.review.operator, plan.review.reviewer, 'independent_reviewer');
  digest(plan.review.independentReviewSha256, 'review_hash');assert.equal(plan.review.independentReviewSha256, expected.independentReviewSha256);
  exact(plan.window, ['notBefore', 'dispatchBefore', 'expiresAt', 'cleanupDeadline'], 'window');
  const start = utc(plan.window.notBefore, 'not_before'), dispatch = utc(plan.window.dispatchBefore, 'dispatch_before');
  const expiry = utc(plan.window.expiresAt, 'expiry'), cleanup = utc(plan.window.cleanupDeadline, 'cleanup');
  assert.ok(dispatch > start && dispatch <= expiry && expiry - start <= 30 * 60 * 1000 && cleanup <= expiry && cleanup >= dispatch, 'bounded_window');
  assert.ok(Number.isFinite(now) && now >= start && now < dispatch, 'dispatch_window_closed');
  exact(plan.attempt, ['attemptId', 'maximumAttempts', 'automaticRetries', 'journalSha256', 'createOnly', 'fsynced', 'recordedBeforeDispatch'], 'attempt');
  id(plan.attempt.attemptId, 'attempt_uuid');assert.equal(plan.attempt.maximumAttempts, 1);assert.equal(plan.attempt.automaticRetries, 0);
  for (const field of ['createOnly', 'fsynced', 'recordedBeforeDispatch']) assert.equal(plan.attempt[field], true, field);
  digest(plan.attempt.journalSha256, 'journal_hash');assert.equal(plan.attempt.journalSha256, expected.attemptJournalSha256);
  digest(expected.planSha256, 'reviewed_plan_hash');assert.equal(nativePlanSha256(plan), expected.planSha256, 'reviewed_plan_changed');
  return {status: 'SYNTHETIC_DISPATCH_CONTRACT_VALID_ONLY', planSha256: expected.planSha256,
    executionPerformed: false, authenticRestoration: false, certified: false};
}

function payload(bytes, pin) {
  assert.ok(Buffer.isBuffer(bytes), 'exact_git_bytes_required');
  assert.equal(bytes.length, pin.bytes, 'draft_size_changed');assert.equal(hash(bytes), pin.sha256, 'draft_bytes_changed');
  const sql = bytes.toString('utf8');
  const prefix = 'begin;\n', start = sql.indexOf(prefix);
  assert.ok(start >= 0 && sql.indexOf(prefix, start + prefix.length) < 0, 'one_outer_begin');
  const fence = `do $draft_only$ begin\n  raise exception 'H444-ER-1${pin.label} DRAFT ONLY: application is not authorized';\nend $draft_only$;`;
  assert.equal(sql.split(fence).length, 2, 'exact_draft_fence_required');
  assert.ok(sql.endsWith('commit;\n') || sql.endsWith('commit;\n\n'), 'outer_commit_required');
  const body = sql.slice(0, start) + sql.slice(start + prefix.length);
  const withoutFence = body.replace(fence, '-- Exact draft fence replaced only by the reviewed synthetic target guard.');
  return withoutFence.replace(/commit;\n(?:\n)?$/, '');
}
const literal = value => `'${String(value).replaceAll("'", "''")}'`;

/** Compiles exact reviewed source into ONE synthetic-only transaction. Original
 * draft files remain fenced. Root's separately reviewed runner owns dispatch,
 * observing target identity, isolation, durable journal and bounded cleanup. */
export function compileSyntheticNativeFixture(files, plan, expected, now) {
  const validation = validateNativeFixturePlan(plan, expected, now);
  assert.ok(files && Object.getPrototypeOf(files) === Object.prototype, 'plain_draft_map');
  assert.deepEqual(Reflect.ownKeys(files).sort(), NATIVE_DRAFTS.map(p => p.path).sort(), 'complete_draft_set');
  const bodies = NATIVE_DRAFTS.map(pin => payload(files[pin.path], pin));
  const tables = TABLES.map(literal).join(',');
  const sql = `-- SYNTHETIC NATIVE FIXTURE ONLY: no authentic input or recovery certificate.\nBEGIN;\nSET LOCAL statement_timeout='30s';\nSET LOCAL lock_timeout='2s';\nSET LOCAL idle_in_transaction_session_timeout='30s';\nSET LOCAL transaction_timeout='60s';\nSET LOCAL check_function_bodies=on;\nSET LOCAL timezone='UTC';\nDO $synthetic_target$\nDECLARE versions text; n bigint; head text; installed text;\nBEGIN\n IF current_user<>'postgres' OR current_database()<>${literal(plan.target.database)}\n OR (SELECT system_identifier::text FROM pg_catalog.pg_control_system())<>${literal(plan.target.systemIdentifier)} THEN RAISE EXCEPTION 'Synthetic target identity mismatch';END IF;\n IF clock_timestamp()<${literal(plan.window.notBefore)}::timestamptz OR clock_timestamp()>=${literal(plan.window.dispatchBefore)}::timestamptz THEN RAISE EXCEPTION 'Native dispatch window closed';END IF;\n SELECT lineage INTO STRICT installed FROM forge_meta.database_lineage WHERE singleton;\n IF installed<>'baseline-v1' THEN RAISE EXCEPTION 'Synthetic native fixture requires governed B1';END IF;\n SELECT count(*),max(version),string_agg(version,E'\\n' ORDER BY version) INTO n,head,versions FROM supabase_migrations.schema_migrations;\n IF n<>55 OR head<>'20261211234322' OR encode(extensions.digest(convert_to(versions,'UTF8'),'sha256'),'hex')<>${literal(plan.preflight.historyVersionsSha256)} THEN RAISE EXCEPTION 'Exact B1 membership required';END IF;\n IF EXISTS(SELECT 1 FROM auth.users) OR EXISTS(SELECT 1 FROM tongs.workspaces) OR EXISTS(SELECT 1 FROM storage.objects) THEN RAISE EXCEPTION 'Native fixture target must have no user/workspace/Storage payload';END IF;\n IF to_regclass('forge_meta.h444_er1_native_fixture_target') IS NOT NULL THEN RAISE EXCEPTION 'Native fixture attempt cannot be replayed';END IF;\nEND $synthetic_target$;\nCREATE TABLE forge_meta.h444_er1_native_fixture_target(singleton boolean PRIMARY KEY CHECK(singleton),operation_id uuid NOT NULL,candidate text NOT NULL,plan_sha256 text NOT NULL,attempt_id uuid NOT NULL,journal_sha256 text NOT NULL,evidence_kind text NOT NULL CHECK(evidence_kind='SYNTHETIC_ONLY'));\nALTER TABLE forge_meta.h444_er1_native_fixture_target OWNER TO postgres;\nALTER TABLE forge_meta.h444_er1_native_fixture_target ENABLE ROW LEVEL SECURITY;\nALTER TABLE forge_meta.h444_er1_native_fixture_target FORCE ROW LEVEL SECURITY;\nREVOKE ALL ON TABLE forge_meta.h444_er1_native_fixture_target FROM PUBLIC,anon,authenticated,service_role;\nINSERT INTO forge_meta.h444_er1_native_fixture_target VALUES(true,${literal(plan.operationId)}::uuid,${literal(plan.candidate)},${literal(expected.planSha256)},${literal(plan.attempt.attemptId)}::uuid,${literal(plan.attempt.journalSha256)},'SYNTHETIC_ONLY');\n${bodies.join('\n')}\nDO $native_acl$\nDECLARE r record;\nBEGIN\n FOR r IN SELECT c.oid,c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity,c.relname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='tongs' AND c.relname=ANY(ARRAY[${tables}]) LOOP\n  IF pg_catalog.pg_get_userbyid(r.relowner)<>'postgres' OR NOT r.relrowsecurity OR NOT r.relforcerowsecurity OR EXISTS(SELECT 1 FROM pg_catalog.aclexplode(coalesce(r.relacl,pg_catalog.acldefault('r',r.relowner))) a WHERE a.grantee<>r.relowner) OR EXISTS(SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid=r.oid) THEN RAISE EXCEPTION 'Private native relation contract failed: %',r.relname;END IF;\n END LOOP;\n IF (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='tongs' AND c.relname=ANY(ARRAY[${tables}]))<>${TABLES.length} THEN RAISE EXCEPTION 'Native relation inventory incomplete';END IF;\n FOR r IN SELECT p.oid,p.proname,p.proowner,p.proacl,p.proconfig FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='tongs' AND p.proname ~ '^(_storage_recovery|_guard_storage_recovery|_deny_storage_recovery|_consume_storage_recovery|claim_storage_recovery|recheck_storage_recovery|complete_storage_recovery|release_storage_recovery)' LOOP\n  IF pg_catalog.pg_get_userbyid(r.proowner)<>'postgres' OR NOT coalesce(r.proconfig @> ARRAY['search_path=pg_catalog'],false) OR EXISTS(SELECT 1 FROM pg_catalog.aclexplode(coalesce(r.proacl,pg_catalog.acldefault('f',r.proowner))) a WHERE a.grantee<>r.proowner) THEN RAISE EXCEPTION 'Private native function contract failed: %',r.proname;END IF;\n END LOOP;\n IF clock_timestamp()>=${literal(plan.window.expiresAt)}::timestamptz THEN RAISE EXCEPTION 'Native fixture deadline expired';END IF;\nEND $native_acl$;\nCOMMIT;\n`;
  return {...validation, schema: 'forge.h444-er1-synthetic-native-payload.v1',
    sql, sqlSha256: hash(sql), draftManifest: NATIVE_DRAFTS.map(({path, bytes, sha256}) => ({path, bytes, sha256})),
    transaction: 'SINGLE_BOUNDED_SYNTHETIC_TRANSACTION', realTargetObservedByCompiler: false};
}

export function syntheticNativePsqlArguments(plan) {
  assert.match(plan?.target?.database ?? '', /^[a-z][a-z0-9_]{0,62}$/);
  return ['-X', '--no-password', '--set', 'ON_ERROR_STOP=1', '--dbname', plan.target.database];
}
