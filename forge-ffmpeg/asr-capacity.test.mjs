// Run explicitly inside the isolated Linux image. No microphone or paid provider.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

const token = randomBytes(32).toString('hex');
Object.assign(process.env, {
  FORGE_FFMPEG_DISABLE_LISTEN:'1', FORGE_FFMPEG_ASR_ONLY:'1',
  FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT:token,
});
const {server} = await import('./server.mjs');
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base = 'http://127.0.0.1:'+server.address().port;
const metric = file=>readFileSync('/sys/fs/cgroup/'+file,'utf8');
const cpu = ()=>Number(metric('cpu.stat').match(/usage_usec (\d+)/)[1]);
const opus = ms=>execFileSync('/usr/bin/ffmpeg',['-v','error','-f','lavfi','-i',
  'sine=frequency=440:duration='+ms/1000,'-c:a','libopus','-f','webm','pipe:1']);
const send = async (body,path='/transcode/wav',key=token)=>{
  const r=await fetch(base+path,{method:'POST',headers:{authorization:'Bearer '+key},body});
  const data=Buffer.from(await r.arrayBuffer());
  if(r.ok) {
    assert.equal(data.readUInt32LE(24),48000);
    assert.ok(data.length<=196608);
    assert.equal(data.toString('ascii',8,12),'WAVE');
  }
  return r.status;
};
try {
  const sample=opus(700);
  assert.equal(await send(sample,'/transcode/wav','invalid'),401);
  assert.equal(await send(sample,'/render/studio-rack'),404);
  assert.equal(await send(opus(2100)),413);
  assert.equal(await send(Buffer.alloc(524289)),413);
  const burst=await Promise.all([send(sample),send(sample),send(sample)]);
  assert.ok(burst.includes(429) && burst.includes(200));
  assert.equal(await send(sample),200);
  console.log('ASR_PROBE',JSON.stringify({burst,recovered:true}));
  for (const [rpm,ms] of [[33,1800],[50,1200],[86,700]]) {
    const body=opus(ms),latencies=[];
    const start=performance.now(),before=cpu();
    let inFlight=0,peak=0,peakMemory=0;
    const monitor=setInterval(()=>{peakMemory=Math.max(peakMemory,Number(metric('memory.current')));},50);
    const jobs=[];
    try {
      for(let i=0;i<rpm;i++) {
        await delay(Math.max(0,start+i*60000/rpm-performance.now()));
        peak=Math.max(peak,++inFlight);
        const began=performance.now();
        jobs.push(send(body).then(status=>{
          latencies.push(performance.now()-began);
          return status;
        }).finally(()=>{inFlight--;}));
      }
      const statuses=await Promise.all(jobs);
      await delay(Math.max(0,start+60000-performance.now()));
      latencies.sort((a,b)=>a-b);
      console.log('ASR_MINUTE',JSON.stringify({rpm,ms,passed:statuses.filter(x=>x===200).length,
        elapsedMs:Math.round(performance.now()-start),peakInFlight:peak,
        medianMs:Math.round(latencies[Math.floor(rpm/2)]),p95Ms:Math.round(latencies[Math.ceil(.95*rpm)-1]),
        maxMs:Math.round(latencies.at(-1)),cpuSeconds:(cpu()-before)/1e6,peakMemoryBytes:peakMemory}));
      assert.ok(statuses.every(x=>x===200));
    } finally { clearInterval(monitor); }
  }
} finally { server.close(); }
