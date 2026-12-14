import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {prepareSyntheticNativeMedia,NATIVE_MEDIA_START_SCRIPT} from './lib/h444-er1-native-media-adapter.mjs';
import {NATIVE_MEDIA_IMAGE,NATIVE_MEDIA_SOURCES,NATIVE_MEDIA_SOURCE_SHA256} from './lib/h444-er1-native-media.mjs';
const containerId='a'.repeat(64),operationId='00000000-0000-4000-8000-000000000001',token='b'.repeat(64);
const brandBody=Buffer.from('000000186674797069736F6D0000000069736F6D','hex');
const denial={socketErrnos:{inet:1,inet6:1,unix:1},noNewPrivs:1,seccomp:2,forbiddenEnvironmentNames:[]};
const sourceHashes=Object.fromEntries(Object.entries(NATIVE_MEDIA_SOURCES).map(([path,pins])=>[path,pins[0]]));
const body=payload=>Buffer.from(JSON.stringify(payload)).toString('base64');
function fixture(overrides={}){
  const calls=[];let guards=0;
  const docker=async(args,settings)=>{
    const input=settings.input===undefined?undefined:JSON.parse(settings.input);calls.push({args,settings,input});
    assert.ok(settings.timeout>0&&settings.timeout<=17000);assert.equal(settings.maxBuffer,262144);
    if(overrides.call)return overrides.call({args,settings,input,calls});
    if(args[0]==='inspect')return JSON.stringify(NATIVE_MEDIA_IMAGE);
    if(input.sources)return JSON.stringify({sourceHashes,binaryHashes:{ffmpeg:'1'.repeat(64),ffprobe:'2'.repeat(64),sandbox:'3'.repeat(64)}});
    if(input.script)return JSON.stringify({prepared:true});
    if(args.at(-1).endsWith('/start.mjs'))return JSON.stringify({pid:42,dispatchBefore:input.dispatchBefore});
    if(input.path&&!input.method)return JSON.stringify({base64:brandBody.toString('base64')});
    if(input.executable){
      let stdout='';if(input.args[0]==='python')stdout=JSON.stringify({schema:'forge.h444-er1-native-network-denial.v1',parent:denial,child:denial});
      if(input.args[0]==='ffprobe')stdout='ffprobe version 6.1.6 Copyright';
      return JSON.stringify({exitCode:0,stdout,stderr:'',failed:false});
    }
    if(input.method){
      if(input.path==='/ffmpeg/version')return JSON.stringify({status:200,base64:body({ok:true,service:'forge-ffmpeg',ffmpeg:{version:'6.1.6',source_sha256:NATIVE_MEDIA_SOURCE_SHA256,first_line:'ffmpeg version 6.1.6 Copyright',lines:['ffmpeg version 6.1.6 Copyright']}})});
      if(!input.token)return JSON.stringify({status:401,base64:body({ok:false,error:{message:'Service authentication required.'}})});
      return JSON.stringify({status:200,base64:body({ok:true,inspection:{width:64,height:64,duration_ms:500,has_audio:true,implementation:'forge-ffprobe-json-v1'}})});
    }
    throw Error('unexpected synthetic adapter call');
  };
  return {calls,guards:()=>guards,options:{docker,guard:()=>{guards++;if(overrides.guard)overrides.guard(guards);},containerId,operationId,freshServiceToken:token,dispatchBefore:new Date(Date.now()+600000).toISOString()}};
}
test('synthetic callback exercise binds image, sources, real-byte request and private token input',async()=>{
  const f=fixture(),result=await prepareSyntheticNativeMedia(f.options);
  assert.deepEqual(result.brandBody,brandBody);assert.equal(result.contentType,'video/mp4');assert.equal(result.certified,false);assert.equal(result.authenticBodyRead,false);
  assert.equal(result.receipts.length,1);assert.equal(result.generationProof.sha256,createHash('sha256').update(brandBody).digest('hex'));
  for(const call of f.calls){assert.ok(!JSON.stringify(call.args).includes(token),'token must never be an argument');if(call.args[0]==='exec'){assert.equal(call.args[2],containerId);assert.deepEqual(call.args.slice(3,7),['/usr/bin/env','-i','PATH=/usr/local/bin:/usr/bin:/bin','LANG=C.UTF-8']);}}
  assert.ok(!NATIVE_MEDIA_START_SCRIPT.includes(token));assert.ok(f.guards()>=f.calls.length*2);
  const start=f.calls.find(call=>call.args.at(-1).endsWith('/start.mjs'));assert.deepEqual(start.input,{token,dispatchBefore:f.options.dispatchBefore});
  const hashes=f.calls.find(call=>call.input?.sources);assert.match(hashes.args.at(-1),/digest\('\/usr\/bin\/ffmpeg'\)/);assert.match(hashes.args.at(-1),/digest\('\/usr\/bin\/ffprobe'\)/);
  await result.nativeProbe(Buffer.from(brandBody));assert.equal(result.receipts.length,2);
  const requests=f.calls.filter(call=>call.input?.method==='POST');assert.equal(requests.length,4);assert.ok(requests.every(call=>Buffer.from(call.input.base64,'base64').equals(brandBody)));
});
test('wrong target image stops before writing task script or receiving a secret',async()=>{
  const f=fixture({call:()=>JSON.stringify('sha256:'+'f'.repeat(64))});
  await assert.rejects(prepareSyntheticNativeMedia(f.options),/actual_cached_media_image_changed/);assert.equal(f.calls.length,1);assert.equal(f.calls[0].input,undefined);
});
test('unknown source hash fails before server startup',async()=>{
  const f=fixture({call:({args,input})=>args[0]==='inspect'?JSON.stringify(NATIVE_MEDIA_IMAGE):JSON.stringify({sourceHashes:{...sourceHashes,'/app/server.mjs':'f'.repeat(64)},binaryHashes:{ffmpeg:'1'.repeat(64),ffprobe:'2'.repeat(64),sandbox:'3'.repeat(64)}})});
  await assert.rejects(prepareSyntheticNativeMedia(f.options),/media_source_changed/);assert.equal(f.calls.length,2);
});
test('closed guard and expired absolute window dispatch nothing',async()=>{
  const f=fixture({guard:()=>{throw Error('isolation_hold');}});await assert.rejects(prepareSyntheticNativeMedia(f.options),/isolation_hold/);assert.equal(f.calls.length,0);
  const expired=fixture();expired.options.dispatchBefore=new Date(Date.now()-1000).toISOString();await assert.rejects(prepareSyntheticNativeMedia(expired.options),/absolute_media_dispatch_window/);assert.equal(expired.calls.length,0);
});
test('guard is rechecked after callback, stopping before any subsequent command',async()=>{
  const f=fixture({guard:n=>{if(n===2)throw Error('target_changed');}});await assert.rejects(prepareSyntheticNativeMedia(f.options),/target_changed/);assert.equal(f.calls.length,1);
});
test('all dispatches use immutable exact target and only stdin holds credentials',async()=>{
  const f=fixture();await prepareSyntheticNativeMedia(f.options);
  assert.ok(f.calls.every(call=>call.args.includes(containerId)));assert.ok(f.calls.every(call=>!call.args.includes('-e')||!call.args.some(arg=>arg.startsWith('FORGE_FFMPEG_'))));
  assert.match(NATIVE_MEDIA_START_SCRIPT,/stdio:'ignore'/);assert.match(NATIVE_MEDIA_START_SCRIPT,/remaining<=25\*60000/);
  assert.doesNotMatch(NATIVE_MEDIA_START_SCRIPT,/writeFile|console\.log\(.*token/);
});
test('malformed or unbounded native output stops the proof without retry',async()=>{
  const f=fixture({call:()=>'{broken'});await assert.rejects(prepareSyntheticNativeMedia(f.options));assert.equal(f.calls.length,1);
  const large=fixture({call:()=> 'x'.repeat(262145)});await assert.rejects(prepareSyntheticNativeMedia(large.options));assert.equal(large.calls.length,1);
});
test('invalid synthetic token and task identity are rejected before callbacks',async()=>{
  for(const changed of [{freshServiceToken:'real token with spaces'},{containerId:'task-name'},{operationId:'../unsafe'}]){
    const f=fixture();await assert.rejects(prepareSyntheticNativeMedia({...f.options,...changed}));assert.equal(f.calls.length,0);
  }
});
test('all generated Node programs parse without executing container commands',async()=>{
  const f=fixture();await prepareSyntheticNativeMedia(f.options);
  const programs=[NATIVE_MEDIA_START_SCRIPT,...f.calls.filter(call=>call.args.at(-2)==='-e').map(call=>call.args.at(-1))];
  for(const program of new Set(programs)){
    const result=spawnSync(process.execPath,['--check','--input-type=module'],{input:program,encoding:'utf8',timeout:5000});
    assert.equal(result.status,0,result.stderr);assert.equal(result.error,undefined);
  }
});
