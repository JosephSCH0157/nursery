import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { budgets, enforceHammer, measureHammer } from "./hammer-bundle-budget.mjs";

const output = resolve(import.meta.dirname, "..", process.argv.includes("--dist") ? "dist" : "node_modules/.hammer-production-gate");
const read = file => readFileSync(resolve(output, file));
const { metrics, assets } = measureHammer(JSON.parse(read(".vite/manifest.json")), read);
if (process.argv.includes("--details")) console.table(assets);
for (const [name, limits] of Object.entries(budgets)) {
  const counts = Object.entries(limits).map(([unit, limit]) => unit + "=" + metrics[name][unit] + "/" + limit);
  console.log("Hammer", name, ...counts, "files=" + metrics[name].requests);
}
enforceHammer(metrics);
