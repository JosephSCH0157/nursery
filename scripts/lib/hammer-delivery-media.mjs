// No remote client. The generated Storage service shares only the disposable
// database's loopback. Adapt the application queries to psql without PostgREST.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID,createHash} from 'node:crypto';
const require=createRequire(new URL('../../apps/nursery/package.json',import.meta.url));
const {tsImport}=require('tsx/esm/api');
const {repairHammerInput}=await tsImport('../../apps/nursery/server/tongs/hammer-metadata-repair.ts',import.meta.url);
const transfer=`
(async()=>{
 const {key,token,body}=JSON.parse(require('fs').readFileSync(0,'utf8'));
 const url='http://127.0.0.1:5000/object/forge-workpieces/'+key;
 const headers={authorization:'Bearer '+token,apikey:token};
 if(body){
   const r=await fetch(url,{method:'POST',headers:{...headers,'content-type':'image/png'},body:Buffer.from(body,'base64')});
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
         assert.ok(['require_account_admission','repair_missing_asset_metadata','resolve_canonical_asset_authority'].includes(fn));
         const values=Object.entries(args).map(([k,v])=>name(k)+'=>'
           +(typeof v==='object'?literal(JSON.stringify(v))+'::jsonb':literal(v)));
         const data=svc('select tongs.'+fn+'('+values.join(',')+')');
         return {data:fn==='resolve_canonical_asset_authority'?JSON.parse(data):data};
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
}
