// Pure/mock workflow and fixed public PS parser probes. No accepted inputs,
// live04 resources, Jobs, DPAPI, inventory reads or canonical dispatch are run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname,relative} from 'node:path';
import {PUBLISHER_PROGRAM_PATHS as ADAPTER_PROGRAM_PATHS} from './run-h444-er1-review-publisher.mjs';
import {runInspectionReviewPublisher,validatePublisherConfig,validatePublisherProgramBytes,validatePublisherParentPrograms,PUBLISHER_PROGRAM_PATHS,PUBLISHER_FILES} from './lib/h444-er1-review-publisher.mjs';
import {HANDOFF_FILES,inspectionPacketCoreSha256,createInspectionWaitingReceipt,validateInspectionLiveReview} from './lib/h444-er1-inspection-handoff.mjs';
import {parsePublisherArguments,PUBLISHER_PROGRAM_PATHS as BOOTSTRAP_PATHS} from './run-h444-er1-review-publisher.mjs';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex'),h=n=>String(n).repeat(64),json=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function fixture(scenario='normal',profile='synthetic-handoff-v1'){
 const start=Date.parse('2026-12-15T10:00:00.000Z'),operationId='11111111-2222-4333-8444-555555555555',programBytes=new Map(PUBLISHER_PROGRAM_PATHS.map(path=>[path,Buffer.from('SYNTHETIC PUBLIC SOURCE '+path)]));
 const programs=[...programBytes].map(([path,b])=>({path,sha256:sha(b)})),closure=sha(canonical(programs));
 const packet={profile,publicationPolicy:'normal',operationId,window:{notBefore:new Date(start).toISOString(),dispatchBefore:new Date(start+1500000).toISOString(),expiresAt:new Date(start+1800000).toISOString()},
  precheckedReviewSha256:null,operatorProgramSha256:h(1),programClosureSha256:h(2),moduleGraphProofSha256:h(3),ownerApprovalSha256:h(4),slotRecordSha256:h(5),
  outputDirectory:profile==='synthetic-handoff-v1'?resolve('D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/offline-inspector-'+operationId):resolve('D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/accepted-inspection-04'),
  handoffObserver:{pid:200,birthAt:new Date(start+100).toISOString()},handoffPublisher:{programs,programClosureSha256:closure},context:{accountContextSha256:h(6),hostContextSha256:h(7)},
  request:{operator:'root-native-operator',reviewer:'independent-native-reviewer',publicationSlot:{schema:'forge.h444-er1-inventory-slot.v1',operationId,outputDirectorySha256:h(8),pendingName:'partial-'+operationId+'.h444enc',finalName:'h444-er1-inspection-'+operationId+'.h444enc',deviceId:'123',inodeId:'9007199254740993'}}};
 const gate={schema:'forge.h444-er1-inspection-prechecked-review.v1',reviewKind:'STATIC_PRECHECK',reviewer:packet.request.reviewer,reviewAgent:'/root/final_stage_review',reviewedAt:new Date(start+500).toISOString(),
  packetCoreSha256:inspectionPacketCoreSha256(packet),operatorProgramSha256:packet.operatorProgramSha256,programClosureSha256:packet.programClosureSha256,moduleGraphProofSha256:packet.moduleGraphProofSha256,
  ownerApprovalSha256:packet.ownerApprovalSha256,slotRecordSha256:packet.slotRecordSha256,profile,operationId,outputDirectorySha256:sha(packet.outputDirectory),publicationPolicy:'normal',
  publisherScenario:scenario,publisherProgramClosureSha256:closure,maximumAttempts:1,automaticRetries:0,verdict:'APPROVED_PRECHECKED_HANDOFF',authenticInputRead:false,certified:false};
 packet.precheckedReviewSha256=sha(json(gate));const config={schema:'forge.h444-er1-inspection-review-publisher-config.v1',profile,operationId,outputDirectory:packet.outputDirectory,
  packetSha256:sha(json(packet)),precheckedReviewSha256:packet.precheckedReviewSha256,publisherPrograms:programs,publisherScenario:scenario};
 return{start,packet,gate,config,programBytes};
}
function workflow(options={}){
 const f=fixture(options.scenario??'normal'),files=new Map(),writes=[],calls={static:0,capability:0,fresh:0,slot:0};let clock=f.start+1000,waiting=null,waitingSha=null;
 const now=()=>new Date(clock),tick=n=>{clock+=n;},slot=()=>({pending:{state:'PRESENT',regular:true,symbolicLink:false,deviceId:'123',inodeId:'9007199254740993',bytes:'0',links:'1'},final:{state:'ABSENT'}});
 function observation(action){const value={schema:'forge.h444-er1-review-publisher-observation.v1',action,publisherPid:300,publisherBirthAt:new Date(f.start+200).toISOString(),publisherObservedAt:now().toISOString(),
  realHostCimAvailable:true,slotAclVerified:true,context:f.packet.context,directoryAclSha256:h(9),slotAclSha256:h(1),acceptedCiphertextAccessed:false,inventoryContentRead:false,dpapiPerformed:false};
  return action==='fresh'?{...value,rootPid:100,rootBirthAt:new Date(f.start+900).toISOString(),rootObservedAt:now().toISOString(),rootAlive:true,canonicalCliVerified:true,
   observerPid:200,observerBirthAt:f.packet.handoffObserver.birthAt,observerObservedAt:now().toISOString(),observerAlive:true}:value;}
 const io={verifyStatic:async()=>{calls.static++;if(options.staticFailureAt===calls.static)throw Error('SYNTHETIC_SOURCE_DRIFT');},read:async name=>files.get(name)??null,
  checkSlot:async()=>{calls.slot++;const value=slot();if(options.slotFailureAt===calls.slot)value.pending.inodeId='9007199254740992';return value;},
  observeCapability:async()=>{calls.capability++;if(options.capabilityFailure)throw Error('CIM_ACCESS_UNAVAILABLE');return observation('capability');},
  observeFresh:async()=>{calls.fresh++;const value=observation('fresh');if(options.freshMutate)options.freshMutate(value);if(options.staleFresh)tick(30000);return value;},
  publish:async(name,value,{beforePublish=()=>{}}={})=>{
   if(options.delayAt===name)tick(options.delayMs);beforePublish();assert.equal(files.has(name),false,'create_only');const bytes=json(value);files.set(name,bytes);writes.push(name);
   if(name===HANDOFF_FILES.publisherReady){tick(1);waiting=createInspectionWaitingReceipt(f.packet,{packetSha256:f.config.packetSha256,rootPid:100,now:now()});const b=json(waiting);files.set(HANDOFF_FILES.waiting,b);waitingSha=sha(b);
    files.set(HANDOFF_FILES.observerReady,json({schema:'forge.h444-er1-inspection-handoff-observer-ready.v1',profile:f.packet.profile,operationId:f.packet.operationId,observerPid:200,observerBirthAt:f.packet.handoffObserver.birthAt,rootPid:100,
     waitingReceiptSha256:waitingSha,packetSha256:f.config.packetSha256,slotRecordSha256:f.packet.slotRecordSha256,observedAt:now().toISOString(),slotEmptyVerified:true,slotFinalAbsent:true,slotAclVerified:true,sourcePinsVerified:true,authenticInputRead:false,certified:false}));}
   if(name===HANDOFF_FILES.publication){tick(1);try{validateInspectionLiveReview(JSON.parse(files.get(HANDOFF_FILES.review)),value,waiting,{packet:f.packet,gate:f.gate,waitingReceiptSha256:waitingSha,reviewSha256:sha(files.get(HANDOFF_FILES.review)),now:now()});
     if(!files.has(HANDOFF_FILES.rejected))files.set(HANDOFF_FILES.accepted,json({schema:'forge.h444-er1-inspection-parent-accepted.v1',operationId:f.packet.operationId,reviewSha256:sha(files.get(HANDOFF_FILES.review)),waitingReceiptSha256:waitingSha,packetSha256:f.config.packetSha256,parentAcceptedAt:now().toISOString()}));}
    catch{if(!files.has(HANDOFF_FILES.rejected))files.set(HANDOFF_FILES.rejected,json({schema:'forge.h444-er1-inspection-parent-rejected.v1',operationId:f.packet.operationId,waitingReceiptSha256:waitingSha,packetSha256:f.config.packetSha256,parentRejectedAt:now().toISOString(),reason:'LIVE_HANDOFF_REJECTED'}));}}
   if(options.throwAfterPublication===name)throw Error('SYNTHETIC_POST_LINK_FAILURE');return{sha256:sha(bytes),bytes:bytes.length};
  }};
 const sleep=async ms=>{tick(ms);if(waiting&&clock>=Date.parse(waiting.waitDeadline)&&!files.has(HANDOFF_FILES.accepted)&&!files.has(HANDOFF_FILES.rejected))files.set(HANDOFF_FILES.rejected,json({schema:'forge.h444-er1-inspection-parent-rejected.v1',operationId:f.packet.operationId,waitingReceiptSha256:waitingSha,packetSha256:f.config.packetSha256,parentRejectedAt:now().toISOString(),reason:'HANDOFF_DEADLINE_REACHED'}));};
 return{...f,files,writes,calls,io,now,sleep,tick,run:()=>runInspectionReviewPublisher({...f,configSha256:sha(json(f.config)),publisherPid:300,io,now,sleep})};
}
test('exact six required publisher paths include transitive modules before any local CLI import',()=>{
 assert.deepEqual(BOOTSTRAP_PATHS,PUBLISHER_PROGRAM_PATHS);const source=readFileSync('scripts/run-h444-er1-review-publisher.mjs','utf8');assert.ok(!/^import .*from ['"]\.\//m.test(source));
 assert.ok(source.indexOf('for(const row of config.publisherPrograms)')<source.indexOf('await Promise.all(['));
});
test('a subset cannot self-authorize by resealing config/packet/gate closure',()=>{
 const f=fixture();f.packet.handoffPublisher.programs=f.packet.handoffPublisher.programs.slice(1);f.config.publisherPrograms=f.packet.handoffPublisher.programs;
 f.packet.handoffPublisher.programClosureSha256=sha(canonical(f.config.publisherPrograms));f.gate.publisherProgramClosureSha256=f.packet.handoffPublisher.programClosureSha256;
 f.gate.packetCoreSha256=inspectionPacketCoreSha256(f.packet);f.packet.precheckedReviewSha256=sha(json(f.gate));f.config.precheckedReviewSha256=f.packet.precheckedReviewSha256;
 assert.throws(()=>validatePublisherConfig(f.config,f.packet,f.gate,{now:new Date(f.start+1000)}),/required_source_closure/);
});
test('actual bytes, missing rows, changed declared hashes and extra source bytes fail before arming',()=>{
 const f=fixture();assert.equal(validatePublisherProgramBytes(f.config.publisherPrograms,f.programBytes),true);
 const changed=new Map(f.programBytes);changed.set(PUBLISHER_PROGRAM_PATHS[0],Buffer.from('changed'));assert.throws(()=>validatePublisherProgramBytes(f.config.publisherPrograms,changed),/source_bytes_changed/);
 const missing=new Map(f.programBytes);missing.delete(PUBLISHER_PROGRAM_PATHS[0]);assert.throws(()=>validatePublisherProgramBytes(f.config.publisherPrograms,missing));
 const extra=new Map(f.programBytes);extra.set('scripts/lib/unreviewed.mjs',Buffer.from('extra'));assert.throws(()=>validatePublisherProgramBytes(f.config.publisherPrograms,extra));
 const rows=structuredClone(f.config.publisherPrograms);rows[0].sha256=h(9);assert.throws(()=>validatePublisherProgramBytes(rows,f.programBytes));
});
test('Root operator cannot self-issue the independent gate',()=>{const f=fixture();f.gate.reviewAgent='/root';assert.throws(()=>validatePublisherConfig(f.config,f.packet,f.gate,{now:new Date(f.start+1000)}),/independent/);});
test('actual governed synthetic worker and parent source declarations fit the publisher inventory without opening fixture authority in live04',()=>{
 const compiler=readFileSync('scripts/lib/h444-er1-confidential-supervisor.mjs','utf8'),match=/const REVIEWED_RESOURCES=new Set\(\[([\s\S]*?)\]\);/.exec(compiler);assert.ok(match);
 const resourcePaths=[...match[1].matchAll(/'([^']+)'/g)].map(m=>m[1]).filter(p=>p!=='TYPESCRIPT_TOOL');resourcePaths.push('node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js');
 const visited=new Set(),pending=['scripts/lib/h444-er1-confidential-inspection-worker.mjs','scripts/lib/h444-er1-confidential-synthetic-worker.mjs','scripts/lib/h444-er1-inventory-slot.mjs','scripts/lib/h444-er1-confidential-worker.mjs','scripts/lib/h444-er1-confidential-supervisor.mjs','scripts/lib/h444-er1-inspection-handoff.mjs','scripts/lib/h444-er1-native-evidence-publication.mjs','scripts/lib/h444-er1-host-headroom.mjs'];
 while(pending.length){const path=pending.pop();if(visited.has(path))continue;visited.add(path);const source=readFileSync(path,'utf8');for(const m of source.matchAll(/^import[^\n]*from\s*['"](\.[^'"]+)['"]/gm)){const url=new URL(m[1],new URL(path,'file:///D:/nursery/nursery/'));pending.push(decodeURIComponent(url.pathname).slice('/D:/nursery/nursery/'.length));}}
 const paths=[...new Set([...visited,...resourcePaths,'scripts/lib/h444-er1-confidential-supervisor.ps1','scripts/lib/h444-er1-confidential-source-parser.ps1','scripts/lib/h444-er1-confidential-host-observation.ps1','scripts/lib/storage-h444-windows.ps1','scripts/run-h444-er1-inspection-dispatch.mjs'])];
 const rows=paths.map(path=>({path,sha256:sha(readFileSync(path))}));assert.ok(rows.length>=45);assert.equal(validatePublisherParentPrograms(rows,'synthetic-handoff-v1'),true);
 for(const path of ['scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs']){assert.ok(paths.includes(path));assert.throws(()=>validatePublisherParentPrograms([{path,sha256:h(1)}],'accepted-inspection04-v1'));}
 for(const path of ['scripts/fixtures/arbitrary.mjs','scripts/fixtures/h444-er1-expanded-dependency.mjs/other','../evidence.h444enc','node_modules/.pnpm/typescript@5.9.3/unreviewed.mjs'])assert.throws(()=>validatePublisherParentPrograms([{path,sha256:h(1)}],'synthetic-handoff-v1'));
});
test('live profile forbids synthetic fault policy and UNISSUED operation',()=>{
 const f=fixture('synthetic-invalid-review','accepted-inspection04-v1');assert.throws(()=>validatePublisherConfig(f.config,f.packet,f.gate,{now:new Date(f.start+1000)}),/forbidden_in_live/);
 const a=fixture();a.config.operationId='UNISSUED';assert.throws(()=>validatePublisherConfig(a.config,a.packet,a.gate,{now:new Date(a.start+1000)}));
});
test('config cannot substitute scenario, packet, gate or hidden timing overrides',()=>{for(const mutate of [c=>c.publisherScenario='synthetic-invalid-review',c=>c.precheckedReviewSha256=h(0),c=>c.profile='accepted-inspection04-v1',c=>c.waitTimeoutMs=600000]){const f=fixture();mutate(f.config);assert.throws(()=>validatePublisherConfig(f.config,f.packet,f.gate,{now:new Date(f.start+1000)}));}});
test('accessor config is refused before getter invocation',()=>{const f=fixture();let read=0;Object.defineProperty(f.config,'operationId',{enumerable:true,get(){read++;return f.packet.operationId;}});assert.throws(()=>validatePublisherConfig(f.config,f.packet,f.gate,{now:new Date(f.start+1000)}));assert.equal(read,0);});
test('CLI rejects old03, private acquisition paths, unknown flags and fake config names without filesystem access',()=>{
 for(const path of ['accepted-inspection-03/publisher-config.json','../h444-acquisition/evidence.h444enc','accepted-inspection-04/other.json'])assert.throws(()=>parsePublisherArguments(['--config','D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/'+path,'--config-sha256',h(1)]));
 assert.throws(()=>parsePublisherArguments(['--execute','x','--config-sha256',h(1)]));
});
test('timely path prearms before WAIT, publishes both actual records then captures parent acceptance',async()=>{
 const f=workflow(),r=await f.run();assert.equal(r.status,'PARENT_ACCEPTED');assert.equal(f.writes[0],HANDOFF_FILES.publisherReady);assert.ok(f.writes.indexOf(HANDOFF_FILES.review)<f.writes.indexOf(HANDOFF_FILES.publication));
 assert.ok(Date.parse(r.parentAcceptedAt)>=Date.parse(r.publication.linkCompletedAt));assert.equal(r.publication.reviewPublishedAt,r.publication.linkCompletedAt);assert.equal(f.calls.capability,1);assert.equal(f.calls.fresh,1);assert.equal(r.certified,false);
 assert.ok(!f.writes.includes(HANDOFF_FILES.prechecked)&&!f.writes.includes(HANDOFF_FILES.coreReview)&&!f.writes.includes(HANDOFF_FILES.accepted));
});
test('helper failure, source drift and changed BigInt slot all fail without any review publication',async()=>{
 for(const opts of [{capabilityFailure:true},{staticFailureAt:2},{slotFailureAt:2}]){const f=workflow(opts),r=await f.run();assert.equal(r.status,'HOLD');assert.equal(f.files.has(HANDOFF_FILES.review),false);assert.equal(f.files.has(HANDOFF_FILES.publication),false);}
});
for(const[title,mutate]of [['root missing',v=>v.rootAlive=false],['wrong observer birth',v=>v.observerBirthAt='2026-12-15T10:00:00.101Z'],['wrong context',v=>v.context={...v.context,hostContextSha256:h(0)}],['raw helper field',v=>v.raw='forbidden']])test('fresh '+title+' cannot produce approval',async()=>{const f=workflow({freshMutate:mutate}),r=await f.run();assert.equal(r.status,'HOLD');assert.equal(f.files.has(HANDOFF_FILES.review),false);assert.equal(f.calls.fresh,1);});
test('stale real-host observations are rejected before writing review',async()=>{const f=workflow({staleFresh:true});assert.equal((await f.run()).status,'HOLD');assert.equal(f.files.has(HANDOFF_FILES.review),false);});
test('normal review actual visibility guard refuses a delayed write after five minutes',async()=>{const f=workflow({delayAt:HANDOFF_FILES.review,delayMs:300001}),r=await f.run();assert.equal(r.status,'HOLD');assert.equal(f.files.has(HANDOFF_FILES.review),false);assert.equal(r.actualApprovalPublished,false);});
test('late companion cannot turn an already-written review into accepted authority',async()=>{const f=workflow({delayAt:HANDOFF_FILES.publication,delayMs:30001}),r=await f.run();assert.equal(r.status,'HOLD');assert.equal(f.files.has(HANDOFF_FILES.review),true);assert.equal(f.files.has(HANDOFF_FILES.publication),false);assert.equal(r.actualApprovalPublished,true);assert.equal(r.actualPublicationReceiptPublished,false);assert.equal(f.files.has(HANDOFF_FILES.accepted),false);});
test('post-link failure observes exact visible metadata without retry or false unpublished claim',async()=>{for(const name of [HANDOFF_FILES.review,HANDOFF_FILES.publication]){const f=workflow({throwAfterPublication:name}),r=await f.run();assert.equal(r.status,'HOLD');assert.equal(r.actualApprovalPublished,true);assert.equal(r.actualPublicationReceiptPublished,name===HANDOFF_FILES.publication);assert.equal(f.writes.filter(n=>n===name).length,1);}});
test('post-link failure after original retention reports publication UNKNOWN without path reads',async()=>{const f=workflow({throwAfterPublication:HANDOFF_FILES.review}),publish=f.io.publish;let invalidReads=0;f.io.publish=async(name,...args)=>{try{return await publish(name,...args);}catch(e){if(name===HANDOFF_FILES.review)f.tick(1800000);throw e;}};const read=f.io.read;f.io.read=async name=>{if(f.now().getTime()>=f.start+1800000)invalidReads++;return read(name);};const r=await f.run();assert.equal(r.status,'HOLD');assert.equal(r.actualApprovalPublished,null);assert.equal(invalidReads,0);});
test('invalid synthetic fixture changes only live packet SHA under normal parent policy',async()=>{
 const f=workflow({scenario:'synthetic-invalid-review'}),r=await f.run();assert.equal(r.status,'SYNTHETIC_REJECTION_OBSERVED');assert.equal(f.packet.publicationPolicy,'normal');const live=JSON.parse(f.files.get(HANDOFF_FILES.review));assert.notEqual(live.packetSha256,f.config.packetSha256);assert.equal(live.rootAlive,true);assert.equal(live.slotAclVerified,true);assert.equal(f.files.has(HANDOFF_FILES.accepted),false);assert.equal(JSON.parse(f.files.get(PUBLISHER_FILES.fixture)).intendedBadField,'packetSha256');
});
test('mock late fixture waits301 seconds with unchanged parent deadline; this is not native timing proof',async()=>{
 const f=workflow({scenario:'synthetic-late-review'}),r=await f.run();assert.equal(r.status,'SYNTHETIC_REJECTION_OBSERVED');const x=JSON.parse(f.files.get(PUBLISHER_FILES.fixture));assert.ok(Date.parse(x.actualPublicationCompletedAt)-Date.parse(x.actualWaitingAt)>=301000);assert.equal(Date.parse(x.actualWaitDeadline)-Date.parse(x.actualWaitingAt),300000);assert.equal(f.files.has(HANDOFF_FILES.accepted),false);assert.equal(x.validLiveAuthority,false);
});
test('source contains no accepted-source reader, DPAPI, canonical dispatch, directory creation or deletion',()=>{
 const source=readFileSync('scripts/run-h444-er1-review-publisher.mjs','utf8');assert.doesNotMatch(source,/decrypt(?:Metadata|Export)|dpapi|fs\.(?:mkdir|unlink|rm)\s*\(|spawn\([^P]/i);assert.ok(source.includes('publisher_cannot_issue_gate_owner_or_parent_records'));
});
test('fixed PS helper parses and compiles argv policy without executing CIM, filesystem or helper main',{
 skip:process.platform!=='win32'?'Public PS5.1 parser probe requires Windows':false,
},()=>{
 const source=readFileSync('scripts/lib/h444-er1-review-publisher-observation.ps1','utf8').replaceAll('\r\n','\n');const csharp=/Add-Type -TypeDefinition @'\n([\s\S]*?)\n'@/.exec(source);assert.ok(csharp);
 const start=source.indexOf(' $argv=[IntPtr]::Zero;$argc=0'),end=source.indexOf('\n }\n $sid=',start);assert.ok(start>0&&end>start);const policy=source.slice(start,end);assert.doesNotMatch(policy,/Get-CimInstance|Get-Item|Get-Acl|ReadAll|WriteAll/);
 const cases=[];for(const profile of ['accepted-inspection04-v1','synthetic-handoff-v1']){const directory=profile==='accepted-inspection04-v1'?'accepted-inspection-04':'offline-inspector-11111111-2222-4333-8444-555555555555';const packet='D:\\nursery\\nursery\\.git\\forge-private-evidence\\h444-er1-native-proof-2205f33d-20261213\\'+directory+'\\operator-packet.json';
  const args=['C:\\Users\\Iam11\\AppData\\Local\\Volta\\tools\\image\\node\\20.20.0\\node.exe','D:\\nursery\\nursery\\scripts\\run-h444-er1-inspection-dispatch.mjs','--dispatch','--profile',profile,'--packet',packet,'--packet-sha256',h(1),'--owner-approval-sha256',h(2)];if(profile==='synthetic-handoff-v1')args.push('--operation-id','11111111-2222-4333-8444-555555555555');
  const add=(argv,accept)=>cases.push({line:argv.map(v=>'"'+v+'"').join(' '),accept,r:{profile,packetPath:packet,packetSha256:h(1),ownerApprovalSha256:h(2),operationId:'11111111-2222-4333-8444-555555555555'}});add(args,true);add([...args,'--dispatch'],false);add(args.map(v=>v===h(1)?h(9):v),false);add([...args,'--unknown','x'],false);add([args[0],'--import','bad.mjs',...args.slice(1)],false);if(profile==='synthetic-handoff-v1')add(args.slice(0,-2),false);else add([...args,'--operation-id','11111111-2222-4333-8444-555555555555'],false);
 }
 const encodedCases=Buffer.from(JSON.stringify(cases)).toString('base64');const program=`Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$tokens=$null;$parseErrors=$null;[void][Management.Automation.Language.Parser]::ParseFile('D:/nursery/nursery/scripts/lib/h444-er1-review-publisher-observation.ps1',[ref]$tokens,[ref]$parseErrors);if(@($parseErrors).Count -ne 0){throw 'PUBLIC_HELPER_PARSE_REJECTED'}
function Require($v){if(-not $v){throw 'REJECTED'}}
Add-Type -TypeDefinition @'
${csharp[1]}
'@
$node='C:\\Users\\Iam11\\AppData\\Local\\Volta\\tools\\image\\node\\20.20.0\\node.exe';$launcher='D:\\nursery\\nursery\\scripts\\run-h444-er1-inspection-dispatch.mjs'
$cases=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encodedCases}'))|ConvertFrom-Json
$pass=0;foreach($case in $cases){$r=$case.r;$root=@([pscustomobject]@{CommandLine=$case.line});$actual=$false;try{
${policy}
$actual=$true}catch{};if($actual -ne $case.accept){throw 'CASE_MISMATCH'};$pass++}
[Console]::Out.WriteLine($pass)
`;
 requireH444HostHeadroom();assert.ok(Buffer.byteLength(program)<=65536);const result=spawnSync('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command','$fixedPublicProbe=[Console]::In.ReadToEnd(); & ([scriptblock]::Create($fixedPublicProbe))'],{input:program,encoding:'utf8',timeout:10000,maxBuffer:131072,windowsHide:true,env:Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))});assert.equal(result.error?.code,undefined,'public_probe_process_error');assert.equal(result.status,0,result.stderr.slice(0,2048));assert.equal(result.stderr,'');assert.equal(result.stdout.trim(),String(cases.length));
});

test('publisher bootstrap binds its complete current static transitive import closure before execution',()=>{assert.deepEqual(ADAPTER_PROGRAM_PATHS,PUBLISHER_PROGRAM_PATHS);const root=resolve('.'),names=new Set(PUBLISHER_PROGRAM_PATHS);for(const path of names){if(!path.endsWith('.mjs'))continue;const source=readFileSync(path,'utf8');for(const match of source.matchAll(/^import[^\n]*from\s*['"](\.[^'"]+)['"]/gm)){const target=relative(root,resolve(dirname(path),match[1])).replaceAll('\\','/');assert.ok(names.has(target),'unbound local publisher import '+target);}}});
