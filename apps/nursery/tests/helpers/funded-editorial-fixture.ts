import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createHearthAiHandler as createAuthenticatedHandler } from './authenticated-hearth-handler';
import type { HearthRuntimeConfig } from '../../server/hearth/hearth-runtime-config';
/** Editorial integration fixture, not financial certification. The real handler,
 * funding preparation and paid coordinator run against explicit in-memory
 * accepted-operation records. No production adapter or admission rule changes.
 * Unknown RPCs fail closed; existing explicit gate fixtures remain authoritative.
 */
export function createHearthAiHandler(config: HearthRuntimeConfig) {
    if (config.openAiTextGate)
        return createAuthenticatedHandler(config);
    const legacyDeniedHandler = createAuthenticatedHandler(config);
    type Operation = {
        id: string;
        reservation: string;
        quote: string;
        fingerprint: unknown;
        route: unknown;
        result: unknown;
        authorized: boolean;
    };
    const operations = new Map<string, Operation>();
    const rpc = async (name: string, args: Record<string, unknown> = {}) => {
        const id = String(args.p_operation_id ?? '');
        if (name === 'read_financial_runtime_environment')
            return { data: { financial_environment: 'test' }, error: null };
        if (name === 'read_openai_execution_requirement')
            return { data: { mode: 'enforce', funding_context_required: true }, error: null };
        if (name === 'resolve_openai_text_model_for_funding_quote')
            return { data: { catalog_revision_id: '77777777-7777-4777-8777-777777777777', catalog_revision: 1, model_catalog_entry_id: '88888888-8888-4888-8888-888888888888', customer_selection_key: '99999999-9999-4999-8999-999999999999', runtime_model_id: config.model, provider_model_id: config.model, display_name: 'Synthetic editorial fixture', tradeoff_summary: 'No provider spending' }, error: null };
        if (name === 'read_existing_openai_text_funding_handle') {
            assert(id && typeof args.p_request_fingerprint === 'string');
            let op = operations.get(id);
            if (!op) {
                op = { id, reservation: randomUUID(), quote: randomUUID(), fingerprint: args.p_request_fingerprint, route: args.p_route_code, result: null, authorized: false };
                operations.set(id, op);
            }
            assert.equal(op.fingerprint, args.p_request_fingerprint, 'accepted fixture identity cannot be reused for another request');
            return { data: { operation_id: op.id, reservation_id: op.reservation, request_fingerprint: op.fingerprint, funding_environment: 'test' }, error: null };
        }
        const op = operations.get(id);
        if (name === 'bind_bounded_provider_request') {
            const accepted = [...operations.values()].find(row => row.reservation === args.p_reservation_id);
            assert(accepted);
            assert.equal(args.p_request_fingerprint, accepted.fingerprint);
            assert.equal(args.p_route_code, accepted.route);
            assert(Number(args.p_bounded_input_tokens) <= 128000);
            return { data: {}, error: null };
        }
        if (name === 'begin_customer_hearth_research_stage') {
            assert([...operations.values()].some(row => row.reservation === args.p_reservation_id));
            return { data: { authorized: true, replay: false }, error: null };
        }
        if (['complete_customer_hearth_research_stage', 'fail_customer_hearth_research_stage',
            'mark_customer_hearth_research_stage_unknown', 'settle_customer_hearth_research_before_synthesis'].includes(name))
            return { data: {}, error: null };
        if (name === 'bind_customer_hearth_research_quote_request')
            return { data: { authorized: true }, error: null };
        if (name === 'assert_openai_result_delivery_access')
            return { data: { authorized: true }, error: null };
        if (name === 'close_openai_text_failure_exposure')
            return { data: {}, error: null };
        if (name === 'persist_hearth_research_synthesis_result')
            return { data: args.p_result_json, error: null };
        if (name === 'read_hearth_research_synthesis_result')
            return { data: null, error: null };
        if (name === 'resolve_openai_text_paid_execution_context' || name === 'resolve_hearth_chat_paid_execution_context') {
            assert(op, 'fixture operation must exist before execution');
            assert.equal(args.p_reservation_id, op.reservation);
            return { data: { operation_id: op.id, reservation_id: op.reservation, quote_id: op.quote, route_code: op.route, funding_source_type: 'customer_deposit', funding_source_id: '66666666-6666-4666-8666-666666666666', funding_environment: 'test', credential_funding: 'forge', model: config.model, maximum_input_units: 128000, maximum_output_units: 16384, maximum_attempts: 1, maximum_failure_exposure_micros: 1000000, direct_provider_ceiling_micros: 1000000, supporting_cost_ceiling_micros: 0, input_micros_per_million_tokens: 1000, cache_write_micros_per_million_tokens: 1000, output_micros_per_million_tokens: 2000, reservation_state: 'reserved' }, error: null };
        }
        if (name === 'acquire_openai_text_aggregate_admission')
            return { data: { enforcement_enabled: true, authorized: true, hold_id: 'synthetic-editorial-hold' }, error: null };
        if (name === 'authorize_openai_text_provider_attempt_with_aggregate') {
            const accepted = [...operations.values()].find(row => row.reservation === args.p_reservation_id);
            assert(accepted, 'provider attempt requires a scoped accepted operation');
            accepted.authorized = true;
            return { data: { provider_execution_authorized: true }, error: null };
        }
        if (name === 'read_openai_text_paid_result' || name === 'read_hearth_chat_paid_result')
            return { data: op?.result ?? null, error: null };
        if (name === 'persist_openai_text_paid_result' || name === 'persist_hearth_chat_paid_result') {
            assert(op?.authorized);
            op.result = args.p_result_json;
            return { data: {}, error: null };
        }
        if (['record_paid_operation_aggregate_outcome', 'record_openai_text_provider_capture', 'record_openai_text_usage', 'record_openai_text_supplier_attempt_expense', 'record_supplier_expense', 'record_provider_failure', 'release_operation'].includes(name))
            return { data: {}, error: null };
        if (name === 'settle_operation') {
            const accepted = [...operations.values()].find(row => row.reservation === args.p_reservation_id);
            assert(accepted?.result, 'settlement requires canonical result persistence');
            return { data: { customer_charge_micros: 0 }, error: null };
        }
        if (name === 'settle_openai_customer_failure_without_duplicate_expense')
            return { data: { customer_charge_micros: 0 }, error: null };
        return { data: null, error: { message: `Unexpected editorial funding fixture RPC: ${name}` } };
    };
    const origin = 'https://editorial-financial-fixture.invalid';
    const userId = '44444444-4444-4444-8444-444444444444';
    const handler = createAuthenticatedHandler({ ...config, supabaseUrl: origin, supabaseServiceRoleKey: 'synthetic-service-key', supabaseRpcKey: 'synthetic-anon', resolveUserIdForAccessToken: async () => userId,
        ownerAuthorityReader: { readTransitionAuthority: async () => ({ userId, canonicalUserId: userId, accountClass: 'customer', accountAuthorityRevision: null, accountAuthorityExplicit: false, legacyUserId: null, legacyPrincipalStatus: null, legacyPrincipalRevision: null, sameUser: true, consistent: true, eligible: false, state: 'not_owner', authorityMode: 'canonical_legacy_dual_read' }), readWorkspaceMembership: async () => ({ role: 'editor' }) },
        openAiTextGate: { rpc }, openAiProviderFetch: (...args) => globalThis.fetch(...args), researchProviderFetch: (...args) => globalThis.fetch(...args) });
    return async (request: Request) => {
        if (request.method !== 'POST' || !request.url.endsWith('/chat') || !config.textApiKey)
            return legacyDeniedHandler(request);
        const body = await request.clone().json();
        if (body.production_action && body.lane === 'byo')
            return legacyDeniedHandler(request);
        body.episode_context = { ...body.episode_context, workspaceId: body.episode_context?.workspaceId ?? '11111111-1111-4111-8111-111111111111', episodeId: body.episode_context?.episodeId ?? '22222222-2222-4222-8222-222222222222' };
        body.attachment_context = { include_episode_attachments: false, attachment_ids: [], ...body.attachment_context };
        const prior = globalThis.fetch;
        globalThis.fetch = async (input, init) => {
            const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
            if (url.origin === origin && url.pathname === '/auth/v1/user')
                return Response.json({ id: userId });
            if (url.origin === origin && url.pathname === '/rest/v1/user_ai_keys')
                return Response.json([]);
            if (url.origin === origin && url.pathname.endsWith('/rpc/resolve_ai_access_policy'))
                return Response.json([{ decision_type: 'ALLOW', reason_code: null, selected_funding_source: 'forge_managed_credits', fallback_available: false, fallback_used: false, effective_policy_snapshot: { source: 'synthetic-editorial-fixture' } }]);
            if (url.origin === origin && url.pathname.endsWith('/rpc/record_hearth_event'))
                return Response.json({});
            if (url.origin === origin && /get_or_create_creator_profile|get_my_writing_profile/.test(url.pathname))
                return Response.json(null);
            if (url.origin === origin && url.pathname.startsWith('/rest/v1/rpc/') && /openai|customer_hearth_research|hearth_.*result|settle_operation|release_operation|record_provider_failure|record_supplier_expense/.test(url.pathname)) {
                const result = await rpc(url.pathname.split('/').at(-1)!, JSON.parse(String(init?.body ?? '{}')));
                return Response.json(result.error ?? result.data, { status: result.error ? 400 : 200 });
            }
            const response = await prior(input, init);
            if (url.origin === 'https://api.openai.com' && response.ok) {
                const payload = await response.json();
                payload.usage = { prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 } };
                payload.service_tier = 'default';
                return Response.json(payload, { status: response.status, headers: response.headers });
            }
            return response;
        };
        try {
            return await handler(new Request(request, { body: JSON.stringify(body) }));
        }
        finally {
            globalThis.fetch = prior;
        }
    };
}
