// Generated code fixtures only. No authentic input, credentials or database path.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash, randomUUID} from 'node:crypto';
import {spawn, execFileSync} from 'node:child_process';
import {
  LINUX_IMAGE_REFERENCE, LINUX_IMAGE_ID, LINUX_SOURCE_FILES, containerName,
  buildDockerCreateArgs, verifyLinuxContainer, verifyOwnedIdentity,
} from './lib/production-certification-linux.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const iso = () => new Date().toISOString();
export function localDockerTransport({platform = process.platform, environment = process.env} = {}) {
  assert.ok(['win32', 'linux'].includes(platform), 'local_docker_platform');
  for (const key of ['DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY',
    'DOCKER_CERT_PATH', 'DOCKER_CONFIG']) assert.ok(!environment[key], 'local_docker_override');
  const endpoint = platform === 'win32'
    ? 'npipe:////./pipe/dockerDesktopLinuxEngine' : 'unix:///var/run/docker.sock';
  return {endpoint, prefix: ['--host', endpoint],
    executable: platform === 'win32' ? 'C:/Program Files/Docker/Docker/resources/bin/docker.exe' : 'docker',
    environment: Object.fromEntries(['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'USERPROFILE',
      'APPDATA', 'LOCALAPPDATA', 'HOME', 'TEMP', 'TMP', 'TMPDIR']
      .filter(key => environment[key] !== undefined).map(key => [key, environment[key]]))};
}

export function readGeneratedSources(root) {
  return LINUX_SOURCE_FILES.map(path => {
    const full = resolve(root, path);
    for (let p = full; ; p = dirname(p)) {
      const s = fs.lstatSync(p);
      assert.ok(!s.isSymbolicLink(), 'generated_source_link');
      assert.equal(fs.realpathSync(p).toLowerCase(), p.toLowerCase(), 'generated_source_location');
      if (dirname(p) === p) break;
    }
    const before = fs.lstatSync(full);
    assert.ok(before.isFile() && before.nlink === 1 && before.size > 0 && before.size <= 1048576);
    const fd = fs.openSync(full, 'r');
    try {
      const opened = fs.fstatSync(fd), body = fs.readFileSync(fd), after = fs.lstatSync(full);
      for (const key of ['dev', 'ino', 'nlink', 'size', 'mtimeMs']) {
        assert.equal(before[key], opened[key]); assert.equal(before[key], after[key]);
      }
      assert.equal(body.length, before.size);
      return {path, sha256: sha(body)};
    } finally { fs.closeSync(fd); }
  });
}

// A CLI timeout does not imply that its Docker container stopped. Finally below
// independently identifies and closes only the task-owned container.
export function dockerCommand(args, {timeoutMs = 10000, maximumStdout = 262144,
  input = null, captureGeneratedStderr = false, spawnProcess = spawn} = {}) {
  return new Promise(resolveResult => {
    assert.ok(Array.isArray(args) && args.every(arg => typeof arg === 'string'));
    assert.ok(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 900000, 'bounded_cli_timeout');
    assert.ok(Number.isInteger(maximumStdout) && maximumStdout > 0 && maximumStdout <= 16777216,
      'bounded_cli_output');
    assert.equal(typeof captureGeneratedStderr, 'boolean');
    assert.equal(typeof spawnProcess, 'function');
    assert.ok(input === null || typeof input === 'string' || Buffer.isBuffer(input), 'bounded_cli_input');
    const inputBytes = input === null ? 0 : Buffer.byteLength(input);
    assert.ok(inputBytes <= 16777216, 'bounded_cli_input');
    const supplied = input === null ? null : Buffer.from(input);
    const transport = localDockerTransport();
    let out = Buffer.alloc(0), errors = Buffer.alloc(0), stderrBytes = 0;
    let killed = false, done = false, grace, stdoutEof = false, stderrEof = false;
    let inputComplete = supplied === null, inputError = false, outputLimitExceeded = false;
    const startedAt = iso(), monotonicStart = process.hrtime.bigint();
    const child = spawnProcess(transport.executable, [...transport.prefix, ...args], {
      windowsHide: true, env: transport.environment, stdio: [supplied ? 'pipe' : 'ignore', 'pipe', 'pipe']});
    const finish = (actualClose, code, signal) => {
      if (done) return; done = true; clearTimeout(timer); clearTimeout(grace);
      if (!actualClose) {
        child.stdin?.destroy();
        child.stdout.destroy(); child.stderr.destroy(); child.unref();
      }
      supplied?.fill(0);
      resolveResult({startedAt, finishedAt: iso(), endpoint: transport.endpoint, actualClose, code, signal,
        elapsedMilliseconds: Number(process.hrtime.bigint() - monotonicStart) / 1e6,
        processAdapter: spawnProcess === spawn ? 'LOCAL_DOCKER_CLI' : 'GENERATED_PROCESS_ADAPTER',
        killRequested: killed, inputBytes, inputComplete, inputError, stdoutEof, stderrEof,
        outputLimitExceeded, stderrBytes, stdout: out.toString('utf8'), stdoutSha256: sha(out),
        ...(captureGeneratedStderr ? {generatedStderr: errors.toString('utf8'),
          generatedStderrSha256: sha(errors)} : {})});
    };
    const stop = () => {
      if (done || killed) return; killed = true;
      try { child.kill(); } catch {}
      grace = setTimeout(() => finish(false, null, null), 1000);
    };
    const timer = setTimeout(stop, timeoutMs);
    child.stdout.on('data', bytes => {
      if (out.length + bytes.length > maximumStdout) { outputLimitExceeded = true; stop(); }
      else out = Buffer.concat([out, bytes]);
    });
    child.stdout.once('end', () => { stdoutEof = true; });
    child.stderr.once('end', () => { stderrEof = true; });
    child.stderr.on('data', bytes => {
      stderrBytes += bytes.length;
      if (captureGeneratedStderr && errors.length < 16384) {
        errors = Buffer.concat([errors, bytes.subarray(0, 16384 - errors.length)]);
      }
      if (stderrBytes > 16384) { outputLimitExceeded = true; stop(); }
    });
    child.once('error', () => finish(false, null, null));
    child.once('close', (code, signal) => finish(true, code, signal));
    if (supplied) {
      child.stdin.once('finish', () => { inputComplete = true; });
      child.stdin.once('error', () => { inputError = true; inputComplete = false; stop(); });
      child.stdin.end(supplied);
    }
  });
}

function successful(result) {
  return result.actualClose && result.code === 0 && result.signal === null && !result.killRequested
    && result.inputComplete !== false && result.inputError !== true
    && result.stdoutEof !== false && result.stderrEof !== false && !result.outputLimitExceeded;
}
function inspected(result) {
  assert.ok(successful(result), 'docker_inspection_failed');
  const rows = JSON.parse(result.stdout);
  assert.ok(Array.isArray(rows) && rows.length === 1);
  return rows[0];
}
function tapCounts(text) {
  const get = name => {
    const rows = [...text.matchAll(new RegExp('^# ' + name + ' (\\d+)\\r?$', 'gm'))];
    assert.equal(rows.length, 1, 'generated_tap_summary'); return Number(rows[0][1]);
  };
  return Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map(n => [n, get(n)]));
}
function safeCommandFact(name, result) {
  const {stdout, ...facts} = result;
  return {name, ...facts};
}

export async function runGeneratedLinuxCertification({root = process.cwd(), execute = false,
  command = dockerCommand, runId = randomUUID()} = {}) {
  const startedAt = iso(), files = readGeneratedSources(root);
  const candidateSha = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'],
    {encoding: 'utf8', env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}).trim();
  const workingTreeClean = execFileSync('git', ['-C', root, 'status', '--porcelain=v1'],
    {encoding: 'utf8', env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}).trim() === '';
  assert.match(candidateSha, /^[a-f0-9]{40}$/);
  const args = buildDockerCreateArgs({repositoryRoot: resolve(root), runId, files});
  const expectedMounts = files.map(row => ({Type: 'bind', Source: resolve(root, row.path),
    Destination: '/forge/' + row.path, RW: false, sha256: row.sha256}));
  const result = {schema: 'forge.production-generated-linux-proof.v1', evidenceKind: 'GENERATED_LINUX_ONLY',
    candidateSha, workingTreeClean, runId, startedAt, finishedAt: null, imageReference: LINUX_IMAGE_REFERENCE,
    imageId: LINUX_IMAGE_ID, files, sourceBindingSha256: sha(Buffer.from(JSON.stringify(files))),
    executionRequested: execute, status: 'PREPARED', reason: null, commands: [],
    transport: null, containment: null, tests: null, containerExitCode: null, oomKilled: null,
    cleanup: {status: 'NOT_CREATED', containerId: null},
    authenticInputAccessed: false, originalInspection08ClosureEstablished: false,
    historicalRestorationCertified: false, cloudPersistenceCertified: false,
    productionReadinessCertified: false, deploymentAuthorized: false};
  let id = null, stage = 'DOCKER_UNAVAILABLE';
  async function call(name, argv, options) {
    const r = await command(argv, options); result.commands.push(safeCommandFact(name, r)); return r;
  }
  async function inspectContainer(target) {
    return inspected(await call('inspect-owned', ['inspect', '--type', 'container', target]));
  }
  try {
    if (execute) { stage = 'SOURCE_CHECKOUT_NOT_CLEAN'; assert.equal(workingTreeClean, true); }
    stage = 'LOCAL_DOCKER_TRANSPORT_UNVERIFIED';
    const transport = localDockerTransport();
    result.transport = {endpoint: transport.endpoint, remoteEndpointsAllowed: false};
    stage = 'DOCKER_UNAVAILABLE';
    // Canonical Docker ownership policy: never start or repair Desktop.
    const engine = await call('docker-info', ['info', '--format', '{{json .OSType}}']);
    assert.ok(successful(engine)); assert.equal(JSON.parse(engine.stdout), 'linux');
    stage = 'PINNED_IMAGE_UNAVAILABLE';
    const image = inspected(await call('inspect-cached-image', ['image', 'inspect', LINUX_IMAGE_ID]));
    assert.equal(image.Id, LINUX_IMAGE_ID); assert.equal(image.Os, 'linux'); assert.equal(image.Architecture, 'amd64');
    if (!execute) { result.status = 'PREPARED_CACHED_LINUX'; return result; }
    stage = 'CONTAINER_CREATION_FAILED';
    const created = await call('create-generated', args);
    assert.ok(successful(created)); id = created.stdout.trim(); assert.match(id, /^[a-f0-9]{64}$/);
    result.cleanup = {status: 'PENDING', containerId: id};
    stage = 'CONTAINMENT_UNVERIFIED';
    result.containment = verifyLinuxContainer({inspection: await inspectContainer(id),
      imageId: LINUX_IMAGE_ID, runId, expectedMounts});
    assert.deepEqual(result.containment.sourceBindings, files);
    stage = 'GENERATED_TEST_FAILURE';
    const ran = await call('start-generated', ['start', '--attach', id], {timeoutMs: 60000});
    const state = await inspectContainer(id);
    verifyOwnedIdentity({inspection: state, imageId: LINUX_IMAGE_ID, runId, containerId: id});
    assert.equal(state.State.Running, false);
    result.containerExitCode = state.State.ExitCode; result.oomKilled = state.State.OOMKilled;
    assert.ok(successful(ran)); assert.equal(state.State.ExitCode, 0); assert.equal(state.State.OOMKilled, false);
    result.tests = tapCounts(ran.stdout);
    assert.ok(result.tests.tests > 0 && result.tests.pass === result.tests.tests);
    for (const key of ['fail', 'cancelled', 'skipped', 'todo']) assert.equal(result.tests[key], 0);
    assert.deepEqual(readGeneratedSources(root), files, 'generated_sources_changed');
    result.status = 'GENERATED_VERIFICATION_PASSED';
  } catch { result.status = 'HOLD'; result.reason = stage; }
  finally {
    if (execute && result.commands.some(c => c.name === 'create-generated')) {
      try {
        let state;
        if (id) state = await inspectContainer(id);
        else {
          const found = await call('find-created-name', ['inspect', '--type', 'container', containerName(runId)]);
          if (successful(found)) { state = inspected(found); id = state.Id; }
          else {
            // A failed create/transport is not sufficient proof of absence.
            throw Error('creation_state_unverified');
          }
        }
        verifyOwnedIdentity({inspection: state, imageId: LINUX_IMAGE_ID, runId, containerId: id});
        if (state.State.Running) {
          assert.ok(successful(await call('stop-owned', ['stop', '--time', '5', id])));
          state = await inspectContainer(id);
          verifyOwnedIdentity({inspection: state, imageId: LINUX_IMAGE_ID, runId, containerId: id});
          assert.equal(state.State.Running, false);
        }
        assert.ok(successful(await call('remove-owned', ['rm', id])));
        const absent = await call('verify-owned-absence', ['container', 'ls', '--all', '--quiet', '--no-trunc',
          '--filter', 'id=' + id]);
        assert.ok(successful(absent)); assert.equal(absent.stdout.trim(), '');
        result.cleanup = {status: 'VERIFIED_ABSENT', containerId: id, verifiedAt: iso()};
      } catch {
        result.cleanup = {status: 'UNVERIFIED_PRESERVED', containerId: id};
        result.status = 'HOLD'; result.reason = 'CLEANUP_UNVERIFIED';
      }
    }
    result.finishedAt = iso();
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--prepare', '--generated-only'].includes(args[0])) {
    process.stderr.write('Only --prepare or --generated-only is accepted; no authentic inputs or execution authority.\n');
    process.exitCode = 1;
  } else {
    try {
      const result = await runGeneratedLinuxCertification({execute: args[0] === '--generated-only'});
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (result.status === 'HOLD') process.exitCode = 1;
    } catch {
      process.stdout.write('{"status":"HOLD","reason":"GENERATED_SOURCE_OR_POLICY_UNVERIFIED","authenticInputAccessed":false}\n');
      process.exitCode = 1;
    }
  }
}
