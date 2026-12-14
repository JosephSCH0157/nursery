import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {
  NATIVE_BODY_COUNT, NATIVE_BODY_BYTES, RECOVERY_PRIVATE_RELATIONS,
  NATIVE_FINANCIAL_RELATIONS, NATIVE_FINANCIAL_FINGERPRINT_SQL,
  makeSyntheticNativeBodies, makeSyntheticNativeCases,
} from './lib/h444-er1-native-cases.mjs';

const id = n => `ee444000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const bodyOptions = () => ({workspaceId: id(1), workpieceId: id(2)});
const context = () => ({fixtureOnly: true, lineage: 'baseline-v1', runId: id(3), unboundRunId: id(4),
  snapshotId: id(5), workspaceId: id(1), workpieceId: id(2), actorId: id(6), otherActorId: id(7),
  brandRevisionId: id(8), workerId: id(9), newOperationId: id(10), head: '20261211234322', baselineCount: 55,
  refs: Object.fromEntries(['manifest', 'brand', 'quarantined', 'approved', 'retired', 'revoked', 'ordinary', 'unresolved']
    .map((name, n) => [name, {objectId: id(20 + n), version: `synthetic-original-${n}`}]))});

test('synthetic body fixture has exactly475 bodies and447475 bytes with real hashes', () => {
  const fixture = makeSyntheticNativeBodies(bodyOptions());
  assert.equal(fixture.bodyCount, NATIVE_BODY_COUNT);
  assert.equal(fixture.bodyBytes, NATIVE_BODY_BYTES);
  assert.equal(fixture.bodies.length, 475);
  assert.equal(fixture.bodies.reduce((sum, row) => sum + row.bytes.length, 0), 447475);
  assert.equal(new Set(fixture.bodies.map(row => row.key)).size, 475);
  for (const row of fixture.bodies) {
    assert.equal(row.sha256, hash(row.bytes));
    assert.equal(row.size, row.bytes.length);
    assert.equal(row.fixtureOnly, true);
  }
  assert.deepEqual(JSON.parse(fixture.bodies[0].bytes), {synthetic_native_fixture: true, workpiece_id: id(2)});
  assert.equal(fixture.acceptedEvidenceRead, false);
  assert.equal(fixture.authenticInventory, false);
  assert.equal(fixture.certified, false);
});

test('no video placeholder is presented as real native media proof', () => {
  const fixture = makeSyntheticNativeBodies(bodyOptions());
  assert.equal(fixture.brandNativeProbeRequired, true);
  assert.equal(fixture.brandBodyProvided, false);
  assert.match(fixture.bodies[1].bytes.toString(), /PLACEHOLDER_NOT_VALID_VIDEO/);
});

test('provided synthetic media changes filler budget without manufacturing probe evidence', () => {
  const bytes = Buffer.alloc(4096, 1), fixture = makeSyntheticNativeBodies({...bodyOptions(), brandBody: bytes});
  assert.equal(fixture.brandBodyProvided, true);
  assert.equal(fixture.brandNativeProbeRequired, true);
  assert.deepEqual(fixture.bodies[1].bytes, bytes);
  assert.equal(fixture.bodies.reduce((sum, row) => sum + row.size, 0), 447475);
  bytes[0] = 2;
  assert.equal(fixture.bodies[1].bytes[0], 1, 'caller buffer is copied');
  assert.throws(() => makeSyntheticNativeBodies({...bodyOptions(), brandBody: Buffer.alloc(447475)}), /body_budget/);
});

test('fixtures are deterministic and equal-sized fillers retain separate content identities', () => {
  const first = makeSyntheticNativeBodies(bodyOptions()), second = makeSyntheticNativeBodies(bodyOptions());
  assert.deepEqual(first.bodies.map(row => row.sha256), second.bodies.map(row => row.sha256));
  assert.equal(new Set(first.bodies.slice(2).map(row => row.sha256)).size, 473);
});

test('unexpected private-input, hosted or authentic fields cannot enter synthetic fixture scope', () => {
  for (const key of ['ciphertext', 'credential', 'hosted', 'authenticEvidencePath']) {
    assert.throws(() => makeSyntheticNativeBodies({...bodyOptions(), [key]: 'not-allowed'}), /body_options_fields/);
    assert.throws(() => makeSyntheticNativeCases({...context(), [key]: 'not-allowed'}), /case_context_fields/);
  }
  assert.throws(() => makeSyntheticNativeCases({...context(), fixtureOnly: false}), /synthetic_B1/);
  assert.throws(() => makeSyntheticNativeCases({...context(), lineage: 'historical-v1'}), /synthetic_B1/);
});

test('native case contract retains all six controls and grants no result or execution authority', () => {
  const plan = makeSyntheticNativeCases(context());
  assert.deepEqual([...new Set(plan.cases.map(row => row.control))].sort(),
    ['brand-inspection', 'canonical-integrity', 'financial-accounting', 'provenance', 'stale-writers', 'tenant-quarantine']);
  assert.equal(plan.connected, false);
  assert.equal(plan.resourcesCreated, false);
  assert.equal(plan.acceptedEvidenceRead, false);
  assert.equal(plan.certified, false);
  assert.match(plan.requiredPredecessor, /governed-B1/);
  assert.ok(plan.requiredExternalProofs.some(value => /Actual public Storage/.test(value)));
  assert.ok(plan.requiredExternalProofs.some(value => /Two independent SQL connections/.test(value)));
});

test('SQL recipes never bootstrap SSOT or invent migration history', () => {
  const plan = makeSyntheticNativeCases(context());
  for (const row of plan.cases.filter(row => row.kind === 'sql')) {
    assert.doesNotMatch(row.sql, /create\s+(?:table|schema|role)|(?:insert\s+into|update|delete\s+from)\s+(?:supabase_migrations\.|forge_meta\.)|session_replication_role|disable trigger|migration repair|include-all/i, row.id);
    assert.equal(row.authenticExecution, false);
    assert.equal(row.evidenceKind, 'synthetic-only');
  }
});

test('financial snapshot uses every exact protected relation without mutating financial state', () => {
  const source = readFileSync('supabase/tests/storage_authentic_predecessor.sql', 'utf8');
  const canonical = [...new Set([...source.matchAll(/from tongs\.([a-z_]+) x/g)].map(match => match[1]))].sort();
  assert.deepEqual([...NATIVE_FINANCIAL_RELATIONS].sort(), canonical);
  assert.doesNotMatch(NATIVE_FINANCIAL_FINGERPRINT_SQL, /insert|update|delete|grant|activate/i);
  const plan = makeSyntheticNativeCases(context());
  assert.equal(plan.cases.find(row => row.id === 'financial-before').capture, 'financial-fingerprint');
  assert.equal(plan.cases.find(row => row.id === 'financial-after').mustEqualCapture, 'financial-fingerprint');
});

test('current B1 membership, concrete relations and no-grants checks are explicit', () => {
  const plan = makeSyntheticNativeCases(context());
  assert.equal(RECOVERY_PRIVATE_RELATIONS.length, 12);
  assert.match(plan.cases.find(row => row.id === 'current-B1-membership').sql, /count\(\*\)=55/);
  assert.match(plan.cases.find(row => row.id === 'current-B1-membership').sql, /20261211234322/);
  assert.match(plan.cases.find(row => row.id === 'no-ordinary-table-privileges').sql, /has_table_privilege/);
  assert.match(plan.cases.find(row => row.id === 'no-ordinary-recovery-function-execute').sql, /has_function_privilege/);
  assert.throws(() => makeSyntheticNativeCases({...context(), head: '20261299999999'}), /reviewed_candidate_tail/);
});

test('current source identities are distinct and opaque tokens are SQL-quoted, not executable text', () => {
  const c = context();
  c.refs.manifest.version = "quote'; select secret; --";
  const plan = makeSyntheticNativeCases(c);
  const query = plan.cases.find(row => row.id === 'manifest-stale-original-token-denied').sql;
  assert.match(query, /quote''; select secret; --/);
  const wrong = context(); wrong.refs.brand.objectId = wrong.refs.manifest.objectId;
  assert.throws(() => makeSyntheticNativeCases(wrong), /distinct_fixture_objects/);
});

test('native candidate tests require actual Storage login and do not pretend SQL proves public API behavior', () => {
  const plan = makeSyntheticNativeCases(context());
  const tests = plan.cases.filter(row => row.id.startsWith('candidate-'));
  assert.equal(tests.length, 5);
  for (const row of tests) {
    assert.equal(row.connection, 'actual-storage-login');
    assert.equal(row.expectedScalar, 'f');
    assert.match(row.limitation, /public API/);
  }
});

test('known disposition-label confusion is an explicit required rejection, not a passed assumption', () => {
  const row = makeSyntheticNativeCases(context()).cases.find(row => row.id === 'mislabelled-restricted-source-cannot-become-brand');
  assert.equal(row.kind, 'generation-row-variant');
  assert.equal(row.expected, 'reject');
  assert.equal(row.mutation.sourceDisposition, 'ordinary');
  assert.equal(row.mutation.sourceReference, 'quarantined');
  assert.match(row.knownReviewConcern, /actual quarantine/);
  assert.equal(row.certified, false);
});
