# Platform owner entitlement verification and transition

Prepared 2026-12-30 UTC on codex/development from c60d15bbfafcafe0a939f6318f580de3cffe5cc8.
The implementation is 6468ef853df3034d131d4b9ab335418d7f05bd78.
[Business policy](../billing/FORGE_FINANCIAL_ARCHITECTURE.md) section 3.0
governs ordinary owner use. Production release remains held.

## Hosted observations

Read-only checks on wtvdjndyxegudufrompx found historical-v1 head
20261229193408. The authenticated owner's account is explicitly classified
owner and admitted. The operator registry, enabled testing principal,
workspace creator and membership records also agree. The operator RPC
restricts non-service callers to themselves. An unrelated SQL session's
false response is expected. Operator powers remain independently enforced
by financial mutation RPCs. No identity was seeded or role changed.

The active Creator subscription still supplies 5,368,709,120 bytes.
Tongs attributed 3,711,967,692 bytes across 2,013 retained objects, with
zero unknown sizes and zero unattributed objects. The existing one-time
Development/Test allowance expires at 2026-12-30 23:33:24.141 UTC.
The platform component expires too. Removing a personal requirement cannot
keep a closed platform budget active. No new provider call or financial
activation was made for this order.

## Code and coverage

| Surface | Decision and evidence |
| --- | --- |
| Tongs | The private admitted-owner predicate drives membership toolbox access, storage, quote routing and ASR. It leaves actual plan, Founder status, org roles and workspace access unchanged. Storage checks the workspace creator. Only the commercial quota comparison changes. |
| Hearth and Bar Stock | Shared owner execution keeps service-only identity, the existing dual financial check and route authorization. New dispatch rechecks admission, classification revision, principal revision and membership. Text, image, research and Runway retain their own execution and pricing gates. |
| Anvil | The service accepts a missing personal budget only with the explicit platform-owner RPC result. SQL independently verifies ownership at reservation and submission. The same platform lock, bounds, wholesale valuation, ambiguous holds and expiry apply. |
| Hammer | The shared quote path chooses owner funding before customer preference. A platform allocation must match the exact provider, SKU, route, currency, financial environment and workspace access. The platform budget must have a separately approved binding. Exact AssemblyAI activation, render leases and aggregate authorization remain mandatory. No new canary or provider was activated. |
| Quench and Bellows | Publication pins, publishing credentials, workspace authority and capture contracts remain unchanged. The storage check also covers attributed Bellows objects. No publishing or new Bellows behavior was exercised. |

The historical payer tag `owner_testing` is reused for zero-customer
reservations. Existing explicitly selected mandates retain their own scope.
A testing principal alone cannot create owner access. A stale personal
quote for the admitted owner must be reissued. The reservation and dispatch
guards reject commercial funding. Legacy AI credit spending remains disabled.
No new budget, personal dollar grant, revenue, entitlement history or price
was created. The new scope table is private with forced RLS, no API grants
and immutable bindings. Pausing the underlying platform budget prevents
new admissions. The deployment environment alone never selects Test or Live.

## Verification boundaries

* Supabase CLI 2.84.2 generated the single forward migration. Historical
  manifest verification passed all 414 entries, SHA-256
  `66a094037af456e95b34ec0ca3fb18bcc791d296fa6c2619af9639a87f7d7f40`.
  Database entrypoint checks passed.
* `node scripts/test-targeted-financial-enforcement.mjs` passed on isolated
  Linux PostgreSQL 17. It used synthetic identity, storage metadata and
  pricing inputs with no external service. Owner admission succeeded without
  subscription, customer credits or active personal ASR allocation. Two
  simulated objects accounted for 6,200,000,195 bytes. An ordinary admin
  was capped at zero without a plan and 5 GiB with a paid Creator receipt.
  Tests covered loss of authority, denied customer charges, an unbound
  allocation, wrong financial environment, ambiguous response holds,
  52,000 micros reserved, 350 journaled, 51,650 released, and one winner
  for two competing requests with one reservation left.
* Nursery typecheck passed. The focused suites passed 41 Anvil, storage
  and financial tests, 54 owner coordinator and Hearth tests, 24 Hammer
  history and persistence tests, and 67 Tongs recording, media, editing
  and visual routing tests. Twelve additional integration tests passed
  in the sandbox. The audio polish fixture's Windows physical file guard
  denied the sandbox path. It passed separately outside the sandbox with
  the guard intact, local generated media and mocked provider transport.
* The isolated Hammer retained-take test passed all three selections,
  replay, rollback, revision restoration, isolation and six mismatches.
  These tests do not establish end-to-end hosted Storage uploads,
  editing or paid execution without the subscription. Physical acceptance
  and the earlier release hold are unchanged.

## Coordinated decision and change window

Sole candidate `20261230022736_canonical_platform_owner_entitlements.sql`
has SHA-256 `79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8`.
Only the verified 470 predecessor is in scope. No decision on 469 or 470
extends to 471. Neither the source commit nor this report authorizes Apply.

1. Qualify repository inventory membership and exact bytes. Sections 5
   and 6 of DATABASE_OPERATIONS remain in force. A proposed exception
   limited to 471 would reuse the prior evidence only through verified
   470, compare actual dependencies, ACLs, ledger and storage invariants,
   and run the exact successor on isolated Linux in both privilege modes.
   A reconstruction may miss historical production conditions. Independent
   review, explicit owner acceptance, fresh recovery qualification and an
   exact one-use application approval are still required. No H444 restart.
2. Before Apply require a clean exact candidate, current H470 preflight,
   single-file CLI dry run, reviewed mechanism and unchanged protected
   data. Stop for any drift, unapproved grant, ambiguous result or
   additional pending migration. Verify history, function bodies, grants,
   triggers, RLS, zero seeded scope rows and preserved financial and media
   data after Apply. On failure hold further execution and inspect read-only.
   No automatic retry or restoration.
3. Keep commercial records intact. Verify the owner's capacity receipt,
   measured usage, disposable upload and registration, Hammer save/reopen
   and selection, and independent customer denials before any cancellation.
   Verify platform-only ASR under existing valid capacity. No automatic
   renewal. If capacity expires, separate explicit platform scope, period
   and exposure approval is necessary. No personal allowance is proposed.
   Bind only approved operational provider routes to approved platform
   allocations, leaving Live off. No additional spend is authorized here.
4. After replacement verification and owner approval, retire the Test
   subscription through its normal audited cancellation and webhook
   process. Let the personal ASR allocation expire, reconcile remaining
   obligations and retain every receipt, reservation and journal entry.
   Do not alter Florida Oranges or any existing recording.
