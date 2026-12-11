// Native unit fixture only: no installed lineage, historical replay or network.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-daybreak-remaining-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const table=n=>{const start=baseline.indexOf(`CREATE TABLE IF NOT EXISTS "tongs"."${n}" (`);assert.ok(start>0,n);return baseline.slice(start,baseline.indexOf('\n);',start)+3);};
const fn=n=>{const start=baseline.indexOf(`CREATE OR REPLACE FUNCTION "tongs"."${n}"(${n==='has_workspace_role'?'"_workspace_id"':''}`);assert.ok(start>0,n);const rest=baseline.slice(start);const tag=/AS (\$[^$]*\$)/.exec(rest);const end=rest.indexOf(tag[1]+';',tag.index+tag[0].length);return rest.slice(0,end+tag[1].length+1);};
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [host,outsider,workspace,profile,revision,link]=[1,2,3,4,5,6].map(id);
const as=(u=host,role='authenticated')=>`reset role;select set_config('request.jwt.claims','${JSON.stringify({role,sub:u})}',false);set role ${role};`;
const oldBrand=readFileSync('supabase/migrations/20261211044957_brand_video_attestation_authority.sql','utf8');
const oldBrandFn=oldBrand.slice(oldBrand.indexOf('CREATE OR REPLACE FUNCTION "tongs"."brand_revision_is_bindable"'),oldBrand.indexOf('ALTER FUNCTION tongs.brand_revision_is_bindable'));
const previous=readFileSync('supabase/migrations/20261211181514_daybreak_high_authority.sql','utf8');
const hostHelper=previous.slice(previous.indexOf('create function tongs.bellows_actor_is_host'),previous.indexOf('alter function tongs.bellows_actor_is_host'));
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;create schema extensions;create extension pgcrypto with schema extensions;
grant usage on schema auth,tongs,extensions to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
create table tongs.account_admissions(user_id uuid,effective_state text);
${['workspaces','workspace_members','bellows_sessions','bellows_session_participants','bellows_session_join_links'].map(table).join('\n')}
alter table tongs.bellows_sessions add primary key(id);alter table tongs.bellows_session_join_links add primary key(id);
${['workspace_role_rank','get_my_workspace_role','has_workspace_role','assert_workspace_role','_require_pricing_service_role','hash_bellows_join_link_token','resolve_bellows_join_link'].map(fn).join('\n')}
${hostHelper}
create table tongs.brand_profiles(id uuid,workspace_id uuid,archived_at timestamptz);
create table tongs.brand_profile_revisions(id uuid,workspace_id uuid,profile_id uuid,rules_json jsonb,state text,eligible_for_new_use boolean,verified_at timestamptz,content_hash text,validation_json jsonb);
create table tongs.brand_asset_revisions(id uuid,workspace_id uuid,state text);
create function tongs._brand_video_references_valid(jsonb,uuid) returns boolean language sql as $$select true$$;
create function tongs.brand_rules_hash(jsonb) returns text language sql as $$select 'valid-hash'::text$$;
create function tongs.brand_rule_errors(jsonb) returns text[] language sql as $$select '{}'::text[]$$;
${oldBrandFn}
create function public.ok(v boolean,label text) returns void language plpgsql as $$begin if v is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denial: %',command;exception when insufficient_privilege or invalid_parameter_value then null;end$$;
insert into tongs.workspaces(id,name,created_by,org_id) values('${workspace}','Fixture','${host}','${workspace}');
insert into tongs.brand_profiles values('${profile}','${workspace}',null);
insert into tongs.brand_profile_revisions values('${revision}','${workspace}','${profile}','{}','committed',true,now(),'valid-hash','{"valid":true}');
insert into tongs.bellows_sessions(id,workspace_id,host_user_id,title,mode,session_type,acting_authority_state,host_participant_id,acting_host_participant_id,lifecycle_state,recording_state,broadcast_state,upload_state,seal_state)
 values('room','${workspace}','${host}','Fixture','record_only','remote','host_present','host-part','host-part','idle','idle','not_broadcasting','not_started','not_started');
insert into tongs.bellows_session_join_links(id,session_id,workspace_id,token_hash,created_by_user_id,role_code,expires_at,max_uses)
 values('${link}','room','${workspace}',tongs.hash_bellows_join_link_token('synthetic-invite'),'${host}','S2',now()+interval '1 hour',1);
`;
const call=(action,token='current_setting(\'fixture.cap\')',presence='null',signal='null',session='room')=>`tongs.resolve_bellows_join_link('${session}',${token},${presence},'${action}',${signal})`;
const presence=JSON.stringify({presenceKey:'spoof',participantKind:'host',roleCode:'S1',sessionId:'foreign',source:'bellows_operator_surface',joinState:'approved',displayName:'Guest',readiness:{microphone:'ready',camera:'ready',overall:'ready'},audioLevelPct:10,audioActivity:'active',hasPreview:true});
let created=false;
try {
 docker(['create','--name',name,'--label','forge.daybreak-remaining=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 docker(psql,setup);
 assert.match(docker(psql,`${as(outsider)}select public.ok(tongs.brand_revision_is_bindable('${workspace}','${profile}','${revision}'),'original cross-workspace oracle reproduced');select 'BEFORE_PASS';`),/BEFORE_PASS/);
 docker(psql,'reset role;'+readFileSync('supabase/migrations/20261211190213_daybreak_remaining_authority.sql','utf8'));
 const checks=`${as(outsider)}select public.denied($cmd$select tongs.brand_revision_is_bindable('${workspace}','${profile}','${revision}')$cmd$);
 ${as()}select public.ok(tongs.brand_revision_is_bindable('${workspace}','${profile}','${revision}'),'member bindable');
 ${as(host,'service_role')}select public.ok(tongs.brand_revision_is_bindable('${workspace}','${profile}','${revision}'),'service bindable');
 ${as(outsider,'anon')}
 select public.denied($cmd$select ${call('host','null')}$cmd$);
 select public.denied($cmd$select ${call('guest',"'forged'")}$cmd$);
 select public.denied('select * from tongs.bellows_guest_connections');
 select public.denied('select * from tongs.bellows_host_presence');
 select set_config('fixture.cap',${call('join',"'synthetic-invite'")}->>'connection_token',false);
 select public.denied($cmd$select ${call('join',"'synthetic-invite'")}$cmd$);
 select public.ok(${call('guest',undefined,`'${presence}'`)}#>>'{presences}' is not null,'guest heartbeat works');
 select public.ok((select (v->0->>'participantKind')='guest' and (v->0->>'roleCode')='S2'
  and (v->0->>'source')='bellows_join_route' and (v->0->>'sessionId')='room'
  from jsonb_each(${call('guest')}->'presences') x(k,v) limit 1),'server identity overrides forged host claim');
 select public.denied($cmd$select ${call('guest',undefined,'null',"'{\"kind\":\"recording\"}'")}$cmd$);
 select public.denied($cmd$select ${call('guest',undefined,'null','null','foreign')}$cmd$);
 ${as()}select ${call('host','null',`'${presence}'`,"'{\"kind\":\"waiting_room\",\"sessionId\":\"forged\",\"lifecycle\":\"recording_active\",\"headline\":\"Waiting\",\"detail\":\"Wait\",\"hostDisplayName\":\"Host\"}'")};
 ${as(outsider,'anon')}select public.ok(${call('guest')}#>>'{host_signal,lifecycle}'='idle','host lifecycle is canonical');
 reset role;update tongs.bellows_session_join_links set revoked_at=now() where id='${link}';
 ${as(outsider,'anon')}select public.denied($cmd$select ${call('guest')}$cmd$);
 reset role;update tongs.bellows_session_join_links set revoked_at=null,created_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' where id='${link}';
 ${as(outsider,'anon')}select public.denied($cmd$select ${call('guest')}$cmd$);
 ${as()}select set_config('forge.account_admission_enforcement','on',false);
 select public.denied($cmd$select ${call('host','null')}$cmd$);
 reset role;insert into tongs.account_admissions values('${host}','admitted');
 ${as()}select ${call('host','null')};
 reset role;select 'AFTER_PASS';`;
 assert.match(docker(psql,checks),/AFTER_PASS/);
 console.log('Native guest capability, host spoof denial, expiry/revocation, private-table ACL and brand membership checks passed.');
}finally{if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.daybreak-remaining'],'test');docker(['rm','-f',name]);}}
