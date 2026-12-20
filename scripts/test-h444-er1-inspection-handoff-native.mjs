// Opt-in canonical-launcher rehearsal. Generated SYNTHETIC data only.
// The driver never issues a reviewer gate or an independent approval.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

export const HANDOFF_CASES=Object.freeze([
 {name:'timely-large',syntheticMode:'inspector-large',approvalCase:'timely'},
 {name:'timely-after-write',syntheticMode:'inspector-after-write',approvalCase:'timely'},
 {name:'invalid-review',syntheticMode:'inspector-large',approvalCase:'invalid'},
 {name:'late-review',syntheticMode:'inspector-large',approvalCase:'late'},
]);
export const HANDOFF_ROOT=resolve('D:/nursery/nursery');
export const HANDOFF_BASE=join(HANDOFF_ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
export const HANDOFF_LIMITS=Object.freeze({memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3,hostReserveBytes:2147483648});
export function validateStaticReviewTimestamp(reviewedAt,now=Date.now()){assert.equal(typeof reviewedAt,'string');assert.match(reviewedAt,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/);const at=Date.parse(reviewedAt);assert.ok(Number.isFinite(at)&&Number.isFinite(now)&&at<=now,'actual_source_bound_review_time');return true;}

const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe');
const PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0';
const PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
const SELF='scripts/test-h444-er1-inspection-handoff-native.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const now=()=>new Date().toISOString();
const hash=x=>assert.match(x??'',/^[a-f0-9]{64}$/);
const uuid=x=>assert.match(x??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function exact(v,keys){assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype);assert.deepEqual(Object.keys(v).sort(),[...keys].sort());
 for(const d of Object.values(Object.getOwnPropertyDescriptors(v)))assert.ok(d.enumerable&&Object.hasOwn(d,'value'));}
export function handoffPrecise(value){const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(value??'');assert.ok(m,'explicit_UTC');
 const n=Date.parse(m[1]+'Z');assert.ok(Number.isFinite(n)&&new Date(n).toISOString().slice(0,19)===m[1]);return BigInt(n)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));}
export function validateHandoffWindow(window,at=now(),phase='retention'){
 exact(window,['notBefore','dispatchBefore','expiresAt']);const a=handoffPrecise(window.notBefore),b=handoffPrecise(window.dispatchBefore),c=handoffPrecise(window.expiresAt),minute=60000000000n;
 assert.ok(b>a&&b-a<=25n*minute&&c-a<=30n*minute&&c-b>=5n*minute,'original_25_30_5_window');
 const n=handoffPrecise(at);assert.ok(n>=a&&n<(phase==='dispatch'?b:c),'original_window_closed');return {start:Number(a/1000000n),cutoff:Number(b/1000000n),expiry:Number(c/1000000n)};
}
export function syntheticHandoffDirectory(operationId){uuid(operationId);return join(HANDOFF_BASE,'offline-inspector-'+operationId);}

// Separate local-fixture authority. This deliberately cannot supply a Job0
// receipt or be reused by the authentic inventory-slot disposal API.
export function planSyntheticEmptyFixtureCleanup(input,at=now()){
 exact(input,['scope','operationId','outputDirectory','window','slot','parentClose','pidObservation','jobMetadata','pending','final']);
 assert.equal(input.scope,'SYNTHETIC_ONLY_NOT_AUTHORITY');uuid(input.operationId);
 assert.equal(input.outputDirectory,syntheticHandoffDirectory(input.operationId));
 validateHandoffWindow(input.window,at);const slot=input.slot;
 exact(slot,['schema','operationId','outputDirectorySha256','pendingName','finalName','deviceId','inodeId']);
 assert.equal(slot.schema,'forge.h444-er1-inventory-slot.v1');assert.equal(slot.operationId,input.operationId);assert.equal(slot.outputDirectorySha256,sha(input.outputDirectory));
 assert.equal(slot.pendingName,'partial-'+input.operationId+'.h444enc');assert.equal(slot.finalName,'h444-er1-inspection-'+input.operationId+'.h444enc');
 for(const k of ['deviceId','inodeId'])assert.match(slot[k],/^(?:0|[1-9][0-9]*)$/);assert.ok(BigInt(slot.inodeId)>0n);
 exact(input.parentClose,['pid','actualClose','finishedAt']);assert.ok(Number.isSafeInteger(input.parentClose.pid)&&input.parentClose.pid>0);assert.equal(input.parentClose.actualClose,true);
 exact(input.pidObservation,['pid','observedAt','absent']);assert.equal(input.pidObservation.pid,input.parentClose.pid);assert.equal(input.pidObservation.absent,true);
 const t=handoffPrecise(input.pidObservation.observedAt),closed=handoffPrecise(input.parentClose.finishedAt),actual=handoffPrecise(at);
 assert.ok(t>=closed&&t<=actual&&actual-t<=30000000000n,'fresh_actual_parent_absence');validateHandoffWindow(input.window,input.parentClose.finishedAt);
 exact(input.jobMetadata,['launchBindingPresent','supervisorObservationPresent','attemptJournalPresent']);assert.ok(Object.values(input.jobMetadata).every(v=>v===false),'prelaunch_only_fixture_cleanup');
 exact(input.pending,['state','isFile','isSymbolicLink','deviceId','inodeId','bytes','links']);assert.equal(input.pending.state,'PRESENT');
 assert.equal(input.pending.isFile,true);assert.equal(input.pending.isSymbolicLink,false);assert.equal(input.pending.deviceId,slot.deviceId);assert.equal(input.pending.inodeId,slot.inodeId);
 assert.equal(input.pending.bytes,'0');assert.equal(input.pending.links,'1');exact(input.final,['state']);assert.equal(input.final.state,'ABSENT');
 return Object.freeze({schema:'forge.h444-er1-synthetic-empty-fixture-cleanup-plan.v1',scope:'SYNTHETIC_ONLY_NOT_AUTHORITY',operationId:input.operationId,
  outputDirectory:input.outputDirectory,pendingName:slot.pendingName,deviceId:slot.deviceId,inodeId:slot.inodeId,observedAt:at,originalExpiry:input.window.expiresAt});
}

function regularBytes(file,max=4*1024*1024){const s=fs.lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max);assert.equal(fs.realpathSync(file).toLowerCase(),resolve(file).toLowerCase());return fs.readFileSync(file);}
function closedEnv(){const env={};for(const k of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'])if(process.env[k])env[k]=process.env[k];env.PATH=resolve('C:/WINDOWS/System32');return env;}
function assertSyntheticPath(file,operationId){assert.equal(dirname(resolve(file)),syntheticHandoffDirectory(operationId));return resolve(file);}
function slotObservation(directory,name){assert.equal(dirname(join(directory,name)),directory);
 try{const s=fs.lstatSync(join(directory,name),{bigint:true});return {state:'PRESENT',isFile:s.isFile(),isSymbolicLink:s.isSymbolicLink(),deviceId:s.dev.toString(),inodeId:s.ino.toString(),bytes:s.size.toString(),links:s.nlink.toString()};}
 catch(e){if(e.code==='ENOENT')return {state:'ABSENT'};return {state:'UNKNOWN'};}}
const EMPTY_FIXTURE_GUARDS=Object.freeze({scope:'SYNTHETIC_ONLY_NOT_AUTHORITY',acceptedDirectoriesAllowed:false,nonemptyFilesAllowed:false,foreignIdentityAllowed:false,hardlinksAllowed:false,JobReceiptFabricationAllowed:false});

export async function runHandoffProcess(executable,argv,input,{window,requireHeadroom,timeoutMs=10000,maxBytes=131072,onSpawn=()=>{},onLine=()=>{}}={}){
 assert.ok([NODE,PS].includes(resolve(executable)));assert.ok(Array.isArray(argv)&&argv.every(x=>typeof x==='string'));
 assert.ok(Buffer.isBuffer(input)&&input.length<=512*1024);assert.equal(typeof requireHeadroom,'function');
 const bounds=validateHandoffWindow(window),hostHeadroom=requireHeadroom();
 assert.ok(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=30*60000);assert.ok(Number.isSafeInteger(maxBytes)&&maxBytes>0&&maxBytes<=131072);
 const cap=Math.min(timeoutMs,bounds.expiry-Date.now());assert.ok(cap>0);
 return await new Promise(resolveDone=>{
  const startedAt=now(),child=spawn(executable,argv,{cwd:HANDOFF_ROOT,env:closedEnv(),windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output=Buffer.alloc(0),lineBuffer='',stderrBytes=0,overflow=false,killRequested=false,spawnError=false,settled=false,stopTimer;
  const finish=(actualClose,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(stopTimer);
   if(!actualClose){for(const s of [child.stdin,child.stdout,child.stderr])try{s.destroy();}catch{}try{child.unref();}catch{}}
   resolveDone({pid:child.pid??null,startedAt,finishedAt:now(),actualClose,code,killRequested,overflow,spawnError,stderrBytes,stdoutBytes:output.length,stdoutSha256:sha(output),hostHeadroom,output});};
  const stop=()=>{if(killRequested||settled)return;killRequested=true;try{child.kill();}catch{}stopTimer=setTimeout(()=>finish(false,null),Math.max(0,Math.min(1000,bounds.expiry-Date.now())));};
  const timer=setTimeout(stop,cap);
  child.stdin.on('error',()=>{});child.stdout.on('data',b=>{
   if(output.length+b.length>maxBytes){overflow=true;stop();return;}output=Buffer.concat([output,b]);lineBuffer+=b.toString('utf8');
   while(lineBuffer.includes('\n')){const at=lineBuffer.indexOf('\n'),line=lineBuffer.slice(0,at);lineBuffer=lineBuffer.slice(at+1);try{onLine(line);}catch{stop();}}
  });
  child.stderr.on('data',b=>{stderrBytes+=b.length;if(stderrBytes>4096){overflow=true;stop();}});
  child.on('error',()=>{spawnError=true;if(!child.pid)finish(false,null);else stop();});child.on('close',code=>finish(true,code));
  (async()=>{try{await onSpawn(child.pid??null,startedAt);child.stdin.end(input);}catch{stop();}})();
 });
}
export function publicHandoffChild(value){return Object.fromEntries(Object.entries(value).filter(([k])=>k!=='output'));}
export function requireCleanHandoffChild(value){assert.ok(value.actualClose&&value.code===0&&!value.killRequested&&!value.overflow&&!value.spawnError&&value.stderrBytes===0,'actual_clean_child_close_required');return value;}
export const HANDOFF_PROCESS_SCRIPT=[
 "Set-StrictMode -Version Latest", "$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'",
 "$r=([Console]::In.ReadToEnd()|ConvertFrom-Json)",
 "if($r.ids -isnot [Array] -or $r.ids.Count -lt 1 -or $r.ids.Count -gt 100){throw 'metadata'}",
 "$terms=@();foreach($n in $r.ids){if(($n -isnot [int] -and $n -isnot [long]) -or $n -lt 1 -or $n -gt 2147483647){throw 'metadata'};$terms+=('ProcessId = '+[int]$n)}",
 // One exact-ID query retains the same fields and ten-second caller bound.
 // Sequential CIM round trips exhausted that bound for the 21-PID close audit.
 "$rows=@();foreach($p in @(Get-CimInstance -ClassName Win32_Process -Filter ($terms -join ' OR '))){",
 "$rows += [ordered]@{pid=[int]$p.ProcessId;parentPid=[int]$p.ParentProcessId;birthAt=$p.CreationDate.ToUniversalTime().ToString('o');imagePath=[string]$p.ExecutablePath}","}",
 "[Console]::Out.Write((ConvertTo-Json -InputObject ([ordered]@{schema='forge.h444-er1-exact-process-metadata.v1';observedAt=[DateTime]::UtcNow.ToString('o');rows=@($rows)}) -Compress -Depth 5))",
].join('\n');

// Runtime implementation is completed only against the shared, closed
// synthetic-profile launcher and independent review-publisher ABI.

// Same protected-at-creation SYNTHETIC directory primitive as prior driver.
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
 try{[Runtime.InteropServices.Marshal]::Copy($descriptor,0,$p,$descriptor.Length);$sa=New-Object ForgeSyntheticDirectory+SA;$sa.nLength=[Runtime.InteropServices.Marshal]::SizeOf([type][ForgeSyntheticDirectory+SA]);$sa.lpSecurityDescriptor=$p;$sa.bInheritHandle=$false
 if(-not [ForgeSyntheticDirectory]::CreateDirectoryW($target,[ref]$sa)){throw 'create'}}finally{[Runtime.InteropServices.Marshal]::FreeHGlobal($p)}
 $item=Get-Item -LiteralPath $target -Force;if(-not $item.PSIsContainer-or ($item.Attributes-band [IO.FileAttributes]::ReparsePoint)-or @(Get-ChildItem -LiteralPath $target -Force).Count){throw 'directory'}
 $actual=Get-Acl -LiteralPath $target
 if(-not $actual.AreAccessRulesProtected-or $actual.GetOwner([Security.Principal.SecurityIdentifier]).Value-ne $owner.Value){throw 'owner'}
 $rules=@($actual.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]));if($rules.Count-ne 2){throw 'rules'}
 foreach($sid in @($owner.Value,$system.Value)){$r=@($rules|Where-Object {$_.IdentityReference.Value-eq $sid});if($r.Count-ne 1-or $r[0].AccessControlType-ne 'Allow'-or $r[0].FileSystemRights-ne 'FullControl'-or $r[0].IsInherited-or $r[0].InheritanceFlags.ToString()-ne 'ContainerInherit, ObjectInherit'){throw 'rule'}}
 [Console]::Out.Write('{"created":true,"verified":true}')
}catch{[Console]::Error.Write('SYNTHETIC_DIRECTORY_REJECTED');exit 1}
`;

const LAUNCHER='scripts/run-h444-er1-inspection-dispatch.mjs',OBSERVER='scripts/lib/h444-er1-synthetic-handoff-observer.mjs';
const HOST='scripts/lib/h444-er1-confidential-host-observation.ps1',DIRECTORY='scripts/lib/storage-h444-windows.ps1';
const PROFILE='synthetic-handoff-v1';
const MODULE_PATHS={protocol:LAUNCHER,handoff:'scripts/lib/h444-er1-inspection-handoff.mjs',publisher:'scripts/lib/h444-er1-native-evidence-publication.mjs',
 headroom:'scripts/lib/h444-er1-host-headroom.mjs',prior:'scripts/test-h444-er1-inspector-native.mjs',compiler:'scripts/lib/h444-er1-confidential-supervisor.mjs',publisherPolicy:'scripts/lib/h444-er1-review-publisher.mjs'};
const publicPath=p=>{assert.ok(typeof p==='string'&&!p.includes('..')&&/^(?:scripts\/[a-zA-Z0-9_./-]+\.(?:mjs|ps1)|docs\/database\/[a-zA-Z0-9_./-]+\.(?:sql|json)|supabase\/tests\/[a-zA-Z0-9_./-]+\.sql)$/.test(p)||
 ['node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js','node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json'].includes(p),'public_reviewed_source_only');return resolve(HANDOFF_ROOT,p);};
const jsonBytes=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function baseFile(runId,kind){uuid(runId);return join(HANDOFF_BASE,'offline-handoff-'+kind+'-'+runId+'.json');}
function readJsonFile(file,max=1048576){const b=regularBytes(file,max);return {value:JSON.parse(b),sha256:sha(b),bytes:b.length};}
function caseJson(c,name,optional=false){assert.match(name,/^[a-zA-Z0-9-]+[.]json$/);const file=assertSyntheticPath(join(c.outputDirectory,name),c.operationId);
 try{return readJsonFile(file);}catch(e){if(optional&&e.code==='ENOENT')return null;throw e;}}
function cli(argv){const result={};for(let i=0;i<argv.length;i++){const k=argv[i];assert.ok(['--synthetic-only','--phase','--run-id','--review-file','--review-sha256'].includes(k)&&!Object.hasOwn(result,k));result[k]=k==='--synthetic-only'?true:argv[++i];}
 assert.equal(Object.keys(result).length,5);assert.equal(result['--synthetic-only'],true);assert.ok(['prepare','bind','finalize','run'].includes(result['--phase']));uuid(result['--run-id']);hash(result['--review-sha256']);
 assert.match(result['--review-file'],/^[a-zA-Z0-9-]+[.]json$/);return result;}
export async function loadHandoffReview(file,expectedSha,{fresh=false}={}){
 assert.equal(dirname(resolve(file)),HANDOFF_BASE);const record=readJsonFile(file);assert.equal(record.sha256,expectedSha);const review=record.value;
 assert.equal(review.schema,'forge.h444-er1-offline-canonical-handoff-code-review.v1');assert.equal(review.scope,'CODE_ONLY');assert.equal(review.status,'APPROVED_SYNTHETIC_ONLY');
 assert.equal(review.reviewAgent,'/root/final_stage_review');assert.equal(review.reviewer,'independent-native-reviewer');assert.equal(review.acceptedSourceReadAuthorized,false);
 assert.deepEqual(review.cases,HANDOFF_CASES);assert.deepEqual(review.limits,HANDOFF_LIMITS);assert.match(review.repositoryCandidate,/^[a-f0-9]{40}$/);
 void fresh;validateStaticReviewTimestamp(review.reviewedAt);
 assert.ok(Array.isArray(review.sourcePrograms)&&review.sourcePrograms.length>0&&review.sourcePrograms.length<=150);const seen=new Set();
 const sourceCheck=()=>{for(const p of review.sourcePrograms){exact(p,['path','sha256']);hash(p.sha256);assert.equal(sha(regularBytes(publicPath(p.path),16*1024*1024)),p.sha256,'reviewed_source_changed');}};
 for(const p of review.sourcePrograms){assert.ok(!seen.has(p.path));seen.add(p.path);}
 for(const p of [SELF,OBSERVER,...Object.values(MODULE_PATHS),HOST,DIRECTORY])assert.ok(seen.has(p),'required_tooling_pin');
 assert.equal(review.driverSha256,review.sourcePrograms.find(p=>p.path===SELF).sha256);assert.equal(review.observerSha256,review.sourcePrograms.find(p=>p.path===OBSERVER).sha256);
 assert.ok(Array.isArray(review.publisherPrograms)&&review.publisherPrograms.length>0);for(const p of review.publisherPrograms)assert.equal(review.sourcePrograms.find(x=>x.path===p.path)?.sha256,p.sha256);
 assert.deepEqual(review.publisherPrograms,[...review.publisherPrograms].sort((a,b)=>a.path.localeCompare(b.path)));sourceCheck();
 const libs={};for(const[k,p]of Object.entries(MODULE_PATHS))libs[k]=await import(pathToFileURL(publicPath(p)).href);
 return {review,reviewSha256:record.sha256,sourceCheck,libs};
}

export async function mainHandoff(argv=process.argv.slice(2)){
 const options=cli(argv),runId=options['--run-id'];assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath),NODE);
 assert.equal(sha(regularBytes(NODE,128*1024*1024)),NODE_SHA);assert.equal(sha(regularBytes(PS,4*1024*1024)),PS_SHA);
 const ctx=await loadHandoffReview(join(HANDOFF_BASE,options['--review-file']),options['--review-sha256'],{fresh:options['--phase']==='prepare'});
 const {review,libs}=ctx;assert.equal(review.runId,runId);const audits=[];let baseVerified=false;
 const makeWindow=()=>{const start=Date.now();return {notBefore:new Date(start).toISOString(),dispatchBefore:new Date(start+25*60000).toISOString(),expiresAt:new Date(start+30*60000).toISOString()};};
 const setupWindow=makeWindow();let plan;
 const publish=(directory,name,value,window)=>{ctx.sourceCheck();validateHandoffWindow(window);const r=libs.publisher.publishNativeEvidenceJson(directory,join(directory,name),value,{beforePublish:()=>{ctx.sourceCheck();validateHandoffWindow(window);}});validateHandoffWindow(window);return r;};
 const writeCase=(c,name,value)=>publish(c.outputDirectory,name,value,c.window);
 async function ps(arguments_,input,window,label){ctx.sourceCheck();const r=await runHandoffProcess(PS,arguments_,input,{window,requireHeadroom:libs.headroom.requireH444HostHeadroom});
  const audit={schema:'forge.h444-er1-synthetic-handoff-helper-close.v1',runId,label,...publicHandoffChild(r),syntheticOnly:true};
  if(baseVerified){const stored=publish(HANDOFF_BASE,'offline-handoff-helper-'+runId+'-'+randomUUID()+'.json',audit,window);audit.evidenceSha256=stored.sha256;}
  audits.push(audit);requireCleanHandoffChild(r);ctx.sourceCheck();validateHandoffWindow(window);return r;}
 async function directoryVerify(path,window){assert.ok(path===HANDOFF_BASE||/^offline-inspector-[a-f0-9-]{36}$/.test(basename(path))&&dirname(path)===HANDOFF_BASE);
  const r=await ps(['-NoLogo','-NoProfile','-NonInteractive','-File',publicPath(DIRECTORY),'-Action','Verify','-Directory',path],Buffer.alloc(0),window,'directory-verify');try{assert.equal(r.output.toString(),'VERIFIED');}finally{r.output.fill(0);}}
 async function host(payload,window){if(payload.action==='verifyFiles')for(const p of payload.paths)assert.ok(dirname(p).startsWith(HANDOFF_BASE)&&/^offline-inspector-[a-f0-9-]{36}$/.test(basename(dirname(p))));
  const r=await ps(['-NoLogo','-NoProfile','-NonInteractive','-File',publicPath(HOST)],Buffer.from(JSON.stringify(payload)),window,'metadata-'+payload.action);
  try{return libs.protocol.sanitizeInspectionMetadataHelperResult(payload.action,r.output);}finally{r.output.fill(0);}}
 async function processSnapshot(ids,window){const r=await ps(['-NoLogo','-NoProfile','-NonInteractive','-Command',HANDOFF_PROCESS_SCRIPT],Buffer.from(JSON.stringify({ids})),window,'exact-process-metadata');
  try{const v=JSON.parse(r.output);assert.equal(v.schema,'forge.h444-er1-exact-process-metadata.v1');assert.ok(Array.isArray(v.rows));return v;}finally{r.output.fill(0);}}
 async function runCanonicalPhase(c,phase,packetSha){ctx.sourceCheck();const argv=[publicPath(LAUNCHER),phase==='prepare-slot'?'--prepare-slot':'--dispatch','--profile',PROFILE,'--operation-id',c.operationId,
  '--packet',join(c.outputDirectory,phase==='prepare-slot'?'slot-preparation-packet.json':'operator-packet.json'),'--packet-sha256',packetSha,'--owner-approval-sha256',c.ownerApprovalSha256];
  const r=await runHandoffProcess(NODE,argv,Buffer.alloc(0),{window:c.window,timeoutMs:Math.max(1,validateHandoffWindow(c.window).expiry-Date.now()),requireHeadroom:libs.headroom.requireH444HostHeadroom,
   onSpawn:(pid,startedAt)=>{if(phase!=='dispatch')return;assert.ok(Number.isSafeInteger(pid)&&pid>0);
    // Actual CIM birth is independently observed after canonical WAIT by the
    // reviewer and observer. A spawn timestamp is never labelled OS birth.
    writeCase(c,'driver-parent-started.json',{schema:'forge.h444-er1-synthetic-handoff-parent-started.v1',runId,operationId:c.operationId,pid,spawnObservedAt:startedAt,
     birthObservation:'INDEPENDENT_WAIT_OBSERVERS',packetSha256:packetSha,window:c.window,syntheticOnly:true});}});
  const name=phase==='dispatch'?'driver-parent-closed.json':'driver-preparation-closed.json';writeCase(c,name,{schema:'forge.h444-er1-synthetic-handoff-parent-close.v1',runId,operationId:c.operationId,phase,...publicHandoffChild(r),window:c.window,syntheticOnly:true});
  r.output.fill(0);return r;
 }
 async function waitFile(file,window){while(true){validateHandoffWindow(window);try{const record=readJsonFile(file);ctx.sourceCheck();validateHandoffWindow(window);return record;}catch(e){if(e.code!=='ENOENT')throw e;}await delay(50);}}
 await directoryVerify(HANDOFF_BASE,setupWindow);baseVerified=true;
 if(options['--phase']==='prepare'){
  const graph=await libs.prior.collectSyntheticInspectorPrograms(HANDOFF_ROOT);ctx.sourceCheck();assert.deepEqual(graph.programs,review.workerPrograms);assert.equal(graph.programClosureSha256,review.programClosureSha256);
  const graphBytes=jsonBytes(graph.graph),graphSha=sha(graphBytes),identity=await host({action:'identity'},setupWindow);assert.equal(identity.verified,true);
  const initial=makeWindow(),cases=HANDOFF_CASES.map(s=>({...s,operationId:randomUUID(),window:initial}));
  publish(HANDOFF_BASE,basename(baseFile(runId,'preparation-intent')),{schema:'forge.h444-er1-synthetic-handoff-preparation-intent.v1',runId,cases,reviewSha256:ctx.reviewSha256,syntheticOnly:true},initial);
  const launcherSha=review.sourcePrograms.find(p=>p.path===LAUNCHER).sha256;
  const operatorPrograms=[...new Map([...graph.programs,...libs.protocol.INSPECTION_PARENT_PROGRAMS.map(path=>({path,sha256:review.sourcePrograms.find(p=>p.path===path)?.sha256}))].map(p=>[p.path,p])).values()].sort((a,b)=>a.path.localeCompare(b.path));operatorPrograms.forEach(p=>hash(p.sha256));
  // Same pure parent-inventory policy as the reviewer adapter, before mkdir.
  libs.publisherPolicy.validatePublisherParentPrograms([...operatorPrograms,{path:LAUNCHER,sha256:launcherSha}],PROFILE);
  for(const c of cases){c.outputDirectory=syntheticHandoffDirectory(c.operationId);const created=await ps(['-NoLogo','-NoProfile','-NonInteractive','-Command',CREATE_DIRECTORY],Buffer.from(JSON.stringify({root:HANDOFF_BASE,operationId:c.operationId})),c.window,'exclusive-protected-fixture-directory');
   try{assert.deepEqual(JSON.parse(created.output),{created:true,verified:true});}finally{created.output.fill(0);}await directoryVerify(c.outputDirectory,c.window);
   const context={accountContextSha256:identity.accountContextSha256,hostContextSha256:identity.hostContextSha256};
   const common={schema:libs.protocol.INSPECTION_SLOT_PREPARATION_SCHEMA,profile:PROFILE,operationId:c.operationId,repositoryCandidate:review.repositoryCandidate,operatorProgramSha256:launcherSha,
    ownerApprovalSha256:null,sourceRoot:HANDOFF_ROOT,outputDirectory:c.outputDirectory,syntheticSource:libs.protocol.INSPECTION_SYNTHETIC_SOURCE,window:c.window,operatorPrograms,
    programClosureSha256:graph.programClosureSha256,moduleGraphProofSha256:graphSha,context,limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3}};
   const owner={schema:libs.protocol.INSPECTION_OWNER_SCHEMA,profile:PROFILE,scope:'synthetic-offline-handoff',operationId:c.operationId,operatorProgramSha256:launcherSha,
    programClosureSha256:graph.programClosureSha256,moduleGraphProofSha256:graphSha,outputDirectorySha256:sha(c.outputDirectory),syntheticSourceDescriptorSha256:sha(canonical(libs.protocol.INSPECTION_SYNTHETIC_SOURCE)),
    inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',maximumAttempts:1,automaticRetries:0,abandonedSlotDisposalApproved:true,window:c.window,recordedAt:c.window.notBefore,
    owner:'Owner-authorized generated rehearsal',ownerApprovalReference:'synthetic-handoff:'+runId,...context,
    restorationAuthorized:false,productionAccessAuthorized:false,hostedChangesAuthorized:false,externalSpendingAuthorized:false,financialActivationAuthorized:false,deploymentAuthorized:false,certificationPassAuthorized:false};
   c.ownerApprovalSha256=writeCase(c,'owner-approval.json',owner).sha256;common.ownerApprovalSha256=c.ownerApprovalSha256;
   const prep=writeCase(c,'slot-preparation-packet.json',common);libs.protocol.validateInspectionOwnerApproval(owner,common);libs.protocol.validateInspectionOperatorPacket(common,{phase:'prepare-slot',profile:PROFILE,syntheticOperationId:c.operationId,ownerApprovalSha256:c.ownerApprovalSha256,operatorProgramSha256:launcherSha});
   requireCleanHandoffChild(await runCanonicalPhase(c,'prepare-slot',prep.sha256));const slotRecord=caseJson(c,'publication-slot.json');c.slotRecordSha256=slotRecord.sha256;c.publicationSlot=slotRecord.value.slot;
   const request={schema:libs.protocol.INSPECTION_SYNTHETIC_REQUEST_SCHEMA,evidenceKind:'synthetic-offline',candidate:'2205f33d080581bea019728b64e63358b2a769f3',operationId:c.operationId,
    maximumAttempts:1,automaticRetries:0,operator:'synthetic-native-operator',reviewer:'independent-native-reviewer',source:libs.protocol.INSPECTION_SYNTHETIC_SOURCE,inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',
    publicationSlot:c.publicationSlot,window:c.window,programs:graph.programs};
   c.requestFileSha256=writeCase(c,'request.json',request).sha256;
   const parent=writeCase(c,'parent-custody.json',{schema:'forge.h444-er1-synthetic-parent-custody.v1',runId,operationId:c.operationId,syntheticOnly:true,notAuthenticAuthority:true});
   const custody=writeCase(c,'custody.json',{schema:'forge.h444-er1-synthetic-custody.v1',runId,operationId:c.operationId,outputDirectorySha256:sha(c.outputDirectory),window:c.window,syntheticOnly:true,notAuthenticAuthority:true});
   const risk=writeCase(c,'risk-renewal.json',{schema:'forge.h444-er1-synthetic-risk.v1',runId,operationId:c.operationId,syntheticOnly:true,notAuthenticAuthority:true});
   assert.equal(writeCase(c,'module-graph-proof.json',graph.graph).sha256,graphSha);
   const expected={owner:owner.owner,ownerApprovalReference:owner.ownerApprovalReference,operator:request.operator,reviewer:request.reviewer,...context,packageSha256:sha(canonical(request)),
    parentCustodySha256:parent.sha256,custodySha256:custody.sha256,riskRenewalSha256:risk.sha256,independentReviewSha256:null,programClosureSha256:graph.programClosureSha256,moduleGraphProofSha256:graphSha,
    pathControlMode:'owner-amended-unknown-exposures',pathControlAmendmentSha256:sha('SYNTHETIC_ONLY_NOT_AUTHORITY:'+runId)};
   const executables={node:{absolutePath:NODE,sha256:NODE_SHA},...Object.fromEntries(Object.entries({bootstrap:'scripts/lib/h444-er1-confidential-worker.mjs',supervisor:'scripts/lib/h444-er1-confidential-supervisor.ps1',processor:'scripts/lib/h444-er1-confidential-synthetic-worker.mjs'})
    .map(([k,path])=>[k,{path,absolutePath:publicPath(path),sha256:graph.programs.find(p=>p.path===path).sha256}]))};
   c.packetTemplate={...common,schema:libs.protocol.INSPECTION_OPERATOR_SCHEMA,request,expected,recordPaths:Object.fromEntries(Object.entries({parentCustody:'parent-custody.json',custody:'custody.json',riskRenewal:'risk-renewal.json',independentReview:'core-independent-review.json',moduleGraphProof:'module-graph-proof.json'}).map(([k,n])=>[k,join(c.outputDirectory,n)])),
    executables,slotRecordSha256:c.slotRecordSha256,requestFileSha256:c.requestFileSha256,syntheticMode:c.syntheticMode,publicationPolicy:'normal',precheckedReviewSha256:null,handoffObserver:null,
    handoffPublisher:{programs:review.publisherPrograms,programClosureSha256:sha(canonical(review.publisherPrograms))}};
   writeCase(c,'reviewer-input.json',{schema:'forge.h444-er1-synthetic-handoff-reviewer-input.v1',runId,operationId:c.operationId,caseName:c.name,sourceReviewSha256:ctx.reviewSha256,packetTemplate:c.packetTemplate,
    requestedPublisherScenario:c.approvalCase==='invalid'?'synthetic-invalid-review':c.approvalCase==='late'?'synthetic-late-review':'normal',candidateOnly:true,driverIssuedApproval:false});
  }
  plan={schema:'forge.h444-er1-synthetic-handoff-plan.v1',runId,preparedAt:now(),reviewFile:options['--review-file'],reviewSha256:ctx.reviewSha256,programClosureSha256:graph.programClosureSha256,moduleGraphProofSha256:graphSha,
   sourcePrograms:review.sourcePrograms,cases,audits,syntheticOnly:true,acceptedSourceReadAuthorized:false};
  const r=publish(HANDOFF_BASE,basename(baseFile(runId,'plan')),plan,initial);process.stdout.write(JSON.stringify({status:'SYNTHETIC_HANDOFF_PREPARED',runId,planFile:basename(baseFile(runId,'plan')),planSha256:r.sha256})+'\n');return;
 }
 plan=readJsonFile(baseFile(runId,'plan')).value;assert.equal(plan.runId,runId);assert.equal(plan.reviewSha256,ctx.reviewSha256);assert.deepEqual(plan.cases.map(({name,syntheticMode,approvalCase})=>({name,syntheticMode,approvalCase})),HANDOFF_CASES);
 const earliest=plan.cases.map(c=>c.window.expiresAt).sort()[0];validateHandoffWindow(plan.cases[0].window);
 if(options['--phase']==='bind'){
  const observer=readJsonFile(baseFile(runId,'observer-armed')).value;assert.equal(observer.runId,runId);assert.equal(observer.observerProgramSha256,review.observerSha256);assert.ok(Number.isSafeInteger(observer.pid)&&observer.pid>0);
  for(const c of plan.cases){const core=caseJson(c,'core-independent-review.json');assert.equal(core.value.operationId,c.operationId);assert.equal(core.value.verdict,'APPROVED_READ_ONLY_DEPENDENCY_INSPECTION');
   const packet={...c.packetTemplate,expected:{...c.packetTemplate.expected,independentReviewSha256:core.sha256},handoffObserver:{pid:observer.pid,birthAt:observer.birthAt}};
   writeCase(c,'operator-packet-core.json',packet);writeCase(c,'gate-request.json',{schema:'forge.h444-er1-synthetic-handoff-gate-request.v1',runId,operationId:c.operationId,packetCoreSha256:libs.handoff.inspectionPacketCoreSha256(packet),
    publisherScenario:c.approvalCase==='invalid'?'synthetic-invalid-review':c.approvalCase==='late'?'synthetic-late-review':'normal',candidateOnly:true,driverIssuedApproval:false});
  }process.stdout.write(JSON.stringify({status:'SYNTHETIC_HANDOFF_CORE_BOUND',runId})+'\n');return;
 }
 if(options['--phase']==='finalize'){
  for(const c of plan.cases){const gate=caseJson(c,'prechecked-review.json'),packet=caseJson(c,'operator-packet-core.json').value;packet.precheckedReviewSha256=gate.sha256;
   libs.publisherPolicy.validatePublisherParentPrograms([...packet.operatorPrograms,{path:LAUNCHER,sha256:packet.operatorProgramSha256}],PROFILE);
   libs.protocol.validateInspectionOperatorPacket(packet,{phase:'dispatch',profile:PROFILE,syntheticOperationId:c.operationId,ownerApprovalSha256:c.ownerApprovalSha256,operatorProgramSha256:packet.operatorProgramSha256});libs.handoff.validateInspectionPrecheckedReview(gate.value,packet);
   const stored=writeCase(c,'operator-packet.json',packet);writeCase(c,'publisher-config.json',{schema:'forge.h444-er1-inspection-review-publisher-config.v1',profile:PROFILE,operationId:c.operationId,outputDirectory:c.outputDirectory,
    packetSha256:stored.sha256,precheckedReviewSha256:gate.sha256,publisherPrograms:review.publisherPrograms,publisherScenario:gate.value.publisherScenario});
  }process.stdout.write(JSON.stringify({status:'SYNTHETIC_HANDOFF_FINALIZED',runId})+'\n');return;
 }
 const started={schema:'forge.h444-er1-synthetic-handoff-driver-started.v1',runId,pid:process.pid,startedAt:now(),syntheticOnly:true};publish(HANDOFF_BASE,basename(baseFile(runId,'driver-started')),started,plan.cases[0].window);
 const completed=[];
 await waitFile(baseFile(runId,'observer-fully-armed'),plan.cases[0].window);
 for(const c of plan.cases){const armed=await waitFile(join(c.outputDirectory,'observer-armed.json'),c.window),pub=await waitFile(join(c.outputDirectory,'publisher-ready.json'),c.window);
  const packet=caseJson(c,'operator-packet.json');assert.equal(armed.value.packetSha256,packet.sha256);assert.equal(pub.value.packetSha256,packet.sha256);assert.equal(pub.value.profile,PROFILE);assert.equal(pub.value.operationId,c.operationId);
  assert.equal(pub.value.dispatchApprovalPublished,false);assert.ok(Number.isSafeInteger(pub.value.publisherPid)&&pub.value.publisherPid>0);
 }
 for(const c of plan.cases){validateHandoffWindow(c.window,now(),'dispatch');
  const packet=caseJson(c,'operator-packet.json');const parent=await runCanonicalPhase(c,'dispatch',packet.sha256);assert.ok(parent.actualClose&&!parent.killRequested&&!parent.overflow&&!parent.spawnError&&parent.stderrBytes===0);
  const publisherReady=caseJson(c,'publisher-ready.json');
  if(!caseJson(c,'parent-waiting.json',true)){
   writeCase(c,'driver-case-outcome.json',{schema:'forge.h444-er1-synthetic-handoff-driver-case.v1',status:'HOLD',reason:'CANONICAL_PARENT_CLOSED_BEFORE_WAIT',runId,caseName:c.name,operationId:c.operationId,window:c.window,actualParentClose:publicHandoffChild(parent),observedAt:now(),syntheticOnly:true});
   throw Error('canonical_preWAIT_HOLD');
  }
  while(!caseJson(c,'publisher-result.json',true)){
   validateHandoffWindow(c.window);const refused=caseJson(c,'publisher-refused.json',true);
   if(refused){writeCase(c,'driver-case-outcome.json',{schema:'forge.h444-er1-synthetic-handoff-driver-case.v1',status:'HOLD',reason:'PUBLISHER_REFUSED',publisherRefusalSha256:refused.sha256,runId,caseName:c.name,operationId:c.operationId,window:c.window,actualParentClose:publicHandoffChild(parent),observedAt:now(),syntheticOnly:true});throw Error('publisher_refused');}
   await delay(50);
  }
  while(true){validateHandoffWindow(c.window);const closedPublisher=await processSnapshot([publisherReady.value.publisherPid],c.window);if(closedPublisher.rows.length===0)break;await delay(100);}
  let snap=await processSnapshot([parent.pid],c.window);for(let i=0;snap.rows.length&&i<4;i++){await delay(100);snap=await processSnapshot([parent.pid],c.window);}assert.equal(snap.rows.length,0);
  let fixtureCleanup=null;
  if(['invalid-review','late-review'].includes(c.name)){
   await waitFile(join(c.outputDirectory,'publisher-synthetic-fixture.json'),c.window);
   const pending=slotObservation(c.outputDirectory,c.publicationSlot.pendingName),final=slotObservation(c.outputDirectory,c.publicationSlot.finalName);
   const input={scope:'SYNTHETIC_ONLY_NOT_AUTHORITY',operationId:c.operationId,outputDirectory:c.outputDirectory,window:c.window,slot:c.publicationSlot,
    parentClose:{pid:parent.pid,actualClose:parent.actualClose,finishedAt:parent.finishedAt},pidObservation:{pid:parent.pid,observedAt:snap.observedAt,absent:true},
    jobMetadata:{launchBindingPresent:Boolean(caseJson(c,'launch-binding.json',true)),supervisorObservationPresent:Boolean(caseJson(c,'supervisor-observation.json',true)),attemptJournalPresent:Boolean(caseJson(c,'synthetic-attempt-'+c.operationId+'.json',true))},pending,final};
   const deletion=planSyntheticEmptyFixtureCleanup(input);await directoryVerify(c.outputDirectory,c.window);await host({action:'verifyFiles',paths:[join(c.outputDirectory,c.publicationSlot.pendingName)]},c.window);
   planSyntheticEmptyFixtureCleanup({...input,pending:slotObservation(c.outputDirectory,c.publicationSlot.pendingName),final:slotObservation(c.outputDirectory,c.publicationSlot.finalName)});
   validateHandoffWindow(c.window);fs.unlinkSync(assertSyntheticPath(join(c.outputDirectory,deletion.pendingName),c.operationId));validateHandoffWindow(c.window);
   assert.equal(slotObservation(c.outputDirectory,c.publicationSlot.pendingName).state,'ABSENT');assert.equal(slotObservation(c.outputDirectory,c.publicationSlot.finalName).state,'ABSENT');
   fixtureCleanup={schema:'forge.h444-er1-synthetic-empty-fixture-cleanup.v1',scope:'SYNTHETIC_ONLY_NOT_AUTHORITY',status:'KNOWN_EMPTY_FIXTURE_PATHS_ABSENT',operationId:c.operationId,observedAt:now(),input,removedName:deletion.pendingName,Job0ReceiptFabricated:false};
   writeCase(c,'synthetic-empty-fixture-cleanup.json',fixtureCleanup);
  }
  writeCase(c,'driver-case-outcome.json',{schema:'forge.h444-er1-synthetic-handoff-driver-case.v1',runId,caseName:c.name,operationId:c.operationId,window:c.window,actualParentClose:publicHandoffChild(parent),fixtureCleanup,observedAt:now(),syntheticOnly:true});
  const independent=await waitFile(join(c.outputDirectory,'independent-handoff-case-review.json'),c.window);assert.equal(independent.value.status,'SYNTHETIC_CASE_OBSERVED');
  completed.push({caseName:c.name,operationId:c.operationId,independentReviewSha256:independent.sha256});
 }
 const proof={schema:'forge.h444-er1-synthetic-handoff-native-proof.v1',status:'SYNTHETIC_HANDOFF_CASES_OBSERVED',runId,outerNodePid:process.pid,observedAt:now(),earliestExpiry:earliest,completed,audits,acceptedSourceOpened:false,certified:false};
 const stored=publish(HANDOFF_BASE,basename(baseFile(runId,'native-proof')),proof,plan.cases[0].window);process.stdout.write(JSON.stringify({status:proof.status,runId,sha256:stored.sha256})+'\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))mainHandoff().catch(()=>{process.stdout.write(JSON.stringify({status:'HOLD',scope:'SYNTHETIC_ONLY_NOT_AUTHORITY',noAutomaticRetry:true,observedAt:now()})+'\n');process.exitCode=1;});
