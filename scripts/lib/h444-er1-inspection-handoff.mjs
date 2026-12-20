// Shared parent/reviewer handoff. No filesystem, process, crypto envelopes,
// accepted-data readers or caller-selected timing limits. IO callbacks are
// supplied only by pinned executable adapters; unit mocks are not native proof.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const HANDOFF_WAIT_MS=300000;
export const HANDOFF_FRESHNESS_MS=30000;
export const HANDOFF_FILES=Object.freeze({prechecked:'prechecked-review.json',coreReview:'core-independent-review.json',waiting:'parent-waiting.json',
 review:'independent-review.json',publication:'independent-review-publication.json',accepted:'parent-review-accepted.json',
 rejected:'parent-review-rejected.json',publisherReady:'publisher-ready.json',publisherRefused:'publisher-refused.json',observerReady:'observer-ready.json'});
export const HANDOFF_PROFILES=Object.freeze(['accepted-inspection04-v1','synthetic-handoff-v1','accepted-inspection-standing-v1','accepted-inspection09-one-shot-v1']);
export const HANDOFF_GATE_SCHEMA='forge.h444-er1-inspection-prechecked-review.v1';
export const HANDOFF_WAITING_SCHEMA='forge.h444-er1-inspection-parent-waiting.v1';
export const HANDOFF_LIVE_SCHEMA='forge.h444-er1-inspection-live-review.v1';
export const HANDOFF_PUBLICATION_SCHEMA='forge.h444-er1-inspection-review-publication.v1';
const sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/,'handoff_sha256');
function data(v){const active=new Set();let count=0;function walk(x){assert.ok(++count<=100000,'bounded_handoff_metadata');
 if(x===null||typeof x==='string'||typeof x==='boolean')return;if(typeof x==='number'){assert.ok(Number.isFinite(x));return;}
 assert.ok(x&&typeof x==='object'&&(Array.isArray(x)||Object.getPrototypeOf(x)===Object.prototype),'handoff_data_only');assert.ok(!active.has(x));active.add(x);
 const own=Reflect.ownKeys(x);assert.ok(own.every(k=>typeof k==='string'));if(Array.isArray(x)){assert.equal(own.length,x.length+1);for(let i=0;i<x.length;i++)assert.ok(Object.hasOwn(x,String(i)));}
 for(const k of own){const d=Object.getOwnPropertyDescriptor(x,k);assert.ok(Object.hasOwn(d,'value'));if(k==='length'&&Array.isArray(x))continue;assert.equal(d.enumerable,true);walk(d.value);}active.delete(x);}walk(v);}
function exact(v,keys){data(v);assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype);assert.deepEqual(Object.keys(v).sort(),[...keys].sort(),'handoff_fields');}
function frozen(v){data(v);const x=structuredClone(v);function freeze(n){if(n&&typeof n==='object'){for(const y of Object.values(n))freeze(y);Object.freeze(n);}}freeze(x);return x;}
function time(v){const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(v??'');assert.ok(m,'handoff_UTC');
 const base=Date.parse(m[1]+'Z');assert.ok(Number.isFinite(base)&&new Date(base).toISOString().slice(0,19)===m[1]);return BigInt(base)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));}
const epoch=v=>Number(time(v)/1000000n);
const actual=now=>{const v=now instanceof Date?now.toISOString():now;time(v);return v;};
const pid=v=>assert.ok(Number.isSafeInteger(v)&&v>0,'handoff_pid');
function originalWindow(window,now){exact(window,['notBefore','dispatchBefore','expiresAt']);const s=time(window.notBefore),c=time(window.dispatchBefore),e=time(window.expiresAt),at=time(actual(now)),minute=60000000000n;
 assert.ok(c>s&&c-s<=25n*minute&&e-s<=30n*minute&&e-c>=5n*minute,'handoff_original_window');assert.ok(at>=s&&at<c,'handoff_dispatch_cutoff');}
export function inspectionPacketCoreSha256(packet){data(packet);assert.ok(Object.hasOwn(packet,'precheckedReviewSha256'),'explicit_gate_digest_field');
 assert.ok(packet.precheckedReviewSha256===null||/^[a-f0-9]{64}$/.test(packet.precheckedReviewSha256));
 const core=Object.fromEntries(Object.entries(packet).filter(([key])=>key!=='precheckedReviewSha256'));return sha(canonical(core));}
export function parseInspectionHandoffRecord(bytes){assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=1048576,'bounded_handoff_record');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),value=JSON.parse(text);data(value);
 assert.equal(text,JSON.stringify(value,null,2)+'\n','unambiguous_complete_handoff_JSON');return value;}
const recordBytes=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
export const INSPECTION_OPERATOR_COORDINATION_KINDS=Object.freeze(['operator-packet-core','operator-packet','publisher-config']);
export function isInspectionOperatorCoordinationTemplate(packet){
 data(packet);const observer=packet.handoffObserver;
 return packet.expected?.independentReviewSha256===null&&packet.precheckedReviewSha256===null&&
  (observer===null||(observer&&Object.getPrototypeOf(observer)===Object.prototype&&Object.keys(observer).length===2&&observer.pid===null&&observer.birthAt===null));
}
function operatorTemplate(packet,now){
 data(packet);assert.ok(['synthetic-handoff-v1','accepted-inspection-standing-v1','accepted-inspection09-one-shot-v1'].includes(packet.profile),'closed_operator_coordination_profile');
 assert.ok(isInspectionOperatorCoordinationTemplate(packet),'exact_unissued_future_bindings');originalWindow(packet.window,now);
 assert.match(packet.operationId??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);assert.equal(packet.request.operationId,packet.operationId);
 assert.deepEqual(packet.request.window,packet.window);assert.equal(packet.publicationPolicy,'normal');
 exact(packet.context,['accountContextSha256','hostContextSha256']);for(const[k,v]of Object.entries(packet.context)){hash(v);assert.equal(packet.expected[k],v);}
 for(const k of ['ownerApprovalSha256','slotRecordSha256','requestFileSha256','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256'])hash(packet[k]);
 for(const k of ['programClosureSha256','moduleGraphProofSha256'])assert.equal(packet.expected[k],packet[k]);
 assert.equal(packet.requestFileSha256,sha(recordBytes(packet.request)));assert.equal(packet.expected.packageSha256,sha(canonical(packet.request)));
 const sources=new Map();for(const rows of [packet.request.programs,packet.operatorPrograms,packet.handoffPublisher.programs]){
  assert.ok(Array.isArray(rows)&&rows.length>0&&rows.length<=128);const seen=new Set();for(const row of rows){exact(row,['path','sha256']);hash(row.sha256);assert.equal(typeof row.path,'string');assert.ok(!seen.has(row.path));seen.add(row.path);
   if(sources.has(row.path))assert.equal(sources.get(row.path),row.sha256,'coordinator_conflicting_source');sources.set(row.path,row.sha256);}
  assert.deepEqual(rows,[...rows].sort((a,b)=>a.path.localeCompare(b.path)));
 }
 assert.equal(sha(canonical(packet.request.programs)),packet.programClosureSha256);assert.equal(sha(canonical(packet.handoffPublisher.programs)),packet.handoffPublisher.programClosureSha256);
 assert.notEqual(packet.request.operator,packet.request.reviewer);assert.equal(typeof packet.outputDirectory,'string');hash(packet.executables.node.sha256);assert.equal(typeof packet.executables.node.absolutePath,'string');
 return frozen(packet);
}
function coreReview(bytes,packet,now){
 const r=parseInspectionHandoffRecord(bytes),required=['operationId','reviewer','reviewAgent','reviewedAt','verdict','packageSha256','riskRenewalSha256','custodySha256','parentCustodySha256','programClosureSha256','moduleGraphProofSha256','pathControlMode','pathControlAmendmentSha256'];
 exact(r,[...required,...['syntheticOnly','authenticInputRead','certified'].filter(k=>Object.hasOwn(r,k))]);
 assert.equal(r.operationId,packet.operationId);assert.equal(r.reviewer,packet.request.reviewer);assert.equal(r.reviewAgent,'/root/final_stage_review');assert.equal(r.verdict,'APPROVED_READ_ONLY_DEPENDENCY_INSPECTION');
 for(const k of ['packageSha256','riskRenewalSha256','custodySha256','parentCustodySha256','programClosureSha256','moduleGraphProofSha256','pathControlMode','pathControlAmendmentSha256'])assert.equal(r[k],packet.expected[k],'actual_core_'+k);
 if(Object.hasOwn(r,'syntheticOnly'))assert.equal(r.syntheticOnly,packet.profile==='synthetic-handoff-v1');for(const k of ['authenticInputRead','certified'])if(Object.hasOwn(r,k))assert.equal(r[k],false);
 assert.ok(time(r.reviewedAt)>=time(packet.window.notBefore)&&time(r.reviewedAt)<=time(actual(now)),'actual_core_timestamp');return r;
}
/** Bind only observed reviewer/actor metadata. This never issues an approval. */
export function bindInspectionOperatorCore(packetTemplate,{coreReviewBytes,observerArmedBytes,observerConfigBytes,observerObservation,now=new Date()}={}){
 const packet=operatorTemplate(packetTemplate,now);coreReview(coreReviewBytes,packet,now);
 const config=parseInspectionHandoffRecord(observerConfigBytes),armed=parseInspectionHandoffRecord(observerArmedBytes);
 assert.equal(config.schema,'forge.h444-er1-inspection-observer-config.v1');
 for(const k of ['profile','operationId','outputDirectory','window','context','slotRecordSha256','ownerApprovalSha256','repositoryCandidate','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256','requestFileSha256','operatorPrograms'])assert.deepEqual(config[k],packet[k],'actual_observer_config_'+k);
 assert.deepEqual(config.publicationSlot,packet.request.publicationSlot);assert.deepEqual(config.publisherPrograms,packet.handoffPublisher.programs);
 assert.ok(Array.isArray(config.observerPrograms)&&config.observerPrograms.length>0);assert.equal(sha(canonical(config.observerPrograms)),config.observerProgramClosureSha256);
 if(packet.profile==='accepted-inspection-standing-v1')assert.deepEqual(config.standingAuthority,packet.standingAuthority);
 if(packet.profile==='accepted-inspection09-one-shot-v1')assert.deepEqual(config.oneShotAuthority,packet.oneShotAuthority);
 exact(armed,['schema','profile','operationId','observerPid','observerBirthAt','observedAt','configSha256','observerProgramClosureSha256','slotRecordSha256','sourcePinsVerified','acceptedSourceOpened','inventoryContentRead','certified']);
 assert.equal(armed.schema,'forge.h444-er1-inspection-observer-armed.v1');for(const k of ['profile','operationId','slotRecordSha256'])assert.equal(armed[k],packet[k]);
 assert.equal(armed.configSha256,sha(observerConfigBytes));assert.equal(armed.observerProgramClosureSha256,config.observerProgramClosureSha256);assert.equal(armed.sourcePinsVerified,true);
 for(const k of ['acceptedSourceOpened','inventoryContentRead','certified'])assert.equal(armed[k],false);pid(armed.observerPid);
 assert.ok(time(armed.observerBirthAt)>=time(packet.window.notBefore)&&time(armed.observerBirthAt)<=time(armed.observedAt)&&time(armed.observedAt)<=time(actual(now)));
 exact(observerObservation,['schema','observedAt','rows']);assert.equal(observerObservation.schema,'forge.h444-er1-observer-exact-processes.v1');assert.equal(observerObservation.rows.length,1);
 const row=observerObservation.rows[0];exact(row,['pid','birthAt','imagePath']);assert.equal(row.pid,armed.observerPid);assert.equal(time(row.birthAt),time(armed.observerBirthAt));
 const path=v=>v.replaceAll('\\','/').toLowerCase();assert.equal(path(row.imagePath),path(packet.executables.node.absolutePath));
 assert.ok(time(observerObservation.observedAt)>=time(armed.observedAt)&&time(observerObservation.observedAt)<=time(actual(now))&&time(actual(now))-time(observerObservation.observedAt)<30000000000n,'fresh_actual_operator_observer');
 return frozen({...packet,expected:{...packet.expected,independentReviewSha256:sha(coreReviewBytes)},handoffObserver:{pid:armed.observerPid,birthAt:armed.observerBirthAt}});
}
/** A supplied immutable gate can finish metadata; it cannot launch an actor. */
export function finalizeInspectionOperatorPacket(corePacket,{precheckedReviewBytes,now=new Date()}={}){
 data(corePacket);assert.ok(['synthetic-handoff-v1','accepted-inspection-standing-v1','accepted-inspection09-one-shot-v1'].includes(corePacket.profile));originalWindow(corePacket.window,now);assert.equal(corePacket.precheckedReviewSha256,null);
 hash(corePacket.expected.independentReviewSha256);exact(corePacket.handoffObserver,['pid','birthAt']);pid(corePacket.handoffObserver.pid);time(corePacket.handoffObserver.birthAt);
 const gate=parseInspectionHandoffRecord(precheckedReviewBytes),packet=frozen({...corePacket,precheckedReviewSha256:sha(precheckedReviewBytes)});validateInspectionPrecheckedReview(gate,packet,{now});assert.equal(gate.publisherScenario,'normal');
 const record=value=>frozen({value,sha256:sha(recordBytes(value)),bytes:recordBytes(value).length});
 const operatorPacket=record(packet),publisherConfig=record({schema:'forge.h444-er1-inspection-review-publisher-config.v1',profile:packet.profile,operationId:packet.operationId,outputDirectory:packet.outputDirectory,
  packetSha256:operatorPacket.sha256,precheckedReviewSha256:packet.precheckedReviewSha256,publisherPrograms:packet.handoffPublisher.programs,publisherScenario:'normal'});
 return frozen({operatorPacket,publisherConfig});
}
/** Operator-only adapter: no reviewer records, actor start, source data or retry.
 * Each IO adapter is pinned, create-only and bounded; guards run again at link. */
export async function coordinateInspectionOperatorMetadata({packetTemplate,io,now=()=>new Date(),sleep}){
 const events=[],published=[];let phase='VALIDATE_TEMPLATE',template=null;
 const guard=()=>originalWindow(template.window,now());
 try{
  template=operatorTemplate(packetTemplate,now());for(const k of ['read','assertBindings','observeObserver','publish'])assert.equal(typeof io?.[k],'function');assert.equal(typeof sleep,'function');
  await io.assertBindings(template);guard();for(const k of INSPECTION_OPERATOR_COORDINATION_KINDS){assert.equal(await io.read(k+'.json'),null,'coordinator_create_only');guard();}
  const wait=async names=>{while(true){guard();const found=[];for(const name of names){found.push(await io.read(name));guard();}if(found.every(b=>b!==null))return found;await sleep(50);guard();}};
  phase='WAIT_CORE_AND_ARMED';events.push({phase,observedAt:actual(now())});const [coreReviewBytes,observerArmedBytes,observerConfigBytes]=await wait(['core-independent-review.json','observer-armed.json','observer-config.json']);
  const armed=parseInspectionHandoffRecord(observerArmedBytes),observation=await io.observeObserver(armed);guard();await io.assertBindings(template);guard();
  const core=bindInspectionOperatorCore(template,{coreReviewBytes,observerArmedBytes,observerConfigBytes,observerObservation:observation,now:now()});
  const publish=async(kind,value)=>{phase='PUBLISH_'+kind.toUpperCase().replaceAll('-','_');guard();await io.assertBindings(value.request?value:core);guard();assert.equal(await io.read(kind+'.json'),null,'coordinator_create_only');guard();
   const expected=sha(recordBytes(value)),r=await io.publish(kind,value,{beforePublish:guard});
   assert.equal(r.sha256,expected,'actual_operator_publication_digest');assert.equal(r.createOnly,true);assert.equal(r.dataFsyncCompletedBeforeVisibility,true);
   published.push({kind,sha256:expected,publicationState:'METADATA_CREATED'});events.push({phase,observedAt:actual(now()),sha256:expected,actualChildCloses:r.actualChildCloses??[]});guard();
   assert.equal(sha(await io.read(kind+'.json')),expected,'actual_operator_publication_readback');guard();};
  await publish('operator-packet-core',core);phase='WAIT_PRECHECKED_GATE';events.push({phase,observedAt:actual(now())});const [precheckedReviewBytes]=await wait(['prechecked-review.json']);
  assert.equal(sha(await io.read('core-independent-review.json')),sha(coreReviewBytes),'immutable_actual_core');assert.equal(sha(await io.read('observer-armed.json')),sha(observerArmedBytes),'immutable_actual_armed');guard();
  const freshObservation=await io.observeObserver(armed);guard();bindInspectionOperatorCore(template,{coreReviewBytes,observerArmedBytes,observerConfigBytes,observerObservation:freshObservation,now:now()});
  const final=finalizeInspectionOperatorPacket(core,{precheckedReviewBytes,now:now()});await publish('operator-packet',final.operatorPacket.value);await publish('publisher-config',final.publisherConfig.value);
  return frozen({schema:'forge.h444-er1-operator-metadata-coordination.v1',status:'OPERATOR_METADATA_PREPARED',templateInputSha256:sha(recordBytes(template)),operationId:template.operationId,published,events,automaticRetries:0,acceptedInputRead:false,processingActorLaunched:false,certified:false});
 }catch{
  events.push({phase,observedAt:actual(now()),status:'HOLD',publicationState:phase.startsWith('PUBLISH_')?'UNOBSERVED':'NOT_ATTEMPTED'});
  return frozen({schema:'forge.h444-er1-operator-metadata-coordination.v1',status:'HOLD',templateInputSha256:template?sha(recordBytes(template)):null,operationId:template?.operationId??null,published,events,automaticRetries:0,acceptedInputRead:false,processingActorLaunched:false,certified:false});
 }
}
function bindings(packet){return{profile:packet.profile,operationId:packet.operationId,packetCoreSha256:inspectionPacketCoreSha256(packet),
 precheckedReviewSha256:packet.precheckedReviewSha256,operatorProgramSha256:packet.operatorProgramSha256,programClosureSha256:packet.programClosureSha256,
 moduleGraphProofSha256:packet.moduleGraphProofSha256,ownerApprovalSha256:packet.ownerApprovalSha256,slotRecordSha256:packet.slotRecordSha256,
 outputDirectorySha256:sha(packet.outputDirectory)};}
export function validateInspectionPrecheckedReview(gate,packet,{now=new Date()}={}){
 exact(gate,['schema','reviewKind','reviewer','reviewAgent','reviewedAt','packetCoreSha256','operatorProgramSha256','programClosureSha256','moduleGraphProofSha256',
 'ownerApprovalSha256','slotRecordSha256','profile','operationId','outputDirectorySha256','publicationPolicy','publisherScenario','publisherProgramClosureSha256','maximumAttempts','automaticRetries','verdict','authenticInputRead','certified']);
 assert.equal(gate.schema,HANDOFF_GATE_SCHEMA);assert.equal(gate.reviewKind,'STATIC_PRECHECK');assert.equal(gate.verdict,'APPROVED_PRECHECKED_HANDOFF');
 assert.ok(HANDOFF_PROFILES.includes(packet.profile));assert.equal(gate.reviewer,packet.request.reviewer);assert.notEqual(gate.reviewer,packet.request.operator);
 assert.ok(typeof gate.reviewAgent==='string'&&gate.reviewAgent.length>=3&&gate.reviewAgent!=='/root','independent_precheck_actor');
 for(const[k,v]of Object.entries(bindings(packet)))if(k!=='precheckedReviewSha256')assert.equal(gate[k],v,'prechecked_'+k);
 assert.equal(gate.publicationPolicy,'normal');assert.equal(packet.publicationPolicy,'normal');
 assert.ok((packet.profile==='synthetic-handoff-v1'?['normal','synthetic-invalid-review','synthetic-late-review']:['normal']).includes(gate.publisherScenario),'closed_reviewer_scenario');
 assert.equal(gate.publisherProgramClosureSha256,packet.handoffPublisher.programClosureSha256);
 assert.equal(gate.maximumAttempts,1);assert.equal(gate.automaticRetries,0);
 assert.equal(gate.authenticInputRead,false);assert.equal(gate.certified,false);hash(packet.precheckedReviewSha256);
 assert.ok(time(gate.reviewedAt)>=time(packet.window.notBefore)&&time(gate.reviewedAt)<=time(actual(now)),'precheck_timestamp');originalWindow(packet.window,now);
 return frozen(gate);
}
export function createInspectionWaitingReceipt(packet,{packetSha256,rootPid,now=new Date()}={}){
 hash(packetSha256);pid(rootPid);originalWindow(packet.window,now);const parentWaitingAt=actual(now);
 const deadline=Math.min(epoch(parentWaitingAt)+HANDOFF_WAIT_MS,epoch(packet.window.dispatchBefore));
 assert.ok(deadline>epoch(parentWaitingAt));
 return frozen({schema:HANDOFF_WAITING_SCHEMA,...bindings(packet),rootPid,parentWaitingAt,waitDeadline:new Date(deadline).toISOString(),
 window:packet.window,packetSha256,automaticRetries:0,authenticInputRead:false,certified:false});
}
const LIVE_KEYS=['schema','profile','operationId','reviewer','reviewAgent','reviewedAt','verdict','rootPid','rootBirthAt','rootObservedAt','rootAlive','canonicalCliVerified',
 'observerPid','observerBirthAt','observerObservedAt','observerAlive','packetSha256','packetCoreSha256','precheckedReviewSha256','ownerApprovalSha256','slotRecordSha256',
 'waitingReceiptSha256','outputDirectorySha256','slotIdentityVerified','slotEmptyVerified','slotFinalAbsent','slotAclVerified','context','authenticInputRead','certified'];
const PUB_KEYS=['schema','profile','operationId','reviewer','reviewAgent','publisherPid','reviewSha256','waitingReceiptSha256','linkStartedAt','linkCompletedAt','reviewPublishedAt','authenticInputRead','certified'];
export function validateInspectionLiveReview(review,publication,waiting,{packet,gate,waitingReceiptSha256,reviewSha256,now=new Date()}={}){
 exact(review,LIVE_KEYS);exact(publication,PUB_KEYS);hash(waitingReceiptSha256);hash(reviewSha256);const at=time(actual(now)),start=time(waiting.parentWaitingAt),deadline=time(waiting.waitDeadline);
 assert.ok(at>=start&&at<deadline,'handoff_five_minute_deadline');originalWindow(packet.window,now);
 assert.equal(packet.publicationPolicy,'normal','negative_publication_policy_cannot_authorize');
 assert.equal(review.schema,HANDOFF_LIVE_SCHEMA);assert.equal(review.verdict,'APPROVED_LIVE_HANDOFF');assert.equal(publication.schema,HANDOFF_PUBLICATION_SCHEMA);
 for(const r of [review,publication]){
  assert.equal(r.profile,packet.profile);assert.equal(r.operationId,packet.operationId);assert.equal(r.reviewer,gate.reviewer);assert.equal(r.reviewAgent,gate.reviewAgent);
  assert.equal(r.waitingReceiptSha256,waitingReceiptSha256);assert.equal(r.authenticInputRead,false);assert.equal(r.certified,false);
 }
 for(const k of ['packetSha256','packetCoreSha256','precheckedReviewSha256','ownerApprovalSha256','slotRecordSha256','outputDirectorySha256'])assert.equal(review[k],waiting[k]);
 assert.equal(review.rootPid,waiting.rootPid);pid(review.rootPid);pid(review.observerPid);pid(publication.publisherPid);
 assert.equal(review.rootAlive,true);assert.equal(review.canonicalCliVerified,true);assert.equal(review.observerAlive,true);
 exact(packet.handoffObserver,['pid','birthAt']);assert.equal(review.observerPid,packet.handoffObserver.pid);assert.equal(review.observerBirthAt,packet.handoffObserver.birthAt);
 assert.ok(time(review.rootBirthAt)>=time(packet.window.notBefore)&&time(review.rootBirthAt)<=start,'actual_root_birth');
 assert.ok(time(review.observerBirthAt)<=start,'prestarted_observer');
 const reviewed=time(review.reviewedAt);assert.ok(reviewed>=start&&reviewed<=at&&at-reviewed<30000000000n,'handoff_thirty_second_freshness');
 for(const key of ['rootObservedAt','observerObservedAt']){const t=time(review[key]);assert.ok(t>=start&&t<=reviewed&&at-t<30000000000n,'fresh_actual_observer');}
 for(const k of ['slotIdentityVerified','slotEmptyVerified','slotFinalAbsent','slotAclVerified'])assert.equal(review[k],true,'actual_slot_'+k);
 exact(review.context,['accountContextSha256','hostContextSha256']);assert.deepEqual(review.context,packet.context);
 assert.equal(publication.reviewSha256,reviewSha256);assert.equal(publication.reviewPublishedAt,publication.linkCompletedAt);
 const linkStart=time(publication.linkStartedAt),linkEnd=time(publication.linkCompletedAt);
 assert.ok(linkStart>=reviewed&&linkEnd>=linkStart&&linkEnd<deadline&&linkEnd<=at,'actual_publication_interval');
 return frozen({reviewedAt:review.reviewedAt,reviewPublishedAt:publication.linkCompletedAt,rootBirthAt:review.rootBirthAt,
 rootObservedAt:review.rootObservedAt,observerObservedAt:review.observerObservedAt});
}
export async function waitForInspectionHandoff({packet,packetSha256,gate,rootPid,io,now=()=>new Date(),sleep}){
 for(const k of ['exists','read','publish','onWaiting'])assert.equal(typeof io?.[k],'function','handoff_IO_'+k);assert.equal(typeof sleep,'function');
 packet=frozen(packet);gate=validateInspectionPrecheckedReview(gate,packet,{now:now()});
 const waiting=createInspectionWaitingReceipt(packet,{packetSha256,rootPid,now:now()});
 assert.equal(await io.exists(HANDOFF_FILES.review),false,'review_must_follow_wait');assert.equal(await io.exists(HANDOFF_FILES.publication),false,'publication_must_follow_wait');
 const stored=await io.publish(HANDOFF_FILES.waiting,waiting);hash(stored.sha256);
 assert.equal(sha(await io.read(HANDOFF_FILES.waiting)),stored.sha256,'actual_waiting_readback');
 await io.onWaiting({...waiting,waitingReceiptSha256:stored.sha256});
 let reviewSha256=null,publicationSha256=null,review=null,publication=null;
 try{
  while(true){
   const current=now();assert.ok(time(actual(current))<time(waiting.waitDeadline),'handoff_five_minute_deadline');originalWindow(packet.window,current);
   if(await io.exists(HANDOFF_FILES.review)&&await io.exists(HANDOFF_FILES.publication))break;
   await sleep(50);
  }
  const reviewBytes=await io.read(HANDOFF_FILES.review);reviewSha256=sha(reviewBytes);review=parseInspectionHandoffRecord(reviewBytes);
  const publicationBytes=await io.read(HANDOFF_FILES.publication);publicationSha256=sha(publicationBytes);publication=parseInspectionHandoffRecord(publicationBytes);
  const observed=validateInspectionLiveReview(review,publication,waiting,{packet,gate,waitingReceiptSha256:stored.sha256,reviewSha256,now:now()});
  const parentAcceptedAt=actual(now());
  validateInspectionLiveReview(review,publication,waiting,{packet,gate,waitingReceiptSha256:stored.sha256,reviewSha256,now:parentAcceptedAt});
  const receipt={status:'LIVE_REVIEW_ACCEPTED_NOT_LAUNCHED',...waiting,
   schema:'forge.h444-er1-inspection-parent-accepted.v1',...observed,parentAcceptedAt,waitingReceiptSha256:stored.sha256,reviewSha256,
   publicationReceiptSha256:publicationSha256,childStarted:false};
  const accepted=await io.publish(HANDOFF_FILES.accepted,receipt,{beforePublish:()=>
   validateInspectionLiveReview(review,publication,waiting,{packet,gate,waitingReceiptSha256:stored.sha256,reviewSha256,now:now()})});
  validateInspectionLiveReview(review,publication,waiting,{packet,gate,waitingReceiptSha256:stored.sha256,reviewSha256,now:now()});
  return frozen({waiting,waitingReceiptSha256:stored.sha256,review,publication,reviewSha256,publicationSha256,parentAcceptedAt,acceptedReceiptSha256:accepted.sha256});
 }catch{
  const rejectedAt=actual(now());
  // Sanitized metadata only. Rejected raw bodies are never copied into logs.
  const rejection={schema:'forge.h444-er1-inspection-parent-rejected.v1',status:'HOLD',profile:packet.profile,operationId:packet.operationId,
   rootPid,parentWaitingAt:waiting.parentWaitingAt,waitDeadline:waiting.waitDeadline,parentRejectedAt:rejectedAt,
   waitingReceiptSha256:stored.sha256,packetSha256,precheckedReviewSha256:packet.precheckedReviewSha256,reviewSha256,publicationReceiptSha256:publicationSha256,
   reason:time(rejectedAt)>=time(waiting.waitDeadline)?'HANDOFF_DEADLINE_REACHED':'LIVE_HANDOFF_REJECTED',childStarted:false,automaticRetries:0,authenticInputRead:false,certified:false};
  await io.publish(HANDOFF_FILES.rejected,rejection);throw Error(rejection.reason);
 }
}
