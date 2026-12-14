// Standalone SYNTHETIC media proof. No database, accepted evidence, credentials,
// hosted target or paid operation can be supplied. Exactly one owned container.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,openSync,writeFileSync,fsyncSync,closeSync,existsSync,lstatSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {nativeProgramClosure,assertNativeOwnership,assertNativeRuntimeSafety,boundedNativeTimeout} from './run-h444-er1-native-proof.mjs';
import {NATIVE_MEDIA_IMAGE} from './lib/h444-er1-native-media.mjs';
import {prepareSyntheticNativeMedia} from './lib/h444-er1-native-media-adapter.mjs';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const base=join(root,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
const endpoint='npipe:////./pipe/dockerDesktopLinuxEngine',candidate='2205f33d080581bea019728b64e63358b2a769f3';
const sha=b=>createHash('sha256').update(b).digest('hex');
export const standaloneMediaProgramClosure=()=>({...nativeProgramClosure(),
  'scripts/run-h444-er1-native-media-proof.mjs':sha(readFileSync(fileURLToPath(import.meta.url)))});
const childEnv=()=>Object.fromEntries(['SystemRoot','WINDIR','PATH','PATHEXT','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','ProgramFiles'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
function createOnly(path,value){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fsyncSync(fd);}finally{closeSync(fd);}}

export async function runStandaloneMediaProof(evidenceDirectory,reviewPath){
  requireH444HostHeadroom();assert.equal(process.version,'v20.20.0');assert.equal(resolve(evidenceDirectory),base);
  assert.ok(lstatSync(base).isDirectory()&&!lstatSync(base).isSymbolicLink());
  let deadline=null,token='';
  const run=(exe,args,{input,timeout=15000,maxBuffer=1048576}={})=>{
    if(deadline!==null)timeout=boundedNativeTimeout(timeout,Date.now(),deadline);
    const r=spawnSync(exe,args,{input,timeout,maxBuffer,windowsHide:true,encoding:'utf8',env:childEnv()});
    if(r.status!==0)throw Error(('media_public_command_failed '+(r.error?.code??r.status)+' '+(r.stderr??'')).replaceAll(token||'\u0000','[target-secret]').slice(0,1600));
    return r.stdout;
  };
  assert.equal(String(run(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile','-NonInteractive','-File',join(root,'scripts/lib/storage-h444-windows.ps1'),'-Action','Verify','-Directory',base])).trim(),'VERIFIED');
  const readReview=path=>{assert.equal(dirname(resolve(path)),base);const stat=lstatSync(path);
    assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=1048576,'bounded_regular_private_review');return readFileSync(path);};
  const reviewBytes=readReview(reviewPath),review=JSON.parse(reviewBytes);
  assert.equal(review.schema,'forge.h444-er1-standalone-media-review.v1');assert.equal(review.candidate,candidate);
  assert.equal(review.ownerAuthorizationReference,'owner-20261213-h444-er1-native-proof-stage');
  assert.equal(review.operator,'root-native-operator');assert.equal(review.reviewer,'independent-native-reviewer');assert.equal(review.verdict,'APPROVED_SYNTHETIC_ONLY');
  assert.deepEqual(review.programClosure,standaloneMediaProgramClosure());assert.equal(review.imageId,NATIVE_MEDIA_IMAGE);
  assert.ok(Number.isSafeInteger(review.measuredAvailableKiB)&&review.measuredAvailableKiB>=(768+2048)*1024,'standalone_guest_headroom');
  const observationAge=Date.now()-Date.parse(review.headroomObservedAt);assert.ok(Number.isFinite(observationAge)&&observationAge>=0&&observationAge<10*60000,'fresh_standalone_guest_headroom');
  const docker=(args,options)=>run('docker',['--host='+endpoint,...args],options);
  const info=JSON.parse(docker(['info','--format','{{json .}}'],{timeout:60000}));assert.equal(info.OSType,'linux');
  const image=JSON.parse(docker(['image','inspect',NATIVE_MEDIA_IMAGE]))[0];assert.equal(image.Id,NATIVE_MEDIA_IMAGE);
  assert.equal(image.Os,'linux');assert.equal(image.Architecture,'amd64');assert.deepEqual(Object.keys(image.Config.Volumes??{}),[]);
  assert.equal(String(docker(['ps','-a','--filter','label=forge.h444.er1.candidate='+candidate,'--format','{{.ID}}'])).trim(),'','no_competing_native_lane');
  const operationId=randomUUID(),name='forge-h444-er1-2205f33d-media-'+operationId.replaceAll('-','').slice(0,8);
  const start=Date.now(),dispatch=start+25*60000;deadline=start+30*60000;
  const attempt={schema:'forge.h444-er1-standalone-media-attempt.v1',candidate,operationId,name,imageId:NATIVE_MEDIA_IMAGE,
    sourceReviewSha256:sha(reviewBytes),notBefore:new Date(start).toISOString(),dispatchBefore:new Date(dispatch).toISOString(),expiresAt:new Date(deadline).toISOString(),
    maximumAttempts:1,automaticRetries:0,hostHeadroom:requireH444HostHeadroom(),syntheticOnly:true,authenticInput:false,certified:false};
  createOnly(join(base,'standalone-media-attempt-'+operationId+'.json'),attempt);
  const guard=()=>{assert.ok(Date.now()<dispatch,'standalone_media_dispatch_cutoff');};
  let id=null,failure=null,result=null,cleanupVerified=false,createdUnknown=false;
  const inspect=()=>JSON.parse(docker(['inspect',id]))[0];
  const owned=()=>assertNativeOwnership(inspect(),operationId,NATIVE_MEDIA_IMAGE,id,name);
  const cleanup=()=>{
    if(!id)return;
    try{owned();docker(['rm','--force','--volumes',id],{timeout:10000});
      assert.equal(String(docker(['ps','-a','--no-trunc','--filter','id='+id,'--format','{{.ID}}'],{timeout:5000})).trim(),'');cleanupVerified=true;}
    catch{cleanupVerified=false;}
  };
  const watchdog=setTimeout(cleanup,28*60000);
  try{
    guard();requireH444HostHeadroom();
    const args=['create','--name',name,'--label','forge.h444.er1.operation='+operationId,'--label','forge.h444.er1.candidate='+candidate,
      '--pull=never','--network','none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges:true','--log-driver=none','--restart=no',
      '--pids-limit=256','--ulimit','core=0','--memory','768m','--memory-swap','768m','--cpus','0.5','--user','1000:1000',
      '--tmpfs','/tmp:rw,noexec,nosuid,size=67108864,uid=1000,gid=1000,mode=0700','--entrypoint','sh',NATIVE_MEDIA_IMAGE,'-c','exec sleep 1800'];
    try{id=String(docker(args)).trim();}catch(error){createdUnknown=true;try{const pending=JSON.parse(docker(['inspect',name]))[0];assertNativeOwnership(pending,operationId,NATIVE_MEDIA_IMAGE,pending.Id,name);id=pending.Id;createdUnknown=false;}catch{}throw error;}
    assert.match(id,/^[a-f0-9]{64}$/);owned();const observed=inspect();assertNativeRuntimeSafety(observed,'media');assert.equal(observed.HostConfig.NetworkMode,'none');
    docker(['start',id]);const links=String(docker(['exec',id,'sh','-c','ls -1 /sys/class/net'])).trim().split('\n');
    const routes=String(docker(['exec',id,'cat','/proc/net/route'])).trim().split('\n').slice(1);assert.deepEqual(links,['lo']);assert.deepEqual(routes,[]);
    createOnly(join(base,'standalone-media-resource-'+operationId+'.json'),{...attempt,containerId:id,links,routes,hostHeadroom:requireH444HostHeadroom()});
    console.log(JSON.stringify({stage:'WAITING_INDEPENDENT_STANDALONE_MEDIA_RESOURCE_REVIEW',operationId,containerId:id}));
    const resourceReviewPath=join(base,'standalone-media-resource-review-'+operationId+'.json');
    while(!existsSync(resourceReviewPath)){guard();await new Promise(r=>setTimeout(r,100));}
    const actual=JSON.parse(readReview(resourceReviewPath));
    for(const [key,value]of Object.entries({schema:'forge.h444-er1-standalone-media-resource-review.v1',operationId,containerId:id,imageId:NATIVE_MEDIA_IMAGE,
      sourceReviewSha256:sha(reviewBytes),reviewer:'independent-native-reviewer',verdict:'APPROVED_SYNTHETIC_ONLY'}))assert.equal(actual[key],value);
    assert.deepEqual(review.programClosure,standaloneMediaProgramClosure(),'standalone_source_changed');
    token=randomBytes(32).toString('hex');
    const media=await prepareSyntheticNativeMedia({docker,guard,containerId:id,operationId,freshServiceToken:token,dispatchBefore:attempt.dispatchBefore});
    result={generationProof:media.generationProof,receipts:media.receipts,startup:media.startup,bodyBytes:media.brandBody.length,bodySha256:sha(media.brandBody),contentType:media.contentType};
  }catch(error){failure=String(error.message).replaceAll(token||'\u0000','[target-secret]').slice(0,1600);}
  finally{clearTimeout(watchdog);cleanup();if(Date.now()>deadline)cleanupVerified=false;}
  const receipt={...attempt,schema:'forge.h444-er1-standalone-media-result.v1',finishedAt:new Date().toISOString(),containerId:id,
    result,failure,cleanupVerified,creationOutcomeUnknown:createdUnknown,status:failure||!cleanupVerified||createdUnknown?'HELD':'SYNTHETIC_MEDIA_OBSERVED',certified:false};
  createOnly(join(base,'standalone-media-result-'+operationId+'.json'),receipt);console.log(JSON.stringify(receipt));
  if(receipt.status==='HELD')process.exitCode=1;return receipt;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  assert.equal(process.argv.length,6);assert.equal(process.argv[2],'--evidence-directory');assert.equal(process.argv[4],'--review');
  await runStandaloneMediaProof(process.argv[3],process.argv[5]);
}
