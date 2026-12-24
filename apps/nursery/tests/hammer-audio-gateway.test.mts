import assert from "node:assert/strict";
import test from "node:test";
import { hammerAudioGateway } from "../server/hammer-audio-gateway";

const config = { baseUrl: "https://worker.invalid", serviceToken: "disposable", callerId: "netlify" as const,
  timeoutMs: 1000, maxAttempts: 1, retryDelayMs: 0 };
const context = { origin: "https://app.invalid", authorization: null, userAuthorization: null };

test("audio gateway rejects unauthenticated edits and insecure worker URLs before dispatch", async () => {
  const request = new Request(context.origin, { method: "POST", body: "{}" });
  let calls = 0;
  const transport = async () => { calls++; return Response.json({}); };
  assert.equal((await hammerAudioGateway(request, config, context, transport)).status, 401);
  assert.equal((await hammerAudioGateway(request, { ...config, baseUrl: "http://worker.invalid" }, context, transport)).status, 503);
  assert.equal(calls, 0);
});

test("only a recognized Studio Rack probe establishes worker readiness", async () => {
  for (const [engine, expected] of [["other", 503], ["hammer-studio-rack", 200]] as const) {
    const response = await hammerAudioGateway(new Request(context.origin), config, context, async (input, init) => {
      assert.equal(input, config.baseUrl + "/render/studio-rack");
      assert.equal(init?.redirect, "error");
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer disposable");
      return Response.json({ engine });
    });
    assert.equal(response.status, expected);
  }
});
