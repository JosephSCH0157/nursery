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
  assert.match(config, /^  command = "node \.\/scripts\/netlify-release-hold\.mjs --build && pnpm install && pnpm build && node \.\/scripts\/retain-forge-assets\.mjs"\r?$/m);
  assert.match(config, /publish = "apps\/nursery\/dist"/);
});
test('only matching production main Git builds pass both checks', () => {
  const commit = spawnSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).stdout.trim();
  const approved = {
    ...process.env, NETLIFY:'true', SITE_ID:'d5c7485d-35eb-4c66-b22d-410b09b38a73',
    CONTEXT:'production', BRANCH:'main', COMMIT_REF:commit, FORGE_RELEASE_TARGET:commit,
    INCOMING_HOOK_URL:'', INCOMING_HOOK_TITLE:'', INCOMING_HOOK_BODY:'',
  };
  for (const overrides of [{}, {FORGE_RELEASE_TARGET:'automatic-main'},
    {FORGE_RELEASE_TARGET:''}, {FORGE_RELEASE_TARGET:'0'.repeat(40)}, {BRANCH:'codex/development'}, {CONTEXT:'deploy-preview'},
    {SITE_ID:'other'}, {COMMIT_REF:'0'.repeat(40)}, {NETLIFY:''}, {INCOMING_HOOK_URL:'blocked'}]) {
    const allowed = Object.keys(overrides).length === 0 || overrides.FORGE_RELEASE_TARGET === 'automatic-main';
    // Wrong branch, hook or context remains denied even with a valid target.
    for (const [mode, expected] of [['--ignore', allowed ? 1 : 0], ['--build', allowed ? 0 : 1], ['--unknown', 1]]) {
      const run = spawnSync(process.execPath, [fileURLToPath(entry), mode], {
        env:{...approved,...overrides}, windowsHide:true,
      });
      assert.equal(run.status, expected);
    }
  }
});
