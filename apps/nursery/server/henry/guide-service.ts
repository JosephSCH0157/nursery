import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { permittedQuestion, prepare, screenHints, validatedText, type Knowledge } from "./conversation";
import { guide, knownAnswer } from "../../src/henry/guide";
import { readAdmissionGuardRuntime, readAdmissionUserToken } from "../auth/admission-enforcement";
import { resolveOwnerRuntimeEnvironment } from "../accounting/owner-runtime-environment";

import { nextTicket, participant, readJournal, rehearsalBudget, rehearsalEligible, windowOpen, type Rehearsal } from "./rehearsal";

type RecordValue = Record<string, unknown>;
export type GuideGate = {
  rehearsal?: Rehearsal;
  knowledge: () => Promise<Knowledge>;
  identify: (token: string) => Promise<string | null>;
  rpc: (name: string, args: RecordValue) => Promise<unknown>;
  send: (body: string) => Promise<Response>;
  credentialHash: string;
  budget: string;
  runtime: string;
};

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const record = (v: unknown): v is RecordValue => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const reply = (body: RecordValue, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const unavailable = () => reply({ available: false }, 503);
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
      !["status", "ask"].includes(String(data.action))
    )
      return unavailable();
    const user = await gate.identify(token);
    if (!user || request.signal.aborted) return unavailable();
    const rehearsal = gate.rehearsal;
    if (
      (gate.budget.toLowerCase() === rehearsalBudget || rehearsal) &&
      (!rehearsal ||
        user !== participant ||
        gate.runtime !== "development" ||
        gate.budget !== rehearsalBudget ||
        !rehearsal.open() ||
        !(await rehearsal.eligible()))
    )
      return unavailable();
    const scope = {
      p_user: user,
      p_workspace: data.workspace,
      p_episode: data.episode,
      p_runtime: gate.runtime,
      p_budget: gate.budget,
    };
    const status = await gate.rpc("henry_authorize", {
      ...scope,
      p_operation: null,
      p_fingerprint: null,
      p_credential: null,
      p_submit: false,
    });
    if (!record(status) || status.available !== true) return unavailable();
    const ticket = rehearsal ? nextTicket(await rehearsal.journal()) : null;
    if (rehearsal && (!ticket || !rehearsal.open() || (data.action === "ask" && data.id !== ticket.operation)))
      return unavailable();
    // Never consult the repository index for unauthenticated or ineligible callers.
    const index = await gate.knowledge();
    if (!index.facts.length || !/^[a-f0-9]{40}$/.test(index.commit)) return unavailable();
    if (data.action === "status") return reply({ available: true, operation: ticket?.operation });
    if (
      data.action !== "ask" ||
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
    );
    if (!prepared || request.signal.aborted) return unavailable();
    const { body, evidence: references } = prepared;
    if (rehearsal && (!(await rehearsal.eligible()) || !rehearsal.open() || request.signal.aborted)) return unavailable();
    const approved = await gate.rpc("henry_authorize", {
      ...scope,
      p_submit: true,
      p_operation: data.id,
      p_fingerprint: hash(body),
      p_credential: gate.credentialHash,
    });
    if (!record(approved) || approved.submitted !== true) return unavailable();
    const audit = (fields: RecordValue) =>
      rehearsal?.audit({
        at: new Date().toISOString(),
        sequence: ticket?.sequence,
        operation: data.id,
        authorized: true,
        reservedMicros: 5120,
        ...fields,
      });
    if (rehearsal && ticket) {
      audit({ state: "reserved", remainingMicros: ticket.remaining - 5120 });
      // Read the actual locked rate snapshot, not just startup configuration.
      // During this check the unvalued reservation also blocks every other slot.
      if (
        !nextTicket(await rehearsal.journal(), ticket.operation) ||
        !(await rehearsal.eligible()) ||
        !rehearsal.open() ||
        request.signal.aborted
      ) {
        audit({ state: "dispatch-withheld", unresolvedMicros: 5120 });
        return unavailable();
      }
    }
    // No retries after this point. Always account for usage, even on malformed output.
    let text: string | null = null;
    let evidence: ReturnType<typeof usage> = null;
    const started = performance.now();
    let outcome = "unknown";
    try {
      const response = await gate.send(body);
      const result: unknown = await response.json();
      if (
        record(result) &&
        ((!rehearsal && result.service_tier === undefined) || result.service_tier === "default") &&
        typeof result.model === "string" &&
        /^gpt-5-mini(?:-\d{4}-\d{2}-\d{2})?$/.test(result.model)
      ) {
        evidence = usage(result);
        if (response.ok && evidence && evidence.p_input <= 16384 && evidence.p_output <= 512)
          text = validatedText(result, references);
        if (evidence)
          outcome = text
            ? "usable"
            : Array.isArray(result.output) && result.output.some((m) => m?.content?.[0]?.type === "refusal")
              ? "refused"
              : "unusable";
      }
    } catch {
      /* Uncertain submission stays encumbered until reconciliation. */
    }
    const latencyMs = Math.round(performance.now() - started);
    const actualMicros = evidence
      ? Math.ceil(
          ((evidence.p_input - evidence.p_cached) * 250000 +
            evidence.p_cached * 25000 +
            evidence.p_output * 2000000) /
            1e6,
        )
      : null;
    const usageReceipt = {
      latencyMs,
      outcome,
      uncached: evidence ? evidence.p_input - evidence.p_cached : null,
      cached: evidence?.p_cached ?? null,
      output: evidence?.p_output ?? null,
      actualMicros,
    };
    try {
      await gate.rpc("henry_finish", {
        p_operation: data.id,
        p_usable: Boolean(text),
        ...(evidence ?? { p_reference: null, p_input: null, p_cached: null, p_output: null }),
      });
    } catch {
      audit({ ...usageReceipt, state: "settlement-unconfirmed", unresolvedMicros: 5120 });
      return unavailable();
    }
    if (ticket)
      audit({
        ...usageReceipt,
        state: evidence ? "settled" : "held",
        unresolvedMicros: evidence ? 0 : 5120,
        remainingMicros: ticket.remaining - (actualMicros ?? 5120),
      });
    return text ? reply({ text }) : unavailable();
  } catch {
    return unavailable();
  }
}

export async function handleHenry(request: Request, environment: unknown): Promise<Response> {
  try {
    const runtime = resolveOwnerRuntimeEnvironment(environment);
    const open = () =>
      process.env.HENRY_AI_ENABLED === "true" && windowOpen(process.env.HENRY_REHEARSAL_STARTED_AT);
    if (runtime !== "development" || !open() || process.env.HENRY_BUDGET_ID !== rehearsalBudget)
      return unavailable();
    const config = readAdmissionGuardRuntime();
    const budget = process.env.HENRY_BUDGET_ID;
    const key = process.env.HENRY_OPENAI_API_KEY?.trim();
    if (
      process.env.HENRY_AI_ENABLED !== "true" ||
      !config.supabaseUrl ||
      !config.serviceRoleKey ||
      !key ||
      !uuid(budget)
    )
      return unavailable();
    const client = createClient(config.supabaseUrl, config.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return await answerHenry(request, {
      runtime,
      rehearsal: {
        open,
        journal: () => readJournal(client),
        eligible: () => rehearsalEligible(client),
        audit: (event) => console.info("HENRY_REHEARSAL", JSON.stringify(event)),
      },
      credentialHash: hash(key),
      budget,
      async knowledge() {
        const { default: index } = await import("./knowledge.generated.mjs");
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
        if (error) throw new Error("Henry unavailable");
        return data;
      },
      send: (body) =>
        fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
          body,
          redirect: "error",
          signal: AbortSignal.timeout(18000),
        }),
    });
  } catch {
    return unavailable();
  }
}
