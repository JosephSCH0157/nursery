// Synthetic native metadata boundary regression for historical and fresh view shapes.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-ai-key-security-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const fn=(n,parameter='')=>{const a=baseline.indexOf(`CREATE OR REPLACE FUNCTION "tongs"."${n}"(${parameter}`);assert.ok(a>0,n);return baseline.slice(a,baseline.indexOf('$$;',a)+3);};
const table=n=>{const a=baseline.indexOf(`CREATE TABLE IF NOT EXISTS "tongs"."${n}" (`);assert.ok(a>0,n);return baseline.slice(a,baseline.indexOf('\n);',a)+3);};
const type=n=>{const a=baseline.indexOf(`CREATE TYPE "tongs"."${n}" AS ENUM (`);assert.ok(a>0,n);return baseline.slice(a,baseline.indexOf('\n);',a)+3);};
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [admin,member,outsider,target,org,foreignOrg,workspace,foreignWorkspace]=[1,2,3,4,5,6,7,8].map(id);
const as=(user=member,role='authenticated')=>`select set_config('request.jwt.claims','${JSON.stringify({role,sub:user})}',false);set role ${role};`;
const current=readFileSync('supabase/migrations/20261210131217_billing_profile_authority.sql','utf8');
const start=current.indexOf('create or replace function tongs.resolve_membership_entitlement(');
const currentResolver=current.slice(start,current.indexOf('$$;',start)+3);
const fresh=process.argv.includes("--fresh-baseline");
const keyView=fresh?"CREATE OR REPLACE VIEW \"tongs\".\"user_ai_keys_safe\" WITH (\"security_invoker\"='true') AS\n SELECT \"user_id\",\n    \"provider\",\n    \"created_at\",\n    \"updated_at\"\n   FROM \"tongs\".\"user_ai_keys\";":"create view tongs.user_ai_keys_safe as\nselect\n  user_id,\n  provider,\n  provider_account_id,\n  key_label,\n  key_version,\n  validation_mode,\n  status,\n  created_at,\n  updated_at,\n  last_validated_at,\n  last_validation_status,\n  last_used_at\nfrom tongs.user_ai_keys;";
const setup=`set check_function_bodies=false;create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;grant usage on schema auth,tongs to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
${['ai_mode','ai_decision_type','ai_funding_source'].map(type).join('\n')}
${['account_balances','org_members','workspaces','workspace_members','organization_ai_policy','member_ai_policy','ai_usage_ledger'].map(table).join('\n')}
${table('user_ai_keys')}
alter table tongs.user_ai_keys add constraint user_ai_keys_user_provider_account_unique unique nulls not distinct(user_id,provider,provider_account_id);
alter table tongs.user_ai_keys enable row level security;
create policy user_ai_keys_select_denied on tongs.user_ai_keys for select to authenticated using(false);
create policy user_ai_keys_service_role_all on tongs.user_ai_keys to service_role using(true) with check(true);
${keyView}
${['connect_user_ai_key','disconnect_user_ai_key','get_my_ai_key_status','get_user_ai_key_for_resolution'].map(n=>fn(n)).join('\n')}

${['org_role_rank','assert_org_role','workspace_role_rank','get_my_workspace_role','has_workspace_role','resolve_ai_policy_legacy','resolve_ai_policy','resolve_ai_access_policy','admin_get_user_ai_inspection','admin_get_user_ai_access_inspection'].map(n=>fn(n)).join('\n')}
${fn('has_workspace_role','"_workspace_id"')}
${currentResolver}
${fn("set_updated_at")}
create trigger key_updated before update on tongs.user_ai_keys for each row execute function tongs.set_updated_at();
-- Exact browser/service execution boundaries for affected and trusted routines.
revoke all on all functions in schema tongs from public,anon,authenticated,service_role;
grant execute on function tongs.resolve_membership_entitlement(uuid,uuid,uuid),tongs.admin_get_user_ai_access_inspection(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function tongs.admin_get_user_ai_inspection(uuid,uuid,uuid) to service_role;
do $$declare p record;begin for p in select oid::regprocedure as f from pg_proc where pronamespace='tongs'::regnamespace and proname in('resolve_ai_policy','resolve_ai_policy_legacy','resolve_ai_access_policy') loop execute format('grant execute on function %s to service_role',p.f);if p.f::text like 'tongs.resolve_ai_access_policy(%' then execute format('grant execute on function %s to authenticated',p.f);end if;end loop;end$$;
grant execute on function tongs.get_my_ai_key_status(text),tongs.connect_user_ai_key(text,text,text,text,integer,text,timestamptz,text),tongs.disconnect_user_ai_key(text,text) to authenticated,service_role;
grant execute on function tongs.get_user_ai_key_for_resolution(uuid,text,text) to service_role;
grant all on tongs.user_ai_keys to service_role;
${fresh?'grant select on tongs.user_ai_keys_safe to service_role;':'grant select on tongs.user_ai_keys_safe to authenticated;'}
insert into tongs.user_ai_keys(user_id,provider,provider_account_id,encrypted_api_key,key_label) values('${member}','openai','member-account','synthetic-ciphertext-member','Member key'),('${target}','openai','target-account','synthetic-ciphertext-target','Target key');
insert into tongs.account_balances(user_id,plan_item_id,plan_entitled) values('${member}','creator',true),('${target}','studio',true),('${outsider}','founder',false);
insert into tongs.org_members(org_id,user_id,org_role) values('${org}','${admin}','admin'),('${org}','${member}','member'),('${org}','${target}','member'),('${foreignOrg}','${outsider}','owner');
insert into tongs.workspaces(id,name,created_by,org_id) values('${workspace}','Fixture workspace','${admin}','${org}'),('${foreignWorkspace}','Foreign workspace','${outsider}','${foreignOrg}');
insert into tongs.workspace_members(workspace_id,user_id,role) values('${workspace}','${target}','editor'),('${workspace}','${member}','viewer');
create function public.check_true(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.missing_column(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected missing column';exception when undefined_column then null;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denied command: %',command;exception when insufficient_privilege then null;end$$;
`;
const migration="supabase/migrations/20261211042629_ai_key_metadata_private_access.sql";
const original=fresh?`${as(member)}select public.denied('select * from tongs.user_ai_keys_safe');select public.missing_column($cmd$select * from tongs.get_my_ai_key_status()$cmd$);reset role;select 'KEY_BASELINE_REPRODUCED';`:`${as(member)}
select public.check_true((select key_label='Target key' and provider_account_id='target-account' from tongs.user_ai_keys_safe where user_id='${target}'),'original filtered cross-user metadata disclosure');
select public.check_true((select key_label='Member key' from tongs.get_my_ai_key_status('openai')),'legitimate self status');reset role;select 'KEY_BASELINE_REPRODUCED';`;
const secured=`
${as(member)}
select public.denied('select * from tongs.user_ai_keys_safe');
select public.denied('select provider from tongs.user_ai_keys_safe');
select public.denied($cmd$select ${fresh?'provider,updated_at':'provider_account_id,key_label,status,updated_at'} from tongs.user_ai_keys_safe where user_id='${target}'$cmd$);
select public.denied('select encrypted_api_key from tongs.user_ai_keys');
select public.denied('select * from tongs.user_ai_keys');
select public.denied($cmd$select * from tongs.get_user_ai_key_for_resolution('${target}','openai','target-account')$cmd$);
select public.check_true((select key_label='Member key' and provider_account_id='member-account' from tongs.get_my_ai_key_status(' OPENAI ')),'self status works without direct view grant');
select public.check_true((select count(*)=0 from tongs.get_my_ai_key_status('other-provider')),'provider filter does not widen scope');
select public.check_true(not exists(select 1 from tongs.get_my_ai_key_status() where key_label='Target key'),'status never returns foreign metadata');
select public.check_true((select connected from tongs.connect_user_ai_key('openai','new-synthetic-cipher','Updated own key','member-account',2)),'self connect succeeds');
select public.check_true((select connected from tongs.connect_user_ai_key('openai','replacement-synthetic-cipher','Reconnected own key','member-account',3)),'self reconnect succeeds');
select public.check_true((select not connected from tongs.disconnect_user_ai_key('openai','member-account')),'self disconnect succeeds');
reset role;
select public.check_true((select count(*)=1 from tongs.user_ai_keys where user_id='${member}'),'reconnect updates same account');
select public.check_true((select encrypted_api_key='replacement-synthetic-cipher' and key_version=3 and status='revoked' from tongs.user_ai_keys where user_id='${member}'),'self changes committed');
select public.check_true((select key_label='Target key' and status='active' and encrypted_api_key='synthetic-ciphertext-target' from tongs.user_ai_keys where user_id='${target}'),'foreign key unchanged by self operations');
${as(admin)}
select public.check_true((select byo_configured and byo_provider='openai' from tongs.admin_get_user_ai_access_inspection('${org}','${target}',null)),'checked admin inspection retained');
select public.denied($cmd$select * from tongs.admin_get_user_ai_access_inspection('${foreignOrg}','${target}',null)$cmd$);
select public.denied('select provider from tongs.user_ai_keys_safe');reset role;
${as(outsider)}select public.denied($cmd$select * from tongs.admin_get_user_ai_access_inspection('${org}','${target}',null)$cmd$);reset role;
${as(admin,'service_role')}
select public.check_true((select count(*)=2 from tongs.user_ai_keys_safe),'service metadata view access retained');
select public.check_true((select byo_configured from tongs.admin_get_user_ai_inspection('${org}','${target}',null)),'legacy checked admin projection retained');
select public.check_true((select encrypted_api_key='synthetic-ciphertext-target' from tongs.get_user_ai_key_for_resolution('${target}','openai','target-account')),'private trusted resolution retained');reset role;
${as(member,'anon')}
select public.denied('select provider from tongs.user_ai_keys_safe');
select public.denied('select * from tongs.get_my_ai_key_status()');
select public.denied($cmd$select * from tongs.connect_user_ai_key('openai','cipher')$cmd$);reset role;
select set_config('request.jwt.claims','{"role":"authenticated"}',false);set role authenticated;
select public.check_true((select count(*)=0 from tongs.get_my_ai_key_status()),'missing identity returns no metadata');
select public.denied($cmd$select * from tongs.connect_user_ai_key('openai','cipher')$cmd$);reset role;
select public.check_true((select relrowsecurity from pg_class where oid='tongs.user_ai_keys'::regclass),'base RLS remains enabled');
select public.check_true((select count(*)=0 from tongs.ai_usage_ledger),'key operations do not incur spending');
select 'KEY_SCOPE_PASS';`;

let created=false;
try {
 docker(['create','--name',name,'--label','forge.ai-key-security=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'final PostgreSQL server ready');
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 assert.match(docker(psql,setup+'\n'+original),/KEY_BASELINE_REPRODUCED/);
 if(!process.argv.includes('--baseline-only'))assert.match(docker(psql,readFileSync('supabase/migrations/20261211023035_entitlement_reads_self_scoped.sql','utf8')+'\n'+'grant select(user_id,provider) on tongs.user_ai_keys_safe to public,anon,authenticated;'+'\n'+readFileSync(migration,'utf8')+'\n'+secured),/KEY_SCOPE_PASS/);
 console.log(JSON.stringify({baselineReproduced:true,secured:!process.argv.includes('--baseline-only'),syntheticOnly:true}));
}finally{if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.ai-key-security'],'test');docker(['rm','-f',name]);}}
