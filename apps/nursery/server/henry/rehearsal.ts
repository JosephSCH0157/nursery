import { validModel, type HenryModel } from "./model";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// One non-renewing Development/Test rehearsal. These identifiers are not credentials.
// A later allocation needs its own authorization. Never accept a caller-selected budget.
export const rehearsalBudget = "d2595c17-ad02-4477-8785-e61391af0275";
export const participant = "42c3de1d-bd24-41fe-abd9-640f17518b2c";
export const slots = Array.from({ length: 10 }, (_, i) => {
  const hex = createHash("sha256")
    .update("henry:rehearsal:" + rehearsalBudget + ":" + i)
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "8" + hex.slice(13, 16),
    "a" + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
});
type Operation = {
  operation_id: string;
  financial_environment: string;
  runtime_environment: string;
  originating_tool: string;
  creation_evidence: Record<string, unknown>;
};
type Valuation = { attempt_id: string; amount_micros: number };
export type Journal = { operations: Operation[]; valuations: Valuation[] };
export type Ticket = { operation: string; sequence: number; remaining: number };

// No process-local counter. A stale or simultaneous reader can only compete for
// the same unique operation. An unresolved slot prevents advancing after restart.
export function nextTicket(journal: Journal, submitted?: string, config?: HenryModel): Ticket | null {
  const { operations, valuations } = journal;
  const n = operations.length - (submitted ? 1 : 0);
  if (n < 0 || n >= slots.length || valuations.length !== n || (submitted && submitted !== slots[n]))
    return null;
  let remaining = 51200;
  for (const operation of slots.slice(0, operations.length)) {
    const row = operations.find((o) => o.operation_id === operation);
    if (
      !row ||
      row.financial_environment !== "test" ||
      row.runtime_environment !== "development" ||
      row.originating_tool !== "henry"
    )
      return null;
    const e = row.creation_evidence;
    if (
      e.actor !== participant ||
      e.owner !== true ||
      (e.schema === "henry.guide.v2"
        ? !validModel(e) ||
          e.mode !== "test" ||
          e.runtime !== "development" ||
          e.budget !== rehearsalBudget ||
          e.ceiling > 5120 ||
          (operation === submitted &&
            (!config ||
              Object.keys(config).some((k) => e[k as keyof HenryModel] !== config[k as keyof HenryModel])))
        : operation === submitted ||
          e.schema !== "henry.guide.v1" ||
          e.ceiling !== 5120 ||
          e.input_rate !== 250000 ||
          e.cached_rate !== 25000 ||
          e.output_rate !== 2000000)
    )
      return null;
    if (operation === submitted) continue;
    const cost = valuations.find((v) => v.attempt_id === operation)?.amount_micros;
    if (typeof cost !== "number" || !Number.isSafeInteger(cost) || cost < 0 || cost > Number(e.ceiling))
      return null;
    remaining -= cost;
  }
  return remaining >= (config?.ceiling ?? 5120) ? { operation: slots[n], sequence: n + 1, remaining } : null;
}

export async function readJournal(client: SupabaseClient): Promise<Journal> {
  const tongs = client.schema("tongs");
  const ops = await tongs
    .from("owner_cost_operations")
    .select("operation_id,financial_environment,runtime_environment,originating_tool,creation_evidence")
    .eq("owner_operating_budget_id", rehearsalBudget)
    .limit(11);
  if (ops.error || !ops.data) throw Error("Rehearsal journal unavailable");
  const costs = await tongs
    .from("owner_cost_valuations")
    .select("attempt_id,amount_micros")
    .in("attempt_id", slots)
    .eq("cost_component", "henry_text")
    .eq("recognition_mode", "journal_recognized")
    .order("revision", { ascending: false })
    .limit(100);
  if (costs.error || !costs.data) throw Error("Rehearsal settlement unavailable");
  // The database sums the latest journal-recognized revision of each attempt.
  // An incomplete page can only omit a required slot, which stops nextTicket.
  const latest = new Map<string, Valuation>();
  for (const cost of costs.data) if (!latest.has(cost.attempt_id)) latest.set(cost.attempt_id, cost);
  return { operations: ops.data, valuations: Array.from(latest.values()) };
}

export type Rehearsal = {
  journal: () => Promise<Journal>;
  eligible: () => Promise<boolean>;
  open: () => boolean;
  audit: (event: Record<string, unknown>) => void;
};

// Supplement, never replace, the row locks and canonical admission in henry_gate.
// Avoid reserving in a misconfigured environment. Check suspension again at dispatch.
export async function rehearsalEligible(client: SupabaseClient): Promise<boolean> {
  const db = client.schema("tongs");
  const [mode, owner, revision, control] = await Promise.all([
    db.rpc("read_financial_runtime_environment"),
    db.from("account_authority_classifications").select("account_class").eq("user_id", participant).single(),
    db
      .from("owner_operating_budget_revisions")
      .select("status,maximum_amount_micros")
      .eq("budget_id", rehearsalBudget)
      .order("revision", { ascending: false })
      .limit(1)
      .single(),
    db
      .from("paid_execution_control_revisions")
      .select("pricing_activation_enabled,owner_budget_spending_enabled,provider_execution_enabled")
      .order("revision", { ascending: false })
      .limit(1)
      .single(),
  ]);
  return (
    !mode.error &&
    !owner.error &&
    !revision.error &&
    !control.error &&
    mode.data?.financial_environment === "test" &&
    owner.data?.account_class === "owner" &&
    revision.data?.status === "active" &&
    revision.data.maximum_amount_micros === 51200 &&
    control.data?.pricing_activation_enabled === true &&
    control.data.owner_budget_spending_enabled === true &&
    control.data.provider_execution_enabled === true
  );
}

export function windowOpen(start: string | undefined, now = Date.now()) {
  const at = Date.parse(start ?? "");
  return Number.isFinite(at) && now >= at && now - at < 86400000;
}
