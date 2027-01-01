// Disposable B1 only. Provider acknowledgments in this file exercise SQL transitions.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
const digest=b=>createHash('sha256').update(b).digest('hex');
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
export async function verifyProvider({sql,actor,otherActor,workspace,episode,access,usage}){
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
 const held=call('reserve');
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
 assert.equal(usage().reserved_bytes,bytes);
 call('open',{upload:'isolated'});
 const receipt={hash:sha256,etag:'local',bytes};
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
 assert.equal(usage().used_bytes,before+bytes);
 assert.equal(usage().reserved_bytes,0);
 console.log('VERIFIED private generation, capacity, replay, cancellation, stored proof and legacy registration');
}
