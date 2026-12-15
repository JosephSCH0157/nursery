// Independent SYNTHETIC handoff observer. Metadata/ACL/PID reads only.
// It never issues a gate, publishes dispatch approval, launches a Job, removes
// a resource, accesses accepted paths, reads inventory contents, or calls DPAPI.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
const ROOT=resolve('D:/nursery/nursery');
const BASE=join(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
const SELF='scripts/lib/h444-er1-synthetic-handoff-observer.mjs';
const DRIVER='scripts/test-h444-er1-inspection-handoff-native.mjs';
const PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe');
const sha=x=>createHash('sha256').update(x).digest('hex'),now=()=>new Date().toISOString();
const uuid=x=>assert.match(x??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
const hash=x=>assert.match(x??'',/^[a-f0-9]{64}$/);
const FILES=new Set(['slot-preparation-packet.json','operator-packet.json','owner-approval.json','publication-slot.json','request.json',
 'prechecked-review.json','parent-waiting.json','independent-review.json','independent-review-publication.json',
 'parent-review-accepted.json','parent-review-rejected.json','publisher-config.json','publisher-ready.json','publisher-refused.json',
 'observer-ready.json','operator-dispatch-intent.json','launch-binding.json','supervisor-observation.json','operator-disposition.json',
 'retained-inventory-metadata.json','abandoned-slot-cleanup.json','driver-parent-started.json','driver-parent-waiting.json','driver-parent-closed.json',
 'driver-case-outcome.json','synthetic-empty-fixture-cleanup.json','synthetic-negative-approval-fixture.json',
 'independent-handoff-case-review.json','independent-handoff-case-post-acl.json','module-graph-proof.json','custody.json','risk-renewal.json']);
for(const n of ['core-independent-review.json','operator-packet-core.json','gate-request.json','reviewer-input.json','parent-custody.json',
 'publisher-result.json','publisher-synthetic-fixture.json','driver-preparation-closed.json','observer-armed.json'])FILES.add(n);
const AUX=/^(?:parent-directory-|parent-metadata-(?:identity|verifyFiles)-|parent-file-acl-|operator-phase-hold-)[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}[.]json$/;
function exact(v,keys){assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype);assert.deepEqual(Object.keys(v).sort(),[...keys].sort());
 for(const d of Object.values(Object.getOwnPropertyDescriptors(v)))assert.ok(d.enumerable&&Object.hasOwn(d,'value'));}
function directory(op){uuid(op);return join(BASE,'offline-inspector-'+op);}
function metadataPath(op,name){assert.ok(FILES.has(name)||AUX.test(name)||name==='synthetic-inspector-proof-'+op+'.json'||name==='synthetic-attempt-'+op+'.json');
 const p=join(directory(op),name);assert.equal(dirname(p),directory(op));return p;}
function bytes(file,max){const s=fs.lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max);return fs.readFileSync(file);}
function metadata(op,name,optional=false){let b;try{b=bytes(metadataPath(op,name),4*1024*1024);}catch(e){if(optional&&e.code==='ENOENT')return null;throw e;}
 const value=JSON.parse(b);assert.ok(value&&typeof value==='object'&&!Array.isArray(value));return {name,sha256:sha(b),bytes:b.length,value};}
function fixtureStat(op,name){assert.ok(name==='partial-'+op+'.h444enc'||name==='h444-er1-inspection-'+op+'.h444enc');
 try{const s=fs.lstatSync(join(directory(op),name),{bigint:true});return {state:'PRESENT',isFile:s.isFile(),isSymbolicLink:s.isSymbolicLink(),deviceId:s.dev.toString(),inodeId:s.ino.toString(),bytes:s.size.toString(),links:s.nlink.toString()};}
 catch(e){return {state:e.code==='ENOENT'?'ABSENT':'UNKNOWN'};}}
export function validateSyntheticHandoffDisposition({caseName,slot,pending,final,jobValidated,parentClosed,proofValidated,fixtureCleanup}){
 assert.ok(['timely-large','timely-after-write','invalid-review','late-review'].includes(caseName));assert.equal(parentClosed,true);
 if(caseName==='timely-large'){
  assert.equal(jobValidated,true);assert.equal(proofValidated,true);assert.equal(pending.state,'ABSENT');
  assert.equal(final.state,'PRESENT');assert.equal(final.isFile,true);assert.equal(final.isSymbolicLink,false);
  assert.equal(final.deviceId,slot.deviceId);assert.equal(final.inodeId,slot.inodeId);assert.equal(final.links,'1');
  assert.match(final.bytes,/^[1-9][0-9]*$/);assert.ok(BigInt(final.bytes)<=BigInt(32*1024*1024+65536));return 'RETAINED_SYNTHETIC_INVENTORY';
 }
 assert.equal(pending.state,'ABSENT');assert.equal(final.state,'ABSENT');
 if(caseName==='timely-after-write'){assert.equal(jobValidated,true);assert.equal(proofValidated,true);return 'ACTUAL_JOB_FAILURE_KNOWN_PATHS_ABSENT';}
 assert.equal(jobValidated,false);assert.equal(proofValidated,false);assert.equal(fixtureCleanup?.scope,'SYNTHETIC_ONLY_NOT_AUTHORITY');
 assert.equal(fixtureCleanup?.status,'KNOWN_EMPTY_FIXTURE_PATHS_ABSENT');return 'SYNTHETIC_PRELAUNCH_FIXTURE_DISPOSED';
}
export function validateSyntheticHandoffTiming(caseName,waiting,{parentAcceptedAt,actualPublicationCompletedAt}={}){
 const start=Date.parse(waiting.parentWaitingAt),deadline=Date.parse(waiting.waitDeadline);assert.ok(Number.isFinite(start)&&Number.isFinite(deadline));
 assert.equal(deadline-start,300000,'the_real_full_five_minute_wait');
 if(['timely-large','timely-after-write'].includes(caseName)){
  const accepted=Date.parse(parentAcceptedAt),elapsed=accepted-start,spare=deadline-accepted;
  assert.ok(Number.isFinite(accepted)&&elapsed>=0&&elapsed<60000&&spare>=240000,'meaningful_live_acceptance_time_to_spare');return {acceptanceElapsedMs:elapsed,timeToSpareMs:spare};
 }
 assert.equal(caseName,'late-review');const completed=Date.parse(actualPublicationCompletedAt);assert.ok(Number.isFinite(completed)&&completed-start>=301000,'actual_five_minute_late_fixture');
 return {actualLatePublicationElapsedMs:completed-start};
}
function env(){const out={};for(const k of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'])if(process.env[k])out[k]=process.env[k];out.PATH=resolve('C:/WINDOWS/System32');return out;}
// The process query never reads CommandLine, private stdin or child content.
const PROCESS_SCRIPT=[
 "Set-StrictMode -Version Latest", "$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'",
 "$r=([Console]::In.ReadToEnd()|ConvertFrom-Json)",
 "if($r.ids -isnot [Array] -or $r.ids.Count -lt 1 -or $r.ids.Count -gt 100){throw 'metadata'}",
 "$rows=@();foreach($n in $r.ids){if(($n -isnot [int] -and $n -isnot [long]) -or $n -lt 1 -or $n -gt 2147483647){throw 'metadata'}",
 "foreach($p in @(Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId = '+[int]$n))){",
 "$rows += [ordered]@{pid=[int]$p.ProcessId;parentPid=[int]$p.ParentProcessId;birthAt=$p.CreationDate.ToUniversalTime().ToString('o');imagePath=[string]$p.ExecutablePath}","}}",
 "[Console]::Out.Write((ConvertTo-Json -InputObject ([ordered]@{schema='forge.h444-er1-exact-process-metadata.v1';observedAt=[DateTime]::UtcNow.ToString('o');rows=@($rows)}) -Compress -Depth 5))",
].join('\n');
// Runtime wiring follows only the closed shared profile/publisher ABI. This
// module is not included in the authentic inspection program graph.
export async function mainSyntheticHandoffObserver(argv=process.argv.slice(2)){
 const options={};for(let i=0;i<argv.length;i++){const k=argv[i];assert.ok(['--synthetic-only','--run-id','--review-file','--review-sha256'].includes(k)&&!Object.hasOwn(options,k));options[k]=k==='--synthetic-only'?true:argv[++i];}
 assert.equal(Object.keys(options).length,4);assert.equal(options['--synthetic-only'],true);uuid(options['--run-id']);hash(options['--review-sha256']);assert.match(options['--review-file'],/^[a-zA-Z0-9-]+[.]json$/);
 const runId=options['--run-id'],reviewFile=join(BASE,options['--review-file']),reviewBytes=bytes(reviewFile,1048576);assert.equal(sha(reviewBytes),options['--review-sha256']);const initial=JSON.parse(reviewBytes);
 assert.equal(initial.schema,'forge.h444-er1-offline-canonical-handoff-code-review.v1');assert.equal(initial.runId,runId);assert.equal(initial.acceptedSourceReadAuthorized,false);
 assert.equal(initial.observerSha256,sha(bytes(resolve(ROOT,SELF),1048576)));assert.equal(initial.driverSha256,sha(bytes(resolve(ROOT,DRIVER),1048576)));
 assert.equal(resolve(process.execPath),NODE);assert.equal(process.version,'v20.20.0');assert.equal(process.platform,'win32');
 assert.equal(sha(bytes(NODE,128*1024*1024)),'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0');
 assert.equal(sha(bytes(PS,4*1024*1024)),'95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961');
 const tool=await import(pathToFileURL(resolve(ROOT,DRIVER)).href),ctx=await tool.loadHandoffReview(reviewFile,options['--review-sha256']);
 const planFile=join(BASE,'offline-handoff-plan-'+runId+'.json'),planBytes=bytes(planFile,1048576),plan=JSON.parse(planBytes);assert.equal(plan.runId,runId);assert.equal(plan.reviewSha256,ctx.reviewSha256);
 assert.deepEqual(plan.cases.map(({name,syntheticMode,approvalCase})=>({name,syntheticMode,approvalCase})),tool.HANDOFF_CASES);
 for(const c of plan.cases){assert.equal(c.outputDirectory,directory(c.operationId));tool.validateHandoffWindow(c.window);}
 const first=plan.cases[0],audit=[],knownPids=new Set(),caseReviews=[];const guard=c=>{tool.validateHandoffWindow(c.window);ctx.sourceCheck();tool.validateHandoffWindow(c.window);};
 function publish(c,name,value){guard(c);const r=ctx.libs.publisher.publishNativeEvidenceJson(directory(c.operationId),metadataPath(c.operationId,name),value,{beforePublish:()=>guard(c)});guard(c);return r;}
 function publishGlobal(kind,value){guard(first);return ctx.libs.publisher.publishNativeEvidenceJson(BASE,join(BASE,'offline-handoff-'+kind+'-'+runId+'.json'),value,{beforePublish:()=>guard(first)});}
 async function ps(c,args,input,label){guard(c);const r=await tool.runHandoffProcess(PS,args,input,{window:c.window,requireHeadroom:ctx.libs.headroom.requireH444HostHeadroom});
  audit.push({label,operationId:c.operationId,...tool.publicHandoffChild(r)});if(r.pid)knownPids.add(r.pid);tool.requireCleanHandoffChild(r);guard(c);return r;}
 async function directoryVerify(c){const r=await ps(c,['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(ROOT,'scripts/lib/storage-h444-windows.ps1'),'-Action','Verify','-Directory',directory(c.operationId)],Buffer.alloc(0),'protected-directory');try{assert.equal(r.output.toString(),'VERIFIED');}finally{r.output.fill(0);}}
 async function acl(c,paths,label){for(const p of paths){assert.equal(dirname(p),directory(c.operationId));const n=basename(p);assert.ok(FILES.has(n)||AUX.test(n)||n==='synthetic-inspector-proof-'+c.operationId+'.json'||n==='synthetic-attempt-'+c.operationId+'.json'||[c.publicationSlot.pendingName,c.publicationSlot.finalName].includes(n));}
  assert.ok(paths.length>0&&paths.length<=80);const r=await ps(c,['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(ROOT,'scripts/lib/h444-er1-confidential-host-observation.ps1')],Buffer.from(JSON.stringify({action:'verifyFiles',paths})),label);
  try{const v=ctx.libs.protocol.sanitizeInspectionMetadataHelperResult('verifyFiles',r.output);assert.equal(v.verified,true);assert.equal(v.fileCount,paths.length);assert.equal(v.accountContextSha256,c.packetTemplate.context.accountContextSha256);return v;}finally{r.output.fill(0);}}
 async function snapshot(c,ids){assert.ok(ids.length>0&&ids.length<=100&&ids.every(n=>Number.isSafeInteger(n)&&n>0));
  const r=await ps(c,['-NoLogo','-NoProfile','-NonInteractive','-Command',PROCESS_SCRIPT],Buffer.from(JSON.stringify({ids:[...new Set(ids)]})),'exact-PID-observation');
  try{const v=JSON.parse(r.output);exact(v,['schema','observedAt','rows']);assert.equal(v.schema,'forge.h444-er1-exact-process-metadata.v1');assert.ok(Array.isArray(v.rows)&&v.rows.length<=100);
   for(const x of v.rows){exact(x,['pid','parentPid','birthAt','imagePath']);assert.ok(ids.includes(x.pid));tool.handoffPrecise(x.birthAt);}return v;}finally{r.output.fill(0);}}
 async function waitMetadata(c,name){while(true){tool.validateHandoffWindow(c.window);const v=metadata(c.operationId,name,true);if(v){guard(c);return v;}
  if(name==='parent-waiting.json'&&metadata(c.operationId,'driver-parent-closed.json',true))throw Error('canonical_preWAIT_HOLD');
  if(name==='driver-case-outcome.json'&&metadata(c.operationId,'publisher-refused.json',true))throw Error('publisher_refused');await delay(50);}}
 async function awaitAbsent(c,ids){let v;while(true){guard(c);v=await snapshot(c,ids);if(v.rows.length===0)return v;await delay(100);}}
 await directoryVerify(first);const ownSnapshot=await snapshot(first,[process.pid]),own=ownSnapshot.rows.find(x=>x.pid===process.pid);assert.ok(own&&resolve(own.imagePath)===NODE);
 const armed=publishGlobal('observer-armed',{schema:'forge.h444-er1-synthetic-handoff-observer-armed.v1',runId,pid:process.pid,birthAt:own.birthAt,observedAt:now(),observerProgramSha256:initial.observerSha256,
  planSha256:sha(planBytes),sourceReviewSha256:ctx.reviewSha256,syntheticOnly:true,acceptedSourceReadAuthorized:false});
 process.stdout.write(JSON.stringify({status:'SYNTHETIC_HANDOFF_OBSERVER_IDENTITY_ARMED',runId,pid:process.pid,birthAt:own.birthAt,sha256:armed.sha256})+'\n');
 for(const c of plan.cases){await directoryVerify(c);const p=await waitMetadata(c,'operator-packet.json');assert.equal(p.value.profile,'synthetic-handoff-v1');assert.equal(p.value.operationId,c.operationId);assert.equal(p.value.handoffObserver.pid,process.pid);assert.equal(p.value.handoffObserver.birthAt,own.birthAt);
  const s=fixtureStat(c.operationId,c.publicationSlot.pendingName),f=fixtureStat(c.operationId,c.publicationSlot.finalName);assert.equal(s.state,'PRESENT');assert.equal(s.isFile,true);assert.equal(s.isSymbolicLink,false);assert.equal(s.bytes,'0');assert.equal(s.links,'1');assert.equal(s.deviceId,c.publicationSlot.deviceId);assert.equal(s.inodeId,c.publicationSlot.inodeId);assert.equal(f.state,'ABSENT');
  const a=await acl(c,[join(c.outputDirectory,c.publicationSlot.pendingName)],'pre-parent-empty-slot-ACL');
  publish(c,'observer-armed.json',{schema:'forge.h444-er1-synthetic-handoff-case-armed.v1',runId,profile:'synthetic-handoff-v1',operationId:c.operationId,observerPid:process.pid,observerBirthAt:own.birthAt,
   packetSha256:p.sha256,observedAt:now(),slotMetadata:s,slotAcl:a,sourcePinsVerified:true,syntheticOnly:true});
 }
 publishGlobal('observer-fully-armed',{schema:'forge.h444-er1-synthetic-handoff-observer-fully-armed.v1',runId,observerPid:process.pid,observedAt:now(),caseCount:4,syntheticOnly:true});
 process.stdout.write(JSON.stringify({status:'SYNTHETIC_HANDOFF_OBSERVER_FULLY_ARMED',runId,pid:process.pid})+'\n');
 for(const c of plan.cases){
  let status='HOLD',facts={},issues=[];
  try{
   const packet=metadata(c.operationId,'operator-packet.json'),gate=metadata(c.operationId,'prechecked-review.json');ctx.libs.handoff.validateInspectionPrecheckedReview(gate.value,packet.value);
   const wr=await waitMetadata(c,'parent-waiting.json'),w=wr.value;assert.equal(w.profile,'synthetic-handoff-v1');assert.equal(w.operationId,c.operationId);assert.equal(w.packetSha256,packet.sha256);
   const expectedWait=ctx.libs.handoff.createInspectionWaitingReceipt(packet.value,{packetSha256:packet.sha256,rootPid:w.rootPid,now:w.parentWaitingAt});assert.deepEqual(w,expectedWait);
   knownPids.add(w.rootPid);const live=await snapshot(c,[w.rootPid,process.pid]),root=live.rows.find(x=>x.pid===w.rootPid),observer=live.rows.find(x=>x.pid===process.pid);
   assert.ok(root&&observer&&resolve(root.imagePath)===NODE&&resolve(observer.imagePath)===NODE);assert.equal(observer.birthAt,own.birthAt);
   assert.ok(tool.handoffPrecise(root.birthAt)>=tool.handoffPrecise(c.window.notBefore)&&tool.handoffPrecise(root.birthAt)<=tool.handoffPrecise(w.parentWaitingAt));
   const pending=fixtureStat(c.operationId,c.publicationSlot.pendingName),final=fixtureStat(c.operationId,c.publicationSlot.finalName);
   assert.equal(pending.state,'PRESENT');assert.equal(pending.bytes,'0');assert.equal(pending.links,'1');assert.equal(pending.isFile,true);assert.equal(pending.isSymbolicLink,false);
   assert.equal(pending.deviceId,c.publicationSlot.deviceId);assert.equal(pending.inodeId,c.publicationSlot.inodeId);assert.equal(final.state,'ABSENT');
   const slotAcl=await acl(c,[join(c.outputDirectory,c.publicationSlot.pendingName)],'actual-WAIT-empty-slot-ACL');
   publish(c,'observer-ready.json',{schema:'forge.h444-er1-inspection-handoff-observer-ready.v1',profile:'synthetic-handoff-v1',operationId:c.operationId,observerPid:process.pid,observerBirthAt:own.birthAt,
    rootPid:w.rootPid,waitingReceiptSha256:wr.sha256,packetSha256:packet.sha256,slotRecordSha256:c.slotRecordSha256,observedAt:now(),slotEmptyVerified:true,slotFinalAbsent:true,slotAclVerified:slotAcl.verified,sourcePinsVerified:true,authenticInputRead:false,certified:false});
   const outcome=await waitMetadata(c,'driver-case-outcome.json'),closed=metadata(c.operationId,'driver-parent-closed.json');assert.notEqual(outcome.value.status,'HOLD','driver_failed_closed');assert.equal(closed.value.actualClose,true);assert.equal(closed.value.pid,w.rootPid);
   facts={packetSha256:packet.sha256,waitingReceiptSha256:wr.sha256,parentWaitingAt:w.parentWaitingAt,waitDeadline:w.waitDeadline,rootPid:w.rootPid,rootBirthAt:root.birthAt,
    driverOutcomeSha256:outcome.sha256,actualParentClose:closed.value};
   const publisherReady=metadata(c.operationId,'publisher-ready.json');facts.publisherReadySha256=publisherReady.sha256;
   assert.ok(Number.isSafeInteger(publisherReady.value.publisherPid)&&publisherReady.value.publisherPid>0);knownPids.add(publisherReady.value.publisherPid);
   const finalPending=fixtureStat(c.operationId,c.publicationSlot.pendingName),finalOutput=fixtureStat(c.operationId,c.publicationSlot.finalName);
   let jobValidated=false,proofValidated=false,fixtureCleanup=null;const ids=[w.rootPid,publisherReady.value.publisherPid];
   if(['timely-large','timely-after-write'].includes(c.name)){
    const accepted=metadata(c.operationId,'parent-review-accepted.json'),review=metadata(c.operationId,'independent-review.json'),pub=metadata(c.operationId,'independent-review-publication.json');
    ctx.libs.handoff.validateInspectionLiveReview(review.value,pub.value,w,{packet:packet.value,gate:gate.value,waitingReceiptSha256:wr.sha256,reviewSha256:review.sha256,now:accepted.value.parentAcceptedAt});
    const {acceptanceElapsedMs:elapsed,timeToSpareMs:spare}=validateSyntheticHandoffTiming(c.name,w,{parentAcceptedAt:accepted.value.parentAcceptedAt});
    const launch=metadata(c.operationId,'launch-binding.json'),observation=metadata(c.operationId,'supervisor-observation.json'),proof=metadata(c.operationId,'synthetic-inspector-proof-'+c.operationId+'.json');
    const o=observation.value;assert.ok(o.actualSupervisorClose&&o.exitCode===0&&!o.killRequested&&o.stderrBytes===0&&o.strictPublicReceiptParsed);
    const receipt=ctx.libs.compiler.sanitizeConfidentialSupervisorReceipt(o.receipt);ctx.libs.prior.validateSyntheticInspectorCase(receipt,launch.value.binding,c.syntheticMode,proof.value);jobValidated=true;proofValidated=true;
    assert.equal(launch.value.operatorPacketSha256,packet.sha256);assert.equal(launch.value.liveReviewSha256,review.sha256);assert.equal(launch.value.reviewPublicationSha256,pub.sha256);
    ids.push(o.supervisorPid,receipt.workerPid);knownPids.add(o.supervisorPid);knownPids.add(receipt.workerPid);
    Object.assign(facts,{acceptedReceiptSha256:accepted.sha256,reviewPublishedAt:pub.value.linkCompletedAt,parentAcceptedAt:accepted.value.parentAcceptedAt,acceptanceElapsedMs:elapsed,timeToSpareMs:spare,
     supervisorObservationSha256:observation.sha256,launchBindingSha256:launch.sha256,syntheticProofSha256:proof.sha256,jobReceipt:receipt});
    const disposition=metadata(c.operationId,'operator-disposition.json');assert.equal(disposition.value.observationSha256,observation.sha256);
    if(c.name==='timely-large'){assert.equal(disposition.value.cleanupStatus,'ACKNOWLEDGED_FINAL_RETAINED');facts.outputAcl=await acl(c,[join(c.outputDirectory,c.publicationSlot.finalName)],'retained-synthetic-final-ACL');}
    else {const cleanup=metadata(c.operationId,'abandoned-slot-cleanup.json');assert.equal(cleanup.value.status,'KNOWN_PATHS_ABSENT');assert.equal(cleanup.value.observationSha256,observation.sha256);facts.actualJobCleanupSha256=cleanup.sha256;facts.actualRemovedNames=cleanup.value.removedNames;}
   }else{
    for(const name of ['parent-review-accepted.json','launch-binding.json','supervisor-observation.json','synthetic-attempt-'+c.operationId+'.json'])assert.equal(metadata(c.operationId,name,true),null,'negative_no_acceptance_or_Job');
    const rejection=metadata(c.operationId,'parent-review-rejected.json'),fixture=metadata(c.operationId,'publisher-synthetic-fixture.json');assert.equal(rejection.value.childStarted,false);assert.equal(fixture.value.validLiveAuthority,false);
    assert.equal(fixture.value.parentPolicy,'normal');assert.equal(packet.value.publicationPolicy,'normal');assert.equal(fixture.value.operationId,c.operationId);
    if(c.name==='invalid-review'){assert.equal(rejection.value.reason,'LIVE_HANDOFF_REJECTED');assert.equal(fixture.value.intendedBadField,'packetSha256');}
    else {assert.equal(rejection.value.reason,'HANDOFF_DEADLINE_REACHED');Object.assign(facts,validateSyntheticHandoffTiming(c.name,w,{actualPublicationCompletedAt:fixture.value.actualPublicationCompletedAt}));}
    fixtureCleanup=metadata(c.operationId,'synthetic-empty-fixture-cleanup.json').value;
    Object.assign(facts,{parentRejectionSha256:rejection.sha256,negativeFixtureSha256:fixture.sha256,parentRejectedAt:rejection.value.parentRejectedAt,fixturePublicationCompletedAt:fixture.value.actualPublicationCompletedAt,fixtureCleanup});
   }
   const disposition=validateSyntheticHandoffDisposition({caseName:c.name,slot:c.publicationSlot,pending:finalPending,final:finalOutput,jobValidated,parentClosed:true,proofValidated,fixtureCleanup});
   facts.disposition=disposition;facts.pending=finalPending;facts.final=finalOutput;facts.knownPidAbsence=await awaitAbsent(c,ids);
   const names=fs.readdirSync(c.outputDirectory).filter(n=>FILES.has(n)||AUX.test(n)||n==='synthetic-inspector-proof-'+c.operationId+'.json'||n==='synthetic-attempt-'+c.operationId+'.json');assert.ok(names.length>0&&names.length<=80);
   facts.metadataInventory=names.map(n=>{const r=metadata(c.operationId,n);return {name:n,sha256:r.sha256,bytes:r.bytes};});facts.metadataAcl=await acl(c,names.map(n=>metadataPath(c.operationId,n)),'case-metadata-ACL');status='SYNTHETIC_CASE_OBSERVED';
  }catch{issues.push('SYNTHETIC_HANDOFF_BOUNDARY_OR_CLOSURE_UNVERIFIED');}
  const recorded=publish(c,'independent-handoff-case-review.json',{schema:'forge.h444-er1-synthetic-handoff-case-review.v1',status,runId,caseName:c.name,operationId:c.operationId,reviewer:'/root/native_checkpoint_runner',observedAt:now(),window:c.window,facts,issues,syntheticOnly:true,acceptedSourceOpened:false,certified:false});
  const postAcl=await acl(c,[metadataPath(c.operationId,'independent-handoff-case-review.json')],'case-review-postpublication-ACL');
  const post=publish(c,'independent-handoff-case-post-acl.json',{schema:'forge.h444-er1-synthetic-handoff-case-post-acl.v1',runId,operationId:c.operationId,observedAt:now(),reviewSha256:recorded.sha256,actualAcl:postAcl,certified:false});
  caseReviews.push({caseName:c.name,operationId:c.operationId,status,reviewSha256:recorded.sha256,postAclSha256:post.sha256});
  process.stdout.write(JSON.stringify({status,runId,caseName:c.name,reviewSha256:recorded.sha256})+'\n');if(status!=='SYNTHETIC_CASE_OBSERVED')throw Error('case_held');
 }
 const proofFile=join(BASE,'offline-handoff-native-proof-'+runId+'.json');let proof;
 while(!proof){tool.validateHandoffWindow(first.window);try{proof=JSON.parse(bytes(proofFile,1048576));guard(first);}catch(e){if(e.code!=='ENOENT')throw e;await delay(50);}}
 assert.equal(proof.runId,runId);assert.equal(proof.status,'SYNTHETIC_HANDOFF_CASES_OBSERVED');knownPids.add(proof.outerNodePid);
 const ids=[...knownPids].filter(x=>x!==process.pid);const absence=await awaitAbsent(first,ids);
 const aggregate=publishGlobal('independent-review',{schema:'forge.h444-er1-synthetic-handoff-independent-review.v1',status:'SYNTHETIC_HANDOFF_CASES_INDEPENDENTLY_OBSERVED',runId,observedAt:now(),caseReviews,
  knownPidAbsence:absence,helperAudits:audit,originalMinimumExpiry:first.window.expiresAt,acceptedSourceOpened:false,inventoryContentRead:false,certified:false});
 const aggregateFile=join(BASE,'offline-handoff-independent-review-'+runId+'.json');
 const finalAclChild=await ps(first,['-NoLogo','-NoProfile','-NonInteractive','-File',resolve(ROOT,'scripts/lib/h444-er1-confidential-host-observation.ps1')],Buffer.from(JSON.stringify({action:'verifyFiles',paths:[aggregateFile]})),'aggregate-postpublication-ACL');
 let finalAcl;try{finalAcl=ctx.libs.protocol.sanitizeInspectionMetadataHelperResult('verifyFiles',finalAclChild.output);assert.equal(finalAcl.verified,true);assert.equal(finalAcl.fileCount,1);assert.equal(finalAcl.accountContextSha256,first.packetTemplate.context.accountContextSha256);}finally{finalAclChild.output.fill(0);}
 const post=publishGlobal('independent-post-acl',{schema:'forge.h444-er1-synthetic-handoff-independent-post-acl.v1',runId,observedAt:now(),aggregateSha256:aggregate.sha256,actualAcl:finalAcl,
  helperActualClose:tool.publicHandoffChild(finalAclChild),originalMinimumExpiry:first.window.expiresAt,certified:false});
 process.stdout.write(JSON.stringify({status:'SYNTHETIC_HANDOFF_OBSERVER_COMPLETE',runId,sha256:aggregate.sha256,postAclSha256:post.sha256,finishedAt:now()})+'\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))mainSyntheticHandoffObserver().catch(()=>{process.stdout.write(JSON.stringify({status:'HOLD',scope:'SYNTHETIC_METADATA_OBSERVER_ONLY',observedAt:now(),noAutomaticRetry:true})+'\n');process.exitCode=1;});
