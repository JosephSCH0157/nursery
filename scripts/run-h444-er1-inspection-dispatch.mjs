// Metadata-only parent operator. PRECONDITION: the independently approved unused profile directory
// directory already exists with verified owner/SYSTEM DACL and no reparses.
// This program does not create that directory, access the accepted ciphertext,
// call DPAPI, decode inventory, or authorize itself. Primary owner approval and
// independent review remain external governance requirements.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
export const INSPECTION_OPERATOR_ROOT=resolve('D:/nursery/nursery');
export const INSPECTION_OPERATOR_OUTPUT=resolve(INSPECTION_OPERATOR_ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/accepted-inspection-04');
export const INSPECTION_OPERATOR_SCHEMA='forge.h444-er1-inspection-operator-packet.v3';
export const INSPECTION_SLOT_PREPARATION_SCHEMA='forge.h444-er1-inspection-slot-preparation.v2';
export const INSPECTION_OWNER_SCHEMA='forge.h444-er1-inspection-operator-approval.v2';
export const INSPECTION_SYNTHETIC_REQUEST_SCHEMA='forge.h444-er1-synthetic-handoff-request.v1';
export const INSPECTION_SYNTHETIC_SOURCE=Object.freeze({schema:'forge.h444-er1-generated-synthetic-source.v1',project:'syntheticfixtureonly',snapshotId:'SYNTHETIC-SNAPSHOT',generation:'inside-reviewed-Job'});
const PRIVATE_BASE=dirname(INSPECTION_OPERATOR_OUTPUT);
const REAL_PROFILE='accepted-inspection04-v1',SYNTHETIC_PROFILE='synthetic-handoff-v1',STANDING_PROFILE='accepted-inspection-standing-v1',ONE_SHOT_PROFILE='accepted-inspection09-one-shot-v1';
const ONE_SHOT_PATH='scripts/lib/h444-er1-inspection09-authority.mjs';
let oneShotPreByteControls=null;
export const INSPECTION09_AUTHORITY_PROGRAMS=Object.freeze([ONE_SHOT_PATH,'scripts/lib/h444-er1-inspection08-minimum-audit.mjs','scripts/lib/h444-er1-inspection08-minimum-closure.mjs']);
const STANDING_ORDER='33b9dfa4b31ea27aa25dd19259ed45c5e7bf2fbdba0f6a42cff93248154a25ca';
const SOURCE_PATH=resolve(INSPECTION_OPERATOR_ROOT,'.git/forge-private-evidence/h444-acquisition/managed-owner-supervised-7b72ae06-attempt-02/evidence.h444enc');
const SOURCE_SHA='9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea';
const DEADLINE='2026-12-21T02:23:21.0365844Z';
const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe');
const PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0';
const PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
const SELF=resolve(INSPECTION_OPERATOR_ROOT,'scripts/run-h444-er1-inspection-dispatch.mjs');
const HOST='scripts/lib/h444-er1-confidential-host-observation.ps1';
const DIRECTORY_HELPER='scripts/lib/storage-h444-windows.ps1';
const MODULES=Object.freeze({
 standing:'scripts/lib/h444-er1-standing-inspection-authority.mjs',compiler:'scripts/lib/h444-er1-confidential-supervisor.mjs',slot:'scripts/lib/h444-er1-inventory-slot.mjs',
 slotPolicy:'scripts/lib/h444-er1-inventory-slot-policy.mjs',
 handoff:'scripts/lib/h444-er1-inspection-handoff.mjs',publisher:'scripts/lib/h444-er1-native-evidence-publication.mjs',headroom:'scripts/lib/h444-er1-host-headroom.mjs',
 admission:'scripts/lib/h444-er1-execution-admission.mjs',
});
let observedResourceAdmission=null,resourceAdmissionSanitizer=null;
function resourceAdmissionFacts(){if(observedResourceAdmission===null||resourceAdmissionSanitizer===null)return{};try{return{resourceAdmission:resourceAdmissionSanitizer(observedResourceAdmission)};}catch{return{resourceAdmissionRejected:true};}}
function requireOperatorAdmission(libs,packet,{workload='METADATA_HELPER',phase='dispatch',bindingSha256=packet.operatorProgramSha256}={}){
 resourceAdmissionSanitizer=libs.admission.sanitizeH444ExecutionAdmission;
 try{return observedResourceAdmission=libs.admission.requireH444ExecutionAdmission({phase:workload==='INSPECTION_JOB'?'PRE_LAUNCH':'PRE_HELPER',workload,bindingSha256,authorityWindow:{notBefore:packet.window.notBefore,expiresAt:phase==='dispatch'?packet.window.dispatchBefore:packet.window.expiresAt}});}
 catch(e){if(e instanceof libs.admission.H444AdmissionHoldError)observedResourceAdmission=e.admission;throw e;}
}
// Exact direct imports plus their local transitive imports. These are verified
// as public source bytes before the first dynamic parent import executes.
export const INSPECTION_PARENT_PROGRAMS=Object.freeze([...Object.values(MODULES),
 'scripts/lib/h444-er1-administrative-closure.mjs','scripts/lib/h444-er1-inspection08-late-contract.mjs','scripts/lib/h444-er1-inspection08-late-reform.mjs','scripts/lib/h444-er1-inspection08-late-supervisor-closure.mjs','scripts/lib/h444-er1-metadata-verifier.mjs',
 'scripts/lib/h444-er1-inspection-stage-receipts.mjs','scripts/lib/h444-er1-inventory-rejection.mjs',HOST,DIRECTORY_HELPER]);
const RESOURCES=Object.freeze(['node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js',
 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json','docs/database/certification/storage-full-tail-446.json',
 'docs/database/proposals/h444-quench-public-execute-observation.sql','docs/database/proposals/h444-temporary-role-create.sql',
 'docs/database/proposals/h444-temporary-role-cleanup.sql','supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql',
 'supabase/tests/storage_authentic_predecessor.sql','supabase/tests/storage_successor_hosted_release_contract.sql',
 'scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs']);
const sha=x=>createHash('sha256').update(x).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/,'operator_sha256');
const uuid=v=>assert.match(v??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,'operator_operation');
function data(v){
 const active=new Set(),stack=[{v,leave:false}];let count=0;
 while(stack.length){const e=stack.pop(),x=e.v;if(e.leave){active.delete(x);continue;}
  assert.ok(++count<100000,'bounded_operator_metadata');
  if(x===null||typeof x==='string'||typeof x==='boolean')continue;
  if(typeof x==='number'){assert.ok(Number.isFinite(x));continue;}
  assert.ok(x&&typeof x==='object'&&(Array.isArray(x)||Object.getPrototypeOf(x)===Object.prototype),'operator_JSON_data_only');
  assert.ok(!active.has(x));active.add(x);stack.push({v:x,leave:true});
  const own=Reflect.ownKeys(x);assert.ok(own.every(k=>typeof k==='string'),'operator_symbol_forbidden');
  if(Array.isArray(x))assert.ok(own.length===x.length+1&&Object.keys(x).length===x.length,'operator_dense_array');
  for(const k of own){const d=Object.getOwnPropertyDescriptor(x,k);assert.ok(Object.hasOwn(d,'value'),'operator_accessor_forbidden');
   if(k==='length'&&Array.isArray(x))continue;assert.equal(d.enumerable,true);stack.push({v:d.value,leave:false});}
 }
}
function exact(v,names){data(v);assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype);
 assert.ok(Object.keys(v).length===names.length&&Object.keys(v).sort().every((k,i)=>k===[...names].sort()[i]),'operator_fields');}
function precise(v){const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(v??'');assert.ok(m,'operator_UTC');
 const n=Date.parse(m[1]+'Z');assert.ok(Number.isFinite(n)&&new Date(n).toISOString().slice(0,19)===m[1]);
 return BigInt(n)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));}
const utc=v=>Number(precise(v)/1000000n);
function clock(window,phase,now=new Date()){
 exact(window,['notBefore','dispatchBefore','expiresAt']);const start=precise(window.notBefore),cutoff=precise(window.dispatchBefore),end=precise(window.expiresAt);
 const minute=60000000000n;
 assert.ok(cutoff>start&&cutoff-start<=25n*minute&&end-start<=30n*minute&&end-cutoff>=5n*minute,'operator_original_window');
 const at=precise(now instanceof Date?now.toISOString():now);assert.ok(at>=start&&at<(phase==='dispatch'?cutoff:end),'operator_window_expired');
 assert.ok(end<=precise(DEADLINE),'parent_custody_deadline');return{start:Number(start/1000000n),cutoff:Number(cutoff/1000000n),end:Number(end/1000000n)};
}
function programPath(path){assert.ok(typeof path==='string'&&(/^scripts\/lib\/[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$/.test(path)||RESOURCES.includes(path)),'operator_public_program_path');}
export function inspectionProfileOutput(profile,operationId,attemptOrdinal){
 assert.ok([REAL_PROFILE,SYNTHETIC_PROFILE,STANDING_PROFILE,ONE_SHOT_PROFILE].includes(profile),'closed_inspection_profile');
 if(profile===ONE_SHOT_PROFILE){assert.ok(attemptOrdinal===undefined||attemptOrdinal===null,'one_shot_no_standing_ordinal');return join(PRIVATE_BASE,'accepted-inspection-09');}
 if(profile===REAL_PROFILE)return INSPECTION_OPERATOR_OUTPUT;
 if(profile===STANDING_PROFILE){assert.ok(Number.isSafeInteger(attemptOrdinal)&&attemptOrdinal>=1&&attemptOrdinal<=6,'standing_finite_attempt');return join(PRIVATE_BASE,'accepted-inspection-'+String(attemptOrdinal+4).padStart(2,'0'));}
 uuid(operationId);return join(PRIVATE_BASE,'offline-inspector-'+operationId);
}
export function parseInspectionDispatchArgs(argv){
 assert.ok(Array.isArray(argv));const flags=argv.filter(v=>['--prepare-slot','--dispatch'].includes(v));assert.equal(flags.length,1,'one_operator_phase');
 const phase=flags[0]==='--prepare-slot'?'prepare-slot':'dispatch',values={};let i=0;
 while(i<argv.length){const k=argv[i++];if(k===flags[0])continue;
  assert.ok(['--profile','--operation-id','--attempt-ordinal','--packet','--packet-sha256','--owner-approval-sha256','--approved-package-sha256'].includes(k)&&!Object.hasOwn(values,k)&&i<argv.length,'operator_cli');values[k]=argv[i++];}
 const profile=values['--profile'];assert.ok([REAL_PROFILE,SYNTHETIC_PROFILE,STANDING_PROFILE,ONE_SHOT_PROFILE].includes(profile),'explicit_closed_profile');
 if(profile===ONE_SHOT_PROFILE)hash(values['--approved-package-sha256']);else assert.equal(Object.hasOwn(values,'--approved-package-sha256'),false,'no_new_authority_for_old_profile');
 if(profile!==SYNTHETIC_PROFILE)assert.equal(Object.hasOwn(values,'--operation-id'),false,'real_operation_in_bound_packet_only');else uuid(values['--operation-id']);
 const attemptOrdinal=profile===STANDING_PROFILE?Number(values['--attempt-ordinal']):null;if(profile===STANDING_PROFILE)assert.match(values['--attempt-ordinal']??'',/^[1-6]$/);else assert.equal(Object.hasOwn(values,'--attempt-ordinal'),false);
 hash(values['--packet-sha256']);hash(values['--owner-approval-sha256']);
 const outputDirectory=inspectionProfileOutput(profile,values['--operation-id'],attemptOrdinal);
 const wanted=join(outputDirectory,phase==='prepare-slot'?'slot-preparation-packet.json':'operator-packet.json');
 assert.ok(typeof values['--packet']==='string'&&resolve(values['--packet'])===wanted,'exact_profile_packet_path');
 return Object.freeze({phase,profile,attemptOrdinal,syntheticOperationId:values['--operation-id']??null,outputDirectory,packetPath:wanted,packetSha256:values['--packet-sha256'],ownerApprovalSha256:values['--owner-approval-sha256'],...(profile===ONE_SHOT_PROFILE?{approvedPackageSha256:values['--approved-package-sha256']}:{})});
}
async function oneShotPublicBootstrap(approvedPackageSha256,role){
 const bytes=boundedFile(resolve(INSPECTION_OPERATOR_ROOT,'docs/database/proposals/h444-er1-inspection09-one-shot-package.json'),1048576);assert.equal(sha(bytes),approvedPackageSha256);const pkg=JSON.parse(bytes);
 let total=0;assert.ok(Array.isArray(pkg.sourceBindings.programs)&&pkg.sourceBindings.programs.length<=100);for(const row of pkg.sourceBindings.programs){assert.ok(typeof row.path==='string'&&!row.path.includes('..')&&!/[\\\r\n\0]/.test(row.path)&&(/^(?:scripts|docs\/database|supabase\/tests)\//.test(row.path)||row.path.startsWith('node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/')));hash(row.sha256);const b=boundedFile(resolve(INSPECTION_OPERATOR_ROOT,row.path),row.path.endsWith('/typescript.js')?16777216:2097152);total+=b.length;assert.ok(total<=33554432);assert.equal(sha(b),row.sha256);}
 for(const path of [ONE_SHOT_PATH,'scripts/lib/h444-er1-inspection08-minimum-audit.mjs','scripts/lib/h444-er1-inspection08-minimum-closure.mjs','scripts/lib/h444-er1-inspection08-late-contract.mjs'])assert.ok(pkg.sourceBindings.programs.some(r=>r.path===path),'one_shot_complete_preimport_graph');const module=await import(pathToFileURL(resolve(INSPECTION_OPERATOR_ROOT,ONE_SHOT_PATH)).href);oneShotPreByteControls=await module.verifyInspection09PreByteControls(pkg,role);return pkg;
}
export function validateInspectionOperatorPacket(packet,{phase,profile,syntheticOperationId=null,attemptOrdinal=null,ownerApprovalSha256,operatorProgramSha256,now=new Date()}={}){
 data(packet);assert.ok([REAL_PROFILE,SYNTHETIC_PROFILE,STANDING_PROFILE,ONE_SHOT_PROFILE].includes(profile),'explicit_closed_profile');assert.equal(packet.profile,profile);
 const synthetic=profile===SYNTHETIC_PROFILE;
 const common=['schema','profile','operationId','repositoryCandidate','operatorProgramSha256','ownerApprovalSha256','sourceRoot','outputDirectory',
  'window','operatorPrograms','programClosureSha256','moduleGraphProofSha256','context','limits',...(synthetic?['syntheticSource']:['sourceCipherPath','sourceCiphertextSha256']),...(profile===STANDING_PROFILE?['standingAuthority']:[]),...(profile===ONE_SHOT_PROFILE?['oneShotAuthority']:[])];
 const extra=phase==='dispatch'?['request','expected','recordPaths','executables','slotRecordSha256','requestFileSha256','precheckedReviewSha256','handoffObserver','handoffPublisher','publicationPolicy',...(synthetic?['syntheticMode']:[])]:[];
 exact(packet,[...common,...extra]);assert.ok(['prepare-slot','dispatch'].includes(phase));uuid(packet.operationId);
 if(synthetic)assert.equal(packet.operationId,syntheticOperationId,'synthetic_CLI_operation_binding');
 assert.equal(packet.outputDirectory,inspectionProfileOutput(profile,packet.operationId,attemptOrdinal??packet.standingAuthority?.attemptOrdinal));assert.equal(packet.sourceRoot,INSPECTION_OPERATOR_ROOT);
 assert.equal(packet.schema,phase==='dispatch'?INSPECTION_OPERATOR_SCHEMA:INSPECTION_SLOT_PREPARATION_SCHEMA);
 if(profile===STANDING_PROFILE){const a=packet.standingAuthority,renewed=Object.hasOwn(a,'renewalSha256');exact(a,['orderSha256','sessionSha256','attemptOrdinal','reservationSha256','revisionOrdinal','revisionSha256',...(renewed?['renewalSha256']:[])]);assert.equal(a.orderSha256,STANDING_ORDER);for(const k of ['sessionSha256','reservationSha256','revisionSha256',...(renewed?['renewalSha256']:[])])hash(a[k]);assert.ok(Number.isSafeInteger(a.revisionOrdinal)&&a.revisionOrdinal>=1&&a.revisionOrdinal<=12);if(renewed)assert.ok(a.attemptOrdinal>=2&&a.revisionOrdinal>=2,'renewal_cannot_resume_original05');assert.equal(a.attemptOrdinal,attemptOrdinal??a.attemptOrdinal);inspectionProfileOutput(profile,packet.operationId,a.attemptOrdinal);}
 assert.match(packet.repositoryCandidate,/^[a-f0-9]{40}$/);hash(operatorProgramSha256);hash(ownerApprovalSha256);
 assert.equal(packet.operatorProgramSha256,operatorProgramSha256);assert.equal(packet.ownerApprovalSha256,ownerApprovalSha256);
 if(synthetic)assert.deepEqual(packet.syntheticSource,INSPECTION_SYNTHETIC_SOURCE);
 else{assert.equal(packet.sourceCipherPath,SOURCE_PATH);assert.equal(packet.sourceCiphertextSha256,SOURCE_SHA);}
 hash(packet.programClosureSha256);hash(packet.moduleGraphProofSha256);clock(packet.window,'dispatch',now);
 exact(packet.context,['accountContextSha256','hostContextSha256']);Object.values(packet.context).forEach(hash);
 exact(packet.limits,['memoryBytes','activeProcesses','maximumLogicalCpus']);
 assert.equal(packet.limits.memoryBytes,1073741824);assert.equal(packet.limits.activeProcesses,4);assert.equal(packet.limits.maximumLogicalCpus,3);
 assert.ok(Array.isArray(packet.operatorPrograms)&&packet.operatorPrograms.length>0&&packet.operatorPrograms.length<=100);
 const paths=new Set();for(const p of packet.operatorPrograms){exact(p,['path','sha256']);programPath(p.path);hash(p.sha256);assert.ok(!paths.has(p.path));paths.add(p.path);}
 for(const p of INSPECTION_PARENT_PROGRAMS)assert.ok(paths.has(p),'required_parent_program_pin');
 if(profile===ONE_SHOT_PROFILE){exact(packet.oneShotAuthority,['approvedPackageSha256','grantSha256','issuanceSha256','closureTerminalSha256','creationObservationSha256']);Object.values(packet.oneShotAuthority).forEach(hash);for(const p of INSPECTION09_AUTHORITY_PROGRAMS)assert.ok(paths.has(p),'required_one_shot_authority_program');}
 if(phase==='dispatch'){
  const r=packet.request;data(r);assert.equal(r.schema,synthetic?INSPECTION_SYNTHETIC_REQUEST_SCHEMA:'forge.h444-er1-accepted-dependency-inspection.v1');
  assert.equal(r.evidenceKind,synthetic?'synthetic-offline':'accepted-read-only');
  assert.equal(r.inventoryProfile,'full-source-v2');assert.equal(r.inventoryRepresentation,'lossless-deflate-v1');
  assert.equal(r.operationId,packet.operationId);assert.equal(r.maximumAttempts,1);assert.equal(r.automaticRetries,0);assert.equal(canonical(r.window),canonical(packet.window));
  if(synthetic){assert.deepEqual(r.source,INSPECTION_SYNTHETIC_SOURCE);assert.ok(['inspector-large','inspector-after-write','inspector-inventory-rejected'].includes(packet.syntheticMode),'fixed_synthetic_mode');}
  else{assert.equal(r.source.ciphertextSha256,SOURCE_SHA);assert.equal(r.source.project,'wtvdjndyxegudufrompx');assert.equal(r.source.snapshotId,'00000008-000097FC-1');
   assert.equal(r.source.acquisitionReviewSha256,'60ecc84992da862918b5fad6aae0f9e6e59112956648a45b3909c8932a46aed4');}
  assert.equal(r.candidate,'2205f33d080581bea019728b64e63358b2a769f3');
  assert.ok(typeof r.operator==='string'&&r.operator.length>=3&&typeof r.reviewer==='string'&&r.reviewer.length>=3);assert.notEqual(r.operator,r.reviewer);
  assert.equal(packet.expected.packageSha256,sha(canonical(r)));assert.equal(packet.expected.programClosureSha256,packet.programClosureSha256);assert.equal(packet.expected.moduleGraphProofSha256,packet.moduleGraphProofSha256);
  for(const k of ['packageSha256','custodySha256','riskRenewalSha256','parentCustodySha256','independentReviewSha256','programClosureSha256','moduleGraphProofSha256'])hash(packet.expected[k]);
  if(!synthetic)assert.equal(packet.expected.parentCustodySha256,'1a1f68f0d07a6148244b4ce5259bd6555e9bf6de5ef1563fdd9641c07ac0d11f');
  for(const k of ['accountContextSha256','hostContextSha256'])assert.equal(packet.expected[k],packet.context[k]);
  assert.equal(packet.expected.operator,r.operator);assert.equal(packet.expected.reviewer,r.reviewer);
  assert.ok(Array.isArray(r.programs)&&r.programs.length>0&&r.programs.length<=100);
  assert.deepEqual(r.programs,[...r.programs].sort((a,b)=>a.path.localeCompare(b.path)),'canonical_worker_wire_order');
  const workerPaths=new Set();for(const p of r.programs){exact(p,['path','sha256']);programPath(p.path);hash(p.sha256);assert.ok(!workerPaths.has(p.path)&&paths.has(p.path));workerPaths.add(p.path);assert.equal(packet.operatorPrograms.find(x=>x.path===p.path).sha256,p.sha256);}
  assert.equal(sha(canonical(r.programs)),packet.programClosureSha256,'worker_closure_digest');
  assert.ok(['verified-exclusions','owner-amended-unknown-exposures'].includes(packet.expected.pathControlMode));
  for(const k of packet.expected.pathControlMode==='verified-exclusions'?['syncExclusionProofSha256','backupExclusionProofSha256']:['pathControlAmendmentSha256'])hash(packet.expected[k]);
  assert.equal(packet.executables.node.absolutePath,NODE);assert.equal(packet.executables.node.sha256,NODE_SHA);
  const fixed={bootstrap:'scripts/lib/h444-er1-confidential-worker.mjs',supervisor:'scripts/lib/h444-er1-confidential-supervisor.ps1',
   processor:synthetic?'scripts/lib/h444-er1-confidential-synthetic-worker.mjs':'scripts/lib/h444-er1-confidential-inspection-worker.mjs'};
  for(const[k,path]of Object.entries(fixed)){assert.equal(packet.executables[k].path,path);assert.equal(packet.executables[k].absolutePath,resolve(INSPECTION_OPERATOR_ROOT,path));assert.equal(packet.executables[k].sha256,r.programs.find(p=>p.path===path)?.sha256);}
  for(const k of ['slotRecordSha256','requestFileSha256','precheckedReviewSha256'])hash(packet[k]);
  exact(packet.handoffObserver,['pid','birthAt']);assert.ok(Number.isSafeInteger(packet.handoffObserver.pid)&&packet.handoffObserver.pid>0);utc(packet.handoffObserver.birthAt);
  assert.equal(packet.publicationPolicy,'normal','closed_publication_policy');
  exact(packet.handoffPublisher,['programs','programClosureSha256']);hash(packet.handoffPublisher.programClosureSha256);
  assert.ok(Array.isArray(packet.handoffPublisher.programs)&&packet.handoffPublisher.programs.length>0&&packet.handoffPublisher.programs.length<=100);
  const publisherPaths=new Set();for(const p of packet.handoffPublisher.programs){exact(p,['path','sha256']);hash(p.sha256);
   assert.match(p.path,/^scripts\/(?:lib\/)?[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$/);assert.ok(!publisherPaths.has(p.path));publisherPaths.add(p.path);}
  assert.deepEqual(packet.handoffPublisher.programs,[...packet.handoffPublisher.programs].sort((a,b)=>a.path.localeCompare(b.path)));
  assert.equal(sha(canonical(packet.handoffPublisher.programs)),packet.handoffPublisher.programClosureSha256);
  exact(packet.recordPaths,['parentCustody','custody','riskRenewal','independentReview','moduleGraphProof']);
  assert.equal(packet.recordPaths.parentCustody,join(synthetic?packet.outputDirectory:PRIVATE_BASE,synthetic?'parent-custody.json':'custody-renewal.json'));
  for(const[k,n]of Object.entries({custody:'custody.json',riskRenewal:'risk-renewal.json',independentReview:'core-independent-review.json',moduleGraphProof:'module-graph-proof.json'}))assert.equal(packet.recordPaths[k],join(packet.outputDirectory,n));
 }
 return structuredClone(packet);
}
export function validateInspectionOwnerApproval(owner,packet,{now=new Date(),standingReservation=null,standingSession=null,standingRevision=null,standingEffective=null}={}){
 data(owner);assert.equal(owner.schema,INSPECTION_OWNER_SCHEMA);assert.equal(owner.profile,packet.profile);
 const synthetic=packet.profile===SYNTHETIC_PROFILE;
  let standingOwner=null;
  if(packet.profile===STANDING_PROFILE){
   assert.ok(standingSession,'standing_owner_requires_original_session');
   const renewed=Object.hasOwn(packet.standingAuthority,'renewalSha256');
   if(renewed){hash(packet.standingAuthority.renewalSha256);assert.ok(standingEffective,'standing_renewal_requires_validated_effective_authority');assert.equal(standingEffective.renewalSha256,packet.standingAuthority.renewalSha256);hash(standingEffective.approvalTextSha256);assert.ok(utc(standingEffective.ownerT0)<=+now&&+now<utc(standingEffective.workDeadline));standingOwner=standingEffective;}
   else{assert.equal(standingEffective?.renewalSha256??null,null,'old_packet_cannot_receive_ambient_renewal');standingOwner={ownerT0:'2026-12-16T00:26:58Z',approvalTextSha256:STANDING_ORDER,rawOwnerApprovalText:standingSession.rawOwnerOrderText,ownerApprovalReference:standingSession.ownerApprovalReference};}
   assert.deepEqual(owner.standingAuthority,packet.standingAuthority);assert.equal(owner.standingOwnerT0,standingOwner.ownerT0);assert.equal(owner.standingOrderSha256,STANDING_ORDER);hash(owner.approvedPackageSha256);
  }
 assert.equal(owner.scope,synthetic?'synthetic-offline-handoff':'read-only-dependency-inspection');
 for(const k of ['operationId','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256'])assert.equal(owner[k],packet[k]);
 assert.equal(owner.outputDirectorySha256,sha(packet.outputDirectory));
 if(synthetic){assert.equal(Object.hasOwn(owner,'sourceCiphertextSha256'),false);assert.equal(owner.syntheticSourceDescriptorSha256,sha(canonical(INSPECTION_SYNTHETIC_SOURCE)));}
 else{assert.equal(Object.hasOwn(owner,'syntheticSourceDescriptorSha256'),false);assert.equal(owner.sourceCiphertextSha256,SOURCE_SHA);}
 assert.equal(owner.inventoryProfile,'full-source-v2');assert.equal(owner.inventoryRepresentation,'lossless-deflate-v1');
 assert.equal(owner.maximumAttempts,1);assert.equal(owner.automaticRetries,0);assert.equal(owner.abandonedSlotDisposalApproved,true);
  assert.equal(canonical(owner.window),canonical(packet.window));if(packet.profile===STANDING_PROFILE){assert.equal(owner.ownerApprovalObservedAt,standingOwner.ownerT0);assert.equal(typeof owner.rawOwnerApprovalText,'string');assert.equal(sha(Buffer.from(owner.rawOwnerApprovalText,'utf8')),standingOwner.approvalTextSha256);assert.ok(standingReservation&&standingSession&&standingRevision,'standing_owner_requires_bound_ledger');assert.equal(owner.approvedPackageSha256,standingRevision.packageSha256);assert.equal(owner.rawOwnerApprovalText,standingOwner.rawOwnerApprovalText);assert.equal(owner.ownerApprovalReference,standingOwner.ownerApprovalReference);assert.equal(standingReservation.operationId,packet.operationId);assert.equal(canonical(standingReservation.window),canonical(packet.window));assert.ok(utc(owner.recordedAt)>=utc(standingReservation.reservedAt)&&utc(owner.recordedAt)<=+now&&+now<utc(packet.window.dispatchBefore));}else if(packet.profile===ONE_SHOT_PROFILE)assert.ok(utc(owner.recordedAt)>=utc(packet.window.notBefore)&&utc(owner.recordedAt)<=+now&&+now<utc(packet.window.dispatchBefore));else assert.ok(utc(owner.recordedAt)<=utc(packet.window.notBefore)&&utc(owner.recordedAt)<=+now);
 assert.ok(typeof owner.ownerApprovalReference==='string'&&owner.ownerApprovalReference.length>0&&owner.ownerApprovalReference.length<=512);
 for(const k of ['accountContextSha256','hostContextSha256'])assert.equal(owner[k],packet.context[k]);
 if(packet.request){assert.equal(owner.owner,packet.expected.owner);assert.equal(owner.ownerApprovalReference,packet.expected.ownerApprovalReference);}
 for(const k of ['restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized','externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized'])assert.equal(owner[k],false);
 return true;
}
// Ordered orchestration hook used by pure synthetic mocks and by the actual
// operator below. No observation is promoted before its durable record.
export async function completeInspectionOperatorObservation(observation,{persist,validate,retain,abandon}){
 const recorded=await persist(observation);let valid=false;
 try{valid=await validate(observation);}catch{valid=false;}
 if(observation.receipt?.result?.status==='INSPECTED_WITH_EXPLICIT_HOLDS'){
  // A parsed acknowledgement is never relabelled ABANDONED because another
  // transport/policy observation failed. Uncertainty preserves the final name.
  if(!valid)return{status:'HOLD',recorded,disposition:'ACKNOWLEDGED_FINAL_RETAINED_UNVERIFIED'};
  try{await retain(observation);return{status:'INSPECTED_WITH_EXPLICIT_HOLDS',recorded};}
  catch{return{status:'HOLD',recorded,disposition:'ACKNOWLEDGED_FINAL_RETAINED_UNVERIFIED'};}
 }
 try{const disposition=await abandon(observation);return{status:'HOLD',recorded,disposition};}
 catch{return{status:'HOLD',recorded,disposition:'HOLD_UNVERIFIED'};}
}
function boundedFile(file,max){
 const s=fs.lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'bounded_operator_file');
 assert.equal(fs.realpathSync(file).toLowerCase(),file.toLowerCase(),'operator_file_reparse');return fs.readFileSync(file);
}
function metadata(outputDirectory,name){
 assert.match(name,/^[a-zA-Z0-9-]+\.json$/,'operator_metadata_name');
 const file=join(outputDirectory,name);assert.equal(dirname(file),outputDirectory);
 return boundedFile(file,1048576);
}
function closedEnv(){const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 env.PATH=dirname(NODE)+';C:/WINDOWS/System32;C:/WINDOWS/System32/WindowsPowerShell/v1.0';return env;}
async function child(executable,args,input,{timeoutMs,maxBytes}){
 assert.ok(Buffer.isBuffer(input)&&input.length<=524288&&timeoutMs>0&&timeoutMs<=30*60000);
 return new Promise(done=>{
  const p=spawn(executable,args,{cwd:INSPECTION_OPERATOR_ROOT,env:closedEnv(),windowsHide:true,stdio:['pipe','pipe','pipe']});
  const startedAt=new Date().toISOString();let chunks=[],count=0,stderrBytes=0,killRequested=false,settled=false,killTimer;
  const finish=(actualClose,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(killTimer);
   if(!actualClose){for(const s of[p.stdin,p.stdout,p.stderr])try{s.destroy();}catch{};p.unref();}
   done({pid:p.pid??null,startedAt,finishedAt:new Date().toISOString(),actualClose,code,killRequested,stderrBytes,stdoutBytes:count,output:Buffer.concat(chunks)});};
  const stop=()=>{if(killRequested)return;killRequested=true;try{p.kill();}catch{};killTimer=setTimeout(()=>finish(false,null),1000);};
  const timer=setTimeout(stop,timeoutMs);p.stdin.on('error',stop);p.stdout.on('data',b=>{count+=b.length;if(count>maxBytes)stop();else chunks.push(b);});
  p.stderr.on('data',b=>{stderrBytes+=b.length;stop();});p.on('error',()=>{if(!p.pid)finish(false,null);else stop();});
  p.on('close',code=>finish(true,code));p.stdin.end(input);
 });
}
async function libraries(packet){
 assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath).toLowerCase(),NODE.toLowerCase(),'actual_pinned_operator_runtime');
 assert.equal(sha(boundedFile(NODE,128*1024*1024)),NODE_SHA);assert.equal(sha(boundedFile(PS,4*1024*1024)),PS_SHA);
 assert.equal(execFileSync('C:/Program Files/Git/cmd/git.exe',['rev-parse','HEAD'],{cwd:INSPECTION_OPERATOR_ROOT,env:closedEnv(),timeout:10000,maxBuffer:1024,encoding:'utf8',windowsHide:true}).trim(),packet.repositoryCandidate);
 const actual=new Map();let total=0;
 for(const p of packet.operatorPrograms){programPath(p.path);const b=boundedFile(resolve(INSPECTION_OPERATOR_ROOT,p.path),p.path.endsWith('/typescript.js')?16777216:2097152);
  total+=b.length;assert.ok(total<=32*1024*1024);assert.equal(sha(b),p.sha256);actual.set(p.path,b);}
 for(const p of packet.handoffPublisher?.programs??[]){const b=boundedFile(resolve(INSPECTION_OPERATOR_ROOT,p.path),2097152);assert.equal(sha(b),p.sha256,'prechecked_publisher_source_changed');}
 const loaded={};for(const[k,path]of Object.entries(MODULES))loaded[k]=await import(pathToFileURL(resolve(INSPECTION_OPERATOR_ROOT,path)).href);
 if(packet.profile===ONE_SHOT_PROFILE)loaded.oneShot=await import(pathToFileURL(resolve(INSPECTION_OPERATOR_ROOT,ONE_SHOT_PATH)).href);
 return{...loaded,programBytes:actual};
}
function record(libs,packet,name,value,{beforePublish=()=>{}}={}){
 clock(packet.window,'retention');if(packet.profile===STANDING_PROFILE)libs.standing.assertStandingPacket(packet,{phase:'retention'});
 if(packet.profile===ONE_SHOT_PROFILE)libs.oneShot.assertInspection09Packet(packet,{phase:'retention'});
 return libs.publisher.publishNativeEvidenceJson(packet.outputDirectory,join(packet.outputDirectory,name),value,
  {beforePublish:()=>{clock(packet.window,'retention');if(packet.profile===STANDING_PROFILE)libs.standing.assertStandingPacket(packet,{phase:'retention'});if(packet.profile===ONE_SHOT_PROFILE)libs.oneShot.assertInspection09Packet(packet,{phase:'retention'});beforePublish();}});
}
export function sanitizeInspectionMetadataHelperResult(kind,bytes){
 assert.ok(Buffer.isBuffer(bytes)&&bytes.length<=131072,'bounded_parent_helper_output');
 const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 if(kind==='identity'){
  exact(value,['schema','verified','accountContextSha256','hostContextSha256']);
  assert.equal(value.schema,'forge.h444-er1-windows-context.v1');assert.equal(value.verified,true);
  hash(value.accountContextSha256);hash(value.hostContextSha256);
 }else{
  assert.equal(kind,'verifyFiles');exact(value,['schema','verified','fileCount','accountContextSha256','metadataSha256']);
  assert.equal(value.schema,'forge.h444-er1-file-acl-observation.v1');assert.equal(value.verified,true);
  assert.ok(Number.isSafeInteger(value.fileCount)&&value.fileCount>0&&value.fileCount<=80);
  hash(value.accountContextSha256);hash(value.metadataSha256);
 }
 return Object.freeze(value);
}
function childFacts(result){const {output,...facts}=result;return{...facts,stdoutSha256:sha(output)};}
async function verifyDirectory(libs,packet,phase='dispatch'){
 clock(packet.window,phase);requireOperatorAdmission(libs,packet,{phase});
 const left=utc(phase==='dispatch'?packet.window.dispatchBefore:packet.window.expiresAt)-Date.now();
 const r=await child(PS,['-NoProfile','-NonInteractive','-File',resolve(INSPECTION_OPERATOR_ROOT,DIRECTORY_HELPER),'-Action','Verify','-Directory',packet.outputDirectory],Buffer.alloc(0),
  {timeoutMs:Math.min(10000,left),maxBytes:16384});
 const verifiedOutput=r.output.equals(Buffer.from('VERIFIED'));
 // Failed directory confidentiality verification cannot authorize a write to
 // that directory. Only this prerequisite precedes durable metadata capture.
 assert.ok(r.actualClose&&r.code===0&&!r.killRequested&&r.stderrBytes===0&&verifiedOutput,'parent_directory_unverified');clock(packet.window,phase);
 record(libs,packet,'parent-directory-'+randomUUID()+'.json',{schema:'forge.h444-er1-parent-directory-observation.v1',operationId:packet.operationId,
  ...childFacts(r),verifiedOutput,acceptedInputRead:false});r.output.fill(0);
 clock(packet.window,phase);
}
async function contextHelper(libs,packet,payload){
 clock(packet.window,'dispatch');requireOperatorAdmission(libs,packet);
 assert.ok(['identity','verifyFiles'].includes(payload.action));
 if(payload.action==='verifyFiles')for(const file of payload.paths)assert.equal(dirname(resolve(file)),packet.outputDirectory);
 const result=await child(PS,['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(INSPECTION_OPERATOR_ROOT,HOST)],Buffer.from(JSON.stringify(payload)),
  {timeoutMs:Math.min(10000,utc(packet.window.dispatchBefore)-Date.now()),maxBytes:131072});
 let observed=null;try{observed=sanitizeInspectionMetadataHelperResult(payload.action,result.output);}catch{}
 record(libs,packet,'parent-metadata-'+payload.action+'-'+randomUUID()+'.json',
  {schema:'forge.h444-er1-parent-metadata-child.v1',operationId:packet.operationId,...childFacts(result),observed,shapeRejected:observed===null,acceptedInputRead:false});result.output.fill(0);
 assert.ok(result.actualClose&&result.code===0&&!result.killRequested&&result.stderrBytes===0);
 assert.ok(observed,'parent_identity_shape_rejected');clock(packet.window,'dispatch');return observed;
}
async function aclVerifier(libs,packet,paths,phase='dispatch'){
 // Parent metadata helper is deliberately outside Job; it does not forge the
 // in-Job host-identity API's terminationReceipt.
 clock(packet.window,phase);requireOperatorAdmission(libs,packet,{phase});
 for(const file of paths)assert.equal(dirname(resolve(file)),packet.outputDirectory);
 const left=utc(phase==='dispatch'?packet.window.dispatchBefore:packet.window.expiresAt)-Date.now();
 const r=await child(PS,['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(INSPECTION_OPERATOR_ROOT,HOST)],Buffer.from(JSON.stringify({action:'verifyFiles',paths})),
  {timeoutMs:Math.min(10000,left),maxBytes:131072});
 let value=null;try{value=sanitizeInspectionMetadataHelperResult('verifyFiles',r.output);}catch{}
 record(libs,packet,'parent-file-acl-'+randomUUID()+'.json',{schema:'forge.h444-er1-parent-metadata-child.v1',operationId:packet.operationId,
  ...childFacts(r),observed:value,shapeRejected:value===null,acceptedInputRead:false});r.output.fill(0);
 assert.ok(r.actualClose&&r.code===0&&!r.killRequested&&r.stderrBytes===0);clock(packet.window,phase);
 assert.ok(value,'parent_acl_shape_rejected');assert.equal(value.schema,'forge.h444-er1-file-acl-observation.v1');
 assert.equal(value.verified,true);assert.equal(value.fileCount,paths.length);assert.equal(value.accountContextSha256,packet.context.accountContextSha256);hash(value.metadataSha256);return value;
}
async function prepareSlot(packet,libs){
 clock(packet.window,'dispatch');await verifyDirectory(libs,packet);
 const identity=await contextHelper(libs,packet,{action:'identity'});
 assert.equal(identity.verified,true);for(const k of ['accountContextSha256','hostContextSha256'])assert.equal(identity[k],packet.context[k]);
 const slot=await libs.slot.allocateInventorySlot(packet.outputDirectory,packet.operationId,
  {window:packet.window,verifyFileAcl:paths=>aclVerifier(libs,packet,paths)});
 const observation={schema:'forge.h444-er1-parent-inventory-slot-preparation.v1',operationId:packet.operationId,
  recordedAt:new Date().toISOString(),slot,ownerApprovalSha256:packet.ownerApprovalSha256,operatorProgramSha256:packet.operatorProgramSha256,
  programClosureSha256:packet.programClosureSha256,moduleGraphProofSha256:packet.moduleGraphProofSha256,window:packet.window,
  workerResumed:false,acceptedInputRead:false,certified:false};
 const stored=record(libs,packet,'publication-slot.json',observation);
 return{status:'PARENT_SLOT_PREPARED',operationId:packet.operationId,slotRecordSha256:stored.sha256,acceptedInputRead:false};
}
async function dispatch(packet,libs,packetSha256){
 await verifyDirectory(libs,packet);
 record(libs,packet,'operator-dispatch-intent.json',{schema:'forge.h444-er1-inspection-operator-dispatch-intent.v1',operationId:packet.operationId,
  recordedAt:new Date().toISOString(),operatorPacketSha256:packetSha256,ownerApprovalSha256:packet.ownerApprovalSha256,
  maximumJobLaunches:1,automaticRetries:0,acceptedInputRead:false});
 const r=packet.request,slotBytes=metadata(packet.outputDirectory,'publication-slot.json');assert.equal(sha(slotBytes),packet.slotRecordSha256);
 const slotRecord=JSON.parse(slotBytes);assert.equal(slotRecord.operationId,packet.operationId);assert.equal(canonical(slotRecord.window),canonical(packet.window));
 const slot=libs.slotPolicy.validateInventorySlot(slotRecord.slot,{operationId:packet.operationId,outputDirectorySha256:sha(packet.outputDirectory)});
 assert.equal(canonical(slot),canonical(r.publicationSlot));assert.equal(slotRecord.operatorProgramSha256,packet.operatorProgramSha256);
 assert.equal(slotRecord.ownerApprovalSha256,packet.ownerApprovalSha256);
 const requestBytes=metadata(packet.outputDirectory,'request.json');assert.equal(sha(requestBytes),packet.requestFileSha256);assert.equal(canonical(JSON.parse(requestBytes)),canonical(r));
 assert.equal(fs.existsSync(join(packet.outputDirectory,'launch-binding.json')),false,'one_launch_only');
 // Every static record is checked before the five-minute wait begins.
 for(const name of ['parentCustody','custody','riskRenewal','independentReview','moduleGraphProof']){
  const file=packet.recordPaths[name];assert.match(file,/\.json$/i);
  assert.equal(sha(boundedFile(file,1048576)),packet.expected[name+'Sha256'],'static_record_'+name);
 }
 const coreReview=JSON.parse(boundedFile(packet.recordPaths.independentReview,1048576));
 assert.equal(coreReview.verdict,'APPROVED_READ_ONLY_DEPENDENCY_INSPECTION');assert.equal(coreReview.reviewer,r.reviewer);assert.equal(coreReview.operationId,packet.operationId);
 for(const k of ['packageSha256','custodySha256','riskRenewalSha256','parentCustodySha256','programClosureSha256','moduleGraphProofSha256','pathControlMode'])assert.equal(coreReview[k],packet.expected[k]);
 const gateBytes=metadata(packet.outputDirectory,'prechecked-review.json');assert.equal(sha(gateBytes),packet.precheckedReviewSha256);
 const gate=libs.handoff.parseInspectionHandoffRecord(gateBytes);libs.handoff.validateInspectionPrecheckedReview(gate,packet);
 const handoff=await libs.handoff.waitForInspectionHandoff({packet,packetSha256,gate,rootPid:process.pid,
  io:{exists:name=>fs.existsSync(join(packet.outputDirectory,name)),read:name=>metadata(packet.outputDirectory,name),
   publish:(name,value,options)=>record(libs,packet,name,value,options),
   onWaiting:value=>process.stdout.write(JSON.stringify({status:'ROOT_WAITING_FOR_INDEPENDENT_INSPECTION_REVIEW',...value})+'\n')},
  sleep:delay});
 await verifyDirectory(libs,packet);const currentIdentity=await contextHelper(libs,packet,{action:'identity'});
 for(const k of ['accountContextSha256','hostContextSha256'])assert.equal(currentIdentity[k],packet.context[k]);
 await aclVerifier(libs,packet,[join(packet.outputDirectory,slot.pendingName)]);
 const before=fs.lstatSync(join(packet.outputDirectory,slot.pendingName),{bigint:true});
 assert.ok(before.isFile()&&!before.isSymbolicLink()&&before.size===0n&&before.dev.toString()===slot.deviceId&&before.ino.toString()===slot.inodeId,'same_empty_slot_before_launch');
 assert.equal(fs.existsSync(join(packet.outputDirectory,slot.finalName)),false,'final_absent_before_launch');
 const expected={...packet.expected},programBytes=new Map();
 for(const p of r.programs){assert.ok(libs.programBytes.has(p.path));assert.equal(sha(libs.programBytes.get(p.path)),p.sha256);programBytes.set(p.path,libs.programBytes.get(p.path));}
 const payload=packet.profile===SYNTHETIC_PROFILE
  ?{synthetic:true,mode:packet.syntheticMode,sourceRoot:packet.sourceRoot,outputDirectory:packet.outputDirectory,operationId:packet.operationId,window:packet.window,
    programs:r.programs,moduleGraphProof:JSON.parse(metadata(packet.outputDirectory,'module-graph-proof.json')),publicationSlot:slot}
  :{schema:'forge.h444-er1-inspection-worker-payload.v1',sourceRoot:packet.sourceRoot,requestPath:join(packet.outputDirectory,'request.json'),
    recordPaths:packet.recordPaths,sourceCipherPath:packet.sourceCipherPath,outputDirectory:packet.outputDirectory,expected};
 const binding={candidate:r.candidate,operationId:r.operationId,maximumAttempts:1,automaticRetries:0,sourceRoot:packet.sourceRoot,evidenceKind:r.evidenceKind,
  packageSha256:expected.packageSha256,independentReviewSha256:expected.independentReviewSha256,programClosureSha256:expected.programClosureSha256,
  moduleGraphProofSha256:expected.moduleGraphProofSha256,window:packet.window,programs:r.programs,executables:packet.executables,limits:packet.limits,payload};
 const compiled=libs.compiler.compileConfidentialWorkerRequest(binding,programBytes);
 let outcome;
 try{
 requireOperatorAdmission(libs,packet,{workload:'INSPECTION_JOB',bindingSha256:compiled.sha256});
 record(libs,packet,'launch-binding.json',{schema:'forge.h444-er1-inspection-launch-binding.v2',operationId:packet.operationId,recordedAt:new Date().toISOString(),
  requestSha256:compiled.sha256,operatorPacketSha256:packetSha256,independentReviewSha256:expected.independentReviewSha256,publicationSlotRecordSha256:packet.slotRecordSha256,liveReviewSha256:handoff.reviewSha256,reviewPublicationSha256:handoff.publicationSha256,parentAcceptanceReceiptSha256:handoff.acceptedReceiptSha256,parentWaitingAt:handoff.waiting.parentWaitingAt,parentAcceptedAt:handoff.parentAcceptedAt,reviewPublishedAt:handoff.publication.linkCompletedAt,binding,acceptedInputRead:false,certified:false});
 clock(packet.window,'dispatch');if(packet.profile===STANDING_PROFILE)libs.standing.assertStandingPacket(packet);if(packet.profile===ONE_SHOT_PROFILE)libs.oneShot.assertInspection09Packet(packet);libs.handoff.validateInspectionLiveReview(handoff.review,handoff.publication,handoff.waiting,{packet,gate,waitingReceiptSha256:handoff.waitingReceiptSha256,reviewSha256:handoff.reviewSha256,now:new Date()});requireOperatorAdmission(libs,packet,{workload:'INSPECTION_JOB',bindingSha256:compiled.sha256});
 outcome=await child(PS,compiled.powershellArguments,compiled.bytes,{timeoutMs:utc(packet.window.expiresAt)-Date.now(),maxBytes:16384});}
 finally{compiled.bytes.fill(0);}
 let receipt=null;try{receipt=libs.compiler.sanitizeConfidentialSupervisorReceipt(JSON.parse(outcome.output.toString('utf8')));}catch{}
 const observation={schema:'forge.h444-er1-accepted-inspection-supervisor-observation.v2',operationId:packet.operationId,
  startedAt:outcome.startedAt,finishedAt:outcome.finishedAt,supervisorPid:outcome.pid,actualSupervisorClose:outcome.actualClose,
  exitCode:outcome.code,killRequested:outcome.killRequested,stderrBytes:outcome.stderrBytes,stdoutBytes:outcome.stdoutBytes,
  stdoutSha256:sha(outcome.output),strictPublicReceiptParsed:receipt!==null,receipt,acceptedRequestSha256:compiled.sha256,
  independentReviewSha256:expected.independentReviewSha256,sourceGitRevision:packet.repositoryCandidate,restored:false,certified:false};
 outcome.output.fill(0);let observationSha;
 const completed=await completeInspectionOperatorObservation(observation,{
  persist:async value=>{const stored=record(libs,packet,'supervisor-observation.json',value);observationSha=stored.sha256;return stored;},
  validate:async value=>{
   assert.ok(value.actualSupervisorClose&&value.exitCode===0&&!value.killRequested&&value.stderrBytes===0&&value.receipt);
   libs.compiler.validateConfidentialJobReceipt(value.receipt,binding);
   assert.ok(Number.isSafeInteger(value.receipt.drainCheckCount)&&value.receipt.drainCheckCount<=16);
   return true;
  },
  retain:async value=>{
   clock(packet.window,'retention');const final=fs.lstatSync(join(packet.outputDirectory,slot.finalName),{bigint:true});
   assert.ok(final.isFile()&&!final.isSymbolicLink()&&final.dev.toString()===slot.deviceId&&final.ino.toString()===slot.inodeId&&final.size>0n&&final.size<=BigInt(32*1024*1024+65536));
   assert.equal(fs.existsSync(join(packet.outputDirectory,slot.pendingName)),false);
   await aclVerifier(libs,packet,[join(packet.outputDirectory,slot.finalName)],'retention');
   record(libs,packet,'retained-inventory-metadata.json',{schema:'forge.h444-er1-retained-inventory-metadata.v1',operationId:packet.operationId,
    observedAt:new Date().toISOString(),deviceId:final.dev.toString(),inodeId:final.ino.toString(),bytes:final.size.toString(),
    encryptedInventorySha256:value.receipt.result.encryptedInventorySha256,contentHashObservedBy:'reviewed-in-Job-worker-only',
    parentContentRead:false,finalRetained:true,certified:false});
  },
  abandon:async value=>{
   assert.equal(value.actualSupervisorClose,true,'actual_owned_supervisor_close_required');
   // Validate affinity and every actual Job bound again independently of the
   // failed success policy. A different/malformed receipt cannot be rebound to
   // this operation merely by copying its Job0 fields into a slot receipt.
   libs.compiler.validateConfidentialJobReceipt(value.receipt,binding);
   const result=await libs.slot.cleanupInventorySlot(packet.outputDirectory,slot,{publicationDisposition:'ABANDONED',window:packet.window,
    verifyFileAcl:paths=>aclVerifier(libs,packet,paths,'retention'),
    terminationReceipt:{schema:'forge.h444-er1-inventory-slot-job-zero.v1',operationId:packet.operationId,observation:'actual-close',
     activeProcessesAtClose:value.receipt?.activeProcessesAtClose,workerExitObserved:value.receipt?.workerExitObserved,
     actualSupervisorClose:value.actualSupervisorClose,gateOpened:value.receipt?.gateOpened,terminationVerified:value.receipt?.terminationVerified,
     observedAt:value.finishedAt,observationSha256:observationSha}});
   record(libs,packet,'abandoned-slot-cleanup.json',{...result,observedAt:new Date().toISOString(),observationSha256:observationSha});return result.status;
  }});
 record(libs,packet,'operator-disposition.json',{schema:'forge.h444-er1-inspection-operator-disposition.v1',operationId:packet.operationId,
  status:completed.status,observationSha256:observationSha,cleanupStatus:completed.disposition??'ACKNOWLEDGED_FINAL_RETAINED',
  observedAt:new Date().toISOString(),automaticRetries:0,restored:false,certified:false});
 return{status:completed.status,operationId:packet.operationId,observationSha256:observationSha,
  cleanupStatus:completed.disposition??'ACKNOWLEDGED_FINAL_RETAINED',automaticRetries:0,restored:false,certified:false};
}
export async function mainInspectionDispatch(argv=process.argv.slice(2)){
 observedResourceAdmission=null;resourceAdmissionSanitizer=null;
 const args=parseInspectionDispatchArgs(argv);if(args.profile===ONE_SHOT_PROFILE)await oneShotPublicBootstrap(args.approvedPackageSha256,args.phase==='prepare-slot'?'operator-slot':'operator-dispatch');
 const raw=metadata(args.outputDirectory,basename(args.packetPath));assert.equal(sha(raw),args.packetSha256,'operator_packet_changed');
 assert.equal(resolve(fileURLToPath(import.meta.url)),SELF);const operatorProgramSha256=sha(boundedFile(SELF,2*1024*1024));
 const packet=validateInspectionOperatorPacket(JSON.parse(raw),{...args,operatorProgramSha256});
 if(args.profile===ONE_SHOT_PROFILE)assert.equal(packet.oneShotAuthority.approvedPackageSha256,args.approvedPackageSha256);
 const ownerBytes=metadata(args.outputDirectory,'owner-approval.json');assert.equal(sha(ownerBytes),args.ownerApprovalSha256);
 if(packet.profile!==STANDING_PROFILE)validateInspectionOwnerApproval(JSON.parse(ownerBytes),packet);
 const libs=await libraries(packet);
 if(packet.profile===ONE_SHOT_PROFILE){const observed=libs.oneShot.assertInspection09Packet(packet);libs.oneShot.validateInspection09Owner(JSON.parse(ownerBytes),packet,observed);}
 if(packet.profile===STANDING_PROFILE){const observed=libs.standing.assertStandingPacket(packet);const approvedOwner=JSON.parse(ownerBytes);validateInspectionOwnerApproval(approvedOwner,packet,{standingReservation:observed.reservation,standingSession:observed.session,standingRevision:observed.revision,standingEffective:observed.effective});assert.equal(approvedOwner.approvedPackageSha256,observed.revision.packageSha256);assert.equal(approvedOwner.rawOwnerApprovalText,observed.effective.rawOwnerApprovalText);assert.ok(utc(approvedOwner.recordedAt)>=utc(observed.reservation.reservedAt));}
 // The first successful fixed-helper directory verification establishes the
 // private metadata writer precondition. Later failure records are best effort
 // within the unchanged original expiry; failures never trigger a second Job.
 await verifyDirectory(libs,packet);
 try{return await (args.phase==='prepare-slot'?prepareSlot(packet,libs):dispatch(packet,libs,args.packetSha256));}
 catch(error){
  let slotDescriptor=null;
  if(args.phase==='prepare-slot'&&error?.slotDescriptor){try{slotDescriptor=libs.slotPolicy.validateInventorySlot(error.slotDescriptor,
   {operationId:packet.operationId,outputDirectorySha256:sha(packet.outputDirectory)});}catch{}}
  let holdRecorded=false;
  try{record(libs,packet,'operator-phase-hold-'+randomUUID()+'.json',{schema:'forge.h444-er1-inspection-operator-hold.v1',operationId:packet.operationId,
   phase:args.phase,observedAt:new Date().toISOString(),slotDescriptor,unknownSlotMayExist:args.phase==='prepare-slot'&&slotDescriptor===null,
   acceptedContentStage:'UNOBSERVED',profile:packet.profile,...resourceAdmissionFacts(),automaticRetries:0,restored:false,certified:false});holdRecorded=true;}catch{}
  return{schema:'forge.h444-er1-inspection-operator-result.v1',status:'HOLD',operationId:packet.operationId,
   reason:'OPERATOR_PREPARATION_OR_DISPATCH_REJECTED',holdRecorded,...resourceAdmissionFacts(),automaticRetries:0,restored:false,certified:false};
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 mainInspectionDispatch().then(result=>{process.stdout.write(JSON.stringify({...result,...(oneShotPreByteControls?{preByteControls:oneShotPreByteControls}:{})})+'\n');if(result.status==='HOLD')process.exitCode=1;})
 .catch(error=>{process.stdout.write(JSON.stringify({schema:'forge.h444-er1-inspection-operator-result.v1',status:'HOLD',reason:'OPERATOR_PREPARATION_OR_DISPATCH_REJECTED',...resourceAdmissionFacts(),...(oneShotPreByteControls||error?.preByteFacts?{preByteControls:oneShotPreByteControls??error.preByteFacts}:{}),automaticRetries:0,restored:false,certified:false})+'\n');process.exitCode=1;});
}
