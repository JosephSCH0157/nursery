import { gzipSync } from "node:zlib";

// Decimal bytes. See apps/hammer/docs/HAMMER_BUNDLE_REVIEW.md for the
// production baseline, cold-start trials and the policy for changing limits.
export const budgets = {
  library: { js: 950_000, gzip: 300_000 },
  editor: { js: 2_310_000, gzip: 670_000, largestJs: 1_220_000 },
  libraryIncrement: { js: 320_000, gzip: 102_000 },
  editorIncrement: { js: 1_680_000, gzip: 470_000 },
  complete: { js: 2_650_000, gzip: 780_000 },
};

const root = "index.html";
const standalone = "src/routes/HammerStandalone.tsx";
const library = "src/routes/Hammer.tsx";
const editor = "src/routes/HammerEditor.tsx";
const difference = (a, b) => new Set([...a].filter(file => !b.has(file)));

export function measureHammer(manifest, read) {
  if (!manifest[root]?.isEntry) throw Error("Missing Forge entry");
  for (const route of [standalone, library, editor]) {
    if (!manifest[route]?.isDynamicEntry || !manifest[root].dynamicImports?.includes(route)) {
      throw Error("Missing lazy Hammer route in the Forge entry: " + route);
    }
  }
  const sizes = new Map();
  const workers = new Set();
  function inspect(file) {
    if (sizes.has(file)) return;
    if (!/^assets\/[\w./-]+\.(?:m?js|css)$/.test(file) || file.includes("..")) throw Error("Invalid asset: " + file);
    const bytes = read(file);
    if (!bytes?.length) throw Error("Missing or empty Hammer asset: " + file);
    const js = !file.endsWith(".css");
    sizes.set(file, { file, js: js ? bytes.length : 0, css: js ? 0 : bytes.length, gzip: gzipSync(bytes).length });
    // Vite emits worker URLs in the module body outside manifest.imports.
    if (js) for (const [, path] of bytes.toString().matchAll(/["']\/?(assets\/[\w./-]+\.worker-[\w-]+\.js)["']/g)) {
      workers.add(path);
      inspect(path);
    }
  }
  function walk(start, deferred = false, stop = new Set()) {
    const seen = new Set(), files = new Set();
    function visit(key) {
      if (seen.has(key) || stop.has(key)) return;
      seen.add(key);
      const item = manifest[key];
      if (!item?.file) throw Error("Missing Vite dependency: " + key);
      files.add(item.file);
      for (const css of item.css ?? []) files.add(css);
      for (const asset of item.assets ?? []) if (/\.(?:m?js|css)$/.test(asset)) files.add(asset);
      for (const dep of item.imports ?? []) visit(dep);
      if (deferred) for (const dep of item.dynamicImports ?? []) visit(dep);
    }
    start.forEach(visit);
    files.forEach(inspect);
    return { files, seen };
  }
  const shell = walk([root]);
  const cold = route => walk([root, standalone, route]).files;
  const libraryFiles = cold(library), editorFiles = cold(editor);
  // Do not follow the global router's dynamic imports into unrelated products.
  const optional = walk([standalone, library, editor], true, shell.seen);
  const groups = {
    library: libraryFiles, editor: editorFiles,
    libraryIncrement: difference(libraryFiles, shell.files),
    editorIncrement: difference(editorFiles, shell.files),
    complete: new Set([...shell.files, ...optional.files, ...workers]),
  };
  function sum(files) {
    const result = { js:0, css:0, gzip:0, largestJs:0, requests:files.size };
    for (const file of files) {
      const item = sizes.get(file);
      result.js += item.js;
      result.css += item.css;
      result.gzip += item.gzip;
      result.largestJs = Math.max(result.largestJs, item.js);
    }
    return result;
  }
  const metrics = Object.fromEntries(Object.entries(groups).map(([name, files]) => [name, sum(files)]));
  for (const name of ["libraryIncrement","editorIncrement"]) {
    if (!metrics[name].css || metrics[name].js < 10_000) throw Error("Incomplete Hammer route: " + name);
  }
  if (sum(difference(editorFiles,libraryFiles)).js < 10_000) throw Error("Editor is missing or already eager in the library");
  if (![...workers].some(path => path.includes("/hashLocalMedia.worker-"))) throw Error("Missing Hammer media hash worker");
  return { metrics, assets: [...sizes.values()].sort((a,b) => b.gzip-a.gzip) };
}

export function enforceHammer(metrics) {
  const failures = [];
  for (const [name, limits] of Object.entries(budgets)) {
    for (const [unit, limit] of Object.entries(limits)) {
      const value = metrics[name]?.[unit];
      if (!Number.isSafeInteger(value) || value < 1 || value > limit) failures.push(name + "." + unit + "=" + value + "/" + limit);
    }
  }
  if (failures.length) throw Error("Hammer bundle budget failed: " + failures.join(", "));
}
