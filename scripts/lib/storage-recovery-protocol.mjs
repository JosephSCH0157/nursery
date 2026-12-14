// Synthetic, pure protocol model only. No credentials, IO, SQL, provider calls,
// decryption or authentic certification. Caller-supplied proof hashes are labels,
// not authenticated receipts. This model grants no application authority.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const MODEL_SCHEMA = 'forge.h444-er1-synthetic-protocol.v1';
export const CONTROL_NAMES = Object.freeze([
  'canonicalIdentity', 'financialAccounting', 'tenantIsolationQuarantine',
  'staleWriterProtection', 'brandInspectionAuthority', 'immutableProvenance',
]);
const DISPOSITIONS = ['ordinary', 'unresolved', 'quarantined', 'historical-approved',
  'historical-retired', 'historical-revoked', 'deleted', 'archived'];
const keys = (o, list, name) => {
  assert.ok(o && typeof o === 'object' && !Array.isArray(o), `${name}_object`);
  canonical(o);
  assert.deepEqual(Object.keys(o).sort(), [...list].sort(), `${name}_fields`);
};
const ref = (s, name) => assert.ok(typeof s === 'string' && s.length > 0 && s.length <= 1024 && !/[\x00-\x1f]/.test(s), name);
const hash = (s, name) => assert.match(s ?? '', /^[a-f0-9]{64}$/, name);
const version = (s, name) => { if (s !== null) ref(s, name); };
const clone = o => JSON.parse(JSON.stringify(o));
function freeze(o) {
  if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
  return o;
}
function canonical(o) {
  if (o === null || typeof o === 'string' || typeof o === 'boolean') return JSON.stringify(o);
  if (typeof o === 'number') {
    assert.ok(Number.isFinite(o), 'canonical_finite_number_required');
    return JSON.stringify(o);
  }
  assert.equal(typeof o, 'object', 'canonical_json_value_required');
  const ownKeys = Reflect.ownKeys(o);
  assert.ok(ownKeys.every(k => typeof k === 'string'), 'canonical_symbol_keys_forbidden');
  if (Array.isArray(o)) {
    assert.equal(Object.getPrototypeOf(o), Array.prototype, 'canonical_plain_array_required');
    assert.equal(ownKeys.length, o.length + 1, 'canonical_dense_array_without_custom_keys');
    for (let i = 0; i < o.length; i++) {
      const d = Object.getOwnPropertyDescriptor(o, String(i));
      assert.ok(d && 'value' in d && d.enumerable, 'canonical_dense_data_array_required');
    }
    return `[${o.map(canonical).join(',')}]`;
  }
  assert.ok(Object.getPrototypeOf(o) === Object.prototype || Object.getPrototypeOf(o) === null, 'canonical_plain_object_required');
  for (const k of ownKeys) {
    const d = Object.getOwnPropertyDescriptor(o, k);
    assert.ok(d && 'value' in d && d.enumerable, 'canonical_enumerable_data_keys_required');
  }
  return `{${ownKeys.sort().map(k => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
}
const digest = o => createHash('sha256').update(canonical(o)).digest('hex');
const modelDigest = state => {
  const {stateSha256, ...content} = state;
  void stateSha256;
  return digest(content);
};
const generationKey = o => canonical([o.objectId, o.sourceVersion]);
function output(state) {
  state.evidenceKind = 'synthetic-offline';
  state.certification = false;
  state.executionAuthorized = false;
  state.applicationAuthority = false;
  state.stateSha256 = modelDigest(state);
  return freeze(state);
}
function model(state) {
  canonical(state);
  assert.equal(state?.schema, MODEL_SCHEMA, 'model_schema');
  assert.equal(state.evidenceKind, 'synthetic-offline', 'authentic_input_forbidden');
  assert.equal(state.certification, false, 'certification_forbidden');
  assert.equal(state.executionAuthorized, false, 'execution_authority_forbidden');
  assert.equal(state.applicationAuthority, false, 'application_authority_forbidden');
  assert.equal(state.stateSha256, modelDigest(state), 'model_changed');
  assert.notEqual(state.phase, 'HOLD', 'held_model_cannot_resume');
  assert.ok(Object.values(state.fence).every(v => v === true), 'writers_must_remain_fenced');
  return clone(state);
}
function context(state, p) {
  for (const k of ['operationId', 'targetId', 'lane']) assert.equal(p[k], state[k], `${k}_changed`);
}
function commitments(state, p) {
  assert.deepEqual(p, state.originalCommitments, 'immutable_commitments_changed');
}
function entry(state, id) {
  const item = state.objects.find(o => o.objectId === id);
  assert.ok(item, 'unknown_source_object');
  return item;
}
function hold(state, intent, reason) {
  state.phase = 'HOLD';
  state.holdReason = reason;
  if (intent) intent.status = 'HELD';
  state.events.push({type: 'HOLD', reason});
  return output(state);
}

export function createSyntheticRecoveryProtocol(spec) {
  keys(spec, ['evidenceKind', 'operationId', 'targetId', 'lane', 'lineage', 'snapshotId',
    'expectedVersions', 'initialPrefixCount', 'bindingMigrationVersion', 'fence',
    'originalCommitments', 'objects'], 'spec');
  assert.equal(spec.evidenceKind, 'synthetic-offline', 'authentic_input_forbidden');
  for (const k of ['operationId', 'targetId', 'snapshotId']) ref(spec[k], k);
  assert.ok(['permissive', 'restrictive'].includes(spec.lane), 'lane');
  assert.ok(['historical-v1', 'baseline-v1'].includes(spec.lineage), 'lineage');
  assert.ok(Array.isArray(spec.expectedVersions) && spec.expectedVersions.length > 1, 'migration_inventory');
  spec.expectedVersions.forEach(v => assert.match(v, /^\d{8,14}$/, 'historical_or_tail_migration_version'));
  assert.deepEqual([...new Set(spec.expectedVersions)].sort(), spec.expectedVersions, 'exact_ordered_inventory');
  assert.ok(Number.isInteger(spec.initialPrefixCount) && spec.initialPrefixCount > 0 && spec.initialPrefixCount < spec.expectedVersions.length, 'initial_prefix');
  assert.equal(spec.bindingMigrationVersion, spec.expectedVersions.at(-1), 'binding_must_be_forward_tail');
  assert.match(spec.bindingMigrationVersion, /^\d{14}$/, 'binding_shared_tail_version');
  keys(spec.fence, ['application', 'storageWriters', 'workers', 'financialExecution'], 'fence');
  assert.ok(Object.values(spec.fence).every(v => v === true), 'writers_must_remain_fenced');
  keys(spec.originalCommitments, ['historySha256', 'rawStorageSha256', 'financialSha256', 'oldReceiptsSha256'], 'commitments');
  Object.values(spec.originalCommitments).forEach(h => hash(h, 'commitment_hash'));
  assert.ok(Array.isArray(spec.objects) && spec.objects.length > 0, 'source_inventory');
  const seenIds = new Set(), seenPaths = new Set();
  const objects = spec.objects.map(o => {
    keys(o, ['objectId', 'sourceVersion', 'canonicalAssetId', 'bucket', 'key', 'tenantPrincipal',
      'bodySha256', 'bodyBytes', 'sourceIdentitySha256', 'sourceDisposition'], 'source_object');
    for (const k of ['objectId', 'bucket', 'key']) ref(o[k], k);
    for (const k of ['sourceVersion', 'canonicalAssetId', 'tenantPrincipal']) version(o[k], k);
    hash(o.bodySha256, 'body_hash'); hash(o.sourceIdentitySha256, 'source_identity');
    assert.ok(Number.isSafeInteger(o.bodyBytes) && o.bodyBytes >= 0, 'body_size');
    assert.ok(DISPOSITIONS.includes(o.sourceDisposition), 'source_disposition');
    assert.ok(!seenIds.has(o.objectId), 'duplicate_source_object'); seenIds.add(o.objectId);
    const path = canonical([o.bucket, o.key]);
    assert.ok(!seenPaths.has(path), 'duplicate_source_path'); seenPaths.add(path);
    return {...clone(o), currentVersion: o.sourceVersion, placement: null, inspection: null};
  });
  return output({schema: MODEL_SCHEMA, operationId: spec.operationId, targetId: spec.targetId,
    lane: spec.lane, lineage: spec.lineage, snapshotId: spec.snapshotId,
    phase: 'METADATA_ONLY_FENCED', fence: clone(spec.fence),
    expectedVersions: [...spec.expectedVersions], installedVersions: spec.expectedVersions.slice(0, spec.initialPrefixCount),
    bindingMigrationVersion: spec.bindingMigrationVersion, originalCommitments: clone(spec.originalCommitments),
    objects, intents: [], attempts: [], retirements: [], publicationReceipts: [], events: [],
    controlProof: null, seal: null, holdReason: null});
}

export function advanceSyntheticRecoveryPrefix(state, nextVersion, observation) {
  const s = model(state);
  assert.equal(s.phase, 'METADATA_ONLY_FENCED', 'metadata_phase_required');
  assert.equal(nextVersion, s.expectedVersions[s.installedVersions.length], 'next_exact_migration_required');
  keys(observation, ['originalCommitments', 'prefixTests'], 'prefix_observation');
  commitments(s, observation.originalCommitments);
  assert.equal(observation.prefixTests, 'SYNTHETIC_ONLY', 'prefix_tests_not_authentic');
  s.installedVersions.push(nextVersion);
  s.events.push({type: 'PREFIX_VERIFIED_SYNTHETIC_ONLY', version: nextVersion});
  if (nextVersion === s.bindingMigrationVersion) s.phase = 'BINDINGS_INSTALLED_FENCED';
  return output(s);
}

export function authorizeSyntheticRecoveryIntent(state, request) {
  const s = model(state);
  assert.equal(s.phase, 'BINDINGS_INSTALLED_FENCED', 'binding_not_installed');
  keys(request, ['intentId', 'operationId', 'targetId', 'lane', 'objectId', 'sourceVersion',
    'canonicalAssetId', 'bucket', 'key', 'tenantPrincipal', 'bodySha256', 'bodyBytes',
    'sourceIdentitySha256', 'sourceDisposition', 'expectedCurrentVersion'], 'intent');
  context(s, request); ref(request.intentId, 'intent_id');
  const o = entry(s, request.objectId);
  for (const k of ['sourceVersion', 'canonicalAssetId', 'bucket', 'key', 'tenantPrincipal',
    'bodySha256', 'bodyBytes', 'sourceIdentitySha256', 'sourceDisposition']) assert.equal(request[k], o[k], `${k}_changed`);
  assert.notEqual(o.sourceDisposition, 'deleted', 'deleted_source_cannot_reappear');
  if (o.sourceDisposition === 'archived') return hold(s, null, 'archived_placement_requires_distinct_protocol');
  assert.equal(request.expectedCurrentVersion, o.currentVersion, 'expected_current_version');
  assert.ok(!s.intents.some(i => i.intentId === request.intentId), 'intent_replay');
  assert.ok(!s.attempts.some(a => a.generationKey === generationKey(o)), 'one_attempt_zero_retries');
  s.attempts.push({generationKey: generationKey(o), intentId: request.intentId, maximumAttempts: 1, automaticRetries: 0});
  s.intents.push({...clone(request), status: 'AUTHORIZED_CANDIDATE_ONLY'});
  s.events.push({type: 'ATTEMPT_RECORDED_BEFORE_PROVIDER', intentId: request.intentId});
  return output(s);
}

export function observeSyntheticProviderCandidate(state, intentId, observation) {
  const s = model(state), intent = s.intents.find(i => i.intentId === intentId);
  try {
    assert.ok(intent, 'unknown_provider_intent');
    assert.equal(intent.status, 'AUTHORIZED_CANDIDATE_ONLY', 'duplicate_or_ambiguous_provider_result');
    keys(observation, ['operationId', 'targetId', 'lane', 'objectId', 'targetVersion',
      'bucket', 'key', 'tenantPrincipal', 'bodyBytes', 'rawIdentitySha256', 'originalCommitments'], 'provider_observation');
    context(s, observation); commitments(s, observation.originalCommitments);
    for (const k of ['objectId', 'bucket', 'key', 'tenantPrincipal', 'bodyBytes']) assert.equal(observation[k], intent[k], `${k}_changed`);
    ref(observation.targetVersion, 'nonempty_target_token');
    assert.notEqual(observation.targetVersion, intent.sourceVersion, 'stale_source_token_not_target');
    hash(observation.rawIdentitySha256, 'target_raw_identity');
    intent.status = 'PROVIDER_OBSERVED_UNVERIFIED';
    intent.candidate = clone(observation);
    return output(s);
  } catch (e) { return hold(s, intent, e.message); }
}

export function verifySyntheticRecoveryHttp(state, intentId, proof) {
  const s = model(state), intent = s.intents.find(i => i.intentId === intentId);
  try {
    assert.ok(intent, 'unknown_http_intent');
    assert.equal(intent.status, 'PROVIDER_OBSERVED_UNVERIFIED', 'candidate_required_once');
    keys(proof, ['evidenceKind', 'operationId', 'targetId', 'lane', 'objectId', 'targetVersion',
      'bucket', 'key', 'tenantPrincipal', 'bodySha256', 'bodyBytes', 'rawIdentitySha256',
      'readbackReceiptSha256', 'originalCommitments'], 'http_proof');
    assert.equal(proof.evidenceKind, 'synthetic-offline', 'authentic_proof_forbidden');
    context(s, proof); commitments(s, proof.originalCommitments);
    for (const k of ['objectId', 'bucket', 'key', 'tenantPrincipal', 'bodyBytes']) assert.equal(proof[k], intent[k], `${k}_changed`);
    assert.equal(proof.bodySha256, intent.bodySha256, 'body_integrity_mismatch');
    assert.equal(proof.targetVersion, intent.candidate.targetVersion, 'current_target_token_changed');
    assert.equal(proof.rawIdentitySha256, intent.candidate.rawIdentitySha256, 'target_raw_identity_changed');
    hash(proof.readbackReceiptSha256, 'readback_receipt');
    const o = entry(s, intent.objectId);
    o.currentVersion = proof.targetVersion;
    o.placement = {active: true, targetVersion: proof.targetVersion, rawIdentitySha256: proof.rawIdentitySha256,
      readbackReceiptSha256: proof.readbackReceiptSha256, sourceDisposition: o.sourceDisposition,
      financialAuthority: false, tenantAuthority: false, brandReady: false};
    intent.status = 'HTTP_VERIFIED_SYNTHETIC_ONLY';
    s.events.push({type: 'PLACEMENT_ONLY_NO_PRODUCT_AUTHORITY', intentId});
    return output(s);
  } catch (e) { return hold(s, intent, e.message); }
}

export function holdSyntheticRecovery(state, intentId, reason) {
  const s = model(state), intent = s.intents.find(i => i.intentId === intentId);
  assert.ok(intent, 'intent_required'); ref(reason, 'hold_reason');
  return hold(s, intent, reason);
}

export function sealSyntheticRecoveryProtocol(state, proof) {
  const s = model(state);
  assert.equal(s.phase, 'BINDINGS_INSTALLED_FENCED', 'seal_phase');
  keys(proof, ['evidenceKind', 'operationId', 'targetId', 'lane', 'originalCommitments', 'controls', 'inspections'], 'control_proof');
  assert.equal(proof.evidenceKind, 'synthetic-offline', 'authentic_proof_forbidden');
  context(s, proof); commitments(s, proof.originalCommitments);
  keys(proof.controls, CONTROL_NAMES, 'six_controls');
  for (const name of CONTROL_NAMES) {
    keys(proof.controls[name], ['result', 'evidenceSha256'], 'control');
    assert.equal(proof.controls[name].result, 'SYNTHETIC_ONLY', 'authentic_pass_forbidden');
    hash(proof.controls[name].evidenceSha256, 'control_evidence');
  }
  const required = s.objects.filter(o => o.sourceDisposition !== 'deleted');
  const requiredIds = new Set(required.map(o => o.objectId));
  assert.ok(required.every(o => o.placement?.active), 'all_required_placements');
  assert.ok(s.intents.every(i => i.status === 'HTTP_VERIFIED_SYNTHETIC_ONLY'), 'unfinished_candidate');
  assert.ok(Array.isArray(proof.inspections), 'inspection_inventory');
  assert.equal(proof.inspections.length, required.length, 'inspection_inventory_incomplete');
  const seen = new Set();
  for (const p of proof.inspections) {
    keys(p, ['objectId', 'targetVersion', 'evidenceSha256', 'nativeAdmission'], 'inspection');
    assert.ok(requiredIds.has(p.objectId), 'inspection_object_not_required');
    assert.ok(!seen.has(p.objectId), 'duplicate_inspection'); seen.add(p.objectId);
    const o = entry(s, p.objectId);
    assert.equal(p.targetVersion, o.currentVersion, 'inspection_current_generation');
    assert.equal(p.nativeAdmission, 'SYNTHETIC_ONLY', 'native_admission_not_proven');
    hash(p.evidenceSha256, 'inspection_evidence');
    o.inspection = {targetVersion: p.targetVersion, evidenceSha256: p.evidenceSha256, valid: true};
  }
  assert.deepEqual([...seen].sort(), [...requiredIds].sort(), 'exact_required_inspection_inventory');
  s.controlProof = clone(proof);
  s.seal = {result: 'MODEL_SEQUENCE_VALID_ONLY', proofSha256: digest(proof)};
  s.phase = 'SEALED_SYNTHETIC_ONLY';
  return output(s);
}

// Models an ordinary admitted publication, never token translation or recovery
// authority reuse. Live authority checks are supplied as labeled fixture inputs.
export function publishSyntheticCurrentGeneration(state, request) {
  const s = model(state);
  assert.equal(s.phase, 'SEALED_SYNTHETIC_ONLY', 'sealed_model_required');
  keys(request, ['objectId', 'expectedVersion', 'newVersion', 'bodySha256', 'bodyBytes',
    'tenantAdmission', 'financialAdmission', 'atomicPublication', 'publicationReceiptSha256'], 'normal_publication');
  const o = entry(s, request.objectId);
  assert.ok(!['deleted', 'archived', 'quarantined', 'unresolved'].includes(o.sourceDisposition), 'source_disposition_forbids_ordinary_mutation');
  assert.equal(request.expectedVersion, o.currentVersion, 'strict_live_token_cas');
  ref(request.newVersion, 'new_version');
  assert.notEqual(request.newVersion, o.currentVersion, 'new_generation_required');
  assert.notEqual(request.newVersion, o.sourceVersion, 'original_token_cannot_be_reissued');
  for (const k of ['tenantAdmission', 'financialAdmission', 'atomicPublication']) assert.equal(request[k], 'SYNTHETIC_ONLY', `${k}_required`);
  hash(request.bodySha256, 'new_body_hash'); hash(request.publicationReceiptSha256, 'new_publication_receipt');
  assert.ok(Number.isSafeInteger(request.bodyBytes) && request.bodyBytes >= 0, 'new_body_bytes');
  assert.ok(!s.publicationReceipts.some(p => p.receiptSha256 === request.publicationReceiptSha256), 'publication_replay');
  if (o.placement?.active) {
    s.retirements.push({objectId: o.objectId, sourceVersion: o.sourceVersion,
      retiredTargetVersion: o.currentVersion, originalDisposition: o.sourceDisposition,
      successorVersion: request.newVersion});
    o.placement.active = false;
  }
  if (o.inspection) o.inspection.valid = false;
  o.currentVersion = request.newVersion;
  s.publicationReceipts.push({objectId: o.objectId, version: request.newVersion,
    receiptSha256: request.publicationReceiptSha256, bodySha256: request.bodySha256, bodyBytes: request.bodyBytes});
  s.events.push({type: 'ORDINARY_ADMISSION_MAPPING_AND_INSPECTION_INVALIDATED', objectId: o.objectId});
  return output(s);
}
