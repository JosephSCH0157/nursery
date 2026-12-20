// Opt-in GENERATED Windows Job proof. Never opens accepted acquisition,
// inspection evidence or DPAPI. No host pressure allocation or system changes.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import * as fs from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectSyntheticInspectorPrograms} from './test-h444-er1-inspector-native.mjs';
import {compileConfidentialWorkerRequest,validateConfidentialJobReceipt,sanitizeConfidentialSupervisorReceipt,assertSyntheticConfidentialFaultWitness,CONFIDENTIAL_CANDIDATE} from './lib/h444-er1-confidential-supervisor.mjs';
import {requireH444ExecutionAdmission,H444AdmissionHoldError} from './lib/h444-er1-execution-admission.mjs';

const ROOT=resolve('D:/nursery/nursery'),SELF='scripts/test-h444-er1-resource-supervision-native.mjs';
const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe'),PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0',PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
const GENERATED=join(ROOT,'.git/forge-generated-tests/h444-resource-supervision');
let nativeLaunchAttempted=false;
const sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const json=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function regular(file,max=33554432){const before=fs.lstatSync(file);assert.ok(before.isFile()&&!before.isSymbolicLink()&&before.size>0&&before.size<=max);assert.equal(fs.realpathSync(file).toLowerCase(),resolve(file).toLowerCase());const b=fs.readFileSync(file),after=fs.lstatSync(file);assert.equal(after.dev,before.dev);assert.equal(after.ino,before.ino);assert.equal(after.size,before.size);return b;}
function directory(file){for(let p=resolve(file);;p=dirname(p)){const s=fs.lstatSync(p);assert.ok(s.isDirectory()&&!s.isSymbolicLink());assert.equal(fs.realpathSync(p).toLowerCase(),p.toLowerCase());if(dirname(p)===p)break;}}
function createGeneratedDirectory(runId){directory(ROOT);directory(join(ROOT,'.git'));let path=join(ROOT,'.git');for(const part of ['forge-generated-tests','h444-resource-supervision',runId]){path=join(path,part);if(part===runId)fs.mkdirSync(path);else{try{fs.mkdirSync(path);}catch(e){if(e.code!=='EEXIST')throw e;}}directory(path);}assert.equal(path,join(GENERATED,runId));return path;}
function publish(output,name,value){assert.match(name,/^[a-z0-9][a-z0-9-]*$/);directory(output);const filename=name+'.json',file=join(output,filename),b=json(value),fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,b);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}assert.equal(sha(fs.readFileSync(file)),sha(b));return{name:filename,sha256:sha(b),bytes:b.length};}
function env(){const value=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));value.PATH='C:/WINDOWS/System32';return value;}
export function parseResourceSupervisionArgs(argv){assert.ok(Array.isArray(argv)&&argv.length===5&&argv[0]==='--synthetic-only');const fields={};for(let i=1;i<argv.length;i+=2){assert.ok(['--run-id','--proof-closure-sha256'].includes(argv[i])&&!Object.hasOwn(fields,argv[i]));fields[argv[i]]=argv[i+1];}assert.match(fields['--run-id']??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);assert.match(fields['--proof-closure-sha256']??'',/^[a-f0-9]{64}$/);return{runId:fields['--run-id'],proofClosureSha256:fields['--proof-closure-sha256']};}
export async function prepareResourceSupervisionFixture(){
 const collected=await collectSyntheticInspectorPrograms(ROOT),extra=[SELF,'scripts/test-h444-er1-inspector-native.mjs','scripts/lib/h444-er1-confidential-supervisor.mjs','scripts/lib/h444-er1-execution-admission.mjs','scripts/lib/h444-er1-host-headroom.mjs','scripts/lib/h444-er1-native-evidence-publication.mjs'];
 const map=new Map(collected.programs.map(row=>[row.path,row.sha256]));for(const path of extra)map.set(path,sha(regular(join(ROOT,path))));
 const proofPrograms=[...map].map(([path,sha256])=>({path,sha256})).sort((a,b)=>a.path.localeCompare(b.path));
 return{...collected,proofPrograms,proofClosureSha256:sha(canonical(proofPrograms))};
}
async function ownedSupervisor(compiled,cutoff){
 nativeLaunchAttempted=true;
 const startedAt=new Date().toISOString(),child=spawn(PS,compiled.powershellArguments,{cwd:ROOT,windowsHide:true,env:env(),stdio:['pipe','pipe','pipe']});
 return new Promise(resolveDone=>{let chunks=[],length=0,stderrBytes=0,killRequested=false,settled=false,grace;
  const finish=(actualClose,code,signal)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(grace);if(!actualClose){for(const stream of [child.stdin,child.stdout,child.stderr])try{stream.destroy();}catch{}child.unref();}resolveDone({pid:child.pid??null,startedAt,finishedAt:new Date().toISOString(),actualClose,code,signal,killRequested,stderrBytes,stdoutBytes:length,stdout:Buffer.concat(chunks)});};
  const stop=()=>{if(killRequested||settled)return;killRequested=true;try{child.kill();}catch{}grace=setTimeout(()=>finish(false,null,null),1000);};
  // Same existing native-harness allowance: dispatch cutoff plus ten seconds
  // owned-Job termination and five seconds transport allowance; never extended.
  const timer=setTimeout(stop,Math.max(1,cutoff-Date.now()+15000));child.stdin.on('error',()=>{});child.stdout.on('data',b=>{length+=b.length;if(length>16384)stop();else chunks.push(b);});child.stderr.on('data',b=>{stderrBytes+=b.length;stop();});child.once('error',()=>child.pid?stop():finish(false,null,null));child.once('close',(code,signal)=>finish(true,code,signal));child.stdin.end(compiled.bytes);
 });
}
export async function runResourceSupervisionFixture(argv){
 nativeLaunchAttempted=false;
 const args=parseResourceSupervisionArgs(argv);assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath),NODE);assert.equal(resolve(fileURLToPath(import.meta.url)),join(ROOT,SELF));
 assert.equal(sha(regular(NODE,134217728)),NODE_SHA);assert.equal(sha(regular(PS,4194304)),PS_SHA);
 const prepared=await prepareResourceSupervisionFixture();assert.equal(prepared.proofClosureSha256,args.proofClosureSha256,'independently_reviewed_source_closure');
 // Admission context covers the sum of the existing per-case120/120/30-second
 // dispatch bounds plus each existing15-second transport/termination allowance.
 const generatedWindow={notBefore:new Date().toISOString(),expiresAt:new Date(Date.now()+315000).toISOString()};
 const firstAdmission=requireH444ExecutionAdmission({phase:'PRE_LAUNCH',workload:'INSPECTION_JOB',bindingSha256:args.proofClosureSha256,authorityWindow:generatedWindow});
 const output=createGeneratedDirectory(args.runId),observations=[];let current=null;
 const programs=prepared.programs,programClosureSha256=sha(canonical(programs)),graphSha256=sha(json(prepared.graph));
 const paths={bootstrap:'scripts/lib/h444-er1-confidential-worker.mjs',supervisor:'scripts/lib/h444-er1-confidential-supervisor.ps1',processor:'scripts/lib/h444-er1-confidential-synthetic-worker.mjs'};
 const executables={node:{absolutePath:NODE,sha256:NODE_SHA},...Object.fromEntries(Object.entries(paths).map(([role,path])=>[role,{path,absolutePath:join(ROOT,path),sha256:programs.find(row=>row.path===path).sha256}]))};
 const base={candidate:CONFIDENTIAL_CANDIDATE,sourceRoot:ROOT,maximumAttempts:1,automaticRetries:0,evidenceKind:'synthetic-offline',packageSha256:'b'.repeat(64),independentReviewSha256:'c'.repeat(64),moduleGraphProofSha256:graphSha256,programClosureSha256,programs,executables,limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3}};
 try{
  // Negative real-profile admission is pure compilation only: it never launches
  // a processor or opens any accepted source.
  const inspectionPath='scripts/lib/h444-er1-confidential-inspection-worker.mjs',inspectionProgram=programs.find(row=>row.path===inspectionPath);assert.ok(inspectionProgram);
  const rejected={...base,operationId:randomUUID(),window:{notBefore:generatedWindow.notBefore,dispatchBefore:new Date(Date.now()+30000).toISOString(),expiresAt:new Date(Date.now()+330000).toISOString()},evidenceKind:'accepted-read-only',executables:{...executables,processor:{path:inspectionPath,absolutePath:join(ROOT,inspectionPath),sha256:inspectionProgram.sha256}},payload:{resourcePressureFixture:true}};let acceptedProfileFixtureRejected=false;
  try{compileConfidentialWorkerRequest(rejected,prepared.bytes);}catch(e){acceptedProfileFixtureRejected=e.code==='ERR_ASSERTION'&&/^resource_fault_fixture_never_authentic(?:\n|$)/.test(e.message);}assert.equal(acceptedProfileFixtureRejected,true);
  publish(output,'fixture-intent',{schema:'forge.h444-er1-resource-native-intent.v1',runId:args.runId,proofPrograms:prepared.proofPrograms,proofClosureSha256:prepared.proofClosureSha256,firstAdmission,acceptedProfileFixtureRejected,authenticInputRead:false,certified:false});
  for(const mode of ['success','resource-pressure','timeout']){
   for(const row of prepared.proofPrograms)assert.equal(sha(regular(join(ROOT,row.path))),row.sha256,'source_changed_during_fixture');
   // Existing reviewed inspector-native workload windows:120s normal,30s stall.
   const start=Date.now()-1000,cutoff=Date.now()+(mode==='timeout'?30000:120000),operationId=randomUUID(),window={notBefore:new Date(start).toISOString(),dispatchBefore:new Date(cutoff).toISOString(),expiresAt:new Date(cutoff+300000).toISOString()};
   const payload={synthetic:true,mode:mode==='success'?'success':'silent-stall',sourceRoot:ROOT,programs,moduleGraphProof:prepared.graph,moduleGraphProofSha256:graphSha256,...(mode==='resource-pressure'?{resourcePressureFixture:true}:{})};
   const binding={...base,operationId,window,payload},compiled=compileConfidentialWorkerRequest(binding,prepared.bytes);
   current={mode,operationId,window};const admission=requireH444ExecutionAdmission({phase:'PRE_LAUNCH',workload:'INSPECTION_JOB',bindingSha256:compiled.sha256,authorityWindow:{notBefore:window.notBefore,expiresAt:window.dispatchBefore}});let observed;
   try{observed=await ownedSupervisor(compiled,cutoff);}finally{compiled.bytes.fill(0);}
   let receipt=null;try{receipt=sanitizeConfidentialSupervisorReceipt(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(observed.stdout)));}catch{}const stdoutSha256=sha(observed.stdout);observed.stdout.fill(0);const {stdout,...facts}=observed;
   const observation={schema:'forge.h444-er1-resource-native-observation.v1',runId:args.runId,...current,admission,...facts,stdoutSha256,receipt,authenticInputRead:false,dpapiExecuted:false,certified:false};
   const record=publish(output,'case-'+mode,observation);observations.push({...observation,record});
   assert.ok(observed.actualClose&&observed.code===0&&observed.signal===null&&!observed.killRequested&&observed.stderrBytes===0&&receipt,'actual_supervisor_close_and_sanitized_receipt');
   validateConfidentialJobReceipt(receipt,binding);assertSyntheticConfidentialFaultWitness(receipt,mode==='timeout'?'silent-stall':mode);
  }
  const result={schema:'forge.h444-er1-resource-native-proof.v1',status:'GENERATED_NATIVE_CASES_VERIFIED',runId:args.runId,observedAt:new Date().toISOString(),proofClosureSha256:args.proofClosureSha256,cases:observations.map(row=>({mode:row.mode,record:row.record,supervisorPid:row.pid,workerPid:row.receipt.workerPid,actualSupervisorClose:row.actualClose,terminationVerified:row.receipt.terminationVerified,activeProcessesAtClose:row.receipt.activeProcessesAtClose,reason:row.receipt.reason,resourcePressureInjected:row.receipt.resourcePressureInjected,window:row.window,finishedAt:row.finishedAt})),acceptedProfileFixtureRejected,nativeLaunchAttempted,authenticInputRead:false,dpapiExecuted:false,automaticRetries:0,certified:false};
  return{...result,publication:publish(output,'final-proof',result)};
 }catch(e){const result={schema:'forge.h444-er1-resource-native-proof.v1',status:'HOLD',runId:args.runId,observedAt:new Date().toISOString(),reason:e instanceof H444AdmissionHoldError?e.admission.reasonCode:'GENERATED_CASE_OR_CLOSURE_UNVERIFIED',resourceAdmission:e instanceof H444AdmissionHoldError?e.admission:null,current,completedRecords:observations.map(row=>row.record),nativeLaunchAttempted,authenticInputRead:false,automaticRetries:0,certified:false};return{...result,publication:publish(output,'hold-proof',result)};}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length===3&&process.argv[2]==='--prepare')prepareResourceSupervisionFixture().then(value=>process.stdout.write(JSON.stringify({schema:'forge.h444-er1-resource-native-preparation.v1',proofPrograms:value.proofPrograms,proofClosureSha256:value.proofClosureSha256,nativeExecuted:false,authenticInputRead:false,certified:false})+'\n')).catch(()=>{process.stdout.write('{"status":"HOLD","nativeExecuted":false}\n');process.exitCode=1;});
 else if(process.argv.includes('--synthetic-only'))runResourceSupervisionFixture(process.argv.slice(2)).then(result=>{process.stdout.write(JSON.stringify(result)+'\n');if(result.status==='HOLD')process.exitCode=1;}).catch(e=>{process.stdout.write(JSON.stringify({schema:'forge.h444-er1-resource-native-proof.v1',status:'HOLD',reason:e instanceof H444AdmissionHoldError?e.admission.reasonCode:'PREFLIGHT_OR_PREPARATION_UNVERIFIED',resourceAdmission:e instanceof H444AdmissionHoldError?e.admission:null,authenticInputRead:false,nativeLaunchAttempted,automaticRetries:0,certified:false})+'\n');process.exitCode=1;});
}
