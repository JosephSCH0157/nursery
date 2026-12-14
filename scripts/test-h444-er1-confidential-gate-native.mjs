// SYNTHETIC public startup comparison. Never sends OPEN_GATE or reads accepted data.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {open,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(process.platform,'win32');assert.ok(process.argv.includes('--synthetic-gate-only'));
const initialHostHeadroom=requireH444HostHeadroom();
const index=process.argv.indexOf('--evidence-dir');assert.ok(index>0);
const evidence=resolve(process.argv[index+1]),root=resolve('.');
assert.equal(evidence.toLowerCase(),resolve(root,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213').toLowerCase());
assert.ok((await lstat(evidence)).isDirectory());assert.equal((await realpath(evidence)).toLowerCase(),evidence.toLowerCase());
const powershell=resolve(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
const bootstrap=resolve('scripts/lib/h444-er1-confidential-worker.mjs'),supervisor=resolve('scripts/lib/h444-er1-confidential-supervisor.ps1'),diagnostic=resolve('scripts/lib/h444-er1-confidential-gate-diagnostic.ps1');
assert.equal(sha(readFileSync(process.execPath)),'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0');
assert.equal(sha(readFileSync(bootstrap)),'d2d72c95807d56bf0f6d314b660347cc4a5600f233f6bda5386f5d7627979bcd');
assert.equal(sha(readFileSync(supervisor)),'f5b8ff1b8fbc21474b700fe4d54d2896f0d192003bd868f84d85bafea2db12a5');
const env={};for(const k of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'])if(process.env[k])env[k]=process.env[k];
env.PATH=dirname(process.execPath)+';'+resolve(process.env.SystemRoot,'System32')+';'+dirname(powershell);
async function journal(op,stage,value){const b=Buffer.from(JSON.stringify(value)+'\n'),file=resolve(evidence,'h444-er1-gate-diagnostic-'+op+'-'+stage+'.json');const h=await open(file,'wx',0o600);try{await h.writeFile(b);await h.sync();}finally{await h.close();}return sha(b);}
function execute(executable,args,{input=null,timeoutMs,op,mode,entryPathMode,baseline=false}){
 const hostHeadroom=requireH444HostHeadroom();
 return new Promise(resolveDone=>{
  const startedAt=new Date().toISOString(),child=spawn(executable,args,{env,windowsHide:true,cwd:root,stdio:['pipe','pipe','pipe']});
  let stdout=Buffer.alloc(0),stderrBytes=0,overflow=false,actualClose=false,killRequested=false,readyObserved=false,readyAt=null,deadlineElapsed=false,settled=false,tail='',launchDurable=true,launchPromise=Promise.resolve();
  const finish=async code=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(killTimer);if(!actualClose){for(const s of [child.stdin,child.stdout,child.stderr])try{s.destroy();}catch{};try{child.unref();}catch{}}await launchPromise;resolveDone({op,mode,pid:child.pid??null,startedAt,finishedAt:new Date().toISOString(),hostHeadroom,actualClose,code,killRequested,overflow,stderrBytes,stdout,readyObserved,readyAt,deadlineElapsed,launchDurable});};
  let killTimer;const stop=()=>{if(settled||killRequested)return;killRequested=true;try{child.kill();}catch{};killTimer=setTimeout(()=>finish(null),1000);};
  const timer=setTimeout(()=>{deadlineElapsed=true;stop();},timeoutMs);
  child.stdin.on('error',()=>{});child.on('error',()=>{if(!child.pid)finish(null);else stop();});child.on('close',code=>{actualClose=true;finish(code);});
  child.stderr.on('data',b=>{stderrBytes+=b.length;if(stderrBytes>4096){overflow=true;stop();}});
  child.stdout.on('data',b=>{
   if(stdout.length+b.length>16384){overflow=true;stop();return;}stdout=Buffer.concat([stdout,b]);
   if(baseline){tail+=b.toString('utf8');let split;while((split=tail.indexOf('\n'))>=0){const line=tail.slice(0,split).trim();tail=tail.slice(split+1);try{const value=JSON.parse(line);
    if(value.type==='READY'&&value.schema==='forge.h444-er1-confidential-job.v1'&&!readyObserved){readyObserved=true;readyAt=new Date().toISOString();child.stdin.end();}
    else assert.deepEqual(value,{type:'FAULT',reason:'CONFIDENTIAL_WORKER_REJECTED'});
   }catch{overflow=true;stop();}}}
  });
  launchPromise=(async()=>{try{
   if(op)await journal(op,'launched',{schema:'forge.h444-er1-gate-diagnostic-launch.v1',op,mode,entryPathMode,pid:child.pid??null,startedAt,outerNodePid:process.pid});
   if(input!==null)child.stdin.end(input); // Only diagnostic config to PS, never a worker gate packet.
  }catch{launchDurable=false;stop();}})();
 });
}
function publicReceipt(value){
 const keys=new Set(['schema','status','phase','operationId','mode','entryPathMode','readyObserved','readyDeadlineElapsed','workerCreated','jobAssigned','workerExitObserved','naturalWorkerExitObserved','jobActiveAtClose','terminationVerified','forcedJobTerminationRequested','gateOpened','processorImported','authenticInputRead','dpapiExecuted','certified','inputVerifiedAt','compilationCompletedAt','logicalProcessors','cpuRate','jobFlags','jobMemoryLimit','jobProcessLimit','workerPid','workerStartedAt','jobAssignedAt','readyObservedAt','expectedEofFaultObserved','stdoutBytesAvailableBeforeTermination','stderrBytesAvailableBeforeTermination','pumpStdoutCount','pumpStdoutEnded','pumpStdoutOverflow','pumpStderrCount','pumpStderrEnded','pumpStderrOverflow','naturalExitObservedAt','workerExitCode','finishedAt','hostReserveBytes','initialHostAvailableBytes','precreationHostAvailableBytes','preworkerHostAvailableBytes']);
 assert.ok(value&&Object.keys(value).every(k=>keys.has(k)));assert.equal(value.schema,'forge.h444-er1-gate-only-job-diagnostic.v1');
 assert.ok(['HOLD','PUBLIC_READY_OBSERVED'].includes(value.status));assert.ok(['INPUT','PUBLIC_COMPILATION','JOB_ASSIGNED','READY_EOF_SENT'].includes(value.phase));
 assert.ok(['pump','peek'].includes(value.mode));assert.ok(['absolute','relative'].includes(value.entryPathMode));assert.match(value.operationId,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
 for(const [key,item] of Object.entries(value))if(!['schema','status','phase','mode','entryPathMode','operationId'].includes(key)){if(key.endsWith('At')){assert.equal(typeof item,'string');assert.ok(Number.isFinite(Date.parse(item)));}else assert.ok(item===null||typeof item==='boolean'||Number.isSafeInteger(item));}
 for(const key of ['gateOpened','processorImported','authenticInputRead','dpapiExecuted','certified'])assert.equal(value[key],false);
 return value;
}
const observations=[];let latest;
try{
 const verify=await execute(powershell,['-NoProfile','-NonInteractive','-File',resolve('scripts/lib/storage-h444-windows.ps1'),'-Action','Verify','-Directory',evidence],{timeoutMs:15000,input:Buffer.alloc(0),mode:'directory-verify'});
 latest={schema:'forge.h444-er1-gate-diagnostic-directory-observation.v1',mode:'directory-verify',pid:verify.pid,startedAt:verify.startedAt,finishedAt:verify.finishedAt,actualClose:verify.actualClose,code:verify.code,killRequested:verify.killRequested,overflow:verify.overflow,stderrBytes:verify.stderrBytes,stdoutBytes:verify.stdout.length,gateOpened:false,processorImported:false,authenticInputRead:false,dpapiExecuted:false,certified:false};
 assert.ok(verify.actualClose&&verify.code===0&&!verify.killRequested&&!verify.overflow&&verify.stderrBytes===0&&verify.stdout.toString()==='VERIFIED');
 for(const [mode,entryPathMode] of [['baseline','absolute'],['baseline','relative'],['pump','absolute'],['pump','relative'],['peek','absolute'],['peek','relative']]){
  const op=randomUUID(),intent={schema:'forge.h444-er1-gate-only-diagnostic-intent.v1',op,mode,entryPathMode,outerNodePid:process.pid,recordedAt:new Date().toISOString(),initialHostHeadroom,bootstrapSha256:sha(readFileSync(bootstrap)),supervisorSha256:sha(readFileSync(supervisor)),diagnosticSha256:sha(readFileSync(diagnostic)),gateOpened:false,processorImported:false,authenticInputRead:false,dpapiExecuted:false,certified:false};
  await journal(op,'intent',intent);
  const config={schema:'forge.h444-er1-gate-only-diagnostic-request.v1',operationId:op,mode,entryPathMode,nodePath:process.execPath,bootstrapPath:bootstrap,supervisorPath:supervisor,expiresAt:new Date(Date.now()+60000).toISOString()};
  const result=mode==='baseline'?await execute(process.execPath,[entryPathMode==='relative'?'scripts/lib/h444-er1-confidential-worker.mjs':bootstrap],{op,mode,entryPathMode,timeoutMs:10000,baseline:true}):await execute(powershell,['-NoProfile','-NonInteractive','-File',diagnostic],{op,mode,entryPathMode,timeoutMs:65000,input:Buffer.from(JSON.stringify(config))});
  let receipt=null,shapeRejected=false;if(mode!=='baseline')try{receipt=publicReceipt(JSON.parse(result.stdout.toString('utf8')));}catch{shapeRejected=true;}
  latest={schema:'forge.h444-er1-gate-only-diagnostic-observation.v1',op,mode,entryPathMode,pid:result.pid,startedAt:result.startedAt,finishedAt:result.finishedAt,hostHeadroom:result.hostHeadroom,actualClose:result.actualClose,code:result.code,killRequested:result.killRequested,overflow:result.overflow,stderrBytes:result.stderrBytes,stdoutBytes:result.stdout.length,baselineReadyObserved:mode==='baseline'?result.readyObserved:null,baselineReadyAt:result.readyAt,deadlineElapsed:result.deadlineElapsed,launchDurable:result.launchDurable,receipt,shapeRejected,gateOpened:false,processorImported:false,authenticInputRead:false,dpapiExecuted:false,certified:false};
  const observationSha256=await journal(op,'observed',latest);observations.push({...latest,observationSha256});
  assert.ok(result.actualClose&&result.launchDurable&&!result.overflow&&result.stderrBytes===0&&!shapeRejected,'diagnostic_transport_or_closure_HOLD');
  if(mode!=='baseline'){assert.equal(receipt.operationId,op,'diagnostic_operation_changed');assert.equal(receipt.mode,mode,'diagnostic_comparison_changed');assert.equal(receipt.entryPathMode,entryPathMode,'diagnostic_entry_path_changed');assert.equal(receipt.terminationVerified,true,'owned_Job_zero_and_worker_close_unverified');}
 }
 process.stdout.write(JSON.stringify({schema:'forge.h444-er1-gate-only-diagnostic-summary.v1',status:'PUBLIC_STARTUP_OBSERVATIONS_ONLY',observations,gateOpened:false,processorImported:false,authenticInputRead:false,dpapiExecuted:false,eightFaultControlsProved:false,certified:false})+'\n');
}catch{process.stdout.write(JSON.stringify({schema:'forge.h444-er1-gate-only-diagnostic-summary.v1',status:'HOLD',reason:'PUBLIC_DIAGNOSTIC_STOP_NO_RETRY',latest,observations,gateOpened:false,processorImported:false,authenticInputRead:false,dpapiExecuted:false,eightFaultControlsProved:false,certified:false})+'\n');process.exitCode=1;}
