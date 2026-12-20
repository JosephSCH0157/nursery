// Resource admission and stop decisions only. No ledger, process, acquisition,
// credential or filesystem access. The live observer reads Windows RAM only.
import assert from 'node:assert/strict';
import {types} from 'node:util';
import {observeH444HostHeadroom,H444_HOST_RESERVE_BYTES,H444_HOST_OBSERVATION_MAX_AGE_MS} from './h444-er1-host-headroom.mjs';

export const H444_JOB_MEMORY_BYTES=1024**3;
export const H444_ADMISSION_SCHEMA='forge.h444-er1-execution-admission.v1';
export const H444_WORKLOADS=Object.freeze(['INSPECTION_JOB','METADATA_HELPER']);
export const H444_ADMISSION_PHASES=Object.freeze(['PRE_RESERVATION','PRE_LAUNCH','PRE_HELPER','RUNNING']);
const REASONS=new Set(['NONE','RESOURCE_OBSERVATION_INVALID','RESOURCE_OBSERVATION_STALE','RESOURCE_BELOW_ADMISSION_BUDGET','DATA_ACCESS_AUTHORITY_NOT_STARTED','DATA_ACCESS_AUTHORITY_EXPIRED','ADMISSION_BINDING_INVALID','OPERATIONAL_LIMIT_REACHED']);
const observedAdmissions=new WeakSet();
function plain(value,keys){
 assert.ok(value&&typeof value==='object'&&!types.isProxy(value)&&Object.getPrototypeOf(value)===Object.prototype,'admission_plain_data');
 const ds=Object.getOwnPropertyDescriptors(value);assert.deepEqual(Reflect.ownKeys(ds).sort(),[...keys].sort(),'admission_exact_fields');
 for(const d of Object.values(ds))assert.ok(d.enumerable&&Object.hasOwn(d,'value'),'admission_no_accessor');
}
function utc(value){assert.equal(typeof value,'string');assert.match(value,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/);const at=Date.parse(value);assert.ok(Number.isFinite(at)&&new Date(at).toISOString().slice(0,19)===value.slice(0,19));return at;}
function hash(value){assert.match(value??'',/^[a-f0-9]{64}$/,'admission_body_sha256');}
function nowValue(now){const value=now instanceof Date?now.toISOString():now;utc(value);return value;}
function windowValue(value){plain(value,['notBefore','expiresAt']);const start=utc(value.notBefore),end=utc(value.expiresAt);assert.ok(end>start);return {notBefore:value.notBefore,expiresAt:value.expiresAt};}
function workloadBudget(workload,phase){
 assert.ok(H444_WORKLOADS.includes(workload));assert.ok(H444_ADMISSION_PHASES.includes(phase));
 const jobMemoryBytes=workload==='INSPECTION_JOB'?H444_JOB_MEMORY_BYTES:0;
 // The one-GiB Job ceiling can otherwise consume its own supervisor reserve.
 // This is admission arithmetic, not a change to the Job or metadata limits.
 return {jobMemoryBytes,hostReserveBytes:H444_HOST_RESERVE_BYTES,requiredAvailableBytes:H444_HOST_RESERVE_BYTES+(phase==='RUNNING'?0:jobMemoryBytes)};
}
function memoryValue(value,now){
 plain(value,['schema','source','platform','observedAt','availableBytes','totalBytes','reserveBytes']);
 assert.equal(value.schema,'forge.h444-er1-windows-host-headroom.v1');assert.equal(value.source,'node:os.freemem/totalmem');assert.equal(value.platform,'win32');assert.equal(value.reserveBytes,H444_HOST_RESERVE_BYTES);
 assert.ok(Number.isSafeInteger(value.totalBytes)&&value.totalBytes>0);assert.ok(Number.isSafeInteger(value.availableBytes)&&value.availableBytes>=0&&value.availableBytes<=value.totalBytes);
 const observed=utc(value.observedAt),at=utc(now);assert.ok(observed<=at,'admission_future_memory');
 return {schema:value.schema,source:value.source,platform:value.platform,observedAt:value.observedAt,availableBytes:value.availableBytes,totalBytes:value.totalBytes,reserveBytes:value.reserveBytes,ageMs:at-observed};
}
export function assessH444ExecutionAdmission({phase='PRE_RESERVATION',workload='INSPECTION_JOB',bindingSha256,authorityWindow,observation,now=new Date()}={}){
 let observedAt=null,budget=null,window=null,memory=null,reasonCode='ADMISSION_BINDING_INVALID';
 try{observedAt=nowValue(now);hash(bindingSha256);budget=workloadBudget(workload,phase);window=windowValue(authorityWindow);
  if(utc(observedAt)<utc(window.notBefore))reasonCode='DATA_ACCESS_AUTHORITY_NOT_STARTED';
  else if(utc(observedAt)>=utc(window.expiresAt))reasonCode='DATA_ACCESS_AUTHORITY_EXPIRED';
  else{reasonCode='RESOURCE_OBSERVATION_INVALID';memory=memoryValue(observation,observedAt);
   reasonCode=memory.ageMs>H444_HOST_OBSERVATION_MAX_AGE_MS?'RESOURCE_OBSERVATION_STALE':memory.availableBytes<budget.requiredAvailableBytes?'RESOURCE_BELOW_ADMISSION_BUDGET':'NONE';}
 }catch{}
 const admission=Object.freeze({schema:H444_ADMISSION_SCHEMA,status:reasonCode==='NONE'?'READY':'HOLD',reasonCode,phase:H444_ADMISSION_PHASES.includes(phase)?phase:null,workload:H444_WORKLOADS.includes(workload)?workload:null,
  bindingSha256:typeof bindingSha256==='string'&&/^[a-f0-9]{64}$/.test(bindingSha256)?bindingSha256:null,observedAt,authorityWindow:window?Object.freeze(window):null,
  memory:memory?Object.freeze(memory):null,budget:budget?Object.freeze(budget):null,reservationConsumed:false,processLaunched:false,sourceContentAccessed:false,automaticRetries:0,certified:false});observedAdmissions.add(admission);return admission;
}
export function sanitizeH444ExecutionAdmission(value){assert.ok(value&&observedAdmissions.has(value),'only_actual_local_admission_facts');return structuredClone(value);}
export class H444AdmissionHoldError extends Error{constructor(admission){super('H444_RESOURCE_OR_AUTHORITY_HOLD');this.name='H444AdmissionHoldError';this.admission=admission;}}
export function requireH444ExecutionAdmission(options={}){const {observeMemory=observeH444HostHeadroom,...fields}=options;let observation;try{observation=observeMemory();}catch{observation=null;}const admission=assessH444ExecutionAdmission({...fields,observation});if(admission.status!=='READY')throw new H444AdmissionHoldError(admission);return admission;}
export function requireH444PreReservationAdmission(options={}){return requireH444ExecutionAdmission({...options,phase:'PRE_RESERVATION',workload:'INSPECTION_JOB'});}
export function validateH444ExecutionAdmission(value,{bindingSha256,phase='PRE_RESERVATION',workload='INSPECTION_JOB',authorityWindow,now=new Date()}={}){
 plain(value,['schema','status','reasonCode','phase','workload','bindingSha256','observedAt','authorityWindow','memory','budget','reservationConsumed','processLaunched','sourceContentAccessed','automaticRetries','certified']);
 assert.equal(value.schema,H444_ADMISSION_SCHEMA);assert.equal(value.phase,phase);assert.equal(value.workload,workload);assert.equal(value.bindingSha256,bindingSha256);assert.equal(value.status,'READY');assert.equal(value.reasonCode,'NONE');assert.deepEqual(value.authorityWindow,authorityWindow);
 plain(value.memory,['schema','source','platform','observedAt','availableBytes','totalBytes','reserveBytes','ageMs']);
 const {ageMs,...observation}=value.memory;assert.ok(Number.isSafeInteger(ageMs)&&ageMs>=0);
 assert.ok(utc(value.observedAt)<=utc(nowValue(now)),'admission_proof_not_from_future');assert.deepEqual(memoryValue(observation,value.observedAt),value.memory,'admission_observation_age_truthful');
 const assessed=assessH444ExecutionAdmission({phase,workload,bindingSha256,authorityWindow,observation,now});assert.equal(assessed.status,'READY','admission_must_still_be_fresh');assert.deepEqual(value.budget,assessed.budget);
 for(const k of ['reservationConsumed','processLaunched','sourceContentAccessed','certified'])assert.equal(value[k],false);assert.equal(value.automaticRetries,0);return value;
}
// An adapter must apply STOP_OWNED_JOB through its existing task-owned Job
// handle and retain actual closure facts. This function never terminates a PID.
export function decideH444ExecutionMonitor({bindingSha256,authorityWindow,observation,startedAt,operationalLimitMs,now=new Date()}={}){
 const admission=assessH444ExecutionAdmission({phase:'RUNNING',workload:'INSPECTION_JOB',bindingSha256,authorityWindow,observation,now});let reasonCode=admission.reasonCode;
 try{assert.ok(Number.isSafeInteger(operationalLimitMs)&&operationalLimitMs>0);const elapsed=utc(nowValue(now))-utc(startedAt);assert.ok(elapsed>=0);if(reasonCode==='NONE'&&elapsed>=operationalLimitMs)reasonCode='OPERATIONAL_LIMIT_REACHED';}catch{reasonCode='ADMISSION_BINDING_INVALID';}
 assert.ok(REASONS.has(reasonCode));return Object.freeze({schema:'forge.h444-er1-execution-monitor.v1',action:reasonCode==='NONE'?'CONTINUE':'STOP_OWNED_JOB',reasonCode,observedAt:admission.observedAt,
  confidentialAccessMayContinue:reasonCode==='NONE',automaticRetries:0,unrelatedProcessesAuthorized:false,reservationReusable:false,certified:false});
}
export function classifyH444OwnedJobStop(value){
 plain(value,['actualSupervisorClose','workerExitObserved','activeProcessesAtClose','terminationVerified','sourceAccessCeased']);
 const verified=value.actualSupervisorClose===true&&value.workerExitObserved===true&&value.activeProcessesAtClose===0&&value.terminationVerified===true&&value.sourceAccessCeased===true;
 return Object.freeze({schema:'forge.h444-er1-owned-job-stop.v1',status:'HOLD',closure:verified?'VERIFIED':'UNVERIFIED',furtherAuthenticExecutionAllowed:false,automaticRetries:0,certified:false});
}
