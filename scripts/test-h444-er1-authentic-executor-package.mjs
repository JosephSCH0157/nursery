import assert from 'node:assert/strict';
import test from 'node:test';
import {AUTHENTIC_PACKAGE_SCHEMA,SOURCE_READBACK_KINDS,SOURCE_READBACK_FIELDS,EXECUTOR_PROGRAM_ROLES,
  compileAuthenticExecutorReviewPackage,packageCommitment}
  from './lib/h444-er1-authentic-executor-package.mjs';
const H='b'.repeat(64),C='a'.repeat(40);
function fixture({observed=false}={}) {
  const migrations=[{version:'20261020171522',path:'supabase/migrations/20261020171522_original.sql',sha256:H},
    {version:'20261211234322',path:'supabase/migrations/20261211234322_tail.sql',sha256:H}];
  const configuration=[{path:'supabase/config.toml',sha256:H}];
  const p={schema:AUTHENTIC_PACKAGE_SCHEMA,candidate:C,evidenceKind:'review-preparation-only',
    source:{project:'wtvdjndyxegudufrompx',snapshotId:'synthetic-contract-test',
      encryptedEvidenceSha256:H,acquisitionReviewSha256:H,
      acceptedInspectionReceiptSha256:observed?H:null,encryptedInventorySha256:observed?H:null},
    localTarget:{kind:'isolated-docker-loopback',state:'UNCREATED',planSha256:observed?H:null,
      independentPlanReviewSha256:observed?H:null,runtimePinsSha256:observed?H:null,
      identity:null,connectionSha256:null,productionSecretsTransferred:false,rootKeyTransferred:false},
    currentTail:{migrations,configuration,sourceHistorySha256:observed?H:null,
      sourceHistoryMembershipSha256:observed?H:null,
      sourceHistoryColumns:['created_by','idempotency_key','name','rollback','statements','version'],
      sourceHistoryCount:444,independentMembershipReviewSha256:observed?H:null,catalogSuccessorReviewSha256:observed?H:null},
    sourceReadback:SOURCE_READBACK_KINDS.map(kind=>({kind,status:observed?'OBSERVED_RESTRICTED':'UNOBSERVED',
      evidenceSha256:observed?H:null,independentReviewSha256:observed?H:null,
      fieldCommitments:Object.fromEntries(SOURCE_READBACK_FIELDS[kind].map(field=>[field,observed?H:null]))})),
    completenessReview:null,programs:Object.fromEntries(EXECUTOR_PROGRAM_ROLES.map(k=>[k,observed?H:null])),
    adoption:{revision:'H444-ER-1 Revision 2',
      contractSha256:'a746c36368ed3afbd8278d459c1d6f2b516ef6a4fb6e50c5d9fdb497ff18c4f2',
      reviewedSuccessorContractSha256:observed?H:null,ownerAdoptionReference:null},
    controls:{operator:'synthetic-operator',independentReviewer:'synthetic-reviewer',
      maximumAttempts:1,automaticRetries:0,externalSpendUsd:0,
      resourceCreationAuthorized:false,restorationAuthorized:false,continuationAuthorized:false,
      hostedChanges:false,deployment:false,financialActivation:false,certificationPass:false}};
  if(observed)p.completenessReview={reviewer:'synthetic-reviewer',receiptSha256:H,
    sourceReadbackSha256:packageCommitment(p.sourceReadback),unclassifiedCount:0,
    unsupportedStatementCount:0,unreviewedStatementCount:0};
  return {p,expected:{candidate:C,snapshotId:p.source.snapshotId,encryptedEvidenceSha256:H,
    acquisitionReviewSha256:H,migrationInventorySha256:packageCommitment(migrations),
    configurationInventorySha256:packageCommitment(configuration)}};
}
const run=f=>compileAuthenticExecutorReviewPackage(f.p,f.expected);
test('incomplete source package preserves every absent dataset as a HOLD',()=>{
  const r=run(fixture());assert.equal(r.status,'HOLD_INCOMPLETE_REVIEW_PACKAGE');
  for(const k of SOURCE_READBACK_KINDS)assert.ok(r.missingFields.includes('sourceReadback.'+k));
  assert.ok(r.missingFields.includes('completenessReview'));
  assert.equal(r.importExecutable,false);assert.equal(r.executionAuthorized,false);assert.equal(r.certified,false);
});
test('complete synthetic metadata cannot grant authority or create target observations',()=>{
  const r=run(fixture({observed:true}));assert.equal(r.status,'REVIEW_PACKAGE_COMPLETE_NOT_EXECUTABLE');
  assert.deepEqual(r.missingFields,[]);for(const k of ['executionAuthorized','importExecutable','connected','restored','certified'])assert.equal(r[k],false);
  assert.equal(r.requiredExecutionDecisions.length,2);
});
test('F94 success summary is insufficient and cannot masquerade as a source package',()=>{
  const f=fixture();f.p={schema:'forge.h444-er1-accepted-dependency-inspection.v1',
    status:'INSPECTED_WITH_EXPLICIT_HOLDS',encryptedInventorySha256:H,foreignKeyCount:20,projectionCount:110,holdCodes:[]};
  assert.throws(()=>run(f));
});
test('legacy hosted-shaped exact import route and fake hosted project cannot enter local successor',()=>{
  for(const mutate of [p=>p.schema='forge.h444-isolated-import-plan.v1',
    p=>p.localTarget.kind='hosted-project',p=>p.localTarget.project='abcdefghijklmnopqrst']){
    const f=fixture();mutate(f.p);assert.throws(()=>run(f));
  }
});
test('candidate and independently supplied accepted-source commitments cannot be rebound',()=>{
  for(const mutate of [p=>p.candidate='c'.repeat(40),p=>p.source.snapshotId='different-snapshot',
    p=>p.source.encryptedEvidenceSha256='d'.repeat(64),p=>p.source.acquisitionReviewSha256='d'.repeat(64)]){
    const f=fixture();mutate(f.p);assert.throws(()=>run(f));
  }
});
test('unknown, missing, duplicate or reordered source coverage is rejected',()=>{
  for(const mutate of [p=>p.sourceReadback.pop(),p=>p.sourceReadback.reverse(),
    p=>p.sourceReadback[0].kind='unknown',p=>p.sourceReadback[1]=p.sourceReadback[0]]){
    const f=fixture({observed:true});mutate(f.p);assert.throws(()=>run(f));
  }
});
test('observed source group needs evidence and its separate review; pending cannot smuggle a digest',()=>{
  for(const mutate of [p=>p.sourceReadback[0].independentReviewSha256=null,
    p=>p.sourceReadback[0].evidenceSha256=null]){
    const f=fixture({observed:true});mutate(f.p);assert.throws(()=>run(f));
  }
  const f=fixture();f.p.sourceReadback[0].evidenceSha256=H;assert.throws(()=>run(f));
});
test('any unsupported, unclassified or unreviewed source statement keeps the review package held',()=>{
  for(const field of ['unclassifiedCount','unsupportedStatementCount','unreviewedStatementCount']){
    const f=fixture({observed:true});f.p.completenessReview[field]=1;
    const r=run(f);assert.equal(r.status,'HOLD_INCOMPLETE_REVIEW_PACKAGE');
    assert.ok(r.missingFields.includes('completenessReview.'+field));
  }
});
test('completeness review cannot apply to changed coverage or be issued by the operator',()=>{
  const f=fixture({observed:true});f.p.sourceReadback[0].evidenceSha256='d'.repeat(64);assert.throws(()=>run(f));
  const g=fixture({observed:true});g.p.completenessReview.reviewer=g.p.controls.operator;assert.throws(()=>run(g));
});
test('missing program bytes or catalog successor review prevent package completeness',()=>{
  const f=fixture({observed:true});f.p.programs['full-constraint-row-validation']=null;
  f.p.currentTail.catalogSuccessorReviewSha256=null;const r=run(f);
  assert.equal(r.status,'HOLD_INCOMPLETE_REVIEW_PACKAGE');
  assert.ok(r.missingFields.includes('programs.full-constraint-row-validation'));
  assert.ok(r.missingFields.includes('currentTail.catalogSuccessorReviewSha256'));
});
test('migration change, duplicate, order reversal and configuration traversal fail closed',()=>{
  for(const mutate of [p=>p.currentTail.migrations[1].sha256='c'.repeat(64),
    p=>p.currentTail.migrations.reverse(),p=>p.currentTail.migrations[1]=p.currentTail.migrations[0],
    p=>p.currentTail.configuration[0].path='supabase/../secret']){
    const f=fixture({observed:true});mutate(f.p);assert.throws(()=>run(f));
  }
});
test('complete six-column source history and protected original count cannot be guessed away',()=>{
  for(const mutate of [p=>p.currentTail.sourceHistoryColumns.pop(),p=>p.currentTail.sourceHistoryCount=443]){
    const f=fixture({observed:true});mutate(f.p);assert.throws(()=>run(f));
  }
});
test('future target IDs/connections, owner adoption or embedded import commands are forbidden in preparation',()=>{
  for(const mutate of [p=>p.localTarget.identity={databaseContainerId:'a'.repeat(64)},
    p=>p.localTarget.connectionSha256=H,p=>p.localTarget.state='CREATED',
    p=>p.adoption.ownerAdoptionReference='invented-approval',p=>p.sql='select 1;']){
    const f=fixture({observed:true});mutate(f.p);assert.throws(()=>run(f));
  }
});
test('resource/import/continuation/deploy/activation/PASS and retry/spending controls stay closed',()=>{
  for(const field of ['resourceCreationAuthorized','restorationAuthorized','continuationAuthorized',
    'hostedChanges','deployment','financialActivation','certificationPass']){
    const f=fixture({observed:true});f.p.controls[field]=true;assert.throws(()=>run(f));
  }
  for(const [field,value]of [['maximumAttempts',2],['automaticRetries',1],['externalSpendUsd',1]]){
    const f=fixture({observed:true});f.p.controls[field]=value;assert.throws(()=>run(f));
  }
});
test('commitment canonicalizes metadata key order and rejects non-JSON ambiguity',()=>{
  assert.equal(packageCommitment({b:1,a:2}),packageCommitment({a:2,b:1}));
  assert.throws(()=>packageCommitment({value:undefined}));assert.throws(()=>packageCommitment([,1]));
});

test('missing concrete source field remains HOLD and a missing contract key is rejected',()=>{
  const f=fixture({observed:true});f.p.sourceReadback[0].fieldCommitments.snapshotConsistency=null;
  f.p.completenessReview.sourceReadbackSha256=packageCommitment(f.p.sourceReadback);
  const r=run(f);assert.equal(r.status,'HOLD_INCOMPLETE_REVIEW_PACKAGE');
  assert.ok(r.missingFields.includes('sourceReadback.artifact-provenance.snapshotConsistency'));
  const g=fixture({observed:true});delete g.p.sourceReadback[1].fieldCommitments.constraintDefinitions;
  assert.throws(()=>run(g));
});
