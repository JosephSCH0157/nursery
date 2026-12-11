// Isolated native SQL regression fixture. No hosted schema, historical replay,
// provider, credentials or customer data. Uses an existing local postgres image.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-native-inspection-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const start=baseline.indexOf('CREATE OR REPLACE FUNCTION "tongs"."_require_pricing_service_role"(');
assert.ok(start>0);const serviceGuard=baseline.slice(start,baseline.indexOf('$$;',start)+3);

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [actor,outsider,orgA,orgB,orgC,wsA,wsSameOrg,wsB,wsC]=[1,2,3,4,5,6,7,8,9].map(id);
const as=role=>`select set_config('request.jwt.claims','{"role":"${role}"}',false);set role ${role};`;
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;grant usage on schema auth,tongs to anon,authenticated,service_role;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
${serviceGuard}
create table auth.users(id uuid primary key);create table tongs.orgs(id uuid primary key);
create table tongs.workspaces(id uuid primary key,created_by uuid,org_id uuid not null references tongs.orgs(id));
create table tongs.workspace_members(workspace_id uuid,user_id uuid,role text);
insert into auth.users values('${actor}'),('${outsider}');insert into tongs.orgs values('${orgA}'),('${orgB}'),('${orgC}');
insert into tongs.workspaces values('${wsA}','${actor}','${orgA}'),('${wsSameOrg}','${actor}','${orgA}'),('${wsB}','${actor}','${orgB}'),('${wsC}','${actor}','${orgC}');
create function public.ok(v boolean,label text) returns void language plpgsql as $$begin if v is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denial';exception when insufficient_privilege then null;end$$;
`;
const acquire=(worker,workspace,who=actor)=>`tongs.acquire_native_media_inspection('${id(worker)}','${workspace}','${who}')`;
const checks=`
${['anon','authenticated','service_role'].map(role=>`${as(role)}select public.denied('select * from tongs.native_media_leases');select public.denied('delete from tongs.native_media_leases');reset role;`).join('\n')}
${['anon','authenticated'].map(role=>`${as(role)}select public.denied($cmd$select ${acquire(100,wsA)}$cmd$);reset role;`).join('\n')}
${as('service_role')}
select public.denied($cmd$select ${acquire(100,wsA,outsider)}$cmd$);
select public.ok((${acquire(100,wsA)}->>'acquired')::boolean,'first organization admitted');
select public.ok(not (${acquire(101,wsSameOrg)}->>'acquired')::boolean,'same tenant cannot acquire second workspace');
select public.ok((${acquire(102,wsB)}->>'acquired')::boolean,'second tenant proceeds');
select public.ok(not (${acquire(103,wsC)}->>'acquired')::boolean,'global cap');
select tongs.release_native_media_inspection('${id(999)}');
select public.ok(not (${acquire(103,wsC)}->>'acquired')::boolean,'wrong release no effect');
select tongs.release_native_media_inspection('${id(100)}');
select public.ok((${acquire(103,wsC)}->>'acquired')::boolean,'release restores capacity');reset role;
update tongs.native_media_leases set expires_at=now()-interval '1 second' where worker_id='${id(102)}';
${as('service_role')}
select public.ok((${acquire(104,wsB)}->>'acquired')::boolean,'expiry recovery');
select tongs.release_native_media_inspection('${id(102)}');
select public.ok(not (${acquire(105,wsB)}->>'acquired')::boolean,'stale release cannot delete replacement');
select tongs.release_native_media_inspection('${id(104)}');select tongs.release_native_media_inspection('${id(103)}');reset role;
select 'NATIVE_ADMISSION_PASS';`;
let created=false;
try {
 docker(['create','--name',name,'--label','forge.native-inspection=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 docker(psql,setup+readFileSync('supabase/migrations/20261211152045_native_media_inspection_admission.sql','utf8'));
 assert.match(docker(psql,checks),/NATIVE_ADMISSION_PASS/);

 const contender=(worker,workspace)=>new Promise((resolve,reject)=>{const p=spawn('docker',psql,{windowsHide:true});let output='';p.stdout.on('data',b=>output+=b);p.stderr.on('data',b=>output+=b);p.on('error',reject);p.on('close',code=>code===0?resolve(output):reject(Error(output)));p.stdin.end(`${as('service_role')}begin;select ${acquire(worker,workspace)};select pg_sleep(0.2);commit;`);});
 const results=await Promise.all([contender(110,wsA),contender(111,wsSameOrg)]);
 assert.equal(results.filter(s=>s.includes('"acquired": true')).length,1);assert.equal(results.filter(s=>s.includes('"acquired": false')).length,1);
 console.log(JSON.stringify({serviceOnly:true,tenantFromWorkspace:true,globalCap:2,perOrgCap:1,concurrentAdmission:true,expiryAndStaleRelease:true,syntheticOnly:true}));
} finally {if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.native-inspection'],'test');docker(['rm','-f',name]);}}
