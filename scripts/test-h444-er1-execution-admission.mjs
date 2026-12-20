// Disposable in-memory fixtures only. No real reservation, private path,
// native helper, Job, decryption, source acquisition or host configuration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assessH444ExecutionAdmission,requireH444ExecutionAdmission,requireH444PreReservationAdmission,validateH444ExecutionAdmission,sanitizeH444ExecutionAdmission,H444AdmissionHoldError,decideH444ExecutionMonitor,classifyH444OwnedJobStop} from './lib/h444-er1-execution-admission.mjs';
import {standingPreparationHold} from './prepare-h444-er1-standing-inspection.mjs';
import {compileConfidentialWorkerRequest,CONFIDENTIAL_CANDIDATE,CONFIDENTIAL_NODE_SHA256,sanitizeConfidentialSupervisorReceipt,validateConfidentialJobReceipt,assertSyntheticConfidentialFaultWitness} from './lib/h444-er1-confidential-supervisor.mjs';
import {parseResourceSupervisionArgs} from './test-h444-er1-resource-supervision-native.mjs';
const G=1024**3,h='a'.repeat(64),now='2026-12-20T01:00:00.000Z',window={notBefore:'2026-12-20T00:50:00.000Z',expiresAt:'2026-12-20T01:10:00.000Z'};
const sha=v=>createHash('sha256').update(v).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function memory(availableBytes=3*G){return{schema:'forge.h444-er1-windows-host-headroom.v1',source:'node:os.freemem/totalmem',platform:'win32',observedAt:now,availableBytes,totalBytes:32*G,reserveBytes:2*G};}
function options(extra={}){return{bindingSha256:h,authorityWindow:{...window},now,...extra};}
function admitted(extra={}){const {bytes=3*G,...rest}=extra;return requireH444PreReservationAdmission(options({observeMemory:()=>memory(bytes),...rest}));}

test('one-GiB Job admission protects two-GiB supervision reserve without raising either cap',()=>{
 const p=admitted();assert.equal(p.status,'READY');assert.deepEqual(p.budget,{jobMemoryBytes:G,hostReserveBytes:2*G,requiredAvailableBytes:3*G});
 assert.equal(p.reservationConsumed,false);assert.equal(p.processLaunched,false);assert.equal(p.sourceContentAccessed,false);assert.equal(p.automaticRetries,0);assert.equal(p.certified,false);
 assert.doesNotThrow(()=>validateH444ExecutionAdmission(p,options()));
});
test('insufficient pre-reservation memory defers before a reserve or source callback can run',()=>{
 let reserved=0,sourceReads=0;const publish=()=>{requireH444PreReservationAdmission(options({observeMemory:()=>memory(3*G-1)}));reserved++;sourceReads++;};
 assert.throws(publish,e=>e instanceof H444AdmissionHoldError&&e.admission.reasonCode==='RESOURCE_BELOW_ADMISSION_BUDGET');assert.equal(reserved,0);assert.equal(sourceReads,0);
});
test('metadata-only helper keeps its exact two-GiB contract rather than inheriting a Job budget',()=>{
 const p=requireH444ExecutionAdmission(options({phase:'PRE_HELPER',workload:'METADATA_HELPER',observeMemory:()=>memory(2*G)}));assert.equal(p.budget.requiredAvailableBytes,2*G);assert.equal(p.budget.jobMemoryBytes,0);
 assert.throws(()=>requireH444ExecutionAdmission(options({phase:'PRE_HELPER',workload:'METADATA_HELPER',observeMemory:()=>memory(2*G-1)})),H444AdmissionHoldError);
 assert.throws(()=>admitted({bytes:2*G}),H444AdmissionHoldError);
});
for(const [label,change,reason]of [
 ['old sample',v=>v.observedAt='2026-12-20T00:59:29.999Z','RESOURCE_OBSERVATION_STALE'],
 ['future sample',v=>v.observedAt='2026-12-20T01:00:00.001Z','RESOURCE_OBSERVATION_INVALID'],
 ['guest instead of host',v=>v.platform='linux','RESOURCE_OBSERVATION_INVALID'],
 ['different reserve',v=>v.reserveBytes=1,'RESOURCE_OBSERVATION_INVALID'],
 ['nonnumeric memory',v=>v.availableBytes='4000000000','RESOURCE_OBSERVATION_INVALID'],
 ['memory over physical total',v=>v.availableBytes=40*G,'RESOURCE_OBSERVATION_INVALID'],
 ['negative memory',v=>v.availableBytes=-1,'RESOURCE_OBSERVATION_INVALID'],
 ['unknown body field',v=>v.extra='SECRET_SENTINEL','RESOURCE_OBSERVATION_INVALID'],
])test('resource observation rejects '+label,()=>{const observation=memory();change(observation);const p=assessH444ExecutionAdmission(options({observation}));assert.equal(p.status,'HOLD');assert.equal(p.reasonCode,reason);assert.doesNotMatch(JSON.stringify(p),/SECRET_SENTINEL/);});
test('observation accessors and proxies are rejected without invoking their traps',()=>{
 let traps=0;const accessor=memory();Object.defineProperty(accessor,'availableBytes',{enumerable:true,get(){traps++;return 9*G;}});
 for(const observation of [accessor,new Proxy(memory(),{get(){traps++;throw Error('SECRET_SENTINEL');},ownKeys(){traps++;throw Error('SECRET_SENTINEL');}})])assert.equal(assessH444ExecutionAdmission(options({observation})).status,'HOLD');assert.equal(traps,0);
});
test('expired or future data-access authority does not become a memory or administrative waiver',()=>{
 for(const [authorityWindow,reason]of [[{notBefore:window.notBefore,expiresAt:now},'DATA_ACCESS_AUTHORITY_EXPIRED'],[{notBefore:'2026-12-20T01:00:00.001Z',expiresAt:window.expiresAt},'DATA_ACCESS_AUTHORITY_NOT_STARTED']]){
  const p=assessH444ExecutionAdmission(options({authorityWindow,observation:memory(20*G)}));assert.equal(p.status,'HOLD');assert.equal(p.reasonCode,reason);assert.equal(p.reservationConsumed,false);
 }
});
test('readiness cannot be replayed for a different body, phase, workload or expired sample',()=>{
 const p=admitted();for(const mutate of [v=>v.bindingSha256='b'.repeat(64),v=>v.phase='PRE_LAUNCH',v=>v.workload='METADATA_HELPER',v=>v.now='2026-12-20T01:00:30.001Z']){const args=options();mutate(args);assert.throws(()=>validateH444ExecutionAdmission(p,args));}
 const forged=structuredClone(p);forged.memory.ageMs=100;assert.throws(()=>validateH444ExecutionAdmission(forged,options()));
});
test('actual resource HOLD remains sanitized and cannot be replaced by arbitrary diagnostics',()=>{
 let p;try{admitted({bytes:G});}catch(e){p=e.admission;}assert.equal(sanitizeH444ExecutionAdmission(p).reasonCode,'RESOURCE_BELOW_ADMISSION_BUDGET');
 // The creator's independently pinned lazy loader has not run in this pure
 // test. Its exported formatter must reject even this foreign proof pointer.
 assert.equal(standingPreparationHold(null,p).resourceAdmissionRejected,true);
 assert.equal(standingPreparationHold(null,{private:'SECRET_SENTINEL'}).resourceAdmissionRejected,true);assert.doesNotMatch(JSON.stringify(standingPreparationHold(null,{private:'SECRET_SENTINEL'})),/SECRET_SENTINEL/);assert.throws(()=>sanitizeH444ExecutionAdmission(structuredClone(p)));
});
test('pressure during execution stops only the owned Job and never authorizes an automatic retry',()=>{
 const base=options({startedAt:'2026-12-20T00:59:00.000Z',operationalLimitMs:120000,observation:memory(2*G)});assert.equal(decideH444ExecutionMonitor(base).action,'CONTINUE');
 const result=decideH444ExecutionMonitor({...base,observation:memory(2*G-1)});assert.equal(result.action,'STOP_OWNED_JOB');assert.equal(result.reasonCode,'RESOURCE_BELOW_ADMISSION_BUDGET');assert.equal(result.unrelatedProcessesAuthorized,false);assert.equal(result.automaticRetries,0);assert.equal(result.reservationReusable,false);
});
test('operational timeout and security expiry remain distinct bounded stop causes',()=>{
 const base=options({startedAt:'2026-12-20T00:59:00.000Z',operationalLimitMs:60000,observation:memory(2*G)});assert.equal(decideH444ExecutionMonitor(base).reasonCode,'OPERATIONAL_LIMIT_REACHED');
 assert.equal(decideH444ExecutionMonitor({...base,authorityWindow:{...window,expiresAt:now}}).reasonCode,'DATA_ACCESS_AUTHORITY_EXPIRED');
});
test('kill requested or elapsed time alone never establishes actual owned termination',()=>{
 const observed={actualSupervisorClose:true,workerExitObserved:true,activeProcessesAtClose:0,terminationVerified:true,sourceAccessCeased:true};assert.equal(classifyH444OwnedJobStop(observed).closure,'VERIFIED');
 for(const mutate of [v=>v.actualSupervisorClose=false,v=>v.workerExitObserved=null,v=>v.activeProcessesAtClose=1,v=>v.activeProcessesAtClose=null,v=>v.terminationVerified=false,v=>v.sourceAccessCeased=false]){const v={...observed};mutate(v);const result=classifyH444OwnedJobStop(v);assert.equal(result.closure,'UNVERIFIED');assert.equal(result.furtherAuthenticExecutionAllowed,false);assert.equal(result.automaticRetries,0);}
});
function launch(kind='synthetic-offline'){
 const paths=['scripts/lib/h444-er1-confidential-worker.mjs','scripts/lib/h444-er1-confidential-supervisor.ps1','scripts/lib/h444-er1-confidential-'+(kind==='synthetic-offline'?'synthetic':'inspection')+'-worker.mjs'];
 const programBytes=new Map(paths.sort((a,b)=>a.localeCompare(b)).map(p=>[p,Buffer.from('GENERATED DISPOSABLE PROGRAM '+p)])),programs=[...programBytes].map(([path,b])=>({path,sha256:sha(b)}));
 const binding={candidate:CONFIDENTIAL_CANDIDATE,operationId:'11111111-1111-4111-8111-111111111111',maximumAttempts:1,automaticRetries:0,sourceRoot:'D:/generated-disposable-fixture',evidenceKind:kind,packageSha256:h,independentReviewSha256:h,programClosureSha256:sha(canonical(programs)),moduleGraphProofSha256:h,
  window:{notBefore:'2026-12-20T00:59:00.000Z',dispatchBefore:'2026-12-20T01:04:00.000Z',expiresAt:'2026-12-20T01:09:00.000Z'},programs,executables:{node:{absolutePath:'C:/generated/node.exe',sha256:CONFIDENTIAL_NODE_SHA256},...Object.fromEntries(['bootstrap','supervisor','processor'].map((role,index)=>{const path=paths.find(p=>p.endsWith(index===0?'confidential-worker.mjs':index===1?'supervisor.ps1':(kind==='synthetic-offline'?'synthetic':'inspection')+'-worker.mjs'));return[role,{path,absolutePath:'D:/generated-disposable-fixture/'+path,sha256:programs.find(p=>p.path===path).sha256}];}))},limits:{memoryBytes:G,activeProcesses:4,maximumLogicalCpus:3},payload:{mode:'silent-stall',resourcePressureFixture:true}};
 return {binding,programBytes};
}
test('resource-pressure injection is synthetic-only and cannot bypass actual resource checks',()=>{
 const f=launch();assert.doesNotThrow(()=>compileConfidentialWorkerRequest(f.binding,f.programBytes,new Date(now)));
 for(const value of [true,false]){const r=launch('accepted-read-only');r.binding.payload.resourcePressureFixture=value;assert.throws(()=>compileConfidentialWorkerRequest(r.binding,r.programBytes,new Date(now)),/resource_fault_fixture_never_authentic/);}
 const bad=launch();bad.binding.payload.resourcePressureFixture='true';assert.throws(()=>compileConfidentialWorkerRequest(bad.binding,bad.programBytes,new Date(now)));
});
function pressureReceipt(binding){return{schema:'forge.h444-er1-confidential-job.v1',status:'HOLD',reason:'RESOURCE_PRESSURE',phase:'GATED',operationId:binding.operationId,candidate:binding.candidate,programClosureSha256:binding.programClosureSha256,
 workerCreated:true,jobAssigned:true,gateOpened:true,workerExitObserved:true,activeProcessesAtClose:0,terminationVerified:true,jobFlags:0x2208,jobMemoryLimit:G,jobProcessLimit:4,logicalProcessors:12,cpuRate:2500,restored:false,certified:false,automaticRetries:0,
 jobKillRequested:true,resourcePressureObserved:true,resourcePressureInjected:true,runtimeHostCheckCount:2,runtimeHostAvailableBytesMinimum:3*G};}
test('resource cause survives verified stop and cannot turn unknown closure into success',()=>{
 const f=launch(),r=pressureReceipt(f.binding);assert.doesNotThrow(()=>sanitizeConfidentialSupervisorReceipt(r));assert.doesNotThrow(()=>validateConfidentialJobReceipt(r,f.binding));assert.doesNotThrow(()=>assertSyntheticConfidentialFaultWitness(r,'resource-pressure'));
 const bad={...r,reason:'CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED',workerExitObserved:false,activeProcessesAtClose:null,terminationVerified:false};assert.equal(sanitizeConfidentialSupervisorReceipt(bad).resourcePressureObserved,true);assert.throws(()=>validateConfidentialJobReceipt(bad,f.binding));
 assert.throws(()=>validateConfidentialJobReceipt(r,launch('accepted-read-only').binding));assert.throws(()=>sanitizeConfidentialSupervisorReceipt({...r,resourcePressureObserved:false}));
});
test('early two-GiB input refusal and three-GiB Job refusal preserve their distinct actual measurements',()=>{
 for(const required of [2*G,3*G]){const r={...pressureReceipt(launch().binding),reason:'RESOURCE_ADMISSION_REJECTED',phase:required===2*G?'INPUT':'JOB_CREATED',workerCreated:false,jobAssigned:false,gateOpened:false,workerExitObserved:false,activeProcessesAtClose:null,terminationVerified:false,resourcePressureObserved:false,resourcePressureInjected:false,runtimeHostCheckCount:0,runtimeHostAvailableBytesMinimum:null,resourceAdmissionRejected:true,resourceAdmissionRequiredBytes:required,resourceAdmissionAvailableBytes:required-1};
  const safe=sanitizeConfidentialSupervisorReceipt(r);assert.equal(safe.resourceAdmissionAvailableBytes,required-1);assert.equal(safe.terminationVerified,false);assert.throws(()=>validateConfidentialJobReceipt(safe,launch().binding));assert.throws(()=>sanitizeConfidentialSupervisorReceipt({...r,resourceAdmissionAvailableBytes:required}));
 }
});
test('opt-in native generated driver accepts only fixed reviewed-source and fresh run identity arguments',()=>{
 const args=['--synthetic-only','--run-id','11111111-1111-4111-8111-111111111111','--proof-closure-sha256',h];assert.equal(parseResourceSupervisionArgs(args).proofClosureSha256,h);
 for(const mutate of [a=>a[0]='--authentic',a=>a[1]='--output-directory',a=>a[2]='../../accepted-inspection-08',a=>a[4]='unreviewed',a=>a.push('--retry')]){const a=[...args];mutate(a);assert.throws(()=>parseResourceSupervisionArgs(a));}
});
test('native supervisor polls actual memory before gate and while gated; owned-Job cleanup is unchanged',()=>{
 const source=readFileSync(new URL('./lib/h444-er1-confidential-supervisor.ps1',import.meta.url),'utf8');
 assert.match(source,/RequireJobAdmission[\s\S]*3221225472/);assert.match(source,/while\(-not \$ready\)\{CheckRuntimeHostReserve/);assert.match(source,/CheckRuntimeHostReserve;SendPrivate \$packet/);assert.match(source,/while\(\$true\)\{\s*CheckRuntimeHostReserve/);
 assert.match(source,/\$config\.evidenceKind -ceq 'synthetic-offline'/);assert.match(source,/\$receipt\.resourcePressureInjected=\$injected/);assert.match(source,/\$receipt\.runtimeHostAvailableBytesMinimum=\$available/);
 assert.match(source,/\$job\.Kill\(\)/);assert.match(source,/\$cleanupUntil=\[DateTimeOffset\]::UtcNow.AddSeconds\(10\)/);const executableLines=source.split('\n').filter(line=>!line.trimStart().startsWith('#')).join('\n');assert.doesNotMatch(executableLines,/Stop-Process|taskkill|Set-ItemProperty|Set-CimInstance|Set-WmiInstance|\bdocker(?:\.exe)?\b/i);
});
