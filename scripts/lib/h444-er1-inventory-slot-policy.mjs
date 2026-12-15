// Pure inventory-slot policy. No IO/process operations; metadata alone cannot
// authenticate filesystem identity, ACLs, Job state or the caller's original binding.
import assert from 'node:assert/strict';
export const INVENTORY_SLOT_SCHEMA='forge.h444-er1-inventory-slot.v1';
export const INVENTORY_SLOT_TERMINATION_SCHEMA='forge.h444-er1-inventory-slot-job-zero.v1';
const SLOT_KEYS=['schema','operationId','outputDirectorySha256','pendingName','finalName','deviceId','inodeId'];
const record=v=>v&&Object.getPrototypeOf(v)===Object.prototype;
function keys(v,names){
 assert.ok(record(v),'inventory_slot_object');
 const own=Reflect.ownKeys(v),expected=[...names].sort();
 assert.ok(own.length===expected.length&&own.every(k=>typeof k==='string'),'inventory_slot_fields');
 assert.ok([...own].sort().every((k,i)=>k===expected[i]),'inventory_slot_fields');
 for(const k of own){const d=Object.getOwnPropertyDescriptor(v,k);
  assert.ok(d&&Object.hasOwn(d,'value')&&d.enumerable,'inventory_slot_data_only');}
}
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/,'inventory_slot_hash');
const uuid=v=>assert.match(v??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,'inventory_slot_operation');
const decimal=(v,positive=false)=>{assert.ok(typeof v==='string'&&v.length<=128&&/^(?:0|[1-9][0-9]*)$/.test(v),'inventory_slot_decimal_identity');
 assert.ok(BigInt(v)>=(positive?1n:0n),'inventory_slot_identity');};
function utc(value){
 assert.equal(typeof value,'string','inventory_slot_UTC_required');
 const m=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(value);
 assert.ok(m,'inventory_slot_UTC_required');
 const base=Date.parse(m[1]+'Z');assert.ok(Number.isFinite(base),'inventory_slot_time');
 assert.equal(new Date(base).toISOString().slice(0,19),m[1],'inventory_slot_calendar');
 return BigInt(base)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));
}
export function validateInventorySlotWindow(window,{phase,now,terminationObservedAt}={}){
 keys(window,['notBefore','dispatchBefore','expiresAt']);
 assert.ok(['allocate','cleanup'].includes(phase),'inventory_slot_window_phase');
 const start=utc(window.notBefore),cutoff=utc(window.dispatchBefore),end=utc(window.expiresAt);
 const minute=60000000000n;
 assert.ok(end>start&&end-start<=30n*minute,'inventory_slot_30min_window');
 assert.ok(cutoff>start&&cutoff<=start+25n*minute&&end-cutoff>=5n*minute,'inventory_slot_dispatch_reserve');
 const actual=utc(now instanceof Date?now.toISOString():now);
 assert.ok(actual>=start&&actual<(phase==='allocate'?cutoff:end),'inventory_slot_outside_original_window');
 if(phase==='cleanup'){
  const observed=utc(terminationObservedAt);
  assert.ok(observed>=start&&observed<end&&observed<=actual,'inventory_slot_stale_or_future_termination');
 }
 return Object.freeze({...window});
}
export function inventorySlotNames(operationId){uuid(operationId);return Object.freeze({
 pendingName:'partial-'+operationId+'.h444enc',finalName:'h444-er1-inspection-'+operationId+'.h444enc'});}
export function validateInventorySlot(slot,{operationId,outputDirectorySha256}={}){
 keys(slot,SLOT_KEYS);uuid(operationId);hash(outputDirectorySha256);
 assert.equal(slot.schema,INVENTORY_SLOT_SCHEMA,'inventory_slot_schema');
 assert.equal(slot.operationId,operationId,'inventory_slot_operation_changed');
 assert.equal(slot.outputDirectorySha256,outputDirectorySha256,'inventory_slot_directory_changed');
 const names=inventorySlotNames(operationId);
 assert.equal(slot.pendingName,names.pendingName,'inventory_slot_pending_name');
 assert.equal(slot.finalName,names.finalName,'inventory_slot_final_name');
 decimal(slot.deviceId);decimal(slot.inodeId,true);
 return Object.freeze({...slot});
}
export function validateInventorySlotTermination(receipt,{operationId}={}){
 keys(receipt,['schema','operationId','observation','activeProcessesAtClose','workerExitObserved',
  'actualSupervisorClose','gateOpened','terminationVerified','observedAt','observationSha256']);
 assert.equal(receipt.schema,INVENTORY_SLOT_TERMINATION_SCHEMA,'actual_job_zero_receipt_required');
 assert.equal(receipt.operationId,operationId,'job_zero_operation_changed');
 assert.equal(receipt.observation,'actual-close','actual_job_observation_required');
 assert.equal(receipt.activeProcessesAtClose,0,'actual_job_zero_required');
 assert.equal(receipt.workerExitObserved,true,'worker_exit_required');
 assert.equal(receipt.actualSupervisorClose,true,'supervisor_close_required');
 assert.equal(receipt.gateOpened,true,'pre_gate_cleanup_held');
 assert.equal(receipt.terminationVerified,true,'termination_unverified');
 utc(receipt.observedAt);hash(receipt.observationSha256);
 return Object.freeze({...receipt});
}
function observation(v){
 assert.ok(record(v),'inventory_slot_observation');
 const state=Object.getOwnPropertyDescriptor(v,'state');
 assert.ok(state&&Object.hasOwn(state,'value'),'inventory_slot_data_only');
 assert.ok(['ABSENT','PRESENT','UNKNOWN'].includes(state.value),'inventory_slot_observation');
 keys(v,state.value==='PRESENT'?['state','isFile','isSymbolicLink','deviceId','inodeId']:['state']);
 return Object.freeze({...v});
}
export function inventorySlotIdentityMatches(slot,observed){
 try{
  keys(slot,SLOT_KEYS);
  keys(observed,Object.hasOwn(observed,'state')?['state','isFile','isSymbolicLink','deviceId','inodeId']:['isFile','isSymbolicLink','deviceId','inodeId']);
  return observed.isFile===true&&observed.isSymbolicLink===false&&typeof observed.deviceId==='string'
   &&typeof observed.inodeId==='string'&&observed.deviceId===slot.deviceId&&observed.inodeId===slot.inodeId;
 }catch{return false;}
}
export function planInventorySlotCleanup(slot,{operationId,outputDirectorySha256,terminationReceipt,observations,window,now}={}){
 slot=validateInventorySlot(slot,{operationId,outputDirectorySha256});
 const terminal=validateInventorySlotTermination(terminationReceipt,{operationId});
 validateInventorySlotWindow(window,{phase:'cleanup',now,terminationObservedAt:terminal.observedAt});
 keys(observations,['pending','final']);
 const snapshots={pending:observation(observations.pending),final:observation(observations.final)};
 const remove=[],preserve=[],unknown=[];
 for(const[kind,name]of[['pending',slot.pendingName],['final',slot.finalName]]){
  const v=snapshots[kind];
  if(v.state==='UNKNOWN')unknown.push(name);
  else if(v.state==='PRESENT'){if(inventorySlotIdentityMatches(slot,v))remove.push(name);else preserve.push(name);}
 }
 return {schema:'forge.h444-er1-inventory-slot-cleanup-plan.v1',operationId,remove,preserve,unknown,
  fullyAbsent:remove.length===0&&preserve.length===0&&unknown.length===0,executionAuthorized:false};
}
