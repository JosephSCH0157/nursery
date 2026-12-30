import { hasSupabaseConfig, supabase } from './forge/supabaseClient';
import { resolveActiveWorkspaceId as recognitionWorkspace } from './forge/workpiece-context';
import './scroll/adapter';
import './features/scroll/scroll-router';
import { bootTrace } from './boot/boot-trace';

const IRON_MINE_URL = 'https://discord.com/channels/1457026850407841834/1457026850407841837';

// Use the main entry point's client. The separately bundled ASR hook must
// not initialize another Supabase auth client or refresh timer.
let usageRequest = 0;
async function refreshRecognitionUsage() {
  const request = ++usageRequest;
  const host = document.querySelector('.asr-topbar');
  if (!host) return;
  const balance = host.querySelector<HTMLElement>('[data-recognition-balance]') ?? document.createElement('span');
  balance.dataset.recognitionBalance = 'true';
  balance.className = 'text-xs';
  if (!balance.isConnected) host.appendChild(balance);
  const workspace = recognitionWorkspace();
  balance.textContent = balance.title = '';
  if (!workspace || !hasSupabaseConfig) return;
  try {
    const { data, error } = await supabase.schema('tongs').rpc('read_my_anvil_usage', {p_workspace: workspace});
    if (request !== usageRequest || workspace !== recognitionWorkspace() || error || !data || data.owner) return;
    const minutes = (ms: number) => (ms / 60000).toLocaleString(undefined, {maximumFractionDigits: 2});
    balance.textContent = minutes(data.remaining_ms) + ' min left' +
      (data.notice ? ' · Studio ' + data.notice + '% used' : '');
    balance.title = minutes(data.used_ms) + ' of ' + minutes(data.included_ms) +
      ' min used · resets ' + new Date(data.reset_at).toLocaleDateString();
  } catch { /* Usage availability never controls recording. */ }
}
window.addEventListener('focus', refreshRecognitionUsage);
window.addEventListener('tp:recognition-usage', refreshRecognitionUsage);
void refreshRecognitionUsage();

bootTrace('index.ts:module-eval:start');
bootTrace('index.ts:static-imports:done', { scrollAdapter: true, scrollRouter: true });

try {
  window.addEventListener('tp:autoIntent', (ev: any) => {
    try {
      console.warn('[AUTO_INTENT] legacy tp:autoIntent event', ev?.detail);
      const on = ev?.detail?.on;
      const reason = ev?.detail?.reason;
      if (typeof on === 'boolean') {
        window.dispatchEvent(
          new CustomEvent('tp:auto:intent', { detail: { enabled: on, reason: reason ?? 'bridge:autoIntent' } }),
        );
      }
    } catch {}
  });
} catch {}

function isDisplayContext(): boolean {
  try {
    const params = new URLSearchParams(window.location.search || '');
    if (params.get('display') === '1') return true;
    const path = (window.location.pathname || '').toLowerCase();
    if (path.endsWith('/display.html') || path === '/display.html') return true;
    if ((window as any).__TP_FORCE_DISPLAY) return true;
  } catch {
    // ignore
  }
  return false;
}

function ensureDisplayMode(): void {
  if (!isDisplayContext()) return;
  try {
    (window as any).__TP_FORCE_DISPLAY = true;
  } catch {}
}

function shouldBypassAuth(): boolean {
  try {
    const search = String(window.location.search || '');
    const hash = String(window.location.hash || '');
    if (search.includes('ci=1') || search.includes('uiMock=1') || search.includes('mockFolder=1')) return true;
    if (hash.includes('ci=1') || hash.includes('uiMock=1')) return true;
    if ((window as any).__TP_SKIP_AUTH === true) return true;
  } catch {
    // ignore
  }
  return false;
}

function getRedirectTarget(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

function buildLoginUrl(): string {
  const target = encodeURIComponent(getRedirectTarget());
  return `/login?next=${target}`;
}

function redirectToLogin(): void {
  try {
    window.location.assign(buildLoginUrl());
  } catch {
    // ignore
  }
}

function isIronMinePath(path: string): boolean {
  const clean = (path || '').toLowerCase();
  return clean === '/iron-mine' || clean === '/iron-mine.html' || clean === '/ironmine' || clean === '/ironmine.html';
}

async function maybeHandleIronMineRoute(): Promise<boolean> {
  if (!isIronMinePath(window.location.pathname)) return false;
  if (shouldBypassAuth()) {
    redirectToLogin();
    return true;
  }
  if (!hasSupabaseConfig) {
    redirectToLogin();
    return true;
  }

  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) {
      window.location.assign(IRON_MINE_URL);
      return true;
    }
  } catch {
    // fall through to login
  }

  redirectToLogin();
  return true;
}

(async () => {
  bootTrace('index.ts:preflight:start');
  ensureDisplayMode();
  if (isDisplayContext()) {
    bootTrace('index.ts:preflight:display-context:return');
    return;
  }
  const handledIronMine = await maybeHandleIronMineRoute();
  bootTrace('index.ts:preflight:iron-mine', { handled: handledIronMine });
  if (handledIronMine) return;
  bootTrace('index.ts:import:index-app:start');
  await import('./index-app');
  bootTrace('index.ts:import:index-app:resolved');
})().catch((err) => {
  bootTrace('index.ts:preflight:error', { error: String(err) });
  try { console.error('[TP-BOOT] preflight failed', err); } catch {}
  if (isDisplayContext()) {
    bootTrace('index.ts:fallback-import:skipped-display-context');
    return;
  }
  bootTrace('index.ts:fallback-import:index-app:start');
  void import('./index-app')
    .then(() => {
      bootTrace('index.ts:fallback-import:index-app:resolved');
    })
    .catch((importErr) => {
      bootTrace('index.ts:fallback-import:index-app:rejected', { error: String(importErr) });
    });
});
