// Reviewer-owned handoff state machine. IO is supplied by the fixed adapter.
// This cannot issue its own static gate or owner approval. Mock IO is not proof.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {HANDOFF_FILES,HANDOFF_WAIT_MS,HANDOFF_FRESHNESS_MS,inspectionPacketCoreSha256,
 createInspectionWaitingReceipt,parseInspectionHandoffRecord,validateInspectionPrecheckedReview,
 validateInspectionLiveReview} from './h444-er1-inspection-handoff.mjs';

export const PUBLISHER_CONFIG_SCHEMA='forge.h444-er1-inspection-review-publisher-config.v1';
export const PUBLISHER_READY_SCHEMA='forge.h444-er1-inspection-publisher-ready.v1';
export const PUBLISHER_OBSERVER_READY_SCHEMA='forge.h444-er1-inspection-handoff-observer-ready.v1';
export const PUBLISHER_FILES=Object.freeze({result:'publisher-result.json',fixture:'publisher-synthetic-fixture.json'});
export const PUBLISHER_PROGRAM_PATHS=Object.freeze(['scripts/run-h444-er1-review-publisher.mjs','scripts/lib/h444-er1-review-publisher.mjs',
 'scripts/lib/h444-er1-review-publisher-observation.ps1','scripts/lib/h444-er1-inspection-handoff.mjs','scripts/lib/h444-er1-native-evidence-publication.mjs',
 'scripts/lib/h444-er1-host-headroom.mjs','scripts/lib/h444-er1-standing-inspection-authority.mjs',"scripts/lib/h444-er1-administrative-closure.mjs","scripts/lib/h444-er1-inspection08-late-contract.mjs","scripts/lib/h444-er1-inspection08-late-reform.mjs","scripts/lib/h444-er1-inspection08-late-supervisor-closure.mjs","scripts/lib/h444-er1-metadata-verifier.mjs"].sort((a,b)=>a.localeCompare(b)));
const SCENARIOS=['normal','synthetic-invalid-review','synthetic-late-review'];
export function inspectionPublisherProgramPaths(profile){return profile==='accepted-inspection09-one-shot-v1'?[...PUBLISHER_PROGRAM_PATHS,'scripts/lib/h444-er1-inspection09-authority.mjs','scripts/lib/h444-er1-inspection08-minimum-audit.mjs','scripts/lib/h444-er1-inspection08-minimum-closure.mjs'].sort((a,b)=>a.localeCompare(b)):PUBLISHER_PROGRAM_PATHS;}
const sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/,'publisher_sha256');
function data(value){const active=new Set();let count=0;function visit(v){assert.ok(++count<=100000,'bounded_publisher_metadata');
 if(v===null||typeof v==='string'||typeof v==='boolean')return;if(typeof v==='number'){assert.ok(Number.isFinite(v));return;}
 assert.ok(v&&typeof v==='object'&&(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype),'publisher_data_only');
 assert.ok(!active.has(v));active.add(v);const names=Reflect.ownKeys(v);assert.ok(names.every(k=>typeof k==='string'));
 if(Array.isArray(v)){assert.equal(names.length,v.length+1);for(let i=0;i<v.length;i++)assert.ok(Object.hasOwn(v,String(i)));}
 for(const k of names){const d=Object.getOwnPropertyDescriptor(v,k);assert.ok(Object.hasOwn(d,'value'));if(k==='length'&&Array.isArray(v))continue;assert.equal(d.enumerable,true);visit(d.value);}active.delete(v);
 }visit(value);}
function exact(value,keys){data(value);assert.ok(value&&Object.getPrototypeOf(value)===Object.prototype);assert.deepEqual(Object.keys(value).sort(),[...keys].sort(),'publisher_fields');}
function snapshot(v){data(v);const copy=structuredClone(v);function freeze(x){if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x);}}freeze(copy);return copy;}
export function publisherTime(v){const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(v??'');assert.ok(m,'publisher_UTC');
 const n=Date.parse(m[1]+'Z');assert.ok(Number.isFinite(n)&&new Date(n).toISOString().slice(0,19)===m[1]);return BigInt(n)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));}
const stamp=v=>v instanceof Date?v.toISOString():v;
function windowGuard(packet,at,phase='dispatch'){
 const w=packet.window;exact(w,['notBefore','dispatchBefore','expiresAt']);const a=publisherTime(w.notBefore),b=publisherTime(w.dispatchBefore),c=publisherTime(w.expiresAt),n=publisherTime(stamp(at)),minute=60000000000n;
 assert.ok(b>a&&b-a<=25n*minute&&c-a<=30n*minute&&c-b>=5n*minute,'publisher_original_window');
 assert.ok(c<=publisherTime('2026-12-21T02:23:21.0365844Z'),'publisher_parent_custody_deadline');
 assert.ok(n>=a&&n<(phase==='dispatch'?b:c),'publisher_original_window_closed');
}
export function validatePublisherConfig(config,packet,gate,{now=new Date()}={}){
 exact(config,['schema','profile','operationId','outputDirectory','packetSha256','precheckedReviewSha256','publisherPrograms','publisherScenario']);
 assert.match(config.operationId??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
 assert.equal(config.schema,PUBLISHER_CONFIG_SCHEMA);assert.equal(config.profile,packet.profile);assert.equal(config.operationId,packet.operationId);
 assert.equal(config.outputDirectory,packet.outputDirectory);hash(config.packetSha256);hash(config.precheckedReviewSha256);
 assert.equal(config.precheckedReviewSha256,packet.precheckedReviewSha256);assert.equal(config.publisherScenario,gate.publisherScenario);assert.ok(SCENARIOS.includes(config.publisherScenario));
 assert.equal(packet.publicationPolicy,'normal');assert.equal(gate.publicationPolicy,'normal');
 assert.equal(gate.reviewAgent,'/root/final_stage_review','reviewer_actor_must_be_independent');
 if(['accepted-inspection04-v1','accepted-inspection-standing-v1','accepted-inspection09-one-shot-v1'].includes(config.profile))assert.equal(config.publisherScenario,'normal','synthetic_fixture_forbidden_in_live');
 else assert.equal(config.profile,'synthetic-handoff-v1');
 exact(packet.handoffPublisher,['programs','programClosureSha256']);assert.deepEqual(config.publisherPrograms,packet.handoffPublisher.programs);
 assert.ok(Array.isArray(config.publisherPrograms)&&config.publisherPrograms.length>0&&config.publisherPrograms.length<=32);
 const seen=new Set();for(const row of config.publisherPrograms){exact(row,['path','sha256']);assert.ok(typeof row.path==='string'&&!seen.has(row.path));seen.add(row.path);hash(row.sha256);}
 assert.deepEqual(config.publisherPrograms,[...config.publisherPrograms].sort((a,b)=>a.path.localeCompare(b.path)));
 assert.deepEqual(config.publisherPrograms.map(p=>p.path),inspectionPublisherProgramPaths(config.profile),'exact_publisher_required_source_closure');
 assert.equal(sha(canonical(config.publisherPrograms)),packet.handoffPublisher.programClosureSha256);assert.equal(gate.publisherProgramClosureSha256,packet.handoffPublisher.programClosureSha256);
 validateInspectionPrecheckedReview(gate,packet,{now});windowGuard(packet,now);return snapshot(config);
}
export function validatePublisherParentPrograms(programs,profile){
 assert.ok(['accepted-inspection04-v1','synthetic-handoff-v1','accepted-inspection-standing-v1','accepted-inspection09-one-shot-v1'].includes(profile));assert.ok(Array.isArray(programs)&&programs.length>0&&programs.length<=128,'bounded_publisher_parent_programs');const names=new Set();
 for(const row of programs){exact(row,['path','sha256']);hash(row.sha256);const path=row.path;assert.ok(typeof path==='string'&&!path.includes('..')&&!/[\\\r\n\0]/.test(path)&&!names.has(path),'publisher_unique_public_source');names.add(path);
  const fixedSynthetic=profile==='synthetic-handoff-v1'&&['scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs'].includes(path);
  assert.ok(fixedSynthetic||/^scripts\/lib\/[a-z0-9._-]+[.](?:mjs|ps1)$/.test(path)||path==='scripts/run-h444-er1-inspection-dispatch.mjs'||/^docs\/database\/[a-zA-Z0-9_./-]+[.](?:json|sql)$/.test(path)||/^supabase\/tests\/[a-zA-Z0-9_./-]+[.]sql$/.test(path)||['node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js','node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json'].includes(path),'publisher_public_source_inventory');
 }return true;
}
export function validatePublisherProgramBytes(programs,programBytes,profile='accepted-inspection04-v1'){
 const expected=inspectionPublisherProgramPaths(profile);assert.deepEqual(programs.map(p=>p.path),expected,'exact_publisher_required_source_closure');assert.ok(programBytes instanceof Map);
 assert.deepEqual([...programBytes.keys()].sort(),[...expected].sort());
 for(const row of programs){const bytes=programBytes.get(row.path);assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=1048576);assert.equal(sha(bytes),row.sha256,'publisher_actual_source_bytes_changed');}
 return true;
}
export function validatePublisherSlot(observation,slot){
 exact(observation,['pending','final']);exact(observation.pending,['state','regular','symbolicLink','deviceId','inodeId','bytes','links']);exact(observation.final,['state']);
 const s=observation.pending;assert.equal(s.state,'PRESENT');assert.equal(s.regular,true);assert.equal(s.symbolicLink,false);
 assert.equal(s.deviceId,slot.deviceId);assert.equal(s.inodeId,slot.inodeId);assert.equal(s.bytes,'0');assert.equal(s.links,'1');assert.equal(observation.final.state,'ABSENT');return snapshot(observation);
}
const OBS_COMMON=['schema','action','publisherPid','publisherBirthAt','publisherObservedAt','realHostCimAvailable','slotAclVerified','context','directoryAclSha256','slotAclSha256','acceptedCiphertextAccessed','inventoryContentRead','dpapiPerformed'];
export function validatePublisherObservation(observation,packet,{action,publisherPid,waiting,at}={}){
 exact(observation,action==='fresh'?[...OBS_COMMON,'rootPid','rootBirthAt','rootObservedAt','rootAlive','canonicalCliVerified','observerPid','observerBirthAt','observerObservedAt','observerAlive']:OBS_COMMON);
 assert.equal(observation.schema,'forge.h444-er1-review-publisher-observation.v1');assert.equal(observation.action,action);assert.equal(observation.publisherPid,publisherPid);
 for(const k of ['realHostCimAvailable','slotAclVerified'])assert.equal(observation[k],true);for(const k of ['acceptedCiphertextAccessed','inventoryContentRead','dpapiPerformed'])assert.equal(observation[k],false);
 exact(observation.context,['accountContextSha256','hostContextSha256']);assert.deepEqual(observation.context,packet.context);hash(observation.directoryAclSha256);hash(observation.slotAclSha256);
 const n=publisherTime(stamp(at));assert.ok(publisherTime(observation.publisherBirthAt)<=publisherTime(observation.publisherObservedAt)&&publisherTime(observation.publisherObservedAt)<=n);
 if(action==='fresh'){
  for(const k of ['rootAlive','canonicalCliVerified','observerAlive'])assert.equal(observation[k],true);
  assert.equal(observation.rootPid,waiting.rootPid);assert.equal(observation.observerPid,packet.handoffObserver.pid);assert.equal(observation.observerBirthAt,packet.handoffObserver.birthAt);
  assert.ok(publisherTime(observation.rootBirthAt)>=publisherTime(packet.window.notBefore)&&publisherTime(observation.rootBirthAt)<=publisherTime(waiting.parentWaitingAt));
  for(const k of ['rootObservedAt','observerObservedAt']){const t=publisherTime(observation[k]);assert.ok(t>=publisherTime(waiting.parentWaitingAt)&&t<=n&&n-t<BigInt(HANDOFF_FRESHNESS_MS)*1000000n,'publisher_fresh_real_host_observation');}
 }
 return snapshot(observation);
}
function validateWaiting(waiting,packet,packetSha256,at){
 const expected=createInspectionWaitingReceipt(packet,{packetSha256,rootPid:waiting.rootPid,now:waiting.parentWaitingAt});assert.deepEqual(waiting,expected);
 assert.ok(publisherTime(waiting.parentWaitingAt)<=publisherTime(stamp(at)));return snapshot(waiting);
}
function validateObserverReady(r,packet,waiting,waitingSha256){
 exact(r,['schema','profile','operationId','observerPid','observerBirthAt','rootPid','waitingReceiptSha256','packetSha256','slotRecordSha256','observedAt','slotEmptyVerified','slotFinalAbsent','slotAclVerified','sourcePinsVerified','authenticInputRead','certified']);
 assert.equal(r.schema,PUBLISHER_OBSERVER_READY_SCHEMA);assert.equal(r.profile,packet.profile);assert.equal(r.operationId,packet.operationId);assert.equal(r.rootPid,waiting.rootPid);
 assert.equal(r.observerPid,packet.handoffObserver.pid);assert.equal(r.observerBirthAt,packet.handoffObserver.birthAt);assert.equal(r.waitingReceiptSha256,waitingSha256);assert.equal(r.packetSha256,waiting.packetSha256);assert.equal(r.slotRecordSha256,packet.slotRecordSha256);
 for(const k of ['slotEmptyVerified','slotFinalAbsent','slotAclVerified','sourcePinsVerified'])assert.equal(r[k],true);assert.equal(r.authenticInputRead,false);assert.equal(r.certified,false);
 assert.ok(publisherTime(r.observedAt)>=publisherTime(waiting.parentWaitingAt)&&publisherTime(r.observedAt)<publisherTime(waiting.waitDeadline));
}
function makeLive(packet,gate,waiting,waitingSha256,fresh,reviewedAt){return{
 schema:'forge.h444-er1-inspection-live-review.v1',profile:packet.profile,operationId:packet.operationId,reviewer:gate.reviewer,reviewAgent:gate.reviewAgent,reviewedAt,verdict:'APPROVED_LIVE_HANDOFF',
 rootPid:waiting.rootPid,rootBirthAt:fresh.rootBirthAt,rootObservedAt:fresh.rootObservedAt,rootAlive:true,canonicalCliVerified:true,
 observerPid:fresh.observerPid,observerBirthAt:fresh.observerBirthAt,observerObservedAt:fresh.observerObservedAt,observerAlive:true,
 packetSha256:waiting.packetSha256,packetCoreSha256:inspectionPacketCoreSha256(packet),precheckedReviewSha256:packet.precheckedReviewSha256,ownerApprovalSha256:packet.ownerApprovalSha256,
 slotRecordSha256:packet.slotRecordSha256,waitingReceiptSha256:waitingSha256,outputDirectorySha256:sha(packet.outputDirectory),slotIdentityVerified:true,slotEmptyVerified:true,slotFinalAbsent:true,slotAclVerified:true,
 context:packet.context,authenticInputRead:false,certified:false};}

/** Fixed adapters are reviewed separately. This function never creates a gate,
 * owner authorization, directory, slot, Job, or accepted-source observation. */
export async function runInspectionReviewPublisher({config,packet,gate,configSha256,publisherPid,io,now=()=>new Date(),sleep}){
 packet=snapshot(packet);gate=snapshot(gate);config=validatePublisherConfig(config,packet,gate,{now:now()});hash(configSha256);assert.ok(Number.isSafeInteger(publisherPid)&&publisherPid>0);
 for(const k of ['verifyStatic','read','publish','checkSlot','observeCapability','observeFresh'])assert.equal(typeof io?.[k],'function','publisher_IO_'+k);assert.equal(typeof sleep,'function');
 let armed=false,reviewPublished=false,publicationPublished=false,reviewAttemptSha=null,publicationAttemptSha=null,waiting=null,waitingSha256=null;
 const read=async name=>{const bytes=await io.read(name);if(bytes===null)return null;return{value:parseInspectionHandoffRecord(bytes),sha256:sha(bytes)};};
 const alive=()=>windowGuard(packet,now());
 const withinWait=()=>{alive();assert.ok(waiting&&publisherTime(stamp(now()))<publisherTime(waiting.waitDeadline),'publisher_original_five_minute_wait_closed');};
 async function awaitRecord(name,deadline){while(true){windowGuard(packet,now(),'retention');assert.ok(publisherTime(stamp(now()))<publisherTime(deadline),'publisher_marker_deadline');const r=await read(name);if(r)return r;await sleep(25);}}
 try{
  alive();await io.verifyStatic();alive();assert.equal(await read(HANDOFF_FILES.waiting),null,'publisher_must_prestart_parent');assert.equal(await read(HANDOFF_FILES.review),null);assert.equal(await read(HANDOFF_FILES.publication),null);
  validatePublisherSlot(await io.checkSlot(),packet.request.publicationSlot);
  const capability=validatePublisherObservation(await io.observeCapability(),packet,{action:'capability',publisherPid,at:now()});alive();validatePublisherSlot(await io.checkSlot(),packet.request.publicationSlot);
  await io.publish(HANDOFF_FILES.publisherReady,{schema:PUBLISHER_READY_SCHEMA,profile:packet.profile,operationId:packet.operationId,publisherPid,publisherBirthAt:capability.publisherBirthAt,
   recordedAt:stamp(now()),configSha256,packetSha256:config.packetSha256,precheckedReviewSha256:packet.precheckedReviewSha256,publisherProgramClosureSha256:packet.handoffPublisher.programClosureSha256,
   staticReviewVerified:true,realHostCimCapabilityVerified:true,currentContextAndSlotAclVerified:true,dispatchApprovalPublished:false,authenticInputRead:false,certified:false},{beforePublish:alive});armed=true;
  const w=await awaitRecord(HANDOFF_FILES.waiting,packet.window.dispatchBefore);waiting=validateWaiting(w.value,packet,config.packetSha256,now());waitingSha256=w.sha256;
  withinWait();const observer=await awaitRecord(HANDOFF_FILES.observerReady,waiting.waitDeadline);validateObserverReady(observer.value,packet,waiting,waitingSha256);
  await io.verifyStatic();withinWait();validatePublisherSlot(await io.checkSlot(),packet.request.publicationSlot);
  const fresh=validatePublisherObservation(await io.observeFresh(waiting,observer.value),packet,{action:'fresh',publisherPid,waiting,at:now()});withinWait();validatePublisherSlot(await io.checkSlot(),packet.request.publicationSlot);
  if(config.publisherScenario==='synthetic-late-review'){
   assert.equal(packet.profile,'synthetic-handoff-v1');assert.equal(Date.parse(waiting.waitDeadline)-Date.parse(waiting.parentWaitingAt),HANDOFF_WAIT_MS,'real_five_minute_case_required');
   const lateAt=Date.parse(waiting.parentWaitingAt)+301000;
   while(Date.parse(stamp(now()))<lateAt){windowGuard(packet,now(),'retention');await sleep(Math.min(100,Math.max(1,lateAt-Date.parse(stamp(now())))));}
  }
  const synthetic=config.publisherScenario!=='normal';if(!synthetic)withinWait();else{assert.equal(packet.profile,'synthetic-handoff-v1');windowGuard(packet,now(),'retention');}
  await io.verifyStatic();if(!synthetic){withinWait();validatePublisherObservation(fresh,packet,{action:'fresh',publisherPid,waiting,at:now()});}else windowGuard(packet,now(),'retention');
  const reviewedAt=stamp(now()),review=makeLive(packet,gate,waiting,waitingSha256,fresh,reviewedAt);
  if(config.publisherScenario==='synthetic-invalid-review'){review.packetSha256=sha('SYNTHETIC_INVALID_LIVE_PACKET:'+waiting.packetSha256);assert.notEqual(review.packetSha256,waiting.packetSha256);}
  const publicationGuard=()=>{if(!synthetic){withinWait();validatePublisherObservation(fresh,packet,{action:'fresh',publisherPid,waiting,at:now()});assert.ok(publisherTime(stamp(now()))-publisherTime(reviewedAt)<BigInt(HANDOFF_FRESHNESS_MS)*1000000n);}else windowGuard(packet,now(),'retention');};
  const linkStartedAt=stamp(now());reviewAttemptSha=sha(Buffer.from(JSON.stringify(review,null,2)+'\n'));reviewPublished=null;
  const published=await io.publish(HANDOFF_FILES.review,review,{beforePublish:publicationGuard});hash(published.sha256);assert.equal(published.sha256,reviewAttemptSha);reviewPublished=true;const linkCompletedAt=stamp(now());
  const publication={schema:'forge.h444-er1-inspection-review-publication.v1',profile:packet.profile,operationId:packet.operationId,reviewer:gate.reviewer,reviewAgent:gate.reviewAgent,publisherPid,
   reviewSha256:published.sha256,waitingReceiptSha256:waitingSha256,linkStartedAt,linkCompletedAt,reviewPublishedAt:linkCompletedAt,authenticInputRead:false,certified:false};
  if(!synthetic)validateInspectionLiveReview(review,publication,waiting,{packet,gate,waitingReceiptSha256:waitingSha256,reviewSha256:published.sha256,now:now()});
  publicationAttemptSha=sha(Buffer.from(JSON.stringify(publication,null,2)+'\n'));publicationPublished=null;
  await io.publish(HANDOFF_FILES.publication,publication,{beforePublish:publicationGuard});publicationPublished=true;
  if(synthetic)await io.publish(PUBLISHER_FILES.fixture,{schema:'forge.h444-er1-synthetic-review-fixture.v1',profile:packet.profile,operationId:packet.operationId,publisherScenario:config.publisherScenario,
   observedAt:stamp(now()),parentPolicy:'normal',reviewSha256:published.sha256,intendedBadField:config.publisherScenario==='synthetic-invalid-review'?'packetSha256':'actualPublicationAfterOriginalWaitDeadline',
   actualWaitingAt:waiting.parentWaitingAt,actualWaitDeadline:waiting.waitDeadline,actualPublicationCompletedAt:linkCompletedAt,validLiveAuthority:false,authenticInputRead:false,certified:false},{beforePublish:()=>windowGuard(packet,now(),'retention')});
  let accepted=null,rejected=null;
  while(publisherTime(stamp(now()))<publisherTime(waiting.waitDeadline)){
   windowGuard(packet,now(),'retention');accepted=await read(HANDOFF_FILES.accepted);rejected=await read(HANDOFF_FILES.rejected);if(accepted||rejected)break;await sleep(25);
  }
  accepted??=await read(HANDOFF_FILES.accepted);rejected??=await read(HANDOFF_FILES.rejected);
  if(accepted){assert.equal(synthetic,false,'negative_fixture_unexpectedly_accepted');assert.equal(accepted.value.reviewSha256,published.sha256);assert.equal(accepted.value.waitingReceiptSha256,waitingSha256);assert.equal(accepted.value.packetSha256,config.packetSha256);}
  if(rejected){assert.equal(rejected.value.operationId,packet.operationId);assert.equal(rejected.value.waitingReceiptSha256,waitingSha256);assert.equal(rejected.value.packetSha256,config.packetSha256);}
  const result={schema:'forge.h444-er1-inspection-publisher-result.v1',status:accepted?'PARENT_ACCEPTED':synthetic&&rejected?'SYNTHETIC_REJECTION_OBSERVED':'HOLD',profile:packet.profile,operationId:packet.operationId,
   observedAt:stamp(now()),publisherScenario:config.publisherScenario,configSha256,waitingReceiptSha256:waitingSha256,reviewSha256:published.sha256,publication:publication,
   parentAcceptedAt:accepted?.value.parentAcceptedAt??null,parentAcceptanceReceiptSha256:accepted?.sha256??null,parentRejectionReceiptSha256:rejected?.sha256??null,
   actualApprovalPublished:true,actualPublicationReceiptPublished:true,automaticRetries:0,authenticInputRead:false,certified:false};
  windowGuard(packet,now(),'retention');await io.publish(PUBLISHER_FILES.result,result,{beforePublish:()=>windowGuard(packet,now(),'retention')});return snapshot(result);
 }catch{
  // The fixed create-only writer can throw after visibility. Observe only the
  // exact attempted metadata bytes while still authorized; never infer absence,
  // delete, overwrite, or retry an uncertain publication.
  for(const[name,attempt]of [[HANDOFF_FILES.review,reviewAttemptSha],[HANDOFF_FILES.publication,publicationAttemptSha]])if(attempt){
   let state=null;try{windowGuard(packet,now(),'retention');const bytes=await io.read(name);windowGuard(packet,now(),'retention');state=bytes===null?false:sha(bytes)===attempt?true:null;}catch{/* UNKNOWN remains null. */}
   if(name===HANDOFF_FILES.review)reviewPublished=state;else publicationPublished=state;
  }
  const result={schema:'forge.h444-er1-inspection-publisher-refusal.v1',status:'HOLD',profile:packet.profile,operationId:packet.operationId,observedAt:stamp(now()),publisherScenario:config.publisherScenario,
   reason:'PRECHECK_OR_FRESH_OBSERVATION_OR_ORIGINAL_DEADLINE_REJECTED',armed,waitingReceiptSha256:waitingSha256,actualApprovalPublished:reviewPublished,actualPublicationReceiptPublished:publicationPublished,
   automaticRetries:0,authenticInputRead:false,certified:false};
  if(armed){try{windowGuard(packet,now(),'retention');await io.publish(HANDOFF_FILES.publisherRefused,result,{beforePublish:()=>windowGuard(packet,now(),'retention')});}catch{/* Unpublished/unknown evidence is not retried. */}}
  return snapshot(result);
 }
}
