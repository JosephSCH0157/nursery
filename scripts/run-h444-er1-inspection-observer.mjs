// Independently prestarted metadata observer. The two fixed namespaces use the
// same readiness and closure policy. No accepted-source or inventory content is
// opened, hashed or decrypted; no resource is created, killed or removed.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const ROOT=resolve('D:/nursery/nursery'),BASE=join(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
const SELF='scripts/run-h444-er1-inspection-observer.mjs',HELPER='scripts/lib/h444-er1-review-publisher-observation.ps1';
const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe'),PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0',PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
export const INSPECTION_OBSERVER_CONFIG_SCHEMA='forge.h444-er1-inspection-observer-config.v1';
export const INSPECTION_OBSERVER_PROGRAMS=Object.freeze([SELF,HELPER,'scripts/lib/h444-er1-review-publisher.mjs',
 'scripts/lib/h444-er1-standing-inspection-authority.mjs',"scripts/lib/h444-er1-administrative-closure.mjs","scripts/lib/h444-er1-inspection08-late-contract.mjs","scripts/lib/h444-er1-inspection08-late-reform.mjs","scripts/lib/h444-er1-inspection08-late-supervisor-closure.mjs","scripts/lib/h444-er1-metadata-verifier.mjs",'scripts/lib/h444-er1-execution-admission.mjs','scripts/lib/h444-er1-inspection-handoff.mjs','scripts/lib/h444-er1-native-evidence-publication.mjs','scripts/lib/h444-er1-host-headroom.mjs',
 'scripts/lib/h444-er1-inventory-rejection.mjs','scripts/lib/h444-er1-confidential-supervisor.mjs','scripts/lib/h444-er1-inspection-stage-receipts.mjs','scripts/lib/h444-er1-confidential-host-observation.ps1','scripts/run-h444-er1-inspection-dispatch.mjs'].sort((a,b)=>a.localeCompare(b)));
export const INSPECTION_OBSERVER_FILES=Object.freeze({armed:'observer-armed.json',ready:'observer-ready.json',review:'independent-inspection-observer-review.json',postAcl:'independent-inspection-observer-post-acl.json',hold:'independent-inspection-observer-hold.json'});
const ONE_SHOT_PROFILE='accepted-inspection09-one-shot-v1',ONE_SHOT_PATH='scripts/lib/h444-er1-inspection09-authority.mjs';
let oneShotPreByteControls=null;
export const inspectionObserverProgramPaths=profile=>profile===ONE_SHOT_PROFILE?[...INSPECTION_OBSERVER_PROGRAMS,ONE_SHOT_PATH,'scripts/lib/h444-er1-inspection08-minimum-audit.mjs','scripts/lib/h444-er1-inspection08-minimum-closure.mjs'].sort((a,b)=>a.localeCompare(b)):INSPECTION_OBSERVER_PROGRAMS;
const READ_NAMES=new Set(['observer-config.json','owner-approval.json','publication-slot.json','operator-packet.json','prechecked-review.json','publisher-ready.json',
 'parent-waiting.json','independent-review.json','independent-review-publication.json','parent-review-accepted.json','parent-review-rejected.json',
 'launch-binding.json','supervisor-observation.json','operator-disposition.json','retained-inventory-metadata.json','abandoned-slot-cleanup.json','module-graph-proof.json',...Object.values(INSPECTION_OBSERVER_FILES)]);
const WRITE_NAMES=new Set(Object.values(INSPECTION_OBSERVER_FILES));
const sha=v=>createHash('sha256').update(v).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/,'observer_sha256');
const uuid=v=>assert.match(v??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,'observer_operation');
const pid=v=>assert.ok(Number.isSafeInteger(v)&&v>0&&v<=2147483647,'observer_actual_PID');
function data(v){const seen=new Set();let count=0;function walk(x){assert.ok(++count<=100000,'bounded_observer_metadata');
 if(x===null||typeof x==='string'||typeof x==='boolean')return;if(typeof x==='number'){assert.ok(Number.isFinite(x));return;}
 assert.ok(x&&typeof x==='object'&&(Array.isArray(x)||Object.getPrototypeOf(x)===Object.prototype),'observer_plain_data');assert.ok(!seen.has(x));seen.add(x);
 const keys=Reflect.ownKeys(x);assert.ok(keys.every(k=>typeof k==='string'));if(Array.isArray(x)){assert.equal(keys.length,x.length+1);for(let i=0;i<x.length;i++)assert.ok(Object.hasOwn(x,String(i)));}
 for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);assert.ok(Object.hasOwn(d,'value'));if(Array.isArray(x)&&k==='length')continue;assert.equal(d.enumerable,true);walk(d.value);}seen.delete(x);}walk(v);}
function exact(v,keys){data(v);assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype);assert.deepEqual(Object.keys(v).sort(),[...keys].sort(),'observer_exact_fields');}
function snapshot(v){data(v);const result=structuredClone(v);function freeze(x){if(x&&typeof x==='object'){for(const y of Object.values(x))freeze(y);Object.freeze(x);}}freeze(result);return result;}
const stamp=v=>v instanceof Date?v.toISOString():v;
export function inspectionObserverTime(v){const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(v??'');assert.ok(m,'observer_UTC');const n=Date.parse(m[1]+'Z');
 assert.ok(Number.isFinite(n)&&new Date(n).toISOString().slice(0,19)===m[1]);return BigInt(n)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));}
export function guardInspectionObserverWindow(window,at,phase='dispatch'){
 exact(window,['notBefore','dispatchBefore','expiresAt']);assert.ok(['dispatch','retention'].includes(phase));const a=inspectionObserverTime(window.notBefore),b=inspectionObserverTime(window.dispatchBefore),c=inspectionObserverTime(window.expiresAt),n=inspectionObserverTime(stamp(at)),minute=60000000000n;
 assert.ok(b>a&&b-a<=25n*minute&&c-a<=30n*minute&&c-b>=5n*minute,'observer_original_30_25_5_window');assert.ok(c<=inspectionObserverTime('2026-12-21T02:23:21.0365844Z'));
 assert.ok(n>=a&&n<(phase==='dispatch'?b:c),'observer_original_window_closed');
}
export function inspectionObserverDirectory(profile,operationId,attemptOrdinal){uuid(operationId);assert.ok(['accepted-inspection04-v1','synthetic-handoff-v1','accepted-inspection-standing-v1',ONE_SHOT_PROFILE].includes(profile),'observer_closed_profile');
 if(profile===ONE_SHOT_PROFILE){assert.ok(attemptOrdinal===undefined||attemptOrdinal===null);return join(BASE,'accepted-inspection-09');}
 if(profile==='accepted-inspection-standing-v1'){assert.ok(Number.isSafeInteger(attemptOrdinal)&&attemptOrdinal>=1&&attemptOrdinal<=6);return join(BASE,'accepted-inspection-'+String(attemptOrdinal+4).padStart(2,'0'));}
 return join(BASE,profile==='accepted-inspection04-v1'?'accepted-inspection-04':'offline-inspector-'+operationId);}
function rows(v){assert.ok(Array.isArray(v)&&v.length>0&&v.length<=128);const names=new Set();for(const p of v){exact(p,['path','sha256']);assert.ok(typeof p.path==='string'&&!names.has(p.path));names.add(p.path);hash(p.sha256);
 assert.ok(!p.path.includes('..')&&!/[\\\r\n\0]/.test(p.path));assert.ok(/^scripts\/(?:lib\/|fixtures\/)?[a-z0-9._-]+\.(?:mjs|ps1)$/.test(p.path)||/^docs\/database\/[a-zA-Z0-9_./-]+\.(?:json|sql)$/.test(p.path)||/^supabase\/tests\/[a-zA-Z0-9_./-]+\.sql$/.test(p.path)||/^node_modules\/\.pnpm\/typescript@5\.9\.3\/node_modules\/typescript\/(?:lib\/typescript\.js|package\.json)$/.test(p.path),'observer_public_source_only');}
 assert.deepEqual(v,[...v].sort((a,b)=>a.path.localeCompare(b.path)));}
function slot(v,config){exact(v,['schema','operationId','outputDirectorySha256','pendingName','finalName','deviceId','inodeId']);assert.equal(v.schema,'forge.h444-er1-inventory-slot.v1');assert.equal(v.operationId,config.operationId);assert.equal(v.outputDirectorySha256,sha(config.outputDirectory));
 assert.equal(v.pendingName,'partial-'+config.operationId+'.h444enc');assert.equal(v.finalName,'h444-er1-inspection-'+config.operationId+'.h444enc');for(const k of ['deviceId','inodeId'])assert.match(v[k],/^(?:0|[1-9][0-9]*)$/);assert.ok(BigInt(v.inodeId)>0n);}
export function validateInspectionObserverConfig(config,{now=new Date()}={}){
 data(config);exact(config,['schema','profile','operationId','outputDirectory','window','context','publicationSlot','slotRecordSha256','ownerApprovalSha256','authority',
 'repositoryCandidate','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256','requestFileSha256','operatorPrograms','publisherPrograms','observerPrograms','observerProgramClosureSha256',...(config.profile==='accepted-inspection-standing-v1'?['standingAuthority']:[]),...(config.profile===ONE_SHOT_PROFILE?['oneShotAuthority']:[])]);
 assert.equal(config.schema,INSPECTION_OBSERVER_CONFIG_SCHEMA);assert.equal(config.outputDirectory,inspectionObserverDirectory(config.profile,config.operationId,config.standingAuthority?.attemptOrdinal));guardInspectionObserverWindow(config.window,now);
 exact(config.context,['accountContextSha256','hostContextSha256']);for(const v of Object.values(config.context))hash(v);slot(config.publicationSlot,config);
 assert.match(config.repositoryCandidate,/^[a-f0-9]{40}$/);for(const k of ['slotRecordSha256','ownerApprovalSha256','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256','requestFileSha256','observerProgramClosureSha256'])hash(config[k]);
 exact(config.authority,['kind','sha256']);hash(config.authority.sha256);if(config.profile==='synthetic-handoff-v1'){assert.equal(config.authority.kind,'SYNTHETIC_OWNER_FIXTURE_ONLY');assert.equal(config.authority.sha256,config.ownerApprovalSha256);}else assert.equal(config.authority.kind,'OWNER_APPROVED_DECISION_PACKAGE');
 for(const k of ['operatorPrograms','publisherPrograms','observerPrograms'])rows(config[k]);assert.deepEqual(config.observerPrograms.map(p=>p.path),inspectionObserverProgramPaths(config.profile),'observer_exact_preimport_closure');
 assert.equal(sha(canonical(config.observerPrograms)),config.observerProgramClosureSha256);const map=new Map();for(const p of [...config.operatorPrograms,...config.publisherPrograms,...config.observerPrograms]){if(map.has(p.path))assert.equal(map.get(p.path),p.sha256,'observer_conflicting_source_pin');map.set(p.path,p.sha256);}
 assert.equal(map.get('scripts/run-h444-er1-inspection-dispatch.mjs'),config.operatorProgramSha256);return snapshot(config);
}
export function buildInspectionObserverConfig(packet,{approvedPackageSha256=null,observerPrograms,now=new Date()}={}){
 data(packet);const config={schema:INSPECTION_OBSERVER_CONFIG_SCHEMA};for(const k of ['profile','operationId','outputDirectory','window','context','slotRecordSha256','ownerApprovalSha256','repositoryCandidate','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256','requestFileSha256','operatorPrograms'])config[k]=packet[k];
 if(packet.profile==='accepted-inspection-standing-v1')config.standingAuthority=packet.standingAuthority;
 if(packet.profile===ONE_SHOT_PROFILE)config.oneShotAuthority=packet.oneShotAuthority;
 if(packet.profile==='synthetic-handoff-v1')assert.equal(approvedPackageSha256,null,'synthetic_fixture_is_not_owner_package');
 const authority=packet.profile==='synthetic-handoff-v1'?{kind:'SYNTHETIC_OWNER_FIXTURE_ONLY',sha256:packet.ownerApprovalSha256}:{kind:'OWNER_APPROVED_DECISION_PACKAGE',sha256:approvedPackageSha256};
 Object.assign(config,{publicationSlot:packet.request.publicationSlot,authority,publisherPrograms:packet.handoffPublisher.programs,observerPrograms,observerProgramClosureSha256:sha(canonical(observerPrograms))});return validateInspectionObserverConfig(config,{now});
}
export function validateInspectionObserverAuthority(config,owner,rawOwnerSha256,{standingEffective=null}={}){data(owner);hash(rawOwnerSha256);assert.equal(rawOwnerSha256,config.ownerApprovalSha256);
 if(config.profile==='synthetic-handoff-v1'){assert.equal(config.authority.kind,'SYNTHETIC_OWNER_FIXTURE_ONLY');assert.equal(config.authority.sha256,rawOwnerSha256);assert.equal(Object.hasOwn(owner,'approvedPackageSha256'),false,'synthetic_owner_has_no_live_package_authority');}
  else{assert.equal(config.authority.kind,'OWNER_APPROVED_DECISION_PACKAGE');assert.equal(owner.approvedPackageSha256,config.authority.sha256);if(config.profile==='accepted-inspection-standing-v1'){assert.deepEqual(owner.standingAuthority,config.standingAuthority);if(Object.hasOwn(config.standingAuthority,'renewalSha256')){assert.ok(standingEffective,'observer_renewal_requires_verified_effective_authority');assert.equal(standingEffective.renewalSha256,config.standingAuthority.renewalSha256);assert.equal(owner.standingOwnerT0,standingEffective.ownerT0);}else{assert.equal(standingEffective?.renewalSha256??null,null,'observer_old_packet_cannot_receive_ambient_renewal');assert.equal(owner.standingOwnerT0,'2026-12-16T00:26:58Z');}assert.equal(owner.standingOrderSha256,'33b9dfa4b31ea27aa25dd19259ed45c5e7bf2fbdba0f6a42cff93248154a25ca');}} return true;}
export function validateInspectionObserverPacket(config,packet,{observerPid,observerBirthAt}={}){
 if(config.profile===ONE_SHOT_PROFILE)assert.deepEqual(config.oneShotAuthority,packet.oneShotAuthority);
 data(config);data(packet);if(config.profile==='accepted-inspection-standing-v1')assert.deepEqual(config.standingAuthority,packet.standingAuthority);pid(observerPid);inspectionObserverTime(observerBirthAt);for(const k of ['profile','operationId','outputDirectory','window','context','repositoryCandidate','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256','requestFileSha256','ownerApprovalSha256','slotRecordSha256'])assert.deepEqual(packet[k],config[k],'observer_packet_'+k);
 assert.deepEqual(packet.operatorPrograms,config.operatorPrograms);assert.deepEqual(packet.handoffPublisher.programs,config.publisherPrograms);assert.deepEqual(packet.request.publicationSlot,config.publicationSlot);
 assert.deepEqual(packet.handoffObserver,{pid:observerPid,birthAt:observerBirthAt});return true;
}
export function createInspectionObserverReady(config,{packet,packetSha256,waiting,waitingReceiptSha256,observerPid,observerBirthAt,observation,slotObservation,now=new Date()}={}){
 data(observation);data(slotObservation);data(waiting);
 validateInspectionObserverPacket(config,packet,{observerPid,observerBirthAt});hash(packetSha256);hash(waitingReceiptSha256);const at=inspectionObserverTime(stamp(now)),start=inspectionObserverTime(waiting.parentWaitingAt);
 guardInspectionObserverWindow(config.window,now);assert.ok(at>=start&&at<inspectionObserverTime(waiting.waitDeadline),'observer_same_parent_wait_deadline');
 assert.equal(waiting.packetSha256,packetSha256);assert.equal(waiting.operationId,config.operationId);assert.equal(waiting.profile,config.profile);assert.equal(observation.rootPid,waiting.rootPid);assert.equal(observation.observerPid,observerPid);assert.equal(observation.observerBirthAt,observerBirthAt);
 for(const k of ['rootAlive','observerAlive','canonicalCliVerified','slotAclVerified','realHostCimAvailable'])assert.equal(observation[k],true);assert.deepEqual(observation.context,config.context);
 assert.ok(inspectionObserverTime(observation.rootBirthAt)>=inspectionObserverTime(config.window.notBefore)&&inspectionObserverTime(observation.rootBirthAt)<=start,'observer_actual_root_birth');
 for(const k of ['rootObservedAt','observerObservedAt']){const t=inspectionObserverTime(observation[k]);assert.ok(t>=start&&t<=at&&at-t<30000000000n,'observer_fresh_actual_processes');}
 exact(slotObservation,['pending','final']);exact(slotObservation.pending,['state','regular','symbolicLink','deviceId','inodeId','bytes','links']);exact(slotObservation.final,['state']);const p=slotObservation.pending;
 assert.equal(p.state,'PRESENT');assert.equal(p.regular,true);assert.equal(p.symbolicLink,false);assert.equal(p.deviceId,config.publicationSlot.deviceId);assert.equal(p.inodeId,config.publicationSlot.inodeId);assert.equal(p.bytes,'0');assert.equal(p.links,'1');assert.equal(slotObservation.final.state,'ABSENT');
 return snapshot({schema:'forge.h444-er1-inspection-handoff-observer-ready.v1',profile:config.profile,operationId:config.operationId,observerPid,observerBirthAt,rootPid:waiting.rootPid,
 waitingReceiptSha256,packetSha256,slotRecordSha256:config.slotRecordSha256,observedAt:stamp(now),slotEmptyVerified:true,slotFinalAbsent:true,slotAclVerified:true,sourcePinsVerified:true,authenticInputRead:false,certified:false});
}
export function validateInspectionObserverClosure(config,{disposition,pending,final,jobValidated,knownPidRows}={}){
 assert.equal(Array.isArray(knownPidRows),true);assert.equal(knownPidRows.length,0,'observer_actual_known_PID_absence');
 if(!jobValidated){assert.equal(disposition,'NO_BOUND_JOB_RECEIPT');return 'HOLD_JOB_CLOSURE_UNVERIFIED';}
 if(disposition==='ACKNOWLEDGED_FINAL_RETAINED'){
  assert.equal(pending.state,'ABSENT');assert.equal(final.state,'PRESENT');assert.equal(final.regular,true);assert.equal(final.symbolicLink,false);assert.equal(final.deviceId,config.publicationSlot.deviceId);assert.equal(final.inodeId,config.publicationSlot.inodeId);assert.equal(final.links,'1');
  assert.match(final.bytes,/^[1-9][0-9]*$/);assert.ok(BigInt(final.bytes)<=BigInt(32*1024*1024+65536));return 'ACKNOWLEDGED_FINAL_METADATA_VERIFIED';
 }
 assert.equal(disposition,'KNOWN_PATHS_ABSENT');assert.equal(pending.state,'ABSENT');assert.equal(final.state,'ABSENT');return 'ABANDONED_KNOWN_PATH_METADATA_VERIFIED';
}
export function validateInspectionObserverLaunch(config,{packet,launch,observation,disposition,moduleGraphProof}={}){
 for(const v of [config,packet,launch,observation,disposition,moduleGraphProof])data(v);
 assert.equal(launch.schema,'forge.h444-er1-inspection-launch-binding.v2');assert.equal(observation.schema,'forge.h444-er1-accepted-inspection-supervisor-observation.v2');assert.equal(disposition.schema,'forge.h444-er1-inspection-operator-disposition.v1');
 for(const v of [launch,observation,disposition])assert.equal(v.operationId,config.operationId);
 assert.equal(launch.publicationSlotRecordSha256,config.slotRecordSha256);assert.equal(observation.sourceGitRevision,config.repositoryCandidate);
 assert.equal(observation.actualSupervisorClose,true);assert.equal(observation.exitCode,0);assert.equal(observation.killRequested,false);assert.equal(observation.stderrBytes,0);assert.equal(observation.strictPublicReceiptParsed,true);
 assert.equal(observation.acceptedRequestSha256,launch.requestSha256);assert.equal(observation.independentReviewSha256,packet.expected.independentReviewSha256);
 const r=packet.request,expected=packet.expected,payload=packet.profile==='synthetic-handoff-v1'
  ?{synthetic:true,mode:packet.syntheticMode,sourceRoot:packet.sourceRoot,outputDirectory:packet.outputDirectory,operationId:packet.operationId,window:packet.window,programs:r.programs,moduleGraphProof,publicationSlot:config.publicationSlot}
  :{schema:'forge.h444-er1-inspection-worker-payload.v1',sourceRoot:packet.sourceRoot,requestPath:join(packet.outputDirectory,'request.json'),recordPaths:packet.recordPaths,sourceCipherPath:packet.sourceCipherPath,outputDirectory:packet.outputDirectory,expected};
 assert.deepEqual(launch.binding,{candidate:r.candidate,operationId:r.operationId,maximumAttempts:1,automaticRetries:0,sourceRoot:packet.sourceRoot,evidenceKind:r.evidenceKind,
  packageSha256:expected.packageSha256,independentReviewSha256:expected.independentReviewSha256,programClosureSha256:expected.programClosureSha256,moduleGraphProofSha256:expected.moduleGraphProofSha256,
  window:packet.window,programs:r.programs,executables:packet.executables,limits:packet.limits,payload},'observer_approved_packet_launch_affinity');
 assert.equal(launch.independentReviewSha256,expected.independentReviewSha256);return true;
}
export function validateInspectionObserverAcknowledgement(config,jobReceipt,retained,final){
 for(const v of [jobReceipt,retained,final])data(v);assert.equal(jobReceipt.result?.status,'INSPECTED_WITH_EXPLICIT_HOLDS','observer_actual_worker_acknowledgement');
 assert.equal(retained.schema,'forge.h444-er1-retained-inventory-metadata.v1');assert.equal(retained.operationId,config.operationId);assert.equal(retained.finalRetained,true);assert.equal(retained.parentContentRead,false);assert.equal(retained.certified,false);
 hash(jobReceipt.result.encryptedInventorySha256);assert.equal(retained.encryptedInventorySha256,jobReceipt.result.encryptedInventorySha256,'observer_worker_only_digest_binding');
 for(const k of ['deviceId','inodeId','bytes'])assert.equal(retained[k],final[k]);assert.equal(retained.deviceId,config.publicationSlot.deviceId);assert.equal(retained.inodeId,config.publicationSlot.inodeId);return true;
}
export function parseInspectionObserverArgs(args){assert.ok(args.length===4||args.length===6);assert.equal(args[0],'--config');assert.equal(args[2],'--config-sha256');hash(args[3]);const file=resolve(args[1]);assert.equal(basename(file),'observer-config.json');const out=dirname(file);assert.equal(dirname(out),BASE);
 assert.ok(/^accepted-inspection-(?:0[4-9]|10)$/.test(basename(out))||/^offline-inspector-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(basename(out)),'observer_closed_namespace');const fresh09=basename(out)==='accepted-inspection-09';if(fresh09){assert.equal(args.length,6);assert.equal(args[4],'--approved-package-sha256');hash(args[5]);}else assert.equal(args.length,4);return{file,sha256:args[3],...(fresh09?{approvedPackageSha256:args[5]}:{})};}
async function oneShotPublicBootstrap(approvedPackageSha256){const bytes=regular(join(ROOT,'docs/database/proposals/h444-er1-inspection09-one-shot-package.json'));assert.equal(sha(bytes),approvedPackageSha256);const pkg=parse(bytes);assert.ok(Array.isArray(pkg.sourceBindings.programs)&&pkg.sourceBindings.programs.length<=100);let total=0;
 for(const row of pkg.sourceBindings.programs){assert.ok(typeof row.path==='string'&&!row.path.includes('..')&&!/[\\\r\n\0]/.test(row.path)&&(/^(?:scripts|docs\/database|supabase\/tests)\//.test(row.path)||row.path.startsWith('node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/')));hash(row.sha256);const b=regular(join(ROOT,row.path),row.path.endsWith('/typescript.js')?16777216:2097152);total+=b.length;assert.ok(total<=33554432);assert.equal(sha(b),row.sha256);}for(const path of[ONE_SHOT_PATH,'scripts/lib/h444-er1-inspection08-minimum-audit.mjs','scripts/lib/h444-er1-inspection08-minimum-closure.mjs','scripts/lib/h444-er1-inspection08-late-contract.mjs'])assert.ok(pkg.sourceBindings.programs.some(r=>r.path===path),'one_shot_complete_preimport_graph');const module=await import(pathToFileURL(join(ROOT,ONE_SHOT_PATH)).href);oneShotPreByteControls=await module.verifyInspection09PreByteControls(pkg,'observer');}
function parse(bytes){assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=1048576);const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),v=JSON.parse(text);data(v);assert.equal(text,JSON.stringify(v,null,2)+'\n','observer_unambiguous_metadata');return v;}
function regular(file,max=1048576){const s=fs.lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max);assert.equal(fs.realpathSync(file).toLowerCase(),file.toLowerCase());return fs.readFileSync(file);}
function directory(out){for(let p=out;;p=dirname(p)){const s=fs.lstatSync(p);assert.ok(s.isDirectory()&&!s.isSymbolicLink());assert.equal(fs.realpathSync(p).toLowerCase(),p.toLowerCase());if(dirname(p)===p)break;}}
function environment(){const v=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));v.PATH='C:/WINDOWS/System32';return v;}
const PROCESS_QUERY="Set-StrictMode -Version Latest;$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';$r=([Console]::In.ReadToEnd()|ConvertFrom-Json);if($r.ids -isnot [Array] -or $r.ids.Count -lt 1 -or $r.ids.Count -gt 16){throw 'metadata'};$rows=@();foreach($n in $r.ids){if(($n -isnot [int] -and $n -isnot [long]) -or $n -lt 1 -or $n -gt 2147483647){throw 'metadata'};foreach($p in @(Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId = '+[int]$n))){$rows += [ordered]@{pid=[int]$p.ProcessId;birthAt=$p.CreationDate.ToUniversalTime().ToString('o');imagePath=[string]$p.ExecutablePath}}};[Console]::Out.Write((ConvertTo-Json -InputObject ([ordered]@{schema='forge.h444-er1-observer-exact-processes.v1';observedAt=[DateTime]::UtcNow.ToString('o');rows=@($rows)}) -Compress -Depth 4))";

export async function mainInspectionObserver(argv=process.argv.slice(2)){
 const args=parseInspectionObserverArgs(argv);if(args.approvedPackageSha256)await oneShotPublicBootstrap(args.approvedPackageSha256);
 const out=dirname(args.file);directory(out);const raw=regular(args.file);assert.equal(sha(raw),args.sha256);const config=validateInspectionObserverConfig(parse(raw));assert.equal(config.outputDirectory,out);
 if(args.approvedPackageSha256){assert.equal(config.profile,ONE_SHOT_PROFILE);assert.equal(config.oneShotAuthority.approvedPackageSha256,args.approvedPackageSha256);}
 assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath),NODE);assert.equal(sha(regular(NODE,128*1024*1024)),NODE_SHA);assert.equal(sha(regular(PS,4*1024*1024)),PS_SHA);
 const programMap=new Map();for(const p of [...config.operatorPrograms,...config.publisherPrograms,...config.observerPrograms]){if(programMap.has(p.path))assert.equal(programMap.get(p.path),p.sha256);programMap.set(p.path,p.sha256);}
 let standing,oneShot;function sourceCheck(){if(standing&&config.profile===standing.STANDING_PROFILE)standing.assertStandingPacket(config,{phase:'retention'});if(oneShot){const facts=oneShot.assertInspection09Packet(config,{phase:'retention'});oneShot.validateInspection09Owner(parse(regular(join(out,'owner-approval.json'))),config,facts);}assert.equal(sha(regular(args.file)),args.sha256);let total=0;for(const[path,digest]of programMap){const bytes=regular(join(ROOT,path),path.endsWith('/typescript.js')?16777216:2097152);total+=bytes.length;assert.ok(total<=33554432);assert.equal(sha(bytes),digest);}directory(out);}
 sourceCheck();
 const [publisher,handoff,metadataPolicy,headroom,compiler,operator]=await Promise.all([
  import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-native-evidence-publication.mjs')).href),import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-inspection-handoff.mjs')).href),
  import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-review-publisher.mjs')).href),import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-host-headroom.mjs')).href),
  import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-confidential-supervisor.mjs')).href),import(pathToFileURL(join(ROOT,'scripts/run-h444-er1-inspection-dispatch.mjs')).href)]);
 standing=await import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-standing-inspection-authority.mjs')).href);if(config.profile===standing.STANDING_PROFILE)standing.assertStandingPacket(config);
 if(config.profile===ONE_SHOT_PROFILE){oneShot=await import(pathToFileURL(join(ROOT,ONE_SHOT_PATH)).href);sourceCheck();}
 const audit=[];let observedPacket=null,waiting=null,waitingSha=null;
 const guard=(phase='retention')=>guardInspectionObserverWindow(config.window,new Date(),phase);
 function metadata(name,optional=false){assert.ok(READ_NAMES.has(name));guard();try{const bytes=regular(join(out,name));guard();return{value:parse(bytes),sha256:sha(bytes),bytes:bytes.length};}catch(e){if(optional&&e.code==='ENOENT')return null;throw e;}}
 function publish(name,value,before=()=>{}){assert.ok(WRITE_NAMES.has(name));guard();sourceCheck();const v=publisher.publishNativeEvidenceJson(out,join(out,name),value,{beforePublish:()=>{guard();sourceCheck();before();}});guard();return v;}
 async function child(arguments_,input){guard();sourceCheck();guard();headroom.requireH444HostHeadroom();assert.ok(audit.length<64,'bounded_observer_metadata_children');assert.ok(Buffer.isBuffer(input)&&input.length<=32768);assert.equal(sha(regular(PS,4*1024*1024)),PS_SHA);
  return new Promise((yes,no)=>{const c=spawn(PS,arguments_,{cwd:ROOT,env:environment(),windowsHide:true,stdio:['pipe','pipe','pipe']});const startedAt=new Date().toISOString();let chunks=[],bytes=0,stderrBytes=0,killed=false,settled=false,closeTimer;
   const finish=(actualClose,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(closeTimer);input.fill(0);const output=Buffer.concat(chunks);chunks=[];
    const facts={pid:c.pid??null,startedAt,finishedAt:new Date().toISOString(),actualClose,code,killRequested:killed,stdoutBytes:bytes,stderrBytes};audit.push(facts);
    if(!actualClose){for(const s of[c.stdin,c.stdout,c.stderr])try{s.destroy();}catch{};c.unref();}
    try{guard();assert.ok(actualClose&&code===0&&!killed&&stderrBytes===0&&bytes<=131072,'observer_actual_metadata_child_close');yes(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(output)));}catch{no(Error('OBSERVER_METADATA_CHILD_UNVERIFIED'));}finally{output.fill(0);}};
   const stop=()=>{if(killed||settled)return;killed=true;try{c.kill();}catch{};closeTimer=setTimeout(()=>finish(false,null),1000);};const timer=setTimeout(stop,10000);
   c.stdin.on('error',stop);c.stdout.on('data',b=>{bytes+=b.length;if(bytes>131072)stop();else chunks.push(b);});c.stderr.on('data',b=>{stderrBytes+=b.length;stop();});c.on('error',()=>{if(!c.pid)finish(false,null);else stop();});c.on('close',code=>finish(true,code));c.stdin.end(input);
  });
 }
 function request(action,publisherPid,packet,wait){return{schema:'forge.h444-er1-review-publisher-observation-request.v1',action,profile:config.profile,operationId:config.operationId,outputDirectory:out,publisherPid,...(config.profile==='accepted-inspection-standing-v1'?{attemptOrdinal:config.standingAuthority.attemptOrdinal}:{}),
  expectedAccountContextSha256:config.context.accountContextSha256,expectedHostContextSha256:config.context.hostContextSha256,slot:config.publicationSlot,
  ...(action==='fresh'?{rootPid:wait.rootPid,observerPid:process.pid,observerBirthAt:packet.handoffObserver.birthAt,packetPath:join(out,'operator-packet.json'),packetSha256:observedPacket.sha256,ownerApprovalSha256:config.ownerApprovalSha256}:{})};}
 async function observe(input){sourceCheck();assert.equal(sha(regular(join(ROOT,HELPER),262144)),programMap.get(HELPER));return child(['-NoLogo','-NoProfile','-NonInteractive','-File',join(ROOT,HELPER)],Buffer.from(JSON.stringify(input)));}
 function stat(name){assert.ok(name===config.publicationSlot.pendingName||name===config.publicationSlot.finalName);guard();try{const s=fs.lstatSync(join(out,name),{bigint:true});return{state:'PRESENT',regular:s.isFile(),symbolicLink:s.isSymbolicLink(),deviceId:s.dev.toString(),inodeId:s.ino.toString(),bytes:s.size.toString(),links:s.nlink.toString()};}catch(e){return{state:e.code==='ENOENT'?'ABSENT':'UNKNOWN'};}}
 function slotState(){const pending=stat(config.publicationSlot.pendingName),f=stat(config.publicationSlot.finalName);return{pending,final:f.state==='ABSENT'?{state:'ABSENT'}:f};}
 async function waitMetadata(name,phase='retention'){while(true){guard(phase);const r=metadata(name,true);if(r)return r;await delay(50);}}
 async function processSnapshot(ids){ids=[...new Set(ids)];assert.ok(ids.length>0&&ids.length<=16);for(const n of ids)pid(n);const v=await child(['-NoLogo','-NoProfile','-NonInteractive','-Command',PROCESS_QUERY],Buffer.from(JSON.stringify({ids})));
  exact(v,['schema','observedAt','rows']);assert.equal(v.schema,'forge.h444-er1-observer-exact-processes.v1');inspectionObserverTime(v.observedAt);assert.ok(Array.isArray(v.rows)&&v.rows.length<=ids.length);const seen=new Set();for(const row of v.rows){exact(row,['pid','birthAt','imagePath']);assert.ok(ids.includes(row.pid)&&!seen.has(row.pid));seen.add(row.pid);inspectionObserverTime(row.birthAt);assert.equal(resolve(row.imagePath),NODE);}return v;}
 async function acl(paths){assert.ok(paths.length>0&&paths.length<=16);for(const path of paths){assert.equal(dirname(path),out);assert.ok(READ_NAMES.has(basename(path))||[config.publicationSlot.pendingName,config.publicationSlot.finalName].includes(basename(path)));}
  const helper='scripts/lib/h444-er1-confidential-host-observation.ps1';assert.ok(programMap.has(helper));assert.equal(sha(regular(join(ROOT,helper),262144)),programMap.get(helper));
  const v=await child(['-NoLogo','-NoProfile','-NonInteractive','-File',join(ROOT,helper)],Buffer.from(JSON.stringify({action:'verifyFiles',paths})));operator.sanitizeInspectionMetadataHelperResult('verifyFiles',Buffer.from(JSON.stringify(v)));assert.equal(v.fileCount,paths.length);assert.equal(v.accountContextSha256,config.context.accountContextSha256);return v;}
 try{
  const cap=await observe(request('capability',process.pid));metadataPolicy.validatePublisherObservation(cap,{context:config.context},{action:'capability',publisherPid:process.pid,at:new Date()});
  const ownBirth=cap.publisherBirthAt;assert.ok(inspectionObserverTime(ownBirth)>=inspectionObserverTime(config.window.notBefore));
  publish(INSPECTION_OBSERVER_FILES.armed,{schema:'forge.h444-er1-inspection-observer-armed.v1',profile:config.profile,operationId:config.operationId,observerPid:process.pid,observerBirthAt:ownBirth,observedAt:new Date().toISOString(),
   configSha256:args.sha256,observerProgramClosureSha256:config.observerProgramClosureSha256,slotRecordSha256:config.slotRecordSha256,sourcePinsVerified:true,acceptedSourceOpened:false,inventoryContentRead:false,certified:false});
  process.stdout.write(JSON.stringify({status:'INSPECTION_METADATA_OBSERVER_ARMED',operationId:config.operationId,pid:process.pid,birthAt:ownBirth})+'\n');
  observedPacket=await waitMetadata('operator-packet.json','dispatch');const packet=observedPacket.value;validateInspectionObserverPacket(config,packet,{observerPid:process.pid,observerBirthAt:ownBirth});
  operator.validateInspectionOperatorPacket(packet,{phase:'dispatch',profile:config.profile,syntheticOperationId:config.profile==='synthetic-handoff-v1'?config.operationId:null,ownerApprovalSha256:config.ownerApprovalSha256,operatorProgramSha256:config.operatorProgramSha256});
  const owner=metadata('owner-approval.json');assert.equal(owner.sha256,config.ownerApprovalSha256);const standingFacts=config.profile===standing.STANDING_PROFILE?standing.assertStandingPacket(packet):null;operator.validateInspectionOwnerApproval(owner.value,packet,standingFacts?{standingReservation:standingFacts.reservation,standingSession:standingFacts.session,standingRevision:standingFacts.revision,standingEffective:standingFacts.effective}:{});validateInspectionObserverAuthority(config,owner.value,owner.sha256,{standingEffective:standingFacts?.effective??null});
  if(oneShot)oneShot.validateInspection09Owner(owner.value,packet,oneShot.assertInspection09Packet(packet));
  const slotRecord=metadata('publication-slot.json');assert.equal(slotRecord.sha256,config.slotRecordSha256);assert.deepEqual(slotRecord.value.slot,config.publicationSlot);
  const gate=await waitMetadata('prechecked-review.json','dispatch');assert.equal(gate.sha256,packet.precheckedReviewSha256);handoff.validateInspectionPrecheckedReview(gate.value,packet);
  const published=await waitMetadata('publisher-ready.json','dispatch');assert.equal(published.value.profile,config.profile);assert.equal(published.value.operationId,config.operationId);assert.equal(published.value.packetSha256,observedPacket.sha256);assert.equal(published.value.precheckedReviewSha256,packet.precheckedReviewSha256);pid(published.value.publisherPid);
  const wr=await waitMetadata('parent-waiting.json','dispatch');waiting=wr.value;waitingSha=wr.sha256;assert.deepEqual(waiting,handoff.createInspectionWaitingReceipt(packet,{packetSha256:observedPacket.sha256,rootPid:waiting.rootPid,now:waiting.parentWaitingAt}));
  sourceCheck();const fresh=await observe(request('fresh',published.value.publisherPid,packet,waiting));metadataPolicy.validatePublisherObservation(fresh,packet,{action:'fresh',publisherPid:published.value.publisherPid,waiting,at:new Date()});
  const ready=()=>createInspectionObserverReady(config,{packet,packetSha256:observedPacket.sha256,waiting,waitingReceiptSha256:waitingSha,observerPid:process.pid,observerBirthAt:ownBirth,observation:fresh,slotObservation:slotState(),now:new Date()});
  const rr=publish(INSPECTION_OBSERVER_FILES.ready,ready(),ready);process.stdout.write(JSON.stringify({status:'INSPECTION_METADATA_OBSERVER_READY',operationId:config.operationId,sha256:rr.sha256})+'\n');
  let disposition,rejection;while(true){guard();disposition=metadata('operator-disposition.json',true);rejection=metadata('parent-review-rejected.json',true);if(disposition||rejection)break;await delay(50);}
  const ids=[waiting.rootPid,published.value.publisherPid];let jobValidated=false,jobReceipt=null,cleanup=null,observation=null;
  if(disposition){const launch=metadata('launch-binding.json');observation=metadata('supervisor-observation.json');assert.equal(disposition.value.observationSha256,observation.sha256);assert.equal(launch.value.operatorPacketSha256,observedPacket.sha256);
   const graph=metadata('module-graph-proof.json');assert.equal(graph.sha256,config.moduleGraphProofSha256);validateInspectionObserverLaunch(config,{packet,launch:launch.value,observation:observation.value,disposition:disposition.value,moduleGraphProof:graph.value});
   const compiled=compiler.compileConfidentialWorkerRequest(launch.value.binding,new Map(packet.request.programs.map(p=>[p.path,regular(join(ROOT,p.path),p.path.endsWith('/typescript.js')?16777216:2097152)])),new Date(launch.value.recordedAt));
   try{assert.equal(compiled.sha256,launch.value.requestSha256);}finally{compiled.bytes.fill(0);}
   jobReceipt=compiler.sanitizeConfidentialSupervisorReceipt(observation.value.receipt);compiler.validateConfidentialJobReceipt(jobReceipt,launch.value.binding);
   assert.equal(launch.value.binding.operationId,config.operationId);assert.equal(launch.value.binding.programClosureSha256,config.programClosureSha256);assert.equal(jobReceipt.drainCheckCount<=16,true);pid(observation.value.supervisorPid);pid(jobReceipt.workerPid);ids.push(observation.value.supervisorPid,jobReceipt.workerPid);jobValidated=true;
   if(disposition.value.cleanupStatus==='KNOWN_PATHS_ABSENT'){cleanup=metadata('abandoned-slot-cleanup.json');assert.equal(cleanup.value.observationSha256,observation.sha256);assert.equal(cleanup.value.status,'KNOWN_PATHS_ABSENT');}
  }else{assert.equal(rejection.value.childStarted,false);assert.equal(rejection.value.operationId,config.operationId);assert.equal(metadata('launch-binding.json',true),null);assert.equal(metadata('supervisor-observation.json',true),null);}
  let absence;while(true){guard();absence=await processSnapshot(ids);if(absence.rows.length===0)break;await delay(100);}
  sourceCheck();const pending=stat(config.publicationSlot.pendingName),final=stat(config.publicationSlot.finalName),closure=validateInspectionObserverClosure(config,{disposition:jobValidated?disposition.value.cleanupStatus:'NO_BOUND_JOB_RECEIPT',pending,final,jobValidated,knownPidRows:absence.rows});
  let outputAcl=null,retained=null;if(closure==='ACKNOWLEDGED_FINAL_METADATA_VERIFIED'){retained=metadata('retained-inventory-metadata.json');validateInspectionObserverAcknowledgement(config,jobReceipt,retained.value,final);outputAcl=await acl([join(out,config.publicationSlot.finalName)]);}
  const review=publish(INSPECTION_OBSERVER_FILES.review,{schema:'forge.h444-er1-inspection-metadata-observer-review.v1',status:closure,profile:config.profile,operationId:config.operationId,observedAt:new Date().toISOString(),window:config.window,
   configSha256:args.sha256,observerProgramClosureSha256:config.observerProgramClosureSha256,operatorPacketSha256:observedPacket.sha256,waitingReceiptSha256:waitingSha,readyReceiptSha256:rr.sha256,
   jobValidated,actualJobReceipt:jobReceipt,supervisorObservationSha256:observation?.sha256??null,dispositionSha256:disposition?.sha256??null,cleanupReceiptSha256:cleanup?.sha256??null,retainedMetadataSha256:retained?.sha256??null,
   knownPidAbsence:absence,pending,final,outputAcl,helperAudits:audit,acceptedSourceOpened:false,inventoryContentRead:false,restored:false,certified:false});
  const reviewAcl=await acl([join(out,INSPECTION_OBSERVER_FILES.review)]);const post=publish(INSPECTION_OBSERVER_FILES.postAcl,{schema:'forge.h444-er1-inspection-observer-post-acl.v1',profile:config.profile,operationId:config.operationId,observedAt:new Date().toISOString(),reviewSha256:review.sha256,actualAcl:reviewAcl,helperActualClose:audit.at(-1),certified:false});
  return{status:closure,operationId:config.operationId,reviewSha256:review.sha256,postAclSha256:post.sha256,restored:false,certified:false};
 }catch{
  const result={schema:'forge.h444-er1-inspection-metadata-observer-hold.v1',status:'HOLD',profile:config.profile,operationId:config.operationId,observedAt:new Date().toISOString(),configSha256:args.sha256,
   operatorPacketSha256:observedPacket?.sha256??null,waitingReceiptSha256:waitingSha,reason:'METADATA_READINESS_OR_CLOSURE_UNVERIFIED',helperAudits:audit,acceptedSourceOpened:false,inventoryContentRead:false,restored:false,certified:false};
  try{publish(INSPECTION_OBSERVER_FILES.hold,result);}catch{/* No overwrite, retry, deletion or fabricated closure. */}return result;
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))mainInspectionObserver().then(v=>{process.stdout.write(JSON.stringify({...v,...(oneShotPreByteControls?{preByteControls:oneShotPreByteControls}:{})})+'\n');if(v.status.startsWith('HOLD'))process.exitCode=1;}).catch(error=>{process.stdout.write(JSON.stringify({status:'HOLD',scope:'INSPECTION_METADATA_OBSERVER_ONLY',...(oneShotPreByteControls||error?.preByteFacts?{preByteControls:oneShotPreByteControls??error.preByteFacts}:{}),acceptedSourceOpened:false,inventoryContentRead:false,certified:false})+'\n');process.exitCode=1;});
