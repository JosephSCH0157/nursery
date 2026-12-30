import assert from "node:assert/strict";
import test from "node:test";
import {
  ANVIL_WHISPER_ROUTE,
  createAnvilWhisperHandler,
} from "../server/anvil/create-anvil-whisper-handler";
import type { OwnerCostRpcGate } from "../server/anvil/forge-owner-cost-transcription";
import { calculateOpenAiOwnerCostValuation, readPcmDurationUnits } from "../server/anvil/forge-owner-cost-transcription";

const TEST_USER_ID = "11111111-2222-4333-8444-555555555555";
const OPERATION_CREATED_AT = "2026-09-28T12:00:00.000Z";

type RpcCall = { name: string; args: Record<string, unknown> };

function createRecordingGate(options: { platformOwner?: boolean; failTerminal?: boolean; denyAllowance?: boolean; denyDispatch?: boolean } = {}): {
  gate: OwnerCostRpcGate;
  calls: RpcCall[];
} {
  const calls: RpcCall[] = [];
  const submitted = new Set<string>();
  const operationFingerprints = new Map<string, string>();
  return {
    calls,
    gate: {
      async rpc(name, args = {}) {
        calls.push({ name, args });
        if (name === "read_anvil_operating_allowance") {
          if (options.platformOwner) return { data: { reservation_contract: "anvil-single-block-v1",
            funding_basis: "platform_owner", platform_budget_id: "20000000-0000-4000-8000-000000000001",
            account_budget_id: null }, error: null };
          return options.denyAllowance ? {data:null,error:{message:"approved allowance required"}} : {data:{reservation_contract:"anvil-single-block-v1",platform_budget_id:"20000000-0000-4000-8000-000000000001",account_budget_id:"20000000-0000-4000-8000-000000000002"},error:null};
        }
        if (name === "read_financial_runtime_environment") {
          return { data: { financial_environment: "test" }, error: null };
        }
        if (name === "establish_owner_cost_operation") {
          const operationId = String(args.p_operation_id);
          const fingerprint = String(args.p_request_fingerprint);
          const existing = operationFingerprints.get(operationId);
          if (existing && existing !== fingerprint) {
            return { data: null, error: { message: "owner-cost operation replay conflict", code: "23505" } };
          }
          operationFingerprints.set(operationId, fingerprint);
          return { data: { replay: existing != null }, error: null };
        }
        if (name === "append_owner_cost_attempt_event") {
          const state = String(args.p_lifecycle_state ?? "");
          if (state === "submitted") {
            if(options.denyDispatch)return{data:null,error:{message:"allowance revoked or exhausted"}};
            const eventId = String(args.p_attempt_event_id);
            if (submitted.has(eventId)) {
              return { data: { replay: true, provider_submission_created: false }, error: null };
            }
            submitted.add(eventId);
            return { data: { replay: false, provider_submission_created: true }, error: null };
          }
          if (options.failTerminal && Number(args.p_event_sequence) === 4) {
            return { data: null, error: { message: "terminal persistence failed", code: "XX000" } };
          }
          return { data: { replay: false, provider_submission_created: false }, error: null };
        }
        if (name === "record_owner_cost_valuation") {
          return {
            data: {
              valuation_id: args.p_valuation_id,
              journal_event_id: args.p_recognition_mode === "journal_recognized" ? args.p_valuation_id : null,
              replay: false,
            },
            error: null,
          };
        }
        return { data: { replay: false }, error: null };
      },
    },
  };
}

function buildRequest(): Request {
  const form = new FormData();
  form.set("anvil_session_ticket", "10000000-0000-4000-8000-000000000006");
  form.set("file", new Blob(["stable audio bytes"], { type: "audio/webm" }), "chunk.webm");
  form.set("language", "en-US");
  form.set("operation_created_at", OPERATION_CREATED_AT);
  form.set("source_asset_revision", "recording-chunk:17");
  form.set("workspace_id", "10000000-0000-4000-8000-000000000001");
  form.set("workpiece_id", "10000000-0000-4000-8000-000000000002");
  form.set("recording_session_id", "10000000-0000-4000-8000-000000000003");
  form.set("recording_capture_authority_id", "10000000-0000-4000-8000-000000000004");
  form.set("anvil_capture_execution_id", "10000000-0000-4000-8000-000000000005");
  return new Request(`http://localhost${ANVIL_WHISPER_ROUTE}`, {
    method: "POST",
    headers: { authorization: "Bearer test-access-token" },
    body: form,
  });
}

function createHandler(gate: OwnerCostRpcGate, audioReady = true) {
  return createAnvilWhisperHandler({
    ffmpegClient: !audioReady ? null : {baseUrl:"https://ffmpeg.invalid",callerId:"netlify",serviceToken:"synthetic-local-token",timeoutMs:1000,maxAttempts:1,retryDelayMs:0},
    apiKey: "forge-openai-key",
    sttModel: "gpt-4o-mini-transcribe",
    supabaseUrl: "https://runtime-test.supabase.co",
    supabaseServiceRoleKey: "service-role",
    ownerCostGate: gate,
    financialEnvironment: "test",
    runtimeEnvironment: "development",
  });
}

function mockAuthAndOpenAi(
  openAi: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
  durationMs = 1000,
): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: TEST_USER_ID }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url === "https://ffmpeg.invalid/transcode/wav") {
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer synthetic-local-token");
      const wav = Buffer.alloc(44 + 96 * durationMs);
      wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8,4); wav.write("WAVEfmt ",8);
      wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
      wav.writeUInt32LE(48000,24); wav.writeUInt32LE(96000,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
      wav.write("data",36); wav.writeUInt32LE(wav.length - 44,40);
      return new Response(wav);
    }
    if (url === "https://api.openai.com/v1/audio/transcriptions") return openAi(input, init);
    throw new Error(`Unexpected external call: ${url}`);
  };
  return () => { globalThis.fetch = originalFetch; };
}

test("legacy admission, prompts and overlong normalized audio never reach dispatch", async () => {
  for (const mode of ["legacy", "prompt", "overlong"]) {
    const { gate, calls } = createRecordingGate();
    if (mode === "legacy") gate.rpc = async () => ({data: {
      platform_budget_id:"20000000-0000-4000-8000-000000000001", account_budget_id:"20000000-0000-4000-8000-000000000002"
    }, error:null});
    let attempts = 0;
    const restore = mockAuthAndOpenAi(async () => { attempts++; throw Error("unexpected provider"); }, mode === "overlong" ? 2001 : 1000);
    try {
      const request = buildRequest();
      const body = await request.formData();
      if (mode === "prompt") body.set("prompt","unapproved");
      const response = await createHandler(gate)(new Request(request.url, {
        method:"POST", headers:{authorization:"Bearer test-access-token"}, body
      }));
      assert.equal(response.status,503);
      assert.equal(attempts,0);
      assert.ok(!calls.some(c => c.name === "establish_owner_cost_operation"));
    } finally { restore(); }
  }
});

test("missing authenticated audio processing is separate from admission", async () => {
  const { gate, calls } = createRecordingGate();
  const restore = mockAuthAndOpenAi(async () => { throw Error("unexpected provider"); });
  try {
    const response = await createHandler(gate, false)(buildRequest());
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "audio_processing_unavailable");
    assert.equal(calls.length, 0);
  } finally { restore(); }
});

test("exhaustion is safe to display and blocks provider dispatch", async () => {
  const { gate } = createRecordingGate();
  const original = gate.rpc;
  gate.rpc = async (name, args) => name === "establish_owner_cost_operation"
    ? {data:null,error:{message:"Anvil operating allowance exhausted: private ledger evidence"}}
    : original(name,args);
  let attempts = 0;
  const restore = mockAuthAndOpenAi(async () => { attempts++; throw Error("unexpected provider"); });
  try {
    const response = await createHandler(gate)(buildRequest());
    const payload = await response.json();
    assert.equal(payload.code, "recognition_limit_reached");
    assert.equal(attempts, 0);
    assert.doesNotMatch(JSON.stringify(payload), /private ledger/);
  } finally { restore(); }
});

test("mini audio and text use distinct prices and partial usage stays unresolved", () => {
  const value = (usage: object) => calculateOpenAiOwnerCostValuation("gpt-4o-mini-transcribe", { usage });
  const priced = value({ input_tokens: 104, input_tokens_details: { audio_tokens: 100, text_tokens: 4 }, output_tokens: 10 });
  assert.equal(priced.amountMicros, 355);
  assert.equal(priced.privateEvidence.provider_rate_revision_id, null);
  assert.match(String(priced.privateEvidence.rate_source), /gpt-4o-mini-transcribe$/);
  for (const usage of [{ output_tokens: 10 }, { audio_input_tokens: 10, output_tokens: 2 }, { input_tokens: 20, audio_input_tokens: 10, output_tokens: 2 },
    { audio_input_tokens: 50, output_tokens: -1 }, { audio_input_tokens: 3 }]) {
    assert.equal(value(usage).recognitionMode, "evidence_only");
    assert.equal(value(usage).privateEvidence.monetary_amount_unresolved, true);
  }
  const maximum = value({ input_tokens: 14000, audio_input_tokens: 14000, output_tokens: 2000 });
  assert.equal(maximum.amountMicros, 52000);
  assert.equal(maximum.privateEvidence.reservation_contract, "anvil-single-block-v1");
  assert.equal(value({ input_tokens: 16000, audio_input_tokens: 16000, output_tokens: 2000 }).privateEvidence.reservation_contract, undefined);
  assert.equal(value({ input_tokens: 20, audio_input_tokens: 20, output_tokens: 3, total_tokens: 24 }).recognitionMode, "evidence_only");
});

test("unpriced or usage-free evidence cannot independently become a financial amount", () => {
  const missingUsage = calculateOpenAiOwnerCostValuation("gpt-4o-mini-transcribe", { text: "no usage" });
  assert.equal(missingUsage.basis, "estimated");
  assert.equal(missingUsage.amountMicros, 0);
  assert.equal(missingUsage.recognitionMode, "evidence_only");

  const missingRate = calculateOpenAiOwnerCostValuation("future-unpriced-model", {
    usage: { output_tokens: 10 },
  });
  assert.equal(missingRate.basis, "estimated");
  assert.equal(missingRate.amountMicros, 0);
  assert.equal(missingRate.recognitionMode, "evidence_only");
});

for (const platformOwner of [false, true]) test(`OpenAI ASR journals calculated usage (platform owner: ${platformOwner})`, async () => {
  const { gate, calls } = createRecordingGate({ platformOwner });
  let providerCalls = 0;
  const restore = mockAuthAndOpenAi(async (_input, init) => {
    providerCalls += 1;
    assert.equal(init?.redirect, "error");
    const form = init?.body as FormData;
    assert.equal(form.has("chunking_strategy"),false);
    assert.equal(form.has("prompt"),false);
    assert.equal(form.get("response_format"),"json");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer forge-openai-key");
    return new Response(JSON.stringify({
      text: "forge-funded transcript",
      usage: {
        input_token_details: { audio_tokens: 100, text_tokens: 0 },
        output_tokens: 10,
      },
    }), {
      status: 200,
      headers: { "content-type": "application/json", "x-request-id": "req_owner_cost_1" },
    });
  });
  try {
    const response = await createHandler(gate)(buildRequest());
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.text, "forge-funded transcript");
    assert.equal(payload.billing_mode, undefined);
    assert.equal(payload.actual_cost_usd, undefined);
    assert.equal(payload.billable_tokens, undefined);
    assert.equal(providerCalls, 1);

    assert.equal(calls[0].args.p_model, "gpt-4o-mini-transcribe");
    assert.equal(calls[0].args.p_user_id, TEST_USER_ID);
    assert.equal((calls[1].args.p_creation_evidence as Record<string, unknown>).verified_duration_ms, 1000);
    const names = calls.map((call) => call.name);
    assert.deepEqual(names, [
      "read_anvil_operating_allowance",
      "establish_owner_cost_operation",
      "authorize_owner_cost_provider_attempt",
      "append_owner_cost_attempt_event",
      "append_owner_cost_attempt_event",
      "record_owner_cost_valuation",
      "append_owner_cost_attempt_event",
    ]);
    const states = calls
      .filter((call) => call.name === "append_owner_cost_attempt_event")
      .map((call) => call.args.p_lifecycle_state);
    assert.deepEqual(states, ["submitted", "response_captured", "succeeded"]);
    const operation = calls.find(call => call.name === "establish_owner_cost_operation")!.args;
    assert.equal(operation.p_originating_tool, "anvil");
    assert.equal((operation.p_creation_evidence as Record<string, unknown>).account_operating_budget_id,
      platformOwner ? null : "20000000-0000-4000-8000-000000000002");
    assert.equal(operation.p_financial_environment, "test");
    assert.equal(operation.p_workspace_id, "10000000-0000-4000-8000-000000000001");
    assert.equal(operation.p_recording_session_id, "10000000-0000-4000-8000-000000000003");
    const valuation = calls.find((call) => call.name === "record_owner_cost_valuation")!.args;
    assert.equal(valuation.p_valuation_basis, "usage_calculated");
    assert.equal(valuation.p_recognition_mode, "journal_recognized");
    assert.equal(valuation.p_amount_micros, 350);
    assert.equal((valuation.p_private_valuation_evidence as Record<string, unknown>).calculated_not_provider_actual, true);
  } finally {
    restore();
  }
});

test("deterministic replay never creates a second provider submission", async () => {
  const { gate, calls } = createRecordingGate();
  let providerCalls = 0;
  const restore = mockAuthAndOpenAi(async () => {
    providerCalls += 1;
    return new Response(JSON.stringify({ text: "once", usage: { output_tokens: 1 } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  try {
    const handler = createHandler(gate);
    assert.equal((await handler(buildRequest())).status, 200);
    const replay = await handler(buildRequest());
    assert.equal(replay.status, 409);
    assert.equal((await replay.json()).code, "owner_cost_submission_replay");
    assert.equal(providerCalls, 1);
    const operationIds = calls
      .filter((call) => call.name === "establish_owner_cost_operation")
      .map((call) => call.args.p_operation_id);
    assert.equal(operationIds.length, 2);
    assert.equal(operationIds[0], operationIds[1]);
  } finally {
    restore();
  }
});

test("reuse of a stable operation with a conflicting request fingerprint fails closed", async () => {
  const { gate } = createRecordingGate();
  let providerCalls = 0;
  const restore = mockAuthAndOpenAi(async () => {
    providerCalls += 1;
    return new Response(JSON.stringify({ text: "once", usage: { output_tokens: 1 } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  try {
    const handler = createHandler(gate);
    assert.equal((await handler(buildRequest())).status, 200);
    const conflictingRequest = buildRequest();
    const conflictingForm = await conflictingRequest.formData();
    conflictingForm.set("language", "fr");
    const conflict = await handler(new Request(conflictingRequest.url, {
      method: "POST",
      headers: { authorization: "Bearer test-access-token" },
      body: conflictingForm,
    }));
    assert.equal(conflict.status, 409);
    assert.equal((await conflict.json()).code, "owner_cost_identity_conflict");
    assert.equal(providerCalls, 1);
  } finally {
    restore();
  }
});

test("provider rejection is definitive, recorded after submitted, and not language-retried", async () => {
  const { gate, calls } = createRecordingGate();
  let providerCalls = 0;
  const restore = mockAuthAndOpenAi(async () => {
    providerCalls += 1;
    return new Response(JSON.stringify({ error: { message: "language is invalid" } }), {
      status: 400,
      headers: { "content-type": "application/json", "x-request-id": "req_rejected" },
    });
  });
  try {
    const response = await createHandler(gate)(buildRequest());
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "invalid_language_hint");
    assert.equal(providerCalls, 1);
    const states = calls
      .filter((call) => call.name === "append_owner_cost_attempt_event")
      .map((call) => call.args.p_lifecycle_state);
    assert.deepEqual(states, ["submitted", "definitively_rejected"]);
    assert.equal(calls.some((call) => call.name === "record_owner_cost_valuation"), false);
  } finally {
    restore();
  }
});

test("transport ambiguity records submission_unknown and is never auto-retried", async () => {
  const { gate, calls } = createRecordingGate();
  let providerCalls = 0;
  const restore = mockAuthAndOpenAi(async () => {
    providerCalls += 1;
    throw new TypeError("network connection reset");
  });
  try {
    const response = await createHandler(gate)(buildRequest());
    assert.equal(response.status, 202);
    assert.equal((await response.json()).code, "submission_unknown");
    assert.equal(providerCalls, 1);
    const states = calls
      .filter((call) => call.name === "append_owner_cost_attempt_event")
      .map((call) => call.args.p_lifecycle_state);
    assert.deepEqual(states, ["submitted", "submission_unknown"]);
  } finally {
    restore();
  }
});

test("recognized expense survives a user-visible post-provider failure", async () => {
  const { gate, calls } = createRecordingGate({ failTerminal: true });
  const restore = mockAuthAndOpenAi(async () => new Response(JSON.stringify({
    text: "provider succeeded",
    usage: { input_token_details: { audio_tokens: 100, text_tokens: 0 }, output_tokens: 10 },
  }), {
    status: 200,
    headers: { "content-type": "application/json", "x-request-id": "req_terminal_failure" },
  }));
  try {
    const response = await createHandler(gate)(buildRequest());
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, "owner_cost_terminalization_failed");
    const valuation = calls.find((call) => call.name === "record_owner_cost_valuation")!.args;
    assert.equal(valuation.p_recognition_mode, "journal_recognized");
    assert.equal(valuation.p_amount_micros, 350);
    const responseCapturedIndex = calls.findIndex((call) => call.args.p_lifecycle_state === "response_captured");
    const valuationIndex = calls.findIndex((call) => call.name === "record_owner_cost_valuation");
    assert(responseCapturedIndex >= 0 && valuationIndex > responseCapturedIndex);
  } finally {
    restore();
  }
});

for (const condition of ["denyAllowance", "denyDispatch"] as const) {
  test(`Anvil ${condition} makes no paid provider call`, async () => {
    const {gate,calls} = createRecordingGate({[condition]:true}); let spent=0;
    const restore=mockAuthAndOpenAi(async()=>{spent++;throw new Error("must not execute");});
    try { const response=await createHandler(gate)(buildRequest()); assert.equal(response.status,503); assert.equal(spent,0);
      assert.equal(calls.some(c=>c.name==="record_owner_cost_valuation"),false);
    } finally {restore();}
  });
}

test("a subscription dispatch carries the server duration and only exposes its receipt",async()=>{
  const {gate,calls}=createRecordingGate();
  const original=gate.rpc;
  gate.rpc=async(name,args)=>{
    const result=await original(name,args);
    if(name==="read_anvil_operating_allowance")return {error:null,data:{
      reservation_contract:"anvil-single-block-v1",funding_basis:"subscription",account_budget_id:null,
      period_id:"20000000-0000-4000-8000-000000000002",platform_budget_id:"20000000-0000-4000-8000-000000000001"}};
    return result;
  };
  const restore=mockAuthAndOpenAi(async()=>new Response(JSON.stringify({
    text:"result",usage:{input_token_details:{audio_tokens:100,text_tokens:0},output_tokens:10}
  }),{status:200,headers:{"content-type":"application/json","x-request-id":"req_test"}}));
  try{
    const response=await createHandler(gate)(buildRequest());
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.recognition_receipt,calls[1].args.p_operation_id);
    assert.doesNotMatch(JSON.stringify(body),/micros|budget|period_id|session_ticket/);
    const evidence=calls[1].args.p_creation_evidence as Record<string,unknown>;
    assert.equal(evidence.duration_units,48000);
    assert.equal(evidence.session_ticket,"10000000-0000-4000-8000-000000000006");
    assert.equal(evidence.period_id,"20000000-0000-4000-8000-000000000002");
  }finally{restore();}
});

test("48 one-frame silent PCM segments consume exactly one millisecond",()=>{
  const wav=Buffer.alloc(46);
  wav.write("RIFF");wav.writeUInt32LE(38,4);wav.write("WAVEfmt ",8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(48000,24);wav.writeUInt32LE(96000,28);wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(2,40);
  assert.equal(readPcmDurationUnits(wav),1);
});

test("only a verified platform owner can cross the pre-472 schema window",async()=>{
 for(const owner of [true,false]){
  const {gate}=createRecordingGate({platformOwner:owner});
  const original=gate.rpc;
  gate.rpc=async(name,args)=>name==='read_anvil_operating_allowance' && args && 'p_workspace' in args
    ? {data:null,error:{code:'PGRST202',message:'function missing'}}:original(name,args);
  let sends=0;
  const restore=mockAuthAndOpenAi(async()=>{
   sends++;
   return Response.json({text:'owner',usage:{input_token_details:{audio_tokens:100,text_tokens:0},output_tokens:10}});
  });
  try{
   const response=await createHandler(gate)(buildRequest());
   assert.equal(response.status,owner?200:503);
   assert.equal(sends,owner?1:0);
  }finally{restore();}
 }
});
