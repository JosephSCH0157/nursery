import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { OpenAiTextGateClient } from '../../../../packages/tongs/src/providers/paid-openai-text-execution-coordinator';
import type { OpenAiTextRouteCode } from '../../../../packages/tongs/src/providers/openai-text-paid-boundary';
/** Synthetic already accepted operation for route tests. Runs the real bounded
 * request/coordinator/persistence path; it is not database financial evidence. */
export function acceptedTextOperation(args: {
    route: OpenAiTextRouteCode;
    model: string;
    operationId: string;
    fingerprint: string;
    environment?: 'test' | 'live';
}) {
    const reservationId = randomUUID();
    const quoteId = randomUUID();
    const calls: string[] = [];
    let result: unknown = null;
    let stored: Record<string, unknown> | null = null;
    let authorized = false;
    const handle = { operationId: args.operationId, reservationId,
        requestFingerprint: args.fingerprint, fundingEnvironment: args.environment ?? 'test' };
    const context = { operation_id: args.operationId, reservation_id: reservationId,
        quote_id: quoteId, route_code: args.route, funding_source_type: 'customer_deposit',
        funding_source_id: randomUUID(), funding_environment: handle.fundingEnvironment,
        credential_funding: 'forge', model: args.model, maximum_input_units: 128000,
        maximum_output_units: 4096, maximum_attempts: 1, maximum_failure_exposure_micros: 20000,
        direct_provider_ceiling_micros: 10000, supporting_cost_ceiling_micros: 10000,
        input_micros_per_million_tokens: 1000, cached_input_micros_per_million_tokens: 500,
        cache_write_micros_per_million_tokens: 1000, output_micros_per_million_tokens: 2000,
        reservation_state: 'reserved' };
    const gate: OpenAiTextGateClient = { async rpc(name, payload = {}) {
            calls.push(name);
            if (name === 'read_openai_execution_requirement')
                return { data: { mode: 'enforce', funding_context_required: true }, error: null };
            if (name === 'read_existing_openai_text_funding_handle') {
                assert.equal(payload.p_operation_id, args.operationId);
                assert.equal(payload.p_request_fingerprint, args.fingerprint);
                return { data: { operation_id: args.operationId, reservation_id: reservationId,
                        request_fingerprint: args.fingerprint, funding_environment: handle.fundingEnvironment }, error: null };
            }
            if (name === 'resolve_openai_text_paid_execution_context') {
                assert.equal(payload.p_operation_id, args.operationId);
                assert.equal(payload.p_reservation_id, reservationId);
                assert.equal(payload.p_request_fingerprint, args.fingerprint);
                assert.equal(payload.p_route_code, args.route);
                return { data: context, error: null };
            }
            if (name === 'bind_bounded_provider_request') {
                assert.equal(payload.p_reservation_id, reservationId);
                assert.equal(payload.p_request_fingerprint, args.fingerprint);
                assert.equal(payload.p_route_code, args.route);
                assert(Number(payload.p_bounded_input_tokens) <= context.maximum_input_units);
                return { data: {}, error: null };
            }
            if (name === 'acquire_openai_text_aggregate_admission')
                return { data: { enforcement_enabled: true, authorized: true, hold_id: randomUUID() }, error: null };
            if (name === 'authorize_openai_text_provider_attempt_with_aggregate') {
                authorized = true;
                return { data: { provider_execution_authorized: true }, error: null };
            }
            if (name === 'persist_openai_text_paid_result' || name === 'persist_hearth_chat_paid_result') {
                assert(authorized);
                result = payload.p_result_json;
                stored = { result_json: result, input_units: payload.p_input_units, output_units: payload.p_output_units,
                    provider_request_id: payload.p_provider_request_id, customer_charge_micros: 10000 };
                return { data: {}, error: null };
            }
            if (name === 'read_openai_text_paid_result' || name === 'read_hearth_chat_paid_result')
                return { data: stored, error: null };
            if (name === 'assert_openai_result_delivery_access') {
                assert(result, 'delivery requires a persisted result');
                return { data: { authorized: true }, error: null };
            }
            if (name === 'settle_operation') {
                assert(result, 'settlement requires the canonical domain result');
                context.reservation_state = 'settled';
                return { data: { customer_charge_micros: 10000 }, error: null };
            }
            if (['record_paid_operation_aggregate_outcome', 'record_openai_text_provider_capture',
                'record_openai_text_usage', 'close_openai_text_failure_exposure',
                'record_openai_text_supplier_attempt_expense', 'record_supplier_expense',
                'record_provider_failure', 'release_operation', 'mark_submission_unknown'].includes(name))
                return { data: {}, error: null };
            if (name === 'settle_openai_customer_failure_without_duplicate_expense')
                return { data: { customer_charge_micros: 0 }, error: null };
            return { data: null, error: { message: `Unexpected accepted-operation fixture RPC: ${name}` } };
        } };
    return { gate, handle, calls, assertAuthorized: () => assert(authorized) };
}
