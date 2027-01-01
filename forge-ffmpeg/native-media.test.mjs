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
    const extended = path.join(dir,'long-audio.mp4');
    const longer = spawnSync('/usr/bin/ffmpeg',['-v','error','-i',file,'-f','lavfi','-i','sine=frequency=440:duration=1','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-y',extended],{encoding:'utf8',timeout:15000});
    assert.equal(longer.status,0,longer.stderr);
    const longProbe = await send('/probe/media',await readFile(extended));
    assert.equal(longProbe.status,200);
    const {inspection} = await longProbe.json();
    assert.equal(inspection.video_duration_ms,400);
    assert.ok(inspection.duration_ms>=1000);
    const audio=await send('/transcode/wav',media);assert.equal(audio.status,200,await audio.clone().text());
    const wav=Buffer.from(await audio.arrayBuffer());assert.equal(wav.subarray(8,12).toString(),'WAVE');
    // Canonical media inspection remains video-only; do not weaken it for WAV.
    const audioOnly=await send('/transcode/wav',wav);
    assert.equal(audioOnly.status,200,await audioOnly.clone().text());
    await audioOnly.arrayBuffer();
    const live=spawnSync('/usr/bin/ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:duration=1','-c:a','libopus','-f','webm','pipe:1'],{timeout:15000});
    assert.equal(live.status,0,live.stderr.toString());
    const normalized=await send('/transcode/wav',live.stdout);
    assert.equal(normalized.status,200,await normalized.clone().text());
    const pcm=Buffer.from(await normalized.arrayBuffer());
    assert.equal(pcm.readUInt32LE(24),48000);
    assert.equal(pcm.readUInt32LE(pcm.indexOf('data')+4),96000);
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
    // Exercise the production binary upload, WebM timestamps and a real
    // registered-format overlay through the same protected endpoint.
    const video = await readFile(webmFile);
    const parts = [video, wav, Buffer.alloc(0), png.stdout];
    const header = Buffer.from(JSON.stringify({
      plan: {effect_kind:'blur', settings_v1:{blur_px:14,edge_feather_px:3,subject_expansion_px:5,temporal_smoothing:0.25},
        export_authority:{model_sha256:process.env.FORGE_SEGMENTATION_MODEL_SHA256,
          failure_policy:'fail_closed',confidence_threshold:0.35,frame_policy:{fps:30}}},
      timeline: {images:[true], clips:[{start:0,end:12,offset:0,asset:-1}],
        layers:[{asset:0, start:3, end:9, offset:0, rect:[0,0,50,50]}]},
      lengths:parts.map(part => part.length),
    }));
    const prefix=Buffer.alloc(4);
    prefix.writeUInt32BE(header.length);
    const body=Buffer.concat([prefix,header,...parts]);
    const sendBinary=data=>fetch(endpoint+'/render/background-effect',{method:'POST',headers:{
      authorization:'Bearer '+process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT,
      'content-type':'application/vnd.forge.background-v1',
    },body:data});
    const truncated=await sendBinary(body.subarray(0,-1));
    assert.equal(truncated.status,400);
    const renderDenied=await send('/render/background-effect',JSON.stringify({plan:{},source_base64:Buffer.from('inert unsupported source').toString('base64')}));assert.equal(renderDenied.status,415);
    // A new group of protected renders uses its own real rate window.
    await new Promise(resolve=>setTimeout(resolve,60050));
    for (const [kind, settings] of [["wash",{dim_amount:.9,desaturate_amount:1}],
      ["replacement_solid",{replacement_color:"#ff0000"}],["replacement_image",{fit:"cover"}]]) {
      await new Promise(resolve=>setTimeout(resolve,200));
      const description = JSON.parse(header);
      description.plan.effect_kind=kind;
      delete description.plan.settings_v1.blur_px;
      Object.assign(description.plan.settings_v1,settings);
      const inputs=[...parts];
      if(kind==="wash"){
        const twoShots=path.join(dir,'two-shots.mp4');
        const camera=spawnSync('/usr/bin/ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=64x64:r=30:d=0.3',
          '-f','lavfi','-i','color=blue:s=64x64:r=30:d=0.3','-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0',
          '-c:v','libx264','-threads:v','1',twoShots],{timeout:15000});
        assert.equal(camera.status,0,camera.stderr.toString());
        inputs[0]=await readFile(twoShots);
        description.timeline.clips=[{start:0,end:9,offset:0,asset:-1},{start:9,end:12,offset:15,asset:-1}];
        description.timeline.blends=[{start:3,end:9,offset:9}];
      }
      if(kind==="replacement_image") inputs[2]=png.stdout;
      description.lengths=inputs.map(p=>p.length);
      const json=Buffer.from(JSON.stringify(description)), size=Buffer.alloc(4);
      size.writeUInt32BE(json.length);
      const result=await sendBinary(Buffer.concat([size,json,...inputs]));
      if(result.status!==200) assert.fail(await result.text());
      const decoded=spawnSync('/usr/bin/ffmpeg',['-v','error','-f','mov','-i','pipe:0','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
        {input:Buffer.from(await result.arrayBuffer()),timeout:15000});
      assert.equal(decoded.status,0);
      assert.equal(decoded.stdout.length,12*64*64*3);
      const [r,g,b]=decoded.stdout.subarray((64*50+50)*3);
      assert.ok(kind==="wash" ? Math.max(r,g,b)<55 : kind==="replacement_solid" ? r>g && r>b : g>r && g>b,kind+" "+[r,g,b]);
    }
    await new Promise(resolve=>setTimeout(resolve,200));
    const binary=await sendBinary(body);
    if (binary.status !== 200) assert.fail(await binary.text());
    const proof=JSON.parse(Buffer.from(binary.headers.get('x-forge-render-evidence'),'base64url'));
    assert.equal(proof.frame_count,12);
    const pixels=spawnSync('/usr/bin/ffmpeg',['-v','error','-f','mov','-i','pipe:0','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
      {input:Buffer.from(await binary.arrayBuffer()),timeout:15000});
    assert.equal(pixels.status,0,pixels.stderr.toString());
    assert.equal(pixels.stdout.length,12*64*64*3);
    for(let i=0;i<12;i++){
      const offset=(i*64*64+16*64+16)*3;
      assert.equal(pixels.stdout[offset+1]>pixels.stdout[offset+2],i>=3 && i<9);
    }
    const ordinary = Buffer.from(JSON.stringify({plan:{effect_kind:"none"},
      timeline:{audioMix:"program",images:[],clips:[{start:0,end:12,offset:0,asset:-1}],layers:[]},
      lengths:[video.length,wav.length,0]}));
    const size=Buffer.alloc(4);
    size.writeUInt32BE(ordinary.length);
    const payload=Buffer.concat([size,ordinary,video,wav]);
    let presenter = await sendBinary(payload);
    // The previous streamed response can finish before its sandbox cleanup.
    for(let attempt=0; presenter.status===429 && attempt<10; attempt++){
      assert.equal((await presenter.json()).error.message,"Route concurrency limit reached.");
      await new Promise(resolve=>setTimeout(resolve,50));
      presenter=await sendBinary(payload);
    }
    if (presenter.status !== 200) assert.fail(await presenter.text());
    const plainProof=JSON.parse(Buffer.from(presenter.headers.get('x-forge-render-evidence'),'base64url'));
    assert.equal(plainProof.frame_count,12);
    assert.equal(plainProof.kernel,5);
    assert.equal(plainProof.model_sha256,null);
    const decoded=spawnSync('/usr/bin/ffmpeg',['-v','error','-f','mov','-i','pipe:0','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
      {input:Buffer.from(await presenter.arrayBuffer()),timeout:15000});
    assert.equal(decoded.status,0,decoded.stderr.toString());
    assert.equal(decoded.stdout.length,12*64*64*3);
    assert.ok(decoded.stdout[2]>200);
    const anonymous=await fetch(endpoint+'/probe/media',{method:'POST',body:media});assert.equal(anonymous.status,401);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
});
