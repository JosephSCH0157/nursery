// No remote client. The generated Storage service shares only the disposable
// database's loopback. Adapt the application queries to psql without PostgREST.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID,createHash} from 'node:crypto';
const require=createRequire(new URL('../../apps/nursery/package.json',import.meta.url));
const {tsImport}=require('tsx/esm/api');
const {masterRegistrar}=await tsImport('../../apps/nursery/server/hammer-register-master.ts',import.meta.url);
const {repairHammerInput}=await tsImport('../../apps/nursery/server/tongs/hammer-metadata-repair.ts',import.meta.url);
const transfer=`
(async()=>{
 const {key,token,body,mime}=JSON.parse(require('fs').readFileSync(0,'utf8'));
 const url='http://127.0.0.1:5000/object/forge-workpieces/'+key;
 const headers={authorization:'Bearer '+token,apikey:token};
 if(body){
   const r=await fetch(url,{method:'POST',headers:{...headers,'content-type':mime||'image/png'},body:Buffer.from(body,'base64')});
   if(!r.ok){
     const msg=await r.text();
     const known=msg.match(/storage_[a-z_]+|permission denied|row.level security|EACCES|not found|duplicate key|ENOENT|invalid signature|Invalid JWT|does not exist/ig);
     throw Error('Upload failed '+r.status+' '+(known||[]).join(' '));
   }
   if((await fetch(url)).ok)throw Error('Anonymous access');
 }
 const r=await fetch(url,{headers});
 if(!r.ok)throw Error('Download failed '+r.status);
 process.stdout.write(Buffer.from(await r.arrayBuffer()).toString('base64'));
})();`;
const literal=v=>"'"+String(v).replaceAll("'","''")+"'";
const name=v=>{assert.match(v,/^[a-z_]+$/);return v;};
export async function testStoredRepair({sql,js,token,actor,otherActor,workspace,episode}){
 const asset=randomUUID(),op=randomUUID(),bucket='forge-workpieces',path='media/'+asset+'.png';
 const key='workpieces/'+episode+'/'+path;
 const bytes=await require('sharp')({create:{width:1536,height:1024,channels:3,background:'#345678'}}).png().toBuffer();
 const hash=createHash('sha256').update(bytes).digest('hex');
 const scope={workspace,workpiece:episode,asset,hash,bucket,kind:'image_map_candidate_image',path,key,bytes:bytes.length,
   mime:'image/png',original:{width:null,height:null,duration_ms:null,has_duration:false}};
 sql("insert into storage.buckets(id,name,public) values('forge-workpieces','forge-workpieces',false) on conflict do nothing");
 const download=body=>Buffer.from(js(transfer,{key,token,body}),'base64');
 assert.ok(download(bytes.toString('base64')).equals(bytes));
 sql(`insert into tongs.assets(id,workspace_id,workpiece_id,path,mime_type,bytes,storage_key,provider,created_by,
 asset_kind,ready_at,metadata_json,content_hash) values('${asset}','${workspace}','${episode}','${path}','image/png',
 ${bytes.length},'${key}','creator_upload','${actor}','image_map_candidate_image',now(),'{}','${hash}');`);
 const snapshot=()=>sql("select md5(to_jsonb(o)::text) from storage.objects o where bucket_id='forge-workpieces' and name="+literal(key));
 const before=snapshot();
 assert.match(before,/^[a-f0-9]{32}$/);
 const svc=s=>sql("begin;set local role service_role;set local request.jwt.claims='{\"role\":\"service_role\"}';"+s+";commit;");
 const resolve=()=>JSON.parse(svc(`select tongs.resolve_canonical_asset_authority('${workspace}','${asset}','${episode}')`));
 assert.equal(resolve().code,'canonical_asset_intrinsic_metadata_missing');
 const adapter={
   auth:{getUser:id=>({data:{user:{id}}})},
   storage:{from:b=>({download:k=>{assert.deepEqual([b,k],[bucket,key]);return {data:new Blob([download()])};}})},
   schema:schema=>{
     assert.equal(schema,'tongs');
     return {
       from:table=>{
         assert.ok(['assets','workspace_members'].includes(table));
         const filters=[];
         let columns;
         return {
           select(list){columns=list.split(',').map(name).join(',');return this;},
           eq(k,v){filters.push(name(k)+'='+literal(v));return this;},
           in(k,values){filters.push(name(k)+' in ('+values.map(literal).join(',')+')');return this;},
           single(){return {data:JSON.parse(svc('select to_jsonb(s) from (select '+columns+' from tongs.'+table+
             ' where '+filters.join(' and ')+') s')||'null')};}
         };
       },
       rpc(fn,args){
         assert.ok(['require_account_admission','repair_missing_asset_metadata','resolve_canonical_asset_authority','begin_hammer_audio_render','commit_hammer_audio_master'].includes(fn));
         const values=Object.entries(args).map(([k,v])=>name(k)+'=>'
           +(typeof v==='object'?literal(JSON.stringify(v))+'::jsonb':literal(v)));
         const data=svc('select tongs.'+fn+'('+values.join(',')+')');
         return {data:fn==='require_account_admission'||fn==='repair_missing_asset_metadata'?data:JSON.parse(data)};
       }
     };
   }
 };
 const run=user=>repairHammerInput(adapter,user,scope,op,{});
 await assert.rejects(run(otherActor),/Editor required/);
 assert.equal(await run(actor),op);
 assert.equal(await run(actor),op);
 assert.equal(resolve().state,'ready');
 assert.equal(sql('select count(*) from tongs.asset_metadata_repairs'),'5');
 assert.equal(snapshot(),before);
 assert.ok(download().equals(bytes));
 // Exercise actual registration and retrieval with small disposable signals.
 // Worker output quality and the HTTP gateway are exercised separately.
 const recording=randomUUID(),revision=randomUUID();
 sql(`insert into tongs.canonical_recordings(id,workspace_id,workpiece_id,status,media_path,media_id,created_by,updated_by)
   values('${recording}','${workspace}','${episode}','draft','recordings/sample.wav','synthetic:${recording}','${actor}','${actor}');
 insert into tongs.recording_revisions(id,workspace_id,workpiece_id,canonical_recording_id,created_by,updated_by,composition_revision,composition_fingerprint)
   values('${revision}','${workspace}','${episode}','${recording}','${actor}','${actor}',1,'${hash}');`);
 const digest=v=>createHash('sha256').update(v).digest('hex');
 const make=args=>execFileSync('ffmpeg',['-nostdin','-v','error',...args,'pipe:1']);
 const tone=['-f','lavfi','-i','sine=duration=1:frequency=450:sample_rate=48000'];
 const wav=make([...tone,'-ac','2','-f','wav']);
 wav.writeUInt32LE(wav.length-8,4);
 const dataAt=wav.indexOf('data');
 assert.ok(dataAt>0);
 wav.writeUInt32LE(wav.length-dataAt-8,dataAt+4);
 const movie=make(['-f','lavfi','-i','testsrc2=s=160x96:r=30:d=1',...tone,'-c:v','libx264','-threads','1','-c:a','aac','-movflags','frag_keyframe+empty_moov','-f','mp4']);
 const store=(file,mime,buf)=>{
   const key='workpieces/'+episode+'/'+file;
   const read=body=>Buffer.from(js(transfer,{key,token,mime,body}),'base64');
   assert.ok(read(buf.toString('base64')).equals(buf));
   return {key,verify:()=>{
     const bytes=read();
     assert.equal(digest(bytes),digest(buf));
     execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-i','pipe:0','-f','null','-'],{input:bytes});
   }};
 };
 const outputWorkpiecePath='masters/'+randomUUID()+'.wav';
 const file=store(outputWorkpiecePath,'audio/wav',wav);
 const identity={render_job_id:randomUUID(),operation_fingerprint:digest(wav),recording_revision_id:revision,
   composition_revision:1,composition_fingerprint:hash,render_plan_fingerprint:hash,renderer_version:'hammer-audio-ffmpeg.7',
   output_profile_id:'hammer-audio-master-wav-v1'};
 const register=masterRegistrar(adapter,'Bearer '+actor);
 const request={workspace_id:workspace,workpiece_id:episode,dsp_plan:{dspFingerprint:hash},render_identity:{renderFingerprint:hash}};
 const payload={identity,request,outputWorkpiecePath,mimeType:'audio/wav',durationMs:1000,bytes:wav,renderEvidence:{synthetic:true}};
 await assert.rejects(masterRegistrar(adapter,'')(payload),/authenticated/);
 const audio=await register(payload);
 assert.deepEqual(await register(payload),audio);
 assert.equal(audio.storage_key,file.key);
 await assert.rejects(register({...payload,bytes:movie}),/does not match/);
 file.verify();
 const vid=randomUUID(),fp=digest(movie),pair="'"+vid+"','"+fp+"'";
 const call=stmt=>JSON.parse(svc("select tongs."+stmt));
 const start=`begin_hammer_video_render(${pair},'${workspace}','${episode}','${revision}',1,'${hash}','${hash}','${hash}',
   '${audio.canonical_asset_id}',null,'hammer-kernel-v5','hammer-video-master-mp4-v1','{}','${actor}')`;
 assert.equal(call(start).disposition,'started');
 const lease=()=>call("reserve_hammer_video_render_attempt("+pair+",'fixture',300)");
 const first=lease().attempt.attempt_id;
 assert.equal(lease().disposition,'operation_not_reservable');
 assert.equal(call(`fail_hammer_video_render(${pair},'${first}','fixture','controlled failure',false)`).disposition,'failed');
 const second=lease().attempt.attempt_id;
 assert.notEqual(first,second);
 const mp4Path='masters/'+vid+'.mp4',video=store(mp4Path,'video/mp4',movie);
 const commit=attempt=>call(`commit_hammer_video_master(${pair},'${attempt}','${mp4Path}','video/mp4',${movie.length},
   '${fp}','${bucket}','${video.key}',1000,160,96,30,'{"synthetic":true}','${fp}')`);
 assert.equal(commit(first).disposition,'operation_not_committable');
 const receipt=commit(second);
 assert.equal(receipt.disposition,'committed');
 assert.equal(receipt.asset.content_hash,fp);
 assert.deepEqual(commit(second),receipt);
 video.verify();
 assert.equal(sql(`select count(*) from tongs.assets where workpiece_id='${episode}' and asset_kind in ('hammer_audio_master','hammer_video_master')`),'2');
}
