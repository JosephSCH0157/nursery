import assert from "node:assert/strict";
import test from "node:test";
import {createBrandMediaInspector} from "../../../supabase/functions/inspect-brand-media/handler";

test("paused inspection allows preflight but no Storage or worker traffic", async () => {
  for (const mode of ["paused", "invalid", ""]) {
    const inspect = createBrandMediaInspector({
      readEnv: name => name === "FORGE_STORAGE_RELEASE_MODE" ? mode : undefined,
      createClient: () => assert.fail("unexpected client"),
      fetchImpl: async () => assert.fail("unexpected worker"),
    });
    const request = (method: string) => new Request("https://edge.invalid", { method });
    assert.equal((await inspect(request("OPTIONS"))).status, 200);
    const response = await inspect(request("POST"));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "60");
  }
});
const revision={id:"revision",workspace_id:"workspace",operation_id:"operation",role:"video_intro",state:"pending",storage_bucket:"bucket",storage_key:"key/video.mp4",inspection_object_id:"object",inspection_object_version:"version",inspection_verified_at:null};
function fixture(options:{auth?:boolean;scope?:boolean;admission?:boolean;revoked?:boolean;changed?:boolean;ready?:boolean;legacy?:boolean;probeBad?:boolean;finalDenied?:boolean;configured?:boolean;busy?:boolean;expected?:number;actual?:number;stall?:boolean;probeThrow?:boolean;timeout?:number;probeHuge?:boolean}={}) {
 const events:string[]=[];let beginCount=0;let finalArgs:Record<string,unknown>|null=null;let probeBody:Uint8Array|null=null;
 const handler=createBrandMediaInspector({timeoutMs:options.timeout,readEnv:name=>({SUPABASE_URL:"https://db.invalid",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:options.configured===false?"":"service",FORGE_FFMPEG_BASE_URL:"https://probe.invalid",FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_CURRENT:"x".repeat(64)})[name],
  createClient(_url,key,config){events.push(`client:${key}`);
   if(key==="anon") assert.equal(config.global?.headers.Authorization,"Bearer caller");
   else assert.equal(config.global?.headers,undefined);
   return {auth:{async getUser(token){events.push("auth");assert.equal(token,"caller");return {data:{user:options.auth===false?null:{id:"verified-actor"}},error:null};}},
    schema(schema){assert.equal(schema,"tongs");return {async rpc(name,args){events.push(name);
     if(name==="get_brand_asset_revision_for_inspection"){assert.equal(key,"anon");return {data:revision,error:options.scope===false?{}:null};}
     assert.equal(key,"service");assert.equal(args.p_actor_id,"verified-actor");assert.equal(args.p_revision_id,"revision");
     if(name==="claim_brand_video_inspection"||name==="recheck_brand_video_inspection"){beginCount++;const current={...revision,...(options.ready?{state:"ready",inspection_verified_at:options.legacy?null:"date"}:{}),...(options.changed&&beginCount>1?{inspection_object_version:"changed"}:{})};return {data:name==="claim_brand_video_inspection"?{acquired:!options.busy,already_finalized:options.ready&&!options.legacy,expected_bytes:options.expected??4,revision:current}:current,error:options.admission===false||(options.revoked&&beginCount>1)?{}:null};}
     if(name==="release_brand_video_inspection")return {data:null,error:null};
     assert.equal(name,"complete_brand_video_inspection");finalArgs=args;return {data:{...revision,state:"ready"},error:options.finalDenied?{}:null};
    }};},storage:{from(bucket){assert.equal(bucket,"bucket");assert.equal(key,"anon");return {async createSignedUrl(path){assert.equal(path,"key/video.mp4");events.push("sign");return {data:{signedUrl:"https://db.invalid/storage/v1/object/sign/key"},error:null};}};}}};
  },async fetchImpl(input,init){
   if(String(input).includes("/storage/v1/")){events.push("download");if(options.stall)return new Response(new ReadableStream({start(controller){init?.signal?.addEventListener("abort",()=>controller.error(Error("aborted")),{once:true});}}));return new Response(new Uint8Array(options.actual??4).map((_,i)=>i+1));}
   assert.equal(String(input),"https://probe.invalid/probe/media");events.push("probe");if(options.probeThrow)throw Error("remote outcome unknown");if(options.probeHuge)return new Response("x".repeat(65537));probeBody=new Uint8Array(init?.body as ArrayBuffer);
   return Response.json({ok:true,inspection:{width:options.probeBad?"1920":1920,height:1080,duration_ms:5000,has_audio:true}});
  }});
 const request=(authorization="Bearer caller")=>handler(new Request("https://edge.invalid",{method:"POST",headers:{authorization,"content-type":"application/json"},body:JSON.stringify({revision_id:"revision",p_actor_id:"forged",p_content_hash:"forged",p_width:1})}));
 return {request,events,get finalArgs(){return finalArgs;},get probeBody(){return probeBody;}};
}
test("server attestation binds verified actor, pinned object and exact probed bytes",async()=>{
 const f=fixture();assert.equal((await f.request()).status,200);
 assert.deepEqual(f.events,["client:anon","auth","get_brand_asset_revision_for_inspection","client:service","claim_brand_video_inspection","sign","download","recheck_brand_video_inspection","probe","complete_brand_video_inspection","release_brand_video_inspection"]);
 assert.deepEqual(f.probeBody,new Uint8Array([1,2,3,4]));
 assert.equal(f.finalArgs?.p_object_id,"object");assert.equal(f.finalArgs?.p_object_version,"version");assert.equal(f.finalArgs?.p_bytes,4);assert.equal(f.finalArgs?.p_width,1920);
 const expected=await crypto.subtle.digest("SHA-256",new Uint8Array([1,2,3,4]));
 assert.equal(f.finalArgs?.p_content_hash,[...new Uint8Array(expected)].map(x=>x.toString(16).padStart(2,"0")).join(""));
});
for(const [name,options,status] of [["invalid actor",{auth:false},401],["foreign workspace",{scope:false},404],["stale revision",{admission:false},409],["revoked actor",{revoked:true},409],["changed object",{changed:true},409],["missing service authority",{configured:false},503]] as const){
 test(`${name} causes no probe or finalization`,async()=>{const f=fixture(options);assert.equal((await f.request()).status,status);assert.ok(!f.events.includes("probe"));assert.equal(f.finalArgs,null);if(options.auth===false||options.scope===false)assert.ok(!f.events.includes("client:service"));});
}
test("malformed probe metadata cannot become an attestation",async()=>{const f=fixture({probeBad:true});assert.equal((await f.request()).status,502);assert.equal(f.finalArgs,null);});
test("final authority rejection is retained after probe",async()=>{const f=fixture({finalDenied:true});assert.equal((await f.request()).status,409);});
test("verified ready replay performs no download or probe",async()=>{const f=fixture({ready:true});assert.equal((await f.request()).status,200);assert.ok(!f.events.includes("download"));assert.ok(!f.events.includes("probe"));});
test("invalid bearer never constructs a client",async()=>{const f=fixture();assert.equal((await f.request("Bearer caller, forged")).status,401);assert.deepEqual(f.events,[]);});

test("unattested legacy ready state is reinspected before becoming trusted",async()=>{const f=fixture({ready:true,legacy:true});assert.equal((await f.request()).status,200);assert.ok(f.events.includes("probe"));assert.ok(f.finalArgs);});

for(const [label,options,status] of [["busy",{busy:true},429],["oversize canonical object",{expected:33554433},409],["oversize stream",{actual:5},503],["short stream",{actual:3},503],["stalled stream",{stall:true,timeout:30},503]] as const){
 test(`${label} prevents probe and finalization`,async()=>{const keepAlive=setInterval(()=>{},100);try{const f=fixture(options);assert.equal((await f.request()).status,status);assert.ok(!f.events.includes("probe"));assert.equal(f.finalArgs,null);if(options.busy||options.expected)assert.ok(!f.events.includes("download"));if(!options.busy)assert.ok(f.events.includes("release_brand_video_inspection"));}finally{clearInterval(keepAlive);}});
}
for(const options of [{probeThrow:true},{probeHuge:true},{probeBad:true}])test("uncertain native outcome retains its fixed claim",async()=>{const f=fixture(options);assert.ok((await f.request()).status>=500);assert.ok(f.events.includes("probe"));assert.ok(!f.events.includes("release_brand_video_inspection"));assert.equal(f.finalArgs,null);});
