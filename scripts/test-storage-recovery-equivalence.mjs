import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RECOVERY_PLAN_SCHEMA, GENERATION_MAPPING_SCHEMA, ABSENT_STATE_LEDGER_SCHEMA, OBLIGATION_LEDGER_SCHEMA,
  COLD_START_SCHEMA, ER1_REVISION_2_SHA256, SOURCE_PROJECT, RECOVERY_OBLIGATIONS,
  canonicalJson, sha256, validateRecoveryPlan, validateGenerationMapping,
  validateRecoveryObligationLedger, validateRecoveryColdStart, validateRecoveryAbsentStateLedger,
} from './lib/storage-recovery-equivalence.mjs';

// All objects, generations, histories and reviews below are synthetic. No
// accepted evidence is opened; these tests create no target or authority.
const h = label => sha256(`synthetic-only:${label}`);
const id = number => `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`;
const migrations = [1, 2, 3].map(number => ({version: `2026121300000${number}`,
  path: `supabase/migrations/2026121300000${number}_synthetic.sql`, sha256: h(`sql${number}`)}));
const identity = {operationId: 'synthetic-operation', targetId: 'synthetic-local-target', lane: 'historical-permissive'};
function planFixture() {
  const expected = {candidate: 'a'.repeat(40), sourceSnapshotId: 'synthetic-snapshot',
    encryptedEvidenceSha256: h('cipher'), independentAcquisitionReviewSha256: h('review'),
    migrationInventorySha256: sha256(canonicalJson(migrations)),
    configurationInventorySha256: sha256(canonicalJson([{path: 'supabase/config.toml', sha256: h('config')}])),
    programClosureSha256: h('program')};
  const plan = {schema: RECOVERY_PLAN_SCHEMA, evidenceKind: 'synthetic-offline',
    candidate: expected.candidate, contractSha256: ER1_REVISION_2_SHA256,
    source: {project: SOURCE_PROJECT, snapshotId: expected.sourceSnapshotId,
      encryptedEvidenceSha256: expected.encryptedEvidenceSha256,
      independentAcquisitionReviewSha256: expected.independentAcquisitionReviewSha256,
      bodyCount: 475, bodyBytes: 447475},
    inventory: {migrations: structuredClone(migrations), configuration: [{path: 'supabase/config.toml', sha256: h('config')}],
      programClosureSha256: h('program')},
    target: {kind: 'isolated-docker-loopback', state: 'UNCREATED', connection: null, resourceIds: []},
    controls: {ownerApprovalReference: 'synthetic-bounded-only', maximumAttempts: 1, automaticRetries: 0,
      authenticHandling: false, decryption: false, resourceCreation: false, restoration: false,
      sqlApplication: false, hostedMigrations: false, spending: false, deployment: false, certificationPass: false}};
  return {plan, expected};
}
function sourceObject(number) {
  return {objectId: id(number), version: `synthetic-old-${number}`, generationState: 'current', bucket: 'private',
    path: `tenant/object-${number}`, tenantId: id(90), ownerId: id(91), canonicalAssetId: id(number + 10),
    contentSha256: h(`body${number}`), sizeBytes: number * 10, disposition: 'unapproved',
    financialStateSha256: h(`financial${number}`), immutableProvenanceSha256: h(`provenance${number}`),
    metadata: {createdAt: 'synthetic-old-created', updatedAt: 'synthetic-old-updated', etag: `synthetic-etag-${number}`,
      contentType: 'video/webm', cacheControl: 'private', userMetadataSha256: h('user-meta'), otherMetadataSha256: h('other-meta')}};
}
function mapFixture() {
  const source = [sourceObject(1), sourceObject(2)];
  const target = structuredClone(source);
  target.forEach(object => { object.version = `synthetic-new-${object.objectId}`; });
  const document = {schema: GENERATION_MAPPING_SCHEMA, evidenceKind: 'synthetic-offline', scope: 'required-body-subset', ...identity,
    sourceProject: SOURCE_PROJECT, sourceSnapshotId: 'synthetic-snapshot',
    source, target, absentStateLedger: {schema: ABSENT_STATE_LEDGER_SCHEMA, evidenceKind: 'synthetic-offline',
      scope: 'absent-generation-subset', ...identity, sourceProject: SOURCE_PROJECT,
      sourceSnapshotId: 'synthetic-snapshot', source: [], target: []},
    mappings: source.map((object, index) => ({sourceObjectId: object.objectId,
      sourceVersion: object.version, targetObjectId: target[index].objectId, targetVersion: target[index].version})),
    reviewedDifferences: source.map((object, index) => ({sourceObjectId: object.objectId,
      sourceVersion: object.version, field: 'version', before: object.version, after: target[index].version,
      reviewSha256: h('synthetic-review')})), controls: {preserveOriginalReceipts: true,
      translateStaleClientTokens: false, grantAccountingExemptions: false, grantTenantAccess: false,
      bypassQuarantine: false, assertBrandReady: false, rewriteImmutableAttestations: false}};
  const context = {...identity, sourceProject: SOURCE_PROJECT, sourceSnapshotId: 'synthetic-snapshot',
    sourceSetSha256: sha256(canonicalJson(source)), sourceAbsentSetSha256: sha256(canonicalJson([])),
    expectedBodyCount: 2, expectedBodyBytes: 30};
  return {document, context};
}
function ledgerFixture() {
  return {schema: OBLIGATION_LEDGER_SCHEMA, evidenceKind: 'synthetic-offline', ...identity,
    obligations: Object.fromEntries(RECOVERY_OBLIGATIONS.map(name => [name,
      {status: 'UNDISCHARGED', count: ['http-bodies', 'service-delivery'].includes(name) ? 475 : 1, evidenceSha256: null}]))};
}
function coldFixture() {
  const context = {...identity, migrations: structuredClone(migrations), expectedBodyCount: 475,
    originalHistorySha256: h('history'), rawMetadataSha256: h('raw'), financialSha256: h('financial'),
    bodyCommitmentSha256: h('body-set')};
  const proof = {schema: COLD_START_SCHEMA, evidenceKind: 'synthetic-offline', ...identity,
    initialPrefixCount: 1, bindingMigrationVersion: migrations[2].version,
    stages: [1, 2, 3].map(count => ({state: 'METADATA_ONLY_FENCED', installedVersions: migrations.slice(0, count).map(item => item.version),
      originalHistorySha256: context.originalHistorySha256, rawMetadataSha256: context.rawMetadataSha256,
      financialSha256: context.financialSha256, bodyCommitmentSha256: context.bodyCommitmentSha256,
      translatedBindingsPopulated: false, fence: {networkIsolated: true, writersDrained: true, workersDisabled: true,
        sourceCredentialsAbsent: true, sourceVaultRootKeyAbsent: true}, ledger: ledgerFixture()})),
    gateRelocation: {requested: true, originalGateReferences: ['synthetic-original-http-gate'],
      replacementContractSha256: h('synthetic-successor-contract'), ownerAdoptionReference: null},
    prohibitedActions: {frozenEdits: false, historyRepair: false, outOfOrderTail: false,
      baselineAppliedToHistorical: false, bootstrapOverlay: false, skippedIntermediateObligations: false}};
  return {proof, context};
}

test('bounded plan validates offline commitments without granting execution or authentic proof', () => {
  const {plan, expected} = planFixture();
  const result = validateRecoveryPlan(plan, expected);
  assert.equal(result.status, 'OFFLINE_BOUNDED_PLAN_VALID_ONLY');
  assert.equal(result.syntheticOnly, true);
  for (const field of ['connected', 'restored', 'certified', 'executionAuthorized']) assert.equal(result[field], false);
});

test('canonical serialization sorts objects but rejects hidden undefined/nonfinite/sparse values', () => {
  assert.equal(canonicalJson({b: 2, a: {d: false, c: null}}), '{"a":{"c":null,"d":false},"b":2}');
  const deceptiveSparse = [, 1]; deceptiveSparse.extra = 1;
  for (const value of [{bad: undefined}, {bad: NaN}, {bad: Infinity}, [, 1], deceptiveSparse]) assert.throws(() => canonicalJson(value));
});

for (const field of ['authenticHandling', 'decryption', 'resourceCreation', 'restoration', 'sqlApplication',
  'hostedMigrations', 'spending', 'deployment', 'certificationPass']) {
  test(`bounded approval never permits ${field}`, () => {
    const {plan, expected} = planFixture(); plan.controls[field] = true;
    assert.throws(() => validateRecoveryPlan(plan, expected), new RegExp(`${field}_not_authorized`));
  });
}

test('plan rejects changed source/candidate, unknown fields, fake target and migration/config drift', () => {
  const mutations = [
    plan => { plan.source.snapshotId = 'other'; }, plan => { plan.source.bodyCount = 474; },
    plan => { plan.source.encryptedEvidenceSha256 = h('changed'); }, plan => { plan.candidate = 'b'.repeat(40); },
    plan => { plan.contractSha256 = h('changed-policy'); }, plan => { plan.extra = true; },
    plan => { plan.target.kind = 'abcdefghijklmnopqrst'; }, plan => { plan.target.state = 'READY'; },
    plan => { plan.target.connection = 'secret'; }, plan => { plan.target.resourceIds = ['existing']; },
    plan => { plan.controls.automaticRetries = 1; }, plan => { plan.inventory.migrations.reverse(); },
    plan => { plan.inventory.migrations[1] = structuredClone(plan.inventory.migrations[0]); },
    plan => { plan.inventory.configuration[0].path = 'supabase/../secret'; },
  ];
  for (const mutate of mutations) {
    const {plan, expected} = planFixture(); mutate(plan);
    assert.throws(() => validateRecoveryPlan(plan, expected));
  }
});

test('generation relation preserves descriptor commitments without claiming raw provider verification', () => {
  const {document, context} = mapFixture();
  const result = validateGenerationMapping(document, context);
  assert.equal(result.status, 'OFFLINE_GENERATION_RELATION_VALID_ONLY');
  assert.notEqual(result.sourceDescriptorSha256, result.targetDescriptorSha256);
  assert.equal(result.rawProviderFingerprintsVerified, false);
  assert.equal(result.authoritativeBinding, false);
  assert.equal(result.certified, false);
});

test('bijection remains scoped to source snapshot, operation, target and lane; equal hashes never merge identities', () => {
  for (const field of ['operationId', 'targetId', 'lane', 'sourceProject', 'sourceSnapshotId']) {
    const {document, context} = mapFixture(); document[field] = field === 'lane' ? 'historical-restrictive' : 'other';
    assert.throws(() => validateGenerationMapping(document, context));
  }
  const {document, context} = mapFixture();
  document.source[1].contentSha256 = document.source[0].contentSha256;
  document.target[1].contentSha256 = document.source[0].contentSha256;
  context.sourceSetSha256 = sha256(canonicalJson(document.source));
  validateGenerationMapping(document, context);
  document.mappings[1] = structuredClone(document.mappings[0]);
  assert.throws(() => validateGenerationMapping(document, context), /mapping_not_bijective/);
});

for (const field of ['bucket', 'path', 'tenantId', 'ownerId', 'canonicalAssetId', 'contentSha256',
  'sizeBytes', 'disposition', 'financialStateSha256', 'immutableProvenanceSha256']) {
  test(`generation translation cannot change ${field}`, () => {
    const {document, context} = mapFixture();
    const changed = field.endsWith('Sha256') ? h('changed') : field.endsWith('Id') ? id(99)
      : field === 'sizeBytes' ? 11 : field === 'disposition' ? 'active' : 'changed';
    document.target[0][field] = changed;
    assert.throws(() => validateGenerationMapping(document, context));
  });
}

test('object ID translation cannot silently rewrite FKs or immutable attestations', () => {
  const {document, context} = mapFixture();
  document.target[0].objectId = id(77); document.mappings[0].targetObjectId = id(77);
  assert.throws(() => validateGenerationMapping(document, context), /object_id_translation_not_implemented/);
});

test('quarantined, retired, revoked and unresolved body states retain their dispositions', () => {
  for (const disposition of ['quarantined', 'retired', 'revoked', 'unresolved-owner']) {
    const {document, context} = mapFixture();
    document.source[0].disposition = disposition; document.target[0].disposition = disposition;
    context.sourceSetSha256 = sha256(canonicalJson(document.source));
    validateGenerationMapping(document, context);
    document.target[0].disposition = 'active';
    assert.throws(() => validateGenerationMapping(document, context), /unapproved_disposition_difference/);
  }
});

test('body mapping rejects absent/deleted objects and preserves distinct noncurrent generations', () => {
  for (const disposition of ['deleted', 'absent', 'tombstone']) {
    const {document, context} = mapFixture();
    document.source[0].disposition = disposition;
    document.target[0].disposition = disposition;
    context.sourceSetSha256 = sha256(canonicalJson(document.source));
    assert.throws(() => validateGenerationMapping(document, context), /body_disposition/);
  }
  const {document, context} = mapFixture();
  for (const field of ['source', 'target']) {
    document[field][1].objectId = document[field][0].objectId;
    document[field][1].path = document[field][0].path;
    document[field][1].generationState = 'noncurrent';
  }
  document.mappings[1].sourceObjectId = document.source[1].objectId;
  document.mappings[1].targetObjectId = document.target[1].objectId;
  document.reviewedDifferences[1].sourceObjectId = document.source[1].objectId;
  context.sourceSetSha256 = sha256(canonicalJson(document.source));
  const result = validateGenerationMapping(document, context);
  assert.equal(result.bodySubsetOnly, true);
  assert.equal(result.authenticInventoryComplete, false);
  document.target[1].generationState = 'archived';
  assert.throws(() => validateGenerationMapping(document, context), /unapproved_generationState_difference/);
});

test('current target generations require live versions while original null-version provenance is retained', () => {
  const {document, context} = mapFixture();
  document.source[0].version = null;
  document.mappings[0].sourceVersion = null;
  document.reviewedDifferences[0].sourceVersion = null;
  document.reviewedDifferences[0].before = null;
  context.sourceSetSha256 = sha256(canonicalJson(document.source));
  validateGenerationMapping(document, context);
  document.target[0].version = null;
  document.mappings[0].targetVersion = null;
  document.reviewedDifferences.shift();
  assert.throws(() => validateGenerationMapping(document, context), /target_current_version_required/);
});

test('one current generation per object and placement is enforced without rejecting archives', () => {
  for (const field of ['source', 'target']) {
    for (const collision of ['objectId', 'path']) {
      const {document, context} = mapFixture();
      document[field][1][collision] = document[field][0][collision];
      if (field === 'source') context.sourceSetSha256 = sha256(canonicalJson(document.source));
      assert.throws(() => validateGenerationMapping(document, context), new RegExp(`${field}_current_`));
    }
  }
  const {document, context} = mapFixture();
  for (const field of ['source', 'target']) {
    document[field][1].objectId = document[field][0].objectId;
    document[field][1].path = document[field][0].path;
    document[field][1].generationState = 'archived';
  }
  document.mappings[1].sourceObjectId = document.source[1].objectId;
  document.mappings[1].targetObjectId = document.target[1].objectId;
  document.reviewedDifferences[1].sourceObjectId = document.source[1].objectId;
  context.sourceSetSha256 = sha256(canonicalJson(document.source));
  validateGenerationMapping(document, context);
});

test('closed absent-state ledger prevents tombstone revival, disappearance or identity rewrite', () => {
  const source = [{objectId: id(88), version: 'synthetic-deleted-version', generationState: 'current', bucket: 'private',
    path: 'tenant/deleted-object', tenantId: id(90), ownerId: id(91), canonicalAssetId: id(98),
    disposition: 'tombstone', bodyPresent: false, financialStateSha256: h('deleted-financial'),
    immutableProvenanceSha256: h('deleted-provenance'), rawMetadataSha256: h('deleted-metadata')}];
  const document = {schema: ABSENT_STATE_LEDGER_SCHEMA, evidenceKind: 'synthetic-offline',
    scope: 'absent-generation-subset', ...identity, sourceProject: SOURCE_PROJECT,
    sourceSnapshotId: 'synthetic-snapshot', source, target: structuredClone(source)};
  const context = {...identity, sourceProject: SOURCE_PROJECT, sourceSnapshotId: 'synthetic-snapshot',
    sourceAbsentSetSha256: sha256(canonicalJson(source))};
  assert.equal(validateRecoveryAbsentStateLedger(document, context).certified, false);
  for (const mutate of [copy => { copy.target[0].bodyPresent = true; },
    copy => { copy.target = []; }, copy => { copy.target[0].objectId = id(87); },
    copy => { copy.target[0].disposition = 'active'; },
    copy => { copy.target[0].financialStateSha256 = h('changed'); },
    copy => { copy.sourceSnapshotId = 'different'; }, copy => { copy.target[0].extra = true; }]) {
    const copy = structuredClone(document); mutate(copy);
    assert.throws(() => validateRecoveryAbsentStateLedger(copy, context));
  }
});

test('body and absent ledgers share one current-generation authority while old delete markers remain noncurrent', () => {
  for (const collision of ['objectId', 'path']) {
    const {document, context} = mapFixture();
    const absent = {objectId: id(88), version: 'synthetic-old-delete-marker', generationState: 'current',
      bucket: 'private', path: 'tenant/deleted-object', tenantId: id(90), ownerId: id(91), canonicalAssetId: id(98),
      disposition: 'tombstone', bodyPresent: false, financialStateSha256: h('deleted-financial'),
      immutableProvenanceSha256: h('deleted-provenance'), rawMetadataSha256: h('deleted-metadata')};
    absent[collision] = document.source[0][collision];
    document.absentStateLedger.source = [absent];
    document.absentStateLedger.target = [structuredClone(absent)];
    context.sourceAbsentSetSha256 = sha256(canonicalJson(document.absentStateLedger.source));
    assert.throws(() => validateGenerationMapping(document, context), /source_unified_current_/);
    document.absentStateLedger.source[0].generationState = 'noncurrent';
    document.absentStateLedger.target[0].generationState = 'noncurrent';
    context.sourceAbsentSetSha256 = sha256(canonicalJson(document.absentStateLedger.source));
    validateGenerationMapping(document, context);
  }
});

test('reviewed plan inventory pins SQL, configuration and program bytes independently of shape', () => {
  for (const mutate of [plan => { plan.inventory.migrations[0].sha256 = h('other-valid-sql'); },
    plan => { plan.inventory.configuration[0].sha256 = h('other-valid-config'); },
    plan => { plan.inventory.programClosureSha256 = h('other-valid-program'); }]) {
    const {plan, expected} = planFixture(); mutate(plan);
    assert.throws(() => validateRecoveryPlan(plan, expected), /changed/);
  }
  const {plan, expected} = planFixture();
  plan.inventory.migrations.unshift({version: '20260101', path: 'supabase/migrations/20260101_synthetic_history.sql', sha256: h('historical')});
  expected.migrationInventorySha256 = sha256(canonicalJson(plan.inventory.migrations));
  validateRecoveryPlan(plan, expected);
  plan.inventory.migrations[1] = {version: '20261223', path: 'supabase/migrations/20261223_wrong_epoch.sql', sha256: h('wrong-epoch')};
  assert.throws(() => validateRecoveryPlan(plan, expected), /shared_tail_version_epoch/);
});

test('every raw metadata difference needs a closed field-specific review; no global normalization', () => {
  const {document, context} = mapFixture();
  document.target[0].metadata.createdAt = 'synthetic-new-time';
  assert.throws(() => validateGenerationMapping(document, context), /unapproved_raw_fingerprint_difference/);
  document.reviewedDifferences.push({sourceObjectId: document.source[0].objectId,
    sourceVersion: document.source[0].version, field: 'metadata.createdAt', before: 'synthetic-old-created',
    after: 'synthetic-new-time', reviewSha256: h('time-review')});
  validateGenerationMapping(document, context);
  document.target[0].metadata.otherMetadataSha256 = h('hidden-change');
  assert.throws(() => validateGenerationMapping(document, context), /unapproved_metadata_otherMetadataSha256_difference/);
});

test('missing, extra, duplicate or fabricated difference reviews fail closed', () => {
  for (const mutate of [document => document.reviewedDifferences.pop(),
    document => document.reviewedDifferences.push(structuredClone(document.reviewedDifferences[0])),
    document => { document.reviewedDifferences[0].before = 'invented'; },
    document => { document.reviewedDifferences[0].field = 'metadata.*'; },
    document => { document.target.pop(); }, document => { document.mappings.pop(); },
    document => { document.source[0].metadata.extra = true; }]) {
    const {document, context} = mapFixture(); mutate(document);
    assert.throws(() => validateGenerationMapping(document, context));
  }
});

for (const field of ['translateStaleClientTokens', 'grantAccountingExemptions', 'grantTenantAccess',
  'bypassQuarantine', 'assertBrandReady', 'rewriteImmutableAttestations']) {
  test(`mapping never authorizes ${field}`, () => {
    const {document, context} = mapFixture(); document.controls[field] = true;
    assert.throws(() => validateGenerationMapping(document, context), new RegExp(`${field}_forbidden`));
  });
}

test('offline ledgers never discharge authentic obligations, even for synthetic evidence', () => {
  const ledger = ledgerFixture(), context = {...identity, expectedBodyCount: 475};
  assert.equal(validateRecoveryObligationLedger(ledger, context).authenticObligationsRemaining.length,
    RECOVERY_OBLIGATIONS.length);
  ledger.obligations['canonical-references'] = {status: 'SYNTHETIC_ONLY', count: 1, evidenceSha256: h('synthetic-result')};
  assert.equal(validateRecoveryObligationLedger(ledger, context).certified, false);
  for (const status of ['PASS', 'DISCHARGED', 'AUTHENTIC_PASS']) {
    ledger.obligations['http-bodies'].status = status;
    assert.throws(() => validateRecoveryObligationLedger(ledger, context), /authentic_discharge_forbidden_offline/);
  }
});

test('metadata-only prefix keeps all 475 HTTP and delivery obligations open and needs owner adoption', () => {
  const {proof, context} = coldFixture();
  const result = validateRecoveryColdStart(proof, context);
  assert.equal(result.status, 'COLD_START_NOT_PROVEN');
  assert.equal(result.state, 'METADATA_ONLY_FENCED');
  assert.equal(result.deliveryObligationsWaived, false);
  assert.ok(result.holdReasons.includes('OWNER_ADOPTION_REQUIRED'));
  assert.equal(result.certified, false);
});

test('cold start rejects skipped/reordered/extra migrations and early binding assumptions', () => {
  const mutations = [
    proof => proof.stages.splice(1, 1), proof => proof.stages[1].installedVersions.reverse(),
    proof => proof.stages[1].installedVersions.push('20261213000009'),
    proof => { proof.stages[0].translatedBindingsPopulated = true; },
    proof => { proof.stages[0].state = 'RESTORED'; },
    proof => { proof.bindingMigrationVersion = '20261213000009'; },
    proof => { proof.bindingMigrationVersion = migrations[0].version; },
    proof => { proof.stages[1].financialSha256 = h('changed'); },
    proof => { proof.stages[1].rawMetadataSha256 = h('changed'); },
    proof => { proof.stages[1].originalHistorySha256 = h('changed'); },
    proof => { proof.stages[1].bodyCommitmentSha256 = h('changed'); },
    proof => { proof.stages[0].fence.workersDisabled = false; },
    proof => { proof.gateRelocation.requested = false; },
    proof => { proof.gateRelocation.ownerAdoptionReference = 'self-asserted-approval'; },
  ];
  for (const mutate of mutations) {
    const {proof, context} = coldFixture(); mutate(proof);
    assert.throws(() => validateRecoveryColdStart(proof, context));
  }
});

for (const field of ['frozenEdits', 'historyRepair', 'outOfOrderTail', 'baselineAppliedToHistorical',
  'bootstrapOverlay', 'skippedIntermediateObligations']) {
  test(`cold start rejects ${field}`, () => {
    const {proof, context} = coldFixture(); proof.prohibitedActions[field] = true;
    assert.throws(() => validateRecoveryColdStart(proof, context), /forbidden_cold_start_action/);
  });
}

test('a body-count reduction or synthetic HTTP discharge cannot evade the intermediate gate hold', () => {
  for (const mutate of [proof => { proof.stages[1].ledger.obligations['http-bodies'].count = 474; },
    proof => { proof.stages[1].ledger.obligations['http-bodies'] = {status: 'SYNTHETIC_ONLY', count: 475, evidenceSha256: h('readback')}; }]) {
    const {proof, context} = coldFixture(); mutate(proof);
    assert.throws(() => validateRecoveryColdStart(proof, context));
  }
});
