# Current-tail certification preparation

Status: offline readiness procedure, December 13, 2026. No acquisition, import,
target creation, execution window, hosted migration or deployment authorization.
Governance remains [DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md) and
[STORAGE_FULL_TAIL_CERTIFICATION.md](STORAGE_FULL_TAIL_CERTIFICATION.md).
Frozen contracts, historical evidence and current certification holds are unchanged.

From the canonical checkout, run:

```powershell
node scripts/prepare-current-tail-certification.mjs
node --test scripts/test-current-tail-certification-preparation.mjs
```

The first command reads pinned committed and working SQL/configuration only. It
prints candidate-bound manifests for H468/B1-55 through `20261211234322`, and the
24 files absent from the frozen H444 reference. All 24 follow that reference's
head; the reference is not a genuine source observation. Separately, one of the
18 later-adopted additions (`20261206050000`) precedes the old 450 scope's head
(`20261206100519`). Those old exact-prefix scopes must not be broadened implicitly.
Reconcile the exact missing set against independently observed restored history
before approving a continuation. Fresh B1 success alone proves no H upgrade.
Never use history repair, `--include-all`, frozen
SQL edits or renumbering to force the old coordinator through this discrepancy.
Any necessary database correction requires its separately reviewed forward-only
migration and complete owner/dependency/RLS/grant/function contract.

The preparation output cannot select a connection, create migration workdirs,
generate approval hashes/windows, bless a generated catalog as expected, or issue
success receipts. Its missing/backdated inventory is a planning input only.

Required sequence, with each gate remaining closed until its actual evidence exists:

1. Independently approve authentic source acquisition and restricted handling.
   Existing confidential evidence must be verified through its supported guarded
   path; this procedure neither decrypts nor inspects customer rows/secrets.
2. Select and independently review two non-production historical targets. Prove
   compatibility and isolation/neutralization. Use a supported exact Storage
   restoration method, or the separately approved H444-ER-1 generation-translation
   recovery contract with all six controls proven for the actual source and
   target. The original exact-version criterion remains historical evidence;
   provider confirmation is not a prerequisite to preparing the approved
   alternative. Bounded implementation/proof authority does not authorize an
   authentic import. No target or authentic recovery result is established by
   this plan.
3. Separately approve initial import using the existing
   [isolated restoration preparation](proposals/H444_ISOLATED_RESTORATION_PREPARATION.md)
   gates. Bind actual program/source/target/isolation digests, supervision,
   one attempt, zero retries, fixed window, cost/cleanup and encrypted retention
   controls. Do not generate a window before owner readiness or preapprove future
   receipts. No cloud resources or spending are authorized here.
4. Reconcile actual restored membership and financial/Storage prerequisites with
   the current manifest. Review an explicit successor execution/catalog contract
   covering the final tail. Old 446/447/448 executors and certificates remain pinned;
   repository recognition and a fresh-install CI result do not extend them.
5. Under separate execution authority, verify H/B1 in both privilege modes,
   strict catalog/ACL/RLS/Data API parity, canonical Storage HTTP bodies and exact
   identities, financial inactivity and same Test/Live paths, application behavior,
   concurrency, stale writers, fencing/drain and the relevant security regressions.
   Only the recorded wrappers version exception is permitted.
6. Obtain independent completion review and exact cleanup/retention receipts.
   Production physical recovery certification and release authorization remain
   separate gates. No current source or synthetic result lifts historical suspension.

The immediate handoff is the candidate-bound preparation JSON, the original
restoration requirements, exact unresolved source/target/capability decisions and
the independently observed evidence when available. Do not fabricate placeholders
as signed approvals or operational results. Recording device/playback acceptance
does not certify canonical cloud persistence or historical restoration.
