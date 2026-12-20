// Offline contracts only: no main(), accepted files, output directories, Jobs,
// Windows helpers, DPAPI, decryption, Docker or resources are invoked.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {INSPECTION_OPERATOR_ROOT as ROOT,INSPECTION_OPERATOR_OUTPUT as OUT,
 INSPECTION_OPERATOR_SCHEMA,INSPECTION_SLOT_PREPARATION_SCHEMA,INSPECTION_OWNER_SCHEMA,INSPECTION_SYNTHETIC_SOURCE,INSPECTION_SYNTHETIC_REQUEST_SCHEMA,inspectionProfileOutput,INSPECTION_PARENT_PROGRAMS,parseInspectionDispatchArgs,
 validateInspectionOperatorPacket,validateInspectionOwnerApproval,
 sanitizeInspectionMetadataHelperResult,completeInspectionOperatorObservation} from './run-h444-er1-inspection-dispatch.mjs';

const h=n=>String(n).repeat(64),sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const op='a1111111-b222-c333-d444-e55555555555',now=new Date('2026-12-16T12:00:10.000Z');
const window={notBefore:'2026-12-16T12:00:00.000Z',dispatchBefore:'2026-12-16T12:25:00.000Z',expiresAt:'2026-12-16T12:30:00.000Z'};
const cipher='9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea';
const acquisition='60ecc84992da862918b5fad6aae0f9e6e59112956648a45b3909c8932a46aed4';
const parent='1a1f68f0d07a6148244b4ce5259bd6555e9bf6de5ef1563fdd9641c07ac0d11f';
const source=resolve(ROOT,'.git/forge-private-evidence/h444-acquisition/managed-owner-supervised-7b72ae06-attempt-02/evidence.h444enc');
const node=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe');
const nodeHash='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0';
const parentPaths=['h444-er1-standing-inspection-authority.mjs','h444-er1-inventory-rejection.mjs','h444-er1-inspection-handoff.mjs','h444-er1-confidential-supervisor.mjs','h444-er1-inventory-slot.mjs',
 'h444-er1-inventory-slot-policy.mjs','h444-er1-native-evidence-publication.mjs',
 'h444-er1-host-headroom.mjs','h444-er1-execution-admission.mjs','h444-er1-administrative-closure.mjs','h444-er1-inspection08-late-contract.mjs','h444-er1-inspection08-late-reform.mjs','h444-er1-inspection08-late-supervisor-closure.mjs','h444-er1-metadata-verifier.mjs','h444-er1-inspection-stage-receipts.mjs','h444-er1-confidential-host-observation.ps1','storage-h444-windows.ps1'];
function fixture(phase='dispatch'){
 const programs=['h444-er1-confidential-worker.mjs','h444-er1-confidential-supervisor.ps1',
  'h444-er1-confidential-inspection-worker.mjs'].map(p=>({path:'scripts/lib/'+p,sha256:h(1)})).sort((a,b)=>a.path.localeCompare(b.path));
 const programClosureSha256=sha(canonical([...programs].sort((a,b)=>a.path.localeCompare(b.path))));
 const publicationSlot={schema:'forge.h444-er1-inventory-slot.v1',operationId:op,outputDirectorySha256:sha(OUT),
  pendingName:'partial-'+op+'.h444enc',finalName:'h444-er1-inspection-'+op+'.h444enc',deviceId:'2048',inodeId:'18446744073709551600'};
 const request={schema:'forge.h444-er1-accepted-dependency-inspection.v1',operationId:op,candidate:'2205f33d080581bea019728b64e63358b2a769f3',
  evidenceKind:'accepted-read-only',inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',
  maximumAttempts:1,automaticRetries:0,operator:'synthetic-metadata-operator',reviewer:'synthetic-independent-reviewer',
  window:{...window},source:{project:'wtvdjndyxegudufrompx',snapshotId:'00000008-000097FC-1',ciphertextSha256:cipher,acquisitionReviewSha256:acquisition},
  programs,publicationSlot};
 const publisherPrograms=[{path:'scripts/lib/h444-er1-inspection-handoff.mjs',sha256:h(1)}];
 const packet={profile:'accepted-inspection04-v1',schema:phase==='dispatch'?INSPECTION_OPERATOR_SCHEMA:INSPECTION_SLOT_PREPARATION_SCHEMA,operationId:op,
  repositoryCandidate:'a'.repeat(40),operatorProgramSha256:h(2),ownerApprovalSha256:h(3),sourceRoot:ROOT,outputDirectory:OUT,
  sourceCipherPath:source,sourceCiphertextSha256:cipher,window:{...window},
  operatorPrograms:[...parentPaths.map(p=>({path:'scripts/lib/'+p,sha256:h(1)})),...programs],
  programClosureSha256,moduleGraphProofSha256:h(4),context:{accountContextSha256:h(5),hostContextSha256:h(6)},
  limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3}};
 if(phase==='dispatch')Object.assign(packet,{request,expected:{owner:'Synthetic Owner',ownerApprovalReference:'synthetic-unissued-owner-reference',
  packageSha256:sha(canonical(request)),custodySha256:h(7),riskRenewalSha256:h(8),parentCustodySha256:parent,independentReviewSha256:h(1),
  programClosureSha256,moduleGraphProofSha256:h(4),pathControlMode:'verified-exclusions',syncExclusionProofSha256:h(9),backupExclusionProofSha256:h(1),
  operator:request.operator,reviewer:request.reviewer,...packet.context},
  recordPaths:{parentCustody:join(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/custody-renewal.json'),
  custody:join(OUT,'custody.json'),riskRenewal:join(OUT,'risk-renewal.json'),independentReview:join(OUT,'core-independent-review.json'),moduleGraphProof:join(OUT,'module-graph-proof.json')},
  executables:{node:{absolutePath:node,sha256:nodeHash},...Object.fromEntries(Object.entries({bootstrap:'h444-er1-confidential-worker.mjs',supervisor:'h444-er1-confidential-supervisor.ps1',processor:'h444-er1-confidential-inspection-worker.mjs'}).map(([k,name])=>
   [k,{path:'scripts/lib/'+name,absolutePath:resolve(ROOT,'scripts/lib/'+name),sha256:h(1)}]))},
  slotRecordSha256:h(7),requestFileSha256:h(8),precheckedReviewSha256:h(4),handoffObserver:{pid:99,birthAt:'2026-12-16T11:59:58.000Z'},handoffPublisher:{programs:publisherPrograms,programClosureSha256:sha(canonical(publisherPrograms))},publicationPolicy:'normal'});
 return packet;
}
const opts=phase=>({phase,profile:'accepted-inspection04-v1',ownerApprovalSha256:h(3),operatorProgramSha256:h(2),now});
const check=(p,phase='dispatch')=>validateInspectionOperatorPacket(p,opts(phase));
function owner(p){return{schema:INSPECTION_OWNER_SCHEMA,profile:p.profile,scope:'read-only-dependency-inspection',
 operationId:op,operatorProgramSha256:h(2),programClosureSha256:p.programClosureSha256,moduleGraphProofSha256:h(4),
 outputDirectorySha256:sha(OUT),sourceCiphertextSha256:cipher,inventoryProfile:'full-source-v2',
 inventoryRepresentation:'lossless-deflate-v1',maximumAttempts:1,automaticRetries:0,abandonedSlotDisposalApproved:true,
 window:{...window},recordedAt:'2026-12-16T11:59:59.000Z',owner:'Synthetic Owner',ownerApprovalReference:'synthetic-unissued-owner-reference',
 ...p.context,restorationAuthorized:false,productionAccessAuthorized:false,hostedChangesAuthorized:false,
 externalSpendingAuthorized:false,financialActivationAuthorized:false,deploymentAuthorized:false,certificationPassAuthorized:false};}
function mutate(p,fn){fn(p);if(p.request)p.expected.packageSha256=sha(canonical(p.request));return p;}

test('pure preparation and dispatch metadata validation never calls execution',()=>{
 const p=fixture(),copy=check(p);assert.deepEqual(copy,p);assert.notEqual(copy,p);copy.window.notBefore='changed';assert.notEqual(p.window.notBefore,'changed');
 assert.equal(check(fixture('prepare-slot'),'prepare-slot').schema,INSPECTION_SLOT_PREPARATION_SCHEMA);
});

test('the verifier dependency must be explicitly pinned before parent admission',()=>{
 const p=fixture();p.operatorPrograms=p.operatorPrograms.filter(r=>r.path!=='scripts/lib/h444-er1-metadata-verifier.mjs');
 assert.throws(()=>check(p),/required_parent_program_pin/);
});
test('CLI requires one phase, exact04 packet and explicit two reviewed digests',()=>{
 const args=['--dispatch','--profile','accepted-inspection04-v1','--packet',join(OUT,'operator-packet.json'),'--packet-sha256',h(1),'--owner-approval-sha256',h(2)];
 assert.equal(parseInspectionDispatchArgs(args).phase,'dispatch');
 for(const bad of [args.slice(1),[...args,'--prepare-slot'],[...args,'--packet',join(OUT,'other.json')],
  args.map(v=>v===join(OUT,'operator-packet.json')?join(ROOT,'operator-packet.json'):v),args.map(v=>v===h(1)?'bad':v)])
  assert.throws(()=>parseInspectionDispatchArgs(bad));
 assert.equal(parseInspectionDispatchArgs(['--prepare-slot','--profile','accepted-inspection04-v1','--packet',join(OUT,'slot-preparation-packet.json'),'--packet-sha256',h(1),'--owner-approval-sha256',h(2)]).phase,'prepare-slot');
});
test('fixed04/source/op/owner/program/context bindings cannot be replaced',()=>{
 for(const fn of [p=>p.outputDirectory=join(ROOT,'other'),p=>p.sourceCipherPath=join(OUT,'forbidden.h444enc'),
  p=>p.sourceCiphertextSha256=h(1),p=>p.operationId='bad',p=>p.ownerApprovalSha256=h(1),p=>p.operatorProgramSha256=h(1),
  p=>p.expected.parentCustodySha256=h(1),p=>p.expected.accountContextSha256=h(1),p=>p.sourceRoot=join(ROOT,'subdir')])
  assert.throws(()=>check(mutate(fixture(),fn)));
});
test('full source profile, lossless representation and one/no-retry authority are required',()=>{
 for(const fn of [p=>p.request.inventoryProfile='core-v1',p=>delete p.request.inventoryRepresentation,
  p=>p.request.inventoryRepresentation='raw-json-v2',p=>p.request.evidenceKind='synthetic-offline',
  p=>p.request.maximumAttempts=2,p=>p.request.automaticRetries=1,p=>p.request.operator=p.request.reviewer,
  p=>p.request.source.snapshotId='other',p=>p.request.source.acquisitionReviewSha256=h(1)])
  assert.throws(()=>check(mutate(fixture(),fn)));
});
test('original30/25/5 window and precise parent retention cannot be extended',()=>{
 for(const fn of [p=>p.window.dispatchBefore='2026-12-16T12:26:00.000Z',p=>p.window.expiresAt='2026-12-16T12:31:00.000Z',
  p=>p.window.dispatchBefore='2026-12-16T12:00:00.000Z',p=>p.window.notBefore='2026-02-30T12:00:00Z'])
  assert.throws(()=>check(mutate(fixture(),fn)));
 assert.throws(()=>validateInspectionOperatorPacket(fixture(),{...opts('dispatch'),now:new Date(window.dispatchBefore)}));
 const p=fixture('prepare-slot');p.window={notBefore:'2026-12-21T02:00:00.0365844Z',dispatchBefore:'2026-12-21T02:18:00.0365844Z',expiresAt:'2026-12-21T02:23:21.0365845Z'};
 assert.throws(()=>validateInspectionOperatorPacket(p,{...opts('prepare-slot'),now:'2026-12-21T02:01:00Z'}),/parent_custody_deadline/);
});
test('resource limits, closed program pins and executable paths remain exact',()=>{
 for(const fn of [p=>p.limits.activeProcesses=5,p=>p.limits.memoryBytes*=2,p=>p.limits.maximumLogicalCpus=4,
  p=>p.operatorPrograms.pop(),p=>p.operatorPrograms[0].path='../outside.mjs',
  p=>p.operatorPrograms.push(p.operatorPrograms[0]),p=>p.request.programs[0].sha256=h(4),
  p=>p.executables.node.absolutePath=join(OUT,'node.exe'),p=>p.executables.processor.absolutePath=join(OUT,'processor.mjs'),
  p=>p.programClosureSha256=h(1)])
  assert.throws(()=>check(mutate(fixture(),fn)));
});
test('metadata records and path-control evidence remain fixed and explicit',()=>{
 for(const fn of [p=>p.recordPaths.custody=join(OUT,'other.json'),p=>p.recordPaths.parentCustody=join(OUT,'custody.json'),
  p=>delete p.slotRecordSha256,p=>p.expected.pathControlMode='unknown',p=>delete p.expected.backupExclusionProofSha256])
  assert.throws(()=>check(mutate(fixture(),fn)));
 const p=fixture();p.expected.pathControlMode='owner-amended-unknown-exposures';p.expected.pathControlAmendmentSha256=h(4);assert.doesNotThrow(()=>check(p));
});
test('data-only boundary rejects accessors/symbols before getter invocation',()=>{
 let invoked=0;const p=fixture();Object.defineProperty(p,'outputDirectory',{enumerable:true,get(){invoked++;return OUT;}});
 assert.throws(()=>check(p));assert.equal(invoked,0);
 const q=fixture();q[Symbol('ignored')]=true;assert.throws(()=>check(q));
 const a=fixture();Object.defineProperty(a,'hidden',{value:1});assert.throws(()=>check(a));
});
test('parent direct and transitive local imports must all be pinned before first import',()=>{
 const p=fixture();p.operatorPrograms=p.operatorPrograms.filter(x=>!x.path.endsWith('/h444-er1-inspection-stage-receipts.mjs'));
 assert.throws(()=>check(p),/required_parent_program_pin/);
 for(const path of INSPECTION_PARENT_PROGRAMS.filter(x=>x.endsWith('.mjs'))){
  const source=readFileSync(resolve(ROOT,path),'utf8');
  for(const match of source.matchAll(/(?:from\s*|import\s*)['"]([.][^'"]+)['"]/g)){
   const dependency=resolve(ROOT,path,'..',match[1]);
   assert.ok(INSPECTION_PARENT_PROGRAMS.some(x=>resolve(ROOT,x)===dependency),'unlisted actual parent dependency '+path);
  }
 }
});
test('owner scope explicitly includes narrow new-slot abandonment and excludes every release authority',()=>{
 const p=fixture();assert.equal(validateInspectionOwnerApproval(owner(p),p,{now}),true);
 for(const k of ['abandonedSlotDisposalApproved','restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized',
  'externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized']){
  const o=owner(p);o[k]=!o[k];assert.throws(()=>validateInspectionOwnerApproval(o,p,{now}));
 }
 const o=owner(p);o.recordedAt='2026-12-16T12:00:01.000Z';assert.throws(()=>validateInspectionOwnerApproval(o,p,{now}));
 const q=owner(p);q.outputDirectorySha256=h(1);assert.throws(()=>validateInspectionOwnerApproval(q,p,{now}));
});
function renewedOwnerFixture(){
 const p=fixture(),renewalSha256=h(7),text='GENERATED_RENEWAL_APPROVAL_FIXTURE',at=new Date('2026-12-19T16:00:10.000Z');
 p.profile='accepted-inspection-standing-v1';p.outputDirectory=resolve(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/accepted-inspection-06');
 p.window={notBefore:'2026-12-19T16:00:00.000Z',dispatchBefore:'2026-12-19T16:25:00.000Z',expiresAt:'2026-12-19T16:30:00.000Z'};
 p.standingAuthority={orderSha256:'33b9dfa4b31ea27aa25dd19259ed45c5e7bf2fbdba0f6a42cff93248154a25ca',sessionSha256:h(1),attemptOrdinal:2,reservationSha256:h(2),revisionOrdinal:2,revisionSha256:h(3),renewalSha256};
 p.expected.ownerApprovalReference='generated-renewal-reference';
 const effective={renewalSha256,ownerT0:'2026-12-19T15:19:40Z',workDeadline:'2026-12-20T03:19:40Z',cleanupDeadline:'2026-12-20T04:19:40Z',rawOwnerApprovalText:text,approvalTextSha256:sha(text),ownerApprovalReference:p.expected.ownerApprovalReference};
 const o={...owner(p),window:{...p.window},outputDirectorySha256:sha(p.outputDirectory),standingAuthority:structuredClone(p.standingAuthority),standingOwnerT0:effective.ownerT0,standingOrderSha256:p.standingAuthority.orderSha256,approvedPackageSha256:h(8),ownerApprovalObservedAt:effective.ownerT0,rawOwnerApprovalText:text,ownerApprovalReference:effective.ownerApprovalReference,recordedAt:'2026-12-19T16:00:02.000Z'};
 const options={now:at,standingReservation:{operationId:op,window:{...p.window},reservedAt:p.window.notBefore},standingSession:{rawOwnerOrderText:'OLD_UNCHANGED_SESSION',ownerApprovalReference:'old-reference'},standingRevision:{packageSha256:h(8)},standingEffective:effective};
 return{p,o,options};
}
test('renewed owner approval requires explicit matching effective authority and fresh owner evidence',()=>{
 const {p,o,options}=renewedOwnerFixture();assert.equal(validateInspectionOwnerApproval(o,p,options),true);
 for(const change of [v=>v.standingOwnerT0='2026-12-16T00:26:58Z',v=>v.ownerApprovalObservedAt='2026-12-16T00:26:58Z',v=>v.rawOwnerApprovalText+='CHANGED',v=>v.ownerApprovalReference='old-reference',v=>v.standingAuthority.renewalSha256=h(9)]){const value=structuredClone(o);change(value);assert.throws(()=>validateInspectionOwnerApproval(value,p,options));}
 assert.throws(()=>validateInspectionOwnerApproval(o,p,{...options,standingEffective:null}));
 assert.throws(()=>validateInspectionOwnerApproval(o,p,{...options,standingEffective:{...options.standingEffective,renewalSha256:h(9)}}));
 assert.throws(()=>validateInspectionOwnerApproval(o,p,{...options,now:new Date(options.standingEffective.workDeadline)}));
});
test('fresh effective clocks cannot ambiently renew a packet without its renewal binding',()=>{
 const {p,o,options}=renewedOwnerFixture();delete p.standingAuthority.renewalSha256;delete o.standingAuthority.renewalSha256;
 assert.throws(()=>validateInspectionOwnerApproval(o,p,options),/old_packet_cannot_receive_ambient_renewal/);
 assert.throws(()=>validateInspectionOwnerApproval(o,p,{...options,standingEffective:null}));
});
test('standing packet admission accepts only the bounded explicit seventh renewal reference',()=>{
 const p=fixture('prepare-slot'),fresh=renewedOwnerFixture();p.profile=fresh.p.profile;p.outputDirectory=fresh.p.outputDirectory;p.window=fresh.p.window;p.standingAuthority=fresh.p.standingAuthority;
 const checkPacket=value=>validateInspectionOperatorPacket(value,{phase:'prepare-slot',profile:value.profile,attemptOrdinal:value.standingAuthority.attemptOrdinal,ownerApprovalSha256:value.ownerApprovalSha256,operatorProgramSha256:value.operatorProgramSha256,now:fresh.options.now});
 assert.doesNotThrow(()=>checkPacket(p));
 for(const change of [a=>a.renewalSha256='invalid',a=>a.attemptOrdinal=1,a=>a.revisionOrdinal=1,a=>a.attemptOrdinal=7,a=>a.unapprovedField=true]){const v=structuredClone(p);change(v.standingAuthority);assert.throws(()=>checkPacket(v));}
});
test('fixed metadata helper sanitizer rejects raw or unbound result shapes',()=>{
 const identity={schema:'forge.h444-er1-windows-context.v1',verified:true,accountContextSha256:h(1),hostContextSha256:h(2)};
 assert.deepEqual(sanitizeInspectionMetadataHelperResult('identity',Buffer.from(JSON.stringify(identity))),identity);
 const acl={schema:'forge.h444-er1-file-acl-observation.v1',verified:true,fileCount:1,accountContextSha256:h(1),metadataSha256:h(2)};
 assert.deepEqual(sanitizeInspectionMetadataHelperResult('verifyFiles',Buffer.from(JSON.stringify(acl))),acl);
 for(const value of [{...identity,raw:'forbidden'},{...identity,verified:false},{...identity,hostContextSha256:'raw'},acl])
  assert.throws(()=>sanitizeInspectionMetadataHelperResult('identity',Buffer.from(JSON.stringify(value))));
 assert.throws(()=>sanitizeInspectionMetadataHelperResult('identity',Buffer.from([0xff])));
 assert.throws(()=>sanitizeInspectionMetadataHelperResult('verifyFiles',Buffer.from(JSON.stringify({...acl,fileCount:81}))));
});

const success={receipt:{result:{status:'INSPECTED_WITH_EXPLICIT_HOLDS'}}};
test('synthetic mock outcome is durable before validation and acknowledged retention',async()=>{
 const calls=[];const result=await completeInspectionOperatorObservation(success,{
  persist:async v=>{calls.push('persist');assert.equal(v,success);return{sha256:h(1)};},
  validate:async()=>{calls.push('validate');return true;},retain:async()=>calls.push('retain'),
  abandon:async()=>{throw Error('must not dispose acknowledged inventory');}});
 assert.deepEqual(calls,['persist','validate','retain']);assert.equal(result.status,'INSPECTED_WITH_EXPLICIT_HOLDS');
});
test('synthetic mock HOLD or failed policy persists first and disposes only through guarded adapter',async()=>{
 for(const validation of [async()=>false,async()=>{throw Error('strict expected check');}]){
  const calls=[];const r=await completeInspectionOperatorObservation({receipt:{result:{status:'HOLD'}}},{persist:async()=>{calls.push('persist');return 1;},
   validate:async()=>{calls.push('validate');return validation();},retain:async()=>assert.fail('retain forbidden'),
   abandon:async()=>{calls.push('guarded-abandon');return'HOLD_UNVERIFIED';}});
  assert.deepEqual(calls,['persist','validate','guarded-abandon']);assert.equal(r.status,'HOLD');assert.equal(r.disposition,'HOLD_UNVERIFIED');
 }
});
test('synthetic acknowledged success with failed transport policy is never abandoned',async()=>{
 let abandoned=0,retained=0;const r=await completeInspectionOperatorObservation(success,{persist:async()=>1,validate:async()=>false,
  retain:async()=>retained++,abandon:async()=>abandoned++});
 assert.equal(r.status,'HOLD');assert.equal(r.disposition,'ACKNOWLEDGED_FINAL_RETAINED_UNVERIFIED');
 assert.equal(abandoned,0);assert.equal(retained,0);
});
test('synthetic mock acknowledged final uncertainty remains retained and never enters abandonment',async()=>{
 let abandoned=0;const r=await completeInspectionOperatorObservation(success,{persist:async()=>1,validate:async()=>true,
  retain:async()=>{throw Error('metadata readback failed');},abandon:async()=>{abandoned++;}});
 assert.equal(r.status,'HOLD');assert.equal(r.disposition,'ACKNOWLEDGED_FINAL_RETAINED_UNVERIFIED');assert.equal(abandoned,0);
});
test('synthetic mock durable-publication failure prevents policy, retention and cleanup',async()=>{
 let later=0;await assert.rejects(()=>completeInspectionOperatorObservation(success,{persist:async()=>{throw Error('durability unknown');},
 validate:async()=>later++,retain:async()=>later++,abandon:async()=>later++}));assert.equal(later,0);
});
test('synthetic mock unknown child outcome cannot become success and cleanup uncertainty remains HOLD',async()=>{
 let retained=0;const r=await completeInspectionOperatorObservation({receipt:null},{persist:async()=>1,validate:async()=>false,
 retain:async()=>retained++,abandon:async()=>{throw Error('actual Job zero unavailable');}});
 assert.equal(r.status,'HOLD');assert.equal(r.disposition,'HOLD_UNVERIFIED');assert.equal(retained,0);
});
test('source contract uses existing strict receipt policy, captured slot and one create-only dispatch intent',()=>{
 const source=readFileSync(new URL('./run-h444-er1-inspection-dispatch.mjs',import.meta.url),'utf8');
 assert.match(source,/sanitizeConfidentialSupervisorReceipt\(JSON\.parse/);
 assert.match(source,/validateConfidentialJobReceipt\(value\.receipt,binding\)/);
 assert.match(source,/operator-dispatch-intent\.json/);
 assert.match(source,/maximumJobLaunches:1/);
 assert.match(source,/cleanupInventorySlot\(packet\.outputDirectory,slot/);
 assert.match(source,/publicationDisposition:'ABANDONED'/);
 assert.match(source,/activeProcessesAtClose:value\.receipt\?\.activeProcessesAtClose/);
 assert.match(source,/observationSha256:observationSha/);
 assert.match(source,/before\.dev\.toString\(\)===slot\.deviceId/);
 assert.match(source,/before\.ino\.toString\(\)===slot\.inodeId/);
 assert.match(source,/'-Action','Verify'/);
 assert.doesNotMatch(source,/'-Action','(?:Protect|Unprotect|Restrict)'/);
 assert.doesNotMatch(source,/fs\.(?:readFileSync|lstatSync|statSync)\((?:packet\.)?sourceCipherPath/);
 assert.doesNotMatch(source,/decrypt(?:ExportBundle|MetadataEvidence)|dpapiKey\(/);
});

test('inspection03 reuse and cross-profile path/credential confusion are rejected',()=>{
 const old03=resolve(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/accepted-inspection-03/operator-packet.json');
 assert.throws(()=>parseInspectionDispatchArgs(['--dispatch','--profile','accepted-inspection04-v1','--packet',old03,'--packet-sha256',h(1),'--owner-approval-sha256',h(2)]));
 const synthetic=fixture();synthetic.profile='synthetic-handoff-v1';synthetic.outputDirectory=inspectionProfileOutput(synthetic.profile,op);
 delete synthetic.sourceCipherPath;delete synthetic.sourceCiphertextSha256;synthetic.syntheticSource=structuredClone(INSPECTION_SYNTHETIC_SOURCE);
 synthetic.syntheticMode='inspector-large';synthetic.request.schema=INSPECTION_SYNTHETIC_REQUEST_SCHEMA;synthetic.request.evidenceKind='synthetic-offline';
 synthetic.request.source=structuredClone(INSPECTION_SYNTHETIC_SOURCE);
 synthetic.request.publicationSlot.outputDirectorySha256=sha(synthetic.outputDirectory);
 synthetic.expected.packageSha256=sha(canonical(synthetic.request));
 const oldProcessor=synthetic.request.programs.find(x=>x.path.endsWith('/h444-er1-confidential-inspection-worker.mjs'));
 oldProcessor.path='scripts/lib/h444-er1-confidential-synthetic-worker.mjs';
 synthetic.request.programs.sort((a,b)=>a.path.localeCompare(b.path));
 synthetic.operatorPrograms=synthetic.operatorPrograms.filter(x=>!x.path.endsWith('/h444-er1-confidential-inspection-worker.mjs')&&!x.path.endsWith('/h444-er1-confidential-synthetic-worker.mjs'));
 synthetic.operatorPrograms.push({...oldProcessor});synthetic.programClosureSha256=sha(canonical(synthetic.request.programs));
 synthetic.expected.programClosureSha256=synthetic.programClosureSha256;
 synthetic.executables.processor={path:oldProcessor.path,absolutePath:resolve(ROOT,oldProcessor.path),sha256:oldProcessor.sha256};
 for(const[k,name]of Object.entries({parentCustody:'parent-custody.json',custody:'custody.json',riskRenewal:'risk-renewal.json',independentReview:'core-independent-review.json',moduleGraphProof:'module-graph-proof.json'}))
  synthetic.recordPaths[k]=join(synthetic.outputDirectory,name);
 synthetic.expected.packageSha256=sha(canonical(synthetic.request));
 const options={...opts('dispatch'),profile:'synthetic-handoff-v1',syntheticOperationId:op};
 assert.doesNotThrow(()=>validateInspectionOperatorPacket(synthetic,options));
 const o=owner(synthetic);o.scope='synthetic-offline-handoff';delete o.sourceCiphertextSha256;
 o.syntheticSourceDescriptorSha256=sha(canonical(INSPECTION_SYNTHETIC_SOURCE));o.outputDirectorySha256=sha(synthetic.outputDirectory);
 assert.doesNotThrow(()=>validateInspectionOwnerApproval(o,synthetic,{now}));
 for(const modify of [p=>p.sourceCipherPath=source,p=>p.syntheticSource.project='wtvdjndyxegudufrompx',
  p=>p.syntheticMode='silent-stall',p=>p.recordPaths.parentCustody=join(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/custody-renewal.json'),
  p=>p.outputDirectory=OUT,p=>p.publicationPolicy='synthetic-invalid-hold']){
  const p=structuredClone(synthetic);modify(p);assert.throws(()=>validateInspectionOperatorPacket(p,options));
 }
 assert.throws(()=>validateInspectionOperatorPacket(synthetic,opts('dispatch')));
 assert.throws(()=>inspectionProfileOutput('synthetic-handoff-v1','../escape'));
});
test('prechecked core digest field, observer and publisher source pins are mandatory for dispatch',()=>{
 for(const change of [p=>delete p.precheckedReviewSha256,p=>delete p.handoffObserver,p=>delete p.handoffPublisher,
  p=>p.handoffPublisher.programs[0].path='.git/private.json',p=>p.handoffPublisher.programClosureSha256=h(9),
  p=>p.recordPaths.independentReview=join(OUT,'independent-review.json')]){
  const p=fixture();change(p);assert.throws(()=>check(p));
 }
});

