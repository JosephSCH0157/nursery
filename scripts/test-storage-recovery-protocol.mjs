import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL_NAMES, createSyntheticRecoveryProtocol, advanceSyntheticRecoveryPrefix,
  authorizeSyntheticRecoveryIntent, observeSyntheticProviderCandidate,
  verifySyntheticRecoveryHttp, holdSyntheticRecovery, sealSyntheticRecoveryProtocol,
  publishSyntheticCurrentGeneration,
} from './lib/storage-recovery-protocol.mjs';

const h = n => String(n).repeat(64);
const commitments = {historySha256: h(1), rawStorageSha256: h(2), financialSha256: h(3), oldReceiptsSha256: h(4)};
const object = {objectId: 'object-one', sourceVersion: 'source-token', canonicalAssetId: 'asset-one',
  bucket: 'forge-workpieces', key: 'workpieces/one/manifest.json', tenantPrincipal: 'tenant-one',
  bodySha256: h(5), bodyBytes: 17, sourceIdentitySha256: h(6), sourceDisposition: 'ordinary'};
const make = (overrides = {}) => createSyntheticRecoveryProtocol({evidenceKind: 'synthetic-offline',
  operationId: 'recovery-one', targetId: 'isolated-one', lane: 'restrictive', lineage: 'historical-v1',
  snapshotId: 'accepted-source-label', expectedVersions: ['20261111201029', '20261113175455', '20261213000000'],
  initialPrefixCount: 1, bindingMigrationVersion: '20261213000000',
  fence: {application: true, storageWriters: true, workers: true, financialExecution: true},
  originalCommitments: commitments, objects: [object], ...overrides});
const installed = (overrides = {}) => {
  let s = make(overrides);
  for (const v of s.expectedVersions.slice(1)) s = advanceSyntheticRecoveryPrefix(s, v, {originalCommitments: commitments, prefixTests: 'SYNTHETIC_ONLY'});
  return s;
};
const intent = s => ({intentId: 'intent-one', operationId: s.operationId, targetId: s.targetId, lane: s.lane,
  ...object, expectedCurrentVersion: object.sourceVersion});
const provider = s => ({operationId: s.operationId, targetId: s.targetId, lane: s.lane,
  objectId: object.objectId, targetVersion: 'actual-target-token', bucket: object.bucket,
  key: object.key, tenantPrincipal: object.tenantPrincipal, bodyBytes: object.bodyBytes,
  rawIdentitySha256: h(7), originalCommitments: commitments});
const http = s => ({...provider(s), evidenceKind: 'synthetic-offline', bodySha256: object.bodySha256, readbackReceiptSha256: h(8)});
const proof = s => ({evidenceKind: 'synthetic-offline', operationId: s.operationId, targetId: s.targetId, lane: s.lane,
  originalCommitments: commitments,
  controls: Object.fromEntries(CONTROL_NAMES.map(n => [n, {result: 'SYNTHETIC_ONLY', evidenceSha256: h(9)}])),
  inspections: [{objectId: object.objectId, targetVersion: 'actual-target-token', evidenceSha256: h(9), nativeAdmission: 'SYNTHETIC_ONLY'}]});
const placed = (overrides = {}) => {
  let s = installed(overrides); s = authorizeSyntheticRecoveryIntent(s, intent(s));
  s = observeSyntheticProviderCandidate(s, 'intent-one', provider(s));
  return verifySyntheticRecoveryHttp(s, 'intent-one', http(s));
};
const publication = () => ({objectId: object.objectId, expectedVersion: 'actual-target-token', newVersion: 'ordinary-next-token',
  bodySha256: h(0), bodyBytes: 21, tenantAdmission: 'SYNTHETIC_ONLY', financialAdmission: 'SYNTHETIC_ONLY',
  atomicPublication: 'SYNTHETIC_ONLY', publicationReceiptSha256: h(0)});

test('complete synthetic sequence preserves commitments and grants no product or certification authority', () => {
  const initial = make(), s = sealSyntheticRecoveryProtocol(placed(), proof(placed()));
  assert.equal(initial.phase, 'METADATA_ONLY_FENCED');
  assert.equal(s.phase, 'SEALED_SYNTHETIC_ONLY');
  assert.equal(s.certification, false); assert.equal(s.executionAuthorized, false); assert.equal(s.applicationAuthority, false);
  assert.deepEqual(s.originalCommitments, commitments);
  assert.equal(s.objects[0].placement.financialAuthority, false);
  assert.equal(s.objects[0].placement.tenantAuthority, false);
  assert.equal(s.objects[0].placement.brandReady, false);
  assert.equal(s.attempts[0].maximumAttempts, 1); assert.equal(s.attempts[0].automaticRetries, 0);
  assert.ok(Object.isFrozen(s.objects[0]));
});

test('binding cannot be used early or installed out of migration order', () => {
  const s = make();
  assert.throws(() => authorizeSyntheticRecoveryIntent(s, intent(s)), /binding_not_installed/);
  assert.throws(() => advanceSyntheticRecoveryPrefix(s, '20261213000000', {originalCommitments: commitments, prefixTests: 'SYNTHETIC_ONLY'}), /next_exact_migration/);
  assert.throws(() => advanceSyntheticRecoveryPrefix(s, s.expectedVersions[1], {originalCommitments: {...commitments, financialSha256: h(0)}, prefixTests: 'SYNTHETIC_ONLY'}), /immutable_commitments/);
});

test('source identity, path, tenant, bytes, generation and target/lane substitution are rejected before dispatch', () => {
  const s = installed();
  for (const [field, bad] of [['operationId', 'other'], ['targetId', 'other'], ['lane', 'permissive'],
    ['sourceVersion', 'forged'], ['canonicalAssetId', 'other'], ['bucket', 'other'], ['key', 'other'],
    ['tenantPrincipal', 'other'], ['bodySha256', h(0)], ['bodyBytes', 18], ['sourceIdentitySha256', h(0)],
    ['sourceDisposition', 'historical-approved'], ['expectedCurrentVersion', 'forged']]) {
    assert.throws(() => authorizeSyntheticRecoveryIntent(s, {...intent(s), [field]: bad}), field);
  }
});

test('one source generation has one recorded attempt and no duplicate intent', () => {
  const s = authorizeSyntheticRecoveryIntent(installed(), intent(installed()));
  assert.throws(() => authorizeSyntheticRecoveryIntent(s, intent(s)), /intent_replay/);
  assert.throws(() => authorizeSyntheticRecoveryIntent(s, {...intent(s), intentId: 'retry'}), /one_attempt_zero_retries/);
});

test('provider ambiguity, changed target identity, stale token and financial/receipt drift hold permanently', () => {
  for (const override of [{targetVersion: ''}, {targetVersion: object.sourceVersion}, {objectId: 'new-id'},
    {tenantPrincipal: 'other'}, {originalCommitments: {...commitments, oldReceiptsSha256: h(0)}}]) {
    let s = authorizeSyntheticRecoveryIntent(installed(), intent(installed()));
    s = observeSyntheticProviderCandidate(s, 'intent-one', {...provider(s), ...override});
    assert.equal(s.phase, 'HOLD');
    assert.throws(() => observeSyntheticProviderCandidate(s, 'intent-one', provider(s)), /held_model_cannot_resume/);
    assert.throws(() => authorizeSyntheticRecoveryIntent(s, {...intent(s), intentId: 'retry'}), /held_model_cannot_resume/);
  }
  let s = authorizeSyntheticRecoveryIntent(installed(), intent(installed()));
  s = observeSyntheticProviderCandidate(s, 'intent-one', provider(s));
  s = observeSyntheticProviderCandidate(s, 'intent-one', provider(s));
  assert.equal(s.phase, 'HOLD');
  const unknown = observeSyntheticProviderCandidate(installed(), 'lost-intent-id', provider(installed()));
  assert.equal(unknown.phase, 'HOLD');
});

test('HTTP mismatch, changed generation and authenticity claims cannot activate or resume', () => {
  for (const override of [{bodySha256: h(0)}, {bodyBytes: 0}, {targetVersion: 'raced-token'},
    {rawIdentitySha256: h(0)}, {evidenceKind: 'authentic'}, {key: 'other'}]) {
    let s = authorizeSyntheticRecoveryIntent(installed(), intent(installed()));
    s = observeSyntheticProviderCandidate(s, 'intent-one', provider(s));
    s = verifySyntheticRecoveryHttp(s, 'intent-one', {...http(s), ...override});
    assert.equal(s.phase, 'HOLD'); assert.equal(s.objects[0].placement, null);
    assert.throws(() => verifySyntheticRecoveryHttp(s, 'intent-one', http(s)), /held_model_cannot_resume/);
  }
});

test('explicit timeout/failure hold cannot be retried or sealed', () => {
  let s = authorizeSyntheticRecoveryIntent(installed(), intent(installed()));
  s = holdSyntheticRecovery(s, 'intent-one', 'provider_response_lost');
  assert.equal(s.phase, 'HOLD');
  assert.throws(() => sealSyntheticRecoveryProtocol(s, proof(s)), /held_model_cannot_resume/);
});

test('seal requires every placement, all six controls, immutable provenance and current admitted inspection', () => {
  assert.throws(() => sealSyntheticRecoveryProtocol(installed(), proof(installed())), /all_required_placements/);
  const s = placed();
  const missing = proof(s); delete missing.controls.tenantIsolationQuarantine;
  assert.throws(() => sealSyntheticRecoveryProtocol(s, missing), /six_controls_fields/);
  const forged = proof(s); forged.controls.financialAccounting.result = 'PASS';
  assert.throws(() => sealSyntheticRecoveryProtocol(s, forged), /authentic_pass_forbidden/);
  const stale = proof(s); stale.inspections[0].targetVersion = object.sourceVersion;
  assert.throws(() => sealSyntheticRecoveryProtocol(s, stale), /inspection_current_generation/);
  const old = proof(s); old.originalCommitments = {...commitments, oldReceiptsSha256: h(0)};
  assert.throws(() => sealSyntheticRecoveryProtocol(s, old), /immutable_commitments/);
});

test('deleted-object inspection cannot replace required live-object inspection', () => {
  const deleted = {...object, objectId: 'deleted-object', key: 'deleted/object', sourceDisposition: 'deleted'};
  const s = placed({objects: [object, deleted]});
  const p = proof(s);
  p.inspections = [{objectId: deleted.objectId, targetVersion: deleted.sourceVersion,
    evidenceSha256: h(9), nativeAdmission: 'SYNTHETIC_ONLY'}];
  assert.throws(() => sealSyntheticRecoveryProtocol(s, p), /inspection_object_not_required/);
  assert.equal(sealSyntheticRecoveryProtocol(s, proof(s)).phase, 'SEALED_SYNTHETIC_ONLY');
});

test('canonical model inputs reject dropped, custom, sparse, accessor and nonfinite values', () => {
  assert.throws(() => make({objects: [{...object, bodySha256: undefined}]}), /canonical_json_value_required/);
  assert.throws(() => make({objects: [{...object, bodyBytes: Number.NaN}]}), /canonical_finite_number_required/);
  const sparse = [object]; sparse.length = 2;
  assert.throws(() => make({objects: sparse}), /canonical_dense_array/);
  const customArray = [object]; customArray.extra = 'hidden';
  assert.throws(() => make({objects: customArray}), /canonical_dense_array/);
  const hidden = {...object}; Object.defineProperty(hidden, 'extra', {value: 'hidden'});
  assert.throws(() => make({objects: [hidden]}), /canonical_enumerable_data_keys/);
  const accessor = {...object}; Object.defineProperty(accessor, 'bodyBytes', {get() { throw Error('getter must not run'); }, enumerable: true});
  assert.throws(() => make({objects: [accessor]}), /canonical_enumerable_data_keys/);
  const symbol = {...object, [Symbol('hidden')]: true};
  assert.throws(() => make({objects: [symbol]}), /canonical_symbol_keys/);
  assert.throws(() => make({objects: [new Date()]}), /canonical_plain_object/);
});

test('historical eight-digit migration membership and fourteen-digit shared tail are supported', () => {
  let s = make({expectedVersions: ['20241001', '20261111201029', '20261213000000']});
  for (const v of s.expectedVersions.slice(1)) s = advanceSyntheticRecoveryPrefix(s, v, {originalCommitments: commitments, prefixTests: 'SYNTHETIC_ONLY'});
  assert.equal(s.phase, 'BINDINGS_INSTALLED_FENCED');
  assert.equal(s.installedVersions[0], '20241001');
  assert.throws(() => make({expectedVersions: ['20241001', '20241002'], bindingMigrationVersion: '20241002'}), /binding_shared_tail_version/);
});

test('strict current-token publication rejects original token, failed admission and non-atomic receipt', () => {
  const s = sealSyntheticRecoveryProtocol(placed(), proof(placed()));
  assert.throws(() => publishSyntheticCurrentGeneration(s, {...publication(), expectedVersion: object.sourceVersion}), /strict_live_token_cas/);
  for (const k of ['tenantAdmission', 'financialAdmission', 'atomicPublication']) {
    assert.throws(() => publishSyntheticCurrentGeneration(s, {...publication(), [k]: false}), new RegExp(`${k}_required`));
  }
  assert.equal(s.objects[0].placement.active, true);
  assert.equal(s.objects[0].currentVersion, 'actual-target-token');
});

test('ordinary replacement retires placement, invalidates inspection and never changes historical evidence', () => {
  const s = sealSyntheticRecoveryProtocol(placed(), proof(placed()));
  const next = publishSyntheticCurrentGeneration(s, publication());
  assert.equal(next.objects[0].placement.active, false); assert.equal(next.objects[0].inspection.valid, false);
  assert.equal(next.retirements.length, 1); assert.equal(next.retirements[0].sourceVersion, object.sourceVersion);
  assert.deepEqual(next.originalCommitments, commitments);
  assert.equal(next.objects[0].sourceDisposition, 'ordinary');
  assert.equal(next.publicationReceipts.length, 1);
  assert.throws(() => publishSyntheticCurrentGeneration(next, publication()), /strict_live_token_cas/);
});

test('quarantined, unresolved, retired and revoked source dispositions never become approvals', () => {
  for (const disposition of ['quarantined', 'unresolved', 'historical-retired', 'historical-revoked']) {
    let s = make({objects: [{...object, sourceDisposition: disposition}]});
    for (const v of s.expectedVersions.slice(1)) s = advanceSyntheticRecoveryPrefix(s, v, {originalCommitments: commitments, prefixTests: 'SYNTHETIC_ONLY'});
    s = authorizeSyntheticRecoveryIntent(s, {...intent(s), sourceDisposition: disposition});
    s = observeSyntheticProviderCandidate(s, 'intent-one', provider(s));
    s = verifySyntheticRecoveryHttp(s, 'intent-one', http(s));
    assert.equal(s.objects[0].placement.sourceDisposition, disposition);
    assert.equal(s.objects[0].placement.financialAuthority, false);
    assert.equal(s.objects[0].placement.tenantAuthority, false);
    if (['quarantined', 'unresolved'].includes(disposition)) {
      s = sealSyntheticRecoveryProtocol(s, proof(s));
      assert.throws(() => publishSyntheticCurrentGeneration(s, publication()), /source_disposition_forbids_ordinary_mutation/);
    }
  }
});

test('deleted generation cannot be published and model cannot accept authentic input or unfenced execution', () => {
  let s = make({objects: [{...object, sourceDisposition: 'deleted'}]});
  for (const v of s.expectedVersions.slice(1)) s = advanceSyntheticRecoveryPrefix(s, v, {originalCommitments: commitments, prefixTests: 'SYNTHETIC_ONLY'});
  assert.throws(() => authorizeSyntheticRecoveryIntent(s, {...intent(s), sourceDisposition: 'deleted'}), /deleted_source_cannot_reappear/);
  assert.throws(() => make({evidenceKind: 'authentic'}), /authentic_input_forbidden/);
  assert.throws(() => make({fence: {application: true, storageWriters: false, workers: true, financialExecution: true}}), /writers_must_remain_fenced/);
  s = make({objects: [{...object, sourceDisposition: 'archived'}]});
  for (const v of s.expectedVersions.slice(1)) s = advanceSyntheticRecoveryPrefix(s, v, {originalCommitments: commitments, prefixTests: 'SYNTHETIC_ONLY'});
  const archived = authorizeSyntheticRecoveryIntent(s, {...intent(s), sourceDisposition: 'archived'});
  assert.equal(archived.phase, 'HOLD');
  assert.equal(archived.holdReason, 'archived_placement_requires_distinct_protocol');
});
