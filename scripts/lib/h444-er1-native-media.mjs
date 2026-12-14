// Pure recipes/receipt validation for locally generated SYNTHETIC brand media.
// No process, HTTP, filesystem, credential or authentic-body implementation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

// Cached source-built production stage for the reviewed5cddf21b runtime.
// Its actual contract, sources, binaries and protected routes remain mandatory
// native assertions. The earlier apt-runtime image is preserved as evidence.
export const NATIVE_MEDIA_IMAGE = 'sha256:1e3e3ea4ac3940d1d8b7310abfdb23f8da06a381aa06e0e804f0802efe4e424c';
export const NATIVE_MEDIA_VERSION = '6.1.6';
export const NATIVE_MEDIA_SOURCE_SHA256 = 'd4fcb164028dd3beee5d92c0ac72e46aac6973c75ea12dc14de07bf8f407370a';
export const NATIVE_MEDIA_MAX_BYTES = 100000;
// Exact reviewed Git LF and checkout CRLF variants only. The observed variant is
// retained in the receipt; content is never broadly normalized or ignored.
export const NATIVE_MEDIA_SOURCES = Object.freeze({
  '/app/runtime-contract.json': ['8da5576187bf06428ad8f6fe194f91a0e97e0f45d5e0c64c63c1d57286de2dd0','8b356938656d3786a90fb78664cc755fcc5e669d4abe6c70c7cb688dab398963'],
  '/app/server.mjs': ['e7cf0f4dbe57e5d027f31a5ce0274535f9e49dab5e47c2bd62dd050075507622','9b7a998485eb47225cd7791ee59fe46f483b65e6a7e2c4022355932f01f19ee4'],
  '/app/media-command.mjs': ['5edc2e32791b1fb30cf617edf5873ec47dee93c5d65f0ee59ccae3d7ce589df2','3a30f18b968b79e845d782f927372d0560e83172d57a543692ddc20fb783fb19'],
  '/app/media-input.mjs': ['ad2aefa27707dc01145177f1f83fabdf4287aefaf9e0fb43735f5dfa5c49be8d','99efbf2268c4181b5cb22d52a738c98be89c7f44087e94767256cfdd6fcdb218'],
  '/app/media-probe.mjs': ['89fd74a102df051ecf79dd7e45815b732d0d433e4867953ce64a0cab9984f1e5','6bcaa95daebde3f998e850092058e468e6ef21a237dfe26860c22fff1493171a'],
});
for (const pins of Object.values(NATIVE_MEDIA_SOURCES)) Object.freeze(pins);
export const NATIVE_SANDBOX_SOURCE_SHA256 = '6cd5921663737fb75d4cc40387dcfb2859ef11386ea3c9a3e822c3c3be36efcb';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = (value,name) => assert.match(value ?? '', /^[a-f0-9]{64}$/, name);
const exact = (value,keys,name) => {
  assert.ok(value && Object.getPrototypeOf(value) === Object.prototype, name);
  assert.deepEqual(Reflect.ownKeys(value).sort(), [...keys].sort(), name);
};
const cleanEnvironment = Object.freeze({PATH:'/usr/local/bin:/usr/bin:/bin',LANG:'C.UTF-8'});

/** No execution occurs here. Caller creates the exact task-only directory in
 * reviewed tmpfs, invokes these args without a shell, then reads bounded bytes. */
export function nativeBrandGenerationRecipe(operationId) {
  assert.match(operationId ?? '', /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
  const directory = '/tmp/forge-er1-native-' + operationId, output = directory + '/brand.mp4';
  return {schema:'forge.h444-er1-synthetic-media-recipe.v1',imageId:NATIVE_MEDIA_IMAGE,
    directory,output,executable:'/app/forge-media-sandbox',environment:cleanEnvironment,
    args:['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-threads','1','-filter_threads','1',
      '-f','lavfi','-i','color=c=blue:s=64x64:r=30:d=0.5',
      '-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=0.5',
      '-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','ultrafast','-tune','zerolatency',
      '-threads:v','1','-pix_fmt','yuv420p','-c:a','aac','-b:a','32k','-ar','48000','-ac','1',
      '-shortest','-t','0.5','-movflags','+faststart','-fs',String(NATIVE_MEDIA_MAX_BYTES),'-f','mp4','-y',output],
    timeoutMs:15000,maxBytes:NATIVE_MEDIA_MAX_BYTES,contentType:'video/mp4',
    expected:{width:64,height:64,durationMsMin:400,durationMsMax:650,hasAudio:true},
    syntheticOnly:true,executionPerformed:false,certified:false};
}

const PYTHON_NETWORK_PROBE = `import errno,json,os,socket
def probe():
 errors={}
 for name,family in [('inet',socket.AF_INET),('inet6',socket.AF_INET6),('unix',socket.AF_UNIX)]:
  try:
   s=socket.socket(family,socket.SOCK_STREAM)
  except OSError as e:
   assert e.errno==errno.EPERM
   errors[name]=e.errno
  else:
   s.close()
   raise AssertionError('native socket unexpectedly permitted')
 status={line.split(':',1)[0]:line.split(':',1)[1].strip() for line in open('/proc/self/status') if ':' in line}
 return {'socketErrnos':errors,'noNewPrivs':int(status['NoNewPrivs']),'seccomp':int(status['Seccomp']),'forbiddenEnvironmentNames':sorted(k for k in os.environ if any(x in k for x in ('TOKEN','SECRET','KEY','PASSWORD')))}
`;
export const NATIVE_NETWORK_CHALLENGE = PYTHON_NETWORK_PROBE + `
import subprocess,sys
parent=probe()
child=json.loads(subprocess.check_output([sys.executable,'-c',${JSON.stringify(PYTHON_NETWORK_PROBE + '\nprint(json.dumps(probe()))')}],text=True,timeout=3))
print(json.dumps({'schema':'forge.h444-er1-native-network-denial.v1','parent':parent,'child':child}))
`;

export function nativeNetworkDenialRecipe() {
  return {executable:'/app/forge-media-sandbox',args:['python','-c',NATIVE_NETWORK_CHALLENGE],
    environment:cleanEnvironment,timeoutMs:10000,maxStdoutBytes:8192,maxStderrBytes:8192,
    challengeSha256:sha(NATIVE_NETWORK_CHALLENGE),syntheticOnly:true,executionPerformed:false};
}

export function nativeBrandProbeRequest(bytes) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length >= 12 && bytes.length <= NATIVE_MEDIA_MAX_BYTES, 'bounded_synthetic_mp4');
  assert.equal(bytes.subarray(4,8).toString('ascii'),'ftyp','generated_mp4_container');
  return {method:'POST',path:'/probe/media',caller:'worker',
    headers:{'content-type':'video/mp4','content-length':String(bytes.length),'x-forge-brand-inspection':'1'},
    inputSha256:sha(bytes),inputBytes:bytes.length};
}

function response(value,name) {
  exact(value,['status','body'],name);
  assert.ok(Number.isInteger(value.status) && Buffer.isBuffer(value.body) && value.body.length<=16384, name);
  const payload=JSON.parse(value.body.toString('utf8'));
  return payload;
}
function command(value,name,maxBytes=8192) {
  exact(value,['exitCode','stdout','stderr'],name);
  assert.equal(value.exitCode,0,name);
  assert.ok(typeof value.stdout==='string' && Buffer.byteLength(value.stdout)<=maxBytes,name);
  assert.ok(typeof value.stderr==='string' && value.stderr.length===0,name);
}
function denial(proof,name) {
  exact(proof,['socketErrnos','noNewPrivs','seccomp','forbiddenEnvironmentNames'],name);
  assert.deepEqual(proof.socketErrnos,{inet:1,inet6:1,unix:1},'all_socket_families_EPERM');
  assert.equal(proof.noNewPrivs,1,'native_no_new_privileges');assert.equal(proof.seccomp,2,'native_seccomp_filter');
  assert.deepEqual(proof.forbiddenEnvironmentNames,[],'native_environment_contains_no_credentials');
}

/** Validates actual caller-collected native observations. Hashes/JSON are not
 * independent authentication; the reviewed runner must bind these to its exact
 * owned image/container, request bytes, protected HTTP calls and native exec. */
export function validateNativeBrandProbeObservation(bytes,observation,expected) {
  exact(expected,['containerId','imageId','ffmpegSha256','ffprobeSha256','sandboxSha256'],'expected_native_bindings');
  assert.match(expected.containerId,/^[a-f0-9]{64}$/);assert.equal(expected.imageId,NATIVE_MEDIA_IMAGE);
  for(const field of ['ffmpegSha256','ffprobeSha256','sandboxSha256']) digest(expected[field],field);
  exact(observation,['schema','evidenceKind','containerId','imageId','sourceHashes','binaryHashes',
    'request','versionResponse','ffprobeVersion','anonymousResponse','probeResponse','networkProof','networkChallengeSha256'],'native_observation');
  assert.equal(observation.schema,'forge.h444-er1-native-media-observation.v1');
  assert.equal(observation.evidenceKind,'synthetic-native-only');
  assert.equal(observation.containerId,expected.containerId);assert.equal(observation.imageId,expected.imageId);
  exact(observation.sourceHashes,Object.keys(NATIVE_MEDIA_SOURCES),'exact_runtime_source_inventory');
  for(const [path,pins]of Object.entries(NATIVE_MEDIA_SOURCES)) assert.ok(pins.includes(observation.sourceHashes[path]),'runtime_source_changed:'+path);
  assert.deepEqual(observation.binaryHashes,{ffmpeg:expected.ffmpegSha256,ffprobe:expected.ffprobeSha256,sandbox:expected.sandboxSha256},'runtime_binary_binding');
  const request=nativeBrandProbeRequest(bytes);assert.deepEqual(observation.request,request,'actual_probe_request_binding');
  const runtime=response(observation.versionResponse,'protected_version_response');
  assert.equal(observation.versionResponse.status,200);exact(runtime,['ok','service','ffmpeg'],'runtime_response_fields');
  assert.equal(runtime.ok,true);assert.equal(runtime.service,'forge-ffmpeg');
  exact(runtime.ffmpeg,['version','source_sha256','first_line','lines'],'runtime_ffmpeg_fields');
  assert.equal(runtime.ffmpeg.version,NATIVE_MEDIA_VERSION);assert.equal(runtime.ffmpeg.source_sha256,NATIVE_MEDIA_SOURCE_SHA256);
  assert.ok(Array.isArray(runtime.ffmpeg.lines) && runtime.ffmpeg.lines.length>0 && runtime.ffmpeg.lines.every(line=>typeof line==='string'&&line.length<=4096));
  assert.equal(runtime.ffmpeg.first_line,runtime.ffmpeg.lines[0]);assert.match(runtime.ffmpeg.first_line,/^ffmpeg version 6\.1\.6 /);
  command(observation.ffprobeVersion,'sandboxed_ffprobe_version');assert.match(observation.ffprobeVersion.stdout,/^ffprobe version 6\.1\.6 /);
  const anonymous=response(observation.anonymousResponse,'anonymous_probe_response');
  assert.equal(observation.anonymousResponse.status,401,'protected_route_must_reject_unauthenticated_input');
  assert.equal(anonymous.ok,false);assert.equal(anonymous.error?.message,'Service authentication required.');
  const probed=response(observation.probeResponse,'protected_probe_response');
  assert.equal(observation.probeResponse.status,200);exact(probed,['ok','inspection'],'probe_response_fields');assert.equal(probed.ok,true);
  exact(probed.inspection,['width','height','duration_ms','has_audio','implementation'],'inspection_fields');
  assert.equal(probed.inspection.width,64);assert.equal(probed.inspection.height,64);assert.equal(probed.inspection.has_audio,true);
  assert.equal(probed.inspection.implementation,'forge-ffprobe-json-v1');
  assert.ok(Number.isSafeInteger(probed.inspection.duration_ms) && probed.inspection.duration_ms>=400 && probed.inspection.duration_ms<=650,'synthetic_half_second_duration');
  command(observation.networkProof,'sandbox_network_challenge');
  assert.equal(observation.networkChallengeSha256,sha(NATIVE_NETWORK_CHALLENGE),'exact_network_challenge');
  const network=JSON.parse(observation.networkProof.stdout);
  exact(network,['schema','parent','child'],'native_network_receipt_fields');
  assert.equal(network.schema,'forge.h444-er1-native-network-denial.v1');denial(network.parent,'native_parent');denial(network.child,'native_descendant');
  const receipt={schema:'forge.h444-er1-native-brand-proof.v1',imageId:observation.imageId,
    containerId:observation.containerId,inputSha256:request.inputSha256,inputBytes:request.inputBytes,
    sourceHashes:observation.sourceHashes,binaryHashes:observation.binaryHashes,
    protectedVersionSha256:sha(observation.versionResponse.body),protectedProbeSha256:sha(observation.probeResponse.body),
    anonymousDenialSha256:sha(observation.anonymousResponse.body),networkProofSha256:sha(observation.networkProof.stdout),
    networkChallengeSha256:observation.networkChallengeSha256,inspection:probed.inspection,
    syntheticOnly:true,certified:false};
  return {sha256:request.inputSha256,bytes:request.inputBytes,width:64,height:64,
    durationMs:probed.inspection.duration_ms,hasAudio:true,sandboxReceiptSha256:sha(JSON.stringify(receipt)),
    receipt,certified:false};
}
