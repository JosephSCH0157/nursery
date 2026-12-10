import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { createGunzip, createInflate, createBrotliDecompress } from "node:zlib";

/** Research may reach public web servers only. Conservative exclusions include
 * transition/documentation ranges, not just RFC1918 and localhost. */
export function isPublicResearchAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const n = address.split('.').reduce((value, part) => (value * 256) + Number(part), 0);
    return ![
      [0x00000000, 8], [0x0a000000, 8], [0x64400000, 10], [0x7f000000, 8],
      [0xa9fe0000, 16], [0xac100000, 12], [0xc0000000, 24], [0xc0000200, 24],
      [0xc0586300, 24], [0xc0a80000, 16], [0xc6120000, 15], [0xc6336400, 24],
      [0xcb007100, 24], [0xe0000000, 3],
    ].some(([base, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits)));
  }
  if (isIP(address) !== 6) return false;
  // Only native global unicast. Exclude tunnelling, special-purpose and docs.
  const value = new URL(`http://[${address}]/`).hostname.slice(1, -1).toLowerCase();
  return /^[23]/.test(value) && !/^(?:2001:(?:[01]?[0-9a-f]{1,2}:|db8:)|2002:|3fff:)/.test(value);
}

export function validateResearchUrl(input: string): URL {
  const url = new URL(input);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')))
    throw new Error('research_destination_denied');
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(?:localhost|local|internal|home|lan)$/.test(host)
    || (isIP(host) && !isPublicResearchAddress(host))) throw new Error('research_destination_denied');
  return url;
}

type Address = { address: string; family: number };
export async function resolveResearchDestination(url: URL, resolver: (host: string) => Promise<Address[]> = host => lookup(host, { all: true, verbatim: true })): Promise<Address> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolver(host);
  if (!addresses.length || addresses.some(item => !isPublicResearchAddress(item.address)))
    throw new Error('research_destination_denied');
  return addresses[0];
}

/** Each socket is pinned to an already validated address. No second DNS lookup,
 * shared proxy/agent, automatic redirect, or cross-origin credential forwarding. */
export function createPublicResearchFetch(dependencies: {
  resolve?: typeof resolveResearchDestination;
  request?: typeof httpsRequest;
  onDispatch?: () => void;
} = {}): typeof fetch {
return async (input, init) => {
  const initial = input instanceof Request ? input : null;
  const method = (init?.method ?? initial?.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') throw new Error('research_method_denied');
  const headers = new Headers(init?.headers ?? initial?.headers);
  headers.delete('host'); headers.delete('cookie'); headers.delete('proxy-authorization');
  headers.set('accept-encoding', 'identity');
  const signal = AbortSignal.any([init?.signal ?? initial?.signal ?? new AbortController().signal, AbortSignal.timeout(8_000)]);
  let url = validateResearchUrl(String(initial?.url ?? input));
  for (let hop = 0; hop <= 5; hop++) {
    const pinned = await new Promise<Address>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) { abort(); return; }
      (dependencies.resolve ?? resolveResearchDestination)(url).then(resolve, reject)
        .finally(() => signal.removeEventListener('abort', abort));
    });
    signal.throwIfAborted();
    dependencies.onDispatch?.();
    const response = await new Promise<Response>((resolve, reject) => {
      const request = (dependencies.request ?? (url.protocol === 'https:' ? httpsRequest : httpRequest))(url, {
        method, headers: Object.fromEntries(headers), agent: false, signal, family: pinned.family,
        lookup: (_host, _options, callback) => callback(null, pinned.address, pinned.family),
      }, incoming => {
        const responseHeaders = new Headers();
        for (const [key, value] of Object.entries(incoming.headers)) {
          if (value != null && !['content-encoding', 'transfer-encoding'].includes(key)) responseHeaders.set(key, Array.isArray(value) ? value.join(', ') : value);
        }
        const status = incoming.statusCode ?? 502;
        if (status < 200 || status > 599) { incoming.destroy(); reject(new Error('research_status_denied')); return; }
        // Redirect bodies are irrelevant and must not keep a socket alive.
        if ([301, 302, 303, 307, 308].includes(status)) {
          incoming.destroy(); resolve(new Response(null, { status, headers: responseHeaders })); return;
        }
        const encoding = String(incoming.headers['content-encoding'] ?? 'identity').toLowerCase();
        const decoder = encoding === 'gzip' ? createGunzip() : encoding === 'deflate' ? createInflate()
          : encoding === 'br' ? createBrotliDecompress() : null;
        if (!decoder && encoding !== 'identity') { incoming.destroy(); reject(new Error('research_encoding_denied')); return; }
        const body = decoder ? incoming.pipe(decoder) : incoming;
        if (decoder) responseHeaders.delete('content-length');
        const chunks: Buffer[] = []; let length = 0; let wireBytes = 0;
        incoming.on('error', reject);
        incoming.on('data', (chunk: Buffer) => { wireBytes += chunk.length; if (wireBytes > 1024 * 1024) incoming.destroy(new Error('research_response_too_large')); });
        body.on('error', reject);
        body.on('data', (chunk: Buffer) => {
          length += chunk.length;
          if (length > 1024 * 1024) { incoming.destroy(); body.destroy(); reject(new Error('research_response_too_large')); return; }
          chunks.push(chunk);
        });
        body.on('end', () => resolve(new Response(method === 'HEAD' || [204, 205, 304].includes(status) ? null : Buffer.concat(chunks), { status, headers: responseHeaders })));
      });
      request.on('socket', socket => socket.once('connect', () => {
        // The fixed lookup already prevents rebinding; additionally check the
        // actual peer before accepting any response from the connection.
        if (socket.remoteAddress !== pinned.address && socket.remoteAddress !== `::ffff:${pinned.address}`)
          request.destroy(new Error('research_peer_mismatch'));
      }));
      request.on('error', reject);
      request.end();
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) {
      Object.defineProperties(response, { url: { value: url.href }, redirected: { value: hop > 0 } });
      return response;
    }
    const location = response.headers.get('location');
    if (init?.redirect === 'error' || initial?.redirect === 'error') throw new Error('research_redirect_denied');
    if (!location || hop === 5) throw new Error('research_redirect_denied');
    const next = validateResearchUrl(new URL(location, url).href);
    if (next.origin !== url.origin) {
      // Redirect destinations never inherit any API credential header.
      for (const key of Array.from(headers.keys())) if (!['accept', 'accept-language', 'accept-encoding', 'user-agent'].includes(key)) headers.delete(key);
    }
    url = next;
  }
  throw new Error('research_redirect_denied');
};
}

export const publicResearchFetch = createPublicResearchFetch();
