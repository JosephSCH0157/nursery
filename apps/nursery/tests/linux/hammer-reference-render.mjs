// Authenticate the real HTTP compositor. Storage replies are disposable streams.
import assert from "node:assert/strict";
import {createReadStream,statSync,writeFileSync,readFileSync,readdirSync} from "node:fs";
import {Readable} from "node:stream";
import {createHash,randomUUID,randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
import {hashFile} from "/app/hammer-file.mjs";
const origin="https://storage.invalid",secret=randomBytes(32).toString("hex"),other=randomBytes(32).toString("hex");
const episode=randomUUID(),prefix=origin+"/storage/v1/object/sign/forge-workpieces/workpieces/"+episode+"/";
const ff=(...args)=>execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-threads","2",...args]);
const fixtures=new Map();
const source="/tmp/camera.mp4",sound="/tmp/program.wav";
ff("-stream_loop","6","-i","/fixture/sync60.mp4","-c","copy",source);
ff("-ss","10","-i",source,"-vn","-ac","2","-ar","48000","-t","4",sound);
async function ref(file,path){
 const url=prefix+path+"?token=disposable";
 fixtures.set(url,file);
 return {url,path,bytes:statSync(file).size,sha256:await hashFile(file)};
}
const original=await ref(source,"recordings/imports/camera.mp4");
assert.ok(original.bytes>192*1024**2);
const audio=await ref(sound,"hammer/renders/audio/sound.wav");
Object.assign(process.env,{FORGE_FFMPEG_DISABLE_LISTEN:"1",FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT:other,
 FORGE_FFMPEG_WORKER_SERVICE_TOKEN_CURRENT:secret,FORGE_HAMMER_STORAGE_ORIGIN:origin,FORGE_HAMMER_FILE_ONLY:"1",
 FORGE_HAMMER_SCRATCH_BYTES:String(2*1024**3)});
const http=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 const file=fixtures.get(String(url));
 assert.ok(file);assert.equal(options.credentials,"omit");assert.equal(options.redirect,"error");
 return new Response(Readable.toWeb(createReadStream(file)),{headers:{"content-length":String(statSync(file).size)}});
};
const {server}=await import("/app/server.mjs");
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const endpoint="http://127.0.0.1:"+server.address().port+"/render/background-effect";
const payload={episode,deliveryHeight:1080,plan:{effect_kind:"none"},references:[original,audio,null],
 timeline:{audioMix:"program",images:[],clips:[{start:0,end:120,offset:300,asset:-1}],layers:[]}};
const post=(body,key=secret)=>http(endpoint,{method:"POST",headers:{authorization:"Bearer "+key,
 "content-type":"application/vnd.forge.hammer-references-v1"},body:JSON.stringify(body)});
try{
 assert.equal((await post(payload,other)).status,403);
 assert.equal((await post({...payload,episode:randomUUID()})).status,400);
 const response=await post(payload);
 assert.equal(response.status,200);
 const evidence=JSON.parse(Buffer.from(response.headers.get("x-forge-render-evidence"),"base64url"));
 assert.deepEqual([evidence.frame_count,evidence.width,evidence.height,evidence.fps,evidence.kernel],[120,1920,1080,30,5]);
 const bytes=Buffer.from(await response.arrayBuffer());
 assert.equal(createHash("sha256").update(bytes).digest("hex"),evidence.output_sha256);
 writeFileSync("/tmp/out.mp4",bytes);
 ff("-i","/tmp/out.mp4","-map","0:v","-map","0:a","-f","null","-");
 assert.equal(await hashFile(source),original.sha256);
 console.log("Verified original delivery",original.bytes,JSON.stringify(payload).length,bytes.length,
    evidence.output_sha256,readFileSync("/sys/fs/cgroup/memory.peak","utf8"));
}finally{server.closeAllConnections();server.close();}
