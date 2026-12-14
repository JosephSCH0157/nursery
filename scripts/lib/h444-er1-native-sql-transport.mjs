// Local synthetic target transport only. No connection strings or credentials.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';

const endpoint='npipe:////./pipe/dockerDesktopLinuxEngine';
const hash=value=>createHash('sha256').update(value).digest('hex');
export async function terminateNativeSqlChild(child,closed,{timeoutMs=1000}={}) {
  assert.ok(Number.isInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=1000);
  try{child.kill();}catch{}
  let timer;
  const confirmed=await Promise.race([closed.then(()=>true,()=>false),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),timeoutMs);})]);
  clearTimeout(timer);
  if(!confirmed){
    // Detaching a stuck handle is NOT proof of termination. It lets the caller
    // record HOLD and reach its independent exact-container destruction fence.
    for(const stream of [child.stdin,child.stdout,child.stderr])try{stream?.destroy();}catch{}
    try{child.unref();}catch{}
  }
  return confirmed;
}
export function nativeSqlArguments(containerId,user='postgres') {
  assert.match(containerId??'',/^[a-f0-9]{64}$/,'exact_native_container_required');
  assert.ok(['postgres','supabase_storage_admin'].includes(user),'reviewed_SQL_login_required');
  return ['--host='+endpoint,'exec','-i',containerId,'psql','-XqAt','--no-password','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate','-U',user,'-d','postgres'];
}
export function createNativeSqlTransport({containerId,operationId,notBefore,dispatchBefore,expiresAt,guard,env}) {
  nativeSqlArguments(containerId);assert.match(operationId??'',/^[a-f0-9-]{36}$/);
  assert.equal(typeof guard,'function');
  const start=Date.parse(notBefore),cutoff=Date.parse(dispatchBefore),end=Date.parse(expiresAt),owned=new Map();
  assert.ok([start,cutoff,end].every(Number.isFinite)&&cutoff>start&&cutoff-start<=25*60000&&end-start<=30*60000&&end-cutoff>=5*60000,'reviewed_SQL_window_and_cleanup_reserve');
  const allowed=new Set(['systemroot','windir','path','pathext','temp','tmp','userprofile','appdata','localappdata','programfiles']);
  assert.ok(env&&Object.getPrototypeOf(env)===Object.prototype&&Object.keys(env).every(key=>allowed.has(key.toLowerCase())),'closed_SQL_process_environment');
  const prefix='er1-'+operationId.replaceAll('-','').slice(0,16);
  let sequence=0;
  function check(){guard();assert.ok(Date.now()>=start&&Date.now()<cutoff,'native_SQL_dispatch_closed');}
  function launch(user='postgres') {
    check();const child=spawn('docker',nativeSqlArguments(containerId,user),{env,windowsHide:true,stdio:['pipe','pipe','pipe']});
    let stdout='',stderr='',settled=false,closed=false,stopping,failureLatched=null;
    let resolveDone,rejectDone,resolveClosed;
    const done=new Promise((resolve,reject)=>{resolveDone=resolve;rejectDone=reject;});
    const closedPromise=new Promise(resolve=>{resolveClosed=resolve;});
    const stop=(reason='native_SQL_timeout')=>{
      failureLatched??=reason;
      return stopping??(stopping=(async()=>{
      clearTimeout(timeout);
      const confirmed=closed||await terminateNativeSqlChild(child,closedPromise);
      if(!settled){settled=true;rejectDone(Error(confirmed?failureLatched:'native_SQL_child_termination_unverified'));}
      return confirmed;
    })());};
    owned.set(child,{done,stop,closed:()=>closed});
    child.stdin.on('error',()=>{}); // Child close/error is the single outcome.
    // Every caller installs a consumer, including the control connection.
    done.catch(()=>{});
    child.stdout.on('data',chunk=>{if(failureLatched)return;const text=chunk.toString();const remaining=4*1024*1024-stdout.length;stdout+=text.slice(0,remaining);if(text.length>remaining)void stop('native_SQL_stdout_limit');});
    child.stderr.on('data',chunk=>{if(failureLatched)return;const text=chunk.toString();const remaining=64*1024-stderr.length;stderr+=text.slice(0,remaining);if(text.length>remaining)void stop('native_SQL_stderr_limit');});
    const timeout=setTimeout(()=>{void stop();},Math.max(1,Math.min(20000,cutoff-Date.now())));
    child.on('error',error=>{if(!settled){settled=true;rejectDone(error);}clearTimeout(timeout);if(!child.pid){closed=true;resolveClosed();owned.delete(child);}});
    child.on('close',code=>{
      closed=true;resolveClosed();clearTimeout(timeout);owned.delete(child);
      if(settled)return;settled=true;
      if(failureLatched)return rejectDone(Error(failureLatched));
      if(code===0)return resolveDone(stdout.trim());
      const sqlState=/(?:ERROR|FATAL):\s+([0-9A-Z]{5})\b/.exec(stderr)?.[1];
      rejectDone(Object.assign(new Error(sqlState?'native_SQL_rejected_'+sqlState:'native_SQL_process_failed'),{sqlState}));
    });
    return {child,done,stop,output:()=>stdout,isSettled:()=>settled};
  }
  async function sql(text,user='postgres') {
    assert.ok(typeof text==='string'&&text.length>0&&Buffer.byteLength(text)<=2*1024*1024,'bounded_SQL_text');
    const task=launch(user),tag=prefix+'-'+(++sequence);
    task.child.stdin.end(`set statement_timeout='15s';set lock_timeout='3s';set application_name='${tag}';\n${text}\n`);
    return task.done;
  }
  async function concurrentSql(statements,{barrierKey}={}) {
    check();assert.ok(Array.isArray(statements)&&statements.length===2,'two_reviewed_workers');
    assert.match(barrierKey??'',/^[a-zA-Z0-9._-]{3,100}$/,'closed_barrier_label');
    const identity=hash(operationId+':'+barrierKey),key=BigInt('0x'+identity.slice(0,15)).toString();
    const tags=[prefix+'-'+identity.slice(0,8)+'-a',prefix+'-'+identity.slice(0,8)+'-b'];
    for(const item of statements){
      assert.equal(typeof item.sql,'string');assert.ok(item.sql.length>0&&item.sql.length<=100000);
      assert.doesNotMatch(item.sql,/\b(?:begin|commit|rollback)\b/i,'worker_transaction_owned_by_barrier');
      nativeSqlArguments(containerId,item.user??'postgres');
    }
    const control=launch(),workers=[];
    try {
      control.child.stdin.write(`set statement_timeout='15s';select pg_advisory_lock(${key});\n\\echo ER1_LOCKED\n`);
      const rendezvousDeadline=Math.min(Date.now()+4000,cutoff);
      while(!control.output().includes('ER1_LOCKED')){
        check();assert.ok(!control.isSettled()&&Date.now()<rendezvousDeadline,'native_barrier_control_failed');
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      for(let index=0;index<2;index++){
        const item=statements[index],worker=launch(item.user??'postgres');workers.push(worker);
        // Terminate the reviewed statement on its own line. COMMIT is a legal
        // bare SELECT alias, so a missing delimiter silently rolls back at EOF.
        // The leading newline also ends any trailing SQL line comment.
        worker.child.stdin.end(`begin;set local statement_timeout='10s';set local lock_timeout='5s';set local application_name='${tags[index]}';select pg_advisory_xact_lock_shared(${key});\n${item.sql}\n;\ncommit;\n`);
      }
      let observed;
      while(Date.now()<rendezvousDeadline){
        check();
        const raw=await sql(`select coalesce(jsonb_agg(jsonb_build_object('pid',pid,'application_name',application_name,'wait_event_type',wait_event_type,'wait_event',wait_event) order by application_name),'[]'::jsonb) from pg_stat_activity where application_name in('${tags[0]}','${tags[1]}');`);
        const rows=JSON.parse(raw.split(/\r?\n/).at(-1));
        if(rows.length===2&&new Set(rows.map(row=>row.pid)).size===2&&rows.every(row=>row.wait_event_type==='Lock'&&row.wait_event==='advisory')){observed=rows;break;}
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      assert.ok(observed,'actual_native_SQL_overlap_unproven');
      check();control.child.stdin.end(`select pg_advisory_unlock(${key});\n\\q\n`);
      const outputs=await Promise.all(workers.map(worker=>worker.done));await control.done;
      return {outputs,proof:{overlapVerified:true,backendPids:observed.map(row=>row.pid),
        observerSource:'pg_stat_activity',waitingBackendPids:observed.map(row=>row.pid),observed,
        barrierReceiptSha256:hash(JSON.stringify({containerId,operationId,barrierKey,observed}))}};
    }finally{
      // Terminate only this pair's known target-local backends before releasing
      // an unreleased barrier. A failed cleanup is HOLD; exact-container removal
      // remains the caller's independent final boundary.
      if(!control.isSettled()&&!control.child.stdin.writableEnded){
        control.child.stdin.end(`select pg_terminate_backend(pid) from pg_stat_activity where application_name in('${tags[0]}','${tags[1]}');select pg_advisory_unlock(${key});\n\\q\n`);
        await control.done.catch(()=>{});
      }
      await Promise.all(workers.filter(worker=>!worker.isSettled()).map(worker=>worker.stop()));
      if(!control.isSettled())await control.stop();
      await Promise.allSettled([...workers.map(worker=>worker.done),control.done]);
    }
  }
  async function close(){const pending=[...owned.values()];const confirmed=await Promise.all(pending.map(task=>task.stop()));await Promise.allSettled(pending.map(task=>task.done));assert.ok(confirmed.every(Boolean)&&owned.size===0,'native_SQL_children_cleanup_unverified');}
  return {sql,concurrentSql,close};
}
