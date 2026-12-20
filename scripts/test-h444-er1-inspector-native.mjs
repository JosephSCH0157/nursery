// Opt-in, generated SYNTHETIC data only. No accepted source is an input.
// Root owns execution; a distinct reviewer owns the prestarted observer.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {compileConfidentialWorkerRequest,validateConfidentialJobReceipt,sanitizeConfidentialSupervisorReceipt,CONFIDENTIAL_CANDIDATE,CONFIDENTIAL_NODE_SHA256,CONFIDENTIAL_WORKER,CONFIDENTIAL_SUPERVISOR} from './lib/h444-er1-confidential-supervisor.mjs';
import {prepareSyntheticConfidentialProgramGraph} from './lib/h444-er1-confidential-program-closure.mjs';
import {publishNativeEvidenceJson} from './lib/h444-er1-native-evidence-publication.mjs';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';
import {validateInspectionStageReceipts} from './lib/h444-er1-inspection-stage-receipts.mjs';
import {allocateInventorySlot,cleanupInventorySlot} from './lib/h444-er1-inventory-slot.mjs';
import {validateInventorySlot} from './lib/h444-er1-inventory-slot-policy.mjs';

export const INSPECTOR_NATIVE_MODES=Object.freeze(['inspector-large','inspector-authentication-rejected','inspector-inventory-rejected','inspector-secret-rejected',
 'inspector-before-write','inspector-after-create','inspector-after-write','inspector-after-readback','inspector-link-ack-rejected','inspector-after-link','inspector-before-pending-remove','inspector-late-commit',
 'inspector-stall-after-write','inspector-stall-after-link']);
export function validateStaticReviewTimestamp(reviewedAt,now=Date.now()){assert.equal(typeof reviewedAt,'string');assert.match(reviewedAt,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/);const at=Date.parse(reviewedAt);assert.ok(Number.isFinite(at)&&Number.isFinite(now)&&at<=now,'actual_source_bound_review_time');return true;}

const RUNNER='scripts/test-h444-er1-inspector-native.mjs',PROCESSOR='scripts/lib/h444-er1-confidential-synthetic-worker.mjs';
const OPERATOR_PROGRAM='scripts/lib/h444-er1-confidential-supervisor.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const uuid=x=>assert.match(x??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
const hash=x=>assert.match(x??'',/^[a-f0-9]{64}$/);
const LIMITS=Object.freeze({memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3,hostReserveBytes:2147483648});
const PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';

// CreateDirectoryW is exclusive. The protected descriptor is supplied at the
// native create call, so a child never exists with a default inherited ACL.
const CREATE_DIRECTORY=String.raw`
$ErrorActionPreference='Stop'
try {
 $v=[Console]::In.ReadToEnd()|ConvertFrom-Json
 if(@($v.PSObject.Properties.Name).Count-ne 2-or $v.root-ne 'D:\nursery\nursery\.git\forge-private-evidence\h444-er1-native-proof-2205f33d-20261213'-or $v.operationId-notmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$'){throw 'scope'}
 $parent=Get-Item -LiteralPath $v.root -Force
 $a=$parent;while($a){if($a.Attributes-band [IO.FileAttributes]::ReparsePoint){throw 'reparse'};$a=$a.Parent}
 $owner=[Security.Principal.WindowsIdentity]::GetCurrent().User
 $system=New-Object Security.Principal.SecurityIdentifier('S-1-5-18')
 $acl=New-Object Security.AccessControl.DirectorySecurity
 $acl.SetOwner($owner);$acl.SetAccessRuleProtection($true,$false)
 foreach($sid in @($owner,$system)){$acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')))}
 Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class ForgeSyntheticDirectory {
 [StructLayout(LayoutKind.Sequential)] public struct SA {public int nLength;public IntPtr lpSecurityDescriptor;[MarshalAs(UnmanagedType.Bool)]public bool bInheritHandle;}
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] [return:MarshalAs(UnmanagedType.Bool)] public static extern bool CreateDirectoryW(string path,ref SA security);
}
'@
 $target=[IO.Path]::Combine($v.root,'offline-inspector-'+$v.operationId)
 $descriptor=$acl.GetSecurityDescriptorBinaryForm();$p=[Runtime.InteropServices.Marshal]::AllocHGlobal($descriptor.Length)
 try{[Runtime.InteropServices.Marshal]::Copy($descriptor,0,$p,$descriptor.Length);$sa=New-Object ForgeSyntheticDirectory+SA;$sa.nLength=[Runtime.InteropServices.Marshal]::SizeOf($sa);$sa.lpSecurityDescriptor=$p;$sa.bInheritHandle=$false
 if(-not [ForgeSyntheticDirectory]::CreateDirectoryW($target,[ref]$sa)){throw 'create'}}finally{[Runtime.InteropServices.Marshal]::FreeHGlobal($p)}
 $item=Get-Item -LiteralPath $target -Force;if(-not $item.PSIsContainer-or ($item.Attributes-band [IO.FileAttributes]::ReparsePoint)-or @(Get-ChildItem -LiteralPath $target -Force).Count){throw 'directory'}
 $actual=Get-Acl -LiteralPath $target
 if(-not $actual.AreAccessRulesProtected-or $actual.GetOwner([Security.Principal.SecurityIdentifier]).Value-ne $owner.Value){throw 'owner'}
 $rules=@($actual.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]));if($rules.Count-ne 2){throw 'rules'}
 foreach($sid in @($owner.Value,$system.Value)){$r=@($rules|Where-Object {$_.IdentityReference.Value-eq $sid});if($r.Count-ne 1-or $r[0].AccessControlType-ne 'Allow'-or $r[0].FileSystemRights-ne 'FullControl'-or $r[0].IsInherited-or $r[0].InheritanceFlags.ToString()-ne 'ContainerInherit, ObjectInherit'){throw 'rule'}}
 [Console]::Out.Write('{"created":true,"verified":true}')
}catch{[Console]::Error.Write('SYNTHETIC_DIRECTORY_REJECTED');exit 1}
`;

export function validateSyntheticInspectorCase(receipt,binding,mode,proof){
 assert.ok(INSPECTOR_NATIVE_MODES.includes(mode)&&!mode.startsWith('inspector-stall-'));validateConfidentialJobReceipt(receipt,binding);
 assert.equal(receipt.status,'COMPLETED_WITH_HOLDS');assert.equal(receipt.reason,'NATURAL_CLOSE');assert.equal(receipt.workerExitCode,0);
 assert.equal(receipt.jobKillRequested,false);assert.equal(receipt.deadlineReached,false);assert.equal(receipt.stdoutOverflowObserved,false);
 assert.equal(receipt.stderrBytesObserved,0);assert.equal(receipt.publicResultRejected,false);assert.ok(receipt.drainCheckCount>=1);assert.equal(receipt.maximumDrainActiveProcessesObserved,1);
 assert.ok(receipt.drainCheckCount<=16,'unchanged_drain_budget');
 assert.equal(proof.schema,'forge.h444-er1-synthetic-inspector-proof.v1');assert.equal(proof.operationId,binding.operationId);assert.equal(proof.mode,mode);
 for(const k of ['syntheticOnly'])assert.equal(proof[k],true);
 for(const k of ['acceptedSourceOpened','restored','certified'])assert.equal(proof[k],false);
 assert.equal(proof.actualSourceGraphVerified,true);assert.equal(proof.actualProgramClosureSha256,binding.programClosureSha256);assert.equal(proof.moduleGraphProofSha256,binding.moduleGraphProofSha256);
 assert.deepEqual(proof.faultWitness,{mode,reached:true},'actual_intended_boundary_required');
 assert.equal(proof.partialInventoryCount,0);assert.deepEqual(proof.result,receipt.result);
 const stages=validateInspectionStageReceipts(proof.result.stageReceipts);assert.equal(stages.cleanup,'VERIFIED');
 assert.equal(receipt.stageReceiptFinal,true);assert.equal(receipt.stageReceiptCount,mode==='inspector-authentication-rejected'?2:['inspector-inventory-rejected','inspector-secret-rejected'].includes(mode)?4:6);assert.deepEqual(receipt.stageReceipts,stages);
 if(mode==='inspector-large'){
  assert.equal(proof.result.status,'INSPECTED_WITH_EXPLICIT_HOLDS');assert.equal(proof.result.evidenceKind,'synthetic-offline');
  assert.equal(proof.result.legacyProjectionDiagnostic,'RANGE_ERROR_REPRODUCED');
  for(const k of ['authentication','inventory','publication'])assert.equal(stages[k],'COMPLETED');
  assert.equal(proof.ownedFinalPresent,true);assert.equal(proof.readbackVerified,true);assert.equal(proof.coverageVerified,true);
  assert.deepEqual(proof.suppliedCommitmentCoverage,{groups:8,fields:44,verified:true},'all_supplied_synthetic_commitments_verified');
  assert.ok(Number.isSafeInteger(proof.manifestBytes)&&proof.manifestBytes>=49882640);
  assert.ok(Number.isSafeInteger(proof.decodedInventoryBytes)&&proof.decodedInventoryBytes>=proof.manifestBytes&&proof.decodedInventoryBytes<=132*1024*1024);
  assert.ok(Number.isSafeInteger(proof.metrics?.encodedBytes)&&proof.metrics.encodedBytes>0&&proof.metrics.encodedBytes<=32*1024*1024);
 }else{
  assert.equal(proof.result.status,'HOLD');assert.equal(proof.ownedFinalPresent,false);assert.equal(proof.readbackVerified,false);assert.equal(proof.coverageVerified,false);
  const expected=mode==='inspector-authentication-rejected'?['REJECTED','NOT_STARTED','NOT_STARTED']:
   ['inspector-inventory-rejected','inspector-secret-rejected'].includes(mode)?['COMPLETED','REJECTED','NOT_STARTED']:['COMPLETED','COMPLETED','REJECTED'];
  assert.deepEqual(['authentication','inventory','publication'].map(k=>stages[k]),expected);
  if(mode==='inspector-inventory-rejected')assert.equal(proof.result.inventoryRejectionCode,'EXPANDED_EXTRACTION_ARTIFACT_RECEIPT_HASH');
  if(mode==='inspector-secret-rejected'){
   assert.equal(proof.result.reason,'INSPECTION_OR_SAFEGUARD_REJECTED');
   assert.equal(proof.result.inventoryRejectionCode,'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED');
   assert.deepEqual(proof.result.secretScreenDiagnostic,{schema:'forge.h444-er1-secret-screen-diagnostic.v1',rule:'SENSITIVE_FIELD_VALUE',member:'ROLE_ACL_OBJECT',valueKind:'OBJECT'});
  }
  for(const k of ['encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes','encryptedPublication'])assert.equal(Object.hasOwn(proof.result,k),false);
 }
}

export function validateSyntheticInspectorStall(receipt,binding,mode,witness,cleanup){
 assert.ok(['inspector-stall-after-write','inspector-stall-after-link'].includes(mode));validateConfidentialJobReceipt(receipt,binding);
 assert.equal(receipt.status,'HOLD');assert.equal(receipt.jobKillRequested,true);assert.equal(receipt.deadlineReached,true);assert.equal(receipt.stdoutOverflowObserved,false);assert.equal(receipt.stderrBytesObserved,0);assert.equal(receipt.publicResultRejected,false);
 assert.ok(Number.isSafeInteger(receipt.workerExitCode)&&receipt.workerExitCode!==0,'actual_terminated_worker_required');
 assert.equal(Object.hasOwn(receipt,'result'),false);assert.equal(receipt.stageReceiptCount,5);assert.equal(receipt.stageReceiptFinal,false);
 assert.deepEqual(receipt.stageReceipts,{schema:'forge.h444-er1-inspection-stage-receipts.v1',authentication:'COMPLETED',inventory:'COMPLETED',publication:'STARTED',cleanup:'UNVERIFIED'});
 assert.equal(witness.schema,'forge.h444-er1-synthetic-inspector-stall.v1');assert.equal(witness.operationId,binding.operationId);assert.equal(witness.mode,mode);
 assert.equal(witness.checkpoint,mode==='inspector-stall-after-write'?'AFTER_WRITE':'AFTER_LINK');assert.equal(witness.syntheticOnly,true);assert.equal(witness.acceptedSourceOpened,false);assert.deepEqual(witness.publicationSlot,binding.payload.publicationSlot);
 assert.equal(witness.actualSourceGraphVerified,true);assert.equal(witness.actualProgramClosureSha256,binding.programClosureSha256);assert.equal(witness.moduleGraphProofSha256,binding.moduleGraphProofSha256);assert.ok(receipt.drainCheckCount>=1&&receipt.drainCheckCount<=16);assert.equal(receipt.maximumDrainActiveProcessesObserved,1);
 const at=Date.parse(witness.observedAt);assert.ok(Number.isFinite(at)&&at>=Date.parse(binding.window.notBefore)&&at<Date.parse(binding.window.dispatchBefore));
 assert.equal(cleanup.status,'KNOWN_PATHS_ABSENT');assert.equal(cleanup.pendingPathAbsent,true);assert.equal(cleanup.finalPathAbsent,true);assert.deepEqual(cleanup.preservedNames,[]);
 const expected=[binding.payload.publicationSlot.pendingName];if(mode==='inspector-stall-after-link')expected.push(binding.payload.publicationSlot.finalName);
 assert.deepEqual([...cleanup.removedNames].sort(),expected.sort(),'actual_written_slot_disposal_required');
}

// A case name never attests success. Pre-gate rejection cannot authorize the
// Job0-only disposal API, and an invalid post-gate success remains abandoned.
export function selectSyntheticInventoryDisposition(receipt,binding,mode,proof,outer){
 const known=receipt&&Object.getPrototypeOf(receipt)===Object.prototype&&receipt.schema==='forge.h444-er1-confidential-job.v1'&&receipt.operationId===binding.operationId&&receipt.candidate===binding.candidate&&receipt.programClosureSha256===binding.programClosureSha256&&typeof receipt.gateOpened==='boolean'&&typeof receipt.workerCreated==='boolean'&&typeof receipt.jobAssigned==='boolean';
 if(!known)return 'HELD_WORKER_STATE_UNKNOWN';
 if(receipt.gateOpened===false)return Object.hasOwn(receipt,'result')?'HELD_WORKER_STATE_UNKNOWN':'HELD_PRE_GATE_SLOT_RECONCILIATION_REQUIRED';
 if(mode==='inspector-large')try{
  assert.ok(outer?.actualClose&&outer.code===0&&!outer.killRequested&&!outer.overflow&&outer.stderrBytes===0);
  validateSyntheticInspectorCase(receipt,binding,mode,proof);return 'RETAINED_SYNTHETIC_INVENTORY';
 }catch{}
 return 'ABANDONED';
}

function actualFile(file,maximum){const s=lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=maximum);assert.equal(realpathSync(file).toLowerCase(),file.toLowerCase());return readFileSync(file);}
// Shared by the separate original nine-mode driver. This reads only reviewed
// public code and runs the existing real, bounded Windows AST/source helpers.
export async function collectSyntheticInspectorPrograms(root){
 const {graph,programs,programClosureSha256}=await prepareSyntheticConfidentialProgramGraph({sourceRoot:root,parserHelperSha256:sha(actualFile(resolve(root,'scripts/lib/h444-er1-confidential-source-parser.ps1'),262144))});
 assert.equal(graph.schema,'forge.h444-er1-confidential-module-graph.v2');assert.equal(graph.evidenceKind,'synthetic-offline-source-graph');
 const bytes=new Map(programs.map(p=>{const b=actualFile(resolve(root,p.path),p.path.includes('/typescript.js')?16*1024*1024:2*1024*1024);assert.equal(sha(b),p.sha256);return [p.path,b];}));
 assert.equal(sha(canonical(programs)),programClosureSha256);
 return {bytes,programs,programClosureSha256,graph};
}
export async function main(){
 assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(sha(readFileSync(process.execPath)),CONFIDENTIAL_NODE_SHA256);
 const args=process.argv.slice(2),flags=new Set(['--synthetic-only','--evidence-dir','--run-id','--review-file','--review-sha256']),options={};
 for(let i=0;i<args.length;i++){assert.ok(flags.has(args[i])&&!Object.hasOwn(options,args[i]));options[args[i]]=args[i]==='--synthetic-only'?true:args[++i];}
 assert.equal(Object.keys(options).length,5);assert.equal(options['--synthetic-only'],true);uuid(options['--run-id']);hash(options['--review-sha256']);
 assert.match(options['--review-file']??'',/^[a-z0-9][a-z0-9._-]*[.]json$/);
 const root=resolve('D:/nursery/nursery');assert.equal(resolve('.').toLowerCase(),root.toLowerCase());
 const evidence=resolve(options['--evidence-dir']);assert.equal(evidence.toLowerCase(),resolve(root,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213').toLowerCase());
 const st=lstatSync(evidence);assert.ok(st.isDirectory()&&!st.isSymbolicLink());assert.equal(realpathSync(evidence).toLowerCase(),evidence.toLowerCase());
 const runId=options['--run-id'],manifestFile=join(evidence,'offline-inspector-native-proof-'+runId+'.json');
 const powershell=resolve(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');assert.equal(sha(readFileSync(powershell)),PS_SHA);
 const runnerSha256=sha(actualFile(resolve(root,RUNNER),128*1024));
 const env={};for(const k of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'])if(process.env[k])env[k]=process.env[k];env.PATH=resolve(process.env.SystemRoot,'System32');
 const initialHostHeadroom=requireH444HostHeadroom(),completedReceipts=[],knownPids=[process.pid];let stage='PUBLIC_PREPARATION',lastObservation,currentAttempt,directoryVerified=false,graphProof,earliestExpiry;
 const nowBefore=t=>assert.ok(Date.now()<Date.parse(t),'original_window_closed');
 const write=(file,value,expiry)=>publishNativeEvidenceJson(evidence,file,value,{beforePublish:()=>{if(expiry)nowBefore(expiry);assert.equal(sha(actualFile(resolve(root,RUNNER),128*1024)),runnerSha256);}});
 async function ownedProcess(arguments_,input,{timeoutMs,onSpawn}){
  const hostHeadroom=requireH444HostHeadroom(),startedAt=new Date().toISOString(),child=spawn(powershell,arguments_,{env,cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output=Buffer.alloc(0),stderrBytes=0,overflow=false,killRequested=false,settled=false,resolveDone,stopTimer;
  if(child.pid)knownPids.push(child.pid);
  const done=new Promise(r=>{resolveDone=r;});
  const finish=(actualClose,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(stopTimer);if(!actualClose){for(const s of [child.stdin,child.stdout,child.stderr])try{s.destroy();}catch{};try{child.unref();}catch{}}resolveDone({pid:child.pid??null,startedAt,finishedAt:new Date().toISOString(),hostHeadroom,actualClose,code,killRequested,overflow,stderrBytes,stdout:output});};
  const stop=()=>{if(killRequested)return;killRequested=true;try{child.kill();}catch{};stopTimer=setTimeout(()=>finish(false,null),1000);};
  const timer=setTimeout(stop,timeoutMs);child.stdin.on('error',()=>{});
  child.stdout.on('data',b=>{if(output.length+b.length>65536){overflow=true;stop();return;}output=Buffer.concat([output,b]);});
  child.stderr.on('data',b=>{stderrBytes+=b.length;if(stderrBytes>4096){overflow=true;stop();}});
  child.on('error',()=>{if(!child.pid)finish(false,null);else stop();});child.on('close',code=>finish(true,code));
  try{if(child.pid&&onSpawn)await onSpawn(child.pid,startedAt);child.stdin.end(input);}catch{stop();}return done;
 }
 const publicObservation=p=>({pid:p.pid,startedAt:p.startedAt,finishedAt:p.finishedAt,hostHeadroom:p.hostHeadroom,actualClose:p.actualClose,code:p.code,killRequested:p.killRequested,overflow:p.overflow,stderrBytes:p.stderrBytes,stdoutBytes:p.stdout.length});
 const closed=p=>assert.ok(p.actualClose&&p.code===0&&!p.killRequested&&!p.overflow&&p.stderrBytes===0,'owned_helper_failed');
 try{
  const verify=await ownedProcess(['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(root,'scripts/lib/storage-h444-windows.ps1'),'-Action','Verify','-Directory',evidence],Buffer.alloc(0),{timeoutMs:15000});closed(verify);assert.equal(verify.stdout.toString(),'VERIFIED');directoryVerified=true;
  const reviewBytes=actualFile(join(evidence,options['--review-file']),1024*1024);assert.equal(sha(reviewBytes),options['--review-sha256']);const review=JSON.parse(reviewBytes);
  assert.equal(review.schema,'forge.h444-er1-offline-inspector-code-review.v1');assert.equal(review.status,'APPROVED_SYNTHETIC_ONLY');assert.equal(review.scope,'CODE_ONLY');assert.equal(review.runId,runId);
  assert.equal(review.acceptedSourceReadAuthorized,false);assert.equal(review.runnerSha256,runnerSha256);assert.deepEqual(review.limits,LIMITS);assert.deepEqual(review.modes,INSPECTOR_NATIVE_MODES);
  assert.ok(Array.isArray(review.operatorPrograms)&&review.operatorPrograms.length===1,'exact_parent_operator_closure');
  assert.deepEqual(Object.keys(review.operatorPrograms[0]).sort(),['path','sha256']);assert.equal(review.operatorPrograms[0].path,OPERATOR_PROGRAM);hash(review.operatorPrograms[0].sha256);
  const operatorPrograms=review.operatorPrograms,assertOperator=()=>assert.equal(sha(actualFile(resolve(root,OPERATOR_PROGRAM),2*1024*1024)),operatorPrograms[0].sha256,'operator_program_changed');assertOperator();
  assert.equal(review.reviewer,'independent-native-reviewer');assert.equal(review.reviewAgent,'/root/final_stage_review');
  validateStaticReviewTimestamp(review.reviewedAt);
  const {bytes,programs,programClosureSha256,graph}=await collectSyntheticInspectorPrograms(root);
  assert.deepEqual(review.programs,programs);assert.equal(review.programClosureSha256,programClosureSha256);
  const graphFile=join(evidence,'offline-inspector-native-graph-'+runId+'.json');graphProof=write(graphFile,graph);
  assert.equal(graphProof.sha256,sha(Buffer.from(JSON.stringify(graph,null,2)+'\n')),'actual_graph_serialization_bound');
  const assertSources=()=>{assertOperator();for(const p of programs)assert.equal(sha(actualFile(resolve(root,p.path),p.path.includes('/typescript.js')?16*1024*1024:2*1024*1024)),p.sha256,'reviewed_source_changed');};
  const packageSha256=sha(canonical({runId,runnerSha256,operatorPrograms,programClosureSha256,moduleGraphProofSha256:graphProof.sha256,limits:LIMITS,modes:INSPECTOR_NATIVE_MODES}));
  const executables=Object.fromEntries([['bootstrap',CONFIDENTIAL_WORKER],['supervisor',CONFIDENTIAL_SUPERVISOR],['processor',PROCESSOR]].map(([key,path])=>[key,{path,absolutePath:resolve(root,path),sha256:programs.find(p=>p.path===path).sha256}]));executables.node={absolutePath:process.execPath,sha256:CONFIDENTIAL_NODE_SHA256};
  for(const mode of INSPECTOR_NATIVE_MODES){
   stage='CASE_INTENT';assertSources();if(earliestExpiry)nowBefore(earliestExpiry);
   const stalled=mode.startsWith('inspector-stall-'),caseIndex=INSPECTOR_NATIVE_MODES.indexOf(mode)+1,pidIndex=knownPids.length;
   const start=Date.now(),cutoff=start+(stalled?30000:120000),operationId=randomUUID(),window={notBefore:new Date(start).toISOString(),dispatchBefore:new Date(cutoff).toISOString(),expiresAt:new Date(cutoff+300000).toISOString()};earliestExpiry=new Date(Math.min(Date.parse(earliestExpiry??window.expiresAt),Date.parse(window.expiresAt))).toISOString();
   const outputDirectory=join(evidence,'offline-inspector-'+operationId);
   currentAttempt={runId,caseIndex,operationId,mode,outerNodePid:process.pid,intentAt:new Date().toISOString(),window,outputDirectory};
   write(join(evidence,'offline-inspector-'+operationId+'-allocation-intent.json'),{schema:'forge.h444-er1-synthetic-inspector-allocation-intent.v1',...currentAttempt,runnerSha256,programClosureSha256,acceptedSourceOpened:false,certified:false},window.expiresAt);
   stage='CASE_DIRECTORY';nowBefore(window.dispatchBefore);
   const created=await ownedProcess(['-NoLogo','-NoProfile','-NonInteractive','-Command',CREATE_DIRECTORY],Buffer.from(JSON.stringify({root:evidence,operationId})),{timeoutMs:Math.min(15000,cutoff-Date.now())});
   let creationVerified=false;try{closed(created);assert.deepEqual(JSON.parse(created.stdout),{created:true,verified:true});creationVerified=true;}catch{}
   currentAttempt.directoryCreation=publicObservation(created);currentAttempt.directoryCreatedAndVerified=creationVerified;
   // Durable creation observation precedes its policy assertion and any Job.
   const creation=write(join(evidence,'offline-inspector-'+operationId+'-directory.json'),{schema:'forge.h444-er1-synthetic-inspector-directory.v1',...currentAttempt,acceptedSourceOpened:false,certified:false},window.expiresAt);assert.equal(creationVerified,true,'protected_directory_failed');
   stage='CASE_SLOT';const aclHelpers=[];
   const verifyFileAcl=async paths=>{
    assert.ok(Array.isArray(paths)&&paths.length===1&&paths[0].startsWith(outputDirectory+'\\'));assertSources();
    const deadline=stage==='CASE_CLEANUP'?window.expiresAt:window.dispatchBefore;nowBefore(deadline);
    const actual=await ownedProcess(['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(root,'scripts/lib/h444-er1-confidential-host-observation.ps1')],Buffer.from(JSON.stringify({action:'verifyFiles',paths})),{timeoutMs:Math.min(10000,Math.max(1,Date.parse(deadline)-Date.now()))});
    aclHelpers.push({...publicObservation(actual),stdoutSha256:sha(actual.stdout)});currentAttempt.aclHelpers=aclHelpers;
    closed(actual);nowBefore(deadline);const a=JSON.parse(actual.stdout);
    assert.deepEqual(Object.keys(a).sort(),['schema','verified','fileCount','accountContextSha256','metadataSha256'].sort());assert.equal(a.schema,'forge.h444-er1-file-acl-observation.v1');assert.equal(a.verified,true);assert.equal(a.fileCount,1);hash(a.accountContextSha256);hash(a.metadataSha256);
    // Bind every observation to the actual allocating account, not just a
    // syntactically plausible opaque identity supplied by a later callback.
    if(currentAttempt.accountContextSha256)assert.equal(a.accountContextSha256,currentAttempt.accountContextSha256);else currentAttempt.accountContextSha256=a.accountContextSha256;
    return a;
   };
   let publicationSlot;try{publicationSlot=await allocateInventorySlot(outputDirectory,operationId,{verifyFileAcl,window});}catch(e){if(e.slotDescriptor)currentAttempt.publicationSlot=e.slotDescriptor;throw e;}
   currentAttempt.publicationSlot=publicationSlot;nowBefore(window.dispatchBefore);validateInventorySlot(publicationSlot,{operationId,outputDirectorySha256:sha(outputDirectory)});
   const payload={synthetic:true,mode,sourceRoot:root,programs,operationId,window,outputDirectory,publicationSlot,moduleGraphProof:graph,moduleGraphProofSha256:graphProof.sha256};
   const binding={candidate:CONFIDENTIAL_CANDIDATE,operationId,sourceRoot:root,maximumAttempts:1,automaticRetries:0,evidenceKind:'synthetic-offline',packageSha256,independentReviewSha256:options['--review-sha256'],moduleGraphProofSha256:graphProof.sha256,programClosureSha256,programs,executables,window,limits:{memoryBytes:LIMITS.memoryBytes,activeProcesses:LIMITS.activeProcesses,maximumLogicalCpus:LIMITS.maximumLogicalCpus},payload};
   const compiled=compileConfidentialWorkerRequest(binding,bytes),intentFile=join(evidence,'offline-inspector-'+operationId+'-intent.json');
   const intent=write(intentFile,{schema:'forge.h444-er1-synthetic-inspector-attempt.v1',...currentAttempt,initialHostHeadroom,directoryVerification:publicObservation(verify),programs,operatorPrograms,runnerSha256,programClosureSha256,requestSha256:compiled.sha256,reviewFile:options['--review-file'],reviewSha256:options['--review-sha256'],graphFile:graphFile.split(/[\\/]/).at(-1),graphSha256:graphProof.sha256,acceptedSourceOpened:false,syntheticDpapiExpected:true,certified:false},window.expiresAt);
   write(join(evidence,'offline-inspector-native-'+runId+'-case-'+caseIndex+'.json'),{schema:'forge.h444-er1-synthetic-inspector-case-pointer.v1',runId,caseIndex,operationId,mode,intentFile:intentFile.split(/[\\/]/).at(-1),intentSha256:intent.sha256,window,runnerSha256,acceptedSourceOpened:false},window.expiresAt);
   stage='CASE_INDEPENDENT_SLOT_REVIEW';const reviewFile=join(evidence,'offline-inspector-'+operationId+'-slot-review.json');let slotReviewBytes;
   while(true){nowBefore(window.dispatchBefore);try{slotReviewBytes=actualFile(reviewFile,16384);break;}catch(e){if(e.code!=='ENOENT')throw e;}await new Promise(r=>setTimeout(r,50));}
   const slotReview=JSON.parse(slotReviewBytes);assert.equal(slotReview.schema,'forge.h444-er1-synthetic-inspector-slot-review.v1');assert.equal(slotReview.runId,runId);assert.equal(slotReview.operationId,operationId);assert.equal(slotReview.mode,mode);assert.equal(slotReview.reviewer,'independent-native-reviewer');assert.equal(slotReview.reviewAgent,'/root/native_checkpoint_runner');assert.equal(slotReview.verdict,'APPROVED_SYNTHETIC_SLOT');
   assert.equal(slotReview.intentSha256,intent.sha256);assert.equal(slotReview.requestSha256,compiled.sha256);assert.equal(slotReview.programClosureSha256,programClosureSha256);assert.equal(slotReview.publicationSlotSha256,sha(canonical(publicationSlot)));assert.deepEqual(slotReview.window,window);
   const at=Date.parse(slotReview.reviewedAt);assert.ok(Number.isFinite(at)&&at>=Date.parse(currentAttempt.intentAt)&&at<=Date.now()&&Date.now()-at<30000,'fresh_actual_slot_review_required');currentAttempt.slotReviewSha256=sha(slotReviewBytes);
   stage='CASE_JOB';nowBefore(window.dispatchBefore);assertSources();
   const observed=await ownedProcess(compiled.powershellArguments,compiled.bytes,{timeoutMs:Math.max(1,cutoff-Date.now()+15000),onSpawn:async(pid,startedAt)=>{
    currentAttempt.supervisorPid=pid;currentAttempt.supervisorStartedAt=startedAt;
    write(join(evidence,'offline-inspector-'+operationId+'-launched.json'),{schema:'forge.h444-er1-synthetic-inspector-launch.v1',...currentAttempt,acceptedSourceOpened:false,certified:false},window.expiresAt);
   }});
   let receipt=null,shapeRejected=false;try{const lines=observed.stdout.toString('utf8').trim().split(/\r?\n/);assert.equal(lines.length,1);receipt=sanitizeConfidentialSupervisorReceipt(JSON.parse(lines[0]));}catch{shapeRejected=true;}
   if(Number.isSafeInteger(receipt?.workerPid))knownPids.push(receipt.workerPid);
   const proofFile=join(outputDirectory,(stalled?'synthetic-stall-':'synthetic-inspector-proof-')+operationId+'.json');let proof=null,proofSha256=null,proofRejected=false;
   try{const b=actualFile(proofFile,65536);proofSha256=sha(b);proof=JSON.parse(b);}catch{proofRejected=true;}
   lastObservation={schema:'forge.h444-er1-synthetic-inspector-observation.v1',...currentAttempt,supervisorObservation:publicObservation(observed),shapeRejected,supervisorReceipt:receipt,proofFile:proofFile.split(/[\\/]/).at(-1),proofSha256,proofRejected,proof,acceptedSourceOpened:false,syntheticDpapiExpected:true,restored:false,certified:false};
   stage='CASE_OBSERVATION';const observation=write(join(evidence,'offline-inspector-'+operationId+'-observed.json'),lastObservation,window.expiresAt);
   // Parent cleanup is admitted only by the actual completed supervisor/Job0
   // receipt, after that immutable observation has been published. Never infer
   // closure from a kill request or invent a pre-gate cleanup permission.
   stage='CASE_CLEANUP';let disposition=selectSyntheticInventoryDisposition(receipt,binding,mode,proof,publicObservation(observed));
   let slotReconciliation=null;
   if(disposition==='HELD_PRE_GATE_SLOT_RECONCILIATION_REQUIRED')try{
    const s=lstatSync(join(outputDirectory,publicationSlot.pendingName),{bigint:true});let finalAbsent=false;
    try{lstatSync(join(outputDirectory,publicationSlot.finalName));}catch(e){if(e.code==='ENOENT')finalAbsent=true;else throw e;}
    const sameEmpty=s.isFile()&&!s.isSymbolicLink()&&s.dev.toString()===publicationSlot.deviceId&&s.ino.toString()===publicationSlot.inodeId&&s.size===0n&&s.nlink===1n&&finalAbsent;
    slotReconciliation={observedAt:new Date().toISOString(),sameCapturedIdentity:s.dev.toString()===publicationSlot.deviceId&&s.ino.toString()===publicationSlot.inodeId,sizeBytes:s.size.toString(),nlink:s.nlink.toString(),finalPathAbsent:finalAbsent};
    disposition=sameEmpty?'HELD_PRE_GATE_EMPTY_SLOT_PRESERVED':'HELD_PRE_GATE_SLOT_UNVERIFIED';
   }catch{disposition='HELD_PRE_GATE_SLOT_UNVERIFIED';}
   if(disposition==='RETAINED_SYNTHETIC_INVENTORY')try{
    const final=join(outputDirectory,publicationSlot.finalName),s=lstatSync(final,{bigint:true});assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.dev.toString()===publicationSlot.deviceId&&s.ino.toString()===publicationSlot.inodeId&&s.nlink===1n);
    assert.equal(sha(actualFile(final,32*1024*1024+65536)),receipt.result.encryptedInventorySha256);
   }catch{disposition='ABANDONED';}
   let cleanup={status:disposition,disposalAttempted:false};
   if(disposition==='ABANDONED'){
    nowBefore(window.expiresAt);
    const terminationReceipt={schema:'forge.h444-er1-inventory-slot-job-zero.v1',operationId,observation:'actual-close',activeProcessesAtClose:receipt?.activeProcessesAtClose,workerExitObserved:receipt?.workerExitObserved,actualSupervisorClose:observed.actualClose,gateOpened:receipt?.gateOpened,terminationVerified:receipt?.terminationVerified,observedAt:observed.finishedAt,observationSha256:observation.sha256};
    cleanup=await cleanupInventorySlot(outputDirectory,publicationSlot,{verifyFileAcl,terminationReceipt,publicationDisposition:'ABANDONED',window});nowBefore(window.expiresAt);
   }
   const cleanupEvidence=write(join(evidence,'offline-inspector-'+operationId+'-cleanup.json'),{schema:'forge.h444-er1-synthetic-inspector-parent-cleanup.v1',runId,operationId,mode,observedAt:new Date().toISOString(),window,publicationSlot,publicationDisposition:disposition,slotReconciliation,observationSha256:observation.sha256,cleanup,aclHelpers,acceptedSourceOpened:false,certified:false},window.expiresAt);
   // Preserve actual complete observations/cleanup before expected policy.
   closed(observed);assert.equal(shapeRejected,false);assert.equal(proofRejected,false);nowBefore(window.expiresAt);assertSources();
   if(stalled)validateSyntheticInspectorStall(receipt,binding,mode,proof,cleanup);
   else{validateSyntheticInspectorCase(receipt,binding,mode,proof);if(mode!=='inspector-large'){assert.equal(cleanup.status,'KNOWN_PATHS_ABSENT');assert.equal(cleanup.pendingPathAbsent,true);assert.equal(cleanup.finalPathAbsent,true);}}
   completedReceipts.push({mode,operationId,window,intentSha256:intent.sha256,directorySha256:creation.sha256,observationSha256:observation.sha256,cleanupSha256:cleanupEvidence.sha256,slotReviewSha256:currentAttempt.slotReviewSha256,publicationSlot,proofSha256,workerPid:receipt.workerPid,supervisorPid:observed.pid,directoryHelperPid:created.pid,caseKnownPids:knownPids.slice(pidIndex),resultStatus:receipt.result?.status??null,stageReceipts:receipt.stageReceipts,certified:false});
  }
  stage='COMPLETE';assertSources();nowBefore(earliestExpiry);
  const final={schema:'forge.h444-er1-offline-inspector-native-proof.v1',status:'SYNTHETIC_CONTROLS_OBSERVED',runId,outerNodePid:process.pid,observedAt:new Date().toISOString(),runnerSha256,reviewFile:options['--review-file'],reviewSha256:options['--review-sha256'],graphSha256:graphProof.sha256,completedReceipts,knownPids,earliestExpiry,acceptedSourceOpened:false,syntheticDpapiExecuted:true,restored:false,certified:false,automaticRetries:0};
  const stored=write(manifestFile,final,earliestExpiry);process.stdout.write(JSON.stringify({status:final.status,runId,manifestFile:manifestFile.split(/[\\/]/).at(-1),sha256:stored.sha256,certified:false})+'\n');
 }catch{
  const final={schema:'forge.h444-er1-offline-inspector-native-proof.v1',status:'HOLD',reason:'SYNTHETIC_INSPECTOR_PROOF_REJECTED_STOP_NO_RETRY',runId,stage,observedAt:new Date().toISOString(),runnerSha256,completedReceipts,knownPids,lastObservation:lastObservation??null,currentAttempt:currentAttempt??null,earliestExpiry:earliestExpiry??null,acceptedSourceOpened:false,restored:false,certified:false,automaticRetries:0};
  let stored;try{if(directoryVerified)stored=write(manifestFile,final,earliestExpiry);}catch{}
  process.stdout.write(JSON.stringify({status:'HOLD',runId,stage,manifestPublished:!!stored,manifestSha256:stored?.sha256??null,certified:false})+'\n');process.exitCode=1;
 }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await main();
