import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createServer, request as requireHttp } from 'node:http';
import { once } from 'node:events';
import type { request as httpsRequest } from 'node:https';
import { authorizeHearthEpisode } from '../server/hearth/hearth-episode-authority';
import { createPublicResearchFetch, isPublicResearchAddress, resolveResearchDestination, validateResearchUrl } from '../server/hearth/public-research-fetch';
import { createHearthAiHandler } from '../server/hearth/create-hearth-ai-handler';
import type { HearthRuntimeConfig } from '../server/hearth/hearth-runtime-config';
import { HEARTH_AI_ROUTES } from '../../hearth/src/lib/hearth-ai-runtime-contract';

const workspaceId = '11111111-1111-4111-8111-111111111111';
const episodeId = '22222222-2222-4222-8222-222222222222';

test('readiness is authenticated configuration only and never spends Brave quota', async () => {
  let runs = 0;
  const config: HearthRuntimeConfig = {
    model: 'gpt-5.3', sttModel: 'gpt-4o-mini-transcribe', configuredBillingMode: 'byo', initialTokenBalance: null,
    supabaseUrl: 'https://db.invalid', supabaseServiceRoleKey: null, supabaseRpcKey: 'synthetic-key', sttBucket: 'forge-workpieces',
    disableForgeLaneAi: false, disableUserKeys: false, disableExpensiveAiActions: false, disableCdcGeneration: false,
    resolveUserIdForAccessToken: async token => token === 'caller-token' ? workspaceId : null,
    researchApiKey: 'synthetic-brave-key',
    researchRuntime: { run: async () => { runs++; throw new Error('Unadmitted provider call'); } },
  };
  const handler = createHearthAiHandler(config);
  const req = (token: string, method = 'GET') => new Request(`https://forge.invalid${HEARTH_AI_ROUTES.researchReadiness}`, { method, headers: { authorization: `Bearer ${token}` } });
  assert.equal((await handler(req('invalid'))).status, 401);
  assert.equal((await handler(req('caller-token','POST'))).status, 405);
  for (let i = 0; i < 5; i++) {
    const response = await handler(req('caller-token'));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, readiness_mode: 'configuration_only', provider_status: 'configured_not_probed', runtime_status: 'unverified', source_count: 0 });
  }
  assert.equal(runs, 0);
});
test('caller scope requires membership and matching episode, with caller JWT on each read', async t => {
  let member = true; let matching = true; const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)); calls.push(url.pathname);
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer caller-token');
    if (url.pathname.endsWith('/can_access_workspace')) return Response.json(member);
    assert.equal(url.searchParams.get('workspace_id'), `eq.${workspaceId}`);
    assert.equal(url.searchParams.get('id'), `eq.${episodeId}`);
    return Response.json(matching ? { id: episodeId, workspace_id: workspaceId, deleted_at: null, archived_at: null } : null);
  });
  const args = { supabaseUrl: 'https://db.invalid', apiKey: 'synthetic-key', accessToken: 'caller-token', workspaceId, episodeId };
  assert.ok(await authorizeHearthEpisode(args));
  matching = false; assert.equal(await authorizeHearthEpisode(args), null);
  calls.length = 0; member = false;
  assert.equal(await authorizeHearthEpisode(args), null);
  assert.deepEqual(calls, ['/rest/v1/rpc/can_access_workspace']);
});

test('public network filter rejects local, special, mapped and transition addresses', () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '100.64.0.1', '172.16.0.1', '192.168.1.1', '0.0.0.0', '224.0.0.1', '198.18.1.1', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1', '2001:db8::1', '2002:7f00:1::1']) assert.equal(isPublicResearchAddress(ip), false, ip);
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) assert.equal(isPublicResearchAddress(ip), true, ip);
  for (const url of ['http://2130706433/', 'http://0x7f000001/', 'http://localhost./', 'file:///etc/passwd', 'http://user:pass@public.invalid/', 'https://public.invalid:8443/']) assert.throws(() => validateResearchUrl(url));
});

test('DNS mixed answers and rebinding resolution fail closed', async () => {
  const url = validateResearchUrl('https://public.invalid/');
  await assert.rejects(resolveResearchDestination(url, async () => [{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }]), /destination_denied/);
  await assert.rejects(resolveResearchDestination(url, async () => [{ address: '169.254.169.254', family: 4 }]), /destination_denied/);
});

function transport(responses: Array<{ status: number; location?: string; body?: string; peer?: string }>, observed: Array<Record<string, unknown>>) {
  return ((url: URL, options: Record<string, any>, callback: (response: any) => void) => {
    const reply = responses.shift(); assert.ok(reply, 'unexpected network call');
    observed.push({ url: url.href, headers: options.headers });
    const request = new EventEmitter() as any;
    request.destroy = (error: Error) => { request.emit('error', error); };
    request.end = () => queueMicrotask(() => {
      options.lookup(url.hostname, {}, (error: unknown, address: string, family: number) => {
        assert.equal(error, null); assert.equal(address, '93.184.216.34'); assert.equal(family, 4);
      });
      const socket = new EventEmitter() as any; socket.remoteAddress = reply.peer ?? '93.184.216.34';
      request.emit('socket', socket); socket.emit('connect');
      if (reply.peer) return;
      const response = Readable.from([Buffer.from(reply.body ?? '')]) as any;
      response.statusCode = reply.status; response.headers = reply.location ? { location: reply.location } : { 'content-type': 'text/plain' };
      callback(response);
    });
    return request;
  }) as unknown as typeof httpsRequest;
}

test('public redirects remain pinned and cross-origin credentials are removed', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const fetcher = createPublicResearchFetch({ resolve: async () => ({ address: '93.184.216.34', family: 4 }), request: transport([{ status: 302, location: 'https://other.invalid/article' }, { status: 200, body: 'Public article' }], calls) });
  const response = await fetcher('https://public.invalid/', { headers: { authorization: 'secret', 'X-Subscription-Token': 'secret', accept: 'text/plain' } });
  assert.equal(await response.text(), 'Public article');
  assert.equal(response.url, 'https://other.invalid/article');
  assert.equal(response.redirected, true);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].headers, { accept: 'text/plain', 'accept-encoding': 'identity' });
});

test('native Node socket transport pins lookup and preserves response URL', async () => {
  const server = createServer((_request, response) => response.end('Synthetic local article'));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const address = server.address() as { port: number };
  try {
    // Injected test resolver/port only. Production never permits this target.
    const fetcher = createPublicResearchFetch({
      resolve: async () => ({ address: '127.0.0.1', family: 4 }),
      request: ((url: URL, options: any, callback: any) => {
        const request = requireHttp(new URL(`http://synthetic.invalid:${address.port}/article`), options, callback);
        return request;
      }) as unknown as typeof httpsRequest,
    });
    const response = await fetcher('http://synthetic.invalid/article');
    assert.equal(await response.text(), 'Synthetic local article');
    assert.equal(response.url, 'http://synthetic.invalid/article');
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});

test('real chat handler authorizes attachment scope and still requires funding before model dispatch', async t => {
  const observed: string[] = [];
  let matching = false; let modelPrompt = '';
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)); observed.push(url.pathname);
    if (url.pathname.endsWith('/can_access_workspace')) return Response.json(true);
    if (url.pathname.endsWith('/episodes')) return Response.json(matching ? { id: episodeId, workspace_id: workspaceId } : null);
    if (url.pathname.endsWith('/hearth_attachments')) {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer caller-token');
      assert.equal(url.searchParams.get('workspace_id'), `eq.${workspaceId}`);
      assert.equal(url.searchParams.get('episode_id'), `eq.${episodeId}`);
      return Response.json([{ id: '44444444-4444-4444-8444-444444444444', filename: 'synthetic.txt', parse_status: 'ready', extracted_text: 'Authorized synthetic attachment body' }]);
    }
    if (url.hostname === 'api.openai.com') {
      modelPrompt = JSON.stringify(JSON.parse(String(init?.body)).messages);
      return Response.json({ choices: [{ message: { content: JSON.stringify({ assistantText: 'Here is the summary.', ops: [], script_text: null, tag_audit: null }) } }], usage: { total_tokens: 10 } });
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return Response.json({});
    throw new Error(`Unexpected privileged request: ${url.pathname}`);
  });
  const config: HearthRuntimeConfig = {
    model: 'gpt-5.3', sttModel: 'gpt-4o-mini-transcribe', configuredBillingMode: 'byo', initialTokenBalance: null,
    supabaseUrl: 'https://db.invalid', supabaseServiceRoleKey: null, supabaseRpcKey: 'synthetic-key', sttBucket: 'forge-workpieces',
    disableForgeLaneAi: false, disableUserKeys: false, disableExpensiveAiActions: false, disableCdcGeneration: false,
    resolveUserIdForAccessToken: async () => '33333333-3333-4333-8333-333333333333', textApiKey: 'synthetic-key',
  };
  const handler = createHearthAiHandler(config);
  const request = (token: string | null) => new Request(`https://forge.invalid${HEARTH_AI_ROUTES.chat}`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ lane: 'byo', messages: [{ role: 'user', content: 'I have too many directions and none of them are landing.' }], episode_context: { episodeId, workspaceId, body: '', title: 'Synthetic episode' }, attachment_context: { includeEpisodeAttachments: true } }),
  });
  assert.equal((await handler(request(null))).status, 401);
  assert.deepEqual(observed, []);
  assert.equal((await handler(request('caller-token'))).status, 403);
  assert.deepEqual(observed, ['/rest/v1/rpc/can_access_workspace', '/rest/v1/episodes']);
  matching = true;
  const legitimate = await handler(request('caller-token'));
  // This fixture supplies a platform key with no funding handle. Membership
  // permits scoped reads; it does not authorize a platform-funded model call.
  assert.equal(legitimate.status, 403);
  assert.equal((await legitimate.json()).code, 'funding_context_required');
  assert.ok(observed.includes('/rest/v1/hearth_attachments'));
  assert.equal(modelPrompt, '');
});

test('public-to-private redirects and mismatched connected peers cause no follow-up call', async () => {
  for (const reply of [{ status: 302, location: 'http://169.254.169.254/latest/meta-data/' }, { status: 200, peer: '127.0.0.1' }]) {
    const calls: Array<Record<string, unknown>> = [];
    const fetcher = createPublicResearchFetch({ resolve: async () => ({ address: '93.184.216.34', family: 4 }), request: transport([reply], calls) });
    await assert.rejects(fetcher('https://public.invalid/'), /destination_denied|peer_mismatch/);
    assert.equal(calls.length, 1);
  }
});
