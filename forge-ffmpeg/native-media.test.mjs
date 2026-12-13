// Must run in the actual Linux certification image, not against a hosted service.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {runMediaCommand} from './media-command.mjs';
assert.equal(process.platform,'linux','Use the Linux certification image');
const sandbox='/app/forge-media-sandbox';
test('both native executables match the exact supported runtime contract',async()=>{
  const contract=JSON.parse(await readFile(new URL('./runtime-contract.json',import.meta.url),'utf8'));
  for(const command of ['ffmpeg','ffprobe']){
    const result=await runMediaCommand(command,['-version'],2000);
    assert.equal(result.stdout.split('\n')[0].split(' ')[2],contract.version);
  }
});
test('native environment carries model configuration without caller credentials',async()=>{
  process.env.FORGE_FFMPEG_WORKER_SERVICE_TOKEN_CURRENT='synthetic-native-env-token-000000000000001';
  const result=await runMediaCommand('python',['-c','import os,json; print(json.dumps(sorted(os.environ)))'],2000);
  const names=JSON.parse(result.stdout);
  assert(names.includes('FORGE_SEGMENTATION_MODEL_PATH'));
  assert(!names.some(n=>n.includes('TOKEN')||n.includes('SECRET')||n.includes('KEY')));
});
test('native deadlines, output limits and descendant pipes close within bounds',{timeout:8000},async()=>{
  for(const [source,status] of [
    ['import time; time.sleep(30)',504],
    ["print('x'*600000)",413],
    ["import sys; print('x'*300000,file=sys.stderr)",413],
    ["import subprocess,sys,time; subprocess.Popen([sys.executable,'-c','import time; time.sleep(30)']); time.sleep(30)",504],
  ]){
    const start=performance.now();
    await assert.rejects(runMediaCommand('python',['-c',source],300),e=>e.statusCode===status);
    assert(performance.now()-start<3000,'Process group/pipes failed to close');
  }
});
test('native network denial survives exec and descendants without privileges',()=>{
  const result=spawnSync(sandbox,['python','-c',`
import errno, socket, subprocess, sys
for family in (socket.AF_INET,socket.AF_INET6,socket.AF_UNIX):
 try: socket.socket(family,socket.SOCK_STREAM)
 except OSError as e: assert e.errno==errno.EPERM
 else: raise AssertionError('socket creation allowed')
assert 'NoNewPrivs:\\t1' in open('/proc/self/status').read()
subprocess.run([sys.executable,'-c',"import socket,errno;\\ntry: socket.socket()\\nexcept OSError as e: assert e.errno==errno.EPERM\\nelse: raise AssertionError('descendant socket allowed')"],check=True)
print('network creation denied in parent and descendant')
`],{encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/network creation denied/);
});
test('actual protected routes preserve media and reject inert indirection before native processing',async()=>{
  process.env.FORGE_FFMPEG_DISABLE_LISTEN='1';
  process.env.BACKGROUND_EFFECT_TIMEOUT_MS='20000';
  process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT='synthetic-local-media-certification-token-0001';
  const {server}=await import('./server.mjs');
  const dir=await mkdtemp(path.join(os.tmpdir(),'forge-media-cert-'));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const endpoint=`http://127.0.0.1:${server.address().port}`;
  const send=(route,body,name='ignored.m3u8')=>fetch(endpoint+route,{method:'POST',headers:{authorization:`Bearer ${process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT}`,'x-file-name':name},body});
  try{
    const file=path.join(dir,'control.mp4');
    const generated=spawnSync('/usr/bin/ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=64x64:r=30:d=0.4','-f','lavfi','-i','sine=frequency=440:duration=0.4','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest','-y',file],{encoding:'utf8',timeout:15000});
    assert.equal(generated.status,0,generated.stderr);
    const media=await readFile(file);
    const version=await fetch(endpoint+'/ffmpeg/version',{headers:{authorization:`Bearer ${process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT}`}});
    assert.equal(version.status,200);
    const runtime=await version.json();assert.equal(runtime.ffmpeg.version,'6.1.6');
    const probe=await send('/probe/media',media);assert.equal(probe.status,200,await probe.clone().text());
    const inspected=await probe.json();assert.equal(inspected.inspection.width,64);assert.equal(inspected.inspection.has_audio,true);
    const audio=await send('/transcode/wav',media);assert.equal(audio.status,200,await audio.clone().text());
    const wav=Buffer.from(await audio.arrayBuffer());assert.equal(wav.subarray(8,12).toString(),'WAVE');
    // Canonical media inspection remains video-only; do not weaken it for WAV.
    const waveProbe=await send('/probe/media',wav,'control.mp4');assert.equal(waveProbe.status,500);
    const poster=await send('/derive/poster',media);assert.equal(poster.status,200,await poster.clone().text());assert.equal((await poster.arrayBuffer()).byteLength>0,true);
    const webmFile=path.join(dir,'control.webm');
    const webm=spawnSync('/usr/bin/ffmpeg',['-v','error','-i',file,'-c:v','libvpx-vp9','-c:a','libopus',webmFile],{timeout:15000});
    assert.equal(webm.status,0,webm.stderr.toString());
    for(const route of ['/probe/media','/transcode/wav']){
      const response=await send(route,await readFile(webmFile),'control.mp4');assert.equal(response.status,200,await response.clone().text());await response.arrayBuffer();
    }
    const png=spawnSync('/usr/bin/ffmpeg',['-v','error','-f','lavfi','-i','color=c=green:s=64x64','-frames:v','1','-vcodec','png','-f','image2pipe','pipe:1'],{timeout:15000});
    assert.equal(png.status,0,png.stderr.toString());
    const rendered=await send('/render/background-effect',JSON.stringify({
      source_base64:media.toString('base64'),audio_master_base64:wav.toString('base64'),replacement_asset_base64:png.stdout.toString('base64'),
      plan:{effect_kind:'replacement_image',settings_v1:{},export_authority:{model_sha256:process.env.FORGE_SEGMENTATION_MODEL_SHA256,
        failure_policy:'fail_closed',confidence_threshold:0.5,frame_policy:{fps:30}}},
    }));
    assert.equal(rendered.status,200,await rendered.clone().text());
    const renderProbe=await send('/probe/media',Buffer.from(await rendered.arrayBuffer()));assert.equal(renderProbe.status,200);assert.equal((await renderProbe.json()).inspection.has_audio,true);
    for(const route of ['/probe/media','/transcode/wav','/derive/poster']){
      const denied=await send(route,Buffer.from('#EXTM3U\n#EXT-X-VERSION:3\n'),'control.mp4');assert.equal(denied.status,415);
    }
    const renderDenied=await send('/render/background-effect',JSON.stringify({plan:{},source_base64:Buffer.from('inert unsupported source').toString('base64')}));assert.equal(renderDenied.status,415);
    const anonymous=await fetch(endpoint+'/probe/media',{method:'POST',body:media});assert.equal(anonymous.status,401);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
});
