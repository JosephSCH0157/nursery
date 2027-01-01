// Synthetic two-shot input and a local React mount. No Tongs access.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url);
const esbuild=createRequire(require.resolve("vite"))("esbuild");
const root=fileURLToPath(new URL("../",import.meta.url));
const fullHD=process.env.HAMMER_FULL_HD==="1";
const resolution=fullHD?"1920x1080":"160x96";
const media=execFileSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","color=red:s="+resolution+":r=30:d=2",
  "-f","lavfi","-i","color=lime:s="+resolution+":r=30:d=2","-f","lavfi","-i","sine=frequency=440:sample_rate=48000:duration=4",
  "-filter_complex","[0:v][1:v]concat=n=2:v=1:a=0[v]","-map","[v]","-map","2:a","-c:v","libvpx","-deadline","realtime","-threads","2","-c:a","libopus","-f","webm","pipe:1"]);
const build=await esbuild.build({bundle:true,write:false,jsx:"automatic",platform:"browser",define:{"process.env.NODE_ENV":'"production"'},
 stdin:{resolveDir:root,loader:"tsx",contents:`
import {createRoot} from "react-dom/client";
import {useRef,useState,useEffect} from "react";
import {useHammerProgramEnvelope} from "../hammer/src/editor/useHammerProgramEnvelope";
import {applyHammerStudioRackNativePreview,resumeHammerStudioRackNativePreview} from "../hammer/src/editor/hammerStudioRackNativePreview";
import {createDefaultHammerStudioRackState} from "../hammer/src/editor/hammerStudioRack";
import {renderColorSteps,buildHammerVisualPreviewFilter} from "../hammer/src/editor/hammerColorGrade";
window.colorReference=()=>["neutral","warm_studio","clean_daylight","cool_evening","high_contrast","soft_documentary"].map(lookPreset=>{
  const args={lookPreset,whiteBalance:23,colorAmount:41,exposureAdjustment:16};
  const ctx=document.createElement("canvas").getContext("2d");
  ctx.filter=buildHammerVisualPreviewFilter(args);
  ctx.fillStyle="rgb(76,110,158)";
  ctx.fillRect(0,0,50,50);
  return {lookPreset,steps:renderColorSteps(args),rgb:[...ctx.getImageData(4,4,1,1).data].slice(0,3)};
});
import {blendedPreviewFrame} from "../hammer/src/features/visual-effects/render/backgroundBlurPreviewLayer";
window.alerts=[];window.skips=[];
const root=createRoot(document.body.appendChild(document.createElement("main")));
function Test() {
  const media=useRef(null);
  const [at,seek]=useState(0);
  useEffect(()=>{window.main=media.current;applyHammerStudioRackNativePreview(main,createDefaultHammerStudioRackState())},[]);
  window.seek=t=>{media.current.currentTime=t;seek(t)};
  useHammerProgramEnvelope({audio:media,video:media,enabled:true,time:at,offset:0,duration:4,graph:null,
    joins:[{startSec:1.4,endSec:2}],cuts:[{startSec:2,endSec:2.6}],segments:[],toSource:t=>t,toTransport:t=>t,
    warn:msg=>alerts.push(msg),progress:t=>{skips.push(t);media.current.currentTime=2.6+t-2;}});
  return <><video playsInline ref={media} src={url}/><button onClick={()=>{
    resumeHammerStudioRackNativePreview(media.current);
    media.current.play();
  }}>Play</button></>;
}
window.pixel=()=>{
  const c=document.createElement("canvas"),ctx=c.getContext("2d");
  ctx.drawImage(blendedPreviewFrame(main),0,0);
  return Array.from(ctx.getImageData(32,32,1,1).data);
};
root.render(<Test/>);`},logLevel:"error"});
const browser=await chromium.launch({headless:true});
try {
  const page=await browser.newPage({serviceWorkers:"block"});
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>console.error(e.message));
  await page.route("**/*",r=>r.abort());
  await page.setContent("<html><body></body></html>");
  await page.evaluate(s=>{window.url=URL.createObjectURL(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:"video/webm"}));},media.toString("base64"));
  await page.addScriptTag({content:build.outputFiles[0].text});
  const grades=await page.evaluate(()=>colorReference());
  const reference=JSON.parse(readFileSync(new URL("../../../forge-ffmpeg/color.test.json",import.meta.url),"utf8"));
  assert.equal(grades.length,reference.length);
  grades.forEach(({lookPreset,steps,rgb},i)=>{
    assert.equal(reference[i].lookPreset,lookPreset);
    assert.deepEqual(reference[i].steps,steps);
    assert.ok(rgb.every((channel,j)=>Math.abs(channel-reference[i].rgb[j])<=1));
  });
  console.log("PASS six browser look presets with white balance, color and exposure");
  await page.waitForFunction(()=>window.main?.readyState>=2);
  await page.evaluate(()=>seek(1.7));
  await page.waitForFunction(()=>main.nextElementSibling?.dataset.hammerIncoming && !main.seeking && !main.nextElementSibling.seeking && main.nextElementSibling.readyState>=2);
  const color=await page.evaluate(()=>pixel());
  assert.ok(Math.abs(color[0]-color[1])<32 && color[0]>90 && color[2]<20,color.toString());
  if(fullHD) {
    assert.deepEqual(await page.evaluate(()=>[main.videoWidth,main.videoHeight]),[1920,1080]);
    // Use the browser's actual decoded primaries. HD and SD video can use
    // different YUV matrices even for the same synthetic FFmpeg color.
    const [red,green]=await page.evaluate(()=>[main,main.nextElementSibling].map(video=>{
      const ctx=document.createElement("canvas").getContext("2d");
      ctx.drawImage(video,0,0);
      return Array.from(ctx.getImageData(32,32,1,1).data).slice(0,3);
    }));
    assert.ok(red[0]>210 && red[1]<32 && green[1]>210 && green[0]<32);
    for(let frame=0;frame<18;++frame){
      const time=1.4+frame/30;
      await page.evaluate(t=>seek(t),time);
      await page.waitForFunction(t=>{
        const other=main.nextElementSibling;
        return Math.abs(main.currentTime-t)<.001 && !main.seeking && other?.readyState>=2 &&
          !other.seeking && Math.abs(other.currentTime-t-.6)<.002;
      },time);
      const [r,g,b]=await page.evaluate(()=>pixel());
      const expected=red.map((v,i)=>v+(green[i]-v)*frame/17);
      assert.ok([r,g,b].every((value,c)=>Math.abs(value-expected[c])<4),
        "Unexpected HD preview frame "+frame+" at "+[r,g,b]);
    }
    console.log("PASS Full HD preview, all 18 dissolve frames");
  }
  await page.evaluate(()=>seek(1.2));
  await page.getByRole("button",{name:"Play"}).click();
  await page.waitForFunction(()=>main.currentTime>2.75);
  const result=await page.evaluate(()=>{main.pause();return {skips,alerts,color:pixel(),count:document.querySelectorAll("video").length}});
  assert.equal(result.skips.length,1,JSON.stringify(result));
  assert.ok(result.skips[0]>=2 && result.skips[0]<2.2);
  assert.equal(result.count,1);
  assert.ok(result.color[1]>210 && result.color[0]<20);
  assert.deepEqual(result.alerts,[]);
  console.log("PASS crossfade preview, composite input and skip",color,result);
}finally{await browser.close();}
