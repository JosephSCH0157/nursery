// Local only. npm install --prefix apps/nursery/node_modules/forge-r2-isolated
// --ignore-scripts --no-fund --no-audit --save-exact miniflare@4.20250525.1
import {createRequire} from 'node:module';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const local=createRequire(new URL('../apps/nursery/node_modules/forge-r2-isolated/package.json',import.meta.url));
const {Miniflare}=local('miniflare');
const {tsImport}=createRequire(new URL('../apps/nursery/package.json',import.meta.url))('tsx/esm/api');
const {mediaTransfer,mediaPartBytes}=await tsImport('../packages/tongs/src/server/media-transfer.ts',import.meta.url);
export async function isolatedR2(run){
 const secret=randomBytes(48).toString('hex'),scope='isolated',endpoint='https://media.invalid/transfer';
 const mf=new Miniflare({host:'127.0.0.1',modules:true,compatibilityDate:'2025-05-01',
   script:readFileSync('packages/tongs/src/server/media-r2.mjs','utf8'),r2Buckets:['MEDIA'],
   bindings:{TONGS_KEY:secret,MEDIA_SCOPE:scope},outboundService:()=>new Response(null,{status:403})});
 const counts={requests:0,sent:0,received:0};
 try{
  const transport=async(url,init)=>{
   assert.equal(url,endpoint);
   counts.requests++;counts.sent+=init.body?.byteLength??0;
   const res=await mf.dispatchFetch(url,{method:init.method,headers:{...init.headers,...(init.body?{'content-length':String(init.body.length)}:{})},body:init.body});
   if(res.status===206){
    const [,first,last]=res.headers.get('content-range').match(/^bytes (\d+)-(\d+)\//);
    counts.received+=Number(last)-Number(first)+1;
   }
   return res;
  };
  return await run({mediaTransfer,config:{secret,scope,endpoint,transport},counts});
 }finally{await mf.dispose();}
}
async function test({config,counts}){
 const input=Buffer.alloc(mediaPartBytes+509,91);
 const digest=createHash('sha256').update(input).digest('hex');
 const operation=randomUUID(),actor=randomUUID(),id=randomUUID(),episode=randomUUID();
 const media={bytes:input.length,scope:config.scope,episode,key:'workpieces/'+episode+'/media/wave/'+operation,
   workspace:randomUUID(),sha256:digest,revision:digest,purpose:'wave'};
 let g={phase:'reserved',id,operation,scope:media.scope,logical_key:media.key,workpiece_id:episode,
  byte_count:media.bytes,sha256:digest,revision:digest,part_receipts:{}};
 let commits=0;
 const transition=async({p_action:action,p_data:d})=>{
  if(action==='open'){g.upload_id=d.upload;g.phase='uploading';}
  if(action==='part')g.part_receipts[d.part]=d.receipt;
  if(action==='seal')g.phase='sealing';
  if(action==='verify'){g.phase='verified';g.object_version=d.version;commits++;}
  return structuredClone(g);
 };
 let lose='part',saved=null;
 const transport=async(url,init)=>{
  const grant=JSON.parse(Buffer.from(init.headers.authorization.split(' ')[1].split('.')[0],'base64url'));
  const res=await config.transport(url,init);
  if(grant.action==='read')saved=init;
  if(grant.action===lose&&res.ok){lose='';await res.body?.cancel();throw Error('Lost '+grant.action);}
  return res;
 };
 const create=()=>mediaTransfer({...config,transition,transport},actor,operation,media);
 const signal=AbortSignal.timeout(120000),source=async(o,n)=>input.subarray(o,o+n);
 assert.equal((await config.transport(config.endpoint,{method:'POST',headers:{authorization:'Bearer invalid'}})).status,401);
 await assert.rejects(create().publish(source,signal),/Lost part/);
 lose='complete';
 await assert.rejects(create().publish(source,signal),/Lost complete/);
 assert.equal(g.phase,'sealing');
 assert.equal(await create().publish(source,signal),id);
 assert.equal(await create().publish(source,signal),id);
 assert.equal(commits,1);
 const slice=await create().read(mediaPartBytes-100,150,signal);
 assert.deepEqual(Buffer.from(await new Response(slice).arrayBuffer()),input.subarray(mediaPartBytes-100,mediaPartBytes+50));
 const bad={...saved,headers:{authorization:saved.headers.authorization+'x'}};
 assert.equal((await config.transport(config.endpoint,bad)).status,401);
 g.object_version='wrong';
 await assert.rejects(create().read(0,5,signal),/409/);
 await assert.rejects(create().read(0,input.length,signal));
 console.log('R2 binding lost part, lost completion, readback, range, substitution',counts);
}
if(process.argv[1]?.endsWith('test-forge-r2.mjs'))await isolatedR2(test);
