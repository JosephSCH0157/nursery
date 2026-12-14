import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeSqlArguments,createNativeSqlTransport,terminateNativeSqlChild} from './lib/h444-er1-native-sql-transport.mjs';
import {spawn} from 'node:child_process';
const containerId='a'.repeat(64),operationId='00000000-0000-4000-8000-000000000001';
const options=()=>({containerId,operationId,notBefore:new Date(Date.now()-1000).toISOString(),dispatchBefore:new Date(Date.now()+600000).toISOString(),
  expiresAt:new Date(Date.now()+900000).toISOString(),guard:()=>{},env:{}});
test('unconfirmed kill or inherited open pipes are bounded and never called terminated',async()=>{
  let destroyed=0,unreferenced=false;
  const child={kill:()=>false,unref:()=>{unreferenced=true;},stdin:{destroy:()=>destroyed++},stdout:{destroy:()=>destroyed++},stderr:{destroy:()=>destroyed++}};
  const before=Date.now();const confirmed=await terminateNativeSqlChild(child,new Promise(()=>{}),{timeoutMs:50});
  assert.equal(confirmed,false);assert.equal(destroyed,3);assert.equal(unreferenced,true);assert.ok(Date.now()-before<1000);
});
test('kill exception remains an unconfirmed bounded cleanup outcome',async()=>{
  const child={kill:()=>{throw Error('fixture kill denied');},unref:()=>{}};
  assert.equal(await terminateNativeSqlChild(child,new Promise(()=>{}),{timeoutMs:50}),false);
});
test('actual task-owned child close is separately observed after termination',async()=>{
  const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  const closed=new Promise(resolve=>child.once('close',resolve));
  assert.equal(await terminateNativeSqlChild(child,closed),true);
  assert.ok(child.exitCode!==null||child.signalCode!==null,'actual closed process records exit status or termination signal');
});
test('SQL transport accepts only fixed local endpoint, exact target ID and reviewed login',()=>{
  const args=nativeSqlArguments(containerId);
  assert.equal(args[0],'--host=npipe:////./pipe/dockerDesktopLinuxEngine');
  assert.equal(args[3],containerId);assert.ok(args.includes('VERBOSITY=sqlstate'));
  for(const id of ['tcp://outside:2375','database-name',containerId+';whoami'])assert.throws(()=>nativeSqlArguments(id));
  for(const user of ['root','postgres;whoami','supabase_admin'])assert.throws(()=>nativeSqlArguments(containerId,user));
});
test('expired dispatch and failed outer guard stop before process creation',async()=>{
  const expired=createNativeSqlTransport({...options(),dispatchBefore:new Date(Date.now()-100).toISOString()});
  await assert.rejects(expired.sql('select 1'),/dispatch_closed/);await expired.close();
  const guarded=createNativeSqlTransport({...options(),guard:()=>{throw Error('isolation_hold');}});
  await assert.rejects(guarded.sql('select 1'),/isolation_hold/);await guarded.close();
});
test('oversize or empty SQL does not reach a process',async()=>{
  const transport=createNativeSqlTransport(options());
  for(const text of ['',null,'x'.repeat(2*1024*1024+1)])await assert.rejects(transport.sql(text),/bounded_SQL_text/);
  await transport.close();
});
test('unreviewed process environments and missing cleanup reserve fail before launch',()=>{
  for(const key of ['DOCKER_CONTEXT','PGPASSWORD','SUPABASE_ACCESS_TOKEN'])assert.throws(()=>createNativeSqlTransport({...options(),env:{[key]:'fixture'}}),/closed_SQL_process_environment/);
  assert.throws(()=>createNativeSqlTransport({...options(),expiresAt:new Date(Date.now()+600100).toISOString()}),/cleanup_reserve/);
});
test('barrier requires exactly two bounded statements and owns transaction framing',async()=>{
  const transport=createNativeSqlTransport(options());
  await assert.rejects(transport.concurrentSql([],{barrierKey:'test-pair'}),/two_reviewed_workers/);
  for(const text of ['begin;select 1;commit;','rollback;','x'.repeat(100001)])
    await assert.rejects(transport.concurrentSql([{sql:text},{sql:'select 1'}],{barrierKey:'test-pair'}));
  await assert.rejects(transport.concurrentSql([{sql:'select 1'},{sql:'select 1'}],{barrierKey:"bad';select 2"}),/closed_barrier_label/);
  await transport.close();
});
