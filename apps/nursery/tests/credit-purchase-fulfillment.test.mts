import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import ts from 'typescript';
import * as catalog from '../../../supabase/functions/_shared/stripe-catalog';

async function fulfill(live: boolean, {paid=true,feeAvailable=true}={}) {
  const source=readFileSync(new URL('../../../supabase/functions/stripe-webhook/index.ts',import.meta.url),'utf8');
  const executable=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import[\s\S]*?from ["'][^"']+["'];\s*/gm,'');
  const calls:{name:string;args:Record<string,unknown>}[]=[];
  const sandbox:Record<string,any>={...catalog,crypto:webcrypto,console:{log(){},warn(){},error(){}},Deno:{env:{get:()=> 'synthetic'}},serve(){},
    Stripe:class {paymentIntents={retrieve:async()=>({latest_charge:feeAvailable?{id:'ch_synthetic',balance_transaction:{id:'txn_synthetic',fee:15,currency:'usd',created:1800000000,fee_details:[]}}:null})};}};
  runInNewContext(executable+'\nglobalThis.fulfill=fulfillAiCreditsCheckout;',sandbox);
  const rpc=async(name:string,args:Record<string,unknown>)=>{
    calls.push({name,args});
    return{data:name==='record_customer_deposit'?{deposit_id:'11111111-1111-4111-8111-111111111111',stripe_mode:live?'live':'test'}:{},error:null};
  };
  const context={supabaseUserId:'22222222-2222-4222-8222-222222222222',customerId:'cus_synthetic',customerEmail:null,customerName:null,eventId:'evt_synthetic',sessionId:'cs_synthetic',purchaseType:'ai_credits',itemId:'ai_small',offerId:catalog.STRIPE_CATALOG.packs.ai_credits.ai_small.offerId,interval:'one_time',source:'canonical',paymentIntentId:'pi_synthetic',amountTotal:2000,currency:'usd',paymentStatus:paid?'paid':'unpaid'};
  let error:unknown=null;
  try{await sandbox.fulfill({schema:()=>({rpc})},context,{id:'evt_synthetic',type:'checkout.session.completed',livemode:live,created:1800000000});}catch(e){error=e;}
  return{calls,error,context};
}

for(const live of [false,true]) {
  test(`${live?'Live':'Test'} paid checkout grants canonical value only`,async()=>{
    const {calls,error,context}=await fulfill(live);assert.equal(error,null);
    const deposits=calls.filter(c=>c.name==='record_customer_deposit');assert.equal(deposits.length,1);
    assert.equal(deposits[0]!.args.p_livemode,live);
    assert.equal((deposits[0]!.args.p_metadata_json as Record<string,unknown>).forge_offer_id,context.offerId);
    assert.equal(calls.some(c=>c.name==='record_customer_deposit_processor_fee'),true);
    assert.equal(calls.some(c=>c.name==='grant_ai_credits'),false);
  });
  test(`${live?'Live':'Test'} unpaid checkout cannot mint credits`,async()=>{
    const {calls,error}=await fulfill(live,{paid:false});assert.ok(error);assert.deepEqual(calls,[]);
  });
  test(`${live?'Live':'Test'} missing fee evidence preserves the deposit and requires retry`,async()=>{
    const {calls,error}=await fulfill(live,{feeAvailable:false});assert.ok(error);
    assert.equal(calls.filter(c=>c.name==='record_customer_deposit').length,1);
    assert.equal(calls.some(c=>c.name==='grant_ai_credits'),false);
  });
}
