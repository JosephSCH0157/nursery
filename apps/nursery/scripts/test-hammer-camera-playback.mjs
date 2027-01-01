// Offline browser decode/seek test, using only the generated rehearsal media.
// Mount a new empty /playback in the transfer test with its playback option.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const dir=process.argv[2];
assert.match(dir,/^hammer-rehearsal-[0-9]+$/);
const cwd=fileURLToPath(new URL("../node_modules/"+dir+"/",import.meta.url));
async function sha(path){
  const hash=createHash("sha256");
  for await(const data of createReadStream(path))hash.update(data);
  return hash.digest("hex");
}
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const page=await browser.newPage({offline:true});
  await page.setContent('<input type="file"><video muted playsinline></video>');
  for(const rate of [30,60]){
    const path=cwd+"sync"+rate+".mp4";
    const {sha256}=JSON.parse(await readFile(path+".json","utf8"));
    assert.equal(await sha(path),sha256);
    const samples=[];
    for(const file of [path,cwd+"playback/preview"+rate+".mp4"]){
      await page.locator("input").setInputFiles(file);
      const result=await page.evaluate(async()=>{
        const video=document.querySelector("video");
        const wait=type=>new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error("Browser timeout "+type)),15000);
          video.addEventListener(type,()=>{clearTimeout(timeout);resolve();},{once:true});
          video.onerror=()=>reject(Error("Browser decode failure"));
        });
        const url=URL.createObjectURL(document.querySelector("input").files[0]);
        try{
          const loaded=wait("loadeddata");
          video.src=url;
          await loaded;
          await video.play();
          await wait("timeupdate");
          video.pause();
          const canvas=document.createElement("canvas");
          canvas.width=64;canvas.height=36;
          const ctx=canvas.getContext("2d",{willReadFrequently:true});
          const frames=[];
          for(const at of [0.1,3.9,4.1,7.8]){
            const seek=wait("seeked");
            video.currentTime=at;
            await seek;
            if(Math.abs(video.currentTime-at)>1/30 || video.readyState<2)throw Error("Seek missed");
            ctx.drawImage(video,0,0,64,36);
            frames.push([...ctx.getImageData(0,0,64,36).data]);
          }
          return {width:video.videoWidth,height:video.videoHeight,duration:video.duration,frames};
        }finally{video.removeAttribute("src");video.load();URL.revokeObjectURL(url);}
      });
      assert.ok(Math.abs(result.duration-8)<1/30);
      assert.deepEqual([result.width,result.height],file===path?[3840,2160]:[640,360]);
      assert.notDeepEqual(result.frames[0],result.frames.at(-1));
      samples.push(result.frames);
    }
    const errors=samples[0].map((frame,i)=>frame.reduce((sum,v,k)=>sum+Math.abs(v-samples[1][i][k]),0)/(64*36*3));
    assert.ok(errors.every(e=>e<20),JSON.stringify(errors));
    assert.equal(await sha(path),sha256);
    console.log({browser:browser.version(),rate,errors});
  }
}finally{await browser.close();}
