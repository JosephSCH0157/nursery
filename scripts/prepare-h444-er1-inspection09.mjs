// Offline preparation is the default. The private directory phase requires a
// fresh exact-package owner grant, a fixed issuance and independent08 closure.
// It never reads an acquisition/inventory, decrypts, starts a Job or dispatches.
import assert from 'node:assert/strict';
import {readFileSync,lstatSync,realpathSync,openSync,fstatSync,closeSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {freemem} from 'node:os';
import {INSPECTION09_PROFILE,INSPECTION09_OUTPUT,INSPECTION09_BASE,INSPECTION09_PACKAGE_PATH,INSPECTION09_FILES,
 inspection09Sha as sha,parseInspection09Record,readInspection09Record,assertInspection09Packet,guardInspection09Window,
 validateInspection09PrecreationReview,validateInspection09Grant,validateInspection09Owner,verifyInspection09PreByteControls} from './lib/h444-er1-inspection09-authority.mjs';
import {publishNativeEvidenceJson} from './lib/h444-er1-native-evidence-publication.mjs';
import {screenExportValue} from './lib/storage-h444-secret-screen.mjs';
const ROOT='D:/nursery/nursery',SELF='scripts/prepare-h444-er1-inspection09.mjs',NATIVE='scripts/lib/h444-er1-inspection09-directory.ps1';
const NODE='C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe',PS='C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe';
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0',PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
const TYPESCRIPT_PINS=Object.freeze({
 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js':'3ae902c92cc44dace175c0e69e13a4b0899f6983c6121d76b9ab8dd5795e7675',
 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json':'822ef7ca6452205657b6288b066481ecf508bfbf43455d715cf7d3ec457561e6'});
export function inspection09PublicSourceMaximumLinks(relative,expectedSha256){
 assert.equal(typeof relative,'string');assert.ok(!relative.includes('..')&&!/[\\\r\n\0]/.test(relative));assert.match(expectedSha256??'',/^[a-f0-9]{64}$/);
 if(Object.hasOwn(TYPESCRIPT_PINS,relative)){assert.equal(expectedSha256,TYPESCRIPT_PINS[relative],'exact_pinned_typescript_source');return 4n;}
 assert.ok(/^(?:scripts|docs\/database|supabase\/tests)\//.test(relative),'ordinary_public_source_only');return 1n;
}
let oneShotPreByteControls=null;
export const INSPECTION09_OPERATOR_WRITE_NAMES=Object.freeze({base:Object.freeze([INSPECTION09_FILES.grant,INSPECTION09_FILES.issuance]),output:Object.freeze(['owner-approval.json','custody.json','risk-renewal.json','request.json','slot-preparation-packet.json','operator-packet-core.json','operator-packet.json','observer-config.json','publisher-config.json','module-graph-proof.json'])});
export function parseInspection09PreparationArgs(argv){assert.ok(Array.isArray(argv));if(argv.length===0||argv.length===1&&argv[0]==='--prepare')return{mode:'prepare'};
 if(argv[0]==='--write-record'){
  const allowed=new Set(['--area','--name','--approved-package-sha256','--grant-sha256','--issuance-sha256','--closure-terminal-sha256','--creation-observation-sha256','--record-sha256']),result={mode:'write-record'};assert.equal(argv.length%2,1);
  for(let i=1;i<argv.length;i+=2){assert.ok(allowed.delete(argv[i]),'inspection09_closed_writer_cli');assert.equal(typeof argv[i+1],'string');result[argv[i].slice(2)]=argv[i+1];}
  assert.ok(Object.hasOwn(INSPECTION09_OPERATOR_WRITE_NAMES,result.area)&&INSPECTION09_OPERATOR_WRITE_NAMES[result.area].includes(result.name),'inspection09_operator_cannot_issue_reviews_slots_or_frozen_records');
  for(const k of ['approved-package-sha256','grant-sha256','record-sha256'])assert.match(result[k]??'',/^[a-f0-9]{64}$/);
  const bootstrap=result.area==='base'&&result.name===INSPECTION09_FILES.grant;
  for(const k of ['issuance-sha256','closure-terminal-sha256'])if(bootstrap)assert.equal(Object.hasOwn(result,k),false);else assert.match(result[k]??'',/^[a-f0-9]{64}$/);
  if(result.area==='output')assert.match(result['creation-observation-sha256']??'',/^[a-f0-9]{64}$/);else assert.equal(Object.hasOwn(result,'creation-observation-sha256'),false);return result;
 }
 assert.equal(argv[0],'--create-directory');assert.equal(argv.length,11);const result={mode:'create-directory'};
 const keys=new Set(['--approved-package-sha256','--grant-sha256','--issuance-sha256','--closure-terminal-sha256','--precreation-review-sha256']);
 for(let i=1;i<argv.length;i+=2){assert.ok(keys.delete(argv[i]),'inspection09_closed_cli');assert.match(argv[i+1]??'',/^[a-f0-9]{64}$/);result[argv[i].slice(2)]=argv[i+1];}assert.equal(keys.size,0);return result;
}
async function readMetadataInput(){return new Promise((yes,no)=>{let chunks=[],length=0,done=false;const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);process.stdin.off('data',data);process.stdin.off('end',end);process.stdin.off('error',fail);process.stdin.destroy();for(const b of chunks)b.fill(0);chunks=[];if(error)no(Error('INSPECTION09_METADATA_INPUT_HOLD'));else yes(value);};const data=b=>{length+=b.length;if(length>1048576){b.fill(0);finish(true);}else chunks.push(b);};const end=()=>finish(false,Buffer.concat(chunks)),fail=()=>finish(true),timer=setTimeout(fail,10000);process.stdin.on('data',data);process.stdin.once('end',end);process.stdin.once('error',fail);process.stdin.resume();});}
export function validateInspection09OperatorWriteValue(area,name,value,{packet=null,observed=null}={}){
 assert.ok(Object.hasOwn(INSPECTION09_OPERATOR_WRITE_NAMES,area)&&INSPECTION09_OPERATOR_WRITE_NAMES[area].includes(name));screenExportValue(value);
 if(area==='base')return true;
 assert.ok(packet&&observed);if(name==='module-graph-proof.json')assert.equal(sha(Buffer.from(JSON.stringify(value,null,2)+'\n')),packet.moduleGraphProofSha256);else assert.equal(value.operationId,packet.operationId);
 if(Object.hasOwn(value,'window'))assert.deepEqual(value.window,packet.window);
 if(name==='owner-approval.json'){assert.equal(value.scope,'read-only-dependency-inspection');assert.equal(value.maximumAttempts,1);assert.equal(value.automaticRetries,0);assert.equal(value.abandonedSlotDisposalApproved,true);for(const k of ['restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized','externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized'])assert.equal(value[k],false);validateInspection09Owner(value,packet,observed);}
 return true;
}
function preparationPacket(pkg,issuance,authority){return{profile:INSPECTION09_PROFILE,outputDirectory:INSPECTION09_OUTPUT,oneShotAuthority:authority,...Object.fromEntries(['operationId','window','context','repositoryCandidate','programClosureSha256','moduleGraphProofSha256','operatorProgramSha256'].map(k=>[k,issuance[k]])),operatorPrograms:pkg.sourceBindings.operatorPrograms};}
async function writeOperatorMetadata(a,pkg){
 const raw=await readMetadataInput();let value;try{assert.equal(sha(raw),a['record-sha256']);value=parseInspection09Record(raw);}finally{raw.fill(0);}
 const grantBootstrap=a.area==='base'&&a.name===INSPECTION09_FILES.grant;let packet=null,observed=null;
 if(grantBootstrap){assert.equal(a['grant-sha256'],a['record-sha256']);validateInspection09Grant(value,{approvedPackageSha256:a['approved-package-sha256']});assert.ok(Date.parse(value.ownerApprovalObservedAt)>=Date.parse(pkg.preparedAt));}
 else{
  const issuanceInput=a.area==='base'&&a.name===INSPECTION09_FILES.issuance,issuance=issuanceInput?{bytes:Buffer.from(JSON.stringify(value,null,2)+'\n'),value}:readInspection09Record(INSPECTION09_FILES.issuance,a['issuance-sha256']);assert.equal(sha(issuance.bytes),a['issuance-sha256']);
  const authority={approvedPackageSha256:a['approved-package-sha256'],grantSha256:a['grant-sha256'],issuanceSha256:a['issuance-sha256'],closureTerminalSha256:a['closure-terminal-sha256'],...(a.area==='output'?{creationObservationSha256:a['creation-observation-sha256']}:{})};
  packet=preparationPacket(pkg,issuance.value,authority);const readRecord=(name,digest)=>issuanceInput&&name===INSPECTION09_FILES.issuance?(assert.equal(sha(issuance.bytes),digest),issuance):readInspection09Record(name,digest);
  observed=assertInspection09Packet(packet,{preparation:a.area==='base',readRecord});
  if(issuanceInput){assert.ok(freemem()>=3221225472,'inspection09_pre_reservation_job_plus_reserve');for(const path of [INSPECTION09_OUTPUT,join(INSPECTION09_BASE,'autonomous-attempt-05-reservation.json'),join(INSPECTION09_BASE,'autonomous-attempt-05-terminal.json')]){let absent=false;try{lstatSync(path);}catch(e){if(e.code==='ENOENT')absent=true;else throw e;}assert.ok(absent,'inspection09_no_prior_namespace_or_reservation_reuse');}}
 }
 validateInspection09OperatorWriteValue(a.area,a.name,value,{packet,observed});const directory=a.area==='base'?INSPECTION09_BASE:INSPECTION09_OUTPUT;
 const guard=()=>{assert.ok(freemem()>=(a.area==='base'&&a.name===INSPECTION09_FILES.issuance?3221225472:2147483648));if(packet)guardInspection09Window(packet.window);else validateInspection09Grant(value,{approvedPackageSha256:a['approved-package-sha256']});};guard();
 // The new owner decision and independently verified current custody/ACL
 // preflight are mandatory before this fixed metadata-only publication phase.
 const publication=publishNativeEvidenceJson(directory,join(directory,a.name),value,{beforePublish:guard});assert.equal(publication.sha256,a['record-sha256']);
 return{schema:'forge.h444-er1.inspection09-metadata-publication.v1',name:a.name,sha256:publication.sha256,bytes:publication.bytes,createdOnly:true,automaticRetries:0,acceptedInputRead:false,certified:false};
}
function regular(path,max=1048576,maximumLinks=1n){const typescript=Object.keys(TYPESCRIPT_PINS).find(p=>resolve(ROOT,p).toLowerCase()===resolve(path).toLowerCase());
 if(maximumLinks!==1n)assert.ok(maximumLinks===2n&&resolve(path).toLowerCase()===resolve(PS).toLowerCase()||maximumLinks===4n&&typescript!==undefined,'only_exact_pinned_runtime_or_typescript_links');const s=lstatSync(path,{bigint:true});assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.nlink>=1n&&s.nlink<=maximumLinks&&s.size>0n&&s.size<=BigInt(max));assert.equal(realpathSync(path).toLowerCase(),resolve(path).toLowerCase());
 const equal=(a,b)=>{for(const k of ['dev','ino','size','nlink','mtimeNs','ctimeNs'])assert.equal(a[k],b[k]);};const fd=openSync(path,'r');try{const opened=fstatSync(fd,{bigint:true});equal(s,opened);const bytes=readFileSync(fd);equal(opened,fstatSync(fd,{bigint:true}));equal(s,lstatSync(path,{bigint:true}));assert.equal(BigInt(bytes.length),s.size);assert.equal(realpathSync(path).toLowerCase(),resolve(path).toLowerCase());if(maximumLinks===4n)assert.equal(sha(bytes),TYPESCRIPT_PINS[typescript],'pinned_typescript_content_after_bound_read');return bytes;}finally{closeSync(fd);}}
function environment(){const e={};for(const k of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'])if(process.env[k]!==undefined)e[k]=process.env[k];e.PATH=resolve(NODE,'..')+';'+process.env.SystemRoot+'/System32';return e;}
export async function mainInspection09Preparation(argv=process.argv.slice(2)){
 const a=parseInspection09PreparationArgs(argv);
 if(a.mode==='prepare')return{schema:'forge.h444-er1.inspection09-offline-readiness.v1',status:'OWNER_APPROVAL_AND_LIVE_PREFLIGHT_REQUIRED',profile:INSPECTION09_PROFILE,
  packagePath:INSPECTION09_PACKAGE_PATH,namespace:'accepted-inspection-09',operationId:null,window:null,authorityIssued:false,privateMetadataObserved:false,acceptedInputRead:false,certified:false};
 assert.equal(process.platform,'win32');assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath).toLowerCase(),resolve(NODE).toLowerCase());assert.equal(resolve(fileURLToPath(import.meta.url)),resolve(ROOT,SELF));
 assert.equal(sha(regular(NODE,134217728)),NODE_SHA);assert.equal(sha(regular(PS,4194304,2n)),PS_SHA);assert.ok(freemem()>=2147483648,'inspection09_unchanged_host_reserve');
 const pkgBytes=regular(INSPECTION09_PACKAGE_PATH);assert.equal(sha(pkgBytes),a['approved-package-sha256']);const pkg=parseInspection09Record(pkgBytes);
 let sourceTotal=0;for(const row of pkg.sourceBindings.programs){const b=regular(join(ROOT,row.path),row.path.endsWith('/typescript.js')?16777216:2097152,inspection09PublicSourceMaximumLinks(row.path,row.sha256));sourceTotal+=b.length;assert.ok(sourceTotal<=33554432);assert.equal(sha(b),row.sha256);}
 const role=a.mode==='create-directory'?'creator':a.area==='output'?'writer-output':a.name===INSPECTION09_FILES.grant?'writer-grant':'writer-issuance';oneShotPreByteControls=await verifyInspection09PreByteControls(pkg,role);
 if(a.mode==='write-record')return writeOperatorMetadata(a,pkg);
 const grant=readInspection09Record(INSPECTION09_FILES.grant,a['grant-sha256']),issuance=readInspection09Record(INSPECTION09_FILES.issuance,a['issuance-sha256']);
 const packet=preparationPacket(pkg,issuance.value,{approvedPackageSha256:a['approved-package-sha256'],grantSha256:a['grant-sha256'],issuanceSha256:a['issuance-sha256'],closureTerminalSha256:a['closure-terminal-sha256']});
 const observed=assertInspection09Packet(packet,{preparation:true}),review=readInspection09Record(INSPECTION09_FILES.precreationReview,a['precreation-review-sha256']);
 const map=new Map(pkg.sourceBindings.programs.map(x=>[x.path,x.sha256]));assert.ok(map.has(SELF)&&map.has(NATIVE));let total=0;
 for(const row of pkg.sourceBindings.programs){const b=regular(join(ROOT,row.path),row.path.endsWith('/typescript.js')?16777216:2097152,inspection09PublicSourceMaximumLinks(row.path,row.sha256));total+=b.length;assert.ok(total<=33554432);assert.equal(sha(b),row.sha256);}
 assert.equal(execFileSync('C:/Program Files/Git/cmd/git.exe',['rev-parse','HEAD'],{cwd:ROOT,env:environment(),timeout:10000,maxBuffer:1024,encoding:'utf8',windowsHide:true}).trim(),packet.repositoryCandidate);
 validateInspection09PrecreationReview(review.value,packet,observed,{creatorProgramSha256:map.get(SELF),nativeCreatorProgramSha256:map.get(NATIVE)});
 const request={schema:'forge.h444-er1.inspection09-directory-request.v1',approvedPackageSha256:a['approved-package-sha256'],grantSha256:a['grant-sha256'],issuanceSha256:a['issuance-sha256'],
  closureTerminalSha256:a['closure-terminal-sha256'],precreationReviewSha256:a['precreation-review-sha256'],operationId:packet.operationId,window:packet.window,context:packet.context,
  nativeCreatorProgramSha256:map.get(NATIVE),creatorProgramSha256:map.get(SELF),sourcePrograms:pkg.sourceBindings.programs};
 const input=Buffer.from(JSON.stringify(request));assert.ok(input.length<=262144);guardInspection09Window(packet.window);assert.ok(freemem()>=2147483648);
 const startedAt=new Date().toISOString(),stopAt=Math.min(Date.now()+10000,Date.parse(packet.window.dispatchBefore));assert.ok(stopAt>Date.now());
 const child=spawn(PS,['-NoLogo','-NoProfile','-NonInteractive','-File',join(ROOT,NATIVE)],{cwd:ROOT,env:environment(),windowsHide:true,stdio:['pipe','pipe','pipe']});
 const result=await new Promise(resolveDone=>{let output=Buffer.alloc(0),stderrBytes=0,killed=false,done=false,stdoutEnded=false,stderrEnded=false;
  const stop=()=>{if(killed)return;killed=true;try{child.kill();}catch{}};
  const finish=(actualClose,code,signal)=>{if(done)return;done=true;clearTimeout(timer);clearTimeout(last);clearInterval(memory);input.fill(0);if(!actualClose){for(const s of [child.stdin,child.stdout,child.stderr])s.destroy();child.unref();}
   let observed=null;try{observed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(output));}catch{}resolveDone({pid:child.pid??null,startedAt,finishedAt:new Date().toISOString(),actualClose,code,signal,killRequested:killed,stdoutEnded,stderrEnded,stderrBytes,observed});output.fill(0);};
  const timer=setTimeout(stop,Math.max(1,stopAt-Date.now()-1000)),last=setTimeout(()=>finish(false,null,null),Math.max(1,stopAt-Date.now()));const memory=setInterval(()=>{if(freemem()<2147483648)stop();},25);
  child.stdout.on('data',b=>{if(output.length+b.length>16384)stop();else output=Buffer.concat([output,b]);});child.stderr.on('data',b=>{stderrBytes+=b.length;stop();});child.stdout.on('end',()=>{stdoutEnded=true;});child.stderr.on('end',()=>{stderrEnded=true;});child.on('error',()=>child.pid?stop():finish(false,null,null));child.on('close',(code,signal)=>finish(true,code,signal));child.stdin.on('error',stop);child.stdin.end(input);
 });
 // Capture the actual result, including ambiguity, before any success assertion.
 const record={schema:'forge.h444-er1.inspection09-directory-observation.v1',operationId:packet.operationId,profile:INSPECTION09_PROFILE,grantSha256:a['grant-sha256'],issuanceSha256:a['issuance-sha256'],...result,automaticRetries:0,acceptedInputRead:false,certified:false};
 let publication;try{guardInspection09Window(packet.window);assertInspection09Packet(packet,{preparation:true});publication=publishNativeEvidenceJson(INSPECTION09_BASE,join(INSPECTION09_BASE,INSPECTION09_FILES.creation),record,{beforePublish:()=>{guardInspection09Window(packet.window);assertInspection09Packet(packet,{preparation:true});assert.ok(freemem()>=2147483648);}});}catch{return{schema:'forge.h444-er1.inspection09-preparation-result.v1',status:'HOLD',durableObservationPublished:false,observation:record,unknownCreationMustBePreserved:true,automaticRetries:0,acceptedInputRead:false,certified:false};}
 return{schema:'forge.h444-er1.inspection09-preparation-result.v1',status:result.actualClose&&result.code===0&&result.signal===null&&!result.killRequested&&result.stdoutEnded&&result.stderrEnded&&result.stderrBytes===0&&result.observed?.created===true?'DIRECTORY_CREATED_PENDING_INDEPENDENT_REVIEW':'HOLD',observationSha256:publication.sha256,automaticRetries:0,acceptedInputRead:false,certified:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))mainInspection09Preparation().then(v=>{process.stdout.write(JSON.stringify({...v,...(oneShotPreByteControls?{preByteControls:oneShotPreByteControls}:{})})+'\n');if(v.status==='HOLD')process.exitCode=1;}).catch(error=>{process.stdout.write(JSON.stringify({schema:'forge.h444-er1.inspection09-preparation-hold.v1',status:'HOLD',creationState:'UNOBSERVED_PRESERVE',...(oneShotPreByteControls||error?.preByteFacts?{preByteControls:oneShotPreByteControls??error.preByteFacts}:{}),automaticRetries:0,acceptedInputRead:false,certified:false})+'\n');process.exitCode=1;});
