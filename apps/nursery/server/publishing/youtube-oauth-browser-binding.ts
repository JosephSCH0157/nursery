import crypto from 'node:crypto';

const validState = (state: string) => /^[A-Za-z0-9_-]{43}$/.test(state);
function name(state: string) { return `__Host-forge-youtube-${crypto.createHash('sha256').update(state).digest('hex')}`; }

export function readYoutubeBrowserState(request: Request, state: string): string | null {
  if (!validState(state)) return null;
  const matches = (request.headers.get('cookie') ?? '').split(';').map(part => part.trim())
    .filter(part => part.startsWith(`${name(state)}=`));
  return matches.length === 1 ? matches[0].slice(name(state).length + 1) : null;
}

export function hasYoutubeBrowserBinding(state: string, browserState: string | null | undefined): boolean {
  return Boolean(validState(state) && browserState && validState(browserState)
    && crypto.timingSafeEqual(Buffer.from(state), Buffer.from(browserState)));
}

export function youtubeBrowserCookie(state: string, clear = false): string {
  if (!validState(state)) throw new Error('oauth_state_invalid');
  return `${name(state)}=${clear ? '' : state}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : 600}`;
}
