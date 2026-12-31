import { mergeConfig } from "vite";
import { resolve } from "node:path";
import baseConfig from "./vite.config";

// Keep the ordinary index.html input so Rollup retains the routed editor.
export default mergeConfig(baseConfig, {
  build: {
    outDir: resolve(import.meta.dirname, "node_modules/.hammer-production-gate"),
    emptyOutDir: true,
    manifest: true,
  },
});
