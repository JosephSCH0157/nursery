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
export const HANDOFF_PROFILES=Object.freeze(['accepted-inspection04-v1','synthetic-handoff-v1','accepted-inspection-standing-v1']);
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
