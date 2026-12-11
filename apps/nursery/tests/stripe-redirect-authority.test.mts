import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as destinations from '../../../supabase/functions/_shared/canonical-billing-destinations';
import * as catalog from '../../../supabase/functions/_shared/stripe-catalog';
import * as metadata from '../../../supabase/functions/_shared/forge-billing-metadata';
import * as financial from '../../../supabase/functions/_shared/financial-environment';
import { storageReleasePauseResponse } from '../../../supabase/functions/_shared/storage-release-pause';

const baseline = '8d81ce60349363873c77002d72e8cc0051a47ae6';
const userId = '11111111-1111-4111-8111-111111111111';
const functions = ['create-checkout-session','create-one-time-checkout-session','create-billing-portal-session'];
async function dispatch(fn: string, options: { beforePause?: boolean; releaseMode?: string; old?: boolean; financialBaseline?: boolean; creditPack?: boolean; purchaseEnabled?: boolean; availabilityEnvironment?: "test"|"live"; historicalPrice?: boolean; origin?: string; environment?: 'test'|'live'; authenticated?: boolean; paused?: boolean; requestFields?: Record<string, unknown> } = {}) {
  const path = `supabase/functions/${fn}/index.ts`;
  const source = (options.old || options.financialBaseline || options.beforePause) ? execFileSync('git',['show',`${options.beforePause ? '6b059ed7' : options.financialBaseline ? "c7b40ac8" : baseline}:${path}`],{encoding:'utf8',windowsHide:true}) : readFileSync(new URL(`../../../${path}`,import.meta.url),'utf8');
  const executable = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import[\s\S]*?from ["'][^"']+["'];\s*/gm,'');
  const environment = options.environment ?? 'test';
  const entry = (fn === 'create-one-time-checkout-session' || options.creditPack) ? catalog.STRIPE_CATALOG.packs.ai_credits.ai_small : catalog.STRIPE_CATALOG.plans.creator.monthly;
  const priceId = options.historicalPrice ? (environment === 'test' ? entry.legacyTestPriceIds?.[0] : entry.legacyLivePriceIds?.[0])! : environment === 'test' ? entry.testPriceId : entry.livePriceId;
  const productId = environment === 'test' ? entry.testProductId : entry.liveProductId;
  const calls: string[] = []; const rpcCalls: string[] = []; let params: Record<string, any> | null = null;
  let clientCalls = 0;
  let handler!: (request: Request) => Promise<Response>;
  const query = (table: string) => {
    const result = {data:table==='ai_credits'?{billing_mode:'forge'}:{stripe_customer_id:'cus_synthetic'},error:null};
    const chain: any = {select:()=>chain,eq:()=>chain,update:()=>chain,maybeSingle:async()=>result,then:(resolve:any,reject:any)=>Promise.resolve(result).then(resolve,reject)};
    return chain;
  };
  const rpc = async (name: string) => {
    rpcCalls.push(name);
    if(name==='read_financial_runtime_environment')return{data:{financial_environment:environment},error:null};
    if(name==='read_credit_pack_purchase_availability')return{data:{purchase_enabled:options.purchaseEnabled !== false,financial_environment:options.availabilityEnvironment ?? environment},error:null};
    if(name==='claim_hammer_scoped_live_checkout')return{data:{financial_environment:'live',price_id:priceId},error:null};
    if(name==='read_stripe_customer_environment_identifier')return{data:{stripe_customer_id:'cus_synthetic'},error:null};
    return{data:{},error:null};
  };
  runInNewContext(executable,{
    ...destinations,...catalog,...metadata,...financial,storageReleasePauseResponse,Request,Response,URL,URLSearchParams,
    console:{log(){},warn(){},error(){}},
    Deno:{env:{get:(key:string)=>({STRIPE_SECRET_KEY:'synthetic-provider-key',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service-key',FORGE_APP_ORIGIN:options.origin,FORGE_STORAGE_RELEASE_MODE:options.releaseMode ?? (options.paused?'paused':'open'),STRIPE_SUCCESS_URL:'https://forge.invalid/subscriptions?checkout=success',STRIPE_CANCEL_URL:'https://forge.invalid/subscriptions?checkout=canceled',STRIPE_PORTAL_RETURN_URL:'https://forge.invalid/subscriptions'})[key]}},
    serve:(callback:typeof handler)=>{handler=callback;},
    createClient:()=>{clientCalls++;return {auth:{getUser:async()=>({data:{user:options.authenticated===false?null:{id:userId,email:'synthetic@example.invalid',user_metadata:{}}},error:null})},schema:()=>({rpc,from:query}),from:query};},
    Stripe:class{
      prices={retrieve:async()=>{calls.push('price');return{id:priceId,product:productId,livemode:environment==='live',recurring:(fn==='create-one-time-checkout-session'||options.creditPack)?null:{interval:'month',interval_count:1},metadata:{}};}};
      customers={create:async()=>{calls.push('customer-create');return{id:'cus_synthetic'};},update:async()=>{calls.push('customer-update');return{id:'cus_synthetic'};},retrieve:async(id:string)=>{calls.push('customer-read');return{id,livemode:environment==='live',metadata:{forge_product:'podcasters_forge',forge_user_id:userId,supabase_user_id:userId}};}};
      checkout={sessions:{create:async(input:Record<string,any>)=>{calls.push('checkout');params=input;return{id:'cs_synthetic',url:'https://checkout.stripe.invalid/synthetic',livemode:environment==='live'};}}};
      billingPortal={sessions:{create:async(input:Record<string,any>)=>{calls.push('portal');params=input;return{url:'https://billing.stripe.invalid/synthetic'};}}};
    },
  });
  const response=await handler(new Request(`https://forge.invalid/${fn}`,{method:'POST',headers:{authorization:'Bearer synthetic-user','content-type':'application/json',origin:'https://attacker.invalid',host:'attacker.invalid'},body:JSON.stringify({price_id:priceId,...options.requestFields})}));
  return {response,calls,rpcCalls,params,clientCalls};
}

test('one-time checkout maintenance bypass is reproduced with inert providers', async () => {
  const result = await dispatch('create-one-time-checkout-session', { beforePause: true, paused: true });
  assert.equal(result.response.status, 200, await result.response.text());
  assert.ok(result.calls.includes('checkout'));
});
test('one-time checkout rejects paused and invalid modes before any service or provider work', async () => {
  for (const environment of ['test','live'] as const) for (const releaseMode of ['paused','invalid','']) {
    const result = await dispatch('create-one-time-checkout-session', { environment, releaseMode });
    assert.equal(result.response.status,503);
    assert.equal(result.response.headers.get('retry-after'),'60');
    assert.equal(result.clientCalls,0);assert.deepEqual(result.calls,[]);assert.deepEqual(result.rpcCalls,[]);
  }
});

for(const fn of functions) {
  test(`${fn}: original caller-controlled redirect reproduced with inert provider adapters`,async()=>{
    const result=await dispatch(fn,{old:true,requestFields:{successUrl:'https://attacker.invalid/success',cancelUrl:'https://attacker.invalid/cancel',returnUrl:'https://attacker.invalid/return'}});
    assert.equal(result.response.status,200,await result.response.text());
    assert.equal(new URL(result.params![fn==='create-billing-portal-session'?'return_url':'success_url']).origin,'https://attacker.invalid');
  });
  test(`${fn}: malicious request URLs and Origin cannot select provider destinations`,async()=>{
    for(const value of ['https://attacker.invalid/', '//attacker.invalid/', 'javascript:alert(1)', 'https://podcastersforge.com@attacker.invalid/', {nested:'malformed URL'}]) {
      const result=await dispatch(fn,{requestFields:{successUrl:value,cancelUrl:value,returnUrl:value}});
      assert.equal(result.response.status,200,await result.response.text());
      for(const field of fn==='create-billing-portal-session'?['return_url']:['success_url','cancel_url'])assert.equal(new URL(result.params![field]).origin,'https://podcastersforge.com');
    }
  });
  test(`${fn}: invalid server destination fails before any provider or DB mutation`,async()=>{
    const result=await dispatch(fn,{origin:'https://forge.invalid/subscriptions?next=https://attacker.invalid'});
    assert.equal(result.response.status,503);assert.deepEqual(result.calls,[]);assert.deepEqual(result.rpcCalls,[]);
  });
  test(`${fn}: legitimate Test and Live use identical canonical paths`,async()=>{
    for(const environment of ['test','live'] as const){const result=await dispatch(fn,{environment,origin:'https://forge.invalid'});assert.equal(result.response.status,200,await result.response.text());for(const field of fn==='create-billing-portal-session'?['return_url']:['success_url','cancel_url'])assert.equal(new URL(result.params![field]).pathname,'/app/subscriptions');}
  });
  test(`${fn}: unauthenticated requests still produce no provider calls`,async()=>{
    const result=await dispatch(fn,{authenticated:false});assert.equal(result.response.status,401);assert.deepEqual(result.calls,[]);
  });
}
test('canonical destinations support explicit loopback configuration and reject malformed origin configuration',()=>{
  assert.equal(new URL(destinations.canonicalBillingDestinations('http://127.0.0.1:5181').returnUrl).origin,'http://127.0.0.1:5181');
  for(const origin of ['http://forge.invalid','https://user:pass@forge.invalid','https://forge.invalid/path','https://forge.invalid?next=evil','https://forge.invalid#evil','javascript:alert(1)'])assert.throws(()=>destinations.canonicalBillingDestinations(origin));
});
test('authorized scoped Hammer funding identifiers survive without accepting a caller URL',()=>{
  const context={workspaceId:'22222222-2222-4222-8222-222222222222',workpieceId:'33333333-3333-4333-8333-333333333333'};
  const url=new URL(destinations.withAuthorizedHammerFunding(destinations.canonicalBillingDestinations().successUrl,context));
  assert.equal(url.origin,'https://podcastersforge.com');assert.equal(url.searchParams.get('checkout'),'success');assert.equal(url.searchParams.get('workspace_id'),context.workspaceId);assert.equal(url.searchParams.get('route_code'),'hammer.transcript_prep');
  const back = new URL(url.searchParams.get('return_to')!, url.origin);
  assert.equal(back.pathname,'/app/hammer/editor');assert.equal(back.searchParams.get('workpiece_id'),context.workpieceId);
  assert.throws(()=>destinations.withAuthorizedHammerFunding(url.href,{...context,workspaceId:'untrusted'}));
});

for(const fn of ['create-checkout-session','create-one-time-checkout-session']) {
  for(const environment of ['test','live'] as const) {
    test(`${fn} ${environment}: disabled credit purchase makes no Stripe call`,async()=>{
      const r=await dispatch(fn,{environment,creditPack:true,purchaseEnabled:false});
      assert.ok(r.response.status>=400);assert.deepEqual(r.calls,[]);
    });
    test(`${fn} ${environment}: historical price cannot create a new purchase`,async()=>{
      const r=await dispatch(fn,{environment,creditPack:true,historicalPrice:true});
      assert.ok(r.response.status>=400);assert.deepEqual(r.calls,[]);
    });
    test(`${fn} ${environment}: enabled current-price credit purchase remains functional`,async()=>{
      const r=await dispatch(fn,{environment,creditPack:true});
      assert.equal(r.response.status,200,await r.response.text());assert.equal(r.calls.filter(c=>c==='checkout').length,1);
    });
  }
}
test('scoped Live checkout cannot bypass canonical purchase availability',async()=>{
  const r=await dispatch('create-one-time-checkout-session',{environment:'live',purchaseEnabled:false,requestFields:{hammer_live_funding:{claim_id:'44444444-4444-4444-8444-444444444444',workspace_id:'22222222-2222-4222-8222-222222222222',workpiece_id:'33333333-3333-4333-8333-333333333333',route_code:'hammer.transcript_prep'}}});
  assert.ok(r.response.status>=400);assert.deepEqual(r.calls,[]);
});

test('a Test purchase approval cannot authorize scoped Live checkout',async()=>{
  const r=await dispatch('create-one-time-checkout-session',{environment:'live',availabilityEnvironment:'test',requestFields:{hammer_live_funding:{claim_id:'44444444-4444-4444-8444-444444444444',workspace_id:'22222222-2222-4222-8222-222222222222',workpiece_id:'33333333-3333-4333-8333-333333333333',route_code:'hammer.transcript_prep'}}});
  assert.ok(r.response.status>=400);assert.deepEqual(r.calls,[]);assert.equal(r.rpcCalls.includes('claim_hammer_scoped_live_checkout'),false);
});

for(const environment of ['test','live'] as const) {
  test(`general checkout ${environment}: original disabled and historical purchase bypass reproduced`,async()=>{
    for(const historicalPrice of [false,true]){
      const r=await dispatch('create-checkout-session',{financialBaseline:true,environment,creditPack:true,purchaseEnabled:false,historicalPrice});
      assert.equal(r.response.status,200,await r.response.text());assert.equal(r.calls.includes('checkout'),true);
    }
  });
}
