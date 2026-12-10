import test from "node:test";
import assert from "node:assert/strict";
import {
  clearOpenAiTextExecutionAdapterForTests,
  executeOpenAiTextTransport,
  installOpenAiTextExecutionAdapter,
  OPENAI_TEXT_ROUTE_CODES,
} from "../dist/providers/openai-text-paid-boundary.js";
import { listOpenAiTextRouteContracts } from "../dist/providers/openai-text-route-contracts.js";
import { executeOpenAiTranscriptionTransport } from "../dist/providers/openai-transcription-paid-boundary.js";

process.env.NODE_ENV = "test";

test("audio modes never permit an unfunded legacy callback", async () => {
  let spent = 0;
  for (const mode of ["inactive", "shadow", "enforce", "halt_new"]) {
    await assert.rejects(executeOpenAiTranscriptionTransport({ mode, executeLegacy: async () => { spent++; } }), /funding_context_required/);
    if (mode !== "halt_new") {
      assert.equal(await executeOpenAiTranscriptionTransport({ mode, executeLegacy: async () => { spent++; }, coordinatedExecution: async () => "funded" }), "funded");
    }
  }
  assert.equal(spent, 0);
});

test("every inventoried caller route has an exact immutable cost-policy identity", () => {
  const contracts = listOpenAiTextRouteContracts();
  assert.deepEqual(contracts.map((contract) => contract.routeCode).sort(), [...OPENAI_TEXT_ROUTE_CODES].sort());
  assert.ok(contracts.every((contract) => /^[0-9a-f-]{36}$/.test(contract.costPolicyRevisionId)));
  assert.ok(contracts.every((contract) => contract.activationReady === false));
});

test("every rollout mode denies unfunded legacy transport", async () => {
  clearOpenAiTextExecutionAdapterForTests();
  let calls = 0;
  for (const mode of ["inactive", "shadow", "enforce", "halt_new"]) {
    await assert.rejects(executeOpenAiTextTransport({routeCode: "hearth.chat_completion", mode,
      executeLegacy: async () => { calls++; return "unfunded"; }}), /funding_context_required/);
  }
  assert.equal(calls, 0);
});

test("enforced mode routes all paid transports through the installed server adapter", async () => {
  clearOpenAiTextExecutionAdapterForTests();
  const routes = [];
  const adapter = {
    async execute(request) {
      routes.push(request.routeCode);
      return `coordinated:${request.routeCode}`;
    },
  };
  installOpenAiTextExecutionAdapter(adapter);
  for (const routeCode of OPENAI_TEXT_ROUTE_CODES) {
    const value = await executeOpenAiTextTransport({ routeCode, mode: "enforce", executeLegacy: async () => "legacy" });
    assert.equal(value, `coordinated:${routeCode}`);
  }
  assert.deepEqual(routes, [...OPENAI_TEXT_ROUTE_CODES]);
  assert.throws(() => installOpenAiTextExecutionAdapter({ execute: adapter.execute }), /already_installed/);
  clearOpenAiTextExecutionAdapterForTests();
});

test("enforced mode fails closed when request-scoped funding is unavailable", async () => {
  clearOpenAiTextExecutionAdapterForTests();
  let legacyCalls = 0;
  await assert.rejects(() => executeOpenAiTextTransport({
    routeCode: "quench.metadata",
    mode: "enforce",
    executeLegacy: async () => { legacyCalls += 1; return "legacy"; },
  }), /funding_context_required/);
  assert.equal(legacyCalls, 0);
});
