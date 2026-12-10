// Synthetic pairing issuance/ACL/quota controls only. No historical execution.
import assert from 'node:assert/strict';
import { execFileSync, execFile, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30_000,windowsHide:true,maxBuffer:1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-daybreak-pair-${randomUUID()}`;
const args=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
const canonical=readFileSync('supabase/migrations/20261020171517_public_slice_a1_identity_profile_access_baseline.sql','utf8');
const start=canonical.indexOf('CREATE TABLE IF NOT EXISTS "public"."display_pair_sessions" (');
assert.ok(start>0);
const table=canonical.slice(start,canonical.indexOf('\n);',start)+3);
const admissionSource=readFileSync('supabase/migrations/20261031123320_forge_beta_admission_foundation.sql','utf8');
const admissionStart=admissionSource.indexOf('create or replace function tongs.is_account_admitted(');
const admission=admissionSource.slice(admissionStart,admissionSource.indexOf('$$;',admissionStart)+3);
const user='11111111-1111-4111-8111-111111111111';
const claims=JSON.stringify({role:'service_role'});
const settings=`select set_config('request.jwt.claims','${claims}',false);`;
const issue=(token='A'.repeat(43),ttl=10,metadata="'{}'")=>`tongs.issue_anvil_display_pair_session('${user}','${token}',${ttl},${metadata})`;
const setup=`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema tongs;
grant usage on schema public,tongs,auth to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb->>'role' $$;
create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
create table tongs.account_admissions(user_id uuid primary key,effective_state text);
${admission}
${table}
alter table public.display_pair_sessions add primary key(id),add unique(token);
grant all on public.display_pair_sessions to anon,authenticated,service_role;
grant insert(token,expires_at) on public.display_pair_sessions to service_role;
insert into tongs.account_admissions values('${user}','admitted');
`;
const controls=`
begin;
create function pg_temp.check_true(value boolean,message text) returns void language plpgsql as $$ begin if value is not true then raise exception '%',message; end if; end $$;
${settings}
set role service_role;
select pg_temp.check_true(${issue()}->>'disposition'='issued','admitted issuance');
do $$ begin insert into public.display_pair_sessions(token,expires_at) values('direct',now()+interval '1 minute'); raise exception 'legacy direct insertion allowed'; exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.check_true((select created_by='${user}' and expires_at>now() and expires_at<=now()+interval '10 minutes' from public.display_pair_sessions),'identity and expiry');
select pg_temp.check_true(${issue('B'.repeat(43),11)}->>'code'='invalid_pairing_request','TTL upper bound');
select pg_temp.check_true(${issue('B'.repeat(43),0)}->>'code'='invalid_pairing_request','TTL lower bound');
select pg_temp.check_true(${issue('B'.repeat(43),10,"jsonb_build_object('large',repeat('x',2049))")}->>'code'='invalid_pairing_request','metadata bound');
update tongs.account_admissions set effective_state='suspended';
select pg_temp.check_true(${issue('B'.repeat(43))}->>'code'='account_not_admitted','admission withdrawn');
update tongs.account_admissions set effective_state='admitted';
truncate public.display_pair_sessions;
do $$ begin for i in 1..5 loop if tongs.issue_anvil_display_pair_session('${user}',lpad(i::text,43,'A'),10,'{}')->>'disposition'<>'issued' then raise exception 'active positive'; end if; end loop; end $$;
select pg_temp.check_true(${issue('B'.repeat(43))}->>'code'='pairing_rate_limited','active-user cap');
truncate public.display_pair_sessions;
insert into public.display_pair_sessions(token,expires_at,created_by) select lpad(i::text,43,'A'),now()-interval '1 minute','${user}' from generate_series(1,20) i;
select pg_temp.check_true(${issue('B'.repeat(43))}->>'code'='pairing_rate_limited','hourly-user cap');
truncate public.display_pair_sessions;
insert into public.display_pair_sessions(token,expires_at) select lpad(i::text,43,'A'),now()+interval '1 minute' from generate_series(1,200) i;
select pg_temp.check_true(${issue('B'.repeat(43))}->>'code'='pairing_rate_limited','global-active cap');
truncate public.display_pair_sessions;
insert into public.display_pair_sessions(token,expires_at) select lpad(i::text,43,'A'),now()-interval '1 minute' from generate_series(1,1000) i;
select pg_temp.check_true(${issue('B'.repeat(43))}->>'code'='pairing_rate_limited','global-hour cap');
set role authenticated;
do $$ begin perform tongs.issue_anvil_display_pair_session('${user}',repeat('B',43),10,'{}'); raise exception 'authenticated issuance allowed'; exception when insufficient_privilege then null; end $$;
reset role;
rollback;
${settings}
insert into public.display_pair_sessions(token,expires_at,created_by) select lpad(i::text,43,'C'),now()+interval '10 minutes','${user}' from generate_series(1,4) i;
select 'PAIRING_NATIVE_CONTROLS_PASS';
`;
let created=false;
try {
 docker(['create','--name',name,'--label','forge.daybreak-remediation=20261210-pairing','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--shm-size','64m','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);
 created=true; docker(['start',name]);
 let ready=false; for(let i=0;i<30;i++){if(spawnSync('docker',['exec',name,'pg_isready','-U','postgres'],{timeout:5000,windowsHide:true}).status===0){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,300));}assert.ok(ready);
 const result=docker(args,setup+'\n'+readFileSync('supabase/migrations/20261210061643_anvil_authenticated_pairing_issuance.sql','utf8')+'\n'+controls);
 assert.match(result,/PAIRING_NATIVE_CONTROLS_PASS/);
 const race=await Promise.all(['D','E'].map(async letter=>{
   const child=execFile('docker',args,{encoding:'utf8',timeout:30_000,windowsHide:true});
   child.stdin.end(`${settings} select ${issue(letter.repeat(43))};`);
   return await new Promise((resolve,reject)=>{let output='';child.stdout.on('data',chunk=>output+=chunk);child.on('error',reject);child.on('close',code=>code===0?resolve(output):reject(new Error('concurrent issuance failed')));});
 }));
 assert.equal(race.filter(output=>String(output).includes('"issued"')).length,1);
 assert.equal(race.filter(output=>String(output).includes('"pairing_rate_limited"')).length,1);
 assert.equal(docker(args,'select count(*) from public.display_pair_sessions;').trim(),'5');
 console.log(JSON.stringify({admissionExpiryMetadata:true,tableAndColumnInsertBypassDenied:true,quotaBoundaries:4,concurrentQuotaFailClosed:true,authenticatedDirectRpcDenied:true,syntheticOnly:true}));
} finally {
 if(created){const metadata=JSON.parse(docker(['inspect',name]))[0];assert.equal(metadata.Config.Labels['forge.daybreak-remediation'],'20261210-pairing');docker(['rm','-f',name]);assert.notEqual(spawnSync('docker',['inspect',name],{windowsHide:true}).status,0);console.log('Disposable pairing target removed; no published ports or persistent volumes.');}
}
