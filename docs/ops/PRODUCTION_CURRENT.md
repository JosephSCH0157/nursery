# Forge Production Current State

Status: **Current operational record**

Deployment review **2026-12-10 15:07:23 EST (America/New_York)**

### Hosted database update, 2026-12-30

The [471 owner transition](../database/PLATFORM_OWNER_471.md) advanced
historical-v1 from 470 to 471, head `20261230022736`. Mandatory postflight
passed. [Test financial changes](../billing/BILLING_CURRENT.md) followed.
No application deployment, Live activation or change to the release hold.

### Hosted database update, 2026-12-29

The [ordered Hammer and Anvil stages](../database/HAMMER_ANVIL_469_470.md)
advanced historical-v1 from 468 to 470. Both post-verifications passed.
Application verification ran on localhost. The production release hold
remains in force. No Netlify deployment, build reactivation or Live financial
activation occurred as part of this change.

This record reports verified production deployment state. Deployment policy is
defined by [`../../AGENTS.md`](../../AGENTS.md#production-deployment-policy-canonical);
this file cannot authorize a deployment or change that policy.

## 2026-12-21 UTC · Scoped Supabase Edge Function alignment

Only two functions were deployed from local main at
`5d47511d089cb0856cf11be5522030a90487803b`. Hosted readback confirmed
active status, unchanged gateway JWT settings and matching bundled sources.

| Function | Hosted ID | Version | Gateway JWT |
| --- | --- | --- | --- |
| create-checkout-session | `9a6316a7-1692-44eb-ae39-207360cd7e7a` | 34 → 35 | On |
| stripe-webhook | `86d1c75c-e5e6-4a59-bf49-488566d3cb36` | 37 → 38 | Off, Stripe signature required |

The Test checkout and webhook results are recorded in
[Billing Current](../billing/BILLING_CURRENT.md). No schema, Netlify,
automatic build or Live activation change was made. The application release
hold continues. The following Netlify evidence retains its original dates.

## Evidence boundary

The 2026-12-10 review read the Netlify site API at
`2026-12-10T20:07:23.570Z`. It confirmed the published deployment metadata and
the production build hold below. No deployment or provider configuration was
changed. No fresh production HTTP, DNS, hosted database, or financial activation
inspection was performed; published metadata does not independently prove
runtime behavior. The earlier repository and release observations remain dated
historical evidence below.

## Verified repository facts

| Fact | Evidence | Verified |
| --- | --- | --- |
| Production releases must be Git-backed deployments triggered from `main`; manual production deploys are prohibited. | [`../../AGENTS.md`](../../AGENTS.md#production-deployment-policy-canonical) at commit `454e1bbfa0cc397403c9dce973316cd6cd954a3e` | 2026-11-01 repository review |
| Checked-in Netlify intent builds from the repository root with `pnpm install && pnpm build`, publishes `apps/nursery/dist`, and uses `apps/nursery/netlify/functions`. | [`../../netlify.toml`](../../netlify.toml) at commit `454e1bbfa0cc397403c9dce973316cd6cd954a3e` | 2026-11-01 repository review; intended configuration only |

## Current operational values

| Operational value | State | Evidence and verification |
| --- | --- | --- |
| Production hostname | `https://podcastersforge.com`; current HTTP behavior **Unverified** | The previous HTTP observation is retained in the historical release evidence below; it was not repeated on 2026-12-10. |
| DNS target | **Unverified** | No fresh DNS inspection was performed. |
| Netlify production site identity | **Verified**: `podcastersforge`, site `d5c7485d-35eb-4c66-b22d-410b09b38a73` | Netlify site receipt at the review time; account identity was not independently recertified. |
| Currently published deployment ID | **Verified**: `6b15290b5ecf12a1e95a2e55` | Netlify site API `published_deploy.id` at the review time; [deployment receipt](https://app.netlify.com/sites/d5c7485d-35eb-4c66-b22d-410b09b38a73/deploys/6b15290b5ecf12a1e95a2e55). |
| Published deployment Git commit | **Verified metadata**: `3b17ab6af48d2fd951edcdc556d42b777a3f4acf` | Exact Netlify `published_deploy.commit_ref`; current runtime behavior was not independently rechecked. |
| Deployment branch and context | **Verified metadata**: `main`, `production`, `manual_deploy: false` | Netlify site API `published_deploy` at the review time; not a fresh end-to-end integration test. |
| Production readiness/published status and publish time | **Verified metadata**: `ready`, published at `2026-12-06T09:23:07.100Z` (2026-12-06 04:23:07 EST) | Netlify site API identified this deployment as currently published at the review time. |
| Automatic production builds | **Stopped**: `build_settings.stop_builds: true` | Read-only Netlify site API observation at `2026-12-10T20:07:23.570Z`; the owner's release hold remains in effect. |
| Hosted database lineage and migration head | **Unverified** | No fresh canonical hosted read was obtained. |
| Production financial activation | **Unverified** | See [`../billing/BILLING_CURRENT.md`](../billing/BILLING_CURRENT.md). |

Source integration does not authorize release. The Daybreak remediation commits
on `main` have not replaced the published production commit above. Hosted
migrations, production deployment, Live financial activation, and external
spending remain separately held. No historical certification was initiated.

## Historical release evidence — original recording download (2026-12-02)

- Owner-authorized [PR #93](https://github.com/JosephSCH0157/nursery/pull/93)
  merged as [commit `05f8812a`](https://github.com/JosephSCH0157/nursery/commit/05f8812a04eef309a230ab501a7da30ada232ab6).
- [Netlify deployment receipt](https://app.netlify.com/sites/d5c7485d-35eb-4c66-b22d-410b09b38a73/deploys/6b10bf7b41cdf725ec98df7f)
  and [immutable deployment URL](https://6b10bf7b41cdf725ec98df7f--podcastersforge.netlify.app/).
- The production and immutable root responses both returned HTTP 200, 1,079
  bytes, SHA-256 `0490abc2bfc2404f9c5637924903bc557d450255c4ad318da5f33b3313487b75`.
  The production recording-download endpoint returned HTTP 401 without credentials.
  These read-only checks ran at `2026-12-03T01:06:35Z`; authenticated production
  download was not repeated. Florida Oranges acceptance ran before release.
- [Exact-head CI](https://github.com/JosephSCH0157/nursery/actions/runs/47005749379)
  passed all 14 required jobs on `6f7f0b940b1666318d21e0854f8af72e7d128918`.
  This release introduced no database migration or financial activation change.
- Previous published deployment: `6afda8b712363dd68fa9e528`, commit
  `891cf6e65d267fd7745db79659b6aa5b900e8309`.

Historical evidence in
[`../releases/forge-v1.2.12-hearth-auth-context-diagnosis-2026-09-03.md`](../releases/forge-v1.2.12-hearth-auth-context-diagnosis-2026-09-03.md)
records a Netlify deployment observed on 2026-09-03. It is retained as
historical evidence and is not evidence of current production state.

## Maintenance

Update this record when an actual production deployment changes verified
operational state. Cite the immutable deployment ID, exact Git commit,
ready/published result, and verification timestamp. Ordinary code or
documentation changes that do not change verified production state do not
require an update.
