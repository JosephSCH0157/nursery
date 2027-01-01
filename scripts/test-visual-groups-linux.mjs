// Targeted B1 + shared tail. No external endpoints or credential inputs.
import {deriveNativeInactiveRouteInsert,NATIVE_INACTIVE_ROUTE_SOURCE} from './lib/h444-er1-native-inactive-route-fixture.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {nativeAuthMigrationScript} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {buildSyntheticNativeIdentitySeed} from './lib/h444-er1-native-execution.mjs';
import {databaseContainerArgs,verifyDatabaseContainer,databaseSha,databaseJwt,
  DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,nativeGeneratedNormalCatalogCapture,
  DATABASE_RESTRICT_DEFAULTS_SQL,DATABASE_INSTALL_FILES,DATABASE_NORMAL_CLI,
  DATABASE_TOOL_CHUNK_WRITER,publicDatabaseToolChunks,verifyPublicDatabaseCli} from './lib/production-certification-database.mjs';

const run=(cmd,args,input)=>execFileSync(cmd,args,{input,timeout:150000,maxBuffer:16<<20,stdio:['pipe','pipe','pipe']});
const git=(...args)=>run('git',args).toString().trim();
const predecessor='79b309d0d1a2cd43b1532ce17597c0544c3d777f';
const candidateSha=git('rev-parse','HEAD');
function requireReviewedTree(){
 const paths=['scripts/test-visual-groups-linux.mjs','supabase/migrations','scripts/lib'];
 assert.equal(git('status','--porcelain','--',...paths),'','Commit certification inputs before running');
 assert.equal(candidateSha,git('rev-parse','HEAD'));
}
requireReviewedTree();
run(process.execPath,['scripts/verify-frozen-git-evidence.mjs','--scope','all','--require-exact-worktree-bytes']);
const name='20270101064809_hearth_visual_group_decisions.sql';
const dir='supabase/migrations/';
const b1='database/canonical-baseline-v1/supabase/';
const base='20261021020814_canonical_baseline_v1.sql';
assert.equal(git('rev-parse',predecessor+':supabase/migrations'),'984818f8f55e45f5cb99a153cc2f7585576fe67c');
const names=git('ls-tree','--name-only',predecessor+':supabase/migrations').split(/\r?\n/).filter(n=>n.endsWith('.sql'));
assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.sql')).sort(),[...names,name]);
const files=[base,...names.filter(n=>n>='20261022000000'),name].map(n=>{
 const bytes=n===name?readFileSync(dir+n):
 run('git',['show',predecessor+':'+(n===base?b1+'migrations/':dir)+n]);
 return {name:n,base64:bytes.toString('base64'),sha256:databaseSha(bytes)};
});
assert.equal(files.length,63);
assert.equal(files.at(-1).sha256,'60abb48a1ff4011b46c1090ffa15735461e9b178be2f2cfcd1faf0c4f5866af8');
assert.equal(files.at(-2).sha256,'add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae');
assert.equal(files.at(-3).sha256,'6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f');
assert.equal(files.at(-4).sha256,'86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b');
assert.equal(files.at(-5).sha256,'5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22');
assert.equal(files.at(-6).sha256,'79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8');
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
  assert.equal(before.contractSha256,'f09b03f8e4b97056e4fce59ae871eaeb7b235b42f45443f5bcbe4387f9ccc488');
  const henrySurface='259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d';
  const inspect=n=>sql(readFileSync('scripts/lib/henry-474-'+n+'.sql','utf8'));
  assert.equal(sql(query),henrySurface);
  assert.equal(inspect('post'),'1');
  const inspectHammer = name => sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/hammer-475-'+name+'.sql','utf8'));
  assert.equal(inspectHammer('predecessor'),'1');
  assert.equal(inspectHammer('surface'),'475');
  const snapshot=inspectHammer('protected');
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(-1)});
  js(DATABASE_NORMAL_CLI,{password});
  assert.deepEqual(versions(),files.map(f=>f.name.slice(0,14)));
  const after=capture(sql);
  assert.equal(inspectHammer('protected'),snapshot);
  assert.equal(surface(),pre);
  assert.equal(sql(query),henrySurface);
  const prior=new Map(before.entries.map(r=>[r.category+'|'+r.identity,r.sha256]));
  const changes=after.entries.filter(r=>{
    const key=r.category+'|'+r.identity;
    if(!prior.has(key)) return true;
    if(key==='dependency_set|public+tongs'){
      assert.equal(prior.get(key),'da3834e06f20c7fbaa8d2bc8eddd60e8919efb81850dc41d153284a032959fd3');
      assert.equal(r.sha256,'27f29a7d8ff28c152e934061763bbb973b82a2f865885dc9d123e89b6964dcaa');
    }else assert.equal(prior.get(key),r.sha256,key);
    prior.delete(key);return false;
  });
  assert.equal(prior.size,0);
  const delta=databaseSha(JSON.stringify(changes));
  assert.equal(after.objectCount,17479);
  assert.equal(after.contractSha256,'5c87ed96122b584ef30690b0ea55c9417c91356e38fd3c2a7ec0bd853c7f0aa9');
  assert.equal(delta,'23b6ccdf676e8848cef942ffe0cddb72a3e61129908e0ce2c74b0c56855864d6');
  assert.ok(changes.length && changes.every(r=>r.identity.includes('visual_group')));
  if(agreed)assert.deepEqual(agreed,after.entries);
  agreed=after.entries;
  const seed=buildSyntheticNativeIdentitySeed(randomUUID());
  const {actor,otherActor,workspace}=seed.ids;
  const episode=randomUUID(),approval=randomUUID(),map=randomUUID();
  const access=(id,statement)=>sql("begin;set local role authenticated;set local request.jwt.claims='"+JSON.stringify({sub:id,role:'authenticated'})+"';"+statement+";commit;");
  const ctx="tongs.visual_group_context('"+workspace+"','"+episode+"')";
  const ids="'"+workspace+"','"+episode+"'";
  sql(seed.sql);
  sql(`insert into tongs.legacy_account_admission_cohort(user_id) values ('${actor}'),('${otherActor}') on conflict do nothing;
    insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,reason)
    select user_id,1,gen_random_uuid(),'grant','legacy',user_id,'synthetic visual grouping'
    from tongs.legacy_account_admission_cohort where user_id in ('${actor}','${otherActor}') and user_id not in(select user_id from tongs.account_admissions);
    insert into tongs.episodes(id,workspace_id,label,created_by) values('${episode}','${workspace}','Synthetic visual group','${actor}');
    insert into tongs.script_approval_revisions(id,workspace_id,workpiece_id,approval_revision,source_file_path,source_file_revision,
      script_content_hash,semantic_state_hash,immutable_revision_hash,script_text,approval_contract_version,created_by)
      values('${approval}',${ids},1,'script/script.md',1,repeat('1',64),repeat('2',64),repeat('3',64),'The map and the photo and chart.','fixture','${actor}');
    insert into tongs.workpiece_script_approval_sequences(workspace_id,workpiece_id,current_approval_id,current_revision) values(${ids},'${approval}',1);
    insert into tongs.image_map_revisions(id,workspace_id,workpiece_id,revision,source_script_approval_id,source_script_approval_revision,
      source_script_content_hash,anchor_contract_version,provenance_state,document_json,document_content_hash,semantic_state_hash,immutable_revision_hash,created_by)
      values('${map}',${ids},1,'${approval}',1,repeat('1',64),'fixture','current','{"entries":[{"id":"a","anchor":"map"},{"id":"b","anchor":"photo"},{"id":"c","anchor":"chart"}]}',
      repeat('4',64),repeat('5',64),repeat('6',64),'${actor}');
    insert into tongs.workpiece_image_map_sequences(workspace_id,workpiece_id,current_revision_id,current_revision) values(${ids},'${map}',1);`);
  const items=JSON.parse(access(actor,'select '+ctx)).items;
  assert.equal(items.length,3);
  const basis=items.slice(0,2);
  const call=(items,op,prior='null',state='approved')=>"select tongs.decide_visual_group("+ids+",'"+JSON.stringify(items)+"',"+prior+",'"+state+"','"+op+"')";
  const op=randomUUID();
  const approved=access(actor,call(basis,op));
  assert.match(approved,/^[a-f0-9-]{36}$/);
  assert.equal(access(actor,call(basis,op)),approved);
  const reject=(id,stmt,pattern)=>assert.throws(()=>access(id,stmt),err=>pattern.test(String(err.stderr)));
  reject(actor,call(basis,randomUUID()),/Visual group changed/);
  reject(actor,call([basis[0],basis[0]],randomUUID()),/Stale visual group/);
  reject(otherActor,'select '+ctx,/access denied/);
  assert.equal(access(otherActor,'select count(*) from tongs.visual_group_decisions'),'0');
  sql(`insert into tongs.workspace_members(workspace_id,user_id,role,created_by) values ('${workspace}','${otherActor}','viewer','${actor}')`);
  reject(otherActor,call(basis,randomUUID()),/Editor required/);
  reject(actor,'delete from tongs.visual_group_decisions',/permission denied/);
  access(actor,call(basis,randomUUID(),"'"+approved+"'","declined"));
  const read=JSON.parse(access(otherActor,'select '+ctx));
  assert.equal(read.decisions.length,1);
  assert.equal(read.decisions[0].state,'declined');
  access(actor,call(basis,randomUUID(),"'"+read.decisions[0].id+"'"));
  const disposition=(state,n)=>sql(`with r as (
    insert into tongs.visual_opportunity_disposition_revisions(workspace_id,workpiece_id,child_kind,opportunity_id,opportunity_revision_identity,
      child_plan_revision_id,child_plan_revision,revision,disposition,skip_reason,operation_id,operation_fingerprint,content_hash,created_by)
      values(${ids},'image','b','b','${map}',1,${n},'${state}',${n===1?"'other'":"null"},gen_random_uuid()::text,repeat('4',64),repeat('5',64),'${actor}') returning id)
    insert into tongs.visual_opportunity_disposition_sequences(workspace_id,workpiece_id,child_kind,opportunity_id,current_revision_id,current_revision)
    select ${ids},'image','b',id,${n} from r on conflict (workspace_id,workpiece_id,child_kind,opportunity_id)
    do update set current_revision_id=excluded.current_revision_id,current_revision=excluded.current_revision;`);
  disposition('skipped',1);
  const ac=access(actor,call([items[0],items[2]],randomUUID()));
  disposition('active',2);
  assert.deepEqual(JSON.parse(access(actor,'select '+ctx)).decisions.map(d=>d.id),[ac]);
  reject(actor,call(basis,randomUUID()),/Stale visual group/);
  proof.lanes.push({lane,prior:before.contractSha256,catalog:after.contractSha256,delta,changes:changes.length});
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
 console.log('VISUAL_GROUP_FIXTURE '+JSON.stringify({...proof,completedAt:new Date().toISOString()}));
}
