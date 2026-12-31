# Henry implementation and acceptance record

31 December 2026 · Local candidate on `codex/development` · Production HOLD

Source candidate `bc562f51e5d9c3b2c7c328b41c07e9c31d6418cb` adds local guidance and an optional server path. No hosted migration, operating allocation, provider call or deployment is part of this record.

## Six implementation areas

1. **Privacy.** Henry is inside the Forge admission boundary. Account, workspace, episode and tool changes discard chat, drafts and pending answers. Clearing the chat also aborts a pending browser request. A late response cannot repopulate the panel. This reset leaves the editor and recorder mounted. Preference and dismissal state still use Tongs. Conversation text stays in memory with at most ten exchanges.
2. **Local guidance.** Send answers from a versioned product guide, existing Hearth help and local activity. It supports identity, tool comparisons, navigation, publishing limits, confidentiality and a previous-question prompt. Unknowns ask for context. The launcher labels local help separately from optional AI availability. Local questions are excluded from AI history.
3. **Context.** A tool reports a small set of local status codes for the matching workspace and episode when asked. Hammer reports preparation, transcription, saving, rendering, recovery and failure states. Anvil reports script handoff and Quench reports release preparation or issues. The guide can explain the workspace role when available. These signals confer no access. Henry cannot infer elapsed time, server causes, arbitrary UI state or completion estimates.
4. **Operating authority.** Migration candidate `20261231091702_henry_operating_authority.sql` adds private terms and service-only authorization and settlement functions. The existing owner-cost journal records each submission, usage and valuation. Tongs checks admission, membership, episode scope, runtime, financial mode, budget, suspension and eligibility at status and again on submission. The canonical owner needs no subscription or personal allowance. The owner's requests still need a funded Henry budget. Customers require approved terms, a verified paid period and remaining per-account capacity. Null customer limit keeps customer execution off. No ASR funds, prepaid credits or BYOK keys are used.
5. **Optional AI.** Both development and hosted routes call the same service. Ask AI can send an unresolved question, up to two earlier successful AI questions, the screen category and a reviewed guide to OpenAI. No automatic transmission of scripts, recordings, project titles, IDs or local chat history. The text a creator types can itself contain sensitive information. The UI warns against it and the service rejects common credential patterns. The proposed GPT-5-mini Responses request disables storage and tools. The model selects up to two reviewed entries. Arbitrary generated text, links and commands are discarded. Coverage is limited to the guide and local signals. Provider behavior and usefulness with real creators remain unverified.
6. **Acceptance.** Browser fixtures use synthetic users. The provider adapter uses mocked success, refusal or invalid output, revocation and ambiguous outcomes. Database tests use disposable B1 Linux databases and simulated supplier evidence. No customer content is needed.

## Request and failure handling

The panel resolves protected topics and known questions locally. When the server confirms availability, an explicit Ask AI action can submit an unresolved question through `/api/henry`. The server verifies the bearer identity and passes it to Tongs. A budget row lock serializes concurrent reservations. A unique operation and submitted attempt precede the single supplier request. A verified response records input, cached input, output and expense even when the answer is unusable. The UI falls back locally on failure.

The reservation ceiling uses 16,384 input and 512 output tokens at approved rates. The serialized provider request is limited to 12,000 bytes. The ceiling includes input headroom. Actual valuations use the rates captured at authorization and round up to a micro-USD. No rate in the synthetic tests establishes a commercial price. Missing evidence retains exposure. An operator must reconcile unresolved submissions against authentic supplier evidence before releasing funds. Closing a browser cannot cancel a cost already incurred.

## Local verification

- All 72 Henry and admission checks passed. The guide tests cover the twelve assessment questions and both original owner examples. “Who wrote this program?” identifies Black Anvil Studios as operator and acknowledges missing individual credits. “Why does this take so long?” explains observed processing or asks what status is visible when no current signal is available.
- All 18 navigation browser scenarios passed using synthetic sessions. They include local-only history, clearing drafts, workspace switching during a pending response, sign-out and signed-out preview.
- Nursery, middleware and Hammer type checks passed. Architecture and lint gates passed with existing hook warnings, including Quench’s readiness dependency. The integrated build and Hearth budget passed. Hammer’s production integration measured 90,178 of 90,400 gzip bytes. The narrow margin warrants monitoring.
- All 36 targeted source inventory, lineage, admission, frozen evidence and recovery wiring tests passed. The current inventory has 473 historical-path source files and 60 B1 installation files. This is repository membership only. Existing historical execution scopes remain closed.
- The isolated run completed at `2026-12-31T10:19:46.950Z`. The runner applied only the Henry successor after reconstructing the pinned B1 predecessor with synthetic fixtures. Both default-privilege modes returned the same 17,385 objects and 19 catalog changes. The 472 surface fingerprint remained identical. Tests covered forced RLS and grants, workspace and runtime mismatch, financial environment separation, owner and paid member eligibility, simultaneous final reservation, duplicate denial, ambiguous submission, successful and unusable settlement, cached tokens and suspension. The runner verified removal of its eight containers.

| Evidence | SHA-256 |
| --- | --- |
| Henry SQL | `86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b` |
| B1 predecessor | `b2b98844dcb985d3d85eab68b728e97e9afe5e85891f1a35dd4161137c04b930` |
| Successor | `3b5a0ae7a4c75d47d0e647ddcd6447ce00aee4e6760d4d274d748cc771fe5811` |
| Catalog changes | `8b8390c233fedb2eb041b846a0e89b482bfcf27b41ea39a57011b9307b1dcb12` |
| Anvil 472 before and after | `4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825` |

Local reproduction uses `node scripts/test-henry-linux.mjs` with Docker already available and the verified Linux Supabase CLI 2.84.2. The runner pins the migration source and the predecessor tree at `d5879882954cc5d114910e1f4b88232f033e00e8`. It uses generated identities and simulated costs. No retained acquisition material or hosted credentials are needed. Isolated reconstruction cannot establish that every hosted condition matches.

## Rehearsal after separate authorizations

1. Review the forward migration, the actual hosted predecessor, recovery evidence, grants and application mechanism under the database runbook. Apply only with explicit authority. Confirm the hosted identity and denied direct customer access. Preserve historical evidence.
2. Separately approve a Henry budget period, runtime, financial environment, verified model rates and aggregate exposure. Leave the customer limit unset for an owner-only rehearsal. Tier benefits and automatic provisioning remain undecided. Do not borrow from Anvil.
3. Under separate configuration and deployment authority, bind `HENRY_BUDGET_ID`, a server-only `HENRY_OPENAI_API_KEY` and `HENRY_AI_ENABLED` to the approved environment. Keep execution off until the operating window is authorized. Follow AGENTS.md §5 for production. No change to automatic builds is authorized here.
4. With specific spending authorization, verify one bounded owner request, receipt, measured cost, unused reservation release and remaining exposure. Recheck duplicate rejection, suspension, local fallback, workspace changes and the operator's ability to reconcile an uncertain outcome. Compare authentic supplier records before relying on the economics.
5. Repeat Joe’s questions during actual Hammer preparation and after completion. Confirm the answer changes with observed state. For an unsupported question, verify Henry acknowledges the limit. Check that local help remains usable with AI disabled. Preserve the release hold pending owner acceptance.

To stop new AI requests, suspend the Henry budget through existing operator controls and disable the service switch. Preserve all open obligations and finish settlement. No restoration or deletion is necessary to keep local guidance available.
