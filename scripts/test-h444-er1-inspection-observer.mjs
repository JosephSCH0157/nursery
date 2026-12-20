// Pure generated-data policy tests. No observer main, actual resources, accepted
// namespaces, filesystem fixtures, CIM, crypto/DPAPI or Jobs are executed.
import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {readFileSync} from 'node:fs';import {resolve,dirname,relative} from 'node:path';
import {INSPECTION_OBSERVER_PROGRAMS,inspectionObserverDirectory,validateInspectionObserverConfig,buildInspectionObserverConfig,
 validateInspectionObserverPacket,createInspectionObserverReady,validateInspectionObserverClosure,validateInspectionObserverLaunch,validateInspectionObserverAcknowledgement,validateInspectionObserverAuthority,guardInspectionObserverWindow,parseInspectionObserverArgs} from './run-h444-er1-inspection-observer.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),h=n=>String(n).repeat(64),start=Date.parse('2026-12-16T12:00:00Z'),iso=x=>new Date(x).toISOString();
function fixture(profile='synthetic-handoff-v1'){
 const op='11111111-2222-4333-8444-555555555555',out=inspectionObserverDirectory(profile,op),observerPrograms=INSPECTION_OBSERVER_PROGRAMS.map(path=>({path,sha256:sha('SYNTHETIC-PUBLIC-SOURCE:'+path)}));
 const parentPin=observerPrograms.find(p=>p.path==='scripts/run-h444-er1-inspection-dispatch.mjs').sha256;
 const slot={schema:'forge.h444-er1-inventory-slot.v1',operationId:op,outputDirectorySha256:sha(out),pendingName:'partial-'+op+'.h444enc',finalName:'h444-er1-inspection-'+op+'.h444enc',deviceId:'123',inodeId:'9007199254740993'};
 const packet={profile,operationId:op,outputDirectory:out,window:{notBefore:iso(start),dispatchBefore:iso(start+1500000),expiresAt:iso(start+1800000)},context:{accountContextSha256:h(1),hostContextSha256:h(2)},
  slotRecordSha256:h(3),ownerApprovalSha256:h(4),repositoryCandidate:'a'.repeat(40),operatorProgramSha256:parentPin,programClosureSha256:h(5),moduleGraphProofSha256:h(6),requestFileSha256:h(7),
  operatorPrograms:[{path:'scripts/lib/h444-er1-inspection-handoff.mjs',sha256:observerPrograms.find(p=>p.path==='scripts/lib/h444-er1-inspection-handoff.mjs').sha256}],request:{publicationSlot:slot},
  handoffPublisher:{programs:[{path:'scripts/lib/h444-er1-review-publisher.mjs',sha256:observerPrograms.find(p=>p.path==='scripts/lib/h444-er1-review-publisher.mjs').sha256}]},handoffObserver:{pid:234,birthAt:iso(start+1)}};
 const config=buildInspectionObserverConfig(packet,{approvedPackageSha256:profile==='synthetic-handoff-v1'?null:h(8),observerPrograms,now:new Date(start+1000)});
 const waiting={profile,operationId:op,rootPid:123,parentWaitingAt:iso(start+10000),waitDeadline:iso(start+310000),packetSha256:h(9)};
 const observation={rootPid:123,rootBirthAt:iso(start+5000),rootObservedAt:iso(start+10100),rootAlive:true,observerPid:234,observerBirthAt:iso(start+1),observerObservedAt:iso(start+10100),observerAlive:true,
  canonicalCliVerified:true,slotAclVerified:true,realHostCimAvailable:true,context:packet.context};
 const pending={state:'PRESENT',regular:true,symbolicLink:false,deviceId:'123',inodeId:'9007199254740993',bytes:'0',links:'1'},slotObservation={pending,final:{state:'ABSENT'}};
 const readyOptions={packet,packetSha256:h(9),waiting,waitingReceiptSha256:h(0),observerPid:234,observerBirthAt:iso(start+1),observation,slotObservation,now:new Date(start+10200)};
 return {packet,config,waiting,observation,pending,slotObservation,readyOptions};
}
test('config builder is data-only and fixes exact observer pre-import closure and packet commitments',()=>{
 const f=fixture();assert.equal(validateInspectionObserverConfig(f.config,{now:new Date(start+1001)}).schema,f.config.schema);assert.ok(Object.isFrozen(f.config));assert.ok(Object.isFrozen(f.config.observerPrograms));
 for(const k of ['slotRecordSha256','ownerApprovalSha256','moduleGraphProofSha256','requestFileSha256','operatorProgramSha256']){const p=structuredClone(f.packet);p[k]=h(0);assert.throws(()=>validateInspectionObserverPacket(f.config,p,{observerPid:234,observerBirthAt:iso(start+1)}));}
});
test('unknown source, missing import, conflicting pin and changed closure cannot reach local imports',()=>{
 const f=fixture();for(const change of[c=>c.observerPrograms=c.observerPrograms.slice(1),c=>c.observerPrograms[0].path='../private/evidence.h444enc',c=>c.observerProgramClosureSha256=h(0),c=>c.operatorPrograms[0].sha256=h(9)]){
  const c=structuredClone(f.config);change(c);assert.throws(()=>validateInspectionObserverConfig(c,{now:new Date(start+1000)}));}
 const source=readFileSync('scripts/run-h444-er1-inspection-observer.mjs','utf8');assert.doesNotMatch(source,/^import .*from ['"]\.\//m);
 const main=source.slice(source.indexOf('export async function mainInspectionObserver'));assert.ok(main.indexOf('sourceCheck();\n const [publisher')<main.indexOf("import(pathToFileURL"));
 const bootstrap=source.slice(source.indexOf('async function oneShotPublicBootstrap'),source.indexOf('function parse(bytes)'));
 assert.ok(bootstrap.indexOf('assert.equal(sha(b),row.sha256)')<bootstrap.indexOf('await import('));assert.ok(bootstrap.indexOf('one_shot_complete_preimport_graph')<bootstrap.indexOf('await import('));
 for(const required of ['ONE_SHOT_PATH','h444-er1-inspection08-minimum-audit.mjs','h444-er1-inspection08-minimum-closure.mjs','h444-er1-inspection08-late-contract.mjs'])assert.ok(bootstrap.includes(required));
 assert.ok(main.indexOf('await oneShotPublicBootstrap')<main.indexOf('directory(out)'));
});
test('fixed observer closure contains every current local static transitive import before any module execution',()=>{
 const root=resolve('.'),names=new Set(INSPECTION_OBSERVER_PROGRAMS);for(const path of names){if(!path.endsWith('.mjs'))continue;const source=readFileSync(path,'utf8');
  for(const match of source.matchAll(/^import[^\n]*from\s*['"](\.[^'"]+)['"]/gm)){const target=relative(root,resolve(dirname(path),match[1])).replaceAll('\\','/');assert.ok(names.has(target),'unbound local import '+target);}}
});
test('accessors, symbols and hidden fields are rejected without invoking getters',()=>{
 const f=fixture();let called=0;const c=structuredClone(f.config);Object.defineProperty(c,'profile',{enumerable:true,get(){called++;return 'synthetic-handoff-v1';}});assert.throws(()=>validateInspectionObserverConfig(c,{now:new Date(start+1000)}));assert.equal(called,0);
 const o={...f.observation};Object.defineProperty(o,'rootPid',{enumerable:true,get(){called++;return 123;}});assert.throws(()=>createInspectionObserverReady(f.config,{...f.readyOptions,observation:o}));assert.equal(called,0);
 const v=structuredClone(f.config);v[Symbol('hidden')]=true;assert.throws(()=>validateInspectionObserverConfig(v,{now:new Date(start+1000)}));
});
test('fixed future04 and generated synthetic share exact READY policy and retain false authority',()=>{
 for(const profile of ['accepted-inspection04-v1','synthetic-handoff-v1']){const f=fixture(profile),ready=createInspectionObserverReady(f.config,f.readyOptions);assert.equal(ready.schema,'forge.h444-er1-inspection-handoff-observer-ready.v1');assert.equal(ready.profile,profile);assert.equal(ready.observerPid,234);assert.equal(ready.slotEmptyVerified,true);assert.equal(ready.authenticInputRead,false);assert.equal(ready.certified,false);}
});
test('observer and root identity changes and process/slot/ACL claims cannot publish READY',()=>{
 const f=fixture();for(const change of[o=>o.rootPid=999,o=>o.rootBirthAt=iso(start-1),o=>o.rootBirthAt=iso(start+10001),o=>o.observerBirthAt=iso(start+2),o=>o.observerPid=999,
  o=>o.rootAlive=false,o=>o.observerAlive=false,o=>o.canonicalCliVerified=false,o=>o.slotAclVerified=false,o=>o.realHostCimAvailable=false,o=>o.context={...o.context,hostContextSha256:h(0)}]){
  const o=structuredClone(f.observation);change(o);assert.throws(()=>createInspectionObserverReady(f.config,{...f.readyOptions,observation:o}));}
 for(const change of[s=>s.pending.inodeId='9007199254740992',s=>s.pending.bytes='1',s=>s.pending.links='2',s=>s.pending.symbolicLink=true,s=>s.final.state='PRESENT']){
  const s=structuredClone(f.slotObservation);change(s);assert.throws(()=>createInspectionObserverReady(f.config,{...f.readyOptions,slotObservation:s}));}
});
test('freshness and original deadlines guard actual READY visibility with no override',()=>{
 const f=fixture();for(const t of [start+40100,start+310000,start+1500000])assert.throws(()=>createInspectionObserverReady(f.config,{...f.readyOptions,now:new Date(t)}));
 assert.throws(()=>guardInspectionObserverWindow({...f.config.window,expiresAt:iso(start+1800001)},new Date(start+1000)));
 assert.throws(()=>guardInspectionObserverWindow(f.config.window,new Date(start+1800000),'retention'));
});
test('actual known PID absence and bound Job are distinct from guessed success or kill request',()=>{
 const f=fixture(),final={...f.pending,bytes:'552841'};assert.equal(validateInspectionObserverClosure(f.config,{disposition:'ACKNOWLEDGED_FINAL_RETAINED',pending:{state:'ABSENT'},final,jobValidated:true,knownPidRows:[]}),'ACKNOWLEDGED_FINAL_METADATA_VERIFIED');
 assert.equal(validateInspectionObserverClosure(f.config,{disposition:'KNOWN_PATHS_ABSENT',pending:{state:'ABSENT'},final:{state:'ABSENT'},jobValidated:true,knownPidRows:[]}),'ABANDONED_KNOWN_PATH_METADATA_VERIFIED');
 assert.equal(validateInspectionObserverClosure(f.config,{disposition:'NO_BOUND_JOB_RECEIPT',pending:f.pending,final:{state:'ABSENT'},jobValidated:false,knownPidRows:[]}),'HOLD_JOB_CLOSURE_UNVERIFIED');
 assert.throws(()=>validateInspectionObserverClosure(f.config,{disposition:'KNOWN_PATHS_ABSENT',pending:{state:'ABSENT'},final:{state:'ABSENT'},jobValidated:true,knownPidRows:[{pid:123}]}));
 assert.throws(()=>validateInspectionObserverClosure(f.config,{disposition:'ACKNOWLEDGED_FINAL_RETAINED_UNVERIFIED',pending:{state:'ABSENT'},final,jobValidated:true,knownPidRows:[]}));
});
test('independent closure binds full approved launch packet and actual supervisor transport facts',()=>{
 const f=fixture(),packet=structuredClone(f.packet),graph={schema:'SYNTHETIC_PUBLIC_GRAPH_ONLY'};
 Object.assign(packet,{sourceRoot:resolve('D:/nursery/nursery'),syntheticMode:'inspector-large',executables:{node:{sha256:h(1)}},limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3},expected:{packageSha256:h(1),independentReviewSha256:h(2),programClosureSha256:h(5),moduleGraphProofSha256:h(6)}});
 Object.assign(packet.request,{candidate:'2205f33d080581bea019728b64e63358b2a769f3',operationId:packet.operationId,evidenceKind:'synthetic-offline',programs:packet.operatorPrograms});
 const binding={candidate:packet.request.candidate,operationId:packet.operationId,maximumAttempts:1,automaticRetries:0,sourceRoot:packet.sourceRoot,evidenceKind:'synthetic-offline',...packet.expected,window:packet.window,programs:packet.request.programs,executables:packet.executables,limits:packet.limits,
  payload:{synthetic:true,mode:'inspector-large',sourceRoot:packet.sourceRoot,outputDirectory:packet.outputDirectory,operationId:packet.operationId,window:packet.window,programs:packet.request.programs,moduleGraphProof:graph,publicationSlot:f.config.publicationSlot}};
 const launch={schema:'forge.h444-er1-inspection-launch-binding.v2',operationId:packet.operationId,publicationSlotRecordSha256:packet.slotRecordSha256,requestSha256:h(7),independentReviewSha256:h(2),binding};
 const observation={schema:'forge.h444-er1-accepted-inspection-supervisor-observation.v2',operationId:packet.operationId,sourceGitRevision:packet.repositoryCandidate,actualSupervisorClose:true,exitCode:0,killRequested:false,stderrBytes:0,strictPublicReceiptParsed:true,acceptedRequestSha256:h(7),independentReviewSha256:h(2)};
 const disposition={schema:'forge.h444-er1-inspection-operator-disposition.v1',operationId:packet.operationId},input={packet,launch:structuredClone(launch),observation,disposition,moduleGraphProof:graph};
 assert.equal(validateInspectionObserverLaunch(f.config,input),true);
 for(const change of[v=>v.launch.binding.candidate='b'.repeat(40),v=>v.launch.binding.window.dispatchBefore=iso(start+1499999),v=>v.launch.binding.packageSha256=h(0),v=>v.launch.binding.independentReviewSha256=h(0),v=>v.launch.binding.moduleGraphProofSha256=h(0),v=>v.launch.binding.limits.activeProcesses=5,
  v=>v.launch.binding.programs=[],v=>v.launch.binding.executables.node.sha256=h(0),v=>v.observation.operationId='22222222-2222-4333-8444-555555555555',v=>v.disposition.operationId='22222222-2222-4333-8444-555555555555',v=>v.observation.acceptedRequestSha256=h(0),v=>v.observation.exitCode=1,v=>v.observation.killRequested=true,v=>v.observation.stderrBytes=1]){
  const v=structuredClone(input);change(v);assert.throws(()=>validateInspectionObserverLaunch(f.config,v));}
});
test('synthetic authority binds only its actual owner-fixture hash while live04 requires the exact approved package',()=>{
 const fake=fixture(),live=fixture('accepted-inspection04-v1');assert.equal(validateInspectionObserverAuthority(fake.config,{},fake.config.ownerApprovalSha256),true);
 assert.throws(()=>validateInspectionObserverAuthority(fake.config,{approvedPackageSha256:h(8)},fake.config.ownerApprovalSha256));assert.throws(()=>validateInspectionObserverAuthority(fake.config,{},h(0)));
 assert.equal(validateInspectionObserverAuthority(live.config,{approvedPackageSha256:h(8)},live.config.ownerApprovalSha256),true);assert.throws(()=>validateInspectionObserverAuthority(live.config,{},live.config.ownerApprovalSha256));
 assert.throws(()=>buildInspectionObserverConfig(fake.packet,{approvedPackageSha256:h(8),observerPrograms:fake.config.observerPrograms,now:new Date(start+1000)}));
});
test('observer renewed owner identity requires an explicit matching verified epoch',()=>{
 const f=fixture('accepted-inspection04-v1'),config=structuredClone(f.config);
 config.profile='accepted-inspection-standing-v1';config.standingAuthority={renewalSha256:h(7)};
 const effective={renewalSha256:h(7),ownerT0:'2026-12-19T15:19:40Z'};
 const owner={approvedPackageSha256:h(8),standingAuthority:structuredClone(config.standingAuthority),standingOwnerT0:effective.ownerT0,standingOrderSha256:'33b9dfa4b31ea27aa25dd19259ed45c5e7bf2fbdba0f6a42cff93248154a25ca'};
 assert.equal(validateInspectionObserverAuthority(config,owner,config.ownerApprovalSha256,{standingEffective:effective}),true);
 assert.throws(()=>validateInspectionObserverAuthority(config,owner,config.ownerApprovalSha256));
 assert.throws(()=>validateInspectionObserverAuthority(config,owner,config.ownerApprovalSha256,{standingEffective:{...effective,renewalSha256:h(9)}}));
 assert.throws(()=>validateInspectionObserverAuthority(config,{...owner,standingOwnerT0:'2026-12-16T00:26:58Z'},config.ownerApprovalSha256,{standingEffective:effective}));
 delete config.standingAuthority.renewalSha256;delete owner.standingAuthority.renewalSha256;
 assert.throws(()=>validateInspectionObserverAuthority(config,owner,config.ownerApprovalSha256,{standingEffective:effective}),/observer_old_packet_cannot_receive_ambient_renewal/);
 assert.throws(()=>validateInspectionObserverAuthority(config,owner,config.ownerApprovalSha256));
});
test('a HOLD Job or unbound retention metadata cannot be labelled acknowledged final',()=>{
 const f=fixture(),final={...f.pending,bytes:'552841'},receipt={result:{status:'INSPECTED_WITH_EXPLICIT_HOLDS',encryptedInventorySha256:h(8)}},retained={schema:'forge.h444-er1-retained-inventory-metadata.v1',operationId:f.config.operationId,
 deviceId:final.deviceId,inodeId:final.inodeId,bytes:final.bytes,encryptedInventorySha256:h(8),finalRetained:true,parentContentRead:false,certified:false};assert.equal(validateInspectionObserverAcknowledgement(f.config,receipt,retained,final),true);
 for(const change of[v=>v.receipt.result.status='HOLD',v=>v.retained.encryptedInventorySha256=h(0),v=>v.retained.bytes='1',v=>v.retained.inodeId='4',v=>v.retained.parentContentRead=true,v=>v.retained.finalRetained=false]){
 const v=structuredClone({receipt,retained});change(v);assert.throws(()=>validateInspectionObserverAcknowledgement(f.config,v.receipt,v.retained,final));}
});
test('03, acquisition paths, path escapes, alternate config files and flags are refused without IO',()=>{
 const base='D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/';
 for(const path of ['accepted-inspection-03/observer-config.json','../h444-acquisition/evidence.h444enc','accepted-inspection-04/other.json','accepted-inspection-04/../accepted-inspection-03/observer-config.json'])assert.throws(()=>parseInspectionObserverArgs(['--config',base+path,'--config-sha256',h(1)]));
 assert.throws(()=>parseInspectionObserverArgs(['--execute','x','--config-sha256',h(1)]));assert.equal(parseInspectionObserverArgs(['--config',base+'accepted-inspection-04/observer-config.json','--config-sha256',h(1)]).file,resolve(base+'accepted-inspection-04/observer-config.json'));
});
test('metadata observer has no accepted content, cryptography, resource mutation or source execution path',()=>{
 const source=readFileSync('scripts/run-h444-er1-inspection-observer.mjs','utf8');assert.doesNotMatch(source,/decryptExport|decryptMetadata|regular\([^\n]*(?:sourceCipher|acquisition)|fs\.(?:mkdir|unlink|rm)\s*\(|spawn\([^P]|-Action['"],['"](?:Protect|Restrict)/);
 assert.match(source,/createInspectionObserverReady\(config/);assert.match(source,/compiler\.validateConfidentialJobReceipt/);assert.match(source,/guard\(\);sourceCheck\(\);before\(\)/);
});
