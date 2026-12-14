// Metadata-only review-package successor. No IO, SQL, process, decryption,
// target creation, approval generation or authentic execution.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const AUTHENTIC_PACKAGE_SCHEMA = 'forge.h444-er1-authentic-executor-review-package.v2';
export const SOURCE_READBACK_KINDS = Object.freeze([
  'artifact-provenance', 'schema-dependencies', 'roles-acls-sequences',
  'sql-transaction-screen', 'history-financial-projections', 'external-effects',
  'storage-policy-identities', 'canonical-reference-closure',
]);
export const SOURCE_READBACK_FIELDS = Object.freeze({
  'artifact-provenance':Object.freeze(['artifactSet','exportReceipt','sourceObservation','snapshotConsistency','interventionBinding']),
  'schema-dependencies':Object.freeze(['statementInventory','objectDefinitions','dependencyGraph','constraintDefinitions','triggerPolicies','rlsAcl','catalogCollisionPlan']),
  'roles-acls-sequences':Object.freeze(['roleOptions','memberships','defaultAcls','ownershipGrants','sequenceState','temporaryPrincipalDisposition']),
  'sql-transaction-screen':Object.freeze(['statementScreen','metacommandScreen','transactionScreen','reviewedTransformations','triggerSuppressionPlan','fullConstraintValidationPlan']),
  'history-financial-projections':Object.freeze(['originalHistoryRows','originalHistoryMembership','projectionRows','financialPredecessors']),
  'external-effects':Object.freeze(['sourceInventory','elevenKindCoverage','sourceCatalog','neutralizationPlan']),
  'storage-policy-identities':Object.freeze(['preservedBodies','originalIdentities','allMetadataRows','bucketPolicy','dispositionPolicy','headerLimits','additionalObligations']),
  'canonical-reference-closure':Object.freeze(['foreignKeys','nonForeignKeyConsumers','assetTenantMapping','brandInspectionAuthority','objectIdentityResolution']),
});
export const EXECUTOR_PROGRAM_ROLES = Object.freeze([
  'restricted-source-readback', 'local-target-creation-isolation',
  'transactional-metadata-import', 'role-acl-sequence-restoration',
  'full-constraint-row-validation', 'source-target-observation',
  'shared-tail-continuation', 'storage-api-placement',
  'independent-storage-http-readback', 'six-control-native-verification', 'target-cleanup',
]);
export const F94_COVERAGE_LIMITATIONS = Object.freeze([
  'ordinary-schema-definition-and-privilege-statements-not-retained',
  'roles-memberships-default-acls-sequences-not-retained',
  'source-observation-snapshot-proof-and-export-receipt-not-retained',
  'full-history-and-financial-projection-rows-not-retained',
  'bucket-policy-and-complete-external-effect-inventory-not-retained',
  'disposition-policy-and-reference-completeness-not-certified',
]);
const SOURCE_PROJECT = 'wtvdjndyxegudufrompx';
const ER1_REVISION_2 = 'a746c36368ed3afbd8278d459c1d6f2b516ef6a4fb6e50c5d9fdb497ff18c4f2';
const HISTORY_COLUMNS = ['created_by', 'idempotency_key', 'name', 'rollback', 'statements', 'version'];
const DENIED_CONTROLS = ['resourceCreationAuthorized', 'restorationAuthorized',
  'continuationAuthorized', 'hostedChanges', 'deployment', 'financialActivation', 'certificationPass'];
function record(v, name) {
  assert.ok(v && typeof v === 'object' && !Array.isArray(v), name + '_object');
  assert.equal(Object.getPrototypeOf(v), Object.prototype, name + '_plain_object');
}
function keys(v, required, name) {
  record(v, name);
  assert.deepEqual(Object.keys(v).sort(), [...required].sort(), name + '_fields');
}
function hash(v, name) { assert.match(v ?? '', /^[a-f0-9]{64}$/, name + '_sha256'); }
function reference(v, name) {
  assert.ok(typeof v === 'string' && v.length > 0 && v.length <= 512, name + '_reference');
  assert.equal(v.trim(), v, name + '_trimmed');
  assert.doesNotMatch(v, /[\x00-\x1f*?]/, name + '_literal');
}
function canonical(v) {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') { assert.ok(Number.isFinite(v)); return v; }
  if (Array.isArray(v)) {
    assert.deepEqual(Object.keys(v), Array.from({length:v.length}, (_,i)=>String(i)), 'dense_array');
    return v.map(canonical);
  }
  record(v, 'canonical');
  return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]));
}
export const packageCommitment = v => createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');

/** expected is an independently checked metadata binding, not an authority
 * source. Matching strings and this compiler cannot authenticate any receipt.
 * A complete result stays nonexecuting and cannot discharge authentic gates. */
export function compileAuthenticExecutorReviewPackage(p, expected) {
  keys(p, ['schema','candidate','evidenceKind','source','localTarget','currentTail',
    'sourceReadback','completenessReview','programs','adoption','controls'], 'package');
  assert.equal(p.schema, AUTHENTIC_PACKAGE_SCHEMA);
  assert.equal(p.evidenceKind, 'review-preparation-only');
  assert.match(p.candidate ?? '', /^[a-f0-9]{40}$/, 'candidate');
  keys(expected, ['candidate','snapshotId','encryptedEvidenceSha256','acquisitionReviewSha256',
    'migrationInventorySha256','configurationInventorySha256'], 'expected');
  assert.equal(p.candidate, expected.candidate, 'candidate_changed');
  for (const k of ['encryptedEvidenceSha256','acquisitionReviewSha256',
    'migrationInventorySha256','configurationInventorySha256']) hash(expected[k], k);
  const missing = [];
  const observedHash = (value, field) => {
    if (value === null) missing.push(field);
    else hash(value, field);
  };
  keys(p.source, ['project','snapshotId','encryptedEvidenceSha256','acquisitionReviewSha256',
    'acceptedInspectionReceiptSha256','encryptedInventorySha256'], 'source');
  assert.equal(p.source.project, SOURCE_PROJECT);
  for (const k of ['snapshotId','encryptedEvidenceSha256','acquisitionReviewSha256'])
    assert.equal(p.source[k], expected[k], 'source_' + k + '_changed');
  reference(p.source.snapshotId, 'source_snapshot');
  observedHash(p.source.acceptedInspectionReceiptSha256, 'source.acceptedInspectionReceiptSha256');
  observedHash(p.source.encryptedInventorySha256, 'source.encryptedInventorySha256');

  keys(p.localTarget, ['kind','state','planSha256','independentPlanReviewSha256',
    'runtimePinsSha256','identity','connectionSha256','productionSecretsTransferred','rootKeyTransferred'], 'target');
  assert.equal(p.localTarget.kind, 'isolated-docker-loopback', 'honest_local_target_required');
  assert.equal(p.localTarget.state, 'UNCREATED', 'preparation_does_not_observe_or_create_target');
  assert.equal(p.localTarget.identity, null, 'future_target_identity_forbidden');
  assert.equal(p.localTarget.connectionSha256, null, 'future_target_connection_forbidden');
  for (const k of ['planSha256','independentPlanReviewSha256','runtimePinsSha256'])
    observedHash(p.localTarget[k], 'localTarget.' + k);
  assert.equal(p.localTarget.productionSecretsTransferred, false);
  assert.equal(p.localTarget.rootKeyTransferred, false);

  keys(p.currentTail, ['migrations','configuration','sourceHistorySha256','sourceHistoryMembershipSha256',
    'sourceHistoryColumns','sourceHistoryCount','independentMembershipReviewSha256',
    'catalogSuccessorReviewSha256'], 'current_tail');
  assert.ok(Array.isArray(p.currentTail.migrations) && p.currentTail.migrations.length);
  for (const m of p.currentTail.migrations) {
    keys(m, ['version','path','sha256'], 'migration');
    assert.match(m.version ?? '', /^[0-9]{8,14}$/);
    assert.match(m.path ?? '', new RegExp('^supabase/migrations/' + m.version + '_[a-zA-Z0-9_]+\\.sql$'));
    hash(m.sha256, 'migration');
  }
  const versions = p.currentTail.migrations.map(m => m.version);
  assert.equal(new Set(versions).size, versions.length, 'duplicate_migration');
  assert.deepEqual(versions, [...versions].sort(), 'migration_order');
  assert.equal(packageCommitment(p.currentTail.migrations), expected.migrationInventorySha256, 'migration_inventory_changed');
  assert.ok(Array.isArray(p.currentTail.configuration) && p.currentTail.configuration.length);
  for (const c of p.currentTail.configuration) {
    keys(c, ['path','sha256'], 'configuration');
    assert.match(c.path ?? '', /^supabase\/[a-zA-Z0-9_./-]+$/);
    assert.ok(!c.path.split('/').includes('..'), 'configuration_traversal');
    hash(c.sha256, 'configuration');
  }
  assert.equal(new Set(p.currentTail.configuration.map(c=>c.path)).size,
    p.currentTail.configuration.length, 'duplicate_configuration');
  assert.equal(packageCommitment(p.currentTail.configuration), expected.configurationInventorySha256, 'configuration_inventory_changed');
  assert.deepEqual(p.currentTail.sourceHistoryColumns, HISTORY_COLUMNS);
  assert.equal(p.currentTail.sourceHistoryCount, 444);
  for (const k of ['sourceHistorySha256','sourceHistoryMembershipSha256',
    'independentMembershipReviewSha256','catalogSuccessorReviewSha256'])
    observedHash(p.currentTail[k], 'currentTail.' + k);

  assert.ok(Array.isArray(p.sourceReadback), 'source_readback_required');
  assert.deepEqual(p.sourceReadback.map(e=>e.kind), SOURCE_READBACK_KINDS, 'exact_source_readback_coverage');
  for (const e of p.sourceReadback) {
    keys(e, ['kind','status','evidenceSha256','independentReviewSha256','fieldCommitments'], 'source_readback');
    keys(e.fieldCommitments, SOURCE_READBACK_FIELDS[e.kind], 'readback_field_commitments');
    for (const field of SOURCE_READBACK_FIELDS[e.kind])
      observedHash(e.fieldCommitments[field], 'sourceReadback.' + e.kind + '.' + field);
    assert.ok(['UNOBSERVED','OBSERVED_RESTRICTED'].includes(e.status), 'readback_status');
    if (e.status === 'UNOBSERVED') {
      assert.equal(e.evidenceSha256, null);
      assert.equal(e.independentReviewSha256, null);
      for (const value of Object.values(e.fieldCommitments)) assert.equal(value, null, 'unobserved_field_cannot_claim_commitment');
      missing.push('sourceReadback.' + e.kind);
    } else {
      hash(e.evidenceSha256, 'readback_evidence');
      hash(e.independentReviewSha256, 'readback_independent_review');
    }
  }
  if (p.completenessReview === null) missing.push('completenessReview');
  else {
    keys(p.completenessReview, ['reviewer','receiptSha256','sourceReadbackSha256',
      'unclassifiedCount','unsupportedStatementCount','unreviewedStatementCount'], 'completeness_review');
    reference(p.completenessReview.reviewer, 'completeness_reviewer');
    hash(p.completenessReview.receiptSha256, 'completeness_receipt');
    assert.equal(p.completenessReview.sourceReadbackSha256, packageCommitment(p.sourceReadback), 'completeness_coverage_changed');
    for (const k of ['unclassifiedCount','unsupportedStatementCount','unreviewedStatementCount']) {
      assert.ok(Number.isSafeInteger(p.completenessReview[k]) && p.completenessReview[k] >= 0, 'completeness_count');
      if (p.completenessReview[k] !== 0) missing.push('completenessReview.' + k);
    }
  }
  keys(p.programs, EXECUTOR_PROGRAM_ROLES, 'programs');
  for (const k of EXECUTOR_PROGRAM_ROLES) observedHash(p.programs[k], 'programs.' + k);
  keys(p.adoption, ['revision','contractSha256','reviewedSuccessorContractSha256','ownerAdoptionReference'], 'adoption');
  assert.equal(p.adoption.revision, 'H444-ER-1 Revision 2');
  assert.equal(p.adoption.contractSha256, ER1_REVISION_2);
  observedHash(p.adoption.reviewedSuccessorContractSha256, 'adoption.reviewedSuccessorContractSha256');
  assert.equal(p.adoption.ownerAdoptionReference, null, 'preparation_cannot_adopt_contract');
  keys(p.controls, ['operator','independentReviewer','maximumAttempts','automaticRetries',
    'externalSpendUsd',...DENIED_CONTROLS], 'controls');
  reference(p.controls.operator, 'operator');
  reference(p.controls.independentReviewer, 'independent_reviewer');
  assert.notEqual(p.controls.operator, p.controls.independentReviewer, 'independent_reviewer_required');
  if (p.completenessReview !== null)
    assert.equal(p.completenessReview.reviewer, p.controls.independentReviewer, 'reviewer_changed');
  assert.equal(p.controls.maximumAttempts, 1);
  assert.equal(p.controls.automaticRetries, 0);
  assert.equal(p.controls.externalSpendUsd, 0);
  for (const k of DENIED_CONTROLS) assert.equal(p.controls[k], false, k + '_not_authorized');
  return {
    schema:'forge.h444-er1-authentic-executor-review-result.v2',
    status:missing.length ? 'HOLD_INCOMPLETE_REVIEW_PACKAGE' : 'REVIEW_PACKAGE_COMPLETE_NOT_EXECUTABLE',
    packageSha256:packageCommitment(p), missingFields:[...new Set(missing)].sort(),
    requiredExecutionDecisions:[
      'PACKAGE_BOUND_AUTHENTIC_RESOURCE_CREATION_AND_METADATA_IMPORT',
      'SEPARATE_CONTINUATION_AFTER_ACTUAL_IMPORT_SOURCE_TARGET_AND_STORAGE_RECEIPTS',
    ],
    acceptedInspectorLimitations:[...F94_COVERAGE_LIMITATIONS],
    executionAuthorized:false, importExecutable:false, connected:false,
    restored:false, certified:false,
  };
}
