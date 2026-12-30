# Anvil customer accounting · 472 only

**Applied and verified on 2026-12-30 UTC. The window is spent. Production release remains on HOLD.** The owner adopted the targeted amendment to Database Operations §§3 and 6 exclusively for this migration.

| Binding | Value |
| --- | --- |
| Project | `wtvdjndyxegudufrompx` |
| Verified predecessor | historical-v1, exact 471 entries through `20261230022736` |
| Only applied file | [20261230112521_anvil_customer_accounting.sql](../../supabase/migrations/20261230112521_anvil_customer_accounting.sql) |
| SHA-256 | `5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22` |
| One use | `APPLY-ANVIL-472-5af0f120` |
| Tested implementation | `15a49ae56b1dc10bd4c09d42aa8266399ba738f7` |
| Applied candidate | `67a5f746b80499a26d007a9bb06360330cb278a0` on codex/development |
| Procedure | [PowerShell entry](../../scripts/invoke-anvil-472-release.ps1), [prefix](../../scripts/prepare-anvil-472-prefix.mjs), [gate](../../scripts/verify-anvil-472-release.mjs) |

## Verified outcome

The first local preflight stopped on missing receipt persistence, then the original canonical inventory omitted 472. The next preflight stopped at the linked fingerprint difference described below. Both superseded identities were preserved. Joe authorized each revised binding explicitly. The independent reviewer approved the reconciled candidate for 472 only. No earlier attempt consumed the window.

The signed-in production dashboard showed the December 30 physical backup at 06:35:51 UTC. Codex captured it at 15:35:59 UTC. The screenshot, recovery record, exact decision, reviewer evidence, comparisons and operational receipts remain private. No restore occurred. Storage bodies are outside the database backup.

At 15:54:45 UTC the historical marker, 471-entry prefix, protected state, account controls and one-file dry run passed. The repeated checks passed before consuming the authorization at 15:56:52. Automatic postflight verified 472 at 15:58:43. A second governed PostVerify after the probes matched the same protected digest `087115c6e1e306a37e9b39493d63f6fea3a65199a6fdc5133ef2aff074818d55`. That comparison covers selected recording, project, financial, subscription, membership and accounting rows and Storage object metadata. It does not inspect media bodies. The successor fingerprint matched and all nine new tables were empty at both postflights.

| Check | Observed result |
| --- | --- |
| Hosted database roles | Two disposable authenticated identities exercised the RPCs. Direct hold and Hammer wholesale reads were denied, customer funding omitted wholesale fields and an unrelated workspace was denied. Verified RLS and privilege metadata. No browser or deployed API claim. |
| Subscription and owner | Test service refresh and replay produced one period each for the current and next quarterly cycle. Joe resolved to platform funding without an account budget. No Stripe call, provider request, charge or permanent benefit. |
| Shared reservations | In one explicitly rolled-back transaction, 800 ms held out of 1,000. A competing 800 ms failed, 200 ms fit, and repeated release left zero held and used. The outer rollback discarded synthetic identities, terms, sponsorship, capacity and operations. |
| Concurrency | Two independent hosted sessions executed the funding guard on the platform budget row with a bounded lock timeout. One acquired and one blocked. The shared-period race across two simultaneous members was exercised in the two Linux modes. The hosted shared-period fixture was deliberately uncommitted, so another session could not see it. |
| Regression | Five release checks, eight accounting cases, 67 ASR and subscription cases and the frozen inventory regression passed. The corrected hosted gate rejects both inactive B1 digests. |

Independent review covered the source, gate and reported outcomes. The reviewer did not access private receipts or repeat hosted actions.

Remaining work includes deployed API and client acceptance under separate authority, actual supplier reconciliation and full-cost economics, final allocation approval, notification delivery and measured sustainable worker capacity. No commercial activation, infrastructure purchase, additional spending, Beta transition or general deployment was performed.

## Original decision template (spent)

> I approve the identified release commit, the exact SHA-256 above, and the 472-only targeted amendment. I accept that a disposable reconstruction can differ from historical production. I authorize fresh recovery qualification, hosted preflight, one application of APPLY-ANVIL-472-5af0f120 on wtvdjndyxegudufrompx and mandatory post-verification only if all checks pass. Joe retains recovery and restore authority. A full restore could roll back unrelated transactions and backups exclude Storage bodies. No restore is authorized. Stop on any unexplained discrepancy or uncertain dispatch.

This decision leaves all financial activation, spending, backfills, outbound delivery, Beta transitions, deployments and the production hold unchanged. No historical acquisition material is needed. Never use an earlier stage's authorization.

## Independent review of the seven phases

| Phase | Evidence and disposition |
| --- | --- |
| 1. Policy and unit economics | Separate Henry and Anvil budgets. Model 360 / 1,200 / 2,400 monthly minutes and triple at quarterly renewal. Founder benefits match. [Cost worksheet](../billing/ANVIL_CUSTOMER_ACCOUNTING_CANDIDATE.md) shows remaining cost headroom, not an established 10% margin. No approved commercial terms. |
| 2. Wholesale confidentiality | Funding and Hammer projections restrict fields. Direct grants, RPC execution and RLS tested in both modes. Hosted PostgREST behavior remains to be checked separately. |
| 3. Admission and dispatch | Recheck workspace role, payer, project, current Test/Live scope, paid evidence, session and budget. Preserve the admitted owner's independent route. The pre-472 server fallback is confined to a verified owner. |
| 4. Lifecycle and usage | Fenced refresh, duplicate invoices, upgrades, renewal and expiration tested. Concurrent members reserve shared duration before dispatch. Acknowledged usable results settle once. Unknown outcomes preserve supplier exposure. Usage appears in Subscriptions and Anvil. In-app thresholds are 75/90/100. Email eligibility at 90/100 is exercised with an offline sink. Actual transport and monitoring remain outstanding. |
| 5. Storage | Durable abandoned objects remain counted. Unfinished saves and uncertain generations require review. No deletion or occupancy reset. |
| 6. Financial verification and reporting | Two authenticated SQL identities and independent browser recorder tests. Reporting separates environments and attributes late charges to the original period. No Beta switch. Review genuine invoices manually before external Beta and automate matching before launch. Observe genuine productions as available, without an episode-count condition. |
| 7. Capacity and continuity | Bounded queue, explicit confirmation within 60 seconds, no audio queued. Synthetic capture continued through exhaustion. Linux worker conversions showed loss with two synchronized streams. No admission limit established. Measure representative loads with proposed 25% headroom before recommending a limit. External Beta remains Joe's decision. |

## Evidence and historical operating sequence (do not replay)

1. Review the [paired results](certification/anvil-472-targeted.json) and [runner](../../scripts/test-anvil-customer-linux.mjs) against the tested implementation. CLI 2.84.2, B1 with 58 installed versions before and 59 after. Both lanes require identical full catalog entries, 17,175 before and 17,367 after, 209 new or changed entries, zero removals, successful functional checks and four verified container removals per lane. These checks establish generated B1 behavior. They cannot establish the actual hosted predecessor or reproduce every historical condition.
2. Use a quiet window with writes quiesced. Confirm application compatibility with narrowed customer responses and the existing owner route. Use an owner-only directory under `.git/forge-private-evidence/anvil-472`. Never commit private receipts. The common identity fields are candidate, projectRef, version, migrationSha256 and window, all strings. An independent reviewer must issue `independent-<candidate>.json` with identity, reviewer `/root/linux_review`, reviewedAt, verdict `APPROVED_472_ONLY` and the canonical proofSha256. Record the actual owner decision in `<window>-owner.json` with identity, owner Joe, approvedAt and decision `APPROVE_TARGETED_472_ONLY`. The decision is valid for 24 hours. Never synthesize approval.
3. Qualify new dashboard evidence under the existing v1 recovery policy. Preserve dashboard.png, recovery.json and custody.json. Bind the recovery approval reference to the window followed by a colon and the complete migration hash. Both recovery roles are Joe. The inspection must be within 24 hours, backup within 48 hours. Custody records observedAt matching verified_at, imageSha256, storageBodiesExcluded true and restoreAuthorized false.
4. Only after approval, invoke the named entry with `-Stage 472 -Candidate <reviewed HEAD> -Action Preflight`. Require managed credentials, pinned CLI and project, historical marker, every prior version, exact dependency projection, owner/Test controls, protected row digest including Storage metadata, no waiting locks and precisely one file in the dry run. Review the private preflight receipt. Resolve any differences before proceeding. The receipt is exclusive and valid for one hour.
5. In the same window use the same entry and identity with `-Action Apply -Authorization APPLY-ANVIL-472-5af0f120`. It repeats checks and revalidates staged files before exclusively claiming the window. The migration changes RPCs, grants and observation triggers immediately. No terms, sponsors, periods, sessions, capacity, reporting boundary or allowance is seeded.
6. Automatic postflight requires exact history through 472, successor projection including functions, ACLs, RLS and triggers, unchanged protected data, owner/Test controls, no wholesale column access and all nine new tables empty. Preserve the verified receipt. If dispatch or verification is uncertain, freeze further writes and use only the read-only `-Action PostVerify` to reconcile a consumed window. Never replay or repair history. A forward correction requires a separate decision. No restoration, H444 reopening or general release.

## Linked fingerprint reconciliation · 2026-12-30

The original entry stopped before dispatch. The canonical inventory now pins exactly 472. The linked predecessor had 1,269 projected entries compared with 1,254 in B1. Of those, 1,253 entries matched byte for byte. The only function difference was eight carriage returns in the body of `has_workspace_role(uuid,text[])`. After CRLF normalization the complete function definition matched. All fifteen additional policies were `forge_account_admission_required_v1`, restrictive for ALL on authenticated with both USING and WITH CHECK enforcing `tongs.current_request_is_admitted()`. Test mode and the admitted platform owner were verified separately.

The [offline projection](../../scripts/lib/anvil-472-historical-projection.sql) replaces only the final SELECT of the isolated surface query. It models these exact additions and the historical body encoding in memory. It never runs against the hosted project. Both generated lanes reproduced the observed linked digest before 472 and agreed on the predicted digest after 472.

| Linked state | Required unmodified query SHA-256 |
| --- | --- |
| 471 | `6afb685073a3b121a17cfa1b15bb73fb74adc917b64c1401d7bb46b3328c7114` |
| 472 | `138b762f164d68bf2744129b2c23c725036c1227a19b8fd130a198885b89271b` |

The hosted query itself is unchanged. Both pins require the admission policies to remain in place. The B1 proof, SQL and application are unchanged. The revised mechanism received independent review and exact owner binding before use.
