// Targeted B1 + shared tail. No external endpoints or credential inputs.
import {deriveNativeInactiveRouteInsert,NATIVE_INACTIVE_ROUTE_SOURCE} from './lib/h444-er1-native-inactive-route-fixture.mjs';
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {nativeAuthMigrationScript} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {databaseContainerArgs,verifyDatabaseContainer,databaseSha,databaseJwt,
  DATABASE_RESTRICT_DEFAULTS_SQL,DATABASE_INSTALL_FILES,DATABASE_NORMAL_CLI,
  DATABASE_TOOL_CHUNK_WRITER,publicDatabaseToolChunks,verifyPublicDatabaseCli} from './lib/production-certification-database.mjs';

const run=(cmd,args,input)=>execFileSync(cmd,args,{input,timeout:150000,maxBuffer:16<<20,stdio:['pipe','pipe','pipe']});
const git=(...args)=>run('git',args).toString().trim();
const predecessor='384ab3e8c56384144b5c0083f7582a04d37df024';
const candidateSha=git('rev-parse','HEAD');
const name='20261230112521_anvil_customer_accounting.sql';
const dir='supabase/migrations/';
const b1='database/canonical-baseline-v1/supabase/';
const base='20261021020814_canonical_baseline_v1.sql';
assert.equal(git('rev-parse',predecessor+':supabase/migrations'),'bcfbeef330adeca56b05c06a48bcd426f4e67f4d');
const names=git('ls-tree','--name-only',predecessor+':supabase/migrations').split(/\r?\n/).filter(n=>n.endsWith('.sql'));
assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.sql')).sort(),[...names,name]);
const files=[base,...names.filter(n=>n>='20261022000000'),name].map(n=>{
 const bytes=n===name?readFileSync(dir+n):
 run('git',['show',predecessor+':'+(n===base?b1+'migrations/':dir)+n]);
 return {name:n,base64:bytes.toString('base64'),sha256:databaseSha(bytes)};
});
assert.equal(files.length,59);
assert.equal(files.at(-1).sha256,'052ccb3e9aedd67025093224c349d6425127920f33fc78c6a1bc8532766dfcf8');
assert.equal(files.at(-2).sha256,'79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8');
const config=run('git',['show',predecessor+':'+b1+'config.toml']).toString().replace(/^port = 55322$/m,'port = 5432');
const cli=verifyPublicDatabaseCli(process.cwd());
const docker=(args,input)=>run('docker',args,input).toString().trim();
assert.equal(docker(['info','--format','{{.OSType}}']),'linux');
assert.match(docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']),/^(npipe:|unix:)/);
assert.ok(!process.env.DOCKER_HOST);
console.log('baseline-v1',name,files.at(-1).sha256);
for(const lane of ['permissive','restrictive']){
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
  assert.equal(sql("select count(*) from supabase_migrations.schema_migrations"),'58');
  assert.match(sql('select row_to_json(x) from forge_meta.database_lineage x'),/baseline-v1/);
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(-1)});
  js(DATABASE_NORMAL_CLI,{password});
  assert.equal(sql("select count(*) from supabase_migrations.schema_migrations"),'59');
  console.log(lane,'migrated');
  await exercise(sql,pg); await races(sql,pg);
 }catch(e){
  console.error((e.stderr?.toString()||e.message).replaceAll(password,'[private]').replaceAll(secret,'[private]').replace(/Applying migration.*\n/g,'').slice(0,1100));
  process.exitCode=1;break;
 }finally{
  for(const {verify,id} of owned){verify();docker(['rm','-f',id]);}
 }
}
import {buildSyntheticNativeIdentitySeed,buildFiniteSyntheticCapacitySeed} from './lib/h444-er1-native-execution.mjs';
async function exercise(sql,pg){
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

async function races(sql,pg){
 const seedId=randomUUID(),seed=buildSyntheticNativeIdentitySeed(seedId);
 sql(seed.sql); sql(buildFiniteSyntheticCapacitySeed(seedId,{environmentProfile:'canonical-baseline-test-seed-v1'}).sql); sql(hammerFixture(seed.ids));
 const {actor:a,otherActor:b,workspace:w,workpiece:e,operator:admin}=seed.ids;
 const budget=randomUUID(),token=randomUUID();
 const auth=(u,query)=>sql(`begin;set local role authenticated;set local request.jwt.claims='{"role":"authenticated","sub":"${u}"}';${query};commit`);
 sql(`insert into tongs.workspace_members(workspace_id,user_id,role,created_by) values('${w}','${b}','editor','${a}');
 insert into tongs.legacy_account_admission_cohort(user_id) values('${a}'),('${b}') on conflict do nothing;
 insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,reason)
 select user_id,1,gen_random_uuid(),'grant','legacy',user_id,'disposable paid member'
 from tongs.legacy_account_admission_cohort where user_id in ('${a}','${b}') and user_id not in(select user_id from tongs.account_admissions);
 insert into tongs.owner_operating_budgets(id,environment,provider,route,sku,currency,period_start,period_end,created_by)
 values('${budget}','development','openai','anvil.realtime_transcription','gpt-4o-mini-transcribe','USD',now()-interval '1 minute',now()+interval '1 hour','${admin}');
 insert into tongs.anvil_terms(mode,plan,cadence,effective_at,granted_ms,budget,ceiling_micros)
 values('test','studio','quarterly',now()-interval '1 day',1000,'${budget}',1000000);
 insert into tongs.anvil_sponsors values('${w}','test','sub_studio');
 insert into tongs.subscription_refresh_commits values('${token}','test','sub_studio',1,'evt','{"interval":"quarterly"}',null,now());
 insert into tongs.subscription_service_periods values('test','invoice','${a}','sub_studio','subscription','studio',
 now()-interval '1 minute',now()+interval '1 hour','{"status":"paid","amount_paid":100,"billing_reason":"subscription_cycle"}','${token}');
 insert into tongs.anvil_capacity values('test',2,1);`);
 auth(admin,`select tongs.revise_anvil_operating_allowance('${budget}','active',1000000,
 '{"financial_environment":"test","request_ceiling_micros":52000,"maximum_duration_ms":2000,"maximum_prompt_bytes":0}','isolated fixture')`);
 let pool=sql('select id from tongs.anvil_periods');
 assert.match(pool,/^[a-f0-9-]{36}$/);
 const usage=u=>JSON.parse(auth(u,`select tongs.read_my_anvil_usage('${w}')`));
 const session=(u,act,ticket=null)=>JSON.parse(auth(u,`select tongs.anvil_session('${w}','${act}',${ticket?"'"+ticket+"'":'null'})`));
 assert.doesNotMatch(auth(a,'select tongs.read_my_customer_funding()'),/wholesale/i);
 assert.equal(usage(b).remaining_ms,1000);
 sql("update tongs.anvil_capacity set slots=1");
 const firstTicket=session(a,'join').ticket;
 assert.equal(session(b,'join').state,'full');
 const queued=session(b,'wait');
 assert.equal(queued.state,'waiting');
 assert.equal(session(b,'wait').state,'busy');
 session(a,'leave',firstTicket);
 assert.equal(session(b,'poll',queued.ticket).state,'offered');
 assert.equal(sql("select expires>now()+interval '55 seconds' and expires<=now()+interval '60 seconds' from tongs.anvil_sessions"),'t');
 assert.equal(session(b,'accept',queued.ticket).state,'active');
 assert.equal(usage(b).remaining_ms,1000);
 sql("update tongs.anvil_capacity set slots=2");
 const tickets={[a]:session(a,'join').ticket,[b]:queued.ticket};
 const service=`begin; set local role service_role;set local request.jwt.claims='{"role":"service_role"}';`;
 const lookup=(user,env)=>`select tongs.read_anvil_operating_allowance('${user}','${env}','development',
   'gpt-4o-mini-transcribe','${w}','${e}')->>'funding_basis';`;
 assert.equal(sql(service+lookup(b,'test')+'commit;'),'subscription');
 assert.throws(()=>sql(service+lookup(b,'live')+'commit;'),err=>/authority required/.test(err.stderr.toString()));
 assert.equal(sql(`begin;
 insert into tongs.account_authority_classifications(user_id,account_class,revision,reason,configured_by)
 values('${b}','owner',1,'disposable owner regression','${admin}');
 set local role service_role;set local request.jwt.claims='{"role":"service_role"}';
 ${lookup(b,'test')} rollback;`),'platform_owner');
 function attempt(user,ms,rev=randomUUID()){
  const op=randomUUID(),id=randomUUID();
  const evidence=JSON.stringify({model:'gpt-4o-mini-transcribe',operating_user_id:user,period_id:pool,session_ticket:tickets[user],
   source_asset_revision:rev,verified_duration_ms:ms,duration_units:ms*48,verified_prompt_bytes:0,reservation_contract:'anvil-single-block-v1'});
  return {user,op,id,rev,query:service+`
  select tongs.establish_owner_cost_operation('${op}','synthetic-operation-${op}',repeat('a',64),'test','development','anvil','openai_asr_chunk',
  '${w}','${e}',null,null,null,'${budget}','${evidence}',now());
  select tongs.authorize_owner_cost_provider_attempt('${id}','${op}',1,'synthetic-attempt-${id}',repeat('c',64),'openai','audio_transcriptions','gpt-4o-mini-transcribe','gpt-4o-mini-transcribe',repeat('d',64),'{}',now());
  select tongs.append_owner_cost_attempt_event(gen_random_uuid(),'${id}',2,'submitted',null,'{}','{}',now());select pg_sleep(0.3);commit;`};
 }
 const compete=rows=>Promise.all(rows.map(row=>new Promise((resolve,reject)=>{
  const child=spawn('docker',pg());let err='';child.stdout.resume();child.stderr.on('data',s=>err+=s);
  child.on('error',reject);child.on('close',code=>{
   if(code && !/allowance exhausted|duplicate key/.test(err))reject(Error(err));
   else resolve(code?null:row);
  });child.stdin.end(row.query);
 })));
 const first=(await compete([attempt(a,800),attempt(b,800)])).filter(Boolean);
 assert.equal(first.length,1);
 assert.equal(usage(a).remaining_ms,200);
 sql(service+`select tongs.append_owner_cost_attempt_event(gen_random_uuid(),'${first[0].id}',3,'submission_unknown','synthetic','{}','{}',now());commit;`);
 assert.equal(usage(a).remaining_ms,1000);
 const revoked=attempt(b,250);
 const [admit,send]=revoked.query.split('select tongs.append_owner_cost_attempt_event');
 sql(admit+'commit;');
 sql(`update tongs.workspace_members set role='viewer' where user_id='${b}' and workspace_id='${w}'`);
 assert.throws(()=>sql(service+'select tongs.append_owner_cost_attempt_event'+send),
  err=>/authority required/.test(err.stderr.toString()));
 sql(service+`select tongs.release_unsent_anvil('${revoked.op}','${b}');commit;`);
 sql(`update tongs.workspace_members set role='editor' where user_id='${b}' and workspace_id='${w}'`);
 assert.equal(usage(a).remaining_ms,1000);
 assert.deepEqual(await compete([attempt(first[0].user,800,first[0].rev)]),[null]);
 const both=(await compete([attempt(a,500),attempt(b,500)])).filter(Boolean);
 assert.equal(both.length,2);
 assert.equal(usage(b).remaining_ms,0);
 const evidence='{"audio_input_tokens":100,"text_input_tokens":0,"output_tokens":10,"provider_reported_usage":true}';
 for(const {id} of both)sql(service+`
  select tongs.append_owner_cost_attempt_event(gen_random_uuid(),'${id}',3,'response_captured','synthetic','${evidence}','{"http_status":200}',now());
  select tongs.record_owner_cost_valuation(gen_random_uuid(),'synthetic-valuation-${id}','${id}','openai_asr',null,
  'usage_calculated',350,'USD','journal_recognized',null,'${evidence}','{"reservation_contract":"anvil-single-block-v1"}',now());
  select tongs.append_owner_cost_attempt_event(gen_random_uuid(),'${id}',4,'succeeded','synthetic','${evidence}','{}',now());commit;`);
 assert.equal(usage(a).used_ms,0);
 for(const row of both){
  const ack="select tongs.ack_anvil_result('"+row.op+"')";
  const before=usage(a).used_ms;
  auth(row.user===a?b:a,ack);
  assert.equal(usage(a).used_ms,before);
  auth(row.user,ack);auth(row.user,ack);
 }
 assert.equal(usage(a).used_ms,1000);assert.equal(usage(b).usage.length,1);assert.equal(usage(a).usage.length,2);
 assert.equal(sql('select count(*) from tongs.anvil_notices'),'5');
 assert.deepEqual(await compete([attempt(a,1)]),[null]);
 assert.equal(sql("select count(*) from tongs.anvil_operating_report where phase='pre-beta' and stage='owner_cost_valuations'"),'2');
 assert.equal(sql("select count(*) from tongs.anvil_recording_inventory"),'0');
 const inventory=sql(`begin;
 insert into storage.buckets(id,name) values('forge-workpieces','forge-workpieces') on conflict do nothing;
 insert into storage.objects(bucket_id,name,owner_id,metadata,version)
 select 'forge-workpieces','workpieces/${e}/recordings/'||x||'.webm','${a}','{"size":26392}'::jsonb,gen_random_uuid()::text
 from unnest(array['unfinished','unlinked']) x;
 insert into tongs.workpiece_files(workpiece_id,path,file_type,content_type,bytes,hash_value,storage_key,
 written_by_tool,written_by_tool_version,written_by_lane)
 values('${e}','recordings/unfinished.webm','recording','video/webm',26392,repeat('a',64),
 'workpieces/${e}/recordings/unfinished.webm','anvil','disposable','forge-managed');
 select string_agg(disposition,',' order by disposition),sum(bytes::bigint),
 tongs._storage_capacity_usage('${a}')->>'used_bytes' from tongs.anvil_recording_inventory;
 rollback;`);
 assert.equal(inventory,'review,unmatched|52784|52784');
 assert.equal(sql("select count(*) from tongs.anvil_reporting_boundaries"),'0');
 assert.equal(sql("select count(*) from tongs.anvil_holds where state='used'"),'2');
 sql(`insert into tongs.subscription_service_periods
  select stripe_mode,'renewal',user_id,subscription_id,purchase_type,item_id,period_end,period_end+interval '3 months',evidence,source_refresh_token
  from tongs.subscription_service_periods where invoice_id='invoice';
  select tongs._anvil_provision('test','sub_studio',max(ends)) from tongs.anvil_periods;`);
 assert.equal(sql("select count(*) from tongs.anvil_periods where used=0 and held=0 and granted=48000"),'1');
 assert.equal(usage(b).remaining_ms,0);
 assert.equal(sql("select count(*) from tongs.anvil_periods"),'2');
 // Late confirmation remains attributed to its original period. Bring
 // forward only the isolated fixture clock boundary, never reset counters.
 sql(`update tongs.anvil_periods set ends=now()-interval '1 second' where id='${pool}';
 update tongs.anvil_periods set starts=now() where id<>'${pool}'`);
 assert.equal(usage(a).remaining_ms,1000);
 const stale=attempt(a,1);
 assert.throws(()=>sql(stale.query),err=>/Anvil allowance changed/.test(err.stderr.toString()));
 pool=sql("select id from tongs.anvil_periods where used=0");
 assert.deepEqual(await compete([attempt(a,500,both[0].rev)]),[null]);
 const [late]=await compete([attempt(b,350)]);
 assert.ok(late);
 const second=sql("select id from tongs.anvil_periods where used=0");
 sql(`update tongs.anvil_periods set ends=clock_timestamp() where id='${second}';
 insert into tongs.anvil_periods(mode,subscription,payer,starts,ends,terms,invoice,granted,ceiling)
 select mode,subscription,payer,ends,now()+interval '5 days',terms,'third',granted,ceiling from tongs.anvil_periods where id='${second}'`);
 sql(service+`select tongs.append_owner_cost_attempt_event(gen_random_uuid(),'${late.id}',3,'submission_unknown','synthetic','{}','{}',now());commit`);
 assert.equal(usage(a).remaining_ms,1000);
 assert.equal(sql("select sum(held) from tongs.anvil_periods"),'0');
 assert.equal(sql("select sum(used) from tongs.anvil_periods"),'48000');
 // Current paid individual offer, independent of the shared pool.
 const personal=randomUUID(),org=randomUUID(),personalToken=randomUUID();
 sql(`insert into tongs.orgs(id,name,created_by) values('${org}','Independent','${b}');
 insert into tongs.workspaces(id,name,created_by,org_id) values('${personal}','Independent','${b}','${org}');
 insert into tongs.anvil_terms(mode,plan,cadence,effective_at,granted_ms,budget,ceiling_micros)
 values('test','creator','monthly',now()-interval '2 days',6000,'${budget}',500000),
 ('test','pro','monthly',now()-interval '2 days',12000,'${budget}',1000000);
 insert into tongs.subscription_refresh_commits values('${personalToken}','test','sub_personal',1,'evt_private','{"interval":"monthly"}',null,now());
 insert into tongs.subscription_service_periods values('test','paid','${b}','sub_personal','subscription','creator',
 now()-interval '1 day',now()+interval '1 day','{"status":"paid","amount_paid":100,"billing_reason":"subscription_cycle"}','${personalToken}'),
 ('test','upgrade','${b}','sub_personal','subscription','pro',now(),now()+interval '1 day',
 '{"status":"paid","amount_paid":50,"billing_reason":"subscription_update"}','${personalToken}');`);
 const individual=()=>JSON.parse(auth(b,`select tongs.read_my_anvil_usage('${personal}')`));
 assert.equal(individual().remaining_ms,9000);
 assert.throws(()=>auth(a,`select tongs.read_my_anvil_usage('${personal}')`));
 assert.equal(usage(b).remaining_ms,1000);
 sql(`update tongs.workspace_members set role='viewer' where workspace_id='${w}' and user_id='${b}'`);
 assert.throws(()=>usage(b));
 assert.equal(individual().remaining_ms,9000);
 console.log('Studio admission, competing holds, release, replay, settlement, notifications and visibility passed');
}
// Existing isolated retained-take regression from hammer-anvil-linux.mjs, before Studio collaboration.
function hammerFixture({workspace:w,workpiece:p,actor:u,otherActor:o}){
 return `begin;
 set local statement_timeout='15s';
 set local lock_timeout='2s';
 insert into tongs.hammer_recording_import_requests
 (id,workspace_id,workpiece_id,operation_id,request_fingerprint,state,media_path,original_filename,
 expected_media_hash,expected_media_bytes,expected_media_content_type,verified_media_hash,verified_media_bytes,verified_media_content_type,
 storage_bucket,storage_key,hammer_version,imported_by,committed_at)
 select id,'${w}','${p}',id,h,'committed',path,'fixture.webm',h,500,'video/webm',h,500,'video/webm',
 'forge-workpieces','workpieces/${p}/'||path,'fixture','${u}',now()+i*interval '1 second'
 from (select i,gen_random_uuid() id,repeat(i::text,64) h,'recordings/imports/generated/'||repeat(i::text,64)||'.webm' path from generate_series(1,3)i) s;
 insert into tongs.hammer_workpiece_state(workspace_id,workpiece_id,updated_by,prep_status)
 values('${w}','${p}','${u}','idle') on conflict do nothing;
 set local role authenticated;
 set local request.jwt.claims='{"role":"authenticated","sub":"${o}"}';
 do $test$
 declare a uuid;b uuid; first_id uuid;second_id uuid;r jsonb;
 begin
 if tongs.list_hammer_retained_takes('${w}','${p}') is not null or
  (tongs.select_hammer_retained_take('${w}','${p}',gen_random_uuid(),null,'foreign-op')->>'outcome') is distinct from 'denied' then
   raise exception 'foreign selection'; end if;
 begin
  perform tongs.read_anvil_operating_allowance('${u}','test','development','gpt-4o-mini-transcribe');
  raise exception 'authenticated ASR allowance read';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims','{"role":"authenticated","sub":"${u}"}',true);
 r:=tongs.list_hammer_retained_takes('${w}','${p}');
 if jsonb_array_length(r->'takes') is distinct from 3 then raise exception 'take count'; end if;
 a:=(r#>>'{takes,0,keep_id}')::uuid;b:=(r#>>'{takes,1,keep_id}')::uuid;
 r:=tongs.select_hammer_retained_take('${w}','${p}',a,null,'choose-first');
 first_id:=(r#>>'{canonical_recording,id}')::uuid;
 if first_id is null then raise exception 'first take'; end if;
 begin
  perform tongs.select_hammer_retained_take('${w}','${p}',b,first_id,'rollback-switch');
  raise exception sqlstate 'P0099';
 exception when sqlstate 'P0099' then null;end;
 if (tongs.list_hammer_retained_takes('${w}','${p}')->>'current_id')::uuid is distinct from first_id then raise exception 'switch rollback';end if;
 r:=tongs.select_hammer_retained_take('${w}','${p}',b,first_id,'choose-second');
 second_id:=(r#>>'{canonical_recording,id}')::uuid;
 if second_id is null or second_id=first_id then raise exception 'second take';end if;
 if (tongs.select_hammer_retained_take('${w}','${p}',b,first_id,'choose-second')->>'outcome') is distinct from 'duplicate'
 or (tongs.select_hammer_retained_take('${w}','${p}',a,first_id,'stale-editor')->>'outcome') is distinct from 'conflict' then raise exception 'CAS or replay';end if;
 r:=tongs.select_hammer_retained_take('${w}','${p}',a,second_id,'restore-first');
 if (r#>>'{canonical_recording,id}')::uuid is distinct from first_id then raise exception 'restore';end if;
 if (tongs.adopt_latest_kept_take_for_hammer('${w}','${p}','adopt-newest')->>'outcome') is distinct from 'adopted' then raise exception 'latest';end if;
 end $test$;
 reset role;
 set local role service_role;
 set local request.jwt.claims='{"role":"service_role"}';
 do $test$ begin
 begin
 perform tongs.read_anvil_operating_allowance('${u}','test','development','gpt-4o-mini-transcribe');
 raise exception 'unfunded ASR';
 exception when insufficient_privilege then
 if sqlerrm <> 'approved platform and account Anvil allowances required' then raise; end if;
 end;
 end $test$;
 rollback;`;
}
