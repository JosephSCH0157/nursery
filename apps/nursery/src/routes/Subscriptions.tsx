import { buildForgeRouteHref, parseForgeRouteContext } from "../lib/forge-route-context";
import { useUnsavedChanges } from "../hooks/useUnsavedChanges";
import { parseStorageCapacity, formatStorageBytes, type StorageCapacity } from "./storageCapacity";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { Link, useLocation, useOutletContext } from "react-router-dom";
import { STRIPE_CATALOG } from "../../../../supabase/functions/_shared/stripe-catalog.ts";
import { supabase, tongsSupabase } from "../lib/supabase";
import { startYoutubeConsent } from "../lib/youtube-consent";
import WithdrawYoutube from "../components/WithdrawYoutube";
import { disconnectChannel, removalPrompt, youtubeChannels, type YoutubeChannel } from "../lib/youtube-status";
import type { AppShellContext } from "./AppShell";
import { readHammerLiveFundingContext } from "./hammerLiveFunding";
import type { HammerLiveFundingContext } from "./hammerLiveFunding";
import "./Subscriptions.css";

type CheckoutFunctionName =
  | "create-checkout-session"
  | "create-one-time-checkout-session";

type CheckoutSessionResponse = {
  url?: string;
};

type PortalSessionResponse = {
  url?: string;
};

type AiBillingMode = "forge" | "byo" | "unknown";
type StripeCatalogMode = "live" | "test";
type AiPackKey = "base" | "mid" | "high";
type PlanKey = "creator" | "pro" | "studio";
type PlanInterval = "monthly" | "quarterly";
type StorageLevel = keyof typeof STRIPE_CATALOG.storage;
type FinancialEnvironment = "test" | "live";

type CreditPackPurchaseAvailability = {
  contract_version: "forge.product-availability.v1";
  product_code: "forge_credit_pack_purchase";
  financial_environment: FinancialEnvironment;
  purchase_enabled: boolean;
  reason_code: "available" | "beta_admin_provisioned_only" | "financial_environment_inactive";
  revision?: number;
};

type PlanChoice = {
  key: PlanKey;
  interval: PlanInterval;
  offerId: string;
  label: string;
  description: string;
  includedCreditsLabel: string;
  priceId: string;
};

type AiPack = {
  key: AiPackKey;
  offerId: string;
  label: string;
  amountLabel: string;
  creditsLabel: string;
  priceId: string;
};

type StoragePack = {
  level: StorageLevel;
  offerId: string;
  sizeLabel: string;
  priceLabel: string;
  description: string;
  featured?: boolean;
  priceId: string;
};

type AiCreditsSnapshot = {
  billingMode: AiBillingMode;
  tokenBalance: number | null;
};

type CustomerFundingDeposit = {
  deposit_id: string;
  financial_environment: FinancialEnvironment;
  pack_id: string;
  currency: string;
  gross_amount_micros: number;
  credit_units: number;
  received_at: string;
};

type CustomerFundingBucket = {
  currency?: string;
  available_micros?: number;
  available_credit_units?: number;
  reserved_micros?: number;
  reserved_credit_units?: number;
  gross_amount_micros?: number;
  credit_units?: number;
  deposit_count?: number;
  available_revenue_micros?: number;
  available_entitlement_units?: number;
  provider_execution_eligible: boolean;
  reason?: string;
};

type CustomerFundingEnvironmentSummary = {
  purchased: CustomerFundingBucket & {
    pending_fee_deposit_count?: number;
    pending_fee_micros?: number;
  };
  allowances: CustomerFundingBucket;
  beta_grants: CustomerFundingBucket & {
    available_customer_value_micros?: number;
  };
};

type CustomerFundingSnapshot = {
  contract_version: "forge.customer-funding.v4";
  active_environment: FinancialEnvironment;
  environments: Record<FinancialEnvironment, CustomerFundingEnvironmentSummary>;
  active_spendable: CustomerFundingEnvironmentSummary;
  legacy_unverified: CustomerFundingBucket;
  active_reservations: {
    reservation_count: number;
    reserved_customer_charge_micros: number;
    reserved_credit_units: number;
  };
  deposits: CustomerFundingDeposit[];
};

type ForgeProfile = {
  user_id: string;
  display_name: string | null;
  tier: string | null;
  stripe_customer_id: string | null;
  subscription_status: string | null;
  current_period_end: string | null;
};

type AccountBalanceRow = {
  stripe_customer_id: string | null;
  plan_item_id: string | null;
  plan_interval: string | null;
  plan_status: string | null;
  plan_current_period_end: string | null;
  plan_entitled: boolean | null;
  storage_item_id: string | null;
  storage_status: string | null;
  storage_current_period_end: string | null;
  storage_bytes_entitled: number | string | null;
  ai_credit_balance: number | string | null;
};

type AccountBillingOverview = {
  storageCapacity: StorageCapacity;
  stripeCustomerId: string | null;
  planItemId: string | null;
  planInterval: string | null;
  planStatus: string | null;
  planCurrentPeriodEnd: string | null;
  planEntitled: boolean;
  storageItemId: StorageLevel | null;
  storageStatus: string | null;
  storageCurrentPeriodEnd: string | null;
  storageBytesEntitled: number | null;
  aiCreditBalance: number | null;
};

type TongsRpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message?: string } | null }>;
};

type TongsAccountBalanceTableClient = {
  from: (
    relation: "account_balances",
  ) => {
    select: (columns: string) => {
      eq: (
        column: "user_id",
        value: string,
      ) => {
        maybeSingle: () => Promise<{
          data: AccountBalanceRow | null;
          error: { message?: string; code?: string } | null;
        }>;
      };
    };
  };
};

type TongsBillingClient = TongsRpcClient & TongsAccountBalanceTableClient;

// Canonical Account & Billing reads must stay on the tongs schema.
const tongsBillingDb = tongsSupabase as unknown as TongsBillingClient;


function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeLowerString(value: unknown): string {
  return normalizeString(value).toLowerCase();
}

function readWindowConfig(key: string): string {
  const globalWindow = (typeof window !== "undefined" ? window : {}) as typeof window & Record<string, unknown>;
  return normalizeString(globalWindow[key]);
}

function isLocalRuntimeHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = normalizeLowerString(window.location.hostname);
  return host === "localhost"
    || host === "127.0.0.1"
    || host === "::1"
    || host.endsWith(".local");
}

function allowLiveStripeInLocalRuntime(metaEnv: Record<string, unknown>): boolean {
  return normalizeLowerString(metaEnv.VITE_STRIPE_ALLOW_LIVE_IN_LOCAL) === "true";
}

function getConfiguredStripeMode(): StripeCatalogMode {
  // Vite injects import.meta.env only when referenced directly.
  const metaEnv = import.meta.env ?? {};
  const configured = normalizeLowerString(
    readWindowConfig("__forgeStripeMode") || metaEnv.VITE_STRIPE_MODE,
  );
  const allowLiveInLocalRuntime = allowLiveStripeInLocalRuntime(metaEnv);

  if (isLocalRuntimeHost() && !allowLiveInLocalRuntime) {
    return "test";
  }

  if (configured === "test") return "test";
  if (configured === "live") return "live";
  return metaEnv.DEV ? "test" : "live";
}

function getCatalogPriceId(entry: { livePriceId: string; testPriceId: string }): string {
  return getConfiguredStripeMode() === "test" ? entry.testPriceId : entry.livePriceId;
}

function isConfiguredPriceId(priceId: string): boolean {
  const normalized = normalizeString(priceId);
  if (!normalized) return false;
  return !/(^price_.*_todo$|_todo$|not_configured|todo)/i.test(normalized);
}

function getConfiguredPlanPriceId(plan: PlanKey, interval: PlanInterval): string {
  const meta = (typeof import.meta !== "undefined" ? import.meta : {}) as ImportMeta & {
    env?: Record<string, unknown>;
  };
  const metaEnv = meta.env ?? {};

  if (plan === "creator") {
    // Legacy monthly IDs remain valid for existing subscriptions. New
    // checkouts must use the current offer for the selected Stripe mode.
    if (interval === "monthly") return getCatalogPriceId(STRIPE_CATALOG.plans.creator.monthly);
    return String(
      readWindowConfig("__forgeCreatorQuarterlyPriceId")
        || metaEnv.VITE_STRIPE_CREATOR_QUARTERLY_PRICE_ID
        || metaEnv.VITE_STRIPE_PRICE_ID
        || getCatalogPriceId(STRIPE_CATALOG.plans.creator.quarterly),
    ).trim();
  }

  if (plan === "pro") {
    return String(
      readWindowConfig(`__forgePro${interval === "monthly" ? "Monthly" : "Quarterly"}PriceId`)
        || (interval === "monthly"
          ? metaEnv.VITE_STRIPE_PRO_MONTHLY_PRICE_ID
          : metaEnv.VITE_STRIPE_PRO_QUARTERLY_PRICE_ID)
        || getCatalogPriceId(
          interval === "monthly"
            ? STRIPE_CATALOG.plans.pro.monthly
            : STRIPE_CATALOG.plans.pro.quarterly,
        ),
    ).trim();
  }

  return String(
    readWindowConfig(`__forgeStudio${interval === "monthly" ? "Monthly" : "Quarterly"}PriceId`)
      || (interval === "monthly"
        ? metaEnv.VITE_STRIPE_STUDIO_MONTHLY_PRICE_ID
        : metaEnv.VITE_STRIPE_STUDIO_QUARTERLY_PRICE_ID)
      || getCatalogPriceId(
        interval === "monthly"
          ? STRIPE_CATALOG.plans.studio.monthly
          : STRIPE_CATALOG.plans.studio.quarterly,
      ),
  ).trim();
}

function getConfiguredPlanChoices(): PlanChoice[] {
  return [
    {
      key: "creator",
      interval: "monthly",
      offerId: STRIPE_CATALOG.plans.creator.monthly.offerId,
      label: "Creator Monthly",
      description: "Paid individual plan for solo creators.",
      includedCreditsLabel: "1,000 included monthly credits",
      priceId: getConfiguredPlanPriceId("creator", "monthly"),
    },
    {
      key: "creator",
      interval: "quarterly",
      offerId: STRIPE_CATALOG.plans.creator.quarterly.offerId,
      label: "Creator Quarterly",
      description: "Paid individual plan for solo creators.",
      includedCreditsLabel: "1,000 included monthly credits",
      priceId: getConfiguredPlanPriceId("creator", "quarterly"),
    },
    {
      key: "pro",
      interval: "monthly",
      offerId: STRIPE_CATALOG.plans.pro.monthly.offerId,
      label: "Pro Monthly",
      description: "Advanced individual plan with higher monthly AI inclusion.",
      includedCreditsLabel: "4,000 included monthly credits",
      priceId: getConfiguredPlanPriceId("pro", "monthly"),
    },
    {
      key: "pro",
      interval: "quarterly",
      offerId: STRIPE_CATALOG.plans.pro.quarterly.offerId,
      label: "Pro Quarterly",
      description: "Advanced individual plan with higher monthly AI inclusion.",
      includedCreditsLabel: "4,000 included monthly credits",
      priceId: getConfiguredPlanPriceId("pro", "quarterly"),
    },
    {
      key: "studio",
      interval: "monthly",
      offerId: STRIPE_CATALOG.plans.studio.monthly.offerId,
      label: "Studio Monthly",
      description: "Team and organization tier.",
      includedCreditsLabel: "10,000 included monthly credits (shared)",
      priceId: getConfiguredPlanPriceId("studio", "monthly"),
    },
    {
      key: "studio",
      interval: "quarterly",
      offerId: STRIPE_CATALOG.plans.studio.quarterly.offerId,
      label: "Studio Quarterly",
      description: "Team and organization tier.",
      includedCreditsLabel: "10,000 included monthly credits (shared)",
      priceId: getConfiguredPlanPriceId("studio", "quarterly"),
    },
  ];
}

function getConfiguredAiPriceId(key: AiPackKey): string {
  const meta = (typeof import.meta !== "undefined" ? import.meta : {}) as ImportMeta & {
    env?: Record<string, unknown>;
  };
  const metaEnv = meta.env ?? {};
  const envKey = key === "base"
    ? metaEnv.VITE_STRIPE_AI_PRICE_ID_BASE
    : key === "mid"
    ? metaEnv.VITE_STRIPE_AI_PRICE_ID_MID
    : metaEnv.VITE_STRIPE_AI_PRICE_ID_HIGH;
  const catalogPrice = key === "base"
    ? STRIPE_CATALOG.packs.ai_credits.ai_small
    : key === "mid"
    ? STRIPE_CATALOG.packs.ai_credits.ai_medium
    : STRIPE_CATALOG.packs.ai_credits.ai_large;

  return String(
    readWindowConfig(`__forgeAiPriceId_${key}`)
      || envKey
      || getCatalogPriceId(catalogPrice),
  ).trim();
}

function getConfiguredStoragePriceId(level: StorageLevel): string {
  const meta = (typeof import.meta !== "undefined" ? import.meta : {}) as ImportMeta & {
    env?: Record<string, unknown>;
  };
  const metaEnv = meta.env ?? {};
  const forceTestCatalogPrice = isLocalRuntimeHost() && !allowLiveStripeInLocalRuntime(metaEnv);

  // In local development, do not allow live storage price overrides by default.
  if (forceTestCatalogPrice) {
    return STRIPE_CATALOG.storage[level].testPriceId;
  }

  const envKey = level === "50gb_v2"
    ? metaEnv.VITE_STRIPE_STORAGE_PRICE_ID_50GB
    : level === "150gb"
    ? metaEnv.VITE_STRIPE_STORAGE_PRICE_ID_150GB
    : level === "500gb"
    ? metaEnv.VITE_STRIPE_STORAGE_PRICE_ID_500GB
    : level === "50gb"
    ? metaEnv.VITE_STRIPE_STORAGE_PRICE_ID_250GB_LEGACY
    : level === "100gb"
    ? metaEnv.VITE_STRIPE_STORAGE_PRICE_ID_1TB_LEGACY
    : metaEnv.VITE_STRIPE_STORAGE_PRICE_ID_5TB_LEGACY;

  return String(
    readWindowConfig(`__forgeStoragePriceId_${level}`)
      || envKey
      || getCatalogPriceId(STRIPE_CATALOG.storage[level]),
  ).trim();
}

function getConfiguredAiPacks(): AiPack[] {
  return [
    {
      key: "base",
      offerId: STRIPE_CATALOG.packs.ai_credits.ai_small.offerId,
      label: "Forge Credits 2,000",
      amountLabel: "$10",
      creditsLabel: "2,000",
      priceId: getConfiguredAiPriceId("base"),
    },
    {
      key: "mid",
      offerId: STRIPE_CATALOG.packs.ai_credits.ai_medium.offerId,
      label: "Forge Credits 5,000",
      amountLabel: "$25",
      creditsLabel: "5,000",
      priceId: getConfiguredAiPriceId("mid"),
    },
    {
      key: "high",
      offerId: STRIPE_CATALOG.packs.ai_credits.ai_large.offerId,
      label: "Forge Credits 10,000",
      amountLabel: "$50",
      creditsLabel: "10,000",
      priceId: getConfiguredAiPriceId("high"),
    },
  ];
}

function getConfiguredStoragePacks(): StoragePack[] {
  return [
    {
      level: "50gb_v2",
      offerId: STRIPE_CATALOG.storage["50gb_v2"].offerId,
      sizeLabel: "+50 GiB",
      priceLabel: "$5/month",
      description: "Stackable monthly recurring add-on",
      priceId: getConfiguredStoragePriceId("50gb_v2"),
    },
    {
      level: "150gb",
      offerId: STRIPE_CATALOG.storage["150gb"].offerId,
      sizeLabel: "+150 GiB",
      priceLabel: "$10/month",
      description: "Most popular monthly recurring add-on",
      featured: true,
      priceId: getConfiguredStoragePriceId("150gb"),
    },
    {
      level: "500gb",
      offerId: STRIPE_CATALOG.storage["500gb"].offerId,
      sizeLabel: "+500 GiB",
      priceLabel: "$20/month",
      description: "Large monthly recurring add-on",
      priceId: getConfiguredStoragePriceId("500gb"),
    },
  ];
}

function getFounderAccessLabel(tier: string | null | undefined): string | null {
  const normalized = normalizeLowerString(tier);
  if (!normalized) return null;
  if (normalized === "founder") return "Founder";
  if (
    normalized === "founders_club"
    || normalized === "founders club"
    || normalized === "founder's club"
  ) {
    return "Founder's Club";
  }
  return null;
}

function getCheckoutStatus(search: string): "success" | "canceled" | null {
  const params = new URLSearchParams(search);
  const raw = params.get("checkout");
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (value === "success") return "success";
  if (value === "canceled") return "canceled";
  return null;
}

function getCheckoutStatusMessage(search: string): string | null {
  const checkoutStatus = getCheckoutStatus(search);
  if (checkoutStatus === "success") return "Thanks. Your billing update is processing.";
  if (checkoutStatus === "canceled") return "Checkout canceled.";
  const params = new URLSearchParams(search);
  if (params.has("session_id")) return "Checkout received. Processing...";
  return null;
}

function parseIntegerValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.trunc(parsed);
    }
  }
  return null;
}

function formatTokenBalance(value: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "--";
  return Math.max(0, Math.floor(value)).toLocaleString();
}

function formatCurrencyMicros(value: number | null | undefined, currency = "USD"): string {
  const amount = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(amount / 1_000_000);
}

function formatStatusLabel(value: string | null | undefined): string {
  const normalized = normalizeLowerString(value);
  if (!normalized) return "--";
  return normalized
    .replace(/[_-]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ");
}

function formatPlanLabel(value: string | null | undefined): string {
  const normalized = normalizeLowerString(value);
  if (!normalized || normalized === "free") return "Free";
  if (normalized === "creator") return "Creator";
  if (normalized === "pro") return "Pro";
  if (normalized === "studio") return "Studio";
  if (normalized === "seat") return "Seat Add-on";
  if (normalized === "admin") return "Admin";
  const founderLabel = getFounderAccessLabel(normalized);
  if (founderLabel) return founderLabel;
  return formatStatusLabel(normalized);
}

function isStorageLevel(value: string): value is StorageLevel {
  return value in STRIPE_CATALOG.storage;
}

function formatStorageLabel(value: string | null | undefined): string {
  const normalized = normalizeLowerString(value);
  if (!normalized) return "No storage add-on";
  if (normalized === "50gb") return "Legacy 250 GiB";
  if (normalized === "100gb") return "Legacy 1 TiB";
  if (normalized === "1tb") return "Legacy 5 TiB";
  if (normalized === "50gb_v2") return "50 GiB";
  if (normalized === "150gb") return "150 GiB";
  if (normalized === "500gb") return "500 GiB";
  return formatStatusLabel(normalized);
}

function formatIntervalLabel(value: string | null | undefined): string {
  const normalized = normalizeLowerString(value);
  if (!normalized) return "--";
  if (normalized === "monthly") return "Monthly";
  if (normalized === "quarterly") return "Quarterly";
  if (normalized === "one_time") return "One-time";
  return formatStatusLabel(normalized);
}

function formatDateLabel(value: string | null | undefined): string {
  const normalized = normalizeString(value);
  if (!normalized) return "--";
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return normalized;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const formatByteCount = formatStorageBytes;

function formatAiBillingModeLabel(mode: AiBillingMode | null | undefined): string {
  if (mode === "forge") return "Forge-managed";
  if (mode === "byo") return "BYO";
  return "Unknown";
}

function buildAvatarUrl(user: User | null): string {
  if (!user) return "";
  return normalizeString(
    user.user_metadata?.avatar_url
      || user.user_metadata?.picture
      || user.user_metadata?.avatar,
  );
}

function buildInitials(displayName: string, email: string | null | undefined): string {
  const source = normalizeString(displayName) || normalizeString(email) || "F";
  const words = source
    .split(/[\s@._-]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const initials = words.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
  return initials || "F";
}

async function ensureUserProfile(user: User): Promise<ForgeProfile> {
  const profilesClient = supabase;

  const { data: profile, error: profileError } = await profilesClient
    .from("profiles")
    .select("user_id, display_name, tier, stripe_customer_id, subscription_status, current_period_end")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profile) {
    return profile as ForgeProfile;
  }

  if (profileError && (profileError as { code?: string }).code !== "PGRST116") {
    throw profileError;
  }

  const defaultDisplay = normalizeString(user.user_metadata?.full_name)
    || normalizeString(user.email)
    || "New user";

  const { data: inserted, error: insertError } = await profilesClient
    .from("profiles")
    .insert({
      user_id: user.id,
      display_name: defaultDisplay,
    })
    .select("user_id, display_name, tier, stripe_customer_id, subscription_status, current_period_end")
    .single();

  if (insertError) {
    if ((insertError as { code?: string }).code === "23505") {
      const { data: existing, error: refetchError } = await profilesClient
        .from("profiles")
        .select("user_id, display_name, tier, stripe_customer_id, subscription_status, current_period_end")
        .eq("user_id", user.id)
        .single();
      if (refetchError) throw refetchError;
      return existing as ForgeProfile;
    }
    throw insertError;
  }

  return inserted as ForgeProfile;
}

async function updateProfileDisplayName(
  user: User,
  displayName: string,
): Promise<ForgeProfile> {
  const profilesClient = supabase;
  const normalizedDisplayName = normalizeString(displayName);

  const { data, error } = await profilesClient
    .from("profiles")
    .update({
      display_name: normalizedDisplayName || null,
    })
    .eq("user_id", user.id)
    .select("user_id, display_name, tier, stripe_customer_id, subscription_status, current_period_end")
    .single();

  if (error) throw error;
  return data as ForgeProfile;
}

function getPasswordUpdateErrorMessage(message: string): string {
  const normalized = normalizeLowerString(message);
  if (
    normalized.includes("auth session missing")
    || normalized.includes("invalid jwt")
    || normalized.includes("jwt expired")
    || normalized.includes("refresh token not found")
  ) {
    return "Your session expired. Sign in again, then retry password update.";
  }

  if (
    normalized.includes("reauthentication required")
    || normalized.includes("requires reauthentication")
    || normalized.includes("recent login required")
  ) {
    return "Password update requires email verification. Send a verification code below, then enter it to continue.";
  }

  return message || "Unable to update password.";
}

async function fetchCanonicalAccountOverview(userId: string): Promise<AccountBillingOverview | null> {
  const { data, error } = await tongsBillingDb
    .from("account_balances")
    .select([
      "stripe_customer_id",
      "plan_item_id",
      "plan_interval",
      "plan_status",
      "plan_current_period_end",
      "plan_entitled",
      "storage_item_id",
      "storage_status",
      "storage_current_period_end",
      "storage_bytes_entitled",
      "ai_credit_balance",
    ].join(", "))
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || "Failed to load account billing overview.");
  }

  const capacityResult = await tongsBillingDb.rpc("read_my_storage_capacity");
  if (capacityResult.error) throw new Error(capacityResult.error.message || "Storage capacity is unavailable.");
  const storageCapacity = parseStorageCapacity(capacityResult.data);
  const rawStorageItemId = normalizeLowerString(data?.storage_item_id);

  return {
    storageCapacity,
    stripeCustomerId: normalizeString(data?.stripe_customer_id) || null,
    planItemId: normalizeLowerString(data?.plan_item_id) || null,
    planInterval: normalizeLowerString(data?.plan_interval) || null,
    planStatus: normalizeLowerString(data?.plan_status) || null,
    planCurrentPeriodEnd: normalizeString(data?.plan_current_period_end) || null,
    planEntitled: Boolean(data?.plan_entitled),
    storageItemId: isStorageLevel(rawStorageItemId) ? rawStorageItemId : null,
    storageStatus: normalizeLowerString(data?.storage_status) || null,
    storageCurrentPeriodEnd: normalizeString(data?.storage_current_period_end) || null,
    storageBytesEntitled: parseIntegerValue(data?.storage_bytes_entitled),
    aiCreditBalance: parseIntegerValue(data?.ai_credit_balance),
  };
}

async function fetchAiCreditsSnapshot(): Promise<AiCreditsSnapshot> {
  const { data, error } = await tongsBillingDb.rpc("get_my_ai_credits");
  if (error) {
    throw new Error(error.message || "Failed to load AI credits state.");
  }

  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  const rawMode = normalizeLowerString(row?.billing_mode);
  const billingMode: AiBillingMode = rawMode === "forge" || rawMode === "byo"
    ? rawMode
    : "unknown";

  return {
    billingMode,
    tokenBalance: parseIntegerValue(row?.token_balance),
  };
}

async function fetchCustomerFundingSnapshot(): Promise<CustomerFundingSnapshot> {
  const { data, error } = await tongsBillingDb.rpc("read_my_customer_funding");
  if (error) throw new Error(error.message || "Failed to load eligible customer funding.");
  return data as CustomerFundingSnapshot;
}

async function fetchCreditPackPurchaseAvailability(): Promise<CreditPackPurchaseAvailability> {
  const { data, error } = await tongsBillingDb.rpc("read_credit_pack_purchase_availability");
  if (error) throw new Error(error.message || "Failed to load Forge Credit purchase availability.");
  return data as CreditPackPurchaseAvailability;
}

function buildReturnUrl(): string {
  const currentUrl = new URL(window.location.href);
  const params = new URLSearchParams(currentUrl.search);
  params.delete("checkout");
  params.delete("session_id");
  currentUrl.search = params.toString() ? `?${params.toString()}` : "";
  currentUrl.hash = "";
  return currentUrl.toString();
}

function buildCheckoutUrls(): { successUrl: string; cancelUrl: string } {
  const baseUrl = buildReturnUrl();
  const successUrl = new URL(baseUrl);
  successUrl.searchParams.set("checkout", "success");

  const cancelUrl = new URL(baseUrl);
  cancelUrl.searchParams.set("checkout", "canceled");

  return {
    successUrl: successUrl.toString(),
    cancelUrl: cancelUrl.toString(),
  };
}

async function startCheckout(
  priceId: string,
  functionName: CheckoutFunctionName,
  hammerLiveFunding?: HammerLiveFundingContext,
): Promise<void> {
  const { successUrl, cancelUrl } = buildCheckoutUrls();
  const { data, error } = await supabase.functions.invoke(functionName, {
    body: {
      price_id: priceId,
      successUrl,
      cancelUrl,
      ...(hammerLiveFunding ? {
        hammer_live_funding: {
          claim_id: crypto.randomUUID(),
          ...hammerLiveFunding,
        },
      } : {}),
    },
  });

  if (error) throw error;

  const payload = (data || {}) as CheckoutSessionResponse;
  const url = normalizeString(payload.url);
  if (!url) {
    throw new Error("Checkout session missing url.");
  }

  window.location.assign(url);
}

async function startBillingPortal(): Promise<void> {
  const { data, error } = await supabase.functions.invoke("create-billing-portal-session", {
    body: {
      returnUrl: buildReturnUrl(),
    },
  });

  if (error) throw error;

  const payload = (data || {}) as PortalSessionResponse;
  const url = normalizeString(payload.url);
  if (!url) {
    throw new Error("Billing portal session missing url.");
  }

  window.location.assign(url);
}

async function readYoutubeChannels(ownerId: string) {
  const [connections, destinations] = await Promise.all([
    tongsSupabase.rpc("get_my_publishing_connection_authorities"),
    tongsSupabase.from("publishing_executable_destinations")
      .select("id,connection_id,display_label,external_destination_id,state,current_capability_revision_id")
      .eq("owner_user_id", ownerId).eq("provider", "google").eq("destination_kind", "channel")
      .order("observed_at", { ascending: false }),
  ]);
  if (connections.error || destinations.error) throw new Error("Connection status unavailable");
  return youtubeChannels(connections.data, destinations.data);
}

function YoutubeChannels({ ownerId }: { ownerId: string }) {
  const shell = useOutletContext<AppShellContext>();
  const workspace = shell.workspaces.find(row => row.id === shell.workspaceId);
  const [grants, setGrants] = useState<string[] | null>(null);
  async function revokeGrant(channel: YoutubeChannel, destination: string) {
    if (!workspace || busy || !grants?.includes(destination) || !channel.destinationIds?.includes(destination)) return;
    const state = "revoked";
    if (!window.confirm(`Revoke publishing for ${workspace.name} (${workspace.id}) on ${channel.name} (${channel.id}) via destination ${destination}? Other grants remain unchanged.`)) return;
    setRemoving(destination);
    setNotice("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user.id !== ownerId) throw new Error();
      const head = await tongsSupabase.from("publishing_workspace_destination_grant_heads")
        .select("current_revision").eq("workspace_id", workspace.id).eq("executable_destination_id", destination).maybeSingle();
      if (head.error) throw new Error();
      const response = await fetch("/.netlify/functions/publishing-destination-grant", {
        method: "POST", redirect: "error", cache: "no-store",
        headers: { authorization: "Bearer " + session.access_token, "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: workspace.id, destination_id: destination, expected_revision: head.data?.current_revision ?? 0, state }),
      });
      if (!response.ok || (await response.json()).authority?.state !== state) throw new Error();
      setNotice("Workspace permission revoked for this destination.");
    } catch {
      setNotice("Permission change unconfirmed. Check your workspace admin role and refresh before retrying.");
    } finally {
      setGrants(null);
      setChannels(rows => Array.isArray(rows) ? [...rows] : rows);
      setRemoving(null);
    }
  }
  const [channels, setChannels] = useState<YoutubeChannel[] | "error" | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [youtubeState, setYoutubeState] = useState<"idle" | "opening" | "failed">("idle");
  const busy = !!removing || youtubeState === "opening";
  useEffect(() => {
    let disposed = false;
    void readYoutubeChannels(ownerId).then(
      rows => { if (!disposed) setChannels(rows); },
      () => { if (!disposed) setChannels("error"); },
    );
    return () => { disposed = true; };
  }, [ownerId]);
  async function remove(channel: YoutubeChannel) {
    if (busy || !Array.isArray(channels) || !window.confirm(removalPrompt(channel, channels))) return;
    setRemoving(channel.id);
    setNotice("");
    setYoutubeState("idle");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session || session.user.id !== ownerId) throw new Error("Session changed");
      const result = await disconnectChannel(channel, session.access_token);
      const warning = (result.googleConfirmed ? "" : " Google did not confirm every revocation. Check your Google Account permissions.") +
        " Stored data deletion is separate and unverified.";
      setNotice("Could not verify the updated connection list." + warning);
      setGrants(null);
      const updated = await readYoutubeChannels(ownerId);
      setChannels(updated);
      if (!result.complete || updated.some(row => row.id === channel.id)) {
        setNotice("Could not confirm removal of every connection. Review the updated list before retrying." + warning);
      } else {
        setNotice(`${channel.name} removed from Forge.` + warning);
      }
    } catch {
      setChannels("error");
    } finally {
      setRemoving(null);
    }
  }
  async function connectYoutube() {
    setYoutubeState("opening");
    try {
      const {data: {session}} = await supabase.auth.getSession();
      if (!session || session.user.id !== ownerId) throw new Error("Session changed");
      window.location.assign(await startYoutubeConsent(window.location.origin, session.access_token));
    } catch {
      setYoutubeState("failed");
    }
  }
  useEffect(() => {
    let active = true;
    if (workspace && Array.isArray(channels)) {
      void tongsSupabase.rpc("get_workspace_publishing_destination_authorities", {p_workspace_id: workspace.id}).then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return;
        setGrants(channels.flatMap(channel => (channel.destinationIds ?? []).filter(id => data.some(entry => {
          const grant = entry as Record<string, unknown>;
          return grant.workspace_id === workspace.id && grant.provider === "google" && grant.destination_kind === "channel"
            && grant.executable_destination_id === id && grant.external_destination_id === channel.id && channel.connectionIds.includes(String(grant.provider_connection_id));
        }))));
      });
    }
    return () => { active = false; };
  }, [workspace, channels]);
  return <>
    {channels === null && <p role="status">Checking YouTube connections…</p>}
    {channels === "error" && <p role="alert">Could not verify YouTube connections. Refresh to try again.</p>}
    {Array.isArray(channels) && (channels.length ? <ul className="youtube-channels">{channels.map(channel => (
      <li key={channel.id}>
        <div>
          <strong>{channel.name}</strong> · {channel.connected ? "Connected" : "Needs attention"}
          {channel.connectionIds.length > 1 && ` (${channel.connectionIds.length} saved connections)`}
          <br /><small>Channel ID {channel.id}</small>
          {workspace && <p>{workspace.name} · {grants === null ? "Workspace permission unverified" :
            channel.destinationIds?.some(id => grants.includes(id)) ? "Workspace grant found. Confirm this release in Quench." : "No active workspace grant found"}</p>}
          {workspace && grants && channel.destinationIds?.filter(id => grants.includes(id)).map(id => (
            <button key={id} type="button" className="subscriptions-button subscriptions-button--ghost" disabled={busy}
              onClick={() => void revokeGrant(channel, id)}>
              Revoke publishing · {workspace.name} · {id.slice(-8)}
            </button>
          ))}
        </div>
        <button className="subscriptions-button subscriptions-button--ghost" type="button"
          aria-label={`Remove ${channel.name} from Forge`} disabled={busy} onClick={() => void remove(channel)}>
          {removing === channel.id ? "Removing…" : "Remove from Forge"}
        </button>
      </li>
    ))}</ul> : <p>No YouTube channels connected.</p>)}
    {notice && <p role="status">{notice}</p>}
    <p><a href="https://security.google.com/settings/security/permissions">Check Google Account permissions</a> · <a href="mailto:support@podcastersforge.com?subject=YouTube%20data%20deletion">Request YouTube data deletion</a>. Include your channel ID, never a token.</p>
    <p>Connecting a channel does not grant workspace access or publish content.</p>
    <p>By connecting, you agree to the <a href="/privacy">Privacy Policy</a>, <a href="/terms">Terms of Service</a> and <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.</p>
    <button type="button" disabled={busy} onClick={() => void connectYoutube()}>
      {youtubeState === "opening" ? "Opening Google…" : "Connect a YouTube channel"}
    </button>
    {youtubeState === "failed" && <p role="alert">Could not start Google consent. Check your Forge session and try again.</p>}
  </>;
}

export default function SubscriptionsRoute() {
  const shell = useOutletContext<AppShellContext>();
  const location = useLocation();
  const user = shell.session?.user ?? null;
  const checkoutMessage = useMemo(
    () => getCheckoutStatusMessage(location.search),
    [location.search],
  );
  const checkoutStatus = useMemo(
    () => getCheckoutStatus(location.search),
    [location.search],
  );
  const loginHref = useMemo(() => {
    const next = encodeURIComponent(`${location.pathname}${location.search}${location.hash}`);
    return `/login?next=${next}`;
  }, [location.hash, location.pathname, location.search]);
  const aiPacks = useMemo(() => getConfiguredAiPacks(), []);
  const storagePacks = useMemo(() => getConfiguredStoragePacks(), []);
  const planChoices = useMemo(() => getConfiguredPlanChoices(), []);

  const [profile, setProfile] = useState<ForgeProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileDraftName, setProfileDraftName] = useState("");
  const [profileSavePending, setProfileSavePending] = useState(false);
  const [profileSaveNotice, setProfileSaveNotice] = useState<string | null>(null);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState("");
  const [passwordConfirmDraft, setPasswordConfirmDraft] = useState("");
  const [passwordUpdatePending, setPasswordUpdatePending] = useState(false);
  const [passwordUpdateNotice, setPasswordUpdateNotice] = useState<string | null>(null);
  const [passwordUpdateError, setPasswordUpdateError] = useState<string | null>(null);
  const [passwordReauthCode, setPasswordReauthCode] = useState("");
  const [passwordReauthPending, setPasswordReauthPending] = useState(false);
  const [passwordReauthRequested, setPasswordReauthRequested] = useState(false);
  const overviewRequest = useRef(0);
  const [loadedOverview, setAccountOverview] = useState<{userId: string; value: AccountBillingOverview | null} | null>(null);
  const accountOverview = loadedOverview && loadedOverview.userId === user?.id ? loadedOverview.value : null;
  const [accountOverviewLoading, setAccountOverviewLoading] = useState(false);
  const [channelRevision, setChannelRevision] = useState(0);
  const [accountOverviewError, setAccountOverviewError] = useState<string | null>(null);
  const [aiSnapshot, setAiSnapshot] = useState<AiCreditsSnapshot | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [customerFunding, setCustomerFunding] = useState<CustomerFundingSnapshot | null>(null);
  const [recognition, setRecognition] = useState<string>("");
  const [recognitionUsage, setRecognitionUsage] = useState<Array<{actor:string;project:string;used_ms:number}>>([]);
  useEffect(() => {
    let current = true;
    setRecognition("");
    setRecognitionUsage([]);
    if (!user || !shell.workspaceId) return;
    const refresh = async () => {
      const {data, error} = await tongsBillingDb.rpc("read_my_anvil_usage", {p_workspace: shell.workspaceId});
      if (!current) return;
      if (error || !data) {
        setRecognition("Unavailable for this workspace");
        setRecognitionUsage([]);
        return;
      }
      const usage = data as {owner?:boolean; included_ms:number; used_ms:number; remaining_ms:number;
        reset_at:string; notice?:number; usage?:typeof recognitionUsage};
      setRecognitionUsage(usage.usage ?? []);
      const minutes = (ms: number) => (ms / 60000).toLocaleString(undefined, {maximumFractionDigits: 2});
      setRecognition(usage.owner ? "Platform owner access" :
        `${minutes(usage.included_ms)} min included · ${minutes(usage.used_ms)} used · ${minutes(usage.remaining_ms)} remaining · resets ${new Date(usage.reset_at).toLocaleDateString()}` +
        (usage.notice ? ` · Studio has used at least ${usage.notice}%` : ""));
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { current = false; window.removeEventListener("focus", refresh); };
  }, [user?.id, shell.workspaceId]);
  const [customerFundingLoading, setCustomerFundingLoading] = useState(false);
  const [customerFundingError, setCustomerFundingError] = useState<string | null>(null);
  const [creditPurchaseAvailability, setCreditPurchaseAvailability] = useState<CreditPackPurchaseAvailability | null>(null);
  const [planMessage, setPlanMessage] = useState<string | null>(null);
  const [storageMessage, setStorageMessage] = useState<string | null>(null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [billingMessage, setBillingMessage] = useState<string | null>(null);
  const [planPending, setPlanPending] = useState(false);
  const [portalPending, setPortalPending] = useState(false);
  const [pendingPackKey, setPendingPackKey] = useState<AiPackKey | null>(null);
  const [pendingStorageLevel, setPendingStorageLevel] = useState<StorageLevel | null>(null);

  const refreshAccountOverview = useCallback(async () => {
    const request = ++overviewRequest.current;
    if (!user) {
      setAccountOverview(null);
      setAccountOverviewError(null);
      setAccountOverviewLoading(false);
      return;
    }

    setAccountOverviewLoading(true);
    try {
      const nextOverview = await fetchCanonicalAccountOverview(user.id);
      if (request !== overviewRequest.current) return;
      setAccountOverview({userId:user.id, value:nextOverview});
      setAccountOverviewError(null);
    } catch (error) {
      if (request !== overviewRequest.current) return;
      const message = error instanceof Error ? error.message : "Failed to load billing overview.";
      setAccountOverview(null);
      setAccountOverviewError(message);
    } finally {
      if (request === overviewRequest.current) setAccountOverviewLoading(false);
    }
  }, [user]);

  const refreshAiCredits = useCallback(async () => {
    if (!user) {
      setAiSnapshot(null);
      setAiError(null);
      setAiLoading(false);
      return;
    }

    setAiLoading(true);
    try {
      const nextSnapshot = await fetchAiCreditsSnapshot();
      setAiSnapshot(nextSnapshot);
      setAiError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load AI credits.";
      setAiSnapshot(null);
      setAiError(message);
    } finally {
      setAiLoading(false);
    }
  }, [user]);

  const refreshCustomerFunding = useCallback(async () => {
    if (!user) {
      setCustomerFunding(null);
      setCustomerFundingError(null);
      setCustomerFundingLoading(false);
      setCreditPurchaseAvailability(null);
      return;
    }
    setCustomerFundingLoading(true);
    try {
      const [funding, availability] = await Promise.all([
        fetchCustomerFundingSnapshot(),
        fetchCreditPackPurchaseAvailability(),
      ]);
      setCustomerFunding(funding);
      setCreditPurchaseAvailability(availability);
      setCustomerFundingError(null);
    } catch (error) {
      setCustomerFunding(null);
      setCustomerFundingError(error instanceof Error ? error.message : "Failed to load eligible customer funding.");
    } finally {
      setCustomerFundingLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;

    if (!user) {
      setProfile(null);
      setProfileError(null);
      setProfileLoading(false);
      setProfileEditOpen(false);
      setProfileDraftName("");
      setProfileSavePending(false);
      setProfileSaveNotice(null);
      setProfileSaveError(null);
      setPasswordFormOpen(false);
      setPasswordDraft("");
      setPasswordConfirmDraft("");
      setPasswordUpdatePending(false);
      setPasswordUpdateNotice(null);
      setPasswordUpdateError(null);
      setAccountOverview(null);
      setAccountOverviewError(null);
      setAccountOverviewLoading(false);
      setAiSnapshot(null);
      setAiError(null);
      setAiLoading(false);
      setCustomerFunding(null);
      setCreditPurchaseAvailability(null);
      setCustomerFundingError(null);
      setCustomerFundingLoading(false);
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      setProfileLoading(true);
      setProfileError(null);
      try {
        const nextProfile = await ensureUserProfile(user);
        if (cancelled) return;
        setProfile(nextProfile);
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "Failed to load profile.";
        setProfile(null);
        setProfileError(message);
      } finally {
        if (!cancelled) {
          setProfileLoading(false);
        }
      }
    })();

    void refreshAccountOverview();
    void refreshAiCredits();
    void refreshCustomerFunding();

    return () => {
      cancelled = true;
    };
  }, [refreshAccountOverview, refreshAiCredits, refreshCustomerFunding, user]);

  useEffect(() => {
    if (checkoutStatus !== "success") return;
    // Stripe redirects can beat webhook delivery. Poll the canonical read models
    // for a bounded period; no checkout URL or browser-supplied value grants funds.
    const timers = [2500, 5000, 10000, 20000].map((delay) => window.setTimeout(() => {
      void refreshAccountOverview();
      void refreshAiCredits();
      void refreshCustomerFunding();
    }, delay));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [checkoutStatus, refreshAccountOverview, refreshAiCredits, refreshCustomerFunding]);

  useEffect(() => {
    if (profileEditOpen) return;
    const nextDraft = normalizeString(profile?.display_name)
      || normalizeString(user?.user_metadata?.full_name)
      || "";
    setProfileDraftName(nextDraft);
  }, [profile?.display_name, profileEditOpen, user?.user_metadata?.full_name]);

  const displayName = normalizeString(profile?.display_name)
    || normalizeString(user?.user_metadata?.full_name)
    || normalizeString(user?.email)
    || "No display name";
  useUnsavedChanges((profileEditOpen && profileDraftName.trim() !== displayName)
    || (passwordFormOpen && Boolean(passwordDraft || passwordConfirmDraft || passwordReauthCode))
    || profileSavePending || passwordUpdatePending);
  const section = new URLSearchParams(location.search).get("section");
  useEffect(() => {
    if (!user || !section || !["profile", "security", "plan", "usage", "storage", "credits", "connections"].includes(section)) return;
    const target = document.getElementById("account-" + section);
    if (target) { target.tabIndex = -1; target.focus(); target.scrollIntoView({ block: "center" }); }
  }, [section, user, accountOverviewLoading]);
  const founderAccessLabel = getFounderAccessLabel(profile?.tier);
  const founderAccessOnly = Boolean(founderAccessLabel && !accountOverview?.planItemId);
  const currentPlanLabel = accountOverview?.planItemId
    ? formatPlanLabel(accountOverview.planItemId)
    : founderAccessLabel
    ? founderAccessLabel
    : formatPlanLabel(profile?.tier);
  const planStatusLabel = accountOverview?.planStatus
    ? formatStatusLabel(accountOverview.planStatus)
    : profile?.subscription_status
    ? formatStatusLabel(profile.subscription_status)
    : founderAccessLabel
    ? "Admin-assigned"
    : currentPlanLabel === "Free"
    ? "No active subscription"
    : "--";
  const planBillingModeLabel = founderAccessLabel
    ? "Admin-assigned"
    : accountOverview?.planInterval
    ? formatIntervalLabel(accountOverview.planInterval)
    : currentPlanLabel === "Free"
    ? "No recurring billing"
    : "--";
  const planPeriodEnd = accountOverview?.planCurrentPeriodEnd || profile?.current_period_end || null;
  const activeStoragePack = storagePacks.find((pack) => pack.level === accountOverview?.storageItemId) ?? null;
  const storageTierLabel = activeStoragePack?.sizeLabel || formatStorageLabel(accountOverview?.storageItemId);
  const storageStatusLabel = accountOverview?.storageStatus
    ? formatStatusLabel(accountOverview.storageStatus)
    : accountOverview?.storageItemId
    ? "Pending"
    : "No storage add-on";
  const storageBaseBytes = accountOverview?.storageCapacity.baseBytes ?? null;
  const storageAddonBytesEntitled = accountOverview?.storageCapacity.addonBytes ?? null;
  const storageTotalBytesEntitled = accountOverview?.storageCapacity.totalBytes ?? null;
  const storageBytesUsed = accountOverview?.storageCapacity.usedBytes ?? null;
  const storageBytesRemaining = accountOverview?.storageCapacity.remainingBytes ?? null;
  const selectedPlanChoice = planChoices.find((choice) =>
    choice.key === (accountOverview?.planItemId ?? "")
    && choice.interval === (accountOverview?.planInterval === "quarterly" ? "quarterly" : "monthly")
  );
  const avatarUrl = buildAvatarUrl(user);
  const avatarInitials = buildInitials(displayName, user?.email);
  const aiAccessEligible = Boolean(accountOverview?.planEntitled || founderAccessLabel);
  const aiLockedReason = !user
    ? "Sign in to manage Forge AI credits."
    : accountOverviewLoading
    ? "Loading membership entitlement..."
    : !aiAccessEligible
    ? accountOverview?.storageCapacity.platformOwner ? "Customer credit purchases require an eligible plan. Owner access is separate." : "Active Creator, Pro, Studio, or Founder membership is required for AI access (including BYO lane)."
    : aiLoading
    ? "Loading AI billing mode..."
    : aiError
    ? "Unable to load AI billing mode. Refresh and try again."
    : "";
  const aiLocked = !user || accountOverviewLoading || !aiAccessEligible || aiLoading || !!aiError;
  const canonicalFallbackNotice = !accountOverviewLoading && !accountOverview && !accountOverviewError
    ? "Some billing details are still syncing. A few fields may be limited until that finishes."
    : null;
  const hasAnyCheckoutNotice = Boolean(checkoutMessage);
  const fundingRequired = useMemo(() => new URLSearchParams(location.search).get("funding") === "required", [location.search]);
  const fundingReturnTo = useMemo(() => {
    const value = new URLSearchParams(location.search).get("return_to")?.trim() ?? "";
    return value.startsWith("/") && !value.startsWith("//") ? value : null;
  }, [location.search]);
  const hammerLiveFunding = useMemo(
    () => readHammerLiveFundingContext(location.search),
    [location.search],
  );

  async function handlePlanCheckout(plan: PlanChoice): Promise<void> {
    if (!user || !isConfiguredPriceId(plan.priceId) || planPending || founderAccessOnly) return;
    setPlanPending(true);
    setPlanMessage(null);
    try {
      await startCheckout(plan.priceId, "create-checkout-session");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Checkout failed.";
      setPlanMessage(`Checkout error: ${message}`);
      setPlanPending(false);
    }
  }

  async function handleStorageCheckout(pack: StoragePack): Promise<void> {
    if (!user || !isConfiguredPriceId(pack.priceId) || pendingStorageLevel) return;
    setPendingStorageLevel(pack.level);
    setStorageMessage(null);
    try {
      await startCheckout(pack.priceId, "create-checkout-session");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Checkout failed.";
      setStorageMessage(`Checkout error: ${message}`);
      setPendingStorageLevel(null);
    }
  }

  async function handleAiCheckout(pack: AiPack): Promise<void> {
    const scopedHammerCheckout = hammerLiveFunding && pack.key === "base";
    if (!user || aiLocked || (!scopedHammerCheckout && creditPurchaseAvailability?.purchase_enabled !== true)
      || !isConfiguredPriceId(pack.priceId) || pendingPackKey) return;
    setPendingPackKey(pack.key);
    setAiMessage(null);
    try {
      await startCheckout(
        scopedHammerCheckout
          ? STRIPE_CATALOG.packs.ai_credits.ai_small.livePriceId
          : pack.priceId,
        "create-one-time-checkout-session",
        scopedHammerCheckout ? hammerLiveFunding : undefined,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Checkout failed.";
      setAiMessage(`Checkout error: ${message}`);
      setPendingPackKey(null);
    }
  }

  async function handleManageBilling(): Promise<void> {
    if (!user || portalPending) return;
    setPortalPending(true);
    setBillingMessage(null);
    try {
      await startBillingPortal();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to open billing management.";
      setBillingMessage(`Billing portal error: ${message}`);
      setPortalPending(false);
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user || profileSavePending) return;

    const nextDisplayName = normalizeString(profileDraftName);
    if (!nextDisplayName) {
      setProfileSaveError("Display name is required.");
      setProfileSaveNotice(null);
      return;
    }

    if (nextDisplayName === normalizeString(profile?.display_name)) {
      setProfileSaveNotice("No profile changes to save.");
      setProfileSaveError(null);
      return;
    }

    setProfileSavePending(true);
    setProfileSaveNotice(null);
    setProfileSaveError(null);

    try {
      const updated = await updateProfileDisplayName(user, nextDisplayName);
      setProfile(updated);

      const { error: authUpdateError } = await supabase.auth.updateUser({
        data: {
          full_name: nextDisplayName,
          display_name: nextDisplayName,
        },
      });

      if (authUpdateError) {
        setProfileSaveNotice(
          "Profile saved. Session metadata will refresh after next sign-in.",
        );
      } else {
        setProfileSaveNotice("Profile updated.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save profile.";
      setProfileSaveError(message);
    } finally {
      setProfileSavePending(false);
    }
  }

  async function handleUpdatePassword(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user || passwordUpdatePending) return;

    const nextPassword = passwordDraft.trim();
    const confirmPassword = passwordConfirmDraft.trim();

    if (!nextPassword) {
      setPasswordUpdateError("Enter a new password.");
      setPasswordUpdateNotice(null);
      return;
    }

    if (nextPassword.length < 8) {
      setPasswordUpdateError("Use at least 8 characters.");
      setPasswordUpdateNotice(null);
      return;
    }

    if (nextPassword !== confirmPassword) {
      setPasswordUpdateError("Passwords do not match.");
      setPasswordUpdateNotice(null);
      return;
    }

    setPasswordUpdatePending(true);
    setPasswordUpdateNotice(null);
    setPasswordUpdateError(null);

    try {
      const { data: sessionResult } = await supabase.auth.getSession();
      if (!sessionResult.session) {
        setPasswordUpdateError("Your session expired. Sign in again, then retry.");
        return;
      }

      const nonce = passwordReauthCode.trim();
      const { error } = await supabase.auth.updateUser({
        password: nextPassword,
        ...(nonce ? { nonce } : {}),
      });
      if (error) {
        setPasswordUpdateError(getPasswordUpdateErrorMessage(error.message));
        return;
      }

      setPasswordDraft("");
      setPasswordConfirmDraft("");
      setPasswordReauthCode("");
      setPasswordReauthRequested(false);
      setPasswordUpdateNotice("Password updated. A security notification will be sent to your account email.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update password.";
      setPasswordUpdateError(getPasswordUpdateErrorMessage(message));
    } finally {
      setPasswordUpdatePending(false);
    }
  }

  async function handleSendPasswordReauthentication(): Promise<void> {
    if (!user || passwordReauthPending) return;
    setPasswordReauthPending(true);
    setPasswordUpdateNotice(null);
    setPasswordUpdateError(null);
    try {
      const { error } = await supabase.auth.reauthenticate();
      if (error) {
        setPasswordUpdateError(getPasswordUpdateErrorMessage(error.message));
        return;
      }
      setPasswordReauthRequested(true);
      setPasswordUpdateNotice("Verification email sent. Enter the code from that email below.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to send verification email.";
      setPasswordUpdateError(getPasswordUpdateErrorMessage(message));
    } finally {
      setPasswordReauthPending(false);
    }
  }

  return (
    <section className="subscriptions-page">
      <header className="subscriptions-page__header">
        <div>
          <h2 className="subscriptions-page__title">Account &amp; Billing</h2>
          <p className="subscriptions-page__copy">
            Manage your profile, plan and usage. <Link to={buildForgeRouteHref("/app/settings", { workspaceId: shell.workspaceId, workpieceId: parseForgeRouteContext(location.search).workpieceId })}>All settings</Link>
          </p>
        </div>
      </header>

      {!user ? (
        <article className="subscriptions-card subscriptions-card--notice">
          <h3>Sign in required</h3>
          <p>Sign in to manage your account, subscription, storage, and AI credits.</p>
          <div className="subscriptions-actions">
            <Link className="subscriptions-link-button" to={loginHref}>Sign in</Link>
          </div>
        </article>
      ) : (
        <>
          {hasAnyCheckoutNotice ? (
            <p
              className={`subscriptions-status subscriptions-status--banner ${
                checkoutStatus === "canceled"
                  ? "subscriptions-status--info"
                  : "subscriptions-status--success"
              }`}
            >
              {checkoutMessage}
            </p>
          ) : null}
          {fundingRequired ? (
            <p className="subscriptions-status subscriptions-status--banner subscriptions-status--info">
              Add enough Live credits for the operation ceiling, wait for the verified balance below, then return and request a fresh quote. No earlier request will run automatically.
              {fundingReturnTo ? <> <Link to={fundingReturnTo}>Return to your work</Link>.</> : null}
            </p>
          ) : null}
          {accountOverviewError ? (
            <p className="subscriptions-status subscriptions-status--banner subscriptions-status--error">
              Live billing details are unavailable right now. Some fields may fall back to older account data until sync recovers. {accountOverviewError}
            </p>
          ) : null}
          {canonicalFallbackNotice ? (
            <p className="subscriptions-status subscriptions-status--banner subscriptions-status--info">
              {canonicalFallbackNotice}
            </p>
          ) : null}

          <div className="subscriptions-grid">
            <article className="subscriptions-card">
              <h3 id="account-profile">My Account</h3>
              <div className="subscriptions-account-header">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt=""
                    className="subscriptions-avatar"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="subscriptions-avatar subscriptions-avatar--fallback" aria-hidden="true">
                    {avatarInitials}
                  </div>
                )}
                <div className="subscriptions-account-meta">
                  <strong>{profileLoading ? "Loading..." : displayName}</strong>
                  <span>{user.email || "No email"}</span>
                </div>
              </div>

              {section === "connections" && window.location.origin === "https://podcastersforge.com" &&
                <WithdrawYoutube key={user.id} onChange={() => setChannelRevision(revision => revision + 1)} />}
              {section === "connections" && !accountOverviewLoading && !(accountOverview?.storageCapacity.platformOwner && window.location.origin === "https://podcastersforge.com") &&
                <p id="account-connections">YouTube channel management is currently available to the platform owner on podcastersforge.com. Workspace publishing permission is separate.</p>}
              {accountOverview?.storageCapacity.platformOwner && window.location.origin === "https://podcastersforge.com" && (
                <div className="subscriptions-status subscriptions-status--info">
                  <strong id="account-connections">YouTube connection</strong>
                  <p>Connecting a channel does not grant workspace publishing access. Confirm the exact destination in Quench.</p>
                  <YoutubeChannels key={user.id + shell.workspaceId + ":" + channelRevision} ownerId={user.id} />
                </div>
              )}

              <dl className="subscriptions-facts">
                <div>
                  <dt>Email</dt>
                  <dd>{user.email || "No email"}</dd>
                </div>
                <div>
                  <dt>Display name</dt>
                  <dd>{profileLoading ? "Loading..." : displayName}</dd>
                </div>
                <div>
                  <dt id="account-security">Account security</dt>
                  <dd>Use the forms below to update your profile and password.</dd>
                </div>
              </dl>

              <div className="subscriptions-actions">
                <button
                  type="button"
                  className="subscriptions-button subscriptions-button--ghost"
                  onClick={() => {
                    setProfileEditOpen((open) => !open);
                    setProfileSaveNotice(null);
                    setProfileSaveError(null);
                  }}
                >
                  {profileEditOpen ? "Close profile editor" : "Edit profile"}
                </button>
                <button
                  type="button"
                  className="subscriptions-button subscriptions-button--ghost"
                  onClick={() => {
                    setPasswordFormOpen((open) => !open);
                    setPasswordUpdateNotice(null);
                    setPasswordUpdateError(null);
                  }}
                >
                  {passwordFormOpen ? "Cancel password change" : "Change password"}
                </button>
              </div>

              {profileEditOpen ? (
                <form className="subscriptions-inline-form" onSubmit={(event) => void handleSaveProfile(event)}>
                  <label className="subscriptions-inline-form__field">
                    <span>Display name</span>
                    <input
                      type="text"
                      value={profileDraftName}
                      onChange={(event) => setProfileDraftName(event.target.value)}
                      maxLength={120}
                      autoComplete="name"
                      placeholder="Display name"
                      disabled={profileSavePending}
                    />
                  </label>
                  <div className="subscriptions-inline-form__actions">
                    <button
                      type="submit"
                      className="subscriptions-button subscriptions-button--secondary"
                      disabled={profileSavePending}
                    >
                      {profileSavePending ? "Saving..." : "Save profile"}
                    </button>
                  </div>
                  {profileSaveNotice ? (
                    <p className="subscriptions-status subscriptions-status--success">{profileSaveNotice}</p>
                  ) : null}
                  {profileSaveError ? (
                    <p className="subscriptions-status subscriptions-status--error">{profileSaveError}</p>
                  ) : null}
                </form>
              ) : null}

              {passwordFormOpen ? (
                <form className="subscriptions-inline-form" onSubmit={(event) => void handleUpdatePassword(event)}>
                  <p className="subscriptions-card__copy">
                    Choose a new password with at least 8 characters.
                  </p>
                  <label className="subscriptions-inline-form__field">
                    <span>New password</span>
                    <input
                      type="password"
                      value={passwordDraft}
                      onChange={(event) => setPasswordDraft(event.target.value)}
                      autoComplete="new-password"
                      placeholder="New password"
                      minLength={8}
                      required
                      disabled={passwordUpdatePending}
                    />
                  </label>
                  <label className="subscriptions-inline-form__field">
                    <span>Confirm password</span>
                    <input
                      type="password"
                      value={passwordConfirmDraft}
                      onChange={(event) => setPasswordConfirmDraft(event.target.value)}
                      autoComplete="new-password"
                      placeholder="Confirm password"
                      minLength={8}
                      required
                      disabled={passwordUpdatePending}
                    />
                  </label>
                  <div className="subscriptions-inline-form__actions">
                    <button
                      type="submit"
                      className="subscriptions-button subscriptions-button--secondary"
                      disabled={passwordUpdatePending}
                    >
                      {passwordUpdatePending ? "Updating..." : "Update password"}
                    </button>
                  </div>
                  <div className="subscriptions-inline-form__reauth">
                    <p className="subscriptions-card__copy">
                      If Forge asks you to reauthenticate, request a verification code before submitting the password again.
                    </p>
                    <button
                      type="button"
                      className="subscriptions-button subscriptions-button--ghost"
                      disabled={passwordReauthPending}
                      onClick={() => void handleSendPasswordReauthentication()}
                    >
                      {passwordReauthPending ? "Sending..." : passwordReauthRequested ? "Resend verification email" : "Send verification email"}
                    </button>
                    {passwordReauthRequested ? (
                      <label className="subscriptions-inline-form__field">
                        <span>Verification code</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          value={passwordReauthCode}
                          onChange={(event) => setPasswordReauthCode(event.target.value)}
                          placeholder="Enter the code from your email"
                          disabled={passwordUpdatePending || passwordReauthPending}
                        />
                      </label>
                    ) : null}
                  </div>
                  {passwordUpdateNotice ? (
                    <p className="subscriptions-status subscriptions-status--success" role="status">{passwordUpdateNotice}</p>
                  ) : null}
                  {passwordUpdateError ? (
                    <p className="subscriptions-status subscriptions-status--error" role="alert">{passwordUpdateError}</p>
                  ) : null}
                </form>
              ) : null}

              {profileError ? <p className="subscriptions-status subscriptions-status--error">{profileError}</p> : null}
            </article>

            <article className="subscriptions-card">
              <h3 id="account-plan">Plan</h3>
              <p className="subscriptions-card__copy">
                Creator and Pro are paid individual plans. Studio remains the team/org tier. Seat add-ons are billed as explicit Stripe offers in workspace billing flows.
              </p>

              <dl className="subscriptions-facts subscriptions-facts--compact">
                <div>
                  <dt>Current plan</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : currentPlanLabel}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : planStatusLabel}</dd>
                </div>
                <div>
                  <dt>Billing mode</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : planBillingModeLabel}</dd>
                </div>
                <div>
                  <dt>Renewal</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : formatDateLabel(planPeriodEnd)}</dd>
                </div>
                {founderAccessLabel ? (
                  <div>
                    <dt>Founder access</dt>
                    <dd>{founderAccessLabel}</dd>
                  </div>
                ) : null}
              </dl>

              <div className="subscriptions-actions">
                {!founderAccessOnly ? (
                  <>
                    {planChoices.map((plan) => (
                      <button
                        key={`${plan.key}-${plan.interval}`}
                        type="button"
                        className="subscriptions-button"
                        disabled={!isConfiguredPriceId(plan.priceId) || planPending}
                        onClick={() => void handlePlanCheckout(plan)}
                      >
                        {planPending
                          ? "Redirecting..."
                          : `Choose ${plan.label}`}
                      </button>
                    ))}
                  </>
                ) : null}
                <button
                  type="button"
                  className="subscriptions-button subscriptions-button--secondary"
                  disabled={portalPending}
                  onClick={() => void handleManageBilling()}
                >
                  {portalPending ? "Opening..." : "Manage Billing"}
                </button>
              </div>

              {founderAccessOnly ? (
                <p className="subscriptions-status subscriptions-status--info">
                  Founder access is admin-assigned.
                </p>
              ) : null}
              {!selectedPlanChoice ? (
                <p className="subscriptions-status subscriptions-status--info">
                  Included monthly credits: Creator 1,000, Pro 4,000, Studio 10,000 shared.
                </p>
              ) : (
                <p className="subscriptions-status subscriptions-status--info">
                  {selectedPlanChoice.includedCreditsLabel} on each renewal cycle.
                </p>
              )}
              {planChoices.some((plan) => !isConfiguredPriceId(plan.priceId)) && !founderAccessOnly ? (
                <p className="subscriptions-status subscriptions-status--error">
                  One or more plan price IDs are not configured in this environment.
                </p>
              ) : null}
              {planMessage ? <p className="subscriptions-status subscriptions-status--error">{planMessage}</p> : null}
            </article>

            <article className="subscriptions-card subscriptions-card--wide">
              <h3 id="account-storage">Storage</h3>
              <p className="subscriptions-card__copy">
                Storage add-ons are stackable and billed monthly. Eligible subscribed accounts include 5 GiB. Retained files and revisions count once against the workspace owner; temporary processing files and database rows do not count.
              </p>

              {accountOverview?.storageCapacity.deleteOnly && (
                <p role="status">{storageBytesUsed == null
                  ? "Storage additions are paused while usage and ownership are verified. Existing files can still be deleted."
                  : "Storage additions are paused. You can delete retained files to free space or purchase additional capacity."}</p>
              )}
              <dl className="subscriptions-facts subscriptions-facts--compact">
                {accountOverview?.storageCapacity.platformOwner ? (
                  <div>
                    <dt>Platform owner storage</dt>
                    <dd>Independent of subscription. Provider capacity and upload limits apply.</dd>
                  </div>
                ) : <>
                <div>
                  <dt>Total storage entitlement</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : formatByteCount(storageTotalBytesEntitled)}</dd>
                </div>
                <div>
                  <dt>Base plan storage</dt>
                  <dd>{formatByteCount(storageBaseBytes)} included</dd>
                </div>
                <div>
                  <dt>Storage add-on</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : storageTierLabel}</dd>
                </div>
                <div>
                  <dt>Add-on status</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : storageStatusLabel}</dd>
                </div>
                <div>
                  <dt>Add-on entitlement</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : formatByteCount(storageAddonBytesEntitled)}</dd>
                </div>
                </>}
                <div>
                  <dt>Retained storage used</dt>
                  <dd>{storageBytesUsed == null ? "Awaiting verified usage" : formatByteCount(storageBytesUsed)}</dd>
                </div>
                {!accountOverview?.storageCapacity.platformOwner && <div>
                  <dt>Storage remaining</dt>
                  <dd>{storageBytesRemaining == null ? "Awaiting verified usage" : formatByteCount(storageBytesRemaining)}</dd>
                </div>}
                <div>
                  <dt>Current period end</dt>
                  <dd>{accountOverviewLoading ? "Loading..." : formatDateLabel(accountOverview?.storageCurrentPeriodEnd)}</dd>
                </div>
              </dl>

              <div className="subscriptions-storage-ladder">
                {storagePacks.map((pack) => {
                  return (
                    <article
                      key={pack.level}
                      className={`subscriptions-storage-tier${pack.featured ? " subscriptions-storage-tier--featured" : ""}`}
                    >
                      <div className="subscriptions-storage-tier__header">
                        <div>
                          <strong>{pack.sizeLabel}</strong>
                          <p>{pack.description}</p>
                        </div>
                        {pack.featured ? (
                          <span className="subscriptions-storage-tier__badge subscriptions-storage-tier__badge--popular">
                            Most popular
                          </span>
                        ) : null}
                      </div>
                      <div className="subscriptions-storage-tier__price">{pack.priceLabel}</div>
                      <button
                        type="button"
                        className={`subscriptions-button${pack.featured ? " subscriptions-button--featured" : ""}`}
                        disabled={!isConfiguredPriceId(pack.priceId) || pendingStorageLevel !== null}
                        onClick={() => void handleStorageCheckout(pack)}
                      >
                        {pendingStorageLevel === pack.level ? "Redirecting..." : "Add storage"}
                      </button>
                    </article>
                  );
                })}
              </div>

              {storagePacks.some((pack) => !isConfiguredPriceId(pack.priceId)) ? (
                <p className="subscriptions-status subscriptions-status--error">
                  One or more storage price IDs are not configured.
                </p>
              ) : null}
              {storageMessage ? <p className="subscriptions-status subscriptions-status--error">{storageMessage}</p> : null}
            </article>

            <article className="subscriptions-card subscriptions-card--wide">
              <h3 id="account-credits">Forge Credits</h3>
              <p className="subscriptions-card__copy">
                {accountOverview?.storageCapacity.platformOwner ? "Platform owner access is independent of customer credits. Forge funding limits still apply." : "AI access requires active membership (Creator, Pro, Studio, or Founder), including BYO lane."}
              </p>

              {hammerLiveFunding ? (
                <div className="subscriptions-pack-row">
                  <button
                    type="button"
                    className="subscriptions-button subscriptions-button--featured"
                    disabled={aiLocked || pendingPackKey !== null}
                    onClick={() => void handleAiCheckout(aiPacks[0])}
                  >
                    {pendingPackKey === "base"
                      ? "Redirecting..."
                      : "Add $10 Live funding for this Hammer transcription (2,000 credits)"}
                  </button>
                </div>
              ) : null}

              {!hammerLiveFunding && creditPurchaseAvailability?.purchase_enabled ? (
                <div className="subscriptions-pack-row">
                  {aiPacks.map((pack) => (
                  <button
                    key={pack.key}
                    type="button"
                    className="subscriptions-button"
                    disabled={aiLocked || !isConfiguredPriceId(pack.priceId) || pendingPackKey !== null}
                    onClick={() => void handleAiCheckout(pack)}
                  >
                    {pendingPackKey === pack.key
                      ? "Redirecting..."
                      : `Add ${pack.amountLabel} (${pack.creditsLabel} credits)`}
                  </button>
                  ))}
                </div>
              ) : !hammerLiveFunding ? (
                <p className="subscriptions-status subscriptions-status--info" role="status">
                  During beta, Forge Credits are provisioned by the Forge administrator. Additional credit-pack purchases are unavailable.
                </p>
              ) : null}

              <dl className="subscriptions-facts subscriptions-facts--compact">
                <div>
                  <dt id="account-usage">Anvil recognition · {shell.workspaces.find(item => item.id === shell.workspaceId)?.name ?? "Select a workspace"}</dt>
                  <dd>
                    {recognition || "Select a workspace to see usage"}
                    {recognitionUsage.length > 0 && (
                      <details>
                        <summary>Usage by member and project</summary>
                        <ul>{recognitionUsage.map(({actor, project, used_ms}) => (
                          <li key={actor + project}>
                            {actor === user?.id ? "You" : `Member ${actor.slice(0,8)}`}
                            {" · Project "}{project.slice(0,8)}{" · "}
                            {(used_ms / 60000).toLocaleString(undefined,{maximumFractionDigits:2})} min
                          </li>
                        ))}</ul>
                      </details>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Active {customerFunding?.active_environment === "live" ? "Live" : "Test"} purchased funds</dt>
                  <dd>{customerFundingLoading
                    ? "Loading..."
                    : `${formatCurrencyMicros(customerFunding?.active_spendable.purchased.available_micros)} · ${formatTokenBalance(customerFunding?.active_spendable.purchased.available_credit_units ?? 0)} credits available`}</dd>
                </div>
                <div>
                  <dt>Currently reserved</dt>
                  <dd>{customerFundingLoading
                    ? "Loading..."
                    : `${formatCurrencyMicros(customerFunding?.active_reservations.reserved_customer_charge_micros)} · ${formatTokenBalance(customerFunding?.active_reservations.reserved_credit_units ?? 0)} credits`}</dd>
                </div>
                <div>
                  <dt>Active-environment paid-plan allowance</dt>
                  <dd>{customerFundingLoading
                    ? "Loading..."
                    : `${formatCurrencyMicros(customerFunding?.active_spendable.allowances.available_revenue_micros)} · ${formatTokenBalance(customerFunding?.active_spendable.allowances.available_entitlement_units ?? 0)} units available`}</dd>
                </div>
                <div>
                  <dt>Admin-provisioned beta credits</dt>
                  <dd>{customerFundingLoading
                    ? "Loading..."
                    : `${formatTokenBalance(customerFunding?.active_spendable.beta_grants.available_credit_units ?? 0)} credits available`}</dd>
                </div>
                <div>
                  <dt>Legacy historical balance</dt>
                  <dd>{customerFundingLoading ? "Loading..." : `${formatTokenBalance(customerFunding?.legacy_unverified.credit_units ?? 0)} credits · non-spendable`}</dd>
                </div>
                <div>
                  <dt>Billing mode</dt>
                  <dd>{aiLoading ? "Loading..." : formatAiBillingModeLabel(aiSnapshot?.billingMode)}</dd>
                </div>
              </dl>

              <p className="subscriptions-status subscriptions-status--info">
                Test and Live purchases use the same financial workflow. Only verified funding from the active environment is spendable; the other environment and legacy history remain separate. Published pricing and route authorization are independent controls.
              </p>
              {(customerFunding?.active_spendable.purchased.pending_fee_deposit_count ?? 0) > 0 ? (
                <p className="subscriptions-status subscriptions-status--info" role="status">
                  {customerFunding?.active_spendable.purchased.pending_fee_deposit_count} active-environment purchase(s), totaling {formatCurrencyMicros(customerFunding?.active_spendable.purchased.pending_fee_micros)}, are recorded but not spendable while Stripe fee evidence is pending.
                </p>
              ) : null}
              {customerFundingError ? (
                <p className="subscriptions-status subscriptions-status--error" role="alert">
                  Eligible funding is unavailable: {customerFundingError}
                </p>
              ) : null}
              <section aria-label="Financial environment balances" className="subscriptions-status subscriptions-status--info">
                <strong>Environment-separated funding</strong>
                {(["test", "live"] as const).map((environment) => {
                  const summary = customerFunding?.environments[environment];
                  const active = customerFunding?.active_environment === environment;
                  return (
                    <p key={environment}>
                      <strong>{environment === "live" ? "Live" : "Test"}{active ? " · active" : " · inactive"}</strong>
                      {` · ${formatCurrencyMicros(summary?.purchased.available_micros)} · ${formatTokenBalance(summary?.purchased.available_credit_units ?? 0)} purchased credits · ${formatTokenBalance(summary?.allowances.available_entitlement_units ?? 0)} allowance units`}
                    </p>
                  );
                })}
                {customerFunding?.deposits.map((deposit) => (
                  <p key={deposit.deposit_id}>
                    <strong>{deposit.financial_environment === "live" ? "Live" : "Test"}</strong> · {deposit.pack_id.replaceAll("_", " ")} · {formatTokenBalance(deposit.credit_units)} credits · {new Intl.NumberFormat("en-US", { style: "currency", currency: deposit.currency }).format(deposit.gross_amount_micros / 1_000_000)} · {new Date(deposit.received_at).toLocaleString()}
                  </p>
                ))}
              </section>
              <p className="subscriptions-status subscriptions-status--info">
                BYO usage does not consume Forge credits. BYO members still receive included monthly base credits on renewal.
              </p>

              {aiLockedReason ? (
                <p className="subscriptions-status subscriptions-status--info">{aiLockedReason}</p>
              ) : null}
              {aiPacks.some((pack) => !isConfiguredPriceId(pack.priceId)) ? (
                <p className="subscriptions-status subscriptions-status--error">
                  One or more AI credit pack price IDs are not configured.
                </p>
              ) : null}
              {aiMessage ? <p className="subscriptions-status subscriptions-status--error">{aiMessage}</p> : null}
            </article>

            <article className="subscriptions-card">
              <h3>Billing Actions</h3>
              <p className="subscriptions-card__copy">
                Use the Stripe billing portal for subscription changes, invoices, and payment methods.
              </p>

              <div className="subscriptions-actions">
                <button
                  type="button"
                  className="subscriptions-button subscriptions-button--secondary"
                  disabled={portalPending}
                  onClick={() => void handleManageBilling()}
                >
                  {portalPending ? "Opening..." : "Manage Billing"}
                </button>
              </div>

              <p className="subscriptions-status subscriptions-status--info">
                More invoice and payment actions can live here as they are surfaced.
              </p>
              {billingMessage ? <p className="subscriptions-status subscriptions-status--error">{billingMessage}</p> : null}
            </article>
          </div>
        </>
      )}
    </section>
  );
}
