import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { forgeNavTree } from "../src/nav/forgeNavTree";

if (process.env.FORGE_SKIP_GEN_NAV === "1") {
  console.log("[forge-nav] skipped (FORGE_SKIP_GEN_NAV=1)");
  process.exit(0);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// The standalone development launcher can serve source without Vite's define map.
const baseline = fs.readFileSync(path.join(__dirname, "../../../AGENTS.md"), "utf8")
  .match(/Release baseline: \*\*Forge ([^*]+)/)?.[1];
if (!baseline) throw Error("Missing Forge release baseline in AGENTS.md");
const target = path.join(__dirname, "../src/releaseBaseline.ts");
const output = "// Generated from AGENTS.md by generate-forge-nav.ts\nexport const releaseBaseline = " + JSON.stringify(baseline) + ";\n";
if (!fs.existsSync(target) || fs.readFileSync(target, "utf8").replaceAll("\r\n","\n") !== output) {
  fs.writeFileSync(target, output);
}

const outPath = path.join(__dirname, "..", "public", "forge-nav.json");

// Keep the timestamp of the last navigation-content change. Rebuilding an
// unchanged candidate must not dirty its tracked, already-generated manifest.
if (fs.existsSync(outPath)) {
  try {
    const existing: unknown = JSON.parse(fs.readFileSync(outPath, "utf8"));
    if (existing && typeof existing === "object" && "schema" in existing && existing.schema === 1
      && "tree" in existing && JSON.stringify(existing.tree) === JSON.stringify(forgeNavTree)
      && "generated_at" in existing && typeof existing.generated_at === "string"
      && Number.isFinite(Date.parse(existing.generated_at))) {
      console.log(`[forge-nav] current ${outPath}`);
      process.exit(0);
    }
  } catch {
    // Invalid generated output is replaced from the canonical navigation tree.
  }
}

const payload = {
  schema: 1,
  generated_at: new Date().toISOString(),
  tree: forgeNavTree,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(`[forge-nav] wrote ${outPath}`);
