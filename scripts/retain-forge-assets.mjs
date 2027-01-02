// Only content-named Vite assets cross versions. Never proxy requests or copy HTML/functions.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, lstatSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import assert from "node:assert/strict";

export const baseline = "6b35c48a454d100b9a06c745";
export const published = JSON.parse(readFileSync(new URL("./forge-475-assets.json", import.meta.url)));
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const named = /^[\w.-]+-[\w-]{8}\.(js|css|woff|png)$/;
const staticFiles = new Map([
  ["anvil-favicon.png","650190dbabc2146db37be519bf0a6d386c9ab566e5a0d93094fdfbf1f708b33c"],
  ["anvil_teleprompter_logo.png","223ebf97139ac6a03f4e08c562c86b9f70ca7744c8d32c8f70c1a9c11202d960"],
  ["forge-splash.png","1fa73f9fe0478b83626e89b79ce5185c8c694f866d954a093c3d873291e18680"],
  ["login.png","152f0d422efd95cb0e86ffe708ebec617aebb5ed894eebce3b90afae7a5e5e50"],
]);

export async function overlap(current, previous, load) {
  const result = new Map(current);
  const names = new Map();
  const entries = Object.entries(previous);
  assert(entries.length && entries.length <= 512);
  for (const [name, hash] of [...current, ...entries]) {
    assert(named.test(name) && !name.startsWith(".") && !name.includes("..") && /^[a-f0-9]{64}$/.test(hash), "Invalid asset");
    const key = name.toLowerCase();
    assert(!names.has(key) || names.get(key) === name, "Case collision");
    names.set(key, name);
    assert(!current.has(name) || current.get(name) === hash, "Asset collision");
  }
  const missing = entries.filter(([name]) => !current.has(name));
  await Promise.all(Array.from({length: 4}, async () => {
    while (missing.length) {
      const [name, hash] = missing.pop();
      const bytes = await load(name);
      assert.equal(digest(bytes), hash, "Asset failed verification: " + name);
      result.set(name, hash);
    }
  }));
  return new Map([...result].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0));
}

async function download(id, path) {
  assert.match(id, /^[a-f0-9]{24}$/);
  const response = await fetch("https://" + id + "--podcastersforge.netlify.app/" + path,
    { redirect: "error", signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200);
  assert(!response.headers.get("content-type")?.includes("html"));
  const bytes = Buffer.from(await response.arrayBuffer());
  assert(bytes.length && bytes.length <= 16 * 1024 * 1024);
  return bytes;
}

export function verifyInventory(bytes, fingerprint, parent, deploy) {
  assert.equal(digest(bytes), fingerprint);
  const manifest = JSON.parse(bytes);
  assert.equal(manifest.commit, parent);
  assert.equal(manifest.deploy, deploy);
  for (const [key, hash] of Object.entries(published)) assert.equal(manifest.assets[key], hash);
  return manifest.assets;
}

async function retain() {
  const git = (...args) => execFileSync("git", args, {encoding:"utf8"}).trim();
  const { DEPLOY_ID: deploy, COMMIT_REF: commit, FORGE_PREVIOUS_ASSETS: pin } = process.env;
  assert.match(deploy, /^[a-f0-9]{24}$/);
  assert.equal(commit, git("rev-parse","HEAD"));
  const parent = git("rev-parse","HEAD^");
  // The first release follows the reviewed 19fa7e9a implementation commit. A recovery
  // must carry forward every previous chunk, including the successor's own.
  let id = baseline, previous = published;
  if (parent !== "19fa7e9aa8394211d2d1d8634f16aac412117ccf") {
    assert.match(pin, /^[a-f0-9]{24}:[a-f0-9]{64}$/);
    const [prior, hash] = pin.split(":");
    id = prior;
    previous = verifyInventory(await download(id, "forge-assets.json"), hash, parent, id);
  }
  const dist = "apps/nursery/dist", dir = join(dist,"assets");
  assert(lstatSync(dir).isDirectory());
  const current = new Map();
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    assert(lstatSync(path).isFile());
    if (!staticFiles.has(name)) current.set(name, digest(readFileSync(path)));
  }
  for (const [name, hash] of staticFiles) assert.equal(digest(readFileSync(join(dir,name))), hash);
  const pending = new Map();
  const assets = await overlap(current, previous, async name => {
    const b = await download(id, "assets/" + name);
    pending.set(name,b);
    return b;
  });
  for (const [name, bytes] of pending) writeFileSync(join(dir,name),bytes,{flag:"wx"});
  for (const [name, hash] of assets) assert.equal(digest(readFileSync(join(dir,name))),hash);
  const receipt = JSON.stringify({commit, deploy, assets:Object.fromEntries(assets)});
  writeFileSync(join(dist,"forge-assets.json"),receipt,{flag:"wx"});
  console.log("Verified asset inventory",assets.size,deploy + ":" + digest(receipt));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await retain();
