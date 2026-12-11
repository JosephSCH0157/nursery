// Native PostgreSQL unit fixture, not an installed lineage or historical replay.
// Existing local image only, no network, provider, secrets or persistent volume.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-daybreak-high-${randomUUID()}`;
const b=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const table=n=>{const start=b.indexOf(`CREATE TABLE IF NOT EXISTS "tongs"."${n}" (`);assert.ok(start>0,n);return b.slice(start,b.indexOf('\n);',start)+3);};
const fn=n=>{const start=b.indexOf(`CREATE OR REPLACE FUNCTION "tongs"."${n}"(${n==='has_workspace_role'?'"_workspace_id"':''}`);assert.ok(start>0,n);const rest=b.slice(start);const tag=/AS (\$[^$]*\$)/.exec(rest);const end=rest.indexOf(tag[1]+';',tag.index+tag[0].length);return rest.slice(0,end+tag[1].length+1);};
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [host,editor,cohost,ws,episode,revision]=[1,2,3,4,5,6].map(id);
const as=(user=host,role='authenticated')=>`reset role;select set_config('request.jwt.claims','${JSON.stringify({role,sub:user})}',false);set role ${role};`;
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;create schema storage;
grant usage on schema auth,tongs,storage to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
create table auth.users(id uuid primary key);
${['workspaces','workspace_members','episodes','bellows_sessions','bellows_session_checkpoints','bellows_session_participants','bellows_tracks','bellows_segments','bellows_upload_parts','bellows_integrity_findings','bellows_incomplete_acceptances','bellows_capture_packages','workpiece_jobs','recording_revisions'].map(table).join('\n')}
alter table tongs.bellows_sessions add primary key(id);alter table tongs.bellows_session_participants add primary key(id);
alter table tongs.bellows_tracks add primary key(id);alter table tongs.bellows_segments add primary key(id);
alter table tongs.bellows_upload_parts add primary key(id);alter table tongs.bellows_capture_packages add unique(session_id);
create table storage.objects(bucket_id text,name text,metadata jsonb default '{"size":4}');alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
${['workspace_role_rank','get_my_workspace_role','has_workspace_role','assert_workspace_role','_require_pricing_service_role','bellows_assert_capture_participant','create_bellows_session_header','append_bellows_session_checkpoint','mark_bellows_session_latest_checkpoint','register_bellows_capture_segment','register_bellows_upload_part','confirm_bellows_upload_part','verify_bellows_capture_segment','seal_complete_bellows_capture','promote_bellows_cohost_authority'].map(fn).join('\n')}
create policy bellows_sessions_insert_if_workspace_editor on tongs.bellows_sessions for insert to authenticated with check(true);
create policy bellows_sessions_update_if_workspace_editor on tongs.bellows_sessions for update to authenticated using(true);
create policy bellows_session_checkpoints_insert_if_workspace_editor on tongs.bellows_session_checkpoints for insert to authenticated with check(true);
create policy bellows_capture_operator_insert on storage.objects for insert to authenticated with check(true);
grant all on all tables in schema tongs to authenticated,service_role;grant insert on storage.objects to authenticated;
create function public.ok(v boolean,label text) returns void language plpgsql as $$begin if v is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denial: %',command;exception when insufficient_privilege or check_violation or invalid_parameter_value or program_limit_exceeded or too_many_connections or unique_violation then null;when raise_exception then if sqlerrm not in('bellows_capture_participant_forbidden','bellows_seal_forbidden') then raise;end if;end$$;
insert into auth.users values('${host}'),('${editor}'),('${cohost}');
insert into tongs.workspaces(id,name,created_by,org_id) values('${ws}','Fixture','${host}','${ws}');
insert into tongs.workspace_members(workspace_id,user_id,role) values('${ws}','${editor}','editor'),('${ws}','${cohost}','editor');
insert into tongs.episodes(id,workspace_id,label) values('${episode}','${ws}','Fixture');
`;
const header=(sid='session',who=host)=>`select tongs.create_bellows_session_header('${sid}','${ws}','${who}','Fixture','record_only','remote','host_present','host-part','host-part');`;
const checkpoint=(acting='host-part')=>`select tongs.append_bellows_session_checkpoint('session','runtime_transition','host','start',p_session_snapshot=>'{}',p_acting_host_participant_id=>'${acting}');`;
const register=(part='host-part',seg='segment')=>`select tongs.register_bellows_capture_segment('session','${part}','track-${part}','${seg}',1,'initial','video/webm','{}',now(),0);`;
const queue=(n,workspace=ws)=>`insert into tongs.workpiece_jobs(workspace_id,workpiece_id,job_type,status,requested_by,payload_json) values('${workspace}','${episode}','hammer_final_video_render','queued','${host}','${JSON.stringify({recording_revision_id:revision,composition_revision:1,composition_fingerprint:'composition',operation_id:'op-'+n})}');`;
let created=false;
try {
 docker(['create','--name',name,'--label','forge.daybreak-high=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 docker(psql,setup);
 // Original source permits editor host substitution and self-assigned S1.
 assert.match(docker(psql,`begin;${as()}${header()}${checkpoint()}${as(editor)}${checkpoint('attacker')}${register('attacker')}select 'BEFORE_REPRODUCED';reset role;rollback;`),/BEFORE_REPRODUCED/);
 docker(psql,readFileSync('supabase/migrations/20261211181514_daybreak_high_authority.sql','utf8'));
 const checks=`${as()}${header()}${checkpoint()}${register()}
 ${as(editor)}select public.denied($cmd$${header('forged',host)}$cmd$);
 select public.denied($cmd$${checkpoint('attacker')}$cmd$);
 select public.denied($cmd$update tongs.bellows_sessions set host_user_id='${editor}' where id='session'$cmd$);
 select public.denied($cmd$${register('attacker','evil-segment')}$cmd$);
 select public.denied($cmd$select tongs.seal_complete_bellows_capture('session',1,'${episode}','{}','${'a'.repeat(64)}')$cmd$);
 select public.denied($cmd$select tongs.verify_bellows_capture_segment('segment',0,0,'${'a'.repeat(64)}','key',now(),1)$cmd$);
 select public.denied($cmd$insert into storage.objects values('bellows-capture','${ws}/session/host-part/segment/parts/1.part')$cmd$);
 ${as()}select tongs.register_bellows_upload_part('session','host-part','segment','part',1,4,'${'a'.repeat(64)}','key');
 select tongs.confirm_bellows_upload_part('part','${'a'.repeat(64)}');
 insert into storage.objects(bucket_id,name) values('bellows-capture','${ws}/session/host-part/segment/segment.webm');
 select tongs.verify_bellows_capture_segment('segment',1,4,'${'a'.repeat(64)}','${ws}/session/host-part/segment/segment.webm',now(),1);
 insert into storage.objects(bucket_id,name) values('bellows-capture','${ws}/session/host-part/segment/parts/1.part');
 update tongs.bellows_sessions set co_host_participant_ids=array['co-part'] where id='session';reset role;
 insert into tongs.bellows_session_participants(id,session_id,workspace_id,user_id,role_code) values('co-part','session','${ws}','${cohost}','S2');
 ${as(cohost)}select public.ok(tongs.promote_bellows_cohost_authority('session',1,'co-part')->>'outcome'='promoted','designated cohost promotion');
 select tongs.append_bellows_session_checkpoint('session','runtime_transition','co_host','start',p_session_snapshot=>'{}');
 select tongs.seal_complete_bellows_capture('session',2,'${episode}','{}','${'a'.repeat(64)}');
 reset role;
 insert into tongs.recording_revisions(id,workspace_id,workpiece_id,canonical_recording_id,created_by,updated_by,composition_revision,composition_fingerprint) values('${revision}','${ws}','${episode}','${id(10)}','${host}','${host}',1,'composition');
 ${as(host,'service_role')}${queue(1)}select public.denied($cmd$${queue(2)}$cmd$);
 update tongs.workpiece_jobs set status='completed';
 select public.denied($cmd$update tongs.workpiece_jobs set status='queued'$cmd$);
 ${queue(2)}update tongs.workpiece_jobs set status='failed';${queue(3)}update tongs.workpiece_jobs set status='failed';${queue(4)}update tongs.workpiece_jobs set status='failed';
 select public.denied($cmd$${queue(5)}$cmd$);
 ${as()}select public.denied($cmd$${queue(100)}$cmd$);
 reset role;select 'AFTER_PASS';`;
 assert.match(docker(psql,checks),/AFTER_PASS/);
 docker(psql,'delete from tongs.workpiece_jobs;');
 const contender=n=>new Promise((resolve,reject)=>{const p=spawn('docker',psql,{windowsHide:true});let output='';p.stdout.on('data',b=>output+=b);p.stderr.on('data',b=>output+=b);p.on('error',reject);p.on('close',code=>resolve({code,output}));p.stdin.end(`${as(host,'service_role')}begin;${queue(n)}select pg_sleep(0.2);commit;`);});
 const results=await Promise.all([contender(200),contender(201)]);
 assert.equal(results.filter(r=>r.code===0).length,1);
 assert.match(results.find(r=>r.code!==0).output,/hammer_render_capacity_exceeded/);
 console.log('Native Bellows host/checkpoint/capture/cohost and Hammer durable admission checks passed.');
} finally {if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.daybreak-high'],'test');docker(['rm','-f',name]);}}
