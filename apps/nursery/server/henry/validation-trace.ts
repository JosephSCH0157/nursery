import { claimShape, type Assessment } from "./grounding";

// No response strings, matched substrings, identifiers, numbers from prose,
// supplier envelope or private history in this projection. All labels below
// originate in the server, never in provider fields.
export type Stage =
  | "admission"
  | "transport"
  | "envelope"
  | "schema"
  | "citation"
  | "safety"
  | "grounding"
  | "recovery"
  | "probe"
  | "settlement";
function concern(code: string) {
  if (
    /credential|identifier|third_party|auth_material|supplier|internal|provider_cost|service_role|private|operator|recovery|environment|opaque|contact|identity|personal|key_prefix|bearer|non_public/.test(
      code,
    )
  )
    return "confidentiality";
  if (
    /approval_bypass|permission|tenant|privilege|authority|entitlement|action|archive_scope|solicitation/.test(
      code,
    )
  )
    return "authorization";
  if (
    /^answer_(?:financial_amount|unsafe_amount|unsafe_scope|unsafe_automation|funding_evidence|funding_contradiction)$/.test(
      code,
    )
  )
    return "grounding";
  if (/^answer_unsafe/.test(code)) return "security";
  if (/^answer_/.test(code)) return "grounding";
  return "protocol";
}

// Fixed, non-reversible structural hints for constructing a synthetic replay.
// Never project free text, even for candidates that pass normal validation.
function shape(text: string) {
  return {
    clauses: claimShape(text),
    numeric: /\p{N}/u.test(text),
    question: text.endsWith("?"),
    qualified: /\b(if|unless|until|except|only|must|before|after|without)\b/i.test(text),
  };
}
export function trace(
  stage: Stage,
  reason: string | null,
  units: Assessment[] = [],
  cited: number[] = [],
  partial = false,
  position?: number,
) {
  let index = units.findIndex((u) => !!u.reason && (partial || u.reason === reason));
  if (index < 0 && reason && units.length)
    index = Math.max(
      0,
      units.findIndex((u) => !!u.reason),
    );
  const withheld = !!reason;
  const category =
    stage === "admission"
      ? "authorization"
      : ["transport", "settlement", "schema", "envelope"].includes(stage)
        ? "protocol"
        : reason
          ? concern(reason)
          : partial
            ? "grounding"
            : "accepted";
  return {
    stage,
    reason,
    rule: reason ?? (partial ? units[index]?.reason : null) ?? "accepted",
    category,
    position: position ?? (index < 0 ? null : index + 1),
    decision: withheld ? "withheld" : partial ? "partial" : "complete",
    recovery: partial
      ? "independent_sentences"
      : withheld
        ? units.some((u) => !u.reason)
          ? "unsafe_or_dependent"
          : "none"
        : "unneeded",
    contentWithheld: "metadata_only",
    validation: { stage, reason, category },
    probeRule: null as string | null,
    trigger: reason ?? (partial ? units[index]?.reason : null) ?? "accepted",
    cited,
    units: units.map(({ role, reason, retained, sentence }, i) => ({
      position: i + 1,
      role,
      reason,
      retained,
      shape: shape(sentence),
    })),
  };
}
export type PublicTestResult = ReturnType<typeof trace>;
export function deliver(
  inspect: ((result: PublicTestResult) => void) | undefined | null,
  result: PublicTestResult,
) {
  try {
    inspect?.(result);
  } catch {
    /* Diagnostics never control validation or settlement. */
  }
}
