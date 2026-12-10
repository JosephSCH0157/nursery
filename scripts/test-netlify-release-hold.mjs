import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const entry = new URL('./netlify-release-hold.mjs', import.meta.url);
import { fileURLToPath } from 'node:url';
test('Git deployment is skipped and build-hook path independently fails closed', () => {
  for (const [mode, status] of [['--ignore', 0], ['--build', 1], ['--unknown', 1]]) {
    const run = spawnSync(process.execPath, [fileURLToPath(entry), mode], { windowsHide: true });
    assert.equal(run.status, status);
    assert.match(run.stdout.toString(), /production release remains held/);
  }
});
test('Netlify config retains both holds before the existing build and production output', () => {
  const config = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  assert.match(config, /ignore = "node \.\/scripts\/netlify-release-hold\.mjs --ignore"/);
  assert.match(config, /command = "node \.\/scripts\/netlify-release-hold\.mjs --build && pnpm install && pnpm build"/);
  assert.match(config, /publish = "apps\/nursery\/dist"/);
});
