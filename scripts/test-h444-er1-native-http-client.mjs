import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, Script} from 'node:vm';

// Exercise the production adapter and the exact client it selects. Nothing in
// this suite imports the runner, launches a child process or performs network IO.
const source = readFileSync(new URL('./run-h444-er1-native-proof.mjs', import.meta.url), 'utf8');
function sourceBetween(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, 'actual native HTTP adapter source boundaries');
  return source.slice(first, last);
}
const adapterSource = sourceBetween('    const http = async (path,', '    await wait(() => {');
const syntheticToken = 'SYNTHETIC_HTTP_UNIT_TOKEN_ONLY';
const syntheticSecret = 'SYNTHETIC_HTTP_UNIT_SECRET_ONLY';
const syntheticRunner = 'SYNTHETIC_HTTP_UNIT_RUNNER_ONLY';
const uploadBody = Buffer.concat([Buffer.from('SYNTHETIC_HTTP_UNIT_BODY_ONLY:'), Buffer.from([0, 255, 128, 13, 10, 1])]);
const responseBody = Buffer.from([255, 0, 128, 10, 13, 1, 254]);
const objectPath = '/object/forge-workpieces/synthetic-unit.bin';

function isolatedFunction(program, captures) {
  const context = createContext(captures, {codeGeneration: {strings: false, wasm: false}});
  return new Script(program).runInContext(context, {timeout: 1000});
}

function actualAdapter({guardFailure, dockerFailure} = {}) {
  const calls = [], tokens = [], secrets = [];
  let guards = 0;
  const http = isolatedFunction(`(() => {\n${adapterSource}\nreturn http;\n})()`, {
    assert, Buffer, secret: syntheticSecret, runner: syntheticRunner, secrets,
    guard() { guards++; if (guardFailure) throw guardFailure; },
    jwt(secret, role, sub) { tokens.push({secret, role, sub}); return syntheticToken; },
    json: value => JSON.parse(value.toString().trim()),
    docker(args, options) {
      calls.push({args: [...args], options});
      if (dockerFailure) throw dockerFailure;
      return Buffer.from(JSON.stringify({status: 200, headers: {}, body: responseBody.toString('base64')}));
    },
  });
  return {http, calls, tokens, secrets, guards: () => guards};
}

async function selectedClient(path = objectPath, settings = {}) {
  const adapter = actualAdapter();
  await adapter.http(path, settings);
  assert.equal(adapter.calls.length, 1, 'one native client invocation per HTTP request');
  const command = adapter.calls[0];
  assert.deepEqual(command.args.slice(0, -1), ['exec', '-i', syntheticRunner, 'node', '--input-type=module', '-e']);
  return {program: command.args.at(-1), input: command.options.input};
}

async function clientSession({path = objectPath, settings = {}, status = 200, body = responseBody, fetchFailure, bodyFailure} = {}) {
  const {program, input} = await selectedClient(path, settings);
  const fetches = [], signals = [], logs = [];
  const signal = {syntheticTimeoutSignal: true};
  const context = createContext({
    Buffer,
    process: {stdin: (async function* () { yield input.subarray(0, 17); yield input.subarray(17); })()},
    AbortSignal: {timeout(milliseconds) { signals.push(milliseconds); return signal; }},
    async fetch(url, init) {
      fetches.push({url, init});
      if (fetchFailure) throw fetchFailure;
      return {
        status,
        headers: {get: name => name === 'etag' ? 'SYNTHETIC-ETAG' : name === 'content-type' ? 'application/octet-stream' : null},
        async arrayBuffer() {
          if (bodyFailure) throw bodyFailure;
          return Uint8Array.from(body).buffer;
        },
      };
    },
    console: {log: value => logs.push(value)},
  }, {codeGeneration: {strings: false, wasm: false}});
  // The VM deliberately has no real process, import hook, require or network API.
  const completion = new Script(`(async () => {\n${program}\n})()`).runInContext(context, {timeout: 1000});
  return {completion, fetches, signals, logs, signal};
}

test('actual adapter invokes one direct client with private stdin and preserves its tighter bounds', async () => {
  const adapter = actualAdapter();
  const headers = {'content-type': 'application/octet-stream', 'x-upsert': 'true', 'x-metadata': 'e30='};
  const result = await adapter.http(objectPath, {method: 'POST', role: 'service_role', sub: 'synthetic-subject', body: uploadBody, headers});
  assert.equal(adapter.calls.length, 1);
  assert.equal(adapter.guards(), 1);
  assert.deepEqual(adapter.tokens, [{secret: syntheticSecret, role: 'service_role', sub: 'synthetic-subject'}]);
  assert.deepEqual(adapter.secrets, [syntheticToken]);
  const {args, options} = adapter.calls[0];
  assert.deepEqual(args.slice(0, -1), ['exec', '-i', syntheticRunner, 'node', '--input-type=module', '-e']);
  assert.equal(options.timeout, 15000, 'retain former inner client wall-clock ceiling');
  assert.equal(options.maxBuffer, 1024 * 1024, 'retain former inner spawnSync output ceiling');
  assert.ok(Buffer.isBuffer(options.input));
  const request = JSON.parse(options.input.toString('utf8'));
  assert.deepEqual(request, {path: objectPath, method: 'POST', token: syntheticToken, body: uploadBody.toString('base64'), headers});
  for (const marker of [syntheticSecret, syntheticToken, uploadBody.toString('base64')])
    assert.ok(!JSON.stringify(args).includes(marker), 'private material must stay out of argv');
  assert.equal(result.status, 200);
  assert.deepEqual(Buffer.from(result.body, 'base64'), responseBody);
});

test('actual selected client preserves binary upload, headers, response bytes and the 10-second request limit', async () => {
  const headers = {'content-type': 'application/octet-stream', 'cache-control': 'max-age=3600', 'x-upsert': 'true', 'x-metadata': 'e30='};
  const session = await clientSession({settings: {method: 'POST', body: uploadBody, headers}});
  await session.completion;
  assert.equal(session.fetches.length, 1);
  const {url, init} = session.fetches[0];
  assert.equal(url, 'http://127.0.0.1:5000' + objectPath);
  assert.equal(init.method, 'POST');
  assert.deepEqual({...init.headers}, {Authorization: 'Bearer ' + syntheticToken, ...headers});
  assert.deepEqual(init.body, uploadBody);
  assert.equal(init.signal, session.signal);
  assert.deepEqual(session.signals, [10000]);
  assert.equal(session.logs.length, 1);
  assert.deepEqual(JSON.parse(session.logs[0]), {status: 200, headers: {etag: 'SYNTHETIC-ETAG', contentType: 'application/octet-stream'}, body: responseBody.toString('base64')});
});

test('actual selected client preserves default GET without a request body', async () => {
  const session = await clientSession();
  await session.completion;
  assert.equal(session.fetches.length, 1);
  const {init} = session.fetches[0];
  assert.equal(init.method, 'GET');
  assert.deepEqual({...init.headers}, {Authorization: 'Bearer ' + syntheticToken});
  assert.equal(init.body, undefined);
  assert.deepEqual(session.signals, [10000]);
});

test('actual selected client returns provider rejection unchanged without retrying', async () => {
  const body = Buffer.from('{"statusCode":403,"message":"SYNTHETIC_DENIAL_ONLY"}');
  const session = await clientSession({status: 403, body});
  await session.completion;
  assert.equal(session.fetches.length, 1);
  assert.equal(session.logs.length, 1);
  const response = JSON.parse(session.logs[0]);
  assert.equal(response.status, 403);
  assert.deepEqual(Buffer.from(response.body, 'base64'), body);
});

test('actual selected client fails closed on fetch or body-read failure without retry or successful output', async () => {
  for (const stage of ['fetchFailure', 'bodyFailure']) {
    const failure = new Error('SYNTHETIC_HTTP_UNIT_' + stage);
    const session = await clientSession({[stage]: failure});
    await assert.rejects(session.completion, error => error === failure);
    assert.equal(session.fetches.length, 1);
    assert.deepEqual(session.signals, [10000]);
    assert.equal(session.logs.length, 0);
  }
});

test('actual adapter stops before token creation or invocation when the dispatch window is closed', async () => {
  const failure = new Error('native_dispatch_cutoff');
  const adapter = actualAdapter({guardFailure: failure});
  await assert.rejects(adapter.http(objectPath), error => error === failure);
  assert.equal(adapter.guards(), 1);
  assert.equal(adapter.calls.length, 0);
  assert.equal(adapter.tokens.length, 0);
  assert.equal(adapter.secrets.length, 0);
});

test('actual adapter rejects external paths and propagates client process failure without retry', async () => {
  for (const path of ['https://synthetic.invalid/object', '//synthetic.invalid/object']) {
    const adapter = actualAdapter();
    await assert.rejects(adapter.http(path), /local_http_path/);
    assert.equal(adapter.calls.length, 0);
  }
  const failure = new Error('SYNTHETIC_CLIENT_EXIT_ONLY');
  const adapter = actualAdapter({dockerFailure: failure});
  await assert.rejects(adapter.http(objectPath), error => error === failure);
  assert.equal(adapter.calls.length, 1);
});

test('actual command failure path redacts direct-client stderr before surfacing it', () => {
  const cleanSource = sourceBetween('const clean = s => {', 'function run(');
  const runSource = sourceBetween('function run(', 'const docker = ');
  const invocations = [];
  const run = isolatedFunction(`(() => {\n${cleanSource}\n${runSource}\nreturn run;\n})()`, {
    Buffer, secrets: [syntheticToken], executionDeadline: null,
    childEnv: () => ({}),
    spawnSync(exe, args, options) {
      invocations.push({exe, args, options});
      return {status: 1, stderr: syntheticToken + ' postgresql://synthetic-user:synthetic-password@synthetic.invalid/fixture', stdout: syntheticToken};
    },
  });
  assert.throws(() => run('docker', ['SYNTHETIC_ARGUMENT_ONLY'], {input: Buffer.from('SYNTHETIC_STDIN_ONLY')}), error => {
    assert.ok(error.message.includes('[target-secret]'));
    assert.ok(error.message.includes('[target-connection]'));
    assert.ok(!error.message.includes(syntheticToken));
    assert.ok(!error.message.includes('synthetic-password'));
    assert.ok(!error.message.includes('SYNTHETIC_STDIN_ONLY'));
    return true;
  });
  assert.equal(invocations.length, 1);
  assert.equal(invocations[0].exe, 'docker');
});
