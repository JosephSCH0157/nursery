// Pure, offline design checks for H444-ER-1 Revision 2. No IO, credentials,
// decryption, provider transport, SQL, target creation or execution authority.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const RECOVERY_PLAN_SCHEMA = 'forge.h444-equivalence-bounded-plan.v1';
export const GENERATION_MAPPING_SCHEMA = 'forge.h444-equivalence-generation-map.v1';
export const ABSENT_STATE_LEDGER_SCHEMA = 'forge.h444-equivalence-absent-state-ledger.v1';
export const OBLIGATION_LEDGER_SCHEMA = 'forge.h444-equivalence-obligation-ledger.v1';
export const COLD_START_SCHEMA = 'forge.h444-equivalence-cold-start.v1';
export const ER1_REVISION_2_SHA256 = 'a746c36368ed3afbd8278d459c1d6f2b516ef6a4fb6e50c5d9fdb497ff18c4f2';
export const SOURCE_PROJECT = 'wtvdjndyxegudufrompx';
export const REQUIRED_BODY_COUNT = 475;
export const REQUIRED_BODY_BYTES = 447475;
export const RECOVERY_OBLIGATIONS = Object.freeze([
  'raw-metadata', 'canonical-references', 'http-bodies', 'service-delivery',
  'financial-accounting', 'tenant-isolation', 'quarantine', 'stale-writers',
  'brand-inspection', 'immutable-provenance', 'catalog-acl-rls',
  'migration-configuration', 'cleanup',
]);
const EVIDENCE_KINDS = ['design-only', 'synthetic-offline'];
const LANES = ['historical-permissive', 'historical-restrictive',
  'baseline-permissive', 'baseline-restrictive'];
const BODY_DISPOSITIONS = ['active', 'unapproved', 'quarantined', 'retired',
  'revoked', 'unresolved-owner'];
const ALLOWED_DIFFERENCES = ['version', 'metadata.createdAt', 'metadata.updatedAt',
  'metadata.etag'];

function record(value, name) {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), `${name}_object`);
  assert.equal(Object.getPrototypeOf(value), Object.prototype, `${name}_plain_object`);
}
function exactKeys(value, keys, name) {
  record(value, name);
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), `${name}_fields`);
}
function reference(value, name) {
  assert.ok(typeof value === 'string' && value.length > 0 && value.length <= 512,
    `${name}_reference`);
  assert.equal(value, value.trim(), `${name}_trimmed`);
  assert.doesNotMatch(value, /[\x00-\x1f*?]/, `${name}_literal`);
}
function hash(value, name) { assert.match(value ?? '', /^[a-f0-9]{64}$/, `${name}_sha256`); }
function candidate(value) { assert.match(value ?? '', /^[a-f0-9]{40}$/, 'candidate_sha'); }
function uuid(value, name) {
  assert.match(value ?? '', /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,
    `${name}_uuid`);
}
function version(value, name) { if (value !== null) reference(value, name); }
function integer(value, name, minimum = 0) {
  assert.ok(Number.isSafeInteger(value) && value >= minimum, `${name}_integer`);
}
function evidenceKind(value) { assert.ok(EVIDENCE_KINDS.includes(value), 'offline_evidence_kind_only'); }
function lane(value) { assert.ok(LANES.includes(value), 'recovery_lane'); }
function canonicalValue(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), 'canonical_finite_number');
    return value;
  }
  if (Array.isArray(value)) {
    assert.deepEqual(Object.keys(value), Array.from({length: value.length}, (_, index) => String(index)),
      'canonical_dense_array_without_extra_keys');
    return value.map(canonicalValue);
  }
  record(value, 'canonical');
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalValue(value[key])]));
}
export function canonicalJson(value) { return JSON.stringify(canonicalValue(value)); }
export function sha256(value) { return createHash('sha256').update(value).digest('hex'); }
function result(status, kind, details = {}) {
  return {status, evidenceKind: kind, syntheticOnly: kind === 'synthetic-offline',
    connected: false, restored: false, certified: false, executionAuthorized: false, ...details};
}
function unique(values, name) {
  assert.equal(new Set(values).size, values.length, `${name}_duplicate`);
}
function migrationInventory(migrations) {
  assert.ok(Array.isArray(migrations) && migrations.length > 0, 'migration_inventory_required');
  for (const migration of migrations) {
    exactKeys(migration, ['version', 'path', 'sha256'], 'migration');
    assert.match(migration.version, /^\d{8,14}$/, 'migration_version');
    if (migration.version >= '20261022000000') assert.equal(migration.version.length, 14, 'shared_tail_version_epoch');
    assert.match(migration.path,
      new RegExp(`^supabase/migrations/${migration.version}_[a-zA-Z0-9_]+\\.sql$`), 'migration_path');
    hash(migration.sha256, 'migration');
  }
  const versions = migrations.map(item => item.version);
  unique(versions, 'migration_version');
  assert.deepEqual(versions, [...versions].sort(), 'migration_order');
  return versions;
}

/** Shape/commitment proof only. expectedBindings must come from separately
 * reviewed records; no JSON assertion authenticates those records. */
export function validateRecoveryPlan(plan, expectedBindings) {
  exactKeys(plan, ['schema', 'evidenceKind', 'candidate', 'contractSha256', 'source',
    'inventory', 'target', 'controls'], 'recovery_plan');
  assert.equal(plan.schema, RECOVERY_PLAN_SCHEMA);
  evidenceKind(plan.evidenceKind);
  candidate(plan.candidate);
  assert.equal(plan.contractSha256, ER1_REVISION_2_SHA256, 'approved_contract_changed');
  exactKeys(expectedBindings, ['candidate', 'sourceSnapshotId', 'encryptedEvidenceSha256',
    'independentAcquisitionReviewSha256', 'migrationInventorySha256',
    'configurationInventorySha256', 'programClosureSha256'], 'expected_bindings');
  candidate(expectedBindings.candidate);
  assert.equal(plan.candidate, expectedBindings.candidate, 'candidate_changed');
  const source = plan.source;
  exactKeys(source, ['project', 'snapshotId', 'encryptedEvidenceSha256',
    'independentAcquisitionReviewSha256', 'bodyCount', 'bodyBytes'], 'source');
  assert.equal(source.project, SOURCE_PROJECT, 'source_project');
  reference(source.snapshotId, 'snapshot');
  assert.equal(source.snapshotId, expectedBindings.sourceSnapshotId, 'snapshot_changed');
  for (const field of ['encryptedEvidenceSha256', 'independentAcquisitionReviewSha256']) {
    hash(source[field], field);
    hash(expectedBindings[field], `expected_${field}`);
    assert.equal(source[field], expectedBindings[field], `${field}_changed`);
  }
  assert.equal(source.bodyCount, REQUIRED_BODY_COUNT, 'accepted_body_count_changed');
  assert.equal(source.bodyBytes, REQUIRED_BODY_BYTES, 'accepted_body_bytes_changed');
  exactKeys(plan.inventory, ['migrations', 'configuration', 'programClosureSha256'], 'inventory');
  migrationInventory(plan.inventory.migrations);
  assert.ok(Array.isArray(plan.inventory.configuration) && plan.inventory.configuration.length > 0,
    'configuration_inventory_required');
  for (const file of plan.inventory.configuration) {
    exactKeys(file, ['path', 'sha256'], 'configuration');
    assert.match(file.path, /^supabase\/[a-zA-Z0-9_./-]+$/, 'configuration_path');
    assert.ok(!file.path.split('/').includes('..'), 'configuration_traversal');
    hash(file.sha256, 'configuration');
  }
  unique(plan.inventory.configuration.map(item => item.path), 'configuration');
  hash(plan.inventory.programClosureSha256, 'program_closure');
  for (const field of ['migrationInventorySha256', 'configurationInventorySha256', 'programClosureSha256']) {
    hash(expectedBindings[field], `expected_${field}`);
  }
  assert.equal(sha256(canonicalJson(plan.inventory.migrations)), expectedBindings.migrationInventorySha256,
    'migration_inventory_changed');
  assert.equal(sha256(canonicalJson(plan.inventory.configuration)), expectedBindings.configurationInventorySha256,
    'configuration_inventory_changed');
  assert.equal(plan.inventory.programClosureSha256, expectedBindings.programClosureSha256, 'program_closure_changed');
  exactKeys(plan.target, ['kind', 'state', 'connection', 'resourceIds'], 'target');
  assert.equal(plan.target.kind, 'isolated-docker-loopback', 'honest_local_target_kind');
  assert.equal(plan.target.state, 'UNCREATED', 'bounded_preparation_target_uncreated');
  assert.equal(plan.target.connection, null, 'credentials_or_connection_not_permitted');
  assert.deepEqual(plan.target.resourceIds, [], 'resource_creation_not_permitted');
  const controls = plan.controls;
  const denied = ['authenticHandling', 'decryption', 'resourceCreation', 'restoration',
    'sqlApplication', 'hostedMigrations', 'spending', 'deployment', 'certificationPass'];
  exactKeys(controls, ['ownerApprovalReference', 'maximumAttempts', 'automaticRetries', ...denied], 'controls');
  reference(controls.ownerApprovalReference, 'bounded_owner_approval');
  assert.equal(controls.maximumAttempts, 1, 'one_attempt');
  assert.equal(controls.automaticRetries, 0, 'zero_retries');
  for (const field of denied) assert.equal(controls[field], false, `${field}_not_authorized`);
  return result('OFFLINE_BOUNDED_PLAN_VALID_ONLY', plan.evidenceKind,
    {planSha256: sha256(canonicalJson(plan)), requiredOwnerAdoption: true});
}

function storageObject(object, name) {
  exactKeys(object, ['objectId', 'version', 'generationState', 'bucket', 'path', 'tenantId', 'ownerId',
    'canonicalAssetId', 'contentSha256', 'sizeBytes', 'disposition',
    'financialStateSha256', 'immutableProvenanceSha256', 'metadata'], name);
  uuid(object.objectId, `${name}_object`);
  version(object.version, `${name}_version`);
  reference(object.bucket, `${name}_bucket`);
  reference(object.path, `${name}_path`);
  assert.ok(!object.path.split('/').includes('..'), `${name}_path_traversal`);
  assert.doesNotMatch(object.path, /\\/, `${name}_path_backslash`);
  assert.ok(['current', 'noncurrent', 'archived'].includes(object.generationState), `${name}_generation_state`);
  for (const field of ['tenantId', 'canonicalAssetId']) {
    if (object[field] !== null) uuid(object[field], `${name}_${field}`);
  }
  if (object.ownerId !== null) reference(object.ownerId, `${name}_owner`);
  hash(object.contentSha256, `${name}_content`);
  integer(object.sizeBytes, `${name}_size`);
  assert.ok(BODY_DISPOSITIONS.includes(object.disposition), `${name}_body_disposition`);
  hash(object.financialStateSha256, `${name}_financial`);
  hash(object.immutableProvenanceSha256, `${name}_provenance`);
  exactKeys(object.metadata, ['createdAt', 'updatedAt', 'etag', 'contentType',
    'cacheControl', 'userMetadataSha256', 'otherMetadataSha256'], `${name}_metadata`);
  for (const field of ['createdAt', 'updatedAt', 'etag', 'contentType', 'cacheControl']) {
    if (object.metadata[field] !== null) reference(object.metadata[field], `${name}_${field}`);
  }
  hash(object.metadata.userMetadataSha256, `${name}_user_metadata`);
  hash(object.metadata.otherMetadataSha256, `${name}_other_metadata`);
}
function objectKey(object) { return canonicalJson([object.objectId, object.version]); }
function uniqueCurrentGenerations(objects, name) {
  const current = objects.filter(object => object.generationState === 'current');
  unique(current.map(object => object.objectId), `${name}_current_object`);
  unique(current.map(object => canonicalJson([object.bucket, object.path])), `${name}_current_placement`);
}
function fieldValue(object, field) {
  return field.startsWith('metadata.') ? object.metadata[field.slice(9)] : object[field];
}

/** Absent generations are a separate closed subset. They cannot be represented
 * by a newly uploaded body or silently omitted from the generation inventory. */
export function validateRecoveryAbsentStateLedger(document, context) {
  const identityFields = ['operationId', 'targetId', 'lane', 'sourceProject', 'sourceSnapshotId'];
  exactKeys(document, ['schema', 'evidenceKind', 'scope', ...identityFields, 'source', 'target'], 'absent_ledger');
  exactKeys(context, [...identityFields, 'sourceAbsentSetSha256'], 'absent_context');
  assert.equal(document.schema, ABSENT_STATE_LEDGER_SCHEMA);
  assert.equal(document.scope, 'absent-generation-subset', 'absent_subset_scope');
  evidenceKind(document.evidenceKind);
  for (const field of identityFields) {
    reference(document[field], `absent_${field}`);
    assert.equal(document[field], context[field], `absent_${field}_changed`);
  }
  lane(document.lane);
  assert.equal(document.sourceProject, SOURCE_PROJECT, 'absent_source_project');
  hash(context.sourceAbsentSetSha256, 'source_absent_set');
  for (const field of ['source', 'target']) {
    assert.ok(Array.isArray(document[field]), `absent_${field}_array`);
    for (const object of document[field]) {
      exactKeys(object, ['objectId', 'version', 'generationState', 'bucket', 'path', 'tenantId', 'ownerId',
        'canonicalAssetId', 'disposition', 'bodyPresent', 'financialStateSha256',
        'immutableProvenanceSha256', 'rawMetadataSha256'], `absent_${field}_state`);
      uuid(object.objectId, 'absent_object'); version(object.version, 'absent_version');
      assert.ok(['current', 'noncurrent', 'archived'].includes(object.generationState), 'absent_generation_state');
      reference(object.bucket, 'absent_bucket'); reference(object.path, 'absent_path');
      assert.ok(!object.path.split('/').includes('..'), 'absent_path_traversal');
      assert.doesNotMatch(object.path, /\\/, 'absent_path_backslash');
      for (const key of ['tenantId', 'canonicalAssetId']) if (object[key] !== null) uuid(object[key], `absent_${key}`);
      if (object.ownerId !== null) reference(object.ownerId, 'absent_owner');
      assert.ok(['deleted', 'tombstone', 'absent'].includes(object.disposition), 'absent_disposition');
      assert.equal(object.bodyPresent, false, 'absent_generation_cannot_have_body');
      for (const key of ['financialStateSha256', 'immutableProvenanceSha256', 'rawMetadataSha256']) hash(object[key], `absent_${key}`);
    }
    unique(document[field].map(objectKey), `absent_${field}`);
    uniqueCurrentGenerations(document[field], `absent_${field}`);
  }
  assert.equal(sha256(canonicalJson(document.source)), context.sourceAbsentSetSha256, 'absent_source_set_changed');
  assert.deepEqual(document.target, document.source, 'absent_generation_revival_or_rewrite');
  return result('OFFLINE_ABSENT_STATE_RELATION_VALID_ONLY', document.evidenceKind,
    {ledgerSha256: sha256(canonicalJson(document)), authenticInventoryComplete: false});
}

/** A closed proposed relation, not a financial exemption, tenant grant, live
 * token resolver, brand readiness result or authenticated restoration proof.
 * sourceSetSha256 pins these descriptors, not raw provider Storage fingerprints. */
export function validateGenerationMapping(document, context) {
  exactKeys(document, ['schema', 'evidenceKind', 'scope', 'operationId', 'targetId', 'lane', 'sourceProject', 'sourceSnapshotId',
    'source', 'target', 'mappings', 'reviewedDifferences', 'absentStateLedger', 'controls'], 'generation_map');
  assert.equal(document.schema, GENERATION_MAPPING_SCHEMA);
  assert.equal(document.scope, 'required-body-subset', 'body_subset_scope');
  evidenceKind(document.evidenceKind);
  exactKeys(context, ['operationId', 'targetId', 'lane', 'sourceProject', 'sourceSnapshotId',
    'sourceSetSha256', 'sourceAbsentSetSha256', 'expectedBodyCount', 'expectedBodyBytes'], 'mapping_context');
  for (const field of ['operationId', 'targetId']) {
    reference(document[field], field);
    assert.equal(document[field], context[field], `${field}_changed`);
  }
  assert.equal(document.lane, context.lane, 'lane_changed');
  lane(document.lane);
  assert.equal(context.sourceProject, SOURCE_PROJECT, 'mapping_source_project');
  reference(context.sourceSnapshotId, 'mapping_source_snapshot');
  assert.equal(document.sourceProject, context.sourceProject, 'source_project_changed');
  assert.equal(document.sourceSnapshotId, context.sourceSnapshotId, 'source_snapshot_changed');
  hash(context.sourceSetSha256, 'source_set');
  integer(context.expectedBodyCount, 'body_count', 1);
  integer(context.expectedBodyBytes, 'body_bytes');
  const absentResult = validateRecoveryAbsentStateLedger(document.absentStateLedger,
    Object.fromEntries(['operationId', 'targetId', 'lane', 'sourceProject', 'sourceSnapshotId',
      'sourceAbsentSetSha256'].map(field => [field, context[field]])));
  for (const field of ['source', 'target']) {
    assert.ok(Array.isArray(document[field]), `${field}_objects`);
    document[field].forEach((object, index) => storageObject(object, `${field}_${index}`));
    unique(document[field].map(objectKey), `${field}_generation`);
    unique(document[field].map(item => canonicalJson([item.bucket, item.path, item.version])), `${field}_placement`);
    uniqueCurrentGenerations(document[field], field);
    if (field === 'target') {
      for (const object of document.target.filter(item => item.generationState === 'current')) {
        assert.notEqual(object.version, null, 'target_current_version_required');
      }
    }
    assert.equal(document[field].length, context.expectedBodyCount, `${field}_body_count`);
    assert.equal(document[field].reduce((total, object) => total + object.sizeBytes, 0),
      context.expectedBodyBytes, `${field}_body_bytes`);
    const absent = new Set(document.absentStateLedger[field].map(objectKey));
    assert.ok(document[field].every(object => !absent.has(objectKey(object))), 'body_and_absent_generation_conflict');
    uniqueCurrentGenerations([...document[field], ...document.absentStateLedger[field]], `${field}_unified`);
  }
  assert.equal(sha256(canonicalJson(document.source)), context.sourceSetSha256, 'source_set_changed');
  assert.ok(Array.isArray(document.mappings), 'mappings_array');
  assert.equal(document.mappings.length, document.source.length, 'complete_mapping_required');
  const source = new Map(document.source.map(item => [objectKey(item), item]));
  const target = new Map(document.target.map(item => [objectKey(item), item]));
  const seenSource = new Set(), seenTarget = new Set(), requiredDifferences = [];
  for (const mapping of document.mappings) {
    exactKeys(mapping, ['sourceObjectId', 'sourceVersion', 'targetObjectId', 'targetVersion'], 'mapping');
    const sourceKey = canonicalJson([mapping.sourceObjectId, mapping.sourceVersion]);
    const targetKey = canonicalJson([mapping.targetObjectId, mapping.targetVersion]);
    assert.ok(source.has(sourceKey) && target.has(targetKey), 'mapped_generation_missing');
    assert.ok(!seenSource.has(sourceKey) && !seenTarget.has(targetKey), 'mapping_not_bijective');
    seenSource.add(sourceKey); seenTarget.add(targetKey);
    const original = source.get(sourceKey), recovered = target.get(targetKey);
    // Initial r2 implementation intentionally cannot remap provider IDs/FKs.
    assert.equal(recovered.objectId, original.objectId, 'object_id_translation_not_implemented');
    for (const field of ['generationState', 'bucket', 'path', 'tenantId', 'ownerId', 'canonicalAssetId',
      'contentSha256', 'sizeBytes', 'disposition', 'financialStateSha256', 'immutableProvenanceSha256']) {
      assert.equal(recovered[field], original[field], `unapproved_${field}_difference`);
    }
    for (const field of ['contentType', 'cacheControl', 'userMetadataSha256', 'otherMetadataSha256']) {
      assert.equal(recovered.metadata[field], original.metadata[field], `unapproved_metadata_${field}_difference`);
    }
    for (const field of ALLOWED_DIFFERENCES) {
      if (fieldValue(original, field) !== fieldValue(recovered, field)) {
        requiredDifferences.push(canonicalJson({sourceObjectId: original.objectId,
          sourceVersion: original.version, field, before: fieldValue(original, field),
          after: fieldValue(recovered, field)}));
      }
    }
  }
  assert.ok(Array.isArray(document.reviewedDifferences), 'reviewed_differences_array');
  const declared = document.reviewedDifferences.map(difference => {
    exactKeys(difference, ['sourceObjectId', 'sourceVersion', 'field', 'before', 'after',
      'reviewSha256'], 'difference');
    assert.ok(ALLOWED_DIFFERENCES.includes(difference.field), 'difference_field_not_allowed');
    hash(difference.reviewSha256, 'difference_review');
    return canonicalJson(Object.fromEntries(Object.entries(difference).filter(([field]) => field !== 'reviewSha256')));
  });
  unique(declared, 'difference');
  assert.deepEqual(declared.sort(), requiredDifferences.sort(), 'unapproved_raw_fingerprint_difference');
  exactKeys(document.controls, ['preserveOriginalReceipts', 'translateStaleClientTokens',
    'grantAccountingExemptions', 'grantTenantAccess', 'bypassQuarantine', 'assertBrandReady',
    'rewriteImmutableAttestations'], 'mapping_controls');
  assert.equal(document.controls.preserveOriginalReceipts, true, 'original_receipts_required');
  for (const field of Object.keys(document.controls).filter(item => item !== 'preserveOriginalReceipts')) {
    assert.equal(document.controls[field], false, `${field}_forbidden`);
  }
  return result('OFFLINE_GENERATION_RELATION_VALID_ONLY', document.evidenceKind,
    {mapSha256: sha256(canonicalJson(document)), sourceDescriptorSha256: context.sourceSetSha256,
      targetDescriptorSha256: sha256(canonicalJson(document.target)), rawProviderFingerprintsVerified: false,
      authoritativeBinding: false,
      absentStateLedgerSha256: absentResult.ledgerSha256, bodySubsetOnly: true,
      authenticInventoryComplete: false, ownerReviewStillRequired: true});
}

/** No status in this offline ledger can discharge authentic proof obligations. */
export function validateRecoveryObligationLedger(ledger, context) {
  exactKeys(context, ['operationId', 'targetId', 'lane', 'expectedBodyCount'], 'ledger_context');
  for (const field of ['operationId', 'targetId']) reference(context[field], `ledger_${field}`);
  lane(context.lane);
  integer(context.expectedBodyCount, 'ledger_body_count', 1);
  exactKeys(ledger, ['schema', 'evidenceKind', 'operationId', 'targetId', 'lane', 'obligations'], 'ledger');
  assert.equal(ledger.schema, OBLIGATION_LEDGER_SCHEMA);
  evidenceKind(ledger.evidenceKind);
  for (const field of ['operationId', 'targetId', 'lane']) assert.equal(ledger[field], context[field], `${field}_changed`);
  lane(ledger.lane);
  exactKeys(ledger.obligations, RECOVERY_OBLIGATIONS, 'obligations');
  const remaining = [];
  for (const name of RECOVERY_OBLIGATIONS) {
    const obligation = ledger.obligations[name];
    exactKeys(obligation, ['status', 'count', 'evidenceSha256'], `obligation_${name}`);
    assert.ok(['UNDISCHARGED', 'SYNTHETIC_ONLY'].includes(obligation.status), 'authentic_discharge_forbidden_offline');
    integer(obligation.count, 'obligation_count', 1);
    if (['http-bodies', 'service-delivery'].includes(name)) {
      assert.equal(obligation.count, context.expectedBodyCount, 'all_body_obligations_required');
    }
    if (obligation.status === 'UNDISCHARGED') assert.equal(obligation.evidenceSha256, null, 'undischarged_no_receipt');
    else {
      assert.equal(ledger.evidenceKind, 'synthetic-offline', 'synthetic_label_required');
      hash(obligation.evidenceSha256, 'synthetic_evidence');
    }
    remaining.push(name);
  }
  return result('OFFLINE_OBLIGATIONS_REMAIN_OPEN', ledger.evidenceKind,
    {authenticObligationsRemaining: remaining, ledgerSha256: sha256(canonicalJson(ledger))});
}

/** Checks a proposed metadata-only sequence, not its lawfulness or execution.
 * Relocating intermediate delivery gates requires owner adoption of a reviewed
 * successor contract. Those obligations are retained explicitly, never waived. */
export function validateRecoveryColdStart(proof, context) {
  exactKeys(proof, ['schema', 'evidenceKind', 'operationId', 'targetId', 'lane',
    'initialPrefixCount', 'bindingMigrationVersion', 'stages', 'gateRelocation', 'prohibitedActions'], 'cold_start');
  assert.equal(proof.schema, COLD_START_SCHEMA);
  evidenceKind(proof.evidenceKind);
  exactKeys(context, ['operationId', 'targetId', 'lane', 'migrations', 'expectedBodyCount',
    'originalHistorySha256', 'rawMetadataSha256', 'financialSha256', 'bodyCommitmentSha256'], 'cold_start_context');
  for (const field of ['operationId', 'targetId', 'lane']) assert.equal(proof[field], context[field], `${field}_changed`);
  lane(proof.lane);
  const versions = migrationInventory(context.migrations);
  for (const field of ['originalHistorySha256', 'rawMetadataSha256', 'financialSha256', 'bodyCommitmentSha256']) hash(context[field], field);
  integer(proof.initialPrefixCount, 'initial_prefix', 1);
  assert.ok(proof.initialPrefixCount <= versions.length, 'initial_prefix_within_inventory');
  assert.ok(versions.includes(proof.bindingMigrationVersion), 'binding_migration_in_manifest');
  assert.ok(versions.indexOf(proof.bindingMigrationVersion) >= proof.initialPrefixCount,
    'binding_migration_must_follow_original_prefix');
  assert.ok(Array.isArray(proof.stages) && proof.stages.length > 0, 'cold_start_stages_required');
  let priorCount = proof.initialPrefixCount - 1;
  for (const stage of proof.stages) {
    exactKeys(stage, ['state', 'installedVersions', 'originalHistorySha256', 'rawMetadataSha256',
      'financialSha256', 'bodyCommitmentSha256', 'translatedBindingsPopulated', 'fence', 'ledger'], 'stage');
    assert.equal(stage.state, 'METADATA_ONLY_FENCED', 'no_restored_state_without_execution_proof');
    assert.ok(Array.isArray(stage.installedVersions), 'installed_versions');
    assert.equal(stage.installedVersions.length, priorCount + 1, 'one_migration_per_stage_no_skips');
    assert.deepEqual(stage.installedVersions, versions.slice(0, stage.installedVersions.length), 'exact_installed_migration_prefix');
    priorCount = stage.installedVersions.length;
    for (const field of ['originalHistorySha256', 'rawMetadataSha256', 'financialSha256', 'bodyCommitmentSha256']) {
      assert.equal(stage[field], context[field], `${field}_changed`);
    }
    assert.equal(stage.translatedBindingsPopulated, false, 'no_premature_binding_or_restoration');
    exactKeys(stage.fence, ['networkIsolated', 'writersDrained', 'workersDisabled',
      'sourceCredentialsAbsent', 'sourceVaultRootKeyAbsent'], 'fence');
    for (const value of Object.values(stage.fence)) assert.equal(value, true, 'closed_fence_required');
    validateRecoveryObligationLedger(stage.ledger,
      Object.fromEntries(['operationId', 'targetId', 'lane', 'expectedBodyCount'].map(field => [field, context[field]])));
    for (const name of ['http-bodies', 'service-delivery']) {
      assert.equal(stage.ledger.obligations[name].status, 'UNDISCHARGED', 'delivery_gate_cannot_be_claimed_discharged');
    }
  }
  assert.equal(priorCount, versions.length, 'sequence_must_reach_reviewed_tail');
  exactKeys(proof.gateRelocation, ['requested', 'originalGateReferences',
    'replacementContractSha256', 'ownerAdoptionReference'], 'gate_relocation');
  assert.equal(proof.gateRelocation.requested, true, 'intermediate_delivery_obligation_relocation_explicit');
  assert.ok(Array.isArray(proof.gateRelocation.originalGateReferences) &&
    proof.gateRelocation.originalGateReferences.length > 0, 'original_gate_references_required');
  proof.gateRelocation.originalGateReferences.forEach(item => reference(item, 'original_gate'));
  unique(proof.gateRelocation.originalGateReferences, 'original_gate');
  hash(proof.gateRelocation.replacementContractSha256, 'replacement_gate_contract');
  // A design artifact cannot adopt its own successor or certify execution.
  assert.equal(proof.gateRelocation.ownerAdoptionReference, null, 'future_adoption_not_assumed');
  exactKeys(proof.prohibitedActions, ['frozenEdits', 'historyRepair', 'outOfOrderTail',
    'baselineAppliedToHistorical', 'bootstrapOverlay', 'skippedIntermediateObligations'], 'prohibited_actions');
  for (const value of Object.values(proof.prohibitedActions)) assert.equal(value, false, 'forbidden_cold_start_action');
  return result('COLD_START_NOT_PROVEN', proof.evidenceKind,
    {shapeSha256: sha256(canonicalJson(proof)), state: 'METADATA_ONLY_FENCED',
      holdReasons: ['OWNER_ADOPTION_REQUIRED', 'AUTHENTIC_SOURCE_INVENTORY_UNVERIFIED',
        'TARGET_EXECUTION_NOT_AUTHORIZED', 'DELIVERY_OBLIGATIONS_UNDISCHARGED'],
      migrationSequenceChecked: true, deliveryObligationsWaived: false});
}
