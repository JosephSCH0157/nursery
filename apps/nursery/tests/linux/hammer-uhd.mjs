// Offline Linux fixture only. Source mount must be read-only. Do not expose
// resolution parameters through the application or worker HTTP interface.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync,writeFileSync,statfsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { runMediaCommand } from "/app/media-command.mjs";

const rate=Number(process.argv[2]);
assert.ok(rate===30 || rate===60);
const file="/fixture/"+rate+".mp4";
const digest=()=>createHash("sha256").update(readFileSync(file)).digest("hex");
const expected=readFileSync(file+".sha256","utf8");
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
const ff=(...args)=>execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-threads","2",...args]);
function verify(path,width,height){
  const streams=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",path])).streams;
  const video=streams.find(s=>s.codec_type==="video"),audio=streams.find(s=>s.codec_type==="audio");
  assert.deepEqual([video.width,video.height,video.avg_frame_rate,+video.nb_frames],[width,height,"30/1",60]);
  for(const s of [video,audio]) assert.ok(Math.abs(Number(s.duration)-2)<1/30);
  ff("-i",path,"-map","0:v","-map","0:a","-f","null","-");
  const frames=ff("-i",path,"-vf","scale=64:36","-pix_fmt","rgb24","-f","rawvideo","-");
  assert.equal(frames.length,60*64*36*3);
  assert.notDeepEqual(frames.subarray(0,6912),frames.subarray(-6912));
  assert.equal(digest(),expected);
  console.log(JSON.stringify({rate,width,height,output:readFileSync(path).length,peak:peak()}));
}
try {
  assert.equal((await post("/probe/media",source,false)).status,401);
  const p=await post("/probe/media",source);
  assert.equal(p.status,200);
  const {inspection:s}=await p.json();
  assert.deepEqual([s.width,s.height,s.has_audio,s.video_duration_ms],[3840,2160,true,2000]);
  const timeline={audioMix:"program",images:[],clips:[{start:0,end:60,offset:0,asset:-1}],layers:[]};
  ff("-i",file,"-vn","-ar","48000","-ac","2","-t","2","/tmp/program.wav");
  const wav=readFileSync("/tmp/program.wav");
  const plan={effect_kind:"none"};
  writeFileSync("/tmp/plan.json",JSON.stringify({...plan,timeline:{...timeline,assets:[]}}));
  const start=Date.now();
  await runMediaCommand("python",["background-effects-render.py","--input",file,"--audio","/tmp/program.wav",
    "--output","/tmp/derived.mp4","--plan","/tmp/plan.json","--container","mov","--width","1920","--height","1080"],120000);
  console.log("HD kernel elapsed ms",Date.now()-start,"peak",peak());
  verify("/tmp/derived.mp4",1920,1080);
  if (process.argv[3]==="derived-only") {
    console.log("Verified kernel conversion only");
  } else {
  const header=Buffer.from(JSON.stringify({plan,timeline,lengths:[source.length,wav.length,0]}));
  const length=Buffer.alloc(4);length.writeUInt32BE(header.length);
  const body=Buffer.concat([length,header,source,wav]);
  const before=free();
  let low=before;
  const sampling=setInterval(()=>{low=Math.min(free(),low);},100);
  const result=await post("/render/background-effect",body);
  clearInterval(sampling);
  console.log("native response",result.status,"peak",peak(),readFileSync("/sys/fs/cgroup/memory.events","utf8"));
  if (!result.ok) console.log("isolated diagnostic",(await result.text()).slice(0,300));
  assert.equal(result.status,200);
  const evidence=JSON.parse(Buffer.from(result.headers.get("x-forge-render-evidence"),"base64url"));
  assert.equal(evidence.kernel,5);
  writeFileSync("/tmp/http.mp4",Buffer.from(await result.arrayBuffer()));
  console.log("HTTP packet",body.length,"observed filesystem delta",before-low);
  verify("/tmp/http.mp4",3840,2160);
  }
} finally {server.closeAllConnections();server.close();assert.equal(digest(),expected);}
