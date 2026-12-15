// Parent-only task file lifecycle. Never reads ciphertext/plaintext or source.
// Controlled writer: owner/SYSTEM DACL, no reparses, actual owned Job0. The
// accepted same-account residual remains; checks/unlink are not atomic OS delete.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {open,lstat,realpath,unlink} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {INVENTORY_SLOT_SCHEMA,inventorySlotNames,validateInventorySlot,
 validateInventorySlotTermination,validateInventorySlotWindow,inventorySlotIdentityMatches,
 planInventorySlotCleanup} from './h444-er1-inventory-slot-policy.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const samePath=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
function clockGuard(window,{phase,now,terminal}){
 assert.ok(now===undefined||typeof now==='function','inventory_slot_clock_function');
 assert.ok(window&&Object.getPrototypeOf(window)===Object.prototype,'inventory_slot_window_object');
 const names=Reflect.ownKeys(window),expected=['dispatchBefore','expiresAt','notBefore'];
 assert.ok(names.length===3&&names.every(k=>typeof k==='string')&&[...names].sort().every((k,i)=>k===expected[i]),'inventory_slot_window_fields');
 const descriptors=Object.getOwnPropertyDescriptors(window);
 for(const name of names)assert.ok(Object.hasOwn(descriptors[name],'value')&&descriptors[name].enumerable,'inventory_slot_data_only');
 const snapshot=Object.freeze(Object.fromEntries(names.map(name=>[name,descriptors[name].value])));
 const clock=now??(()=>new Date());
 const fixed=validateInventorySlotWindow(snapshot,{phase,now:clock(),terminationObservedAt:terminal?.observedAt});
 return {window:fixed,clock,check:()=>validateInventorySlotWindow(fixed,{phase,now:clock(),terminationObservedAt:terminal?.observedAt})};
}
async function directoryReady(directory,check){
 check();assert.ok(typeof directory==='string'&&directory===resolve(directory),'exact_resolved_slot_directory');
 for(let current=directory;;current=dirname(current)){
  check();const s=await lstat(current,{bigint:true});check();
  assert.ok(s.isDirectory()&&!s.isSymbolicLink(),'slot_directory_reparse_or_type');
  check();const actual=await realpath(current);check();assert.ok(samePath(actual,current),'slot_directory_realpath');
  if(dirname(current)===current)break;
 }
 return sha(directory);
}
function identity(s){
 assert.ok(typeof s.dev==='bigint'&&typeof s.ino==='bigint','exact_bigint_slot_identity');
 return {isFile:s.isFile(),isSymbolicLink:s.isSymbolicLink(),deviceId:s.dev.toString(),inodeId:s.ino.toString()};
}
async function observe(file,check){
 check();let stat,error;
 try{stat=await lstat(file,{bigint:true});}catch(e){error=e;}check();
 if(error)return error.code==='ENOENT'?{state:'ABSENT'}:{state:'UNKNOWN'};
 try{return{state:'PRESENT',...identity(stat)};}catch{return{state:'UNKNOWN'};}
}
async function acl(verifyFileAcl,file,check){
 check();assert.equal(typeof verifyFileAcl,'function','actual_slot_acl_verifier_required');
 const r=await verifyFileAcl([file]);check();
 for(const k of ['schema','verified','fileCount','accountContextSha256','metadataSha256']){
  const d=r&&Object.getOwnPropertyDescriptor(r,k);assert.ok(d&&Object.hasOwn(d,'value'),'actual_slot_acl_data_required');
 }
 assert.ok(r.schema==='forge.h444-er1-file-acl-observation.v1'&&r.verified===true&&r.fileCount===1,'actual_slot_acl_required');
 for(const k of ['accountContextSha256','metadataSha256'])assert.match(r[k]??'',/^[a-f0-9]{64}$/,'actual_slot_acl_commitment');
}
async function closeOwned(handle,check){
 if(!handle)return;let failure;
 try{check();}catch(e){failure=e;}
 // Releasing an owned kernel handle is unconditional, even after expiry. No
 // path read/create/delete follows; late release can never report success.
 try{await handle.close();}catch(e){failure??=e;}
 try{check();}catch(e){failure??=e;}
 if(failure)throw failure;
}
export async function allocateInventorySlot(directory,operationId,{verifyFileAcl,window,now}={}){
 const guarded=clockGuard(window,{phase:'allocate',now}),check=guarded.check;
 check();const outputDirectorySha256=await directoryReady(directory,check);check();
 const names=inventorySlotNames(operationId);
 for(const name of Object.values(names)){check();const state=await observe(join(directory,name),check);check();
  assert.equal(state.state,'ABSENT','slot_name_already_present_or_unknown');}
 let handle,slot;
 try{
  check();handle=await open(join(directory,names.pendingName),'wx',0o600);check();
  check();await handle.sync();check();
  check();const s=await handle.stat({bigint:true});check();
  assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size===0n&&s.nlink===1n,'new_empty_single_link_slot_required');
  const id=identity(s);
  slot=validateInventorySlot({schema:INVENTORY_SLOT_SCHEMA,operationId,outputDirectorySha256,...names,
   deviceId:id.deviceId,inodeId:id.inodeId},{operationId,outputDirectorySha256});
  check();const before=await observe(join(directory,slot.pendingName),check);check();
  assert.ok(inventorySlotIdentityMatches(slot,before),'slot_identity_changed');
  check();await acl(verifyFileAcl,join(directory,slot.pendingName),check);check();
  check();const after=await observe(join(directory,slot.pendingName),check);check();
  assert.ok(inventorySlotIdentityMatches(slot,after),'slot_identity_changed_after_acl');
  check();const final=await handle.stat({bigint:true});check();
  assert.ok(final.size===0n&&final.nlink===1n,'slot_changed_before_worker');
  check();const finalName=await observe(join(directory,slot.finalName),check);check();
  assert.equal(finalName.state,'ABSENT','slot_final_appeared_before_worker');
  check();await directoryReady(directory,check);check();return slot;
 }catch{
  const error=new Error('INVENTORY_SLOT_ALLOCATION_HOLD');if(slot)error.slotDescriptor=slot;throw error;
 }finally{
  try{await closeOwned(handle,check);}catch{const error=new Error('INVENTORY_SLOT_CLOSE_UNVERIFIED');if(slot)error.slotDescriptor=slot;throw error;}
 }
}
export async function cleanupInventorySlot(directory,slot,{verifyFileAcl,terminationReceipt,publicationDisposition,window,now}={}){
 const result={schema:'forge.h444-er1-inventory-slot-cleanup.v1',operationId:null,status:'HOLD_UNVERIFIED',
  pendingPathAbsent:null,finalPathAbsent:null,removedNames:[],preservedNames:[],unverifiedNames:[],
  controlledWriterPreconditionRequired:true,sourceRead:false};
 try{
  assert.equal(publicationDisposition,'ABANDONED','retained_inventory_cleanup_forbidden');
  assert.equal(typeof directory,'string','exact_slot_directory');
  const op=slot&&Object.getOwnPropertyDescriptor(slot,'operationId');
  assert.ok(op&&Object.hasOwn(op,'value'),'inventory_slot_data_only');
  slot=validateInventorySlot(slot,{operationId:op.value,outputDirectorySha256:sha(directory)});
  result.operationId=slot.operationId;
  const terminal=validateInventorySlotTermination(terminationReceipt,{operationId:slot.operationId});
  const guarded=clockGuard(window,{phase:'cleanup',now,terminal}),check=guarded.check;
  check();await directoryReady(directory,check);check();
  const paths={pending:join(directory,slot.pendingName),final:join(directory,slot.finalName)};
  check();const pendingObserved=await observe(paths.pending,check);check();
  check();const finalObserved=await observe(paths.final,check);check();
  const plan=planInventorySlotCleanup(slot,{operationId:slot.operationId,outputDirectorySha256:sha(directory),
   terminationReceipt:terminal,observations:{pending:pendingObserved,final:finalObserved},window:guarded.window,now:guarded.clock()});
  result.preservedNames.push(...plan.preserve);result.unverifiedNames.push(...plan.unknown);
  for(const name of plan.remove){
   const file=join(directory,name);let handle;
   try{
    check();const before=await observe(file,check);check();if(before.state==='ABSENT')continue;
    assert.ok(inventorySlotIdentityMatches(slot,before),'foreign_slot_identity');
    check();handle=await open(file,'r');check();
    check();const opened=await handle.stat({bigint:true});check();
    assert.ok(inventorySlotIdentityMatches(slot,identity(opened)),'opened_foreign_slot_identity');
    check();await acl(verifyFileAcl,file,check);check();
    check();await directoryReady(directory,check);check();
    check();const fresh=await observe(file,check);check();
    assert.ok(inventorySlotIdentityMatches(slot,fresh),'slot_identity_changed_before_remove');
    check();await unlink(file);result.removedNames.push(name);check();
   }catch{
    if(result.removedNames.includes(name))result.unverifiedNames.push(name);else result.preservedNames.push(name);
   }finally{await closeOwned(handle,check);}
  }
  check();const pending=await observe(paths.pending,check);check();
  check();const final=await observe(paths.final,check);check();
  result.pendingPathAbsent=pending.state==='ABSENT';result.finalPathAbsent=final.state==='ABSENT';
  check();
  if(result.pendingPathAbsent&&result.finalPathAbsent&&result.preservedNames.length===0&&result.unverifiedNames.length===0)
   result.status='KNOWN_PATHS_ABSENT';
  result.preservedNames=[...new Set(result.preservedNames)];result.unverifiedNames=[...new Set(result.unverifiedNames)];
  check();return result;
 }catch{result.status='HOLD_UNVERIFIED';return result;}
}
