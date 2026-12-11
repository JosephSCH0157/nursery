// Bounded native GRANT/RLS/RPC regression on synthetic rows, not a database
// installation or historical replay. No hosted access or persistent volumes.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const docker=(args,input)=>execFileSync('docker',args,{input,encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:2*1024*1024});
docker(['info','--format','{{.ServerVersion}}']);
const name=`forge-brand-attestation-${randomUUID()}`;
const baseline=readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const table=n=>{const start=baseline.indexOf(`CREATE TABLE IF NOT EXISTS "tongs"."${n}" (`);assert.ok(start>0);return baseline.slice(start,baseline.indexOf('\n);',start)+3);};
const fn=n=>{const start=baseline.indexOf(`CREATE OR REPLACE FUNCTION "tongs"."${n}"(${n==='has_workspace_role'?'"_workspace_id"':''}`);assert.ok(start>0,n);const rest=baseline.slice(start);const tag=/AS (\$[^$]*\$)/.exec(rest);assert.ok(tag);const end=rest.indexOf(tag[1]+';',tag.index+tag[0].length);return rest.slice(0,end+tag[1].length+1);};

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [editor,outsider,workspace,foreignWorkspace,profile,asset,revision,object,logoAsset,logoRevision]=[1,2,3,4,5,6,7,8,9,10].map(id);
const hash='a'.repeat(64),key='workspaces/'+workspace+'/assets/branding/video.mp4';
const as=(u=editor,role='authenticated')=>`select set_config('request.jwt.claims','${JSON.stringify({role,sub:u})}',false);set role ${role};`;
const setup=`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema tongs;create schema storage;create schema extensions;create extension pgcrypto with schema extensions;
grant usage on schema auth,tongs,storage to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb->>'role'$$;
${['workspaces','workspace_members','brand_profiles','brand_assets','brand_asset_revisions','thumbnail_brand_setup_operations','brand_profile_revisions'].map(table).join('\n')}
alter table tongs.brand_asset_revisions add primary key(id);
create table storage.objects(id uuid primary key,bucket_id text,name text,version text,metadata jsonb,user_metadata jsonb,updated_at timestamptz,last_accessed_at timestamptz,unique(bucket_id,name));
alter table storage.objects enable row level security;create policy fixture_storage on storage.objects to authenticated using(true) with check(true);grant all on storage.objects to authenticated,service_role;
${['workspace_role_rank','get_my_workspace_role','has_workspace_role','assert_workspace_role','_require_pricing_service_role','reject_brand_immutable_mutation','thumbnail_brand_setup_json','brand_rules_hash','brand_rule_errors','brand_revision_is_bindable','create_brand_profile','finalize_brand_asset_revision'].map(n=>fn(n)).join('\n')}
create trigger immutable before update or delete on tongs.brand_asset_revisions for each row execute function tongs.reject_brand_immutable_mutation();
grant all on tongs.brand_asset_revisions to authenticated,service_role;
grant insert(id),update(role,state) on tongs.brand_asset_revisions to public,anon,authenticated;
revoke all on function tongs._require_pricing_service_role() from public,anon,authenticated;
insert into tongs.workspaces(id,name,created_by,org_id) values('${workspace}','Fixture','${id(99)}','${workspace}'),('${foreignWorkspace}','Foreign','${outsider}','${foreignWorkspace}');
insert into tongs.workspace_members(workspace_id,user_id,role) values('${workspace}','${editor}','editor');
insert into tongs.brand_profiles(id,workspace_id,internal_label,created_by,updated_by) values('${profile}','${workspace}','Brand','${editor}','${editor}');
insert into tongs.brand_assets(id,workspace_id,profile_id,role,internal_label,created_by) values('${asset}','${workspace}','${profile}','video_intro','Video','${editor}'),('${logoAsset}','${workspace}','${profile}','primary_logo','Logo','${editor}');
insert into tongs.brand_asset_revisions(id,workspace_id,asset_id,revision,role,state,storage_key,mime_type,operation_id,operation_fingerprint,created_by) values('${revision}','${workspace}','${asset}',1,'video_intro','pending','${key}','video/mp4','video-op','${hash}','${editor}'),('${logoRevision}','${workspace}','${logoAsset}',1,'primary_logo','pending','logo.png','image/png','logo-op','${hash}','${editor}');
insert into storage.objects values('${object}','forge-workpieces','${key}','version-one','{"size":4}',null,now(),now());
insert into tongs.brand_assets(id,workspace_id,profile_id,role,internal_label,created_by) values('${id(51)}','${workspace}','${profile}','video_outro','Legacy video','${editor}');
insert into tongs.brand_asset_revisions(id,workspace_id,asset_id,revision,role,state,storage_key,mime_type,operation_id,operation_fingerprint,created_by,content_hash,bytes,width,height,duration_ms,has_audio,ready_at) values('${id(50)}','${workspace}','${id(51)}',1,'video_outro','ready','legacy-video.mp4','video/mp4','legacy','${hash}','${editor}','${hash}',4,1,1,1,false,now());
insert into storage.objects values('${id(52)}','forge-workpieces','legacy-video.mp4','legacy-v1','{"size":4}',null,now(),now());
create function public.ok(v boolean,label text) returns void language plpgsql as $$begin if v is not true then raise exception 'FAILED: %',label;end if;end$$;
create function public.denied(command text) returns void language plpgsql as $$begin execute command;raise exception 'Expected denial: %',command;exception when insufficient_privilege or check_violation or invalid_parameter_value then null;end$$;
`;
const rules=JSON.stringify({public_identity:{program_name:"Fixture"},palette:{primary:"#112233",secondary:"#334455",accent:"#556677"},typography:{heading_family:"sans",body_family:"sans"},audio:{music_volume:0.2,ducking:0.3},asset_revision_ids:{video_intro:logoRevision}});
const original=`begin;${as()}
select public.ok((tongs.finalize_brand_asset_revision('${workspace}','${revision}','video-op','${hash}',4,1920,1080,5000,true)->>'state')='ready','caller-forged video inspection reproduced');
select public.ok((tongs.finalize_brand_asset_revision('${workspace}','${logoRevision}','logo-op','${hash}',4,null,null,null,null)->>'state')='ready','legitimate logo finalization');select public.ok((tongs.create_brand_profile('${workspace}','Forged slot','${rules}','forged-slot')->>'bindable')::boolean,'nonvideo video-slot readiness bypass reproduced');reset role;rollback;
select 'BRAND_BASELINE_REPRODUCED';`;
const secured=`
${as()}
select public.denied($cmd$select tongs.finalize_brand_asset_revision('${workspace}','${revision}','video-op','${hash}',4,1920,1080,5000,true)$cmd$);
select public.denied($cmd$select tongs.begin_brand_video_inspection('${revision}','${editor}')$cmd$);
select public.denied($cmd$insert into tongs.brand_asset_revisions(id) values('${id(100)}')$cmd$);
select public.denied($cmd$update tongs.brand_asset_revisions set role='primary_logo' where id='${revision}'$cmd$);
select public.ok((tongs.finalize_brand_asset_revision('${workspace}','${logoRevision}','logo-op','${hash}',4,null,null,null,null)->>'state')='ready','legitimate nonvideo completion');
select public.ok((tongs.finalize_brand_asset_revision('${workspace}','${logoRevision}','logo-op','${hash}',4,null,null,null,null)->>'state')='ready','nonvideo replay');reset role;
${as(editor,'service_role')}
select public.denied($cmd$select tongs.begin_brand_video_inspection('${revision}','${outsider}')$cmd$);
select public.ok((tongs.begin_brand_video_inspection('${revision}','${editor}')->>'inspection_object_version')='version-one','authorized pin');
select public.denied($cmd$update storage.objects set version='changed' where id='${object}'$cmd$);
select public.denied($cmd$delete from storage.objects where id='${object}'$cmd$);
update storage.objects set last_accessed_at=now() where id='${object}';
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${outsider}','${object}','version-one','${hash}',4,1920,1080,5000,true)$cmd$);
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','wrong-version','${hash}',4,1920,1080,5000,true)$cmd$);
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',5,1920,1080,5000,true)$cmd$);
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one',null,4,1920,1080,5000,true)$cmd$);
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',4,0,1080,5000,true)$cmd$);
reset role;
begin;delete from tongs.workspace_members where workspace_id='${workspace}' and user_id='${editor}';
${as(editor,'service_role')}select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',4,1920,1080,5000,true)$cmd$);reset role;rollback;
${as(editor,'service_role')}
reset role;
begin;
insert into tongs.brand_asset_revisions(id,workspace_id,asset_id,revision,role,state,storage_key,mime_type,operation_id,operation_fingerprint,created_by) values('${id(22)}','${workspace}','${asset}',2,'video_intro','pending','stale-control','video/mp4','stale-control','${hash}','${editor}');
${as(editor,'service_role')}
select public.denied($cmd$select tongs.begin_brand_video_inspection('${revision}','${editor}')$cmd$);
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',4,1920,1080,5000,true)$cmd$);reset role;rollback;
-- Simulate maintenance bypassing normal mutation protection, then check commit.
alter table storage.objects disable trigger guard_inspected_brand_object;
update storage.objects set version='maintenance-replacement' where id='${object}';
alter table storage.objects enable trigger guard_inspected_brand_object;
${as(editor,'service_role')}
select public.denied($cmd$select tongs.begin_brand_video_inspection('${revision}','${editor}')$cmd$);
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',4,1920,1080,5000,true)$cmd$);reset role;
alter table storage.objects disable trigger guard_inspected_brand_object;
update storage.objects set version='version-one' where id='${object}';
alter table storage.objects enable trigger guard_inspected_brand_object;
${as(editor,'service_role')}
select public.ok((tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',4,1920,1080,5000,true)->>'state')='ready','genuine service attestation');
select public.ok((tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',4,1920,1080,5000,true)->>'state')='ready','service replay');
select public.denied($cmd$select tongs.finalize_inspected_brand_video('${revision}','${editor}','${object}','version-one','${hash}',4,1920,1080,5000,false)$cmd$);
reset role;
${as()}
select public.denied($cmd$select tongs.finalize_brand_asset_revision('${workspace}','${revision}','video-op','${hash}',4,1920,1080,5000,true)$cmd$);
select public.denied($cmd$update storage.objects set name='other' where id='${object}'$cmd$);
select public.denied($cmd$update storage.objects set metadata='{"size":100}' where id='${object}'$cmd$);
select public.denied($cmd$delete from storage.objects where id='${object}'$cmd$);
reset role;
-- Mismatched asset role cannot turn a pending video into a nonvideo completion.
update tongs.brand_assets set role='primary_logo' where id='${asset}';
${as()}select public.denied($cmd$select tongs.finalize_brand_asset_revision('${workspace}','${revision}','video-op','${hash}',4,null,null,null,null)$cmd$);reset role;
update tongs.brand_assets set role='video_intro' where id='${asset}';
select public.ok((select inspection_verified_at is not null and content_hash='${hash}' from tongs.brand_asset_revisions where id='${revision}'),'verified server stamp');

insert into tongs.thumbnail_brand_setup_operations(workspace_id,workpiece_id,operation_id,operation_fingerprint,logo_role,requested_rules_json,logo_asset_revision_id,storage_bucket,storage_key,profile_id,expected_binding_revision,prior_thumbnail_identity_hash,created_by)
values('${workspace}','${id(30)}','${id(31)}','${hash}','primary_logo','{}','${logoRevision}','forge-workpieces','logo.png','${profile}',0,'${hash}','${editor}');
${as(editor,'service_role')}
select public.ok((tongs.mark_thumbnail_brand_asset_ready('${workspace}','${id(31)}','${hash}','${editor}','${hash}',4,null,null)->>'state')='asset_ready','thumbnail logo completion preserved');reset role;
-- The sibling service API cannot attach a video as a logo.
update tongs.thumbnail_brand_setup_operations set state='pending',logo_content_hash=null,logo_asset_revision_id='${revision}' where operation_id='${id(31)}';
${as(editor,'service_role')}select public.denied($cmd$select tongs.mark_thumbnail_brand_asset_ready('${workspace}','${id(31)}','${hash}','${editor}','${hash}',4,1920,1080)$cmd$);reset role;
-- A destination rename cannot replace pinned bytes.
insert into storage.objects(id,bucket_id,name,version,metadata) values('${id(32)}','forge-workpieces','other-object','v1','{"size":4}');
${as()}select public.denied($cmd$update storage.objects set name='${key}' where id='${id(32)}'$cmd$);reset role;
${as()}select public.denied($cmd$select tongs.create_brand_profile('${workspace}','Forged slot','${rules}','forged-slot')$cmd$);
select public.ok((tongs.create_brand_profile('${workspace}','Verified video','${rules.replace(logoRevision,revision)}','verified-slot')->>'bindable')::boolean,'genuine video slot works');
select public.ok((tongs.create_brand_profile('${workspace}','Logo profile','${rules.replace('video_intro','primary_logo')}','logo-slot')->>'bindable')::boolean,'logo profile works');reset role;
${as(editor,'service_role')}
select public.ok((tongs.begin_brand_video_inspection('${id(50)}','${editor}')->>'inspection_verified_at') is null,'legacy ready pin is not an attestation');
select public.ok((tongs.finalize_inspected_brand_video('${id(50)}','${editor}','${id(52)}','legacy-v1','${hash}',4,1920,1080,5000,true)->>'inspection_verified_at') is not null,'legacy ready can be genuinely reinspected');reset role;
select 'BRAND_ATTESTATION_PASS';`;

let created=false;
try {
 docker(['create','--name',name,'--label','forge.brand-attestation=test','--pull','never','--network','none','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','384m','--cpus','1','--pids-limit','128','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=134217728,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=1048576,uid=999,gid=999','--tmpfs','/tmp:rw,noexec,nosuid,size=4194304','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);created=true;docker(['start',name]);
 let ready=false;for(let i=0;i<60;i++){if(spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],{windowsHide:true}).status===0){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'final PostgreSQL server ready');
 const psql=['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres'];
 assert.match(docker(psql,setup+'\n'+original),/BRAND_BASELINE_REPRODUCED/);
 if(!process.argv.includes('--baseline-only'))assert.match(docker(psql,readFileSync('supabase/migrations/20261211044957_brand_video_attestation_authority.sql','utf8')+'\n'+secured),/BRAND_ATTESTATION_PASS/);

 if(!process.argv.includes('--baseline-only')) {
  docker(psql,`insert into tongs.brand_asset_revisions(id,workspace_id,asset_id,revision,role,state,storage_key,mime_type,operation_id,operation_fingerprint,created_by) values('${id(40)}','${workspace}','${asset}',2,'video_intro','pending','concurrent.mp4','video/mp4','concurrent','${hash}','${editor}');insert into storage.objects(id,bucket_id,name,version,metadata) values('${id(41)}','forge-workpieces','concurrent.mp4','v1','{"size":4}');`);
  let signal;const pinned=new Promise(resolve=>{signal=resolve;});let output='';
  const holder=spawn('docker',psql,{windowsHide:true});holder.stdout.on('data',chunk=>{output+=chunk;if(output.includes('PIN_HELD'))signal();});holder.stderr.on('data',chunk=>output+=chunk);
  const finished=new Promise((resolve,reject)=>{holder.on('error',reject);holder.on('close',code=>code===0?resolve():reject(Error(output)));});
  holder.stdin.end(`${as(editor,'service_role')}begin;select tongs.begin_brand_video_inspection('${id(40)}','${editor}');select 'PIN_HELD';select pg_sleep(1);commit;`);
  await Promise.race([pinned,finished.then(()=>{throw Error('Pin marker missing');})]);
  const update=spawnSync('docker',psql,{input:`${as()}set statement_timeout='5s';update storage.objects set version='overwrite' where id='${id(41)}';`,encoding:'utf8',windowsHide:true,timeout:10000});
  assert.notEqual(update.status,0);assert.match(update.stderr,/Inspected brand object is immutable/);await finished;
 }
 if(process.argv.includes('--admission')) { const {verifyBrandAdmission}=await import('./lib/test-brand-inspection-admission.mjs');await verifyBrandAdmission({docker,psql,as,id,editor,workspace}); }
 console.log(JSON.stringify({baselineReproduced:true,secured:!process.argv.includes('--baseline-only'),syntheticOnly:true}));
}finally{if(created){assert.equal(JSON.parse(docker(['inspect',name]))[0].Config.Labels['forge.brand-attestation'],'test');docker(['rm','-f',name]);}}
