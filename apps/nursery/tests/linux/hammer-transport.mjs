// Synthetic input and loopback only. Exercise admission without a long render.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { request } from "node:http";
import { once } from "node:events";
const MiB=1024*1024;
const token=randomBytes(32).toString("hex");
process.env.FORGE_FFMPEG_DISABLE_LISTEN="1";
process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT=token;
const {server}=await import("/app/server.mjs");
server.listen(0,"127.0.0.1");
await once(server,"listening");
const base="http://127.0.0.1:"+server.address().port;
const authorization="Bearer "+token;
try {
  // Audio buffers the actual input. A header alone is insufficient.
  const audio=await fetch(base+"/render/studio-rack",{method:"POST",headers:{authorization,
    "content-type":"application/octet-stream"},body:Buffer.alloc(64*MiB+1)});
  assert.equal(audio.status,413);
  await audio.arrayBuffer();
  // The binary video route should refuse the declared length before reading data.
  const req=request(base+"/render/background-effect",{method:"POST",headers:{
    authorization,"content-type":"application/vnd.forge.background-v1","content-length":192*MiB+1,
    connection:"close"}});
  req.setTimeout(10000,()=>req.destroy(new Error("Admission timed out")));
  req.flushHeaders();
  const [res]=await once(req,"response");
  assert.equal(res.statusCode,413);
  res.resume();
  await once(res,"end");
  req.destroy();
  const health=await fetch(base+"/render/studio-rack",{headers:{authorization}});
  assert.equal(health.status,200);
  await health.arrayBuffer();
  console.log("PASS 64 MiB audio and 192 MiB video refusals, service still healthy");
} finally {
  server.closeAllConnections();
  server.close();
}
