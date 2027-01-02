# Hammer delivery | Consolidated authorization proposal

2027-01-02 · **HOLD** · The replacement requires fresh authorization. No hosted execution is authorized here.

Under [Database Operations](DATABASE_OPERATIONS.md) §§3, 6 and 9–12, Joe may adopt this narrow amendment for these two files only. Target project `wtvdjndyxegudufrompx`, historical-v1, operator Codex, exact full development SHA in the accompanying CI report. Decisions must bind both the SHA and the individual SQL bytes. A single owner response may identify both decisions. No general tail push, hosted fixture writes, feature activation or repair authority follows.

| Stage | File and SHA-256 | Single-use identifier |
|---|---|---|
| 475 → 476 | `20270101064809_hearth_visual_group_decisions.sql` · `52903cf267651137d95605bfdfb9e7b6f6212e7ab7bfa06d0a5ee8907dd428a5` | `APPLY-HEARTH-476-52903cf2` |
| 476 → 477 | `20270101113000_tongs_missing_asset_metadata.sql` · `e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3` | `APPLY-TONGS-477-e6d1c0f0` |

## Unapplied 476 replacement

The Founder authorized replacement of the unapplied 476 only. Commit
`e71bcba5a107f09f5439c286cf664b978c3da0be` preserves its original SQL and inventory.
The unused `APPLY-HEARTH-476-60abb48a` decision and its window are superseded.
Do not carry forward its approvals or evidence as authority. The SQL-only
source is `6b7f214c616490a42f7960f2499def2e34b4dc7d`. Re-certify 477 against
the new predecessor even though its own SQL bytes are unchanged. 478 stays withheld.

The decision RPC screens admission and editor role, serializes on the workpiece,
then takes transaction-duration SHARE locks on the admitted account, workspace,
non-creator membership, scoped episode and existing approval and plan pointers.
It repeats the admission and editor checks under those locks before context,
replay or insert. Creator authority derives from the locked workspace.
Concurrent authority changes either take effect first or wait for commit.
Busy rows and stale decisions fail closed. Refresh before reconsidering a
decision. Never automatically submit another operation after an uncertain result.
Use ordinary READ COMMITTED requests. Older transaction snapshots are refused.

Both isolated lanes must demonstrate a queued editor losing membership, role
or admission, a conflicting row lock, locks retained through transaction end
and a single winning editor among competing writes. Preserve outsider, viewer,
creator, replay and stale-basis checks. Existing pointer locks do not prevent
first insertion of a missing disposition. Context filters obsolete decisions.
These controls do not eliminate DDL contention or prevent legitimate new
decisions after installation. Require a quiet interval through independent
verification, recheck conflicting activity and stop on drift or unexpected rows.

## Scope and residual risk

Reuse the [475 evidence](HAMMER_475_EXECUTION.md) and its exact installed statement and function controls. Reconstruct the 475 predecessor using the generated B1 database and the shared tail from the reviewed 475 evidence at `79b309d0d1a2cd43b1532ce17597c0544c3d777f`. Do not replay the historical root, retrieve snapshots or reopen H444. Run `node scripts/test-visual-groups-linux.mjs` with Docker already available and the checked CLI 2.84.2. Require both permissive and restrictive installs, exact history, rooted catalog counts 17,453 → 17,479 → 17,491, approved deltas only, access and financial controls, populated decisions before 477 and no protected changes. See [stage pins](../../scripts/lib/hammer-delivery-gate.mjs) and [scoped projection](../../scripts/lib/hammer-delivery-surface.sql). 476 records creator decisions across visual families. 477 allows the service to fill verified missing fields with a receipt. Neither stage repairs existing media.

The isolated predecessor may differ from historical production conditions. Hosted checks are scoped fingerprints and aggregate integrity checks. They cannot prove complete catalog equivalence or restore readiness. Joe must explicitly accept this risk, the scoped evidence and sanitized §9 diagnostics. Stop on any unapproved difference including statement encoding, grants or data drift. Do not adjust verification pins during a window.

## Evidence and dispatch

1. On the unchanged reviewed tree, run `node --test scripts/test-hammer-delivery-release.mjs`. Require independent review of both mechanisms and exact-head Linux evidence, both GitHub workflows with all 17 applicable checks successful, no staged changes and only the two byte-pinned pre-existing notes. Keep authentic evidence outside source, server roots and deployments under the owner-only ACL at `.git/forge-private-evidence/hammer-delivery`. Preserve prior receipts. The [verifier](../../scripts/verify-hammer-delivery-release.mjs) and stage gate define the machine-readable contracts. No test receipt is authority.
2. Store only the actual parsed Linux proof as `linux-<sha>.json`. For each stage record `independent-<stage>-<sha>.json` with the identity, proof digest, verdict, reviewer identities, both run IDs, exact head, counts, mechanism result and review time. The receipt is the operator's record of independently checked evidence. The gate validates consistency and does not authenticate reviewers or call GitHub. Retain original review and CI evidence for comparison.
3. For each identifier store separate `<identifier>-owner.json`, `-recovery.json` and `-custody.json` records. Require Joe's explicit stage decision, risk acceptance, exact SHA, project, file and digest, approval timestamp and UTC window of at most one hour within 24 hours of approval. Schedule 477 after verified 476. Qualify a fresh daily backup for each stage under §6 after review. Require owner observation within 24 hours, latest recovery point within 48 hours and the exact reference identifier followed by a colon and the SQL hash. Joe retains both authorities. Acknowledge that Storage bodies are excluded and unrelated transactions can be affected. No restoration. If any window expires or evidence is missing, stop.
4. Use only `scripts/invoke-hammer-delivery-release.ps1` with `-Stage`, `-Candidate` and `-Action` from repository root. **Observe** is for separately permitted read-only checks. **Preflight** requires the evidence package. Check linked project and historical marker, ordered prefix, byte-for-byte staged migrations only through this stage, singleton pending file, scoped access and financial surfaces, owner admission, locks and hash of protected rows including assets, history and planning records. Save the private history receipt and dry-run order. 477 also requires the same candidate's consumed and successfully closed 476 receipt and protects all existing group decisions.
5. **Apply** alone takes the exact `-Authorization`. During a quiet interval repeat checks under an exclusive lock, compare the protected hash and consume the one-use receipt before dispatch. Require the exact successor history, statements, functions, grants, RLS, unchanged controls and data, and zero rows in the newly introduced table. Preserve the automatic closure before starting the next stage. Any ambiguity spends the attempt. Use **PostVerify** for readback only, including after expiry. Preserve stop records and sanitized diagnostics. No retry, repair, history edits, compensation or restore.
6. After both closures separately plan any authorized application, worker, hosted behavior rehearsal or creator-specific work. Production remains held.
