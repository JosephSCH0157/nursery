// Generate only synthetic camera samples. Run locally before the isolated worker.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const dir = process.argv[2];
assert.match(dir, /^hammer-rehearsal-[0-9]+$/);
const base = fileURLToPath(new URL("../node_modules/"+dir+"/",import.meta.url));
const check = process.argv[3]==="check";
const hash = bytes=>createHash("sha256").update(bytes).digest("hex");
if (!check) mkdirSync(base);
for (const rate of [30,60]) {
  const file = base+rate+".mp4";
  if (!check) {
    execFileSync("ffmpeg",["-nostdin","-v","error","-n","-f","lavfi","-i","testsrc2=s=3840x2160:r="+rate+":d=2",
      "-f","lavfi","-i","sine=frequency=700:sample_rate=48000:duration=2","-c:v","libx264","-preset","veryfast","-threads","3",
      "-pix_fmt","yuv420p","-b:v","24M","-maxrate","28M","-bufsize","12M","-c:a","aac","-movflags","+faststart",file]);
    writeFileSync(file+".sha256",hash(readFileSync(file)),{flag:"wx"});
  }
  const data=readFileSync(file);
  assert.equal(hash(data),readFileSync(file+".sha256","utf8"));
  const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-of","json","-show_streams",file],{encoding:"utf8"})).streams[0];
  assert.deepEqual([probe.width,probe.height,probe.avg_frame_rate,+probe.nb_frames],[3840,2160,rate+"/1",2*rate]);
  console.log("Source",rate,data.length,"bytes",data.length*4,"bits/s");
}
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
const esbuild=createRequire(require.resolve("vite"))("esbuild");
const bundle=await esbuild.build({bundle:true,write:false,platform:"browser",format:"iife",globalName:"Intake",
  define:{"import.meta":"{}","process.env.NODE_ENV":'"production"'},
  entryPoints:[fileURLToPath(new URL("../../hammer/src/lib/hammerIntakeRecordingApi.ts",import.meta.url))]});
const browser=await chromium.launch({headless:true,channel:"chrome"});
try {
  const page=await browser.newPage({serviceWorkers:"block"});
  await page.route("**/*",r=>r.request().url()==="https://fixture.invalid/"?r.fulfill({body:"<html></html>",contentType:"text/html"}):r.abort());
  await page.goto("https://fixture.invalid/");
  await page.setContent('<video muted playsinline style="width:960px;height:540px"></video>');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  for (const rate of [30,60]) {
    const result=await page.evaluate(async ({b64,expected})=>{
      const v=document.querySelector("video");
      const file=new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],"sample.mp4",{type:"video/mp4"});
      const intake=await Intake.importRecordingFile({file,workspaceId:crypto.randomUUID(),workpieceId:crypto.randomUUID(),
        fetcher:async (path,{json,timeoutMs})=>{
          if(!path.endsWith("/hammer/recording-import") || json.media_hash!==expected || json.media_bytes!==file.size
            || json.media_content_type!==file.type || json.bytes_base64!==b64 || timeoutMs!==120000)throw Error("Import mismatch");
          return Response.json({data:{import:{id:"synthetic"}}});
        }});
      if(intake.importId!=="synthetic")throw Error("Import failed");
      const url=URL.createObjectURL(file);
      try {
        v.src=url;
        const ended=new Promise((resolve,reject)=>{
          v.onended=resolve;
          v.onerror=()=>reject(Error("Playback rejected"));
          setTimeout(()=>reject(Error("Playback timed out")),15000);
        });
        await v.play();
        await ended;
        const q=v.getVideoPlaybackQuality();
        const sought=new Promise((resolve,reject)=>{
          v.onseeked=resolve;
          setTimeout(()=>reject(Error("Seek timed out")),5000);
        });
        v.currentTime=1;
        await sought;
        const canvas=document.createElement("canvas");
        const ctx=canvas.getContext("2d");
        ctx.drawImage(v,0,0,300,150);
        const pixels=ctx.getImageData(0,0,300,150).data;
        return {decoded:[v.videoWidth,v.videoHeight],preview:[v.clientWidth,v.clientHeight],time:v.currentTime,
          total:q.totalVideoFrames,dropped:q.droppedVideoFrames,signal:pixels.some((v,i)=>i%4!==3&&v>150)};
      } finally { v.removeAttribute("src");v.load();URL.revokeObjectURL(url); }
    },{b64:readFileSync(base+rate+".mp4").toString("base64"),expected:readFileSync(base+rate+".mp4.sha256","utf8")});
    assert.deepEqual(result.decoded,[3840,2160]);
    assert.deepEqual(result.preview,[960,540]);
    assert.ok(result.signal && result.total>0 && result.time===1);
    console.log("Playback",rate,result);
  }
} finally { await browser.close(); }
