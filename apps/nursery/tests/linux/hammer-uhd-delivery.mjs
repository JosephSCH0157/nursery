import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync,writeFileSync,statfsSync } from "node:fs";
import { execFileSync } from "node:child_process";


const rate=Number(process.argv[2]);
assert.ok(rate===30 || rate===60);
const file="/fixture/u"+rate+".mp4";
const digest=()=>createHash("sha256").update(readFileSync(file)).digest("hex");
const expected=JSON.parse(readFileSync(file+".json")).sha256;
assert.equal(digest(),expected);
const source=readFileSync(file);
const token=randomBytes(32).toString("hex");
process.env.FORGE_FFMPEG_DISABLE_LISTEN="1";
process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT=token;
const {server}=await import("/app/server.mjs");
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const endpoint="http://127.0.0.1:"+server.address().port;
const post=(route,body,authorized=true)=>fetch(endpoint+route,{method:"POST",headers:{
  ...(authorized?{authorization:"Bearer "+token}:{}),
  "content-type":route==="/probe/media"?"video/mp4":"application/vnd.forge.background-v1"
},body});
const peak=()=>Number(readFileSync("/sys/fs/cgroup/memory.peak","utf8"));
const free=()=>{const {bavail,bsize}=statfsSync("/tmp");return bavail*bsize;};
const ff=(...args)=>execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-threads","2",...args],{maxBuffer:240*64*36*3});
function verify(path,width,height){
  const streams=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",path])).streams;
  const video=streams.find(s=>s.codec_type==="video"),audio=streams.find(s=>s.codec_type==="audio");
  assert.deepEqual([video.width,video.height,video.avg_frame_rate,+video.nb_frames],[width,height,"30/1",240]);
  for(const s of [video,audio]) assert.ok(Math.abs(Number(s.duration)-8)<1/30);
  ff("-i",path,"-map","0:v","-map","0:a","-f","null","-");
  const frames=ff("-i",path,"-vf","scale=64:36","-pix_fmt","rgb24","-f","rawvideo","-");
  assert.equal(frames.length,240*64*36*3);
  assert.notDeepEqual(frames.subarray(0,6912),frames.subarray(-6912));
  assert.equal(digest(),expected);
  console.log(JSON.stringify({rate,width,height,output:readFileSync(path).length,peak:peak()}));
}
try {
  assert.equal((await post("/probe/media",source,false)).status,401);
  const p=await post("/probe/media",source);
  assert.equal(p.status,200);
  const {inspection:s}=await p.json();
  assert.deepEqual([s.width,s.height,s.has_audio,s.video_duration_ms],[3840,2160,true,rate===30?8067:8033]);
  // The looped camera container retains two trailing B frames. Verify those
  // independently above. Explicitly select exactly the first eight seconds here.
  const timeline={audioMix:"program",images:[],clips:[{start:0,end:240,offset:0,asset:-1}],layers:[]};
  ff("-i",file,"-vn","-ar","48000","-ac","2","-t","8","/tmp/program.wav");
  const wav=readFileSync("/tmp/program.wav");
  const plan={effect_kind:"none"};
  const height=Number(process.argv[3]);
  assert.ok([720,1080].includes(height));
  for(const deliveryHeight of [2160,height]) {
    const header=Buffer.from(JSON.stringify({plan,timeline,lengths:[source.length,wav.length,0],deliveryHeight}));
    const length=Buffer.alloc(4);length.writeUInt32BE(header.length);
    const body=Buffer.concat([length,header,source,wav]);
    const result=await post("/render/background-effect",body);
    if(deliveryHeight===2160){assert.equal(result.status,400);continue;}
    if (!result.ok) console.log((await result.text()).slice(0,300));
    assert.equal(result.status,200);
    const evidence=JSON.parse(Buffer.from(result.headers.get("x-forge-render-evidence"),"base64url"));
    assert.equal(evidence.kernel,5);
    assert.equal(evidence.output_profile_id,"hammer-video-"+deliveryHeight+"p30-v1");
    const path="/tmp/http-"+deliveryHeight+".mp4";
    writeFileSync(path,Buffer.from(await result.arrayBuffer()));
    verify(path,deliveryHeight===720?1280:1920,deliveryHeight);
  }
} finally {server.closeAllConnections();server.close();assert.equal(digest(),expected);}
