import {
  HEARTH_AI_ROUTES,
  isHearthAiBehavior as isBehavior,
  isHearthAiLane as isLane,
  normalizeHearthChatMessages as normalizeMessages,
  parseHearthAiStatusResponse,
  parseHearthChatResponse,
  parseHearthSttResponse,
  readHearthAiErrorText as readErrorText,
  readHearthAiRuntimeSnapshot as readRuntimeFromPayload,
  type EpisodeContext,
  type HearthAiBehavior,
  type HearthAiLane,
  type HearthAiRuntimeSnapshot,
  type HearthOwnerFundingStatus,
  type HearthChatMessage,
  type HearthOp,
  type HearthChatRequest,
  type HearthChatResponse,
  type HearthExplicitUiAction,
  type HearthOutputPreference,
  type HearthTurnResult,
} from "./hearth-ai-runtime-contract";
import {
  readCustomerSpendingQuote,
  requestCustomerSpendingAcceptance,
} from "../../../../packages/tongs/src/customer-spending-confirmation";
import type { HearthResearchResult } from "./hearth-research-contract";
import {
  AI_REASON_CODES,
  getAiReasonMessage,
  type AiReasonCode,
} from "@forge/tongs/ai-policy";
import { evaluateHearthScriptValidation, normalizeHearthAiScriptIngress } from "./hearth-script-tag-policy";
import {
  normalizeVisualProviderId,
  type VisualProviderId,
} from "./hearth-visual-provider-profiles";
import {
  applyHearthDeterministicCleanup,
  buildHearthDeterministicAssistantMessage,
} from "./hearth-deterministic-cleanup";

export type {
  HearthAiBehavior,
  HearthAiLane,
  HearthAiRuntimeSnapshot,
  HearthOwnerChatCapability,
  HearthOwnerFundingStatus,
  HearthChatMessage,
  HearthChatRole,
  HearthExplicitUiAction,
  HearthOutputPreference,
  HearthTurnResult,
} from "./hearth-ai-runtime-contract";

export type HearthAiStatusResult =
  | { ok: true; status: number; runtime: HearthAiRuntimeSnapshot }
  | { ok: false; status: number; error: string; runtime: HearthAiRuntimeSnapshot };

export type HearthCustomerBillingQuote = {
  quoteId: string;
  operationId: string;
  quoteHash: string;
  requestFingerprint: string;
  creditCharge: number;
  failureTerms: string;
  fundingEligible: boolean;
  fundingLabel: string;
  modelDisplayName: string | null;
  modelTradeoffSummary: string | null;
  expiresAt: string;
};

export type HearthChatResult =
  | {
      ok: true;
      status: number;
      assistantText: string;
      ops: HearthOp[];
      scriptText?: string;
      tagAudit?: Record<string, unknown>;
      scriptProposal?: { proposalId: string; proposalState: "proposed" };
      researchResult?: HearthResearchResult;
      gate?: "clarify";
      runtime: HearthAiRuntimeSnapshot;
      totalTokens: number | null;
      creditsWarning?: string;
      billingReceipt?: HearthChatResponse["billing_receipt"];
      framingPackIdentity?: {
        resultId: string;
        approvalId: string;
        approvalRevision: number;
        scriptHash: string;
      };
      thumbnailDirectionIdentity?: {
        operationId: string;
        resultId: string;
        approvalId: string;
        approvalRevision: number;
        scriptHash: string;
        createdAt: string;
        styleAuthority: Record<string, unknown>;
        titleInputs: Array<Record<string, unknown>>;
        thumbnailPlanningSubtreeHash: string;
        expectedActiveStrategyId: string | null;
        expectedActiveConceptSetId: string | null;
      };
      turnResult: HearthTurnResult;
    }
  | {
      ok: false;
      status: number;
      error: string;
      runtime: HearthAiRuntimeSnapshot;
      cancelled?: boolean;
      billingReceipt?: HearthChatResponse["billing_receipt"];
      billingQuote?: HearthCustomerBillingQuote;
      turnResult?: HearthTurnResult;
    };

function normalizeCustomerBillingQuote(payload: unknown): HearthCustomerBillingQuote | undefined {
  const quote = readCustomerSpendingQuote(payload);
  if (!quote) return undefined;
  return {
    quoteId: quote.quote_id,
    operationId: quote.operation_id,
    quoteHash: quote.quote_hash,
    requestFingerprint: quote.request_fingerprint,
    creditCharge: quote.credit_charge,
    failureTerms: quote.failure_terms,
    fundingEligible: quote.funding_eligible,
    fundingLabel: quote.funding_label,
    modelDisplayName: quote.model_display_name,
    modelTradeoffSummary: quote.model_tradeoff_summary,
    expiresAt: quote.expires_at,
  };
}

export type HearthInteractionEventType =
  | "chat_sent"
  | "gate_questions_shown"
  | "gate_answers_provided"
  | "draft_generated"
  | "outline_generated"
  | "user_requested_outline"
  | "user_requested_script"
  | "user_explicit_draft_now"
  | "proposal_applied"
  | "proposal_discarded";

export type HearthSttUploadResult =
  | {
      ok: true;
      status: number;
      uploadId: string;
      mimeType: string;
      fileSize: number;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export type HearthSttResult =
  | {
      ok: true;
      status: number;
      text: string;
      runtime: HearthAiRuntimeSnapshot;
      providerRequestId: string | null;
      totalTokens: number | null;
      creditsWarning?: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
      runtime: HearthAiRuntimeSnapshot;
      cancelled?: boolean;
      creditsWarning?: string;
    };

const AI_SETTINGS_STORAGE_KEY = "forge:hearth:aiSettings:v1";
const SUPABASE_AUTH_STORAGE_KEY = "forge-auth";
const HEARTH_STT_BUCKET = "forge-workpieces";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AiSettingsSnapshot = {
  lane: HearthAiLane;
  behavior: HearthAiBehavior;
  autoApproveImageSpend: boolean;
  policyTestOverride: "rpc" | "allow" | "soft_deny" | "hard_deny";
  defaultVisualProvider: VisualProviderId;
};

const DEFAULT_AI_SETTINGS: AiSettingsSnapshot = {
  lane: "forge",
  behavior: "careful",
  autoApproveImageSpend: false,
  policyTestOverride: "rpc",
  defaultVisualProvider: "generic",
};

type AiPolicyDecisionType = "ALLOW" | "SOFT_DENY" | "HARD_DENY";
type AiPolicyReasonCode = AiReasonCode;

type AiPolicyResolveRow = {
  decision_type?: unknown;
  reason_code?: unknown;
};

const AI_POLICY_REASON_CODE_SET = new Set<string>(AI_REASON_CODES);

function readStringField(payload: unknown, key: string): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = (payload as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

function isUuid(value: string | null | undefined): value is string {
  if (!value) return false;
  return UUID_RE.test(value.trim());
}

type HearthSttUploadAuthorityPayload = {
  uploadId: string;
  workpieceId: string;
  storageBucket: string;
  storageKey: string;
  mimeType: string;
  byteSize: number;
  state: "prepared" | "ready";
};

function readHearthSttUploadAuthorityPayload(
  payload: unknown,
  expectedState: HearthSttUploadAuthorityPayload["state"],
): HearthSttUploadAuthorityPayload | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const row = payload as Record<string, unknown>;
  const uploadId = readStringField(row, "upload_id")?.trim() ?? null;
  const workpieceId = readStringField(row, "workpiece_id")?.trim() ?? null;
  const storageBucket = readStringField(row, "storage_bucket")?.trim() ?? null;
  const storageKey = readStringField(row, "storage_key")?.trim() ?? null;
  const mimeType = readStringField(row, "mime_type")?.trim() ?? null;
  const byteSize = typeof row.byte_size === "number" ? row.byte_size : null;
  const state = readStringField(row, "state")?.trim() ?? null;
  if (!isUuid(uploadId) || !isUuid(workpieceId) || storageBucket !== HEARTH_STT_BUCKET
    || !storageKey || !mimeType || byteSize === null
    || !Number.isSafeInteger(byteSize) || byteSize <= 0
    || state !== expectedState) {
    return null;
  }
  const expectedPrefix = `workpieces/${workpieceId}/stt/${uploadId}.`;
  const extension = storageKey.startsWith(expectedPrefix)
    ? storageKey.slice(expectedPrefix.length)
    : "";
  if (!["webm", "mp3", "wav", "ogg", "m4a"].includes(extension)) return null;
  return {
    uploadId,
    workpieceId,
    storageBucket,
    storageKey,
    mimeType,
    byteSize,
    state: expectedState,
  };
}

function sanitizeEventPayload(payload?: Record<string, unknown>): Record<string, unknown> {
  if (!payload) return {};
  const out: Record<string, unknown> = {};
  for (const [key, rawValue] of Object.entries(payload)) {
    if (!key.trim()) continue;
    if (typeof rawValue === "boolean") {
      out[key] = rawValue;
      continue;
    }
    if (typeof rawValue === "number" && Number.isFinite(rawValue)) {
      out[key] = rawValue;
      continue;
    }
    if (typeof rawValue === "string") {
      const compact = rawValue.replace(/\s+/g, " ").trim();
      out[key] = compact.length > 220 ? `${compact.slice(0, 220)}...` : compact;
      continue;
    }
    if (Array.isArray(rawValue)) {
      const arr = rawValue
        .slice(0, 20)
        .map((entry) => (
          typeof entry === "string"
            ? entry.replace(/\s+/g, " ").trim().slice(0, 120)
            : typeof entry === "number" && Number.isFinite(entry)
              ? entry
              : typeof entry === "boolean"
                ? entry
                : null
        ))
        .filter((entry) => entry != null);
      out[key] = arr;
      continue;
    }
    if (rawValue == null) {
      out[key] = null;
    }
  }
  return out;
}

function readSupabaseConfig(): { url: string; anonKey: string } | null {
  const meta = import.meta as unknown as {
    env?: Record<string, string | undefined>;
  };
  const envUrl = meta.env?.VITE_SUPABASE_URL?.trim();
  const envAnonKey = meta.env?.VITE_SUPABASE_ANON_KEY?.trim();
  if (typeof window === "undefined") return envUrl && envAnonKey ? { url: envUrl, anonKey: envAnonKey } : null;

  const runtimeWindow = window as Window & typeof globalThis & {
    __forgeSupabaseUrl?: unknown;
    __forgeSupabaseAnonKey?: unknown;
    __tpSupabaseUrl?: unknown;
    __tpSupabaseAnonKey?: unknown;
    __forge_supabase_client__?: {
      supabaseUrl?: unknown;
      supabaseKey?: unknown;
    };
  };

  const clientUrl = readTokenString(runtimeWindow.__forge_supabase_client__?.supabaseUrl);
  const clientKey = readTokenString(runtimeWindow.__forge_supabase_client__?.supabaseKey);
  if (clientUrl && clientKey) {
    return { url: clientUrl, anonKey: clientKey };
  }

  const globalUrl = readTokenString(runtimeWindow.__forgeSupabaseUrl)
    ?? readTokenString(runtimeWindow.__tpSupabaseUrl);
  const globalAnon = readTokenString(runtimeWindow.__forgeSupabaseAnonKey)
    ?? readTokenString(runtimeWindow.__tpSupabaseAnonKey);
  if (globalUrl && globalAnon) return { url: globalUrl, anonKey: globalAnon };

  if (envUrl && envAnonKey) return { url: envUrl, anonKey: envAnonKey };

  return null;
}

function readTokenString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function decodeBase64Url(input: string): string | null {
  if (!input) return null;
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    return atob(padded);
  } catch {
    return null;
  }
}

function parseJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;
  const payload = decodeBase64Url(parts[1]);
  if (!payload) return null;
  try {
    const parsed = JSON.parse(payload) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function readJwtExpiryMs(token: string): number | null {
  const payload = parseJwtPayload(token);
  if (!payload) return null;
  const exp = payload.exp;
  if (typeof exp !== "number" || !Number.isFinite(exp)) return null;
  return Math.trunc(exp * 1000);
}

function isExpiredAccessToken(token: string): boolean {
  const expiryMs = readJwtExpiryMs(token);
  if (!expiryMs) return false;
  return expiryMs <= Date.now() + 5000;
}

function sanitizeAccessToken(token: string | null): string | null {
  if (!token) return null;
  return isExpiredAccessToken(token) ? null : token;
}

function extractAccessTokenFromAuthPayload(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;

  if (Array.isArray(value)) {
    for (const entry of value) {
      const token = extractAccessTokenFromAuthPayload(entry);
      if (token) return token;
    }
    return null;
  }

  const row = value as Record<string, unknown>;
  const direct = readTokenString(row.access_token);
  if (direct) return sanitizeAccessToken(direct);

  const currentSession = row.currentSession;
  if (currentSession && typeof currentSession === "object") {
    const token = readTokenString((currentSession as Record<string, unknown>).access_token);
    if (token) return sanitizeAccessToken(token);
  }

  const session = row.session;
  if (session && typeof session === "object") {
    const token = readTokenString((session as Record<string, unknown>).access_token);
    if (token) return sanitizeAccessToken(token);
  }

  const currentSessionLegacy = row.current_session;
  if (currentSessionLegacy && typeof currentSessionLegacy === "object") {
    const token = readTokenString((currentSessionLegacy as Record<string, unknown>).access_token);
    if (token) return sanitizeAccessToken(token);
  }

  const nestedData = row.data;
  if (nestedData && typeof nestedData === "object") {
    const token = extractAccessTokenFromAuthPayload(nestedData);
    if (token) return token;
  }

  return null;
}

function readAccessTokenFromStorageKey(key: string): string | null {
  if (typeof window === "undefined") return null;

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;

  const direct = readTokenString(raw);
  if (direct && direct !== "null" && direct !== "undefined" && !direct.startsWith("{") && !direct.startsWith("[")) {
    return sanitizeAccessToken(direct);
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    const token = extractAccessTokenFromAuthPayload(parsed);
    return sanitizeAccessToken(token);
  } catch {
    return null;
  }
}

function readAccessTokenFromStorage(): string | null {
  if (typeof window === "undefined") return null;
  // Authentication is environment-bound. Never borrow a token from another
  // Supabase client's default `sb-...-auth-token` storage key.
  return readAccessTokenFromStorageKey(SUPABASE_AUTH_STORAGE_KEY);
}

async function readAccessTokenForRequest(): Promise<string | null> {
  if (typeof window === "undefined") return null;

  const runtimeWindow = window as Window & typeof globalThis & {
    __forge_supabase_client__?: {
      auth?: {
        getSession?: () => Promise<unknown>;
      };
    };
  };

  const auth = runtimeWindow.__forge_supabase_client__?.auth;
  const getSession = auth?.getSession;
  if (typeof getSession === "function") {
    try {
      const sessionPayload = await getSession.call(auth);
      const token = sanitizeAccessToken(extractAccessTokenFromAuthPayload(sessionPayload));
      if (token) return token;
    } catch {
      // Fall back to persisted auth state when the runtime client is unavailable.
    }
  }

  return readAccessTokenFromStorage();
}

async function buildAuthHeaders(opts?: { includeJson?: boolean }): Promise<Headers> {
  const headers = new Headers();
  if (opts?.includeJson !== false) {
    headers.set("content-type", "application/json");
  }
  const accessToken = await readAccessTokenForRequest();
  if (accessToken) {
    headers.set("authorization", `Bearer ${accessToken}`);
  }
  return headers;
}

function buildSupabaseRpcHeaders(config: { anonKey: string }, accessToken: string): Headers {
  const headers = new Headers();
  headers.set("apikey", config.anonKey);
  headers.set("authorization", `Bearer ${accessToken}`);
  headers.set("accept-profile", "tongs");
  headers.set("content-profile", "tongs");
  headers.set("content-type", "application/json");
  return headers;
}

function readAiPolicyDecisionType(value: unknown): AiPolicyDecisionType | null {
  return value === "ALLOW" || value === "SOFT_DENY" || value === "HARD_DENY"
    ? value
    : null;
}

function readAiPolicyReasonCode(value: unknown): AiPolicyReasonCode | null {
  return typeof value === "string" && AI_POLICY_REASON_CODE_SET.has(value)
    ? (value as AiPolicyReasonCode)
    : null;
}

function readUserIdFromAccessToken(accessToken: string): string | null {
  const payload = parseJwtPayload(accessToken);
  if (!payload) return null;
  const sub = readTokenString(payload.sub);
  if (!sub || !isUuid(sub)) return null;
  return sub;
}

function mapLaneToRequestedMode(lane: HearthAiLane): "PERSONAL_ONLY" | "ORG_FIRST_PERSONAL_FALLBACK" {
  return lane === "byo" ? "PERSONAL_ONLY" : "ORG_FIRST_PERSONAL_FALLBACK";
}

function mapLaneToRequestedFundingSource(
  lane: HearthAiLane,
): "personal_byo_key" | "org_shared_credits" {
  return lane === "byo" ? "personal_byo_key" : "org_shared_credits";
}

function toPreflightErrorMessage(
  reasonCode: AiPolicyReasonCode | null,
  decisionType: AiPolicyDecisionType,
  lane: HearthAiLane,
): string {
  const base = reasonCode ? getAiReasonMessage(reasonCode) : "AI action blocked by policy.";
  if (decisionType === "SOFT_DENY" && lane !== "byo") {
    return `${base} Switch AI lane to BYO in Hearth settings and try again.`;
  }
  return base;
}

async function resolveOrgIdForWorkspace(
  config: { url: string; anonKey: string },
  accessToken: string,
  workspaceId: string | null,
): Promise<string | null> {
  if (!workspaceId || !isUuid(workspaceId)) return null;

  const headers = buildSupabaseRpcHeaders(config, accessToken);
  let response: Response;
  try {
    response = await fetch(
      `${config.url}/rest/v1/workspaces?id=eq.${encodeURIComponent(workspaceId)}&select=org_id`,
      {
        method: "GET",
        headers,
      },
    );
  } catch {
    return null;
  }

  if (!response.ok) return null;

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!Array.isArray(payload) || payload.length === 0) return null;
  const row = payload[0];
  if (!row || typeof row !== "object") return null;
  const orgId = readTokenString((row as Record<string, unknown>).org_id);
  return orgId && isUuid(orgId) ? orgId : null;
}

async function runHearthAiPolicyPreflight(args: {
  lane: HearthAiLane;
  workspaceId: string | null;
  action: "chat" | "stt";
  feature?: "research_flows" | "heavy_tasks" | "image_generation" | null;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const settings = resolveAiSettingsFromStorage();
  const devMode = (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV === true;
  if (devMode && settings.policyTestOverride !== "rpc") {
    if (settings.policyTestOverride === "allow") {
      return { ok: true };
    }
    if (settings.policyTestOverride === "soft_deny") {
      return {
        ok: false,
        status: 403,
        error: toPreflightErrorMessage("NO_VALID_FUNDING_SOURCE", "SOFT_DENY", args.lane),
      };
    }
    return {
      ok: false,
      status: 403,
      error: toPreflightErrorMessage("ORG_AI_DISABLED", "HARD_DENY", args.lane),
    };
  }

  const config = readSupabaseConfig();
  const accessToken = await readAccessTokenForRequest();
  if (!config || !accessToken) {
    return {
      ok: false,
      status: 401,
      error: "Sign in required before AI policy preflight can run.",
    };
  }

  const userId = readUserIdFromAccessToken(accessToken);
  if (!userId) {
    return {
      ok: false,
      status: 401,
      error: "Unable to resolve your user session for AI policy preflight.",
    };
  }

  const orgId = await resolveOrgIdForWorkspace(config, accessToken, args.workspaceId);
  const headers = buildSupabaseRpcHeaders(config, accessToken);
  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/rpc/resolve_ai_access_policy`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        p_org_id: orgId,
        p_workspace_id: args.workspaceId && isUuid(args.workspaceId) ? args.workspaceId : null,
        p_user_id: userId,
        p_tool: "hearth",
        p_feature: args.feature ?? null,
        p_action: args.action,
        p_requested_mode: mapLaneToRequestedMode(args.lane),
        p_personal_ai_configured: args.lane === "byo",
        p_org_ai_available: args.lane !== "byo",
        p_requested_funding_source: mapLaneToRequestedFundingSource(args.lane),
        p_write_ledger: true,
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error";
    return {
      ok: false,
      status: 0,
      error: `AI policy preflight failed: ${message}`,
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: readErrorText(payload, `AI policy preflight failed (${response.status}).`),
    };
  }

  const row = Array.isArray(payload) ? (payload[0] as AiPolicyResolveRow | undefined) : undefined;
  const decisionType = readAiPolicyDecisionType(row?.decision_type);
  const reasonCode = readAiPolicyReasonCode(row?.reason_code);
  if (decisionType == null) {
    return {
      ok: false,
      status: 500,
      error: "AI policy preflight returned an invalid decision payload.",
    };
  }

  if (decisionType !== "ALLOW") {
    return {
      ok: false,
      status: 403,
      error: toPreflightErrorMessage(reasonCode, decisionType, args.lane),
    };
  }

  return { ok: true };
}

function resolveAiSettingsFromStorage(): AiSettingsSnapshot {
  if (typeof window === "undefined") return DEFAULT_AI_SETTINGS;
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    const parsed = JSON.parse(raw) as {
      lane?: unknown;
      behavior?: unknown;
      autoApproveImageSpend?: unknown;
      policyTestOverride?: unknown;
      defaultVisualProvider?: unknown;
    };
    return {
      lane: isLane(parsed.lane) ? parsed.lane : "forge",
      behavior: isBehavior(parsed.behavior) ? parsed.behavior : "careful",
      autoApproveImageSpend: parsed.autoApproveImageSpend === true,
      policyTestOverride:
        parsed.policyTestOverride === "allow"
        || parsed.policyTestOverride === "soft_deny"
        || parsed.policyTestOverride === "hard_deny"
          ? parsed.policyTestOverride
          : "rpc",
      defaultVisualProvider: normalizeVisualProviderId(parsed.defaultVisualProvider) ?? "generic",
    };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function resolveAiLaneFromStorage(): HearthAiLane {
  return resolveAiSettingsFromStorage().lane;
}

export async function resolveForgeUserAccessToken(): Promise<string | null> {
  return readAccessTokenForRequest();
}

export function resolveAiThumbnailAutoApproveFromStorage(): boolean {
  return resolveAiSettingsFromStorage().autoApproveImageSpend === true;
}

export function resolveDefaultVisualProviderFromStorage(): VisualProviderId {
  return resolveAiSettingsFromStorage().defaultVisualProvider;
}

function runtimeFromResponse(payload: {
  billing_mode: HearthAiLane;
  token_balance: number | null;
  owner_chat_capability?: {
    status: "not_required" | "available" | "unavailable" | "unknown";
    reason_code: "owner_runtime_unavailable" | "owner_controls_unavailable" | null;
  };
  owner_funding_status?: HearthOwnerFundingStatus;
}): HearthAiRuntimeSnapshot {
  return {
    billingMode: payload.billing_mode,
    tokenBalance: payload.token_balance,
    ...(payload.owner_chat_capability ? {
      ownerChatCapability: {
        status: payload.owner_chat_capability.status,
        reasonCode: payload.owner_chat_capability.reason_code,
      },
    } : {}),
    ...(payload.owner_funding_status ? { ownerFundingStatus: payload.owner_funding_status } : {}),
  };
}

function parseCustomerFundingPayload(payload: unknown, fallbackLane: HearthAiLane): HearthAiRuntimeSnapshot {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { billingMode: fallbackLane, tokenBalance: null };
  }
  const funding = payload as Record<string, unknown>;
  if (funding.contract_version !== "forge.customer-funding.v2"
    && funding.contract_version !== "forge.customer-funding.v4") {
    return { billingMode: fallbackLane, tokenBalance: null };
  }
  if (funding.contract_version === "forge.customer-funding.v4"
    && funding.credit_contract !== "forge.credit-economy.v1") {
    return { billingMode: fallbackLane, tokenBalance: null };
  }
  const active = funding.active_spendable && typeof funding.active_spendable === "object"
    && !Array.isArray(funding.active_spendable)
    ? funding.active_spendable as Record<string, unknown>
    : null;
  if (!active) return { billingMode: fallbackLane, tokenBalance: null };
  const purchased = active.purchased && typeof active.purchased === "object"
    && !Array.isArray(active.purchased)
    ? active.purchased as Record<string, unknown>
    : null;
  const allowances = active.allowances && typeof active.allowances === "object"
    && !Array.isArray(active.allowances)
    ? active.allowances as Record<string, unknown>
    : null;
  if (!purchased || !allowances) return { billingMode: fallbackLane, tokenBalance: null };

  const readAvailableUnits = (value: unknown): number | null => {
    const units = typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : Number.NaN;
    return Number.isSafeInteger(units) && units >= 0 ? units : null;
  };
  const purchasedUnits = readAvailableUnits(purchased.available_credit_units);
  const allowanceUnits = readAvailableUnits(allowances.available_entitlement_units);
  if (purchasedUnits === null || allowanceUnits === null) {
    return { billingMode: fallbackLane, tokenBalance: null };
  }

  let tokenBalance = purchasedUnits + allowanceUnits;
  if (funding.contract_version === "forge.customer-funding.v4") {
    const betaGrants = active.beta_grants && typeof active.beta_grants === "object"
      && !Array.isArray(active.beta_grants)
      ? active.beta_grants as Record<string, unknown>
      : null;
    const betaUnits = readAvailableUnits(betaGrants?.available_credit_units);
    if (!betaGrants || betaUnits === null
      || typeof purchased.provider_execution_eligible !== "boolean"
      || typeof allowances.provider_execution_eligible !== "boolean"
      || typeof betaGrants.provider_execution_eligible !== "boolean") {
      return { billingMode: fallbackLane, tokenBalance: null };
    }
    tokenBalance = (purchased.provider_execution_eligible ? purchasedUnits : 0)
      + (allowances.provider_execution_eligible ? allowanceUnits : 0)
      + (betaGrants.provider_execution_eligible ? betaUnits : 0);
  }
  if (!Number.isSafeInteger(tokenBalance)) {
    return { billingMode: fallbackLane, tokenBalance: null };
  }
  return {
    billingMode: "forge",
    tokenBalance,
  };
}

function normalizeScriptTextForAnvil(scriptText: string | undefined): string | undefined {
  if (!scriptText?.trim()) return undefined;
  return normalizeHearthAiScriptIngress(scriptText).text;
}

function normalizeScriptBodyOpsForAnvil(ops: HearthOp[]): HearthOp[] {
  return ops.map((op) => {
    if (op.op !== "set_body") return op;
    return {
      ...op,
      value: normalizeHearthAiScriptIngress(op.value).text,
    };
  });
}

export function coalesceScriptTextIntoOps(
  ops: HearthOp[],
  scriptText: string | undefined,
): HearthOp[] {
  const normalizedOps = normalizeScriptBodyOpsForAnvil(ops);
  const normalizedScriptText = normalizeScriptTextForAnvil(scriptText);
  if (!normalizedScriptText) return normalizedOps;
  if (normalizedOps.some((op) => op.op === "set_body")) {
    return normalizedOps.map((op) => (
      op.op === "set_body"
        ? { ...op, value: normalizedScriptText }
        : op
    ));
  }
  return [...normalizedOps, { op: "set_body", value: normalizedScriptText }];
}

function resolveValidatedAssistantScriptCandidate(candidate: string): string | undefined {
  const trimmed = candidate.trim();
  if (!trimmed) return undefined;

  const { normalizedText, tagMode, validation } = evaluateHearthScriptValidation(trimmed);
  if (tagMode !== "present" || !validation.ok) return undefined;
  return normalizedText.trim();
}

function inferScriptTextFromAssistantText(assistantText: string): string | undefined {
  const trimmed = assistantText.trim();
  if (!trimmed) return undefined;

  const directCandidate = resolveValidatedAssistantScriptCandidate(trimmed);
  if (directCandidate) return directCandidate;

  const firstSpeakerOpen = trimmed.match(/\[(?:s\d+|g\d+)\]/i);
  const speakerCloseMatches = [...trimmed.matchAll(/\[\/(?:s\d+|g\d+)\]/ig)];
  const firstSpeakerIndex = firstSpeakerOpen?.index ?? -1;
  const lastSpeakerClose = speakerCloseMatches[speakerCloseMatches.length - 1];
  const lastSpeakerCloseIndex = lastSpeakerClose?.index ?? -1;
  if (firstSpeakerIndex < 0 || lastSpeakerCloseIndex < firstSpeakerIndex || !lastSpeakerClose) {
    return undefined;
  }

  const lastSpeakerCloseEnd = lastSpeakerCloseIndex + lastSpeakerClose[0].length;
  return resolveValidatedAssistantScriptCandidate(trimmed.slice(firstSpeakerIndex, lastSpeakerCloseEnd));
}

export function resolveScriptTextFromChatPayload(args: {
  assistantText: string;
  ops: HearthOp[];
  scriptText: string | undefined;
}): string | undefined {
  if (args.scriptText?.trim()) return args.scriptText;
  if (args.ops.some((op) => op.op === "set_body")) return undefined;
  return inferScriptTextFromAssistantText(args.assistantText);
}

function createStorageObjectPath(parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function createClientRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveBlobMimeType(blob: Blob): string {
  const trimmed = blob.type?.trim();
  if (trimmed) return trimmed;
  return "audio/webm";
}

function readStorageError(payload: unknown, fallback: string): string {
  const message = readStringField(payload, "message") ?? readStringField(payload, "error");
  if (message && message.trim()) return message;
  return fallback;
}

export async function recordHearthEvent(args: {
  eventType: HearthInteractionEventType;
  payload?: Record<string, unknown>;
  episodeId?: string | null;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const config = readSupabaseConfig();
  if (!config) {
    return {
      ok: false,
      status: 500,
      error: "Supabase config missing.",
    };
  }

  const accessToken = await readAccessTokenForRequest();
  if (!accessToken) {
    return {
      ok: false,
      status: 401,
      error: "Sign in required.",
    };
  }

  const headers = new Headers();
  headers.set("apikey", config.anonKey);
  headers.set("authorization", `Bearer ${accessToken}`);
  headers.set("accept-profile", "tongs");
  headers.set("content-profile", "tongs");
  headers.set("content-type", "application/json");

  const trimmedEpisodeId = args.episodeId?.trim() ?? "";
  const payload = {
    p_event_type: args.eventType,
    p_payload: sanitizeEventPayload(args.payload),
    p_episode_id: isUuid(trimmedEpisodeId) ? trimmedEpisodeId : null,
  };

  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/rpc/record_hearth_event`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error";
    return {
      ok: false,
      status: 0,
      error: message,
    };
  }

  if (!response.ok) {
    let resultPayload: unknown = null;
    try {
      resultPayload = await response.json();
    } catch {
      resultPayload = null;
    }
    return {
      ok: false,
      status: response.status,
      error: readErrorText(resultPayload, `Event RPC failed (${response.status})`),
    };
  }

  return { ok: true };
}

export async function refreshMyAiCredits(): Promise<HearthAiStatusResult> {
  const lane = resolveAiLaneFromStorage();
  if (lane === "byo") {
    return {
      ok: true,
      status: 200,
      runtime: {
        billingMode: "byo",
        tokenBalance: null,
      },
    };
  }

  const config = readSupabaseConfig();
  const accessToken = await readAccessTokenForRequest();
  if (!config || !accessToken) {
    return {
      ok: false,
      status: 0,
      error: "Unable to refresh credits.",
      runtime: { billingMode: lane, tokenBalance: null },
    };
  }

  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/rpc/read_my_customer_funding`, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        authorization: `Bearer ${accessToken}`,
        "accept-profile": "tongs",
        "content-profile": "tongs",
        "content-type": "application/json",
      },
      body: "{}",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error";
    return {
      ok: false,
      status: 0,
      error: message,
      runtime: { billingMode: lane, tokenBalance: null },
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const runtime = parseCustomerFundingPayload(payload, lane);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: readErrorText(payload, `Credits request failed (${response.status})`),
      runtime,
    };
  }

  return {
    ok: true,
    status: response.status,
    runtime,
  };
}

export async function fetchHearthAiStatus(workspaceId: string | null): Promise<HearthAiStatusResult> {
  const lane = resolveAiLaneFromStorage();
  const query = new URLSearchParams({ lane });
  const normalizedWorkspaceId = workspaceId?.trim() ?? "";
  if (normalizedWorkspaceId) query.set("workspace_id", normalizedWorkspaceId);
  const creditsPromise = refreshMyAiCredits();
  let response: Response;

  try {
    response = await fetch(`${HEARTH_AI_ROUTES.chatStatus}?${query.toString()}`, {
      method: "GET",
      headers: await buildAuthHeaders({ includeJson: true }),
    });
  } catch (error) {
    const credits = await creditsPromise;
    const message = error instanceof Error ? error.message : "Network error";
    return {
      ok: false,
      status: 0,
      error: message,
      runtime: {
        tokenBalance: credits.ok ? credits.runtime.tokenBalance : null,
        billingMode: lane,
        ownerChatCapability: {
          status: normalizedWorkspaceId ? "unknown" : "not_required",
          reasonCode: normalizedWorkspaceId ? "owner_controls_unavailable" : null,
        },
        ownerFundingStatus: "unknown",
      },
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const credits = await creditsPromise;
  const statusRuntime = runtimeFromResponse(parseHearthAiStatusResponse(payload, lane));
  const runtime: HearthAiRuntimeSnapshot = {
    billingMode: statusRuntime.billingMode,
    tokenBalance: credits.ok ? credits.runtime.tokenBalance : null,
    ownerChatCapability: statusRuntime.ownerChatCapability ?? {
      status: normalizedWorkspaceId ? "unknown" : "not_required",
      reasonCode: normalizedWorkspaceId ? "owner_controls_unavailable" : null,
    },
    ownerFundingStatus: statusRuntime.ownerFundingStatus ?? "unknown",
  };

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: readErrorText(payload, `Status request failed (${response.status})`),
      runtime,
    };
  }

  return {
    ok: true,
    status: response.status,
    runtime,
  };
}

export async function uploadHearthSttAudio(args: {
  workpieceId: string;
  blob: Blob;
}): Promise<HearthSttUploadResult> {
  const workpieceId = args.workpieceId.trim();
  if (!workpieceId) {
    return {
      ok: false,
      status: 400,
      error: "Workpiece id is required.",
    };
  }

  const config = readSupabaseConfig();
  if (!config) {
    return {
      ok: false,
      status: 500,
      error: "Supabase config missing for AI transcription.",
    };
  }

  const accessToken = await readAccessTokenForRequest();
  if (!accessToken) {
    return {
      ok: false,
      status: 401,
      error: "Sign in required for AI transcription.",
    };
  }

  const mimeType = resolveBlobMimeType(args.blob);
  let prepareResponse: Response;
  try {
    prepareResponse = await fetch(`${config.url}/rest/v1/rpc/prepare_hearth_stt_upload`, {
      method: "POST",
      headers: buildSupabaseRpcHeaders(config, accessToken),
      body: JSON.stringify({
        p_workpiece_id: workpieceId,
        p_mime_type: mimeType,
        p_byte_size: args.blob.size,
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload preparation failed.";
    return { ok: false, status: 0, error: message };
  }
  const preparePayload = await prepareResponse.json().catch(() => null);
  if (!prepareResponse.ok) {
    return {
      ok: false,
      status: prepareResponse.status,
      error: readErrorText(preparePayload, `Upload preparation failed (${prepareResponse.status})`),
    };
  }
  const prepared = readHearthSttUploadAuthorityPayload(preparePayload, "prepared");
  if (!prepared
    || prepared.workpieceId.toLowerCase() !== workpieceId.toLowerCase()
    || prepared.byteSize !== args.blob.size) {
    return {
      ok: false,
      status: 502,
      error: "Upload preparation returned invalid authority.",
    };
  }

  const storagePath = createStorageObjectPath([
    prepared.storageBucket,
    ...prepared.storageKey.split("/"),
  ]);
  const uploadUrl = `${config.url}/storage/v1/object/${storagePath}`;

  let response: Response;
  try {
    response = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        authorization: `Bearer ${accessToken}`,
        "content-type": prepared.mimeType,
        "x-upsert": "false",
      },
      body: args.blob,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    return {
      ok: false,
      status: 0,
      error: message,
    };
  }

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    return {
      ok: false,
      status: response.status,
      error: readStorageError(payload, `Upload failed (${response.status})`),
    };
  }

  let finalizeResponse: Response;
  try {
    finalizeResponse = await fetch(`${config.url}/rest/v1/rpc/finalize_hearth_stt_upload`, {
      method: "POST",
      headers: buildSupabaseRpcHeaders(config, accessToken),
      body: JSON.stringify({ p_upload_id: prepared.uploadId }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload finalization failed.";
    return { ok: false, status: 0, error: message };
  }
  const finalizePayload = await finalizeResponse.json().catch(() => null);
  if (!finalizeResponse.ok) {
    return {
      ok: false,
      status: finalizeResponse.status,
      error: readErrorText(finalizePayload, `Upload finalization failed (${finalizeResponse.status})`),
    };
  }
  const finalized = readHearthSttUploadAuthorityPayload(finalizePayload, "ready");
  if (!finalized
    || finalized.uploadId !== prepared.uploadId
    || finalized.workpieceId !== prepared.workpieceId
    || finalized.storageBucket !== prepared.storageBucket
    || finalized.storageKey !== prepared.storageKey
    || finalized.byteSize !== prepared.byteSize) {
    return {
      ok: false,
      status: 502,
      error: "Upload finalization returned invalid authority.",
    };
  }

  return {
    ok: true,
    status: finalizeResponse.status,
    uploadId: finalized.uploadId,
    mimeType: finalized.mimeType,
    fileSize: args.blob.size,
  };
}

export async function requestHearthSttTranscript(args: {
  workpieceId: string;
  uploadId: string;
  workspaceId?: string | null;
  signal?: AbortSignal;
}): Promise<HearthSttResult> {
  const settings = resolveAiSettingsFromStorage();
  const lane = settings.lane;
  const workpieceId = args.workpieceId.trim();
  const uploadId = args.uploadId.trim();

  if (!workpieceId || !isUuid(uploadId)) {
    return {
      ok: false,
      status: 400,
      error: "workpieceId and a valid uploadId are required.",
      runtime: { tokenBalance: null, billingMode: lane },
    };
  }

  const preflight = await runHearthAiPolicyPreflight({
    lane,
    workspaceId: args.workspaceId ?? null,
    action: "stt",
    feature: "heavy_tasks",
  });
  if (!preflight.ok) {
    return {
      ok: false,
      status: preflight.status,
      error: preflight.error,
      runtime: { tokenBalance: null, billingMode: lane },
    };
  }

  const accessToken = await readAccessTokenForRequest();
  if (!accessToken) {
    return {
      ok: false,
      status: 401,
      error: "Sign in required for AI transcription.",
      runtime: { tokenBalance: null, billingMode: lane },
    };
  }

  const headers = new Headers();
  headers.set("content-type", "application/json");
  headers.set("authorization", `Bearer ${accessToken}`);

  const actionId = createClientRequestId();
  let spendingAcceptance: ReturnType<typeof requestCustomerSpendingAcceptance> = null;
  let response: Response;
  try {
    const submit = () => fetch(HEARTH_AI_ROUTES.stt, {
      method: "POST",
      headers,
      body: JSON.stringify({
        lane,
        action_id: actionId,
        upload_id: uploadId,
        ...(spendingAcceptance ? { spending_acceptance: spendingAcceptance } : {}),
      }),
      signal: args.signal,
    });
    response = await submit();
    if (response.status === 409 || response.status === 402) {
      const quotePayload = await response.clone().json().catch(() => null);
      const quote = readCustomerSpendingQuote(quotePayload);
      const acceptance = quote ? requestCustomerSpendingAcceptance(quote) : null;
      if (acceptance) {
        spendingAcceptance = acceptance;
        response = await submit();
      }
    }
  } catch (error) {
    const cancelled = error instanceof DOMException && error.name === "AbortError";
    const message = cancelled
      ? "Transcription cancelled."
      : error instanceof Error
        ? error.message
        : "Network error";
    return {
      ok: false,
      status: 0,
      error: message,
      runtime: { tokenBalance: null, billingMode: lane },
      cancelled,
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const parsed = parseHearthSttResponse(payload, lane);
  const runtime = parsed ? runtimeFromResponse(parsed) : readRuntimeFromPayload(payload, lane);
  const creditsWarning = parsed?.credits_warning ?? undefined;

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: readErrorText(payload, `Transcription failed (${response.status})`),
      runtime,
      creditsWarning,
    };
  }

  const text = parsed?.text ?? "";
  if (!text) {
    return {
      ok: false,
      status: response.status,
      error: "Transcription returned empty text.",
      runtime,
      creditsWarning,
    };
  }

  return {
    ok: true,
    status: response.status,
    text,
    runtime,
    providerRequestId: parsed?.provider_request_id ?? null,
    totalTokens: parsed?.total_tokens ?? null,
    creditsWarning,
  };
}

export async function requestHearthChatReply(
  messages: HearthChatMessage[],
  episodeContext: EpisodeContext,
  options?: {
    signal?: AbortSignal;
    productionAction?: HearthChatRequest["production_action"];
    productionScriptVersion?: number;
    attachmentContext?: {
      includeEpisodeAttachments?: boolean;
      attachmentIds?: string[];
    };
    userAuthoredText?: string;
    actionId?: string;
    explicitAction?: HearthExplicitUiAction;
    outputPreference?: HearthOutputPreference;
    paidExecution?: HearthChatRequest["paid_execution"];
    spendingAcceptance?: HearthChatRequest["spending_acceptance"];
  },
): Promise<HearthChatResult> {
  const normalized = normalizeMessages(messages);
  const settings = resolveAiSettingsFromStorage();
  const lane = settings.lane;
  if (options?.explicitAction?.kind === "deterministic") {
    if (!episodeContext.episodeId.trim()) {
      return {
        ok: false,
        status: 400,
        error: "Episode context is required.",
        runtime: { tokenBalance: null, billingMode: lane },
      };
    }
    const cleanup = applyHearthDeterministicCleanup(options.explicitAction.action, episodeContext.body);
    const assistantText = buildHearthDeterministicAssistantMessage(cleanup);
    const ops: HearthOp[] = cleanup.changed ? [{ op: "set_body", value: cleanup.result }] : [];
    const turnResult: HearthTurnResult = {
      decision: {
        mode: "deterministic_cleanup",
        requiresArtifact: true,
        allowsMutation: true,
        retrievalScope: "active_episode_only",
        requestedArtifact: "script",
        reasons: ["explicit_deterministic_action"],
      },
      assistantMessage: assistantText,
      artifact: { kind: "script", text: cleanup.result },
      operations: ops,
      validation: { ok: true, failureKind: "none", message: null },
      persistence: "pending",
    };
    return {
      ok: true,
      status: 200,
      assistantText,
      ops,
      scriptText: cleanup.result,
      runtime: { tokenBalance: null, billingMode: lane },
      totalTokens: null,
      turnResult,
    };
  }
  if (!normalized.length) {
    return {
      ok: false,
      status: 400,
      error: "No messages provided.",
      runtime: { tokenBalance: null, billingMode: lane },
    };
  }

  if (!episodeContext.episodeId.trim()) {
    return {
      ok: false,
      status: 400,
      error: "Episode context is required.",
      runtime: { tokenBalance: null, billingMode: lane },
    };
  }

  const preflight = await runHearthAiPolicyPreflight({
    lane,
    workspaceId: episodeContext.workspaceId,
    action: "chat",
    feature: "research_flows",
  });
  if (!preflight.ok) {
    return {
      ok: false,
      status: preflight.status,
      error: preflight.error,
      runtime: { tokenBalance: null, billingMode: lane },
    };
  }

  const requestPayload: HearthChatRequest = {
    action_id: options?.actionId,
    messages: normalized,
    episode_context: episodeContext,
    user_authored_text: options?.userAuthoredText?.trim() || undefined,
    explicit_action: options?.explicitAction,
    output_preference: options?.outputPreference,
    behavior: settings.behavior,
    lane,
    attachment_context: {
      include_episode_attachments: options?.attachmentContext?.includeEpisodeAttachments ?? true,
      attachment_ids: options?.attachmentContext?.attachmentIds,
    },
    production_action: options?.productionAction,
    production_script_version: options?.productionScriptVersion,
    paid_execution: options?.paidExecution,
    spending_acceptance: options?.spendingAcceptance,
  };

  let response: Response;
  try {
    response = await fetch(HEARTH_AI_ROUTES.chat, {
      method: "POST",
      headers: await buildAuthHeaders({ includeJson: true }),
      body: JSON.stringify(requestPayload),
      signal: options?.signal,
    });
  } catch (error) {
    const cancelled = error instanceof DOMException && error.name === "AbortError";
    const message = cancelled
      ? "AI request cancelled."
      : error instanceof Error
        ? error.message
        : "Network error";
    return {
      ok: false,
      status: 0,
      error: message,
      runtime: { tokenBalance: null, billingMode: lane },
      cancelled,
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const parsed = parseHearthChatResponse(payload, lane);
  const runtime = parsed ? runtimeFromResponse(parsed) : readRuntimeFromPayload(payload, lane);
  const billingQuote = normalizeCustomerBillingQuote(payload);

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: readErrorText(payload, `Request failed (${response.status})`),
      runtime,
      billingReceipt: parsed?.billing_receipt,
      billingQuote,
      turnResult: parsed?.turn_result,
    };
  }

  if (!parsed) {
    return {
      ok: false,
      status: response.status,
      error: "Hearth returned an invalid response envelope.",
      runtime,
    };
  }
  const turnResult = parsed.turn_result;
  const assistantText = turnResult.assistantMessage;
  const gate = parsed?.gate;
  const rawScriptText = turnResult.artifact?.kind === "script" ? turnResult.artifact.text : undefined;
  const scriptText = normalizeScriptTextForAnvil(rawScriptText);
  const ops = coalesceScriptTextIntoOps(turnResult.operations, scriptText);
  if (!assistantText && ops.length === 0) {
    return {
      ok: false,
      status: response.status,
      error: "Assistant returned an empty reply.",
      runtime,
    };
  }

  return {
    ok: true,
    status: response.status,
    assistantText,
    ops,
    scriptText,
    tagAudit: parsed?.tag_audit ?? undefined,
    ...(parsed.proposal_id && parsed.proposal_state === "proposed"
      ? { scriptProposal: { proposalId: parsed.proposal_id, proposalState: "proposed" as const } }
      : {}),
    researchResult: turnResult.artifact?.kind === "research" ? turnResult.artifact.value : undefined,
    gate,
    runtime,
    totalTokens: parsed?.total_tokens ?? null,
    creditsWarning: parsed?.credits_warning ?? undefined,
    billingReceipt: parsed?.billing_receipt,
    ...(parsed.framing_pack_result_id
      && parsed.script_approval_id
      && parsed.script_approval_revision != null
      && parsed.script_content_hash
      ? {
          framingPackIdentity: {
            resultId: parsed.framing_pack_result_id,
            approvalId: parsed.script_approval_id,
            approvalRevision: parsed.script_approval_revision,
            scriptHash: parsed.script_content_hash,
          },
        }
      : {}),
    ...(parsed.thumbnail_direction_identity
      && parsed.script_approval_id
      && parsed.script_approval_revision != null
      && parsed.script_content_hash
      ? {
          thumbnailDirectionIdentity: {
            operationId: parsed.thumbnail_direction_identity.operation_id,
            resultId: parsed.thumbnail_direction_identity.result_id,
            approvalId: parsed.script_approval_id,
            approvalRevision: parsed.script_approval_revision,
            scriptHash: parsed.script_content_hash,
            createdAt: parsed.thumbnail_direction_identity.created_at,
            styleAuthority: parsed.thumbnail_direction_identity.style_authority,
            titleInputs: parsed.thumbnail_direction_identity.title_inputs,
            thumbnailPlanningSubtreeHash: parsed.thumbnail_direction_identity.thumbnail_planning_subtree_hash,
            expectedActiveStrategyId: parsed.thumbnail_direction_identity.expected_active_strategy_id,
            expectedActiveConceptSetId: parsed.thumbnail_direction_identity.expected_active_concept_set_id,
          },
        }
      : {}),
    turnResult,
  };
}
