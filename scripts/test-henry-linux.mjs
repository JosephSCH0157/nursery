// Targeted B1 + shared tail. No external endpoints or credential inputs.
import {deriveNativeInactiveRouteInsert,NATIVE_INACTIVE_ROUTE_SOURCE} from './lib/h444-er1-native-inactive-route-fixture.mjs';
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {nativeAuthMigrationScript} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {databaseContainerArgs,verifyDatabaseContainer,databaseSha,databaseJwt,
  DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,nativeGeneratedNormalCatalogCapture,
  DATABASE_RESTRICT_DEFAULTS_SQL,DATABASE_INSTALL_FILES,DATABASE_NORMAL_CLI,
  DATABASE_TOOL_CHUNK_WRITER,publicDatabaseToolChunks,verifyPublicDatabaseCli} from './lib/production-certification-database.mjs';

const run=(cmd,args,input)=>execFileSync(cmd,args,{input,timeout:150000,maxBuffer:16<<20,stdio:['pipe','pipe','pipe']});
const git=(...args)=>run('git',args).toString().trim();
const predecessor='d5879882954cc5d114910e1f4b88232f033e00e8';
const candidateSha=git('rev-parse','HEAD');
function requireReviewedTree(){
 const paths=['scripts','supabase/migrations','apps/nursery/server/henry','apps/nursery/tests/henry-guide.test.mts',
   'apps/nursery/src/henry','docs/database','.github/workflows/pr-smoke.yml'];
 assert.equal(git('status','--porcelain','--',...paths),'','Commit certification inputs before running');
 assert.equal(candidateSha,git('rev-parse','HEAD'));
}
requireReviewedTree();
const name='20261231091702_henry_operating_authority.sql';
const dir='supabase/migrations/';
const b1='database/canonical-baseline-v1/supabase/';
const base='20261021020814_canonical_baseline_v1.sql';
assert.equal(git('rev-parse',predecessor+':supabase/migrations'),'f67c11ce304489d10bfa1a723153ba192bb9f185');
const names=git('ls-tree','--name-only',predecessor+':supabase/migrations').split(/\r?\n/).filter(n=>n.endsWith('.sql'));
assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.sql')).sort(),[...names,name]);
const files=[base,...names.filter(n=>n>='20261022000000'),name].map(n=>{
 const bytes=n===name?readFileSync(dir+n):
 run('git',['show',predecessor+':'+(n===base?b1+'migrations/':dir)+n]);
 return {name:n,base64:bytes.toString('base64'),sha256:databaseSha(bytes)};
});
assert.equal(files.length,60);
assert.equal(files.at(-1).sha256,'86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b');
assert.equal(files.at(-2).sha256,'5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22');
assert.equal(files.at(-3).sha256,'79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8');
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
let agreed,activeAgreed;
lanes: for(const lane of ['permissive','restrictive'])for(const active of [false,true]){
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
  console.log(lane,'checking 472');
  const before=capture(sql);
  const surface=()=>sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/anvil-472-surface.sql','utf8'));
  const pre=surface();
  // Exercise actual restrictive policies in the disposable database only.
  const query="set search_path=pg_catalog;"+readFileSync('scripts/lib/henry-473-surface.sql','utf8');
  const activate=['henry_events','henry_message_state','henry_user_preferences'].map(rel=>
    'create policy forge_account_admission_required_v1 on tongs.'+rel+
    ' as restrictive for all to authenticated using (tongs.current_request_is_admitted()) with check (tongs.current_request_is_admitted());').join('\n');
  const check=(output,prefix)=>{
    const [count,predicate,policies,digest]=output.split(':');
    assert.equal([count,predicate,policies].join(':'),prefix,output);
    return digest;
  };
  const predecessorSurface=check(sql(query),'156:1:0');
  if(active)sql(activate);
  const historicalPre=check(sql(active?query:'begin;'+activate+query+'\nrollback;'),'159:1:3');
  assert.equal(historicalPre,'596319dfccf1630deba0d6aaf038d9d349f3a92c327b380837804eacbc4ed6ec');
  const seedId=randomUUID(),seed=buildSyntheticNativeIdentitySeed(seedId);
  sql(seed.sql);
  const {actor,workspace}=seed.ids;
  sql(`insert into tongs.henry_user_preferences(user_id,workspace_id) values('${actor}','${workspace}');
   insert into tongs.henry_events(user_id,workspace_id,event_name,surface) values('${actor}','${workspace}','fixture','test');
   insert into tongs.henry_message_state(user_id,workspace_id,message_id) values('${actor}','${workspace}','test');`);
  const protectedData=()=>sql(readFileSync('scripts/lib/henry-473-protected.sql','utf8'));
  const snapshot=protectedData();
  assert.match(snapshot,/^[a-f0-9]{64}$/);
  assert.equal(pre,'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825');
  assert.equal(before.objectCount,17367);
  assert.equal(before.contractSha256,'b2b98844dcb985d3d85eab68b728e97e9afe5e85891f1a35dd4161137c04b930');
  assert.match(sql('select row_to_json(x) from forge_meta.database_lineage x'),/baseline-v1/);
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(-1)});
  js(DATABASE_NORMAL_CLI,{password});
  assert.deepEqual(versions(),files.map(f=>f.name.slice(0,14)));
  console.log(lane,'checking Henry');
  const after=capture(sql);
  assert.equal(sql(readFileSync('scripts/lib/henry-473-post.sql','utf8')),'1');
  const post=surface();
  const successorSurface=active?proof.lanes.at(-1).successorSurface:check(sql(query),'180:1:0');
  assert.equal(protectedData(),snapshot);
  if(!active){
    sql(activate);
    const expected=capture(sql);
    if(activeAgreed)assert.deepEqual(expected.entries,activeAgreed);
    activeAgreed=expected.entries;
  }
  const historicalPost=check(sql(query),'183:1:3');
  assert.equal(historicalPost,'2a7ba34d5f9eb33bde77c7c4f017d7ad50084a942bd14f0f05de29cfcba0f072');
  assert.equal(protectedData(),snapshot);
  assert.equal(surface(),pre);
  console.log("Henry authority",lane,predecessorSurface,successorSurface);
  assert.equal(predecessorSurface,'a4d077def4dace20a8f02a6d6ce6aec572b10b39df9766e76fe7867f2c0a1c23');
  assert.equal(successorSurface,'d3c4a1e45e132bc291357ad6738509f0edc06e88d1cb5c41340a0cf9fd213dbc');
  assert.equal(post,'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825');
  if(active){
   // Independent fresh migration with all three policies present throughout.
   assert.equal(after.objectCount,17388);
   assert.equal(after.contractSha256,'0b5ea58e24d2f61b509a867831861fdfcbc806f26ebc74ab87a2384fbb662965');
   assert.deepEqual(after.entries,activeAgreed);
   await exercise(sql,pg); await races(sql,pg,seedId,seed);
   Object.assign(proof.lanes.at(-1),{historicalPre,historicalPost,activePreserved:true,activeCatalog:after.contractSha256});
   console.log(lane,'active policies preserved',after.contractSha256);
   continue;
  }
  const old=new Map(before.entries.map(r=>[r.category+'|'+r.identity,r.sha256]));
  const changes=after.entries.filter(r=>{
   const k=r.category+'|'+r.identity, hash=old.get(k);old.delete(k);return hash!==r.sha256;
  });
  assert.equal(old.size,0);
  console.log('catalog',lane,after.objectCount,after.contractSha256,changes.length,databaseSha(JSON.stringify(changes)));
  assert.equal(after.objectCount,17385);
  assert.equal(after.contractSha256,'3b5a0ae7a4c75d47d0e647ddcd6447ce00aee4e6760d4d274d748cc771fe5811');
  assert.equal(changes.length,19);
  assert.equal(databaseSha(JSON.stringify(changes)),'8b8390c233fedb2eb041b846a0e89b482bfcf27b41ea39a57011b9307b1dcb12');
  assert.ok(changes.every(c=>c.identity.startsWith('tongs.henry_') ||
    c.identity==='tongs._henry_terms' || (c.category==='dependency_set' && c.identity==='public+tongs')));
  if(agreed)assert.deepEqual(after.entries,agreed);
  agreed=after.entries;
  console.log(lane,'migrated');
  await exercise(sql,pg); await races(sql,pg,seedId,seed);
  proof.lanes.push({lane,pre,post,historicalPre,historicalPost,protectedUnchanged:true,predecessorSurface,successorSurface,prior:before.contractSha256,catalog:after.contractSha256,
   delta:databaseSha(JSON.stringify(changes)),changes:changes.length,count:after.objectCount});
 }catch(e){
  console.error((e.stderr?.toString()||e.message).replaceAll(password,'[private]').replaceAll(secret,'[private]').replace(/Applying migration.*\n/g,'').slice(0,1100));
  process.exitCode=1;break lanes;
 }finally{
  for(const {verify,id} of owned){verify();docker(['rm','-f',id]);assert.equal(docker(['ps','-a','--no-trunc','--filter','id='+id,'--format','{{.ID}}']),'');}
  if(!process.exitCode){assert.equal(owned.length,4);proof.lanes.at(-1).removedVerified=(proof.lanes.at(-1).removedVerified??0)+owned.length;}
 }
}
if(!process.exitCode){
 assert.equal(proof.lanes.length,2);
 assert.ok(proof.lanes.every(l=>l.activePreserved&&l.removedVerified===8));
 assert.equal(candidateSha,git('rev-parse','HEAD'));
 requireReviewedTree();
 assert.equal(databaseSha(readFileSync(dir+name)),proof.migration);
 console.log('HENRY_FIXTURE '+JSON.stringify({...proof,completedAt:new Date().toISOString()}));
}
import {buildSyntheticNativeIdentitySeed,buildFiniteSyntheticCapacitySeed} from './lib/h444-er1-native-execution.mjs';
async function exercise(sql,pg){
 assert.equal(sql(`select relrowsecurity and relforcerowsecurity and relowner='postgres'::regrole
   and not exists(select from unnest(array['anon','authenticated','service_role']) r
    where has_table_privilege(r,oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
   from pg_class where oid='tongs.henry_terms'::regclass`),'t');
 for(const signature of ['henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean)',
   'henry_finish(uuid,text,integer,integer,integer,boolean)']){
  for(const role of ['anon','authenticated','service_role'])
   assert.equal(sql(`select has_function_privilege('${role}','tongs.${signature}','execute')`),role==='service_role'?'t':'f');
 }
 assert.equal(sql("select has_column_privilege('authenticated','tongs.hammer_transcription_operations','complete_wholesale_ceiling_micros','SELECT')"),'f');
 assert.equal(sql("select has_column_privilege('authenticated','tongs.hammer_transcription_operations','state','SELECT')"),'t');
 assert.equal(sql("select count(*) from tongs.anvil_terms"),'0');
 assert.equal(sql(`select count(*) from pg_class c where c.relnamespace='tongs'::regnamespace
  and relname in ('anvil_terms','anvil_periods','anvil_holds','anvil_sponsors','anvil_sessions','anvil_capacity',
   'anvil_observations','anvil_notices','anvil_reporting_boundaries')
  and relrowsecurity and relowner='postgres'::regrole and not exists(
    select from unnest(array['anon','authenticated','service_role']) r
    where has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))`),'9');
 assert.equal(sql("select has_function_privilege('authenticated','tongs._anvil_finish(uuid,boolean)','execute')"),'f');
 assert.equal(sql("select has_function_privilege('anon','tongs.read_my_anvil_usage(uuid)','execute')"),'f');
}

async function races(sql,pg,seedId,seed){
 sql(buildFiniteSyntheticCapacitySeed(seedId,{environmentProfile:'canonical-baseline-test-seed-v1'}).sql);
 const {actor:a,otherActor:b,workspace:w,workpiece:e,operator:admin}=seed.ids;
 const budget=randomUUID();
 const service=`begin; set local role service_role;set local request.jwt.claims='{"role":"service_role"}';`;
 function paid(sub,user,plan,interval,invoice,start,end,reason='subscription_cycle',baseStart=start){
  const customer=user===a?'cus_er1_synthetic':'cus_personal';
  const snapshot={id:sub,user_id:user,customer_id:customer,purchase_type:'subscription',item_id:plan,interval,
    status:'active',price_id:'price_'+plan,period_start:baseStart,period_end:end};
  const period={invoice_id:invoice,subscription_id:sub,customer_id:customer,stripe_mode:'test',status:'paid',
    billing_reason:reason,item_id:plan,price_id:snapshot.price_id,price_amount:100,quantity:1,amount_paid:100,
    amount_remaining:0,period_start:start,period_end:end,trial_overlap:false};
  const t=sql(service+`select tongs.begin_subscription_refresh('${sub}',false,'evt_${invoice}')->>'token';commit`);
  const commit=service+`select tongs.commit_subscription_refresh('${sub}',false,'${t}','${JSON.stringify(snapshot)}','${JSON.stringify(period)}');commit`;
  assert.equal(JSON.parse(sql(commit)).replay,false);assert.equal(JSON.parse(sql(commit)).replay,true);
 }
 const now=Date.now(),iso=offset=>new Date(now+offset).toISOString();
 const auth=(u,query)=>sql(`begin;set local role authenticated;set local request.jwt.claims='{"role":"authenticated","sub":"${u}"}';${query};commit`);
 const visible="select (select count(*) from tongs.henry_events)+(select count(*) from tongs.henry_message_state)+(select count(*) from tongs.henry_user_preferences)";
 assert.equal(auth(a,visible),'0');
 sql(`insert into tongs.workspace_members(workspace_id,user_id,role,created_by) values('${w}','${b}','editor','${a}');
 insert into tongs.legacy_account_admission_cohort(user_id) values('${a}'),('${b}') on conflict do nothing;
 insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,reason)
 select user_id,1,gen_random_uuid(),'grant','legacy',user_id,'disposable paid member'
 from tongs.legacy_account_admission_cohort where user_id in ('${a}','${b}') and user_id not in(select user_id from tongs.account_admissions);
 insert into tongs.owner_operating_budgets(id,environment,provider,route,sku,currency,period_start,period_end,created_by)
 values('${budget}','development','openai','henry.guide','gpt-5-mini','USD',now()-interval '1 minute',now()+interval '1 hour','${admin}');
 insert into tongs.henry_terms values('${budget}','test',250000,25000,2000000,5120);
 insert into tongs.account_authority_classifications(user_id,account_class,revision,reason,configured_by)
 values('${b}','owner',1,'disposable owner regression','${admin}');`);
 assert.equal(auth(a,visible),'3');
 assert.equal(auth(b,visible),'0');
 assert.throws(()=>auth(b,`insert into tongs.henry_events(user_id,workspace_id,event_name,surface) values('${b}','${randomUUID()}','denied','test')`),e=>/row-level security/.test(e.stderr.toString()));
 const revise=(status,amount)=>auth(admin,`select tongs.revise_owner_operating_budget('${budget}','${status}',${amount},'Henry isolated fixture')`);
 const attempt=(user,id=randomUUID(),runtime='development',episode=e)=>({id,query:service+
    `select tongs.henry_authorize('${user}','${w}','${episode}','${runtime}','${budget}','${id}',repeat('a',64),repeat('c',64),true);commit;`});
 const reject=(row,pattern=/unavailable|mismatch|duplicate|replay conflict|authority required/)=>assert.throws(()=>sql(row.query),err=>pattern.test(err.stderr.toString()));
 assert.equal(sql("select has_function_privilege('authenticated','tongs.henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean)','execute')"),'f');
 assert.equal(sql("select has_function_privilege('anon','tongs.henry_finish(uuid,text,integer,integer,integer,boolean)','execute')"),'f');
 assert.equal(sql("select has_table_privilege('authenticated','tongs.henry_terms','select')"),'f');
 reject(attempt(b));
 revise('active',5120);
 assert.equal(sql(service+`select (tongs.read_financial_runtime_environment()->>'financial_environment'='test'
   and exists(select from tongs.account_authority_classifications where user_id='${b}' and account_class='owner')
   and exists(select from tongs.owner_operating_budget_revisions where budget_id='${budget}'))::int;commit`),'1');

 reject(attempt(b));
 sql(`insert into tongs.paid_execution_control_revisions(revision,pricing_activation_enabled,provider_execution_enabled,owner_budget_spending_enabled,reason,actor_id)
 select coalesce(max(revision),0)+1,true,true,true,'Disposable Henry mock only','${admin}' from tongs.paid_execution_control_revisions`);
 assert.equal(sql(service+"select (pricing_activation_enabled and provider_execution_enabled and owner_budget_spending_enabled)::int from tongs.paid_execution_control_revisions order by revision desc limit 1;commit"),'1');
 reject({query:attempt(b).query.replace(budget,randomUUID())});
 reject(attempt(a));reject(attempt(b,randomUUID(),'production'));reject(attempt(b,randomUUID(),'development',randomUUID()));
 paid('sub_creator',a,'creator','monthly','invoice',iso(-60000),iso(3600000));
 reject({query:attempt(b).query.replace(w,randomUUID())});
 sql(`update tongs.henry_terms set mode='live' where budget='${budget}'`);
 reject(attempt(b),/no rows/);
 sql(`update tongs.henry_terms set mode='test',customer_limit=null where budget='${budget}'`);
 reject(attempt(a));
 sql(`update tongs.henry_terms set customer_limit=5120 where budget='${budget}'`);
 const compete=rows=>Promise.all(rows.map(row=>new Promise((resolve,reject)=>{
  const child=spawn('docker',pg());let err='';child.stdout.resume();child.stderr.on('data',s=>err+=s);
  child.on('error',reject);child.on('close',code=>{
   if(code && !/Henry operating authority unavailable|duplicate key|Henry duplicate|replay conflict/.test(err))reject(Error(err));
   else resolve(code?null:row);
  });child.stdin.end(row.query);
 })));
 const winners=(await compete([attempt(a),attempt(b)])).filter(Boolean);
 assert.equal(winners.length,1);
 const id=winners[0].id;
 const finish=(op,data)=>sql(service+`select tongs.henry_finish('${op}',${data});commit`);
 finish(id,'null,null,null,null,false');reject(attempt(b));
 finish(id,"'mock',1000,0,200,false");
 assert.equal(sql(`select amount_micros from tongs.owner_cost_valuations where attempt_id='${id}'`),'650');
 revise('active',11000);
 reject(winners[0]); const own=attempt(b);sql(own.query);
 // 11,000 - 650 - 5,120 leaves room for a second reservation. Replaying
 // the canonical owner's operation must fail independently of either cap.
 reject(own,/duplicate|replay conflict|submission denied/);
 revise('paused',11000);reject(attempt(b));
 finish(own.id,"'mock2',1000,200,200,true");
 assert.equal(sql(`select amount_micros from tongs.owner_cost_valuations where attempt_id='${own.id}'`),'605');
 assert.equal(sql("select count(*) from tongs.owner_cost_operations where originating_tool='henry'"),'2');
 // A low-cost settled attempt cannot free its unique operation ID. Exercise
 // the service reader and two independent dispatchers racing for one slot.
 revise('active',51200);
 const slot=attempt(b);
 const same=await compete([slot,slot]);
 assert.equal(same.filter(Boolean).length,1);
 finish(slot.id,"'slot',1000,200,200,true");
 reject(slot,/duplicate|replay conflict|submission denied/);
 assert.equal(sql(service+`select count(*) from tongs.owner_cost_operations o
  join tongs.owner_cost_attempt_events e on e.attempt_id=o.operation_id
  join tongs.owner_cost_valuations v on v.attempt_id=o.operation_id
  where o.operation_id='${slot.id}' and o.financial_environment='test' and o.runtime_environment='development'
   and o.creation_evidence->>'owner'='true' and e.lifecycle_state='succeeded' and v.amount_micros=605;commit;`),'1');
}
