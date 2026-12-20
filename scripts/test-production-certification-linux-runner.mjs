import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {runGeneratedLinuxCertification, localDockerTransport} from './run-production-certification-linux.mjs';

const result = (code, stdout = '') => ({startedAt: '2026-12-20T00:00:00Z',
  finishedAt: '2026-12-20T00:00:00Z', actualClose: true, code, signal: null,
  killRequested: false, stderrBytes: 0, stdout, stdoutSha256: 'a'.repeat(64)});

test('all Docker commands bind a fixed local socket instead of an ambient context', () => {
  const windows = localDockerTransport({platform: 'win32', environment: {PATH: 'inert'}});
  assert.deepEqual(windows.prefix, ['--host', 'npipe:////./pipe/dockerDesktopLinuxEngine']);
  assert.match(windows.executable, /^C:\/Program Files\/Docker\//);
  const linux = localDockerTransport({platform: 'linux', environment: {PATH: '/usr/bin'}});
  assert.deepEqual(linux.prefix, ['--host', 'unix:///var/run/docker.sock']);
  assert.deepEqual(linux.environment, {PATH: '/usr/bin'});
});

test('remote and context/TLS/config environment overrides fail before Docker invocation', () => {
  for (const key of ['DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH', 'DOCKER_CONFIG']) {
    assert.throws(() => localDockerTransport({platform: 'win32', environment: {[key]: 'unapproved'}}),
      /local_docker_override/);
  }
  assert.throws(() => localDockerTransport({platform: 'darwin', environment: {}}), /local_docker_platform/);
});

test('unavailable Docker stops preparation without starting or repairing Desktop', async () => {
  const calls = [];
  const value = await runGeneratedLinuxCertification({command: async args => {
    calls.push(args); return result(1);
  }});
  assert.equal(value.status, 'HOLD'); assert.equal(value.reason, 'DOCKER_UNAVAILABLE');
  assert.deepEqual(calls, [['info', '--format', '{{json .OSType}}']]);
  assert.equal(value.cleanup.status, 'NOT_CREATED'); assert.equal(value.authenticInputAccessed, false);
});

test('missing cached image never pulls or builds an image', async () => {
  const calls = [];
  const value = await runGeneratedLinuxCertification({command: async args => {
    calls.push(args); return calls.length === 1 ? result(0, '"linux"\n') : result(1);
  }});
  assert.equal(value.status, 'HOLD'); assert.equal(value.reason, 'PINNED_IMAGE_UNAVAILABLE');
  assert.equal(calls.length, 2); assert.deepEqual(calls[1].slice(0, 2), ['image', 'inspect']);
  assert.equal(value.cleanup.status, 'NOT_CREATED');
});

test('production and private-input flags cannot enter the generated-only CLI', () => {
  for (const flag of ['--authentic', '--decrypt', '--restore', '--connection', '--input', '--image', '--root']) {
    const r = spawnSync(process.execPath, ['scripts/run-production-certification-linux.mjs', flag],
      {encoding: 'utf8', timeout: 5000});
    assert.equal(r.status, 1); assert.equal(r.stdout, '');
    assert.match(r.stderr, /Only --prepare or --generated-only/);
  }
});
