import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import { createNetlifyHammerFunction } from "../netlify/_hammer-handler";
import hammerPaid, { config as hammerPaidConfig } from "../netlify/functions/hammer-paid";
import hammerTranscriptionBackground, { config as hammerTranscriptionBackgroundConfig } from "../netlify/functions/hammer-transcription-background";
import unavailable, { config as unavailableConfig } from "../netlify/functions/openai-unavailable";
import {
  createHammerPrepMiddleware,
  createTongsUserRpcGate,
  type HammerPrepMiddlewareOptions,
} from "../scripts/mw-hammer-prep";
import { buildHammerShortsPaidRequestIdentity, type HammerShortsDiscoveryBody } from "../scripts/hammer-shorts-discovery";
import { HAMMER_PRODUCTION_TEXT_ROUTES } from "../server/hammer/create-hammer-paid-handler";
import type { HearthRuntimeConfig } from "../server/hearth/hearth-runtime-config";
import {
  HAMMER_ASSEMBLYAI_FIRST_OPERATION_POLICY,
  fingerprintHammerAssemblyAiCapacityEvidence,
} from "@forge/tongs/server/hammer-assemblyai-resource-policy";
import { fingerprintHammerAssemblyAiRequest } from "@forge/tongs/server/hammer-assemblyai-transcription";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333";
const WORKPIECE_ID = "44444444-4444-4444-8444-444444444444";
const MODEL_SELECTION = {
  catalog_revision_id: "66666666-6666-4666-8666-666666666666",
  catalog_revision: 7,
  model_catalog_entry_id: "77777777-7777-4777-8777-777777777777",
  customer_selection_key: "88888888-8888-4888-8888-888888888888",
  runtime_model_id: "fixture-certified-model",
  provider_model_id: "fixture-certified-model-v1",
  display_name: "Fixture Certified Model",
  tradeoff_summary: "Fixture-only certified choice.",
};

function currentCapacityEvidence() {
  const checkedAt = new Date(Date.now() - 60_000).toISOString();
  const evidence = {
    checkedAt,
    expiresAt: new Date(Date.now() + 60 * 60 * 1_000).toISOString(),
    netlify: { plan: "pro" as const, remainingCreditsMicrounits: 2_700_900_000 },
    supabase: {
      plan: "pro" as const,
      spendCapEnabled: true as const,
      remainingUncachedEgressBytes: 249_323_500_000,
      remainingDatabaseBytes: 7_962_989_421,
    },
    activeHammerOperationCount: 0 as const,
  };
  return { ...evidence, evidenceSha256: fingerprintHammerAssemblyAiCapacityEvidence(evidence) };
}

function runtimeConfig(overrides: Partial<HearthRuntimeConfig> = {}): HearthRuntimeConfig {
  return {
    textApiKey: "fixture-provider-key",
    apiKey: "fixture-provider-key",
    model: "gpt-5.3",
    sttModel: "gpt-4o-mini-transcribe",
    configuredBillingMode: "forge",
    initialTokenBalance: 0,
    supabaseUrl: null,
    supabaseServiceRoleKey: null,
    supabaseRpcKey: null,
    sttBucket: "fixture",
    disableForgeLaneAi: false,
    disableUserKeys: false,
    disableExpensiveAiActions: false,
    disableCdcGeneration: false,
    ...overrides,
  };
}

function cleanupBody(operationId = "hammer-cleanup:fixture") {
  return {
    operation_id: operationId,
    workspace_id: WORKSPACE_ID,
    workpiece_id: WORKPIECE_ID,
    segment_ids: ["segment-1"],
    segments: [{
      segment_id: "segment-1",
      start_sec: 0,
      end_sec: 3,
      speaker: "S1",
      text: "um this is the fixture transcript",
    }],
  };
}

const shortsBody: HammerShortsDiscoveryBody = {
  workspace_id: WORKSPACE_ID,
  parent_workpiece_id: WORKPIECE_ID,
  basis_lock_id: "55555555-5555-4555-8555-555555555555",
  basis_fingerprint: "a".repeat(64),
  goal: "standalone",
  duration_preset: "about_30s",
  minimum_duration_sec: 20,
  maximum_duration_sec: 40,
  target_candidate_count: 4,
  operation_id: "hammer-shorts-discovery:fixture",
  output_segments: [{
    segment_id: "segment-1",
    text: "A sufficiently interesting fixture moment.",
    source_start_sec: 0,
    source_end_sec: 30,
    output_start_sec: 0,
    output_end_sec: 30,
  }],
};

function request(pathname: string, body: unknown, authenticated = true): Request {
  return new Request(`https://fixture.invalid${pathname}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(authenticated ? { "x-forge-user-authorization": "Bearer fixture-user-token" } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function localResponse(options: HammerPrepMiddlewareOptions, input: Request): Promise<Response> {
  const middleware = createHammerPrepMiddleware(options);
  const server = http.createServer((req, res) => middleware(req, res, () => {
    res.statusCode = 404;
    res.end();
  }));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("fixture server did not bind");
    const url = new URL(input.url);
    url.host = `127.0.0.1:${address.port}`;
    url.protocol = "http:";
    return await fetch(new Request(url, input));
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function installSupabaseFixtureFetch(): { restore(): void; providerCalls(): number } {
  const originalFetch = globalThis.fetch;
  let providerCallCount = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/auth/v1/user")) {
      return Response.json({ id: USER_ID });
    }
    if (url.includes("/rest/v1/workspaces?id=eq.")) {
      return Response.json([{ org_id: ORG_ID }]);
    }
    if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) {
      return Response.json([{ decision_type: "ALLOW", reason_code: null }]);
    }
    if (url.includes("/rest/v1/hammer_transcription_operations?")) return Response.json([]);
    if (url.endsWith("/rest/v1/rpc/read_hammer_transcription_recovery")) {
      return Response.json(null);
    }
    if (url.startsWith("https://api.openai.com/")) {
      providerCallCount += 1;
      throw new Error("provider execution must remain halted");
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  return {
    restore: () => { globalThis.fetch = originalFetch; },
    providerCalls: () => providerCallCount,
  };
}

function installNullFundingShortsFixtureFetch(): { restore(): void; domainCalls(): string[] } {
  const originalFetch = globalThis.fetch;
  const domainCallNames: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/auth/v1/user")) {
      return Response.json({ id: USER_ID });
    }
    if (url.includes("/rest/v1/workspaces?id=eq.")) {
      return Response.json([{ org_id: ORG_ID }]);
    }
    if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) {
      return Response.json([{ decision_type: "ALLOW", reason_code: null }]);
    }
    if (url.includes("/rest/v1/rpc/")) {
      const name = url.slice(url.lastIndexOf("/") + 1);
      domainCallNames.push(name);
      if (name === "reserve_hammer_shorts_discovery") {
        return Response.json({ id: "99999999-9999-4999-8999-999999999999" });
      }
      if (name === "fail_hammer_shorts_discovery") {
        return Response.json({ id: "99999999-9999-4999-8999-999999999999", state: "failed" });
      }
    }
    if (url.includes("/rest/v1/ai_usage_events")) {
      return new Response(null, { status: 201 });
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  return {
    restore: () => { globalThis.fetch = originalFetch; },
    domainCalls: () => [...domainCallNames],
  };
}

test("production routing exposes the governed Hammer transcript route and leaves Quench halted", async () => {
  assert.deepEqual(hammerPaidConfig.path, [...HAMMER_PRODUCTION_TEXT_ROUTES]);
  assert.equal(hammerTranscriptionBackgroundConfig.background, true);
  assert.deepEqual(unavailableConfig.path, [
    "/api/quench/metadata/assist",
  ]);
  for (const pathname of unavailableConfig.path) {
    const response = await unavailable(request(pathname, {}));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, "paid_execution_unavailable");
  }
});

test("customer quote acceptance RPCs remain user-scoped and target the governed Tongs schema", async () => {
  let observedUrl = "";
  let observedHeaders = new Headers();
  let observedBody = "";
  const gate = createTongsUserRpcGate({
    supabaseUrl: "https://fixture.supabase.co",
    supabaseRpcKey: "fixture-anon-key",
    userAccessToken: "fixture-user-token",
    fetchImpl: async (input, init) => {
      observedUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      observedHeaders = new Headers(init?.headers);
      observedBody = String(init?.body ?? "");
      return Response.json({ accepted: true });
    },
  });

  const result = await gate.rpc("accept_quote", { p_quote_id: "fixture-quote" });

  assert.deepEqual(result, { data: { accepted: true }, error: null });
  assert.equal(observedUrl, "https://fixture.supabase.co/rest/v1/rpc/accept_quote");
  assert.equal(observedHeaders.get("authorization"), "Bearer fixture-user-token");
  assert.equal(observedHeaders.get("apikey"), "fixture-anon-key");
  assert.equal(observedHeaders.get("content-profile"), "tongs");
  assert.equal(observedHeaders.get("accept-profile"), "tongs");
  assert.equal(observedBody, JSON.stringify({ p_quote_id: "fixture-quote" }));
});

test("accepted owner-sponsored quote is durable before the background executor starts", async () => {
  const originalFetch = globalThis.fetch;
  const originalProvider = process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
  const originalCredential = process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
  const originalCapacity = process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON;
  const policy = HAMMER_ASSEMBLYAI_FIRST_OPERATION_POLICY;
  const requestFingerprint = fingerprintHammerAssemblyAiRequest({
    workspaceId: WORKSPACE_ID,
    workpieceId: policy.exactWorkpieceId,
    canonicalRecordingId: policy.exactCanonicalRecordingId,
    recordingRevisionId: policy.exactRecordingRevisionId,
    source: {
      schema: "forge.hammer.transcription-source-authority.v1",
      completionId: policy.exactCompletionId,
      mediaRevision: policy.exactMediaRevision,
      mediaPath: policy.exactMediaPath,
      mediaSha256: policy.exactMediaSha256,
      mediaBytes: policy.exactSourceBytes,
      mediaContentType: "video/webm",
      durationMs: policy.exactSourceDurationMs,
      hasAudioStream: true,
      verificationSource: "trusted_tongs_storage_readback",
      probeImplementation: "tongs:certified-canonical-readback",
    },
  });
  const calls: string[] = [];
  process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "assemblyai";
  process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = "fixture-assemblyai-key";
  process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON = "{}";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: USER_ID });
    if (url.includes("/rest/v1/workspaces?id=eq.")) return Response.json([{ org_id: ORG_ID }]);
    if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) {
      return Response.json([{ decision_type: "ALLOW", reason_code: null }]);
    }
    if (url.endsWith("/rest/v1/rpc/accept_quote")) {
      calls.push("accept_quote");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("content-profile"), "tongs");
      assert.equal(headers.get("authorization"), "Bearer fixture-user-token");
      const acceptanceBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      assert.match(String(acceptanceBody.p_acceptance_id), /^[0-9a-f-]{36}$/i);
      assert.deepEqual({ ...acceptanceBody, p_acceptance_id: "<uuid>" }, {
        p_quote_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        p_acceptance_id: "<uuid>",
        p_acceptance_key: "hammer:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:accepted",
        p_quote_hash: "c".repeat(64),
      });
      return Response.json({ accepted: true });
    }
    if (url.endsWith("/.netlify/functions/hammer-transcription-background")) {
      calls.push("background");
      return new Response(null, { status: 202 });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const response = await createNetlifyHammerFunction({
      runtimeConfig: runtimeConfig({
        supabaseUrl: "https://fixture.supabase.co",
        supabaseServiceRoleKey: "fixture-service-key",
        supabaseRpcKey: "fixture-anon-key",
      }),
      hammerAssemblyAiExecutionMode: "enqueue",
      diagnosticCapacityEvidenceResolver: async () => currentCapacityEvidence(),
    })(request("/api/hammer/prep/transcript", {
      workspace_id: WORKSPACE_ID,
      workpiece_id: policy.exactWorkpieceId,
      media_kind: "recording_video",
      canonical_workpiece_path: policy.exactMediaPath,
      mime_type: "video/webm",
      spending_acceptance: {
        quote_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        operation_id: "hammer-assemblyai:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        quote_hash: "c".repeat(64),
        request_fingerprint: requestFingerprint,
      },
    }), { deploy: { context: "production" } });

    assert.equal(response.status, 202);
    assert.deepEqual(calls, ["accept_quote", "background"]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProvider == null) delete process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
    else process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = originalProvider;
    if (originalCredential == null) delete process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
    else process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = originalCredential;
    if (originalCapacity == null) delete process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON;
    else process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON = originalCapacity;
  }
});

test("background Hammer execution uses trusted Netlify CONTEXT when deploy metadata is absent", async () => {
  const originalContext = process.env.CONTEXT;
  const originalNetlify = process.env.NETLIFY;
  process.env.CONTEXT = "production";
  process.env.NETLIFY = "true";
  try {
    const response = await createNetlifyHammerFunction({
      hammerAssemblyAiExecutionMode: "background",
      runtimeConfig: runtimeConfig(),
    })(request("/api/hammer/prep/transcript", {
      workspace_id: WORKSPACE_ID,
      workpiece_id: WORKPIECE_ID,
      media_kind: "recording_video",
      canonical_workpiece_path: "tongs://fixture/canonical-recording",
    }, false));
    assert.equal(response.status, 401);
    const payload = await response.json() as { error?: { code?: string } };
    assert.equal(payload.error?.code, "AUTH_REQUIRED");
  } finally {
    if (originalContext == null) delete process.env.CONTEXT;
    else process.env.CONTEXT = originalContext;
    if (originalNetlify == null) delete process.env.NETLIFY;
    else process.env.NETLIFY = originalNetlify;
  }
});


test("missing Hammer provider configuration remains a server failure before invalid payload validation", async () => {
  const originalProvider = process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
  process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "openai";
  try {
    const unconfigured = createNetlifyHammerFunction({
      runtimeConfig: runtimeConfig({ textApiKey: null, apiKey: null }),
    });
    const configured = createNetlifyHammerFunction({ runtimeConfig: runtimeConfig() });
    const invalidPayload = { spending_acceptance: { quote_id: "invalid-for-prep" } };
    const missing = await unconfigured(request("/api/hammer/prep/transcript", invalidPayload));
    assert.equal(missing.status, 500);
    assert.equal((await missing.json() as { error?: { code?: string } }).error?.code, "SERVER_NOT_CONFIGURED");
    const invalid = await configured(request("/api/hammer/prep/transcript", invalidPayload));
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json() as { error?: { code?: string } }).error?.code, "INVALID_REQUEST");
  } finally {
    if (originalProvider == null) delete process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
    else process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = originalProvider;
  }
});

test("background Hammer receipt RPC selects the tongs schema", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.TONGS_SUPABASE_URL;
  const originalKey = process.env.TONGS_SERVICE_ROLE_KEY;
  const receiptHeaders: Headers[] = [];
  const receiptStages: Array<{ p_stage: string; p_failure_code: string | null }> = [];
  const envNames = ["OPENAI_TEXT_API_KEY", "FORGE_HAMMER_TRANSCRIPTION_PROVIDER"] as const;
  const savedEnv = new Map(envNames.map((name) => [name, process.env[name]]));
  // The background module captures its execution config at module evaluation.
  process.env.OPENAI_TEXT_API_KEY = "fixture-provider-key";
  process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "openai";
  process.env.TONGS_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.TONGS_SERVICE_ROLE_KEY = "fixture-service-role-key";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/rest/v1/rpc/record_hammer_transcription_preoperation_receipt")) {
      receiptHeaders.push(new Headers(init?.headers));
      receiptStages.push(JSON.parse(String(init?.body)));
      return Response.json({ stage: "background_started", replay: false });
    }
    throw new Error("fixture stops after receipt boundary");
  }) as typeof fetch;

  try {
    // A distinct module instance reads the supported fixture configuration;
    // the earlier static import deliberately retains its own runtime state.
    const configuredModule = new URL("../netlify/functions/hammer-transcription-background.ts", import.meta.url);
    configuredModule.searchParams.set("fixture", "configured-receipt");
    const { default: configuredBackground } = await import(configuredModule.href);
    await assert.rejects(() => configuredBackground(new Request(
      "https://fixture.invalid/.netlify/functions/hammer-transcription-background",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          spending_acceptance: {
            quote_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            operation_id: "hammer-assemblyai:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            request_fingerprint: "c".repeat(64),
          },
        }),
      },
    ), {} as never), /Hammer transcription background execution failed \(400\)\./);
    assert.deepEqual(receiptStages.map((receipt) => [receipt.p_stage, receipt.p_failure_code]), [
      ["background_started", null],
      ["pre_admission_failed", "INVALID_REQUEST"],
    ]);
    assert.equal(receiptHeaders.length, 2);
    for (const headers of receiptHeaders) {
      assert.equal(headers.get("content-profile"), "tongs");
      assert.equal(headers.get("accept-profile"), "tongs");
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const name of envNames) {
      const value = savedEnv.get(name);
      if (value == null) delete process.env[name];
      else process.env[name] = value;
    }
    if (originalUrl == null) delete process.env.TONGS_SUPABASE_URL;
    else process.env.TONGS_SUPABASE_URL = originalUrl;
    if (originalKey == null) delete process.env.TONGS_SERVICE_ROLE_KEY;
    else process.env.TONGS_SERVICE_ROLE_KEY = originalKey;
  }
});

test("production transcript prep reaches the paid Hammer authority boundary", async () => {
  const response = await createNetlifyHammerFunction({ runtimeConfig: runtimeConfig() })(
    request("/api/hammer/prep/transcript", {
      workspace_id: WORKSPACE_ID,
      workpiece_id: WORKPIECE_ID,
      media_kind: "recording_video",
      canonical_workpiece_path: "tongs://fixture/canonical-recording",
    }, false),
    { deploy: { context: "production" } },
  );
  assert.equal(response.status, 401);
  const payload = await response.json() as { error?: { code?: string } };
  assert.notEqual(payload.error?.code, "not_found");
  assert.notEqual(payload.error?.code, "paid_execution_unavailable");
});

test("AssemblyAI quote preparation never reads the 120 MB canonical object or calls the provider", async () => {
  const originalFetch = globalThis.fetch;
  const originalProvider = process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
  const originalCredential = process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
  const originalCapacity = process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON;
  const fetchedUrls: string[] = [];
  let providerCalls = 0;
  process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "assemblyai";
  process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = "fixture-assemblyai-key";
  process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON = "{}";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    fetchedUrls.push(url);
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: USER_ID });
    if (url.includes("/rest/v1/workspaces?id=eq.")) return Response.json([{ org_id: ORG_ID }]);
    if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) {
      return Response.json([{ decision_type: "ALLOW", reason_code: null }]);
    }
    if (url.includes("/rest/v1/hammer_transcription_operations?")) return Response.json([]);
    if (url.endsWith("/rest/v1/rpc/read_hammer_transcription_recovery")) {
      return Response.json(null);
    }
    if (url.includes("api.assemblyai.com")) {
      providerCalls += 1;
      throw new Error("provider must not run during quote preparation");
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  try {
    const response = await createNetlifyHammerFunction({
      runtimeConfig: runtimeConfig({
        supabaseUrl: "https://fixture.supabase.co",
        supabaseServiceRoleKey: "fixture-service-key",
        supabaseRpcKey: "fixture-anon-key",
      }),
      openAiTextGate: {
        rpc: async (name: string) => {
          assert.equal(name, "create_hammer_first_transcription_quote");
          return { data: {
            quote_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            operation_id: "hammer-assemblyai:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            quote_hash: "c".repeat(64),
            request_fingerprint: "d".repeat(64),
            customer_credit_units: 0,
            maximum_customer_charge_micros: 0,
            reference_customer_credit_units: 12,
            funding_source: "owner_budget",
            funding_eligible: true,
            funding_label: "Owner-sponsored certification; customer charge is 0 Credits.",
            expires_at: "2026-10-30T00:00:00Z",
            accepted: false,
          }, error: null };
        },
      },
      diagnosticCapacityEvidenceResolver: async () => currentCapacityEvidence(),
    })(request("/api/hammer/prep/transcript", {
      workspace_id: WORKSPACE_ID,
      workpiece_id: HAMMER_ASSEMBLYAI_FIRST_OPERATION_POLICY.exactWorkpieceId,
      media_kind: "recording_video",
      canonical_workpiece_path: HAMMER_ASSEMBLYAI_FIRST_OPERATION_POLICY.exactMediaPath,
      mime_type: "video/webm",
    }), { deploy: { context: "production" } });
    assert.equal(response.status, 409);
    const payload = await response.json() as { error?: { code?: string }; billing_quote?: { reference_credit_units?: number } };
    assert.equal(payload.error?.code, "transcription_spending_confirmation_required");
    assert.equal(payload.billing_quote?.reference_credit_units, 12);
    assert.equal(fetchedUrls.some((url) => url.includes("/tongs/workpieces/") && url.includes("/read-file?")), false);
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProvider == null) delete process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
    else process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = originalProvider;
    if (originalCredential == null) delete process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
    else process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = originalCredential;
    if (originalCapacity == null) delete process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON;
    else process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON = originalCapacity;
  }
});

test("a reload hydrates the persisted AssemblyAI transcript before quote preparation", async () => {
  const policy = HAMMER_ASSEMBLYAI_FIRST_OPERATION_POLICY;
  const originalFetch = globalThis.fetch;
  const originalProvider = process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
  const originalCredential = process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
  let quoteCalls = 0;
  let providerCalls = 0;
  process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "assemblyai";
  process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = "fixture-assemblyai-key";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: USER_ID });
    if (url.includes("/rest/v1/workspaces?id=eq.")) return Response.json([{ org_id: ORG_ID }]);
    if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) {
      return Response.json([{ decision_type: "ALLOW", reason_code: null }]);
    }
    if (url.includes("/rest/v1/hammer_transcription_operations?")) {
      return Response.json([{
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        canonical_transcript_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }]);
    }
    if (url.includes("/rest/v1/hammer_canonical_transcripts_v2?")) {
      return Response.json([{
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        persisted_at: "2026-11-05T23:45:00.000Z",
        transcript_json: {
        schema: "forge.hammer.canonical-transcript.v2",
        schema_version: "2",
        provider: {
          provider: "assemblyai",
          model: "universal-3-5-pro",
          provider_request_id: "provider-request-1",
          speaker_labels: true,
        },
        text: "Persisted words survive reload.",
        segments: [{ id: "segment-1", start_ms: 5320, end_ms: 8100, speaker: "A", text: "Persisted words survive reload." }],
        },
      }]);
    }
    if (url.includes("api.assemblyai.com")) {
      providerCalls += 1;
      throw new Error("provider must not run during persisted hydration");
    }
    return originalFetch(input);
  }) as typeof fetch;
  try {
    const response = await createNetlifyHammerFunction({
      runtimeConfig: runtimeConfig({
        supabaseUrl: "https://fixture.supabase.co",
        supabaseServiceRoleKey: "fixture-service-key",
        supabaseRpcKey: "fixture-anon-key",
      }),
      openAiTextGate: {
        rpc: async () => {
          quoteCalls += 1;
          throw new Error("quote preparation must not run after canonical persistence");
        },
      },
      diagnosticCapacityEvidenceResolver: async () => currentCapacityEvidence(),
    })(request("/api/hammer/prep/transcript", {
      workspace_id: WORKSPACE_ID,
      workpiece_id: policy.exactWorkpieceId,
      media_kind: "recording_video",
      canonical_workpiece_path: policy.exactMediaPath,
      mime_type: "video/webm",
    }), { deploy: { context: "production" } });
    assert.equal(response.status, 200);
    const payload = await response.json() as {
      data?: {
        provider_request_id?: string;
        canonical_transcript_id?: string;
        prepared_at?: string;
        text?: string;
        segments?: Array<{ start?: number; speaker?: string }>;
      };
      billing_receipt?: { settlement_state?: string };
    };
    assert.equal(payload.data?.provider_request_id, "provider-request-1");
    assert.equal(payload.data?.canonical_transcript_id, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    assert.equal(payload.data?.prepared_at, "2026-11-05T23:45:00.000Z");
    assert.equal(payload.data?.text, "Persisted words survive reload.");
    assert.equal(payload.data?.segments?.[0]?.start, 5.32);
    assert.equal(payload.data?.segments?.[0]?.speaker, "A");
    assert.equal(payload.billing_receipt?.settlement_state, "completed");
    assert.equal(quoteCalls, 0);
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProvider == null) delete process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
    else process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = originalProvider;
    if (originalCredential == null) delete process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
    else process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = originalCredential;
  }
});

test("a terminal pre-admission receipt permits a later explicit request to receive a fresh quote", async () => {
  const policy = HAMMER_ASSEMBLYAI_FIRST_OPERATION_POLICY;
  const originalFetch = globalThis.fetch;
  const originalProvider = process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
  const originalCredential = process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
  const originalCapacity = process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON;
  let providerCalls = 0;
  let quoteCalls = 0;
  process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = "assemblyai";
  process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = "fixture-assemblyai-key";
  process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON = "{}";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: USER_ID });
    if (url.includes("/rest/v1/workspaces?id=eq.")) return Response.json([{ org_id: ORG_ID }]);
    if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) {
      return Response.json([{ decision_type: "ALLOW", reason_code: null }]);
    }
    if (url.includes("/rest/v1/hammer_transcription_operations?")) return Response.json([]);
    if (url.endsWith("/rest/v1/rpc/read_hammer_transcription_recovery")) {
      return Response.json({
        quote_id: "11111111-1111-4111-8111-111111111111",
        operation_id: "hammer-assemblyai:22222222-2222-4222-8222-222222222222",
        quote_hash: "a".repeat(64),
        request_fingerprint: fingerprintHammerAssemblyAiRequest({
          workspaceId: WORKSPACE_ID,
          workpieceId: policy.exactWorkpieceId,
          canonicalRecordingId: policy.exactCanonicalRecordingId,
          recordingRevisionId: policy.exactRecordingRevisionId,
          source: {
            schema: "forge.hammer.transcription-source-authority.v1",
            completionId: policy.exactCompletionId,
            mediaRevision: policy.exactMediaRevision,
            mediaPath: policy.exactMediaPath,
            mediaSha256: policy.exactMediaSha256,
            mediaBytes: policy.exactSourceBytes,
            mediaContentType: "video/webm",
            durationMs: policy.exactSourceDurationMs,
            hasAudioStream: true,
            verificationSource: "trusted_tongs_storage_readback",
            probeImplementation: "tongs:certified-canonical-readback",
          },
        }),
        state: "pending",
      });
    }
    if (url.includes("/rest/v1/customer_spending_quotes?") && url.includes("select=expires_at")) {
      return Response.json([{ expires_at: "2026-11-03T19:39:22.83544Z" }]);
    }
    if (url.includes("api.assemblyai.com")) {
      providerCalls += 1;
      throw new Error("provider must not run during quote preparation");
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  try {
    const response = await createNetlifyHammerFunction({
      runtimeConfig: runtimeConfig({
        supabaseUrl: "https://fixture.supabase.co",
        supabaseServiceRoleKey: "fixture-service-key",
        supabaseRpcKey: "fixture-anon-key",
      }),
      openAiTextGate: {
        rpc: async (name: string) => {
          assert.equal(name, "create_hammer_first_transcription_quote");
          quoteCalls += 1;
          return { data: {
            quote_id: "33333333-3333-4333-8333-333333333333",
            operation_id: "hammer-assemblyai:44444444-4444-4444-8444-444444444444",
            quote_hash: "c".repeat(64),
            request_fingerprint: "d".repeat(64),
            customer_credit_units: 0,
            maximum_customer_charge_micros: 0,
            reference_customer_credit_units: 12,
            funding_source: "owner_budget",
            funding_eligible: true,
            funding_label: "Owner-sponsored certification; customer charge is 0 Credits.",
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            accepted: false,
          }, error: null };
        },
      },
      diagnosticCapacityEvidenceResolver: async () => currentCapacityEvidence(),
    })(request("/api/hammer/prep/transcript", {
      workspace_id: WORKSPACE_ID,
      workpiece_id: policy.exactWorkpieceId,
      media_kind: "recording_video",
      canonical_workpiece_path: policy.exactMediaPath,
      mime_type: "video/webm",
    }), { deploy: { context: "production" } });
    assert.equal(response.status, 409);
    const payload = await response.json() as { error?: { code?: string }; billing_quote?: { quote_id?: string } };
    assert.equal(payload.error?.code, "transcription_spending_confirmation_required");
    assert.equal(payload.billing_quote?.quote_id, "33333333-3333-4333-8333-333333333333");
    assert.equal(quoteCalls, 1);
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProvider == null) delete process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER;
    else process.env.FORGE_HAMMER_TRANSCRIPTION_PROVIDER = originalProvider;
    if (originalCredential == null) delete process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY;
    else process.env.FORGE_HAMMER_ASSEMBLYAI_API_KEY = originalCredential;
    if (originalCapacity == null) delete process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON;
    else process.env.FORGE_HAMMER_ASSEMBLYAI_CAPACITY_EVIDENCE_JSON = originalCapacity;
  }
});

test("production transcript prep reads canonical media through the deployed same-origin Tongs route", async () => {
  const originalFetch = globalThis.fetch;
  const fetchedUrls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    fetchedUrls.push(url);
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: USER_ID });
    if (url.includes("/rest/v1/workspaces?id=eq.")) return Response.json([{ org_id: ORG_ID }]);
    if (url.endsWith("/rest/v1/rpc/resolve_ai_access_policy")) {
      return Response.json([{ decision_type: "ALLOW", reason_code: null }]);
    }
    if (url.startsWith("https://fixture.invalid/tongs/workpieces/") && url.includes("/read-file?")) {
      return Response.json({ ok: true, exists: false }, { status: 404 });
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  try {
    const response = await createNetlifyHammerFunction({
      runtimeConfig: runtimeConfig({
        supabaseUrl: "https://fixture.supabase.co",
        supabaseServiceRoleKey: "fixture-service-key",
        supabaseRpcKey: "fixture-anon-key",
      }),
    })(request("/api/hammer/prep/transcript", {
      workspace_id: WORKSPACE_ID,
      workpiece_id: WORKPIECE_ID,
      media_kind: "recording_video",
      canonical_workpiece_path: "recordings/episode.webm",
      mime_type: "video/webm",
    }), { deploy: { context: "production" } });
    const payload = await response.json() as { error?: { code?: string; message?: string } };
    assert.equal(response.status, 404);
    assert.equal(payload.error?.code, "MEDIA_READ_FAILED");
    assert.equal(payload.error?.message, "Hammer could not read canonical workpiece media.");
    assert.equal(
      fetchedUrls.some((url) => url.startsWith("https://fixture.invalid/tongs/workpieces/")),
      true,
    );
    assert.equal(
      fetchedUrls.some((url) => url.startsWith("https://fixture.supabase.co/tongs/")),
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("production handler 404 remains distinct from a routed canonical-media 404", async () => {
  const response = await createNetlifyHammerFunction({ runtimeConfig: runtimeConfig() })(
    request("/api/hammer/not-a-route", {}),
    { deploy: { context: "production" } },
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { ok: false, error: { code: "not_found" } });
});

test("local and production transports use the same unauthorized Hammer contract without service work", async () => {
  const options = { runtimeConfig: runtimeConfig() };
  const input = request(HAMMER_PRODUCTION_TEXT_ROUTES[0], cleanupBody(), false);
  const [local, production] = await Promise.all([
    localResponse(options, input.clone()),
    createNetlifyHammerFunction(options)(input.clone(), { deploy: { context: "deploy-preview" } }),
  ]);
  assert.equal(production.status, 401);
  assert.equal(production.status, local.status);
  assert.deepEqual(await production.json(), await local.json());
});

test("production Hammer transport preserves operation identity and halt authority before provider execution", async () => {
  const fixtureFetch = installSupabaseFixtureFetch();
  const gateCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const options: HammerPrepMiddlewareOptions = {
    runtimeConfig: runtimeConfig({
      supabaseUrl: "https://fixture.supabase.co",
      supabaseServiceRoleKey: "fixture-service-key",
      supabaseRpcKey: "fixture-anon-key",
    }),
    openAiTextGate: {
      rpc: async (name: string, args: Record<string, unknown>) => {
        gateCalls.push({ name, args });
        if (name === "resolve_openai_text_model_for_funding_quote") {
          return { data: MODEL_SELECTION, error: null };
        }
        if (name === "resolve_owner_openai_text_canary_eligibility") {
          return { data: {
            eligible: false,
            financial_environment: "test",
            route_code: "hammer.transcript_cleanup",
            model: MODEL_SELECTION.runtime_model_id,
          }, error: null };
        }
        if (name === "read_openai_execution_requirement") {
          return { data: { mode: "halt_new" }, error: null };
        }
        if (name === "read_existing_openai_text_funding_handle") {
          return { data: null, error: null };
        }
        return { data: null, error: { message: `unexpected RPC: ${name}` } };
      },
    },
    openAiProviderFetch: async () => {
      throw new Error("provider execution must remain halted");
    },
  };
  const handler = createNetlifyHammerFunction(options);
  try {
    for (const [pathname, body] of [
      [HAMMER_PRODUCTION_TEXT_ROUTES[0], cleanupBody()],
      [HAMMER_PRODUCTION_TEXT_ROUTES[1], shortsBody],
      [HAMMER_PRODUCTION_TEXT_ROUTES[1], { ...shortsBody }],
    ] as const) {
      const response = await handler(request(pathname, body), { deploy: { context: "production" } });
      const payload = await response.json();
      assert.equal(response.status, 423);
      assert.equal(payload.error.code, "paid_execution_halted");
      assert.deepEqual(Object.keys(payload.error).sort(), ["code", "message"]);
    }
    assert.equal(fixtureFetch.providerCalls(), 0);
    const ownerEligibility = gateCalls.filter((call) => call.name === "resolve_owner_openai_text_canary_eligibility");
    assert.deepEqual(ownerEligibility.map((call) => call.args), [{
      p_user_id: USER_ID,
      p_workspace_id: WORKSPACE_ID,
      p_route_code: "hammer.transcript_cleanup",
      p_model: MODEL_SELECTION.runtime_model_id,
    }]);
    const requirements = gateCalls.filter((call) => call.name === "read_openai_execution_requirement");
    assert.equal(requirements.length, 3);
    const existing = gateCalls.filter((call) => call.name === "read_existing_openai_text_funding_handle");
    assert.equal(existing.length, 3);
    const shortsIdentity = await buildHammerShortsPaidRequestIdentity(shortsBody, "gpt-5.3");
    assert.deepEqual(
      existing.slice(1).map((call) => ({
        operationId: call.args.p_operation_id,
        fingerprint: call.args.p_request_fingerprint,
      })),
      [
        { operationId: shortsBody.operation_id, fingerprint: shortsIdentity.operationFingerprint },
        { operationId: shortsBody.operation_id, fingerprint: shortsIdentity.operationFingerprint },
      ],
    );
  } finally {
    fixtureFetch.restore();
  }
});

test("production Shorts fails closed when required funding resolves without a paid handle", async () => {
  const fixtureFetch = installNullFundingShortsFixtureFetch();
  let providerCalls = 0;
  const handler = createNetlifyHammerFunction({
    runtimeConfig: runtimeConfig({
      supabaseUrl: "https://fixture.supabase.co",
      supabaseServiceRoleKey: "fixture-service-key",
      supabaseRpcKey: "fixture-anon-key",
    }),
    openAiTextGate: {
      rpc: async (name: string) => {
        if (name === "read_openai_execution_requirement") {
          return { data: { mode: "inactive" }, error: null };
        }
        if (name === "read_existing_openai_text_funding_handle") {
          return { data: null, error: null };
        }
        return { data: null, error: { message: `unexpected RPC: ${name}` } };
      },
    },
    openAiProviderFetch: async () => {
      providerCalls += 1;
      throw new Error("provider execution must remain halted");
    },
  });
  try {
    const response = await handler(request(HAMMER_PRODUCTION_TEXT_ROUTES[1], shortsBody), {
      deploy: { context: "production" },
    });
    const payload = await response.json();
    assert.equal(providerCalls, 0);
    assert.deepEqual(fixtureFetch.domainCalls(), []);
    assert.equal(response.status, 403);
    assert.equal(payload.error.code, "funding_context_required");
    assert.deepEqual(Object.keys(payload.error).sort(), ["code", "message"]);
  } finally {
    fixtureFetch.restore();
  }
});

test("missing production paid authority cannot fall through to a provider", async () => {
  const fixtureFetch = installSupabaseFixtureFetch();
  let providerCalls = 0;
  const handler = createNetlifyHammerFunction({
    runtimeConfig: runtimeConfig({
      supabaseUrl: "https://fixture.supabase.co",
      supabaseRpcKey: "fixture-anon-key",
    }),
    openAiProviderFetch: async () => {
      providerCalls += 1;
      throw new Error("provider execution must not occur");
    },
  });
  try {
    const response = await handler(request(HAMMER_PRODUCTION_TEXT_ROUTES[0], cleanupBody()), {
      deploy: { context: "production" },
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, "paid_execution_unavailable");
    assert.equal(providerCalls, 0);
    assert.equal(fixtureFetch.providerCalls(), 0);
  } finally {
    fixtureFetch.restore();
  }
});

test("an unavailable stored cleanup model stops before quote, reservation, or provider execution", async () => {
  const fixtureFetch = installSupabaseFixtureFetch();
  const gateCalls: string[] = [];
  let providerCalls = 0;
  const handler = createNetlifyHammerFunction({
    runtimeConfig: runtimeConfig({
      supabaseUrl: "https://fixture.supabase.co",
      supabaseServiceRoleKey: "fixture-service-key",
      supabaseRpcKey: "fixture-anon-key",
    }),
    openAiTextGate: {
      rpc: async (name: string) => {
        gateCalls.push(name);
        return { data: null, error: { message: "model_selection_unavailable: selected model is no longer available" } };
      },
    },
    openAiProviderFetch: async () => {
      providerCalls += 1;
      throw new Error("provider execution must not occur");
    },
  });
  try {
    const response = await handler(request(HAMMER_PRODUCTION_TEXT_ROUTES[0], cleanupBody()), {
      deploy: { context: "production" },
    });
    const payload = await response.json();
    assert.equal(response.status, 503);
    assert.equal(payload.error.code, "model_selection_unavailable");
    assert.match(payload.error.message, /Select another model in AI Controls/);
    assert.deepEqual(gateCalls, ["resolve_openai_text_model_for_funding_quote"]);
    assert.equal(providerCalls, 0);
    assert.equal(fixtureFetch.providerCalls(), 0);
  } finally {
    fixtureFetch.restore();
  }
});

test("missing production pricing authority fails closed before provider execution", async () => {
  const fixtureFetch = installSupabaseFixtureFetch();
  let providerCalls = 0;
  const handler = createNetlifyHammerFunction({
    runtimeConfig: runtimeConfig({
      supabaseUrl: "https://fixture.supabase.co",
      supabaseServiceRoleKey: "fixture-service-key",
      supabaseRpcKey: "fixture-anon-key",
    }),
    openAiTextGate: {
      rpc: async (name: string) => {
        if (name === "read_openai_execution_requirement") return { data: { mode: "enforce" }, error: null };
        if (name === "read_existing_openai_text_funding_handle") return { data: null, error: null };
        return { data: null, error: { message: "pricing_not_configured" } };
      },
    },
    openAiProviderFetch: async () => {
      providerCalls += 1;
      throw new Error("provider execution must not occur");
    },
  });
  try {
    const response = await handler(request(HAMMER_PRODUCTION_TEXT_ROUTES[0], cleanupBody()), {
      deploy: { context: "production" },
    });
    const payload = await response.json();
    assert.equal(response.status, 503);
    assert.equal(payload.error.code, "pricing_not_configured");
    assert.deepEqual(Object.keys(payload.error).sort(), ["code", "message"]);
    assert.equal(providerCalls, 0);
    assert.equal(fixtureFetch.providerCalls(), 0);
  } finally {
    fixtureFetch.restore();
  }
});

test("the deployed Hammer function rejects routes outside its explicit allowlist", async () => {
  const response = await hammerPaid(request("/api/quench/metadata/assist", {}), {
    deploy: { context: "deploy-preview" },
  });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, "not_found");
});
