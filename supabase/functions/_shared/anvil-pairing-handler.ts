type PairingConfig = {
  supabaseUrl: string;
  serviceRoleKey: string;
  allowedOrigins: string[];
  allowedDisplayPaths?: string[];
  renderQr: (url: string) => Promise<string>;
  fetchImpl?: typeof fetch;
};

async function boundedBody(request: Request, signal: AbortSignal): Promise<Record<string, unknown>> {
  if (!request.body) throw new Error('invalid_request');
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const next = await new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
        const abort = () => { void reader.cancel().catch(() => undefined); reject(signal.reason); };
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
        reader.read().then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
      });
      if (next.done) break;
      size += next.value.byteLength;
      if (size > 16 * 1024) { await reader.cancel(); throw new Error('invalid_request'); }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const body = JSON.parse(new TextDecoder().decode(bytes));
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid_request');
  return body;
}

export function createAnvilPairingHandler(config: PairingConfig) {
  const allowed = new Set(config.allowedOrigins.map(value => new URL(value).origin));
  const paths = new Set(config.allowedDisplayPaths ?? ['/display.html', '/anvil/display.html']);
  const fetchImpl = config.fetchImpl ?? fetch;
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin');
    const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin' });
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
    if (origin && !allowed.has(origin)) return json(403, { error: 'origin_denied' });
    if (origin) headers.set('access-control-allow-origin', origin);
    headers.set('access-control-allow-headers', 'authorization, x-client-info, apikey, content-type');
    headers.set('access-control-allow-methods', 'POST, OPTIONS');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const match = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i);
    if (!match || match[1].length > 16 * 1024) return json(401, { error: 'authentication_required' });
    if (!config.supabaseUrl || !config.serviceRoleKey || allowed.size === 0) return json(503, { error: 'pairing_unavailable' });
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
    let body: Record<string, unknown>;
    try { body = await boundedBody(request, signal); } catch { return json(400, { error: 'invalid_request' }); }
    let base: URL; const path = body.pairPath ?? '/display.html';
    const ttl = body.ttlMinutes ?? 10;
    const metadata = body.metadata ?? {};
    try {
      base = new URL(String(body.baseUrl ?? ''));
      if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.pathname !== '/' || base.search || base.hash
        || !allowed.has(base.origin) || typeof path !== 'string' || !paths.has(path)
        || !Number.isInteger(ttl) || Number(ttl) < 1 || Number(ttl) > 10
        || !metadata || typeof metadata !== 'object' || Array.isArray(metadata)
        || new TextEncoder().encode(JSON.stringify(metadata)).byteLength > 2048) throw new Error('invalid_request');
    } catch { return json(400, { error: 'invalid_request' }); }
    try {
      // Auth validates signature, audience, expiry and current user state. Never
      // derive issuance authority by decoding an unverified JWT payload.
      const authentication = await fetchImpl(`${config.supabaseUrl}/auth/v1/user`, {
        headers: { apikey: config.serviceRoleKey, authorization: `Bearer ${match[1]}` }, redirect: 'error', signal,
      });
      if (!authentication.ok) return json(authentication.status >= 500 ? 503 : 401, { error: 'authentication_required' });
      const user = await authentication.json();
      if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(user?.id ?? '') || user?.is_anonymous === true)
        return json(401, { error: 'authentication_required' });
      const random = crypto.getRandomValues(new Uint8Array(32));
      const token = btoa(String.fromCharCode(...random)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
      const pairUrl = new URL(path, base.origin); pairUrl.searchParams.set('pair', token);
      const qrSvg = await config.renderQr(pairUrl.href);
      const issued = await fetchImpl(`${config.supabaseUrl}/rest/v1/rpc/issue_anvil_display_pair_session`, {
        method: 'POST', redirect: 'error', signal,
        headers: { apikey: config.serviceRoleKey, authorization: `Bearer ${config.serviceRoleKey}`, 'content-type': 'application/json', 'content-profile': 'tongs', 'accept-profile': 'tongs' },
        body: JSON.stringify({ p_user_id: user.id, p_token: token, p_ttl_minutes: ttl, p_metadata: metadata }),
      });
      if (!issued.ok) return json(503, { error: 'pairing_unavailable' });
      const receipt = await issued.json();
      if (receipt?.disposition !== 'issued') return json(receipt?.code === 'pairing_rate_limited' ? 429 : 403, { error: receipt?.code === 'pairing_rate_limited' ? 'pairing_rate_limited' : 'pairing_not_authorized' });
      const expiresAt = receipt.expires_at;
      if (typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt))) return json(503, { error: 'pairing_unavailable' });
      return json(200, { token, pairUrl: pairUrl.href, qrSvg, expiresAt });
    } catch { return json(503, { error: 'pairing_unavailable' }); }
  };
}
