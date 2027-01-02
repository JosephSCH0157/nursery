import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {storageReleasePauseResponse} from '../../../supabase/functions/_shared/storage-release-pause.ts';
import {readTongsUserAccessToken} from '../../../packages/tongs/src/user-authorization.ts';

test('actual Netlify Tongs boundary blocks old clients and direct function URLs before service work',async()=>{
  const source=readFileSync(new URL('../netlify/functions/_tongs-handler.ts',import.meta.url),'utf8');
  const executable=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
    .replace(/^import[\s\S]*?from ["'][^"']+["'];\s*/gm,'').replace(/^export /gm,'');
  const env={FORGE_STORAGE_RELEASE_MODE:'paused'};
  let serviceCalls=0,admissionCalls=0;
  const context:any={Request,Response,Headers,URL,process:{env},storageReleasePauseResponse,readTongsUserAccessToken,
    resolveTongsRuntimeConfig:()=>({missing:[],options:{apiToken:'synthetic'}}),
    resolveNurseryTongsProviderBoundary:()=>({options:{}}),
    createTongsCommitApiHandler:()=>async()=>{serviceCalls++;return new Response(null,{status:204});},
    runWithOwnerRuntimeEnvironment:(_context:unknown,fn:()=>unknown)=>fn(),
    withAdmissionEnforcement:(_req:Request,_kind:string,fn:()=>unknown)=>{admissionCalls++;return fn();},
  };
  runInNewContext(executable,context);
  const handler=context.createNetlifyTongsFunction();
  for(const mode of ['paused','invalid','']){
    env.FORGE_STORAGE_RELEASE_MODE=mode;
    for(const path of ['/tongs/workpieces/fixture/commit-file','/.netlify/functions/tongs/workpieces/fixture/commit-file']){
      for(const method of ['GET','POST','PATCH','DELETE']){
        const response=await handler(new Request(`https://fixture.invalid${path}?FORGE_STORAGE_RELEASE_MODE=open`,{method,headers:{'x-forge-release-mode':'open'}}));
        assert.equal(response.status,503);assert.equal(response.headers.get('retry-after'),'60');
      }
    }
  }
  assert.equal(serviceCalls,0);assert.equal(admissionCalls,0);
  env.FORGE_STORAGE_RELEASE_MODE='open';
  assert.equal((await handler(new Request('https://fixture.invalid/tongs/workpieces/fixture/commit-file',{method:'POST'}))).status,204);
  assert.equal(serviceCalls,1);assert.equal(admissionCalls,1,'resume retains ordinary admission');
});

test("release pause fences browser, direct, scheduled and background admissions before dispatch", async () => {
  const original = process.env;
  const transport = globalThis.fetch;
  let calls = 0;
  process.env = {
    ...original, FORGE_STORAGE_RELEASE_MODE: "paused",
    TONGS_SUPABASE_URL: "https://db.invalid", TONGS_SERVICE_ROLE_KEY: "s".repeat(48),
    TONGS_API_TOKEN: "t".repeat(48), FORGE_FFMPEG_BASE_URL: "https://worker.invalid",
    FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT: "w".repeat(48),
    FORGE_YOUTUBE_PUBLICATION_WORKER_TRIGGER_SECRET: "y".repeat(48),
  };
  globalThis.fetch = async input => {
    calls++;
    assert.equal(String(input), "https://worker.invalid/render/studio-rack");
    return Response.json({ engine: "hammer-studio-rack" });
  };
  try {
    const context = { deploy: { context: "production", published: true } };
    for (const name of [
      "hammer-studio-rack", "hammer-paid", "henry", "hearth-chat", "hearth-topic-discovery",
      "anvil-whisper", "publishing-youtube-callback", "publishing-youtube-connect",
      "youtube-publication-background", "youtube-publication-recovery", "openai-text-test-certification",
    ]) {
      const handler = (await import(`../netlify/functions/${name}.ts`)).default;
      for (const mode of ["paused", "invalid", ""]) {
        process.env.FORGE_STORAGE_RELEASE_MODE = mode;
        for (const method of ["GET", "POST", "POST"]) {
          const path = method === "GET" && name === "hammer-studio-rack"
            ? "/api/hammer/render/studio-rack" : "/.netlify/functions/" + name;
          const request = new Request("https://fixture.invalid" + path + "?FORGE_STORAGE_RELEASE_MODE=open", {
            method, headers: { authorization: "Bearer " + "y".repeat(48), "x-forge-release-mode": "open" },
          });
          const res = await handler(request, context);
          assert.equal(res.status, 503, name);
          assert.equal(res.headers.get("retry-after"), "60", name);
          assert.equal(res.headers.get("cache-control"), "no-store", name);
          assert.equal(request.bodyUsed, false);
          assert.equal(calls, 0, name);
        }
      }
    }
    const background = (await import("../netlify/functions/hammer-transcription-background.ts")).default;
    process.env.FORGE_STORAGE_RELEASE_MODE = "paused";
    const job = new Request("https://fixture.invalid/background", { method: "POST", body: "{}" });
    await assert.rejects(background(job, {} as never), /paused before execution/);
    assert.equal(job.bodyUsed, false);
    assert.equal(calls, 0);
    process.env.FORGE_STORAGE_RELEASE_MODE = "open";
    const rack = (await import("../netlify/functions/hammer-studio-rack.ts")).default;
    assert.equal((await rack(new Request("https://fixture.invalid/api/hammer/render/studio-rack"))).status, 200);
    assert.equal(calls, 1);
  } finally {
    process.env = original;
    globalThis.fetch = transport;
  }
});
