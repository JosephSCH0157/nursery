import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {HANDOFF_PROCESS_SCRIPT} from './test-h444-er1-inspection-handoff-native.mjs';

const PS='C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe';
const sha=b=>createHash('sha256').update(b).digest('hex');
const windowsOnly={skip:process.platform!=='win32'?'Native Windows process-metadata proof':false};
function environment(){const v=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));v.PATH='C:/WINDOWS/System32';return v;}
function query(ids){const started=Date.now(),r=spawnSync(PS,['-NoLogo','-NoProfile','-NonInteractive','-Command',HANDOFF_PROCESS_SCRIPT],{input:JSON.stringify({ids}),encoding:'utf8',windowsHide:true,env:environment(),timeout:10000,maxBuffer:131072});return {...r,elapsedMs:Date.now()-started};}
function successful(r){assert.equal(r.error,undefined);assert.equal(r.signal,null);assert.equal(r.status,0);assert.equal(r.stderr,'');assert.ok(r.elapsedMs<10000);const v=JSON.parse(r.stdout);assert.equal(v.schema,'forge.h444-er1-exact-process-metadata.v1');assert.ok(Array.isArray(v.rows));return v;}

test('the unchanged ten-second bound covers 21 actual closed children and distinguishes a live owned child',windowsOnly,async t=>{
 assert.equal(sha(readFileSync(PS)),'95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961');
 assert.equal(sha(readFileSync(process.execPath)),'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0');
 const closed=[];
 for(let n=0;n<21;n++){const r=spawnSync(process.execPath,['-e','process.exit(0)'],{windowsHide:true,env:environment(),timeout:10000,maxBuffer:1024});assert.equal(r.error,undefined);assert.equal(r.status,0);assert.equal(r.signal,null);assert.ok(r.pid>0);closed.push(r.pid);}
 assert.equal(new Set(closed).size,21);
 const batch=query(closed);assert.deepEqual(successful(batch).rows,[]);
 const child=spawn(process.execPath,['-e',"process.stdout.write('READY\\n');process.stdin.resume();process.stdin.once('end',()=>process.exit(0));"],{windowsHide:true,env:environment(),stdio:['pipe','pipe','pipe']});
 let stderrBytes=0,killRequested=false,readyDone=false,rejectReady;child.stderr.on('data',b=>{stderrBytes+=b.length});child.stdin.on('error',()=>{});
 const actualClose=new Promise(yes=>child.once('close',(code,signal)=>yes({actualClose:true,code,signal})));
 const ready=new Promise((yes,no)=>{rejectReady=no;child.once('error',no);child.once('close',()=>{if(!readyDone)no(Error('owned_child_closed_before_READY'))});child.stdout.once('data',b=>{try{assert.equal(b.toString(),'READY\n');readyDone=true;yes()}catch(e){no(e)}})});
 const stop=()=>{if(!killRequested){killRequested=true;child.kill()}};
 const timer=setTimeout(()=>{rejectReady(Error('owned_child_READY_deadline'));stop()},15000);
 async function closeWithin(ms){let handle;try{return await Promise.race([actualClose,new Promise(yes=>{handle=setTimeout(()=>yes({actualClose:false,code:null,signal:null}),ms)})])}finally{clearTimeout(handle)}}
 try{
  await ready;
  const live=successful(query([child.pid]));assert.equal(live.rows.length,1);assert.equal(live.rows[0].pid,child.pid);assert.equal(live.rows[0].parentPid,process.pid);assert.equal(resolve(live.rows[0].imagePath).toLowerCase(),resolve(process.execPath).toLowerCase());assert.ok(Number.isFinite(Date.parse(live.rows[0].birthAt)));
 }finally{child.stdin.end();let ended=await closeWithin(1000);if(!ended.actualClose){stop();ended=await closeWithin(1000)}clearTimeout(timer);if(!ended.actualClose){child.stdin.destroy();child.stdout.destroy();child.stderr.destroy();child.unref()}assert.equal(ended.actualClose,true);assert.equal(ended.code,0);assert.equal(ended.signal,null);assert.equal(killRequested,false);assert.equal(stderrBytes,0);}
 const final=query([...closed,child.pid]);assert.deepEqual(successful(final).rows,[]);
 t.diagnostic(JSON.stringify({closedOwnedChildren:22,firstBatchMs:batch.elapsedMs,finalBatchMs:final.elapsedMs,unchangedTimeoutMs:10000,authenticSourceRead:false}));
});

test('invalid PID sets fail before an observation can be used',windowsOnly,()=>{
 for(const ids of [[],[0],[-1],[1.5],['1'],[2147483648],Array.from({length:101},(_,n)=>n+1)]){const r=query(ids);assert.equal(r.error,undefined);assert.equal(r.signal,null);assert.equal(r.status,1);assert.equal(r.stdout,'');assert.match(r.stderr,/metadata/);}
});
