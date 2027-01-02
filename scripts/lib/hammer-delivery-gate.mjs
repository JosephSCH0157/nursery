import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { RECOVERY_EVIDENCE_V1, validateHostedRecoveryEvidence } from './hosted-recovery-readiness-policy.mjs';

export const source='6b7f214c616490a42f7960f2499def2e34b4dc7d';
export const predecessor='79b309d0d1a2cd43b1532ce17597c0544c3d777f';
export const projectRef='wtvdjndyxegudufrompx';
export const surfaces=Object.freeze(["4c377c63fe38ed79ce8a1e6367cc3429360e8b5c9909e857ff33a0d17921dda8","61a7ffe4856a3848db3b8b7fb62ad057a724bc17503b85e6c63aafccc5870c98","05a3b15a1af6a12b69373161e922abe8c157e7f809bf3d84b44034aa32765405"]);
// The historical has_workspace_role(uuid,text[]) has eight CRLFs.
export const hostedSurfaces=Object.freeze(["d22ca2539c5f6f12a0fb8b3d80b093fdb38a7344fbd19c4fbdd10eca888f0aac","5de1b7320cd5b131a8666915100e677080fca7b2d033c701bb53ed9610be1835","c34f10204123ca3b5916dc68f7dfd110912f6401a92e86098576344776ccc2d5"]);
const changes=[
 ['20270101041326_hammer_editorial_pointer_integrity.sql','add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae'],
 ['20270101064809_hearth_visual_group_decisions.sql','52903cf267651137d95605bfdfb9e7b6f6212e7ab7bfa06d0a5ee8907dd428a5','APPLY-HEARTH-476-52903cf2'],
 ['20270101113000_tongs_missing_asset_metadata.sql','e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3','APPLY-TONGS-477-e6d1c0f0'],
];
export const longFormSurface='974ba82204d6df94287506d30d6530f37e5e1f094711a718780675782cdd9b4e';
export const longFormMigration=['20270101200200_hammer_long_form_authority.sql','c2f4fd18146d597f9063951d845a67e42372bd2391814d619f36ea2edd16b923','APPLY-HAMMER-478-c2f4fd18'];
export function checkPrefix(head,expected,files,stage){
  assert.equal(head,expected);
  assert.match(head,/^[a-f0-9]{40}$/);
  assert.equal(files.length,stage==='478'?478:477);
  if(stage==='478'){
    const [name,sha]=longFormMigration;
    assert.equal(files[477].path,'supabase/migrations/'+name);
    assert.equal(files[477].version,name.slice(0,14));
    assert.equal(files[477].sha256,sha);
  }
  changes.forEach(([file,hash],index)=>{
    const entry=files[index+474];
    assert.equal(entry.version,file.slice(0,14));
    assert.equal(entry.path,'supabase/migrations/'+file);
    assert.equal(entry.sha256,hash);
  });
}
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const hour=3600000;
const time=value=>{
  assert.equal(typeof value,'string');
  const t=Date.parse(value);
  assert.equal(new Date(t).toISOString(),value,'Use ISO UTC with milliseconds');
  return t;
};
export const laneProof=lane=>({lane,...{"surfaces":["4c377c63fe38ed79ce8a1e6367cc3429360e8b5c9909e857ff33a0d17921dda8","61a7ffe4856a3848db3b8b7fb62ad057a724bc17503b85e6c63aafccc5870c98","05a3b15a1af6a12b69373161e922abe8c157e7f809bf3d84b44034aa32765405"],"editorLocks":true,"masters":true,"storedRepair":true,"preservedDecisions":true,"crossFamily":true,"protectedUnchanged":true,"repair":"e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3","repairDelta":"b1becc90cde10dc32205f8963972df71f66068272c2551778272f7a00d459d1d","successor":"a83af95a1e2fe42bb29c76cf9d562547fd1a2c4d5c57742d0755beedffb75a2d","prior":"f09b03f8e4b97056e4fce59ae871eaeb7b235b42f45443f5bcbe4387f9ccc488","catalog":"23e2630473e78b8841ef79a3b1efd64b55b63b70b6115986db28b20c0a9ab617","delta":"3a4ac6c6eab2e17da0c23f81c8cb47fc71a086a14e4d3f83655d367d81cb2518","changes":26,"removedVerified":4}});
export function stageGate(stage){
 assert.ok(stage==='476'||stage==='477'||stage==='478');
 const [name,migrationSha256,windowId]=stage==='478'?longFormMigration:changes[Number(stage)-475];
 const version=name.slice(0,14);
 const identityFor=candidate=>({candidate,projectRef,version,migrationPath:'supabase/migrations/'+name,migrationSha256,window:windowId});
function checkPackage(candidate,pack,now=Date.now()){
  assert.match(candidate,/^[a-f0-9]{40}$/);
  const identity=identityFor(candidate);
  const {proof,review,approval,recovery,custody}=pack;
  assert.equal(proof.source,candidate);
  assert.equal(proof.predecessor,predecessor);
  assert.equal(proof.migration,changes[1][1]);
  assert.deepEqual(proof.lanes,['permissive','restrictive'].map(laneProof));
  if(stage==='478'){
    assert.deepEqual(proof.longForm,['permissive','restrictive'].map(lane=>({lane,migrationSha256,
      catalog:'bf506e9776a5aa33690e328f76a7081300f7294757e4d191827e852f47cf3e5d',
      surface:longFormSurface,protectedUnchanged:true,interruptedUpload:true,fencedPublication:true})));
    assert.equal(review.importDrainRequired,true);
    assert.equal(approval.importsPausedAndAttestationPrepared,true);
    assert.equal(approval.rollbackRetainsAttestation,true);
  }
  assert.deepEqual(review.identity,identity);
  assert.equal(review.proofSha256,digest(proof));
  assert.equal(review.verdict,'APPROVED_'+stage+'_ONLY');
  assert.deepEqual(review.reviewers,['/root/hammer_requirements','/root/groups_review']);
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
  assert.equal(approval.decision,'APPROVE_TARGETED_'+stage+'_ONLY');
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

function checkPreflight(before,expected,approval,now=Date.now()){
  const checked=time(before.checkedAt);
  assert.ok(checked>=time(approval.startsAt) && checked<=now && now-checked<hour && now<time(approval.endsAt));
  assert.deepEqual(before.identity,expected.identity);
  assert.equal(before.packageSha256,expected.packageSha256);
  assert.match(before.protectedSha256,/^[a-f0-9]{64}$/);
  return before.protectedSha256;
}

// A process crash after exclusive creation burns the window even on partial write.
function recordOnce(file,value){
  writeFileSync(file,JSON.stringify(value),{flag:'wx',flush:true,mode:0o600});
}

function checkReceipts({candidate,phase,binding,authorization},{load,exists,record}){
 assert.ok(['inspect','preflight','check','consume','verify','close','confirm'].includes(phase));
 const storage={load,exists,record};
 const identity=identityFor(candidate);
 let previousAt=0;
 if(stage==='477'||stage==='478'){
   const prior=stageGate(stage==='478'?'477':'476');
   const previous=stage==='478'?load(prior.windowId+'-consumed.json').before.identity.candidate:candidate;
   const {protectedSha256}=prior.checkReceipts({candidate:previous,phase:'verify'},storage);
   const key=prior.windowId+'-';
   const close=load(key+(exists(key+'applied.json')?'applied':'verified')+'.json');
   assert.deepEqual(close.identity,prior.identityFor(previous));
   assert.equal(close.protectedSha256,protectedSha256);
   const independent=load(key+'post-review.json');
   assert.deepEqual(independent.identity,close.identity);
   assert.equal(independent.reviewer,'/root/groups_review');
   assert.equal(independent.verdict,'VERIFIED_'+(Number(stage)-1));
   assert.equal(independent.closureSha256,digest(close));
   previousAt=time(independent.reviewedAt);
   assert.ok(previousAt>=time(close.verifiedAt));
   assert.ok(time(close.verifiedAt)>=time(load(key+'consumed.json').consumedAt) && previousAt<=Date.now());
 }
 const receipt=kind=>windowId+'-'+kind+'.json';
 const consumed=receipt('consumed');
 let protectedSha256=null;
 const at=()=>new Date().toISOString();
 if(['verify','close','confirm'].includes(phase)){
   // Reconcile even after expiry. Never regain permission to dispatch.
   const {before,pack,consumedAt}=load(consumed);
   const then=time(consumedAt);
   assert.ok(time(before.checkedAt)>=previousAt);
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
   const pack={proof:load('linux-'+candidate+'.json'),review:load('independent-'+stage+'-'+candidate+'.json'),
     approval:load(receipt('owner')),recovery:load(receipt('recovery')),custody:load(receipt('custody'))};
   const now=Date.now(),checked=checkPackage(candidate,pack,now);
   assert.ok(now>=previousAt);
   if(phase==='preflight'){
     assert.match(binding,/^[a-f0-9]{64}$/);
     record(receipt('preflight'),{...checked,protectedSha256:binding,checkedAt:at()});
   }
   if(phase==='check'||phase==='consume'){
     const before=load(receipt('preflight'));
     assert.ok(time(before.checkedAt)>=previousAt);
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
 return {identityFor,windowId,checkReceipts,checkPackage,recordOnce};
}
