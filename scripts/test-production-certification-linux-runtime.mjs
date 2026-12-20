// Executes inside the bounded Linux container, using generated data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {networkInterfaces} from 'node:os';
import {createHash, randomUUID} from 'node:crypto';

test('generated lane uses the intended Linux Node runtime and restricted identity', () => {
  assert.equal(process.platform, 'linux'); assert.equal(process.arch, 'x64');
  assert.equal(process.version, 'v20.20.0'); assert.equal(process.getuid(), 1000);
  assert.equal(process.cwd(), '/forge');
  const status = fs.readFileSync('/proc/self/status', 'utf8');
  assert.match(status, /^NoNewPrivs:\s+1$/m); assert.match(status, /^CapEff:\s+0+$/m);
  const addresses = Object.values(networkInterfaces()).flat();
  assert.ok(addresses.length > 0 && addresses.every(a => a.internal));
  assert.equal(fs.readFileSync('/sys/fs/cgroup/memory.max', 'utf8').trim(), '536870912');
  assert.equal(fs.readFileSync('/sys/fs/cgroup/pids.max', 'utf8').trim(), '64');
  const [quota, period] = fs.readFileSync('/sys/fs/cgroup/cpu.max', 'utf8').trim().split(' ').map(Number);
  assert.ok(quota > 0 && period > 0 && quota / period <= 2);
});

test('only the exact five public code bindings are available as source mounts', () => {
  const expected = [
    'scripts/lib/storage-recovery-equivalence.mjs', 'scripts/lib/storage-recovery-protocol.mjs',
    'scripts/test-storage-recovery-equivalence.mjs', 'scripts/test-storage-recovery-protocol.mjs',
    'scripts/test-production-certification-linux-runtime.mjs',
  ];
  const rows = JSON.parse(process.env.FORGE_GENERATED_SOURCE_BINDINGS);
  assert.deepEqual(rows.map(r => r.path), expected);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ['path', 'sha256']); assert.match(row.sha256, /^[a-f0-9]{64}$/);
    assert.equal(createHash('sha256').update(fs.readFileSync('/forge/' + row.path)).digest('hex'), row.sha256);
  }
  assert.equal(fs.existsSync('/forge/.git'), false);
  for (const key of Object.keys(process.env)) {
    assert.doesNotMatch(key, /SUPABASE|STRIPE|AWS_|AZURE_|GOOGLE_|TOKEN|PASSWORD|SECRET|CREDENTIAL/i);
  }
});

test('root is read-only and disposable fixture writes stay in tmpfs', () => {
  const mounts = fs.readFileSync('/proc/mounts', 'utf8').split('\n').map(r => r.split(' '));
  assert.ok(mounts.find(r => r[1] === '/')?.[3].split(',').includes('ro'));
  const tmp = mounts.find(r => r[1] === '/tmp');
  assert.equal(tmp?.[2], 'tmpfs');
  for (const flag of ['rw', 'nosuid', 'nodev', 'noexec']) assert.ok(tmp[3].split(',').includes(flag));
  const file = '/tmp/forge-generated-' + randomUUID();
  const bytes = Buffer.from('Forge generated fixture. No retained source data.\n');
  try { fs.writeFileSync(file, bytes, {flag: 'wx'}); assert.deepEqual(fs.readFileSync(file), bytes); }
  finally { if (fs.existsSync(file)) fs.unlinkSync(file); }
});
