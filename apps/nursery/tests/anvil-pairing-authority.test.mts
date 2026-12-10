import assert from 'node:assert/strict';
import test from 'node:test';
import { createAnvilPairingHandler } from '../../../supabase/functions/_shared/anvil-pairing-handler';
import { supabase } from '../../anvil/src/forge/supabaseClient';
import { requestPairQr, isTrustedPairingEndpoint } from '../../anvil/src/pairing/pairing-api';

const userId = '11111111-1111-4111-8111-111111111111';
const origin = 'https://forge.invalid';
function fixture(options: { authStatus?: number; anonymous?: boolean; disposition?: string; code?: string; allowedOrigins?: string[] } = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const handler = createAnvilPairingHandler({ supabaseUrl: 'https://db.invalid', serviceRoleKey: 'server-synthetic-key', allowedOrigins: options.allowedOrigins ?? [origin], renderQr: async () => '<svg></svg>', fetchImpl: async (input, init) => {
    const url = String(input); calls.push({ url, init });
    assert.equal(init?.redirect, 'error');
    if (url.endsWith('/auth/v1/user')) {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer user-session-token');
      return Response.json({ id: userId, is_anonymous: options.anonymous ?? false }, { status: options.authStatus ?? 200 });
    }
    assert.equal(url, 'https://db.invalid/rest/v1/rpc/issue_anvil_display_pair_session');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.p_user_id, userId);
    assert.match(body.p_token, /^[A-Za-z0-9_-]{43}$/);
    return Response.json({ disposition: options.disposition ?? 'issued', code: options.code, expires_at: new Date(Date.now()+600_000).toISOString() });
  } });
  return { handler, calls };
}
const request = (body: unknown = { baseUrl: origin, pairPath: '/anvil/display.html', ttlMinutes: 10, metadata: { role: 'display', app: 'anvil' } }, authorization: string | null = 'Bearer user-session-token', requestOrigin = origin) => new Request('https://edge.invalid/pair-qr', { method: 'POST', headers: { origin: requestOrigin, 'content-type': 'application/json', ...(authorization ? { authorization } : {}) }, body: JSON.stringify(body) });

test('missing, forged and anonymous sessions cannot mint pairing tokens', async () => {
  const missing = fixture(); assert.equal((await missing.handler(request(undefined, null))).status, 401); assert.equal(missing.calls.length, 0);
  for (const options of [{ authStatus: 401 }, { anonymous: true }]) {
    const f = fixture(options); assert.equal((await f.handler(request())).status, 401); assert.equal(f.calls.length, 1);
  }
});
test('verified admitted session preserves QR, token identity, display URL and bounded expiry', async () => {
  const f = fixture(); const response = await f.handler(request()); assert.equal(response.status, 200);
  const body = await response.json(); const issued = JSON.parse(String(f.calls[1].init?.body));
  assert.equal(body.token, issued.p_token); assert.equal(body.qrSvg, '<svg></svg>');
  assert.equal(new URL(body.pairUrl).origin, origin); assert.equal(new URL(body.pairUrl).pathname, '/anvil/display.html');
  assert.equal(new URL(body.pairUrl).searchParams.get('pair'), body.token);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(f.calls.length, 2);
});
test('unadmitted users and atomic quota denials fail closed without token disclosure', async () => {
  for (const [code, status] of [['account_not_admitted',403], ['pairing_rate_limited',429]] as const) {
    const f=fixture({ disposition:'denied', code }); const response=await f.handler(request()); assert.equal(response.status,status);
    assert.doesNotMatch(await response.text(), /pairUrl|qrSvg|token/);
  }
});
test('unapproved destinations, escaping display paths, oversized bodies and TTL fail before Auth/DB calls', async () => {
  for (const body of [{ baseUrl:'https://evil.invalid' }, { baseUrl:origin,pairPath:'//evil.invalid/display.html' }, { baseUrl:origin,pairPath:'/anvil/../display.html' }, { baseUrl:origin,ttlMinutes:100000 }, { baseUrl:origin,ttlMinutes:0 }, { baseUrl:origin,metadata:[] }, { baseUrl:origin,metadata:{ huge:'x'.repeat(2049) } }, { baseUrl:origin,huge:'x'.repeat(20_000) }]) {
    const f=fixture(); assert.equal((await f.handler(request(body))).status,400); assert.equal(f.calls.length,0);
  }
  const f=fixture(); assert.equal((await f.handler(request(undefined,'Bearer user-session-token','https://evil.invalid'))).status,403); assert.equal(f.calls.length,0);
});
test('explicitly configured local origins preserve isolated native testing', async () => {
  const local='http://127.0.0.1:5181'; const f=fixture({ allowedOrigins:[local] });
  const response=await f.handler(request({ baseUrl:local,pairPath:'/display.html' },'Bearer user-session-token',local));
  assert.equal(response.status,200); assert.equal(new URL((await response.json()).pairUrl).origin,local);
});
test('Anvil client fails before network without session and sends the user token when signed in', async t => {
  let session: unknown=null; let calls=0;
  t.mock.method(supabase.auth,'getSession',async () => ({ data:{ session },error:null }));
  t.mock.method(globalThis,'fetch',async (_input: unknown,init?: RequestInit) => { calls++; assert.equal(new Headers(init?.headers).get('authorization'),'Bearer user-session-token'); return Response.json({ token:'synthetic',pairUrl:`${origin}/display.html?pair=synthetic`,qrSvg:'<svg></svg>',expiresAt:new Date(Date.now()+600_000).toISOString() }); });
  await assert.rejects(requestPairQr({ baseUrl:origin }),/Sign in to Forge/); assert.equal(calls,0);
  session={ access_token:'user-session-token',user:{ id:userId,is_anonymous:false } };
  assert.equal((await requestPairQr({ baseUrl:origin })).token,'synthetic'); assert.equal(calls,1);
});
test('user session credentials cannot be forwarded to a substituted pairing endpoint', () => {
  const project='https://project.supabase.co';
  assert.equal(isTrustedPairingEndpoint('https://project.functions.supabase.co/pair-qr',project),true);
  assert.equal(isTrustedPairingEndpoint(`${project}/functions/v1/pair-qr`,project),true);
  assert.equal(isTrustedPairingEndpoint('http://127.0.0.1:5181/pair-qr',project,'http://127.0.0.1:5181'),true);
  for (const value of ['https://evil.invalid/pair-qr','https://other.functions.supabase.co/pair-qr','https://project.functions.supabase.co/pair-qr?redirect=evil','http://project.functions.supabase.co/pair-qr']) assert.equal(isTrustedPairingEndpoint(value,project),false);
});
