// Only generated, digest-pinned media from generate-hammer-camera. No URLs, secrets or user paths.
import {isolatedR2} from './test-forge-r2.mjs';
import {strict as assert} from 'node:assert';
import {randomUUID,createHash} from 'node:crypto';
import {open,statfs} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
const dir=process.argv[2];
assert.match(dir,/^hammer-rehearsal-[0-9]+$/);
const file='apps/nursery/node_modules/'+dir+'/60.mp4';
const room=await statfs(process.env.TEMP??'.');
assert.ok(room.bavail*room.bsize>12e9);
const digest=createHash('sha256');
for await(const chunk of createReadStream(file))digest.update(chunk);
const sha256=digest.digest('hex');
assert.equal(sha256,'4748c9c3da6806f920b88c5fdf2287a4eecbea195f6bdfdd315936d5a75e6e5b');
const input=await open(file,'r');
try{
 await isolatedR2(async({mediaTransfer,config,counts})=>{
 const start=Date.now(),bytes=3758280875;
 const operation=randomUUID(),actor=randomUUID(),episode=randomUUID();
 const media={bytes,sha256,scope:config.scope,episode,key:'workpieces/'+episode+'/media/asset/'+operation,
   workspace:randomUUID(),revision:sha256,purpose:'asset'};
 const g={phase:'reserved',id:randomUUID(),operation,scope:media.scope,logical_key:media.key,workpiece_id:episode,
  byte_count:bytes,sha256,revision:sha256,part_receipts:{}};
 // The DB authority has its own isolated two-mode test. Measure only the transport here.
 let acknowledged=0;
 const transition=async({p_action:a,p_data:d})=>{
  if(a==='open'){g.upload_id=d.upload;g.phase='uploading';}
  if(a==='part'){g.part_receipts[d.part]=d.receipt;acknowledged++;}
  if(a==='seal')g.phase='sealing';
  if(a==='verify'){g.object_version=d.version;g.phase='verified';}
  return g;
 };
 let fetched=0;
 const source=async(offset,length)=>{
  if(acknowledged===16&&fetched===offset) {fetched++;throw Error('offline');}
  const buffer=Buffer.alloc(length);
  assert.equal((await input.read(buffer,0,length,offset)).bytesRead,length);
  fetched+=length;
  return buffer;
 };
 const upload=()=>mediaTransfer({...config,transition,remoteDigest:process.argv[3]==='edge'},actor,operation,media).publish(source,AbortSignal.timeout(1800000));
 await assert.rejects(upload(),/offline/);
 assert.equal(await upload(),g.id);
 assert.equal(fetched,bytes+1);
 assert.equal(g.phase,'verified');
 console.log(JSON.stringify({sha256,acknowledged,bytes,elapsed:Date.now()-start,counts,peakNodeKiB:process.resourceUsage().maxRSS}));
 });
}finally{await input.close();}
