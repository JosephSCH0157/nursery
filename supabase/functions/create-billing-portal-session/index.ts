import { readTrustedFinancialEnvironment, assertStripeModeMatchesEnvironment } from "../_shared/financial-environment.ts";
import { canonicalBillingDestinations } from "../_shared/canonical-billing-destinations.ts";
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type TongsRpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message?: string } | null }>;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getBearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice("Bearer ".length).trim();
  return token || null;
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const billingDestinationOrigin = Deno.env.get("FORGE_APP_ORIGIN");
const portalConfigurationId = normalizeString(
  Deno.env.get("STRIPE_BILLING_PORTAL_CONFIGURATION_ID"),
);

const stripe = stripeSecretKey
  ? new Stripe(stripeSecretKey, { apiVersion: "2024-06-20" })
  : null;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  if (!stripe || !supabaseUrl || !serviceRoleKey) {
    return json(500, {
      error:
        "Missing env vars: STRIPE_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY",
    });
  }

  const token = getBearerToken(req);
  if (!token) {
    return json(401, { error: "Missing bearer token" });
  }

  let returnUrl: string;
  try { ({ returnUrl } = canonicalBillingDestinations(billingDestinationOrigin)); }
  catch { return json(503, { error: "billing_destination_configuration_invalid" }); }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(
    token,
  );
  if (authError || !authData?.user) {
    return json(401, { error: "Invalid auth token" });
  }

  const user = authData.user;

  try {
    const tongsRpc = supabaseAdmin.schema("tongs") as unknown as TongsRpcClient;
    const environment = await readTrustedFinancialEnvironment(tongsRpc);
    const { data, error } = await tongsRpc.rpc("read_stripe_customer_environment_identifier", {
      p_user_id: user.id, p_financial_environment: environment,
    });
    if (error) throw new Error("Canonical billing customer unavailable");
    const stripeCustomerId = normalizeString(data && typeof data === "object"
      ? (data as Record<string, unknown>).stripe_customer_id : null);
    if (!stripeCustomerId) return json(409, { error: "billing_customer_not_registered" });

    // Read-only verification: never repair ownership by overwriting metadata or
    // reassigning a customer. A mismatch requires separate reconciliation.
    const customer = await stripe.customers.retrieve(stripeCustomerId);
    if (customer.deleted) return json(403, { error: "billing_customer_authority_mismatch" });
    try { assertStripeModeMatchesEnvironment(environment, customer.livemode); }
    catch { return json(403, { error: "billing_customer_authority_mismatch" }); }
    if (customer.id !== stripeCustomerId || customer.metadata.forge_product !== "podcasters_forge"
      || customer.metadata.forge_user_id !== user.id || customer.metadata.supabase_user_id !== user.id) {
      return json(403, { error: "billing_customer_authority_mismatch" });
    }
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: returnUrl,
      ...(portalConfigurationId ? { configuration: portalConfigurationId } : {}),
    });
    return json(200, { url: portalSession.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json(500, { error: message });
  }
});
