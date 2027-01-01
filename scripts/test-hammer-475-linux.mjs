// Targeted B1 + shared tail. No external endpoints or credential inputs.
import {deriveNativeInactiveRouteInsert,NATIVE_INACTIVE_ROUTE_SOURCE} from './lib/h444-er1-native-inactive-route-fixture.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {nativeAuthMigrationScript} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {hammerFixture,verifyRpc} from './lib/hammer-475-fixture.mjs';
import {databaseContainerArgs,verifyDatabaseContainer,databaseSha,databaseJwt,
  DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,nativeGeneratedNormalCatalogCapture,
  DATABASE_RESTRICT_DEFAULTS_SQL,DATABASE_INSTALL_FILES,DATABASE_NORMAL_CLI,
  DATABASE_TOOL_CHUNK_WRITER,publicDatabaseToolChunks,verifyPublicDatabaseCli} from './lib/production-certification-database.mjs';

const run=(cmd,args,input)=>execFileSync(cmd,args,{input,timeout:150000,maxBuffer:16<<20,stdio:['pipe','pipe','pipe']});
const git=(...args)=>run('git',args).toString().trim();
const predecessor='e72e4c63f024bd405098b573ff0099b7833f2476';
const candidateSha=git('rev-parse','HEAD');
function requireReviewedTree(){
 const paths=['scripts/test-hammer-475-linux.mjs','supabase/migrations','scripts/lib'];
 assert.equal(git('status','--porcelain','--',...paths),'','Commit certification inputs before running');
 assert.equal(candidateSha,git('rev-parse','HEAD'));
}
requireReviewedTree();
run(process.execPath,['scripts/verify-frozen-git-evidence.mjs','--scope','all','--require-exact-worktree-bytes']);
const name='20270101041326_hammer_editorial_pointer_integrity.sql';
const dir='supabase/migrations/';
const b1='database/canonical-baseline-v1/supabase/';
const base='20261021020814_canonical_baseline_v1.sql';
assert.equal(git('rev-parse',predecessor+':supabase/migrations'),'a06d7f8d3bcb53aedc32c01abbef614e550ee5a6');
const names=git('ls-tree','--name-only',predecessor+':supabase/migrations').split(/\r?\n/).filter(n=>n.endsWith('.sql'));
assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.sql')).sort(),[...names,name]);
const files=[base,...names.filter(n=>n>='20261022000000'),name].map(n=>{
 const bytes=n===name?readFileSync(dir+n):
 run('git',['show',predecessor+':'+(n===base?b1+'migrations/':dir)+n]);
 return {name:n,base64:bytes.toString('base64'),sha256:databaseSha(bytes)};
});
assert.equal(files.length,62);
assert.equal(files.at(-1).sha256,'add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae');
assert.equal(files.at(-2).sha256,'6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f');
assert.equal(files.at(-3).sha256,'86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b');
assert.equal(files.at(-4).sha256,'5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22');
assert.equal(files.at(-5).sha256,'79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8');
assert.equal(files.at(-1).sha256,databaseSha(run('git',['show','HEAD:'+dir+name])));
const config=run('git',['show',predecessor+':'+b1+'config.toml']).toString().replace(/^port = 55322$/m,'port = 5432');
const cli=verifyPublicDatabaseCli(process.cwd());
const docker=(args,input)=>run('docker',args,input).toString().trim();
assert.equal(docker(['info','--format','{{.OSType}}']),'linux');
assert.match(docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']),/^(npipe:|unix:)/);
assert.ok(!process.env.DOCKER_HOST);
console.log('baseline-v1',name,files.at(-1).sha256);
const capture=sql=>nativeGeneratedNormalCatalogCapture(JSON.parse(Buffer.from(
 sql("set statement_timeout='100s';"+DATABASE_CATALOG_ROLE_COMMITMENTS_SQL).replaceAll('\n',''),'base64'))).catalog;
const proof={source:candidateSha,predecessor,migration:files.at(-1).sha256,lanes:[]};
let agreed,agreedInstalled;
lanes: for(const lane of ['permissive','restrictive']){
 const operationId=randomUUID(),owned=[];
 let db;
 function create(kind){
  const opts={kind,operationId,lane,candidateSha,anchorId:db};
  const id=docker(databaseContainerArgs(opts));
  assert.match(id,/^[a-f0-9]{64}$/);
  const verify=()=>verifyDatabaseContainer(JSON.parse(docker(['inspect',id]))[0],{...opts,id});
  verify(); owned.unshift({verify,id}); docker(['start',id]);return id;
 }
 const exec=(id,args,input)=>docker(['exec','-i',id,...args],input);
 const pg=(user='postgres')=>['exec','-i',db,'psql','-XqAt','--no-password','-v','ON_ERROR_STOP=1','-U',user,'-d','postgres'];
 const sql=(s,user)=>docker(pg(user),s);
 async function ready(check){
  for(let i=0;i<120;i++){try{check();return;}catch{await wait(500);}}
  throw Error('isolated bootstrap timeout');
 }
 const password=randomBytes(32).toString('hex'),secret=randomBytes(32).toString('hex');
 try{
  db=create('db');
  assert.equal(exec(db,['ls','/sys/class/net']),'lo');
  exec(db,['touch','/tmp/forge-generated-isolation-approved']);
  await ready(()=>exec(db,['test','-f','/tmp/forge-generated-provider-ready']));
  assert.equal(sql("select current_setting('cron.launch_active_jobs');",'supabase_admin'),'off');
  sql(['supabase_storage_admin','postgres','supabase_auth_admin'].map(r=>"alter role "+r+" password '"+password+"';").join(''),'supabase_admin');
  exec(create('auth'),['sh','-s'],nativeAuthMigrationScript({password,secret}));
  const storage=create('storage'),runner=create('runner');
  const settings={DATABASE_URL:'postgresql://supabase_storage_admin:'+password+'@127.0.0.1:5432/postgres',AUTH_JWT_SECRET:secret,
   ANON_KEY:databaseJwt(secret,'anon'),SERVICE_KEY:databaseJwt(secret,'service_role'),STORAGE_BACKEND:'file',FILE_STORAGE_BACKEND_PATH:'/data',
   TENANT_ID:'forge-generated-'+operationId,GLOBAL_S3_BUCKET:'forge-generated',REGION:'local',STORAGE_S3_REGION:'local',
   FILE_SIZE_LIMIT:'33554432',ENABLE_IMAGE_TRANSFORMATION:'false',S3_PROTOCOL_ENABLED:'false',DB_INSTALL_ROLES:'false',LOG_LEVEL:'fatal'};
  exec(storage,['sh','-c','umask 077; cat >/tmp/start.part; mv /tmp/start.part /tmp/forge-generated-storage-start'],
    Object.entries(settings).map(([k,v])=>"export "+k+"='"+v+"'").join('\n')+'\ncd /app\nexec node dist/start/server.js\n');
  const js=(code,data)=>exec(runner,['node','-e',code],JSON.stringify(data));
  await ready(()=>js("fetch('http://127.0.0.1:5000/status').then(r=>process.exit(r.ok?0:1))",{}));
  for(const chunk of publicDatabaseToolChunks(readFileSync(cli.path)))js(DATABASE_TOOL_CHUNK_WRITER,chunk);
  exec(runner,['tar','-xzf','/tools/supabase.tar.gz','-C','/tools','supabase']);
  assert.equal(exec(runner,['/tools/supabase','--version']),'2.84.2');
  if(lane==='restrictive')sql(DATABASE_RESTRICT_DEFAULTS_SQL,'supabase_admin');
  js(DATABASE_INSTALL_FILES,{config,files:files.filter(f=>f.name.slice(0,14)<='20261104071802')});
  js(DATABASE_NORMAL_CLI,{password});
  assert.match(sql('select row_to_json(x) from forge_meta.database_lineage x'),/baseline-v1/);
  sql('begin;'+deriveNativeInactiveRouteInsert(run('git',['show',predecessor+':'+NATIVE_INACTIVE_ROUTE_SOURCE.path]))+'commit;');
  sql("set forge.provider_alignment_fixture='disposable-baseline-v1';\n"+run('git',['show',predecessor+':supabase/tests/fixtures/canonical_luna_provider_alignment_authority.sql']));
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(0,-1)});
  js(DATABASE_NORMAL_CLI,{password});
  const versions=()=>sql('select version from supabase_migrations.schema_migrations order by version').split('\n');
  assert.deepEqual(versions(),files.slice(0,-1).map(f=>f.name.slice(0,14)));

  const surface=()=>sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/anvil-472-surface.sql','utf8'));
  const pre=surface();assert.equal(pre,'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825');
  // Exercise actual restrictive policies in the disposable database only.
  const query="set search_path=pg_catalog;"+readFileSync('scripts/lib/henry-473-surface.sql','utf8');
  const activate=['henry_events','henry_message_state','henry_user_preferences'].map(rel=>
    'create policy forge_account_admission_required_v1 on tongs.'+rel+
    ' as restrictive for all to authenticated using (tongs.current_request_is_admitted()) with check (tongs.current_request_is_admitted());').join('\n');

  sql(activate);
  const before=capture(sql);
  assert.equal(before.objectCount,17453);
  assert.equal(before.contractSha256,'0b859a63615b5c35fead6d5cfed41fe1dad03a975cdb3e347b90c61a364fe7a0');
  const henrySurface='259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d';
  const inspect=n=>sql(readFileSync('scripts/lib/henry-474-'+n+'.sql','utf8'));
  assert.equal(sql(query),henrySurface);
  assert.equal(inspect('post'),'1');
  const inspectHammer = name => sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/hammer-475-'+name+'.sql','utf8'));
  assert.equal(inspectHammer('predecessor'),'1');
  assert.equal(inspectHammer('surface'),'474');
  const acl=verifyRpc(sql);
  const verify=hammerFixture(sql);
  const hammerSnapshot=inspectHammer('protected');
  assert.match(hammerSnapshot,/^[a-f0-9]{64}$/);
  const snapshot=inspect('protected');
  assert.match(snapshot,/^[a-f0-9]{64}$/);
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(-1)});
  js(DATABASE_NORMAL_CLI,{password});
  assert.deepEqual(versions(),files.map(f=>f.name.slice(0,14)));
  const after=capture(sql);
  assert.equal(inspectHammer('protected'),hammerSnapshot);
  assert.equal(inspectHammer('predecessor'),'1');
  assert.equal(inspectHammer('surface'),'475');
  assert.equal(inspect('protected'),snapshot);
  assert.equal(inspect('post'),'1');
  assert.equal(sql(query),henrySurface);
  assert.equal(surface(),pre);
  assert.deepEqual(verifyRpc(sql),acl);
  const installed=sql("select encode(sha256(convert_to(to_jsonb(statements)::text,'UTF8')),'hex') from supabase_migrations.schema_migrations where version='20270101041326' and name='hammer_editorial_pointer_integrity' and cardinality(statements)>0");
  assert.match(installed,/^[a-f0-9]{64}$/);
  assert.equal(installed,'b49ed9675a0cbb9a5b3ab4c907ab5680f91999e088662e36a9b9e1907498643a');
  if(agreedInstalled)assert.equal(installed,agreedInstalled);
  agreedInstalled=installed;
  const old=new Map(before.entries.map(r=>[r.category+'|'+r.identity,r.sha256]));
  const changes=after.entries.filter(r=>{
   const k=r.category+'|'+r.identity, hash=old.get(k);old.delete(k);return hash!==r.sha256;
  });
  assert.equal(old.size,0);
  const delta=databaseSha(JSON.stringify(changes));
  console.log('475',lane,'installed',installed,'catalog',after.objectCount,after.contractSha256,'delta',delta,
    changes.map(r=>[r.category,r.identity.slice(0,65)]));
  assert.equal(after.objectCount,before.objectCount);
  assert.equal(after.contractSha256,'f09b03f8e4b97056e4fce59ae871eaeb7b235b42f45443f5bcbe4387f9ccc488');
  assert.equal(delta,'eb263b8160f7c340dfe46a8395ad3e651bd1cb8bef6da8700473c0c3ce258218');
  assert.equal(changes.length,1);
  assert.equal(changes[0].category,'function');
  assert.match(changes[0].identity,/^tongs\.commit_hammer_history_epoch_head_with_components\(/);
  if(agreed)assert.deepEqual(agreed,after.entries);
  agreed=after.entries;
  verify();
  console.log(lane,'475 all invariants passed');
  proof.lanes.push({lane,prior:before.contractSha256,catalog:after.contractSha256,
   delta,changes:changes.length,count:after.objectCount,installed,protectedUnchanged:true,
   isolatedControlQueries:true,reproducedMismatch:true,replay:true,conflicts:true,editorOnly:true,postVerified:true});
 }catch(e){
  console.error((e.stderr?.toString()||e.stack||e.message).replaceAll(password,'[private]').replaceAll(secret,'[private]').replace(/Applying migration.*\n/g,'').slice(0,1100));
  process.exitCode=1;break lanes;
 }finally{
  for(const {verify,id} of owned){verify();docker(['rm','-f',id]);assert.equal(docker(['ps','-a','--no-trunc','--filter','id='+id,'--format','{{.ID}}']),'');}
  if(!process.exitCode){assert.equal(owned.length,4);proof.lanes.at(-1).removedVerified=(proof.lanes.at(-1).removedVerified??0)+owned.length;}
 }
}
if(!process.exitCode){
 assert.equal(proof.lanes.length,2);
 assert.ok(proof.lanes.every(l=>l.removedVerified===4));
 assert.equal(candidateSha,git('rev-parse','HEAD'));
 requireReviewedTree();
 assert.equal(databaseSha(readFileSync(dir+name)),proof.migration);
 console.log('HAMMER_475_FIXTURE '+JSON.stringify({...proof,completedAt:new Date().toISOString()}));
}
