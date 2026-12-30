import assert from "node:assert/strict";
import test from "node:test";
import { ordinaryDev } from "../scripts/anvil-dev-worker.mjs";

const args = ["--configLoader", "runner"];
test("only the ordinary loopback dev command can use the local ASR image", () => {
  assert.equal(ordinaryDev(args, {}), true);
  assert.equal(ordinaryDev(args, { FORGE_VITE_PORT: "5173", FORGE_VITE_HOST: "127.0.0.1" }), true);
  for (const env of [{ CI: "true" }, { NETLIFY: "true" }, { FORGE_BROWSER_SUPABASE_WORKDIR: "fixture" },
    { FORGE_VITE_PORT: "5174" }, { FORGE_VITE_HOST: "0.0.0.0" }]) {
    assert.equal(ordinaryDev(args, env), false);
  }
  for (const other of [["build", ...args], ["preview"], [...args, "--host"], [...args, "--port", "5174"]]) {
    assert.equal(ordinaryDev(other, {}), false);
  }
});
