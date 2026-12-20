import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { disposableAnvilAssets } from "../scripts/browser-anvil-assets.mts";
import { createAnvilSourceMiddleware } from "../scripts/mw-anvil-source.ts";

const candidate = execFileSync("git", ["rev-parse", "HEAD"]).toString().trim();
test("disposable mirror rejects a missing or mismatched candidate", () => {
  for (const invalid of ["", "HEAD", "0".repeat(40)]) assert.throws(() => disposableAnvilAssets(invalid));
});

test("disposable mirror serves the real entry and leaves unmatched paths guarded", async t => {
  const serve = disposableAnvilAssets(candidate);
  const guard = process.platform === "linux" ? createAnvilSourceMiddleware({ allowedRoots: [] }) : null;
  const server = createServer((req, res) => {
    const unmatched = () => { res.writeHead(404).end(); };
    serve(req, res, () => guard ? void guard(req, res, unmatched) : unmatched());
  });
  t.after(async () => {
    server.closeAllConnections();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    await guard?.dispose();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const base = "http://127.0.0.1:" + address.port + "/anvil/";
  const html = await fetch(base + "teleprompter_pro.html?fixture=1");
  assert.equal(html.status, 200);
  assert.match(await html.text(), /__forge-browser\/docx-excluded\.js/);
  const { entry } = await (await fetch(base + "manifest.json")).json() as { entry: string };
  assert.equal(entry, "./index.js");
  const script = await fetch(base + entry);
  assert.match(script.headers.get("content-type") ?? "", /javascript/);
  const expected = execFileSync("git", ["show", candidate + ":apps/nursery/public/anvil/index.js"], {maxBuffer: 8388608});
  assert.deepEqual(Buffer.from(await script.arrayBuffer()), expected);
  const head = await fetch(base + "index.js", {method:"HEAD"});
  assert.equal(head.headers.get("content-length"), String(expected.length));
  assert.equal(await head.text(), "");
  assert.equal((await fetch(base + "index.js", {method:"POST"})).status, 405);
  for (const name of ["index.js.map","%69ndex.js","other.js","forge-config.js"]) {
    assert.equal((await fetch(base + name)).status, guard ? 503 : 404);
  }
});
