// Bounded native GRANT/RLS/RPC regression on synthetic rows, not a database
// installation or historical replay. No hosted access or persistent volumes.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-workspace-creation-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const table=n=>{const start=baseline.indexOf(`CREATE TABLE IF NOT EXISTS "tongs"."${n}" (`);assert.ok(start>0);return baseline.slice(start,baseline.indexOf('\n);',start)+3);};
const fn=(n,parameter='')=>{const start=baseline.indexOf(`CREATE OR REPLACE FUNCTION "tongs"."${n}"(${parameter}`);assert.ok(start>0,n);return baseline.slice(start,baseline.indexOf('$$;',start)+3);};

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [owner,admin,member,outsider,org,foreignOrg]=[1,2,3,4,5,6].map(id);
const as=user=>`select set_config('request.jwt.claims','${JSON.stringify({role:'authenticated',sub:user})}',false);set role authenticated;`;
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;grant usage on schema auth,tongs to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
${['orgs','org_members','workspaces','workspace_members'].map(table).join('\n')}
alter table tongs.orgs add primary key(id);create unique index personal_owner on tongs.orgs(personal_owner_user_id);
alter table tongs.org_members add primary key(org_id,user_id);
alter table tongs.workspaces add primary key(id);
alter table tongs.workspace_members add primary key(workspace_id,user_id);
alter table tongs.workspaces add foreign key(org_id) references tongs.orgs(id);
${['ensure_personal_org','create_workspace_admin','create_workspace','create_workspace_with_owner','workspace_add_creator_member','set_workspace_creator'].map(n=>fn(n)).join('\n')}
create trigger creator before insert on tongs.workspaces for each row execute function tongs.set_workspace_creator();
create trigger add_creator after insert on tongs.workspaces for each row execute function tongs.workspace_add_creator_member();
create view public.workspaces with(security_invoker=true) as select id,name,created_by,created_at from tongs.workspaces;
alter table tongs.workspaces enable row level security;
${baseline.match(/CREATE POLICY "workspaces_insert_self"[\s\S]*?;/)[0]}
create policy creator_read on tongs.workspaces for select to authenticated using(created_by=auth.uid());
grant select,insert on tongs.workspaces,public.workspaces to authenticated;
-- Exercise historical column grants and PUBLIC grants as alternate admission paths.
grant insert(id,name,created_by,org_id) on tongs.workspaces to authenticated;
grant insert(name,created_by) on public.workspaces to public,anon;
revoke all on function tongs.ensure_personal_org(uuid),tongs.create_workspace_admin(text,uuid) from public;
grant execute on function tongs.ensure_personal_org(uuid),tongs.create_workspace_admin(text,uuid) to service_role;
revoke all on function tongs.create_workspace(text),tongs.create_workspace_with_owner(text) from public;
grant execute on function tongs.create_workspace(text),tongs.create_workspace_with_owner(text) to authenticated,service_role;
insert into tongs.orgs(id,name) values('${org}','Authorized org'),('${foreignOrg}','Foreign org');
insert into tongs.org_members(org_id,user_id,org_role) values('${org}','${owner}','owner'),('${org}','${admin}','admin'),('${org}','${member}','member');
create function public.check_true(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denied command: %',command;exception when insufficient_privilege then null;end$$;
`;
const original=`begin;${as(outsider)}
insert into tongs.workspaces(id,name,created_by,org_id) values('${id(100)}','Foreign intrusion','${outsider}','${foreignOrg}');
reset role;select public.check_true(exists(select 1 from tongs.workspace_members where workspace_id='${id(100)}' and user_id='${outsider}' and role='owner'),'foreign organization owner escalation reproduced');rollback;
begin;${as(owner)}select * from tongs.create_workspace_with_owner('Personal control');reset role;
select public.check_true(exists(select 1 from tongs.workspaces w join tongs.orgs o on o.id=w.org_id join tongs.workspace_members m on m.workspace_id=w.id where w.created_by='${owner}' and o.personal_owner_user_id='${owner}' and m.role='owner'),'legitimate personal creation');rollback;
select 'WORKSPACE_BASELINE_REPRODUCED';`;
const secured=`
${['anon','authenticated'].map(role=>`set role ${role};select public.denied($cmd$insert into public.workspaces(name,created_by) values('view bypass','${outsider}')$cmd$);reset role;`).join('\n')}
${as(outsider)}
select public.denied($cmd$insert into tongs.workspaces(name,created_by,org_id) values('Foreign intrusion','${outsider}','${foreignOrg}')$cmd$);
select public.denied($cmd$insert into tongs.workspaces(name,org_id) values('Implicit creator','${foreignOrg}')$cmd$);
select public.denied($cmd$select * from tongs.create_workspace_with_owner('Foreign RPC','${org}')$cmd$);
select public.denied($cmd$select * from tongs.create_workspace_with_owner('Foreign RPC','${foreignOrg}')$cmd$);
select public.denied($cmd$select tongs.create_workspace_admin('Forged owner','${owner}')$cmd$);
reset role;
${as(member)}select public.denied($cmd$select * from tongs.create_workspace_with_owner('Member RPC','${org}')$cmd$);reset role;
select public.check_true((select count(*)=0 from tongs.workspaces),'denials leave no workspace');
select public.check_true((select count(*)=0 from tongs.workspace_members),'denials leave no owner membership');
set role anon;
select public.denied($cmd$select * from tongs.create_workspace_with_owner('Anonymous')$cmd$);
select public.denied($cmd$select * from tongs.create_workspace_with_owner('Anonymous','${org}')$cmd$);reset role;
select set_config('request.jwt.claims','{}',false);set role authenticated;
select public.denied($cmd$select * from tongs.create_workspace_with_owner('Missing identity',null)$cmd$);reset role;
${as(owner)}select * from tongs.create_workspace_with_owner('Owner org','${org}');reset role;
${as(admin)}select * from tongs.create_workspace_with_owner('Admin org','${org}');reset role;
select public.check_true((select count(*)=2 from tongs.workspaces where org_id='${org}'),'authorized organization creation');
select public.check_true((select count(*)=2 from tongs.workspace_members m join tongs.workspaces w on m.workspace_id=w.id where m.user_id=w.created_by and m.created_by=w.created_by and m.role='owner'),'one attributed owner per workspace');
${as(outsider)}select * from tongs.create_workspace_with_owner();select * from tongs.create_workspace_with_owner('  ');select tongs.create_workspace('Legacy personal');reset role;
select public.check_true((select count(*)=3 from tongs.workspaces w join tongs.orgs o on o.id=w.org_id where o.personal_owner_user_id='${outsider}' and w.created_by='${outsider}'),'personal and legacy creation remain self-scoped');
select public.check_true((select count(*)=2 from tongs.workspaces where name='Workspace' and created_by='${outsider}'),'default and blank names preserved');
-- Current membership is checked for every creation, including after demotion.
begin;update tongs.org_members set org_role='member' where org_id='${org}' and user_id='${admin}';
${as(admin)}select public.denied($cmd$select * from tongs.create_workspace_with_owner('Revoked admin','${org}')$cmd$);reset role;rollback;
begin;delete from tongs.org_members where org_id='${org}' and user_id='${admin}';
${as(admin)}select public.denied($cmd$select * from tongs.create_workspace_with_owner('Removed admin','${org}')$cmd$);reset role;rollback;
-- Fail in the owner-membership trigger: the workspace insert must roll back.
create function public.reject_owner() returns trigger language plpgsql as $$begin if new.user_id='${member}' then raise exception 'synthetic membership failure' using errcode='42501';end if;return new;end$$;
create trigger reject_owner before insert on tongs.workspace_members for each row execute function public.reject_owner();
${as(member)}select public.denied($cmd$select * from tongs.create_workspace_with_owner('Must roll back')$cmd$);reset role;
select public.check_true(not exists(select 1 from tongs.workspaces where name='Must roll back'),'failed membership leaves no workspace');
select public.check_true(not exists(select 1 from tongs.orgs where personal_owner_user_id='${member}'),'failed transaction leaves no personal org');
drop trigger reject_owner on tongs.workspace_members;
-- Trusted signup provisioning retains its existing service-only path.
set role service_role;select tongs.create_workspace_admin('Signup provisioning','${member}');reset role;
select 'WORKSPACE_CREATION_PASS';
`;

let created=false;
try {
 docker(['create','--name',name,'--label','forge.workspace-creation=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'final PostgreSQL server ready');
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 assert.match(docker(psql,setup+'\n'+readFileSync('supabase/migrations/20261210130545_workspace_authority_write_boundaries.sql','utf8')+'\n'+original),/WORKSPACE_BASELINE_REPRODUCED/);
 if(!process.argv.includes('--baseline-only')) {
  assert.match(docker(psql,readFileSync('supabase/migrations/20261211022254_workspace_creation_org_authority.sql','utf8')+'\n'+secured),/WORKSPACE_CREATION_PASS/);
  // A simultaneous demotion cannot cross an already-admitted creation transaction.
  let signalReady;
  const locked=new Promise(resolve=>{signalReady=resolve;});
  const holder=spawn('docker',psql,{windowsHide:true});let output='';
  holder.stdout.on('data',chunk=>{output+=chunk;if(output.includes('AUTHORITY_LOCK_HELD'))signalReady();});
  holder.stderr.on('data',chunk=>{output+=chunk;});
  const finished=new Promise((resolve,reject)=>{holder.on('error',reject);holder.on('close',code=>code===0?resolve():reject(Error(output)));});
  holder.stdin.end(`begin;${as(admin)}select * from tongs.create_workspace_with_owner('Concurrent creation','${org}');select 'AUTHORITY_LOCK_HELD';select pg_sleep(1);rollback;`);
  await Promise.race([locked,finished.then(()=>{throw Error('Creation did not hold membership lock');})]);
  const demotion=spawnSync('docker',psql,{input:`set lock_timeout='100ms';update tongs.org_members set org_role='member' where org_id='${org}' and user_id='${admin}';`,encoding:'utf8',windowsHide:true,timeout:5000});
  assert.notEqual(demotion.status,0);assert.match(demotion.stderr,/lock timeout/);
  await finished;
 }

 console.log(JSON.stringify({baselineReproduced:true,secured:!process.argv.includes('--baseline-only'),syntheticOnly:true}));
}finally{if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.workspace-creation'],'test');docker(['rm','-f',name]);}}
