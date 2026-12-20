// Three opt-in generated cases exercise the exact future observer adapter.
// No accepted source/input/directory is a CLI option. The reviewer alone issues
// core reviews and static gates; normal publisher/observer actors prestart.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
export function validateStaticReviewTimestamp(reviewedAt,now=Date.now()){assert.equal(typeof reviewedAt,'string');assert.match(reviewedAt,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/);const at=Date.parse(reviewedAt);assert.ok(Number.isFinite(at)&&Number.isFinite(now)&&at<=now,'actual_source_bound_review_time');return true;}

const ROOT=resolve('D:/nursery/nursery'),BASE=join(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
const LIMITS=Object.freeze({memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3,hostReserveBytes:2147483648});
const SELF='scripts/test-h444-er1-inspection-observer-native.mjs',LAUNCHER='scripts/run-h444-er1-inspection-dispatch.mjs';
const OBSERVER='scripts/run-h444-er1-inspection-observer.mjs',BUILDER='scripts/fixtures/h444-er1-inspection-observer-rehearsal.mjs';
const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe'),PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const PROFILE='synthetic-handoff-v1',MODES=['inspector-large','inspector-after-write','inspector-inventory-rejected'];
const sha=b=>createHash('sha256').update(b).digest('hex'),now=()=>new Date().toISOString();
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/),uuid=v=>assert.match(v??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
const MODULES={builder:BUILDER,observer:OBSERVER,protocol:LAUNCHER,handoff:'scripts/lib/h444-er1-inspection-handoff.mjs',
 publisher:'scripts/lib/h444-er1-native-evidence-publication.mjs',publisherPolicy:'scripts/lib/h444-er1-review-publisher.mjs',headroom:'scripts/lib/h444-er1-host-headroom.mjs',
 prior:'scripts/test-h444-er1-inspector-native.mjs',helpers:'scripts/test-h444-er1-inspection-handoff-native.mjs'};
function readBytes(path,max=1048576){const s=fs.lstatSync(path);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max);assert.equal(fs.realpathSync(path).toLowerCase(),resolve(path).toLowerCase());return fs.readFileSync(path);}
function readJson(path){const b=readBytes(path);return {value:JSON.parse(b),sha256:sha(b)};}
function publicPath(p){assert.ok(typeof p==='string'&&!p.includes('..')&&(/^(?:scripts\/[a-zA-Z0-9_./-]+\.(?:mjs|ps1)|docs\/database\/[a-zA-Z0-9_./-]+\.(?:sql|json)|supabase\/tests\/[a-zA-Z0-9_./-]+\.sql)$/.test(p)||
 ['node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js','node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json'].includes(p)));return resolve(ROOT,p);}
function parse(argv){const o={};for(let i=0;i<argv.length;i++){const k=argv[i];assert.ok(['--synthetic-only','--phase','--run-id','--review-file','--review-sha256'].includes(k)&&!Object.hasOwn(o,k));o[k]=k==='--synthetic-only'?true:argv[++i];}
 assert.equal(Object.keys(o).length,5);assert.equal(o['--synthetic-only'],true);assert.ok(['prepare','bind','finalize','run','auto'].includes(o['--phase']));uuid(o['--run-id']);hash(o['--review-sha256']);assert.match(o['--review-file'],/^[a-zA-Z0-9-]+[.]json$/);return o;}
function globalPath(run,kind){uuid(run);return join(BASE,'offline-generic-observer-'+kind+'-'+run+'.json');}
function syntheticHandoffDirectory(op){uuid(op);return join(BASE,'offline-inspector-'+op);}
function local(c,name){assert.match(name,/^[a-zA-Z0-9-]+[.]json$/);assert.equal(c.outputDirectory,syntheticHandoffDirectory(c.operationId));return join(c.outputDirectory,name);}
async function loadReview(o){const r=readJson(join(BASE,o['--review-file']));assert.equal(r.sha256,o['--review-sha256']);const v=r.value;
 assert.equal(v.schema,'forge.h444-er1-generic-observer-native-code-review.v1');assert.equal(v.runId,o['--run-id']);assert.equal(v.scope,'CODE_ONLY');assert.equal(v.status,'APPROVED_SYNTHETIC_ONLY');assert.equal(v.reviewAgent,'/root/final_stage_review');assert.equal(v.acceptedSourceReadAuthorized,false);
 assert.deepEqual(v.modes,MODES);assert.deepEqual(v.limits,LIMITS);assert.equal(v.runnerSha256,sha(readBytes(publicPath(SELF))));
 validateStaticReviewTimestamp(v.reviewedAt);
 assert.ok(Array.isArray(v.sourcePrograms)&&v.sourcePrograms.length>0&&v.sourcePrograms.length<=150);const seen=new Set();
 for(const p of v.sourcePrograms){assert.deepEqual(Object.keys(p).sort(),['path','sha256']);hash(p.sha256);assert.ok(!seen.has(p.path));seen.add(p.path);}
 for(const p of [SELF,'scripts/test-h444-er1-inspection-handoff-native.mjs',...Object.values(MODULES)])assert.ok(seen.has(p));
 const sourceCheck=()=>{for(const p of v.sourcePrograms)assert.equal(sha(readBytes(publicPath(p.path),16*1024*1024)),p.sha256,'current_reviewed_source');};sourceCheck();
 const libs={};for(const[k,p]of Object.entries(MODULES))libs[k]=await import(pathToFileURL(publicPath(p)).href);return {value:v,sha256:r.sha256,sourceCheck,libs};
}
// Protected-at-creation directory implementation is copied from the reviewed
// four-case driver below; this caller never uses default-ACL creation.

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

export const GENERIC_OBSERVER_NATIVE_MODES=Object.freeze([...MODES]);
export async function mainGenericObserverNative(argv=process.argv.slice(2)){
 const o=parse(argv),runId=o['--run-id'];assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath),NODE);
 assert.equal(sha(readBytes(NODE,128*1024*1024)),'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0');assert.equal(sha(readBytes(PS,4*1024*1024)),'95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961');
 const ctx=await loadReview(o),v=ctx.value,L=ctx.libs,audits=[];
 const {runHandoffProcess,publicHandoffChild,requireCleanHandoffChild,validateHandoffWindow,HANDOFF_PROCESS_SCRIPT}=L.helpers;
 const start=Date.now(),setup=['prepare','auto'].includes(o['--phase'])?{notBefore:new Date(start).toISOString(),dispatchBefore:new Date(start+25*60000).toISOString(),expiresAt:new Date(start+30*60000).toISOString()}:readJson(globalPath(runId,'plan')).value.cases[0].window;
 let baseVerified=false;
 const write=(out,name,value,window,{beforePublish=()=>{}}={})=>{assert.ok(out===BASE||dirname(out)===BASE&&/^offline-inspector-[a-f0-9-]{36}$/.test(basename(out)));assert.match(name,/^[a-zA-Z0-9-]+[.]json$/);ctx.sourceCheck();validateHandoffWindow(window);
  return L.publisher.publishNativeEvidenceJson(out,join(out,name),value,{beforePublish:()=>{ctx.sourceCheck();validateHandoffWindow(window);beforePublish();}});};
 const writeCase=(c,name,value,options)=>write(c.outputDirectory,name,value,c.window,options);
 async function ps(args,input,window,label){ctx.sourceCheck();const r=await runHandoffProcess(PS,args,input,{window,requireHeadroom:L.headroom.requireH444HostHeadroom});const fact={schema:'forge.h444-er1-generic-rehearsal-helper-close.v1',runId,label,...publicHandoffChild(r)};
  if(baseVerified)fact.evidenceSha256=write(BASE,'offline-generic-observer-helper-'+runId+'-'+randomUUID()+'.json',fact,window).sha256;audits.push(fact);requireCleanHandoffChild(r);validateHandoffWindow(window);return r;}
 async function verifyDirectory(out,window){assert.ok(out===BASE||dirname(out)===BASE&&/^offline-inspector-[a-f0-9-]{36}$/.test(basename(out)));const r=await ps(['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(ROOT,'scripts/lib/storage-h444-windows.ps1'),'-Action','Verify','-Directory',out],Buffer.alloc(0),window,'directory-verify');try{assert.equal(r.output.toString(),'VERIFIED');}finally{r.output.fill(0);}}
 async function getIdentity(window){const r=await ps(['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(ROOT,'scripts/lib/h444-er1-confidential-host-observation.ps1')],Buffer.from(JSON.stringify({action:'identity'})),window,'actual-identity');try{return L.protocol.sanitizeInspectionMetadataHelperResult('identity',r.output);}finally{r.output.fill(0);}}
 async function snapshot(ids,window){const r=await ps(['-NoLogo','-NoProfile','-NonInteractive','-Command',HANDOFF_PROCESS_SCRIPT],Buffer.from(JSON.stringify({ids})),window,'exact-processes');try{const x=JSON.parse(r.output);assert.equal(x.schema,'forge.h444-er1-exact-process-metadata.v1');assert.ok(Array.isArray(x.rows));return x;}finally{r.output.fill(0);}}
 async function waitJson(file,window,phase='retention'){while(true){validateHandoffWindow(window,now(),phase);try{const s=fs.lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink());if(s.nlink===2){await delay(50);continue;}assert.equal(s.nlink,1);return readJson(file);}catch(e){if(e.code!=='ENOENT')throw e;}
  const failure=basename(file)==='independent-inspection-observer-review.json'?'independent-inspection-observer-hold.json':basename(file)==='publisher-result.json'?'publisher-refused.json':null;
  if(failure&&fs.existsSync(join(dirname(file),failure)))throw Error('independent_actor_held');await delay(50);}}
 async function runParent(c,phase,packetSha){ctx.sourceCheck();const ownerSha=c.prepared.owner.sha256;
  const r=await runHandoffProcess(NODE,[publicPath(LAUNCHER),phase==='prepare-slot'?'--prepare-slot':'--dispatch','--profile',PROFILE,'--operation-id',c.operationId,
   '--packet',local(c,phase==='prepare-slot'?'slot-preparation-packet.json':'operator-packet.json'),'--packet-sha256',packetSha,'--owner-approval-sha256',ownerSha],Buffer.alloc(0),
   {window:c.window,timeoutMs:Math.max(1,validateHandoffWindow(c.window).expiry-Date.now()),requireHeadroom:L.headroom.requireH444HostHeadroom});
  writeCase(c,phase==='prepare-slot'?'rehearsal-preparation-closed.json':'rehearsal-parent-closed.json',{schema:'forge.h444-er1-generic-rehearsal-parent-close.v1',runId,operationId:c.operationId,phase,...publicHandoffChild(r),syntheticOnly:true});r.output.fill(0);return r;
 }
 await verifyDirectory(BASE,setup);baseVerified=true;
 if(o['--phase']==='auto'){
  const phaseArgs=phase=>argv.map((x,n)=>n===argv.indexOf('--phase')+1?phase:x);
  await mainGenericObserverNative(phaseArgs('prepare'));
  const actualPlan=readJson(globalPath(runId,'plan')),plan=actualPlan.value;
  assert.equal(plan.runId,runId);assert.equal(plan.sourceReviewSha256,ctx.sha256);assert.deepEqual(plan.cases.map(c=>c.syntheticMode),MODES);
  const window=plan.cases[0].window;for(const c of plan.cases)assert.deepEqual(c.window,window);
  const self=await snapshot([process.pid],window);assert.equal(self.rows.length,1);assert.equal(self.rows[0].pid,process.pid);
  write(BASE,basename(globalPath(runId,'auto-start')),{schema:'forge.h444-er1-generic-observer-auto-start.v1',runId,rootPid:process.pid,rootBirthAt:self.rows[0].birthAt,observedAt:now(),planSha256:actualPlan.sha256,window,syntheticOnly:true,acceptedSourceOpened:false},window);
  const kinds=['operator-packet-core','operator-packet','publisher-config'];
  const reads=new Set([...kinds.map(k=>k+'.json'),'core-independent-review.json','observer-armed.json','observer-config.json','prechecked-review.json']);
  const results=await Promise.all(plan.cases.map(async c=>{
   const template=c.candidate.packetTemplate;
   const assertBindings=async packet=>{ctx.sourceCheck();validateHandoffWindow(c.window,now(),'dispatch');await verifyDirectory(c.outputDirectory,c.window);
    const base=structuredClone(packet);base.expected.independentReviewSha256=null;base.handoffObserver=structuredClone(template.handoffObserver);base.precheckedReviewSha256=null;assert.deepEqual(base,template,'immutable_synthetic_operator_template');
    assert.equal(sha(readBytes(local(c,'owner-approval.json'))),packet.ownerApprovalSha256);assert.equal(sha(readBytes(local(c,'request.json'))),packet.requestFileSha256);assert.equal(sha(readBytes(local(c,'module-graph-proof.json'))),packet.moduleGraphProofSha256);
    for(const[k,name]of Object.entries({parentCustody:'parent-custody.json',custody:'custody.json',riskRenewal:'risk-renewal.json'}))assert.equal(sha(readBytes(local(c,name))),packet.expected[k+'Sha256']);
   };
   const incoming=new Set(['core-independent-review.json','observer-armed.json','observer-config.json','prechecked-review.json']);
   const result=await L.handoff.coordinateInspectionOperatorMetadata({packetTemplate:template,sleep:delay,io:{assertBindings,
    read:async name=>{assert.ok(reads.has(name));ctx.sourceCheck();validateHandoffWindow(c.window,now(),'dispatch');try{const file=local(c,name),s=fs.lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink());if(s.nlink===2&&incoming.has(name))return null;assert.equal(s.nlink,1);return readBytes(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}},
    observeObserver:async armed=>{const actual=await snapshot([armed.observerPid],c.window);return{schema:'forge.h444-er1-observer-exact-processes.v1',observedAt:actual.observedAt,rows:actual.rows.map(({pid,birthAt,imagePath})=>({pid,birthAt,imagePath}))};},
    publish:async(kind,value,options)=>{assert.ok(kinds.includes(kind));return writeCase(c,kind+'.json',value,options);}}});
   writeCase(c,'operator-metadata-coordination.json',result);assert.equal(result.status,'OPERATOR_METADATA_PREPARED','actual_synthetic_operator_coordination');
   return{operationId:c.operationId,templateInputSha256:result.templateInputSha256,published:result.published};
  }));
  for(const c of plan.cases)await waitJson(local(c,'publisher-ready.json'),c.window,'dispatch');
  const reviewerReady=await waitJson(join(BASE,'offline-synthetic-reviewer-ready-'+runId+'.json'),window,'dispatch'),marker=reviewerReady.value;
  assert.deepEqual(Object.keys(marker).sort(),['schema','runId','sourceCodeReviewSha256','planSha256','recordedAt','reviewerPid','cases','authenticInputRead','certified'].sort());
  assert.equal(marker.schema,'forge.h444-er1-synthetic-reviewer-orchestration-ready.v1');assert.equal(marker.runId,runId);assert.equal(marker.sourceCodeReviewSha256,ctx.sha256);assert.equal(marker.planSha256,actualPlan.sha256);assert.equal(marker.authenticInputRead,false);assert.equal(marker.certified,false);assert.ok(Number.isSafeInteger(marker.reviewerPid)&&marker.reviewerPid>0);
  assert.ok(Date.parse(marker.recordedAt)>=Date.parse(window.notBefore)&&Date.parse(marker.recordedAt)<=Date.now());assert.equal(marker.cases.length,plan.cases.length);
  for(let n=0;n<plan.cases.length;n++){const c=plan.cases[n],m=marker.cases[n];assert.deepEqual(Object.keys(m).sort(),['operationId','coreSha256','gateSha256','operatorPacketSha256','observerPid','publisherPid','readySha256'].sort());assert.equal(m.operationId,c.operationId);
   for(const[key,name]of [['coreSha256','core-independent-review.json'],['gateSha256','prechecked-review.json'],['operatorPacketSha256','operator-packet.json'],['readySha256','publisher-ready.json']])assert.equal(m[key],sha(readBytes(local(c,name))));
   assert.equal(m.observerPid,readJson(local(c,'observer-armed.json')).value.observerPid);assert.equal(m.publisherPid,readJson(local(c,'publisher-ready.json')).value.publisherPid);
  }
  const readyAt=now();assert.ok(Date.parse(readyAt)-Date.parse(window.notBefore)<300000,'all_static_preparation_within_five_minutes');
  await mainGenericObserverNative(phaseArgs('run'));
  const native=readJson(globalPath(runId,'native-proof'));
  const r=write(BASE,basename(globalPath(runId,'auto-proof')),{schema:'forge.h444-er1-generic-observer-auto-proof.v1',runId,repositoryCandidate:v.repositoryCandidate,planSha256:actualPlan.sha256,nativeProofSha256:native.sha256,reviewerReadySha256:reviewerReady.sha256,window,allPublishersReadyAt:readyAt,preparationElapsedMs:Date.parse(readyAt)-Date.parse(window.notBefore),finishedAt:now(),results,audits,syntheticOnly:true,acceptedSourceOpened:false,automaticRetries:0,certified:false},window);
  process.stdout.write(JSON.stringify({status:'GENERATED_AUTOMATIC_PREPARATION_AND_THREE_NATIVE_CASES_OBSERVED',runId,sha256:r.sha256})+'\n');
  return;
 }
 if(o['--phase']==='prepare'){
  const actual=await L.prior.collectSyntheticInspectorPrograms(ROOT);ctx.sourceCheck();assert.deepEqual(actual.programs,v.workerPrograms);assert.equal(actual.programClosureSha256,v.programClosureSha256);
  const identity=await getIdentity(setup),context={accountContextSha256:identity.accountContextSha256,hostContextSha256:identity.hostContextSha256};
  assert.deepEqual(L.observer.INSPECTION_OBSERVER_PROGRAMS.map(path=>({path,sha256:v.sourcePrograms.find(x=>x.path===path)?.sha256})),v.observerPrograms);
  const made=Date.now(),window={notBefore:new Date(made).toISOString(),dispatchBefore:new Date(made+25*60000).toISOString(),expiresAt:new Date(made+30*60000).toISOString()};
  const cases=MODES.map(syntheticMode=>({syntheticMode,operationId:randomUUID(),window}));
  write(BASE,basename(globalPath(runId,'allocation-intent')),{schema:'forge.h444-er1-generic-observer-allocation-intent.v1',runId,cases,sourceReviewSha256:ctx.sha256,syntheticOnly:true},window);
  for(const c of cases){c.outputDirectory=syntheticHandoffDirectory(c.operationId);
   const prepared=L.builder.buildObserverRehearsalPreparation({runId,operationId:c.operationId,window,repositoryCandidate:v.repositoryCandidate,context,graph:{graph:actual.graph,programs:actual.programs,programClosureSha256:actual.programClosureSha256},
    sourcePrograms:v.sourcePrograms,publisherPrograms:v.publisherPrograms,observerPrograms:v.observerPrograms,syntheticMode:c.syntheticMode});
   L.publisherPolicy.validatePublisherParentPrograms([...prepared.preparation.value.operatorPrograms,{path:LAUNCHER,sha256:prepared.preparation.value.operatorProgramSha256}],PROFILE);
   const created=await ps(['-NoLogo','-NoProfile','-NonInteractive','-Command',CREATE_DIRECTORY],Buffer.from(JSON.stringify({root:BASE,operationId:c.operationId})),window,'protected-fixture-create');try{assert.deepEqual(JSON.parse(created.output),{created:true,verified:true});}finally{created.output.fill(0);}
   await verifyDirectory(c.outputDirectory,window);assert.equal(writeCase(c,'owner-approval.json',prepared.owner.value).sha256,prepared.owner.sha256);assert.equal(writeCase(c,'slot-preparation-packet.json',prepared.preparation.value).sha256,prepared.preparation.sha256);c.prepared=prepared;
   requireCleanHandoffChild(await runParent(c,'prepare-slot',prepared.preparation.sha256));const slot=readJson(local(c,'publication-slot.json'));
   const candidate=L.builder.buildObserverRehearsalCandidates(prepared,{publicationSlotRecord:slot.value,publicationSlotRecordSha256:slot.sha256});
   for(const[name,record]of Object.entries(candidate.records))assert.equal(writeCase(c,name,record.value).sha256,record.sha256);
   c.candidate=candidate;c.observerConfigSha256=candidate.observerConfigSha256;
   writeCase(c,'reviewer-input.json',{schema:'forge.h444-er1-generic-observer-reviewer-input.v1',runId,operationId:c.operationId,syntheticMode:c.syntheticMode,packetTemplate:candidate.packetTemplate,candidateOnly:true,driverIssuedApproval:false});
  }
  const plan={schema:'forge.h444-er1-generic-observer-native-plan.v1',runId,sourceReviewSha256:ctx.sha256,repositoryCandidate:v.repositoryCandidate,preparedAt:now(),cases,audits,syntheticOnly:true,acceptedSourceOpened:false};
  const r=write(BASE,basename(globalPath(runId,'plan')),plan,window);process.stdout.write(JSON.stringify({status:'GENERIC_OBSERVER_SYNTHETIC_PREPARED',runId,planFile:basename(globalPath(runId,'plan')),planSha256:r.sha256,cases:cases.map(c=>({operationId:c.operationId,syntheticMode:c.syntheticMode,observerConfigSha256:c.observerConfigSha256}))})+'\n');return;
 }
 const plan=readJson(globalPath(runId,'plan')).value;assert.equal(plan.runId,runId);assert.equal(plan.sourceReviewSha256,ctx.sha256);assert.deepEqual(plan.cases.map(c=>c.syntheticMode),MODES);
 if(o['--phase']==='bind'){
  for(const c of plan.cases){const core=readJson(local(c,'core-independent-review.json')),armed=readJson(local(c,'observer-armed.json'));
   assert.equal(core.value.operationId,c.operationId);assert.equal(core.value.reviewer,c.candidate.packetTemplate.request.reviewer);assert.equal(core.value.verdict,'APPROVED_READ_ONLY_DEPENDENCY_INSPECTION');
   const packet=L.builder.bindObserverRehearsalCandidate(c.candidate,{coreIndependentReviewSha256:core.sha256,observerArmed:armed.value});
   writeCase(c,'operator-packet-core.json',packet);writeCase(c,'gate-request.json',{schema:'forge.h444-er1-generic-observer-gate-request.v1',runId,operationId:c.operationId,packetCoreSha256:L.handoff.inspectionPacketCoreSha256(packet),publisherScenario:'normal',candidateOnly:true,driverIssuedApproval:false});
  }process.stdout.write(JSON.stringify({status:'GENERIC_OBSERVER_SYNTHETIC_BOUND',runId})+'\n');return;
 }
 if(o['--phase']==='finalize'){
  for(const c of plan.cases){const packet=readJson(local(c,'operator-packet-core.json')).value,gate=readJson(local(c,'prechecked-review.json'));
   const made=L.builder.finalizeObserverRehearsalPacket(packet,{precheckedReview:gate.value});L.publisherPolicy.validatePublisherParentPrograms([...packet.operatorPrograms,{path:LAUNCHER,sha256:packet.operatorProgramSha256}],PROFILE);
   assert.equal(writeCase(c,'operator-packet.json',made.operatorPacket.value).sha256,made.operatorPacket.sha256);assert.equal(writeCase(c,'publisher-config.json',made.publisherConfig.value).sha256,made.publisherConfig.sha256);
  }process.stdout.write(JSON.stringify({status:'GENERIC_OBSERVER_SYNTHETIC_FINALIZED',runId})+'\n');return;
 }
 for(const c of plan.cases){await waitJson(local(c,'observer-armed.json'),c.window,'dispatch');await waitJson(local(c,'publisher-ready.json'),c.window,'dispatch');}
 const completed=[];
 for(const c of plan.cases){const packet=readJson(local(c,'operator-packet.json'));const parent=await runParent(c,'dispatch',packet.sha256);assert.ok(parent.actualClose&&!parent.killRequested&&!parent.overflow&&!parent.spawnError&&parent.stderrBytes===0);
  const observer=await waitJson(local(c,'independent-inspection-observer-review.json'),c.window),post=await waitJson(local(c,'independent-inspection-observer-post-acl.json'),c.window);
  assert.equal(post.value.reviewSha256,observer.sha256);assert.equal(observer.value.status,c.syntheticMode==='inspector-large'?'ACKNOWLEDGED_FINAL_METADATA_VERIFIED':'ABANDONED_KNOWN_PATH_METADATA_VERIFIED');
  const launch=readJson(local(c,'launch-binding.json')),observation=readJson(local(c,'supervisor-observation.json')),proof=readJson(local(c,'synthetic-inspector-proof-'+c.operationId+'.json'));
  assert.ok(observation.value.actualSupervisorClose&&observation.value.exitCode===0&&!observation.value.killRequested&&observation.value.stderrBytes===0);
  L.prior.validateSyntheticInspectorCase(observation.value.receipt,launch.value.binding,c.syntheticMode,proof.value);
  const accepted=readJson(local(c,'parent-review-accepted.json')),waiting=readJson(local(c,'parent-waiting.json')),publication=readJson(local(c,'independent-review-publication.json'));
  const elapsed=Date.parse(accepted.value.parentAcceptedAt)-Date.parse(waiting.value.parentWaitingAt),spare=Date.parse(waiting.value.waitDeadline)-Date.parse(accepted.value.parentAcceptedAt);assert.ok(elapsed>=0&&elapsed<60000&&spare>=240000);
  const armed=readJson(local(c,'observer-armed.json')),publisher=readJson(local(c,'publisher-ready.json'));await waitJson(local(c,'publisher-result.json'),c.window);
  const ids=[parent.pid,armed.value.observerPid,publisher.value.publisherPid,observation.value.supervisorPid,observation.value.receipt.workerPid];let absent;
  while(true){validateHandoffWindow(c.window);absent=await snapshot(ids,c.window);if(absent.rows.length===0)break;await delay(100);}
  const actual={schema:'forge.h444-er1-generic-observer-native-case.v1',status:'GENERATED_ACTUAL_OBSERVER_CASE_OBSERVED',runId,operationId:c.operationId,syntheticMode:c.syntheticMode,observedAt:now(),window:c.window,
   packetSha256:packet.sha256,observerReviewSha256:observer.sha256,observerPostAclSha256:post.sha256,syntheticProofSha256:proof.sha256,supervisorObservationSha256:observation.sha256,
   parentWaitingAt:waiting.value.parentWaitingAt,reviewPublishedAt:publication.value.linkCompletedAt,parentAcceptedAt:accepted.value.parentAcceptedAt,acceptanceElapsedMs:elapsed,timeToSpareMs:spare,
   knownPidAbsence:absent,actualParentClose:publicHandoffChild(parent),syntheticOnly:true,acceptedSourceOpened:false,certified:false};
  const r=writeCase(c,'generic-observer-native-case-review.json',actual);completed.push({operationId:c.operationId,syntheticMode:c.syntheticMode,caseReviewSha256:r.sha256});
  process.stdout.write(JSON.stringify({status:actual.status,runId,operationId:c.operationId,sha256:r.sha256})+'\n');
 }
 const r=write(BASE,basename(globalPath(runId,'native-proof')),{schema:'forge.h444-er1-generic-observer-native-proof.v2',status:'GENERATED_THREE_OBSERVER_CASES_OBSERVED',runId,observedAt:now(),completed,audits,syntheticOnly:true,acceptedSourceOpened:false,certified:false},plan.cases[0].window);
 process.stdout.write(JSON.stringify({status:'GENERATED_THREE_OBSERVER_CASES_OBSERVED',runId,sha256:r.sha256})+'\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))mainGenericObserverNative().catch(()=>{process.stdout.write(JSON.stringify({status:'HOLD',scope:'GENERATED_OBSERVER_REHEARSAL_ONLY',observedAt:now(),noAutomaticRetry:true})+'\n');process.exitCode=1;});
