# Henry conversational assistance · owner review

31 December 2026 · Development candidate on `codex/development` · Production HOLD

**Decision requested later:** whether to authorize a small owner-only AI rehearsal. No provider call, funding change, hosted migration, account change, deployment or release is authorized by this report. The handoff accompanying this file identifies the exact commit and its GitHub run. Use that revision to reproduce the index.

## What happened

The requested starting point was `8c183f5d`. Work started at its successor `54b37ad4`, retaining the Hammer snapshot separation, budgets and preceding Henry work. The original [guide record](HENRY_READINESS.md) is historical.

| Tracked evidence | What it establishes |
| --- | --- |
| `06a18b10`, March 25 | HenryProvider kept twenty turns in React. The message engine answered from the current question and route or episode. The personality and copy rules established quiet, optional, plainspoken guidance. |
| `091e3eec`, `525a5265`, `81e9134f`, May 3 | Hearth modes, voice, silence and cost boundaries. Editorial generation was routed to explicit Hearth workflows. |
| `775adef6`, `e3052320`, `e72543f8` | More local guidance and context fallback. No verified model invocation. |
| `e774e40c`, `7731f901`, November 6 | Funding documentation changed. The tracked deterministic engine remained intact. |
| `bc562f51` through `8c183f5d` | First located Henry provider path. The OpenAI Responses request asked GPT-5 mini to choose one or two guide keys. Known questions bypassed that path. Only the two most recent successful explicit AI questions were eligible history. |

The owner's recollection of personality work is corroborated. Reachable history does not establish an older free-form Henry provider, repository index, earlier live model, loss date or accounting regression. The last locally evidenced implementation was the bounded guide. Its schema and the two short circuits explain the current limitation. We retained the existing UI, guide, admission check, service, accounting and provider.

## What changes for a creator

The January 1 correction supersedes the earlier two-button chat. Opening Henry shows the AI conversation first. **Send to AI** and Enter use the same explicit submission with a visible OpenAI disclosure. The tool guide, preferences and local recall stay separate. Screen explanations and quick actions require no provider submission. Older deterministic reply helpers are outside the chat path.

Server configuration, authentication, current authority, funding and a readable index still control availability. A denied, stale or failed request leaves the draft editable. Only validated provider replies enter the conversation. Checking availability cannot resubmit a question. Clear, account changes and scope changes discard the corresponding local conversation. This describes the development source only. Live verification and any restart of the suspended rehearsal require separate authorization.

Examples below illustrate controlled test responses or expected guidance. No live model produced them.

| Question | Earlier path | Revised behavior |
| --- | --- | --- |
| Who built Forge? | Fixed operator answer | Black Anvil Studios operates Forge. I can’t verify an individual founder. |
| What connects a spark to the episode across tools? | A guide selection | A Spark starts in Bar-Stock. The workpiece ties Hearth and Anvil to the same episode in Tongs. |
| How do I switch retained takes? Then, what about an earlier one? | Limited guide topics | Compare capture times in Hammer’s retained recordings. Check the current edit before switching. |
| Why is this taking so long? | Local activity explanation | With the preparation hint, explain that Hammer is preparing the recording. With no signal, ask which message is visible. Never promise a finish time. |
| My recording disappeared. Can I do another take? | Generic recovery | Keep the recording tab open. Recover an interrupted upload or pending save first. If the Keep decision disappeared, contact support before another take. Check retained takes in Hammer. |
| Can I clear ten old episodes? | Generic permissions | Review Archive in Tongs Library & storage. Clearing the entire archive affects every archived episode. Review individual entries and retention choices. Session deletion is a separate action. |

The [actual system instructions](../../apps/nursery/server/henry/conversation.ts) define the personality. Speak as an experienced, plainspoken colleague. Give the safest useful step first and explain why. Be warm and patient for beginners, concise and precise for experts. Use light humor only when welcome. Correct mistaken assumptions gently. Ask one clear question when needed. Protect unsaved work, admit uncertainty and leave decisions with the creator. Never take action or substitute for Hearth.

## Repository and context boundaries

1. [Build-time compiler](../../apps/nursery/scripts/henry-knowledge.mjs) runs before ordinary Vite startup and production builds. Git reads the exact checked-out commit and its tracked regular blobs. A supplied build revision must match. No permanent repository token, runtime Git, vector database, embeddings or paid indexing. Rebuild after committing source changes. Uncommitted edits do not establish a feature.
2. The measured projection scans 1,611 eligible files across the Forge apps, shared packages, media code, manifests, workflow and recovery doctrine, approved architecture, public attribution and help. It produces 33 source-anchored behavior records, 14 Settings entries, nine route records, 27 restricted labels and 803 topic associations. Milestones include retained take selection (`f5d18cbd`) and dashboard and scoped settings (`c2612790`). Runtime distinguishes production and non-production. Development evidence cannot establish deployment.
3. Multiple anchors corroborate workflow statements. Missing witnesses withdraw the claim. Current contracts outrank older documentation. Unreviewed words, instructions and arbitrary excerpts cannot become answers. The directory compiler pairs recognized labels with their actual section. Associations and labels help disambiguate. They cannot independently support capability claims. Update anchors and tests with workflow changes. File count measures coverage of inputs, not exhaustive understanding.
4. Provenance stays server-side with commit, paths, blob IDs and anchor lines or file-level references. Operational records, evidence stores, credential sources, customer media, private billing and operator procedures have no customer retrieval interface. Only closed vocabulary and approved customer-facing facts cross the boundary. Vite denies direct access. The server artifact is ignored by Git. A reproducibility and in-memory bundle check included the pinned index and excluded Git execution. No Henry service markers appeared in client JS.
5. [Service](../../apps/nursery/server/henry/guide-service.ts) verifies the caller and Tongs authority before loading the index. Retrieval ranks current terms, the two most recent explicitly shared questions and current screen signals. The model receives bounded evidence and no file paths, project IDs, customer files or raw code. It returns original text, a response kind and evidence positions. Validation checks format, cited evidence, capability and live-state claims, unsupported destinations, private topics and unsafe instructions. Text renders inertly. Links are withheld. No tools, shell or write authority.
6. Live context is limited to the tool, an episode-selected flag and permitted role and activity hints. Hearth reports draft and readiness signals, Anvil reports handoff, Hammer reports preparation, save, conflict and render state, and Quench reports release activity. These are transient browser observations. Standalone recorder contents, file bodies, timing and completed work cannot be inferred. Unknown or conflicting evidence should lead to clarification.
7. Chat is scoped to account, workspace, route episode, active episode and tool path. Same-scope panel reopening preserves the conversation. Closing, hiding, clearing or leaving cancels pending UI work. Changed activity invalidates late replies. Ten exchanges stay in memory. No durable transcript. Only successful explicit AI questions can join the two-question history. No local chat, draft script, media or project titles are automatically sent. The user can still type private material, so the UI warns against doing so. Filtering is defense in depth.

## Offline response review and controlled public test

This procedure covers the development candidate. It grants no permission to
spend, change configuration, reopen a budget, deploy or release.

1. Run the [guide suite](../../apps/nursery/tests/henry-guide.test.mts) with
   mocked provider and financial services. Compare equivalent phrasing and
   unrelated citations, mixed-support paragraphs, unsafe content in any
   position, lost qualifications, incomplete comparisons and duplicate calls.
   Exercise the one-read and expiry behavior with synthetic content.
2. Inspect the exact committed, regenerated knowledge index. For the controlled
   test, use the [fixed public question](../../apps/nursery/server/henry/public-probe.ts)
   about the difference between Hearth and Anvil. Use Hearth, no episode,
   no history and no activity. Review the exact provider input produced by
   [prepare](../../apps/nursery/server/henry/conversation.ts) offline. Verify
   that every evidence item concerns public product behavior. Keep identity,
   workspace IDs, transport headers and credentials out of the provider body.
   Compute the SHA-256 of that reviewed body before the live request.
3. Only after separate live authorization and the usual operational checks,
   the local operator runner can call `armPublicProbe` with the reviewed
   commit, approved model version, authorized operation and body digest.
   Pass that instance as the fourth argument to [handleHenry](../../apps/nursery/server/henry/guide-service.ts)
   for the single authenticated local probe, with the local index loader.
   The ordinary middleware and hosted function supply no inspector. A changed
   pin or input stops the instrumented request before reservation.
4. Inspect `take()` once in the operator process immediately after settlement.
   The two-minute deadline starts at arming. Close in a finally block and
   release the returned reference after review. Keep candidate text out of
   console logs, files, HTTP diagnostics, telemetry and the financial journal.
   Read the entire sanitized trace, including stage, rule, trigger, category,
   position, recovery, validation, probeRule, contentWithheld, cited and units.
   Do not reuse the historical runner's projection of response text or assume
   that an empty unit list means the request succeeded. The current inspector
   keeps no answer text. Check status() for expiry, a pin mismatch or a
   consumed read. Use the [rule inventory](HENRY_VALIDATION_AUDIT.md) to
   reproduce failures with synthetic analogues offline.
5. [Grounding](../../apps/nursery/server/henry/grounding.ts) distinguishes
   factual claims, advice, conversational framing, uncertainty and questions.
   Ordinary guidance may retain independently supported whole sentences after
   another safety and evidence check. If an omission could change a condition,
   correction or safety warning, withhold the answer. Partial replies, neutral
   questions and unknown responses cannot certify the model. The controlled
   comparison also requires a supported role for each tool. Check the actual
   response, single submission, expense, release and remaining exposure before
   any authorized verification decision. Stop on failure without a retry.

## Historical synthetic cost and authority

The following estimates describe the original GPT-5 mini fixture only.
Migration 474 and the [current billing record](../billing/BILLING_CURRENT.md)
govern the paused owner rehearsal with `gpt-5.6-luna`. The existing Responses and structured-output contract supports cited prose without a new provider. Minimal reasoning and short responses target interactive latency. A conservative filter can suppress useful answers and cannot prove every sentence. No live comparison, latency, quality, reliability or cache-hit claim is supported yet.

[OpenAI's GPT-5 mini model reference](https://developers.openai.com/api/docs/models/gpt-5-mini) lists standard input, cached input and output at $0.25, $0.025 and $2 per million tokens. These match the synthetic terms. Recheck rates and actual supplier billing before any activation.

| Bound or case | Result |
| --- | --- |
| Incoming request, question and prior questions | 8,192 bytes, 600 characters each, up to two prior questions |
| Serialized provider body | 12,000 bytes including schema and instructions. Lower-ranked evidence and older history are trimmed before hashing. |
| Reservation | 16,384 uncached input and 512 output tokens, including reasoning. At fixture rates the maximum is 5,120 micro-USD ($0.00512). Byte cap leaves input headroom for provider framing. |
| 1,000 input and 200 output | 650 micro-USD uncached or 605 with 200 cached input tokens, rounded up once per operation |
| Index | Local CPU, memory and packaged bytes. No incremental vendor service or new infrastructure. |

The server requests standard service tier, disables response storage, fingerprints the exact body, and reauthorizes at dispatch. The database serializes budget reservations. Owner eligibility is independent of subscriptions, credits and personal allowances. Owner execution still needs an active, dedicated Henry budget. Other users require verified current paid service and approved terms. Anvil funding and BYOK are excluded. No customer-credit deduction. A customer's spend ceiling counts incurred expense, including unusable results.

A refusal or filtered answer with valid usage records actual expense. Missing usage, ambiguous submission, unmatched model or unexpected tier stays encumbered for reconciliation. No automatic retries. A failed settlement suppresses the answer. Closing the chat cannot reverse an incurred expense. Stop new dispatches and drain in-flight work before financial mode or rate changes. Use distinct budgets for each runtime and financial mode.

## Verification and review

- **473 remains unchanged and unapplied to hosting.** `20261231091702_henry_operating_authority.sql` SHA-256 `86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b`. Migration 472 and its accepted evidence remain intact.
- The disposable Linux harness ran both permission modes twice against the pinned 472 reconstruction. Both produced 17,385 catalog entries and 19 scoped changes. Catalog digest `3b5a0ae7a4c75d47d0e647ddcd6447ce00aee4e6760d4d274d748cc771fe5811`. Protected fingerprints matched before and after. Eight disposable containers per run were verified removed. Competition for one reservation allowed one winner. The stronger owner replay test left 5,230 micro-USD available, enough to prove duplicate rejection independently of exhaustion. Suspension, wrong mode, wrong runtime, inactive customer terms, unknown exposure and cached settlement were exercised.
- Local checks passed for 93 Henry and admission tests, 20 navigation browser cases, 283 related workspace, accounting, Hearth, Anvil and tool tests, eight Anvil accounting checks, 36 inventory and related checks, canonical artifact integrity and 221 Hammer test files. TypeScript, targeted lint and architecture passed. Existing hook warnings include Quench. The optimized Nursery build passed Hearth and Hammer budgets. Hammer library increment measured 57,965 of 102,000 gzip bytes and complete Hammer 720,698 of 780,000. No limits changed.
- Independent review passed conversational architecture and knowledge quality after correcting archive guidance, expanding sources and blocking false claims about publication, save completion, licensing and founder identity. Confidentiality review passed after tightening history, episode scope, label and live evidence handling. Financial and migration/application review passed with the strengthened replay test, ESM correction and mocked CI coverage. Reviews cover the development candidate. Real provider performance and hosted operation remain unverified.

### Verification follow-up

The application commit is `41ecdef235f8ee2f50ff1bfa8a01c053cdd23d7e`. Rebuilding its index twice gave identical results. Server bundling, type checks, lint, the new mocked CI command and another two-mode isolated Linux run passed at that revision.

An expanded browser run initially passed 22 of 23 cases. The offline Hearth test still expected mandatory claims review and a separate Mark Ready button, superseded by `717ae005` and `d8837bdf`. The independent reviewer confirmed that the fixture now exercises optional claims review, preserves the separate publication restriction and verifies approval with zero AI requests. The targeted retest and all 23 combined browser cases passed, including workspace revocation and research isolation. This follow-up changes only tests and this record. It does not change Hearth or authorize persistence.

## Proposed owner-only rehearsal, pending separate approval

1. Authorize an exact reviewed 473 package separately under the database runbook. Verify predecessor, recovery readiness, service grants, identity and postconditions. Keep the release hold.
2. Separately authorize an owner-only Development/Test window, a dedicated server credential and Henry budget. Proposed maximum ten requests, $0.05120 worst case at these rates, using a hard aggregate cap and a supervised stop after ten attempts. Keep customer terms null, Anvil untouched and the switch off until preflight passes. No approval is implied.
3. Confirm the built commit and operator controls. Verify local help and denials for a non-owner and wrong scope. Enable only in the approved window. Try an unexpected workflow, follow-up, recovery, stale context, unavailable feature and confidential request. Measure latency, correct grounding, helpfulness, refusals, actual tokens and expense. Stop immediately on a disclosure, unintended authority, unexpected rate or unresolved supplier outcome.
4. Disable dispatch, suspend the budget, reconcile receipts and outstanding exposure against authentic supplier records, and obtain owner acceptance. Keep local help available. Commercial activation, production rollout and removal of HOLD remain separate decisions.
