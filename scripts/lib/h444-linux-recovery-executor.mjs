// Public retained-evidence qualification and GENERATED adapter orchestration.
// No filesystem, Docker, credentials, decryption, SQL or authentic dispatch.
// Adapter receipts are test inputs, not independently authenticated evidence.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {SOURCE_READBACK_KINDS,SOURCE_READBACK_FIELDS,EXECUTOR_PROGRAM_ROLES} from './h444-er1-authentic-executor-package.mjs';
import {CONTROL_NAMES} from './storage-recovery-protocol.mjs';
import {normalizeCatalogForProduction} from './forge-catalog-production-normalization.mjs';
import {validateCatalogLoSnapshot,validateCatalogLoRoleAdmission,validateCatalogLoDenials,validateCatalogLoCleanup} from './production-certification-catalog-lo.mjs';

export const LINUX_RECOVERY_SCHEMA='forge.h444-linux-generated-recovery-sequence.v1';
export const RETAINED_NATIVE17_SHA256='f4285f47942d31f3174b70f438bd4be5377344269bd551737ae3285c8c930e9a';
export const LINUX_RECOVERY_PHASES=Object.freeze([...EXECUTOR_PROGRAM_ROLES]);
export const LINUX_RECOVERY_SOURCE_FILES=Object.freeze(['scripts/lib/h444-linux-recovery-executor.mjs','scripts/test-h444-linux-recovery-executor.mjs','scripts/prepare-h444-linux-recovery.mjs']);
// These two pure imports are outside the retained database foundation vector.
export const LINUX_RECOVERY_BINDING_FILES=Object.freeze([...LINUX_RECOVERY_SOURCE_FILES,'scripts/lib/h444-er1-authentic-executor-package.mjs','scripts/lib/storage-recovery-protocol.mjs']);
const prohibited=['authenticInput','restoration','productionAccess','hostedChanges','spending','financialActivation','deployment','certificationPass'];
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function data(v){assert.ok(v&&typeof v==='object'&&!types.isProxy(v));const p=Object.getPrototypeOf(v);assert.ok(p===Object.prototype||p===Array.prototype);for(const d of Object.values(Object.getOwnPropertyDescriptors(v)))assert.ok('value'in d);}
function exact(v,keys){data(v);assert.deepEqual(Object.keys(v).sort(),[...keys].sort());}
function one(lane,name){const values=lane.observations.filter(o=>o.name===name);assert.equal(values.length,1,name);return values[0].value;}
const preserved=['historySha256','rawStorageSha256','financialSha256','bodyCommitmentSha256'];

export function missingAuthenticLinuxRequirements(){
 return{sourceGroups:SOURCE_READBACK_KINDS.map(kind=>({kind,status:'UNOBSERVED',fieldCommitments:Object.fromEntries(SOURCE_READBACK_FIELDS[kind].map(field=>[field,null]))})),
  executorRoles:Object.fromEntries(EXECUTOR_PROGRAM_ROLES.map(role=>[role,null])),
  sourceDelivery:{interface:'ORIGINAL_USER_RESTRICTED_READER_TO_EXACT_BOUND_LINUX_RECIPIENT',implementationSha256:null,recipientIdentity:null,confidentialityReviewSha256:null,ownerAuthority:null,adopted:false},
  actualSourceHistoryMembership:null,actualPendingMigrationSet:null,actualTargetIdentity:null,
  acceptanceAmendmentAdopted:false,authenticExecutionAuthorized:false};
}

/** Recheck actual retained generated receipts against CURRENT public sources.
 * The caller verifies the fixed raw proof hash before parsing. This does not
 * turn old execution into a new execution of the current commit. */
export function qualifyRetainedLinuxDatabaseProof(proof,{rawSha256,currentCandidate,currentSources,plan,reference}){
 assert.equal(rawSha256,RETAINED_NATIVE17_SHA256);assert.match(currentCandidate,/^[a-f0-9]{40}$/);
 assert.equal(proof.schema,'forge.production-generated-database-proof.v1');assert.equal(proof.status,'GENERATED_VERIFIED');
 assert.equal(proof.evidenceKind,'GENERATED_LINUX_B1_ONLY');assert.equal(proof.authenticInputAccessed,false);assert.equal(proof.certificationPass,false);
 assert.equal(proof.candidateSha,'f3d9da467cb4c1171c334fbf15fd5be82486280e');assert.deepEqual(proof.sources,currentSources);
 assert.equal(proof.sourceBindingSha256,digest(currentSources));assert.equal(proof.finalSourceAndMigrationGuard.exactUnchanged,true);
 assert.equal(proof.finalSourceAndMigrationGuard.candidateSha,proof.candidateSha);assert.equal(proof.finalSourceAndMigrationGuard.sourceBindingSha256,proof.sourceBindingSha256);
 assert.deepEqual(proof.tailVersions,plan.versions);assert.deepEqual(proof.prefixVersions,plan.prefix.map(r=>r.version));assert.deepEqual(proof.checkpointVersions,plan.checkpoint26.map(r=>r.version));
 assert.equal(plan.all.length,55);assert.equal(plan.all[0].version,'20261021020814');assert.equal(plan.all.filter(r=>r.version>='20261022000000').length,54);
 assert.equal(proof.canonicalConfigurationSha256,plan.canonicalConfigurationSha256);assert.equal(proof.localConfigurationSha256,plan.localConfigurationSha256);
 const commands=proof.commands.filter(c=>c.processAdapter==='LOCAL_DOCKER_CLI'),metadata=proof.commands.filter(c=>c.processAdapter!=='LOCAL_DOCKER_CLI');
 assert.equal(commands.length,360);assert.equal(metadata.length,3);assert.ok(metadata.every(c=>c.name==='cached-image-volumes'));
 for(const c of commands){assert.equal(c.actualClose,true);assert.equal(c.stdoutEof,true);assert.equal(c.stderrEof,true);assert.equal(c.inputComplete,true);assert.equal(c.inputError,false);assert.equal(c.killRequested,false);assert.equal(c.outputLimitExceeded,false);}
 assert.deepEqual(proof.lanes.map(l=>l.lane),['permissive','restrictive']);const summaries=[];
 for(const lane of proof.lanes){
  assert.equal(lane.status,'GENERATED_VERIFIED');assert.equal(lane.approvedPrefixGate.status,'PASS_APPROVED_PREFIX');assert.equal(lane.approvedCheckpoint26Gate.status,'PASS_APPROVED_PREFIX');
  const authority=one(lane,'checkpoint55-normal-admin-complete-equivalence');assert.deepEqual(authority.normalAuthority,{currentUser:'postgres',sessionUser:'postgres',searchPath:'pg_catalog'});
  assert.equal(lane.catalog.canonicalQuerySha256,reference.contract.canonicalQuerySha256);assert.equal(lane.catalog.objectCount,17145);assert.equal(lane.catalog.sourceRowCount,17145);
  const normalized=normalizeCatalogForProduction({schema:reference.contract.schema,objectCount:lane.catalog.objectCount,entries:lane.catalog.entries,contractSha256:lane.catalog.contractSha256},reference.compatibility);
  assert.deepEqual(normalized.catalog.entries,reference.entries);assert.equal(normalized.contractSha256,reference.contractSha256);
  const defaults=lane.catalogRows.filter(r=>r.category==='default_acl');assert.equal(defaults.length,9);for(const row of defaults)assert.equal(createHash('sha256').update(row.canonical).digest('hex'),row.sha256);
  assert.equal(lane.reviewedCurrent55Gate.mismatchCount,0);assert.equal(lane.reviewedCurrent55Gate.ambientDefaultDifferenceAllowanceApplied,false);
  const snapshots=[lane.checkpoint26PgCatalog.snapshot,lane.catalogDelta.afterSnapshot];snapshots.forEach(validateCatalogLoSnapshot);
  validateCatalogLoDenials(one(lane,'checkpoint26-private-LO-nonowner-denials'),snapshots[0]);validateCatalogLoDenials(one(lane,'checkpoint55-private-LO-nonowner-denials'),snapshots[1]);
  validateCatalogLoCleanup(one(lane,'private-LO-exact-cleanup'),snapshots);
  const roles=validateCatalogLoRoleAdmission(one(lane,'checkpoint26-private-LO-fresh-role-admission-observed'));
  assert.deepEqual(validateCatalogLoRoleAdmission(one(lane,'checkpoint55-private-LO-fresh-role-admission-observed')),roles);
  assert.deepEqual(validateCatalogLoRoleAdmission(one(lane,'private-LO-after-cleanup-role-admission-observed')),roles);
  for(const name of ['checkpoint26-LO-financial-conservation','checkpoint55-LO-financial-conservation','private-LO-cleanup-financial-conservation','financial-rollback-conservation']){const f=one(lane,name);assert.equal(f.unchanged,true);hash(f.before);assert.equal(f.before,f.after);}
  const contracts=lane.observations.filter(o=>o.name==='installed-SQL-contract').map(o=>o.value);assert.equal(contracts.length,2);assert.ok(contracts.every(c=>c.passed===true));
  const storage=one(lane,'Storage-canonical-identity-integrity');assert.equal(storage.userMetadataPreserved,true);assert.equal(storage.financialFingerprintUnchanged,true);assert.notEqual(storage.oldGeneration,storage.newGeneration);
  const tenants=lane.observations.filter(o=>o.name==='Storage-tenant-isolation').map(o=>o.value);assert.deepEqual(tenants.map(t=>t.role),['anon','authenticated']);assert.ok(tenants.every(t=>t.objectUnchanged&&t.bodyUnchanged));assert.equal(one(lane,'Storage-service-fixture-cleanup').rowAbsent,true);
  const quench=one(lane,'quench-release-decision');assert.equal(quench.checks,15);assert.equal(quench.verifiedCases.length,15);for(const key of ['canonicalDecisionCommitted','freshSessionPersistence','replayImmutable','authorizationBeforeReplay','nonmemberRls','staleMetadataRequiresReview','staleManifestRequiresReview'])assert.equal(quench[key],true);
  const transport=one(lane,'complete-catalog-commitment-transport');assert.equal(transport.singleAggregateLimitBytes,8388608);assert.ok(transport.outputBytes+1<=8388608);
  summaries.push({lane:lane.lane,strict24:true,strict26:true,strict55:true,objectCount:17145,defaultAclRows:9,normalizedAggregateSha256:normalized.contractSha256,financialContracts:2,quenchCases:15,privateLoUnlinkVerified:true,wireBodyBytes:transport.outputBytes});
 }
 assert.equal(proof.catalogConvergence.fullCatalogEqual,true);assert.deepEqual(proof.catalogConvergence.defaultAclDifferences,[]);
 const ids=proof.lanes.flatMap(l=>l.containers.map(c=>c.id));assert.equal(ids.length,8);assert.equal(new Set(ids).size,8);assert.equal(proof.cleanup.length,8);
 for(const row of proof.cleanup){assert.ok(ids.includes(row.id));assert.equal(row.status,'REMOVED_VERIFIED');}assert.equal(new Set(proof.cleanup.map(c=>c.id)).size,8);
 return{schema:'forge.h444-linux-retained-native-qualification.v1',status:'QUALIFIED_COMPONENT_REUSE_ONLY',currentCandidate,executedCandidate:proof.candidateSha,proofSha256:rawSha256,
  sourceCount:currentSources.length,sourceBindingSha256:proof.sourceBindingSha256,migrationCount:55,sharedTailCount:54,historicalTargetCount:468,sourceH444PendingSet:null,configurationUnchanged:true,
  lanes:summaries,transportCommands:360,exactOwnedCleanupReceipts:8,independentCurrentAbsenceObserved:false,newNativeExecution:false,authPeakMeasured:false,
  historicalRestorationCertified:false,canonicalCloudPersistenceCertified:false,releaseAuthorized:false};
}

export function validateGeneratedLinuxRecoveryPlan(p){
 exact(p,['schema','evidenceKind','candidate','operationId','targetName','programs','commitments','limits','controls']);assert.equal(p.schema,LINUX_RECOVERY_SCHEMA);assert.equal(p.evidenceKind,'synthetic-fixture');
 assert.match(p.candidate,/^[a-f0-9]{40}$/);assert.match(p.operationId,/^generated-linux-[a-z0-9-]{8,80}$/);assert.match(p.targetName,/^forge-generated-recovery-[a-z0-9-]{8,80}$/);
 exact(p.programs,LINUX_RECOVERY_PHASES);Object.values(p.programs).forEach(hash);exact(p.commitments,preserved);Object.values(p.commitments).forEach(hash);
 exact(p.limits,['maximumAttempts','automaticRetries','phaseTimeoutMs']);assert.equal(p.limits.maximumAttempts,1);assert.equal(p.limits.automaticRetries,0);assert.ok(Number.isSafeInteger(p.limits.phaseTimeoutMs)&&p.limits.phaseTimeoutMs>0&&p.limits.phaseTimeoutMs<=900000);
 exact(p.controls,prohibited);Object.values(p.controls).forEach(v=>assert.equal(v,false));return p;
}

/** Executes only explicitly generated adapters. No authentic mode exists.
 * Tests of this callback shell are orchestration checks, never native proof. */
export async function executeGeneratedLinuxRecovery(p,adapters){
 validateGeneratedLinuxRecoveryPlan(p);exact(adapters,[...LINUX_RECOVERY_PHASES,'durable-hold']);for(const fn of Object.values(adapters))assert.equal(typeof fn,'function');
 p=structuredClone(p);adapters=Object.freeze({...adapters});
 const events=[];let prior=digest(p),cleanupCalled=false,targetAttempted=false,failed=false,unsettledAdapterObserved=false;const original=structuredClone(p);
 async function bounded(run){const controller=new AbortController();let timer;try{return await Promise.race([Promise.resolve().then(()=>run(controller.signal)),new Promise((_,reject)=>{timer=setTimeout(()=>{unsettledAdapterObserved=true;controller.abort();reject(Error('GENERATED_PHASE_TIMEOUT'));},p.limits.phaseTimeoutMs);})]);}finally{clearTimeout(timer);}}
 async function step(role){
   const sequence=events.length,receipt=await bounded(signal=>adapters[role]({plan:structuredClone(original),previousReceiptSha256:prior,signal}));
   exact(receipt,['schema','evidenceKind','role','operationId','targetName','previousReceiptSha256','programSha256','status','commitments','controlEvidence']);
   assert.equal(receipt.schema,'forge.h444-linux-generated-step.v1');assert.equal(receipt.evidenceKind,'synthetic-fixture');assert.equal(receipt.role,role);assert.equal(receipt.operationId,p.operationId);assert.equal(receipt.targetName,p.targetName);
   assert.equal(receipt.previousReceiptSha256,prior);assert.equal(receipt.programSha256,p.programs[role]);assert.deepEqual(receipt.commitments,p.commitments);
   assert.equal(receipt.status,'COMPLETE');if(role==='six-control-native-verification'){exact(receipt.controlEvidence,CONTROL_NAMES);Object.values(receipt.controlEvidence).forEach(hash);}else assert.equal(receipt.controlEvidence,null);
   const receiptSha256=digest(receipt);events.push({sequence,role,status:'GENERATED_RECEIPT_CHECKED',receiptSha256});prior=receiptSha256;
 }
 try{for(const role of LINUX_RECOVERY_PHASES){if(role==='local-target-creation-isolation')targetAttempted=true;if(role==='target-cleanup')cleanupCalled=true;await step(role);}}
 catch{failed=true;try{const held=await bounded(signal=>adapters['durable-hold']({operationId:p.operationId,targetName:p.targetName,previousReceiptSha256:prior,reason:'GENERATED_PHASE_REJECTED',signal}));exact(held,['durable','operationId','targetName']);assert.equal(held.durable,true);assert.equal(held.operationId,p.operationId);assert.equal(held.targetName,p.targetName);events.push({role:'durable-hold',status:'GENERATED_RECEIPT_CHECKED'});}catch{events.push({role:'durable-hold',status:'UNVERIFIED'});}
  if(targetAttempted&&!cleanupCalled){cleanupCalled=true;try{await step('target-cleanup');}catch{events.push({role:'target-cleanup',status:'UNVERIFIED'});}}
 }
 return{schema:'forge.h444-linux-generated-sequence-result.v1',status:failed?'HOLD':'GENERATED_ADAPTER_SEQUENCE_CHECKED',failureClass:failed?'GENERATED_PHASE_REJECTED':null,events,
  targetCleanupReceiptChecked:events.some(e=>e.role==='target-cleanup'&&e.status==='GENERATED_RECEIPT_CHECKED'),automaticRetries:0,modelReceiptsOnly:true,actualNativeExecutionEstablished:false,
  unsettledAdapterObserved,actualAdapterClosureEstablished:false,actualTargetDestructionEstablished:false,authenticDispatchAuthorized:false,authenticRestoration:false,certified:false};
}
