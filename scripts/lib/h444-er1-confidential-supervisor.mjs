// Pure launch compiler and observed-receipt policy. No process or secret IO.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateInspectionStageReceipts,validateInspectionStageReceiptSummary} from './h444-er1-inspection-stage-receipts.mjs';
import {validateInventoryDiagnosticFields} from './h444-er1-inventory-rejection.mjs';
export const CONFIDENTIAL_SUPERVISOR_SCHEMA='forge.h444-er1-confidential-job.v1';
export const CONFIDENTIAL_CANDIDATE='2205f33d080581bea019728b64e63358b2a769f3';
export const CONFIDENTIAL_WORKER='scripts/lib/h444-er1-confidential-worker.mjs';
export const CONFIDENTIAL_SUPERVISOR='scripts/lib/h444-er1-confidential-supervisor.ps1';
// Existing local Node20.20.0 Windows binary, observed without executing it.
export const CONFIDENTIAL_NODE_SHA256='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0';
const digest=x=>createHash('sha256').update(x).digest('hex');
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const sha=(x,n)=>assert.match(x??'',/^[a-f0-9]{64}$/,n);
const absolute=x=>assert.match(x??'',/^[A-Za-z]:[\\/][^\r\n\0]+$/,'absolute_local_path');
const utc=x=>{assert.match(x??'',/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/,'explicit_UTC');assert.ok(Number.isFinite(Date.parse(x)));return Date.parse(x);};
const TYPESCRIPT_TOOL='node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js';
const REVIEWED_RESOURCES=new Set([TYPESCRIPT_TOOL,'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json',
  'docs/database/certification/storage-full-tail-446.json','docs/database/proposals/h444-quench-public-execute-observation.sql',
  'docs/database/proposals/h444-temporary-role-create.sql','docs/database/proposals/h444-temporary-role-cleanup.sql',
  'supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql','supabase/tests/storage_authentic_predecessor.sql','supabase/tests/storage_successor_hosted_release_contract.sql','scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs']);
export function validateConfidentialLaunchProgramPath(value){
  assert.ok(typeof value==='string'&&(/^scripts\/lib\/[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$/.test(value)||REVIEWED_RESOURCES.has(value)),'closed_local_source_or_reviewed_resource_path');
  return value;
}
/** The independently reviewed executable adapter supplies actual paths/bytes.
 * This compiler neither finds nor reads accepted evidence. */
export function compileConfidentialWorkerRequest(binding,programBytes,now=new Date()) {
  assert.equal(binding.candidate,CONFIDENTIAL_CANDIDATE);assert.match(binding.operationId??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  assert.equal(binding.maximumAttempts,1);assert.equal(binding.automaticRetries,0);
  absolute(binding.sourceRoot);
  assert.ok(['synthetic-offline','accepted-read-only'].includes(binding.evidenceKind));
  for(const k of ['packageSha256','independentReviewSha256','programClosureSha256','moduleGraphProofSha256'])sha(binding[k],k);
  const start=utc(binding.window.notBefore),cutoff=utc(binding.window.dispatchBefore),end=utc(binding.window.expiresAt);
  assert.ok(cutoff>start&&cutoff-start<=25*60000&&end-start<=30*60000&&end-cutoff>=5*60000,'bounded_window_with_cleanup_reserve');
  assert.ok(+now>=start&&+now<cutoff,'dispatch_window_closed');
  assert.ok(programBytes instanceof Map);assert.ok(Array.isArray(binding.programs));
  assert.equal(new Set(binding.programs.map(p=>p.path)).size,binding.programs.length,'unique_programs');
  assert.deepEqual(binding.programs,[...binding.programs].sort((a,b)=>a.path.localeCompare(b.path)),'canonical_program_wire_order');
  assert.deepEqual([...programBytes.keys()].sort(),binding.programs.map(p=>p.path).sort(),'closed_program_membership');
  let total=0;
  for(const p of binding.programs){validateConfidentialLaunchProgramPath(p.path);sha(p.sha256,p.path);const bytes=programBytes.get(p.path);assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=(p.path===TYPESCRIPT_TOOL?16*1024*1024:2*1024*1024),'bounded_program_file');total+=bytes.length;assert.ok(total<=32*1024*1024,'bounded_program_closure');assert.equal(digest(bytes),p.sha256,'program_bytes_changed');}
  assert.equal(digest(canonical([...binding.programs].sort((a,b)=>a.path.localeCompare(b.path)))),binding.programClosureSha256,'program_closure_changed');
  const executableNames=['node','bootstrap','supervisor','processor'];
  for(const name of executableNames){const p=binding.executables[name];absolute(p.absolutePath);sha(p.sha256,name);}
  assert.equal(binding.executables.node.sha256,CONFIDENTIAL_NODE_SHA256,'existing_reviewed_Node_20_20_0');
  assert.equal(binding.executables.bootstrap.path,CONFIDENTIAL_WORKER);assert.equal(binding.executables.supervisor.path,CONFIDENTIAL_SUPERVISOR);
  assert.ok(['scripts/lib/h444-er1-confidential-inspection-worker.mjs','scripts/lib/h444-er1-confidential-synthetic-worker.mjs'].includes(binding.executables.processor.path),'fixed_reviewed_processor');
  if(binding.evidenceKind==='accepted-read-only')assert.equal(binding.executables.processor.path,'scripts/lib/h444-er1-confidential-inspection-worker.mjs');
  else assert.equal(binding.executables.processor.path,'scripts/lib/h444-er1-confidential-synthetic-worker.mjs');
  if(Object.hasOwn(binding.payload??{},'resourcePressureFixture')){assert.equal(binding.evidenceKind,'synthetic-offline','resource_fault_fixture_never_authentic');assert.equal(typeof binding.payload.resourcePressureFixture,'boolean');}
  for(const name of ['bootstrap','supervisor','processor'])assert.equal(binding.executables[name].sha256,binding.programs.find(p=>p.path===binding.executables[name].path)?.sha256,'executable_in_closed_graph');
  assert.equal(binding.limits.memoryBytes,1024*1024*1024);assert.equal(binding.limits.activeProcesses,4);assert.equal(binding.limits.maximumLogicalCpus,3);
  // Payload is configuration only. Ciphertext/source credentials/plaintext must
  // never be transported on argv, stdout, environment, or this launch packet.
  const payload=JSON.stringify(binding.payload);assert.ok(payload&&Buffer.byteLength(payload)<=256*1024,'bounded_worker_configuration');
  const request={...binding,schema:CONFIDENTIAL_SUPERVISOR_SCHEMA};
  const bytes=Buffer.from(JSON.stringify(request));assert.ok(bytes.length<=512*1024,'bounded_private_stdin');
  return {request,bytes,sha256:digest(bytes),powershellArguments:['-NoLogo','-NoProfile','-NonInteractive','-File',binding.executables.supervisor.absolutePath],
    scope:'target-free-read-only-inspection-only',certified:false};
}
export function validateConfidentialJobReceipt(receipt,binding) {
  assert.equal(receipt.schema,CONFIDENTIAL_SUPERVISOR_SCHEMA);assert.equal(receipt.operationId,binding.operationId);
  assert.equal(receipt.candidate,binding.candidate);assert.equal(receipt.programClosureSha256,binding.programClosureSha256);
  assert.equal(receipt.jobAssigned,true);assert.equal(receipt.gateOpened,true);
  assert.equal(receipt.jobFlags,0x2208);assert.equal(receipt.jobMemoryLimit,1024*1024*1024);assert.equal(receipt.jobProcessLimit,4);
  assert.ok(Number.isInteger(receipt.logicalProcessors)&&receipt.logicalProcessors>0);
  assert.equal(receipt.cpuRate,Math.min(10000,Math.floor(30000/receipt.logicalProcessors)));
  assert.equal(receipt.workerExitObserved,true);assert.equal(receipt.activeProcessesAtClose,0);
  assert.equal(receipt.terminationVerified,true);assert.equal(receipt.restored,false);assert.equal(receipt.certified,false);
  assert.equal(receipt.automaticRetries,0);
  assert.ok(['COMPLETED_WITH_HOLDS','HOLD'].includes(receipt.status));
  if(receipt.resourcePressureObserved===true){assert.equal(receipt.status,'HOLD');assert.ok(['RESOURCE_PRESSURE','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'].includes(receipt.reason));}
  if(receipt.reason==='RESOURCE_PRESSURE')assert.equal(receipt.resourcePressureObserved,true);
  if(receipt.resourceAdmissionRejected===true){assert.equal(receipt.status,'HOLD');assert.ok(['RESOURCE_ADMISSION_REJECTED','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'].includes(receipt.reason));}
  if(receipt.resourcePressureInjected===true){assert.equal(binding.evidenceKind,'synthetic-offline');assert.equal(binding.payload.resourcePressureFixture,true);assert.equal(receipt.resourcePressureObserved,true);}
  if(receipt.status==='COMPLETED_WITH_HOLDS'){assert.equal(receipt.workerExitCode,0);assert.equal(receipt.reason,'NATURAL_CLOSE');assert.ok(receipt.result&&typeof receipt.result==='object');}
  return {terminationVerified:true,status:receipt.status,certified:false,restored:false};
}
/** Used by supervisor-policy tests; an observation is not a kill request. */
export function actualConfidentialChildrenClosed(observation,workerPid) {
  assert.ok(Number.isInteger(workerPid)&&workerPid>0);
  return observation?.jobAssigned===true&&observation.activeProcesses===1&&Array.isArray(observation.processIds)&&
    observation.processIds.length===1&&observation.processIds[0]===workerPid;
}
// Same fixed public-result policy as the gated bootstrap and PowerShell parent.
function validatePublicResult(value){
 const allowed=new Set(['schema','status','reason','evidenceKind','encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes','complete','restored','certified','plaintextPublished','automaticRetries','terminationVerified','encryptedPublication','stageReceipts','inventoryRejectionCode','legacyProjectionDiagnostic','secretScreenDiagnostic']);
 assert.ok(value&&Object.getPrototypeOf(value)===Object.prototype&&Reflect.ownKeys(value).every(k=>typeof k==='string'&&allowed.has(k)),'public_result_shape');
 assert.ok(Object.values(Object.getOwnPropertyDescriptors(value)).every(p=>p.enumerable&&Object.hasOwn(p,'value')),'public_result_data_properties');
 assert.ok(['forge.h444-er1-accepted-dependency-inspection.v1','forge.h444-er1-synthetic-confidential-worker.v1','forge.h444-er1-confidential-worker.v1'].includes(value.schema));
 assert.ok(['INSPECTED_WITH_EXPLICIT_HOLDS','HOLD','SYNTHETIC_ONLY'].includes(value.status));
 assert.equal(value.restored,false);assert.equal(value.certified,false);assert.equal(value.automaticRetries,0);
 if(value.reason!==undefined)assert.ok(['INSPECTION_OR_SAFEGUARD_REJECTED','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED','WORKER_BINDING_OR_PREREQUISITE_REJECTED'].includes(value.reason));
 if(value.evidenceKind!==undefined)assert.ok(['accepted-read-only','synthetic-offline'].includes(value.evidenceKind));
 if(value.encryptedInventorySha256!==undefined)sha(value.encryptedInventorySha256,'public_encrypted_inventory');
 for(const key of ['foreignKeyCount','projectionCount'])if(value[key]!==undefined)assert.ok(Number.isSafeInteger(value[key])&&value[key]>=0&&value[key]<=1000000);
 if(value.holdCodes!==undefined)assert.ok(Array.isArray(value.holdCodes)&&value.holdCodes.length<=64&&value.holdCodes.every(k=>typeof k==='string'&&/^[-A-Z0-9_]{1,100}$/.test(k)));
 for(const key of ['complete','plaintextPublished'])if(value[key]!==undefined)assert.equal(value[key],false);
 if(value.terminationVerified!==undefined)assert.equal(typeof value.terminationVerified,'boolean');
 if(value.encryptedPublication!==undefined)assert.ok(['MAY_HAVE_OCCURRED','NOT_STARTED'].includes(value.encryptedPublication));
 if(['forge.h444-er1-accepted-dependency-inspection.v1','forge.h444-er1-confidential-worker.v1'].includes(value.schema))assert.ok(Object.hasOwn(value,'stageReceipts'));
 const stages=Object.hasOwn(value,'stageReceipts')?validateInspectionStageReceipts(value.stageReceipts):null;
 validateInventoryDiagnosticFields(value,stages);
 if(value.status==='INSPECTED_WITH_EXPLICIT_HOLDS'){assert.equal(value.schema,'forge.h444-er1-accepted-dependency-inspection.v1');assert.ok(stages&&['authentication','inventory','publication'].every(k=>stages[k]==='COMPLETED')&&stages.cleanup==='VERIFIED');sha(value.encryptedInventorySha256,'successful_encrypted_inventory');}
 if(value.status==='HOLD'){assert.notEqual(stages?.publication,'COMPLETED');for(const key of ['encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes'])assert.equal(Object.hasOwn(value,key),false);}
 assert.ok(Buffer.byteLength(JSON.stringify(value))<=4096);
}
// Sanitize observations before expected-policy validation; failed facts survive.
export function sanitizeConfidentialSupervisorReceipt(v){
 const keys=new Set(['schema','status','reason','phase','workerCreated','jobAssigned','gateOpened','workerExitObserved','activeProcessesAtClose','terminationVerified','restored','certified','automaticRetries','operationId','candidate','programClosureSha256','logicalProcessors','cpuRate','jobFlags','jobMemoryLimit','jobProcessLimit','workerPid','workerExitCode','noWorkerCreated','result','deadlineReached','stdoutOverflowObserved','stdoutBytesObserved','stderrBytesObserved','drainCheckCount','maximumDrainActiveProcessesObserved','orphanActiveProcessesObserved','publicResultRejected','jobKillRequested','hostReserveBytes','initialHostAvailableBytes','precreationHostAvailableBytes','preworkerHostAvailableBytes','stageReceipts','stageReceiptCount','stageReceiptFinal','resourcePressureObserved','resourcePressureInjected','runtimeHostCheckCount','runtimeHostAvailableBytesMinimum','resourceAdmissionRejected','resourceAdmissionRequiredBytes','resourceAdmissionAvailableBytes']);
 assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).every(k=>typeof k==='string'&&keys.has(k)));assert.ok(Object.values(Object.getOwnPropertyDescriptors(v)).every(p=>p.enumerable&&Object.hasOwn(p,'value')));assert.equal(v.schema,CONFIDENTIAL_SUPERVISOR_SCHEMA);
 const strings={status:['HOLD','COMPLETED_WITH_HOLDS'],reason:['PRE_GATE_REJECTED','NATURAL_CLOSE','CONFIDENTIAL_EXECUTION_REJECTED','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED','RESOURCE_PRESSURE','RESOURCE_ADMISSION_REJECTED'],phase:['INPUT','CONFIG','SOURCE_VERIFICATION','PUBLIC_JOB_COMPILATION','JOB_CREATED','WORKER_STARTING','WORKER_STARTED','JOB_ASSIGNED','READY','GATED','PUBLIC_RESULT','NATURAL_CLOSE']};
 for(const [key,allowed] of Object.entries(strings))assert.ok(allowed.includes(v[key]));
 for(const [key,value] of Object.entries(v))if(!['schema','status','reason','phase','operationId','candidate','programClosureSha256','result','stageReceipts'].includes(key))assert.ok(value===null||typeof value==='boolean'||Number.isSafeInteger(value));
 for(const key of ['resourcePressureObserved','resourcePressureInjected','resourceAdmissionRejected'])if(Object.hasOwn(v,key))assert.equal(typeof v[key],'boolean');
 for(const key of ['runtimeHostCheckCount','runtimeHostAvailableBytesMinimum','resourceAdmissionRequiredBytes','resourceAdmissionAvailableBytes'])if(Object.hasOwn(v,key))assert.ok(v[key]===null||(Number.isSafeInteger(v[key])&&v[key]>=0));
 if(v.resourcePressureObserved===true){assert.equal(v.status,'HOLD');assert.ok(['RESOURCE_PRESSURE','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'].includes(v.reason));}if(v.resourcePressureInjected===true)assert.equal(v.resourcePressureObserved,true);
 if(v.reason==='RESOURCE_PRESSURE')assert.equal(v.resourcePressureObserved,true);if(v.resourcePressureObserved===true){assert.ok(v.runtimeHostCheckCount>0);assert.ok(Number.isSafeInteger(v.runtimeHostAvailableBytesMinimum)&&v.runtimeHostAvailableBytesMinimum>=0);}if(v.resourcePressureInjected===true)assert.ok(v.runtimeHostAvailableBytesMinimum>=2147483648);
 if(v.reason==='RESOURCE_ADMISSION_REJECTED')assert.equal(v.resourceAdmissionRejected,true);if(v.resourceAdmissionRejected===true){assert.equal(v.status,'HOLD');assert.ok(['RESOURCE_ADMISSION_REJECTED','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'].includes(v.reason));assert.ok([2147483648,3221225472].includes(v.resourceAdmissionRequiredBytes));assert.ok(Number.isSafeInteger(v.resourceAdmissionAvailableBytes)&&v.resourceAdmissionAvailableBytes>=0&&v.resourceAdmissionAvailableBytes<v.resourceAdmissionRequiredBytes);assert.equal(v.workerCreated,false);assert.equal(v.gateOpened,false);if(v.resourceAdmissionRequiredBytes===2147483648)assert.equal(v.phase,'INPUT');}
 if(v.operationId!==undefined)assert.match(v.operationId,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);if(v.candidate!==undefined)assert.equal(v.candidate,CONFIDENTIAL_CANDIDATE);if(v.programClosureSha256!==undefined)sha(v.programClosureSha256,'observed_closure');
 if(v.result!==undefined)validatePublicResult(v.result);
 if(v.result?.stageReceipts)assert.equal(Object.hasOwn(v,'stageReceipts'),true,'actual_final_stage_observation_required');
 if(Object.hasOwn(v,'stageReceipts')){
  validateInspectionStageReceiptSummary(v.stageReceipts,v.stageReceiptCount,v.stageReceiptFinal);
  if(v.result?.stageReceipts){assert.equal(v.stageReceiptFinal,true);assert.deepEqual(v.stageReceipts,v.result.stageReceipts);}
 }else{assert.equal(Object.hasOwn(v,'stageReceiptCount'),false);assert.equal(Object.hasOwn(v,'stageReceiptFinal'),false);}
 assert.ok(Buffer.byteLength(JSON.stringify(v))<=8192);return structuredClone(v);
}
/** This asserts actual supervisor observations, never a generic HOLD. */
export function assertSyntheticConfidentialFaultWitness(receipt,mode){
 assert.equal(receipt.jobAssigned,true);assert.equal(receipt.gateOpened,true);assert.equal(receipt.terminationVerified,true);assert.equal(receipt.activeProcessesAtClose,0);assert.equal(receipt.workerExitObserved,true);
 if(['success','public-helper'].includes(mode)){assert.equal(receipt.status,'COMPLETED_WITH_HOLDS');assert.equal(receipt.reason,'NATURAL_CLOSE');assert.ok(receipt.drainCheckCount>=(mode==='public-helper'?2:1));assert.equal(receipt.maximumDrainActiveProcessesObserved,1);return;}
 assert.equal(receipt.status,'HOLD');assert.equal(receipt.jobKillRequested,true);
 if(mode==='resource-pressure'){assert.equal(receipt.reason,'RESOURCE_PRESSURE');assert.equal(receipt.resourcePressureObserved,true);assert.equal(receipt.resourcePressureInjected,true);assert.ok(receipt.runtimeHostCheckCount>0);assert.ok(receipt.runtimeHostAvailableBytesMinimum>=2147483648);return;}
 if(mode==='nested-active'){assert.ok(receipt.drainCheckCount>=1);assert.ok(receipt.maximumDrainActiveProcessesObserved>=2);}
 else if(mode==='nested-orphan'){assert.equal(receipt.workerExitCode,0);assert.equal(receipt.phase,'PUBLIC_RESULT');assert.ok(receipt.orphanActiveProcessesObserved>=1);}
 else if(mode==='stdout-overflow'){assert.equal(receipt.stdoutOverflowObserved,true);assert.ok(receipt.stdoutBytesObserved>8192);}
 else if(mode==='stderr-fault'){assert.ok(receipt.stderrBytesObserved>0);}
 else if(['forged-result','forged-array-result'].includes(mode)){assert.equal(receipt.publicResultRejected,true);}
 else if(mode==='silent-stall'){assert.equal(receipt.phase,'GATED');assert.equal(receipt.deadlineReached,true);}
 else assert.fail('unreviewed_synthetic_fault_mode');
}
