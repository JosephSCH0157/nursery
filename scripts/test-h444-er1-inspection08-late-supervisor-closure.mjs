import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeLate08SuccessorGeneratedFixture} from './lib/h444-er1-inspection08-late-generated-fixture.mjs';
import {validateLate08SupervisorClosureBundle as validate,validateLate08PriorSupervisorProof as prior} from './lib/h444-er1-inspection08-late-supervisor-closure.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),h=c=>c.repeat(64),id='11111111-1111-4111-8111-111111111111';
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function fixture(){
 const expected={auditOperationId:id,ownerAuthorizationSha256:h('a'),metadataNotAfter:'2026-12-20T04:00:00Z',recordingNotAfter:'2026-12-20T05:00:00Z',custodyNotAfter:'2026-12-21T02:23:21.0365844Z',collector:null,publications:[]};
 const make=(phase,n,status)=>{const at=minute=>`2026-12-20T03:${String(n*10+minute).padStart(2,'0')}:00Z`,r={schema:'forge.h444-er1.metadata-job.v1',profile:'inspection08-metadata',phase,operationId:id,issuedAt:at(0),window:{notBefore:at(0),workStopsAt:`2026-12-20T03:${String(n*10+4).padStart(2,'0')}:50Z`,cleanupNotAfter:at(5),custodyNotAfter:expected.custodyNotAfter},sourceRoot:'D:\\nursery\\nursery',auditorPath:'scripts/audit-h444-er1-inspection08-late-metadata.mjs',executionPackageSha256:h(n?'d':'c'),queryVerifier:makeLate08SuccessorGeneratedFixture().records.execution.queryVerifier,ownerAuthorizationSha256:expected.ownerAuthorizationSha256,limits:{jobMemoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3,jobFlags:8712,hostReserveBytes:2147483648,admissionBytes:3221225472,maximumStdoutBytes:65536,maximumStderrBytes:4096,terminationMilliseconds:10000},automaticRetries:0,authenticInputRead:false,certified:false};
 const requestBytes=Buffer.from(canonical(r)),recordSha256=h(n?'f':'e'),c={schema:'forge.h444-er1.metadata-supervisor-close.v1',requestCanonicalJson:requestBytes.toString('utf8'),startedAt:at(0),finishedAt:at(2),pid:100+n,actualClose:true,code:0,signal:null,killRequested:false,stderrBytes:0,receiptShapeRejected:false,sourceAccessAuthorized:false,certified:false,receipt:{schema:r.schema,status:'COMPLETED',reason:'NATURAL_CLOSE',phase:'GATED',operationId:id,requestSha256:sha(requestBytes),supervisorPid:100+n,nodePid:200+n,workerCreated:true,jobAssigned:true,workerResumed:true,nodeExitObserved:true,nodeExitCode:0,activeProcessesAtClose:0,terminationVerified:true,terminationObservedAt:at(1),jobKillRequested:false,jobFlags:8712,jobMemoryBytes:1073741824,activeProcessLimit:4,logicalProcessors:8,cpuRate:3750,outputComplete:true,finishedAt:at(2),authenticInputRead:false,automaticRetries:0,certified:false,affinityVerified:true,administrativeReceiptLate:false,terminationWithinAuthority:true,childSummary:{schema:'forge.h444-er1.metadata-child-summary.v1',status,phase,auditOperationId:id,recordSha256,authenticInputRead:false,certified:false}}},parentCloseBytes=Buffer.from(JSON.stringify(c)+'\n');
 return{raw:{requestBytes,parentCloseBytes},anchor:{requestSha256:sha(requestBytes),closeSha256:sha(parentCloseBytes),recordSha256,executionPackageSha256:r.executionPackageSha256,queryVerifierSha256:sha(Buffer.from(canonical(r.queryVerifier)))}};};
 const a=make('collect',0,'COLLECTED'),b=make('record',1,'PUBLISHED');expected.collector=a.anchor;expected.publications=[b.anchor];return{collector:a.raw,publications:[b.raw],expected};
}
const at='2026-12-20T06:00:00Z';
function change(b,where,fn){const raw=where==='collector'?b.collector:b.publications[0],anchor=where==='collector'?b.expected.collector:b.expected.publications[0],c=JSON.parse(raw.parentCloseBytes);fn(c);raw.parentCloseBytes=Buffer.from(JSON.stringify(c)+'\n');anchor.closeSha256=sha(raw.parentCloseBytes);}
function requestChange(b,fn){const r=JSON.parse(b.collector.requestBytes);fn(r);b.collector.requestBytes=Buffer.from(canonical(r));b.expected.collector.requestSha256=sha(b.collector.requestBytes);change(b,'collector',c=>{c.receipt.requestSha256=b.expected.collector.requestSha256;c.requestCanonicalJson=b.collector.requestBytes.toString('utf8');});}
test('separate actual collector and publisher closures permit only administrative progress',()=>{const v=validate(fixture(),{at});assert.equal(v.allLaunchedJobsZeroVerified,true);assert.equal(v.sourceAuthorityRenewed,false);assert.equal(v.nextReservationAuthorized,false);assert.equal(v.certified,false);});
for(const [label,fn]of[
 ['unanchored raw receipt',b=>b.collector.parentCloseBytes[0]=32],
 ['unknown parent close',b=>change(b,'collector',c=>c.actualClose=false)],
 ['missing saved exact request',b=>change(b,'collector',c=>delete c.requestCanonicalJson)],
 ['mismatched saved exact request',b=>change(b,'collector',c=>c.requestCanonicalJson='{}')],
 ['unknown Job zero',b=>change(b,'collector',c=>c.receipt.terminationVerified=false)],
 ['active child',b=>change(b,'publisher',c=>c.receipt.activeProcessesAtClose=1)],
 ['mismatched operation',b=>change(b,'collector',c=>c.receipt.operationId='22222222-2222-4222-8222-222222222222')],
 ['invented future close',b=>change(b,'collector',c=>c.finishedAt='2026-12-21T06:00:00Z')],
 ['wrong child record',b=>change(b,'publisher',c=>c.receipt.childSummary.recordSha256=h('0'))],
 ['unfinished publication',b=>change(b,'publisher',c=>c.receipt.childSummary.status='HOLD')],
 ['generated substitute',b=>requestChange(b,r=>r.profile='generated-metadata-fixture')],
 ['oversized window',b=>requestChange(b,r=>r.window.notBefore='2026-12-20T02:00:00Z')],
 ['future-issued request',b=>requestChange(b,r=>r.issuedAt='2026-12-20T03:03:00Z')],
 ['incorrect limits',b=>requestChange(b,r=>r.limits.activeProcesses=5)],
 ['unanchored query binary',b=>requestChange(b,r=>r.queryVerifier.binary.sha256='b'.repeat(64))],
 ['missing query binding',b=>requestChange(b,r=>delete r.queryVerifier)],
 ['wrong executor',b=>requestChange(b,r=>r.auditorPath='arbitrary.mjs')],
 ['success without worker resume',b=>change(b,'publisher',c=>c.receipt.workerResumed=false)],
 ['late actual termination',b=>change(b,'collector',c=>{c.receipt.terminationObservedAt='2026-12-20T03:06:00Z';c.receipt.finishedAt='2026-12-20T03:07:00Z';c.finishedAt='2026-12-20T03:07:00Z';c.receipt.administrativeReceiptLate=true;})],
 ['publisher before collector close',b=>change(b,'publisher',c=>c.startedAt='2026-12-20T03:01:00Z')],
])test('reject '+label,()=>{const b=fixture();fn(b);assert.throws(()=>validate(b,{at}));});
test('late administrative receipt preserves timely actual Job termination',()=>{const b=fixture();change(b,'collector',c=>{c.receipt.finishedAt='2026-12-20T03:06:00Z';c.finishedAt='2026-12-20T03:06:00Z';c.receipt.administrativeReceiptLate=true;});assert.equal(validate(b,{at}).collector.jobZeroVerified,true);});
test('failed publisher may be followed by one manually resumed publisher after actual closure',()=>{const b=fixture(),failed=structuredClone(b.publications[0]);failed.requestBytes=Buffer.from(failed.requestBytes);failed.parentCloseBytes=Buffer.from(failed.parentCloseBytes);b.publications.unshift(failed);b.expected.publications.unshift({...b.expected.publications[0]});change(b,'publisher',c=>{c.code=1;c.receipt.status='HOLD';c.receipt.reason='METADATA_BINDING_OR_PROTOCOL_REJECTED';c.receipt.nodeExitCode=1;c.receipt.childSummary.status='HOLD';});const last=b.publications[1],r=JSON.parse(last.requestBytes);r.issuedAt='2026-12-20T03:20:00Z';r.window.notBefore=r.issuedAt;r.window.workStopsAt='2026-12-20T03:24:50Z';r.window.cleanupNotAfter='2026-12-20T03:25:00Z';last.requestBytes=Buffer.from(canonical(r));b.expected.publications[1].requestSha256=sha(last.requestBytes);const c=JSON.parse(last.parentCloseBytes);c.requestCanonicalJson=last.requestBytes.toString('utf8');c.startedAt=r.issuedAt;c.finishedAt='2026-12-20T03:22:00Z';c.receipt.finishedAt=c.finishedAt;c.receipt.terminationObservedAt='2026-12-20T03:21:00Z';c.receipt.requestSha256=sha(last.requestBytes);last.parentCloseBytes=Buffer.from(JSON.stringify(c)+'\n');b.expected.publications[1].closeSha256=sha(last.parentCloseBytes);assert.equal(validate(b,{at}).publications.length,2);});
test('byte-replayed actor cannot be a resumed publication',()=>{const b=fixture();b.publications.push(b.publications[0]);b.expected.publications.push(b.expected.publications[0]);assert.throws(()=>validate(b,{at}));});

// A real pre-input failure has no worker or Job accounting. Keep its raw
// request/close anchors separate from the later, manually resumed publisher.
function resumedNoJobFixture(){
 const b=fixture(),last={requestBytes:Buffer.from(b.publications[0].requestBytes),parentCloseBytes:Buffer.from(b.publications[0].parentCloseBytes)};
 b.publications.push(last);b.expected.publications.push({...b.expected.publications[0]});
 change(b,'publisher',c=>{c.code=1;Object.assign(c.receipt,{status:'HOLD',reason:'METADATA_BINDING_OR_PROTOCOL_REJECTED',phase:'INPUT',operationId:null,requestSha256:null,affinityVerified:false,nodePid:null,workerCreated:false,jobAssigned:false,workerResumed:false,nodeExitObserved:false,nodeExitCode:null,activeProcessesAtClose:null,terminationVerified:false,terminationObservedAt:null,jobKillRequested:false,jobFlags:null,jobMemoryBytes:null,activeProcessLimit:null,logicalProcessors:null,cpuRate:null,outputComplete:false,terminationWithinAuthority:false,childSummary:null});});
 b.expected.publications[0].recordSha256=null;
 const request=JSON.parse(last.requestBytes);request.issuedAt='2026-12-20T03:20:00Z';request.window.notBefore=request.issuedAt;request.window.workStopsAt='2026-12-20T03:24:50Z';request.window.cleanupNotAfter='2026-12-20T03:25:00Z';last.requestBytes=Buffer.from(canonical(request));b.expected.publications[1].requestSha256=sha(last.requestBytes);
 const close=JSON.parse(last.parentCloseBytes);close.requestCanonicalJson=last.requestBytes.toString('utf8');close.startedAt=request.issuedAt;close.finishedAt='2026-12-20T03:22:00Z';close.receipt.finishedAt=close.finishedAt;close.receipt.terminationObservedAt='2026-12-20T03:21:00Z';close.receipt.requestSha256=sha(last.requestBytes);last.parentCloseBytes=Buffer.from(JSON.stringify(close)+'\n');b.expected.publications[1].closeSha256=sha(last.parentCloseBytes);return b;
}
test('actual input rejection with no worker accounting can precede a manually resumed publisher',()=>{const result=validate(resumedNoJobFixture(),{at});assert.equal(result.publications[0].noJob,true);assert.equal(result.publications[0].jobZeroVerified,false);assert.equal(result.publications[1].jobZeroVerified,true);});
for(const [label,mutate]of[
 ['active process',p=>p.activeProcessesAtClose=1],
 ['claimed node exit',p=>p.nodeExitObserved=true],
 ['claimed node exit code',p=>p.nodeExitCode=0],
 ['claimed Job flags',p=>p.jobFlags=8712],
 ['claimed Job memory',p=>p.jobMemoryBytes=1073741824],
 ['claimed process limit',p=>p.activeProcessLimit=4],
 ['claimed CPU accounting',p=>p.cpuRate=3750],
 ['claimed logical processors',p=>p.logicalProcessors=8],
 ['known wrong operation',p=>p.operationId='22222222-2222-4222-8222-222222222222'],
 ['known wrong request',p=>p.requestSha256=h('0')],
])test('input NoJob rejects '+label,()=>{const b=resumedNoJobFixture();change(b,'publisher',c=>mutate(c.receipt));assert.throws(()=>validate(b,{at}));});

function priorOptions(b,phase,requiredStatus){const e=b.expected;return{phase,requiredStatus,auditOperationId:e.auditOperationId,ownerAuthorizationSha256:e.ownerAuthorizationSha256,metadataNotAfter:e.metadataNotAfter,recordingNotAfter:e.recordingNotAfter,custodyNotAfter:e.custodyNotAfter,at};}
test('prior proof verifies a completed collector without claiming a future publisher is closed',()=>{const b=fixture(),r=prior(b.collector,b.expected.collector,priorOptions(b,'collect','COLLECTED'));assert.equal(r.status,'COLLECTED');assert.equal(r.actualParentClose,true);assert.equal(r.jobZeroVerified,true);assert.equal(Object.hasOwn(r,'allActualParentClosesVerified'),false);assert.equal(Object.hasOwn(r,'nextReservationAuthorized'),false);});
test('prior proof accepts a genuinely closed input-HOLD publisher before manual resumption',()=>{const b=resumedNoJobFixture(),r=prior(b.publications[0],b.expected.publications[0],priorOptions(b,'record','HOLD'));assert.equal(r.status,'HOLD');assert.equal(r.noJob,true);assert.equal(r.jobZeroVerified,false);assert.equal(r.actualParentClose,true);});
test('prior proof cannot relabel completed publication as resumable or loosen the required phase',()=>{const b=fixture();assert.throws(()=>prior(b.publications[0],b.expected.publications[0],priorOptions(b,'record','HOLD')));assert.throws(()=>prior(b.collector,b.expected.collector,priorOptions(b,'collect','HOLD')));});
test('prior proof retains unknown Job-zero and exact external raw-anchor rejection',()=>{const b=fixture();change(b,'collector',c=>c.receipt.terminationVerified=false);assert.throws(()=>prior(b.collector,b.expected.collector,priorOptions(b,'collect','COLLECTED')));const good=fixture();good.expected.collector.closeSha256=h('0');assert.throws(()=>prior(good.collector,good.expected.collector,priorOptions(good,'collect','COLLECTED')));});
