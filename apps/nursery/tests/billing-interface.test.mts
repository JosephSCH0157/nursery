import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readHammerLiveFundingContext } from "../src/routes/hammerLiveFunding";

const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

test("new Creator monthly checkout selects the mode-specific catalog before legacy overrides", () => {
  const route = read("apps/nursery/src/routes/Subscriptions.tsx");
  const mode = route.slice(route.indexOf("function getConfiguredStripeMode"), route.indexOf("function getConfiguredPlanPriceId"));
  assert.match(mode, /const metaEnv = import\.meta\.env/);
  assert.match(mode, /if \(isLocalRuntimeHost\(\) && !allowLiveInLocalRuntime\) \{\s*return "test"/);
  assert.match(route, /if \(plan === "creator"\) \{(?:\s*\/\/[^\n]*)*\s*if \(interval === "monthly"\) return getCatalogPriceId\(STRIPE_CATALOG\.plans\.creator\.monthly\)/);
});

test("Hammer scoped Live funding context fails closed on incomplete or unrelated routes", () => {
  assert.equal(readHammerLiveFundingContext("?funding=required&route_code=hammer.transcript_prep"), null);
  assert.equal(readHammerLiveFundingContext(
    "?funding=required&workspace_id=cc5478ff-37be-403e-824c-467fa7da061e"
      + "&workpiece_id=21d16d6a-905b-491e-8761-028789612ae5&route_code=quench.metadata",
  ), null);
  assert.deepEqual(readHammerLiveFundingContext(
    "?funding=required&workspace_id=cc5478ff-37be-403e-824c-467fa7da061e"
      + "&workpiece_id=21d16d6a-905b-491e-8761-028789612ae5&route_code=hammer.transcript_prep",
  ), {
    workspace_id: "cc5478ff-37be-403e-824c-467fa7da061e",
    workpiece_id: "21d16d6a-905b-491e-8761-028789612ae5",
    route_code: "hammer.transcript_prep",
  });
});

test("owner billing controls stay operator-RPC backed and require explicit publication approval", () => {
  const ledger = read("apps/nursery/src/routes/Ledger.tsx");
  const consoleSource = read("apps/nursery/src/components/OwnerBillingConsole.tsx");
  assert.match(ledger, /ownerAccess === "operator"/);
  assert.match(consoleSource, /read_owner_billing_console/);
  assert.match(consoleSource, /commit_private_markup_rule_revision/);
  assert.match(consoleSource, /commit_operator_pricing_revision/);
  assert.match(consoleSource, /I approve this exact customer price/);
  assert.match(consoleSource, /Markup is the percentage added to cost; profit margin is contribution profit divided by customer revenue/);
  assert.doesNotMatch(consoleSource, /42c3de1d-bd24-41fe-abd9-640f17518b2c/);
});

test("Hearth uses the customer-safe quote acceptance contract without browser confirmation", () => {
  const authority = read("apps/hearth/src/lib/hearth-broll-v2-authority.ts");
  const hook = read("apps/hearth/src/hooks/visuals/useCanonicalBrollV2.ts");
  const panel = read("apps/hearth/src/components/visuals/BrollPlanPanel.tsx");
  assert.match(authority, /accepted_spending_quote_id/);
  assert.match(authority, /accepted_spending_quote_hash/);
  assert.doesNotMatch(hook, /window\.confirm/);
  assert.match(panel, /Exact price/);
  assert.match(panel, /Funding/);
  assert.match(panel, /Failures/);
  assert.match(panel, /Runway has not been called and no credits are reserved until you accept/);
  assert.match(panel, /Only funding from the active financial environment can be used/);
  assert.match(panel, /A pending receipt is not a confirmed charge/);
});

test("Runway server obtains a quote and funded reservation before paid authorization", () => {
  const api = read("packages/tongs/src/workpiece-commit-api.ts");
  const quote = api.indexOf('"create_customer_runway_quote"');
  const reserve = api.indexOf('"reserve_customer_runway_quote"');
  const authorize = api.indexOf("authorizeSubmission(", reserve);
  const providerSubmit = api.indexOf("this.brollVideoProvider.submit", authorize);
  assert.ok(quote > 0 && reserve > quote && authorize > reserve && providerSubmit > authorize);
  assert.match(api, /runway_insufficient_verified_funds/);
  assert.match(api, /runway_customer_spending_disabled/);
  assert.match(api, /runway_quote_expired/);
});

test("Stripe fee evidence follows canonical deposit recording without a compatibility spend grant", () => {
  const webhook = read("supabase/functions/stripe-webhook/index.ts");
  const deposit = webhook.indexOf("const deposit = await recordCustomerDepositAccounting");
  const fee = webhook.indexOf("await recordCustomerDepositProcessorFee", deposit);
  assert.ok(deposit > 0 && fee > deposit);
  assert.doesNotMatch(webhook, /grantAiCredits\(|grant_ai_credits/);
  assert.match(webhook, /stripe_balance_transaction/);
  assert.match(webhook, /payment_intent required for processor-fee finalization/);
  assert.match(webhook, /Deposit processor fee remains pending/);
});

test("Test and Live funding are displayed separately while using one canonical financial path", () => {
  const subscriptions = read("apps/nursery/src/routes/Subscriptions.tsx");
  const ledger = read("apps/nursery/src/routes/Ledger.tsx");
  const migration = read("supabase/migrations/20261011140000_tongs_unified_financial_environment.sql");
  assert.match(subscriptions, /Environment-separated funding/);
  assert.match(subscriptions, /Test and Live purchases use the same financial workflow/);
  assert.match(subscriptions, /active_spendable/);
  assert.match(subscriptions, /legacy historical balance/i);
  assert.match(ledger, /AI credits/);
  assert.match(migration, /forge\.customer-financial-path\.v2/);
  assert.match(migration, /forge\.customer-funding\.v2/);
  assert.match(migration, /provider_execution_eligible/);
  assert.match(migration, /insert into tongs\.customer_deposit_consumptions/);
  assert.match(migration, /revoke all on function %s from public, anon, authenticated, service_role/);
});

test("Hammer scoped Live funding reaches only the exact server-validated one-time Checkout", () => {
  const subscriptions = read("apps/nursery/src/routes/Subscriptions.tsx");
  const scopedFunding = read("apps/nursery/src/routes/hammerLiveFunding.ts");
  const hammerPrep = read("apps/hammer/src/prep/hammerPrepApi.ts");
  const confirmation = read("packages/tongs/src/customer-spending-confirmation.ts");
  const checkout = read("supabase/functions/create-one-time-checkout-session/index.ts");

  assert.match(hammerPrep, /route_code:\s*"hammer\.transcript_prep"/);
  assert.match(confirmation, /params\.set\("workspace_id", scopedLiveFunding\.workspace_id\)/);
  assert.match(subscriptions, /readHammerLiveFundingContext/);
  assert.match(scopedFunding, /route_code:\s*"hammer\.transcript_prep"/);
  assert.match(scopedFunding, /UUID_PATTERN\.test\(workspaceId\)/);
  assert.match(subscriptions, /STRIPE_CATALOG\.packs\.ai_credits\.ai_small\.livePriceId/);
  assert.match(subscriptions, /claim_id:\s*crypto\.randomUUID\(\)/);
  assert.match(subscriptions, /hammer_live_funding/);
  assert.match(checkout, /claim_hammer_scoped_live_checkout/);
  assert.match(checkout, /record_hammer_scoped_live_checkout_session/);
  assert.match(checkout, /p_live_price_id:\s*priceId/);
  assert.match(checkout, /financialEnvironment = "live"/);
  assert.doesNotMatch(subscriptions, /APPLY-HAMMER|service_role/);
});

test("the migration adds no operator identity, markup value, budget, or control activation", () => {
  const migration = read("supabase/migrations/20260917120000_tongs_pricing_customer_interface.sql");
  assert.doesNotMatch(migration, /42c3de1d-bd24-41fe-abd9-640f17518b2c/);
  assert.doesNotMatch(migration, /insert into tongs\.paid_execution_control_revisions/i);
  assert.doesNotMatch(migration, /insert into tongs\.owner_operating_budget/i);
  assert.match(migration, /This release creates no pricing data/);
  assert.match(migration, /platform operator required/);
  assert.match(migration, /insufficient verified funding/);
});

test("relief correction is append-only, operator-bound, idempotent, and balance-derived", () => {
  const migration = read("supabase/migrations/20260916184248_customer_operation_relief_corrections.sql");
  const evidenceRepair = read("supabase/migrations/20260916184526_customer_operation_relief_canonical_binding_evidence.sql");
  assert.match(migration, /create table tongs\.customer_operation_relief_corrections/);
  assert.match(migration, /trg_customer_operation_relief_corrections_append_only/);
  assert.match(migration, /_reject_accounting_mutation/);
  assert.match(migration, /_require_accounting_service_role/);
  assert.match(migration, /is_platform_operator\(p_operator_user_id\)/);
  assert.match(migration, /customer-operation relief correction replay conflict/);
  assert.match(migration, /cumulative corrections cannot|v_prior_units\+p_corrected_credit_units/i);
  assert.match(migration, /qualifying canonical paid result not found/);
  assert.match(migration, /corrected_credit_units/);
  assert.match(migration, /corrected_revenue_micros/);
  assert.match(migration, /customer_operation_relief_corrected/);
  assert.match(migration, /-p_corrected_revenue_micros/);
  assert.match(migration, /-p_corrected_credit_units/);
  assert.doesNotMatch(migration, /912313d9-94b4-5cbf-a05c-521627b13e4a/i);
  assert.doesNotMatch(migration, /update\s+tongs\.customer_operation_reliefs/i);
  assert.doesNotMatch(migration, /delete\s+from\s+tongs\.customer_operation_reliefs/i);
  assert.doesNotMatch(migration, /insert\s+into\s+tongs\.customer_operation_relief_corrections[\s\S]*e0000000/i);
  assert.match(evidenceRepair, /openai_text_funding_bindings/);
  assert.match(evidenceRepair, /binding\.operation_id=v_result\.operation_id/);
  assert.match(evidenceRepair, /binding\.credential_funding='forge'/);
});
