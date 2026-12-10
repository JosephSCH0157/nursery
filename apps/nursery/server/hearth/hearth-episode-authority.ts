import { createClient } from '@supabase/supabase-js';

/** Caller JWT remains on every read, so attachment RLS rechecks authority even
 * if membership is revoked after this request's initial scope validation. */
export async function authorizeHearthEpisode(args: {
  supabaseUrl: string; apiKey: string; accessToken: string;
  workspaceId: string; episodeId: string;
}) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!args.accessToken || !uuid.test(args.workspaceId) || !uuid.test(args.episodeId)) return null;
  const client = createClient(args.supabaseUrl, args.apiKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${args.accessToken}` } },
  });
  const store = client.schema('tongs');
  const scope = await store.rpc('can_access_workspace', { _workspace_id: args.workspaceId });
  if (scope.error || scope.data !== true) return null;
  const episode = await store.from('episodes').select('id,workspace_id,deleted_at,archived_at')
    .eq('workspace_id', args.workspaceId).eq('id', args.episodeId).maybeSingle();
  if (episode.error || !episode.data || episode.data.deleted_at || episode.data.archived_at) return null;
  return client;
}
