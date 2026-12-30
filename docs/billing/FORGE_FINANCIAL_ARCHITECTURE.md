# Forge Financial Architecture — Canonical Manifest

> **One Forge. One financial path. Test keys now. Live keys at launch.**

Authority level: **Canonical System Manifest**.  
If code behavior contradicts this document, the code is wrong.

Document status: **Canonical financial architecture**. Verified production
pricing and activation state are recorded separately in
[`BILLING_CURRENT.md`](BILLING_CURRENT.md).

### Maintenance & Authority Rule
The single source of truth for Forge's financial architecture lives in this document. Agent instructions and repository policies (`AGENTS.md`, `.github/copilot-instructions.md`, etc.) must summarize the core invariant and reference this manifest directly rather than duplicating exhaustive rules, preventing documentation drift.

---

## 1. The Non-Negotiable Invariant

```
## Test / Live Financial Parity — Non-Negotiable

Forge has ONE customer financial system.

Development, testing, beta, and production MUST use the same application paths for:

- subscriptions and purchases
- customer credits/value and entitlements
- pricing
- model/provider selection
- reservations and admission
- spend controls
- settlement
- refunds
- accounting and journals
- storage and AI purchases
- failure handling

During development and beta, customer money flows through Stripe Test credentials.
At launch, the same system runs through Stripe Live credentials.

Test and Live may differ only where external providers require environment-specific
credentials or identifiers. Those differences MUST enter through configuration,
not separate product logic.

A customer using Stripe Test MUST exercise the same Forge product behavior that a
customer using Stripe Live will exercise.

Provider execution during testing may incur real Forge wholesale cost. That does
not justify a separate customer financial path.

Go-live MUST NOT require new billing, pricing, reservation, settlement, accounting,
entitlement, or customer-funding implementation. It is an environment activation,
not a product rewrite.

If proposed work introduces separate Test and Live financial behavior:

STOP.

Do not patch around it.
Raise an architecture issue.

If existing code contradicts this rule, the code is wrong.
```

---

## 2. Core Architectural Principles

### 2.1 Single Financial Core
Forge does not have a "test billing system" and a "live billing system." There is only **one** customer financial engine.

All lifecycle operations use the identical codebase, database schemas (`tongs`), RPCs, and Edge Functions across all environments:
1. **Catalog & Pricing:** Quoting, price calculations, margin checks, and versioned pricing revisions.
2. **Purchase & Deposit Ingestion:** Stripe Checkout session creation, signed webhook processing, append-only deposit logs, and Stripe fee recording.
3. **Funding & Balances:** `read_my_customer_funding()` balance reporting (purchased, reserved, consumed, refunded, available).
4. **Execution Gate:** Quote verification, funding reservation, aggregate spend admission, and provider dispatch.
5. **Settlement & Failure Handling:** Canonical artifact persistence followed by settlement, or immediate zero-charge release upon verified provider/platform failure.
6. **Accounting & Journals:** Immutable event journals, double-entry ledgers, and wholesale provider cost reconciliation.

### 2.2 External Identifiers vs. Internal Concepts
Stripe and third-party AI providers maintain separate namespaces and object graphs between Test mode and Live mode. This separation must remain at the boundary.

#### What IS allowed to differ (Environment Configuration):
- Stripe API Secret Keys (`STRIPE_SECRET_KEY`)
- Stripe Publishable Keys (`STRIPE_PUBLISHABLE_KEY`)
- Stripe Webhook Signing Secrets (`STRIPE_WEBHOOK_SIGNING_SECRET`)
- Stripe Product IDs and Price IDs (e.g., `price_test_123` in Test vs. `price_live_456` in Live)
- AI Provider API Keys and endpoint credentials
- Database connection URLs and service keys

#### What is NEVER allowed to differ (Product Logic & Contracts):
- The checkout creation flow
- The webhook event processing logic
- The deposit and balance calculation algorithms
- The quote-reservation-settlement state machine
- The database schema, tables, views, RLS policies, and triggers
- The user-facing billing and checkout UI contracts

#### The Mapping Rule: Two External Identifiers, ONE Forge Concept
When Stripe creates distinct Test and Live Price IDs for a credit pack or subscription tier, both identifiers MUST map into the **same canonical Forge contract** (e.g., SKU `credit_pack_1000`, tier `pro_monthly`).

Code MUST NEVER branch on environment to select a workflow:
```typescript
// FORBIDDEN (Antipattern)
if (isTestMode) {
  grantTestCreditsDirectly(user);
} else {
  createStripeLiveCheckout(user);
}

// CANONICAL (Correct)
// The same checkout workflow executes; environment configuration resolves
// the corresponding Stripe price ID and keys for the canonical SKU.
const stripePriceId = resolveStripePriceId(CANONICAL_SKU.CREDIT_PACK_1000);
await createCheckoutSession({ user, stripePriceId });
```

---

## 3. Wholesale Supplier Cost vs. Customer Funding

Provider execution during development, testing, and beta may incur real Forge wholesale costs (e.g., actual OpenAI token usage charges).

- Real wholesale supplier cost incurred during development or testing is a development expense.
- It **does not justify** bypassing customer billing, creating dummy deposit shortcuts, or fabricating a second financial pipeline.
- A user testing a flow in Stripe Test must proceed through the real quote, reservation, admission, and settlement lifecycle. This ensures that the production financial machine is exercised and verified before launch.

### 3.0 Platform owner entitlement

Approved 2026-12-29. This rule governs the platform owner wherever a
commercial plan, customer credit or personal operating allowance would
otherwise gate implemented functionality, including section 3.1.

Tongs verifies an admitted identity against the explicit owner classification
on every new authorization. Ownership has no renewal period. Revocation or
loss of admission ends this entitlement. A financial operator, a testing
principal, a workspace administrator and a subscriber each have separate
authority. None of those roles confers platform ownership. Workspace and
resource authorization, credential checks, legacy financial controls on
restricted routes and individual provider activation gates still apply.

Forge pays actual wholesale costs. Use existing provider operations, attempt
identities, pricing evidence and journals. Never charge an owner's ordinary
use to a customer deposit, paid allowance, grant or credit balance. Do not
invent subscription periods or revenue. Preserve ambiguous exposure until
reconciled. Require applicable platform capacity, request bounds, concurrency
limits, deduplication, emergency stops and environment isolation. An exhausted
or unconfigured provider route stays closed without customer fallback.

Storage follows the workspace billing owner. Continue attributing retained
bytes and enforcing file, provider, monitoring, lifecycle and reconciliation
controls. No commercial quota applies to an admitted platform owner's storage.
Physical capacity remains finite. A platform owner working in someone else's
workspace does not change its billing owner or gain media permissions.

### 3.1 Anvil and Henry: Forge-funded, cost-tracked assistance

Policy revised: **2026-11-06**, by explicit owner direction.

#### Approved business policy

Anvil transcription and Henry AI operations are Forge-funded platform services.

Their provider costs are paid by Forge, tracked separately from customer prepaid
credits and BYOK execution, and subject to defined customer and platform-wide
operating limits.

Exact allowances and reset periods will be established using measured provider
costs, expected usage, and subscription economics before unrestricted activation.

Included Forge-funded Anvil and Henry operations do not deduct customer prepaid
credits and do not require BYOK credentials. Customer credit balances are neither
the funding source nor the measurement basis for these services. Customer prepaid
funds retain their existing financial obligations under this manifest. Provider
expenses remain attributable to Forge and auditable through the existing Tongs
financial authority. Forge-funded does not mean unlimited or unaccounted spending,
and does not reclassify other Forge-funded activity as unrestricted owner spending.

The previously proposed customer-balance percentage cap is withdrawn and has no
default or fallback authority. This policy introduces no new credit grant,
customer price, ledger, or final subscription entitlement.

#### Allowance model to evaluate and intended enforcement

Monthly operating allowances are the preferred model for evaluation, based on
subscription tier and actual wholesale provider costs. Anvil transcription and
Henry AI costs must be separately measurable even if a shared allowance is
ultimately selected. Shared versus separate allowances remains undecided.

Customer account limits and aggregate platform exposure controls are required.
The platform owner requires no personal allowance. Intended enforcement must
admit billable work against the applicable
approved allowance and platform capacity before provider execution, including
concurrent requests and retries. Exhaustion must prevent additional billable
execution within the applicable allowance while preserving non-AI recording,
orientation, and other deterministic functionality. Failures and ambiguous
submissions must retain incurred expenses and unresolved obligations; retries or
split requests cannot bypass operating limits.

Allowance amounts, reset timing, eligibility, subscription-tier mapping, and the
shared-versus-separate structure require explicit approval before enforcement.
No particular tier, price, allowance, reset date, or numeric spending ceiling is
established here. Missing approved authority does not authorize unrestricted
execution.

#### Economic inputs and unresolved evidence

Final operating allowances require evidence for:

1. Historical Anvil transcription costs.
2. Historical Henry AI consumption.
3. Current provider pricing for the selected services and models.
4. Expected customer usage.
5. Subscription revenue and gross-margin requirements.
6. Appropriate headroom for normal usage variation.
7. Aggregate platform exposure under expected customer growth.

Measured costs must be distinguished from estimates: usage-derived valuations,
unmatched aggregate provider bills, forecasts, and provisional rates must retain
their evidence status and limitations. Anvil and Henry must remain separately
attributable in that evidence. This documentation revision supplies no new
measurements, usage statistics, forecasts, or economic certification. Evidence
sufficiency for these inputs remains unresolved; gaps must be recorded rather
than filled with assumed consumption or margins.

#### Implementation, deployment, and certification boundary

The approved policy and intended enforcement above are distinct from existing
implemented controls and verified deployed behavior. Existing Tongs cost records,
attempt identities, reservations, and recovery mechanisms must be evaluated at
their actual execution boundaries; cost tracking alone does not establish
allowance enforcement. This revision neither changes nor certifies those controls.

The 2026-11-05 investigation's confirmed financial defects and certification gaps
remain open evidence, including Anvil's missing financial-admission checks, absent
budget binding on shared owner-cost routes, credential-selection defects,
customer revalidation gaps, and customer-reporting disclosure. Intentional
Forge-funded classification corrects the required payer; it does not resolve
missing limits, authorization, accounting, isolation, or recovery guarantees.
Monthly allowances, subscription-tier limits, and platform-wide ceilings are not
claimed as deployed or enforced by this policy.

Verified operational state requires separately dated implementation and hosted
evidence under `DOC_AUTHORITY.md` and `BILLING_CURRENT.md`. Other tools retain
their existing funding policies. Earlier descriptions requiring customer-funded
or BYOK execution for these included Anvil and Henry services are superseded only
within this scope.

---

## 4. Forge Credit Economy

### 4.1 Customer denomination

The customer monetary abstraction is **Forge Credits**. "Tokens" describes
provider usage telemetry only and is never the name of customer currency.

The canonical denomination is invariant across Test and Live:

```
1 Forge Credit = 5,000 USD micros = $0.005 pre-tax customer value
200 Forge Credits = $1.00 pre-tax customer value
```

Pack size never changes the value of a Forge Credit. The approved logical pack
terms are:

| Pre-tax purchase price | Forge Credits |
| ---: | ---: |
| $10.00 | 2,000 |
| $25.00 | 5,000 |
| $50.00 | 10,000 |

Stripe Test and Live objects implement paired versions of these same logical
offers. Their external Product and Price identifiers may differ, but their
currency, pre-tax amount, credit grant, and Forge offer identity must agree.

### 4.2 Forge-provided AI price calculation

Customer-credit-priced Forge-provided AI uses a fixed **33% cost-plus** base markup.
Included Forge-funded Anvil transcription and Henry AI operations follow §3.1
and do not incur this customer-credit charge. Every calculation
uses deterministic integer arithmetic:

```
target_customer_value_micros = ceil(wholesale_cost_micros * 133 / 100)
customer_credit_charge       = ceil(target_customer_value_micros / 5,000)
settled_customer_value_micros = customer_credit_charge * 5,000
credit_rounding_adjustment_micros =
  settled_customer_value_micros - target_customer_value_micros
```

The rounding adjustment is evidence separate from the 33% base markup. It must
not be represented as additional markup. Arithmetic must fail closed on invalid,
negative, fractional, or unsafe inputs.

### 4.3 Tax boundary

Forge Credits represent pre-tax customer value. Applicable transaction tax is
calculated and preserved on the Stripe purchase transaction. Consuming Forge
Credits never calculates a second sales-tax charge, and the same operation burns
the same number of credits in every customer tax jurisdiction.

Stripe tax evidence belongs with the purchase receipt. Stripe Tax must not be
enabled merely by code: the applicable Stripe environment must also have the
merchant's confirmed active registrations and tax configuration.

### 4.4 Customer and operator views

Ordinary customers may see their Forge Credit balance, purchased credits,
included subscription credits where useful, usage, and legitimate purchase or
billing history. They must not receive provider wholesale cost, provider token
economics, markup calculations, supplier-cost ceilings, margin, internal
currency micros, owner funding concepts, or raw database/pricing errors.

Internal evidence must preserve the provider, route/model/service, verified
wholesale cost, base markup, target customer value, whole-credit rounding
adjustment, final credit charge, Stripe purchase/payment and tax identities,
financial environment, funding source, reservation, settlement, and provider
request/execution identities.

---

## 5. Subscription Allowances

The customer-credit allowances in this section are distinct from the proposed
Forge-funded operating allowances in §3.1; they do not establish Anvil or Henry
operating entitlements.

Subscription allowances are versioned product terms backed by canonical Stripe
cycle receipts. They use the same grant, reservation, consumption, settlement,
and journal state machine in Test and Live. A receipt's financial environment is
immutable and an inactive environment cannot grant or spend an allowance.

The current **provisional Creator testing term** is:

- 1,000 Forge Credits per eligible monthly renewal;
- 5,000,000 allocated pre-tax customer-value micros; and
- 3,759,398 maximum wholesale AI exposure micros.

This is a testing term, not a final launch promise. Changes require a new
versioned term; application hardcoding and silent reinterpretation are
forbidden. No Pro or Studio allowance economics are approved by this term.

---

## 6. Legacy Credit Evidence

Historical token-labelled grants, simulated Test units, legacy `ai_credits`, and
earlier pack denominations are preserved as historical evidence. They are not
spendable Forge Credits unless an append-only reconciliation proves trustworthy
remaining customer-value micros and records an explicit conversion under the
current credit contract.

Conversions use whole credits derived from remaining customer value:

```
canonical_credits = floor(remaining_customer_value_micros / 5,000)
unconverted_remainder_micros = remaining_customer_value_micros % 5,000
```

The source units, calculation inputs, remainder, evidence, and resulting
canonical balance must remain auditable. A conversion never fabricates a Stripe
purchase, revenue, or a claim that historical units were already Forge Credits.

---

## 7. Accounting Boundary

The present boundary is **capture now, report later**. Operational financial
facts and immutable journal evidence must be accurate enough for future
reconciliation and export. Ledger will eventually reconcile provider invoices
and export suitable data to an external accounting system such as QuickBooks.

Ledger is not QuickBooks. Forge does not implement a general ledger UI, P&L,
tax filing, chart-of-accounts management, accountant seats, vendor invoice
import, or QuickBooks workflows in this financial slice.

---

## 8. Go-Live Protocol: Environment Activation

Go-live for Podcaster's Forge financial capabilities is an **environment activation**, not a product development phase.

At launch:
1. Environment variables and secrets are configured with Stripe Live credentials and Live Stripe Price IDs.
2. Verified Live Stripe webhooks are pointed to the production webhook handler.
3. Live model catalog entries and pricing revisions are enabled.

**No new billing code, no new reservation logic, no new accounting handlers, and no new settlement endpoints may be written for go-live.** If a feature is needed for launch, it must be implemented and tested in the unified pipeline beforehand.

---

## 9. Architectural Guardrails & Enforcement

Whenever an engineer, contributor, or AI agent encounters:
- A proposal to add a "test-only" balance bypass or mock settlement path in production code;
- A conditional branch altering billing behavior based on environment;
- A requirement to duplicate pricing or subscription schemas for test versus live;

The agent MUST:
1. **STOP immediately.**
2. Refuse to implement divergent logic or workarounds.
3. Cite this manifest (`docs/billing/FORGE_FINANCIAL_ARCHITECTURE.md`) and raise an architecture issue.
