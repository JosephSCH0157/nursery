# Forge public pages and privacy review

1 January 2027 • Development only • Production HOLD

**Recommendation to Joseph Schramer** — Accept the copy and isolated controls for further review only. Withhold publication, YouTube expansion and compliance sign-off. The main unresolved obligation is timely deletion across immutable records, processors and backups. No production change or legal determination is included.

## Baseline and custody

Local refs and direct GitHub ls-remote matched on inspection.

| Ref | Commit | Scope |
| --- | --- | --- |
| main | bbafc93db6d02109264efbb75cada045f926c404 | Published public pages and owner channel status |
| codex/development | 1861edc237d90d15064741a062dd17216e1e5a21 | Existing development plus this uncommitted patch in the sole checkout |

Netlify project and deployment reads showed [6b35c48a454d100b9a06c745](https://app.netlify.com/projects/podcastersforge/deploys/6b35c48a454d100b9a06c745) current and ready. Site API independently confirmed the full main SHA and stop_builds=true. The first CLI read rejected Windows JSON quoting before the successful retry. The working [production record](../ops/PRODUCTION_CURRENT.md) documents the supervised 31 December release and subsequent HOLD, reconfirmed following hosted 475. This reconciles deployment with the hold. The working production and [billing](../billing/BILLING_CURRENT.md) records already had local edits and were left untouched. No inference that development UI or draft policies shipped. No branch transition, push, paid execution, hosted mutation, invitation, rollback or audit disposal.

The record reports three saved connections for two channels and no grants or uploads in that observation. No new account read was made. Development d211df07 already introduced channel removal and reread. Later settings work grouped the controls and retained owner/origin gating. This review extends that implementation.

## Findings and deliverables

| Finding | Disposition and files relative to apps/nursery |
| --- | --- |
| Overbroad availability, export and distribution | [Homepage draft](../../apps/nursery/public/forge-home.html) qualifies Hammer, Rumble, automated publishing, sign-in, workspace permission and owner-only management. External invitations stay held through ten completed and published founder-beta podcasts. This is a procedural milestone, not a newly automated counter or invitation authorization. |
| Missing notices and unsupported assurances | [Privacy draft](../../apps/nursery/public/privacy/index.html), [inventory and deadlines](INVENTORY.md), public/beta/index.html and thanks.html, src/routes/Signup.tsx and src/components/hearth/AiControlsPanel.tsx. Added application, embedded player and browser-key context and restored form focus outlines. Login already links both policies. No provider or deletion certification. |
| Commercial promises and rights | [Terms draft](../../apps/nursery/public/terms/index.html) keeps creator ownership and limited operational license, clarifies collaborator, recording, AI, publication and Test responsibilities and removes unsupported renewal, cancellation and refund language. Version labels identify drafts only. See [separate counsel register and acceptance design](LEGAL_REVIEW.md). |
| Implicit or ambiguous permission | src/lib/youtube-status.ts and src/routes/Subscriptions.tsx distinguish duplicate destinations. Explicit allow/revoke targets one internal destination and workspace with displayed confirmation, authenticated owner session, current grant revision and refreshed read. server/publishing/create-youtube-connection-handler.ts requires the existing admitted owner storage term on connect, refresh and grant requests. Missing state, missing revision, denied or conflicting receipt fails closed. Tongs independently requires destination ownership and workspace admin. Withdrawal remains reachable for a connection owner. |
| Google latency and misleading removal | server/publishing/youtube-connection-service.ts validates the local revoked connection and credential receipt before a bounded, redirect-rejecting Google revocation attempt. Refresh rejects inactive credentials. UI reports missing confirmation even on partial removal or failed reread, links Google and support and separates erasure. No durable remote retry or confirmed deletion. |
| Data aging and requests | server/publishing/youtube-retention.ts implements a clock and isolated review routine. It requests blocking and erasure through injected operations and requires zero counts across nine surfaces. It has no production adapter or scheduler. The inventory proposes daily review and a day-25 refresh margin. Neither is adopted or running. |
| Financial and historical integrity | No edits to financial logic, SQL migration tree, Tongs package, balances, pricing, activation or funding paths. No hosted before/after financial assertion. Source regression coverage and immutable trigger analysis only. |

## Database and release decisions

[Review SQL](youtube-review.sql) is a partial proposal outside the migration tree. Do not execute it directly. It proposes a restricted withdrawal queue, terminal connection IDs, append-only grant withdrawal, owner checks and a service-only generation ID projection. Current state RPC increments authorization revision and disables credentials. Existing effective-grant reads filter inactive connections. A shared connection therefore loses effective authority across workspaces. Persisted grant heads remain, other connections are independent and Google may invalidate related tokens. Reusing an old ID can revive old grants. A stale refresh failure can also overwrite a terminal state under the existing setter. The reviewed guard must be certified before relying on terminality. The current credential RPC in 20260828100000 lacks credential_generation_id required by the worker. Fixture success does not prove hosted compatibility. No previously dispatched request can be recalled by a later guard.

1. Owner must approve the withdrawal, retention and historical data model. The immutable-generation trigger in 20260827230000 prevents ordinary erasure. Do not disable triggers, delete journal entries or assume a digest or key rotation erases all copies. Separate provider payloads from minimal non-provider audit facts, inventory all historic references and copies, and agree a provider- and counsel-reviewed transition before drafting destructive SQL. No final historical deletion SQL is supplied because that decision and the copy inventory are unresolved.
2. After approval, complete the proposal with case intake for account closure, external withdrawal and support, backfill existing cases without resetting clocks, durable revocation outcomes, lease/retry and escalation, per-item observations, processor and restoration evidence and an authorized erasure interface. Revalidate owner at callback and dispatch and test direct Data API paths. Serialize grant changes and withdrawal, test deadlock recovery and duplicate consent. Require new connection IDs after withdrawal. Check refresh-induced revision changes against queued jobs, reconcile missing channels and paginate before declaring a complete refresh. Never use the settings list as an inventory.
3. Bind reviewConsent to scoped Tongs operations per consent. A supervisor must enumerate all records daily, supply the oldest item and last successful authorization, verify under existing refresh authority, fail closed on missing evidence, alert on overdue, incomplete or missed runs and reconcile every processor. Do not enable a schedule or spend under this order. Confirm the monitored support channel, backup operator and deadlines first.
4. Use [database operations](../database/DATABASE_OPERATIONS.md) for a reviewed shared tail, both lineages, CLI 2.84.2, frozen evidence, owner/ACL/RLS, negative tenant, contention, catalog, app and financial certification. No database certification, hosted apply, authenticated settings browser exercise, live Google withdrawal, backup restoration or erasure was performed. Independently approve any hosted action. Keep publication held for counsel, founder acceptance, exact-candidate CI and separate Git-backed release authority under AGENTS.md §5.

## Reproducible evidence

Final combined run on 1 January 2027 passed 287 of 287 tests in 70.07 seconds with zero failures, cancellations or skips. The earlier 229-test and 58-test runs and 21-test focused rerun overlap this count. Application diff whitespace check passed.

From apps/nursery, pnpm typecheck passed and pnpm build passed including production Vite output, Hearth budget and Hammer production checks. The last privacy text addition was verified in built bytes. node tests/public-privacy-browser.mjs passed five routes at 375 and 1280 pixels, checking source equality, overflow, headings and keyboard access to both policies. The initial import of @playwright/test failed before launch and was corrected to the installed playwright package. The fixture intercepted requests locally using public/_redirects. It does not emulate all Netlify behavior.

The isolated suites below cover route order, fragment targets, draft wording, daily and deadline boundaries, invalid grant, retained backup, missing proof, simulated erasure, duplicate and shared channels, authority receipts, failures, browser binding, admission, financial guards and Quench. Revoked jobs were denied before video, processing, thumbnail and caption dispatch, including revocation after token refresh. No real deletion is implied by a simulated zero count.

```powershell
pnpm exec tsx --test --test-concurrency=1 tests/public-privacy.test.mts tests/youtube-publishing-connection.test.mts tests/youtube-publication-authority.test.mts tests/youtube-publication-trigger.test.mts tests/beta-admission-foundation.test.mts tests/admission-enforcement-preparation.test.mts tests/henry-guide.test.mts tests/billing-interface.test.mts tests/billing-profile-authority.test.mts tests/credit-pack-purchase-authority.test.mts tests/credit-purchase-fulfillment.test.mts tests/quench-master.test.mts tests/anvil-whisper-runtime.test.mts
```

GitHub [PR Smoke](https://github.com/JosephSCH0157/nursery/actions/runs/53207503929) and [Database frozen evidence](https://github.com/JosephSCH0157/nursery/actions/runs/53207503814) succeeded for 1861edc2 only. No remote CI for this local patch. Run both on the exact authorized candidate before integration.
