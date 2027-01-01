// Local, opt-in timing study. Never launch this against a deployed site.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

const rounds = Number(process.argv[2] ?? 10);
const populated = process.argv.includes("--populated");
assert(Number.isInteger(rounds) && rounds >= 1 && rounds <= 50);
const root = new URL("../dist/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL(".vite/manifest.json", root)));
const assets = new Map();
const workspace = "11111111-1111-4111-8111-111111111111";
const user = { id: "33333333-3333-4333-8333-333333333333", email: "fixture@example.invalid",
  user_metadata: {}, app_metadata: {}, role: "authenticated" };
const stamp = "2026-12-01T12:00:00Z";
const episodes = Array.from({length:12}, (_,i) => ({
  id:"44444444-4444-4444-8444-" + String(i+1).padStart(12,"0"), workspace_id:workspace,
  label:"Interview " + (i+1), created_at:stamp, updated_at:stamp, recorded:true,
  recording_decision_status:"kept", canonical_recording:{id:"rec-"+i, status:"draft", media_bytes:96000,
    media_id:"audio-"+i, media_path:"recordings/take-"+i+".wav", media_content_type:"audio/wav"},
}));
const segments = Array.from({length:300}, (_,i)=>({segment_id:"seg-"+i, start_ms:i*2000,
  end_ms:(i+1)*2000, speaker_label:"Host", text:"Synthetic interview sentence " + i + "."}));
const snapshots = new Map(episodes.map(({id})=>[id,JSON.stringify({ok:true,data:{snapshot:{
  schema_version:1, state:{workspace_id:workspace,workpiece_id:id,updated_by:user.id,updated_at:stamp,
    last_opened_at:stamp,prep_status:"prepared",editor_session_path:"hammer/session/editor.json",
    transcript_artifact_path:"hammer/transcript.json"},
  structured_transcript:{path:"hammer/transcript.json",data:{schema_version:1,segments}},
}}})]));

// Add parsed JS with deterministic, varied literals. Keep the real modules
// untouched on disk. No new requests, network activity or product behavior.
function variant(source, scale) {
  const base = gzipSync(source);
  if (!scale) return { raw: source.length, gzip: base };
  let seed = 37, extra = "", gzip = base;
  const target = Math.ceil(base.length * (1 + scale));
  while (gzip.length < target) {
    const count = Math.max(1, Math.ceil((target - gzip.length) / 6));
    for (let i = 0; i < count; ++i) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      extra += "\nvoid " + seed + ";";
    }
    gzip = gzipSync(Buffer.concat([source, Buffer.from(extra)]));
  }
  return { raw: source.length + extra.length, gzip };
}
for (const name of ["index.html", ...readdirSync(new URL("assets/", root))
  .filter(name => /\.(js|css)$/.test(name)).map(name => "assets/" + name)]) {
  const source = readFileSync(new URL(name, root));
  const base = variant(source, 0);
  assets.set("/" + name, { base, source });
}
let stress = false;
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = assets.get(path.startsWith("/app/hammer") ? "/index.html" : path);
  if (req.method !== "GET" || !file) return res.writeHead(404).end();
  const bytes = stress && path.endsWith(".js") ? file.padded.gzip : file.base.gzip;
  res.writeHead(200, { "Content-Type": path.endsWith(".js") ? "text/javascript" :
    path.endsWith(".css") ? "text/css" : "text/html", "Content-Encoding": "gzip",
    "Content-Length": bytes.length, "Cache-Control": "no-store" }).end(bytes);
});

const graph = new Set();
function include(key) {
  if (graph.has(key)) return;
  graph.add(key);
  const item = manifest[key];
  if (item.file.endsWith(".js")) {
    const file = assets.get("/" + item.file);
    file.padded = variant(file.source, 0.12);
  }
  for (const child of item.imports ?? []) include(child);
}
for (const name of ["HammerStandalone","HammerEditor","Hammer"]) include("src/routes/" + name + ".tsx");
// Other lazy resources are outside the startup experiment.
for (const file of assets.values()) file.padded ??= file.base;
const browser = await chromium.launch({ args: ["--disable-background-networking"] });
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const samples = [];
const observed = new Map();
async function trial(editor, profile) {
  const reads = new Set();
  let readCount = 0;
  const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1440, height: 900 } });
  try {
    await context.routeWebSocket("**/*", socket => socket.close());
    await context.addInitScript(user => {
      localStorage.setItem("forge-auth", JSON.stringify({ access_token:"fixture",refresh_token:"fixture",
        expires_at:Math.floor(Date.now()/1000)+3600,user }));
    }, user);
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && (url.pathname.startsWith("/app/hammer") || url.pathname.startsWith("/assets/")))
        return route.continue();
      const path = url.pathname;
      if (populated && path.endsWith("/episodes")) return route.fulfill({json:{ok:true,data:{episodes}}});
      if (populated && path.endsWith("/hammer/state")) {
        const id = path.split("/").at(-3);
        if (!snapshots.has(id) || route.request().method() !== "GET" ||
            !path.includes("/workspaces/" + workspace + "/")) return route.abort();
        reads.add(id);
        readCount++;
        return route.fulfill({contentType:"application/json",body:snapshots.get(id)});
      }
      const json = path.endsWith("/rpc/list_my_workspace_access") ?
        [{workspace_id:workspace,workspace_name:"Test studio",source_type:"personal",role:"owner"}] :
        path.endsWith("/rpc/read_my_admission_onboarding") ? {admitted:true,effective_state:"admitted"} :
        path.endsWith("/auth/v1/user") ? user : path.endsWith("/rpc/is_platform_operator") ? false : [];
      return route.fulfill({json});
    });
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.setCacheDisabled",{cacheDisabled:true});
    await session.send("Network.emulateNetworkConditions", {offline:false,latency:profile.latency,
      downloadThroughput:profile.mbps*125000, uploadThroughput:125000});
    await session.send("Emulation.setCPUThrottlingRate",{rate:profile.cpu});
    const errors = [];
    page.on("pageerror", e => errors.push(e.name));
    await page.goto(origin + "/app/hammer" + (editor ? "/editor" : "") + "?workspace_id=" + workspace,
      {waitUntil:"commit"});
    const heading = editor ? "Choose a workpiece from the Hammer library" : "Project Library";
    // Sample every frame. Locator retries can alias load time by half a second.
    await page.waitForFunction(({workspace,heading,count}) =>
      document.querySelector('[aria-label="Hammer workspace"]')?.value === workspace &&
      (!count || document.querySelectorAll(".hammer-project-library__card-title").length === count &&
        [...document.querySelectorAll(".hammer-project-library__status")].filter(s=>s.textContent==="Ready").length===count) &&
      [...document.querySelectorAll("h2")].some(h => h.textContent === heading && h.getClientRects().length),
      {workspace,heading,count:populated ? episodes.length : 0}, {polling:"raf",timeout:20000});
    const result = await page.evaluate(async () => {
      const painted = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now()))));
      const ready = await painted();
      document.querySelector('[aria-label="Open Hammer menu"]').click();
      const menu = await painted();
      if (!document.querySelector('[aria-label="Hammer menu"]')) throw Error("Menu failed to open");
      const resources = performance.getEntriesByType("resource").filter(e =>
        /^\/assets\/.*\.(js|css)$/.test(new URL(e.name).pathname));
      return { ready: Math.round(ready), menu: Math.round(menu-ready),
        encoded: resources.reduce((sum,e)=>sum+e.encodedBodySize,0),
        files: resources.map(e => new URL(e.name).pathname) };
    });
    assert.deepEqual(errors, []);
    if (populated) {
      assert.equal(reads.size, episodes.length);
      assert.equal(readCount, episodes.length);
    }
    const {ready,menu,files} = result;
    assert.equal(files.some(f=>f.includes("/HammerWorkspaceEditor-") && f.endsWith(".js")),editor);
    const urls = [...new Set(files)].sort();
    if (!observed.has(editor)) {
      observed.set(editor, urls);
      console.log(editor ? "editor" : "library", JSON.stringify(urls));
    }
    assert.deepEqual(urls, observed.get(editor), "Inconsistent startup dependency set");
    const bytes = files.map(path => assets.get(path)[stress ? "padded" : "base"]);
    assert.equal(result.encoded, bytes.reduce((a,b)=>a+b.gzip.length,0), "Unexpected compressed response size");
    return {profile:profile.name, route:editor?"editor":"library",stress,ready,menu,readCount,
      requests:files.length, gzip:bytes.reduce((a,b)=>a+b.gzip.length,0), raw:bytes.reduce((a,b)=>a+b.raw,0)};
  } finally { await context.close(); }
}
try {
  console.log("Chromium",browser.version(), "rounds",rounds);
  for(const profile of [{name:"desktop",latency:40,mbps:10,cpu:1},{name:"constrained",latency:80,mbps:4,cpu:4}]){
    const routes = populated ? [false] : [false,true];
    for(let round=0;round<rounds;round++) for(const editor of routes) for(const padded of populated ? [false] : [false,true]){
      stress = !populated && round % 2 ? !padded : padded;
      const row = await trial(editor,profile);
      console.log(JSON.stringify(row));
      samples.push(row);
    }
  }
  for(const id of new Set(samples.map(x=>[x.profile,x.route,x.stress].join("/")))){
    const rows = samples.filter(x=>[x.profile,x.route,x.stress].join("/")===id);
    const rank = (key,q) => rows.map(x=>x[key]).sort((a,b)=>a-b)[Math.ceil(q*rows.length)-1];
    console.log("summary",id, "p50/p90 ready",rank("ready",.5),rank("ready",.9),
      "p90 menu",rank("menu",.9),"gzip",rank("gzip",.5),"raw",rank("raw",.5));
  }
} finally {
  await browser.close();
  server.close();
}
