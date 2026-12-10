import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
import ts from 'typescript';
import { canonicalBillingDestinations } from '../../../supabase/functions/_shared/canonical-billing-destinations.ts';
import { readTrustedFinancialEnvironment, assertStripeModeMatchesEnvironment } from '../../../supabase/functions/_shared/financial-environment.ts';
const user='11111111-1111-4111-8111-111111111111';
async function fixture(options:{old?:boolean;binding?:string|null;foreign?:boolean;deleted?:boolean;live?:boolean;wrongMode?:boolean;auth?:boolean;environmentError?:boolean}={}){
  const path='supabase/functions/create-billing-portal-session/index.ts';
  const source=options.old?execFileSync('git',['show',`087ca245:${path}`],{encoding:'utf8',windowsHide:true}):readFileSync(new URL(`../../../${path}`,import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import[\s\S]*?from ["'][^"']+["'];\s*/gm,'');
  const calls:string[]=[],mutations:string[]=[],sessions:Record<string,unknown>[]=[];
  let handler!:(r:Request)=>Promise<Response>;
  const query=(table:string)=>{calls.push(`table:${table}`);const chain:any={select:()=>chain,eq:()=>chain,update:()=>{mutations.push(`table:${table}`);return chain;},maybeSingle:async()=>({data:{stripe_customer_id:table==='profiles'?'cus_victim':options.binding===undefined?'cus_mine':options.binding},error:null}),then:(r:any)=>r({error:null})};return chain;};
  runInNewContext(code,{Request,Response,URL,console,canonicalBillingDestinations,readTrustedFinancialEnvironment,assertStripeModeMatchesEnvironment,
    Deno:{env:{get:(key:string)=>({STRIPE_SECRET_KEY:'inert-key',SUPABASE_URL:'https://synthetic.invalid',SUPABASE_SERVICE_ROLE_KEY:'inert-service'})[key]}},
    serve:(fn:typeof handler)=>{handler=fn;},
    createClient:()=>({auth:{getUser:async()=>({data:{user:options.auth===false?null:{id:user,email:'caller@synthetic.invalid',user_metadata:{}}},error:null})},from:query,schema:()=>({from:query,rpc:async(name:string)=>{
      calls.push(`rpc:${name}`);
      if(name==='read_financial_runtime_environment')return{data:{financial_environment:options.live?'live':'test'},error:options.environmentError?{message:'unavailable'}:null};
      if(name==='read_stripe_customer_environment_identifier')return{data:{stripe_customer_id:options.binding===undefined?'cus_mine':options.binding},error:null};
      mutations.push(`rpc:${name}`);return{data:null,error:null};
    }})}),
    Stripe:class{
      customers={create:async()=>{mutations.push('customer-create');return{id:'cus_new'};},update:async(id:string)=>{mutations.push(`customer-update:${id}`);return{};},retrieve:async(id:string)=>{calls.push(`customer-read:${id}`);return{id,deleted:options.deleted,livemode:options.wrongMode?!options.live:Boolean(options.live),metadata:{forge_product:'podcasters_forge',forge_user_id:options.foreign?'victim':user,supabase_user_id:options.foreign?'victim':user}};}};
      billingPortal={sessions:{create:async(args:Record<string,unknown>)=>{sessions.push(args);return{url:'https://billing.stripe.invalid/session'};}}};
    },
  });
  const response=await handler(new Request('https://podcastersforge.com/portal',{method:'POST',headers:{authorization:'Bearer caller'},body:'{}'}));
  return{response,calls,mutations,sessions};
}
test('original profile fallback opens a victim portal and mutates its identity with inert adapters',async()=>{
  const f=await fixture({old:true,binding:null});assert.equal(f.response.status,200);assert.equal(f.sessions[0].customer,'cus_victim');assert.ok(f.mutations.includes('customer-update:cus_victim'));
});
test('profile-only forged customer ID is ignored before any Stripe call or mutation',async()=>{
  const f=await fixture({binding:null});assert.equal(f.response.status,409);assert.equal(f.sessions.length,0);assert.deepEqual(f.mutations,[]);assert.ok(!f.calls.some(c=>c.startsWith('customer-')||c.startsWith('table:')));
});
for(const options of [{foreign:true},{deleted:true},{wrongMode:true}])test(`inconsistent server binding denies the portal: ${JSON.stringify(options)}`,async()=>{
  const f=await fixture(options);assert.equal(f.response.status,403);assert.deepEqual(f.mutations,[]);assert.equal(f.sessions.length,0);
});
test('legitimate Test and Live bindings use identical authority checks without customer mutations',async()=>{
  for(const live of [false,true]){const f=await fixture({live});assert.equal(f.response.status,200,await f.response.text());assert.equal(f.sessions[0].customer,'cus_mine');assert.equal(f.sessions[0].return_url,'https://podcastersforge.com/app/subscriptions');assert.deepEqual(f.mutations,[]);assert.ok(f.calls.includes('rpc:read_stripe_customer_environment_identifier'));}
});
test('missing authentication or financial environment fails before provider execution',async()=>{
  for(const options of [{auth:false},{environmentError:true}]){const f=await fixture(options);assert.ok(f.response.status>=400);assert.ok(!f.calls.some(c=>c.startsWith('customer-')));assert.equal(f.sessions.length,0);assert.deepEqual(f.mutations,[]);}
});

test('portal change adds no type errors against the installed pinned SDKs',()=>{
  // Deno is not installed locally. Resolve its pinned SDK imports through the
  // workspace packages and typecheck the full source in memory, without files.
  const path='supabase/functions/create-billing-portal-session/index.ts';
  const filename=resolve('../../',path).replaceAll('\\','/');
  const check=(source:string)=>{
    source=source.replace(/import \{ serve \} from "https:[^"]+";/,'declare function serve(handler:(request:Request)=>Promise<Response>):void;')
      .replace(/"https:\/\/esm.sh\/stripe@14.25.0\?target=deno"/,'"stripe"')
      .replace(/"https:\/\/esm.sh\/@supabase\/supabase-js@2"/,'"@supabase/supabase-js"');
    source='declare const Deno:{env:{get(name:string):string|undefined}};\n'+source;
    const options:ts.CompilerOptions={strict:true,noEmit:true,skipLibCheck:true,allowImportingTsExtensions:true,module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,target:ts.ScriptTarget.ES2022};
    const host=ts.createCompilerHost(options),read=host.readFile.bind(host);
    host.readFile=f=>f.replaceAll('\\','/')===filename?source:read(f);
    const program=ts.createProgram([filename],options,host);
    return ts.getPreEmitDiagnostics(program).map(d=>`${d.code}:${ts.flattenDiagnosticMessageText(d.messageText,' ')}`);
  };
  const prior=check(execFileSync('git',['show',`087ca245:${path}`],{encoding:'utf8',windowsHide:true}));
  const current=check(readFileSync(filename,'utf8'));
  // The inherited Stripe apiVersion literal predates this change; compare it
  // with the original rather than weakening the source or the SDK types.
  assert.deepEqual(current.filter(d=>!prior.includes(d)),[]);
  assert.ok(current.every(d=>d.includes('2024-06-20')),current.join('\n'));
});
