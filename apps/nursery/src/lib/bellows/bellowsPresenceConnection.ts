// Transport for the existing presence UI. Supabase owns identity, capability
// validity and host authority; tab state and payload role fields grant nothing.
type RpcClient = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> };
export async function exchangeBellowsPresence(client: RpcClient, sessionId: string, token: string | null,
  action: 'join' | 'guest' | 'host', presence: unknown = null, signal: unknown = null) {
  const result = await client.rpc('resolve_bellows_join_link', { p_session_id: sessionId,
    p_connection_token: token, p_action: action, p_presence: presence, p_host_signal: signal });
  if (result.error || !result.data || typeof result.data !== 'object') throw new Error('Bellows connection is unavailable, expired or revoked.');
  return result.data as { resolved: unknown; connection_token: string | null; presence_key: string;
    presences: Record<string, unknown[]>; host_signal: unknown };
}
export function createBellowsPresenceConnection(client: RpcClient, sessionId: string,
  guestToken: string | null = null) {
  let state: Record<string, unknown[]> = {}, stopped = false, polling = false;
  let statusCallback: ((status: string) => void) | null = null;
  let presence: unknown = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const listeners: Array<{ type: string; callback: (value: unknown) => void }> = [];
  const exchange = async (hostSignal: unknown = null) => {
    if (stopped) throw new Error('Bellows connection is closed.');
    const result = await exchangeBellowsPresence(client, sessionId, guestToken, guestToken ? 'guest' : 'host', presence, hostSignal);
    if (stopped) return;
    state = result.presences;
    for (const listener of listeners) {
      if (listener.type === 'presence') listener.callback({});
      if (listener.type === 'broadcast') listener.callback(result.host_signal);
    }
  };
  const fail = () => {
    stopped = true; state = {};
    if (timer) clearInterval(timer);
    for (const listener of listeners) listener.callback(null);
    statusCallback?.('CHANNEL_ERROR');
  };
  const connection = {
    on(type: string, _filter: unknown, callback: (value: unknown) => void) { listeners.push({ type, callback }); return connection; },
    presenceState: () => state,
    subscribe(callback: (status: string) => void) {
      statusCallback = callback;
      void exchange().then(() => { if (!stopped) callback('SUBSCRIBED'); }).catch(fail);
      timer = setInterval(() => {
        if (stopped || polling) return;
        polling = true;
        void exchange().catch(fail).finally(() => { polling = false; });
      }, 2000);
      return connection;
    },
    async track(payload: unknown) { presence = payload; try { await exchange(); } catch (error) { fail(); throw error; } },
    async send(message: { payload: unknown; type?: string; event?: string }) { try { await exchange(message.payload); } catch (error) { fail(); throw error; } },
    async unsubscribe() { stopped = true; state = {}; if (timer) clearInterval(timer); },
  };
  return connection;
}
export type BellowsPresenceConnection = ReturnType<typeof createBellowsPresenceConnection>;
