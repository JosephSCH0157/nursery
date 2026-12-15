// Pure fake-observation policy tests. No slot allocation, filesystem, process,
// ciphertext, plaintext, ACL execution, Job launch or actual cleanup.
import assert from 'node:assert/strict';
import test from 'node:test';
import {INVENTORY_SLOT_SCHEMA,INVENTORY_SLOT_TERMINATION_SCHEMA,inventorySlotNames,
 validateInventorySlot,validateInventorySlotTermination,validateInventorySlotWindow,inventorySlotIdentityMatches,
 planInventorySlotCleanup} from './lib/h444-er1-inventory-slot-policy.mjs';
const operationId='00000000-0000-4000-8000-000000000001',h='a'.repeat(64);
const slot=()=>({schema:INVENTORY_SLOT_SCHEMA,operationId,outputDirectorySha256:h,
 ...inventorySlotNames(operationId),deviceId:'9007199254740993',inodeId:'18446744073709551615'});
const termination=()=>({schema:INVENTORY_SLOT_TERMINATION_SCHEMA,operationId,observation:'actual-close',
 activeProcessesAtClose:0,workerExitObserved:true,actualSupervisorClose:true,gateOpened:true,
 terminationVerified:true,observedAt:'2026-12-15T00:00:00.000Z',observationSha256:'b'.repeat(64)});
const match=()=>({state:'PRESENT',isFile:true,isSymbolicLink:false,deviceId:slot().deviceId,inodeId:slot().inodeId});
const absent=()=>({state:'ABSENT'}),unknown=()=>({state:'UNKNOWN'});
const window=()=>({notBefore:'2026-12-14T23:59:00.000Z',dispatchBefore:'2026-12-15T00:24:00.000Z',expiresAt:'2026-12-15T00:29:00.000Z'});
const actualNow='2026-12-15T00:00:01.000Z';
const context=observations=>({operationId,outputDirectorySha256:h,terminationReceipt:termination(),observations,window:window(),now:actualNow});
test('deterministic operation-owned names and exact large BigInt decimal commitments survive JSON',()=>{
 const s=slot();assert.deepEqual(validateInventorySlot(JSON.parse(JSON.stringify(s)),{operationId,outputDirectorySha256:h}),s);
 assert.equal(s.pendingName,'partial-'+operationId+'.h444enc');assert.equal(s.finalName,'h444-er1-inspection-'+operationId+'.h444enc');
 assert.notEqual(BigInt(s.deviceId),BigInt(Number(s.deviceId)));assert.equal(BigInt(s.inodeId),18446744073709551615n);
});
test('operation/path traversal/wildcards and directory or name substitution reject',()=>{
 for(const op of ['../foreign','*',' '+operationId,operationId.replace('00000000','ABCDEFAB'),'not-uuid'])assert.throws(()=>inventorySlotNames(op));
 for(const mutate of[s=>s.pendingName='../foreign',s=>s.finalName='foreign.h444enc',s=>s.operationId='00000000-0000-4000-8000-000000000002',
 s=>s.outputDirectorySha256='b'.repeat(64),s=>s.extra=true]){
 const s=slot();mutate(s);assert.throws(()=>validateInventorySlot(s,{operationId,outputDirectorySha256:h}));}
});
test('numeric/negative/rounded/leadingzero/unknown identities are never accepted as exact file IDs',()=>{
 for(const value of [9007199254740993,'-1','01','1.0','1e3','', '9'.repeat(129)]){
 const s=slot();s.inodeId=value;assert.throws(()=>validateInventorySlot(s,{operationId,outputDirectorySha256:h}));}
 const zero=slot();zero.inodeId='0';assert.throws(()=>validateInventorySlot(zero,{operationId,outputDirectorySha256:h}));
});
test('actual worker/supervisor/Job0/gate observation is mandatory; kill request and pre-gate are not proof',()=>{
 validateInventorySlotTermination(termination(),{operationId});
 for(const mutate of[r=>r.activeProcessesAtClose=1,r=>r.workerExitObserved=false,r=>r.actualSupervisorClose=false,
 r=>r.gateOpened=false,r=>r.terminationVerified=false,r=>r.observation='kill-requested',
 r=>r.operationId='00000000-0000-4000-8000-000000000002',r=>r.observationSha256=null,
 r=>r.observedAt='2026-12-15 00:00:00',r=>delete r.actualSupervisorClose]){
 const r=termination();mutate(r);assert.throws(()=>validateInventorySlotTermination(r,{operationId}));}
 assert.throws(()=>validateInventorySlotTermination({killRequested:true},{operationId}));
});
test('empty pending prewrite failure nominates only the captured pending identity',()=>{
 const p=planInventorySlotCleanup(slot(),context({pending:match(),final:absent()}));
 assert.deepEqual(p.remove,[slot().pendingName]);assert.deepEqual(p.preserve,[]);assert.equal(p.fullyAbsent,false);assert.equal(p.executionAuthorized,false);
});
test('postlink/lost-ACK state nominates both names only when both identify the same captured inode',()=>{
 const p=planInventorySlotCleanup(slot(),context({pending:match(),final:match()}));
 assert.deepEqual(p.remove,[slot().pendingName,slot().finalName]);assert.deepEqual(p.preserve,[]);
});
test('pending-removed/postlink state can nominate only same-ID final; acknowledged retention is caller-held',()=>{
 const p=planInventorySlotCleanup(slot(),context({pending:absent(),final:match()}));
 assert.deepEqual(p.remove,[slot().finalName]);assert.equal(p.executionAuthorized,false);
});
test('foreign final remains preserved while captured pending is eligible for best-effort cleanup',()=>{
 const foreign={...match(),inodeId:'42'},p=planInventorySlotCleanup(slot(),context({pending:match(),final:foreign}));
 assert.deepEqual(p.remove,[slot().pendingName]);assert.deepEqual(p.preserve,[slot().finalName]);
});
test('foreign pending never aliases captured final, and matching inode on another device is foreign',()=>{
 const foreign={...match(),deviceId:'42'},p=planInventorySlotCleanup(slot(),context({pending:foreign,final:match()}));
 assert.deepEqual(p.remove,[slot().finalName]);assert.deepEqual(p.preserve,[slot().pendingName]);
});
test('symlink, non-file and missing identity observations are preserved even with matching text IDs',()=>{
 for(const changed of [{isSymbolicLink:true},{isFile:false},{inodeId:null},{deviceId:9007199254740993}]){
 const p=planInventorySlotCleanup(slot(),context({pending:{...match(),...changed},final:absent()}));
 assert.deepEqual(p.remove,[]);assert.deepEqual(p.preserve,[slot().pendingName]);
 assert.equal(inventorySlotIdentityMatches(slot(),{...match(),...changed}),false);}
});
test('unknown observation never authorizes deletion; both absent is scoped metadata only',()=>{
 const p=planInventorySlotCleanup(slot(),context({pending:match(),final:unknown()}));
 assert.deepEqual(p.remove,[slot().pendingName]);assert.deepEqual(p.unknown,[slot().finalName]);assert.equal(p.fullyAbsent,false);
 const absentPlan=planInventorySlotCleanup(slot(),context({pending:absent(),final:absent()}));
 assert.equal(absentPlan.fullyAbsent,true);assert.equal(absentPlan.executionAuthorized,false);
});
test('all fake pending/final combinations preserve every foreign/unknown identity',()=>{
 const states=[absent(),unknown(),match(),{...match(),inodeId:'43'}];let cases=0;
 for(const pending of states)for(const final of states){
 const p=planInventorySlotCleanup(slot(),context({pending,final}));
 for(const [name,observation]of[[slot().pendingName,pending],[slot().finalName,final]])
 if(observation.state!=='PRESENT'||!inventorySlotIdentityMatches(slot(),observation))assert.ok(!p.remove.includes(name));
 cases++;
 }assert.equal(cases,16);
});
test('original fixed window admits exact start and rejects allocation cutoff or cleanup expiry',()=>{
 const w=window();validateInventorySlotWindow(w,{phase:'allocate',now:w.notBefore});
 assert.throws(()=>validateInventorySlotWindow(w,{phase:'allocate',now:'2026-12-14T23:58:59.999Z'}),/outside_original_window/);
 assert.throws(()=>validateInventorySlotWindow(w,{phase:'allocate',now:w.dispatchBefore}),/outside_original_window/);
 validateInventorySlotWindow(w,{phase:'cleanup',now:w.dispatchBefore,terminationObservedAt:termination().observedAt});
 assert.throws(()=>validateInventorySlotWindow(w,{phase:'cleanup',now:w.expiresAt,terminationObservedAt:termination().observedAt}),/outside_original_window/);
});
test('extended duration/dispatch, insufficient cleanup reserve and malformed or ambiguous UTC fail closed',()=>{
 for(const change of [{expiresAt:'2026-12-15T00:29:00.001Z'},
 {dispatchBefore:'2026-12-15T00:24:00.001Z'},{dispatchBefore:'2026-12-15T00:25:00.000Z'},
 {dispatchBefore:'2026-12-14T23:59:00.000Z'},{notBefore:'2026-02-30T23:59:00Z'},
 {notBefore:'2026-12-14T23:59:00+00:00'},{notBefore:'2026-12-14 23:59:00'},
 {notBefore:'2026-12-14T23:59:00.0000000001Z'}, {numericCap:60}]){
 assert.throws(()=>validateInventorySlotWindow({...window(),...change},{phase:'allocate',now:actualNow}));}
 const short={notBefore:'2026-12-15T00:00:00Z',dispatchBefore:'2026-12-15T00:05:00Z',expiresAt:'2026-12-15T00:10:00Z'};
 validateInventorySlotWindow(short,{phase:'allocate',now:'2026-12-15T00:01:00Z'});
});
test('fractional UTC comparisons retain exact nanosecond boundary without Date truncation',()=>{
 const w={notBefore:'2026-12-15T00:00:00.000000001Z',dispatchBefore:'2026-12-15T00:25:00.000000001Z',expiresAt:'2026-12-15T00:30:00.000000001Z'};
 assert.throws(()=>validateInventorySlotWindow(w,{phase:'allocate',now:'2026-12-15T00:00:00.000000000Z'}));
 validateInventorySlotWindow(w,{phase:'allocate',now:'2026-12-15T00:25:00.000000000Z'});
 assert.throws(()=>validateInventorySlotWindow(w,{phase:'allocate',now:w.dispatchBefore}));
 validateInventorySlotWindow(w,{phase:'cleanup',now:'2026-12-15T00:30:00.000000000Z',terminationObservedAt:w.notBefore});
 assert.throws(()=>validateInventorySlotWindow(w,{phase:'cleanup',now:w.expiresAt,terminationObservedAt:w.notBefore}));
});
test('stale and future Job0 observations cannot authorize deletion in a new window',()=>{
 for(const observedAt of ['2026-12-14T23:58:59.999Z','2026-12-15T00:00:01.000000001Z',window().expiresAt]){
 const c=context({pending:match(),final:match()});c.terminationReceipt.observedAt=observedAt;
 assert.throws(()=>planInventorySlotCleanup(slot(),c),/stale_or_future_termination/);}
 const c=context({pending:match(),final:absent()});c.now=window().expiresAt;
 assert.throws(()=>planInventorySlotCleanup(slot(),c),/outside_original_window/);
});
test('validated slot/window/termination are immutable data snapshots, not caller-owned references',()=>{
 const original=slot(),s=validateInventorySlot(original,{operationId,outputDirectorySha256:h});
 original.pendingName='foreign';assert.notEqual(s,original);assert.equal(s.pendingName,'partial-'+operationId+'.h444enc');assert.equal(Object.isFrozen(s),true);
 const originalWindow=window(),w=validateInventorySlotWindow(originalWindow,{phase:'allocate',now:new Date(actualNow)});
 originalWindow.expiresAt='2099-01-01T00:00:00Z';assert.equal(w.expiresAt,'2026-12-15T00:29:00.000Z');assert.equal(Object.isFrozen(w),true);
 const originalTerminal=termination(),t=validateInventorySlotTermination(originalTerminal,{operationId});
 originalTerminal.observedAt='2099-01-01T00:00:00Z';assert.equal(t.observedAt,'2026-12-15T00:00:00.000Z');assert.equal(Object.isFrozen(t),true);
});
test('allowed-key getters, symbols and nonenumerable metadata reject before any getter executes',()=>{
 let invoked=0;
 for(const [create,key,validate]of [[slot,'pendingName',v=>validateInventorySlot(v,{operationId,outputDirectorySha256:h})],
 [termination,'observedAt',v=>validateInventorySlotTermination(v,{operationId})],
 [window,'expiresAt',v=>validateInventorySlotWindow(v,{phase:'allocate',now:actualNow})]]){
 const getter=create();Object.defineProperty(getter,key,{enumerable:true,get(){invoked++;return 'foreign';}});assert.throws(()=>validate(getter));
 const symbol=create();symbol[Symbol('extra')]='x';assert.throws(()=>validate(symbol));
 const hidden=create();Object.defineProperty(hidden,key,{enumerable:false,value:hidden[key]});assert.throws(()=>validate(hidden));}
 const observations={pending:match(),final:absent()};Object.defineProperty(observations.pending,'inodeId',{enumerable:true,get(){invoked++;return slot().inodeId;}});
 assert.throws(()=>planInventorySlotCleanup(slot(),context(observations)));assert.equal(invoked,0);
 const top={pending:match(),final:absent()};Object.defineProperty(top,'pending',{enumerable:true,get(){invoked++;return match();}});
 assert.throws(()=>planInventorySlotCleanup(slot(),context(top)));assert.equal(invoked,0);
});
test('clock advancement at cleanup checkpoints never changes the original immutable limits',()=>{
 const original=validateInventorySlotWindow(window(),{phase:'cleanup',now:actualNow,terminationObservedAt:termination().observedAt});
 for(const now of ['2026-12-15T00:28:59.999999999Z',original.expiresAt,'2026-12-15T00:30:00Z']){
 const act=()=>validateInventorySlotWindow(original,{phase:'cleanup',now,terminationObservedAt:termination().observedAt});
 if(now===original.expiresAt||now==='2026-12-15T00:30:00Z')assert.throws(act);else act();}
});
