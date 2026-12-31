// Only service RPC evidence enters this adapter. Numeric units are micro-USD
// per million tokens. The release contract excludes tools, storage and retries.
export type HenryModel = {
  schema: "henry.guide.v2";
  version: string;
  decision: number;
  provider: "openai";
  model: string;
  response_model: string;
  contract: "responses.strict-text.v1";
  effort: "none" | "minimal" | "low" | "medium" | "high";
  tier: "default";
  input_rate: number;
  cached_rate: number;
  output_rate: number;
  input_limit: number;
  output_limit: number;
  mode: "test" | "live";
  runtime: "development" | "production";
  budget: string;
  actor: string;
  owner: boolean;
  probe: boolean;
  ceiling: number;
};

export function expense(model: HenryModel, input: number, cached: number, output: number) {
  return Math.ceil(
    ((input - cached) * model.input_rate + cached * model.cached_rate + output * model.output_rate) / 1e6,
  );
}

const modelId = (id: unknown) => typeof id === "string" && /^[a-z0-9][a-z0-9._-]{1,95}$/.test(id);
const integer = (v: number, min: number, max: number) => Number.isSafeInteger(v) && min <= v && v <= max;
export function validModel(value: unknown): value is HenryModel {
  if (!value || typeof value !== "object") return false;
  const m = value as HenryModel;
  return (
    m.schema === "henry.guide.v2" &&
    m.provider === "openai" &&
    m.contract === "responses.strict-text.v1" &&
    m.tier === "default" &&
    ["none", "minimal", "low", "medium", "high"].includes(m.effort) &&
    modelId(m.model) &&
    modelId(m.response_model) &&
    typeof m.version === "string" &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(m.version) &&
    integer(m.decision, 1, 2147483647) &&
    integer(m.input_rate, 1, 1e9) &&
    integer(m.cached_rate, 0, m.input_rate) &&
    integer(m.output_rate, 1, 1e9) &&
    integer(m.input_limit, 8192, 16384) &&
    integer(m.output_limit, 128, 512) &&
    typeof m.owner === "boolean" &&
    typeof m.probe === "boolean" &&
    ["test", "live"].includes(m.mode) &&
    ["development", "production"].includes(m.runtime) &&
    expense(m, m.input_limit, 0, m.output_limit) === m.ceiling
  );
}

export type PublicState = "temporary" | "local" | "unavailable" | "excluded";
export function diagnostic(error: unknown): [string, PublicState] {
  const message = error instanceof Error ? error.message : "";
  if (/Henry (entitlement|access)/.test(message)) return ["ineligible", "excluded"];
  if (/Henry configuration/.test(message)) return ["invalid_model_configuration", "unavailable"];
  if (/Henry credential/.test(message)) return ["credential_mismatch", "temporary"];
  if (/Henry verification/.test(message)) return ["unverified_model", "unavailable"];
  if (/Henry (suspended|unresolved|rehearsal|budget)/.test(message))
    return ["operating_authority", "temporary"];
  return ["authorization_failed", "temporary"];
}

export function providerFailure(status: number) {
  switch (status) {
    case 404:
      return "model_unavailable";
    case 401:
      return "invalid_credentials";
    case 403:
      return "project_denied";
    case 429:
      return "rate_limited";
    case 400:
    case 422:
      return "incompatible_request";
    case 408:
    case 504:
      return "timeout";
    default:
      return "provider_error";
  }
}
