// Pure metadata-only generated caller. No file writes, actual directory/slot,
// live operation/window mint, process, helper, Job, accepted source or crypto.
import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {buildObserverRehearsalPreparation,buildObserverRehearsalCandidates,bindObserverRehearsalCandidate,finalizeObserverRehearsalPacket,observerRehearsalJsonBytes,OBSERVER_REHEARSAL_MODES} from './fixtures/h444-er1-inspection-observer-rehearsal.mjs';
import {INSPECTION_PARENT_PROGRAMS} from './run-h444-er1-inspection-dispatch.mjs';
import {INSPECTION_OBSERVER_PROGRAMS} from './run-h444-er1-inspection-observer.mjs';
import {PUBLISHER_PROGRAM_PATHS,validatePublisherConfig} from './lib/h444-er1-review-publisher.mjs';
import {inspectionPacketCoreSha256} from './lib/h444-er1-inspection-handoff.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex'),h=n=>String(n).repeat(64),start=Date.parse('2026-12-16T12:00:00.000Z'),now=new Date(start+1000),iso=x=>new Date(x).toISOString();
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function fixture(mode='inspector-after-write'){
 const workerNames=['scripts/lib/h444-er1-confidential-worker.mjs','scripts/lib/h444-er1-confidential-supervisor.ps1','scripts/lib/h444-er1-confidential-synthetic-worker.mjs'].sort((a,b)=>a.localeCompare(b));
 const names=[...new Set([...workerNames,...INSPECTION_PARENT_PROGRAMS,...INSPECTION_OBSERVER_PROGRAMS,...PUBLISHER_PROGRAM_PATHS])].sort((a,b)=>a.localeCompare(b)),sourcePrograms=names.map(path=>({path,sha256:sha('SYNTHETIC PUBLIC PROGRAM:'+path)}));
 const byName=new Map(sourcePrograms.map(p=>[p.path,p])),programs=workerNames.map(p=>byName.get(p));
 const args={runId:'11111111-2222-4333-8444-555555555555',operationId:'22222222-2222-4333-8444-555555555555',window:{notBefore:iso(start),dispatchBefore:iso(start+1500000),expiresAt:iso(start+1800000)},repositoryCandidate:'a'.repeat(40),context:{accountContextSha256:h(1),hostContextSha256:h(2)},
  graph:{programs,programClosureSha256:sha(canonical(programs)),graph:{schema:'SYNTHETIC_PUBLIC_GRAPH_ONLY'}},sourcePrograms,publisherPrograms:PUBLISHER_PROGRAM_PATHS.map(p=>byName.get(p)),observerPrograms:INSPECTION_OBSERVER_PROGRAMS.map(p=>byName.get(p)),syntheticMode:mode,now};
 const prep=buildObserverRehearsalPreparation(args),p=prep.preparation.value,slot={schema:'forge.h444-er1-inventory-slot.v1',operationId:p.operationId,outputDirectorySha256:sha(p.outputDirectory),pendingName:'partial-'+p.operationId+'.h444enc',finalName:'h444-er1-inspection-'+p.operationId+'.h444enc',deviceId:'123',inodeId:'9007199254740993'};
 const slotRecord={schema:'forge.h444-er1-parent-inventory-slot-preparation.v1',operationId:p.operationId,recordedAt:iso(start+1),slot,ownerApprovalSha256:p.ownerApprovalSha256,operatorProgramSha256:p.operatorProgramSha256,programClosureSha256:p.programClosureSha256,moduleGraphProofSha256:p.moduleGraphProofSha256,window:p.window,workerResumed:false,acceptedInputRead:false,certified:false};
 const candidate=buildObserverRehearsalCandidates(prep,{publicationSlotRecord:slotRecord,publicationSlotRecordSha256:sha(observerRehearsalJsonBytes(slotRecord)),now});
 const config=candidate.records['observer-config.json'].value,armed={schema:'forge.h444-er1-inspection-observer-armed.v1',profile:'synthetic-handoff-v1',operationId:p.operationId,observerPid:345,observerBirthAt:iso(start+1),observedAt:iso(start+2),configSha256:candidate.observerConfigSha256,observerProgramClosureSha256:config.observerProgramClosureSha256,slotRecordSha256:config.slotRecordSha256,sourcePinsVerified:true,acceptedSourceOpened:false,inventoryContentRead:false,certified:false};
 const packet=bindObserverRehearsalCandidate(candidate,{coreIndependentReviewSha256:h(8),observerArmed:armed,now});
 const gate={schema:'forge.h444-er1-inspection-prechecked-review.v1',reviewKind:'STATIC_PRECHECK',reviewer:'independent-native-reviewer',reviewAgent:'/mock-independent-reviewer',reviewedAt:iso(start+500),packetCoreSha256:inspectionPacketCoreSha256(packet),operatorProgramSha256:p.operatorProgramSha256,programClosureSha256:p.programClosureSha256,moduleGraphProofSha256:p.moduleGraphProofSha256,ownerApprovalSha256:p.ownerApprovalSha256,slotRecordSha256:packet.slotRecordSha256,profile:p.profile,operationId:p.operationId,outputDirectorySha256:sha(p.outputDirectory),publicationPolicy:'normal',publisherScenario:'normal',publisherProgramClosureSha256:packet.handoffPublisher.programClosureSha256,maximumAttempts:1,automaticRetries:0,verdict:'APPROVED_PRECHECKED_HANDOFF',authenticInputRead:false,certified:false};
 return{args,prep,slotRecord,candidate,armed,packet,gate};
}
test('both fixed timely modes construct exact canonical caller metadata without live authority',()=>{
 for(const mode of OBSERVER_REHEARSAL_MODES){const f=fixture(mode),result=finalizeObserverRehearsalPacket(f.packet,{precheckedReview:f.gate,now});assert.equal(result.operatorPacket.value.syntheticMode,mode);assert.equal(result.operatorPacket.value.publicationPolicy,'normal');
 assert.equal(f.candidate.records['observer-config.json'].value.authority.kind,'SYNTHETIC_OWNER_FIXTURE_ONLY');assert.equal(Object.hasOwn(f.prep.owner.value,'approvedPackageSha256'),false);assert.equal(result.driverIssuedApproval,false);assert.equal(result.acceptedSourceReadAuthorized,false);assert.equal(result.candidateOnly,true);
 const g={...f.gate,reviewAgent:'/root/final_stage_review'};const r=finalizeObserverRehearsalPacket(f.packet,{precheckedReview:g,now});validatePublisherConfig(r.publisherConfig.value,r.operatorPacket.value,g,{now});
 assert.equal(sha(observerRehearsalJsonBytes(r.operatorPacket.value)),r.operatorPacket.sha256);}
});
test('slot commitment, output identity and fixed mode must match before candidate construction',()=>{
 const f=fixture();for(const change of[s=>s.operationId='33333333-2222-4333-8444-555555555555',s=>s.workerResumed=true,s=>s.slot.pendingName='../foreign.h444enc',s=>s.ownerApprovalSha256=h(0)]){
  const s=structuredClone(f.slotRecord);change(s);assert.throws(()=>buildObserverRehearsalCandidates(f.prep,{publicationSlotRecord:s,publicationSlotRecordSha256:sha(observerRehearsalJsonBytes(s)),now}));}
 assert.throws(()=>buildObserverRehearsalPreparation({...f.args,syntheticMode:'inspector-before-encryption'}));assert.throws(()=>buildObserverRehearsalPreparation({...f.args,repositoryCandidate:'UNISSUED'}));
});
test('actual observer identity can only bind its exact previously reviewed configuration and slot',()=>{
 const f=fixture();for(const change of[a=>a.configSha256=h(0),a=>a.slotRecordSha256=h(0),a=>a.sourcePinsVerified=false,a=>a.acceptedSourceOpened=true,a=>a.operationId='33333333-2222-4333-8444-555555555555']){
 const a=structuredClone(f.armed);change(a);assert.throws(()=>bindObserverRehearsalCandidate(f.candidate,{coreIndependentReviewSha256:h(8),observerArmed:a,now}));}
 assert.equal(f.packet.precheckedReviewSha256,null);assert.equal(f.packet.handoffObserver.pid,345);assert.equal(f.packet.expected.independentReviewSha256,h(8));
});
test('builder cannot manufacture an independent gate or authorize fault policy or retries',()=>{
 const f=fixture();assert.throws(()=>finalizeObserverRehearsalPacket(f.packet,{precheckedReview:{},now}));for(const change of[g=>g.reviewAgent='/root',g=>g.publisherScenario='synthetic-invalid-review',g=>g.maximumAttempts=2,g=>g.packetCoreSha256=h(0)]){
 const g=structuredClone(f.gate);change(g);assert.throws(()=>finalizeObserverRehearsalPacket(f.packet,{precheckedReview:g,now}));}
 const p=structuredClone(f.packet);p.request.automaticRetries=1;assert.throws(()=>finalizeObserverRehearsalPacket(p,{precheckedReview:f.gate,now}));
});
