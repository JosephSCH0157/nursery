import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';

let sequence=0;
async function load(fakeSpawn){
  const key='__H444_SQL_FAULT_'+(++sequence);globalThis[key]=fakeSpawn;
  const needle="import {spawn} from 'node:child_process';";
  let source=readFileSync('scripts/lib/h444-er1-native-sql-transport.mjs','utf8');
  assert.equal(source.split(needle).length,2,'reviewed spawn boundary changed');
  source=source.replace(needle,`const spawn=globalThis[${JSON.stringify(key)}];`);
  try{return await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));}finally{delete globalThis[key];}
}
function childFixture(kill){
  const child=new EventEmitter();child.pid=44444;child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.killCalls=0;child.unreferenced=false;child.kill=()=>{child.killCalls++;return kill(child);};child.unref=()=>{child.unreferenced=true;};
  return child;
}
const options=()=>({containerId:'a'.repeat(64),operationId:'00000000-0000-4000-8000-000000000001',notBefore:new Date(Date.now()-1000).toISOString(),
  dispatchBefore:new Date(Date.now()+600000).toISOString(),expiresAt:new Date(Date.now()+900000).toISOString(),guard:()=>{},env:{}});

test('actual launch wiring bounds an overflow/kill stall and retains unconfirmed ownership',async()=>{
  const child=childFixture(()=>false),{createNativeSqlTransport}=await load(()=>child),transport=createNativeSqlTransport(options());
  const before=Date.now(),outcome=transport.sql('select UNIT_SYNTHETIC_ONLY');
  // No child process is created. Trigger the real registered output handler.
  child.stdout.emit('data',Buffer.alloc(4*1024*1024+1,120));
  await assert.rejects(outcome,/native_SQL_child_termination_unverified/);assert.ok(Date.now()-before<2000,'post-kill completion must be bounded');
  assert.equal(child.killCalls,1);assert.equal(child.unreferenced,true);assert.ok(child.stdin.destroyed&&child.stdout.destroyed&&child.stderr.destroyed);
  const closeBefore=Date.now();await assert.rejects(transport.close(),/native_SQL_children_cleanup_unverified/);assert.ok(Date.now()-closeBefore<500,'close must not await a second unbounded result');
  assert.equal(child.killCalls,1,'termination is idempotent');
  // A later observed close discharges ownership; it never changes failed SQL.
  child.emit('close',0);await transport.close();
});
test('post-spawn error rejects SQL while retaining the child until bounded cleanup or real close',async()=>{
  const child=childFixture(()=>{throw Error('UNIT_KILL_DENIED');}),{createNativeSqlTransport}=await load(()=>child),transport=createNativeSqlTransport(options());
  const outcome=transport.sql('select UNIT_SYNTHETIC_ONLY');child.emit('error',Error('UNIT_POST_SPAWN_ERROR'));
  await assert.rejects(outcome,/UNIT_POST_SPAWN_ERROR/);
  const before=Date.now();await assert.rejects(transport.close(),/native_SQL_children_cleanup_unverified/);assert.ok(Date.now()-before<2000);
  assert.equal(child.killCalls,1);assert.equal(child.unreferenced,true);
  child.emit('close',1);await transport.close();
});
test('overflow remains a failure when termination races an exit code zero',async()=>{
  for(const [stream,limit,reason]of [['stdout',4*1024*1024,'stdout'],['stderr',64*1024,'stderr']]){
    const child=childFixture(c=>{queueMicrotask(()=>c.emit('close',0));return true;}),{createNativeSqlTransport}=await load(()=>child),transport=createNativeSqlTransport(options());
    const outcome=transport.sql('select UNIT_SYNTHETIC_ONLY');child[stream].emit('data',Buffer.alloc(limit+1,120));
    await assert.rejects(outcome,new RegExp('native_SQL_'+reason+'_limit'));await transport.close();assert.equal(child.killCalls,1);
  }
});
test('real launch outcome parser preserves expected native SQLSTATE and discharges only observed close',async()=>{
  let argumentsSeen;
  const child=childFixture(()=>false),{createNativeSqlTransport}=await load((exe,args,settings)=>{argumentsSeen={exe,args,settings};return child;}),transport=createNativeSqlTransport(options());
  const outcome=transport.sql('select UNIT_SYNTHETIC_ONLY');child.stderr.emit('data',Buffer.from('ERROR:  PF001\n'));child.emit('close',1);
  await assert.rejects(outcome,error=>error.sqlState==='PF001');await transport.close();assert.equal(child.killCalls,0);
  assert.equal(argumentsSeen.exe,'docker');assert.equal(argumentsSeen.args[0],'--host=npipe:////./pipe/dockerDesktopLinuxEngine');assert.ok(argumentsSeen.args.includes('VERBOSITY=sqlstate'));
  assert.deepEqual(argumentsSeen.settings.env,{});assert.equal(argumentsSeen.settings.windowsHide,true);
});

test('concurrent workers send a distinct COMMIT after unterminated SELECTs and trailing comments',async()=>{
  for(const statement of ["select jsonb_build_object('accepted',true)","select jsonb_build_object('accepted',true);","select jsonb_build_object('accepted',true) -- SYNTHETIC trailing comment"]){
    const children=[],inputs=[];
    const {createNativeSqlTransport}=await load(()=>{
      const index=children.length,child=childFixture(()=>false);children.push(child);inputs[index]='';
      child.stdin.on('data',chunk=>{
        inputs[index]+=chunk.toString();
        if(index===0&&inputs[index].includes('ER1_LOCKED'))child.stdout.emit('data',Buffer.from('ER1_LOCKED\n'));
      });
      child.stdin.on('finish',()=>queueMicrotask(()=>{
        if(index===1||index===2)child.stdout.emit('data',Buffer.from(JSON.stringify({backendPid:50000+index,accepted:true})+'\n'));
        else if(index>2){
          const rows=[1,2].map(worker=>({pid:50000+worker,application_name:/application_name='([^']+)'/.exec(inputs[worker])[1],wait_event_type:'Lock',wait_event:'advisory'}));
          child.stdout.emit('data',Buffer.from(JSON.stringify(rows)+'\n'));
        }
        child.emit('close',0);
      }));
      return child;
    });
    const transport=createNativeSqlTransport(options());
    const result=await transport.concurrentSql([{sql:statement},{sql:statement}],{barrierKey:'synthetic-commit-framing'});
    await transport.close();assert.equal(result.outputs.length,2);
    for(const index of [1,2]){
      assert.ok(inputs[index].endsWith(statement+'\n;\ncommit;\n'),'worker SQL must terminate before the transaction command');
      assert.equal(children[index].killCalls,0);
    }
  }
});
