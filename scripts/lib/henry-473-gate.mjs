import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { RECOVERY_EVIDENCE_V1, validateHostedRecoveryEvidence } from './hosted-recovery-readiness-policy.mjs';

export const source='dd181528ab584ea0f220dd099ab2a3d4cf4cdb73';
export const projectRef='wtvdjndyxegudufrompx';
export const version='20261231091702';
export const migrationSha256='86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b';
export const windowId='APPLY-HENRY-473-86115e22';
export const identityFor=candidate=>({candidate,projectRef,version,migrationSha256,window:windowId});
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const hour=3600000;
const time=value=>{
  assert.equal(typeof value,'string');
  const t=Date.parse(value);
  assert.equal(new Date(t).toISOString(),value,'Use ISO UTC with milliseconds');
  return t;
};
export const laneProof=lane=>({
  lane,pre:'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825',
  post:'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825',
  historicalPre:'596319dfccf1630deba0d6aaf038d9d349f3a92c327b380837804eacbc4ed6ec',
  historicalPost:'2a7ba34d5f9eb33bde77c7c4f017d7ad50084a942bd14f0f05de29cfcba0f072',
  protectedUnchanged:true,
  predecessorSurface:'a4d077def4dace20a8f02a6d6ce6aec572b10b39df9766e76fe7867f2c0a1c23',
  successorSurface:'d3c4a1e45e132bc291357ad6738509f0edc06e88d1cb5c41340a0cf9fd213dbc',
  prior:'b2b98844dcb985d3d85eab68b728e97e9afe5e85891f1a35dd4161137c04b930',
  catalog:'3b5a0ae7a4c75d47d0e647ddcd6447ce00aee4e6760d4d274d748cc771fe5811',
  delta:'8b8390c233fedb2eb041b846a0e89b482bfcf27b41ea39a57011b9307b1dcb12',
  changes:19,count:17385,removedVerified:8,activePreserved:true,
  activeCatalog:'0b5ea58e24d2f61b509a867831861fdfcbc806f26ebc74ab87a2384fbb662965'
});

export function checkPackage(candidate,pack,now=Date.now()){
  assert.match(candidate,/^[a-f0-9]{40}$/);
  const identity=identityFor(candidate);
  const {proof,review,approval,recovery,custody}=pack;
  assert.equal(proof.source,candidate);
  assert.equal(proof.predecessor,'d5879882954cc5d114910e1f4b88232f033e00e8');
  assert.equal(proof.migration,migrationSha256);
  assert.deepEqual(proof.lanes,['permissive','restrictive'].map(laneProof));
  assert.deepEqual(review.identity,identity);
  assert.equal(review.proofSha256,digest(proof));
  assert.equal(review.verdict,'APPROVED_473_ONLY');
  assert.deepEqual(review.reviewers,['/root/henry_gate','/root/henry_runtime']);
  assert.equal(review.ciHead,candidate);
  assert.equal(review.ciConclusion,'success');
  assert.match(review.ciRun,/^[1-9][0-9]+$/);
  assert.deepEqual(approval.identity,identity);
  assert.equal(approval.owner,'Joe');
  assert.equal(approval.operator,'Codex');
  assert.equal(approval.decision,'APPROVE_TARGETED_473_ONLY');
  assert.equal(approval.acceptResidualRisk,true);
  const start=time(approval.startsAt), end=time(approval.endsAt), approved=time(approval.approvedAt);
  assert.ok(time(proof.completedAt)<=time(review.reviewedAt) && time(review.reviewedAt)<=approved);
  assert.ok(approved<=start && start<=now && now<end && end-start<=hour && now-approved<24*hour,'Closed window');
  assert.equal(recovery.schema,RECOVERY_EVIDENCE_V1);
  for(const stamp of [recovery.verified_at,recovery.latest_restorable_at]){
    assert.match(stamp,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/);
    assert.equal(new Date(stamp).toISOString().slice(0,19),stamp.slice(0,19));
  }
  assert.equal(recovery.backup_kind,'daily');
  assert.equal(recovery.recovery_operator,'Joe');
  assert.equal(recovery.restore_authorizer,'Joe');
  assert.equal(recovery.owner_approval_reference,windowId+':'+migrationSha256);
  assert.equal(custody.observedAt,recovery.verified_at);
  assert.equal(custody.restoreAuthorized,false);
  assert.equal(custody.storageBodiesExcluded,true);
  validateHostedRecoveryEvidence(recovery,{projectRef,approvalPrefix:windowId+':',targetVersion:version,now:new Date(now)});
  assert.ok(now-Date.parse(recovery.latest_restorable_at)<=48*hour && now-Date.parse(recovery.verified_at)<24*hour);
  return {identity,packageSha256:digest(pack)};
}

export function checkPreflight(before,expected,approval,now=Date.now()){
  const checked=time(before.checkedAt);
  assert.ok(checked>=time(approval.startsAt) && checked<=now && now-checked<hour && now<time(approval.endsAt));
  assert.deepEqual(before.identity,expected.identity);
  assert.equal(before.packageSha256,expected.packageSha256);
  assert.match(before.protectedSha256,/^[a-f0-9]{64}$/);
  return before.protectedSha256;
}

// A process crash after exclusive creation burns the window even on partial write.
export function recordOnce(file,value){
  writeFileSync(file,JSON.stringify(value),{flag:'wx',flush:true,mode:0o600});
}

export function checkReceipts({candidate,phase,binding,authorization},{load,exists,record}){
 assert.ok(['inspect','preflight','check','consume','verify','close','confirm'].includes(phase));
 const identity=identityFor(candidate);
 const receipt=kind=>windowId+'-'+kind+'.json';
 const consumed=receipt('consumed');
 let protectedSha256=null;
 const at=()=>new Date().toISOString();
 if(['verify','close','confirm'].includes(phase)){
   // Reconcile even after expiry. Never regain permission to dispatch.
   const {before,pack,consumedAt}=load(consumed);
   const then=Date.parse(consumedAt);
   assert.ok(then<=Date.now());
   protectedSha256=checkPreflight(before,checkPackage(candidate,pack,then),pack.approval,then);
   assert.deepEqual(before,load(receipt('preflight')));
   if(phase!=='verify'){
     assert.equal(binding,protectedSha256);
     const kind=phase==='close'?'applied':'verified';
     if(!exists(receipt(kind)))record(receipt(kind),{identity,protectedSha256,verifiedAt:at()});
     const previous=load(receipt(kind));
     assert.deepEqual(previous.identity,identity);
     assert.equal(previous.protectedSha256,protectedSha256);
   }
 }else{
   for(const kind of ['consumed','applied','verified'])assert.ok(!exists(receipt(kind)),'Window spent');
   const pack={proof:load('linux-'+candidate+'.json'),review:load('independent-'+candidate+'.json'),
     approval:load(receipt('owner')),recovery:load('recovery.json'),custody:load('custody.json')};
   const now=Date.now(),checked=checkPackage(candidate,pack,now);
   if(phase==='preflight'){
     assert.match(binding,/^[a-f0-9]{64}$/);
     record(receipt('preflight'),{...checked,protectedSha256:binding,checkedAt:at()});
   }
   if(phase==='check'||phase==='consume'){
     const before=load(receipt('preflight'));
     protectedSha256=checkPreflight(before,checked,pack.approval,now);
     if(phase==='consume'){
       assert.equal(authorization,windowId);
       assert.equal(binding,protectedSha256);
       record(consumed,{before,pack,consumedAt:new Date(now).toISOString()});
       return {protectedSha256,deadline:time(pack.approval.endsAt)};
     }
   }
 }
 return {protectedSha256};
}
