# Forge Billing Current State

Status: **Current operational record**

Anvil update **2026-12-30** · Earlier financial review **2026-11-01 (America/New_York)**

### Hosted Anvil accounting, 2026-12-30 UTC

[Migration 472](../database/ANVIL_CUSTOMER_472.md) was verified at 15:58:43 UTC.
The hosted historical-v1 database in Test financial mode now has the customer
confidentiality and paid-period
contracts. A second postflight after rollback-only checks confirmed unchanged
protected state and empty Anvil terms, sponsorship, capacity and usage tables.
The canonical owner resolved to platform funding. No new spend, commercial
allowance, Beta change or application deployment was authorized by this window.

### Verified platform owner transition, 2026-12-30 UTC

[Migration 471 and account verification](../database/PLATFORM_OWNER_471.md)
completed under the production hold. Stripe Test Creator Monthly is canceled.
The matching Test webhook was processed at 07:07:53 UTC. Tongs reports
`plan_entitled=false` and `plan_status=canceled`. Commercial history remains.
The credit balance stayed at 8,431,847 recorded units, with zero new credit
ledger events. Owner Storage and paid ASR remained functional.

Two Development/Test OpenAI gpt-4o-mini-transcribe calls reserved 104,000
micros total. Both recorded Forge as payer and no account budget. The expense
and clearing entries balanced at 84 and 89 micros respectively. The installed
admission calculation released 103,827 micros, with no unsettled exposure.
Including the previous 160 micros, the original platform period had 333
micros consumed and USD 0.999667 available at verification. The prior
personal limit remained at 160 micros used and expires without renewal.

The authenticated operator drafted and approved a separate platform-only
USD 5.00 allocation for the same Development/Test route and model. Its
inclusive start exactly equals the old exclusive end at 2026-12-30
23:33:24.141 UTC. Its exclusive end is 2027-01-29 23:33:24.141 UTC.
No overlap, automatic renewal, personal allocation or Live activation.
Revision 2 was journaled and active with zero initial consumption. The
period start still gates admission. Two seconds, zero prompt bytes and
52,000 micros per request remain in force, along with emergency suspension.

### Anvil owner Development/Test allowance, 2026-12-29

The platform and owner limits overlap for a single USD 1.00 cap from
2026-12-29 23:33:24.141 UTC through 2026-12-30 23:33:24.141 UTC, with no
renewal. Only gpt-4o-mini-transcribe is admitted, at most 2 seconds and
zero prompt bytes per request. Each admission requires 52,000 micros of
available capacity. Two verified requests journaled 160 micros total and
released 103,840 micros. Both limits showed USD 0.999840 remaining at
verification. No Live activation, subscription or customer credit change.
See the [verification report](../database/HAMMER_ANVIL_469_470.md).

This record reports verified operational financial state. It does not define
the financial system; canonical architecture is in
[`FORGE_FINANCIAL_ARCHITECTURE.md`](FORGE_FINANCIAL_ARCHITECTURE.md).

## 2026-12-21 UTC · Creator Monthly in Stripe Test

Following [the two hosted function updates](../ops/PRODUCTION_CURRENT.md),
localhost initiated a Creator Monthly Checkout using the current catalog.
Stripe Test returned one active recurring subscription and one paid USD 19
invoice. Signed webhook processing recorded Checkout completion, subscription
creation and update, and invoice payment. Concurrent refresh attempts included
superseded deliveries. Tongs showed one matching Test cycle receipt and one
service period through 2027-01-21 UTC.

The effective `forge.storage-capacity.v1` term returned 5,368,709,120 base
bytes and zero add-on bytes. Tongs admitted a disposable recording, intro
and Hammer revision artifacts. This verifies Test behavior for that account
only. No Live activation or application release occurred.

## Evidence boundary

The 2026-11-01 review was repository-only and made no Stripe, Supabase,
Netlify, provider, or production query. Repository documents and configuration
can verify policy and intended architecture, but cannot verify current hosted
activation or pricing. Production values without fresh operational evidence are
therefore `Unverified`.

Repository evidence reviewed:

- Git commit `454e1bbfa0cc397403c9dce973316cd6cd954a3e`.
- [`FORGE_FINANCIAL_ARCHITECTURE.md`](FORGE_FINANCIAL_ARCHITECTURE.md), the
  canonical financial architecture at that commit.
- [`../../AGENTS.md`](../../AGENTS.md), including Test/Live parity and the
  financially inactive fresh-baseline rule.

## Current operational values

| Operational value | State | Evidence and verification |
| --- | --- | --- |
| Production Stripe mode and account identity | **Unverified** | No fresh Stripe operational evidence was obtained on 2026-11-01. |
| Active customer offers, prices, and Stripe Price IDs | **Unverified** | Canonical pack terms describe architecture; they do not prove published production offers. |
| Production webhook endpoint and delivery health | **Unverified** | No fresh Stripe or runtime observation was obtained. |
| Production financial activation state | **Unverified** | Migration and rollout documents do not prove current hosted activation. |
| Active subscription allowance terms | **Unverified** | The canonical manifest calls the Creator testing term provisional; no fresh production term evidence was obtained. |
| Active Forge-funded provider routes and pricing revisions | **Unverified** | No fresh canonical hosted read was obtained. |
| Current customer-credit balances or transactions | **Unverified and intentionally not collected** | Customer financial data is outside this documentation record. |

The repository does verify that Forge Credits, unified Test/Live financial
paths, and fail-closed financial activation are architectural requirements. It
does **not** verify that any production offer or financial route is active.

## Maintenance

Update this record when verified production pricing or financial activation
actually changes. Record the exact observed value, source or receipt, and
verification timestamp. Do not update it for ordinary code changes that leave
verified operational state unchanged, and do not store secrets or customer data
here.

## Isolated sandbox storage catalog — November 11, 2026

Verified by connected Stripe API reads and sandbox-only creation receipts at
21:32 UTC (16:32 America/New_York), with subsequent readback on the same day.
Account `acct_1Spw8m0v1TAfIsgZ`, Test mode only, now has the three current
storage add-ons at provisional USD $5/$10/$20 per month for 50/150/500 GiB.
See [exact identifiers and provider attributes](stripe-sandbox-storage-catalog-20261111.json)
and [local certification and boundaries](STRIPE_SANDBOX_STORAGE_CATALOG_CERTIFICATION_20261111.md).

The approved user-facing offer names retain “GB”; existing binary byte accounting
is unchanged. Source account `acct_1Spw8c1OSG3CCNl8` was read only; its Live/Test
catalog and historical purchases were not modified. No legacy offers were copied.
This observation establishes sandbox catalog availability only, not hosted
entitlement activation, genuine webhook delivery, or production release readiness.
