// Synthetic media only. An isolated instance per concurrency level.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import ts from '../apps/nursery/node_modules/typescript/lib/typescript.js';
const client=ts.transpileModule(readFileSync('apps/nursery/server/forge-ffmpeg-client.ts','utf8'),
 {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const code=client+`
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
const token=randomBytes(32).toString('hex');
process.env.FORGE_FFMPEG_DISABLE_LISTEN='1';
process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT=token;
process.env.FORGE_FFMPEG_ASR_ONLY='1';
const {server}=await import('/app/server.mjs');
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const client={baseUrl:'http://127.0.0.1:'+server.address().port,callerId:'netlify',serviceToken:token,timeoutMs:15000,maxAttempts:1,retryDelayMs:0};
const sample=Buffer.alloc(38444);
sample.write('RIFF');sample.writeUInt32LE(38436,4);sample.write('WAVEfmt ',8);
sample.writeUInt32LE(16,16);sample.writeUInt16LE(1,20);sample.writeUInt16LE(1,22);
sample.writeUInt32LE(16000,24);sample.writeUInt32LE(32000,28);sample.writeUInt16LE(2,32);
sample.writeUInt16LE(16,34);sample.write('data',36);sample.writeUInt32LE(38400,40);
for(let i=44;i<sample.length;i+=2)sample.writeInt16LE(Math.round(5000*Math.sin(i/12)),i);
const input={sourceBytes:sample,sourceFilename:'tone.wav',contentType:'audio/wav'};
try{
 await assert.rejects(transcodeToWavWithForgeFfmpeg({...input,client:{...client,serviceToken:'invalid'}}));
 const streams=Number(process.argv[2]),cycles=Number(process.argv[3]),time=[],rejected=[];
 const start=performance.now();
 await Promise.all(Array.from({length:streams},async(_,index)=>{
  for(let i=0;i<cycles;i++){
   const at=start+i*1200+(i>=3?index*1200/streams:0);
   await new Promise(r=>setTimeout(r,Math.max(0,at-performance.now())));
   try{
    const out=await transcodeToWavWithForgeFfmpeg({...input,client});
    assert.equal(Buffer.from(out.audioBytes).readUInt32LE(24),48000);
    time.push(Math.round(performance.now()-at));
   }catch(e){if(!/429|rate.limit|concurrency limit|request limit|capacity|busy/i.test(e.message))throw e;rejected.push(i);}
  }
 }));
 time.sort((a,b)=>a-b);
 assert.ok(time.length);
 console.log(JSON.stringify({streams,cycles,processed:time.length,rejected:rejected.length,staggeredRejected:rejected.filter(i=>i>=3).length,p95ms:time[Math.floor(time.length*.95)]}));
}finally{server.close();}
`;
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:150000}).trim();
if(docker(['info','--format','{{.OSType}}'])!=='linux'||process.env.DOCKER_HOST)throw Error('Local Linux engine required');
const image=docker(['image','inspect','forge-ffmpeg-anvil:bounded-470','--format','{{.Id}}']);
for(const n of [1,2,3])console.log(docker(['run','--rm','-i','--pull=never','--network=none','--cap-drop=ALL',
 '--security-opt=no-new-privileges','--read-only','--tmpfs','/tmp:rw,noexec,nosuid,size=128m','--memory=512m','--cpus=1',
 '--entrypoint','node',image,'--input-type=module','-',String(n),'53'],code).split('\n').at(-1));
