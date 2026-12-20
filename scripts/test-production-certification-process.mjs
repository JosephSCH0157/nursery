import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {dockerCommand} from './run-production-certification-linux.mjs';

function fakeProcess(onStart) {
  return (executable, args, options) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough(); child.stderr = new PassThrough();
    child.stdin = new PassThrough(); child.stdin.resume(); child.kills = 0;
    child.unref = () => {};
    child.kill = () => { child.kills++; child.stdout.end(); child.stderr.end();
      setImmediate(() => child.emit('close', null, 'SIGTERM')); };
    setImmediate(() => onStart(child, {executable, args, options}));
    return child;
  };
}
function close(child, code = 0) {
  child.stdout.end(); child.stderr.end(); setImmediate(() => child.emit('close', code, null));
}

test('SQL stdin completion and separate output EOFs accompany an actual generated close', async () => {
  let observed;
  const r = await dockerCommand(['exec', '-i', 'a'.repeat(64), 'psql'], {
    input: 'select 1;\n', captureGeneratedStderr: true,
    spawnProcess: fakeProcess((child, info) => {
      observed = info; child.stdout.write('1\n'); child.stderr.write('SYNTHETIC NOTICE\n'); close(child);
    }),
  });
  assert.equal(r.actualClose, true); assert.equal(r.code, 0); assert.equal(r.inputComplete, true);
  assert.equal(r.inputError, false); assert.equal(r.inputBytes, 10);
  assert.equal(r.stdoutEof, true); assert.equal(r.stderrEof, true);
  assert.equal(r.stdout, '1\n'); assert.equal(r.generatedStderr, 'SYNTHETIC NOTICE\n');
  assert.equal(r.processAdapter, 'GENERATED_PROCESS_ADAPTER');
  assert.deepEqual(observed.args.slice(0, 2), ['--host', r.endpoint]);
  assert.ok(r.elapsedMilliseconds >= 0);
});

test('generated SQL nonzero exit remains a failure and retains bounded diagnostics', async () => {
  const r = await dockerCommand(['exec', '-i', 'b'.repeat(64), 'psql'], {
    input: 'INVALID GENERATED SQL;', captureGeneratedStderr: true,
    spawnProcess: fakeProcess(child => { child.stderr.write('ERROR: SYNTHETIC_SQLSTATE\n'); close(child, 3); }),
  });
  assert.equal(r.actualClose, true); assert.equal(r.code, 3); assert.equal(r.killRequested, false);
  assert.equal(r.stdoutEof, true); assert.equal(r.stderrEof, true);
  assert.match(r.generatedStderr, /SYNTHETIC_SQLSTATE/);
});

test('an output overflow kills only the generated CLI child and cannot claim container termination', async () => {
  let child;
  const r = await dockerCommand(['version'], {maximumStdout: 8,
    spawnProcess: fakeProcess(value => { child = value; value.stdout.write('x'.repeat(9)); }),
  });
  assert.equal(r.outputLimitExceeded, true); assert.equal(r.killRequested, true);
  assert.equal(child.kills, 1); assert.equal(r.actualClose, true); assert.equal(r.signal, 'SIGTERM');
  assert.equal(Object.hasOwn(r, 'containerStopped'), false);
});

test('a timeout records actual CLI close independently of later owned-container cleanup', async () => {
  const r = await dockerCommand(['start', '--attach', 'c'.repeat(64)], {
    timeoutMs: 15, spawnProcess: fakeProcess(() => {}),
  });
  assert.equal(r.killRequested, true); assert.equal(r.actualClose, true); assert.equal(r.signal, 'SIGTERM');
  assert.equal(Object.hasOwn(r, 'containerStopped'), false);
});

test('stderr capture is opt-in and never expands its byte cap', async () => {
  const r = await dockerCommand(['version'], {captureGeneratedStderr: true,
    spawnProcess: fakeProcess(child => { child.stderr.write('x'.repeat(17000)); }),
  });
  assert.equal(r.outputLimitExceeded, true); assert.equal(r.stderrBytes, 17000);
  assert.equal(Buffer.byteLength(r.generatedStderr), 16384); assert.equal(r.killRequested, true);
  const uncaptured = await dockerCommand(['version'], {spawnProcess: fakeProcess(child => close(child))});
  assert.equal(Object.hasOwn(uncaptured, 'generatedStderr'), false);
});

test('unbounded command budgets and oversized stdin fail before dispatch', async () => {
  let calls = 0; const spawnProcess = () => { calls++; throw Error('MUST_NOT_SPAWN'); };
  for (const options of [{timeoutMs: Infinity}, {timeoutMs: 900001},
    {maximumStdout: 16777217}, {input: Buffer.alloc(16777217)}]) {
    await assert.rejects(dockerCommand(['version'], {...options, spawnProcess}));
  }
  assert.equal(calls, 0);
});
