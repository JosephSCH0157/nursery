import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CONTROL_NAMES} from './lib/storage-recovery-protocol.mjs';
import {LINUX_RECOVERY_SCHEMA,LINUX_RECOVERY_PHASES,LINUX_RECOVERY_BINDING_FILES,LINUX_RECOVERY_SOURCE_FILES,missingAuthenticLinuxRequirements,validateGeneratedLinuxRecoveryPlan,executeGeneratedLinuxRecovery,qualifyRetainedLinuxDatabaseProof,RETAINED_NATIVE17_SHA256} from './lib/h444-linux-recovery-executor.mjs';
const H='a'.repeat(64),C='b'.repeat(40),sha=v=>createHash('sha256').update(v).digest('hex');
function fixture(){
 const p={schema:LINUX_RECOVERY_SCHEMA,evidenceKind:'synthetic-fixture',candidate:C,operationId:'generated-linux-12345678',targetName:'forge-generated-recovery-12345678',
  programs:Object.fromEntries(LINUX_RECOVERY_PHASES.map(role=>[role,sha(role)])),commitments:{historySha256:H,rawStorageSha256:H,financialSha256:H,bodyCommitmentSha256:H},
  limits:{maximumAttempts:1,automaticRetries:0,phaseTimeoutMs:1000},controls:{authenticInput:false,restoration:false,productionAccess:false,hostedChanges:false,spending:false,financialActivation:false,deployment:false,certificationPass:false}};
 const calls=[],adapters=Object.fromEntries(LINUX_RECOVERY_PHASES.map(role=>[role,async({plan,previousReceiptSha256})=>{calls.push(role);return{schema:'forge.h444-linux-generated-step.v1',evidenceKind:'synthetic-fixture',role,operationId:plan.operationId,targetName:plan.targetName,previousReceiptSha256,programSha256:plan.programs[role],status:'COMPLETE',commitments:structuredClone(plan.commitments),controlEvidence:role==='six-control-native-verification'?Object.fromEntries(CONTROL_NAMES.map(k=>[k,sha(k)])):null};}]));
 adapters['durable-hold']=async({operationId,targetName})=>{calls.push('durable-hold');return{durable:true,operationId,targetName};};return{p,adapters,calls};
}
test('preparation retains every missing authentic group/44 fields and no invented recipient or authority',()=>{
 const r=missingAuthenticLinuxRequirements();assert.equal(r.sourceGroups.length,8);assert.equal(r.sourceGroups.reduce((n,g)=>n+Object.keys(g.fieldCommitments).length,0),44);
 assert.ok(r.sourceGroups.every(g=>g.status==='UNOBSERVED'&&Object.values(g.fieldCommitments).every(v=>v===null)));assert.equal(Object.keys(r.executorRoles).length,11);
 assert.equal(r.sourceDelivery.adopted,false);assert.equal(r.sourceDelivery.implementationSha256,null);assert.equal(r.sourceDelivery.recipientIdentity,null);assert.equal(r.actualPendingMigrationSet,null);assert.equal(r.authenticExecutionAuthorized,false);
});
test('executor provenance includes both imported policy dependencies outside the retained database closure',()=>{
 assert.equal(LINUX_RECOVERY_SOURCE_FILES.length,3);assert.equal(LINUX_RECOVERY_BINDING_FILES.length,5);assert.equal(new Set(LINUX_RECOVERY_BINDING_FILES).size,5);
 for(const path of ['scripts/lib/h444-er1-authentic-executor-package.mjs','scripts/lib/storage-recovery-protocol.mjs'])assert.ok(LINUX_RECOVERY_BINDING_FILES.includes(path));
});
test('complete generated adapter sequence preserves ordering, commitments and all six controls without a native/PASS claim',async()=>{
 const f=fixture(),r=await executeGeneratedLinuxRecovery(f.p,f.adapters);assert.deepEqual(f.calls,LINUX_RECOVERY_PHASES);assert.equal(r.status,'GENERATED_ADAPTER_SEQUENCE_CHECKED');
 assert.equal(r.events.length,11);assert.equal(r.targetCleanupReceiptChecked,true);assert.equal(r.modelReceiptsOnly,true);assert.equal(r.actualNativeExecutionEstablished,false);assert.equal(r.authenticRestoration,false);assert.equal(r.certified,false);
 assert.notEqual(r.events[0].receiptSha256,r.events[1].receiptSha256);
});
for(const role of LINUX_RECOVERY_PHASES)test('failure at '+role+' stops subsequent work with no retry and bounded cleanup',async()=>{
 const f=fixture();f.adapters[role]=async()=>{f.calls.push(role);throw Error('SOURCE_SECRET_MUST_NOT_LEAVE');};const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);
 assert.equal(r.status,'HOLD');assert.equal(f.calls.filter(x=>x===role).length,1);assert.equal(r.automaticRetries,0);assert.ok(!JSON.stringify(r).includes('SOURCE_SECRET'));
 const index=LINUX_RECOVERY_PHASES.indexOf(role),subsequent=f.calls.slice(f.calls.indexOf(role)+1);assert.deepEqual(subsequent,role==='restricted-source-readback'||role==='target-cleanup'?['durable-hold']:['durable-hold','target-cleanup']);
 assert.ok(!f.calls.includes(LINUX_RECOVERY_PHASES[index+1])||LINUX_RECOVERY_PHASES[index+1]==='target-cleanup');
});
for(const [name,change]of Object.entries({authentic:p=>p.evidenceKind='authentic',read:p=>p.controls.authenticInput=true,restore:p=>p.controls.restoration=true,hosted:p=>p.controls.hostedChanges=true,
 spend:p=>p.controls.spending=true,deploy:p=>p.controls.deployment=true,PASS:p=>p.controls.certificationPass=true,retry:p=>p.limits.automaticRetries=1,attempts:p=>p.limits.maximumAttempts=2,
 extraField:p=>p.sourcePath='private',target:p=>p.targetName='production',unknownRole:p=>p.programs.unreviewed=H}))test('generated entry rejects '+name+' before any adapter',async()=>{
 const f=fixture();change(f.p);assert.throws(()=>validateGeneratedLinuxRecoveryPlan(f.p));await assert.rejects(executeGeneratedLinuxRecovery(f.p,f.adapters));assert.deepEqual(f.calls,[]);
});
for(const[name,mutate]of Object.entries({unknownField:r=>r.raw='unapproved',wrongIdentity:r=>r.targetName='other',wrongOperation:r=>r.operationId='other',wrongRole:r=>r.role='other',changedProgram:r=>r.programSha256=H,
 changedHistory:r=>r.commitments.historySha256='c'.repeat(64),changedFinancial:r=>r.commitments.financialSha256='c'.repeat(64),wrongChain:r=>r.previousReceiptSha256=H,ambiguous:r=>r.status='AMBIGUOUS',authentic:r=>r.evidenceKind='authentic'}))test('receipt '+name+' is held before later SQL/Storage work',async()=>{
 const f=fixture(),role='transactional-metadata-import',original=f.adapters[role];f.adapters[role]=async a=>{const r=await original(a);mutate(r);return r;};const result=await executeGeneratedLinuxRecovery(f.p,f.adapters);
 assert.equal(result.status,'HOLD');assert.deepEqual(f.calls.slice(-2),['durable-hold','target-cleanup']);assert.ok(!f.calls.includes('shared-tail-continuation'));assert.ok(!f.calls.includes('storage-api-placement'));
});
test('missing one of the six control receipts prevents completion',async()=>{
 const f=fixture(),original=f.adapters['six-control-native-verification'];f.adapters['six-control-native-verification']=async a=>{const r=await original(a);delete r.controlEvidence.brandInspectionAuthority;return r;};
 const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);assert.equal(r.status,'HOLD');assert.equal(r.targetCleanupReceiptChecked,true);
});
test('caller mutations and adapter replacement cannot alter the bound running plan',async()=>{
 const f=fixture(),original=f.adapters['restricted-source-readback'];f.adapters['restricted-source-readback']=async a=>{f.p.controls.authenticInput=true;f.p.targetName='changed';f.adapters['storage-api-placement']=()=>{throw Error('replacement');};return original(a);};
 const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);assert.equal(r.status,'GENERATED_ADAPTER_SEQUENCE_CHECKED');
});
test('an unresolved target phase aborts, journals HOLD, cleans exact target and never resumes on late settlement',async()=>{
 const f=fixture();f.p.limits.phaseTimeoutMs=20;let aborted=false,settle;f.adapters['local-target-creation-isolation']=({signal})=>{f.calls.push('local-target-creation-isolation');signal.addEventListener('abort',()=>aborted=true);return new Promise(resolve=>settle=resolve);};
 const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);assert.equal(aborted,true);assert.equal(r.status,'HOLD');assert.equal(r.targetCleanupReceiptChecked,true);const prior=[...f.calls];settle({});await new Promise(r=>setTimeout(r,5));assert.deepEqual(f.calls,prior);assert.ok(!f.calls.includes('transactional-metadata-import'));
});
test('unsettled durable HOLD cannot block bounded cleanup or become verified',async()=>{
 const f=fixture();f.p.limits.phaseTimeoutMs=20;f.adapters['storage-api-placement']=async()=>{throw Error('ambiguous');};f.adapters['durable-hold']=()=>new Promise(()=>{});
 const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);assert.equal(r.status,'HOLD');assert.equal(r.targetCleanupReceiptChecked,true);assert.ok(r.events.some(e=>e.role==='durable-hold'&&e.status==='UNVERIFIED'));
});
test('cleanup failure is not retried or reported absent',async()=>{
 const f=fixture();f.adapters['target-cleanup']=async()=>{f.calls.push('target-cleanup');throw Error('identity uncertain');};const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);
 assert.equal(r.status,'HOLD');assert.equal(f.calls.filter(x=>x==='target-cleanup').length,1);assert.equal(r.targetCleanupReceiptChecked,false);
});
test('empty and non-Error thrown values cannot produce false sequence success',async()=>{
 for(const thrown of[new Error(''),null,false,undefined]){const f=fixture();f.adapters['transactional-metadata-import']=async()=>{throw thrown;};const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);assert.equal(r.status,'HOLD');assert.equal(r.failureClass,'GENERATED_PHASE_REJECTED');assert.equal(r.actualTargetDestructionEstablished,false);}
});
test('timeout and a cleanup model receipt do not establish adapter closure or safe target destruction',async()=>{
 const f=fixture();f.p.limits.phaseTimeoutMs=10;f.adapters['storage-api-placement']=()=>new Promise(()=>{});const r=await executeGeneratedLinuxRecovery(f.p,f.adapters);
 assert.equal(r.status,'HOLD');assert.equal(r.unsettledAdapterObserved,true);assert.equal(r.targetCleanupReceiptChecked,true);assert.equal(r.actualAdapterClosureEstablished,false);assert.equal(r.actualTargetDestructionEstablished,false);
});
test('retained evidence cannot be qualified by a supplied success flag or wrong raw source commitment',()=>{
 const context={rawSha256:RETAINED_NATIVE17_SHA256,currentCandidate:C,currentSources:[],plan:{},reference:{}};
 for(const proof of [{schema:'wrong',status:'GENERATED_VERIFIED'},{schema:'forge.production-generated-database-proof.v1',status:'FAILED'},
  {schema:'forge.production-generated-database-proof.v1',status:'GENERATED_VERIFIED',evidenceKind:'AUTHENTIC'}])assert.throws(()=>qualifyRetainedLinuxDatabaseProof(proof,context));
 assert.throws(()=>qualifyRetainedLinuxDatabaseProof({}, {...context,rawSha256:H}));
});
