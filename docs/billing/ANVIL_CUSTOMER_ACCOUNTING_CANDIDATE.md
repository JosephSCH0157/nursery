# Anvil customer accounting candidate

Local implementation record, 2026-12-30. This is a forward candidate on top of 471. The production release hold remains in force. No hosted migration, spending, benefits, capacity settings, reporting transition or messages were authorized by this work.

## Operating contract

The existing fenced Stripe refresh commits a verified service period. The new trigger derives one pool per environment, subscription and end date. The initial positive paid period fixes the start. Later paid upgrades add a prorated difference. A smaller plan cannot reduce that period. A renewal gets its own grant. Old holds settle in their original pool. Test and Live share the same path. A missing, overlapping, reversed or unauthorized sponsor fails closed. A status-only balance projection cannot confer ASR.

No terms are seeded. Each approved plan and cadence requires a dated term, the complete period duration, an approved supplier ceiling and an existing matching platform budget. Studio requires an explicit workspace-to-subscription binding owned by the payer. Do not infer sponsorship from an editor's personal plan. There is no fall-through when a bound Studio expires. An individual uses the workspace they own. Henry limits and credit balances are independent. The canonical admitted platform owner retains the platform-only funding path.

Activation preparation must inventory existing paid periods and sponsor bindings. Review the intended term effective dates and prior use before any explicitly authorized catch-up through the same provisioning function. No historical backfill ran. No grants can be inferred from the worksheet.

The service verifies membership, admission, project, paid scope and normalized PCM before creating the operation. The database reserves 48 units per millisecond under the shared period lock. A submission event checks authority again, including its active session lease. Losing the race sends no provider request. The supplier journal and conservative exposure checks are independent of customer settlement. A failed or unknown submission releases customer duration. After provider success, the current Anvil generation acknowledges delivery using its own authenticated identity. Silence in a valid response counts. A stale response gets no acknowledgment. Recovery releases abandoned holds after 15 minutes on access or through the service recovery procedure. A submitted supplier expense remains subject to its own reconciliation.

Studio management can inspect workspace member and project usage. Editors receive their own details. Thresholds create durable per-recipient notice rows. Email is restricted to 90% and 100%. The offline sink tests eligibility and deduplication without sending. Production email integration and operational delivery monitoring remain outstanding.

## Reporting and Storage

The private observation triggers collect stage metadata from script revisions, workpiece commits, normalization, recognition, valuations, editing, rendering and Quench receipts. A release operation receipt alone cannot establish an external publish. Use source evidence for that claim. Uploaded payload bytes and normalized output size do not establish total network transfer. Worker elapsed time cannot establish billed CPU. Keep missing rates, unlinked script IDs, retries, unallocated invoices and other telemetry gaps explicit.

Use the operator-only projections with scoped exports and the offline functions in `scripts/lib/anvil-customer-accounting.mjs`. The recording inventory accounts for durable recording paths. A review row can represent an unfinished save. Compare generations, check canonical and retained references again and preserve every uncertain object. The inventory neither deletes media nor subtracts existing occupancy. The ordinary Storage capacity authority remains canonical.

For supplier review, normalize authentic provider totals through the existing OpenAI organization collector. Compare project, credential, interval, line item, model, requests and seconds. Review missing evidence and every discrepancy manually. Never assign aggregate costs to an individual operation without attribution evidence. No authenticated supplier invoice was obtained in these tests.

For an owner-designated Beta start, preview a reporting boundary with canonical Storage occupancy, unresolved exposure, reserved time and existing credits. Preserve the old period and compare balances. Confirmations arriving later belong to the original period. The preview does not change the database. Florida Oranges and Joe's subsequent episodes are opportunities for continuous observation. There is no episode-count gate. External Beta remains an owner decision.

## Proposed economics

All amounts below are monthly equivalents in USD after reserving 10% of discounted gross, estimated fees of 3.6% plus $0.30 per invoice and estimated recognition at $0.003 per minute. The residual must pay **all** remaining direct expenses.

| Plan | Minutes monthly / quarterly | Standard monthly | Standard quarterly | Founder monthly | Founder quarterly |
| --- | --- | ---: | ---: | ---: | ---: |
| Creator | 360 / 1,080 | 15.04 | 11.78 | 6.83 | 5.30 |
| Pro | 1,200 / 3,600 | 17.70 | 15.02 | 6.90 | 5.66 |
| Studio | 2,400 / 7,200 | 31.38 | 27.26 | 11.94 | 9.98 |

Gross monthly and quarterly inputs are $19/$45, $25/$65 and $45/$120, with 50% Founder scenarios and identical benefits. No offer is financially verified. Compare actual fees, supplier costs, included credit use, Henry, Storage, transfer, worker and other direct costs at full utilization. Evaluate future included credits first for shortfalls. Existing obligations are unchanged.

## Linux media observations

The offline capacity runner used the existing bounded-470 image, one CPU, 512 MiB, no external network and 53 synthetic 1.2-second WAV segments per stream. The first three cycles were synchronized. Remaining cycles were staggered. Unauthorized requests were rejected. Latency covers successful conversions only.

| Streams | Processed | Rejected | Rejected after staggering | p95 ms |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 53 | 0 | 0 | 89 |
| 2 | 103 | 3 | 0 | 74 |
| 3 | 112 | 47 | 41 | 80 |

The first attempt stopped at the explicit concurrency rejection. The repeat counted that response as overload. These short isolated tests do not measure end-to-end provider latency or guarantee an admission level. Two synchronized streams already show losses. Keep capacity inactive pending representative sustained tests, including live capture continuity, and use the proposed 25% headroom when interpreting those results.

## Verification and outstanding evidence

The exact LF migration candidate has SHA-256 `5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22`. The targeted runner uses the immutable Git tree at `384ab3e8c56384144b5c0083f7582a04d37df024`, the canonical B1 baseline and the shared tail through 471. It validates the lineage and applies only the candidate next with CLI 2.84.2 on isolated Linux. No historical bootstrap, private acquisition material or hosted connection is involved.

- `scripts/test-anvil-customer-linux.mjs` exercises permissive and restrictive defaults. It checks grants, authenticated role contexts, Hammer retained-take selection, editorial restoration, paid period issuance, competing reservations, ambiguous release, deduplication, acknowledgment and delayed settlement. Synthetic paid invoices use the fenced subscription refresh RPCs. Time shifts are confined to the disposable fixtures. Two independent connections compete for 1,000 ms. The winner of two 800 ms submissions holds 800 ms. After its ambiguous result, two 500 ms requests can settle exactly 1,000 ms. No extra millisecond fits.
- The paid Storage fixture checks that two 26,392-byte durable objects count as 52,784 bytes even when one lacks a committed file row. Earlier setup without the paid Storage receipt was rejected. No capacity check was disabled. The test uses transactional fixture metadata and does not modify customer media.
- The first isolated predecessor attempt lacked its required Luna fixture. The runner now supplies the existing disposable B1-only fixture at its proper migration boundary. A stale period test originally reused the old lookup for a new request. It now explicitly proves denial of that stale authority before reading the new period.
- `apps/nursery/tests/anvil-owner-cost-asr.test.mts`, `anvil-whisper-runtime.test.mts` and `subscription-lifecycle.test.mts` cover 67 cases with controlled external services. The Anvil recorder, bridge and lease suites exercise 173 cases. Both applications have TypeScript checks. The eight offline accounting tests run with `node --test scripts/test-anvil-customer-accounting.mjs`.
- `scripts/test-anvil-customer-capacity.mjs` measures authenticated isolated worker conversions. It exercises no Stripe or transcription provider. The worker measurements and recorder tests were separate. A simultaneous end-to-end run with real browser capture, timing, handoff and independent customer sessions is still unverified. Direct SQL role checks do not establish deployed PostgREST behavior.
- No production coverage is claimed for the wider status-based balance projection. The ASR path independently requires the matching financial environment and actual paid period. No communication was sent. The notification test sink and aggregate reconciliation helpers have no scheduled delivery or billing authority.
- `scripts/test-anvil-recording-continuity.mjs` runs the real recognition bridge and session lease in two separate headless browser contexts. Synthetic audio feeds a separate MediaRecorder in each context. A controlled exhaustion response stops recognition, shows the Timed or Manual warning and leaves the audio track live. The independent captures grew from 7 to 18 and 7 to 17 nonempty chunks after the warning. This isolates recognition shutdown from recording. It uses simulated authentication and no supplier connection.
