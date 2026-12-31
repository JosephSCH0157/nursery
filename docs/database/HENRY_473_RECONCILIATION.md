# Henry 473 · targeted reconciliation and proposed owner decision

31 December 2026 UTC · `codex/development` · read-only investigation · production HOLD

**BLOCKED — ADDITIONAL CORRECTION REQUIRED**

The fingerprint discrepancy is resolved. All three additional hosted entries enforce Forge account admission. Preserve them. The migration SQL remains compatible with this difference and unchanged. The release mechanism still compares the active hosted database with the inactive installation, lacks its mandatory verifier and has no certified execution commit. Recovery qualification is pending. No authority to apply or spend follows from this report.

## Identity and evidence

| Item | Verified value |
| --- | --- |
| Project and predecessor | `wtvdjndyxegudufrompx`, historical-v1 through 472, `20261230112521_anvil_customer_accounting.sql` |
| Predecessor source SHA-256 | `5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22` |
| Reviewed application and proposed SQL source commit | `dd181528ab584ea0f220dd099ab2a3d4cf4cdb73` |
| Sole proposed migration | [20261231091702_henry_operating_authority.sql](../../supabase/migrations/20261231091702_henry_operating_authority.sql) |
| Git blob and SHA-256, Git and working bytes agree | `47234a4be58ff7e27e1b1a339b29a6f860c0c431` · `86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b` |
| Exact executable release commit | **Unavailable.** The draft application tooling is outside the reviewed commit. Bind a future reviewed full SHA separately before requesting execution. |
| Proposed single-use identifier | `APPLY-HENRY-473-86115e22` · draft only, no grant or consumption |
| B1 plus shared tail through 472 | `d5879882954cc5d114910e1f4b88232f033e00e8`, migrations tree `f67c11ce304489d10bfa1a723153ba192bb9f185` |

The original Linux run completed at 12:30:37.843 UTC in permissive and restrictive privilege modes. The initial linked Observe workspace dates to 12:32:54 UTC. The wrapper stopped at line 84 after the history, Anvil, owner, Test and lock checks. The original error contains **no hosted digest**. No exact failure time, original hosted item dump or original Linux item dump can be recovered from the retained output. The checks following that line were never reached in that observation.

At 15:04:50–51 UTC the unchanged read-only projection returned the hosted value below. The separate inventory at 15:04:52.306455 UTC reproduced it in PostgreSQL and offline. At 15:07:58.808089 UTC a read-only catalog query verified the three policy dependencies and predicate. Each linked inspection used the pinned target, managed credential, CLI 2.84.2 and historical lineage validation. These observations establish the current discrepancy. They cannot prove what every byte was at the earlier stop.

## Reconciliation

Both paths use `scripts/lib/henry-473-surface.sql` with `search_path=pg_catalog`, SHA-256 `8fb48bff410e3ced208a13e62254734cfe06021ed2679264f9db5267c7ec30b2`. They project tongs Henry tables, views, partitioned tables and routines plus `paid_execution_control_revisions`, `platform_owner_budget_scopes` and `_current_paid_execution_control()`. Fields include ownership, RLS flags, view text, column types, nullability, effective authenticated and anonymous SELECT, table grants, constraints, noninternal triggers, policies, function signatures, execution rights, security settings and definitions. Preserve duplicates, sort JSONB text using C collation, join with LF without a final LF and hash UTF-8 bytes using SHA-256. No line-ending rewrite, object exclusion or broad catalog exception is justified.

| State | Entries | SHA-256 | Evidence |
| --- | ---: | --- | --- |
| Isolated 472 | 156 | `a4d077def4dace20a8f02a6d6ce6aec572b10b39df9766e76fe7867f2c0a1c23` | Both original Linux results, item list reconstructed offline |
| Hosted 472 | 159 | `596319dfccf1630deba0d6aaf038d9d349f3a92c327b380837804eacbc4ed6ec` | Fresh measurement and raw inventory |
| Isolated 473 | 180 | `d3c4a1e45e132bc291357ad6738509f0edc06e88d1cb5c41340a0cf9fd213dbc` | Both original Linux results, item list reconstructed offline |
| Historical 473 | 183 | `2a7ba34d5f9eb33bde77c7c4f017d7ad50084a942bd14f0f05de29cfcba0f072` | **Prediction only**, independently reproduced offline |

The following are the only differing entries. Each is a PostgreSQL RLS policy named `forge_account_admission_required_v1`. Each is absent on isolated 472 and required on hosted 472 and 473. The classification for each is **reconstruction deficiency** in the comparison to the active state.

| Relation | Existing authenticated self policies | Hosted additional policy | Disposition |
| --- | --- | --- | --- |
| `tongs.henry_events` | SELECT, INSERT | Restrictive ALL | Require admission for event reads and inserts |
| `tongs.henry_message_state` | SELECT, INSERT, UPDATE | Restrictive ALL | Require admission for state access and writes |
| `tongs.henry_user_preferences` | SELECT, INSERT, UPDATE | Restrictive ALL | Require admission for preference access and writes |

All three tables are owned by postgres with RLS enabled and unforced. Policies inherit table control and have no independent owner or grant. Each hosted addition is `AS RESTRICTIVE FOR ALL TO authenticated USING (tongs.current_request_is_admitted()) WITH CHECK (tongs.current_request_is_admitted())`. Each depends on its table and references that function in both expressions. The eight permissive policies still require `user_id = auth.uid()` and `tongs.can_access_workspace(workspace_id)` as applicable. No permissive DELETE exists. Grants match in both projections on each table. Authenticated has SELECT, INSERT, UPDATE and DELETE, anon has SELECT without an applicable allow policy, and postgres and service_role have all eight recorded table privileges. The extra policies confer no grant.

The predicate is a postgres-owned, stable SQL SECURITY DEFINER function returning boolean with search path pg_catalog. Its body checks for an admitted row in `tongs.account_admissions` matching `auth.uid()`. The captured definition SHA-256 is `214bc5f12db103f3aa370470e68273022016ea8099ba46010b5cda68c0a333b9`. EXECUTE is granted to postgres, authenticated and service_role, denied to anon and absent for PUBLIC. The body matches [the preparation migration](../../supabase/migrations/20261101201817_forge_inactive_admission_enforcement.sql). This helper is outside the original Henry projection. Verify it separately. The included zero-argument `_current_paid_execution_control()` is unchanged, postgres-only, stable SECURITY DEFINER with a fixed pg_catalog path. It returns the latest control revision. Full definitions and grants are preserved in the private evidence.

[Henry's original migration](../../supabase/migrations/20260325153000_tongs_henry_v1_orientation_layer.sql) supplies the self policies. [Activation SQL lines 110–133](../../supabase/activation/forge-account-admission-activation-v1.sql#L110) install the exact additional definition on eligible relations. The [active catalog](baseline/v1-account-admission-activation-active/active-catalog-fingerprint.json#L74772) lists these identities at lines 74772, 74787 and 74807. [Database Operations §14](DATABASE_OPERATIONS.md#L2111) distinguishes inactive preparation from activation. B1 correctly reconstructs the inactive state. The draft wrapper incorrectly expects it on the active target. This verifies contract provenance without inferring a historical operator or execution time.

Each exact policy row occurs once. Their combined fingerprint is `104b07eeaab43d4cdcef00f5f682158458c0b4354e559e7aba7c40a0024174e7`. Separating those three rows offline reproduces the retained 472 result. Adding them back reproduces the entire hosted result. The 473 SQL contributes 1 relation, 6 columns, 8 owner grants, 7 constraints and 2 functions. Adding these 24 source-derived records to isolated 472 reproduces the retained 473 result. Adding them to hosted 472 predicts historical 473. No other entry differs within scope. No Henry CRLF exception applies.

## Compatibility and limits

The same assessment applies to each policy. None of the three tables is read or modified by either new function. No financial or authorization defect was identified from this difference.

| Control | Effect and remaining verification |
| --- | --- |
| Operating authority and owner | Admission, workspace role, optional episode scope, canonical owner eligibility, active independent budget and emergency controls remain required as applicable. Owner status alone cannot enable spending. |
| Customer eligibility | A null customer limit denies nonowners. Otherwise paid, current, mode-matched subscription and adjustment evidence plus personal limits are required. The policies grant no subscription or funded access. |
| Atomic reservation | The budget row lock serializes exposure checks. The operation, unique attempt and submission journal are established before provider dispatch. The policy additions do not change those operations. |
| Ten attempts | SQL enforces budget and operation uniqueness. It does **not** cap distinct operations at ten. Draft server code uses ten deterministic slots and journal verification. That code is outside the reviewed SHA. Verify the complete path including simultaneous calls, cheap settlements, restart, eleventh attempt and ambiguous submission before any later rehearsal. |
| Supplier expense and settlement | Token valuation includes cached usage and unusable billed responses. Unknown outcomes retain exposure. Settlement can continue after pause. No customer debit is introduced. |
| RLS and service boundary | Require empty, forced-RLS `henry_terms` with no policies or grants to API roles. Both new postgres-owned SECURITY DEFINER functions require accounting service authority, fixed search path and service_role-only API execution. |
| Environment | Budget runtime and current financial mode must independently match. Preserve Development/Test restrictions for any later rehearsal. No credential, terms, funding or runtime activation here. |
| Anvil 472 | Retain hosted `138b762f164d68bf2744129b2c23c725036c1227a19b8fd130a198885b89271b` and B1 `4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825`. Both Linux lanes retained the B1 value before and after. Existing accounting, confidentiality and balances remain separately protected. |

The two prior Linux runs agree on the broader catalog, 17,367 to 17,385 objects with 19 changed entries including the dependency set. The delta digest is `8b8390c233fedb2eb041b846a0e89b482bfcf27b41ea39a57011b9307b1dcb12`. This is a different inventory from the Henry projection. Retain the prior passes. They do not certify later working-tree edits, active hosted behavior, supplier calls or full historical equivalence.

## Proposed 473-only amendment and authorization conditions

**Draft for review. Do not execute.** Reuse accepted evidence through 472 within its original scope. For this SQL and project only, permit targeted B1 plus shared-tail evidence in both privilege modes with an exact historical projection, following the [472 precedent](ANVIL_CUSTOMER_472.md#L63). The residual risk is that a disposable reconstruction cannot demonstrate every historical or managed runtime condition. No general waiver, historical replay, policy removal or normalized hosted query is proposed.

1. **Correct and certify locally under a new order.** Keep both raw B1 assertions. Require the three exact policies in the historical projection before and after 473 in both Linux modes. Confirm the four digests above, predicate definition, owner, ACL, effective permissions and dependencies. Reject missing, additional or modified policies. Preserve the original Anvil checks. Retain raw measured hashes and inventories on failure. Test admitted and denied access, cross-workspace denial, financial races, settlement and role isolation without a provider.
2. **Complete the governed mechanism.** The draft `scripts/invoke-henry-473-release.ps1` lines 82–84 use the wrong hosted pins. Its required `scripts/verify-henry-473-release.mjs` is missing. The protected-state list also omits the three existing Henry tables. Include them in the before and after data comparison. Implement and test the project, source, review, recovery, protected-state and single-use checks, including refusal on replay or uncertainty. Certify and register the 473 entrypoint under [Database Operations §§3 and 6](DATABASE_OPERATIONS.md#L89). Independently review the exact resulting commit and bind it to the unchanged migration. The existing source SHA cannot stand in for the unfinished mechanism.
3. **Owner decision when qualified.** Obtain one explicit decision accepting only this amendment and its residual risk, naming the final reviewed full SHA, project, predecessor, SQL checksum, operator, fresh bounded UTC window and single-use identifier above. No rehearsal or operational allocation is included. Prior migration authorizations are inapplicable.
4. **Preflight.** Require fresh private recovery evidence. Recheck project, CLI, historical marker, exact ordered 472 history, 472 identity and pinned migration bytes. Recheck unmodified hosted fingerprints and predicate, admitted canonical owner, Test mode, locks, Hammer confidentiality and absence of commercial Anvil terms and Henry budgets. Bind protected financial, authorization, recording, workspace, Henry state and Storage metadata digests. Require exactly one pending file in the governed dry run. Any unexplained change stops the operation.
5. **Single dispatch and post-verification.** Recheck preconditions and claim the window once before dispatch. Use only the reviewed 473 mechanism. Require exact history through 473, installed name and version, predicted raw hosted digest, unchanged predicate, policies, Anvil pin, protected data and inactivity. Verify empty terms, ownership, forced RLS, zero customer privileges and exact grants on `henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean)` and `henry_finish(uuid,text,integer,integer,integer,boolean)`. Repeat independent read-only post-verification and retain the receipt. On uncertainty stop, inspect history and reconcile. Never retry automatically or restore.

## Recovery and independent verdict

Recovery is **pending**. The earlier Management API observation failed its HTTP status check (prior diagnostic `management_api_http_status_invalid`, retained privately in `recovery-observation-error.txt`). It proves neither availability nor absence of a backup. No new backup was requested. Near the intended window Joe should open project `wtvdjndyxegudufrompx` → Database → Backups → Scheduled backups, confirm a completed daily physical backup and provide its latest restorable UTC timestamp and the actual inspection time with zone. Do not click Restore or download anything. Joe retains both roles. Bind the whole-database and unrelated-data acknowledgments to the new window. Storage object bodies are excluded. [Section 6](DATABASE_OPERATIONS.md#L937) requires a genuine inspection less than 24 hours old, daily backup age at observation at most 48 hours and a private v1 receipt, or independently refreshed authenticated v2 evidence under its five-minute rule.

An independent Codex reviewer reproduced the forward and inverse comparisons, derived the same 24 additions and predicted successor, and checked predicate provenance and permissions. **Insufficient evidence to authorize 473 now.** The narrow amendment is supportable subject to the corrections above. The next decision is permission to complete local tooling and isolated certification. Hosted execution requires the resulting reviewed pin and a separate explicit decision.

The operator-only reconciliation directory ending in `e66c06dfd375494d887765b00f96def8` contains the original available output, exact queries, raw inventory, dependency results, derived inventories, comparison and integrity manifest. No existing preparation or operator document was edited. No database changes, provider calls, rehearsal, restoration or release were performed.
