// Synthetic browser media, no hardware permissions, no external requests.
// The lease and recognition bridge are real. Authentication, session RPCs
// and the exhaustion response use deterministic local adapters.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../apps/nursery/package.json',import.meta.url));
const {chromium}=require('playwright'),ts=require('typescript');
function compile(name){
 return ts.transpileModule(readFileSync('apps/anvil/src/speech/engines/'+name+'.ts','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-background-networking']});
try{
 const pages=await Promise.all([1,2].map(async member=>{
  const page=await browser.newPage();
  await page.route('**/*',route=>route.abort());
  page.on('pageerror',err=>console.error(err.message));
  await page.evaluate(async({member,lease,bridge})=>{
    const ctx=new AudioContext(),osc=ctx.createOscillator(),dest=ctx.createMediaStreamDestination();
    osc.frequency.value=240+member*100;
    osc.connect(dest);osc.start();await ctx.resume();
    const recorder=new MediaRecorder(dest.stream);let count=0;
    recorder.ondataavailable=e=>{if(e.data.size)count++;};
    recorder.start(100);
    window.__tpMic={requestMic:async()=>dest.stream};
    const deps={supabase:{schema:()=>({rpc:async(name,args)=>({data:name==='read_my_anvil_usage'?
      {remaining_ms:1000}:{state:args.p_action==='leave'?'left':'active',ticket:'fixture-'+member}})})},
      getPrimaryScroller:()=>null,getScriptRoot:()=>null,resolveForgeUserAccessToken:async()=>'synthetic-'+member,
      shouldLogLevel:()=>false,getActiveAsrProfile:()=>null,isSessionRecording:()=>true,
      resolveActiveWorkpieceId:()=>'episode',resolveActiveWorkspaceId:()=>'studio',resolveActiveRecordingCostAttribution:()=>({})};
    const load=code=>{const exports={};new Function('require','exports',code)(()=>deps,exports);Object.assign(deps,exports);};
    load(lease);load(bridge);
    let calls=0;
    window.fetch=async(_,init)=>{
      if(init.body.get('anvil_session_ticket')!=='fixture-'+member)throw Error('missing lease');
      calls++;
      return Response.json({ok:false,code:'recognition_limit_reached',error:'Recognition exhausted'},{status:503});
    };
    const engine=deps.createWhisperBridgeRecognizer({endpointingMs:100});
    window.inspectCapture=()=>({count,calls,state:recorder.state,track:dest.stream.getAudioTracks()[0].readyState,
      warning:document.getElementById('forge-recognition-status')?.textContent});
    await engine.start();
  },{member,lease:compile('recognition-lease'),bridge:compile('whisper-bridge')});
  return page;
 }));
 await Promise.all(pages.map(async page=>{
   await page.waitForFunction(()=>window.inspectCapture().warning,{},{timeout:12000});
   const before=await page.evaluate(()=>window.inspectCapture());
   await page.waitForTimeout(1200);
   const after=await page.evaluate(()=>window.inspectCapture());
   assert.equal(after.calls,1);assert.equal(after.state,'recording');assert.equal(after.track,'live');
   assert.ok(after.count>before.count);assert.match(after.warning,/Timed or Manual/);
   console.log('continuous recording after exhaustion',before.count,after.count);
 }));
}finally{await browser.close();}
