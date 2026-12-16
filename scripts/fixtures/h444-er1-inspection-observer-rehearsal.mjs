// Pure metadata construction for one of THREE fixed generated timely cases. No IO,
// UUID/window minting, grants, approvals, processes, resources or crypto data.
// The independent reviewer, never this builder, supplies both actual reviews.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {INSPECTION_OPERATOR_ROOT,INSPECTION_OPERATOR_SCHEMA,INSPECTION_SLOT_PREPARATION_SCHEMA,INSPECTION_OWNER_SCHEMA,
 INSPECTION_SYNTHETIC_REQUEST_SCHEMA,INSPECTION_SYNTHETIC_SOURCE,INSPECTION_PARENT_PROGRAMS,validateInspectionOperatorPacket,validateInspectionOwnerApproval} from '../run-h444-er1-inspection-dispatch.mjs';
import {buildInspectionObserverConfig,validateInspectionObserverConfig} from '../run-h444-er1-inspection-observer.mjs';
import {validateInspectionPrecheckedReview} from '../lib/h444-er1-inspection-handoff.mjs';
const PROFILE='synthetic-handoff-v1',LAUNCHER='scripts/run-h444-er1-inspection-dispatch.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const OBSERVER_REHEARSAL_MODE='inspector-after-write';
export const OBSERVER_REHEARSAL_MODES=Object.freeze(['inspector-large','inspector-after-write','inspector-inventory-rejected']);
export function observerRehearsalJsonBytes(v){return Buffer.from(JSON.stringify(v,null,2)+'\n');}
function hash(v){assert.match(v??'',/^[a-f0-9]{64}$/);}
function uuid(v){assert.match(v??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);}
function clone(v){return structuredClone(v);}
function record(value){return{value,sha256:sha(observerRehearsalJsonBytes(value))};}
function sourceRows(rows){assert.ok(Array.isArray(rows)&&rows.length>0&&rows.length<=150);const map=new Map();for(const p of rows){assert.deepEqual(Object.keys(p).sort(),['path','sha256']);hash(p.sha256);assert.equal(typeof p.path,'string');assert.ok(!map.has(p.path));map.set(p.path,p.sha256);}return map;}
export function buildObserverRehearsalPreparation({runId,operationId,window,repositoryCandidate,context,graph,sourcePrograms,publisherPrograms,observerPrograms,syntheticMode=OBSERVER_REHEARSAL_MODE,now=new Date()}={}){
 uuid(runId);uuid(operationId);assert.ok(OBSERVER_REHEARSAL_MODES.includes(syntheticMode),'three_fixed_timely_generated_modes');assert.match(repositoryCandidate,/^[a-f0-9]{40}$/);const source=sourceRows(sourcePrograms),worker=sourceRows(graph.programs);hash(graph.programClosureSha256);
 assert.ok(worker.has('scripts/lib/h444-er1-confidential-synthetic-worker.mjs'),'fixed_generated_processor');assert.equal(worker.has('scripts/lib/synthetic-inspector-adapter.mjs'),false);
 for(const p of graph.programs)assert.equal(source.get(p.path),p.sha256);assert.equal(sha(canonical(graph.programs)),graph.programClosureSha256);
 const operatorPrograms=[...new Map([...graph.programs,...INSPECTION_PARENT_PROGRAMS.map(path=>({path,sha256:source.get(path)}))].map(p=>[p.path,p])).values()].sort((a,b)=>a.path.localeCompare(b.path));for(const p of operatorPrograms)hash(p.sha256);
 const outputDirectory=join(INSPECTION_OPERATOR_ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213','offline-inspector-'+operationId),graphSha256=sha(observerRehearsalJsonBytes(graph.graph)),launcherSha=source.get(LAUNCHER);hash(launcherSha);
 const owner={schema:INSPECTION_OWNER_SCHEMA,profile:PROFILE,scope:'synthetic-offline-handoff',operationId,operatorProgramSha256:launcherSha,programClosureSha256:graph.programClosureSha256,moduleGraphProofSha256:graphSha256,
  outputDirectorySha256:sha(outputDirectory),syntheticSourceDescriptorSha256:sha(canonical(INSPECTION_SYNTHETIC_SOURCE)),inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',maximumAttempts:1,automaticRetries:0,abandonedSlotDisposalApproved:true,
  window:clone(window),recordedAt:window.notBefore,owner:'Owner-authorized generated observer rehearsal',ownerApprovalReference:'synthetic-observer-rehearsal:'+runId,...clone(context),
  restorationAuthorized:false,productionAccessAuthorized:false,hostedChangesAuthorized:false,externalSpendingAuthorized:false,financialActivationAuthorized:false,deploymentAuthorized:false,certificationPassAuthorized:false};
 const ownerRecord=record(owner),preparation={schema:INSPECTION_SLOT_PREPARATION_SCHEMA,profile:PROFILE,operationId,repositoryCandidate,operatorProgramSha256:launcherSha,ownerApprovalSha256:ownerRecord.sha256,
  sourceRoot:INSPECTION_OPERATOR_ROOT,outputDirectory,syntheticSource:clone(INSPECTION_SYNTHETIC_SOURCE),window:clone(window),operatorPrograms,programClosureSha256:graph.programClosureSha256,moduleGraphProofSha256:graphSha256,context:clone(context),limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3}};
 validateInspectionOwnerApproval(owner,preparation,{now});validateInspectionOperatorPacket(preparation,{phase:'prepare-slot',profile:PROFILE,syntheticOperationId:operationId,ownerApprovalSha256:ownerRecord.sha256,operatorProgramSha256:launcherSha,now});
 for(const p of [...publisherPrograms,...observerPrograms])assert.equal(source.get(p.path),p.sha256,'reviewed_helper_source');
 return clone({schema:'forge.h444-er1-generated-observer-rehearsal-preparation.v1',runId,operationId,outputDirectory,window,owner:ownerRecord,preparation:record(preparation),graph,sourcePrograms,publisherPrograms,observerPrograms,
  fixedSyntheticMode:syntheticMode,acceptedSourceReadAuthorized:false,driverIssuedApproval:false});
}
export function buildObserverRehearsalCandidates(prepared,{publicationSlotRecord,publicationSlotRecordSha256,now=new Date()}={}){
 assert.equal(prepared.schema,'forge.h444-er1-generated-observer-rehearsal-preparation.v1');assert.ok(OBSERVER_REHEARSAL_MODES.includes(prepared.fixedSyntheticMode));hash(publicationSlotRecordSha256);assert.equal(sha(observerRehearsalJsonBytes(publicationSlotRecord)),publicationSlotRecordSha256);
 const p=prepared.preparation.value,owner=prepared.owner.value,op=p.operationId,runId=prepared.runId,out=p.outputDirectory,slot=publicationSlotRecord.slot;
 assert.equal(publicationSlotRecord.schema,'forge.h444-er1-parent-inventory-slot-preparation.v1');assert.equal(publicationSlotRecord.operationId,op);assert.deepEqual(publicationSlotRecord.window,p.window);assert.equal(publicationSlotRecord.ownerApprovalSha256,p.ownerApprovalSha256);
 for(const k of ['operatorProgramSha256','programClosureSha256','moduleGraphProofSha256'])assert.equal(publicationSlotRecord[k],p[k]);assert.equal(publicationSlotRecord.workerResumed,false);
 const request={schema:INSPECTION_SYNTHETIC_REQUEST_SCHEMA,evidenceKind:'synthetic-offline',candidate:'2205f33d080581bea019728b64e63358b2a769f3',operationId:op,maximumAttempts:1,automaticRetries:0,
  operator:'synthetic-native-operator',reviewer:'independent-native-reviewer',source:clone(INSPECTION_SYNTHETIC_SOURCE),inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',publicationSlot:slot,window:p.window,programs:prepared.graph.programs};
 const records={};records['request.json']=record(request);records['parent-custody.json']=record({schema:'forge.h444-er1-synthetic-parent-custody.v1',runId,operationId:op,syntheticOnly:true,notAuthenticAuthority:true});
 records['custody.json']=record({schema:'forge.h444-er1-synthetic-custody.v1',runId,operationId:op,outputDirectorySha256:sha(out),window:p.window,syntheticOnly:true,notAuthenticAuthority:true});
 records['risk-renewal.json']=record({schema:'forge.h444-er1-synthetic-risk.v1',runId,operationId:op,syntheticOnly:true,notAuthenticAuthority:true});records['module-graph-proof.json']=record(prepared.graph.graph);
 const expected={owner:owner.owner,ownerApprovalReference:owner.ownerApprovalReference,operator:request.operator,reviewer:request.reviewer,...p.context,packageSha256:sha(canonical(request)),parentCustodySha256:records['parent-custody.json'].sha256,
  custodySha256:records['custody.json'].sha256,riskRenewalSha256:records['risk-renewal.json'].sha256,independentReviewSha256:null,programClosureSha256:p.programClosureSha256,moduleGraphProofSha256:p.moduleGraphProofSha256,
  pathControlMode:'owner-amended-unknown-exposures',pathControlAmendmentSha256:sha('SYNTHETIC_ONLY_NOT_AUTHORITY:'+runId)};
 const executables={node:{absolutePath:resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe'),sha256:'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0'},
  ...Object.fromEntries(Object.entries({bootstrap:'scripts/lib/h444-er1-confidential-worker.mjs',supervisor:'scripts/lib/h444-er1-confidential-supervisor.ps1',processor:'scripts/lib/h444-er1-confidential-synthetic-worker.mjs'})
   .map(([k,path])=>[k,{path,absolutePath:resolve(INSPECTION_OPERATOR_ROOT,path),sha256:prepared.graph.programs.find(x=>x.path===path)?.sha256}]))};
 const packetTemplate={...p,schema:INSPECTION_OPERATOR_SCHEMA,request,expected,recordPaths:Object.fromEntries(Object.entries({parentCustody:'parent-custody.json',custody:'custody.json',riskRenewal:'risk-renewal.json',independentReview:'core-independent-review.json',moduleGraphProof:'module-graph-proof.json'}).map(([k,n])=>[k,join(out,n)])),
  executables,slotRecordSha256:publicationSlotRecordSha256,requestFileSha256:records['request.json'].sha256,syntheticMode:prepared.fixedSyntheticMode,publicationPolicy:'normal',precheckedReviewSha256:null,handoffObserver:null,
  handoffPublisher:{programs:prepared.publisherPrograms,programClosureSha256:sha(canonical(prepared.publisherPrograms))}};
 const observerConfig=buildInspectionObserverConfig(packetTemplate,{observerPrograms:prepared.observerPrograms,now});records['observer-config.json']=record(observerConfig);
 return clone({schema:'forge.h444-er1-generated-observer-rehearsal-candidates.v1',runId,operationId:op,outputDirectory:out,packetTemplate,records,observerConfigSha256:records['observer-config.json'].sha256,candidateOnly:true,driverIssuedApproval:false,acceptedSourceReadAuthorized:false});
}
export function bindObserverRehearsalCandidate(candidate,{coreIndependentReviewSha256,observerArmed,now=new Date()}={}){
 assert.equal(candidate.schema,'forge.h444-er1-generated-observer-rehearsal-candidates.v1');hash(coreIndependentReviewSha256);const c=validateInspectionObserverConfig(candidate.records['observer-config.json'].value,{now});
 assert.equal(observerArmed.schema,'forge.h444-er1-inspection-observer-armed.v1');assert.equal(observerArmed.profile,PROFILE);assert.equal(observerArmed.operationId,c.operationId);assert.equal(observerArmed.configSha256,candidate.observerConfigSha256);
 assert.equal(observerArmed.observerProgramClosureSha256,c.observerProgramClosureSha256);assert.equal(observerArmed.slotRecordSha256,c.slotRecordSha256);assert.equal(observerArmed.sourcePinsVerified,true);assert.equal(observerArmed.acceptedSourceOpened,false);assert.equal(observerArmed.inventoryContentRead,false);assert.equal(observerArmed.certified,false);
 const packet={...clone(candidate.packetTemplate),expected:{...clone(candidate.packetTemplate.expected),independentReviewSha256:coreIndependentReviewSha256},handoffObserver:{pid:observerArmed.observerPid,birthAt:observerArmed.observerBirthAt}};
 // The gate SHA remains null until the independent reviewer supplies the gate.
 assert.equal(packet.precheckedReviewSha256,null);return packet;
}
export function finalizeObserverRehearsalPacket(candidatePacket,{precheckedReview,now=new Date()}={}){
 const gate=record(precheckedReview),packet={...clone(candidatePacket),precheckedReviewSha256:gate.sha256};validateInspectionPrecheckedReview(precheckedReview,packet,{now});
 validateInspectionOperatorPacket(packet,{phase:'dispatch',profile:PROFILE,syntheticOperationId:packet.operationId,ownerApprovalSha256:packet.ownerApprovalSha256,operatorProgramSha256:packet.operatorProgramSha256,now});
 assert.equal(precheckedReview.publisherScenario,'normal','single_normal_case_only');const final=record(packet),publisherConfig={schema:'forge.h444-er1-inspection-review-publisher-config.v1',profile:PROFILE,operationId:packet.operationId,outputDirectory:packet.outputDirectory,
  packetSha256:final.sha256,precheckedReviewSha256:gate.sha256,publisherPrograms:packet.handoffPublisher.programs,publisherScenario:'normal'};
 return {operatorPacket:final,publisherConfig:record(publisherConfig),candidateOnly:true,driverIssuedApproval:false,acceptedSourceReadAuthorized:false};
}
