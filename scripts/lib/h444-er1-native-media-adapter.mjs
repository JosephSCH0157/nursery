// Adapter-only, SYNTHETIC media proof. The caller owns the exact isolated
// container, private Docker transport, absolute window and final removal.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
  NATIVE_MEDIA_IMAGE, NATIVE_MEDIA_SOURCES, NATIVE_MEDIA_MAX_BYTES,
  nativeBrandGenerationRecipe, nativeNetworkDenialRecipe, nativeBrandProbeRequest,
  validateNativeBrandProbeObservation,
} from './h444-er1-native-media.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const cleanEnv={PATH:'/usr/local/bin:/usr/bin:/bin',LANG:'C.UTF-8'};
const CLEAN_EXEC=['/usr/bin/env','-i','PATH='+cleanEnv.PATH,'LANG='+cleanEnv.LANG,'node','--input-type=module','-e'];
const INPUT=`const chunks=[];for await(const c of process.stdin)chunks.push(c);const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));`;
const HASH_SCRIPT=`import fs from 'node:fs';import crypto from 'node:crypto';${INPUT}
const digest=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const sourceHashes=Object.fromEntries(input.sources.map(p=>[p,digest(p)]));
console.log(JSON.stringify({sourceHashes,binaryHashes:{ffmpeg:digest('/usr/bin/ffmpeg'),ffprobe:digest('/usr/bin/ffprobe'),sandbox:digest('/app/forge-media-sandbox')}}));`;
const COMMAND_SCRIPT=`import {spawnSync} from 'node:child_process';${INPUT}
const r=spawnSync(input.executable,input.args,{env:input.environment,encoding:'utf8',timeout:input.timeoutMs,maxBuffer:131072,stdio:['ignore','pipe','pipe']});
console.log(JSON.stringify({exitCode:r.status,stdout:r.stdout??'',stderr:r.stderr??'',failed:!!r.error}));`;
const READ_SCRIPT=`import fs from 'node:fs';${INPUT}
const stat=fs.statSync(input.path);if(!stat.isFile()||stat.size<12||stat.size>100000)throw Error('bounded synthetic media required');
console.log(JSON.stringify({base64:fs.readFileSync(input.path).toString('base64')}));`;
const HTTP_SCRIPT=`import http from 'node:http';${INPUT}
const bytes=Buffer.from(input.base64??'','base64');const headers={...input.headers};if(input.token)headers.authorization='Bearer '+input.token;
const result=await new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port:8080,path:input.path,method:input.method,headers},res=>{const parts=[];let length=0;res.on('data',part=>{length+=part.length;if(length>16384){req.destroy(Error('bounded response exceeded'));return;}parts.push(part);});res.on('end',()=>resolve({status:res.statusCode,base64:Buffer.concat(parts).toString('base64')}));res.on('error',reject);});req.setTimeout(10000,()=>req.destroy(Error('native media request timeout')));req.on('error',reject);req.end(bytes);});console.log(JSON.stringify(result));`;
// This file receives no secret. Its bounded child receives the fresh local-only
// token solely through stdin -> a closed process environment, never argv/file.
export const NATIVE_MEDIA_START_SCRIPT=`import {spawn} from 'node:child_process';${INPUT}
const remaining=Date.parse(input.dispatchBefore)-Date.now();if(!(remaining>0&&remaining<=25*60000))throw Error('native media window closed');
const childProgram="const {server}=await import('/app/server.mjs');setTimeout(()=>{server.close(()=>process.exit(124));setTimeout(()=>process.exit(124),500).unref();},"+remaining+");";
const child=spawn(process.execPath,['--input-type=module','-e',childProgram],{env:{PATH:'/usr/local/bin:/usr/bin:/bin',LANG:'C.UTF-8',HOST:'127.0.0.1',PORT:'8080',MAX_INPUT_BYTES:'100000',MAX_PROBE_INPUT_BYTES:'100000',MAX_PROBE_DURATION_MS:'1000',FFMPEG_TIMEOUT_MS:'8000',MAX_CONCURRENT_PROBES:'2',FORGE_FFMPEG_WORKER_SERVICE_TOKEN_CURRENT:input.token},stdio:'ignore'});
await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();console.log(JSON.stringify({pid:child.pid,dispatchBefore:input.dispatchBefore}));`;
const PREPARE_SCRIPT=`import fs from 'node:fs';${INPUT}
fs.mkdirSync(input.directory,{mode:0o700});fs.writeFileSync(input.directory+'/start.mjs',input.script,{mode:0o600,flag:'wx'});console.log(JSON.stringify({prepared:true}));`;

function parse(raw){assert.ok(typeof raw==='string'||Buffer.isBuffer(raw),'private_docker_stdout_required');assert.ok(Buffer.byteLength(raw)<=262144,'bounded_media_adapter_output');return JSON.parse(String(raw).trim());}
function commandResult(raw){const r=parse(raw);assert.deepEqual(Object.keys(r).sort(),['exitCode','failed','stderr','stdout']);assert.equal(r.failed,false,'native_media_command_failed');assert.equal(r.exitCode,0,'native_media_command_rejected');assert.equal(typeof r.stdout,'string');assert.equal(r.stderr,'','native_media_command_stderr');return {exitCode:r.exitCode,stdout:r.stdout,stderr:r.stderr};}
function response(raw){const r=parse(raw);assert.deepEqual(Object.keys(r).sort(),['base64','status']);assert.ok(Number.isInteger(r.status)&&typeof r.base64==='string'&&r.base64.length<=22000,'bounded_native_response');const body=Buffer.from(r.base64,'base64');assert.equal(body.toString('base64'),r.base64,'canonical_response_base64');return {status:r.status,body};}

/** No resources are created here. docker is the caller's reviewed fixed-local
 * transport. Every dispatch has guard/cutoff checks and a finite client timeout.
 * Any exception is HOLD; do not retry start or provider requests automatically. */
export async function prepareSyntheticNativeMedia({docker,guard,containerId,operationId,freshServiceToken,dispatchBefore}) {
  assert.equal(typeof docker,'function');assert.equal(typeof guard,'function');
  assert.match(containerId??'',/^[a-f0-9]{64}$/,'exact_owned_media_container');
  assert.ok(typeof freshServiceToken==='string'&&/^[a-f0-9]{64,128}$/.test(freshServiceToken),'fresh_local_media_token_required');
  const recipe=nativeBrandGenerationRecipe(operationId),cutoff=Date.parse(dispatchBefore);
  const check=()=>{guard();assert.ok(Number.isFinite(cutoff)&&Date.now()<cutoff&&cutoff-Date.now()<=25*60000,'absolute_media_dispatch_window');};
  const call=async(args,input,timeout=15000)=>{check();const result=await docker(args,{input:input===undefined?undefined:JSON.stringify(input),timeout:Math.max(1,Math.min(timeout,cutoff-Date.now())),maxBuffer:262144});check();return result;};
  const exec=(script,input,timeout)=>call(['exec','-i',containerId,...CLEAN_EXEC,script],input,timeout);
  const image=String(await call(['inspect','--format={{json .Image}}',containerId],undefined,5000)).trim();
  assert.equal(JSON.parse(image),NATIVE_MEDIA_IMAGE,'actual_cached_media_image_changed');
  const hashes=parse(await exec(HASH_SCRIPT,{sources:Object.keys(NATIVE_MEDIA_SOURCES)},5000));
  assert.deepEqual(Object.keys(hashes).sort(),['binaryHashes','sourceHashes']);
  assert.deepEqual(Object.keys(hashes.sourceHashes).sort(),Object.keys(NATIVE_MEDIA_SOURCES).sort());
  for(const [file,pins]of Object.entries(NATIVE_MEDIA_SOURCES))assert.ok(pins.includes(hashes.sourceHashes[file]),'media_source_changed:'+file);
  assert.deepEqual(Object.keys(hashes.binaryHashes).sort(),['ffmpeg','ffprobe','sandbox']);
  for(const digest of Object.values(hashes.binaryHashes))assert.match(digest,/^[a-f0-9]{64}$/);
  const prepared=parse(await exec(PREPARE_SCRIPT,{directory:recipe.directory,script:NATIVE_MEDIA_START_SCRIPT},5000));assert.deepEqual(prepared,{prepared:true});
  // Exact task directory was created above. The token is input only.
  const started=parse(await call(['exec','-i',containerId,...CLEAN_EXEC.slice(0,-2),recipe.directory+'/start.mjs'],{token:freshServiceToken,dispatchBefore},5000));
  assert.deepEqual(Object.keys(started).sort(),['dispatchBefore','pid']);assert.ok(Number.isSafeInteger(started.pid)&&started.pid>1);assert.equal(started.dispatchBefore,dispatchBefore);
  const run=async r=>commandResult(await exec(COMMAND_SCRIPT,r,r.timeoutMs+2000));
  await run(recipe);
  const encoded=parse(await exec(READ_SCRIPT,{path:recipe.output},5000));assert.deepEqual(Object.keys(encoded),['base64']);
  assert.ok(typeof encoded.base64==='string'&&encoded.base64.length<=Math.ceil(NATIVE_MEDIA_MAX_BYTES/3)*4);
  const brandBody=Buffer.from(encoded.base64,'base64');assert.equal(brandBody.toString('base64'),encoded.base64,'canonical_generated_base64');nativeBrandProbeRequest(brandBody);
  const networkRecipe=nativeNetworkDenialRecipe();
  const networkProof=await run(networkRecipe);
  const ffprobeVersion=await run({executable:'/app/forge-media-sandbox',args:['ffprobe','-version'],environment:cleanEnv,timeoutMs:8000});
  const http=async(method,path,bytes,authenticated,headers={})=>response(await exec(HTTP_SCRIPT,{method,path,base64:bytes.toString('base64'),headers,...(authenticated?{token:freshServiceToken}:{})},12000));
  // The initial native generation provides bounded startup time. No retries of
  // protected requests are made; an unavailable server stops this proof.
  const versionResponse=await http('GET','/ffmpeg/version',Buffer.alloc(0),true);
  const expected={containerId,imageId:NATIVE_MEDIA_IMAGE,ffmpegSha256:hashes.binaryHashes.ffmpeg,ffprobeSha256:hashes.binaryHashes.ffprobe,sandboxSha256:hashes.binaryHashes.sandbox};
  const receipts=[];
  const nativeProbe=async bytes=>{
    check();const request=nativeBrandProbeRequest(bytes);
    // Keep the protected route's unauthorized behavior in every receipt.
    const anonymousResponse=await http(request.method,request.path,bytes,false,request.headers);
    const probeResponse=await http(request.method,request.path,bytes,true,request.headers);
    const result=validateNativeBrandProbeObservation(bytes,{schema:'forge.h444-er1-native-media-observation.v1',evidenceKind:'synthetic-native-only',containerId,imageId:NATIVE_MEDIA_IMAGE,
      sourceHashes:hashes.sourceHashes,binaryHashes:hashes.binaryHashes,request,versionResponse,ffprobeVersion,anonymousResponse,probeResponse,networkProof,networkChallengeSha256:networkRecipe.challengeSha256},expected);
    receipts.push(result.receipt);return result;
  };
  const generationProof=await nativeProbe(brandBody);
  return {brandBody,contentType:'video/mp4',nativeProbe,generationProof,receipts,
    startup:{pid:started.pid,dispatchBefore,startScriptSha256:sha(NATIVE_MEDIA_START_SCRIPT),sourceHashes:hashes.sourceHashes,binaryHashes:hashes.binaryHashes},
    resourcesOwnedByCaller:true,authenticBodyRead:false,certified:false};
}
