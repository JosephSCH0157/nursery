// Offline compiler regressions only. No Docker, SQL execution or source evidence.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {NATIVE_FIXTURE_CANDIDATE, NATIVE_FIXTURE_SCHEMA, NATIVE_DRAFTS, NATIVE_IMAGE_PINS,
  nativePlanSha256, compileSyntheticNativeFixture} from './lib/h444-er1-native-fixture.mjs';
import {DISPOSITION_SUCCESSOR, DISPOSITION_PRIVATE_SIGNATURES,
  compileSyntheticNativeDispositionFixture} from './lib/h444-er1-native-successor-fixture.mjs';

const h = n => String(n).repeat(64), uuid = n => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const now = Date.parse('2026-12-13T12:01:00.000Z');
function fixture() {
  const plan = {schema: NATIVE_FIXTURE_SCHEMA, candidate: NATIVE_FIXTURE_CANDIDATE,
    evidenceKind: 'synthetic-native-fixture-only', operationId: uuid(1),
    target: {kind: 'isolated-local-docker', name: 'forge-h444-er1-2205f33d-native-successor',
      containerId: 'a'.repeat(64), systemIdentifier: '1000', database: 'postgres'}, images: {...NATIVE_IMAGE_PINS},
    preflight: {lineage: 'baseline-v1', head: '20261211234322', historyCount: 55,
      historyVersionsSha256: h(1), cliVersion: '2.84.2', isolationReceiptSha256: h(2),
      emptyDataReceiptSha256: h(3), frozenEvidenceReceiptSha256: h(4)},
    resources: {concurrentLanes: 1, cpuCeiling: 3, memoryMiBCeiling: 5632, reserveMiB: 2048,
      pidsLimit: 256, publishedPorts: [], externalRoutes: []},
    controls: {sourceCredentialsAbsent: true, sourceVaultKeyAbsent: true, isolationBeforeDdl: true,
      writersDrained: true, noPersistentData: true, noContainerLogs: true, authenticInput: false,
      authenticRestoration: false, productionAccess: false, hostedChanges: false, spending: false,
      financialActivation: false, deployment: false, certificationPass: false},
    review: {operator: 'synthetic-root', reviewer: 'synthetic-reviewer',
      ownerAuthorizationReference: 'SYNTHETIC_NOT_ACTUAL_AUTHORIZATION', independentReviewSha256: h(5)},
    window: {notBefore: '2026-12-13T12:00:00.000Z', dispatchBefore: '2026-12-13T12:25:00.000Z',
      expiresAt: '2026-12-13T12:30:00.000Z', cleanupDeadline: '2026-12-13T12:30:00.000Z'},
    attempt: {attemptId: uuid(2), maximumAttempts: 1, automaticRetries: 0, journalSha256: h(6),
      createOnly: true, fsynced: true, recordedBeforeDispatch: true}};
  return {plan, expected: {candidate: NATIVE_FIXTURE_CANDIDATE, planSha256: nativePlanSha256(plan),
    independentReviewSha256: h(5), attemptJournalSha256: h(6)}};
}
const originals = Object.fromEntries(NATIVE_DRAFTS.map(pin => [pin.path,
  execFileSync('git',['show',`${NATIVE_FIXTURE_CANDIDATE}:${pin.path}`],
    {maxBuffer: 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}})]));
const successorBytes = readFileSync(DISPOSITION_SUCCESSOR.path);
const files = {...originals, [DISPOSITION_SUCCESSOR.path]: successorBytes};

test('explicit successor compiles all four exact sources in one synthetic transaction', () => {
  const {plan,expected}=fixture(), result=compileSyntheticNativeDispositionFixture(files,plan,expected,now);
  assert.equal(result.schema,'forge.h444-er1-synthetic-native-disposition-payload.v2');
  assert.equal(result.successorSelectedExplicitly,true);
  assert.equal(result.executionPerformed,false);assert.equal(result.authenticRestoration,false);assert.equal(result.certified,false);
  assert.equal(result.draftManifest.length,4);
  assert.deepEqual(result.draftManifest.slice(0,3),NATIVE_DRAFTS.map(({path,bytes,sha256})=>({path,bytes,sha256})));
  assert.deepEqual(result.draftManifest[3],DISPOSITION_SUCCESSOR);
  assert.equal([...result.sql.matchAll(/^BEGIN;$/gm)].length,1);
  assert.equal([...result.sql.matchAll(/^COMMIT;$/gm)].length,1);
  assert.doesNotMatch(result.sql,/raise exception 'H444-ER-1 DISPOSITION SUCCESSOR DRAFT ONLY/);
  assert.match(result.sql,/Recovery source disposition contradicts original authority/);
  assert.match(result.sql,/SYNTHETIC NATIVE FIXTURE ONLY/);
});

test('successor is never silently selected by the original compiler', () => {
  const {plan,expected}=fixture();
  assert.throws(()=>compileSyntheticNativeFixture(files,plan,expected,now),/complete_draft_set/);
  assert.throws(()=>compileSyntheticNativeDispositionFixture(originals,plan,expected,now),/exact_four_reviewed_sources_required/);
  const base=compileSyntheticNativeFixture(originals,plan,expected,now);
  assert.equal(base.schema,'forge.h444-er1-synthetic-native-payload.v1');
  assert.doesNotMatch(base.sql,/create function tongs\._storage_recovery_authoritative_disposition/);
});

test('source substitution, normalization, omission and additions fail closed', () => {
  const {plan,expected}=fixture();
  for(const altered of [Buffer.concat([successorBytes,Buffer.from('\n')]),
    Buffer.from(successorBytes.toString().replace('historical-approved','ordinary-approved')),
    Buffer.from(successorBytes.toString().replaceAll('\n','\r\n'))]) {
    assert.throws(()=>compileSyntheticNativeDispositionFixture({...files,[DISPOSITION_SUCCESSOR.path]:altered},plan,expected,now),/successor_(?:bytes|size)_changed/);
  }
  assert.throws(()=>compileSyntheticNativeDispositionFixture({...files,extra:Buffer.from('SELECT 1')},plan,expected,now),/exact_four_reviewed_sources_required/);
  const badBase={...files,[NATIVE_DRAFTS[0].path]:Buffer.concat([originals[NATIVE_DRAFTS[0].path],Buffer.from('\n')])};
  assert.throws(()=>compileSyntheticNativeDispositionFixture(badBase,plan,expected,now),/draft_size_changed/);
});

test('original target, history, journal and thirty-minute gates remain mandatory', () => {
  for(const mutate of [p=>p.target.kind='hosted',p=>p.preflight.lineage='historical-v1',
    p=>p.preflight.historyCount=444,p=>p.attempt.automaticRetries=1,p=>p.attempt.fsynced=false,
    p=>p.controls.authenticInput=true,p=>p.controls.certificationPass=true,
    p=>p.window.expiresAt='2026-12-13T12:31:00.000Z']) {
    const {plan,expected}=fixture();mutate(plan);expected.planSha256=nativePlanSha256(plan);
    assert.throws(()=>compileSyntheticNativeDispositionFixture(files,plan,expected,now));
  }
  const {plan,expected}=fixture();
  assert.throws(()=>compileSyntheticNativeDispositionFixture(files,plan,expected,Date.parse(plan.window.dispatchBefore)),/dispatch_window_closed/);
});

test('all seven successor functions have explicit native ownership/search-path/ACL assertions', () => {
  const {plan,expected}=fixture(), result=compileSyntheticNativeDispositionFixture(files,plan,expected,now);
  assert.equal(DISPOSITION_PRIVATE_SIGNATURES.length,7);
  for(const signature of DISPOSITION_PRIVATE_SIGNATURES) assert.ok(result.sql.includes(`'${signature}'`),signature);
  assert.match(result.sql,/Private disposition successor function contract failed/);
  assert.match(result.sql,/p\.prosecdef/);assert.match(result.sql,/p\.proconfig @> ARRAY\['search_path=pg_catalog'\]/);
  assert.match(result.sql,/a\.grantee<>p\.proowner/);
  assert.match(result.sql,/storage_recovery_disposition_insert/);
  assert.match(result.sql,/storage_recovery_disposition_seal/);
  assert.match(result.sql,/t\.tgtype=7 AND t\.tgenabled='O' AND NOT t\.tgisinternal/);
});

test('successor follows base definitions and precedes both final ACL check and commit', () => {
  const {plan,expected}=fixture(), {sql}=compileSyntheticNativeDispositionFixture(files,plan,expected,now);
  const originalBrand=sql.indexOf('create function tongs._storage_recovery_brand_context');
  const successorAuthority=sql.indexOf('create function tongs._storage_recovery_authoritative_disposition');
  const successorBrand=sql.indexOf('create or replace function tongs._storage_recovery_brand_context');
  const successorAcl=sql.indexOf('DO $disposition_private_acl$');
  const originalAcl=sql.indexOf('DO $native_acl$');
  assert.ok(originalBrand>=0 && originalBrand<successorAuthority && successorAuthority<successorBrand);
  assert.ok(successorBrand<successorAcl && successorAcl<originalAcl && originalAcl<sql.lastIndexOf('COMMIT;'));
});

test('compilation preserves every original fenced source buffer', () => {
  const {plan,expected}=fixture(), saved=Object.fromEntries(Object.entries(files).map(([p,b])=>[p,Buffer.from(b)]));
  const {sql}=compileSyntheticNativeDispositionFixture(files,plan,expected,now);
  for(const [path,bytes]of Object.entries(files)) assert.deepEqual(bytes,saved[path],path);
  assert.match(successorBytes.toString(),/raise exception 'H444-ER-1 DISPOSITION SUCCESSOR DRAFT ONLY/);
  const raw=successorBytes.toString(), firstDefinition=raw.indexOf('create function tongs._storage_recovery_authoritative_disposition');
  assert.ok(sql.includes(raw.slice(firstDefinition,raw.lastIndexOf('commit;\n'))),
    'all successor function dollar quotes and regex anchors survive literal insertion');
});
