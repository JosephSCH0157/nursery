# Hammer editorial integrity · proposed 475-only amendment

**Owner decision pending. Production HOLD.** Follow [Database Operations §§3 and 6](DATABASE_OPERATIONS.md). A migration decision does not authorize any existing episode repair, recovery execution, funding, merge or deployment.

## Exact scope

Project `wtvdjndyxegudufrompx`, historical-v1 through 474. Joe is owner and retains recovery and restore authority. Codex is operator. Permit only `20270101041326_hammer_editorial_pointer_integrity.sql`, SHA-256 `add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae`, once under `APPLY-HAMMER-475-add27302`. The private approval must name the exact independently reviewed development HEAD and one UTC interval of at most one hour within 24 hours of approval.

Proposed acceptance reuses prior evidence through 474 only within its accepted scope and requires both isolated Linux privilege modes plus the linked checks below. Historical instances can differ from a disposable B1 reconstruction in managed configuration, prior conditions and concurrent activity. Approval must explicitly accept that residual risk for 475 only. Preserve all prior records and custody obligations.

## Evidence before application

1. Bind the SQL and existing fixture to source `e8cc4e2a957e26c083ac4297b527b7ce06d98c0e`. Preserve the published [candidate hashes](HAMMER_475_CANDIDATE.md). Run `node --test scripts/test-hammer-475-release.mjs` and, following Docker availability verification, `node scripts/test-hammer-475-linux.mjs` on the final committed candidate. Both lanes must also run the new protected-state, predecessor and Hammer queries before and after the change. Require the sole expected function delta, matching statement and catalog pins, negative cases, replay, protected data and verified disposal.
2. Require independent execution and data-integrity reviews and 17 successful checks in the two exact-candidate GitHub workflows. Under the owner-only, non-served `.git/forge-private-evidence/hammer-475` store the genuine `linux-<SHA>.json` and `independent-<SHA>.json` receipts, named owner approval, `recovery.json` and `custody.json` according to the [gate](../../scripts/lib/hammer-475-gate.mjs). Never substitute an earlier commit’s results.
3. Require a fresh dashboard inspection after review, within 24 hours of use, with the latest completed daily backup within 48 hours. Record UTC times separately. Acknowledge potential rollback of unrelated transactions and exclusion of Storage bodies. No restoration is authorized.

## Execution and verification

Use only `scripts/invoke-hammer-475-release.ps1 -Stage 475 -Candidate <full SHA> -Action <action>`. Run from the repository root on the exact candidate. Only the two existing pinned operational notes may be dirty. Use managed credentials and CLI 2.84.2. Never place credentials in arguments or evidence.

* **Observe** is a read-only predecessor observation. It does not consume authority, replace Preflight or qualify recovery.
* **Preflight** requires the complete evidence package. Verify project, lineage, ordered 474-version prefix and the one pending file. Compare installed 474 statements, Hammer functions and privileges, Henry and Anvil projections, protected records including history, financial and Storage metadata, owner access, Test configuration and lock state. Preserve the observed digest.
* **Apply** requires the additional exact `-Authorization APPLY-HAMMER-475-add27302`. Under exclusive lock repeat all checks, compare the digest, claim the window once and submit only the verified pending migration. Never retry a consumed window.
* **Automatic postflight** requires 475 installed, the pinned statement hash, exact successor function and unchanged privileges, 474 controls and protected data. Record the result. **PostVerify** is read-only reconciliation after consumption, including after expiry. A timeout, interrupted dispatch, unexpected history, digest drift or uncertain result requires a stop and readback. Do not infer rollback or issue a second push.

Retain the private Preflight output, including history count, minimum and maximum versions, SHA-256 of the comma-separated ordered versions and exact dry-run order. The Hammer projection pins four function definitions, owners and direct ACLs. It is narrower than the isolated database catalog. For §9 failures the shared CLI deliberately withholds raw streams. Preserve its exact sanitized exception where available and the stop receipt instead of capturing credentials or raw database output. Review this evidence boundary with the targeted amendment.

Use separate explicit authority for any hosted fixture writes or episode reconciliation. No historical root replay or unrelated certification is part of this decision.
