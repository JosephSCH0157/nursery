import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { budgets, enforceHammer, measureHammer } from "../scripts/hammer-bundle-budget.mjs";

const shell = "src/routes/HammerStandalone.tsx";
const library = "src/routes/Hammer.tsx";
const editor = "src/routes/HammerEditor.tsx";
const worker = "assets/hashLocalMedia.worker-ABC.js";
function fixture() {
  const manifest = {
    "index.html": { file:"assets/index.js", isEntry:true, dynamicImports:[shell,library,editor,"unrelated"] },
    [shell]: { file:"assets/shell.js", isDynamicEntry:true, imports:["index.html"], css:["assets/common.css"] },
    [library]: { file:"assets/lib.js", isDynamicEntry:true, imports:[shell,"shared"] },
    [editor]: { file:"assets/edit.js", isDynamicEntry:true, imports:["shared"], dynamicImports:["panel"] },
    shared: { file:"assets/shared.js", imports:[shell], css:["assets/common.css"] },
    panel: { file:"assets/panel.js", imports:["shared"], dynamicImports:["sub"], css:["assets/panel.css"] },
    sub: { file:"assets/sub.js",imports:["panel"] },
  };
  const files = new Map([worker, "assets/common.css", "assets/panel.css",
    ...Object.values(manifest).map(m=>m.file)].map(file => [file, Buffer.alloc(12000,65)]));
  files.get("assets/edit.js").write('new Worker(new URL("/' + worker + '",import.meta.url))');
  return { manifest, files, measure: () => measureHammer(manifest,key=>files.get(key)) };
}
test("counts static closures once and includes deferred CSS, nested cycles and the worker only in the union",()=>{
  const {measure,files}=fixture();
  const {metrics, assets}=measure();
  assert.equal(metrics.library.js,48000);
  assert.equal(metrics.editorIncrement.js,36000);
  assert.equal(metrics.editor.css,12000);
  assert.equal(metrics.complete.css,24000);
  assert.equal(assets.length,files.size);
  assert.equal(metrics.complete.gzip,[...files.values()].reduce((sum,file)=>sum+gzipSync(file).length,0));
  enforceHammer(metrics);
});
test("fails closed for missing routes, missing code, CSS, invalid paths and a lost editor",()=>{
  for (const mutate of [
    ({manifest})=>delete manifest[library],
    ({manifest})=>manifest["index.html"].dynamicImports.splice(2,1),
    ({manifest})=>manifest[editor].imports.push("missing"),
    ({manifest})=>manifest[editor].file="assets/../private.js",
    ({manifest})=>manifest[library].imports.push(editor),
    ({files})=>files.delete(worker),
    ({files})=>files.set("assets/common.css",Buffer.alloc(0)),
    ({files})=>files.delete("assets/panel.css"),
    ({files})=>files.delete("assets/sub.js"),
  ]) {
    const input=fixture();
    mutate(input);
    assert.throws(input.measure);
  }
});
test("every ceiling accepts its exact boundary and rejects an extra byte or missing reading",()=>{
  for(const [name, limits] of Object.entries(budgets)) {
    for (const [unit, limit] of Object.entries(limits)) {
      const metrics=structuredClone(budgets);
      enforceHammer(metrics);
      metrics[name][unit]=limit+1;
      assert.throws(()=>enforceHammer(metrics),/budget failed/);
      delete metrics[name][unit];
      assert.throws(()=>enforceHammer(metrics),/budget failed/);
    }
  }
});
