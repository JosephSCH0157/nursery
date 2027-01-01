import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite/package.json"))("esbuild");
const path = name => fileURLToPath(new URL(name, import.meta.url));
await build({
  entryPoints: [path("../server/hammer-studio-rack-linux.ts")],
  outfile: path("../../../forge-ffmpeg/hammer-audio.mjs"),
  bundle: true, platform: "node", format: "esm", target: "node18",
});

// CI runs the real gateway and registrar against /app/server.mjs. Keep the
// disposable fixture outside the production image and mount it read-only.
if (process.argv.includes("--test-fixture")) {
  await build({
    entryPoints: [path("../tests/linux/hammer-reference-audio.mts")],
    outfile: path("../node_modules/hammer-reference-audio.mjs"),
    bundle: true, platform: "node", format: "esm", target: "node18",
  });
  await build({
    entryPoints: [path("../tests/linux/anvil-normalization.test.mts")],
    outfile: path("../node_modules/anvil-normalization.test.mjs"),
    bundle: true, platform: "node", format: "esm", target: "node18",
  });
  await build({
    entryPoints: [path("../tests/linux/hammer-audio-linux.test.mts")],
    outfile: path("../node_modules/hammer-audio-linux.test.mjs"),
    bundle: true, platform: "node", format: "esm", target: "node18",
  });
}
