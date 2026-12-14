// Opt-in SYNTHETIC Windows Job proof; no accepted data or DPAPI.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {open,realpath,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {compileConfidentialWorkerRequest,validateConfidentialJobReceipt,sanitizeConfidentialSupervisorReceipt,assertSyntheticConfidentialFaultWitness,CONFIDENTIAL_CANDIDATE,CONFIDENTIAL_WORKER,CONFIDENTIAL_SUPERVISOR} from './lib/h444-er1-confidential-supervisor.mjs';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';
assert.equal(process.platform,'win32');assert.ok(process.argv.includes('--synthetic-only'));
const initialHostHeadroom=requireH444HostHeadroom();
const sha=x=>createHash('sha256').update(x).digest('hex');
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const root=resolve('.'),powershell=resolve(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
const evidenceIndex=process.argv.indexOf('--evidence-dir');assert.ok(evidenceIndex>0);
const evidence=resolve(process.argv[evidenceIndex+1]);assert.equal(evidence.toLowerCase(),resolve(root,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213').toLowerCase());
assert.ok((await lstat(evidence)).isDirectory());assert.equal((await realpath(evidence)).toLowerCase(),evidence.toLowerCase());
const paths=[CONFIDENTIAL_WORKER,CONFIDENTIAL_SUPERVISOR,'scripts/lib/h444-er1-confidential-synthetic-worker.mjs',
 'scripts/lib/h444-er1-confidential-host-identity.mjs','scripts/lib/h444-er1-host-headroom.mjs',
 'scripts/lib/h444-er1-confidential-host-observation.ps1','scripts/lib/h444-er1-confidential-source-parser.ps1'];
const bytes=new Map(paths.map(p=>[p,readFileSync(p)])),programs=[...bytes].map(([path,b])=>({path,sha256:sha(b)}));
const executables=Object.fromEntries(['bootstrap','supervisor','processor'].map((k,i)=>[k,{path:paths[i],absolutePath:resolve(paths[i]),sha256:programs[i].sha256}]));
executables.node={absolutePath:process.execPath,sha256:sha(readFileSync(process.execPath))};
const env={};for(const k of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'])if(process.env[k])env[k]=process.env[k];env.PATH=resolve(process.env.SystemRoot,'System32');
const receipts=[];let lastObservation,currentAttempt;
async function writeEvidence(operationId,stage,value){
 const file=resolve(evidence,'h444-er1-job-'+operationId+'-'+stage+'.json'),data=Buffer.from(JSON.stringify(value)+'\n');
 const handle=await open(file,'wx',0o600);try{await handle.writeFile(data);await handle.sync();}finally{await handle.close();}
 return sha(data);
}
async function ownedProcess(args,input,{timeoutMs,onSpawn}){
 const hostHeadroom=requireH444HostHeadroom();
 const startedAt=new Date().toISOString(),child=spawn(powershell,args,{env,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let output=Buffer.alloc(0),stderrBytes=0,overflow=false,killRequested=false,settled=false,resolveDone,stopTimer;
 const done=new Promise(resolve=>{resolveDone=resolve;});
 const finish=(actualClose,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(stopTimer);if(!actualClose){for(const s of [child.stdin,child.stdout,child.stderr])try{s.destroy();}catch{};try{child.unref();}catch{}}resolveDone({pid:child.pid??null,startedAt,finishedAt:new Date().toISOString(),hostHeadroom,actualClose,code,killRequested,overflow,stderrBytes,stdout:output});};
 const stop=()=>{if(killRequested)return;killRequested=true;try{child.kill();}catch{};stopTimer=setTimeout(()=>finish(false,null),1000);};
 const timer=setTimeout(stop,timeoutMs);
 child.stdin.on('error',()=>{});child.stdout.on('data',chunk=>{if(output.length+chunk.length>65536){overflow=true;stop();return;}output=Buffer.concat([output,chunk]);});child.stderr.on('data',chunk=>{stderrBytes+=chunk.length;if(stderrBytes>4096){overflow=true;stop();}});
 child.on('error',()=>{if(!child.pid)finish(false,null);else stop();});child.on('close',code=>finish(true,code));
 try{if(child.pid&&onSpawn)await onSpawn(child.pid,startedAt);child.stdin.end(input);}catch{stop();}
 return done;
}
const verify=await ownedProcess(['-NoProfile','-NonInteractive','-File',resolve('scripts/lib/storage-h444-windows.ps1'),'-Action','Verify','-Directory',evidence],Buffer.alloc(0),{timeoutMs:15000});
const directoryVerified=verify.actualClose&&verify.code===0&&!verify.overflow&&verify.stderrBytes===0&&verify.stdout.toString()==='VERIFIED';
const directoryVerification={pid:verify.pid,startedAt:verify.startedAt,finishedAt:verify.finishedAt,hostHeadroom:verify.hostHeadroom,actualClose:verify.actualClose,code:verify.code,killRequested:verify.killRequested,overflow:verify.overflow,stderrBytes:verify.stderrBytes,verified:directoryVerified};
async function run(mode){
 const start=Date.now()-1000,cutoff=Date.now()+12000,operationId=randomUUID();
 const binding={candidate:CONFIDENTIAL_CANDIDATE,operationId,sourceRoot:root,maximumAttempts:1,automaticRetries:0,evidenceKind:'synthetic-offline',packageSha256:'b'.repeat(64),independentReviewSha256:'c'.repeat(64),moduleGraphProofSha256:'d'.repeat(64),programClosureSha256:sha(canonical([...programs].sort((a,b)=>a.path.localeCompare(b.path)))),programs,executables,window:{notBefore:new Date(start).toISOString(),dispatchBefore:new Date(cutoff).toISOString(),expiresAt:new Date(cutoff+300000).toISOString()},limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3},payload:{synthetic:true,mode,sourceRoot:root,programs}};
 const compiled=compileConfidentialWorkerRequest(binding,bytes);
 currentAttempt={operationId,mode,outerNodePid:process.pid,intentAt:new Date().toISOString()};
 await writeEvidence(operationId,'intent',{schema:'forge.h444-er1-synthetic-job-attempt.v1',...currentAttempt,initialHostHeadroom,directoryVerification,programs,window:binding.window,requestSha256:compiled.sha256,authenticInputRead:false,dpapiExecuted:false});
 const observed=await ownedProcess(compiled.powershellArguments,compiled.bytes,{timeoutMs:Math.max(1,cutoff-Date.now()+15000),onSpawn:async(pid,startedAt)=>{
  currentAttempt.supervisorPid=pid;currentAttempt.supervisorStartedAt=startedAt;
  await writeEvidence(operationId,'launched',{schema:'forge.h444-er1-synthetic-job-launch.v1',...currentAttempt});
 }});
 let receipt=null,shapeRejected=false;
 try{const lines=observed.stdout.toString('utf8').trim().split(/\r?\n/);assert.equal(lines.length,1);receipt=sanitizeConfidentialSupervisorReceipt(JSON.parse(lines[0]));}catch{shapeRejected=true;}
 lastObservation={schema:'forge.h444-er1-synthetic-job-observation.v1',...currentAttempt,hostHeadroom:observed.hostHeadroom,supervisorFinishedAt:observed.finishedAt,actualSupervisorClose:observed.actualClose,supervisorExitCode:observed.code,killRequested:observed.killRequested,overflow:observed.overflow,stderrBytes:observed.stderrBytes,stdoutBytes:observed.stdout.length,shapeRejected,supervisorReceipt:receipt,authenticInputRead:false,dpapiExecuted:false,restored:false,certified:false};
 // Durably preserve failed observations BEFORE any expected-policy assertion.
 const observationSha256=await writeEvidence(operationId,'observed',lastObservation);
 assert.ok(observed.actualClose&&observed.code===0&&!observed.killRequested&&!observed.overflow&&observed.stderrBytes===0&&!shapeRejected,'supervisor_failed_observation_preserved');
 validateConfidentialJobReceipt(receipt,binding);assertSyntheticConfidentialFaultWitness(receipt,mode);
 receipts.push({mode,operationId,observationSha256,workerPid:receipt.workerPid,status:receipt.status,reason:receipt.reason,phase:receipt.phase,terminationVerified:receipt.terminationVerified,workerExitObserved:receipt.workerExitObserved,activeProcessesAtClose:receipt.activeProcessesAtClose,jobFlags:receipt.jobFlags,cpuRate:receipt.cpuRate,jobMemoryLimit:receipt.jobMemoryLimit,jobProcessLimit:receipt.jobProcessLimit,deadlineReached:receipt.deadlineReached,stdoutOverflowObserved:receipt.stdoutOverflowObserved,stdoutBytesObserved:receipt.stdoutBytesObserved,stderrBytesObserved:receipt.stderrBytesObserved,drainCheckCount:receipt.drainCheckCount,maximumDrainActiveProcessesObserved:receipt.maximumDrainActiveProcessesObserved,orphanActiveProcessesObserved:receipt.orphanActiveProcessesObserved,publicResultRejected:receipt.publicResultRejected,jobKillRequested:receipt.jobKillRequested,certified:false});
}
try{assert.ok(directoryVerified,'restricted_evidence_directory_verification_failed');for(const mode of ['success','public-helper','nested-active','nested-orphan','stdout-overflow','stderr-fault','forged-result','forged-array-result','silent-stall'])await run(mode);
 process.stdout.write(JSON.stringify({schema:'forge.h444-er1-synthetic-job-proof.v1',status:'SYNTHETIC_CONTROLS_OBSERVED',receipts,authenticInputRead:false,dpapiExecuted:false,restored:false,certified:false})+'\n');
}catch{process.stdout.write(JSON.stringify({schema:'forge.h444-er1-synthetic-job-proof.v1',status:'HOLD',reason:'SYNTHETIC_JOB_PROOF_REJECTED_STOP_NO_RETRY',directoryVerification,lastObservation,currentAttempt,completedReceipts:receipts,authenticInputRead:false,dpapiExecuted:false,restored:false,certified:false})+'\n');process.exitCode=1;}
