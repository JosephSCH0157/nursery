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
