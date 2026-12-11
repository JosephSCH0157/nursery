// Isolated native SQL regression fixture. No hosted schema, historical replay,
// provider, credentials or customer data. Uses an existing local postgres image.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-publication-trigger-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const start=baseline.indexOf('CREATE OR REPLACE FUNCTION "tongs"."_require_pricing_service_role"(');
assert.ok(start>0);const serviceGuard=baseline.slice(start,baseline.indexOf('$$;',start)+3);
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const claims=role=>`select set_config('request.jwt.claims','{"role":"${role}"}',false);`;
const as=role=>`${claims(role)}set role ${role};`;
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;grant usage on schema auth,tongs to anon,authenticated,service_role;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
${serviceGuard}
create function public.ok(v boolean,label text) returns void language plpgsql as $$begin if v is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denial: %',command;exception when insufficient_privilege then null;end$$;`;
const checks=`
select public.ok((select count(*)=0 from tongs.youtube_publication_worker_lease),'migration grants no running worker');
select public.ok((select relrowsecurity from pg_class where oid='tongs.youtube_publication_worker_lease'::regclass),'lease RLS enabled');
${['anon','authenticated','service_role'].map(role=>`${as(role)}select public.denied('select * from tongs.youtube_publication_worker_lease');select public.denied('delete from tongs.youtube_publication_worker_lease');reset role;`).join('\n')}
${['anon','authenticated'].map(role=>`${as(role)}select public.denied($cmd$select tongs.acquire_youtube_publication_worker_lease('${a}')$cmd$);select public.denied($cmd$select tongs.release_youtube_publication_worker_lease('${a}')$cmd$);reset role;`).join('\n')}
${claims('service_role')}set role authenticated;
select public.denied($cmd$select tongs.acquire_youtube_publication_worker_lease('${a}')$cmd$);reset role;
${as('service_role')}
select public.ok((tongs.acquire_youtube_publication_worker_lease('${a}')->>'acquired')::boolean,'authorized acquisition');
select public.ok(not (tongs.acquire_youtube_publication_worker_lease('${a}')->>'acquired')::boolean,'replay cannot acquire twice');
select public.ok(not (tongs.acquire_youtube_publication_worker_lease('${b}')->>'acquired')::boolean,'other instance denied');
select tongs.release_youtube_publication_worker_lease('${b}');
select public.ok(not (tongs.acquire_youtube_publication_worker_lease('${b}')->>'acquired')::boolean,'wrong owner cannot release');reset role;
select public.ok((select expires_at-acquired_at>=interval '16 minutes' and expires_at-acquired_at<interval '16 minutes 1 second' from tongs.youtube_publication_worker_lease),'lease outlives background hard runtime');
update tongs.youtube_publication_worker_lease set acquired_at=now()-interval '20 minutes',expires_at=now()-interval '1 minute';
${as('service_role')}
select public.ok((tongs.acquire_youtube_publication_worker_lease('${b}')->>'acquired')::boolean,'expired/crashed worker recovery');
select tongs.release_youtube_publication_worker_lease('${a}');
select public.ok(not (tongs.acquire_youtube_publication_worker_lease('${a}')->>'acquired')::boolean,'stale release cannot delete replacement');
select tongs.release_youtube_publication_worker_lease('${b}');
select public.ok((tongs.acquire_youtube_publication_worker_lease('${a}')->>'acquired')::boolean,'legitimate release permits next worker');
select tongs.release_youtube_publication_worker_lease('${a}');reset role;
select 'PUBLICATION_LEASE_PASS';`;
let created=false;
try {
 docker(['create','--name',name,'--label','forge.publication-trigger=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 docker(psql,setup+readFileSync('supabase/migrations/20261211003902_youtube_publication_worker_trigger.sql','utf8'));
 assert.match(docker(psql,checks),/PUBLICATION_LEASE_PASS/);
 const contender=id=>new Promise((resolve,reject)=>{const p=spawn('docker',psql,{windowsHide:true});let output='';p.stdout.on('data',b=>output+=b);p.stderr.on('data',b=>output+=b);p.on('error',reject);p.on('close',code=>code===0?resolve(output):reject(Error(output)));p.stdin.end(`${as('service_role')}begin;select tongs.acquire_youtube_publication_worker_lease('${id}');select pg_sleep(0.2);commit;`);});
 const results=await Promise.all([contender(a),contender(b)]);
 assert.equal(results.filter(s=>s.includes('"acquired": true')).length,1);
 assert.equal(results.filter(s=>s.includes('"acquired": false')).length,1);
 console.log(JSON.stringify({serviceOnly:true,noDirectTableAccess:true,singletonAdmission:true,concurrentInstances:true,replayDenied:true,staleReleaseDenied:true,expiryRecovery:true,syntheticOnly:true}));
} finally {if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.publication-trigger'],'test');docker(['rm','-f',name]);}}
