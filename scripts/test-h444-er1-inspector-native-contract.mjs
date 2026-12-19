// Pure policy tests only. Importing the opt-in driver never launches it.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {INSPECTOR_NATIVE_MODES,validateSyntheticInspectorCase,validateSyntheticInspectorStall,selectSyntheticInventoryDisposition} from './test-h444-er1-inspector-native.mjs';
import {CONFIDENTIAL_CANDIDATE} from './lib/h444-er1-confidential-supervisor.mjs';
const operationId='a1111111-1111-4111-8111-111111111111';
function fixture(mode){
 const stages={schema:'forge.h444-er1-inspection-stage-receipts.v1',authentication:'COMPLETED',inventory:'COMPLETED',publication:'REJECTED',cleanup:'VERIFIED'};
 if(mode==='inspector-large')stages.publication='COMPLETED';
 if(mode==='inspector-authentication-rejected')Object.assign(stages,{authentication:'REJECTED',inventory:'NOT_STARTED',publication:'NOT_STARTED'});
 if(['inspector-inventory-rejected','inspector-secret-rejected'].includes(mode))Object.assign(stages,{inventory:'REJECTED',publication:'NOT_STARTED'});
 const result={schema:'forge.h444-er1-accepted-dependency-inspection.v1',status:mode==='inspector-large'?'INSPECTED_WITH_EXPLICIT_HOLDS':'HOLD',restored:false,certified:false,automaticRetries:0,stageReceipts:stages};
 if(mode==='inspector-large')Object.assign(result,{evidenceKind:'synthetic-offline',encryptedInventorySha256:'f'.repeat(64),legacyProjectionDiagnostic:'RANGE_ERROR_REPRODUCED'});
 if(mode==='inspector-inventory-rejected')result.inventoryRejectionCode='EXPANDED_EXTRACTION_ARTIFACT_RECEIPT_HASH';
 if(mode==='inspector-secret-rejected')Object.assign(result,{reason:'INSPECTION_OR_SAFEGUARD_REJECTED',inventoryRejectionCode:'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED',secretScreenDiagnostic:{schema:'forge.h444-er1-secret-screen-diagnostic.v1',rule:'SENSITIVE_FIELD_VALUE',member:'ROLE_ACL_OBJECT',valueKind:'OBJECT'}});
 const binding={candidate:CONFIDENTIAL_CANDIDATE,operationId,programClosureSha256:'a'.repeat(64),moduleGraphProofSha256:'b'.repeat(64)};
 const receipt={schema:'forge.h444-er1-confidential-job.v1',...binding,workerCreated:true,jobAssigned:true,gateOpened:true,jobFlags:0x2208,jobMemoryLimit:1073741824,jobProcessLimit:4,logicalProcessors:12,cpuRate:2500,workerExitObserved:true,activeProcessesAtClose:0,terminationVerified:true,restored:false,certified:false,automaticRetries:0,status:'COMPLETED_WITH_HOLDS',reason:'NATURAL_CLOSE',workerExitCode:0,jobKillRequested:false,deadlineReached:false,stdoutOverflowObserved:false,stderrBytesObserved:0,publicResultRejected:false,drainCheckCount:10,maximumDrainActiveProcessesObserved:1,result};
 Object.assign(receipt,{stageReceiptCount:mode==='inspector-authentication-rejected'?2:['inspector-inventory-rejected','inspector-secret-rejected'].includes(mode)?4:6,stageReceiptFinal:true,stageReceipts:stages});
 const proof={schema:'forge.h444-er1-synthetic-inspector-proof.v1',operationId,mode,syntheticOnly:true,acceptedSourceOpened:false,actualSourceGraphVerified:true,actualProgramClosureSha256:binding.programClosureSha256,moduleGraphProofSha256:binding.moduleGraphProofSha256,restored:false,certified:false,partialInventoryCount:0,result:structuredClone(result),faultWitness:{mode,reached:true},ownedFinalPresent:mode==='inspector-large',readbackVerified:mode==='inspector-large',coverageVerified:mode==='inspector-large',suppliedCommitmentCoverage:mode==='inspector-large'?{groups:8,fields:44,verified:true}:null,manifestBytes:49882640,decodedInventoryBytes:51000000,metrics:{encodedBytes:1000000}};
 return {receipt,binding,proof};
}
test('each fixed native case requires its own exact outcome and actual fault witness',()=>{
 assert.equal(INSPECTOR_NATIVE_MODES.length,14);assert.equal(new Set(INSPECTOR_NATIVE_MODES).size,14);
 for(const mode of INSPECTOR_NATIVE_MODES.filter(m=>!m.startsWith('inspector-stall-'))){const f=fixture(mode);assert.doesNotThrow(()=>validateSyntheticInspectorCase(f.receipt,f.binding,mode,f.proof));
  for(const mutate of [p=>p.faultWitness.reached=false,p=>p.faultWitness.mode='inspector-other',p=>p.faultWitness.extra='data',p=>p.mode='inspector-other',p=>p.partialInventoryCount=1,p=>p.acceptedSourceOpened=true,p=>p.actualSourceGraphVerified=false,p=>p.actualProgramClosureSha256='c'.repeat(64),p=>p.moduleGraphProofSha256='c'.repeat(64),p=>p.operationId='b1111111-1111-4111-8111-111111111111']){const p=structuredClone(f.proof);mutate(p);assert.throws(()=>validateSyntheticInspectorCase(f.receipt,f.binding,mode,p));}
 }
});
test('generic early HOLD cannot substitute for an intended inventory/publication boundary',()=>{
 for(const mode of INSPECTOR_NATIVE_MODES.filter(m=>m!=='inspector-large'&&!m.startsWith('inspector-stall-'))){
  const f=fixture(mode);for(const mutate of [p=>p.result.stageReceipts.cleanup='UNVERIFIED',p=>p.ownedFinalPresent=true,p=>p.result.encryptedPublication='MAY_HAVE_OCCURRED',p=>p.result.stageReceipts.authentication='STARTED']){
   const p=structuredClone(f.proof);mutate(p);const r=structuredClone(f.receipt);r.result=structuredClone(p.result);assert.throws(()=>validateSyntheticInspectorCase(r,f.binding,mode,p));
  }
 }
});
test('large proof requires actual readback, coverage, source size and unchanged fixed caps',()=>{
 const f=fixture('inspector-large');for(const mutate of [p=>p.manifestBytes=49882639,p=>p.readbackVerified=false,p=>p.coverageVerified=false,p=>p.metrics.encodedBytes=32*1024*1024+1,p=>p.decodedInventoryBytes=132*1024*1024+1,p=>p.ownedFinalPresent=false]){
  const p=structuredClone(f.proof);mutate(p);assert.throws(()=>validateSyntheticInspectorCase(f.receipt,f.binding,'inspector-large',p));
 }
});
test('large proof requires exactly eight groups and all 44 supplied synthetic commitments verified',()=>{
 const f=fixture('inspector-large');
 for(const value of [undefined,null,{},[],{groups:7,fields:44,verified:true},{groups:8,fields:43,verified:true},{groups:8,fields:44,verified:false},
  {groups:'8',fields:44,verified:true},{groups:8,fields:'44',verified:true},{groups:8,fields:44,verified:'true'},{groups:8,fields:44,verified:true,authenticSourceVerified:true}]){
  assert.throws(()=>validateSyntheticInspectorCase(f.receipt,f.binding,'inspector-large',{...f.proof,suppliedCommitmentCoverage:value}));
 }
 assert.doesNotThrow(()=>validateSyntheticInspectorCase(f.receipt,f.binding,'inspector-large',f.proof));
});

test('actual positive and rejected inventory cases require their exact transported diagnostics',()=>{
 for(const[mode,field,wrong]of [['inspector-large','legacyProjectionDiagnostic','NO_RANGE_ERROR_OBSERVED'],
  ['inspector-inventory-rejected','inventoryRejectionCode','BASE_INVENTORY_UNKNOWN']]){
  const f=fixture(mode);
  for(const value of [undefined,wrong]){
   const p=structuredClone(f.proof),r=structuredClone(f.receipt);
   if(value===undefined){delete p.result[field];delete r.result[field];}
   else{p.result[field]=value;r.result[field]=value;}
   assert.throws(()=>validateSyntheticInspectorCase(r,f.binding,mode,p));
  }
  assert.doesNotThrow(()=>validateSyntheticInspectorCase(f.receipt,f.binding,mode,f.proof));
 }
});

test('new secret mode cannot reuse artifact rejection or omit or forge its closed transported diagnostic',()=>{
 const f=fixture('inspector-secret-rejected');
 for(const mutate of [v=>delete v.reason,v=>v.reason='CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED',v=>delete v.secretScreenDiagnostic,v=>v.inventoryRejectionCode='EXPANDED_EXTRACTION_ARTIFACT_RECEIPT_HASH',v=>v.secretScreenDiagnostic.rule='BEARER_TOKEN',v=>v.secretScreenDiagnostic.member='PROJECTION_ROW',v=>v.secretScreenDiagnostic.valueKind='STRING',v=>v.secretScreenDiagnostic.extra='PRIVATE',v=>v.stageReceipts.publication='REJECTED']){
  const p=structuredClone(f.proof),r=structuredClone(f.receipt);mutate(p.result);r.result=structuredClone(p.result);r.stageReceipts=r.result.stageReceipts;
  assert.throws(()=>validateSyntheticInspectorCase(r,f.binding,'inspector-secret-rejected',p));
 }
 assert.doesNotThrow(()=>validateSyntheticInspectorCase(f.receipt,f.binding,'inspector-secret-rejected',f.proof));
});
test('natural process and Job closure are required independently of a plausible proof file',()=>{
 const f=fixture('inspector-after-link');for(const mutate of [r=>r.status='HOLD',r=>r.workerExitCode=1,r=>r.terminationVerified=false,r=>r.activeProcessesAtClose=1,r=>r.jobKillRequested=true,r=>r.deadlineReached=true,r=>r.stderrBytesObserved=1,r=>r.maximumDrainActiveProcessesObserved=2,r=>r.drainCheckCount=17,r=>r.stageReceiptCount=5,r=>r.stageReceiptFinal=false,r=>r.jobMemoryLimit=2147483648,r=>r.jobProcessLimit=5]){
  const r=structuredClone(f.receipt);mutate(r);assert.throws(()=>validateSyntheticInspectorCase(r,f.binding,'inspector-after-link',f.proof));
 }
});
test('runner records failed observations before policy and keeps explicit native ACL creation',()=>{
 const s=readFileSync('scripts/test-h444-er1-inspector-native.mjs','utf8');
 assert.ok(s.indexOf("stage='CASE_OBSERVATION'")<s.indexOf('closed(observed);assert.equal(shapeRejected,false)'));
 assert.ok(s.indexOf("'-directory.json'")<s.indexOf("assert.equal(creationVerified,true,'protected_directory_failed')"));
 assert.match(s,/CreateDirectoryW\(\$target,\[ref\]\$sa\)/);assert.match(s,/\$sa\.lpSecurityDescriptor=\$p/);assert.match(s,/SetAccessRuleProtection\(\$true,\$false\)/);
 assert.match(s,/cutoff=start\+\(stalled\?30000:120000\)/);assert.match(s,/cutoff\+300000/);assert.match(s,/env\.PATH=resolve\(process\.env\.SystemRoot,'System32'\)/);assert.doesNotMatch(s,/process\.env\.PSModulePath|taskkill|docker|netlify/);
 assert.match(s,/earliestExpiry=new Date\(Math\.min\(Date\.parse\(earliestExpiry\?\?window\.expiresAt\),Date\.parse\(window\.expiresAt\)\)\)/);
});
test('hard-stop proof requires actual intended IO witness, Job deadline kill and identity-owned parent disposal',()=>{
 for(const mode of ['inspector-stall-after-write','inspector-stall-after-link']){
  const f=fixture('inspector-after-write'),slot={schema:'forge.h444-er1-inventory-slot.v1',operationId,outputDirectorySha256:'d'.repeat(64),pendingName:'partial-'+operationId+'.h444enc',finalName:'h444-er1-inspection-'+operationId+'.h444enc',deviceId:'1',inodeId:'9007199254740993'};
  f.binding.payload={publicationSlot:slot};f.binding.window={notBefore:'2026-12-15T00:00:00.000Z',dispatchBefore:'2026-12-15T00:00:30.000Z',expiresAt:'2026-12-15T00:05:30.000Z'};
  delete f.receipt.result;Object.assign(f.receipt,{status:'HOLD',workerExitCode:1,jobKillRequested:true,deadlineReached:true,stageReceiptCount:5,stageReceiptFinal:false,stageReceipts:{schema:'forge.h444-er1-inspection-stage-receipts.v1',authentication:'COMPLETED',inventory:'COMPLETED',publication:'STARTED',cleanup:'UNVERIFIED'}});
  const witness={schema:'forge.h444-er1-synthetic-inspector-stall.v1',operationId,mode,checkpoint:mode==='inspector-stall-after-write'?'AFTER_WRITE':'AFTER_LINK',syntheticOnly:true,acceptedSourceOpened:false,actualSourceGraphVerified:true,actualProgramClosureSha256:f.binding.programClosureSha256,moduleGraphProofSha256:f.binding.moduleGraphProofSha256,publicationSlot:slot,observedAt:'2026-12-15T00:00:10.000Z'};
  const cleanup={status:'KNOWN_PATHS_ABSENT',pendingPathAbsent:true,finalPathAbsent:true,preservedNames:[],removedNames:mode==='inspector-stall-after-write'?[slot.pendingName]:[slot.pendingName,slot.finalName]};
  assert.doesNotThrow(()=>validateSyntheticInspectorStall(f.receipt,f.binding,mode,witness,cleanup));
  for(const mutate of [r=>r.jobKillRequested=false,r=>r.deadlineReached=false,r=>r.activeProcessesAtClose=1,r=>r.workerExitCode=0,r=>r.stageReceiptFinal=true,r=>r.stageReceipts.publication='REJECTED']){const r=structuredClone(f.receipt);mutate(r);assert.throws(()=>validateSyntheticInspectorStall(r,f.binding,mode,witness,cleanup));}
  for(const mutate of [w=>w.checkpoint='BEFORE_WRITE',w=>w.publicationSlot.inodeId='9007199254740992',w=>w.observedAt=f.binding.window.dispatchBefore]){const w=structuredClone(witness);mutate(w);assert.throws(()=>validateSyntheticInspectorStall(f.receipt,f.binding,mode,w,cleanup));}
  for(const mutate of [c=>c.status='HOLD_UNVERIFIED',c=>c.removedNames=[],c=>c.preservedNames=['foreign'],c=>c.finalPathAbsent=false]){const c=structuredClone(cleanup);mutate(c);assert.throws(()=>validateSyntheticInspectorStall(f.receipt,f.binding,mode,witness,c));}
 }
});
test('fresh per-case independent slot review precedes worker dispatch and cleanup uses original window',()=>{
 const s=readFileSync('scripts/test-h444-er1-inspector-native.mjs','utf8');
 assert.ok(s.indexOf('allocateInventorySlot(outputDirectory')<s.indexOf("stage='CASE_INDEPENDENT_SLOT_REVIEW'"));
 assert.ok(s.indexOf("stage='CASE_INDEPENDENT_SLOT_REVIEW'")<s.indexOf("stage='CASE_JOB'"));
 assert.match(s,/slotReview\.verdict,'APPROVED_SYNTHETIC_SLOT'/);assert.match(s,/slotReview\.requestSha256,compiled\.sha256/);assert.match(s,/publicationDisposition:'ABANDONED',window/);
 assert.match(s,/review\.reviewAgent,'\/root\/final_stage_review'/);assert.match(s,/slotReview\.reviewAgent,'\/root\/native_checkpoint_runner'/);
 assert.match(s,/review\.operatorPrograms\.length===1/);assert.match(s,/review\.operatorPrograms\[0\]\.path,OPERATOR_PROGRAM/);assert.match(s,/assertOperator\(\);for\(const p of programs\)/);
 assert.ok(s.indexOf("stage='CASE_OBSERVATION'")<s.indexOf('cleanupInventorySlot(outputDirectory'));
 assert.match(s,/activeProcessesAtClose:receipt\?\.activeProcessesAtClose/);assert.match(s,/actualSupervisorClose:observed\.actualClose/);
});
test('synthetic native path uses the real fixed graph API and transports its exact serialized bytes binding',()=>{
 const s=readFileSync('scripts/test-h444-er1-inspector-native.mjs','utf8');
 assert.match(s,/await prepareSyntheticConfidentialProgramGraph\(/);assert.doesNotMatch(s,/collectConfidentialJavaScriptEdges|prepareConfidentialProgramGraph/);
 assert.match(s,/graph\.evidenceKind,'synthetic-offline-source-graph'/);assert.match(s,/JSON\.stringify\(graph,null,2\)\+'\\n'/);
 assert.match(s,/moduleGraphProof:graph,moduleGraphProofSha256:graphProof\.sha256/);
});
test('inventory retention requires actual natural close and a fully validated success, never a mode-only label',()=>{
 const f=fixture('inspector-large'),outer={actualClose:true,code:0,killRequested:false,overflow:false,stderrBytes:0};
 assert.equal(selectSyntheticInventoryDisposition(f.receipt,f.binding,'inspector-large',f.proof,outer),'RETAINED_SYNTHETIC_INVENTORY');
 for(const mutate of [r=>{r.gateOpened=false;delete r.result;},r=>{r.gateOpened=false;r.workerCreated=false;r.jobAssigned=false;delete r.result;}]){const r=structuredClone(f.receipt);mutate(r);assert.equal(selectSyntheticInventoryDisposition(r,f.binding,'inspector-large',null,outer),'HELD_PRE_GATE_SLOT_RECONCILIATION_REQUIRED');}
 for(const r of [null,{},[],{gateOpened:false},{...f.receipt,gateOpened:'false'},{...f.receipt,gateOpened:false},{...f.receipt,operationId:'invalid'},{...f.receipt,workerCreated:undefined}])assert.equal(selectSyntheticInventoryDisposition(r,f.binding,'inspector-large',null,outer),'HELD_WORKER_STATE_UNKNOWN');
 for(const mutate of [r=>r.status='HOLD',r=>r.workerExitCode=1,r=>r.terminationVerified=false,r=>r.activeProcessesAtClose=1]){const r=structuredClone(f.receipt);mutate(r);assert.equal(selectSyntheticInventoryDisposition(r,f.binding,'inspector-large',f.proof,outer),'ABANDONED');}
 for(const value of [null,{...f.proof,actualSourceGraphVerified:false},{...f.proof,readbackVerified:false}])assert.equal(selectSyntheticInventoryDisposition(f.receipt,f.binding,'inspector-large',value,outer),'ABANDONED');
 for(const mutate of [o=>o.actualClose=false,o=>o.code=1,o=>o.killRequested=true,o=>o.overflow=true,o=>o.stderrBytes=1]){const o={...outer};mutate(o);assert.equal(selectSyntheticInventoryDisposition(f.receipt,f.binding,'inspector-large',f.proof,o),'ABANDONED');}
 const driver=readFileSync('scripts/test-h444-er1-inspector-native.mjs','utf8');assert.match(driver,/disposition=sameEmpty\?'HELD_PRE_GATE_EMPTY_SLOT_PRESERVED':'HELD_PRE_GATE_SLOT_UNVERIFIED'/);assert.match(driver,/s\.size===0n&&s\.nlink===1n&&finalAbsent/);
});
test('old nine-mode proof uses the same full graph without changing original case windows',()=>{
 const s=readFileSync('scripts/test-h444-er1-confidential-supervisor-native.mjs','utf8');
 assert.match(s,/await collectSyntheticInspectorPrograms\(root\)/);assert.match(s,/cutoff=Date\.now\(\)\+12000/);assert.match(s,/cutoff\+300000/);
 assert.match(s,/\['success','public-helper','nested-active','nested-orphan','stdout-overflow','stderr-fault','forged-result','forged-array-result','silent-stall'\]/);
 assert.match(s,/offline-supervisor-native-proof-/);assert.match(s,/const runId=process\.argv\[runIndex\+1\]/);
});
