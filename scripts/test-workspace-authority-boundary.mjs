// Bounded native GRANT/RLS/RPC regression on synthetic rows, not a database
// installation or historical replay. No hosted access or persistent volumes.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-workspace-security-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const table=n=>{const start=baseline.indexOf(`CREATE TABLE IF NOT EXISTS "tongs"."${n}" (`);assert.ok(start>0);return baseline.slice(start,baseline.indexOf('\n);',start)+3);};
const fn=(n,parameter='')=>{const start=baseline.indexOf(`CREATE OR REPLACE FUNCTION "tongs"."${n}"(${parameter}`);assert.ok(start>0,n);return baseline.slice(start,baseline.indexOf('$$;',start)+3);};
const policies=[...baseline.matchAll(/CREATE POLICY [\s\S]*?;\r?\n/g)].map(m=>m[0]).filter(s=>/ON "tongs"\."(?:workspaces|workspace_members)" /.test(s));
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [owner,admin,target,org,workspace,otherOrg,outsider]=[1,2,3,4,5,6,7].map(id);
const as=user=>`select set_config('request.jwt.claims','${JSON.stringify({role:'authenticated',sub:user})}',false);set role authenticated;`;
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;
grant usage on schema auth,tongs to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
create table tongs.org_members(org_id uuid,user_id uuid,org_role text,primary key(org_id,user_id));
${table('workspaces')}
alter table tongs.workspaces add primary key(id);
${table('workspace_members')}
alter table tongs.workspace_members add primary key(workspace_id,user_id);
${['workspace_role_rank','get_my_workspace_role','assert_workspace_role','can_admin_org_workspace_members','workspace_add_creator_member','update_workspace_member_role','remove_workspace_member'].map(n=>fn(n)).join('\n')}
${fn('has_workspace_role','"_workspace_id"')}
create view public.workspaces with(security_invoker=true) as select id,name,created_by,created_at from tongs.workspaces;
create trigger add_creator after insert on tongs.workspaces for each row execute function tongs.workspace_add_creator_member();
alter table tongs.workspaces enable row level security;alter table tongs.workspace_members enable row level security;
${policies.join('\n')}
grant all on tongs.workspaces,tongs.workspace_members,public.workspaces to authenticated,anon,service_role;
grant select on tongs.org_members to authenticated;
-- Include column grants: revoking only table-level privileges is insufficient.
grant update(created_by,org_id) on tongs.workspaces to authenticated;
grant insert(role),update(role) on tongs.workspace_members to authenticated;
insert into tongs.org_members values('${org}','${owner}','owner'),('${org}','${admin}','admin'),('${org}','${target}','member');
insert into tongs.workspaces(id,name,created_by,org_id) values('${workspace}','Original','${owner}','${org}');
insert into tongs.workspace_members(workspace_id,user_id,role,created_by) values('${workspace}','${admin}','admin','${owner}'),('${workspace}','${target}','viewer','${owner}');
create function public.check_true(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denied command: %',command;exception when insufficient_privilege then null;end$$;
`;
const original=`begin;${as(admin)}
update tongs.workspaces set name='Allowed rename' where id='${workspace}';
select public.check_true((select name='Allowed rename' from tongs.workspaces where id='${workspace}'),'legitimate rename');
update tongs.workspaces set created_by='${admin}',org_id='${otherOrg}' where id='${workspace}';
select public.check_true(tongs.get_my_workspace_role('${workspace}')='owner','original identity escalation reproduced');
reset role;rollback;
begin;${as(admin)}update tongs.workspace_members set role='owner' where workspace_id='${workspace}' and user_id='${admin}';
select public.check_true(tongs.get_my_workspace_role('${workspace}')='owner','original membership escalation reproduced');
delete from tongs.workspace_members where workspace_id='${workspace}' and user_id='${owner}';
reset role;select public.check_true(not exists(select 1 from tongs.workspace_members where user_id='${owner}'),'original owner deletion reproduced');rollback;
select 'WORKSPACE_BASELINE_REPRODUCED';`;
const secured=`begin;${as(admin)}
select public.denied($cmd$update tongs.workspaces set created_by='${admin}' where id='${workspace}'$cmd$);
select public.denied($cmd$update tongs.workspaces set org_id='${otherOrg}' where id='${workspace}'$cmd$);
select public.denied($cmd$update public.workspaces set created_by='${admin}' where id='${workspace}'$cmd$);
select public.denied($cmd$insert into tongs.workspace_members(workspace_id,user_id,role) values('${workspace}','${outsider}','owner')$cmd$);
select public.denied($cmd$update tongs.workspace_members set role='owner' where user_id='${admin}'$cmd$);
select public.denied($cmd$delete from tongs.workspace_members where user_id='${owner}'$cmd$);
select public.denied($cmd$select tongs.set_org_workspace_membership('${org}','${workspace}','${admin}','owner')$cmd$);
select public.denied($cmd$select tongs.set_org_workspace_membership('${org}','${workspace}','${owner}',null)$cmd$);
select public.denied($cmd$select tongs.set_org_workspace_membership('${org}','${workspace}','${owner}','viewer')$cmd$);
select public.denied($cmd$select tongs.set_org_workspace_membership('${otherOrg}','${workspace}','${target}','editor')$cmd$);
select public.denied($cmd$select tongs.set_org_workspace_membership('${org}','${workspace}','${outsider}','editor')$cmd$);
select public.denied($cmd$select * from tongs.update_workspace_member_role('${workspace}','${admin}','owner')$cmd$);
update tongs.workspaces set name='Safe rename',adaptive_style_alignment_enabled=true where id='${workspace}';
select tongs.set_org_workspace_membership('${org}','${workspace}','${target}','editor');
reset role;
select public.check_true((select name='Safe rename' and created_by='${owner}' and org_id='${org}' from tongs.workspaces),'identity and attribution unchanged');
select public.check_true((select role='editor' and created_by='${owner}' from tongs.workspace_members where user_id='${target}'),'org admin legitimate update retains provenance');
${as(owner)}
select * from tongs.update_workspace_member_role('${workspace}','${target}','owner');
reset role;select public.check_true((select role='owner' from tongs.workspace_members where user_id='${target}'),'canonical owner RPC grant');rollback;
begin;${as(admin)}select tongs.set_org_workspace_membership('${org}','${workspace}','${target}',null);
select tongs.set_org_workspace_membership('${org}','${workspace}','${target}','viewer');
reset role;select public.check_true((select created_by='${admin}' from tongs.workspace_members where user_id='${target}'),'server records actor on new grant');rollback;
begin;${as(outsider)}select public.denied($cmd$select tongs.set_org_workspace_membership('${org}','${workspace}','${target}','admin')$cmd$);reset role;rollback;
begin;set role anon;select public.denied($cmd$select tongs.set_org_workspace_membership('${org}','${workspace}','${target}','admin')$cmd$);reset role;rollback;
-- The invoker trigger survives an accidental future broad API grant, while
-- trusted account cleanup/provisioning can still maintain foreign keys.
begin;grant update(created_by) on tongs.workspaces to authenticated;${as(admin)}
do $$begin update tongs.workspaces set created_by='${admin}';raise exception 'identity trigger failed';exception when sqlstate '55000' then null;end$$;
reset role;rollback;
begin;update tongs.workspaces set created_by='${admin}';rollback;
select 'WORKSPACE_AUTHORITY_PASS';`;
let created=false;
try {
 docker(['create','--name',name,'--label','forge.workspace-security=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'final PostgreSQL server ready');
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 assert.match(docker(psql,setup+'\n'+original),/WORKSPACE_BASELINE_REPRODUCED/);
 if(!process.argv.includes('--baseline-only'))assert.match(docker(psql,readFileSync('supabase/migrations/20261210130545_workspace_authority_write_boundaries.sql','utf8')+'\n'+secured),/WORKSPACE_AUTHORITY_PASS/);
 console.log(JSON.stringify({baselineReproduced:true,secured:!process.argv.includes('--baseline-only'),syntheticOnly:true}));
}finally{if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.workspace-security'],'test');docker(['rm','-f',name]);}}
