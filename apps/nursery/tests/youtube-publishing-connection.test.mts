import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { completeYoutubeConnection, disconnectYoutubeConnection, initiateYoutubeConnection, refreshYoutubeConnection, type PublishingRpc } from "../server/publishing/youtube-connection-service";
import { decryptPublishingCredential, encryptPublishingCredential } from "../../../packages/tongs/src/server/publishing-credential-crypto";
import { createYoutubeConnectionHandler } from '../server/publishing/create-youtube-connection-handler';
import { youtubeBrowserCookie } from '../server/publishing/youtube-oauth-browser-binding';
import { startYoutubeConsent } from '../src/lib/youtube-consent';
import { disconnectChannel, removalPrompt, youtubeChannels } from '../src/lib/youtube-status';

test("channel status joins only owned Google connections and exposes no credential metadata", () => {
  const connection = {provider:"google", provider_connection_id:"a", state:"active", credential_state:"available", credential_generation:9};
  const row = {connection_id:"a", display_label:"Show", external_destination_id:"UC1", state:"active", current_capability_revision_id:"cap"};
  assert.deepEqual(youtubeChannels([connection, {...connection, provider:"spotify", provider_connection_id:"b"}],
    [row, {...row, connection_id:"b"}, {...row, connection_id:"other"}, {...row, state:"removed"}]),
    [{id:"UC1", name:"Show", connected:true, connectionIds:["a"]}]);
  assert.deepEqual(youtubeChannels([], []), []);
  assert.throws(() => youtubeChannels(null, []));
  for (const state of ["revoked", "disconnected", "pending_authorization"]) {
    assert.deepEqual(youtubeChannels([{...connection, state}], [row]), []);
  }
  for (const change of [{state:"expired"}, {credential_state:"expired"}, {credential_state:null}]) {
    assert.equal(youtubeChannels([{...connection,...change}], [row])[0].connected, false);
  }
  assert.deepEqual(youtubeChannels([connection], [row, {...row, external_destination_id:"UC2", state:"unavailable"}, {...row, external_destination_id:"UC3", current_capability_revision_id:null}])
    .map(channel => channel.connected), [true,false,false]);
  assert.deepEqual(youtubeChannels([connection, {...connection, provider_connection_id:"second"}],
    [row, {...row, connection_id:"second"}]), [{id:"UC1", name:"Show", connected:true, connectionIds:["a","second"]}]);
});

test("remove targets all distinct connections for one channel and names shared access", async () => {
  const authorities = ["first","second","unrelated"].map(provider_connection_id => ({
    provider_connection_id, provider:"google", state:"active", credential_state:"available",
  }));
  const destination = (connection_id:string, name:string) => ({connection_id, display_label:name,
    external_destination_id:"UC"+name, state:"active", current_capability_revision_id:"cap"});
  const channels = youtubeChannels(authorities, [
    destination("first","Show"), destination("first","Show"), destination("second","Show"),
    destination("first","Shared"), destination("unrelated","Personal"),
  ]);
  const prompt = removalPrompt(channels[0],channels);
  assert.match(prompt, /Show .*UCShow/);
  assert.match(prompt, /all 2 saved connections/);
  assert.match(prompt, /Shared/);
  assert.doesNotMatch(prompt, /Personal/);
  const sent:string[] = [];
  const result = await disconnectChannel(channels[0],"fixture",async (path,init) => {
    assert.equal(path,"/.netlify/functions/publishing-youtube-disconnect");
    assert.equal(init?.method,"POST");
    assert.equal(init?.redirect,"error");
    assert.equal(new Headers(init?.headers).get("authorization"),"Bearer fixture");
    const {connection_id} = JSON.parse(String(init?.body));
    sent.push(connection_id);
    return Response.json({ok:true,connection_id,connection_state:"revoked",provider_revocation_confirmed:true});
  });
  assert.deepEqual(sent,["first","second"]);
  assert.deepEqual(result,{complete:true,googleConfirmed:true});
});

test("disconnect distinguishes missing Google confirmation, partial failures and wrong responses", async () => {
  const channel = {id:"show",name:"Show",connected:true,connectionIds:["a","b"]};
  const reply = (id:string) => Response.json({ok:true,connection_id:id,connection_state:"revoked",provider_revocation_confirmed:false});
  await assert.rejects(disconnectChannel(channel,"",async () => assert.fail("unexpected request")));
  assert.deepEqual(await disconnectChannel(channel,"fixture",async (_,init) => reply(JSON.parse(String(init?.body)).connection_id)),
    {complete:true,googleConfirmed:false});
  for (const fail of [async () => reply("other"),async () => new Response(null,{status:403}),async () => {throw Error("offline");}]) {
    const result = await disconnectChannel(channel,"fixture",async (_,init) =>
      JSON.parse(String(init?.body)).connection_id === "a" ? reply("a") : fail());
    assert.deepEqual(result,{complete:false,googleConfirmed:false});
  }
});

process.env.FORGE_PUBLISHING_CREDENTIAL_ENCRYPTION_SECRET = "test-only-publishing-secret-not-for-production";
process.env.FORGE_PUBLISHING_CREDENTIAL_KEY_VERSION = "test-k1";

type Call = { fn: string; params: Record<string, unknown> };
function fakeAuthority() {
  const calls: Call[] = [];
  const destinations = new Map<string, string>();
  let attempt: Record<string, unknown> = {};
  let generation = 0;
  let connectionState = "pending_authorization", credentialState = "unavailable";
  let encryptedRefresh = "";
  const rpc: PublishingRpc = { async rpc(fn, params) {
    calls.push({ fn, params });
    if (fn === "read_my_storage_capacity") return { data: { term: "forge.owner-storage.v1" }, error: null };
    if (fn === "create_publishing_provider_connection_authority") return { data: { disposition: "created", provider_connection_id: "connection-1", credential_authority_id: "credential-1" }, error: null };
    if (fn === "create_publishing_oauth_connection_attempt") { attempt = params; return { data: { disposition: "created", oauth_attempt_id: "attempt-1", connection_id: "connection-1" }, error: null }; }
    if (fn === "consume_publishing_oauth_connection_attempt") return { data: { disposition: "consumed", oauth_attempt_id: "attempt-1", connection_id: "connection-1", owner_user_id: "user-1", encrypted_pkce_verifier: attempt.p_encrypted_pkce_verifier, encryption_key_version: attempt.p_encryption_key_version, ciphertext_version: attempt.p_ciphertext_version }, error: null };
    if (fn === "get_publishing_credential_execution_authority") return { data: { connection_id: "connection-1", owner_user_id: "user-1", provider: "google", connection_state: connectionState, credential_state: credentialState, credential_authority_id: "credential-1", generation: generation || null, encrypted_refresh_token: encryptedRefresh, encryption_key_version: "test-k1", ciphertext_version: "v1" }, error: null };
    if (fn === "commit_publishing_credential_generation") {
      if (params.p_expected_generation !== generation) return {data:{disposition:"generation_conflict",current_generation:generation},error:null};
      if (["revoked","disconnected","invalid"].includes(connectionState) || ["revoked","invalid"].includes(credentialState))
        return {data:{disposition:"blocked",code:"connection_reauthorization_required"},error:null};
      generation += 1;
      connectionState = "active";
      credentialState = "available";
      encryptedRefresh = String(params.p_encrypted_refresh_token);
      return { data: { disposition: "committed", credential_authority_id: "credential-1", generation }, error: null };
    }
    if (fn === "record_publishing_provider_account") return { data: { disposition: "recorded", provider_account_id: "account-1" }, error: null };
    if (fn === "record_publishing_executable_destination") { const native = String(params.p_external_destination_id); const id = destinations.get(native) ?? `destination-${destinations.size + 1}`; destinations.set(native, id); return { data: { disposition: "recorded", executable_destination_id: id }, error: null }; }
    if (fn === "get_publishing_destination_capability_head") return { data: { capability_revision: generation > 1 ? 1 : 0 }, error: null };
    if (fn === "commit_publishing_destination_capability_revision") return { data: { disposition: generation > 1 ? "no_change" : "committed", revision: 1 }, error: null };
    if (fn === "complete_publishing_oauth_connection_attempt") return { data: { disposition: "completed", success: params.p_success }, error: null };
    if (fn === "set_publishing_provider_connection_state") {
      connectionState = String(params.p_connection_state);
      credentialState = String(params.p_credential_state);
      return { data: { disposition: "committed", connection_id: params.p_connection_id, connection_state: connectionState, credential_state: credentialState }, error: null };
    }
    return { data: { disposition: "prepared" }, error: null };
  } };
  return { rpc, calls, generation: () => generation };
}

function googleFetch(includePublishingScope = true): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("oauth2.googleapis.com/token")) return Response.json({ access_token: "access-secret", refresh_token: init?.body?.toString().includes("authorization_code") ? "refresh-secret" : undefined, expires_in: 3600, scope: "openid email https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload" + (includePublishingScope ? " https://www.googleapis.com/auth/youtube.force-ssl" : "") });
    if (url.includes("openidconnect.googleapis.com")) return Response.json({ sub: "google-subject-1", email: "creator@example.test" });
    if (url.includes("youtube/v3/channels")) return Response.json({ items: [{ id: "UC_A", snippet: { title: "Channel A" } }, { id: "UC_B", snippet: { title: "Channel B" } }] });
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
}

const config = { clientId: "client-id", clientSecret: "server-secret", redirectUri: "https://forge.example/.netlify/functions/publishing-youtube-callback", fetchImpl: googleFetch() };

test("OAuth creates a connection and PKCE attempt without selecting workspace or destination", async () => {
  const authority = fakeAuthority();
  const result = await initiateYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", config });
  const url = new URL(result.authorizationUrl);
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("include_granted_scopes"), "true");
  const attempt = authority.calls.find((call) => call.fn === "create_publishing_oauth_connection_attempt")!;
  assert.ok(String(attempt.params.p_state_hash).match(/^[a-f0-9]{64}$/));
  assert.equal("workspace_id" in attempt.params, false);
  assert.equal("destination_id" in attempt.params, false);
});

test('callback without the initiating browser binding makes no authority or provider calls', async () => {
  const authority = fakeAuthority();
  const opened = await initiateYoutubeConnection({ rpc: authority.rpc, ownerUserId: 'user-1', config });
  const state = new URL(opened.authorizationUrl).searchParams.get('state')!;
  const before = authority.calls.length;
  for (const browserState of [null, 'A'.repeat(43)]) {
    await assert.rejects(completeYoutubeConnection({ rpc: authority.rpc, code: 'synthetic-code', state, browserState, config: { ...config, fetchImpl: async () => { throw new Error('Provider must not be called'); } } }), /oauth_browser_binding_required/);
    assert.equal(authority.calls.length, before);
  }
});

test('HTTP OAuth flow binds callback to HttpOnly host cookie and rejects foreign browsers before RPC', async t => {
  const authority = fakeAuthority();
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'user-1' });
    const result = await authority.rpc.rpc(url.pathname.split('/').at(-1)!, JSON.parse(String(init?.body ?? '{}')));
    return Response.json(result.data);
  });
  const handler = createYoutubeConnectionHandler({ ...config, supabaseUrl: 'https://db.invalid', serviceRoleKey: 'synthetic-service-key', rpcKey: 'synthetic-anon-key' });
  const reuse = await handler(new Request('https://forge.example/.netlify/functions/publishing-youtube-connect', {
    method: 'POST', headers: { authorization: 'Bearer synthetic-user' }, body: JSON.stringify({ reconnect_connection_id: 'old-id' }),
  }));
  assert.equal(reuse.status, 409);
  assert.equal((await reuse.json()).code, 'youtube_new_connection_required');
  assert.deepEqual(authority.calls.map(call => call.fn), ['read_my_storage_capacity']);
  const opened = await handler(new Request('https://forge.example/.netlify/functions/publishing-youtube-connect', { method: 'POST', headers: { authorization: 'Bearer synthetic-user', 'content-type': 'application/json' }, body: '{}' }));
  assert.equal(opened.status, 200);
  const state = new URL((await opened.json()).authorization_url).searchParams.get('state')!;
  assert.equal(opened.headers.get('set-cookie'), youtubeBrowserCookie(state));
  assert.match(opened.headers.get('set-cookie')!, /; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600/);
  const before = authority.calls.length;
  const callbackUrl = `https://forge.example/.netlify/functions/publishing-youtube-callback?code=synthetic-code&state=${state}`;
  for (const cookie of ['', youtubeBrowserCookie('B'.repeat(43)).split(';')[0], `${youtubeBrowserCookie(state).split(';')[0]}; ${youtubeBrowserCookie(state).split(';')[0]}`]) {
    assert.equal((await handler(new Request(callbackUrl, { headers: { cookie } }))).status, 403);
    assert.equal(authority.calls.length, before);
  }
  const accepted = await handler(new Request(callbackUrl, { headers: { cookie: youtubeBrowserCookie(state).split(';')[0] } }));
  assert.equal(accepted.status, 200);
  assert.equal(accepted.headers.get('set-cookie'), youtubeBrowserCookie(state, true));
});

test("account consent accepts only the bound hosted PKCE flow and sends no destination", async () => {
  const origin = "https://podcastersforge.com";
  const authority = fakeAuthority();
  const { authorizationUrl } = await initiateYoutubeConnection({
    rpc: authority.rpc, ownerUserId: "user-1",
    config: {...config, redirectUri: origin + "/.netlify/functions/publishing-youtube-callback"},
  });
  const start = (url: string, site = origin) => startYoutubeConsent(site, "fixture", async (path, init) => {
    assert.equal(path, "/.netlify/functions/publishing-youtube-connect");
    assert.equal(init?.body, "{}");
    assert.equal(init?.method, "POST");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer fixture");
    return Response.json({ok:true, authorization_url:url});
  });
  assert.equal(await start(authorizationUrl), authorizationUrl);
  await assert.rejects(start(authorizationUrl,"https://preview.invalid"));
  await assert.rejects(start(authorizationUrl.replace("accounts.google.com", "accounts.google.com.invalid")));
  await assert.rejects(start(authorizationUrl + "&state=another"));
  await assert.rejects(start(authorizationUrl.replace("S256","plain")));
  await assert.rejects(start(authorizationUrl.replace("podcastersforge.com","other.invalid")));
});

test("callback persists two stable destinations and capabilities but never grants one", async () => {
  const authority = fakeAuthority();
  const opened = await initiateYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", config });
  const state = new URL(opened.authorizationUrl).searchParams.get("state")!;
  const result = await completeYoutubeConnection({ rpc: authority.rpc, code: "one-time-code", state, browserState: state, config });
  assert.deepEqual(result.destinationIds, ["destination-1", "destination-2"]);
  assert.equal(authority.generation(), 1);
  assert.equal(authority.calls.filter((call) => call.fn === "commit_publishing_destination_capability_revision").length, 2);
  assert.equal(authority.calls.some((call) => call.fn === "set_publishing_workspace_destination_grant"), false);
  assert.equal(JSON.stringify(result).includes("secret"), false);

  const refreshed = await refreshYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", connectionId: "connection-1", config });
  assert.deepEqual(refreshed.destinationIds, result.destinationIds);
  assert.equal(authority.generation(), 2);
});

test("a pending legacy reconnect cannot exchange code or reactivate a previously used authority", async () => {
  const authority = fakeAuthority();
  const opened = await initiateYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", config });
  const state = new URL(opened.authorizationUrl).searchParams.get("state")!;
  const rpc: PublishingRpc = { async rpc(fn, params) {
    const result = await authority.rpc.rpc(fn, params);
    if (fn === "get_publishing_credential_execution_authority") return {
      data: { ...result.data as object, generation: 3 }, error: null,
    };
    return result;
  }};
  let exchanges = 0;
  await assert.rejects(completeYoutubeConnection({rpc, state, browserState: state, code: "fixture",
    config: {...config, fetchImpl: async () => { exchanges++; throw Error(); }},
  }), /oauth_state_new_connection_required/);
  assert.equal(exchanges, 0);
  assert.deepEqual(authority.calls.slice(-3).map(c => c.fn), [
    "consume_publishing_oauth_connection_attempt", "get_publishing_credential_execution_authority", "complete_publishing_oauth_connection_attempt",
  ]);
  assert.equal(authority.calls.at(-1)?.params.p_success, false);
});

test("withdrawal between a failed refresh read and write still blocks a second stale success on 475", async () => {
  const authority = fakeAuthority();
  const args = { rpc: authority.rpc, ownerUserId: "user-1", config };
  const opened = await initiateYoutubeConnection(args);
  const state = new URL(opened.authorizationUrl).searchParams.get("state")!;
  await completeYoutubeConnection({ ...args, state, browserState: state, code: "fixture" });
  const request = { ...args, connectionId: opened.connectionId };
  const race: PublishingRpc = { async rpc(fn, params) {
    if (fn === "set_publishing_provider_connection_state") {
      await disconnectYoutubeConnection({ ...request, config: {...config, fetchImpl: async () => new Response(null, {status: 503})} });
    }
    return authority.rpc.rpc(fn, params);
  }};
  const stale = refreshYoutubeConnection({ ...request, config: {...config, fetchImpl: async (input, init) => {
    if (String(input).includes("oauth2.googleapis.com/token")) {
      await assert.rejects(refreshYoutubeConnection({...request, rpc: race, config: {
        ...config, fetchImpl: async () => new Response(null, {status: 503}),
      }}), /youtube_token_refresh_failed/);
    }
    return config.fetchImpl(input, init);
  }}});
  await assert.rejects(stale, /connection_reauthorization_required/);
  assert.equal(authority.generation(), 1);
  assert.deepEqual(authority.calls.filter(c => c.fn === "set_publishing_provider_connection_state")
    .map(c => [c.params.p_connection_state, c.params.p_credential_state]), [["revoked","revoked"],["refresh_required","invalid"]]);
  await assert.rejects(refreshYoutubeConnection(request), /youtube_reauthorization_required/);
});

test("a competing refresh that loses the generation check cannot disable the winner", async () => {
  const authority = fakeAuthority();
  const args = {rpc: authority.rpc, ownerUserId: "user-1", config};
  const opened = await initiateYoutubeConnection(args);
  const state = new URL(opened.authorizationUrl).searchParams.get("state")!;
  await completeYoutubeConnection({...args, state, browserState: state, code: "fixture"});
  const request = {...args, connectionId: opened.connectionId};
  const loser = refreshYoutubeConnection({...request, config: {...config, fetchImpl: async (input, init) => {
    if (String(input).includes("oauth2.googleapis.com/token")) await refreshYoutubeConnection(request);
    return config.fetchImpl(input, init);
  }}});
  await assert.rejects(loser, /credential_generation_conflict/);
  assert.equal(authority.generation(), 2);
  assert.equal(authority.calls.some(c => c.fn === "set_publishing_provider_connection_state"), false);
});

test("losing preview eligibility blocks new access but preserves authenticated withdrawal", async t => {
  const authority = fakeAuthority();
  const args = { rpc: authority.rpc, ownerUserId: "user-1", config };
  const opened = await initiateYoutubeConnection(args);
  const state = new URL(opened.authorizationUrl).searchParams.get("state")!;
  await completeYoutubeConnection({...args, state, browserState: state, code: "fixture"});
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    if (path === "/auth/v1/user") return Response.json({id:"user-1"});
    if (path.endsWith("/read_my_storage_capacity")) return Response.json({term:"forge.storage-capacity.v1"});
    const result = await authority.rpc.rpc(path.split("/").at(-1)!, JSON.parse(String(init?.body)));
    return Response.json(result.data);
  });
  const handler = createYoutubeConnectionHandler({...config, supabaseUrl:"https://db.invalid", serviceRoleKey:"fixture", rpcKey:"fixture"});
  const post = (route: string) => handler(new Request("https://forge.invalid/publishing-youtube-" + route, {
    method:"POST", headers:{authorization:"Bearer fixture"}, body:JSON.stringify({connection_id:opened.connectionId}),
  }));
  assert.equal((await post("connect")).status, 403);
  assert.equal((await post("refresh")).status, 403);
  const withdrawn = await post("disconnect");
  assert.equal(withdrawn.status, 200);
  assert.deepEqual(await withdrawn.json(), {
    ok:true, connection_id:opened.connectionId, connection_state:"revoked", provider_revocation_confirmed:false,
  });
});

test("callback rejects a token missing the required publishing scope without persisting credentials", async () => {
  const authority = fakeAuthority();
  const opened = await initiateYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", config });
  await assert.rejects(() => completeYoutubeConnection({ rpc: authority.rpc, code: "one-time-code",
    state: new URL(opened.authorizationUrl).searchParams.get("state")!, browserState: new URL(opened.authorizationUrl).searchParams.get("state")!,
    config: { ...config, fetchImpl: googleFetch(false) } }), /youtube_scope_insufficient/);
  assert.equal(authority.generation(), 0);
  assert.equal(authority.calls.some((call) => call.fn === "commit_publishing_credential_generation"), false);
});

test("provider revocation preserves the prior credential generation and disables the connection", async () => {
  const authority = fakeAuthority();
  const opened = await initiateYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", config });
  await completeYoutubeConnection({ rpc: authority.rpc, code: "one-time-code", state: new URL(opened.authorizationUrl).searchParams.get("state")!, browserState: new URL(opened.authorizationUrl).searchParams.get("state")!, config });
  const priorGeneration = authority.generation();
  const revokedFetch = (async (input: string | URL | Request) => String(input).includes("oauth2.googleapis.com/token")
    ? Response.json({ error: "invalid_grant" }, { status: 400 })
    : new Response("unexpected", { status: 500 })) as typeof fetch;
  await assert.rejects(() => refreshYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", connectionId: "connection-1", config: { ...config, fetchImpl: revokedFetch } }), /youtube_connection_revoked/);
  assert.equal(authority.generation(), priorGeneration);
  const transition = authority.calls.findLast((call) => call.fn === "set_publishing_provider_connection_state");
  assert.equal(transition?.params.p_connection_state, "revoked");
  assert.equal(transition?.params.p_credential_state, "revoked");
});

test("wrong owner cannot revoke a Google connection", async () => {
  const authority = fakeAuthority();
  let contacted = false;
  await assert.rejects(disconnectYoutubeConnection({rpc:authority.rpc,ownerUserId:"user-2",connectionId:"connection-1",
    config:{...config,fetchImpl:async () => {contacted=true;return new Response();}}}), /connection_owner_required/);
  assert.equal(contacted,false);
  assert.equal(authority.calls.some(call=>call.fn==="set_publishing_provider_connection_state"),false);
});

test("disconnect revokes server-side credentials and returns only safe confirmation", async () => {
  const authority = fakeAuthority();
  const opened = await initiateYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", config });
  await completeYoutubeConnection({ rpc: authority.rpc, code: "one-time-code", state: new URL(opened.authorizationUrl).searchParams.get("state")!, browserState: new URL(opened.authorizationUrl).searchParams.get("state")!, config });
  let revokeBody = "";
  const result = await disconnectYoutubeConnection({ rpc: authority.rpc, ownerUserId: "user-1", connectionId: "connection-1", config: { ...config, fetchImpl: (async (_input, init) => { assert.equal(authority.calls.at(-1)?.params.p_connection_state, "revoked"); assert.equal(init?.redirect, "error"); revokeBody = String(init?.body); return new Response(null, { status: 200 }); }) as typeof fetch } });
  assert.equal(result.providerRevocationConfirmed, true);
  assert.match(revokeBody, /^token=/);
  const transition = authority.calls.findLast((call) => call.fn === "set_publishing_provider_connection_state");
  assert.equal(transition?.params.p_connection_state, "revoked");
  assert.doesNotMatch(JSON.stringify(result), /token|secret|cipher/i);
  for (const failure of [async () => new Response(null, {status: 503}), async () => { throw Error("timeout"); }]) {
    const unconfirmed = await disconnectYoutubeConnection({rpc:authority.rpc, ownerUserId:"user-1", connectionId:"connection-1",
      config:{...config,fetchImpl:failure}});
    assert.deepEqual(unconfirmed,{providerRevocationConfirmed:false});
    assert.equal(authority.calls.at(-1)?.params.p_connection_state,"revoked");
  }
});

test("migration makes OAuth state single-use, expiring, server-only, and context-bound", async () => {
  const sql = await readFile(new URL("../../../supabase/migrations/20260828100000_tongs_youtube_connection_vertical_s5_2c.sql", import.meta.url), "utf8");
  assert.match(sql, /state_hash text not null unique/);
  assert.match(sql, /v_attempt\.state<>'pending'.*oauth_state_replayed/s);
  assert.match(sql, /v_attempt\.expires_at<=now\(\).*oauth_state_expired/s);
  assert.match(sql, /v_attempt\.provider<>p_provider or v_attempt\.expected_redirect_uri<>p_expected_redirect_uri/);
  assert.match(sql, /No authenticated policy: PKCE verifier ciphertext and state evidence are server-only/);
  assert.doesNotMatch(sql, /grant .*publishing_oauth_connection_attempts.*authenticated/i);
  assert.doesNotMatch(sql, /\bend \$\$;/);
});

test("public handler contracts reject callback authority injection and never return tokens", async () => {
  const handler = await readFile(new URL("../server/publishing/create-youtube-connection-handler.ts", import.meta.url), "utf8");
  assert.match(handler, /url\.searchParams\.has\("workspace_id"\)/);
  assert.match(handler, /destination_selected: false/);
  assert.doesNotMatch(handler, /refresh_token|access_token|encrypted_refresh_token|encrypted_access_token/);
});

test("versioned keyring decrypts K1 evidence after K2 becomes current", () => {
  const priorVersion = process.env.FORGE_PUBLISHING_CREDENTIAL_KEY_VERSION;
  const priorKeyring = process.env.FORGE_PUBLISHING_CREDENTIAL_ENCRYPTION_KEYS;
  try {
    process.env.FORGE_PUBLISHING_CREDENTIAL_ENCRYPTION_KEYS = JSON.stringify({ k1: "old-secret", k2: "new-secret" });
    process.env.FORGE_PUBLISHING_CREDENTIAL_KEY_VERSION = "k1";
    const old = encryptPublishingCredential("refresh-generation-1");
    process.env.FORGE_PUBLISHING_CREDENTIAL_KEY_VERSION = "k2";
    assert.equal(decryptPublishingCredential(old), "refresh-generation-1");
    assert.equal(encryptPublishingCredential("refresh-generation-2").encryptionKeyVersion, "k2");
  } finally {
    if (priorVersion == null) delete process.env.FORGE_PUBLISHING_CREDENTIAL_KEY_VERSION; else process.env.FORGE_PUBLISHING_CREDENTIAL_KEY_VERSION = priorVersion;
    if (priorKeyring == null) delete process.env.FORGE_PUBLISHING_CREDENTIAL_ENCRYPTION_KEYS; else process.env.FORGE_PUBLISHING_CREDENTIAL_ENCRYPTION_KEYS = priorKeyring;
  }
});
