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
const predecessor='d1d2feb233223bf08f7bdb142b843811b91ccbdc';
const candidateSha=git('rev-parse','HEAD');
function requireReviewedTree(){
 const paths=['scripts/test-henry-474-linux.mjs','supabase/migrations','scripts/lib'];
 assert.equal(git('status','--porcelain','--',...paths),'','Commit certification inputs before running');
 assert.equal(candidateSha,git('rev-parse','HEAD'));
}
requireReviewedTree();
const name='20261231164803_henry_governed_model_configuration.sql';
const dir='supabase/migrations/';
const b1='database/canonical-baseline-v1/supabase/';
const base='20261021020814_canonical_baseline_v1.sql';
assert.equal(git('rev-parse',predecessor+':supabase/migrations'),'29e538566076a81e9fed09075a2b01cbd724dee7');
const names=git('ls-tree','--name-only',predecessor+':supabase/migrations').split(/\r?\n/).filter(n=>n.endsWith('.sql'));
assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.sql')).sort(),[...names,name]);
const files=[base,...names.filter(n=>n>='20261022000000'),name].map(n=>{
 const bytes=n===name?readFileSync(dir+n):
 run('git',['show',predecessor+':'+(n===base?b1+'migrations/':dir)+n]);
 return {name:n,base64:bytes.toString('base64'),sha256:databaseSha(bytes)};
});
assert.equal(files.length,61);
assert.equal(files.at(-2).sha256,'86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b');
assert.equal(files.at(-3).sha256,'5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22');
assert.equal(files.at(-4).sha256,'79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8');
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
let agreed;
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
  assert.equal(before.objectCount,17388);
  assert.equal(before.contractSha256,'0b5ea58e24d2f61b509a867831861fdfcbc806f26ebc74ab87a2384fbb662965');
  assert.equal(sql(query),'183:1:3:2a7ba34d5f9eb33bde77c7c4f017d7ad50084a942bd14f0f05de29cfcba0f072');
  const seedId=randomUUID(),seed=buildSyntheticNativeIdentitySeed(seedId);
  const oldActor=seed.ids.otherActor;
  seed.ids.otherActor='42c3de1d-bd24-41fe-abd9-640f17518b2c';
  sql(seed.sql.replaceAll(oldActor,seed.ids.otherActor));
  const {actor,workspace}=seed.ids;
  sql(`insert into tongs.henry_user_preferences(user_id,workspace_id) values('${actor}','${workspace}');
   insert into tongs.henry_events(user_id,workspace_id,event_name,surface) values('${actor}','${workspace}','fixture','test');
   insert into tongs.henry_message_state(user_id,workspace_id,message_id) values('${actor}','${workspace}','test');`);
  const inspect=name=>sql(readFileSync('scripts/lib/henry-474-'+name+'.sql','utf8'));
  const protectedData=()=>inspect('protected');
  const verify=await fixture(sql,pg,seedId,seed,oldActor);
  const snapshot=protectedData();
  assert.match(snapshot,/^[a-f0-9]{64}$/);
  const deadline=inspect('continuity');
  assert.match(deadline,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  // A change to terms alone must stop the protected-data comparison.
  const changed=sql("begin;update tongs.henry_terms set customer_limit=1;"+
    readFileSync('scripts/lib/henry-474-protected.sql','utf8')+"rollback;");
  assert.match(changed,/^[a-f0-9]{64}$/);
  assert.notEqual(changed,snapshot);
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(-1)});
  js(DATABASE_NORMAL_CLI,{password});
  assert.deepEqual(versions(),files.map(f=>f.name.slice(0,14)));
  const after=capture(sql);
  assert.equal(protectedData(),snapshot);
  assert.equal(inspect('continuity'),deadline);
  assert.equal(inspect('post'),'1');
  const installed=sql("select encode(sha256(convert_to(to_jsonb(statements)::text,'UTF8')),'hex') from supabase_migrations.schema_migrations where version='20261231164803'");
  console.log('474 installed statements',installed);
  assert.equal(installed,'707cc910f7db275f406d447f493e1221dcf8ea97b64aa9a97d76f5c1c8a88de7');
  assert.equal(surface(),pre);
  const projection=sql(query);
  assert.equal(projection,'259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d');
  console.log('474 projection',projection);
  const old=new Map(before.entries.map(r=>[r.category+'|'+r.identity,r.sha256]));
  const changes=after.entries.filter(r=>{
   const k=r.category+'|'+r.identity, hash=old.get(k);old.delete(k);return hash!==r.sha256;
  });
  assert.equal(old.size,0);
  console.log('catalog',lane,after.objectCount,after.contractSha256,changes.length,databaseSha(JSON.stringify(changes)));

  assert.equal(after.objectCount,17453);
  assert.equal(after.contractSha256,'0b859a63615b5c35fead6d5cfed41fe1dad03a975cdb3e347b90c61a364fe7a0');
  assert.equal(changes.length,68);
  assert.equal(databaseSha(JSON.stringify(changes)),'2f80858082953a2898c9e4586bf915cd1bd0b49cf72c55260dd4fc8307af8a90');
  for(const c of changes)assert.ok(/^tongs\._?henry_/.test(c.identity) ||
    (c.category==='dependency_set' && c.identity==='public+tongs'),c.identity);
  if(agreed)assert.deepEqual(agreed,after.entries);
  agreed=after.entries;
  await verify();
  console.log(lane,'474 all invariants passed');
  proof.lanes.push({lane,pre,projection,prior:before.contractSha256,catalog:after.contractSha256,
   delta:databaseSha(JSON.stringify(changes)),changes:changes.length,count:after.objectCount,priorCount:before.objectCount,installed,protectedUnchanged:true,continuity:true,legacySettlement:true,postVerified:true});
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
 console.log('HENRY_474_FIXTURE '+JSON.stringify({...proof,completedAt:new Date().toISOString()}));
}
import {buildSyntheticNativeIdentitySeed,buildFiniteSyntheticCapacitySeed} from './lib/h444-er1-native-execution.mjs';
async function fixture(sql,pg,seedId,seed,oldActor){
 sql(buildFiniteSyntheticCapacitySeed(seedId,{environmentProfile:'canonical-baseline-test-seed-v1'}).sql.replaceAll(oldActor,seed.ids.otherActor));
 const {actor:a,otherActor:b,workspace:w,workpiece:e,operator:admin}=seed.ids;
 let budget='d2595c17-ad02-4477-8785-e61391af0275';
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
 const compete=rows=>Promise.all(rows.map(row=>new Promise((resolve,reject)=>{
  const child=spawn('docker',pg());let err='';child.stdout.resume();child.stderr.on('data',s=>err+=s);
  child.on('error',reject);child.on('close',code=>{
   if(code && !/Henry probe unavailable|Henry unresolved|Henry rehearsal stopped|Henry dispatch mismatch|Henry suspended|Henry operating authority unavailable|duplicate key|Henry duplicate|replay conflict/.test(err))reject(Error(err));
   else resolve(code?null:row);
  });child.stdin.end(row.query);
 })));
 revise('active',51200);
 const original='cc295965-67ae-8426-a6d9-17497dd0f2ad';
 sql(`update tongs.henry_terms set customer_limit=null where budget='${budget}'`);
 sql(attempt(b,original).query);
 sql(service+`select tongs.henry_finish('${original}',null,null,null,null,false);commit`);
 revise('paused',51200);
 return async()=>{
 for(const role of ['anon','authenticated','service_role']){
  for(const table of ['henry_terms','henry_model_versions','henry_model_decisions']){
   assert.equal(sql(`select relrowsecurity and relforcerowsecurity and relowner='postgres'::regrole
     and not has_table_privilege('${role}',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
     from pg_class where oid='tongs.${table}'::regclass`),'t');
  }
  assert.equal(sql(`select bool_and(has_function_privilege('${role}',oid,'execute')=
    ('${role}'='service_role' and proname in ('henry_gate','henry_finish','henry_settle')))
    from pg_proc where pronamespace='tongs'::regnamespace and proname in
    ('henry_gate','henry_finish','henry_settle','henry_authorize','henry_finish_legacy','henry_guard_decision')`),'t');
 }
 const deny=(query,pattern=/Henry |permission denied|violates check|Immutable Henry/i)=>reject({query},pattern);
 const state=id=>sql(`select lifecycle_state from tongs.owner_cost_attempt_events where attempt_id='${id}' order by event_sequence desc limit 1`);
 const amount=id=>sql(`select amount_micros from tongs.owner_cost_valuations where attempt_id='${id}'`);
 const count=()=>sql(`select count(*) from tongs.owner_cost_operations where owner_operating_budget_id='${budget}'`);
 const version=(id,price=200000,model='fixture-mini',time="now()+interval '1 hour'",mode='test')=>
  `insert into tongs.henry_model_versions values('${id}','${budget}','development','${mode}','openai','${model}','${model}-v1',
   'responses.strict-text.v1','default','none',${price},20000,1250000,16384,512,now()-interval '1 hour',${time},repeat('c',64),'isolated-fixture')`;
 const decision=(id,rev,status)=>`insert into tongs.henry_model_decisions(budget,revision,version,state,actor,reason)
  values('${budget}',${rev},'${id}','${status}','${admin}','isolated approval')`;
 const gate=(id,v,phase='reserve',probe=true,u=b)=>service+
    `select tongs.henry_gate('${u}','${w}','${e}','development','${budget}','${id}',repeat('a',64),repeat('c',64),'${phase}','${v}',${probe});commit`;
 const settle=(id,model='fixture-mini-v1',tier='default',ref='resp_'+id)=>service+
   `select tongs.henry_settle('${id}','${ref}',1000,200,200,true,'${model}','${tier}',60,'usable','req_1');commit`;
 const cancel=id=>service+`select tongs.henry_settle('${id}',null,null,null,null,false,null,null,null,'dispatch_withheld',null);commit`;
 const first=randomUUID(),next=randomUUID(),v1=randomUUID(),v2=randomUUID();
 assert.equal(10-Number(count()),9);assert.equal(state(original),'submission_unknown');assert.equal(amount(original),'');
 assert.equal(sql(`select creation_evidence->>'ceiling' from tongs.owner_cost_operations where operation_id='${original}'`),'5120');
 deny(attempt(b).query);
 sql(version(v1));sql(decision(v1,1,'approved'));
 deny(gate(first,v1));revise('active',51200);
 deny(gate(first,v1),/Henry rehearsal stopped/);
 sql(version(v2,230000,'fixture-second'));sql(decision(v2,2,'approved'));
 deny(gate(first,v2),/Henry rehearsal stopped/);
 revise('active',51201);deny(gate(first,v2));revise('paused',51200);
 assert.equal(count(),'1');assert.equal(state(original),'submission_unknown');assert.equal(amount(original),'');
 const held=budget;
 // Separate synthetic budget in the same isolated DB. Never value the unknown fixture.
 budget=randomUUID();
 sql(`insert into tongs.owner_operating_budgets(id,environment,provider,route,sku,currency,period_start,period_end,created_by)
 values('${budget}','development','openai','henry.guide','henry-text','USD',now()-interval '1 minute',now()+interval '1 hour','${admin}');
 insert into tongs.henry_terms values('${budget}','test',250000,25000,2000000,null)`);
 revise('active',51200);
 const x=randomUUID(),y=randomUUID(),z=randomUUID(),p=randomUUID();
 deny(gate(first,x));sql(version(x));deny(gate(first,x));
 const retired=randomUUID(),expired=randomUUID(),wrong=randomUUID();
 sql(version(retired,200000,'gpt-5-mini'));deny(decision(retired,1,'approved'));
 sql(version(expired,200000,'test',"now()-interval '1 second'"));deny(decision(expired,1,'approved'));
 sql(version(wrong,200000,'test',undefined,'live'));deny(decision(wrong,1,'approved'));
 deny(version(randomUUID(),100000,'alien').replace('responses.strict-text.v1','unsupported'));
 sql(decision(x,1,'approved'));deny(decision(x,2,'verified'));
 deny(gate(first,randomUUID()));deny(gate(first,x,'reserve',false));
 deny(gate(first,x).replace('development','production'));deny(gate(first,x).replace(w,randomUUID()));
 deny(gate(first,x).replace(e,randomUUID()));deny(gate(first,x).replace("repeat('c'","repeat('d'"));
 deny(gate(first,x,'reserve',true,a));
 deny(`update tongs.henry_model_versions set input_rate=1 where version='${x}'`);
 const dispatch=(id,v,probe=true,u=b)=>gate(id,v,'dispatch',probe,u);
 const other=budget;budget=held;revise('active',51200);budget=other;
 deny(gate(first,x),/Henry suspended/);
 budget=held;revise('paused',51200);budget=other;
 const race=await compete([first,next].map(id=>({id,query:gate(id,x)})));
 assert.equal(race.filter(Boolean).length,1);
 const win=race.find(Boolean).id;
 sql(dispatch(win,x));deny(dispatch(win,x));deny(cancel(win));
 deny(service+`select tongs.henry_finish('${win}','fake',1000,0,1,true);commit`);
 sql(settle(win).replace("'usable'","'refused'"));assert.equal(state(win),'submission_unknown');assert.equal(amount(win),'');
 deny(decision(x,2,'verified'));
 sql(settle(win));assert.equal(amount(win),'414');deny(settle(win));
 sql(decision(x,2,'verified'));deny(gate(win,x,'reserve',false),/owner-cost operation replay conflict|Henry duplicate/);
 const customer=id=>gate(id,x,'reserve',false,a);
 deny(customer(p));
 paid('sub_creator',a,'creator','monthly','invoice',iso(-60000),iso(3600000));
 deny(customer(p));sql(`update tongs.henry_terms set customer_limit=3917 where budget='${budget}'`);
 sql(customer(p));sql(dispatch(p,x,false,a));deny(settle(p,'fixture-mini-v1','default','resp_'+win));
 deny(service+`select tongs.henry_finish('${original}','resp_${win}',1000,0,1,true);commit`,/already valued/);
 sql(settle(p).replace("'usable'","'provider_error'").replace(',true,',',false,'));
 assert.equal(state(p),'submission_unknown');assert.equal(amount(p),'');
 sql(settle(p));deny(customer(randomUUID()));
 const unsent=randomUUID();sql(gate(unsent,x,'reserve',false));
 sql(decision(x,3,'suspended'));deny(dispatch(unsent,x,false));sql(cancel(unsent));assert.equal(amount(unsent),'0');
 deny(gate(first,x));sql(decision(x,4,'retired'));deny(gate(first,x));deny(decision(x,5,'approved'));
 sql(version(y));sql(decision(y,5,'approved'));
 const open=randomUUID();sql(gate(open,y));sql(dispatch(open,y));
 sql(version(z,230000,'fixture-second'));sql(decision(z,6,'approved'));deny(gate(first,y));deny(gate(first,z));
 sql(settle(open));assert.equal(amount(open),'414');
 const changed=randomUUID();sql(gate(changed,z));sql(dispatch(changed,z));
 sql(settle(changed,'wrong-model'));assert.equal(state(changed),'submission_unknown');assert.equal(amount(changed),'');
 deny(cancel(changed));deny(gate(first,z));sql(settle(changed,'fixture-second-v1'));assert.equal(amount(changed),'438');
 sql(decision(z,7,'verified'));
 const unknown=randomUUID();sql(gate(unknown,z,'reserve',false));sql(dispatch(unknown,z,false));
 sql(settle(unknown,'fixture-second-v1','priority'));assert.equal(state(unknown),'submission_unknown');assert.equal(amount(unknown),'');
 deny(gate(first,z,'reserve',false));assert.equal(state(original),'submission_unknown');assert.equal(amount(original),'');
 assert.equal(sql(`select count(*) from tongs.owner_cost_operations where owner_operating_budget_id='${held}'`),'1');
 assert.equal(sql('select count(*) from tongs.anvil_terms'),'0');
 // A separate rolled-back branch proves a verified late legacy receipt is
 // still priced at v1 rates. The synthetic original stays held throughout the main lane.
 const legacy=service+`select tongs.henry_finish('${original}','resp_v1_late',1000,100,200,true);
 select amount_micros from tongs.owner_cost_valuations where attempt_id='${original}';rollback;`;
 assert.equal(sql(legacy),'628');
 assert.equal(state(original),'submission_unknown');assert.equal(amount(original),'');
 };
}
