import { createClient } from "@supabase/supabase-js";
import { readYoutubeBrowserState, youtubeBrowserCookie } from './youtube-oauth-browser-binding';
import {
  completeYoutubeConnection,
  disconnectYoutubeConnection,
  initiateYoutubeConnection,
  refreshYoutubeConnection,
  rejectYoutubeConnectionCallback,
  YoutubeConnectionError,
  type PublishingRpc,
  type YoutubeConnectionConfig,
} from "./youtube-connection-service";

export type YoutubeConnectionRuntimeConfig = YoutubeConnectionConfig & { supabaseUrl: string; serviceRoleKey: string; rpcKey: string };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
function bearer(request: Request): string | null { const match = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i); return match?.[1]?.trim() || null; }
async function body(request: Request): Promise<Record<string, unknown>> { try { const value = await request.json(); return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; } catch { return {}; } }
function text(value: unknown): string | null { return typeof value === "string" && value.trim() ? value.trim() : null; }

async function userRpc(config: YoutubeConnectionRuntimeConfig, token: string, fn: string, payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: unknown }> {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: config.rpcKey, authorization: `Bearer ${token}`, "content-profile": "tongs", "accept-profile": "tongs", "content-type": "application/json" }, body: JSON.stringify(payload) });
  let data: unknown = null; try { data = await response.json(); } catch { data = null; }
  return { ok: response.ok, status: response.status, data };
}

export function createYoutubeConnectionHandler(config: YoutubeConnectionRuntimeConfig) {
  const service = createClient(config.supabaseUrl, config.serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const rpcClient = service.schema("tongs") as unknown as PublishingRpc;
  async function user(request: Request): Promise<{ id: string; token: string } | null> {
    const token = bearer(request); if (!token) return null;
    const result = await service.auth.getUser(token); return result.data.user?.id ? { id: result.data.user.id, token } : null;
  }
  return async (request: Request): Promise<Response> => {
    const pathname = new URL(request.url).pathname;
    try {
      if (pathname.endsWith("/publishing-youtube-callback")) {
        if (request.method !== "GET") return json(405, { ok: false, code: "method_not_allowed" });
        const url = new URL(request.url), code = url.searchParams.get("code"), state = url.searchParams.get("state"), providerError = url.searchParams.get("error");
        if (!state || url.searchParams.has("workspace_id") || url.searchParams.has("destination_id")) return json(400, { ok: false, code: "oauth_callback_invalid" });
        const browserState = readYoutubeBrowserState(request, state);
        if (providerError) { await rejectYoutubeConnectionCallback({ rpc: rpcClient, state, browserState, providerError, config }); const response = json(400, { ok: false, code: providerError === "access_denied" ? "oauth_access_denied" : "oauth_provider_error" }); response.headers.set('set-cookie', youtubeBrowserCookie(state, true)); return response; }
        if (!code) return json(400, { ok: false, code: "oauth_callback_invalid" });
        const result = await completeYoutubeConnection({ rpc: rpcClient, code, state, browserState, config });
        if (request.headers.get("accept")?.includes("text/html")) {
          return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><title>YouTube connected</title><main><h1>YouTube connected</h1><p>Channels discovered: ${result.destinationIds.length}. No workspace access was granted and nothing was published.</p><a href="/app/account">Return to Forge</a></main></html>`, {
            headers: {"content-type":"text/html; charset=utf-8", "cache-control":"no-store", "referrer-policy":"no-referrer",
              "content-security-policy":"default-src 'none'; base-uri 'none'; frame-ancestors 'none'", "set-cookie":youtubeBrowserCookie(state, true)},
          });
        }
        const response = json(200, { ok: true, connection_id: result.connectionId, discovered_destination_ids: result.destinationIds, destination_selected: false });
        response.headers.set('set-cookie', youtubeBrowserCookie(state, true));
        return response;
      }
      const actor = await user(request);
      if (!actor) return json(401, { ok: false, code: "authentication_required" });
      // Keep withdrawal available even when preview eligibility changes.
      if (!pathname.endsWith("/publishing-youtube-disconnect") && !pathname.endsWith("/publishing-destinations")) {
        const capacity = await userRpc(config, actor.token, "read_my_storage_capacity", {});
        if (!capacity.ok || (capacity.data as {term?: unknown} | null)?.term !== "forge.owner-storage.v1") {
          return json(403, { ok: false, code: "platform_owner_required" });
        }
      }
      if (pathname.endsWith("/publishing-youtube-connect")) {
        if (request.method !== "POST") return json(405, { ok: false, code: "method_not_allowed" });
        const input = await body(request);
        if (input.workspace_id != null || input.destination_id != null) return json(400, { ok: false, code: "connection_cannot_select_destination" });
        if (input.reconnect_connection_id != null) return json(409, { ok: false, code: "youtube_new_connection_required" });
        const result = await initiateYoutubeConnection({ rpc: rpcClient, ownerUserId: actor.id, config });
        const response = json(200, { ok: true, authorization_url: result.authorizationUrl, connection_id: result.connectionId, expires_at: result.expiresAt });
        response.headers.set('set-cookie', youtubeBrowserCookie(new URL(result.authorizationUrl).searchParams.get('state')!));
        return response;
      }
      if (pathname.endsWith("/publishing-youtube-refresh")) {
        if (request.method !== "POST") return json(405, { ok: false, code: "method_not_allowed" });
        const input = await body(request), connectionId = text(input.connection_id); if (!connectionId) return json(400, { ok: false, code: "connection_id_required" });
        const result = await refreshYoutubeConnection({ rpc: rpcClient, ownerUserId: actor.id, connectionId, config });
        return json(200, { ok: true, connection_id: result.connectionId, discovered_destination_ids: result.destinationIds, destination_selected: false });
      }
      if (pathname.endsWith("/publishing-youtube-disconnect")) {
        if (request.method !== "POST") return json(405, { ok: false, code: "method_not_allowed" });
        const input = await body(request), connectionId = text(input.connection_id); if (!connectionId) return json(400, { ok: false, code: "connection_id_required" });
        const result = await disconnectYoutubeConnection({ rpc: rpcClient, ownerUserId: actor.id, connectionId, config });
        return json(200, { ok: true, connection_id: connectionId, connection_state: "revoked", provider_revocation_confirmed: result.providerRevocationConfirmed });
      }
      if (pathname.endsWith("/publishing-destination-grant")) {
        if (request.method !== "POST") return json(405, { ok: false, code: "method_not_allowed" });
        const input = await body(request);
        if (!text(input.workspace_id) || !text(input.destination_id) ||
            !Number.isSafeInteger(input.expected_revision) || Number(input.expected_revision) < 0 ||
            (input.state !== "active" && input.state !== "revoked")) {
          return json(400, { ok: false, code: "explicit_grant_required" });
        }
        const result = await userRpc(config, actor.token, "set_publishing_workspace_destination_grant", {
          p_workspace_id: input.workspace_id, p_destination_id: input.destination_id,
          p_expected_revision: input.expected_revision, p_state: input.state, p_reason: null,
        });
        const receipt = result.data as { disposition?: string; state?: string } | null;
        if (result.ok && (receipt?.state !== input.state || !["committed", "no_change"].includes(receipt?.disposition ?? ""))) {
          return json(409, { ok: false, code: "destination_grant_unconfirmed" });
        }
        return json(result.ok ? 200 : result.status, result.ok ? { ok: true, authority: result.data } : { ok: false, code: "destination_grant_failed" });
      }
      if (pathname.endsWith("/publishing-destinations")) {
        if (request.method !== "GET") return json(405, { ok: false, code: "method_not_allowed" });
        const workspaceId = new URL(request.url).searchParams.get("workspace_id"); if (!workspaceId) return json(400, { ok: false, code: "workspace_id_required" });
        const result = await userRpc(config, actor.token, "get_workspace_publishing_destination_authorities", { p_workspace_id: workspaceId });
        return json(result.ok ? 200 : result.status, result.ok ? { ok: true, destinations: result.data } : { ok: false, code: "destination_listing_failed" });
      }
      return json(404, { ok: false, code: "not_found" });
    } catch (error) {
      const code = error instanceof YoutubeConnectionError ? error.code : "youtube_connection_failed";
      return json(code.includes("owner") || code.includes("browser_binding") ? 403 : code.includes("state") ? 409 : 502, { ok: false, code });
    }
  };
}
