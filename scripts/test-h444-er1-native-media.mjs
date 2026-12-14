// Unit fixtures below are synthetic observations, not actual FFmpeg/HTTP proof.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {NATIVE_MEDIA_IMAGE,NATIVE_MEDIA_SOURCE_SHA256,NATIVE_MEDIA_SOURCES,NATIVE_NETWORK_CHALLENGE,
  nativeBrandGenerationRecipe,nativeNetworkDenialRecipe,nativeBrandProbeRequest,
  validateNativeBrandProbeObservation} from './lib/h444-er1-native-media.mjs';

const h=n=>String(n).repeat(64),sha=b=>createHash('sha256').update(b).digest('hex');
const response=(status,value)=>({status,body:Buffer.from(JSON.stringify(value))});
const bytes=Buffer.alloc(32);bytes.writeUInt32BE(24,0);bytes.write('ftyp',4,'ascii');
const stage=()=>({socketErrnos:{inet:1,inet6:1,unix:1},noNewPrivs:1,seccomp:2,forbiddenEnvironmentNames:[]});
function fixture() {
  const expected={containerId:'a'.repeat(64),imageId:NATIVE_MEDIA_IMAGE,ffmpegSha256:h(1),ffprobeSha256:h(2),sandboxSha256:h(3)};
  const observation={schema:'forge.h444-er1-native-media-observation.v1',evidenceKind:'synthetic-native-only',
    containerId:expected.containerId,imageId:NATIVE_MEDIA_IMAGE,
    sourceHashes:Object.fromEntries(Object.entries(NATIVE_MEDIA_SOURCES).map(([p,pins])=>[p,pins[0]])),
    binaryHashes:{ffmpeg:h(1),ffprobe:h(2),sandbox:h(3)},request:nativeBrandProbeRequest(bytes),
    versionResponse:response(200,{ok:true,service:'forge-ffmpeg',ffmpeg:{version:'6.1.6',source_sha256:NATIVE_MEDIA_SOURCE_SHA256,
      first_line:'ffmpeg version 6.1.6 test-build',lines:['ffmpeg version 6.1.6 test-build']}}),
    ffprobeVersion:{exitCode:0,stdout:'ffprobe version 6.1.6 test-build\n',stderr:''},
    anonymousResponse:response(401,{ok:false,error:{message:'Service authentication required.'}}),
    probeResponse:response(200,{ok:true,inspection:{width:64,height:64,duration_ms:500,has_audio:true,implementation:'forge-ffprobe-json-v1'}}),
    networkProof:{exitCode:0,stdout:JSON.stringify({schema:'forge.h444-er1-native-network-denial.v1',parent:stage(),child:stage()}),stderr:''},
    networkChallengeSha256:sha(NATIVE_NETWORK_CHALLENGE)};
  return{expected,observation};
}

test('bounded recipe uses existing sandbox, deterministic local sources and reviewed cached image',()=>{
  const recipe=nativeBrandGenerationRecipe('00000000-0000-4000-8000-000000000001');
  assert.equal(recipe.imageId,NATIVE_MEDIA_IMAGE);assert.equal(recipe.executable,'/app/forge-media-sandbox');
  assert.equal(recipe.args[0],'ffmpeg');assert.equal(recipe.contentType,'video/mp4');assert.equal(recipe.maxBytes,100000);
  assert.deepEqual(recipe.environment,{PATH:'/usr/local/bin:/usr/bin:/bin',LANG:'C.UTF-8'});
  assert.ok(recipe.args.includes('color=c=blue:s=64x64:r=30:d=0.5'));
  assert.ok(recipe.args.includes('sine=frequency=440:sample_rate=48000:duration=0.5'));
  for(const token of ['libx264','aac','yuv420p','+faststart','100000'])assert.ok(recipe.args.includes(token));
  assert.equal(recipe.args.at(-1),recipe.output);assert.match(recipe.output,/^\/tmp\/forge-er1-native-[a-f0-9-]+\/brand\.mp4$/);
  assert.equal(recipe.certified,false);assert.equal(recipe.executionPerformed,false);
  assert.throws(()=>nativeBrandGenerationRecipe('../../host'));
});

test('network recipe tests inherited socket denial with no credentials or process execution in the module',()=>{
  const recipe=nativeNetworkDenialRecipe();assert.equal(recipe.executable,'/app/forge-media-sandbox');
  assert.deepEqual(recipe.args.slice(0,2),['python','-c']);assert.equal(recipe.args[2],NATIVE_NETWORK_CHALLENGE);
  assert.equal(recipe.challengeSha256,sha(NATIVE_NETWORK_CHALLENGE));
  for(const token of ['socket.AF_INET','socket.AF_INET6','socket.AF_UNIX','errno.EPERM','NoNewPrivs','Seccomp','subprocess.check_output'])assert.ok(NATIVE_NETWORK_CHALLENGE.includes(token));
  const line=NATIVE_NETWORK_CHALLENGE.split('\n').find(x=>x.startsWith('child=json.loads'));
  const encoded=line.slice(line.indexOf("[sys.executable,'-c',")+"[sys.executable,'-c',".length,line.indexOf('],text=True'));
  const childSource=JSON.parse(encoded);
  assert.ok(childSource.includes('\nprint(json.dumps(probe()))'),'child source includes a real newline');
  assert.doesNotMatch(childSource,/\\nprint/);
  assert.equal(recipe.executionPerformed,false);
});

test('source pins are immutable exact LF/CRLF variants with no wildcard normalization',()=>{
  assert.ok(Object.isFrozen(NATIVE_MEDIA_SOURCES));
  for(const pins of Object.values(NATIVE_MEDIA_SOURCES)){
    assert.equal(pins.length,2);assert.ok(Object.isFrozen(pins));
    for(const pin of pins)assert.match(pin,/^[a-f0-9]{64}$/);
    assert.throws(()=>pins.push('unreviewed'));
  }
});

test('validated observation binds actual input size/hash, protected route and sandbox receipts without certifying recovery',()=>{
  const {expected,observation}=fixture(),result=validateNativeBrandProbeObservation(bytes,observation,expected);
  assert.equal(result.sha256,sha(bytes));assert.equal(result.bytes,32);assert.equal(result.width,64);assert.equal(result.height,64);
  assert.equal(result.durationMs,500);assert.equal(result.hasAudio,true);assert.equal(result.certified,false);
  assert.match(result.sandboxReceiptSha256,/^[a-f0-9]{64}$/);assert.equal(result.receipt.syntheticOnly,true);
  assert.equal(result.receipt.inputSha256,sha(bytes));
});

test('version/source/binary/container mismatches fail closed',()=>{
  for(const mutate of [o=>o.containerId='b'.repeat(64),o=>o.imageId='sha256:'+h(9),
    o=>o.sourceHashes['/app/server.mjs']=h(9),o=>delete o.sourceHashes['/app/media-command.mjs'],
    o=>o.binaryHashes.sandbox=h(9),o=>o.ffprobeVersion.stdout='ffprobe version 5.1.9\n',
    o=>o.versionResponse=response(200,{ok:true,service:'forge-ffmpeg',ffmpeg:{version:'5.1.9',source_sha256:h(9),first_line:'ffmpeg version 5.1.9 ',lines:['ffmpeg version 5.1.9 ']}})]){
    const {expected,observation}=fixture();mutate(observation);
    assert.throws(()=>validateNativeBrandProbeObservation(bytes,observation,expected));
  }
});

test('request bytes and protected brand headers are exact and cannot leak an authorization token into receipts',()=>{
  for(const mutate of [o=>o.request.inputSha256=h(9),o=>o.request.inputBytes=33,
    o=>o.request.path='/probe/other',o=>o.request.headers['x-forge-brand-inspection']='0',
    o=>o.request.headers.authorization='Bearer target-only-secret']){
    const {expected,observation}=fixture();mutate(observation);
    assert.throws(()=>validateNativeBrandProbeObservation(bytes,observation,expected),/actual_probe_request_binding/);
  }
  assert.throws(()=>nativeBrandProbeRequest(Buffer.alloc(100001)));
  assert.throws(()=>nativeBrandProbeRequest(Buffer.from('RIFF0000WAVEinvalid')));
});

test('HTTP failure and unprotected or unconfigured service cannot become a successful native proof',()=>{
  for(const mutate of [o=>o.probeResponse=response(500,{ok:false,error:{message:'probe failed'}}),
    o=>o.versionResponse=response(401,{ok:false}),o=>o.anonymousResponse=response(200,{ok:true}),
    o=>o.anonymousResponse=response(503,{ok:false,error:{message:'unconfigured'}})]){
    const {expected,observation}=fixture();mutate(observation);
    assert.throws(()=>validateNativeBrandProbeObservation(bytes,observation,expected));
  }
});

test('canonical dimensions/audio/duration/implementation cannot be fabricated from incomplete probe response',()=>{
  for(const change of [{width:65},{height:0},{has_audio:false},{duration_ms:1000},{duration_ms:NaN},{implementation:'other'}]){
    const {expected,observation}=fixture();const value=JSON.parse(observation.probeResponse.body);
    observation.probeResponse=response(200,{...value,inspection:{...value.inspection,...change}});
    assert.throws(()=>validateNativeBrandProbeObservation(bytes,observation,expected));
  }
});

test('native network denial requires EPERM for all parent and descendant socket families plus enforced kernel state',()=>{
  for(const mutate of [p=>p.parent.socketErrnos.inet=0,p=>delete p.parent.socketErrnos.unix,
    p=>p.child.socketErrnos.inet6=13,p=>p.parent.noNewPrivs=0,p=>p.child.seccomp=0,
    p=>p.parent.forbiddenEnvironmentNames=['FORGE_TOKEN']]){
    const {expected,observation}=fixture(),value=JSON.parse(observation.networkProof.stdout);mutate(value);
    observation.networkProof.stdout=JSON.stringify(value);
    assert.throws(()=>validateNativeBrandProbeObservation(bytes,observation,expected));
  }
  for(const mutate of [o=>o.networkProof.exitCode=78,o=>o.networkProof.stderr='sandbox unavailable',o=>o.networkChallengeSha256=h(9)]){
    const {expected,observation}=fixture();mutate(observation);assert.throws(()=>validateNativeBrandProbeObservation(bytes,observation,expected));
  }
});
