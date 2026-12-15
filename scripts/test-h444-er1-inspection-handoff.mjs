// Pure fake-clock/IO policy tests. These are not native timing or process proof.
import test from 'node:test';import assert from 'node:assert/strict';import{createHash}from'node:crypto';
import{HANDOFF_FILES,HANDOFF_WAIT_MS,HANDOFF_FRESHNESS_MS,HANDOFF_GATE_SCHEMA,HANDOFF_LIVE_SCHEMA,HANDOFF_PUBLICATION_SCHEMA,
inspectionPacketCoreSha256,validateInspectionPrecheckedReview,createInspectionWaitingReceipt,validateInspectionLiveReview,
parseInspectionHandoffRecord,waitForInspectionHandoff}from'./lib/h444-er1-inspection-handoff.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),h=n=>String(n).repeat(64),bytes=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const start=Date.parse('2026-12-16T12:00:00Z'),iso=n=>new Date(n).toISOString();
function fixture(profile='synthetic-handoff-v1'){
 const packet={profile,operationId:'11111111-2222-4333-8444-555555555555',outputDirectory:'D:/FAKE-UNIT-ONLY',
 operatorProgramSha256:h(1),ownerApprovalSha256:h(2),slotRecordSha256:h(3),programClosureSha256:h(4),moduleGraphProofSha256:h(5),
 context:{accountContextSha256:h(6),hostContextSha256:h(7)},window:{notBefore:iso(start),dispatchBefore:iso(start+1500000),expiresAt:iso(start+1800000)},
 request:{operator:'mock-operator',reviewer:'mock-independent'},expected:{custodySha256:h(8),riskRenewalSha256:h(9),independentReviewSha256:h(1)},
 handoffObserver:{pid:345,birthAt:iso(start-1000)},handoffPublisher:{programs:[{path:'scripts/lib/publisher.mjs',sha256:h(8)}],programClosureSha256:h(9)},
 publicationPolicy:'normal',precheckedReviewSha256:null,limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3},executables:{node:'pinned'}};
 const gate={schema:HANDOFF_GATE_SCHEMA,reviewKind:'STATIC_PRECHECK',reviewer:packet.request.reviewer,reviewAgent:'/mock-independent',
 reviewedAt:iso(start+1000),packetCoreSha256:inspectionPacketCoreSha256(packet),operatorProgramSha256:packet.operatorProgramSha256,
 programClosureSha256:packet.programClosureSha256,moduleGraphProofSha256:packet.moduleGraphProofSha256,ownerApprovalSha256:packet.ownerApprovalSha256,
 slotRecordSha256:packet.slotRecordSha256,profile,operationId:packet.operationId,outputDirectorySha256:sha(packet.outputDirectory),
 publicationPolicy:'normal',publisherScenario:'normal',publisherProgramClosureSha256:packet.handoffPublisher.programClosureSha256,
 maximumAttempts:1,automaticRetries:0,verdict:'APPROVED_PRECHECKED_HANDOFF',authenticInputRead:false,certified:false};
 packet.precheckedReviewSha256=sha(bytes(gate));return{packet,gate};
}
function pair(f,w,ws){
 const review={schema:HANDOFF_LIVE_SCHEMA,profile:f.packet.profile,operationId:f.packet.operationId,reviewer:f.gate.reviewer,reviewAgent:f.gate.reviewAgent,
 reviewedAt:iso(start+10050),verdict:'APPROVED_LIVE_HANDOFF',rootPid:w.rootPid,rootBirthAt:iso(start+1),rootObservedAt:iso(start+10049),rootAlive:true,canonicalCliVerified:true,
 observerPid:345,observerBirthAt:f.packet.handoffObserver.birthAt,observerObservedAt:iso(start+10049),observerAlive:true,
 packetSha256:w.packetSha256,packetCoreSha256:w.packetCoreSha256,precheckedReviewSha256:w.precheckedReviewSha256,ownerApprovalSha256:w.ownerApprovalSha256,
 slotRecordSha256:w.slotRecordSha256,waitingReceiptSha256:ws,outputDirectorySha256:w.outputDirectorySha256,
 slotIdentityVerified:true,slotEmptyVerified:true,slotFinalAbsent:true,slotAclVerified:true,context:structuredClone(f.packet.context),authenticInputRead:false,certified:false};
 const publication={schema:HANDOFF_PUBLICATION_SCHEMA,profile:f.packet.profile,operationId:f.packet.operationId,reviewer:f.gate.reviewer,reviewAgent:f.gate.reviewAgent,
 publisherPid:678,reviewSha256:sha(bytes(review)),waitingReceiptSha256:ws,linkStartedAt:iso(start+10051),linkCompletedAt:iso(start+10052),reviewPublishedAt:iso(start+10052),authenticInputRead:false,certified:false};
 return{review,publication};
}
test('core digest excludes exactly gate SHA and denies accessors or silent JSON losses',()=>{
 const f=fixture(),d=inspectionPacketCoreSha256(f.packet);
 assert.equal(inspectionPacketCoreSha256({...f.packet,precheckedReviewSha256:h(2)}),d);
 for(const k of Object.keys(f.packet).filter(k=>k!=='precheckedReviewSha256')){const p=structuredClone(f.packet);p[k]={changed:k};assert.notEqual(inspectionPacketCoreSha256(p),d);}
 assert.throws(()=>inspectionPacketCoreSha256({...f.packet,precheckedReviewSha256:undefined}));
 let invoked=0;const p={...f.packet};Object.defineProperty(p,'window',{enumerable:true,get(){invoked++;return f.packet.window;}});
 assert.throws(()=>inspectionPacketCoreSha256(p));assert.equal(invoked,0);
});
test('static precheck binds actor/core/publisher and cannot authorize synthetic scenario in real profile',()=>{
 const f=fixture();validateInspectionPrecheckedReview(f.gate,f.packet,{now:new Date(start+10000)});
 for(const change of[g=>g.reviewAgent='/root',g=>g.packetCoreSha256=h(3),g=>g.ownerApprovalSha256=h(4),g=>g.publisherProgramClosureSha256=h(2),g=>g.maximumAttempts=2,g=>g.certified=true]){
 const g=structuredClone(f.gate);change(g);assert.throws(()=>validateInspectionPrecheckedReview(g,f.packet,{now:new Date(start+10000)}));}
 const real=fixture('accepted-inspection04-v1');real.gate.publisherScenario='synthetic-invalid-review';assert.throws(()=>validateInspectionPrecheckedReview(real.gate,real.packet,{now:new Date(start+10000)}));
});
test('live acceptance rejects wrong PID/body/observer/slot/publication facts and30s edge',()=>{
 const f=fixture(),w=createInspectionWaitingReceipt(f.packet,{packetSha256:h(8),rootPid:123,now:new Date(start+10000)}),ws=sha(bytes(w)),p=pair(f,w,ws);
 const options={packet:f.packet,gate:f.gate,waitingReceiptSha256:ws,reviewSha256:sha(bytes(p.review)),now:new Date(start+10100)};
 validateInspectionLiveReview(p.review,p.publication,w,options);
 for(const change of[r=>r.packetSha256=h(3),r=>r.rootPid=999,r=>r.rootBirthAt=iso(start-1),r=>r.rootAlive=false,r=>r.observerPid=999,
 r=>r.observerBirthAt=iso(start),r=>r.observerAlive=false,r=>r.rootObservedAt=iso(start+9999),r=>r.slotIdentityVerified=false,
 r=>r.slotEmptyVerified=false,r=>r.slotFinalAbsent=false,r=>r.slotAclVerified=false,r=>r.context.accountContextSha256=h(1),r=>r.extra=true]){
 const r=structuredClone(p.review);change(r);assert.throws(()=>validateInspectionLiveReview(r,p.publication,w,{...options,reviewSha256:sha(bytes(r))}));}
 for(const change of[p=>p.reviewSha256=h(3),p=>p.reviewPublishedAt=iso(start+10051),p=>p.linkStartedAt=iso(start+10049),p=>p.linkCompletedAt=iso(start+310000)]){
 const pub=structuredClone(p.publication);change(pub);assert.throws(()=>validateInspectionLiveReview(p.review,pub,w,options));}
 assert.throws(()=>validateInspectionLiveReview(p.review,p.publication,w,{...options,now:new Date(start+40050)}));
 for(const b of[Buffer.from([255]),Buffer.from('{}'),Buffer.from('{"a":1,"a":2}\n')])assert.throws(()=>parseInspectionHandoffRecord(b));
});
async function runMock(profile,kind){
 const f=fixture(profile),files=new Map(),events=[];let tick=start+10000;
 const publish=(name,value,{beforePublish=()=>{}}={})=>{
 if(name===HANDOFF_FILES.accepted&&kind==='late-acceptance')tick=start+310000;
 if(name===HANDOFF_FILES.accepted&&kind==='stale-acceptance')tick=start+40050;
 beforePublish();assert.equal(files.has(name),false);const b=bytes(value);files.set(name,b);events.push(name);return{sha256:sha(b)};};
 const io={exists:name=>files.has(name),read:name=>files.get(name),publish,onWaiting:w=>{
 events.push('WAIT_STDOUT');assert.ok(files.has(HANDOFF_FILES.waiting));if(kind==='late')return;
 const p=pair(f,w,w.waitingReceiptSha256);if(kind==='invalid')p.review.packetSha256=h(3);
 p.publication.reviewSha256=sha(bytes(p.review));publish(HANDOFF_FILES.review,p.review);if(kind!=='missing-publication')publish(HANDOFF_FILES.publication,p.publication);tick=start+10100;}};
 const promise=waitForInspectionHandoff({packet:f.packet,packetSha256:h(8),gate:f.gate,rootPid:123,io,now:()=>new Date(tick),sleep:async ms=>{tick+=ms;}});
 if(kind==='normal'){const r=await promise;assert.ok(files.has(HANDOFF_FILES.accepted));assert.ok(Date.parse(r.parentAcceptedAt)>=Date.parse(r.publication.linkCompletedAt));}
 else{await assert.rejects(promise,['invalid','stale-acceptance'].includes(kind)?/LIVE_HANDOFF_REJECTED/:/HANDOFF_DEADLINE_REACHED/);
 assert.equal(files.has(HANDOFF_FILES.accepted),false);const r=JSON.parse(files.get(HANDOFF_FILES.rejected));assert.equal(r.childStarted,false);
 if(!['invalid','stale-acceptance'].includes(kind))assert.equal(Date.parse(r.parentRejectedAt)-Date.parse(r.parentWaitingAt),300000);}
 assert.ok(events.indexOf(HANDOFF_FILES.waiting)<events.indexOf('WAIT_STDOUT'));
}
test('same shared function accepts both profiles only after both durable live records',async()=>{
 for(const profile of['accepted-inspection04-v1','synthetic-handoff-v1'])await runMock(profile,'normal');
});
test('same normal-policy handoff rejects actual bad body and five-minute late/incomplete pair',async()=>{
 assert.equal(HANDOFF_WAIT_MS,300000);assert.equal(HANDOFF_FRESHNESS_MS,30000);
 for(const kind of['invalid','late','missing-publication'])await runMock('synthetic-handoff-v1',kind);
});
test('accepted receipt visibility is refused when its atomic publication reaches five minutes or thirty-second staleness',async()=>{
 for(const kind of['late-acceptance','stale-acceptance'])await runMock('synthetic-handoff-v1',kind);
});
