import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import {
  createYoutubePublicationWorkerTrigger, createYoutubePublicationRecoveryTrigger,
  PUBLICATION_TRIGGER_SECRET_ENV, PUBLICATION_MAX_JOBS_PER_RUN, PUBLICATION_WORKER_RUN_MS,
  type PublicationWorkerLease,
} from '../server/publishing/youtube-publication-trigger';
import background, { config as backgroundConfig } from '../netlify/functions/youtube-publication-background';
import recovery, { config as recoveryConfig } from '../netlify/functions/youtube-publication-recovery';

const secret = 's'.repeat(64);
const env: Record<string, string> = {
  [PUBLICATION_TRIGGER_SECRET_ENV]: secret,
  TONGS_SUPABASE_URL: 'https://db.invalid', TONGS_SERVICE_ROLE_KEY: 'inert-service-key',
  FORGE_GOOGLE_OAUTH_CLIENT_ID: 'inert-client', FORGE_GOOGLE_OAUTH_CLIENT_SECRET: 'inert-client-secret',
};
const request = (authorization?: string, method='POST', body?: string) => new Request('https://forge.invalid/.netlify/functions/youtube-publication-background', {
  method, headers: authorization ? { authorization } : {}, ...(body ? { body } : {}),
});
const scheduledContext = { site: { url: 'https://forge.invalid' }, deploy: { context: 'production', published: true } };

function fixture(options: { admission?: boolean; leaseError?: boolean; workerError?: boolean; releaseError?: boolean; empty?: boolean; missing?: string; now?: () => number }={}) {
  const calls: string[]=[]; let owner: string|null=null;
  const handler=createYoutubePublicationWorkerTrigger({
    readEnv: name=>{ calls.push(`env:${name}`); return name===options.missing ? undefined : env[name]; },
    now: options.now,
    createLease: ()=>{calls.push('lease-client');return{
      async acquire(id){calls.push('acquire');if(options.leaseError)throw Error('inert');owner=id;return options.admission!==false;},
      async release(id){assert.equal(id,owner);calls.push('release');if(options.releaseError)throw Error('inert');},
    };},
    createWorker: opts=>{calls.push('worker');assert.equal(opts.googleClientSecret,'inert-client-secret');return{
      async runOne(id){assert.equal(id,`netlify:${owner}`);calls.push('claim');if(options.workerError)throw Error('inert');return{worked:!options.empty};},
    };},
  });
  return {handler,calls};
}

for (const authorized of [false, true]) {
  test(`original worker permits ${authorized ? 'internal' : 'anonymous'} invocation with inert queue`, async () => {
    const source = execFileSync('git', ['show', 'f511d62f:apps/nursery/netlify/functions/youtube-publication-background.ts'], { encoding: 'utf8', windowsHide: true });
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
      .replace(/^import[\s\S]*?from ["'][^"']+["'];\s*/gm, '')
      .replace('export default async function', 'globalThis.handler = async function')
      .replace('export const config', 'const config');
    let constructed = 0; let claims = 0;
    const sandbox: Record<string, any> = {
      Netlify: { env: { get: () => 'inert-config' } },
      YoutubePublicationWorker: class { constructor() { constructed++; } async runOne() { claims++; return { worked: claims === 1 }; } },
    };
    runInNewContext(code, sandbox);
    await sandbox.handler(new Request('https://forge.invalid/.netlify/functions/youtube-publication-background', {
      method: 'POST', headers: authorized ? { authorization: `Bearer ${'s'.repeat(64)}` } : {},
    }));
    assert.equal(constructed, 1); assert.equal(claims, 2);
  });
}

for(const authorization of [undefined,'Bearer ordinary-user-jwt','Bearer '+ 'x'.repeat(64),'Basic '+secret,`Bearer ${secret}, Bearer ${secret}`]) {
  test(`denied trigger ${authorization?.slice(0,20)??'anonymous'} performs no privileged work`,async()=>{
    const f=fixture();const response=await f.handler(request(authorization));assert.ok([401,403].includes(response.status));
    assert.equal(f.calls.includes('lease-client'),false);assert.equal(f.calls.includes('worker'),false);assert.equal(f.calls.includes('claim'),false);
    assert.equal(f.calls.some(c=>c==='env:TONGS_SERVICE_ROLE_KEY'||c==='env:FORGE_GOOGLE_OAUTH_CLIENT_SECRET'),false);
  });
}

test('method, missing configuration, lease failure and busy admission fail closed',async()=>{
  for(const method of ['GET','PUT','DELETE','OPTIONS']) {const f=fixture();assert.equal((await f.handler(request(`Bearer ${secret}`,method))).status,405);assert.deepEqual(f.calls,[]);}
  for(const missing of [PUBLICATION_TRIGGER_SECRET_ENV,'TONGS_SERVICE_ROLE_KEY']) {
    const f=fixture({missing});assert.equal((await f.handler(request(`Bearer ${secret}`))).status,503);assert.equal(f.calls.includes('worker'),false);
  }
  for(const options of [{leaseError:true},{admission:false}]) {const f=fixture(options);assert.equal((await f.handler(request(`Bearer ${secret}`))).status,options.leaseError?503:202);assert.equal(f.calls.includes('worker'),false);assert.equal(f.calls.includes('claim'),false);}
});

test('authorized drain is globally admitted, bounded by job count, and releases its exact lease',async()=>{
  const f=fixture();const response=await f.handler(request(`Bearer ${secret}`,'POST','{"job_id":"ignored-attacker-selection"}'));
  assert.equal(response.status,200);assert.equal(f.calls.filter(c=>c==='claim').length,PUBLICATION_MAX_JOBS_PER_RUN);
  assert.ok(f.calls.indexOf('acquire')<f.calls.indexOf('worker'));assert.equal(f.calls.at(-1),'release');
});

test('empty queue and worker failure both release the lease',async()=>{
  for(const options of [{empty:true},{workerError:true}]) {const f=fixture(options);assert.equal((await f.handler(request(`Bearer ${secret}`))).status,options.workerError?503:200);assert.equal(f.calls.filter(c=>c==='claim').length,1);assert.equal(f.calls.at(-1),'release');}
});

test('missing provider configuration releases admission without constructing a worker',async()=>{
  const f=fixture({missing:'FORGE_GOOGLE_OAUTH_CLIENT_SECRET'});assert.equal((await f.handler(request(`Bearer ${secret}`))).status,503);assert.equal(f.calls.includes('worker'),false);assert.equal(f.calls.at(-1),'release');
});

test('run deadline prevents another claim and provider dispatch after expiry',async()=>{
  let clock=0,claims=0,network=0;let transport!:typeof fetch;let released=false;
  const handler=createYoutubePublicationWorkerTrigger({readEnv:name=>env[name],now:()=>clock,
    createLease:()=>({acquire:async()=>true,release:async()=>{released=true;}}),
    fetchImpl:async()=>{network++;return new Response();},
    createWorker:options=>{transport=options.fetchImpl!;return{runOne:async()=>{claims++;clock=PUBLICATION_WORKER_RUN_MS;await assert.rejects(transport('https://provider.invalid'));return{worked:true};}};},
  });
  assert.equal((await handler(request(`Bearer ${secret}`))).status,200);assert.equal(claims,1);assert.equal(network,0);assert.ok(released);
});

test('parallel authorized HTTP invocations cannot both construct workers',async()=>{
  let held=false,started=0;let finish!:()=>void;let entered!:()=>void;
  const enteredPromise=new Promise<void>(r=>{entered=r;});const work=new Promise<void>(r=>{finish=r;});
  const lease:PublicationWorkerLease={acquire:async()=>{if(held)return false;held=true;return true;},release:async()=>{held=false;}};
  const createHandler=()=>createYoutubePublicationWorkerTrigger({readEnv:name=>env[name],createLease:()=>lease,
    createWorker:()=>{started++;return{runOne:async()=>{entered();await work;return{worked:false};}};},
  });
  const first=createHandler()(request(`Bearer ${secret}`));await enteredPromise;
  assert.equal((await createHandler()(request(`Bearer ${secret}`))).status,202);assert.equal(started,1);
  finish();assert.equal((await first).status,200);assert.equal(held,false);
});

test('actual background entrypoint denies anonymous requests without database or provider fetch',async t=>{
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('must not fetch');});
  assert.equal((await background(request())).status,401);assert.equal(calls,0);assert.equal(backgroundConfig.background,true);
});

for(const admission of [true,false,'invalid','error'] as const) {
  test(`actual entrypoint and Supabase RPC transport honor ${admission} admission`,async t=>{
    const original=new Map(Object.keys(env).map(name=>[name,process.env[name]]));
    for(const [name,value] of Object.entries(env))process.env[name]=value;
    const calls:string[]=[];let owner:string|null=null;
    t.mock.method(globalThis,'fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
      const url=new URL(String(input));assert.equal(url.origin,'https://db.invalid');
      assert.equal(new Headers(init?.headers).get('authorization'),'Bearer inert-service-key');
      const fn=url.pathname.split('/').at(-1)!;calls.push(fn);const body=JSON.parse(String(init?.body));
      if(fn==='acquire_youtube_publication_worker_lease') {
        assert.ok(init?.signal);owner=body.p_worker_id;
        if(admission==='error')return Response.json({message:'inert SQL failure'},{status:500});
        return Response.json(admission==='invalid'?{acquired:'true'}:{acquired:admission});
      }
      if(fn==='claim_youtube_publication_job'){assert.equal(body.p_worker_id,`netlify:${owner}`);return Response.json({disposition:'empty'});}
      if(fn==='release_youtube_publication_worker_lease'){assert.equal(body.p_worker_id,owner);return Response.json(null);}
      throw Error(`Unexpected request: ${url.pathname}`);
    });
    try {
      const result=await background(request(`Bearer ${secret}`));
      assert.equal(result.status,admission===true?200:admission===false?202:503);
      assert.deepEqual(calls,admission===true?['acquire_youtube_publication_worker_lease','claim_youtube_publication_job','release_youtube_publication_worker_lease']:['acquire_youtube_publication_worker_lease']);
    } finally {for(const [name,value] of original){if(value===undefined)delete process.env[name];else process.env[name]=value;}}
  });
}

test('scheduled recovery only wakes the protected background endpoint using trusted runtime origin',async()=>{
  const calls:RequestInit[]=[];
  const handler=createYoutubePublicationRecoveryTrigger({readEnv:name=>env[name],fetchImpl:async(input,init)=>{
    assert.equal(String(input),'https://forge.invalid/.netlify/functions/youtube-publication-background');calls.push(init!);
    assert.equal(new Headers(init?.headers).get('authorization'),`Bearer ${secret}`);assert.equal(init?.redirect,'error');assert.equal(init?.method,'POST');assert.ok(init?.signal);return new Response(null,{status:202});
  }});
  assert.equal((await handler(scheduledContext)).status,202);assert.equal(calls.length,1);
  for(const deploy of [{context:'deploy-preview',published:false},{context:'production',published:false}])assert.equal((await handler({...scheduledContext,deploy})).status,403);
  assert.equal(calls.length,1);
  assert.deepEqual(recoveryConfig,{schedule:'*/5 * * * *'});assert.equal(typeof recovery,'function');
});

test('scheduler rejects missing secret, invalid origin, redirect/fetch failure and non-202 acknowledgement',async()=>{
  let calls=0;const fetchImpl:typeof fetch=async()=>{calls++;return new Response(null,{status:200});};
  const noSecret=createYoutubePublicationRecoveryTrigger({readEnv:()=>undefined,fetchImpl});assert.equal((await noSecret(scheduledContext)).status,503);assert.equal(calls,0);
  const handler=createYoutubePublicationRecoveryTrigger({readEnv:name=>env[name],fetchImpl});
  for(const url of ['http://forge.invalid','https://user:secret@forge.invalid','https://forge.invalid/path','https://forge.invalid?next=evil'])assert.equal((await handler({...scheduledContext,site:{url}})).status,503);
  assert.equal(calls,0);assert.equal((await handler(scheduledContext)).status,503);assert.equal(calls,1);
  const failed=createYoutubePublicationRecoveryTrigger({readEnv:name=>env[name],fetchImpl:async()=>{throw Error('inert redirect or transport failure');}});assert.equal((await failed(scheduledContext)).status,503);
});

test('browser queue and retry paths retain authenticated enqueue without worker wake-up or trigger secret',()=>{
  const source=readFileSync(new URL('../src/routes/Quench.tsx',import.meta.url),'utf8');
  assert.match(source,/enqueue-youtube-publication/);assert.match(source,/retry-youtube-publication-stage/);
  assert.doesNotMatch(source,/youtube-publication-background|FORGE_YOUTUBE_PUBLICATION_WORKER_TRIGGER_SECRET/);
});
