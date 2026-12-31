import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { RECOVERY_EVIDENCE_V1, validateHostedRecoveryEvidence } from './hosted-recovery-readiness-policy.mjs';

export const source='f776660fb754c9b81681048a137b268f76fba0c5';
export const projectRef='wtvdjndyxegudufrompx';
export const version='20261231164803';
export const migrationSha256='6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f';
export const windowId='APPLY-HENRY-474-6fe88916';
export const migrationPath='supabase/migrations/20261231164803_henry_governed_model_configuration.sql';
export const identityFor=candidate=>({candidate,projectRef,version,migrationPath,migrationSha256,window:windowId});
export function checkPrefix(head,expected,files){
  assert.equal(head,expected);
  assert.match(head,/^[a-f0-9]{40}$/);
  assert.equal(files.length,474);
  const next=files.at(-1);
  assert.equal(next.version,version);
  assert.equal(next.path,migrationPath);
  assert.equal(next.sha256,migrationSha256);
  assert.equal(files.at(-2).version,'20261231091702');
}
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
  projection:'259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d',
  prior:'0b5ea58e24d2f61b509a867831861fdfcbc806f26ebc74ab87a2384fbb662965',
  catalog:'0b859a63615b5c35fead6d5cfed41fe1dad03a975cdb3e347b90c61a364fe7a0',
  delta:'2f80858082953a2898c9e4586bf915cd1bd0b49cf72c55260dd4fc8307af8a90',
  changes:68,count:17453,removedVerified:4,priorCount:17388,
  installed:'707cc910f7db275f406d447f493e1221dcf8ea97b64aa9a97d76f5c1c8a88de7',protectedUnchanged:true,
  continuity:true,legacySettlement:true,postVerified:true
});

export function checkPackage(candidate,pack,now=Date.now()){
  assert.match(candidate,/^[a-f0-9]{40}$/);
  const identity=identityFor(candidate);
  const {proof,review,approval,recovery,custody}=pack;
  assert.equal(proof.source,candidate);
  assert.equal(proof.predecessor,'d1d2feb233223bf08f7bdb142b843811b91ccbdc');
  assert.equal(proof.migration,migrationSha256);
  assert.deepEqual(proof.lanes,['permissive','restrictive'].map(laneProof));
  assert.deepEqual(review.identity,identity);
  assert.equal(review.proofSha256,digest(proof));
  assert.equal(review.verdict,'APPROVED_474_ONLY');
  assert.deepEqual(review.reviewers,['/root/execution474','/root/integrity474']);
  assert.equal(review.ciHead,candidate);
  assert.equal(review.ciConclusion,'success');
  for(const id of [review.ciRun,review.frozenRun]){
    assert.equal(typeof id,'string');
    assert.match(id,/^[1-9][0-9]+$/);
  }
  assert.notEqual(review.ciRun,review.frozenRun);
  assert.equal(review.checksPassed,17);
  assert.equal(review.mechanismTests,'passed');
  assert.deepEqual(approval.identity,identity);
  assert.equal(approval.owner,'Joe');
  assert.equal(approval.operator,'Codex');
  assert.equal(approval.decision,'APPROVE_TARGETED_474_ONLY');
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
  assert.ok(Date.parse(recovery.verified_at)>=time(review.reviewedAt),'Fresh dashboard inspection required');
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
   const then=time(consumedAt);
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
       const deadline=Math.min(time(pack.approval.endsAt),time(pack.approval.approvedAt)+24*hour,
          Date.parse(pack.recovery.verified_at)+24*hour,Date.parse(pack.recovery.latest_restorable_at)+48*hour);
       assert.ok(now<deadline);
       record(consumed,{before,pack,consumedAt:new Date(now).toISOString()});
       return {protectedSha256,deadline};
     }
   }
 }
 return {protectedSha256};
}
