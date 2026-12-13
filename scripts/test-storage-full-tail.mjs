import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync,realpathSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {validateRepositorySnapshot,readRepositoryConfiguration,assertRepositoryMembership,verifyWorkingMigrations,repositorySnapshotPath} from './lib/storage-repository-snapshot.mjs';
import {validateContract,pendingVersions,exactPending,readPinned,stage,validateStorageCiProvenance,cleanupSuccessor,tongsAuthorizationSuccessor,digest} from './lib/forge-storage-full-tail.mjs';
const contract=JSON.parse(readFileSync('docs/database/certification/storage-full-tail-446.json'));

test('reviewed repository membership is complete while execution scopes remain closed',()=>{
 const pinned=readPinned(process.cwd());
 assert.equal(pinned.repositoryMigrations.length,468);
 assert.equal(pinned.repository.additionalMigrations.length,18);
 const expected=pinned.repositoryMigrations.map(f=>f.path);
 assertRepositoryMembership(expected,expected);
 for(const actual of [expected.slice(1),[...expected,'supabase/migrations/20990101000000_unapproved.sql'],[...expected].reverse(),[...expected.slice(0,-1),expected[0]]])assert.throws(()=>assertRepositoryMembership(actual,expected));
 const bytes=readFileSync(repositorySnapshotPath);
 assert.equal(validateRepositorySnapshot(bytes).migrationCount,468);
 const changed=JSON.parse(bytes);changed.additionalMigrations[0].sha256='0'.repeat(64);
 assert.throws(()=>validateRepositorySnapshot(Buffer.from(JSON.stringify(changed))),/Unreviewed/);
 const configuration=readRepositoryConfiguration(process.cwd());
 assert.match(configuration.get('supabase/config.toml').toString(),/\[functions\.pair-qr\][\s\S]*verify_jwt = true/);
});

test('later-adopted earlier timestamp cannot enter an old staging scope',()=>{
 const pinned=readPinned(process.cwd());
 const dir=mkdtempSync(join(tmpdir(),'forge-baseline-v1-cert-reviewed-inventory-'));
 const migrations=join(dir,'supabase/migrations');mkdirSync(migrations,{recursive:true});
 try{
  for(const file of pinned.repository.additionalMigrations)writeFileSync(join(migrations,file.path.split('/').at(-1)),pinned.blobs.get(file.path));
  const result=stage(process.cwd(),dir,'baseline',tongsAuthorizationSuccessor.version);
  assert.equal(result.count,37);
  assert.ok(!readdirSync(migrations).includes('20261206050000_hearth_stt_upload_object_authority.sql'));
  assert.throws(()=>stage(process.cwd(),dir,'baseline',pinned.repositoryMigrations.at(-1).version),/Unpinned lineage\/stage/);
 }finally{rmSync(dir,{recursive:true});}
});

test('working migration inventory and bytes reject unknown, missing and changed files',()=>{
 const dir=mkdtempSync(join(tmpdir(),'forge-storage-working-membership-'));
 const migrations=join(dir,'supabase/migrations');mkdirSync(migrations,{recursive:true});
 const file={path:'supabase/migrations/20261213000000_synthetic.sql',sha256:digest(Buffer.from('select 1;'))};
 try{
  assert.throws(()=>verifyWorkingMigrations(dir,[file]));
  writeFileSync(join(dir,file.path),'select 1;');verifyWorkingMigrations(dir,[file]);
  writeFileSync(join(migrations,'20990101000000_unapproved.sql'),'select 1;');assert.throws(()=>verifyWorkingMigrations(dir,[file]));
  rmSync(join(migrations,'20990101000000_unapproved.sql'));
  writeFileSync(join(dir,file.path),'select 2;');assert.throws(()=>verifyWorkingMigrations(dir,[file]),/Working migration bytes/);
 }finally{rmSync(dir,{recursive:true});}
});

test('authorization successor and complete common tail have identical bytes for H and B1',()=>{
 const a=mkdtempSync(join(tmpdir(),'forge-baseline-v1-cert-tongs-auth-'));
 const b=mkdtempSync(join(tmpdir(),'forge-gate5d-lane-tongs-auth-'));
 try{
  for(const dir of [a,b])mkdirSync(join(dir,'supabase/migrations'),{recursive:true});
  assert.equal(stage(process.cwd(),a,'baseline',tongsAuthorizationSuccessor.version).count,37);
  assert.equal(stage(process.cwd(),b,'historical',tongsAuthorizationSuccessor.version).count,450);
  const files=dir=>readdirSync(join(dir,'supabase/migrations')).filter(name=>name.slice(0,14)>='20261022000000').sort();
  assert.deepEqual(files(a),files(b));assert.equal(files(a).length,36);
  for(const name of files(a))assert.deepEqual(readFileSync(join(a,'supabase/migrations',name)),readFileSync(join(b,'supabase/migrations',name)),name);
  assert.equal(digest(readFileSync(join(a,'supabase/migrations',tongsAuthorizationSuccessor.path.split('/').at(-1)))),tongsAuthorizationSuccessor.sha256);
 }finally{
  for(const dir of [a,b]){
   const exact=realpathSync(dir);assert.ok(exact.startsWith(realpathSync(tmpdir())+sep));
   assert.match(exact,/forge-(baseline-v1-cert|gate5d-lane)-tongs-auth-[^\\/]+$/);
   rmSync(exact,{recursive:true});
  }
 }
});

test('cleanup successor stages identical pinned bytes on both lineages without extending old contracts',()=>{
 const a=mkdtempSync(join(tmpdir(),'forge-baseline-v1-cert-cleanup-'));
 const b=mkdtempSync(join(tmpdir(),'forge-gate5d-lane-cleanup-'));
 try{
  for(const dir of [a,b])mkdirSync(join(dir,'supabase/migrations'),{recursive:true});
  const baseline=stage(process.cwd(),a,'baseline',cleanupSuccessor.version);
  const historical=stage(process.cwd(),b,'historical',cleanupSuccessor.version);
  assert.equal(baseline.count,36);assert.equal(historical.count,449);
  const name=cleanupSuccessor.path.split('/').at(-1);
  assert.equal(digest(readFileSync(join(a,'supabase/migrations',name))),cleanupSuccessor.sha256);
  assert.deepEqual(readFileSync(join(a,'supabase/migrations',name)),readFileSync(join(b,'supabase/migrations',name)));
  assert.equal(contract.target,'20261113214832');
 }finally{rmSync(a,{recursive:true});rmSync(b,{recursive:true});}
});
test('CI requires the exact six Storage migrations through 446 without expanding hosted authorization',()=>{
 const p={lineage:'baseline-v1',head:contract.target,versions:pendingVersions(contract,'baseline','20261105025313')};
 validateStorageCiProvenance(contract,p);
 for(const change of [x=>x.lineage='historical-v1',x=>x.head='20261111201029',x=>x.versions.pop(),x=>x.versions.reverse(),x=>x.versions.push('20261119000000')]){
  const wrong=structuredClone(p);change(wrong);assert.throws(()=>validateStorageCiProvenance(contract,wrong));
 }
});

test('current CI explicitly admits exact449 and legacy scopes still reject the new head',()=>{
 const base=pendingVersions(contract,'baseline','20261105025313');
 const suffix=['20261120161347','20261125023622',cleanupSuccessor.version];
 const current={lineage:'baseline-v1',head:cleanupSuccessor.version,versions:[...base,...suffix]};
 validateStorageCiProvenance(contract,current,{includeCleanup:true});
 for(const mode of [{},{includeAdmission:true},{includeConvergence:true}])assert.throws(()=>validateStorageCiProvenance(contract,current,mode));
 const prior={lineage:'baseline-v1',head:'20261125023622',versions:[...base,...suffix.slice(0,2)]};
 validateStorageCiProvenance(contract,prior,{includeConvergence:true});
 assert.throws(()=>validateStorageCiProvenance(contract,prior,{includeCleanup:true}));
 for(const change of [x=>x.lineage='historical-v1',x=>x.head='20261125023622',x=>x.versions.pop(),x=>x.versions.splice(base.length,1),x=>x.versions.reverse(),x=>x.versions.push(cleanupSuccessor.version),x=>x.versions.push('20261204000000')]){
  const wrong=structuredClone(current);change(wrong);assert.throws(()=>validateStorageCiProvenance(contract,wrong,{includeCleanup:true}));
 }
});

test('legacy certification stages the full repository suffix for preflight without applying it',()=>{
 const runner=readFileSync('scripts/certify-storage-full-tail-baseline-stage.ps1','utf8');
 const pendingStage=runner.indexOf("Stage '20261203234235'");
 const preflight=runner.indexOf("-DatabaseTarget local -Mode preflight",pendingStage);
 assert.ok(pendingStage>0&&preflight>pendingStage);
 assert.doesNotMatch(runner.slice(pendingStage,preflight),/\bApply\b|migration up/);
});
test('exact full tail and original scoped runner identities remain pinned',()=>{
 const verified=readPinned(process.cwd());assert.equal(verified.contract.migrations.length,446);
 assert.equal(pendingVersions(contract,'historical',contract.historicalAnchor,'20261104071802').length,26);
 assert.equal(pendingVersions(contract,'historical','20261104071802').length,9);
 assert.equal(pendingVersions(contract,'baseline','20261104143249').length,8);
 assert.equal(pendingVersions(contract,'baseline','20261105025313').length,6);
});
test('missing, duplicate, reordered, extra, unsafe and unapproved migration identities fail',()=>{
 for(const change of [c=>c.migrations.pop(),c=>c.migrations.push(c.migrations[0]),c=>c.migrations.reverse(),c=>c.migrations[1]=c.migrations[0],c=>c.migrations[0].path='../escape.sql',c=>c.target='20261113214833',c=>c.sourceCandidate='0'.repeat(40)]){
  const c=structuredClone(contract);change(c);assert.throws(()=>validateContract(c));
 }
 const expected=pendingVersions(contract,'baseline','20261105025313');assert.throws(()=>exactPending(expected.slice(1),expected));assert.throws(()=>exactPending([...expected,'99999999999999'],expected));assert.throws(()=>pendingVersions(contract,'linked','0'));
});
test('migration-only staging refuses unknown or modified SQL and non-disposable paths',()=>{
 assert.throws(()=>stage(process.cwd(),process.cwd(),'baseline',contract.target),/disposable/);
 const dir=mkdtempSync(join(tmpdir(),'forge-baseline-v1-cert-staging-test-'));const migrations=join(dir,'supabase/migrations');mkdirSync(migrations,{recursive:true});
 try{writeFileSync(join(migrations,'99999999999999_unapproved.sql'),'select 1;');assert.throws(()=>stage(process.cwd(),dir,'baseline',contract.target),/Unexpected staged SQL/);rmSync(join(migrations,'99999999999999_unapproved.sql'));writeFileSync(join(migrations,'20261113214832_workpiece_manifest_optimistic_concurrency.sql'),'select 1;');assert.throws(()=>stage(process.cwd(),dir,'baseline',contract.target),/Staged bytes changed/);}finally{rmSync(dir,{recursive:true});}
});
