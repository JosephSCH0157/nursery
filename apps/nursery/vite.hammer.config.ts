import { mergeConfig, type Plugin } from "vite";
import { resolve } from "node:path";
import baseConfig from "./vite.config";

// A split can regress while still fitting the size budget. Check what Rollup
// actually retained, independent of hashed filenames and chunk grouping.
const libraryBoundary: Plugin = {
  name: "hammer-library-dependencies",
  generateBundle(_options, bundle) {
    const pending = new Set<string>();
    for (const file of Object.values(bundle)) {
      if (file.type === "chunk" && /\/routes\/Hammer(?:Standalone)?\.tsx$/.test(file.facadeModuleId ?? "")) {
        pending.add(file.fileName);
      }
    }
    if (pending.size !== 2) this.error("Cannot locate both Hammer library entry points");
    for (const name of pending) {
      const chunk = bundle[name];
      if (chunk?.type !== "chunk") continue;
      for (const [id, module] of Object.entries(chunk.modules)) {
        if (module.renderedLength && /\/hammer\/src\/(persistence\/hammerPersistence|visuals\/persistence\/hammerVisualTimelinePersistence|prep\/hammerPrep)\.ts$/.test(id)) {
          this.error("Editor dependency loaded eagerly by the Hammer library: " + id);
        }
      }
      for (const dependency of chunk.imports) pending.add(dependency);
    }
  },
};

// Keep the ordinary index.html input so Rollup retains the routed editor.
export default mergeConfig(baseConfig, {
  plugins: [libraryBoundary],
  build: {
    outDir: resolve(import.meta.dirname, "node_modules/.hammer-production-gate"),
    emptyOutDir: true,
    manifest: true,
  },
});
