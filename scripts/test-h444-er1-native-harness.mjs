import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {nativeContainerArguments, POSTGRES_BOOTSTRAP, NATIVE_CLI_ARCHIVE_SHA256,
  assertNativeOwnership, assertNativeRuntimeSafety, boundedNativeTimeout,nativeMigrationStages,assertNativeEvidenceRetentionWindow} from './run-h444-er1-native-proof.mjs';

const operationId='00000000-0000-4000-8000-000000000001', anchorId='a'.repeat(64);
test('dispatch stops at25m while private terminal evidence retains only the original cleanup reserve',()=>{
  const start=Date.UTC(2026,11,14),cutoff=start+25*60000,expiry=start+30*60000;
  assert.throws(()=>boundedNativeTimeout(1000,cutoff+1,cutoff),/deadline_expired/);
  assertNativeEvidenceRetentionWindow(cutoff+1,start,cutoff,expiry);
  assertNativeEvidenceRetentionWindow(expiry-1,start,cutoff,expiry);
  for(const now of [start-1,expiry,expiry+1,NaN])assert.throws(()=>assertNativeEvidenceRetentionWindow(now,start,cutoff,expiry));
  for(const changed of [[cutoff+1,expiry],[cutoff,expiry+1],[expiry,expiry]])
    assert.throws(()=>assertNativeEvidenceRetentionWindow(cutoff,start,...changed),'neither dispatch nor overall deadlines may be extended');
});
test('normal CLI retains the exact24 prefix and complete55 inventory',()=>{
  const files=[{name:'20261021020814_canonical_baseline_v1.sql'},...readdirSync('supabase/migrations').filter(name=>/^\d{14}_.*[.]sql$/.test(name)&&name.slice(0,14)>='20261022000000').sort().map(name=>({name}))];
  const stages=nativeMigrationStages(files);assert.equal(stages.prefix.length,24);assert.equal(stages.complete.length,55);
  assert.equal(stages.prefix.at(-1).name.slice(0,14),'20261104071802');assert.equal(stages.complete,files);
  for(const changed of [files.slice(1),[...files].reverse(),[...files.slice(0,-1),files[0]],files.map((file,index)=>index===0?{name:'../../fixture.sql'}:file)])assert.throws(()=>nativeMigrationStages(changed));
});
test('native resource construction is pinned, task-only, isolated and bounded',()=>{
  for(const kind of ['db','storage','runner','media']) {
    const args=nativeContainerArguments({name:'forge-h444-er1-2205f33d-native-12345678-'+kind,operationId,kind,anchorId});
    const value=key=>args[args.indexOf(key)+1];
    assert.equal(value('--network'),kind==='db'?'none':'container:'+anchorId);
    assert(args.includes('--pull=never')); assert(args.includes('--read-only'));
    assert(args.includes('--cap-drop=ALL')); assert(args.includes('--security-opt=no-new-privileges:true'));
    assert(args.includes('--log-driver=none')); assert(args.includes('--restart=no'));assert(args.includes('--pids-limit=256'));
    assert.equal(value('--memory'),value('--memory-swap'));
    assert.equal(value('--user'),kind==='db'?'100:101':'1000:1000');
    assert(!args.some(a=>a==='--publish'||a==='-p'||a==='--volume'||a==='-v'||a==='--env'||a==='--privileged'));
    assert(args.some(a=>/^sha256:[0-9a-f]{64}$/.test(a)));
    if(kind==='runner')assert(args.some(a=>a.startsWith('/native-tools:rw,exec,nosuid,nodev,')));
  }
});
test('four-worker lane stays within the reviewed5632MiB and3CPU aggregate',()=>{
  let memory=0,cpu=0;
  for(const kind of ['db','storage','runner','media']){
    const args=nativeContainerArguments({name:'forge-h444-er1-2205f33d-native-12345678-'+kind,operationId,kind,anchorId});
    memory+=Number(args[args.indexOf('--memory')+1].replace('m',''));
    cpu+=Number(args[args.indexOf('--cpus')+1]);
  }
  assert.equal(memory,5632);assert.equal(cpu,3);
});
test('other targets, kinds and injected operation identities are rejected before Docker',()=>{
  for(const change of [{name:'supabase_db_nursery'},{kind:'unbounded'},{anchorId:'tcp://outside:2375'},{operationId:'../source'}])
    assert.throws(()=>nativeContainerArguments({name:'forge-h444-er1-2205f33d-native-12345678-storage',operationId,kind:'storage',anchorId,...change}));
});
test('bootstrap waits for observed independent isolation before initialization or DDL',()=>{
  assert(POSTGRES_BOOTSTRAP.indexOf('forge-native-isolation-approved')<POSTGRES_BOOTSTRAP.indexOf('initdb -D'));
  assert.match(POSTGRES_BOOTSTRAP,/cron.launch_active_jobs=off/);
  assert.match(POSTGRES_BOOTSTRAP,/log_statement=none/);
  assert.match(POSTGRES_BOOTSTRAP,/session_preload_libraries=supautils/);
  assert.match(POSTGRES_BOOTSTRAP,/include = '\/etc\/postgresql-custom\/supautils.conf'/);
  assert.doesNotMatch(POSTGRES_BOOTSTRAP,/alter role postgres.*superuser/i);
});
test('normal CLI owns fresh B1 migration discovery; direct history mutation is absent',()=>{
  const source=readFileSync('scripts/run-h444-er1-native-proof.mjs','utf8');
  assert.match(source,/'db','push','--db-url'/);
  assert.doesNotMatch(source,/(?:insert into|create table|update|delete from)\s+supabase_migrations\.schema_migrations/i);
  assert.match(source,/WAITING_INDEPENDENT_OBSERVED_TARGET_REVIEW/);
  assert.match(source,/recordedBeforeDispatch: true/);
  assert.equal(NATIVE_CLI_ARCHIVE_SHA256,'620a5f6ea7b60f9b4fe112a5d72464ea0e53d04022035641674a2e6d121e0eb5');
});
function observed() {
  const name='forge-h444-er1-2205f33d-native-12345678-db';
  const args=nativeContainerArguments({name,operationId,kind:'db',anchorId});
  const tmpfs=Object.fromEntries(args.flatMap((v,i)=>v==='--tmpfs'?[args[i+1]]:[]).map(v=>[v.split(':')[0],v.slice(v.indexOf(':')+1)]));
  return {Id:anchorId,Name:'/'+name,Image:'sha256:'+'b'.repeat(64),Mounts:[],
    Config:{User:'100:101',Labels:{'forge.h444.er1.operation':operationId,'forge.h444.er1.candidate':'2205f33d080581bea019728b64e63358b2a769f3'}},
    HostConfig:{Privileged:false,ReadonlyRootfs:true,LogConfig:{Type:'none'},PortBindings:{},Binds:null,Tmpfs:tmpfs,
      CapDrop:['ALL'],SecurityOpt:['no-new-privileges'],RestartPolicy:{Name:'no'},Memory:3328*1024**2,
      MemorySwap:3328*1024**2,NanoCpus:2000000000,PidsLimit:256,Ulimits:[{Name:'core',Soft:0,Hard:0}]}};
}
test('observed runtime rejects actual unsafe state independently of declared Docker arguments',()=>{
  assertNativeRuntimeSafety(observed(),'db');
  for(const change of [i=>i.HostConfig.Privileged=true,i=>i.Config.User='0',i=>i.HostConfig.MemorySwap=-1,
    i=>i.HostConfig.NanoCpus=4000000000,i=>i.HostConfig.PidsLimit=0,i=>i.HostConfig.Ulimits=[],
    i=>i.HostConfig.Tmpfs['/var/lib/postgresql/data']='rw',i=>i.HostConfig.Binds=['/host:/data'],
    i=>i.HostConfig.SecurityOpt=['no-new-privileges=false'],i=>i.Mounts=[{Type:'volume'}]]) {
    const i=observed();change(i);assert.throws(()=>assertNativeRuntimeSafety(i,'db'));
  }
});
test('owned failed-safety resource remains eligible for exact cleanup while foreign identity is denied',()=>{
  const i=observed();i.HostConfig.Privileged=true;i.Mounts=[{Type:'volume'}];
  assertNativeOwnership(i,operationId,i.Image,anchorId,i.Name.slice(1));
  assert.throws(()=>assertNativeRuntimeSafety(i,'db'));
  for(const change of [v=>v.Id='c'.repeat(64),v=>v.Name='/supabase_db_nursery',v=>v.Image='different',
    v=>v.Config.Labels['forge.h444.er1.operation']='foreign']) {
    const other=observed();change(other);
    assert.throws(()=>assertNativeOwnership(other,operationId,observed().Image,anchorId,observed().Name.slice(1)));
  }
});
test('command timeout is clipped to the absolute window and cannot run after expiry',()=>{
  assert.equal(boundedNativeTimeout(60000,1000,6000),5000);
  assert.equal(boundedNativeTimeout(4000,1000,6000),4000);
  assert.throws(()=>boundedNativeTimeout(60000,6000,6000),/deadline_expired/);
});

test('governed assembler resolves the pinned CLI when PATHEXT is absent',()=>{
  const assembler=readFileSync('scripts/new-forge-database-workdir.ps1','utf8');
  assert.doesNotMatch(assembler,/& supabase --version/);
  assert.match(assembler,/Resolve-ForgeSupabaseExecutable -RepositoryRoot \$repo/);
  const root=process.cwd().replaceAll("'","''");
  const command=`$env:PATHEXT=''; . '${root}/scripts/lib/forge-supabase-cli.ps1'; $cli=Resolve-ForgeSupabaseExecutable -RepositoryRoot '${root}'; (Invoke-ForgeSupabaseCli -Executable $cli -Arguments @('--version')).StandardOutput.Trim()`;
  const result=execFileSync('pwsh',['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8',timeout:15000,windowsHide:true});
  assert.equal(result.trim(),'2.84.2');
});
