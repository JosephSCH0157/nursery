// Focused native SQL regression fixture, not a database installation or historical
// certification. No network, hosted database, Stripe, supplier or real user data.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-financial-enforcement-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const table=n=>{const i=baseline.indexOf(`CREATE TABLE IF NOT EXISTS "tongs"."${n}" (`);assert.ok(i>0,n);return baseline.slice(i,baseline.indexOf('\n);',i)+3);};
const fn=n=>{const i=baseline.indexOf(`CREATE OR REPLACE FUNCTION "tongs"."${n}"(`);assert.ok(i>0,n);const body=/\bAS (\$[a-zA-Z_]*\$)/.exec(baseline.slice(i));assert.ok(body,n);const start=i+body.index+body[0].length;const end=baseline.indexOf(body[1],start);assert.ok(end>start,n);return baseline.slice(i,end+body[1].length+1);};
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [user,other,operator,workspace,episode,platform,account,otherAccount]=[1,2,3,4,5,6,7,8].map(id);
const claims=(u=user,role='service_role')=>`select set_config('request.jwt.claims','${JSON.stringify({role,sub:u})}',false);`;
const tables=['owner_operating_budgets','owner_operating_budget_revisions','owner_operating_budget_consumptions','owner_operating_budget_reconciliation_adjustments','owner_cost_operations','owner_cost_provider_attempts','owner_cost_attempt_events','funding_reservations','funding_reservation_events','customer_deposits','customer_deposit_refunds','customer_deposit_consumptions','legacy_deposit_credit_conversions','legacy_deposit_conversion_consumptions','legacy_deposit_conversion_refunds','customer_operation_reliefs','customer_operation_relief_corrections','accounting_journal_events','accounting_journal_entries','ai_credits','ai_credit_reservations','ai_credit_reservation_events'];
const functions=['reserve_ai_credits','_ai_credit_active_holds','_accounting_payload_hash','_require_accounting_service_role','_create_accounting_event','_assert_accounting_event_balanced','_owner_operating_budget_effective_consumption','_owner_operating_budget_effective_consumed','_funding_reservation_state','_active_funding_hold','_unconsumed_deposit_credit_units','_available_deposit_credit_units','record_customer_deposit_refund','authorize_owner_cost_provider_attempt','append_owner_cost_attempt_event'];
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;create schema extensions;create extension pgcrypto with schema extensions;
grant usage on schema auth,tongs to anon,authenticated,service_role;
create table auth.users(id uuid primary key);insert into auth.users values('${user}'),('${other}'),('${operator}');
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
create function tongs.is_platform_operator(u uuid) returns boolean language sql as $$select u='${operator}'::uuid$$;
create table tongs.episodes(id uuid primary key,workspace_id uuid);
create table tongs.workspace_members(workspace_id uuid,user_id uuid);
insert into tongs.episodes values('${episode}','${workspace}');insert into tongs.workspace_members values('${workspace}','${user}'),('${workspace}','${other}');
${tables.map(table).join('\n')}
alter table tongs.owner_operating_budgets add primary key(id);
alter table tongs.owner_cost_operations add primary key(operation_id);
alter table tongs.owner_cost_provider_attempts add primary key(attempt_id),add unique(operation_id,attempt_number);
alter table tongs.owner_cost_attempt_events add primary key(attempt_event_id),add unique(attempt_id,event_sequence);
alter table tongs.customer_deposits add primary key(id);
alter table tongs.ai_credits add primary key(user_id);
create sequence tongs.ai_credit_reservation_events_id_seq;
alter table tongs.ai_credit_reservation_events alter column id set default nextval('tongs.ai_credit_reservation_events_id_seq');
alter table tongs.funding_reservations add primary key(id);
${functions.map(fn).join('\n')}
create function public.ok(v boolean,label text) returns void language plpgsql as $$begin if v is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'expected denial: %',command;exception when insufficient_privilege then null;end$$;
${claims()}`;
const terms=(u=null,env='test')=>JSON.stringify({financial_environment:env,beneficiary_user_id:u,request_ceiling_micros:100,maximum_duration_ms:2000,maximum_prompt_bytes:0});
const budget=(b)=>`insert into tongs.owner_operating_budgets(id,environment,provider,route,sku,currency,period_start,period_end,created_by)
values('${b}','development','openai','anvil.realtime_transcription','gpt-4o-mini-transcribe','USD',now()-interval '1 minute',now()+interval '1 day','${operator}');`;
const approve=(b,u,max=200,status='active',env='test')=>`${claims(operator,'authenticated')}select tongs.revise_anvil_operating_allowance('${b}','${status}',${max},'${terms(u,env)}','synthetic explicit approval');${claims()}`;
const operation=(n,{u=user,ab=account,model='gpt-4o-mini-transcribe',duration=1000,env='test',pb=platform}={})=>`insert into tongs.owner_cost_operations(operation_id,operation_key,request_fingerprint,payload_hash,financial_environment,runtime_environment,originating_tool,operation_type,workspace_id,workpiece_id,owner_operating_budget_id,creation_evidence,created_at)
values('${id(n)}','synthetic-operation-${n}',repeat('a',64),repeat('b',64),'${env}','development','anvil','openai_asr_chunk','${workspace}','${episode}',${pb?`'${pb}'`:'null'},'${JSON.stringify({model,operating_user_id:u,account_operating_budget_id:ab,verified_duration_ms:duration,verified_prompt_bytes:0})}',now());`;
const denied=q=>`select public.denied($cmd$${q}$cmd$);`;
const attempt=(n)=>`select tongs.authorize_owner_cost_provider_attempt('${id(n+1000)}','${id(n)}',1,'synthetic-attempt-${n}',repeat('c',64),'openai','audio_transcriptions','gpt-4o-mini-transcribe','gpt-4o-mini-transcribe',repeat('d',64),'{}',now());`;
const submit=(n)=>`select tongs.append_owner_cost_attempt_event('${id(n+2000)}','${id(n+1000)}',2,'submitted',null,'{}','{}',now());`;
const controls=`${budget(platform)}${budget(account)}${budget(otherAccount)}
${denied(operation(10))}
${denied(`select tongs.read_anvil_operating_allowance('${user}','test','development','gpt-4o-mini-transcribe');`)}
${approve(platform,null)}${approve(account,user)}${approve(otherAccount,other)}
select public.ok((tongs.read_anvil_operating_allowance('${user}','test','development','gpt-4o-mini-transcribe')->>'platform_budget_id')='${platform}', 'service admission resolves approved platform scope');
select public.ok((tongs.read_anvil_operating_allowance('${user}','test','development','gpt-4o-mini-transcribe')->>'account_budget_id')='${account}', 'service admission resolves approved member scope');
${denied(operation(11,{u:other}))}${denied(operation(12,{duration:2001}))}${denied(operation(13,{env:'live'}))}${denied(operation(14,{model:'unapproved-model'}))}${denied(operation(15,{pb:null}))}
${operation(16)}${attempt(16)}${submit(16)}
select public.ok((select anvil_request_ceiling_micros=100 from tongs.owner_cost_operations where operation_id='${id(16)}'),'approved ordinary member funded without customer credits');
${approve(account,user,100)}${denied(operation(17))}
${approve(platform,null,100)}${denied(operation(18,{u:other,ab:otherAccount}))}
${approve(platform,null,200)}${approve(account,user,200)}${operation(19)}${attempt(19)}
${approve(account,user,200,'paused')}${denied(submit(19))}
${approve(account,user,200)}delete from tongs.workspace_members where user_id='${user}';${denied(submit(19))}
insert into tongs.workspace_members values('${workspace}','${user}');
${denied(`select tongs.reserve_ai_credits('${user}','legacy-operation','anvil','transcription','audio',1,repeat('a',64),'{}','${id(98)}');`)}
${denied(`select * from tongs.apply_ai_token_delta('${user}',-1,'legacy','${id(99)}',null);`)}
${claims(user,'authenticated')}set role authenticated;
${denied(`select tongs.read_anvil_operating_allowance('${user}','test','development','gpt-4o-mini-transcribe');`)}
${denied(`select tongs.revise_anvil_operating_allowance('${account}','active',999,'${terms(user)}','not operator');`)}
reset role;${claims()}
begin;
${budget(id(41))}${budget(id(42))}${approve(id(41),null,200,'active','live')}${approve(id(42),user,200,'active','live')}
${operation(43,{pb:id(41),ab:id(42),env:'live'})}${attempt(43)}${submit(43)}
select public.ok((select anvil_request_ceiling_micros=100 from tongs.owner_cost_operations where operation_id='${id(43)}'),'same approved path in Live');rollback;
select 'ANVIL_ALLOWANCE_CONTROLS_PASS';`;
const reversals=['test','live'].map((env,i)=>{
 const d=id(200+i),r=id(300+i);
 return `begin;
 insert into tongs.ai_credits(user_id,token_balance) values('${user}',1000000) on conflict do nothing;
 insert into tongs.customer_deposits(id,user_id,stripe_mode,stripe_event_id,stripe_session_id,pack_id,currency,gross_amount_micros,credit_units,journal_event_id,received_at)
 values('${d}','${user}','${env}','evt_${env}','cs_${env}','ai_small','USD',10000,100,'${id(400+i)}',now());
 insert into tongs.funding_reservations(id,quote_id,user_id,operation_id,funding_source_type,funding_source_id,currency,reserved_customer_charge_micros,reserved_credit_units,reserved_wholesale_spend_micros,idempotency_key,funding_environment)
 values('${r}','${id(500+i)}','${user}','refund-pending-${env}','customer_deposit','${d}','USD',10000,100,5000,'refund-pending-${env}','${env}');
 insert into tongs.funding_reservation_events(id,reservation_id,sequence,event_type,event_key) values('${id(600+i)}','${r}',1,'reserved','reserved-${env}');
 insert into tongs.funding_reservation_events(id,reservation_id,sequence,event_type,event_key) values('${id(610+i)}','${r}',2,'provider_attempt_shadowed','allowed-before-refund-${env}');
 select tongs.record_customer_deposit_refund('${id(700+i)}','${d}','re_partial_${env}','evt_partial_${env}','refund',4000,now(),'{}');
 select public.ok(tongs._unconsumed_deposit_credit_units('${d}')=60,'partial refund removes correct units');
 ${denied(`insert into tongs.funding_reservation_events(id,reservation_id,sequence,event_type,event_key) values('${id(620+i)}','${r}',3,'provider_attempt_shadowed','denied-after-refund-${env}');`)}
 select tongs.record_customer_deposit_refund('${id(710+i)}','${d}','dp_${env}','evt_dispute_${env}','dispute',6000,now(),'{}');
 select public.ok(tongs._available_deposit_credit_units('${d}')=0,'fully reversed credits unavailable');
 select public.ok((select token_balance=1000000 from tongs.ai_credits where user_id='${user}'),'historical projection retained only as evidence');
 select public.ok((select available_balance=0 from tongs.get_my_ai_credit_account()),'compatibility projection reports no spendable value');
 ${denied(`select tongs.reserve_ai_credits('${user}','legacy-${env}','hearth','text','text',1,repeat('a',64),'{}','${id(720+i)}');`)}
 ${denied(`select * from tongs.apply_ai_token_delta('${user}',-1,'legacy','${id(730+i)}',null);`)}
 select tongs.record_customer_deposit_refund('${id(710+i)}','${d}','dp_${env}','evt_dispute_${env}','dispute',6000,now(),'{}');
 select public.ok((select count(*)=2 from tongs.customer_deposit_refunds where deposit_id='${d}'),'reversal replay idempotent');rollback;`;
}).join('\n');
let created=false;
try {
 docker(['create','--name',name,'--label','forge.financial-enforcement=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 docker(psql,setup);
 docker(psql,`${claims()}begin;
 insert into tongs.ai_credits(user_id,token_balance) values('${user}',100);
 insert into tongs.customer_deposits(id,user_id,stripe_mode,stripe_event_id,stripe_session_id,pack_id,currency,gross_amount_micros,credit_units,journal_event_id,received_at)
 values('${id(900)}','${user}','test','evt_baseline','cs_baseline','ai_small','USD',10000,100,'${id(901)}',now());
 select tongs.record_customer_deposit_refund('${id(902)}','${id(900)}','re_baseline','evt_refund_baseline','refund',10000,now(),'{}');
 select public.ok(tongs._available_deposit_credit_units('${id(900)}')=0,'baseline canonical reversal complete');
 select tongs.reserve_ai_credits('${user}','legacy-after-refund','hearth','text','text',1,repeat('a',64),'{}','${id(903)}');
 select public.ok((select count(*)=1 from tongs.ai_credit_reservations where id='${id(903)}'),'baseline stale legacy balance remained spendable');rollback;`);
 docker(psql,`begin;${operation(9,{pb:null})}rollback;`); // Original unapproved owner-cost admission reproduced.
 docker(psql,readFileSync('supabase/migrations/20261210182742_targeted_financial_enforcement.sql','utf8'));
 assert.match(docker(psql,controls),/ANVIL_ALLOWANCE_CONTROLS_PASS/);
 docker(psql,claims()+reversals);
 // Two concurrent admissions contend for one remaining global request ceiling.
 docker(psql,`${approve(platform,null,300)}${approve(account,user,300)}${approve(otherAccount,other,300)}`);
 const race=sql=>new Promise(resolve=>{const p=spawn('docker',psql,{windowsHide:true});let out='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>out+=b);p.on('close',code=>resolve({code,out}));p.stdin.end(`${claims()}begin;${sql}select pg_sleep(0.2);commit;`);});
 const results=await Promise.all([race(operation(30)),race(operation(31,{u:other,ab:otherAccount}))]);
 assert.equal(results.filter(r=>r.code===0).length,1,JSON.stringify(results));
 assert.match(results.find(r=>r.code!==0).out,/allowance exhausted/);
 // Upgrade the same isolated fixture only after the predecessor controls pass.
 docker(psql,table('owner_cost_valuations')+fn('record_owner_cost_valuation'));
 docker(psql,readFileSync('supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql','utf8'));
 const pair=[id(51),id(52)];
 const limits=(maximum,ceiling=52000,environment='test')=>pair.map((b,i)=>
   approve(b,i?user:null,maximum,'active',environment).replace('"request_ceiling_micros":100','"request_ceiling_micros":'+ceiling)).join('');
 const chunk=(n,opts={})=>operation(n,{pb:pair[0],ab:pair[1],...opts})
   .replace('"verified_prompt_bytes":0','"verified_prompt_bytes":0,"reservation_contract":"anvil-single-block-v1"');
 const usage=JSON.stringify({audio_input_tokens:100,text_input_tokens:0,output_tokens:10,provider_reported_usage:true});
 const event=(n,state,code)=>`select tongs.append_owner_cost_attempt_event('${id(n+3000)}','${id(n+1000)}',3,'${state}','fixture','${usage}','{"http_status":${code}}',now());`;
 const valuation=(n,amount)=>`select tongs.record_owner_cost_valuation('${id(n+4000)}','test-value-${n}','${id(n+1000)}','openai_asr',null,
   'usage_calculated',${amount},'USD','journal_recognized',null,'${usage}','{"reservation_contract":"anvil-single-block-v1"}',now());`;
 docker(psql,claims()+approve(platform,null,300,'paused')+approve(account,user,300,'paused')+pair.map(budget).join('')+
   limits(1000000,51999)+denied(chunk(53))+limits(52350)+denied(chunk(54,{duration:2001}))+
   denied(chunk(55).replace('"verified_prompt_bytes":0','"verified_prompt_bytes":1'))+
   denied(chunk(56,{env:'live'}))+denied(chunk(57,{u:other})));
 docker(psql,claims()+`begin;${limits(52350,52000,'live')}${chunk(58,{env:'live'})}${attempt(58)}${submit(58)}rollback;`);
 // The platform and account overlap. A 20th full reservation would exceed $1.
 docker(psql,claims()+'begin;'+limits(1000000)+Array.from({length:19},(_,i)=>chunk(100+i)).join('')+
   denied(chunk(119))+'rollback;');
 docker(psql,claims()+`begin;update tongs.owner_operating_budgets set period_end=now()-interval '1 second' where id='${pair[0]}';${denied(chunk(59))}rollback;`);
 for (const [mode,code] of [['submission_unknown',0],['response_captured',200],['definitively_rejected',429]]) {
   docker(psql,claims()+'begin;'+chunk(61)+attempt(61)+submit(61)+event(61,mode,code)+
     (mode==='response_captured'?valuation(61,1):'')+denied(chunk(62))+'rollback;');
 }
 docker(psql,claims()+'begin;'+chunk(63)+attempt(63)+submit(63)+event(63,'definitively_rejected',400)+chunk(64)+'rollback;');
 docker(psql,claims()+chunk(65,{duration:2000})+attempt(65)+submit(65)+denied(chunk(66))+
   event(65,'response_captured',200)+denied(chunk(66))+valuation(65,350)+limits(52349)+denied(chunk(66))+limits(52350));
 const competing=await Promise.all([race(chunk(67)),race(chunk(68))]);
 assert.equal(competing.filter(r=>r.code===0).length,1,JSON.stringify(competing));
 assert.match(competing.find(r=>r.code!==0).out,/allowance exhausted/);
 console.log('PASS ASR settlement, 52000 reserved, 350 journaled, 51650 released, expiry, denial and concurrent reuse');
 // Isolated H470-shape unit fixture. No historical data, grants or paid calls.
 const capacity=readFileSync('supabase/migrations/20261111180013_storage_capacity_authority.sql','utf8');
 const historical=readFileSync('supabase/migrations/20261113175455_storage_historical_accounting.sql','utf8');
 docker(psql,`
 create table tongs.account_authority_classifications(user_id uuid primary key,account_class text);
 create table tongs.account_admissions(user_id uuid primary key,effective_state text);
 insert into tongs.account_admissions select id,'admitted' from auth.users;
 insert into tongs.account_authority_classifications values('${user}','owner'),('${other}','customer');
 create table tongs.owner_testing_principals(user_id uuid,status text,revision integer);
 insert into tongs.owner_testing_principals values('${user}','enabled',1),('${other}','enabled',1);
 create table tongs.customer_spending_quotes(id uuid,user_id uuid,workspace_id uuid,tool text,currency text,financial_environment text,pricing_revision_id uuid,expires_at timestamptz,full_cost_ceiling_micros bigint);
 create table tongs.spending_quote_authority_bindings(quote_id uuid,acting_user_id uuid,payer_kind text,payer_user_id uuid,owner_principal_revision int,preference_revision_id uuid);
 create table tongs.private_pricing_revisions(id uuid,policy_id uuid);
 create table tongs.private_pricing_policies(id uuid,sku text,provider text);
 ${['ai_funding_preference_revisions','organization_funding_account_revisions','organization_shared_spend_permission_revisions','paid_execution_control_revisions'].map(table).join('\n')}
 ${['_reject_accounting_mutation','_transition_owner_authority_agrees','_require_pricing_service_role','_current_paid_execution_control'].map(fn).join('\n')}
 create function tongs._active_hammer_owner_sponsorship_for_quote(uuid) returns table(owner_budget_id uuid,beneficiary_user_id uuid) language sql as $$select null::uuid,null::uuid where false$$;
 alter table tongs.account_authority_classifications add column revision integer default 1;
 create table tongs.account_balances(user_id uuid,plan_item_id text,plan_entitled boolean);
 create table tongs.workspaces(id uuid,created_by uuid);
 insert into tongs.workspaces values('${workspace}','${user}'),('${id(98)}','${other}');
 alter table tongs.workspace_members add column role text default 'admin';
 create schema storage;
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb,version text,owner uuid,owner_id text,created_at timestamptz);
 create function tongs._storage_quarantine_matches(storage.objects) returns boolean language sql as $$select false$$;
 create function tongs._storage_historical_matches(storage.objects) returns boolean language sql as $$select false$$;
 create function tongs._current_financial_environment() returns text language sql as $$select 'test'::text$$;
 create function tongs.billing_item_is_plan(text) returns boolean language sql as $$select $1='creator'$$;
 create function tongs.billing_storage_entitled_bytes(text) returns bigint language sql as $$select 0::bigint$$;
 create table tongs.subscription_cycle_receipts(user_id uuid,stripe_subscription_id text,stripe_mode text,purchase_type text,plan_item_id text,period_start timestamptz,period_end timestamptz);
 create table tongs.subscription_service_periods(user_id uuid,subscription_id text,stripe_mode text,purchase_type text,item_id text,period_start timestamptz,period_end timestamptz);
 create table tongs.billing_subscriptions(user_id uuid,stripe_subscription_id text,status text,current_period_end timestamptz,purchase_type text,item_id text);
 ${capacity.slice(capacity.indexOf('create function tongs._storage_capacity_workspace'),capacity.indexOf('create function tongs._storage_capacity_entitlement'))}
 ${historical.slice(historical.indexOf('create or replace function tongs._storage_capacity_usage'),historical.indexOf('create or replace function tongs._enforce_storage_capacity'))}
 `);
 docker(psql,readFileSync('supabase/migrations/20261230022736_canonical_platform_owner_entitlements.sql','utf8'));
 const own=n=>chunk(n,{ab:null});
 docker(psql,claims()+`
 create trigger funding_reservations_owner_budget_cap before insert on tongs.funding_reservations for each row execute function tongs._validate_owner_budget_reservation();
 select public.ok(tongs._resolve_spending_authority('${user}','${workspace}','test.route')->>'payer_kind'='owner_testing','ignore absent personal preference');
 select public.ok(tongs._resolve_spending_authority('${other}','${workspace}','test.route')->>'payer_kind'='personal','testing principal cannot confer product ownership');
 insert into tongs.private_pricing_revisions values('${id(712)}','${id(713)}');
 insert into tongs.private_pricing_policies values('${id(713)}','test.sku','openai');
 insert into tongs.customer_spending_quotes values('${id(710)}','${user}','${workspace}','test.route','USD','test','${id(712)}',now()+interval '1 hour',500);
 insert into tongs.spending_quote_authority_bindings values('${id(710)}','${user}','owner_testing','${user}',1);
 insert into tongs.owner_operating_budgets(id,environment,provider,route,sku,currency,period_start,period_end,created_by)
 values('${id(711)}','test','openai','test.route','test.sku','USD',now()-interval '1 minute',now()+interval '1 day','${operator}');
 select public.ok(not tongs._platform_owner_quote_budget('${id(710)}','${id(711)}'),'unbound budget denied');
 insert into tongs.platform_owner_budget_scopes(budget_id,financial_environment,approval_reference) values('${id(711)}','test','fixture');
 insert into tongs.paid_execution_control_revisions(revision,pricing_activation_enabled,owner_budget_spending_enabled,provider_execution_enabled,reason)
 values(1,true,true,true,'fixture');
 insert into tongs.owner_operating_budget_revisions(budget_id,revision,status,maximum_amount_micros,reason,actor_id,journal_event_id)
 values('${id(711)}',1,'active',500,'fixture','${operator}','${id(718)}');
 select public.ok(tongs._platform_owner_quote_budget('${id(710)}','${id(711)}'),'exact platform coverage');
 select public.ok(tongs._select_customer_funding_for_quote('${id(710)}')->>'funding_source_id'='${id(711)}','platform funding selected');
 insert into tongs.funding_reservations(id,quote_id,user_id,operation_id,funding_source_type,funding_source_id,currency,reserved_customer_charge_micros,reserved_credit_units,reserved_wholesale_spend_micros,idempotency_key,funding_environment)
 values('${id(717)}','${id(710)}','${user}','owner-valid','owner_budget','${id(711)}','USD',0,0,500,'owner-valid','owner_internal');
 begin;
 update tongs.account_authority_classifications set account_class='customer' where user_id='${user}';
 ${denied(`insert into tongs.funding_reservation_events(id,reservation_id,sequence,event_type,event_key) values('${id(719)}','${id(717)}',2,'provider_attempt_shadowed','revoked');`)}
 rollback;
 update tongs.customer_spending_quotes set financial_environment='live';
 select public.ok(not tongs._platform_owner_quote_budget('${id(710)}','${id(711)}'),'no cross-environment owner spend');
 update tongs.customer_spending_quotes set financial_environment='test';
 ${denied(`insert into tongs.funding_reservations(id,quote_id,user_id,operation_id,funding_source_type,funding_source_id,currency,reserved_customer_charge_micros,reserved_credit_units,reserved_wholesale_spend_micros,idempotency_key,funding_environment)
 values('${id(715)}','${id(710)}','${user}','owner-reject','customer_deposit','${id(716)}','USD',100,1,500,'owner-reject','test');`)}
 select public.ok(not has_table_privilege('authenticated','tongs.platform_owner_budget_scopes','insert')
   and not has_table_privilege('service_role','tongs.platform_owner_budget_scopes','insert'),'no API scope grants');
 begin;
 ${operation(720).replace("'anvil','openai_asr_chunk'","'hearth','owner_chat'").replace('"verified_prompt_bytes":0','"schema":"forge.owner-execution-operation.v2","authenticated_user_id":"'+user+'","account_authority_revision":1,"legacy_owner_principal_revision":1')}
 ${attempt(720)}
 update tongs.account_admissions set effective_state='blocked' where user_id='${user}';
 ${denied(submit(720))}
 update tongs.account_admissions set effective_state='admitted' where user_id='${user}';
 ${submit(720)}
 rollback;
 create trigger fixture after insert on storage.objects for each row execute function tongs._enforce_storage_capacity();
 select public.ok(not has_function_privilege('authenticated','tongs._platform_owner_entitled(uuid)','execute'),'private classification');
 select public.ok(not tongs._platform_owner_entitled('${operator}'),'operator alone denied');
 select public.ok((select org_toolbox_allowed and active_plan_code is null and not founders_club_flag from tongs._resolve_membership_entitlement_internal('${user}',null,'${workspace}')),'owner no plan');
 select public.ok((select not org_toolbox_allowed from tongs._resolve_membership_entitlement_internal('${other}',null,'${workspace}')),'admin is not owner');
 insert into storage.objects(bucket_id,name,metadata) values
 ('forge-workpieces','${user}/${workspace}/media/take.webm','{"size":6200000000}'),
 ('forge-workpieces','${user}/${workspace}/hammer/edit.json','{"size":195}');
 select public.ok((tongs.read_my_storage_capacity()->>'used_bytes')::bigint=6200000195 and (tongs.read_my_storage_capacity()->>'total_bytes') is null,'owner retained bytes');
 do $$begin
 insert into storage.objects(bucket_id,name,metadata) values('forge-workpieces','${other}/${id(98)}/asset','{"size":1}');
 raise exception 'customer quota bypass'; exception when sqlstate 'PF001' then null; end$$;
 insert into tongs.billing_subscriptions values('${other}','sub','active',now()+interval '1 day','subscription','creator');
 insert into tongs.subscription_cycle_receipts values('${other}','sub','test','subscription','creator',now(),now()+interval '1 day');
 select public.ok((tongs._storage_capacity_entitlement('${other}')->>'total_bytes')::bigint=5368709120,'customer paid capacity');
 begin;
 ${limits(104700)}
 update tongs.owner_operating_budgets set period_end=now()-interval '1 second' where id='${pair[1]}';
 select public.ok(tongs.read_anvil_operating_allowance('${user}','test','development','gpt-4o-mini-transcribe')->>'funding_basis'='platform_owner','platform only');
 ${denied(chunk(300,{u:other,ab:null}))}
 ${own(301)}${attempt(301)}
 update tongs.account_authority_classifications set account_class='customer' where user_id='${user}';
 ${denied(submit(301))}${denied(own(302))}
 select public.ok((tongs.read_my_storage_capacity()->>'delete_only')::boolean,'revoked owner');
 update tongs.account_authority_classifications set account_class='owner' where user_id='${user}';
 update tongs.account_admissions set effective_state='suspended' where user_id='${user}';
 ${denied(submit(301))}
 rollback;
 `);
 docker(psql,claims()+limits(104700)+`update tongs.owner_operating_budgets set period_end=now()-interval '1 second' where id='${pair[1]}';`+
  own(303)+attempt(303)+submit(303)+denied(own(304))+event(303,'response_captured',200)+valuation(303,350));
 const ownerRace=await Promise.all([race(own(305)),race(own(306))]);
 assert.equal(ownerRace.filter(r=>r.code===0).length,1,JSON.stringify(ownerRace));
 assert.match(ownerRace.find(r=>r.code!==0).out,/allowance exhausted/);
 console.log('PASS owner no plan, no personal allowance, storage usage, revocation, settlement and shared ceiling race');
 console.log(JSON.stringify({originalUnapprovedAdmissionReproduced:true,originalReversedLegacySpendingReproduced:true,approvedMember:true,accountAndPlatformCaps:true,revocation:true,concurrentAdmission:true,refundAndDispute:true,testLiveParity:true,legacySpendingDenied:true,syntheticOnly:true}));
} finally {if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.financial-enforcement'],'test');docker(['rm','-f',name]);}}
