# Henry 474 · owner review and decision record

Prepared 2026-12-31 for `codex/development`. Development candidate only. Production **HOLD**. No hosted change, request, reconciliation, activation, deployment or release follows from this record. The handoff supplies the exact final Git head, independent decisions and CI run so the commit does not have to contain its own hash.

## What failed

The Forge supplier identity is **support@podcastersforge.com**, Black Anvil Studios → Podcaster's Forge. Personal ChatGPT and Codex sign-in is separate. In the [project error report](https://platform.openai.com/analytics/api-errors?models=gpt-5-mini), the 16:30 UTC ForgeAI 404 on December 31 coincided with the only attempt. The project allowed available models, but the organization showed the old model unavailable at Launch. OpenAI [shut down the alias and snapshot on December 11](https://developers.openai.com/api/docs/deprecations). This explains why model metadata and a healthy Forge eligibility check did not produce an answer.

The last verified Development/Test record was paused revision 3 at 16:32:04 UTC. The first operation remained `submission_unknown` with no valuation or supplier reference. Zero aggregate tokens observed for that model do not prove a zero invoice line. Keep **$0.005120 reserved**, one attempt consumed, nine unused and blocked, $0.051200 aggregate, $0.005120 individual limit. No reset, borrowing, auto-renewal or extension beyond 2027-01-01 16:11:58.704 UTC. Recheck the journal and deadline before any later decision.

## Dependency trace and replacement

The immutable [473 migration](../../supabase/migrations/20261231091702_henry_operating_authority.sql) used the operating budget SKU as a model check, pinned both attempt identifiers, derived the ceiling from 16,384 input and 512 output, and read the rates from one terms row per budget. The original rates were $0.25, $0.025 and $2 per million ordinary input, cached input and output tokens. A database change is needed to remove this authorization path, support immutable successors on the same budget, recheck before dispatch and isolate historical settlement. The old SKU remains historical metadata.

At the [original development revision](https://github.com/JosephSCH0157/nursery/tree/d1d2feb233223bf08f7bdb142b843811b91ccbdc/apps/nursery/server/henry), `conversation.ts` built a fixed mini request with minimal reasoning, 512 output tokens, default tier and a 12,000-byte limit. `guide-service.ts` accepted a mini pattern, duplicated pricing, limits and the hold, and treated financial eligibility as availability. `rehearsal.ts` validated those terms and ten deterministic slots. Tests, old runbooks and the original Linux harness describe the earlier contract. They are not replacement authority.

[Migration 474](../../supabase/migrations/20261231164803_henry_governed_model_configuration.sql) extends Henry terms under the existing owner budget, revision and cost journal. Terms keep mode and customer limit. Legacy rates stay with legacy operations. Forced-RLS, postgres-owned model versions bind the supplier, exact request and response IDs, credential digest, Henry budget, dates, mode, runtime, supported contract, tier, reasoning, rates, token caps and evidence. Operator decisions append in budget order. No direct table access for public, anonymous, authenticated or service roles. The operator must be recorded in platform operators. No approval or authority is seeded.

1. Status checks admission, workspace role, episode, canonical owner or current paid eligibility, mode, environment, budget revision, overlap, spending controls, time, configuration, outstanding obligations and limits. Only a verified version can serve ordinary questions.
2. The server reads approved configuration and builds the restricted repository-grounded request. No model selector, fallback key, client override, credits or Anvil funding. `HENRY_AI_ENABLED`, `HENRY_REHEARSAL_STARTED_AT`, `HENRY_BUDGET_ID` and `HENRY_OPENAI_API_KEY` can narrow eligibility only. The real adapter remains owner-only Development/Test.
3. Reservation locks the budget and binds the body fingerprint, operation, role, terms and version. Only one unresolved Henry operation is admitted per budget. After journal and identity revalidation, locked dispatch rechecks authority and consumes the reservation once. An unsent authorization may be closed at zero. Lost acknowledgments and submitted operations cannot use this path.
4. `henry_settle` values verified supplier evidence from the original snapshot even after suspension or replacement. Deduct cached reads from ordinary input. Reasoning is included in output. Round up once to micro-USD. Refusals and unusable answers still cost money when usage is verified. Invalid or incomplete evidence stays held for authorized reconciliation. Responses cannot be valued twice across versions. Legacy `henry_finish` accepts only v1 operations. No old authorization RPC remains callable by the service.
5. The UI requires positive verification. Local help, temporary suspension or outage, unavailable configuration and excluded accounts have distinct messages. Fixed diagnostic codes for credentials, project permission, model, timeout, throttling, financial denial, unsupported results and ambiguous settlement remain server-side. No provider error body, repository index, supplier pricing or credential is returned. An earlier successful probe is evidence of prior operation, not continuous uptime.

## Model evaluation

Project observations come from the Forge project selector and [organization limits](https://platform.openai.com/settings/organization/limits) in this investigation. A listing, project permission and an authentic generation are separate facts. All estimates assume ordinary synchronous text Responses, no tools or regional uplifts, 16,384 input and 512 total output including reasoning. No real latency or quality benchmark was run.

| Candidate | Project and lifecycle | USD per million input / cached / output | Maximum per request | Fit |
| --- | --- | --- | --- | --- |
| [GPT-5.6 Luna](https://developers.openai.com/api/docs/models/gpt-5.6-luna) | Listed and allowed, no shutdown found | 0.20 / 0.02 / 1.20 | $0.003892 | Primary proposal for short grounded explanations and clarifying questions. 1.05M context, 128K output. |
| [GPT-5.4 nano](https://developers.openai.com/api/docs/models/gpt-5.4-nano) | Listed and allowed, shutdown April 1, 2027 | 0.20 / 0.02 / 1.25 | $0.003917 | Efficient for straightforward retrieval. Short lifecycle and older caching contract. |
| [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | Listed and allowed, no shutdown found | 0.75 / 0.075 / 4.50 | $0.014592 | More room for complex reasoning but exceeds this cap. Both 5.4 choices have 400K context and 128K output. |
| [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) | Documented, project listing and permission unconfirmed in this review | 0.10 / 0.01 / 0.50 | $0.001895 | Lower published cost, 1.05M context, 128K output. Reconsider after project verification. |

These models document Responses, structured output and reasoning. A compact model with effort `none` should limit delay for interactive help. Multi-step reasoning and personality remain acceptance questions. The existing 18-second timeout is a bound, not measured latency. The 5.4 prices are economic comparisons only. Their older cache behavior does not qualify them for this exact adapter.

The primary proposal uses `gpt-5.6-luna` for both identifiers, default tier, `responses.strict-text.v1`, effort `none`, strict JSON, no tools, no stored response and no automatic retry. Recheck the [shutdown table](https://developers.openai.com/api/docs/deprecations), [pricing](https://developers.openai.com/api/docs/pricing) and exact project policy before approval. The [prompt cache guide](https://developers.openai.com/api/docs/guides/prompt-caching) specifies separate write rates for 5.6 and later. The contract requires explicit mode with no breakpoints, preventing cache writes. Missing zero-write evidence, new billing categories or mismatched usage must halt progression. Price any actual discrepancy separately. Do not quietly use this contract for another tariff.

The rate tuple in micro-USD per million is (200000, 20000, 1200000). Ceiling = ceil((16384 × 200000 + 512 × 1200000) / 1000000) = **3,892 micro-USD**. Nine maximum requests cost **$0.035028**. Including the unresolved first hold conservatively totals **$0.040148**, leaving **$0.011052** under the cap. That difference grants no additional slots. None can execute while paused or unreconciled.

## Certification and migration-only decision

| Evidence | Exact value |
| --- | --- |
| 473 predecessor source | `d1d2feb233223bf08f7bdb142b843811b91ccbdc` |
| Final SQL commit | `69d349564a5f3d6cde4f5cf365c06f15c6fbd00a` |
| Migration file | `20261231164803_henry_governed_model_configuration.sql` |
| 474 SHA-256 | `6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f` |
| Catalog assertions | `5db0ea897b571b437dbed602412f9d6dfa41bf8c` |
| Application and regression commit | `6c8c0794447648ce4391b53138380b1932e8eaf1` |
| Unchanged 472 SHA-256 | `5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22` |
| Unchanged 473 SHA-256 | `86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b` |
| Anvil projection unchanged | `4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825` |
| Henry before | `183:1:3:2a7ba34d5f9eb33bde77c7c4f017d7ad50084a942bd14f0f05de29cfcba0f072` |
| Henry after | `259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d` |
| Isolated predecessor, 17,388 entries | `0b5ea58e24d2f61b509a867831861fdfcbc806f26ebc74ab87a2384fbb662965` |
| Isolated successor, 17,453 entries | `0b859a63615b5c35fead6d5cfed41fe1dad03a975cdb3e347b90c61a364fe7a0` |
| 68 changed or added entries | `2f80858082953a2898c9e4586bf915cd1bd0b49cf72c55260dd4fc8307af8a90` |

The [Linux harness](../../scripts/test-henry-474-linux.mjs) reproduced the three active Henry admission policies in B1 plus the shared tail. Both default privilege modes passed at the SQL commit on December 31 at 17:03:36 UTC. The tests preserve a synthetic unresolved v1 slot and exercise successful replacement on a separate synthetic budget. They check private grants, workspace and episode, paid subscription and owner, invalid configuration, stale approvals, overlapping authority, simultaneous reservations, dispatch after suspension, duplicate and late receipts, cache discounts and unsupported outcomes. No hosted rows were copied. Earlier attempts exposed a cancellation defect and then a stricter journal replay error. Both were corrected before acceptance.

The SQL and harness reviewer passed the migration hash and pinned catalog assertions. The application reviewer passed the application commit including settlement, diagnostics, privacy, transitions and UI. Reviews were read-only. Local checks included 167 focused tests, three mocked Henry browser cases, Vite post-runner index access (886 facts), 41 database tooling tests, CLI 2.84.2 historical lineage validation without querying a database, and the fast gate. Use the final handoff for exact CI, build and repeat-run results.

### Proposed single-use authority, unissued

Joe may approve a **474-only targeted certification amendment** accepting previously approved evidence through 473, unchanged SQL, and the two isolated reconstructions with active admission. Generated fixtures cannot reproduce every hosted historical condition, custom privilege or runtime dependency. This residual risk requires fresh target checks. No H444 reopening, historical replay, restoration or general certification exception.

Bind **APPLY-HENRY-474-6fe88916** to Joe as owner, Codex as operator, project `wtvdjndyxegudufrompx`, historical-v1 through 473, the exact final handoff head, filename and SHA-256 above, one named UTC window of at most an hour and one attempt. Authorization is conditional on a reviewed 474-specific application mechanism under [Database Operations](DATABASE_OPERATIONS.md), exact CI success and the following evidence. This package does not install or invoke a hosted writer. The 473 writer is not valid for 474. Bind any later executable change to its own reviewed identity before use.

1. Reconfirm remote identity, exact SQL bytes, credentials and target, 473 history, lineage, admission, the two surface hashes, required policies, active control and operator scope, and only 474 pending. Validate protected multiset digests including Henry terms, previous operations, attempts, events, valuations, budgets, admission, assets, balances and Storage. Check the paused incident and expiry against the latest linked evidence. Retain private, timestamped evidence outside Git and serving.
2. Qualify fresh recovery under §6. Record actual observation and completed backup separately, Joe's authorities, Storage body exclusion and full-database rollback impact. No restoration. Stop for any unexplained difference, stale evidence, missing authority or contradictory receipt.
3. Repeat preflight under the governed lock, consume the exact single-use window before one migration attempt, and preserve failure evidence. No repair or automatic retry. Confirm installed history and exact SQL, the pinned Henry successor and unchanged Anvil projection, three policies, grants, forced RLS, protected digests, no new configuration, unchanged financial state, legacy settlement only and denial of ordinary dispatch. Keep Henry disabled on discrepancy. Use separately authorized forward repair.
4. Retain post-verification and owner review. Changing an environment flag, configuring a model, reconciling exposure, resuming a budget, dispatching a probe, deploying or merging is outside this decision.

## Separate future transition and one-call verification

* Keep the old budget paused. Obtain authoritative supplier evidence for the original request and a separate reconciliation decision. If the charge cannot be established, keep the hold. Preserve slot one even after settlement. Do not revive an expired allocation.
* With separate authority, confirm the original window, current journal, emergency controls, credential identity, actual project permission and rates. Append one immutable version on the same budget with current validity ending no later than the remaining window. Bind the documented capability and evidence reference. Record one operator approval. Switching the latest version removes prior dispatch eligibility immediately. Avoid overlapping budgets. Resume only by explicit authorized budget revision. A new price, replacement or suspended version requires a fresh version, never a historic edit.
* With explicit permission for **one** paid probe, use the canonical owner's authenticated Development/Test session and an authorized workspace. The operator obtains the next deterministic slot from the reconciled journal (`slots[1]` if unchanged). POST once through `/api/henry` with `action=probe`, that operation ID, workspace, episode null, screen hearth, no history and a short public workflow question such as “Should I draft or record first?” No credentials in evidence. Ordinary status cannot initiate or offer a probe. Charge the probe to the remaining nine and the same aggregate ceiling. No retry, no alternative model.
* Verify request/response correlation, exact model and tier, strict output, repository grounding, useful tone, latency, input, reads, zero cache writes, output and reasoning, valuation and hold reduction. Check Anvil and customer balances remain unchanged. An ambiguous result blocks advancement. Review supplier usage and any discrepancy before proceeding. A successful settled probe permits a separate recorded verification decision on that version. Only then can ordinary AI availability appear. At most eight attempts remain after this probe, subject to the original expiration and funding.
