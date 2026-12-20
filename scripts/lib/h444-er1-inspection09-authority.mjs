// One new inspection09 authority profile. Pure validators do not perform IO.
// The runtime reader below is called only by an explicitly approved future
// operator; importing this module never observes private files or creates work.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,openSync,fstatSync,closeSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {types} from 'node:util';
import {spawn} from 'node:child_process';
import {freemem} from 'node:os';
import {performance} from 'node:perf_hooks';
import {validateAuditHeldResult,validateAuditParentReceipt} from './h444-er1-inspection08-minimum-audit.mjs';

export const INSPECTION09_PROFILE='accepted-inspection09-one-shot-v1';
export const INSPECTION09_BASE=resolve('D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
export const INSPECTION09_OUTPUT=join(INSPECTION09_BASE,'accepted-inspection-09');
export const INSPECTION09_PACKAGE_PATH=resolve('D:/nursery/nursery/docs/database/proposals/h444-er1-inspection09-one-shot-package.json');
export const INSPECTION09_SOURCE_SHA256='9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea';
export const INSPECTION09_RETENTION='2026-12-21T02:23:21.0365844Z';
export const INSPECTION09_SOURCE_NOT_AFTER='2026-12-20T20:50:28Z';
export const INSPECTION09_RECORDING_NOT_AFTER='2026-12-20T21:50:28Z';
export const INSPECTION09_FILES=Object.freeze({grant:'inspection09-one-shot-grant.json',issuance:'inspection09-one-shot-issuance.json',
 precreationReview:'inspection09-one-shot-precreation-review.json',creation:'inspection09-one-shot-directory-created.json',
 closureTerminal:'inspection08-minimum-independent-terminal.json',closureReview:'inspection08-minimum-independent-review.json',
 closureResult:'inspection08-minimum-audit-result.json',closureParent:'inspection08-minimum-audit-parent.json'});
export const INSPECTION09_FLAGS=Object.freeze(['restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized','externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized']);
const SHA=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const inspection09Sha=value=>createHash('sha256').update(value).digest('hex');
export const inspection09Canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function data(value){const active=new Set();let count=0;function walk(v){assert.ok(++count<=100000,'inspection09_bounded_metadata');
 if(v===null||typeof v==='string'||typeof v==='boolean')return;if(typeof v==='number'){assert.ok(Number.isFinite(v));return;}
 assert.ok(v&&typeof v==='object'&&!types.isProxy(v)&&(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype),'inspection09_plain_data');
 assert.ok(!active.has(v),'inspection09_no_cycle');active.add(v);const names=Reflect.ownKeys(v);assert.ok(names.every(k=>typeof k==='string'));
 if(Array.isArray(v)){assert.equal(names.length,v.length+1);for(let i=0;i<v.length;i++)assert.ok(Object.hasOwn(v,String(i)));}
 for(const k of names){const d=Object.getOwnPropertyDescriptor(v,k);assert.ok(Object.hasOwn(d,'value'));if(Array.isArray(v)&&k==='length')continue;assert.equal(d.enumerable,true);walk(d.value);}active.delete(v);
 }walk(value);}
function exact(value,keys){data(value);assert.ok(value&&Object.getPrototypeOf(value)===Object.prototype);assert.deepEqual(Object.keys(value).sort(),[...keys].sort(),'inspection09_exact_fields');}
function hash(value){assert.match(value??'',SHA,'inspection09_sha256');}
export function inspection09Time(value){const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(value??'');assert.ok(m,'inspection09_UTC');
 const base=Date.parse(m[1]+'Z');assert.ok(Number.isFinite(base)&&new Date(base).toISOString().slice(0,19)===m[1]);return BigInt(base)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));}
const stamp=value=>value instanceof Date?value.toISOString():value;
export function guardInspection09Window(window,now=new Date(),phase='dispatch'){
 exact(window,['notBefore','dispatchBefore','expiresAt']);assert.ok(['dispatch','retention'].includes(phase));
 const a=inspection09Time(window.notBefore),b=inspection09Time(window.dispatchBefore),c=inspection09Time(window.expiresAt),at=inspection09Time(stamp(now));
 assert.ok(b>a&&b-a<=1500000000000n&&c-a<=1800000000000n&&c-b>=300000000000n,'inspection09_unchanged_30_25_5_bounds');
 assert.ok(c<=inspection09Time(INSPECTION09_RETENTION),'inspection09_parent_retention_not_extended');
 assert.ok(at>=a&&at<(phase==='dispatch'?b:c),'inspection09_original_window_closed');return true;
}
export function parseInspection09Record(bytes){assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=1048576,'inspection09_bounded_record');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),value=JSON.parse(text);data(value);assert.equal(text,JSON.stringify(value,null,2)+'\n','inspection09_unambiguous_JSON');return value;}
export function validateInspection09Grant(grant,{approvedPackageSha256,now=new Date(),phase='dispatch'}={}){
 exact(grant,['schema','profile','approvedPackageSha256','rawOwnerApprovalText','ownerApprovalTextSha256','ownerApprovalObservedAt','ownerApprovalReference',
 'recordedAt','sourceCiphertextSha256','inspectionOrdinal','maximumAttempts','automaticRetries','residualRiskTermsSha256','pathControlMode','sourceIntakeNotAfter','recordingNotAfter','parentRetentionNotAfter',...INSPECTION09_FLAGS]);
 assert.equal(grant.schema,'forge.h444-er1.inspection09-one-shot-grant.v1');assert.equal(grant.profile,INSPECTION09_PROFILE);hash(approvedPackageSha256);assert.equal(grant.approvedPackageSha256,approvedPackageSha256);
 assert.equal(typeof grant.rawOwnerApprovalText,'string');assert.ok(Buffer.byteLength(grant.rawOwnerApprovalText)>0&&Buffer.byteLength(grant.rawOwnerApprovalText)<=32768);hash(grant.ownerApprovalTextSha256);assert.equal(inspection09Sha(Buffer.from(grant.rawOwnerApprovalText)),grant.ownerApprovalTextSha256);
 assert.ok(grant.rawOwnerApprovalText.toLowerCase().includes(approvedPackageSha256),'inspection09_new_owner_text_names_exact_package');
 assert.equal(typeof grant.ownerApprovalReference,'string');assert.ok(grant.ownerApprovalReference.length>0&&grant.ownerApprovalReference.length<=512);
 const approved=inspection09Time(grant.ownerApprovalObservedAt),recorded=inspection09Time(grant.recordedAt),at=inspection09Time(stamp(now));assert.ok(approved<=recorded&&recorded<=at&&at<inspection09Time(INSPECTION09_RETENTION),'inspection09_actual_owner_approval_required');
 assert.ok(['dispatch','retention'].includes(phase));const sourceEnd=inspection09Time(grant.sourceIntakeNotAfter),recordingEnd=inspection09Time(grant.recordingNotAfter);assert.ok(approved<sourceEnd&&sourceEnd<=recordingEnd&&recordingEnd<=inspection09Time(INSPECTION09_RETENTION));assert.ok(at<(phase==='dispatch'?sourceEnd:recordingEnd),'inspection09_explicit_fresh_grant_clock');
 assert.equal(grant.sourceIntakeNotAfter,INSPECTION09_SOURCE_NOT_AFTER);assert.equal(grant.recordingNotAfter,INSPECTION09_RECORDING_NOT_AFTER);
 assert.equal(grant.sourceCiphertextSha256,INSPECTION09_SOURCE_SHA256);assert.equal(grant.inspectionOrdinal,9);assert.equal(grant.maximumAttempts,1);assert.equal(grant.automaticRetries,0);
 assert.equal(grant.residualRiskTermsSha256,'182931a1e49c202c569162c6acd175d951898bd71a4a0a8d716e5c7acbd54b7d');assert.equal(grant.pathControlMode,'owner-amended-unknown-exposures');assert.equal(grant.parentRetentionNotAfter,INSPECTION09_RETENTION);INSPECTION09_FLAGS.forEach(k=>assert.equal(grant[k],false));return grant;
}
export function validateInspection09Issuance(issuance,grant,{grantSha256,approvedPackageSha256,closureTerminalSha256,now=new Date(),phase='dispatch'}={}){
 exact(issuance,['schema','profile','approvedPackageSha256','grantSha256','closureTerminalSha256','operationId','namespace','window','issuedAt','repositoryCandidate','sourceBindingSha256','programClosureSha256','moduleGraphProofSha256','operatorProgramSha256','context','maximumAttempts','automaticRetries','priorInspection08Disposition','certified']);
 validateInspection09Grant(grant,{approvedPackageSha256,now,phase});for(const k of ['grantSha256','closureTerminalSha256','sourceBindingSha256','programClosureSha256','moduleGraphProofSha256','operatorProgramSha256'])hash(issuance[k]);hash(grantSha256);hash(closureTerminalSha256);
 assert.equal(issuance.schema,'forge.h444-er1.inspection09-one-shot-issuance.v1');assert.equal(issuance.profile,INSPECTION09_PROFILE);assert.equal(issuance.approvedPackageSha256,approvedPackageSha256);assert.equal(issuance.grantSha256,grantSha256);assert.equal(issuance.closureTerminalSha256,closureTerminalSha256);
 assert.match(issuance.operationId??'',UUID);assert.equal(issuance.namespace,'accepted-inspection-09');assert.match(issuance.repositoryCandidate??'',/^[a-f0-9]{40}$/);
 exact(issuance.context,['accountContextSha256','hostContextSha256']);Object.values(issuance.context).forEach(hash);
 assert.equal(issuance.maximumAttempts,1);assert.equal(issuance.automaticRetries,0);assert.equal(issuance.priorInspection08Disposition,'HOLD_LATE_PRESERVED');assert.equal(issuance.certified,false);
 guardInspection09Window(issuance.window,now,phase);const issued=inspection09Time(issuance.issuedAt),start=inspection09Time(issuance.window.notBefore);
 assert.ok(inspection09Time(issuance.window.dispatchBefore)<=inspection09Time(grant.sourceIntakeNotAfter)&&inspection09Time(issuance.window.expiresAt)<=inspection09Time(grant.recordingNotAfter),'inspection09_operation_inside_explicit_owner_clocks');
 assert.ok(issued>=inspection09Time(grant.recordedAt)&&issued<=start&&start-issued<=300000000000n&&issued<=inspection09Time(stamp(now)),'inspection09_one_fresh_issuance_after_approval');return issuance;
}
export function validateInspection09PacketAuthority(packet,{grant,issuance,closureTerminalSha256,now=new Date(),phase='dispatch',preparation=false}={}){
 data(packet);assert.equal(packet.profile,INSPECTION09_PROFILE);exact(packet.oneShotAuthority,['approvedPackageSha256','grantSha256','issuanceSha256','closureTerminalSha256',...(preparation?[]:['creationObservationSha256'])]);
 const a=packet.oneShotAuthority;Object.values(a).forEach(hash);assert.equal(a.grantSha256,inspection09Sha(Buffer.from(JSON.stringify(grant,null,2)+'\n')));assert.equal(a.issuanceSha256,inspection09Sha(Buffer.from(JSON.stringify(issuance,null,2)+'\n')));
 validateInspection09Issuance(issuance,grant,{...a,closureTerminalSha256,now,phase});assert.equal(a.closureTerminalSha256,closureTerminalSha256);
 assert.equal(packet.outputDirectory,INSPECTION09_OUTPUT);assert.equal(packet.operationId,issuance.operationId);assert.deepEqual(packet.window,issuance.window);assert.deepEqual(packet.context,issuance.context);
 for(const k of ['repositoryCandidate','programClosureSha256','moduleGraphProofSha256','operatorProgramSha256'])assert.equal(packet[k],issuance[k],'inspection09_packet_'+k);
 if(packet.request){assert.equal(packet.request.source.ciphertextSha256,INSPECTION09_SOURCE_SHA256);assert.equal(packet.request.maximumAttempts,1);assert.equal(packet.request.automaticRetries,0);}return{grant,issuance};
}
export function validateInspection09PrecreationReview(review,packet,observed,{creatorProgramSha256,nativeCreatorProgramSha256,now=new Date()}={}){
 exact(review,['schema','reviewAgent','verdict','reviewedAt','approvedPackageSha256','grantSha256','issuanceSha256','closureTerminalSha256','creatorProgramSha256','nativeCreatorProgramSha256','context','namespaceUnused','currentHostControlsVerified','certified']);
 assert.equal(review.schema,'forge.h444-er1.inspection09-precreation-review.v1');assert.equal(review.reviewAgent,'/root/final_stage_review');assert.equal(review.verdict,'APPROVED_EXACT_PROTECTED_09_CREATION');
 for(const k of ['approvedPackageSha256','grantSha256','issuanceSha256','closureTerminalSha256'])assert.equal(review[k],packet.oneShotAuthority[k]);
 hash(creatorProgramSha256);hash(nativeCreatorProgramSha256);assert.equal(review.creatorProgramSha256,creatorProgramSha256);assert.equal(review.nativeCreatorProgramSha256,nativeCreatorProgramSha256);assert.deepEqual(review.context,packet.context);
 assert.equal(review.namespaceUnused,true);assert.equal(review.currentHostControlsVerified,true);assert.equal(review.certified,false);assert.ok(inspection09Time(review.reviewedAt)>=inspection09Time(observed.issuance.issuedAt)&&inspection09Time(review.reviewedAt)<=inspection09Time(stamp(now)));return review;
}
export function validateInspection09PackageBinding(pkg,packet,issuance){
 data(pkg);assert.equal(pkg.schema,'forge.h444-er1.inspection09-one-shot-package.v1');assert.equal(pkg.profile,INSPECTION09_PROFILE);
 assert.equal(pkg.operationId,null);assert.equal(pkg.window,null);assert.equal(pkg.authorityIssued,false);assert.equal(pkg.certified,false);
 assert.equal(pkg.inspectionOrdinal,9);assert.equal(pkg.namespace,'accepted-inspection-09');assert.equal(pkg.sourceCiphertextSha256,INSPECTION09_SOURCE_SHA256);assert.equal(pkg.retentionNotAfter,INSPECTION09_RETENTION);
 assert.equal(pkg.maximumAttempts,1);assert.equal(pkg.automaticRetries,0);INSPECTION09_FLAGS.forEach(k=>assert.equal(pkg[k],false));
 const bindings=pkg.sourceBindings;data(bindings);assert.ok(bindings&&Object.getPrototypeOf(bindings)===Object.prototype);
 assert.equal(bindings.programClosureSha256,packet.programClosureSha256);assert.equal(bindings.moduleGraphProofSha256,packet.moduleGraphProofSha256);
 assert.equal(bindings.operatorProgramSha256,packet.operatorProgramSha256);assert.deepEqual(bindings.operatorPrograms,packet.operatorPrograms);
 if(packet.request)assert.deepEqual(bindings.workerPrograms,packet.request.programs);if(packet.handoffPublisher)assert.deepEqual(bindings.publisherPrograms,packet.handoffPublisher.programs);
 if(packet.publisherPrograms)assert.deepEqual(bindings.publisherPrograms,packet.publisherPrograms);if(packet.observerPrograms)assert.deepEqual(bindings.observerPrograms,packet.observerPrograms);
 assert.equal(pkg.sourceBindingSha256,inspection09Sha(inspection09Canonical(bindings)),'inspection09_canonical_source_binding');
 assert.equal(pkg.sourceBindingSha256,issuance.sourceBindingSha256);return pkg;
}
export function validateMinimum08IndependentTerminal({terminalBytes,reviewBytes,resultBytes,parentObservationBytes},{approvedAuditPackageSha256,now=new Date()}={}){
 const terminal=parseInspection09Record(terminalBytes),review=parseInspection09Record(reviewBytes),result=parseInspection09Record(resultBytes),parent=parseInspection09Record(parentObservationBytes);
 validateAuditHeldResult(result);
 const digests={resultSha256:inspection09Sha(resultBytes),parentObservationSha256:inspection09Sha(parentObservationBytes),independentReviewSha256:inspection09Sha(reviewBytes)};
 exact(terminal,['schema','status','operationId','approvedAuditPackageSha256',...Object.keys(digests),'recordedAt','administrativeTimeliness','originalStatus','originalTimeliness','originalTimelyClosureCertified','originalJobZeroVerified','certified']);
 exact(review,['schema','reviewAgent','verdict','operationId','approvedAuditPackageSha256','auditOwnerSha256','amendmentSha256','resultSha256','parentObservationSha256','reviewedAt','currentCessationSupported','independentProtectedMetadataVerification','publicationRawHashVerified','publicationIdentityVerified','originalStatus','originalTimeliness','originalTimelyClosureCertified','originalJobZeroVerified','certified']);
 assert.equal(terminal.schema,'forge.inspection08.minimum-audit-independent-terminal.v1');assert.equal(terminal.status,'CURRENT_CESSATION_INDEPENDENTLY_ACCEPTED');
 assert.equal(review.schema,'forge.inspection08.minimum-audit-independent-review.v1');assert.equal(review.reviewAgent,'/root/final_stage_review');assert.equal(review.verdict,'CURRENT_CESSATION_SUPPORTED_ORIGINAL_HOLD_LATE_PRESERVED');
 hash(approvedAuditPackageSha256);for(const v of [terminal,review,result])assert.equal(v.approvedAuditPackageSha256??v.packageSha256,approvedAuditPackageSha256);
 for(const[k,h]of Object.entries(digests))assert.equal(terminal[k],h);for(const k of ['resultSha256','parentObservationSha256'])assert.equal(review[k],digests[k]);
 assert.equal(review.currentCessationSupported,true);assert.equal(review.independentProtectedMetadataVerification,true);assert.equal(review.publicationRawHashVerified,true);assert.equal(review.publicationIdentityVerified,true);
 for(const v of [terminal,review,result]){assert.equal(v.originalStatus,'HOLD');assert.equal(v.originalTimeliness,'LATE');assert.equal(v.certified,false);}
 for(const v of [terminal,review]){assert.equal(v.originalTimelyClosureCertified,false);assert.equal(v.originalJobZeroVerified,null);}
 assert.equal(result.schema,'forge.inspection08.minimum-audit-held-result.v1');assert.equal(result.generatedOnly,false);assert.equal(result.allObservationHelpersActuallyClosed,true);assert.equal(result.publisherOwnCloseClaimed,false);assert.equal(result.standingGateCleared,false);assert.equal(result.authenticDispatchAuthorized,false);
 assert.equal(review.auditOwnerSha256,result.ownerSha256);assert.equal(review.amendmentSha256,result.amendmentSha256);
 assert.match(result.operationId??'',UUID);assert.equal(terminal.operationId,result.operationId);assert.equal(review.operationId,result.operationId);
 exact(parent,['schema','collectorReceiptBase64','collectorReceiptSha256','launcher']);assert.equal(parent.schema,'forge.inspection08.minimum-audit-parent-observation.v1');
 const collectorBytes=Buffer.from(parent.collectorReceiptBase64,'base64');assert.ok(collectorBytes.length>0&&collectorBytes.length<=1048576);assert.equal(collectorBytes.toString('base64'),parent.collectorReceiptBase64);assert.equal(inspection09Sha(collectorBytes),parent.collectorReceiptSha256);
 const collector=parseInspection09Record(collectorBytes);validateAuditParentReceipt(collector,result,digests.resultSha256,resultBytes.length);
 const x=parent.launcher;exact(x,['pid','startedAt','finishedAt','actualClose','code','signal','killRequested','stdoutBytes','stderrBytes','stdoutEnded','stderrEnded','stdoutSha256']);assert.ok(Number.isSafeInteger(x.pid)&&x.pid>0);
 for(const k of ['actualClose','stdoutEnded','stderrEnded'])assert.equal(x[k],true);assert.equal(x.code,0);assert.equal(x.signal,null);assert.equal(x.killRequested,false);assert.equal(x.stderrBytes,0);assert.equal(x.stdoutBytes,collectorBytes.length);assert.equal(x.stdoutSha256,parent.collectorReceiptSha256);
 const end=inspection09Time(result.window.cleanupEndsAt),recordingEnd=inspection09Time(result.window.recordingNotAfter),closed=inspection09Time(x.finishedAt),reviewed=inspection09Time(review.reviewedAt),recorded=inspection09Time(terminal.recordedAt),at=inspection09Time(stamp(now));
 assert.ok(inspection09Time(x.startedAt)<=inspection09Time(collector.startedAt)&&inspection09Time(collector.finishedAt)<=closed&&closed<=end&&closed<=reviewed&&reviewed<=recorded&&recorded<=at&&recorded<=recordingEnd&&recordingEnd<=inspection09Time(INSPECTION09_RETENTION),'inspection08_actual_closure_and_separate_recording_clock');
 assert.equal(terminal.administrativeTimeliness,recorded>end?'LATE_ADMIN':'ON_TIME','inspection08_actual_administrative_timeliness');
 return{terminal,terminalSha256:inspection09Sha(terminalBytes),review,result,parent};
}
export function assertInspection09Packet(packet,{now=new Date(),phase='dispatch',readRecord=readInspection09Record,readPackageBytes=()=>readInspection09BoundedFile(INSPECTION09_PACKAGE_PATH),preparation=false}={}){
 data(packet);assert.equal(packet.profile,INSPECTION09_PROFILE);const a=packet.oneShotAuthority;data(a);
 const grant=readRecord(INSPECTION09_FILES.grant,a.grantSha256).value,issuance=readRecord(INSPECTION09_FILES.issuance,a.issuanceSha256).value;
 const terminal=readRecord(INSPECTION09_FILES.closureTerminal,a.closureTerminalSha256);
 const closureInput={terminalBytes:terminal.bytes,reviewBytes:readRecord(INSPECTION09_FILES.closureReview,terminal.value.independentReviewSha256).bytes,
  resultBytes:readRecord(INSPECTION09_FILES.closureResult,terminal.value.resultSha256).bytes,parentObservationBytes:readRecord(INSPECTION09_FILES.closureParent,terminal.value.parentObservationSha256).bytes};
 const publicBytes=readPackageBytes();assert.equal(inspection09Sha(publicBytes),a.approvedPackageSha256);const pkg=parseInspection09Record(publicBytes);
 assert.ok(inspection09Time(grant.ownerApprovalObservedAt)>=inspection09Time(pkg.preparedAt),'inspection09_new_exact_package_approval');
 for(const k of ['sourceIntakeNotAfter','recordingNotAfter'])assert.equal(grant[k],pkg[k],'inspection09_exact_approved_package_'+k);
 const closure=validateMinimum08IndependentTerminal(closureInput,{approvedAuditPackageSha256:pkg.minimum08AuditPackageSha256,now});
 assert.ok(inspection09Time(closure.terminal.recordedAt)<=inspection09Time(issuance.issuedAt),'inspection09_verified_prior_closure_before_issuance');
 validateInspection09PacketAuthority(packet,{grant,issuance,closureTerminalSha256:closure.terminalSha256,now,phase,preparation});validateInspection09PackageBinding(pkg,packet,issuance);
 let creation=null;if(!preparation){creation=readRecord(INSPECTION09_FILES.creation,a.creationObservationSha256).value;validateInspection09Creation(creation,packet);}
 return{grant,issuance,closure,pkg,creation};
}
export function validateInspection09Creation(c,packet){
 data(c);assert.equal(c.schema,'forge.h444-er1.inspection09-directory-observation.v1');assert.equal(c.operationId,packet.operationId);assert.equal(c.profile,INSPECTION09_PROFILE);
 assert.equal(c.grantSha256,packet.oneShotAuthority.grantSha256);assert.equal(c.issuanceSha256,packet.oneShotAuthority.issuanceSha256);
 for(const k of ['actualClose','stdoutEnded','stderrEnded'])assert.equal(c[k],true);assert.equal(c.code,0);assert.equal(c.signal,null);assert.equal(c.killRequested,false);assert.equal(c.stderrBytes,0);assert.equal(c.automaticRetries,0);assert.equal(c.acceptedInputRead,false);assert.equal(c.certified,false);
 const o=c.observed;data(o);assert.equal(o.schema,'forge.h444-er1.inspection09-directory-created.v1');assert.equal(o.operationId,packet.operationId);assert.equal(o.outputDirectory,INSPECTION09_OUTPUT);
 assert.equal(o.grantSha256,c.grantSha256);assert.equal(o.issuanceSha256,c.issuanceSha256);for(const k of ['created','exclusiveProtectedCreation','ownerAndSystemOnly','directoryEmpty'])assert.equal(o[k],true);assert.equal(o.acceptedSourceOpened,false);assert.equal(o.certified,false);hash(o.baseAclSha256);hash(o.directoryAclSha256);
 const a=inspection09Time(packet.window.notBefore),b=inspection09Time(packet.window.dispatchBefore),start=inspection09Time(c.startedAt),end=inspection09Time(c.finishedAt),at=inspection09Time(o.observedAt);
 assert.ok(start>=a&&start<=at&&at<=end&&end<b&&end-start<=10000000000n,'inspection09_actual_protected_create_closure');return c;
}
export function validateInspection09Owner(owner,packet,observed,now=new Date()){
 data(owner);assert.equal(owner.profile,INSPECTION09_PROFILE);assert.deepEqual(owner.oneShotAuthority,packet.oneShotAuthority);assert.equal(owner.approvedPackageSha256,packet.oneShotAuthority.approvedPackageSha256);
 for(const k of ['rawOwnerApprovalText','ownerApprovalObservedAt','ownerApprovalReference'])assert.equal(owner[k],observed.grant[k]);
 assert.ok(observed.creation,'inspection09_actual_creation_before_owner_packet');
 assert.ok(inspection09Time(owner.recordedAt)>=inspection09Time(observed.creation.finishedAt)&&inspection09Time(owner.recordedAt)<=inspection09Time(stamp(now))&&inspection09Time(owner.recordedAt)<inspection09Time(packet.window.dispatchBefore));return true;
}
export const INSPECTION09_PREBYTE_ROLES=Object.freeze(['creator','writer-grant','writer-issuance','writer-output','operator-slot','operator-dispatch','publisher','observer']);
const NODE='C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe',PS='C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe';
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0',PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
const ACL='scripts/lib/storage-h444-windows.ps1',HOST='scripts/lib/h444-er1-confidential-host-observation.ps1';
export function inspection09PreByteNames(role){assert.ok(INSPECTION09_PREBYTE_ROLES.includes(role));
 const base=role==='writer-grant'?[]:[INSPECTION09_FILES.grant,...(role==='writer-issuance'?[]:[INSPECTION09_FILES.issuance]),INSPECTION09_FILES.closureTerminal,INSPECTION09_FILES.closureReview,INSPECTION09_FILES.closureResult,INSPECTION09_FILES.closureParent,
 ...(role==='creator'?[INSPECTION09_FILES.precreationReview]:role==='writer-issuance'?[]:[INSPECTION09_FILES.creation])];
 const output={creator:[], 'writer-grant':[], 'writer-issuance':[], 'writer-output':[], 'operator-slot':['slot-preparation-packet.json','owner-approval.json'], 'operator-dispatch':['operator-packet.json','owner-approval.json'],publisher:['publisher-config.json','operator-packet.json','owner-approval.json','prechecked-review.json'],observer:['observer-config.json','owner-approval.json']}[role];
 return{base,output,outputDirectoryRequired:!['creator','writer-grant','writer-issuance'].includes(role)};
}
// The actor bootstrap verifies these public bytes before importing this module.
// This gate observes only fixed directories/named metadata, never ciphertext,
// inspection slots/content, historical process identities, or arbitrary paths.
export async function verifyInspection09PreByteControls(pkg,role){
 assert.ok(INSPECTION09_PREBYTE_ROLES.includes(role));assert.equal(pkg.profile,INSPECTION09_PROFILE);assert.equal(pkg.sourceIntakeNotAfter,INSPECTION09_SOURCE_NOT_AFTER);assert.equal(pkg.recordingNotAfter,INSPECTION09_RECORDING_NOT_AFTER);
 assert.ok(Date.now()<Date.parse(INSPECTION09_SOURCE_NOT_AFTER));assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath).toLowerCase(),resolve(NODE).toLowerCase());
 const root=resolve('D:/nursery/nursery'),pins=new Map(pkg.sourceBindings.programs.map(x=>[x.path,x.sha256]));
 assert.equal(pins.get(ACL),'e1010d7195e54facc5905548ce24ac5784f17bcd6ea7f0385a9ec8980d48a709');assert.equal(pins.get(HOST),'ce354ee22d56a00a60252affd996ae8255c72e2cbeca6d31307bc71587eb3e41');
 assert.equal(inspection09Sha(readFileSync(NODE)),NODE_SHA);assert.equal(inspection09Sha(readFileSync(PS)),PS_SHA);for(const path of[ACL,HOST])assert.equal(inspection09Sha(readFileSync(join(root,path))),pins.get(path));
 const facts=[],resources=[];let phase='SOURCE_VERIFICATION';const env={};for(const k of['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'])if(process.env[k]!==undefined)env[k]=process.env[k];env.PATH=dirname(NODE)+';'+process.env.SystemRoot+'/System32';
 async function call(label,args,payload){phase=label;const availableBytes=freemem();resources.push({label,observedAt:new Date().toISOString(),availableBytes,reserveBytes:2147483648});assert.ok(availableBytes>=2147483648,'inspection09_prebyte_host_reserve');const remainingMs=Math.min(10000,Date.parse(INSPECTION09_SOURCE_NOT_AFTER)-Date.now()),maximumStdout=131072-facts.reduce((n,x)=>n+x.stdoutBytes,0);assert.ok(remainingMs>0&&maximumStdout>0);const input=Buffer.from(payload===null?'':JSON.stringify(payload));assert.ok(input.length<=32768);const startedAt=new Date().toISOString(),mono=performance.now();
  const v=await new Promise(resolveDone=>{const child=spawn(PS,args,{cwd:root,env,windowsHide:true,stdio:['pipe','pipe','pipe']});let output=Buffer.alloc(0),stdoutBytes=0,stderrBytes=0,stdoutEnded=false,stderrEnded=false,killed=false,done=false;
   const stop=()=>{if(killed)return;killed=true;try{child.kill();}catch{}};const finish=(actualClose,code,signal)=>{if(done)return;done=true;clearTimeout(timer);clearTimeout(last);clearInterval(memory);input.fill(0);if(!actualClose){for(const s of[child.stdin,child.stdout,child.stderr])s.destroy();child.unref();}resolveDone({label,pid:child.pid??null,startedAt,finishedAt:new Date().toISOString(),monotonicElapsedMs:performance.now()-mono,actualClose,code,signal,killRequested:killed,stdoutEnded,stderrEnded,stdoutBytes,stderrBytes,output});};
   const timer=setTimeout(stop,Math.max(1,remainingMs-1000)),last=setTimeout(()=>finish(false,null,null),remainingMs),memory=setInterval(()=>{if(freemem()<2147483648||Date.now()>=Date.parse(INSPECTION09_SOURCE_NOT_AFTER))stop();},25);
   child.stdout.on('data',b=>{stdoutBytes+=b.length;if(stdoutBytes>maximumStdout)stop();else output=Buffer.concat([output,b]);});child.stderr.on('data',b=>{stderrBytes+=b.length;stop();});child.stdout.on('end',()=>stdoutEnded=true);child.stderr.on('end',()=>stderrEnded=true);child.on('error',()=>child.pid?stop():finish(false,null,null));child.on('close',(code,signal)=>finish(true,code,signal));child.stdin.on('error',stop);child.stdin.end(input);
  });const{output,...closed}=v;facts.push({...closed,stdoutSha256:inspection09Sha(output)});
  try{assert.ok(v.actualClose&&v.code===0&&v.signal===null&&!v.killRequested&&v.stdoutEnded&&v.stderrEnded&&v.stderrBytes===0&&v.stdoutBytes<=maximumStdout&&v.monotonicElapsedMs<=remainingMs&&Date.parse(v.finishedAt)-Date.parse(startedAt)<=remainingMs&&Date.parse(v.finishedAt)<=Date.parse(INSPECTION09_SOURCE_NOT_AFTER));return output.toString('utf8');}finally{output.fill(0);}
 }
 try{
  const names=inspection09PreByteNames(role),base=await call('BASE_ACL',['-NoLogo','-NoProfile','-NonInteractive','-File',join(root,ACL),'-Action','Verify','-Directory',INSPECTION09_BASE],null);assert.equal(base,'VERIFIED');
  if(names.outputDirectoryRequired)assert.equal(await call('OUTPUT_ACL',['-NoLogo','-NoProfile','-NonInteractive','-File',join(root,ACL),'-Action','Verify','-Directory',INSPECTION09_OUTPUT],null),'VERIFIED');
  const identity=JSON.parse(await call('CONTEXT',['-NoLogo','-NoProfile','-NonInteractive','-File',join(root,HOST)],{action:'identity'}));assert.equal(identity.verified,true);assert.equal(identity.schema,'forge.h444-er1-windows-context.v1');for(const k of['accountContextSha256','hostContextSha256'])assert.equal(identity[k],pkg.context[k]);
  const paths=[...names.base.map(name=>join(INSPECTION09_BASE,name)),...names.output.map(name=>join(INSPECTION09_OUTPUT,name))];if(paths.length){const files=JSON.parse(await call('NAMED_METADATA_ACL',['-NoLogo','-NoProfile','-NonInteractive','-File',join(root,HOST)],{action:'verifyFiles',paths}));assert.equal(files.schema,'forge.h444-er1-file-acl-observation.v1');assert.equal(files.verified,true);assert.equal(files.fileCount,paths.length);assert.equal(files.accountContextSha256,pkg.context.accountContextSha256);hash(files.metadataSha256);}
  return{schema:'forge.h444-er1.inspection09-prebyte-controls.v1',role,phase,verified:true,helpers:facts,resources,privateContentRead:false,certified:false};
 }catch{const error=new Error('INSPECTION09_PREBYTE_CONTROL_HOLD');error.preByteFacts={schema:'forge.h444-er1.inspection09-prebyte-controls.v1',role,phase,verified:false,helpers:facts,resources,privateContentRead:false,certified:false};throw error;}
}
// This fixed metadata-only reader must never be called during offline prep.
// Each byte is checked before parse; no directory enumeration or contents of
// an acquisition, inventory, slot or unknown path are read here.
export function readInspection09Record(name,expectedSha256){assert.ok(Object.values(INSPECTION09_FILES).includes(name),'inspection09_named_metadata_only');hash(expectedSha256);
 const file=join(INSPECTION09_BASE,name),bytes=readInspection09BoundedFile(file);assert.equal(inspection09Sha(bytes),expectedSha256);return{bytes,value:parseInspection09Record(bytes)};
}
function readInspection09BoundedFile(file){
 const s=lstatSync(file,{bigint:true});assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.size>0n&&s.size<=1048576n);assert.equal(realpathSync(file).toLowerCase(),resolve(file).toLowerCase());
 for(let p=dirname(file);;p=dirname(p)){const a=lstatSync(p);assert.ok(a.isDirectory()&&!a.isSymbolicLink());assert.equal(realpathSync(p).toLowerCase(),resolve(p).toLowerCase());if(dirname(p)===p)break;}
 const equal=(a,b)=>{for(const k of ['dev','ino','size','nlink','mtimeNs','ctimeNs'])assert.equal(a[k],b[k],'inspection09_bound_file_identity');};
 const fd=openSync(file,'r');try{const opened=fstatSync(fd,{bigint:true});equal(s,opened);assert.equal(realpathSync(file).toLowerCase(),resolve(file).toLowerCase());const bytes=readFileSync(fd);equal(opened,fstatSync(fd,{bigint:true}));equal(s,lstatSync(file,{bigint:true}));assert.equal(BigInt(bytes.length),s.size);return bytes;}finally{closeSync(fd);}
}
