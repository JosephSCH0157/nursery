// Narrow synthetic PostgreSQL regression. No installation, historical replay,
// snapshot, hosted access, provider calls, or financial activation.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const docker = (args, input) => execFileSync('docker', args, { input, encoding: 'utf8', timeout: 30_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
docker(['info', '--format', '{{.ServerVersion}}']);
const name = `forge-daybreak-quench-${randomUUID()}`;
const label = 'forge.daybreak-remediation=20261210-quench';
const original = readFileSync('supabase/migrations/20260904120000_tongs_quench_destination_packages_youtube_jobs.sql', 'utf8');
const roles = readFileSync('supabase/migrations/20260302183000_tongs_workspace_roles_authoritative.sql', 'utf8');
function canonicalFunction(name) { const start = roles.indexOf(`create or replace function tongs.${name}(`); assert.ok(start >= 0); return roles.slice(start, roles.indexOf('$$;', start) + 3); }
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ids = Object.fromEntries(['actor','owner','workspace','episode','destination','connection','account','authority','generation','capability','grant','scope','decision','manifest','operation','attempt','package','otherOperation','otherAttempt'].map((key, i) => [key, uuid(i + 1)]));
const q = key => `'${ids[key]}'`;
const hash = `'${'a'.repeat(64)}'`;
const jobTables = original.slice(original.indexOf('create table tongs.youtube_publication_jobs'), original.indexOf('alter table tongs.quench_destination_package_revisions enable'));
const setup = `
create role anon; create role authenticated; create role service_role;
create schema auth; create schema tongs;
grant usage on schema tongs,auth to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb->>'role' $$;
create table tongs.workspaces(id uuid primary key,created_by uuid);
create table tongs.workspace_members(workspace_id uuid,user_id uuid,role text);
create table tongs.episodes(id uuid primary key,workspace_id uuid,deleted_at timestamptz,archived_at timestamptz);
create table tongs.account_admissions(user_id uuid primary key,effective_state text);
create table tongs.publication_operations(id uuid primary key,workspace_id uuid,workpiece_id uuid,manifest_snapshot_id uuid,manifest_content_hash text,release_decision_id uuid,release_decision_scope_id uuid,release_decision_revision int,release_decision_content_hash text,executable_destination_id uuid,destination_capability_revision_id uuid,destination_capability_revision int,destination_capability_content_hash text,established_by uuid);
create table tongs.publication_attempts(id uuid primary key,publication_operation_id uuid references tongs.publication_operations(id),state text,unique(id,publication_operation_id));
create table tongs.quench_destination_package_revisions(id uuid primary key,workspace_id uuid,workpiece_id uuid,executable_destination_id uuid,state text,manifest_snapshot_id uuid,manifest_content_hash text,destination_capability_revision_id uuid,destination_capability_content_hash text,resolved_package jsonb default '{}',unique(id,workspace_id,workpiece_id));
create table tongs.publishing_provider_connections(id uuid primary key,owner_user_id uuid,credential_authority_id uuid,state text,authorization_revision integer default 1);
create table tongs.publishing_provider_accounts(id uuid primary key,connection_id uuid,state text);
create table tongs.publishing_provider_credential_authorities(id uuid primary key,connection_id uuid,current_generation_id uuid,state text);
create table tongs.publishing_provider_credential_generations(id uuid primary key,credential_authority_id uuid);
create table tongs.publishing_executable_destinations(id uuid primary key,provider_account_id uuid,connection_id uuid,provider text,state text,current_capability_revision_id uuid);
create table tongs.publishing_destination_capability_revisions(id uuid primary key,executable_destination_id uuid,revision int,content_hash text,capabilities_json jsonb);
create table tongs.publishing_workspace_destination_grant_heads(workspace_id uuid,executable_destination_id uuid,current_grant_revision_id uuid);
create table tongs.publishing_workspace_destination_grant_revisions(id uuid primary key,workspace_id uuid,executable_destination_id uuid,state text);
create table tongs.quench_release_decision_sequences(workspace_id uuid,workpiece_id uuid,destination_scope_id uuid,current_decision_id uuid,current_revision int);
create table tongs.quench_release_decision_revisions(id uuid primary key,intent_state text,decision_content_hash text,manifest_snapshot_id uuid,manifest_content_hash text);
${jobTables}
${['workspace_role_rank','get_my_workspace_role','has_workspace_role'].map(canonicalFunction).join('\n')}
insert into tongs.workspaces values(${q('workspace')},${q('owner')});
insert into tongs.workspace_members values(${q('workspace')},${q('actor')},'editor');
insert into tongs.episodes values(${q('episode')},${q('workspace')},null,null);
insert into tongs.account_admissions values(${q('actor')},'admitted'),(${q('owner')},'admitted');
insert into tongs.publication_operations values(${q('operation')},${q('workspace')},${q('episode')},${q('manifest')},${hash},${q('decision')},${q('scope')},1,${hash},${q('destination')},${q('capability')},1,${hash},${q('actor')});
insert into tongs.publication_operations select ${q('otherOperation')},workspace_id,workpiece_id,manifest_snapshot_id,manifest_content_hash,release_decision_id,release_decision_scope_id,release_decision_revision,release_decision_content_hash,executable_destination_id,destination_capability_revision_id,destination_capability_revision,destination_capability_content_hash,established_by from tongs.publication_operations;
insert into tongs.publication_attempts values(${q('attempt')},${q('operation')},'reserved'),(${q('otherAttempt')},${q('otherOperation')},'reserved');
insert into tongs.quench_destination_package_revisions values(${q('package')},${q('workspace')},${q('episode')},${q('destination')},'finalized',${q('manifest')},${hash},${q('capability')},${hash},'{}');
insert into tongs.publishing_provider_connections values(${q('connection')},${q('owner')},${q('authority')},'active',1);
insert into tongs.publishing_provider_accounts values(${q('account')},${q('connection')},'active');
insert into tongs.publishing_provider_credential_authorities values(${q('authority')},${q('connection')},${q('generation')},'available');
insert into tongs.publishing_provider_credential_generations values(${q('generation')},${q('authority')});
insert into tongs.publishing_executable_destinations values(${q('destination')},${q('account')},${q('connection')},'google','active',${q('capability')});
insert into tongs.publishing_destination_capability_revisions values(${q('capability')},${q('destination')},1,${hash},'{"video_upload":true}');
insert into tongs.publishing_workspace_destination_grant_heads values(${q('workspace')},${q('destination')},${q('grant')});
insert into tongs.publishing_workspace_destination_grant_revisions values(${q('grant')},${q('workspace')},${q('destination')},'active');
insert into tongs.quench_release_decision_sequences values(${q('workspace')},${q('episode')},${q('scope')},${q('decision')},1);
insert into tongs.quench_release_decision_revisions values(${q('decision')},'selected',${hash},${q('manifest')},${hash});
`;
const changes = [
  ["delete from tongs.workspace_members", 'initiator membership removed'],
  ["update tongs.workspace_members set role='viewer'", 'initiator downgraded'],
  ["update tongs.account_admissions set effective_state='suspended'", 'admission withdrawn'],
  ["update tongs.publishing_workspace_destination_grant_revisions set state='revoked'", 'grant revoked'],
  ["update tongs.publishing_provider_connections set state='revoked'", 'connection revoked'],
  ["update tongs.publishing_provider_credential_authorities set state='revoked'", 'credential revoked'],
  ["update tongs.publishing_provider_credential_authorities set current_generation_id=null", 'credential absent'],
  ["update tongs.publishing_provider_accounts set state='unavailable'", 'provider account unavailable'],
  ["update tongs.publishing_executable_destinations set state='ownership_changed'", 'destination ownership changed'],
  ["update tongs.publishing_destination_capability_revisions set revision=2", 'capability revised'],
  ["update tongs.publishing_destination_capability_revisions set capabilities_json='{}'", 'upload capability removed'],
  ["update tongs.quench_release_decision_sequences set current_revision=2", 'decision superseded'],
  ["update tongs.quench_release_decision_revisions set intent_state='cancelled'", 'decision cancelled'],
  ["update tongs.episodes set archived_at=now()", 'episode archived'],
];
const actorClaims = JSON.stringify({role:'authenticated',sub:ids.actor});
const serviceClaims = JSON.stringify({role:'service_role'});
const tests = `
begin;
create function pg_temp.check_true(value boolean,message text) returns void language plpgsql as $$ begin if value is not true then raise exception '%',message; end if; end $$;
select set_config('request.jwt.claims','${serviceClaims}',false);
select pg_temp.check_true(tongs.youtube_publication_operation_is_authorized(${q('operation')}),'authorized positive');
${changes.map(([sql, label]) => `savepoint mutation; ${sql}; select pg_temp.check_true(not tongs.youtube_publication_operation_is_authorized(${q('operation')}),'${label}'); rollback to savepoint mutation;`).join('\n')}
select set_config('request.jwt.claims','${actorClaims}',false);
set role authenticated;
select pg_temp.check_true(tongs.enqueue_youtube_publication_job(${q('operation')},${q('otherAttempt')},${q('package')})->>'code'='publication_attempt_mismatch','cross-operation attempt denied');
select pg_temp.check_true(tongs.enqueue_youtube_publication_job(${q('operation')},${q('attempt')},${q('package')})->>'disposition'='queued','authorized enqueue');
reset role;
do $$ begin
  insert into tongs.youtube_publication_jobs(publication_operation_id,publication_attempt_id,finalized_package_id,workspace_id,workpiece_id,state,current_stage) values(${q('operation')},${q('otherAttempt')},${q('package')},${q('workspace')},${q('episode')},'queued','queued');
  raise exception 'composite constraint failed open';
exception when foreign_key_violation then null; end $$;
select set_config('request.jwt.claims','${serviceClaims}',false);
select pg_temp.check_true((select pinned_connection_authorization_revision=1 and pinned_destination_grant_revision_id=${q('grant')} from tongs.youtube_publication_jobs),'enqueue pins canonical authority');
savepoint restored_connection;
update tongs.publishing_provider_connections set state='revoked',authorization_revision=2;
update tongs.publishing_provider_connections set state='active',authorization_revision=3;
select pg_temp.check_true(tongs.claim_youtube_publication_job('synthetic-worker',600)->>'disposition'='blocked','reconnect cannot revive queued job');
rollback to savepoint restored_connection;
savepoint restored_grant;
insert into tongs.publishing_workspace_destination_grant_revisions values('${uuid(30)}',${q('workspace')},${q('destination')},'active');
update tongs.publishing_workspace_destination_grant_heads set current_grant_revision_id='${uuid(30)}';
select pg_temp.check_true(tongs.claim_youtube_publication_job('synthetic-worker',600)->>'disposition'='blocked','regrant cannot revive queued job');
rollback to savepoint restored_grant;
do $$ begin update tongs.youtube_publication_jobs set pinned_connection_authorization_revision=3; raise exception 'job pin mutation allowed'; exception when sqlstate '55000' then null; end $$;
select pg_temp.check_true(not has_function_privilege('service_role','tongs.claim_youtube_publication_job_before_revision_pins(text,integer)','execute'),'old claim bypass private');
select pg_temp.check_true(not has_function_privilege('service_role','tongs.authorize_youtube_job_dispatch_before_revision_pins(uuid,text,uuid,uuid)','execute'),'old dispatch bypass private');
set role service_role;
select pg_temp.check_true(tongs.claim_youtube_publication_job('synthetic-worker',600)->>'disposition'='claimed','authorized claim');
reset role;
select pg_temp.check_true((tongs.authorize_youtube_publication_job_dispatch((select id from tongs.youtube_publication_jobs),'wrong-worker',${q('connection')},${q('generation')})->>'authorized')::boolean=false,'worker lease binding');
select pg_temp.check_true((tongs.authorize_youtube_publication_job_dispatch((select id from tongs.youtube_publication_jobs),'synthetic-worker',${q('connection')},${q('generation')})->>'authorized')::boolean,'authorized dispatch');
savepoint rotated;
select pg_temp.check_true((tongs.authorize_youtube_publication_job_dispatch((select id from tongs.youtube_publication_jobs),'synthetic-worker',${q('connection')},${q('otherAttempt')})->>'authorized')::boolean=false,'generation binding');
rollback to savepoint rotated;
update tongs.publishing_workspace_destination_grant_revisions set state='revoked';
select pg_temp.check_true((tongs.authorize_youtube_publication_job_dispatch((select id from tongs.youtube_publication_jobs),'synthetic-worker',${q('connection')},${q('generation')})->>'authorized')::boolean=false,'post-claim revocation denied');
select pg_temp.check_true((select state='blocked' and retryable=false and lease_owner is null from tongs.youtube_publication_jobs),'revocation blocks job');
set role authenticated;
do $$ begin perform tongs.authorize_youtube_publication_job_dispatch(null,null,null,null); raise exception 'authenticated dispatch granted'; exception when insufficient_privilege then null; end $$;
reset role;
rollback;
select 'QUENCH_NATIVE_AUTHORITY_PASS';
`;
let created = false;
try {
  docker(['create','--name',name,'--label',label,'--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--shm-size','64m','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);
  created = true; docker(['start',name]);
  let ready = false;
  for(let i=0;i<30;i++) { if(spawnSync('docker',['exec',name,'pg_isready','-U','postgres'],{windowsHide:true,timeout:5000}).status===0){ready=true;break;} await new Promise(resolve=>setTimeout(resolve,300)); }
  assert.ok(ready,'synthetic PostgreSQL readiness');
  const first=readFileSync('supabase/migrations/20261210060536_quench_publication_execution_authority.sql','utf8');
  const pins=readFileSync('supabase/migrations/20261210065349_quench_publication_authorization_revision_pins.sql','utf8');
  const result=docker(['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'],setup+'\n'+first+'\n'+pins+'\n'+tests);
  assert.match(result,/QUENCH_NATIVE_AUTHORITY_PASS/);
  const psqlArgs=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
  docker(psqlArgs,`select set_config('request.jwt.claims','${actorClaims}',false);select tongs.enqueue_youtube_publication_job(${q('operation')},${q('attempt')},${q('package')});select set_config('request.jwt.claims','${serviceClaims}',false);select tongs.claim_youtube_publication_job('race-worker',600);`);
  const startPsql=(sql,end=true)=>{
    const child=spawn('docker',psqlArgs,{windowsHide:true,stdio:'pipe'});let output='',errors='';
    child.stdout.on('data',chunk=>output+=chunk);child.stderr.on('data',chunk=>errors+=chunk);
    const finished=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve(output):reject(new Error(errors||'native concurrency process failed')));});
    child.stdin.write(sql);if(end)child.stdin.end();return{child,finished,output:()=>output};
  };
  const holder=startPsql("begin;select id from tongs.youtube_publication_jobs for update;select 'ROW_LOCKED';\n",false);
  let blockedDispatch;
  try {
    for(let i=0;!holder.output().includes('ROW_LOCKED')&&i<200;i++)await new Promise(resolve=>setTimeout(resolve,20));
    assert.match(holder.output(),/ROW_LOCKED/);
    blockedDispatch=startPsql(`set application_name='daybreak_pin_dispatch';select set_config('request.jwt.claims','${serviceClaims}',false);select tongs.authorize_youtube_publication_job_dispatch((select id from tongs.youtube_publication_jobs),'race-worker',${q('connection')},${q('generation')});`);
    let waiting=false;for(let i=0;i<40;i++){waiting=docker(psqlArgs,"select count(*) from pg_stat_activity where application_name='daybreak_pin_dispatch' and wait_event_type='Lock';").trim()==='1';if(waiting)break;await new Promise(resolve=>setTimeout(resolve,20));}assert.ok(waiting,'dispatch must wait for held job row');
    docker(psqlArgs,`update tongs.publishing_provider_connections set state='revoked',authorization_revision=2;update tongs.publishing_provider_connections set state='active',authorization_revision=3;insert into tongs.publishing_workspace_destination_grant_revisions values('${uuid(31)}',${q('workspace')},${q('destination')},'active');update tongs.publishing_workspace_destination_grant_heads set current_grant_revision_id='${uuid(31)}';`);
  } finally { holder.child.stdin.end('commit;\n'); await holder.finished; }
  const raced=await blockedDispatch.finished;assert.match(raced,/"authorized": false/);
  docker(['exec',name,'createdb','-U','postgres','legacy_unit']);
  const legacy=setup.replace('create role anon; create role authenticated; create role service_role;','')+'\n'+first+`\ninsert into tongs.youtube_publication_jobs(publication_operation_id,publication_attempt_id,finalized_package_id,workspace_id,workpiece_id,state,current_stage) values(${q('operation')},${q('attempt')},${q('package')},${q('workspace')},${q('episode')},'queued','queued');\n`+pins+`\nselect set_config('request.jwt.claims','${serviceClaims}',false);select tongs.claim_youtube_publication_job('legacy-worker',600);select count(*) from tongs.youtube_publication_jobs where state='blocked' and pinned_connection_authorization_revision is null and pinned_destination_grant_revision_id is null;`;
  const legacyResult=docker(['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres','-d','legacy_unit'],legacy);
  assert.match(legacyResult,/publication_reauthorization_required/);assert.equal(legacyResult.trim().split('\n').at(-1),'1');
  console.log(JSON.stringify({nativeAuthorityControls:changes.length,positiveEnqueueClaimDispatch:true,mismatchedAttemptDenied:true,compositeForeignKey:true,revocationAfterClaimDenied:true,reconnectAndRegrantCannotRevive:true,concurrentRevocationWhileDispatchWaitsDenied:true,pinsImmutable:true,oldRpcBypassesPrivate:true,legacyMissingPinsNotBackfilled:true,privilegesFailClosed:true,syntheticOnly:true}));
} finally {
  if(created) {
    const metadata=JSON.parse(docker(['inspect',name]))[0];
    assert.equal(metadata.Config.Labels['forge.daybreak-remediation'],'20261210-quench');
    docker(['rm','-f',name]);
    assert.notEqual(spawnSync('docker',['inspect',name],{windowsHide:true}).status,0);
    console.log('Disposable Quench target removed; no published ports or persistent volumes.');
  }
}
