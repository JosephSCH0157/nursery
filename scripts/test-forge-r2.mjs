// Local only. npm install --prefix apps/nursery/node_modules/forge-r2-isolated
// --ignore-scripts --no-fund --no-audit --save-exact miniflare@4.20250525.1
import {createRequire} from 'node:module';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const local=createRequire(new URL('../apps/nursery/node_modules/forge-r2-isolated/package.json',import.meta.url));
const {Miniflare}=local('miniflare');
const {tsImport}=createRequire(new URL('../apps/nursery/package.json',import.meta.url))('tsx/esm/api');
const {coordinateCloud,cloudMediaUrl}=await tsImport('../packages/tongs/src/server/media-cloud.ts',import.meta.url);
const {mediaTransfer,mediaPartBytes}=await tsImport('../packages/tongs/src/server/media-transfer.ts',import.meta.url);
export async function isolatedR2(run){
 const secret=randomBytes(48).toString('hex'),scope='isolated',endpoint='https://media.invalid/transfer';
 const mf=new Miniflare({host:'127.0.0.1',modules:true,compatibilityDate:'2025-05-01',
   script:readFileSync('packages/tongs/src/server/media-r2.mjs','utf8'),r2Buckets:['MEDIA'],
   bindings:{FORGE_ORIGIN:'https://forge.invalid',TONGS_KEY:secret,MEDIA_SCOPE:scope},outboundService:()=>new Response(null,{status:403})});
 const counts={requests:0,sent:0,received:0};
 try{
  const transport=async(url,init)=>{
   assert.equal(url,endpoint);
   counts.requests++;counts.sent+=init.body?.byteLength??0;
   // SQL calls between parts may outlive an idle workerd loopback socket.
   // A fresh local connection avoids replaying a failed provider command.
   const res=await mf.dispatchFetch(url,{method:init.method,headers:{...init.headers,connection:"close",...(init.body?{'content-length':String(init.body.length)}:{})},body:init.body});
   if(res.status===206){
    const [,first,last]=res.headers.get('content-range').match(/^bytes (\d+)-(\d+)\//);
    counts.received+=Number(last)-Number(first)+1;
   }
   return res;
  };
  return await run({browser:(u,o)=>mf.dispatchFetch(u,o),mediaTransfer,config:{secret,scope,endpoint,transport},counts});
 }finally{await mf.dispose();}
}
async function test({config,counts,browser}){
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
 const headers={origin:'https://forge.invalid'};
 Object.assign(process.env,{FORGE_MEDIA_ENDPOINT:config.endpoint,FORGE_MEDIA_KEY:config.secret,FORGE_MEDIA_SCOPE:config.scope});
 const url=async()=> (await cloudMediaUrl({rpc:async()=>({data:g})},actor,media.workspace,episode,media.key,'video/mp4')).url;
 const playback=await url();
 const renewed=await cloudMediaUrl({rpc:async()=>({data:g})},actor,media.workspace,episode,media.key,'video/mp4');
 assert.ok(Date.parse(renewed.expires_at)-Date.now()>60000);
 assert.notEqual(renewed.url,playback);
 assert.equal((await browser(playback,{headers:{origin:'https://bad.invalid'}})).status,403);
 assert.equal((await browser(playback+'xyz',{headers})).status,401);
 assert.equal((await browser(playback,{headers:{...headers,range:'bytes=0-1,2-4'}})).status,416);
 const seek=await browser(playback,{headers:{...headers,range:'bytes=-10'}});
 assert.equal(seek.status,206);
 assert.equal(seek.headers.get('access-control-allow-origin'),headers.origin);
 assert.deepEqual(Buffer.from(await seek.arrayBuffer()),input.subarray(-10));
 assert.equal((await browser(await url(),{method:'HEAD',headers})).status,200);
 g.object_version='wrong';
 await assert.rejects(create().read(0,5,signal),/409/);
 await assert.rejects(create().read(0,input.length,signal));
 const fresh=randomUUID();
 const sample=Buffer.from('generated sample'),hash=createHash('sha256').update(sample).digest('hex');
 g={...g,operation:fresh,id:randomUUID(),phase:'reserved',byte_count:sample.length,sha256:hash,part_receipts:{},object_version:undefined};
 const step=control=>coordinateCloud({...config,transition,remoteDigest:true},actor,fresh,{...media,sha256:hash,bytes:sample.length},control,signal);
 assert.equal((await step({action:'begin'})).offset,0);
 const {ticket}=await step({action:'claim',offset:0,hash});
 const send=b=>browser(config.endpoint,{method:'POST',headers:{...headers,authorization:'Bearer '+ticket,'content-length':String(b.length)},body:b});
 assert.equal((await send(Buffer.alloc(sample.length))).status,422);
 const {proof}=await (await send(sample)).json();
 await assert.rejects(step({action:'ack',proof:proof+'x',offset:0}));
 await step({action:'ack',proof,offset:0});
 assert.equal(await step({action:'finish'}),null);
 assert.equal(g.phase,'verified');
 console.log('R2 binding lost part, lost completion, readback, range, substitution',counts);
}
if(process.argv[1]?.endsWith('test-forge-r2.mjs'))await isolatedR2(test);
