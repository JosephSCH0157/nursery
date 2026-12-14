import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {
  NATIVE_FIXTURE_CANDIDATE, NATIVE_FIXTURE_SCHEMA, NATIVE_DRAFTS, NATIVE_IMAGE_PINS,
  nativeCanonicalJson, nativePlanSha256, validateNativeFixturePlan,
  compileSyntheticNativeFixture, syntheticNativePsqlArguments,
} from './lib/h444-er1-native-fixture.mjs';

const h = value => String(value).repeat(64);
const uuid = value => `00000000-0000-0000-0000-${String(value).padStart(12, '0')}`;
const now = Date.parse('2026-12-13T12:01:00.000Z');
function fixture() {
  const plan = {
    schema: NATIVE_FIXTURE_SCHEMA, candidate: NATIVE_FIXTURE_CANDIDATE,
    evidenceKind: 'synthetic-native-fixture-only', operationId: uuid(1),
    target: {kind: 'isolated-local-docker', name: 'forge-h444-er1-2205f33d-native-synthetic',
      containerId: 'a'.repeat(64), systemIdentifier: '1000', database: 'postgres'},
    images: {...NATIVE_IMAGE_PINS},
    preflight: {lineage: 'baseline-v1', head: '20261211234322', historyCount: 55,
      historyVersionsSha256: h(1), cliVersion: '2.84.2', isolationReceiptSha256: h(2),
      emptyDataReceiptSha256: h(3), frozenEvidenceReceiptSha256: h(4)},
    resources: {concurrentLanes: 1, cpuCeiling: 3, memoryMiBCeiling: 5632, reserveMiB: 2048,
      pidsLimit: 256, publishedPorts: [], externalRoutes: []},
    controls: {sourceCredentialsAbsent: true, sourceVaultKeyAbsent: true, isolationBeforeDdl: true,
      writersDrained: true, noPersistentData: true, noContainerLogs: true, authenticInput: false,
      authenticRestoration: false, productionAccess: false, hostedChanges: false, spending: false,
      financialActivation: false, deployment: false, certificationPass: false},
    review: {operator: 'synthetic-operator', reviewer: 'synthetic-independent-reviewer',
      ownerAuthorizationReference: 'SYNTHETIC_OWNER_SCOPE_NOT_APPROVAL', independentReviewSha256: h(5)},
    window: {notBefore: '2026-12-13T12:00:00.000Z', dispatchBefore: '2026-12-13T12:25:00.000Z',
      expiresAt: '2026-12-13T12:30:00.000Z', cleanupDeadline: '2026-12-13T12:30:00.000Z'},
    attempt: {attemptId: uuid(2), maximumAttempts: 1, automaticRetries: 0, journalSha256: h(6),
      createOnly: true, fsynced: true, recordedBeforeDispatch: true},
  };
  return {plan, expected: {candidate: NATIVE_FIXTURE_CANDIDATE, planSha256: nativePlanSha256(plan),
    independentReviewSha256: h(5), attemptJournalSha256: h(6)}};
}
const sources = Object.fromEntries(NATIVE_DRAFTS.map(pin => [pin.path,
  execFileSync('git', ['show', `${NATIVE_FIXTURE_CANDIDATE}:${pin.path}`],
    {maxBuffer: 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}})]));

test('native plan validates only a separately bound synthetic dispatch contract', () => {
  const {plan, expected} = fixture(), result = validateNativeFixturePlan(plan, expected, now);
  assert.equal(result.status, 'SYNTHETIC_DISPATCH_CONTRACT_VALID_ONLY');
  assert.equal(result.executionPerformed, false);assert.equal(result.authenticRestoration, false);assert.equal(result.certified, false);
  assert.equal(result.planSha256, nativePlanSha256(plan));
});

test('exact source compiler preserves draft files and emits one guarded bounded transaction', () => {
  const {plan, expected} = fixture(), before = Object.fromEntries(Object.entries(sources).map(([p,b]) => [p,Buffer.from(b)]));
  const result = compileSyntheticNativeFixture(sources, plan, expected, now);
  assert.equal(result.certified, false);assert.equal(result.executionPerformed, false);
  assert.equal(result.realTargetObservedByCompiler, false);
  assert.equal(result.transaction, 'SINGLE_BOUNDED_SYNTHETIC_TRANSACTION');
  assert.match(result.sql, /SYNTHETIC NATIVE FIXTURE ONLY/);
  assert.equal([...result.sql.matchAll(/^BEGIN;$/gm)].length, 1);
  assert.equal([...result.sql.matchAll(/^COMMIT;$/gm)].length, 1);
  assert.doesNotMatch(result.sql, /raise exception 'H444-ER-1(?: CONTROL| MEDIA)? DRAFT ONLY/);
  assert.ok(result.sql.indexOf('Synthetic target identity mismatch') < result.sql.indexOf('create table tongs.storage_recovery_snapshots'));
  assert.match(result.sql, /pg_catalog\.pg_control_system\(\)/);
  assert.match(result.sql, /Native fixture target must have no user\/workspace\/Storage payload/);
  assert.match(result.sql, /Exact B1 membership required/);
  assert.match(result.sql, /Private native relation contract failed/);
  assert.match(result.sql, /Private native function contract failed/);
  assert.match(result.sql, /transaction_timeout='60s'/);
  assert.match(result.sql, /Native fixture attempt cannot be replayed/);
  assert.match(result.sql, /Native fixture deadline expired/);
  for (const [path, bytes] of Object.entries(sources)) assert.deepEqual(bytes, before[path], path);
  assert.equal(result.draftManifest.length, 3);
});

test('missing, altered, normalized or extra draft bytes cannot compile', () => {
  const {plan, expected} = fixture();
  const missing = {...sources};delete missing[NATIVE_DRAFTS[0].path];
  assert.throws(() => compileSyntheticNativeFixture(missing, plan, expected, now), /complete_draft_set/);
  const extra = {...sources, other: Buffer.from('SELECT 1;')};
  assert.throws(() => compileSyntheticNativeFixture(extra, plan, expected, now), /complete_draft_set/);
  for (const change of [b => Buffer.concat([b, Buffer.from('\n')]), b => Buffer.from(b.toString().replace('force row level security', 'disable row level security')),
    b => Buffer.from(b.toString().replaceAll('\n', '\r\n'))]) {
    const altered = {...sources, [NATIVE_DRAFTS[0].path]: change(sources[NATIVE_DRAFTS[0].path])};
    assert.throws(() => compileSyntheticNativeFixture(altered, plan, expected, now), /draft_(?:size|bytes)_changed/);
  }
});

for (const field of ['authenticInput', 'authenticRestoration', 'productionAccess', 'hostedChanges', 'spending', 'financialActivation', 'deployment', 'certificationPass']) {
  test(`synthetic native contract cannot grant ${field}`, () => {
    const {plan, expected} = fixture();plan.controls[field] = true;expected.planSha256 = nativePlanSha256(plan);
    assert.throws(() => validateNativeFixturePlan(plan, expected, now), new RegExp(field));
  });
}

test('synthetic, independently reviewed target and exact runtime are mandatory', () => {
  const mutations = [
    p => p.evidenceKind='authentic', p => p.target.kind='hosted', p => p.target.name='production',
    p => p.target.containerId='tag-latest', p => p.target.database='postgres; DROP DATABASE x;',
    p => p.preflight.lineage='historical-v1', p => p.preflight.historyCount=444,
    p => p.preflight.cliVersion='latest', p => p.images.storage='latest',
    p => p.review.reviewer=p.review.operator, p => p.controls.isolationBeforeDdl=false,
    p => p.resources.cpuCeiling=4, p => p.resources.memoryMiBCeiling=6000,
    p => p.resources.reserveMiB=0, p => p.resources.concurrentLanes=2,
    p => p.resources.externalRoutes=['internet'], p => p.resources.publishedPorts=[54321],
    p => p.extra='unreviewed',
  ];
  for (const mutate of mutations) {
    const {plan, expected} = fixture();mutate(plan);expected.planSha256=nativePlanSha256(plan);
    assert.throws(() => validateNativeFixturePlan(plan, expected, now));
  }
});

test('plan, independent review and journal cannot be substituted using caller assertions', () => {
  for (const mutate of [p => p.target.systemIdentifier='1001', p => p.review.independentReviewSha256=h(7),
    p => p.attempt.journalSha256=h(7)]) {
    const {plan, expected} = fixture();mutate(plan);
    assert.throws(() => validateNativeFixturePlan(plan, expected, now));
  }
  for (const field of ['createOnly','fsynced','recordedBeforeDispatch']) {
    const {plan, expected} = fixture();plan.attempt[field]=false;expected.planSha256=nativePlanSha256(plan);
    assert.throws(() => validateNativeFixturePlan(plan, expected, now), new RegExp(field));
  }
  for (const mutate of [p => p.attempt.maximumAttempts=2, p => p.attempt.automaticRetries=1]) {
    const {plan, expected} = fixture();mutate(plan);expected.planSha256=nativePlanSha256(plan);
    assert.throws(() => validateNativeFixturePlan(plan, expected, now));
  }
});

test('dispatch/cleanup windows cannot be exceeded or extended beyond thirty minutes', () => {
  const {plan, expected} = fixture();
  for (const time of [Date.parse(plan.window.notBefore)-1, Date.parse(plan.window.dispatchBefore), Date.parse(plan.window.expiresAt)]) {
    assert.throws(() => validateNativeFixturePlan(plan, expected, time), /dispatch_window_closed/);
  }
  for (const mutate of [p => p.window.expiresAt='2026-12-13T12:31:00.000Z',
    p => p.window.cleanupDeadline='2026-12-13T12:31:00.000Z',
    p => p.window.notBefore='2026-02-30T12:00:00.000Z']) {
    const x=fixture();mutate(x.plan);x.expected.planSha256=nativePlanSha256(x.plan);
    assert.throws(() => validateNativeFixturePlan(x.plan,x.expected,now));
  }
});

test('canonical inputs reject hidden/accessor/symbol/sparse values before hashing or cloning', () => {
  assert.throws(() => nativeCanonicalJson({x:undefined}));
  assert.throws(() => nativeCanonicalJson({x:NaN}));
  const sparse=Array(1);sparse.extra=true;assert.throws(() => nativeCanonicalJson(sparse));
  const hidden={};Object.defineProperty(hidden,'secret',{value:'ignored',enumerable:false});assert.throws(() => nativeCanonicalJson(hidden));
  assert.throws(() => nativeCanonicalJson({get dynamic(){throw new Error('must not read');}}), /enumerable_data_keys/);
  assert.throws(() => nativeCanonicalJson({[Symbol('hidden')]:true}));
});

test('psql fixture invocation is noninteractive and cannot supply a connection URI or startup file', () => {
  const {plan}=fixture();assert.deepEqual(syntheticNativePsqlArguments(plan), ['-X','--no-password','--set','ON_ERROR_STOP=1','--dbname','postgres']);
  assert.throws(() => syntheticNativePsqlArguments({target:{database:'postgresql://production'}}));
});
