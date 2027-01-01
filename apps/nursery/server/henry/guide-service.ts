import { diagnostic, expense, providerFailure, validModel, type PublicState } from "./model";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { permittedQuestion, prepare, screenHints, validateAnswer, type Knowledge } from "./conversation";
import { deliver, trace, type PublicTestResult } from "./validation-trace";
import { publicQuestion, publicContentIssue, type PublicProbe } from "./public-probe";
import { guide, knownAnswer } from "../../src/henry/guide";
import { readAdmissionGuardRuntime, readAdmissionUserToken } from "../auth/admission-enforcement";
import { resolveOwnerRuntimeEnvironment } from "../accounting/owner-runtime-environment";

import {
  nextTicket,
  participant,
  readJournal,
  rehearsalBudget,
  rehearsalEligible,
  windowOpen,
  type Rehearsal,
} from "./rehearsal";

type RecordValue = Record<string, unknown>;
export type GuideGate = {
  rehearsal?: Rehearsal;
  publicProbe?: Pick<PublicProbe, "bind">;
  knowledge: () => Promise<Knowledge>;
  identify: (token: string) => Promise<string | null>;
  rpc: (name: string, args: RecordValue) => Promise<unknown>;
  report?: (code: string) => void;
  send: (body: string, operation: string) => Promise<Response>;
  credentialHash: string;
  budget: string;
  runtime: string;
};

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const uuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const record = (v: unknown): v is RecordValue => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const reply = (body: RecordValue, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const report = (code: string) => console.warn("HENRY_DIAGNOSTIC", code);
const unavailable = (state: PublicState = "temporary") => reply({ available: false, state }, 503);
function supportedInput(details: RecordValue) {
  const breakdown = details.cache_write_tokens_details;
  return (
    details.cache_write_tokens === 0 &&
    Object.keys(details).every((k) =>
      ["cached_tokens", "cache_write_tokens", "cache_write_tokens_details"].includes(k),
    ) &&
    (breakdown === undefined ||
      (record(breakdown) &&
        breakdown.ttl_30m_tokens === 0 &&
        breakdown.ttl_12h_tokens === 0 &&
        Object.keys(breakdown).length === 2))
  );
}

function supportedOutput(item: unknown) {
  if (!record(item)) return false;
  if (item.type === "reasoning") return true;
  return (
    item.type === "message" &&
    Array.isArray(item.content) &&
    item.content.every(
      (c) => record(c) && ((c.type === "output_text" && typeof c.text === "string") || c.type === "refusal"),
    )
  );
}
function usage(result: RecordValue) {
  const u = result.usage;
  if (
    typeof result.id !== "string" ||
    !/^resp_[a-zA-Z0-9_-]{1,160}$/.test(result.id) ||
    !record(u) ||
    !record(u.input_tokens_details)
  )
    return null;
  const input = Number(u.input_tokens),
    output = Number(u.output_tokens),
    cached = Number(u.input_tokens_details.cached_tokens);
  if (
    ![u.input_tokens, u.output_tokens, u.input_tokens_details.cached_tokens].every(Number.isSafeInteger) ||
    input < 1 ||
    output < 0 ||
    cached < 0 ||
    cached > input ||
    input + output !== u.total_tokens
  )
    return null;
  return { p_reference: result.id, p_input: input, p_cached: cached, p_output: output };
}

export async function answerHenry(request: Request, gate: GuideGate): Promise<Response> {
  let inspect: ReturnType<PublicProbe["bind"]> = null;
  let pending = "eligibility_recheck";
  try {
    const token = readAdmissionUserToken(request);
    if (
      !token ||
      request.method !== "POST" ||
      !request.headers.get("content-type")?.startsWith("application/json")
    )
      return reply({ available: false }, 400);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 8192) return reply({ available: false }, 413);
    const data: unknown = JSON.parse(raw);
    if (
      !record(data) ||
      !uuid(data.workspace) ||
      !(data.episode === null || uuid(data.episode)) ||
      typeof data.action !== "string" ||
      !["status", "ask", "probe"].includes(String(data.action))
    )
      return unavailable();
    const user = await gate.identify(token);
    if (!user || request.signal.aborted) return unavailable();
    const stopped = (code = "operating_authority", state: PublicState = "temporary") => {
      gate.report?.(code);
      return unavailable(state);
    };
    const rehearsal = gate.rehearsal;
    const probe = data.action === "probe";
    if ((probe || rehearsal) && user !== participant) return stopped("ineligible", "excluded");
    if (probe && !rehearsal) return stopped("ineligible", "excluded");
    if (
      (gate.budget.toLowerCase() === rehearsalBudget || rehearsal) &&
      (!rehearsal ||
        user !== participant ||
        gate.runtime !== "development" ||
        gate.budget !== rehearsalBudget ||
        !rehearsal.open() ||
        !(await rehearsal.eligible()))
    )
      return stopped();
    const scope = {
      p_user: user,
      p_workspace: data.workspace,
      p_episode: data.episode,
      p_runtime: gate.runtime,
      p_budget: gate.budget,
    };

    const admission = { ...scope, p_credential: gate.credentialHash, p_probe: probe };
    const status = await gate.rpc("henry_gate", {
      ...admission,
      p_phase: "status",
      p_version: null,
      p_operation: null,
      p_fingerprint: null,
    });
    if (!record(status) || status.available !== true || !validModel(status.config)) {
      gate.report?.("invalid_model_configuration");
      return unavailable("unavailable");
    }
    const config = status.config;
    if (
      config.actor !== user ||
      config.budget !== gate.budget ||
      config.runtime !== gate.runtime ||
      config.probe !== probe ||
      (rehearsal && (!config.owner || config.mode !== "test" || config.ceiling > 5120))
    )
      return unavailable();
    const ticket = rehearsal ? nextTicket(await rehearsal.journal(), undefined, config) : null;
    if (
      rehearsal &&
      (!ticket || !rehearsal.open() || (data.action !== "status" && data.id !== ticket.operation))
    )
      return stopped();
    // Never consult the repository index for unauthenticated or ineligible callers.
    const index = await gate.knowledge();
    // A stale, pre-contract index cannot ground a response. Detect it before
    // advertising readiness or reserving a request.
    const contracts = index.facts.filter((entry) => entry.kind === "contract");
    if (
      !/^[a-f0-9]{40}$/.test(index.commit) ||
      !contracts.length ||
      contracts.some((entry) => !entry.fact || !entry.origins.length) ||
      new Set(contracts.map((entry) => entry.fact)).size !== contracts.length
    )
      return unavailable();
    if (data.action === "status")
      return reply({ available: true, verified: true, operation: ticket?.operation });
    if (
      (!probe && data.action !== "ask") ||
      !uuid(data.id) ||
      typeof data.question !== "string" ||
      !Array.isArray(data.previous) ||
      data.previous.length > 2 ||
      !data.previous.every(
        (q) => permittedQuestion(q) && knownAnswer(q) !== guide.private && knownAnswer(q) !== guide.rights,
      ) ||
      typeof data.screen !== "string" ||
      !/^(forge-hub|bar-stock|hearth|tongs|anvil|hammer|quench|ledger|settings|unknown)$/.test(data.screen)
    )
      return unavailable();
    const local = knownAnswer(data.question);
    if (local === guide.private || local === guide.rights) return reply({ text: local, local: true });
    const hints = screenHints(data.screen, data.activity);
    if (!hints || !permittedQuestion(data.question)) return reply({ blocked: true }, 400);
    const prepared = prepare(
      index,
      data.question,
      data.previous,
      data.screen,
      hints,
      Boolean(data.episode),
      gate.runtime,
      config,
    );
    if (!prepared || request.signal.aborted) return unavailable();
    const { body, evidence: references } = prepared;
    // Only an explicitly instrumented, authenticated local probe can inspect
    // content-free validation evidence. Reject any deviation before the reservation.

    if (gate.publicProbe) {
      const fields = ["action", "id", "workspace", "episode", "screen", "previous", "question", "activity"];
      if (
        !probe ||
        !ticket ||
        !rehearsal ||
        user !== participant ||
        gate.runtime !== "development" ||
        gate.budget !== rehearsalBudget ||
        !config.owner ||
        config.mode !== "test" ||
        data.question !== publicQuestion ||
        data.previous.length ||
        data.episode !== null ||
        data.screen !== "hearth" ||
        hints.length ||
        references.some((item) => item.kind === "screen") ||
        Object.keys(data).some((key) => !fields.includes(key))
      )
        return stopped("ineligible");
      inspect = gate.publicProbe.bind({
        commit: index.commit,
        version: config.version,
        operation: data.id,
        body,
      });
      if (!inspect) return stopped("ineligible");
    }
    if (rehearsal && (!(await rehearsal.eligible()) || !rehearsal.open() || request.signal.aborted))
      return stopped();

    const operation = data.id;
    const args = {
      ...admission,
      p_operation: operation,
      p_fingerprint: hash(body),
      p_version: config.version,
    };
    pending = "reservation_unconfirmed";
    const approved = await gate.rpc("henry_gate", { ...args, p_phase: "reserve" });
    pending = "reservation_denied";
    if (!record(approved) || approved.reserved !== true) return unavailable();
    pending = "dispatch_preconditions";
    const reserved = config.ceiling;
    const audit = (fields: RecordValue) =>
      rehearsal?.audit({
        at: new Date().toISOString(),
        sequence: ticket?.sequence,
        operation,
        authorized: true,
        reservedMicros: reserved,
        ...fields,
      });
    const empty = { p_reference: null, p_input: null, p_cached: null, p_output: null };
    try {
      if (ticket) audit({ state: "reserved", remainingMicros: ticket.remaining - reserved });
      if (
        !isDeepStrictEqual(approved.config, config) ||
        (rehearsal &&
          (!nextTicket(await rehearsal.journal(), operation, config) ||
            !(await rehearsal.eligible()) ||
            !rehearsal.open())) ||
        (await gate.identify(token)) !== user ||
        request.signal.aborted
      )
        throw Error("Henry suspended");
      pending = "dispatch_unconfirmed";
      const submitted = await gate.rpc("henry_gate", { ...args, p_phase: "dispatch" });
      pending = "dispatch_denied";
      if (!record(submitted) || submitted.submitted !== true) throw Error("Henry dispatch denied");
    } catch (error) {
      // A lost dispatch acknowledgement cannot be treated as a free cancellation.
      let unresolved = reserved;
      try {
        await gate.rpc("henry_settle", {
          p_operation: operation,
          ...empty,
          p_usable: false,
          p_model: null,
          p_tier: null,
          p_reasoning: null,
          p_request_id: null,
          p_diagnostic: "dispatch_withheld",
        });
        unresolved = 0;
      } catch {
        /* Already submitted or unresolved. Preserve the full hold. */
      }
      audit({ state: "dispatch-withheld", unresolvedMicros: unresolved });
      throw error;
    }
    pending = "response_interrupted";
    const started = performance.now();
    let review: PublicTestResult | undefined;
    let privacy: ReturnType<typeof publicContentIssue> = null;
    let envelopeIssue = "transport_interrupted";
    let text: string | null = null,
      outcome = "unknown",
      model: string | null = null,
      tier: string | null = null;
    let observed: ReturnType<typeof usage> = null;
    let rejection: ReturnType<typeof validateAnswer>["reason"] = null;
    let reasoning: number | null = null,
      requestId: string | null = null,
      verified = false;
    try {
      const response = await gate.send(body, operation);
      const id = response.headers.get("x-request-id");
      if (id && /^[a-zA-Z0-9_-]{1,128}$/.test(id)) requestId = id;
      outcome = response.ok ? "ambiguous_response" : providerFailure(response.status);
      envelopeIssue = "provider_json";
      const result: unknown = await response.json();
      envelopeIssue = "provider_shape";
      if (record(result)) {
        if (typeof result.model === "string" && /^[a-z0-9._-]{1,96}$/.test(result.model))
          model = result.model;
        if (typeof result.service_tier === "string" && /^[a-z_]{1,24}$/.test(result.service_tier))
          tier = result.service_tier;
        observed = usage(result);
        const details = record(result.usage) ? result.usage.output_tokens_details : null;
        if (record(details) && Number.isSafeInteger(details.reasoning_tokens))
          reasoning = Number(details.reasoning_tokens);
        // New token categories require an explicit pricing contract before valuation.
        const supportedUsage =
          record(result.usage) &&
          record(result.usage.input_tokens_details) &&
          record(details) &&
          supportedInput(result.usage.input_tokens_details) &&
          Object.keys(details).every((k) => k === "reasoning_tokens") &&
          Object.keys(result.usage).every((k) =>
            [
              "input_tokens",
              "output_tokens",
              "input_tokens_details",
              "output_tokens_details",
              "total_tokens",
            ].includes(k),
          );
        if (response.ok) {
          if (model !== config.response_model) outcome = "unexpected_model";
          else if (tier !== config.tier) outcome = "unexpected_tier";
          else if (
            observed &&
            supportedUsage &&
            reasoning !== null &&
            reasoning >= 0 &&
            reasoning <= observed.p_output &&
            observed.p_input <= config.input_limit &&
            observed.p_output <= config.output_limit &&
            (result.status === "completed" || result.status === "incomplete") &&
            Array.isArray(result.output) &&
            result.output.every(supportedOutput) &&
            result.error == null
          ) {
            verified = true;
            const roles = inspect ? new Set<string>() : undefined;
            const answer = validateAnswer(
              result,
              references,
              inspect
                ? (r) => {
                    review = r;
                  }
                : undefined,
              roles,
            );
            // A partial answer can help a creator. It cannot certify a model.
            rejection = answer.reason;
            if (probe && answer.text) {
              if (answer.partial) rejection = "answer_partial_probe";
              else if (answer.nonAnswer) rejection = "answer_non_guidance_probe";
              else if (inspect && (privacy = publicContentIssue(answer.text)))
                rejection = "answer_non_public_probe";
              else if (roles && !(roles.has("hearth") && roles.has("anvil")))
                rejection = "answer_incomplete_comparison";
            }
            text = rejection ? null : answer.text;
            outcome = text
              ? "usable"
              : result.output.some((m) => m?.content?.[0]?.type === "refusal")
                ? "refused"
                : "unusable";
          } else {
            envelopeIssue = !observed
              ? "provider_usage"
              : !supportedUsage
                ? "provider_token_categories"
                : reasoning === null || reasoning < 0 || reasoning > observed.p_output
                  ? "provider_reasoning"
                  : observed.p_input > config.input_limit || observed.p_output > config.output_limit
                    ? "provider_limits"
                    : !["completed", "incomplete"].includes(String(result.status))
                      ? "provider_status"
                      : !Array.isArray(result.output) || !result.output.every(supportedOutput)
                        ? "provider_output"
                        : "provider_error";
          }
        }
      }
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.message === "timeout"))
        outcome = "timeout";
    }
    const reportProbe = (unconfirmed = false) => {
      if (!inspect) return;
      const transport = outcome === "ambiguous_response" || outcome === "unknown" ? envelopeIssue : outcome;
      const assessment = review ?? trace("transport", transport);
      const finalRule = unconfirmed ? "settlement_unconfirmed" : rejection;
      const sendReview = inspect;
      inspect = null;
      deliver(
        sendReview,
        finalRule && finalRule !== assessment.reason
          ? {
              ...assessment,
              probeRule: rejection !== assessment.reason ? rejection : null,
              trigger: privacy?.trigger ?? finalRule,
              position: privacy?.position ?? assessment.position,
              stage: unconfirmed ? "settlement" : "probe",
              rule: finalRule,
              reason: finalRule,
              category: unconfirmed
                ? "protocol"
                : finalRule === "answer_non_public_probe"
                  ? "confidentiality"
                  : "grounding",
              decision: assessment.decision === "partial" && !unconfirmed ? "partial" : "withheld",
            }
          : assessment,
      );
    };
    const evidence = verified ? observed : null;
    const actualMicros = evidence
      ? expense(config, evidence.p_input, evidence.p_cached, evidence.p_output)
      : null;
    const usageReceipt = {
      latencyMs: Math.round(performance.now() - started),
      outcome,
      ...(outcome === "unusable" && rejection ? { rejection } : {}),
      uncached: evidence ? evidence.p_input - evidence.p_cached : null,
      cached: evidence?.p_cached ?? null,
      output: evidence?.p_output ?? null,
      reasoning,
      actualMicros,
    };
    try {
      await gate.rpc("henry_settle", {
        p_operation: operation,
        p_usable: Boolean(text),
        ...(observed ?? empty),
        p_model: model,
        p_tier: tier,
        p_reasoning: reasoning,
        p_request_id: requestId,
        p_diagnostic: outcome,
      });
    } catch {
      reportProbe(true);
      gate.report?.("settlement_unconfirmed");
      audit({ ...usageReceipt, state: "settlement-unconfirmed", unresolvedMicros: reserved });
      return unavailable();
    }
    reportProbe();
    if (ticket)
      audit({
        ...usageReceipt,
        state: evidence ? "settled" : "held",
        unresolvedMicros: evidence ? 0 : reserved,
        remainingMicros: ticket.remaining - (actualMicros ?? reserved),
      });
    // Diagnostics stay server-side. A failed logger cannot prevent settlement.
    if (!text) gate.report?.(outcome === "unusable" && rejection ? rejection : outcome);
    return text ? reply({ text }) : unavailable();
  } catch (error) {
    const [code, state] = diagnostic(error);
    gate.report?.(code);
    return unavailable(state);
  } finally {
    // No bound request should silently lose a pre-dispatch decision.
    if (inspect) deliver(inspect, trace("admission", pending));
  }
}

export async function handleHenry(
  request: Request,
  environment: unknown,
  localIndex?: () => Knowledge,
  publicProbe?: PublicProbe,
): Promise<Response> {
  try {
    const runtime = resolveOwnerRuntimeEnvironment(environment);
    const open = () =>
      process.env.HENRY_AI_ENABLED === "true" && windowOpen(process.env.HENRY_REHEARSAL_STARTED_AT);
    if (process.env.HENRY_AI_ENABLED !== "true" && !process.env.HENRY_BUDGET_ID) return unavailable("local");
    if (runtime !== "development" || !open() || process.env.HENRY_BUDGET_ID !== rehearsalBudget) {
      report("operating_authority");
      return unavailable();
    }
    const config = readAdmissionGuardRuntime();
    const budget = process.env.HENRY_BUDGET_ID;
    const key = process.env.HENRY_OPENAI_API_KEY?.trim();
    if (
      process.env.HENRY_AI_ENABLED !== "true" ||
      !config.supabaseUrl ||
      !config.serviceRoleKey ||
      !key ||
      !uuid(budget)
    ) {
      report(!key ? "invalid_credentials" : "operating_authority");
      return unavailable();
    }
    const client = createClient(config.supabaseUrl, config.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return await answerHenry(request, {
      runtime,
      publicProbe: localIndex ? publicProbe : undefined,
      rehearsal: {
        open,
        journal: () => readJournal(client),
        eligible: () => rehearsalEligible(client),
        audit: (event) => console.info("HENRY_REHEARSAL", JSON.stringify(event)),
      },
      credentialHash: hash(key),
      budget,
      async knowledge() {
        const index = localIndex ? localIndex() : (await import("./knowledge.generated.mjs")).default;
        if (process.env.COMMIT_REF && process.env.COMMIT_REF !== index.commit)
          throw Error("Henry version mismatch");
        return index;
      },
      async identify(token) {
        const { data, error } = await client.auth.getUser(token);
        return error ? null : (data.user?.id ?? null);
      },
      async rpc(name, args) {
        const { data, error } = await client.schema("tongs").rpc(name, args);
        if (error) throw new Error(error.message);
        return data;
      },
      report,
      send: (body, operation) =>
        fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            "X-Client-Request-Id": operation,
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body,
          redirect: "error",
          signal: AbortSignal.timeout(18000),
        }),
    });
  } catch {
    return unavailable();
  }
}
