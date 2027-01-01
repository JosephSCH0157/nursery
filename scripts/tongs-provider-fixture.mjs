// Disposable B1 only. Provider acknowledgments in this file exercise SQL transitions.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
const digest=b=>createHash('sha256').update(b).digest('hex');
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
export async function verifyProvider({sql,js,token,actor,otherActor,workspace,episode,access,usage}){
 const service=s=>sql("begin;set local role service_role;set local request.jwt.claims='{\"role\":\"service_role\"}';"+s+";commit;");
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(sql("select relrowsecurity and not has_table_privilege('"+role+"',oid,'select,update,delete,insert,truncate') from pg_class where oid='tongs.media_generations'::regclass"),'t');
  assert.equal(sql("select has_function_privilege('"+role+"','tongs.media_transition(uuid,uuid,text,jsonb)','execute')"),role==='service_role'?'t':'f');
 }
 const deny=(fn,rx)=>assert.throws(fn,e=>rx.test(String(e.stderr)));
 const before=usage().used_bytes;
 const bytes=4194304,sha256=digest(Buffer.alloc(bytes,3)),op=randomUUID(),revision=digest(op);
 const path='recordings/imports/'+op+'/'+sha256+'.wav',key='workpieces/'+episode+'/'+path;
 const args=[workspace,episode,op,revision,path,'generated.wav',sha256,bytes,'audio/wav','forge-workpieces',key,'fixture','{"transfer":"resumable-v1"}'];
 const reservation=JSON.parse(access(actor,'select tongs.reserve_hammer_recording_import('+args.map(q).join(',')+')'));
 assert.equal(reservation.outcome,'reserved');
 const id=reservation.import.id;
 const data={workspace,episode,sha256,revision,bytes,key,purpose:'import',scope:'isolated'};
 const call=(action,more={},user=actor,operation=id)=>JSON.parse(service('select tongs.media_transition('+[user,operation,action,JSON.stringify({...data,...more})].map(q).join(',')+')'));
 const finish=()=>JSON.parse(access(actor,'select tongs.finalize_hammer_recording_import('+[id,sha256,bytes,'audio/wav'].map(q).join(',')+')'));
 deny(()=>call('reserve',{},otherActor),/Editor required|Denied/);
 const resolve=(user=actor,k=key)=>JSON.parse(service('select coalesce(tongs.resolve_media_generation('+[user,workspace,episode,k].map(q).join(',')+"),'null'::jsonb)"));
 const held=call('reserve');
 deny(()=>resolve(),/Unregistered/);
 deny(()=>resolve(otherActor),/Unregistered/); // admitted viewer
 deny(()=>resolve(randomUUID()),/Denied/);
 assert.equal(call('reserve').id,held.id);
 assert.equal(usage().reserved_bytes,bytes);
 assert.equal(usage().used_bytes,before);
 deny(()=>call('read'),/Unverified/);
 deny(()=>call('reserve',{sha256:digest('wrong')}),/Identity conflict/);
 deny(()=>call('seal'),/Invalid media transition/);
 deny(finish,/Missing transfer/);
 const extra=randomUUID(),derivative={purpose:'proxy',key:'workpieces/'+episode+'/media/proxy/'+extra};
 deny(()=>call('reserve',{...derivative,bytes:usage().total_bytes},actor,extra),/Account capacity/);
 call('reserve',derivative,actor,extra);
 call('cancel',derivative,actor,extra);
 assert.equal(usage().reserved_bytes,bytes*2);
 call('aborted',derivative,actor,extra);
 assert.equal(resolve(actor,derivative.key),null);
 assert.equal(usage().reserved_bytes,bytes);
 call('open',{upload:'isolated'});
 const receipt={hash:sha256,etag:'local',bytes};
 call('claim',{part:1,hash:sha256});
 deny(()=>call('claim',{part:1,hash:digest('substitute')}),/Changed part/);
 call('part',{part:1,receipt});
 call('part',{part:1,receipt});
 deny(()=>call('part',{part:1,receipt:{...receipt,etag:'changed'}}),/Changed part/);
 call('seal');
 deny(()=>call('cancel'),/Invalid media transition/);
 call('verify',{version:'test-version'});
 deny(()=>call('verify',{version:'conflict'}),/Changed version/);
 assert.equal(call('verify',{version:'test-version'}).phase,'verified');
 assert.equal(call('read').id,held.id);
 deny(()=>call('read',{},otherActor),/Editor required|Denied/);
 assert.equal(finish().outcome,'committed');
 assert.equal(finish().outcome,'duplicate');
 assert.equal(resolve().id,held.id);
 assert.equal(resolve(otherActor).id,held.id);
 assert.equal(resolve(actor,key+'.legacy'),null);
 assert.equal(usage().used_bytes,before+bytes);
 assert.equal(usage().reserved_bytes,0);
 const {isolatedR2}=await import('./test-forge-r2.mjs');
 await isolatedR2(async({mediaTransfer,config,counts})=>{
   const input=Buffer.alloc(8388608+107,79);
   const operation=randomUUID(),rev=digest(operation),hash=digest(input);
   const mediaPath='recordings/imports/'+operation+'/'+hash+'.wav',storageKey='workpieces/'+episode+'/'+mediaPath;
   const request=[workspace,episode,operation,rev,mediaPath,'sample.wav',hash,input.length,'audio/wav','forge-workpieces',storageKey,'fixture','{"transfer":"resumable-v1"}'];
   const reservation=JSON.parse(access(actor,'select tongs.reserve_hammer_recording_import('+request.map(q).join(',')+')'));
   const opId=reservation.import.id;
   const description={...data,key:storageKey,bytes:input.length,sha256:hash,revision:rev};
   const transition=async a=>call(a.p_action,a.p_data,a.p_actor,a.p_operation);
   let lost='part';
   const transport=async(url,req)=>{
    const res=await config.transport(url,req);
    const grant=JSON.parse(Buffer.from(req.headers.authorization.split(' ')[1].split('.')[0],'base64url'));
    if(grant.action===lost&&res.ok){lost='';await res.body?.cancel();throw Error('Lost acknowledgment');}
    return res;
   };
   const open=()=>mediaTransfer({...config,transition,transport},actor,opId,description);
   const signal=AbortSignal.timeout(120000);
   const publish=()=>open().publish(async(o,n)=>input.subarray(o,o+n),signal);
   const base=usage().used_bytes;
   await assert.rejects(publish(),/Lost acknowledgment/);
   assert.equal(usage().reserved_bytes,input.length);
   lost='complete';
   await assert.rejects(publish(),/Lost acknowledgment/);
   assert.equal(usage().used_bytes,base);
   const id=await publish();
   assert.equal(await publish(),id);
   const commit=()=>JSON.parse(access(actor,'select tongs.finalize_hammer_recording_import('+[opId,hash,input.length,'audio/wav'].map(q).join(',')+')'));
   assert.equal(commit().outcome,'committed');
   assert.equal(commit().outcome,'duplicate');
   assert.equal(usage().used_bytes,base+input.length);
   const read=await open().read(8388500,150,signal);
   assert.deepEqual(Buffer.from(await new Response(read).arrayBuffer()),input.subarray(8388500,8388650));
   const proxy=randomUUID();
   const abort=mediaTransfer({...config,transition},actor,proxy,{...description,purpose:'proxy',key:'workpieces/'+episode+'/media/proxy/'+proxy});
   await abort.begin(signal);await abort.cancel(signal);
   assert.equal(usage().reserved_bytes,0);
   const previous=JSON.parse(sql("select to_jsonb(o) from tongs.hammer_video_render_operations o where workpiece_id="+q(episode)+" and state='completed' limit 1"));
   const original=JSON.parse(sql("select to_jsonb(a) from tongs.assets a where id="+q(previous.output_asset_id)));
   const loadAsset=source=>Buffer.from(js(`(async()=>{const {token,path}=JSON.parse(require('fs').readFileSync(0,'utf8'));
    const response=await fetch('http://127.0.0.1:5000/object/forge-workpieces/'+path,{headers:{authorization:'Bearer '+token,apikey:token}});
    if(!response.ok)throw Error('Fixture source');process.stdout.write(Buffer.from(await response.arrayBuffer()).toString('base64'));})()`,
    {token,path:source.storage_key}),'base64');
   const body=loadAsset(original);
   assert.equal(digest(body),original.content_hash);
   const job=randomUUID(),fp=digest(job),renderId='hammer-video:'+fp;
   const {recording_revision_id:revId,composition_fingerprint:composition,audio_master_asset_id:master}=previous;
   const profile='hammer-video-master-mp4-v1';
   const payload={operation_id:renderId,operation_fingerprint:fp,recording_revision_id:revId,composition_revision:1,
     composition_fingerprint:composition,audio_master_asset_id:master,output_profile_id:profile,render_plan_fingerprint:fp};
   service("insert into tongs.workpiece_jobs(id,workspace_id,workpiece_id,job_type,status,requested_by,payload_json) values("+
    [job,workspace,episode,'hammer_final_video_render','queued',actor,JSON.stringify(payload)].map(q).join(',')+")");
   service("update tongs.workpiece_jobs set status='running',runner_id='test',attempt_count=1,lease_expires_at=now()+interval '2 minutes' where id="+q(job));
   const invoke=(fn,values)=>JSON.parse(service('select tongs.'+fn+'('+values.map(x=>x===null?'null':q(x)).join(',')+')'));
   invoke('begin_hammer_video_render',[renderId,fp,workspace,episode,revId,1,composition,fp,null,master,null,'hammer-kernel-v5',profile,null,actor]);
   const attempt=invoke('reserve_hammer_video_render_attempt',[renderId,fp,'test',300]).attempt.attempt_id;
   const {cloudCheckpoints}=await import('../packages/tongs/dist/server/media-checkpoint.js');
   const {mkdtemp,writeFile,readFile,unlink,rmdir}=await import('node:fs/promises');
   const {tmpdir}=await import('node:os');
   const {join}=await import('node:path');
   const lease={job,runner:'test',attempt,epoch:1,revision:fp,actor,episode,workspace};
   const bridge=()=>cloudCheckpoints({...config,transition,remoteDigest:true},lease,
    async args=>invoke('hammer_picture_fence',Object.values(args)));
   const span={operation:fp,start:0,end:30};
   const dir=await mkdtemp(join(tmpdir(),'forge-checkpoint-'));
   const inputFile=join(dir,'fixture.bin'),outputFile=join(dir,'recovered.bin');
   try{
    await writeFile(inputFile,body,{flag:'wx'});
    await bridge().pulse(signal);
    assert.equal(await bridge().lookup(span,signal),null);
    await bridge().record({...span,sha256:digest(body),bytes:body.length},inputFile,signal);
    const prior=await bridge().lookup(span,signal);
    assert.equal(prior.sha256,digest(body));
    await bridge().retrieve(span,prior,outputFile,signal);
    assert.deepEqual(await readFile(outputFile),body);
    const key=sql("select logical_key from tongs.media_generations where purpose='checkpoint' and revision="+q(fp));
    deny(()=>resolve(actor,key),/Unregistered/);
   }finally{
    for(const file of [inputFile,outputFile])await unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e;});
    await rmdir(dir);
   }
   const path='hammer/renders/video/'+renderId+'.mp4',target='workpieces/'+episode+'/'+path;
   const video=mediaTransfer({...config,transition,transport},actor,job,{...data,purpose:'video',runner:'test',attempt,epoch:1,bytes:body.length,revision:fp,key:target,sha256:digest(body)});
   const args={p_operation_id:renderId,p_operation_fingerprint:fp,p_attempt_id:attempt,p_path:path,
    p_mime_type:'video/mp4',p_byte_size:body.length,p_content_hash:digest(body),p_storage_bucket:'forge-workpieces',
    p_storage_key:target,p_duration_ms:1000,p_width:160,p_height:96,p_fps:30,
    p_render_evidence:{recording_revision_id:revId,audio_master_asset_id:master},p_acknowledged_result_fingerprint:fp};
   const finishVideo=(epoch=1)=>invoke('commit_hammer_fenced_master',[job,'test',epoch,attempt,JSON.stringify(args)]);
   deny(()=>finishVideo(),/Master not stored/);
   const stale={...data,purpose:'video',runner:'test',attempt,epoch:2,bytes:body.length,revision:fp,key:target,sha256:digest(body)};
   deny(()=>call('reserve',stale,actor,job),/no rows/);
   lost='complete';
   await assert.rejects(video.publish(async()=>body,signal),/Lost acknowledgment/);
   deny(()=>call('verify',{...stale,version:'wrong'},actor,job),/no rows/);
   await video.publish(async()=>{throw Error('Duplicate transfer');},signal);
   deny(()=>finishVideo(2),/no rows/);
   assert.equal(finishVideo().disposition,'committed');
   assert.equal(sql('select count(*) from tongs.assets where operation_id='+q(renderId)),'1');
   assert.deepEqual(Buffer.from(await new Response(await video.read(0,body.length,signal)).arrayBuffer()),body);
   assert.equal(resolve(actor,target).sha256,digest(body));
   deny(()=>service("update tongs.assets set operation_fingerprint="+q(digest('wrong'))+" where operation_id="+q(renderId)),/Unverified generation/);
   const wav=loadAsset(JSON.parse(sql("select to_jsonb(a) from tongs.assets a where id="+q(master))));
   const render=randomUUID(),revision=digest(render),audioOp=revision.slice(0,32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
   const wavPath='hammer/render/studio-rack/'+episode+'/sample--'+revision.slice(0,12)+'.wav';
   const wave={...data,purpose:'wave',render,revision,bytes:wav.length,sha256:digest(wav),key:'workpieces/'+episode+'/'+wavPath};
   sql("update tongs.episodes set active_revision_id="+q(revId)+",canonical_recording_id=(select canonical_recording_id from tongs.recording_revisions where id="+q(revId)+") where id="+q(episode));
   invoke('begin_hammer_audio_render',[render,revision,workspace,episode,revId,1,composition,revision,'hammer-audio-ffmpeg.7','hammer-audio-master-wav-v1',actor]);
   const pub=mediaTransfer({...config,transition,remoteDigest:true},actor,audioOp,wave);
   const register=()=>invoke('commit_hammer_audio_master',[render,revision,wavPath,'audio/wav',wav.length,wave.sha256,'forge-workpieces',wave.key,1000,'{}']);
   await pub.begin(signal);
   deny(register,/Unverified generation/);
   await pub.publish(async()=>wav,signal);
   assert.deepEqual(register(),register());
   assert.equal(resolve(actor,wave.key).sha256,wave.sha256);
   assert.deepEqual(Buffer.from(await new Response(await pub.read(0,wav.length,signal)).arrayBuffer()),wav);
   console.log('R2_DB verified upload and cross-part read',JSON.stringify(counts));
 });
 console.log('VERIFIED private generation, capacity, replay, cancellation, stored proof and legacy registration');
}
