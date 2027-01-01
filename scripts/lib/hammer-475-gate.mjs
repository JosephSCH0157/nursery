import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { RECOVERY_EVIDENCE_V1, validateHostedRecoveryEvidence } from './hosted-recovery-readiness-policy.mjs';

export const source='e8cc4e2a957e26c083ac4297b527b7ce06d98c0e';
export const projectRef='wtvdjndyxegudufrompx';
export const version='20270101041326';
export const migrationSha256='add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae';
export const windowId='APPLY-HAMMER-475-add27302';
export const migrationPath='supabase/migrations/20270101041326_hammer_editorial_pointer_integrity.sql';
export const identityFor=candidate=>({candidate,projectRef,version,migrationPath,migrationSha256,window:windowId});
export function checkPrefix(head,expected,files){
  assert.equal(head,expected);
  assert.match(head,/^[a-f0-9]{40}$/);
  assert.equal(files.length,475);
  const next=files.at(-1);
  assert.equal(next.version,version);
  assert.equal(next.path,migrationPath);
  assert.equal(next.sha256,migrationSha256);
  assert.equal(files.at(-2).version,'20261231164803');
}
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const hour=3600000;
const time=value=>{
  assert.equal(typeof value,'string');
  const t=Date.parse(value);
  assert.equal(new Date(t).toISOString(),value,'Use ISO UTC with milliseconds');
  return t;
};
export const laneProof=lane=>({lane,
  prior:"0b859a63615b5c35fead6d5cfed41fe1dad03a975cdb3e347b90c61a364fe7a0",
  catalog:"f09b03f8e4b97056e4fce59ae871eaeb7b235b42f45443f5bcbe4387f9ccc488",
  delta:"eb263b8160f7c340dfe46a8395ad3e651bd1cb8bef6da8700473c0c3ce258218",
  changes:1,
  count:17453,
  installed:"b49ed9675a0cbb9a5b3ab4c907ab5680f91999e088662e36a9b9e1907498643a",
  protectedUnchanged:true,
  isolatedControlQueries:true,
  reproducedMismatch:true,
  replay:true,
  conflicts:true,
  editorOnly:true,
  postVerified:true,
  removedVerified:4
});

export function checkPackage(candidate,pack,now=Date.now()){
  assert.match(candidate,/^[a-f0-9]{40}$/);
  const identity=identityFor(candidate);
  const {proof,review,approval,recovery,custody}=pack;
  assert.equal(proof.source,candidate);
  assert.equal(proof.predecessor,'e72e4c63f024bd405098b573ff0099b7833f2476');
  assert.equal(proof.migration,migrationSha256);
  assert.deepEqual(proof.lanes,['permissive','restrictive'].map(laneProof));
  assert.deepEqual(review.identity,identity);
  assert.equal(review.proofSha256,digest(proof));
  assert.equal(review.verdict,'APPROVED_475_ONLY');
  assert.deepEqual(review.reviewers,['/root/execution475','/root/integrity475']);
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
  assert.equal(approval.decision,'APPROVE_TARGETED_475_ONLY');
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
