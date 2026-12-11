import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';

export async function verifyBrandAdmission({docker,psql,as,id,editor,workspace}) {
 const seed=(n,org)=>`insert into tongs.orgs values('${org}') on conflict do nothing;
 insert into tongs.workspaces(id,name,created_by,org_id) values('${id(n)}','Admission fixture','${editor}','${org}');
 insert into tongs.brand_profiles(id,workspace_id,internal_label,created_by,updated_by) values('${id(n+1)}','${id(n)}','Fixture','${editor}','${editor}');
 insert into tongs.brand_assets(id,workspace_id,profile_id,role,internal_label,created_by) values('${id(n+2)}','${id(n)}','${id(n+1)}','video_intro','Fixture','${editor}');
 insert into tongs.brand_asset_revisions(id,workspace_id,asset_id,revision,role,state,storage_key,mime_type,operation_id,operation_fingerprint,created_by) values('${id(n+3)}','${id(n)}','${id(n+2)}',1,'video_intro','pending','admission-${n}.mp4','video/mp4','admission-${n}','${'a'.repeat(64)}','${editor}');
 insert into storage.objects(id,bucket_id,name,version,metadata) values('${id(n+4)}','forge-workpieces','admission-${n}.mp4','v1','{"size":4}');`;
 const claim=(worker,n,actor=editor)=>`tongs.claim_brand_video_inspection('${id(n+3)}','${actor}','${id(worker)}')`;
 const release=(worker,n,actor=editor)=>`tongs.release_brand_video_inspection('${id(worker)}','${id(n+3)}','${actor}')`;
 docker(psql,`create table auth.users(id uuid primary key);insert into auth.users values('${editor}');
 create table tongs.orgs(id uuid primary key);insert into tongs.orgs select distinct org_id from tongs.workspaces;
 alter table tongs.workspaces add primary key(id);`+
 readFileSync('supabase/migrations/20261211152045_native_media_inspection_admission.sql','utf8')+
 readFileSync('supabase/migrations/20261211234322_brand_video_inspection_admission.sql','utf8')+
 seed(100,workspace)+seed(110,workspace)+seed(120,id(120))+seed(130,id(130)));
 const check=`
 ${['anon','authenticated','service_role'].map(role=>`${as(editor,role)}select public.denied('select * from tongs.brand_video_inspection_leases');reset role;`).join('\n')}
 ${['anon','authenticated'].map(role=>`${as(editor,role)}select public.denied($cmd$select ${claim(200,100)}$cmd$);reset role;`).join('\n')}
 ${as(editor,'service_role')}
 select public.ok((${claim(200,100)}->>'acquired')::boolean,'admitted');
 select public.ok(not (${claim(201,100)}->>'acquired')::boolean,'same revision excluded');
 select public.ok(not (${claim(202,110)}->>'acquired')::boolean,'same organization excluded across workspaces');
 select public.ok((${claim(203,120)}->>'acquired')::boolean,'another organization proceeds');
 select public.ok(not (${claim(204,130)}->>'acquired')::boolean,'global cap');
 select public.denied($cmd$select tongs.recheck_brand_video_inspection('${id(103)}','${editor}','${id(201)}')$cmd$);
 select public.denied($cmd$select tongs.finalize_inspected_brand_video('${id(103)}','${editor}','${id(104)}','v1','${'a'.repeat(64)}',4,1,1,1,false)$cmd$);
 select ${release(200,100,id(999))};
 select public.ok(not (${claim(201,100)}->>'acquired')::boolean,'wrong actor cannot release');
 select ${release(203,120)};reset role;
 update tongs.native_media_leases set expires_at=now()-interval '1 second' where worker_id='${id(200)}';
 ${as(editor,'service_role')}
 select public.ok((${claim(205,100)}->>'acquired')::boolean,'expired claim recovers');
 select ${release(200,100)};
 select public.ok(not (${claim(206,100)}->>'acquired')::boolean,'old release cannot clear replacement');
 reset role;update tongs.workspaces set created_by='${id(999)}' where id='${id(100)}';
 ${as(editor,'service_role')}select public.denied($cmd$select tongs.recheck_brand_video_inspection('${id(103)}','${editor}','${id(205)}')$cmd$);reset role;update tongs.workspaces set created_by='${editor}' where id='${id(100)}';
 ${as(editor,'service_role')}
 select public.denied($cmd$select tongs.complete_brand_video_inspection('${id(205)}','${id(103)}','${editor}','${id(104)}','v1','${'a'.repeat(64)}',5,1,1,1,false)$cmd$);
 select public.ok((tongs.complete_brand_video_inspection('${id(205)}','${id(103)}','${editor}','${id(104)}','v1','${'a'.repeat(64)}',4,1,1,1,false)->>'state')='ready','complete verified claim');
 select public.ok((${claim(207,100)}->>'already_finalized')::boolean,'ready replay without native admission');
 reset role;
 select public.denied($cmd$update storage.objects set metadata='{"size":33554433}' where id='${id(114)}'$cmd$);
 ${as(editor,'service_role')}
 select public.denied($cmd$select ${claim(208,110,id(999))}$cmd$);reset role;
 select 'BRAND_ADMISSION_PASS';`;
 assert.match(docker(psql,check),/BRAND_ADMISSION_PASS/);
 const contender=(worker)=>new Promise((resolve,reject)=>{const p=spawn('docker',psql,{windowsHide:true});let out='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>out+=b);p.on('error',reject);p.on('close',code=>code===0?resolve(out):reject(Error(out)));p.stdin.end(`${as(editor,'service_role')}begin;select ${claim(worker,120)};select pg_sleep(0.1);commit;`);});
 const results=await Promise.all([contender(210),contender(211)]);
 assert.equal(results.filter(out=>out.includes('"acquired": true')).length,1);
 console.log(JSON.stringify({brandAdmission:true,globalCap:2,perOrgCap:1,sharedNativeGate:true,concurrentRevision:true,expiryRecovery:true,syntheticOnly:true}));
}
