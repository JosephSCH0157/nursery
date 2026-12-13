import assert from 'node:assert/strict';
import test from 'node:test';
import { assertCreditPackPurchaseAuthority } from '../../../supabase/functions/_shared/financial-environment';

const offer={testPriceId:'price_test',livePriceId:'price_live'};
for(const environment of ['test','live'] as const){
  test(`${environment} purchase authority requires matching price and affirmative canonical availability`,async()=>{
    const price=environment==='test'?offer.testPriceId:offer.livePriceId;
    let calls=0;
    const client=(data:unknown,error:{message:string}|null=null)=>({rpc:async(name:string)=>{
      assert.equal(name,'read_credit_pack_purchase_availability');calls++;return {data,error};
    }});
    for(const data of [null,{}, {purchase_enabled:false,financial_environment:environment},
      {purchase_enabled:'true',financial_environment:environment},
      {purchase_enabled:true,financial_environment:environment==='test'?'live':'test'}]){
      await assert.rejects(assertCreditPackPurchaseAuthority(client(data),environment,price,offer),/FORGE_CREDIT_PURCHASES_UNAVAILABLE/);
    }
    await assert.rejects(assertCreditPackPurchaseAuthority(client(null,{message:'unavailable'}),environment,price,offer),/FORGE_CREDIT_PURCHASES_UNAVAILABLE/);
    const before=calls;
    await assert.rejects(assertCreditPackPurchaseAuthority(client({}),environment,'historical_price',offer),/Historical Forge Credit prices/);
    assert.equal(calls,before,'incorrect price must fail before any availability lookup');
    await assertCreditPackPurchaseAuthority(client({purchase_enabled:true,financial_environment:environment}),environment,price,offer);
  });
}
