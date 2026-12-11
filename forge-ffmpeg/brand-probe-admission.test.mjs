import assert from 'node:assert/strict';
import http from 'node:http';
process.env.FORGE_FFMPEG_DISABLE_LISTEN='1';
process.env.FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_CURRENT='brand-inspection-synthetic-service-token-00001';
const {server}=await import('./server.mjs');
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try {
 const status=await new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port:server.address().port,path:'/probe/media',method:'POST',headers:{authorization:`Bearer ${process.env.FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_CURRENT}`,'x-forge-brand-inspection':'1','content-length':32*1024*1024+1}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
  req.setTimeout(2000,()=>req.destroy(Error('Oversize brand input was not rejected before body read')));req.on('error',reject);req.end();
 });
 assert.equal(status,413);
 console.log('Brand probe rejects declared oversize before buffering/native execution; global worker admission unchanged.');
} finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
