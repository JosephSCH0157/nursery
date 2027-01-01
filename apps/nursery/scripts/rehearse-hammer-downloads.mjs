// Run after the disposable, network-isolated Linux rehearsal. No Forge login.
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { readFileSync,statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url);
const esbuild=createRequire(require.resolve("vite"))("esbuild");
const root=fileURLToPath(new URL("../",import.meta.url));
const fixture=process.argv[2];
assert.match(fixture,/^hammer-rehearsal-[0-9]+$/);
const hash=file=>createHash("sha256").update(readFileSync(file)).digest("hex");
const build=await esbuild.build({bundle:true,write:false,jsx:"automatic",platform:"browser",define:{"process.env.NODE_ENV":'"production"'},
  stdin:{resolveDir:root,loader:"tsx",contents:`
import {createRoot} from "react-dom/client";
import {QuenchExports} from "./src/routes/QuenchExports";
import {validateDestinationPackageDraft} from "../quench/src/core/destination-package.contract";
const root=createRoot(document.body.appendChild(document.createElement("main")));
window.check=(platform,delivery)=>validateDestinationPackageDraft({
  platform,executable_destination_id:"disposable",mode:"publish",visibility:"private",
  title:{id:"title",text:"Disposable recording"},description:{id:"notes",text:"Synthetic"},
  assets:[{kind:"video",delivery,required:true,canonical_path:"exports/video.mp4",
    ref:{id:refs.video.canonical_asset_id,revision:1,content_hash:refs.video.canonical_content_hash}}]});
window.openExport=audioOnly=>root.render(<QuenchExports key={String(audioOnly)} workspace="ws" workpiece="ep"
  title="Disposable recording" description="Synthetic" tags={["test"]} audioEpisode={audioOnly}
  audio={audioOnly?refs.standalone:refs.program} video={audioOnly?null:refs.video} includeSources={false}/>);
window.tongs=async(url,options)=>{
  const k=Object.keys(refs).find(k=>url.includes(refs[k].canonical_asset_id)||url.includes("path="+k));
  const ref=refs[k];
  if(url.endsWith("resolve-authority"))return Response.json({data:{authority:{state:"ready",
    assetKind:k==="video"?"hammer_video_master":"hammer_audio_master",canonicalAssetId:ref.canonical_asset_id,
    workspaceId:"ws",scope:{kind:"workpiece",workpieceId:"ep"},contentHash:ref.canonical_content_hash,path:k,
    bytes:ref.size,storageBucket:"forge-workpieces",storageObjectKey:"workpieces/ep/"+k}}});
  if(url.includes("/media-url?"))return Response.json({data:{url:"https://fixture.invalid/"+k}});
  throw Error("Unexpected request")
};
`},plugins:[{name:"fixture",setup(b){
  b.onResolve({filter:/tongsFetch$/},()=>({path:"tongs",namespace:"mock"}));
  b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:"export const tongsFetch=(...a)=>window.tongs(...a)"}));
}}]});
const browser=await chromium.launch({headless:true});
try {
  for(const name of ["legacy-A","legacy-B","current"]){
    const dir=root+"node_modules/"+fixture+"/"+name;
    const files={program:dir+".wav",standalone:dir+"-standalone.wav",video:dir+".mp4"};
    const refs=Object.fromEntries(Object.entries(files).map(([k,f],i)=>[k,{kind:"final_master",size:statSync(f).size,
      canonical_asset_id:"11111111-1111-4111-8111-11111111111"+i,canonical_content_hash:hash(f)}]));
    const page=await browser.newPage({acceptDownloads:true,serviceWorkers:"block"});
    page.setDefaultTimeout(60000);
    let blocked=0;
    const buffers=new Map();
    await page.route("**/*",r=>{
      const url=r.request().url(), k=url.split("/").at(-1);
      if(url==="https://fixture.invalid/")return r.fulfill({contentType:"text/html",body:"<html><body></body></html>"});
      if(url==="https://fixture.invalid/"+k && Object.hasOwn(files,k)){
        const start=Number(r.request().headers()["x-fixture-offset"]);
        if (!buffers.has(k)) buffers.set(k,readFileSync(files[k]));
        return r.fulfill({body:buffers.get(k).subarray(start,start+2097152)});
      }
      blocked++;
      return r.abort();
    });
    await page.goto("https://fixture.invalid/");
    await page.evaluate(refs=>{
      window.refs=refs;
      // Deliver the mock Storage response in chunks below the CDP message ceiling.
      const transport=window.fetch;
      window.fetch=async(url,init)=>{
        const key=url.split("/").at(-1);
        if (!Object.hasOwn(refs,key) || init.credentials!=="omit" || init.redirect!=="error") throw Error("Unexpected download");
        let at=0;
        return new Response(new ReadableStream({async pull(controller){
          const bytes=await (await transport(url,{...init,headers:{"x-fixture-offset":String(at)}})).arrayBuffer();
          if (!bytes.byteLength) throw Error("Truncated file");
          controller.enqueue(new Uint8Array(bytes));
          at+=bytes.byteLength;
          if (at>=refs[key].size) controller.close();
        }}));
      };
    },refs);
    await page.addScriptTag({content:build.outputFiles[0].text});
    assert.deepEqual(await page.evaluate(()=>[...check("youtube","youtube_resumable_video"),...check("rumble","rumble_download")]),[]);
    const get=async(label,k,filename)=>{
      const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:label,exact:true}).click()]);
      assert.equal(download.suggestedFilename(),filename);
      if(k) assert.equal(hash(await download.path()),refs[k].canonical_content_hash);
      else assert.match(readFileSync(await download.path(),"utf8"),/Disposable recording/);
    };
    await page.evaluate(()=>openExport(false));
    await get("Download program WAV","program","ep-program.wav");
    await get("Download edited MP4","video","ep.mp4");
    await page.evaluate(()=>openExport(true));
    await get("Download edited WAV","standalone","ep.wav");
    await get("Download episode notes",null,"ep.txt");
    assert.equal(blocked,0);
    buffers.clear();
    await page.close();
    console.log("PASS",name,"YouTube and Rumble draft validation, program WAV, MP4, Transistor WAV and notes");
  }
}finally{await browser.close();}
