import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createHearthAiHandler } from "../server/hearth/create-hearth-ai-handler";
import { HEARTH_AI_ROUTES } from "../../hearth/src/lib/hearth-ai-runtime-contract";
import type { HearthRuntimeConfig } from "../server/hearth/hearth-runtime-config";

const actor="11111111-1111-4111-8111-111111111111";
function config(overrides: Partial<HearthRuntimeConfig> = {}): HearthRuntimeConfig {
  return {textApiKey:null,imageApiKey:null,researchApiKey:null,apiKey:null,model:"gpt-5.3",sttModel:"gpt-4o-mini-transcribe",
    configuredBillingMode:"forge",initialTokenBalance:0,supabaseUrl:"https://db.invalid",supabaseServiceRoleKey:"synthetic-service-key",
    supabaseRpcKey:"synthetic-public-key",sttBucket:"forge-workpieces",disableForgeLaneAi:false,disableUserKeys:false,
    disableExpensiveAiActions:false,disableCdcGeneration:false,resolveUserIdForAccessToken:async token=>token==="caller-token"?actor:null,...overrides};
}
const status={provider:"openai",provider_account_id:"account",key_label:"Own key",key_version:1,validation_mode:"lazy",status:"active",connected:true,created_at:"2026-01-01",updated_at:"2026-01-01"};
for (const [route,method,rpc,body] of [
  [HEARTH_AI_ROUTES.aiKeysStatus,"GET","get_my_ai_key_status",undefined],
  [HEARTH_AI_ROUTES.aiKeysConnect,"POST","connect_user_ai_key",{provider:"openai",api_key:`sk-synthetic-${randomUUID()}`,user_id:"foreign-user",key_label:"Own key"}],
  [HEARTH_AI_ROUTES.aiKeysDisconnect,"POST","disconnect_user_ai_key",{provider:"openai",user_id:"foreign-user"}],
] as const) {
  for (const rpcKey of ["synthetic-public-key","synthetic-service-key"]) {
  test(`${rpc} sends caller authority with API key ${rpcKey}`,async () => {
    const prior=globalThis.fetch;const secret=process.env.FORGE_USER_KEY_ENCRYPTION_SECRET;
    process.env.FORGE_USER_KEY_ENCRYPTION_SECRET="synthetic-encryption-test-secret";let calls=0;
    globalThis.fetch=async (input,init)=>{
      const request=new Request(input,init);assert.equal(request.url,`https://db.invalid/rest/v1/rpc/${rpc}`);
      assert.equal(request.headers.get("authorization"),"Bearer caller-token");
      assert.equal(request.headers.get("apikey"),rpcKey);
      assert.equal(request.headers.get("content-profile"),"tongs");
      const payload=await request.json();assert.equal(payload.user_id,undefined);assert.equal(payload.p_user_id,undefined);
      if (rpc==="connect_user_ai_key") {assert.match(payload.p_encrypted_api_key,/^v1:/);assert.doesNotMatch(payload.p_encrypted_api_key,/sk-synthetic/);}
      calls++;return Response.json([{...status,encrypted_api_key:"unexpected-secret-field"}]);
    };
    try {
      const response=await createHearthAiHandler(config({supabaseRpcKey:rpcKey}))(new Request(`https://app.invalid${route}`,{method,headers:{authorization:"Bearer caller-token","content-type":"application/json"},body:body?JSON.stringify(body):undefined}));
      assert.equal(response.status,200);assert.equal(calls,1);
      const output=JSON.stringify(await response.json());assert.doesNotMatch(output,/unexpected-secret-field|encrypted_api_key|sk-synthetic|synthetic-service-key/);
    } finally {globalThis.fetch=prior;if(secret===undefined)delete process.env.FORGE_USER_KEY_ENCRYPTION_SECRET;else process.env.FORGE_USER_KEY_ENCRYPTION_SECRET=secret;}
  });
  }
  test(`${rpc} rejects an invalid caller without any RPC`,async () => {
    const prior=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error("Unexpected network call");};
    try {
      const response=await createHearthAiHandler(config())(new Request(`https://app.invalid${route}`,{method,headers:{authorization:"Bearer invalid-token","content-type":"application/json"},body:body?JSON.stringify(body):undefined}));
      assert.equal(response.status,401);assert.equal(calls,0);
    } finally {globalThis.fetch=prior;}
  });
  test(`${rpc} has no service fallback when caller RPC configuration is absent`,async () => {
    const prior=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error("Unexpected network call");};
    try {
      const response=await createHearthAiHandler(config({supabaseRpcKey:null}))(new Request(`https://app.invalid${route}`,{method,headers:{authorization:"Bearer caller-token","content-type":"application/json"},body:body?JSON.stringify(body):undefined}));
      assert.equal(response.status,500);assert.equal(calls,0);
    } finally {globalThis.fetch=prior;}
  });

}
