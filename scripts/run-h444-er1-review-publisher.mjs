// Independent publisher adapter. Never issues static/owner approval, launches
// the canonical parent/Job, creates a slot/directory or reads inventory content.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const ROOT=resolve('D:/nursery/nursery'),BASE=join(ROOT,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
const SELF='scripts/run-h444-er1-review-publisher.mjs',HELPER='scripts/lib/h444-er1-review-publisher-observation.ps1';
const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe'),PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0',PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
// This bootstrap list is checked before importing any local executable module.
export const PUBLISHER_PROGRAM_PATHS=Object.freeze([SELF,'scripts/lib/h444-er1-review-publisher.mjs',HELPER,'scripts/lib/h444-er1-inspection-handoff.mjs',
 'scripts/lib/h444-er1-native-evidence-publication.mjs','scripts/lib/h444-er1-host-headroom.mjs','scripts/lib/h444-er1-standing-inspection-authority.mjs',"scripts/lib/h444-er1-administrative-closure.mjs","scripts/lib/h444-er1-inspection08-late-contract.mjs","scripts/lib/h444-er1-inspection08-late-reform.mjs","scripts/lib/h444-er1-inspection08-late-supervisor-closure.mjs","scripts/lib/h444-er1-metadata-verifier.mjs"].sort((a,b)=>a.localeCompare(b)));
const sha=b=>createHash('sha256').update(b).digest('hex');
const oneShotProfile='accepted-inspection09-one-shot-v1',oneShotPath='scripts/lib/h444-er1-inspection09-authority.mjs';
let oneShotPreByteControls=null;
export const inspectionPublisherProgramPaths=profile=>profile===oneShotProfile?[...PUBLISHER_PROGRAM_PATHS,oneShotPath,'scripts/lib/h444-er1-inspection08-minimum-audit.mjs','scripts/lib/h444-er1-inspection08-minimum-closure.mjs'].sort((a,b)=>a.localeCompare(b)):PUBLISHER_PROGRAM_PATHS;
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/);
const WRITE_NAMES=new Set(['publisher-ready.json','publisher-refused.json','independent-review.json','independent-review-publication.json','publisher-result.json','publisher-synthetic-fixture.json']);
const READ_NAMES=new Set([...WRITE_NAMES,'prechecked-review.json','core-independent-review.json','parent-waiting.json','parent-review-accepted.json','parent-review-rejected.json','observer-ready.json',
 'publisher-config.json','operator-packet.json','owner-approval.json','publication-slot.json','request.json','custody.json','risk-renewal.json','module-graph-proof.json','parent-custody.json']);
function parseMetadata(bytes){const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),value=JSON.parse(text);assert.equal(text,JSON.stringify(value,null,2)+'\n','unambiguous_publisher_metadata');return value;}
function regular(path,max){const s=fs.lstatSync(path);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'publisher_regular_metadata_or_source');assert.equal(fs.realpathSync(path).toLowerCase(),path.toLowerCase());return fs.readFileSync(path);}
function directory(path){assert.equal(path,resolve(path));for(let p=path;;p=dirname(p)){const s=fs.lstatSync(p);assert.ok(s.isDirectory()&&!s.isSymbolicLink(),'publisher_directory_reparse');assert.equal(fs.realpathSync(p).toLowerCase(),p.toLowerCase());if(dirname(p)===p)break;}}
function packetDirectory(path){assert.equal(dirname(path),BASE);const name=basename(path);assert.ok(/^accepted-inspection-(?:0[4-9]|10)$/.test(name)||/^offline-inspector-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(name),'publisher_closed_future04_or_synthetic_directory');return path;}
export function parsePublisherArguments(args){assert.ok(args.length===4||args.length===6);assert.equal(args[0],'--config');assert.equal(args[2],'--config-sha256');hash(args[3]);const file=resolve(args[1]);assert.equal(basename(file),'publisher-config.json');packetDirectory(dirname(file));const fresh09=basename(dirname(file))==='accepted-inspection-09';if(fresh09){assert.equal(args.length,6);assert.equal(args[4],'--approved-package-sha256');hash(args[5]);}else assert.equal(args.length,4);return{file,sha256:args[3],...(fresh09?{approvedPackageSha256:args[5]}:{})};}
async function oneShotPublicBootstrap(approvedPackageSha256){const bytes=regular(join(ROOT,'docs/database/proposals/h444-er1-inspection09-one-shot-package.json'),1048576);assert.equal(sha(bytes),approvedPackageSha256);const pkg=parseMetadata(bytes);assert.ok(Array.isArray(pkg.sourceBindings.programs)&&pkg.sourceBindings.programs.length<=100);let total=0;
 for(const row of pkg.sourceBindings.programs){assert.ok(typeof row.path==='string'&&!row.path.includes('..')&&!/[\\\r\n\0]/.test(row.path)&&(/^(?:scripts|docs\/database|supabase\/tests)\//.test(row.path)||row.path.startsWith('node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/')));hash(row.sha256);const b=regular(join(ROOT,row.path),row.path.endsWith('/typescript.js')?16777216:2097152);total+=b.length;assert.ok(total<=33554432);assert.equal(sha(b),row.sha256);}for(const path of[oneShotPath,'scripts/lib/h444-er1-inspection08-minimum-audit.mjs','scripts/lib/h444-er1-inspection08-minimum-closure.mjs','scripts/lib/h444-er1-inspection08-late-contract.mjs'])assert.ok(pkg.sourceBindings.programs.some(r=>r.path===path),'one_shot_complete_preimport_graph');const module=await import(pathToFileURL(join(ROOT,oneShotPath)).href);oneShotPreByteControls=await module.verifyInspection09PreByteControls(pkg,'publisher');}
function environment(){const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.PATH='C:/WINDOWS/System32';return env;}
async function observe(request,helperSha256,headroom){
 headroom();assert.equal(sha(regular(join(ROOT,HELPER),262144)),helperSha256);const input=Buffer.from(JSON.stringify(request));assert.ok(input.length<=32768);
 return new Promise((yes,no)=>{const child=spawn(PS,['-NoLogo','-NoProfile','-NonInteractive','-File',join(ROOT,HELPER)],{cwd:ROOT,env:environment(),windowsHide:true,stdio:['pipe','pipe','pipe']});
  let chunks=[],bytes=0,stderrBytes=0,killed=false,settled=false,closeTimer;const finish=(actualClose,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(closeTimer);input.fill(0);const output=Buffer.concat(chunks);
   if(!actualClose){try{child.stdin.destroy();child.stdout.destroy();child.stderr.destroy();child.unref();}catch{}}
   try{assert.ok(actualClose&&code===0&&!killed&&stderrBytes===0&&bytes<=131072,'publisher_real_host_metadata_unverified');const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(output));yes(value);}catch{no(Error('REAL_HOST_METADATA_UNVERIFIED'));}finally{output.fill(0);chunks=[];}};
  const stop=()=>{if(killed||settled)return;killed=true;try{child.kill();}catch{};closeTimer=setTimeout(()=>finish(false,null),1000);};const timer=setTimeout(stop,10000);
  child.stdin.on('error',stop);child.stdout.on('data',b=>{bytes+=b.length;if(bytes>131072)stop();else chunks.push(b);});child.stderr.on('data',b=>{stderrBytes+=b.length;stop();});
  child.on('error',()=>{if(!child.pid)finish(false,null);else stop();});child.on('close',code=>finish(true,code));child.stdin.end(input);
 });
}
export async function mainReviewPublisher(argv=process.argv.slice(2)){
 const args=parsePublisherArguments(argv);if(args.approvedPackageSha256)await oneShotPublicBootstrap(args.approvedPackageSha256);
 const out=dirname(args.file);directory(out);const raw=regular(args.file,1048576);assert.equal(sha(raw),args.sha256);const config=parseMetadata(raw);
 assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath),NODE);assert.equal(sha(regular(NODE,128*1024*1024)),NODE_SHA);assert.equal(sha(regular(PS,4*1024*1024)),PS_SHA);
 const metadata=(name,optional=false)=>{assert.ok(READ_NAMES.has(name),'publisher_closed_metadata_name');const file=join(out,name);assert.equal(dirname(file),out);try{return regular(file,1048576);}catch(e){if(optional&&e.code==='ENOENT')return null;throw e;}};
 const packetBytes=metadata('operator-packet.json');assert.equal(sha(packetBytes),config.packetSha256);const packet=parseMetadata(packetBytes),gateBytes=metadata('prechecked-review.json');assert.equal(sha(gateBytes),config.precheckedReviewSha256);const gate=parseMetadata(gateBytes);
 if(args.approvedPackageSha256){assert.equal(packet.profile,oneShotProfile);assert.equal(packet.oneShotAuthority.approvedPackageSha256,args.approvedPackageSha256);}
 assert.equal(packet.outputDirectory,out);assert.equal(config.outputDirectory,out);assert.equal(packet.operationId,config.operationId);
 if(packet.profile==='accepted-inspection-standing-v1'){assert.equal(out,join(BASE,'accepted-inspection-'+String(packet.standingAuthority?.attemptOrdinal+4).padStart(2,'0')));}else if(packet.profile==='accepted-inspection04-v1')assert.equal(out,join(BASE,'accepted-inspection-04'));else if(packet.profile===oneShotProfile)assert.equal(out,join(BASE,'accepted-inspection-09'));else{assert.equal(packet.profile,'synthetic-handoff-v1');assert.equal(out,join(BASE,'offline-inspector-'+packet.operationId));}
 assert.deepEqual(config.publisherPrograms.map(p=>p.path),inspectionPublisherProgramPaths(packet.profile));assert.deepEqual(config.publisherPrograms,packet.handoffPublisher.programs);
 assert.equal(sha(canonical(config.publisherPrograms)),packet.handoffPublisher.programClosureSha256);assert.equal(gate.publisherProgramClosureSha256,packet.handoffPublisher.programClosureSha256);
 for(const row of config.publisherPrograms){hash(row.sha256);assert.equal(sha(regular(join(ROOT,row.path),1048576)),row.sha256);}
 const [{runInspectionReviewPublisher,validatePublisherConfig,validatePublisherProgramBytes,validatePublisherParentPrograms},{HANDOFF_FILES,parseInspectionHandoffRecord},{publishNativeEvidenceJson},{requireH444HostHeadroom}]=await Promise.all([
  import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-review-publisher.mjs')).href),import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-inspection-handoff.mjs')).href),
  import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-native-evidence-publication.mjs')).href),import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-host-headroom.mjs')).href)]);
 const standing=await import(pathToFileURL(join(ROOT,'scripts/lib/h444-er1-standing-inspection-authority.mjs')).href);
 const oneShot=packet.profile===oneShotProfile?await import(pathToFileURL(join(ROOT,oneShotPath)).href):null;
 validatePublisherConfig(config,packet,gate);
 const pinMap=new Map(config.publisherPrograms.map(p=>[p.path,p.sha256]));assert.equal(sha(regular(resolve(fileURLToPath(import.meta.url)),1048576)),pinMap.get(SELF));
 const graphRows=[...packet.operatorPrograms,{path:'scripts/run-h444-er1-inspection-dispatch.mjs',sha256:packet.operatorProgramSha256}];
 function verifyStatic(){requireH444HostHeadroom();if(packet.profile===standing.STANDING_PROFILE)standing.assertStandingPacket(packet,{phase:'retention'});if(oneShot){const facts=oneShot.assertInspection09Packet(packet,{phase:'retention'});oneShot.validateInspection09Owner(parseMetadata(metadata('owner-approval.json')),packet,facts);}assert.equal(sha(regular(args.file,1048576)),args.sha256);assert.equal(sha(metadata('operator-packet.json')),config.packetSha256);assert.equal(sha(metadata(HANDOFF_FILES.prechecked)),config.precheckedReviewSha256);
  validatePublisherProgramBytes(config.publisherPrograms,new Map(config.publisherPrograms.map(row=>[row.path,regular(join(ROOT,row.path),1048576)])),packet.profile);
  validatePublisherParentPrograms(graphRows,packet.profile);let graphBytes=0;
  for(const row of graphRows){const bytes=regular(join(ROOT,row.path),row.path.endsWith('/typescript.js')?16777216:2097152);graphBytes+=bytes.length;assert.ok(graphBytes<=33554432);assert.equal(sha(bytes),row.sha256);}
  for(const[name,digest]of [['owner-approval.json',packet.ownerApprovalSha256],['publication-slot.json',packet.slotRecordSha256],['request.json',packet.requestFileSha256],['custody.json',packet.expected.custodySha256],['risk-renewal.json',packet.expected.riskRenewalSha256],['module-graph-proof.json',packet.moduleGraphProofSha256],[HANDOFF_FILES.coreReview,packet.expected.independentReviewSha256]]){hash(digest);assert.equal(sha(metadata(name)),digest);}
  const parentCustody=join(packet.profile==='synthetic-handoff-v1'?out:BASE,packet.profile==='synthetic-handoff-v1'?'parent-custody.json':'custody-renewal.json');assert.equal(packet.recordPaths.parentCustody,parentCustody);hash(packet.expected.parentCustodySha256);assert.equal(sha(regular(parentCustody,1048576)),packet.expected.parentCustodySha256);
  const owner=parseInspectionHandoffRecord(metadata('owner-approval.json'));assert.equal(owner.operationId,packet.operationId);assert.deepEqual(owner.window,packet.window);assert.equal(owner.programClosureSha256,packet.programClosureSha256);assert.equal(owner.operatorProgramSha256,packet.operatorProgramSha256);
  if(packet.profile!=='synthetic-handoff-v1'){hash(owner.approvedPackageSha256);if(packet.profile===standing.STANDING_PROFILE){const facts=standing.assertStandingPacket(packet,{phase:'retention'});assert.deepEqual(owner.standingAuthority,packet.standingAuthority);assert.equal(owner.approvedPackageSha256,facts.revision.packageSha256);assert.equal(facts.effective.renewalSha256??null,packet.standingAuthority.renewalSha256??null);assert.equal(sha(Buffer.from(owner.rawOwnerApprovalText,'utf8')),facts.effective.approvalTextSha256);assert.equal(owner.standingOwnerT0,facts.effective.ownerT0);assert.equal(owner.standingOrderSha256,standing.STANDING_ORDER_SHA256);assert.equal(owner.ownerApprovalObservedAt,facts.effective.ownerT0);assert.equal(owner.rawOwnerApprovalText,facts.effective.rawOwnerApprovalText);assert.equal(owner.ownerApprovalReference,facts.effective.ownerApprovalReference);assert.ok(Date.parse(owner.recordedAt)>=Date.parse(facts.reservation.reservedAt)&&Date.parse(owner.recordedAt)<=Date.now());}assert.equal(owner.maximumAttempts,1);assert.equal(owner.automaticRetries,0);for(const k of ['restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized','externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized'])assert.equal(owner[k],false);}
  directory(out);return true;
 }
 const slot=packet.request.publicationSlot;
 function checkSlot(){const pending=join(out,slot.pendingName),final=join(out,slot.finalName);assert.equal(slot.pendingName,'partial-'+packet.operationId+'.h444enc');assert.equal(slot.finalName,'h444-er1-inspection-'+packet.operationId+'.h444enc');
  const s=fs.lstatSync(pending,{bigint:true});let finalState;try{fs.lstatSync(final,{bigint:true});finalState='PRESENT';}catch(e){finalState=e.code==='ENOENT'?'ABSENT':'UNKNOWN';}
  return{pending:{state:'PRESENT',regular:s.isFile(),symbolicLink:s.isSymbolicLink(),deviceId:s.dev.toString(),inodeId:s.ino.toString(),bytes:s.size.toString(),links:s.nlink.toString()},final:{state:finalState}};
 }
 function request(action,waiting){return{schema:'forge.h444-er1-review-publisher-observation-request.v1',action,profile:packet.profile,operationId:packet.operationId,outputDirectory:out,publisherPid:process.pid,...(packet.profile==='accepted-inspection-standing-v1'?{attemptOrdinal:packet.standingAuthority.attemptOrdinal}:{}),
  expectedAccountContextSha256:packet.context.accountContextSha256,expectedHostContextSha256:packet.context.hostContextSha256,slot,
  ...(action==='fresh'?{rootPid:waiting.rootPid,observerPid:packet.handoffObserver.pid,observerBirthAt:packet.handoffObserver.birthAt,packetPath:join(out,'operator-packet.json'),packetSha256:config.packetSha256,ownerApprovalSha256:packet.ownerApprovalSha256}:{})};}
 verifyStatic();
 const io={verifyStatic,read:async name=>metadata(name,true),checkSlot:async()=>checkSlot(),observeCapability:()=>observe(request('capability'),pinMap.get(HELPER),requireH444HostHeadroom),observeFresh:waiting=>observe(request('fresh',waiting),pinMap.get(HELPER),requireH444HostHeadroom),
  publish:async(name,value,options={})=>{assert.ok(WRITE_NAMES.has(name),'publisher_cannot_issue_gate_owner_or_parent_records');verifyStatic();return publishNativeEvidenceJson(out,join(out,name),value,{beforePublish:()=>{verifyStatic();if(options.beforePublish)options.beforePublish();}});}};
 return runInspectionReviewPublisher({config,packet,gate,configSha256:args.sha256,publisherPid:process.pid,io,sleep:delay});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 mainReviewPublisher().then(result=>{process.stdout.write(JSON.stringify({...result,...(oneShotPreByteControls?{preByteControls:oneShotPreByteControls}:{})})+'\n');if(!['PARENT_ACCEPTED','SYNTHETIC_REJECTION_OBSERVED'].includes(result.status))process.exitCode=1;})
 .catch(error=>{process.stdout.write(JSON.stringify({schema:'forge.h444-er1-inspection-publisher-result.v1',status:'HOLD',reason:'PUBLISHER_PREREQUISITE_REJECTED',...(oneShotPreByteControls||error?.preByteFacts?{preByteControls:oneShotPreByteControls??error.preByteFacts}:{}),automaticRetries:0,authenticInputRead:false,certified:false})+'\n');process.exitCode=1;});
}
