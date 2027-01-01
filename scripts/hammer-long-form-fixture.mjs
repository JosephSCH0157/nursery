// Disposable successor checks only, invoked after the unmodified 476/477 assertions.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../apps/nursery/package.json',import.meta.url));
const {tsImport}=require('tsx/esm/api');
const {uploadImportPart,partSize}=await tsImport('../packages/tongs/src/server/hammer-resume.ts',import.meta.url);

const digest=b=>createHash('sha256').update(b).digest('hex');
const literal=v=>v===null?'null':"'"+String(v).replaceAll("'","''")+"'";
const http=`(async()=>{
 const {method,route,headers,body,token}=JSON.parse(require('fs').readFileSync(0,'utf8'));
 const res=await fetch('http://127.0.0.1:5000'+route,{
  method,headers:{...headers,authorization:'Bearer '+token,apikey:token},redirect:'error',
  body:body?Buffer.from(body,'base64'):undefined});
 const bytes=Buffer.from(await res.arrayBuffer());
 const error=!res.ok?bytes.toString().match(/storage_[a-z_]+|not found|invalid|permission denied|unsupported/ig):null;
 const location=res.headers.get('location');
 console.log(JSON.stringify({status:res.status,error,location,
   offset:res.headers.get('upload-offset'),length:res.headers.get('upload-length'),
   size:bytes.length,hash:require('crypto').createHash('sha256').update(bytes).digest('hex')}));
})()`;
export async function verifyLongForm({sql,js,token,actor,otherActor,workspace,episode,access,usage}){
 const svc=q=>sql("begin;set local role service_role;set local request.jwt.claims='{\"role\":\"service_role\"}';"+q+";commit;");
 for(const role of ['anon','authenticated','service_role']){
   for(const table of ['hammer_import_transfers','hammer_picture_checkpoints']){
     assert.equal(sql("select relrowsecurity and not has_table_privilege('"+role+"',oid,'select,update,delete,insert,truncate') from pg_class where oid='tongs."+table+"'::regclass"),'t');
   }
   for(const fn of ['hammer_import_part','hammer_picture_fence','commit_hammer_fenced_master'])
     assert.equal(sql("select has_function_privilege('"+role+"',oid,'execute') from pg_proc where proname='"+fn+"' and pronamespace='tongs'::regnamespace"),role==='service_role'?'t':'f');
 }
 const video=randomUUID(),job=randomUUID(),fp=digest(video);
 const previous=JSON.parse(sql("select to_jsonb(o) from tongs.hammer_video_render_operations o where workpiece_id='"+episode+"' and state='completed' limit 1"));
 const {recording_revision_id:rev,composition_fingerprint:composition,audio_master_asset_id:master}=previous;
 const payload={operation_id:video,operation_fingerprint:fp,recording_revision_id:rev,composition_revision:1,composition_fingerprint:composition};
 svc("insert into tongs.workpiece_jobs(id,workspace_id,workpiece_id,job_type,status,requested_by,payload_json) values("+
    [job,workspace,episode,'hammer_final_video_render','queued',actor,JSON.stringify(payload)].map(literal).join(',')+")");
 svc("update tongs.workpiece_jobs set status='running',runner_id='test',attempt_count=1,lease_expires_at=now()+interval '2 minutes' where id="+literal(job));
 const call=(name,args)=>JSON.parse(svc("select tongs."+name+"("+args.map(literal).join(",")+")"));
 assert.equal(call("begin_hammer_video_render",[video,fp,workspace,episode,rev,1,composition,fp,null,master,null,'hammer-kernel-v5','hammer-video-1080p30-v1',null,actor]).disposition,'started');
 const reserve=()=>call('reserve_hammer_video_render_attempt',[video,fp,'test',300]);
 const attempt=reserve().attempt.attempt_id;
 const fence=(action,start=0,end=12,sha=fp,epoch=1)=>call('hammer_picture_fence',[job,'test',epoch,attempt,action,start,end,sha,321]);
 fence('pulse');
 assert.throws(()=>fence('pulse',0,12,fp,2),e=>/no rows/.test(String(e.stderr)));
 fence('record');fence('record');
 assert.equal(fence('lookup').sha256,fp);
 assert.throws(()=>fence('record',13,18),e=>/Discontinuous/.test(String(e.stderr)));
 assert.throws(()=>fence('record',0,12,digest('wrong')),e=>/conflict/.test(String(e.stderr)));
 assert.throws(()=>call('fail_hammer_video_render',[video,fp,randomUUID(),'wrong','stale',false]),e=>/Active video attempt/.test(String(e.stderr)));
 svc("update tongs.workpiece_jobs set lease_expires_at=now()-interval '1 second' where id="+literal(job)+
   ";update tongs.hammer_video_render_attempts set lease_expires_at=now()-interval '1 second' where attempt_id="+literal(attempt));
 assert.throws(()=>fence('record',12,18),e=>/Expired/.test(String(e.stderr)));
 assert.equal(fence('interrupt').state,'verification_required');
 assert.equal(reserve().disposition,'operation_not_reservable');
 console.log('VERIFIED video lease, replay, continuity, stale callback, ambiguous disposition');
 const successor=randomUUID(),secondJob=randomUUID(),newFp=digest(successor);
 const profile="hammer-video-master-mp4-v1";
 const next={...payload,operation_id:successor,operation_fingerprint:newFp,audio_master_asset_id:master,
   output_profile_id:profile,render_plan_fingerprint:newFp};
 svc("insert into tongs.workpiece_jobs(id,workspace_id,workpiece_id,job_type,status,requested_by,payload_json) values("+
    [secondJob,workspace,episode,'hammer_final_video_render','queued',actor,JSON.stringify(next)].map(literal).join(',')+")");
 svc("update tongs.workpiece_jobs set status='running',runner_id='test',attempt_count=1,lease_expires_at=now()+interval '2 minutes' where id="+literal(secondJob));
 call("begin_hammer_video_render",[successor,newFp,workspace,episode,rev,1,composition,newFp,null,master,null,'hammer-kernel-v5',profile,null,actor]);
 const second=call('reserve_hammer_video_render_attempt',[successor,newFp,'test',300]).attempt.attempt_id;
 const original=JSON.parse(sql("select to_jsonb(a) from tongs.assets a where id="+literal(previous.output_asset_id)));
 const videoPath="hammer/renders/video/"+successor+".mp4",destination="workpieces/"+episode+"/"+videoPath;
 const masterArgs={p_operation_id:successor,p_operation_fingerprint:newFp,p_attempt_id:second,p_path:videoPath,
   p_mime_type:'video/mp4',p_byte_size:original.bytes,p_content_hash:original.content_hash,p_storage_bucket:'forge-workpieces',
   p_storage_key:destination,p_duration_ms:1000,p_width:160,p_height:96,p_fps:30,
   p_render_evidence:{recording_revision_id:rev,audio_master_asset_id:master},p_acknowledged_result_fingerprint:newFp};
 const finishVideo=(epoch=1)=>call('commit_hammer_fenced_master',[secondJob,'test',epoch,second,JSON.stringify(masterArgs)]);
 assert.throws(()=>finishVideo(2),e=>/no rows/.test(String(e.stderr)));
 assert.throws(()=>finishVideo(),e=>/Master not stored/.test(String(e.stderr)));
 const copy=`(async()=>{const {token,from,to}=JSON.parse(require('fs').readFileSync(0,'utf8'));
 const url='http://127.0.0.1:5000/object/forge-workpieces/';
 const headers={authorization:'Bearer '+token,apikey:token};
 const source=await fetch(url+from,{headers});
 if(!source.ok)throw Error('Source unavailable');
 const body=Buffer.from(await source.arrayBuffer());
 const post=await fetch(url+to,{method:'POST',headers:{...headers,'content-type':'video/mp4'},body});
 if(!post.ok)throw Error('Upload failed');
 process.stdout.write('ok')})()`;
 assert.equal(js(copy,{token,from:original.storage_key,to:destination}),'ok');
 const readback=JSON.parse(js(http,{token,route:'/object/forge-workpieces/'+destination,method:'GET'}));
 assert.equal(readback.hash,original.content_hash);
 assert.equal(readback.size,original.bytes);
 assert.equal(finishVideo().disposition,'committed');
 assert.throws(()=>finishVideo(),e=>/no rows/.test(String(e.stderr)));
 assert.equal(sql("select count(*) from tongs.assets where operation_id="+literal(successor)),'1');
 svc("update tongs.workpiece_jobs set status='completed',completed_at=now(),lease_expires_at=null,progress_percent=100 where id="+literal(secondJob)+" and status='running' and runner_id='test' and attempt_count=1");
 console.log('VERIFIED fenced publication and unique master');
 const blob=Buffer.alloc(partSize+107,37);
 const hash=digest(blob),operation=randomUUID(),fingerprint=digest(operation);
 const path='recordings/imports/'+operation+'/'+hash+'.wav',key='workpieces/'+episode+'/'+path;
 const args=[workspace,episode,operation,fingerprint,path,'generated.wav',hash,blob.length,'audio/wav','forge-workpieces',key,'fixture','{"transfer":"resumable-v1"}'];
 const start='select tongs.reserve_hammer_recording_import('+args.map(literal).join(',')+')';
 const held=JSON.parse(access(actor,start));
 assert.equal(held.outcome,'reserved');
 const id=held.import.id;
 assert.equal(JSON.parse(access(actor,start)).outcome,'resumable');
 const finish="select tongs.finalize_hammer_recording_import('"+id+"','"+hash+"',"+blob.length+",'audio/wav')";
 const denied=(fn,pattern)=>assert.throws(fn,e=>pattern.test(String(e.stderr)));
 denied(()=>access(actor,finish),/Missing transfer/);
 const ledger=async parts=>JSON.parse(svc('select tongs.hammer_import_part('+Object.values(parts).map(literal).join(',')+')'));
 const claim=[id,actor,fingerprint,randomUUID(),'claim',0,null];
 await assert.rejects(ledger({...claim,1:otherActor}),e=>/no rows|Denied/.test(String(e.stderr)));
 await assert.rejects(ledger({...claim,2:digest('different')}),e=>/no rows/.test(String(e.stderr)));
 const url=new URL('http://127.0.0.1:5000/upload/resumable');
 let interrupt=false;
 const send=async(target,init)=>{
   const {status,error,offset,length,location}=JSON.parse(js(http,{token,route:target.pathname,method:init.method,
     body:init.body?.toString('base64'),headers:init.headers}));
   if(status>=400 && ![404,410].includes(status))throw Error('Storage '+init.method+' '+status+' '+JSON.stringify(error));
   if(init.method==='PATCH'&&interrupt&&status===204)throw Error('Lost acknowledgment');
   const headers={};
   if(location)headers.location=location;
   if(offset)headers['upload-offset']=offset;
   if(length)headers['upload-length']=length;
   return new Response(null,{status,headers});
 };
 const verify=async()=>{
   const got=JSON.parse(js(http,{token,route:'/object/forge-workpieces/'+key,method:'GET'}));
   return got.status===200&&got.hash===hash&&got.size===blob.length;
 };
 const before=usage().used_bytes;
 const upload=position=>{
   const data=position<0?Buffer.alloc(0):blob.subarray(position,position+partSize);
   return uploadImportPart({url,send},{id,actor,workspace,episode,key,bytes:blob.length,hash,fingerprint,mime:'audio/wav'},
     {position,digest:digest(data),stream:new Blob([data]).stream()},ledger,verify,AbortSignal.timeout(60000));
 };
 assert.equal(await upload(-1),0);
 denied(()=>access(actor,finish),/Unverified transfer/);
 interrupt=true;
 await assert.rejects(upload(0),/Lost acknowledgment/);
 interrupt=false;
 assert.equal(await upload(-1),partSize);
 assert.equal(await upload(0),partSize);
 assert.equal(await upload(partSize),blob.length);
 assert.ok(await verify());
 assert.equal(JSON.parse(access(actor,finish)).outcome,'committed');
 assert.equal(JSON.parse(access(actor,finish)).outcome,'duplicate');
 assert.equal(usage().used_bytes-before,blob.length);
 console.log('VERIFIED TUS',blob.length,'bytes, interrupted, resumed, replayed, charged once');
 // Existing single-body intake must work with the transport switch disabled.
 const ordinary=randomUUID(),plain=blob.subarray(0,16000),sha=digest(plain),request=digest(ordinary);
 const rel='recordings/imports/'+ordinary+'/'+sha+'.wav',target='workpieces/'+episode+'/'+rel;
 const params=[workspace,episode,ordinary,request,rel,'regular.wav',sha,plain.length,'audio/wav','forge-workpieces',target,'fixture','{}'];
 const reserved=JSON.parse(access(actor,'select tongs.reserve_hammer_recording_import('+params.map(literal).join(',')+')'));
 assert.equal(reserved.outcome,'reserved');
 const proof=[reserved.import.id,actor,request,ordinary,'attest',plain.length,null];
 await assert.rejects(ledger(proof),e=>/no rows/.test(String(e.stderr)));
 const route='/object/forge-workpieces/'+target;
 const stored=JSON.parse(js(http,{route,method:'POST',token,headers:{'content-type':'audio/wav'},body:plain.toString('base64')}));
 assert.ok(stored.status===200||stored.status===201);
 const checked=JSON.parse(js(http,{route,method:'GET',token}));
 assert.equal(checked.hash,sha);
 assert.equal(checked.size,plain.length);
 const ordinaryFinish='select tongs.finalize_hammer_recording_import('+[reserved.import.id,sha,plain.length,'audio/wav'].map(literal).join(',')+')';
 denied(()=>access(actor,ordinaryFinish),/Missing transfer/);
 assert.equal((await ledger(proof)).offset,plain.length);
 assert.equal(JSON.parse(access(actor,ordinaryFinish)).outcome,'committed');
 assert.equal(JSON.parse(access(actor,ordinaryFinish)).outcome,'duplicate');
 console.log('VERIFIED legacy proof, single-body Storage and replay');
}
