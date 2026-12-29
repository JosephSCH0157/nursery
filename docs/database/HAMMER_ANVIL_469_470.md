# Hammer and Anvil ordered review package

2026-12-29 • Inspection only • Apply held

Use DATABASE_OPERATIONS.md sections 3, 6 and 10. The code and SQL payload at
139ced889945745984fdcdad8a35c402839d90a8 targets project wtvdjndyxegudufrompx.
The review must also bind the final tooling commit. No general executor is supplied.

| Installed predecessor | Sole next migration | Git and checkout SHA-256 |
| --- | --- | --- |
| historical-v1 468 through 20261211234322 | 20261229180953_hammer_retained_take_selection.sql | 7190a0474e485aef26ff1902b3baba9a8ae224ecc9679371c0e89e8bb73b0579 |
| verified 469 through 20261229180953 | 20261229193408_anvil_asr_reservation_settlement.sql | eef141d9b28d586993e5cb0e87862c94db0770c5bbacfcfd4e12ab033d25c2d4 |

Hammer depends on existing episode, retained take, verification, adoption,
canonical recording and revision authority. ASR uses existing budgets, revisions,
operations, attempts, events and valuations. Its ordering after Hammer follows
shared history. Neither directly calls Luna. Plain schema-only startup omits
the lived-in Hearth revision 3 policy and pricing inputs required by 20261104143249.
The existing disposable Luna authority fixture passed both provider-alignment
privilege modes with 16,645 objects and catalog SHA-256
cce7c7ddf74122ee404b21d87020677541e5c2574d31030d10879c7469b043b4.
That result ends at provider alignment. Never seed these fixtures into hosted H.

## Decision and stop conditions

Review both exact stages together after genuine H upgrade evidence and an
independently reviewed current-tail H/B1 catalog, ACL, RLS and execution
contract are available for both privilege modes. Seek an existing qualified
H468 predecessor first. No H444 restart, history fabrication or restore.
The owner authorized both changes subject to these conditions. The review
must bind each version, digest, predecessor, candidate, project, distinct
unconsumed change window, qualified recovery and exact operator authorization.
No tokens have been issued. Dashboard evidence expires 24 hours after inspection.
Recheck freshness per stage and never reuse a consumed approval reference.
Database backup excludes Storage bodies. Whole-database recovery would affect
unrelated transactions and requires separate owner authorization.

Run the read-only inspection on the owner workstation with CLI 2.84.2.
Keep all outputs under private custody. Each invocation retains a restricted
migration-only CLI workdir with configuration and password-free link metadata.

```powershell
./scripts/invoke-hammer-anvil-inspection.ps1 -Stage 469 -Action Preflight
```

After an independently certified 469 application, use 469 PostVerify with
-ExpectedProtectedSha256 from preflight. Require a successful reviewed 469
receipt before the 470 Preflight and compare the same digest again through
470 PostVerify. The inspector checks the exact history, selected grants, RLS,
and a digest of recording, editorial and financial tables. It cannot certify
full catalog parity, approval custody or runtime behavior. Apply always stops.
On any unexpected version, changed digest, denied check or ambiguous commit,
stop, preserve evidence, inspect history and reconcile before proceeding.
No blind retry, automatic rollback, or restoration. Use only disposable
recordings for hosted behavior checks. Leave both Florida Oranges takes intact.

## Local operational evidence

Synthetic WebM/Opus, one minute per rate, one CPU, 1 GiB, 256 PIDs.
Dedicated mode FORGE_FFMPEG_ASR_ONLY=1 allows one authenticated WAV conversion
at a time, 110 per minute, 512 KiB in, two seconds, 192 KiB out, ten-second timeout.
Keep a separate loopback process and credential. Leave general worker limits intact.

| Accepted | Audio ms | Median / p95 / max ms | CPU seconds | Peak sampled bytes |
| --- | ---: | --- | ---: | ---: |
| 33/33 | 1800 | 94 / 135 / 146 | 4.176 | 38154240 |
| 50/50 | 1200 | 87 / 124 / 159 | 5.576 | 44318720 |
| 86/86 | 700 | 77 / 143 / 209 | 8.609 | 46202880 |

Peak in flight was one with no worker queue. A three-request burst returned
one success and two 429s, then the next request succeeded. Anvil retains at
most two waiting speech chunks and drops older unsent speech under overload.
Recording is independent. These measurements exclude provider latency.

The disposable settlement test reserved 52,000 micros, journaled 350 and
released 51,650. No provider charge occurred. Keep activation held through
installation and verification. Recheck model pricing and bounds at activation.
Only the approved owner Test/development overlapping $1 lifetime limit for
24 hours is in scope, with zero prompt, no renewal and no customer credits.
