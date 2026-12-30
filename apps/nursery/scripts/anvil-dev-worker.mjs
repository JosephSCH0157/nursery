import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

// Local opt-in only. The marker is an immutable local image ID, never a token.
const marker = new URL("../../../.git/forge-anvil-asr-image", import.meta.url);
export function ordinaryDev(args, env) {
  return !env.CI && !env.NETLIFY && !env.FORGE_BROWSER_SUPABASE_WORKDIR &&
    (env.FORGE_VITE_PORT || "5173") === "5173" &&
    (env.FORGE_VITE_HOST || "127.0.0.1") === "127.0.0.1" &&
    args.length === 2 && args[0] === "--configLoader" && args[1] === "runner";
}

// Pass one fresh key via stdin. EOF also closes the worker when Vite exits.
const bootstrap = `
  process.stdin.on('end', () => process.exit(0));
  process.stdin.setEncoding('utf8');
  let line = '';
  process.stdin.on('data', chunk => {
    line += chunk;
    if (!line.includes('\\n')) return;
    if (!/^[a-f0-9]{64}\\n$/.test(line)) process.exit(1);
    process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT = line.trim();
    line = '';
    import('./server.mjs');
  });
`;

export async function configureAnvilWorker() {
  if (!ordinaryDev(process.argv.slice(2), process.env)) return;
  let image;
  try { image = readFileSync(marker, "utf8").trim(); }
  catch (error) { if (error.code === "ENOENT") return; throw error; }
  if (!/^sha256:[a-f0-9]{64}$/.test(image)) throw Error("Expected a pinned local ASR image ID");
  const docker = (...args) => execFileSync("docker", args, {
    windowsHide: true, encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  if (docker("info", "--format", "{{.OSType}}") !== "linux") throw Error("Linux Docker engine required");
  const name = "forge-anvil-dev-" + randomBytes(8).toString("hex");
  const worker = spawn("docker", [
    "run", "--rm", "--pull=never", "--name", name, "-i", "-p", "127.0.0.1::8080",
    "--cpus=1", "--memory=1g", "--pids-limit=256", "--cap-drop=ALL", "--security-opt=no-new-privileges",
    "-e", "FORGE_FFMPEG_ASR_ONLY=1", "-e", "FFMPEG_TIMEOUT_MS=10000",
    "--entrypoint=node", image, "-e", bootstrap,
  ], { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] });
  let failed = false;
  worker.on("error", () => { failed = true; });
  worker.stdin.on("error", () => { failed = true; });
  const token = randomBytes(32).toString("hex");
  worker.stdin.write(token + "\n");
  try {
    for (let i = 0; i < 40 && !failed && worker.exitCode === null; i++) {
      await delay(250);
      let address;
      try { address = docker("port", name, "8080/tcp"); } catch { continue; }
      if (!/^127\.0\.0\.1:\d+$/.test(address)) throw Error("Unexpected ASR listener");
      const base = "http://" + address;
      const probe = async headers => (await fetch(base + "/transcode/wav", {
        method: "POST", headers, redirect: "error", signal: AbortSignal.timeout(1500),
      })).status;
      const denied = await probe({}).catch(() => 0);
      if (!denied) continue;
      if (denied !== 401 || await probe({ authorization: "Bearer " + token }) !== 400)
        throw Error("Unexpected ASR authentication or empty-input response");
      process.env.ANVIL_FORGE_FFMPEG_BASE_URL = base;
      process.env.ANVIL_FORGE_FFMPEG_SERVICE_TOKEN_CURRENT = token;
      console.info("[anvil] Dedicated authenticated Linux audio worker ready");
      return;
    }
    throw Error("Dedicated ASR worker did not start");
  } catch (error) {
    worker.stdin.end();
    throw error;
  }
}
