// Focused native entitlement authorization fixture. No hosted writes, suppliers,
// customer data, financial activation, database installation or historical replay.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-entitlement-security-${randomUUID()}`;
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
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;grant usage on schema auth,tongs to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
${['ai_mode','ai_decision_type','ai_funding_source'].map(type).join('\n')}
${['account_balances','org_members','workspaces','workspace_members','organization_ai_policy','member_ai_policy','ai_usage_ledger'].map(table).join('\n')}
create table tongs.user_ai_keys_safe(user_id uuid,provider text,status text,updated_at timestamptz);
${['org_role_rank','assert_org_role','workspace_role_rank','get_my_workspace_role','has_workspace_role','resolve_ai_policy_legacy','resolve_ai_policy','resolve_ai_access_policy','admin_get_user_ai_inspection','admin_get_user_ai_access_inspection'].map(n=>fn(n)).join('\n')}
${fn('has_workspace_role','"_workspace_id"')}
${currentResolver}
-- Exact browser/service execution boundaries for affected and trusted routines.
revoke all on all functions in schema tongs from public,anon,authenticated,service_role;
grant execute on function tongs.resolve_membership_entitlement(uuid,uuid,uuid),tongs.admin_get_user_ai_access_inspection(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function tongs.admin_get_user_ai_inspection(uuid,uuid,uuid) to service_role;
do $$declare p record;begin for p in select oid::regprocedure as f from pg_proc where pronamespace='tongs'::regnamespace and proname in('resolve_ai_policy','resolve_ai_policy_legacy','resolve_ai_access_policy') loop execute format('grant execute on function %s to service_role',p.f);if p.f::text like 'tongs.resolve_ai_access_policy(%' then execute format('grant execute on function %s to authenticated',p.f);end if;end loop;end$$;
insert into tongs.account_balances(user_id,plan_item_id,plan_entitled) values('${member}','creator',true),('${target}','studio',true),('${outsider}','founder',false);
insert into tongs.org_members(org_id,user_id,org_role) values('${org}','${admin}','admin'),('${org}','${member}','member'),('${org}','${target}','member'),('${foreignOrg}','${outsider}','owner');
insert into tongs.workspaces(id,name,created_by,org_id) values('${workspace}','Fixture workspace','${admin}','${org}'),('${foreignWorkspace}','Foreign workspace','${outsider}','${foreignOrg}');
insert into tongs.workspace_members(workspace_id,user_id,role) values('${workspace}','${target}','editor'),('${workspace}','${member}','viewer');
create function public.check_true(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denied command: %',command;exception when insufficient_privilege then null;end$$;
`;
const original=`${as(member)}
select public.check_true((select active_plan_code='studio' and workspace_role='editor' and org_role='member' from tongs.resolve_membership_entitlement('${target}','${org}','${workspace}')),'original cross-user entitlement/role disclosure');
select public.check_true((select active_plan_code='creator' and org_toolbox_allowed from tongs.resolve_membership_entitlement('${member}','${org}','${workspace}')),'legitimate self entitlement read');
reset role;${as(admin)}select public.check_true((select active_plan_code='studio' from tongs.admin_get_user_ai_access_inspection('${org}','${target}',null)),'legitimate admin inspection');reset role;
create table public.entitlement_before as select * from tongs.resolve_membership_entitlement('${member}','${org}','${workspace}');
create table public.policy_before as select * from tongs.resolve_ai_policy('${org}','${workspace}','${member}','hearth',p_write_ledger=>false);
select 'ENTITLEMENT_BASELINE_REPRODUCED';`;
const secured=`
${as(member)}
select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${target}','${org}','${workspace}')$cmd$);
select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${outsider}',null,null)$cmd$);
select public.denied($cmd$select * from tongs.resolve_membership_entitlement(null,null,null)$cmd$);
select public.denied($cmd$select * from tongs._resolve_membership_entitlement_internal('${target}',null,null)$cmd$);
select public.denied($cmd$select * from tongs._inspect_membership_entitlement('${target}','${org}','${workspace}')$cmd$);
select public.denied($cmd$select * from tongs.admin_get_user_ai_access_inspection('${org}','${target}',null)$cmd$);
select public.denied($cmd$select * from tongs.resolve_ai_access_policy('${org}','${workspace}','${target}','hearth',p_write_ledger=>false)$cmd$);
select public.denied($cmd$select * from tongs.resolve_ai_policy('${org}','${workspace}','${target}','hearth',p_write_ledger=>false)$cmd$);
select public.denied($cmd$select * from tongs.resolve_ai_policy_legacy('${org}','${workspace}','${target}','hearth',p_write_ledger=>false)$cmd$);
select public.check_true((select active_plan_code='creator' and org_toolbox_allowed and workspace_role='viewer' and org_role='member' from tongs.resolve_membership_entitlement('${member}','${org}','${workspace}')),'self entitlement/role read retained');
select public.check_true((select decision_type='ALLOW' and selected_funding_source='org_shared_credits' from tongs.resolve_ai_access_policy('${org}','${workspace}','${member}','hearth',p_write_ledger=>false)),'self policy remains functional');
reset role;
${as(outsider)}select public.check_true((select not org_toolbox_allowed and not is_founder_entitled and profile_tier='free' from tongs.resolve_membership_entitlement('${outsider}',null,null)),'unfunded founder label is not entitlement');reset role;
${as(admin)}
select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${target}','${org}','${workspace}')$cmd$);
select public.check_true((select active_plan_code='studio' and workspace_role='editor' from tongs.admin_get_user_ai_access_inspection('${org}','${target}','${workspace}')),'authorized admin target inspection');
select public.check_true((select workspace_role='owner' from tongs.admin_get_user_ai_access_inspection('${org}','${admin}','${workspace}')),'workspace creator remains owner');
select public.denied($cmd$select * from tongs.admin_get_user_ai_access_inspection('${org}','${outsider}',null)$cmd$);
select public.denied($cmd$select * from tongs.admin_get_user_ai_access_inspection('${org}','${target}','${foreignWorkspace}')$cmd$);
select public.denied($cmd$select * from tongs.admin_get_user_ai_access_inspection('${foreignOrg}','${outsider}',null)$cmd$);
select public.denied($cmd$select * from tongs._inspect_membership_entitlement('${target}','${org}',null)$cmd$);
reset role;
insert into tongs.org_members(org_id,user_id,org_role) values('${org}','${outsider}','member');
${as(admin)}select public.check_true((select workspace_role is null from tongs.admin_get_user_ai_access_inspection('${org}','${outsider}','${workspace}')),'unassigned target inspection');reset role;
delete from tongs.org_members where org_id='${org}' and user_id='${outsider}';
-- Revoked/demoted administrators lose inspection authority on the next call.
begin;update tongs.org_members set org_role='member' where org_id='${org}' and user_id='${admin}';
${as(admin)}select public.denied($cmd$select * from tongs.admin_get_user_ai_access_inspection('${org}','${target}',null)$cmd$);reset role;rollback;
${as(admin,'service_role')}
select public.check_true((select active_plan_code='studio' from tongs.resolve_membership_entitlement('${target}','${org}','${workspace}')),'checked service read');
select public.check_true((select active_plan_code='studio' from tongs.resolve_membership_entitlement('${target}',null,null)),'service global plan inspection');
select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${target}','${foreignOrg}',null)$cmd$);
select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${target}','${org}','${foreignWorkspace}')$cmd$);
select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${member}',null,'${foreignWorkspace}')$cmd$);
select public.denied($cmd$select * from tongs._resolve_membership_entitlement_internal('${target}',null,null)$cmd$);
select public.check_true((select active_plan_code='studio' from tongs.admin_get_user_ai_inspection('${org}','${target}','${workspace}')),'legacy service admin projection retained');
select public.denied($cmd$select * from tongs.admin_get_user_ai_inspection('${org}','${target}','${foreignWorkspace}')$cmd$);
select public.check_true((select decision_type='ALLOW' from tongs.resolve_ai_policy('${org}','${workspace}','${target}','hearth',p_write_ledger=>false)),'trusted policy computation retained');
select public.check_true((select decision_type='ALLOW' from tongs.resolve_ai_policy_legacy('${org}','${workspace}','${target}','hearth',p_write_ledger=>false)),'legacy policy computation retained');
select public.check_true((select decision_type='HARD_DENY' from tongs.resolve_ai_policy(null,null,'${outsider}','hearth',p_write_ledger=>false)),'policy denies missing canonical entitlement');
reset role;
${as(member,'anon')}select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${member}',null,null)$cmd$);reset role;
select set_config('request.jwt.claims','{"role":"authenticated"}',false);set role authenticated;
select public.denied($cmd$select * from tongs.resolve_membership_entitlement('${member}',null,null)$cmd$);reset role;
select public.check_true((select count(*)=0 from tongs.ai_usage_ledger),'read and inspection tests have no accounting writes');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"${member}"}',false);
select public.check_true(not exists((select * from tongs.resolve_membership_entitlement('${member}','${org}','${workspace}') except select * from public.entitlement_before) union all (select * from public.entitlement_before except select * from tongs.resolve_membership_entitlement('${member}','${org}','${workspace}'))),'entitlement_before projection identical');
select public.check_true(not exists((select * from tongs.resolve_ai_policy('${org}','${workspace}','${member}','hearth',p_write_ledger=>false) except select * from public.policy_before) union all (select * from public.policy_before except select * from tongs.resolve_ai_policy('${org}','${workspace}','${member}','hearth',p_write_ledger=>false))),'policy_before projection identical');
select 'ENTITLEMENT_SCOPE_PASS';`;

let created=false;
try {
 docker(['create','--name',name,'--label','forge.entitlement-security=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'final PostgreSQL server ready');
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 assert.match(docker(psql,setup+'\n'+original),/ENTITLEMENT_BASELINE_REPRODUCED/);
 if(!process.argv.includes('--baseline-only'))assert.match(docker(psql,readFileSync('supabase/migrations/20261211023035_entitlement_reads_self_scoped.sql','utf8')+'\n'+secured),/ENTITLEMENT_SCOPE_PASS/);
 console.log(JSON.stringify({baselineReproduced:true,secured:!process.argv.includes('--baseline-only'),syntheticOnly:true}));
}finally{if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.entitlement-security'],'test');docker(['rm','-f',name]);}}
