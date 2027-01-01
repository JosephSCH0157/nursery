# Forge Database Operations

This is the supported operating runbook for Forge database development. `DATABASE_ARCHITECTURE.md` explains the design. All examples run from `D:\nursery\nursery` in PowerShell and require Supabase CLI exactly `2.84.2`.

The selectable roots are historical lineage `historical-v1`, frozen through `20261020171522`, and fresh-install lineage `baseline-v1`, reserved for `20261021000000`–`20261021235959`. Both use the single shared tail beginning `20261022000000`; installed identity is held in `forge_meta.database_lineage`.

Before Docker-dependent work, run `docker info`. If it fails, stop and ask the user to start Docker Desktop; never start, restart, repair, or reconfigure Docker Desktop.

Before any database certification or historical-root migration execution, establish canonical frozen evidence and exact runtime bytes:

```powershell
node scripts/verify-frozen-git-evidence.mjs --scope all
node scripts/materialize-frozen-git-evidence.mjs --scope all
node scripts/verify-frozen-git-evidence.mjs --scope all --require-exact-worktree-bytes
```

The first command verifies immutable content from the current `HEAD` Git objects against the self-contained 451-file trust anchor derived from certified source commit `87524f872e76f24de631d1cbf58580674c9df2a9` and tree `85816e221aa31e05f2ce634a5ee785ae00db20f5`. The anchor is [frozen-evidence-trust-anchor.v1.json](baseline/v1-gate6b/frozen-evidence-trust-anchor.v1.json), and its independently pinned SHA-256 is `fca1dbd9f8d582db01a3cd03720b8feffb75ec243340f042b9df08adbb41ebcb`. Verification does not fetch or require the unpublished source commit; it rejects a changed or missing anchor, incomplete path membership, object or mode substitution, index or working-content changes, filters, and protected-path collisions. The materializer writes those already-verified blob bytes to the current isolated worktree. The final command proves execution-byte identity. Do not run the materializer in a checkout containing unresolved protected database edits.

## 1. Identify and validate a lineage

Validate the historical repository workdir without querying a database:

```powershell
./scripts/invoke-forge-database.ps1 -Lineage historical -Action Validate -Workdir (Get-Location)
```

Validate an assembled B1 workdir without starting it:

```powershell
./scripts/invoke-forge-database.ps1 -Lineage baseline -Action Validate -Workdir $workdir
```

For a running local B1 database, `Start`, `Reset`, and `Types` validate both its migration history and `forge_meta.database_lineage`. For the linked hosted H database, the only supported identification path is the read-only preflight:

```powershell
./scripts/invoke-forge-database.ps1 -Lineage historical -Action HistoricalPreflight -Workdir (Get-Location)
```

This checks that hosted history is a chronological prefix of H, reads the marker if present, lists migrations, and runs `db push --linked --dry-run`. It performs no migration. It now requires `SUPABASE_DB_PASSWORD` to already be present in the process environment: passwordless linked commands in Supabase CLI 2.84.2 create or rotate a write-capable temporary login role and are rejected by Forge. Never print, persist, or pass the password on the command line. Never guess a lineage from schema shape alone.

That process variable is a CLI safety boundary, not a requirement for routine
development or read-only investigation. Local development and both historical
certification lanes remain credential-free. Bounded hosted reads should use the
existing authorized Supabase MCP connection and return only sanitized project,
lineage, migration-history, and contract results. They must not invoke a
passwordless linked CLI command, because CLI 2.84.2 may create or rotate a
temporary write-capable role.

For an owner-authorized hosted deployment, Forge stores the existing database
password once in Windows Credential Manager under the current Windows user. The
governed deployment entrypoint retrieves it only around the authorized
operation, exposes it only as process-scoped `SUPABASE_DB_PASSWORD`, and clears
that variable in `finally`. Enrollment, rotation, and revocation are exceptional
administrative actions:

```powershell
./scripts/invoke-forge-managed-credential.ps1 -Action Status
./scripts/invoke-forge-managed-credential.ps1 -Action Enroll -Authorization ENROLL-FORGE-DATABASE-CREDENTIAL
./scripts/invoke-forge-managed-credential.ps1 -Action Rotate -Authorization ENROLL-FORGE-DATABASE-CREDENTIAL
./scripts/invoke-forge-managed-credential.ps1 -Action Revoke -Authorization REVOKE-FORGE-DATABASE-CREDENTIAL
```

`Enroll` and `Rotate` read the existing password through a non-echoing secure
prompt. The secret is never accepted as an argument, printed, written to the
repository, or made available to PR jobs. `Status` reports presence only.
Deployment-specific wrappers must dot-source
`scripts/lib/forge-managed-credential.ps1` and call
`Invoke-WithForgeManagedDatabaseCredential` only after their project, migration,
recovery, and explicit owner-authorization checks pass. This credential provider
does not itself authorize or select a migration.

## 2. Create a migration

All new migrations are T migrations in `supabase/migrations`; B1 and the first 414 H files are immutable.

```powershell
supabase --version
supabase migration new add_descriptive_name_here --workdir .
```

Stop unless the first command prints exactly `2.84.2`. Inspect the generated filename and stop if its version is earlier than `20261022000000`, collides with an existing version, or falls in the B1 reserved range `20261021000000`–`20261021235959`.

**Temporarily unavailable before 2026-10-22 UTC without separate version approval:** because CLI 2.84.2 derives the version from the current clock, it cannot create a valid T version while the clock is still inside the reserved B1 day. Do not rename that generated file. Remove the empty, unapplied candidate and wait, or request owner approval for an explicit version-reconciliation plan.

Write one transactional migration. Declare complete dependencies, owner, RLS, policies, grants/revocations, sequence access, trigger/function ownership, safe function `search_path`, and execution permissions. For an exposed schema, RLS and explicit Data API grants are both required; neither substitutes for the other. Do not rely on default privileges.

Run the certification in sections 5 and 6 before review. Do not amend an already-reviewed or applied migration; add a later T migration after owner approval.

## 3. Apply a shared-tail migration

For Hammer 475 use only the [475 entrypoint and evidence procedure](HAMMER_475_EXECUTION.md).
Registration grants no hosted authority.

For Henry 474 use only the [474 entrypoint and evidence procedure](HENRY_474_EXECUTION.md).
Registration authorizes no hosted writes. The single-use owner decision is pending.

The [Henry 473 entrypoint](HENRY_473_RELEASE.md) is registered for targeted
certification only. Hosted authority remains pending a separate exact owner decision.

The [Anvil 472 package](ANVIL_CUSTOMER_472.md) was applied and verified
on 2026-12-30 via `scripts/invoke-anvil-472-release.ps1`. Its single-use
authorization is spent. Never replay it. The production release hold continues.

For B1 certification, do not apply an individual file manually. Reassemble and certify B1; the assembler copies every root migration at `20261022000000` or later and verifies byte identity:

```powershell
pnpm certify:db:canonical-baseline
```

For a disposable B1 workdir created before the new migration existed, destroy it and create a new one rather than copying the file by hand.

Governed hosted shared-tail applications use single-purpose, version-specific
entrypoints. Each pins the Forge project, predecessor, migration bytes, and
installed count; requires fresh owner-reviewed recovery evidence, an enrolled
managed database password, exact operator authorization, and exactly one
pending version; and provides bounded Preflight, Apply, and PostVerify
operations. None is a general hosted SQL or migration executor. Section 6
lists every implemented entrypoint. Any T version without a named, certified
entrypoint remains unimplemented and unauthorized. Do not use `--include-all`,
`migration repair`, direct history writes, or B1 to force discovery.

**Not yet implemented/certified:** any unbounded or general historical-upgrade
executor. Only the version-specific entrypoints named here are governed.

### Closed H444 Quench security intervention (separate hosted approval)

Owner-authorized local procedure, 2026-11-24. **No hosted execution is approved.**
This is the sole pre-convergence security intervention: on the pinned Forge
project, at the exact historical-v1 444-version/six-column prefix, remove only
PUBLIC EXECUTE from the three signatures in
[`h444-quench-public-execute-correction.sql`](proposals/h444-quench-public-execute-correction.sql).
It is not a general SQL executor, migration shortcut, permission to skip 445–447,
or authorization to change any function body, role, grant recipient or data.
The missing Quench retry-helper repair is excluded.

The demonstrated necessity is that direct PostgreSQL clients can override
read-only defaults and supply JWT session settings; PUBLIC execution of the
finalization/enqueue SECURITY DEFINER routines then permits writes. Existing
authenticated/service_role grants, definitions, owners and search paths must be
preserved. The independently reviewed synthetic checks establish that narrow
correction, not actual source state or permission to execute it.

Before dispatch, the owner must confirm the independently reviewed exact
`forge.h444-quench-acl-authorization.v1` digest for the clean candidate, source,
three-function SQL/observation hashes and convergence migration hash, security
necessity, operator/reviewer, cost ceiling, 30-minute-or-shorter UTC window,
recovery plan and private evidence custody. The reviewer must be distinct from
the operator. Preserve the original full catalog using the existing canonical
catalog-row query in a read-only snapshot with `SET LOCAL search_path=pg_catalog`
(the receipt pins `catalogContext=search_path=pg_catalog`), the exact six-column history and lineage commitment, and
the existing financial/Storage commitments. Any fresh protected financial
observation needs its own explicit scope; do not reuse a consumed authorization.
Record function OIDs, definitions, owners, configuration and expanded ACLs using
[`h444-quench-public-execute-observation.sql`](proposals/h444-quench-public-execute-observation.sql).
Independently predict the after-records by deleting exactly the three PUBLIC
EXECUTE entries. No other catalog entry may change. Incomplete original catalog
evidence is a STOP; scoped function observations are not a full catalog backup.

Supervised dispatch uses only the fixed, hash-verified correction payload on the
approved direct verify-full endpoint with the explicitly designated existing
operator; never an arbitrary SQL path, changed reserved role or implicit credential
fallback. Verify source identity and exact history immediately beforehand.
Coordinate exclusive DDL ownership and verify the approved recovery evidence.
Persist a create-only, fsynced attempt containing authorization/SQL hashes and
candidate before sending the payload once; preserve it on every exit. The SQL
requires independently supplied before/after fingerprints and enforces a single
serializable transaction, 30-second statement, 2-second lock, 30-second idle and
60-second transaction limits. This does not authorize opening a connection now.

SQL NOTICE output is provisional, never proof of commit. Fresh read-only
PostVerify on a separate snapshot must prove the committed after-state, unchanged
original history/lineage/financial/Storage commitments and the full original-to-
corrected catalog delta. Independently approve that evidence as
`forge.h444-quench-acl-intervention.v1`. Retain raw before/after catalogs and
receipts; never rewrite an original observation, add a migration-history row,
or normalize the security delta away. An error before commit rolls back. A lost
response, interruption, expired window or failed PostVerify is a HOLD: no retry,
automatic PUBLIC regrant, or assumption of rollback. Reconcile read-only;
unexpected changes require a separately authorized recovery decision. No restore
or recovery action is implicit in this procedure.

The corrected source is explicitly **H444 plus the recorded Quench ACL
intervention**. Acquisition approval v3 binds its independent receipt and checks
the corrected full catalog and function identities inside the acquisition
snapshot before row extraction; existing v1/v2 approvals cannot select this
state. The encrypted six-artifact package retains the receipt and observed
catalog in its role/ACL artifact and binds them in source provenance. Principal
provisioning, owner-assigned Credential Index, confidential enrollment, and the
complete effective-capability review remain separate gates.

Restoration execution approval v3 uses the existing coordinator through ordered
445, 446, 447 and **448 / `20261125023622`**, with independent Apply/PostVerify
receipts. The new shared-tail migration receives the same bytes on H and B1,
accepts only the exact original or corrected ACL state, and converges both to
the corrected state. It must never be applied ahead of 445–447 or recorded
retroactively. Source correction and external-effect isolation are separately
accounted transitions. Final H448/B1-35 parity is exact, except the existing
wrappers compatibility rule; no Quench catalog exception survives convergence.
Both privilege modes and original financial/Storage/recovery/release gates remain
mandatory. No H447 completion is substituted for the new H448 completion.

### Storage billing successors 441–444 (separate hosted authorization required)

The four fixed entrypoints below pin project `wtvdjndyxegudufrompx`, historical
lineage, payload ancestor `d3a481eaf5b688cbefe4ad1314a52446d5bd6a22`, Test financial
mode, and the exact migration bytes. They are not a general upgrade executor.

| Entrypoint under `scripts/` | Required predecessor / count | Target / count |
|---|---|---|
| `invoke-storage-billing-441-hosted-deployment.ps1` | `20261105025313` / 440 | `20261111180013` / 441 |
| `invoke-storage-billing-442-hosted-deployment.ps1` | `20261111180013` / 441 | `20261111185031` / 442 |
| `invoke-storage-billing-443-hosted-deployment.ps1` | `20261111185031` / 442 | `20261111192458` / 443 |
| `invoke-storage-billing-444-hosted-deployment.ps1` | `20261111192458` / 443 | `20261111201029` / 444 |

Each invocation validates the original canonical historical root/linked lineage.
It then uses a private **migration-only** workdir containing the committed prefix
through its fixed target. The checkout, linked project and canonical directory
are not changed. Only the other three explicitly certified later successors may
be absent from a prefix: new, missing or changed root migrations are rejected.
Historical bytes come from Git objects, avoiding newline conversion. Exact prefix
bytes are rechecked immediately before Apply, and the CLI dry-run must contain
exactly that one target. No extra pending version is accepted or silently applied.

`Preflight` requires fresh v2 Management API recovery evidence with approval
reference prefix `FORGE-STORAGE-441:` (or the corresponding number). It independently
re-observes that backup using the existing managed capacity-read credential.
Existing managed database credentials are required; no passwordless linked CLI
operation, credential enrollment, or rotation is performed. Preflight makes only
authenticated database reads and a dry-run; local temporary files are removed.

After explicit owner approval, invoke each stage separately, never as an automatic
four-stage loop. Stages 442–444 additionally require `-PredecessorAuthorizationSha256`
identifying the preceding successful PostVerify receipt. The fresh financial
fingerprint must still match that receipt; drift stops the release for review.
For example, with privately supplied values:

```powershell
./scripts/invoke-storage-billing-441-hosted-deployment.ps1 -Action Preflight -Operator $operator -RecoveryEvidencePath $reviewedEvidence
# Only after the owner approves this exact stage:
./scripts/invoke-storage-billing-441-hosted-deployment.ps1 -Action Apply -Operator $operator -RecoveryEvidencePath $reviewedEvidence -Authorization $ownerToken -AuthorizationSha256 $approvedCommitment
./scripts/invoke-storage-billing-441-hosted-deployment.ps1 -Action PostVerify -Operator $operator -AuthorizationSha256 $approvedCommitment
```

Owner-issued Apply tokens must begin
`FORGE-STORAGE-441:wtvdjndyxegudufrompx:20261111180013:`; each later stage requires
its own number/version and separately approved SHA-256 commitment. Tokens are not
generated by the tooling. Recovery evidence and Apply authorizations are consumed
with create-only durable local markers before the one CLI push. Preserve these
private records. Apply fingerprints protected financial authority, billing
projections, receipts and financial mode before and after execution; concurrent
legitimate changes also fail this conservative verification and require review.

Successful Apply performs immediate PostVerify. A lost response, timeout or
interrupted process is **not** permission to repeat Apply. Use PostVerify with
the original commitment: it reads the durable attempt fingerprint and independently
verifies installed count/head, cumulative Storage functions/ACLs/RLS/triggers and
unchanged financial evidence. If the migration was not installed, PostVerify fails;
inspect the actual state and obtain fresh recovery evidence and authorization
before another attempt. If installed but checks fail, stop and recover forward.
Never rewrite history, drop guards or assume a database rollback. A later stage
requires the predecessor's complete cumulative contract, not merely its version.

These scripts do not deploy code, observe/approve quarantine objects, change
financial mode, grant capacity or charge customers. Capacity enforcement can
restrict additions until separately authorized exact-object quarantine and usage
reconciliation complete; deletion remains governed by existing authorization.
Authentic historical financial-state equivalence is not supplied by these tools.
The release owner must resolve any policy requiring that certificate separately.

### Storage successors 445–446: offline preparation only

Status: **Release blocked; fixed wrappers prepared with Apply disabled.** These helpers
do not extend the operating scope of the 441–444 entrypoints above.

The separate `invoke-storage-billing-445-hosted-deployment.ps1` and
`invoke-storage-billing-446-hosted-deployment.ps1` wrappers now collect linked
read-only Preflight/PostVerify observations, use the cumulative successor
contract, and retain exact predecessor receipts, financial fingerprints,
fresh backup evidence, durable single-use attempt records and one-version dry
runs. The 444 predecessor receipt retains its original payload identity.
Both wrappers reject Apply **before credentials or network access**, independently
of the policy-level hold. Removing either hold is not tonight's authorization.
Their migration-only linked staging helper is separate from the unlinked helper
below; neither stager connects or creates a snapshot. No hosted run is claimed.
See the [November 19 checklist](../releases/pr92-morning-checklist-2026-11-19.md)
for preparation evidence, pause limitations and remaining release gates.

The closed successor contract in `scripts/lib/storage-successor-release-contract.mjs`
pins migration/configuration source commit
`4de38126e51070ea4b5e90b418f1e66e5b7095f0`. This is a source identity, not a
certification result. The only targets are:

| Target / count | Exact predecessor / count | Predecessor receipt payload |
|---|---|---|
| `20261113175455` / 445 | `20261111201029` / 444 | `d3a481eaf5b688cbefe4ad1314a52446d5bd6a22` |
| `20261113214832` / 446 | `20261113175455` / 445 | `4de38126e51070ea4b5e90b418f1e66e5b7095f0` |

Offline package preparation and verification require no database or Docker:

```powershell
$package = node scripts/prepare-storage-successor-hosted-workdir.mjs (Get-Location).Path 20261113175455
node scripts/prepare-storage-successor-hosted-workdir.mjs (Get-Location).Path 20261113175455 $package
```

Use `20261113214832` for the second target. Packages are bounded migration/config
materializations under `.git/forge-private-evidence/storage-successor-release`,
not source checkouts. They contain the exact Git-byte prefix and required email
template. They are unlinked, contain no connection descriptors or credentials,
and record `certification: BLOCKED`. Do not link or apply these packages. Package
verification rejects added, missing, changed, or linked files and changed
configuration dependencies.

The two `verify-storage-billing-445-hosted-deployment-policy.mjs` and
`verify-storage-billing-446-hosted-deployment-policy.mjs` tools validate supplied
JSON only. They do not collect or authenticate hosted observations and cannot
issue an Apply or verified-stage receipt. Their `policyInputOnly` output is not
a hosted preflight/postverification certificate. Preflight inputs must include
`--state`, `--operator`, `--predecessor`,
`--predecessor-authorization-sha256`, `--recovery`, and `--observation`.
All Apply requests fail on the checked-in historical-certification hold, even
with a syntactically valid owner token. No environment variable or caller flag
waives that hold.

`supabase/tests/storage_successor_hosted_release_contract.sql` adds cumulative
catalog/ACL/RLS/trigger checks for exact-version historical exclusions and
manifest publication. The existing guarded CI collector checks it alongside the
unchanged 441–444 contract. Adding that check does not mean it has run, and a
synthetic B1 result cannot establish historical equivalence.

The exact blocker and authentic predecessor requirements remain in
[`STORAGE_FULL_TAIL_CERTIFICATION.md`](STORAGE_FULL_TAIL_CERTIFICATION.md).
No known owner-approved, restorable authentic H444 snapshot is available.
Completing authentic H certification through 446 and comparing H/B1 outcomes,
then completing and certifying a hosted executor, requires a separately approved
continuation. No snapshot acquisition, cloud infrastructure, entitlement
activation, merge, or deployment is part of this offline procedure.

The versioned logical-restoration evidence contract in
[`STORAGE_FULL_TAIL_CERTIFICATION.md`](STORAGE_FULL_TAIL_CERTIFICATION.md#logical-restoration-evidence-contract-v1)
and its validator at
[`storage-logical-restoration-certification.mjs`](../../scripts/lib/storage-logical-restoration-certification.mjs)
support offline validation of a separately owner-authorized, authentic logical
H444 restoration. The validator does not export or restore data, access a hosted
database, execute migrations, authorize release execution, or issue a hosted
certification receipt. Its evidence method does not replace the required
production physical-backup recovery certification gate or modify the existing
physical-provider restoration contract.

The same guarded restoration coordinator also implements the separately
versioned logical v2 route through 447, described in
[Isolated logical execution through 447](STORAGE_FULL_TAIL_CERTIFICATION.md#isolated-logical-execution-through-447-v2).
It requires an already restored, independently approved H444 package, a clean
candidate-bound checkout, a non-production target and per-stage verification.
The existing physical approval remains restricted to 446. Completed logical
behavior/parity evidence needs a separate independent approval after execution;
v1 receipts and the unsigned 447 proposal cannot authorize this route.
The full-tail B1 runner's opt-in `-IncludeAdmission` supports B1-34 in both
privilege modes. Its default and historical synthetic boundary remain unchanged.
These local implementation capabilities neither enable the held production
445/446 wrappers nor create a production 447 executor. Export, confidentiality
handling, restoration, actual certification and production release each retain
their separate authorization boundaries.

Logical restoration v4 adds an explicit immutable intervention-origin binding
while preserving the current executable candidate and all v3 convergence gates.
The [isolated restoration preparation procedure](proposals/H444_ISOLATED_RESTORATION_PREPARATION.md)
defines the separate pre-import isolation, plain-SQL import, exact original
Storage restoration and actual-receipt handoff requirements. It is local
preparation, not a target creator or importer. A provider-supported exact-identity
Storage capability must be proved for the selected target before restoration
approval. No execution window or hosted authority follows from this procedure.

The existing H444 exporter now includes a separately guarded acquisition route:
[`H444_OFFLINE_INTEGRATION.md`](proposals/H444_OFFLINE_INTEGRATION.md#guarded-acquisition-extension-2026-11-24-not-executed).
It requires a new independently pinned acquisition approval, a clean candidate,
verified direct PostgreSQL TLS, the complete reviewed extraction scope and
restricted encrypted output. It reuses preserved Storage bodies only after
snapshot identity and byte reconciliation. The original synthetic route remains
isolated; synthetic tests do not authorize a live connection. This capability
does not provide an approved source package or remove the acquisition hold.

### H444-ER-1 execution and administrative closure — 2026-12-20 UTC

This section is the operating procedure for the owner's **Certification
Procedure Reform and Operational Reliability** implementation order (raw order
SHA-256 `737e899e2724eb62fb166c12c649036ba1f5d98cdaa197169acecbc4a35634fb`).
It separates confidential execution from subsequent administrative verification.
It does not authorize an authentic inspection, decryption, restoration, hosted
change, production deployment, financial activation, spending or certification
PASS. Historical packages, consumed operations, failed checks, late reviews and
accepted evidence remain unchanged. The release hold and Joe's physical Anvil
acceptance remain in force; local recording acceptance does not certify canonical
cloud persistence or historical/full-tail recovery.

The [administrative closure contract](../../scripts/lib/h444-er1-administrative-closure.mjs)
validates prospective metadata authority, bounded collection, independent review
and append-only terminal evidence. It does not itself grant confidential access
or certify an actual operation. The [bounded recording entrypoint](../../scripts/record-h444-er1-administrative-closure.mjs)
validates already supplied control metadata and emits a derived record to stdout;
it does not perform live observations or write a private ledger. Actual private
publication requires independently reviewed admission and protected CreateNew
publisher adapters; an unbound writer or shell redirection is not a substitute.

#### Deadline classes and retained limits

| Purpose | Required treatment |
| --- | --- |
| Confidential access, credentials and authorized execution | Enforce the exact approved start, dispatch cutoff and end. Existing inspection grants remain at most 25 minutes for dispatch plus at least five minutes for termination/cleanup within a 30-minute operation. An administrative session never restarts a worker, renews a credential or extends confidential access. |
| Standing execution and custody authority | Preserve the grant's actual epoch, work/cleanup deadlines, retention cap, consumed reservations and revision allowance. The December 19 renewal's work and cleanup limits remain `2026-12-20T03:19:40Z` and `2026-12-20T04:19:40Z`; accepted-evidence custody remains capped at `2026-12-21T02:23:21.0365844Z`. This reform authorizes offline development and testing independently; it does not renew those confidential execution grants. |
| Resource/process limits | Retain the 1 GiB/four-process/three-CPU Job, no breakaway, supervised termination, bounded drains and output limits. Keep bounded input/startup, helper and shutdown waits. A requested termination is not proof that a process closed or that the Job reached zero. |
| Dynamic security observations | Keep the 30-second freshness requirement for host headroom and live parent/reviewer identity at admission. Recheck physical paths, identities, ACLs and exact source/runtime bindings at the applicable operation boundary. |
| Static preparation and code review | Complete before reservation/window issuance and the live parent wait. Exact unchanged reviewed bytes do not acquire a five-minute administrative expiry. A change in a binding requires documented replacement bindings and independent review; a stale dynamic observation requires a fresh observation. |
| Live handoff and metadata helpers | Keep the bounded 300-second live handoff and 10-second native metadata-query cap. Move model work, command construction and static review out of the live wait rather than arbitrarily increasing these limits. A late/invalid approval cannot start confidential execution. |
| Administrative observations | Use a separately granted, exact-scope metadata authority and a bounded collection session, independent of the expired execution clock. Each session is at most 30 minutes and ends by the metadata grant and custody limits. Permit at most 16 explicitly initiated sessions under the same unchanged grant; record their sequence and outcomes. A further session is not automatic and never consumes or renews a confidential inspection reservation. |
| Later review and append-only records | A bounded control snapshot collected under valid metadata authority may be reviewed and published after the collection session with its actual observation, review and publication times. Private publication must still finish before custody and the explicit record-write grant expire. Late verification remains late; it does not require reopening the acquisition or extending execution/data retention. A public historical fact may be recorded later without new protected reads, but cannot resolve expired custody. |

Static code review precedes issuance. The separate operation-specific
precreation review binds the real reservation, UUID, window and context; it must
not be backdated before those values exist. That review has no arbitrary
five-minute age limit while its exact bindings remain unchanged. Current
physical/ACL, context and resource checks still precede directory creation, and
live admission observations retain their independent freshness requirements.

The retained operational limits have measured headroom. The six historical
handoff cases include successful live exchanges of 3.508–3.713 seconds and a
deliberately late publication at 301.149 seconds, correctly rejected by the
300-second parent. The R4 fourteen-case generated inspector proof took 394.038
seconds overall; independent review/post-ACL occurred before its earliest
expiry, but its final metadata read left only 0.400 seconds. These are distinct
workloads: they support moving administrative work outside the execution
deadline, not increasing confidential access. Recorded Windows ACL helpers took
approximately 0.85–1.10 seconds; their 10-second cap already provides substantial
headroom. Preserve those original timings and failures in their existing
historical records; a later passing test does not repair them.

Earlier synthetic harness entrypoints retain historical compatibility profiles,
including aggregate earliest-expiry and original-window checks. Those profiles
and their observed failures remain useful regression evidence; they are not
additional authorization gates for this version-3 post-execution metadata
procedure. Do not infer that every legacy timer was removed, invoke an old
profile to reopen protected evidence, or relabel an old late observation as
timely because the new administrative path supports later verification.

#### Memory-aware admission and supervision

Observe the Windows host directly before reserving an authentic inspection or
issuing its execution window. Require **3 GiB available** for new inspector
admission: the existing 2 GiB supervision/termination reserve plus the maximum
1 GiB Job budget. This is an admission requirement, not an increased Job limit.
The same 3 GiB admission applies to the new supervised 1 GiB metadata Job;
it is distinct from a standalone metadata helper.
Recheck at dispatch/worker creation and retain the **2 GiB running floor** and
**2 GiB minimum before metadata helpers**. Do not substitute Linux guest memory
for host availability or use an observation older than the permitted freshness
limit.

Insufficient prelaunch memory produces a deferred HOLD without consuming an
inspection reservation. During execution, resource pressure produces an
accurate HOLD and the reviewed bounded termination path; preserve actual close,
Job-zero, stage and artifact evidence. If termination or artifact protection
cannot be verified, closure remains unverified. No agent may stop unrelated
applications or alter Windows, Docker Desktop, paging, gaming, service or host
configuration to satisfy these checks. The owner's personal workload is not a
reason to begin a workstation infrastructure investigation.

The nested Windows/libuv compatibility work concerns local certification
tooling. The corrected path keeps the pinned Node and PowerShell broker, and uses
the [fixed console-free query source](../../scripts/lib/h444-er1-metadata-kernel-query.cs)
and [bounded builder](../../scripts/lib/h444-er1-metadata-verifier.mjs). The
12-program source graph and separate binding identify the exact source,
compiler/configuration, three installed .NET Framework files, build provenance,
GUI executable and receipt. Bind three distinct Node/broker/verifier identities
inside the existing maximum-four-process, 1 GiB, three-CPU Job. Retain the
10-second absolute and monotonic helper ceiling. A GUI PE header or static source
review alone is insufficient: the verifier must establish actual absence of its
console, the complete bounded Job membership, limits and context before any
private-metadata proof.

The December 20 generated R9 diagnostic retained two `CONHOST` actors in an
incomplete process-list prefix; the five-assigned/four-listed result remained
rejected. Generated R11 (`23c89a68-0176-466d-813e-17832e419c3b`) subsequently
observed a completed console API call with no own console handle. It stopped at
that mandatory guard before verifier creation, kernel approval or the file
identity probe. Its valid failed-run receipt established Node exit and Job zero
at `2026-12-20T04:51:21.3092833Z`, before its `04:51:58.865Z` cleanup end; that
closure is not a successful native proof. All earlier generated HOLDs, unused
preparations and review records through R11 retain their original dispositions.
API-reported empty exits and prior component proofs cannot replace missing
execution evidence.

The reviewed console-free build completed in 6.692 seconds within its unchanged
20-second work/10-second cleanup window. Generated R12
(`98faeae1-8142-4400-89dd-4576141f6684`) then established the complete native
proof on the exact 14-member fixture source vector and binary binding: normal
completion, a blocked Node event loop, and a synchronous pipe/helper stall.
Each case observed the console-free verifier, all three required actors within
four Job members, unchanged limits, actual helper closes, Node exit and Job zero
before its own cleanup deadline. Each also passed 20 compiled-parser cases and
the disposable 29-byte native/Node file-identity comparison. The longest query
broker interval was 916.8078 milliseconds, below 10 seconds; kernel receipts were
1,600–1,601 bytes within the unchanged 2,048-byte cap. Final raw proof SHA-256 is
`e354a9709381b24b5f50aaf0ecae0a06091e7c74c16477bc96a29a0bc1a73775`.
Independent review completed at `05:40:55.385Z` and was published at
`05:41:54.731Z`, explicitly as later administrative review of held generated
evidence. It does not claim execution, cleanup or review happened earlier.

Two separate, exact generated-identity observations found their named processes
absent at their recorded times: 19 PID numbers at `04:30:38.203–04:30:39.057Z`,
and 20 different numbers at `04:56:40.964–04:56:41.864Z`. They are not one
simultaneous snapshot or a guarantee of future absence. Three earlier generated
Node identities were not retained and remain UNKNOWN. Neither observation
establishes Job zero or timely historical closure. These tooling results do not
renew original execution/custody clocks, clear Inspection 08, authorize a
protected audit, certify authentic recovery or establish a production
vulnerability.

#### Closure states and continuation

| State | Evidence and consequence |
| --- | --- |
| `SUCCESS_VERIFIED` | Required successful execution, output integrity and actual process/artifact closure are independently established under their applicable authorities. This is not an authentic recovery or release certificate by itself. |
| `FAILED_VERIFIED_CLOSED` | The operation failed, and independent evidence establishes actual cessation/closure and the permitted artifact disposition. Preserve the failure; another authentic attempt still requires valid unused authority, reviewed correction evidence and fresh admission. |
| `LATE_ADMINISTRATIVE_VERIFIED` | A later, authorized metadata observation and review establishes current administrative closure. Preserve the original HOLD/failure, missed deadline, actual timestamps and any historical uncertainty. Do not claim timely execution or certification success. |
| `CLOSURE_UNVERIFIED` | Process termination, an owned helper close, Job state, custody, output identity or another required fact is unresolved. Further authentic execution remains HOLD; a blanket positive statement cannot override a contradictory or unknown observation. |
| `SECURITY_INCIDENT` | Evidence establishes unauthorized continued access, a custody breach or another actual security/confidentiality failure. Preserve the evidence and hold affected execution. Unknown closure alone is not proof of an incident. |

A prospective metadata grant must be issued and independently reviewed before
the operation's confidential source access. It must identify its operation and
source authority,
allowed records/attributes, known process identities, permitted output names,
collection limits and retention boundary. Use a closed, deny-by-default input
map; no implicit/transitive reader may enumerate private directories or reopen
older inspections, acquisition contents or inventory payloads. Preserve
physical-location, reparse/link, pre/post identity and owner/SYSTEM ACL guards.
Keep operator/reviewer separation. Newly measured metadata hashes must not be
called preexisting commitments, and current PID absence must not be presented
as absence at the original deadline.

After a collection session expires, do not continue protected observations under
that expired session. An explicitly initiated later bounded session may reuse
the same still-valid prospective metadata grant, subject to its remaining
16-session budget, exact scope and custody deadline. Ordinary continuation under
that unchanged grant needs no new owner signature per session. Recording a late
review from an already held, allowlisted control snapshot does not renew data
access; private publication still requires unexpired custody and record-write
authority. Use the separately named version-3 administrative terminal, retaining
the original version-1 records and timestamps unchanged. A late public historical
record cannot grant a private publication right or resolve expired custody.
Confidential artifacts or unresolved termination continue to block new
authentic execution; no administrative transition resets an operation or retries
the inspection.

Routine tooling corrections within unchanged authority, confidentiality
protections and acceptance semantics require recorded changes, appropriate
generated-fixture tests, independent review and exact replacement artifact
bindings. They do not require a separate owner approval for every technical
correction. Material changes to data access, safeguards or certification
standards still require explicit owner approval. Retain superseded packages and
the original evidence rather than rewriting them.

#### Inspection 08 remains held

Inspection 08's operation `a3802733-9dea-493b-a2df-c31ea87216a0` retains its
original HOLD and expired `2026-12-19T21:30:28.759Z` end. The public record shows
the publisher actually closed with code 1 at `21:14:31.759Z`; the parent reported
WAITING then HOLD and actually closed at `21:19:22.589Z`. The first retained
later low-memory sample is `21:23:19.581Z`. That later condition prevented
administrative verification; it does not establish why the publisher originally
refused. The exact failed assertion was not retained, and the fixed diagnostic
metadata provides grouped reasons only.

Current NoJob/Job-zero, named-process absence, slot/final disposition and a
verified authentic inventory remain unestablished. The earlier bounded audit proposal
`9e9145a33df7ca5e2560bb82c71afcdccabd29d2b9226ce339311f197acfc87f`
is historical. See Current H444 preparation and acceptance below.
The general administrative contract's 16-session maximum does not expand this
exact successor: its proposed scope permits **one metadata collection only** and
at most 16 explicitly initiated publication attempts from that same held,
allowlisted snapshot. A failed or expired collection does not authorize another
collection. Publication continuation cannot reopen protected records, repeat
source access or reset the original inspection.
Do not apply prospective authority retroactively, consume reservations 09/10 to
test administrative machinery, access the accepted acquisition, delete a slot
or manufacture timely closure. Preserve every original deficiency and the
previous late-review publication record.

The pure standing-authority adapter can verify supplied Inspection 08 closure
fixtures; it is not wired into live reservations 09/10 intake. Passing that
adapter does not resolve the current gate or establish readiness for a future
authentic dispatch. Reviewed intake bindings and unexpired source authority
remain prerequisites to any such operation.

### Production-focused certification realignment — 2026-12-20 UTC

The owner's **Forge Production-Focused Certification Realignment** order
(SHA256 `e003119ade01c09c18671dccfe2e75f0fc198ea018a600925f54079ec15c15ed`)
suspends further Windows-specific inspection-tooling remediation. Preserve its
Windows implementation/results and all failed packages. Substantive authority,
custody, closure and acceptance requirements in the preceding canonical section
remain operative unless explicitly amended by the owner.
Do not repair its PowerShell digest alias, CLR/Job supervision, console-host or
handoff machinery as part of the replacement approach. These failures have not
established a production application vulnerability.

The December 20 metadata audit under package `5875066c…` consumed its one
collection and returned HOLD at `NATIVE_ACL_AND_EXACT_PID_QUERY`. Independent
review verified termination of its **new** metadata Job at
`2026-12-20T07:16:37.5522824Z`. Original Inspection 08 remains HOLD/LATE with
closure unverified. Neither this realignment nor a Linux test clears it, resets
its marker, renews confidential access or permits a further private observation.

#### Selected local execution lane

Use the already running Docker **Linux** engine with the existing cached
`node:20.20.0-bookworm` image, fixed image ID
`sha256:65b74d0fb42134c49530a8c34e9f3e4a2fb8e1f99ac4a0eb4e6f314b426183a2`.
It supplies the same Node version used by Forge's Linux CI. WSL Ubuntu is
installed and stopped; its runtime has not been qualified and it is not selected.
No Docker Desktop launch, restart, repair or configuration change is permitted.

```powershell
node scripts/run-production-certification-linux.mjs --prepare
node scripts/run-production-certification-linux.mjs --generated-only
```

The entrypoint checks `docker info` before Docker-dependent work, never pulls or
builds an image, and accepts no authentic input, connection, credential, target,
decryption or restoration flag. It creates one task-owned fixture container,
verifies its configuration before starting it, and verifies cleanup afterward.
The container has no network or host ports, a read-only root and five individually
bound read-only public code files, UID/GID 1000, no capabilities, no-new-privileges,
512 MiB memory, two CPUs, 64 PIDs and a bounded disposable `/tmp` tmpfs. No checkout,
`.git`, private-evidence directory, Docker socket, acquisition or environment
file is mounted. No clone or runnable source snapshot is created.
These are generated-lane resource caps, not an adopted authentic-execution policy
or a waiver of existing confidential-process limits. Every Docker command binds
the local Desktop Linux named pipe on Windows or `/var/run/docker.sock` on Linux;
remote/context/TLS/config environment overrides fail closed. Ambient Docker
contexts cannot redirect creation or cleanup to a hosted daemon.

Existing platform-neutral recovery validators and generated six-control tests
run unchanged. Additional in-container assertions verify the real Linux runtime,
effective restrictions and source digests. This establishes a portable generated
verification lane. It does **not** execute application SQL, Supabase Storage HTTP,
an authentic import or current-tail historical convergence. Reports always keep
those claims false. Do not promote a generated result into production readiness.

#### Generated native database and Storage continuation (December 20)

The separate entrypoint `scripts/run-production-certification-database.mjs` extends the policy-only lane. It accepts generated fixtures only, never an authentic input, remote database URL, hosted credential or restoration command. Preparation checks public source/tool bindings and Docker metadata, including `docker info` and cached-image inspection; it allocates no resources and accesses no private evidence. Docker must already be available under the canonical ownership policy.

```powershell
node scripts/run-production-certification-database.mjs --prepare
node --test scripts/test-production-certification-process.mjs scripts/test-production-certification-database.mjs
```

Execution requires a prior independent source-review receipt bound to the exact candidate and LF-normalized source vector in the ignored public generated-receipt directory. Use `--execute --review=<receipt.json> --output=<new-proof.json>` beneath `artifacts/tmp/production-certification`. Recheck clean HEAD, the source vector and frozen migration/configuration bytes after execution. Generated execution and its review confer no confidential-access, restoration or production authority.

The fixed selector verifies frozen B1 bytes and the 54 identical shared-tail successors. Ordinary Supabase CLI **2.84.2** installs the governed 24-version prefix through `20261104071802`, establishes the canonical disposable Hearth/Luna prerequisites, installs two more versions through the 26-version checkpoint `20261104212918`, then applies the remaining 29 through `20261211234322`. Both permissive and restrictive bootstrap-default lanes are required. Restrictive mode revokes exactly six documented ambient postgres defaults before any B1 application DDL; no application grants, RLS, functions or fixture assertions are weakened. Never replay historical roots, fabricate H markers, repair history or use `--include-all`.

The CLI is the official public Linux archive with SHA256 `620a5f6ea7b60f9b4fe112a5d72464ea0e53d04022035641674a2e6d121e0eb5`. Its cache is public ignored tooling, never recovered from private evidence. Canonical configuration bytes remain pinned; the only local projection changes `db.port` from 55322 to 5432 for the isolated loopback namespace.

Bootstrap must preserve the pinned PostgreSQL image’s supported ICU provider and UTF-8 encoding. CLI 2.84.2 inherits its PG17 initialization arguments; manual initdb must not substitute libc defaults. Record and verify provider, locale, collation, ctype and encoding for all three initial databases before application DDL, retaining the stricter 0700 data-directory mode. Correct initialization rather than changing the reference, query ordering, ACLs or allowed differences.

All resources are task-owned, image-pinned and tmpfs-only, without host mounts, published ports, external network, capabilities or writable roots. Auth is migration-only and is removed before the DB/Storage/runner phase. Caps are DB 2560 MiB, Storage 512 MiB and runner 768 MiB (3840 MiB concurrent maximum); earlier Auth uses 256 MiB. A 192 MiB executable `/tools` tmpfs holds only the pinned public CLI; data and temporary-file mounts remain noexec. Generated host/guest reserves are at least 512 MiB, distinct from confidential inspection admission. Record measured cgroup peaks, CPU counters, process/OOM observations and timings; label unmeasured phases explicitly. Never restart Docker or unrelated services to pass.

An independent strict reference gate compares every catalog commitment at both checkpoints against the existing approved 24-version owner/Hearth and 26-version Hammer-canary references. It verifies original stored integrity and mechanically C-orders the same approved entries. Each capture leaves the connection-default search path unset and records its actual value; historical captures did not record the full path. Both privilege modes compare all entries, including every default ACL, against the same respective frozen expectation. Only the existing exact wrappers exception applies. A mismatch holds that qualification while independent full-tail checks continue; it never updates an expectation.

For complete same-context 26-to-55 evidence, the unchanged canonical-row query executes under repeatable-read **READ ONLY** with `search_path=pg_catalog`. Existing psql transfers the bounded result into fresh, unset-before-use `gset` variables. A separately explicit read-committed **READ WRITE** transaction stores each result in one newly allocated PostgreSQL large object. Exactly two generated snapshots are admitted, each at most 64 MiB; this is data-only fixture storage, not a read-only write or an authentic restoration. There are no new schemas, grants, roles or global configuration changes.

Each snapshot binds its server-created OID, full byte count/hash, existing `supabase_admin` owner and owner-only SELECT/UPDATE effective ACL with `lo_compat_privileges=off`. Fresh admission immediately before both captures and after cleanup verifies the fixed PG17 internal primitives and rejects nonowner superusers or owner membership/inheritance. Actual read and one-byte write probes for postgres, anon, authenticated, service_role and supabase_storage_admin must each fail with SQLSTATE 42501 inside a read-write rollback transaction; read-only 25006 is not privilege evidence. Preserve the first snapshot unchanged through the forward tail.

Full normal-postgres and admin maps must agree before and after each LO-only phase and cleanup: complete memberships, original per-row hashes, aggregate and every retained default-ACL canonical value. Financial fingerprints must remain unchanged. Exact `lo_unlink` of both bound OIDs must succeed, followed by read-only absence of their metadata and data pages. Unknown creation, identity, privilege or unlink results remain HOLD, followed by exact-owned container cleanup; no new grant or alternate user may patch around failure.

The complete final map and every added/changed/deleted canonical before/after body travel in **one** UTF-8 JSON document. A fixed dictionary shares exact text segments at literal backslash+n and comma-space delimiters; nested ordered references reconstruct all original bytes, including empty segments. Require a C-byte sorted unique, fully used dictionary and strict references/types/nulls. Validate every 64 MiB body and the 128 MiB combined expansion budget before any join, then apply the unchanged complete membership and canonical SHA256 assertions. The body is at most 8,388,607 bytes, reserving one psql LF within the unchanged 8 MiB stdout cap. Oversize results return one bounded measured HOLD with original/encoded sizes and category statistics; never split the payload, drop fields, substitute opaque digests or raise the cap. SQL retains its 30-second statement and existing transaction/resource limits.

The former file-writer path is not a passed alternative. Preserve its file-mode and unsupported-tool failures, and the later LO output-bound and encoding-timeout attempts, each with its actual disposition. The selected LO method does not relax file-mode assertions or retrospectively certify failed attempts. Preserve both obsolete fixed snapshot names as absence-only checks.

The legacy financial-repair fixture uses a generated baseline profile: real signup/organization/workspace triggers establish prerequisites, and one source-bound historical **inactive draft DATA statement** runs inside the original rollback transaction. No historical DDL/history is replayed. Preserve every original financial assertion and verify all draft/policy/evidence/exposure fixture rows absent before and after rollback; canonical B1 data and activation state remain unchanged.

The full path exercises Storage HTTP creation, readback, replacement, metadata/owner/key/object identity, changed provider generation and denied read/write/delete conservation. The owner’s direct-delete authority remains intentionally withheld; service cleanup is exact-object scoped. Quench uses generated prerequisite rows with real constraints, current-tail decision RPC, fresh-session immutable receipt/applicability readback, authorization before replay, tenant RLS and stale metadata/manifest rejection. These are not thumbnail-rendering, external upload, provider dispatch, authentic recovery, canonical cloud persistence or physical-device acceptance claims.

The new nonfrozen versioned reference `docs/database/certification/baseline-v1-current55-expected-v1.json` binds all 17,145 source-reviewed full-55 commitments, the exact 55 migration bytes, unchanged query/context, frozen-26 context bridge, and complete independent review of 561 canonical changes plus 777 dependency triples. Its raw SHA256 is `88676601a383d46f5238be6684ac4d2f3563f3e5312f78f41efabe11f253a682`; its canonical aggregate is `96c3f04d60806ba29c79c6faac4ecf1982a868df76d99598f48ec7052ca8a998`. The reader requires exact bytes, complete unique C-ordered membership, original framing and source provenance. The unchanged exact wrappers 0.5.7/0.5.6 exception is the only permitted mapping.

A fresh normal-postgres capture under `search_path=pg_catalog` must match every expected entry in both privilege modes, including all nine default ACLs. Preserve complete decoded before/after evidence and record strict-gate diagnostics before rejecting a mismatch. No ambient-default difference allowance applies to this strict-55 gate; generic cross-lane fixture comparisons cannot waive it. Both strict-55 gates, both unchanged frozen-24/26 gates, actual fixture checks, exact cleanup and final source/configuration guards must pass. This independently reviewed ordinary tooling contract does not adopt an observation by itself, alter frozen expectations, certify authentic H restoration or authorize production.

The 182 pure checks passed on the exact five reviewed source files before commit; byte identity qualifies that component proof against code candidate `f3d9da467cb4c1171c334fbf15fd5be82486280e`. This is not a claim that the whole candidate was rerun as that earlier pure test. Generated Native17 executed the integrated strict gate on that committed candidate, with both native 55-version lanes passing. All 17,145 entries and nine default ACLs matched; the complete 561-change payload remained within the existing single 8 MiB transport and 30-second SQL bounds. Its retained proof is `artifacts/tmp/production-certification/database-native-17-f3d9da46.json` (SHA256 `f4285f47942d31f3174b70f438bd4be5377344269bd551737ae3285c8c930e9a`). Independent generated-runtime review `33f534fc720c6789157f1a2f2e6ea8a69c1e2bcbfb00cbfbcf2910deaeff2ad5` (reporting-only timing clarification `f720d7fb8e74ca7c14becaf149951b39d15bc8226a8da81596cd178bf3586849`) verifies the strict comparisons and exact-owned cleanup. Synthetic B1 success leaves authentic, hosted, inspection and release holds intact.

Existing PR Smoke run `49163772633` retains its precise scope: database-lineage installed 24 versions in both bootstrap modes; financial alignment installed 25 through `20261104143249`; the browser database installed all 55 in permissive mode. Restoring pending files did not apply them, and native39 restrictive recovery DDL was not restrictive B1 bootstrap. Preserve those completed results without promoting their scope.

Cleanup requires exact resource ownership/identity, actual bounded removal and absence checks. Ambiguous creation or unverifiable cleanup stays HOLD. Preserve prior failures, accepted evidence and local recording acceptance; synthetic success does not remove authentic, hosted or deployment authorization boundaries.

#### Current H444 preparation and acceptance

Use `node scripts/prepare-h444-certification.mjs --prepare linux` for generated
production work. Use the same command with `custody08` or `inspection09` for
separate, non-issuing authorization drafts. The two minimum preparation CLIs
and the 09 preparation CLI route here. To verify, feed the unchanged UTF-8 LF
output on stdin to `--verify` with the same lane. The verifier regenerates from
the current commit, compares the entire canonical package and rejects source
drift. Git bindings identify preparation sources only. They cannot replace raw
executable, runtime, fixture and independent preflight bindings at admission.
Run `pnpm test:certification:policy` for the integration checks.

The reform through 06c23128 and Linux realignment through 5f218119 govern.
The v1 minimum collector copied its session dates into every package. Its
external successor assembler also copied the one-shot source and recording
dates, required joint intake and printed new-decision language unconditionally.
JS and native validators enforced the same dates. The administrative v3
procedure was separate. The 557255e6 draft, its inner 673df256 draft, older
proposals and their external builders are historical only. The synchronous
assembler hook rejects regeneration. V1 model checks remain for evidence
interpretation. Live entry, reads and creation are retired. No missed clock,
consumed reservation, prior HOLD/LATE or late review changes.

- **Linux** uses the generated runners above, their own isolation, image,
  process, resource and cleanup checks. No historical host observation, Windows
  launcher, console count, private input or 08 closure gates this work.
- **Custody 08** remains HOLD/LATE and closure unverified. Windows is relevant
  only for the original local filesystem identities, ACLs and kernel context.
  A container cannot attest these facts. Use independently verified retained
  evidence first. The proposed reduced map binds four controls, eight absences,
  two directories and ancestors, pending zero-byte slot attributes and final
  absence, positive NoJob causality and one context-bound later boot. A later
  boot can support current cessation only. Preserve missing original exits and
  Job-zero as unknown. Require verified actual helper, collector and launcher
  closure, protected publication identity and independent terminal review.
  Reduction from the existing 40-record/51-PID contract requires explicit
  adoption, exact metadata authority and independent executable preflight.
  Do not reopen the acquisition or consume another inspection to close 08.
- The two concurrent owned actors and zero console hosts constrain private
  handle inheritance, output exposure and unobserved survivors for that
  proposed collector. Its sequential helpers establish no transitive count.
  A wrapper may itself consume a slot. Count all task-owned descendants and
  consoles through actual closure. The exact numbers are implementation bounds,
  not product dependencies. No equivalent replacement has been established
  or adopted. Keep collection held. Windows remediation remains suspended.
- **Inspection 09** has no admitted executor. Resolve actual custody independently,
  qualify a supported environment and exact bindings, then require fresh owner
  source authority and a separately scoped prospective administrative grant
  before confidential access. The existing DPAPI CurrentUser seal requires
  the original user context. Linux cannot independently unseal it. Preserve
  existing confidential supervision pending reviewed, approved equivalence.
  The v1 five-minute issuance interval is historical. Preserve actual dynamic
  observation freshness and operational limits separately. Inventory does not certify
  historical recovery, full-tail convergence or cloud persistence.

`--check-bounds custody08` and `--check-bounds inspection09` accept canonical
two-space JSON plus LF on stdin with exactly `draft` and `proposal`. Supply UTC
`notBefore`, `workEndsAt`, `cleanupEndsAt`, `metadataNotAfter` and
`privatePublicationNotAfter`, plus `confidentialAccessNotAfter` only for 09.
These are proposed outer bounds only. A valid comparison stays HOLD. Actual
issuance requires fresh, independently bound scope, valid retention and
unexpired authority at every access. No cap extends an existing permission.
Keep the 30-minute operational envelope, helper cleanup margin, 09 dispatch
and cleanup split, one collection for the proposed 08 scope and zero retries.

For prospective v3 cases, use the administrative procedure above and
`node scripts/record-h444-er1-administrative-closure.mjs --record-supplied-metadata`
on already held sanitized controls. Record actual times even after private
rights expire. No arbitrary public review cutoff applies. No private read,
publication, new attempt or retroactive 08 grant follows. Private publication
requires its own still-valid permission and custody. Unresolved facts stay held.

For a technical correction use `--assess-replacement LANE PRIOR_SHA256` with
the independently retained prior package digest and canonical stdin containing
`previous`, `current` and the administrative routine correction `review`.
Compare scope, authority, safeguards and acceptance terms. Record generated
tests and independent review of both binding vectors. Missing review holds the
correction. Equivalent corrections need new bindings and no additional owner
decision. A material change requires adoption. Neither result issues access.

#### Production relevance and minimum remaining evidence

| Requirement | Classification and minimum evidence |
| --- | --- |
| Tenant isolation, authentication and authorization | Production security requirement. Exact-candidate RLS/Data API and cross-tenant positive/negative tests; actual deployment exposure must be distinguished from source integration. No new production defect was established by the Windows failures. |
| Financial accounting and spending controls | Financial/data-integrity requirement. Preserve genuine Test state, canonical accounting/admission and identical Test/Live product paths. Require relevant failure/concurrency/regression evidence; no financial activation or external execution. |
| H/B1 current-tail migration convergence | Data-integrity/certification requirement. Preserve real history, frozen H/B1 bytes, ordered shared-tail membership, owners/ACL/RLS and configuration provenance in both privilege lanes. Older prefix certificates do not certify H468/B1-55. |
| Canonical Storage identity, content and persistence | Production functionality/data-integrity requirement. Qualify existing original-object verification, then establish the selected restoration method's actual application/FK/accounting/tenant/CAS/brand/provenance behavior and required HTTP readback. Synthetic model tests cannot discharge this. |
| Authenticated application lifecycle and Quench | Production functionality/security requirement. Reuse unchanged accepted paths; obtain missing exact-candidate authenticated reload/persistence, authorization, publication/recovery and integrated results. No real publish or provider spending is authorized here. |
| Six ER-1 recovery controls | Substantive data/security requirements if that route is adopted: canonical identity/content, financial semantics, tenant/quarantine, stale-writer protection, brand authority and immutable provenance. Keep all six; do not substitute a platform change for their evidence. |
| Inspection 08 process/access cessation and protected artifact disposition | Necessary custody obligation, separate from product functionality. Independently establish what actually launched, actual cessation/owned-helper closure, and stable protected artifact identity/disposition. Preserve unknown historical observations. Further protected reads require new exact-scope authority. |
| Accepted acquisition custody/retention | Necessary custody requirement. Preserve accepted evidence and exclusions, with actual retention cap `2026-12-21T02:23:21.0365844Z`. No implicit extension, transfer, decryption or restoration. |
| Windows Job/console/CLR/PowerShell and native-path implementation | Windows-specific implementation limitations. Repair suspended; do not reproduce these mechanisms in Linux or automatically classify them as production defects. Retain the original results and applicable evidence protections. |
| Fixed 40-record/51-PID collection and five-record publication shape | Inspection implementation/administrative requirements, not independently demonstrated product dependencies. A reduced causal closure proof is a **proposed** replacement; mandatory existing gates remain until owner adoption and independent procedure review. A listener snapshot alone is insufficient. |
| Late review or missed historical administrative deadline | Preserved administrative deficiency. Actual later evidence can establish later facts under valid authority; it cannot make the old operation timely or successful. |

#### Evidence reuse and amendment boundary

Reuse authentic Gate 5F **411-to-415 migration-history metadata** restoration,
original **475-object / 447,475-byte** Storage verification, verified successor
bytes 445–450, qualified fresh B1 evidence, native synthetic recovery/control and
media evidence, unchanged application/financial regressions and Joe's Anvil
physical acceptance in their recorded scopes. No Anvil device retest is required
by this tooling change. Local recording acceptance remains distinct from
canonical cloud persistence.

Gate 5F did not import customer/financial rows or Storage objects. Original
Storage point verification was not a transaction-consistent H444 export or target
restoration. Accepted acquisition 02 is not a completed import receipt.
Successor/fresh-B1/synthetic proofs do not establish authentic current-tail H/B1
convergence. Existing Linux PR Smoke run `49163772633` passed at exact candidate
`5cddf21b256262463f249d0246a96c3bcc8b9ab2`, including the whole-workspace integration,
build, fast/media and real Hearth Ready/Anvil persistence browser jobs; frozen
verification run `49163892057` also passed. Reuse those actual results for their
unchanged source scopes, not as an exact-current-candidate or authentic recovery
certificate. Integrated Daybreak source corrections
must retain per-finding disposition; scan omission is not closure or deployment.

The owner must explicitly adopt any change to mandatory acceptance standards:
for example ER-1's relocation of Storage-delivery acceptance to final recovery,
a reduced Inspection 08 closure contract, generation-translation acceptance or
replacement of a physical-backup certification requirement. The Linux generated
lane changes none of those gates. Do not edit frozen contracts or silently
broaden legacy executors to make them pass.

The shortest continuation is to qualify retained evidence, approve only the
necessary acceptance amendment and narrowly scoped custody/closure observations,
then review one Linux target-specific authentic execution package for remaining
historical/Storage claims. That later package must bind actual reviewed programs,
isolation, source identity, current migration inventory, custody, costs and cleanup
before any transfer or authentic use. Current source authority is expired; unused
09/10 names do not renew it. Only after substantive evidence and exact-candidate
integration/CI are complete may the owner consider release authorization.

This order authorizes local implementation and generated verification only.
No authentic transfer/decryption/restoration, hosted migration, deployment,
financial activation, external spending or certification PASS is authorized.
The production deployment hold remains in force.

## 4. Create a disposable fresh database

Choose an unused local port range and a destination that does not exist:

```powershell
$workdir = Join-Path $env:TEMP ('forge-baseline-' + [guid]::NewGuid().ToString('N'))
./scripts/new-forge-database-workdir.ps1 `
  -Lineage baseline `
  -OutputPath $workdir `
  -ProjectId forge-local-example `
  -ApiPort 57321
./scripts/invoke-forge-database.ps1 -Lineage baseline -Action Start -Workdir $workdir
```

This creates B1 plus the current T outside the historical root. It includes no customer data and starts financially inactive. Stop it when finished:

```powershell
./scripts/invoke-forge-database.ps1 -Lineage baseline -Action Stop -Workdir $workdir
```

The scripts never start Docker Desktop.

## 5. Run canonical baseline certification

Run frozen-document/artifact checks first, then both default-privilege lanes:

```powershell
node scripts/materialize-frozen-git-evidence.mjs --scope all
pnpm verify:db:historical-integrity
pnpm certify:db:canonical-baseline
```

Certification creates disposable databases, executes B1 plus T, runs catalog/ACL, RLS/isolation, signup/profile/workspace, Anvil, Bar Stock lifecycle, episode storage-tier parity, Storage bucket provisioning and cross-user isolation, Hammer H2-C inactivity, pairing, subscription/billing, Quench, Data API, and financial-inactivity tests, compares the normalized catalog and provisioning contract, and tears the databases down. The current Hammer H2-C successor must report 16,129 catalog entries and normalized contract hash `803e02df1c18228aee39f5e56b9158f74c6c370386fcd2cafd1552314a288807`. The earlier Gate 5F, Gate 6H, Gate 6O, Gate 6P, and recording-authority contracts remain frozen predecessors, not the current tail target.

Gate 6O predecessor continuity remains 15,903 entries with production-normalized
hash `766361f8b22a131952808335ca0719c8ddccff8f15ba50a0f348b32e88f489cd`
and local `wrappers` 0.5.7 hash
`37c7bb1483dfa11f7aaf32ce5071d8614074b64e488bad074e028935453714ef`.
The only approved environmental difference remains hosted `wrappers` 0.5.6
versus local 0.5.7.

For evidence continuity, Gate 5F recorded 15,901 entries at `49d06bfb75f11053662c5966e021b13e96ac78006759ca39b33bede71db7266f`. Gate 6H also recorded 15,901 entries after its three Bar Stock definition changes, with production-normalized hash `6953a105d5f7fbfe2813c5e3349cd5364ba9c273f3dc023f042f86c6e7c9c5d5` and approved local `wrappers` 0.5.7 hash `dd364abfe6fcdb726148d209431d2476461b040d17cfd1c8bc45e23c8785bb9e`.

### Anvil recording prefix and release scope

`pnpm certify:db:anvil-release` requires explicit baseline lineage. Its current-tail
recording lane accepts only the genuine Forge GitHub-hosted browser job's exact
disposable database, verifies the current pinned inventory and installed marker,
and runs the recording-authority contract before the guarded job teardown. It
fails closed outside that lane. It must not replay the historical root to create
a database or use a prefix result as full release certification.

For the separately labelled local recording contract probe, use:

```powershell
node scripts/certify-anvil-migration-chain.mjs --lineage baseline --scope recording-prefix
pnpm test:db:anvil-release-tooling
```

The probe verifies frozen bytes, stages the pinned baseline prefix through
`20261104071802`, independently checks its installed migration membership and
`baseline-v1` marker, runs the canonical approval/capture/completion/decision and
isolation checks, and destroys only its disposable database. Its private result
explicitly excludes historical and full-current-tail certification. The CI
recording result is also separate from complete catalog, ACL, Storage and
financial certification. Historical restoration remains a separate governed
procedure and owner hold. Current CI provenance is checked against all 55 B1
versions and the pinned 468-source inventory; legacy 446/448/449 contracts retain
their original execution sets and cannot accept this later scope implicitly.

## 6. Test an existing historical-database upgrade

### Hearth 476 and Tongs 477 targeted candidates (2027-01-01)

The [two-stage Hammer delivery procedure](HAMMER_DELIVERY_EXECUTION.md)
is proposed for these two immutable files alone. It requires explicit owner
adoption, a separate authorization and qualified recovery evidence for each
stage. Use only the reviewed delivery entrypoint. Never submit both at once.
Keep §§9–12 and the release HOLD in force.

### Hammer 475 targeted candidate (2027-01-01)

Use only `scripts/invoke-hammer-475-release.ps1 -Stage 475` on the exact reviewed
development candidate. The [proposed 475-only amendment](HAMMER_475_EXECUTION.md)
covers the historical-v1 predecessor through 474, read-only Observe, fresh recovery
evidence, Preflight, single-use Apply, mandatory automatic postflight and read-only
PostVerify. This entrypoint never repairs existing revisions. Sections 9–12 and the
production release hold remain in force.

### Henry 474 targeted candidate (2026-12-31)

Use `scripts/invoke-henry-474-release.ps1 -Stage 474` on the exact
development candidate. Observe uses read-only linked historical-v1 inspection
through 473, without recovery or authorization consumption. The
[474-only proposed amendment](HENRY_474_EXECUTION.md) specifies the fresh
Dashboard v1 evidence, independent receipts, exclusive execution lock,
Preflight, Apply, mandatory automatic verification and read-only PostVerify.
Do not reuse 473 authority, bypass this entrypoint or retry dispatch.
Sections 9–12 and the production release hold remain in force.

### Henry 473 targeted candidate (2026-12-31)

Use only `scripts/invoke-henry-473-release.ps1` at fixed Stage 473.
[Henry 473](HENRY_473_RELEASE.md) defines the proposed amendment, evidence
and mandatory Preflight, Apply and PostVerify sequence. The predecessor is
historical-v1 through 472. Only a fresh, explicitly authorized one-use window
may advance it. Registration, inspection and CI cannot authorize application.

### Targeted Hammer 469 and Anvil 470 amendment (2026-12-29)

The owner approved a bounded substitute for authentic execution of these two
versions only. Use the dated [release package](HAMMER_ANVIL_469_470.md) and
`scripts/invoke-hammer-anvil-release.ps1` with fixed Stage 469 or 470 and
Preflight, Apply or PostVerify. Require independent review on the exact
candidate, the two approved SQL digests, both generated privilege lanes,
real predecessor verification, current recovery evidence, distinct one-use
stage authorizations and automatic postflight. 470 requires the same
candidate's verified 469 receipt. Never replay a consumed stage. Sections
9–12 remain in force. This does not certify authentic H470 or authorize
historical acquisition access, restoration, a general release or spending.

The available read-only preflight is:

```powershell
./scripts/invoke-forge-database.ps1 -Lineage historical -Action HistoricalPreflight -Workdir (Get-Location)
```

Record its lineage result, hosted history range/digest, migration list, and dry-run order.

### Targeted Anvil accounting 472 (verified 2026-12-30)

The owner adopted the [472-only amendment](ANVIL_CUSTOMER_472.md) and
accepted residual reconstruction risk. Both Linux lanes, the reviewed
catalog changes and cleanup, recovery, linked historical predecessor
and postflight checks passed for the reconciled candidate only.
The production release hold continues. No historical certification is reopened.

### Targeted platform owner 471 (2026-12-30)

The owner accepted the [471-only amendment](PLATFORM_OWNER_471.md).
Use `scripts/invoke-owner-471-release.ps1 -Stage 471 -Candidate <reviewed HEAD>`
with `-Action Preflight`, then `-Action Apply` with the exact single-use
`-Authorization` from the owner decision. Require reviewed Linux proof,
a separate candidate review, unexpired original Dashboard evidence bound
to this window, H470, unchanged protected rows and a single pending file.
Apply verifies the result automatically. Use `-Action PostVerify` for
read-only inspection after dispatch. Never replay a consumed window.
Hold on any uncertainty. This procedure cannot authorize recovery,
subscription cancellation, provider funding or release.

### Create private recovery-readiness evidence

Every governed hosted migration requires a fresh private recovery-readiness JSON
document. Human Dashboard evidence uses `forge.hosted-recovery-readiness.v1`;
authenticated Supabase Management API evidence uses
`forge.hosted-recovery-readiness.v2`. The document is operational evidence, not
deployment authorization. Store it only under `.git/forge-private-evidence`,
which is outside Git tracking and application serving. Keep that directory
access-restricted to the Windows operator and never copy the document into a
tracked path, build artifact, support ticket, or command-line argument.

Technical recovery verification may come from either of two governed sources:

1. An authorized owner genuinely inspects **Database > Backups** for the exact
   project and attests the recovery method, status, and restorable timestamp.
2. The checked-in collector authenticates to the project-bound Supabase
   Management API, requires HTTP 200 and a completed supported backup, and
   records response provenance. The deployment wrapper independently repeats
   that authenticated GET before Preflight or Apply. Caller-authored JSON alone
   never satisfies this path.

Do not click **Restore**. Evidence expires 24 hours after `verified_at`; an
independent API observation must be no more than five minutes old, and a daily
physical backup must be no more than 48 hours old when observed.
The current platform behavior and recovery limitations are documented in the
[Supabase Database Backups guide](https://supabase.com/docs/guides/platform/backups).

The evidence fields are:

| Field | Required meaning |
| --- | --- |
| `schema` | `forge.hosted-recovery-readiness.v1` for Dashboard evidence or `forge.hosted-recovery-readiness.v2` for API evidence. |
| `project_ref` | Exact hosted project verified by the selected source. |
| verification source | v1 requires genuine `dashboard_verified: true`; v2 requires `verification_source: supabase_management_api` and API provenance. |
| `backup_kind` | `daily` or `pitr`, matching the reviewed recovery source. |
| `verified_at` | UTC time of the genuine Dashboard or authenticated API inspection, less than 24 hours old. |
| `latest_restorable_at` | Verified backup/recovery timestamp; it is not the verification time. |
| `recovery_operator` | Named person responsible for executing and monitoring recovery if directed. |
| `restore_authorizer` | Named person authorized to approve a whole-database restore; naming them does not pre-authorize restoration. |
| `owner_approval_reference` | Traceable owner-approved change-window identifier or record. |
| `restore_scope_acknowledged` | Explicit acknowledgment that an in-place restore affects the whole hosted database. |
| `unrelated_data_impact_acknowledged` | Explicit acknowledgment that restoration can affect unrelated hosted data. |

For a genuine Dashboard inspection, generate v1 evidence with the credential-free
helper. Named authorities may be the same authorized owner and may serve again
on later releases; the change-window reference itself must be new and unconsumed:

```powershell
$recoveryEvidencePath = Join-Path (Get-Location) '.git\forge-private-evidence\hammer-h2c-20261028.json'
$operatorIdentity = '<named migration operator>'

pnpm prepare:db:recovery-evidence -- `
  --project-ref wtvdjndyxegudufrompx `
  --backup-kind daily `
  --verified-at '<UTC time owner inspected Database > Backups>' `
  --latest-restorable-at '2026-10-28T06:27:08.354Z' `
  --recovery-operator '<named recovery operator>' `
  --restore-authorizer '<named restore authorizer>' `
  --owner-approval-reference '<owner-approved change-window reference>' `
  --attest-dashboard-verified `
  --acknowledge-restore-scope `
  --acknowledge-unrelated-data-impact `
  --output-name 'hammer-h2c-20261028.json'
```

The helper validates the same evidence contract used by the H2-C wrapper,
creates the private directory with restrictive local permissions where the host
supports them, refuses path traversal and overwrite, and emits only a sanitized
path/hash receipt. It does not read credentials, contact Supabase, inspect a
backup, or perform a database operation. Its explicit
`--attest-dashboard-verified` flag records the human attestation; it never
infers verification from `--latest-restorable-at`.

For authenticated API evidence, use the managed collector. It reads the token
from Windows Credential Manager, sends only a read-only GET to the exact project
backup endpoint, creates the private file with no-overwrite semantics, returns
no token or response body, and performs no database operation. The package
command delegates to `invoke-hosted-recovery-readiness-evidence.ps1`:

```powershell
pnpm prepare:db:recovery-evidence:api -- `
  -ProjectRef wtvdjndyxegudufrompx `
  -RecoveryOperator '<named recovery operator>' `
  -RestoreAuthorizer '<named restore authorizer>' `
  -OwnerApprovalReference 'FORGE-ADMISSION-S2A-429:<unique change window>' `
  -OutputName 'forge-admission-s2a-429.json' `
  -AcknowledgeRestoreScope `
  -AcknowledgeUnrelatedDataImpact
```

The v2 provenance records the endpoint, backup ID, `COMPLETED` status, backup
timestamp, recovery method, response SHA-256, and observation time. The governed
wrapper must still independently re-query the API using the managed read token.

The v1 Dashboard-attestation structure is exactly:

```json
{
  "schema": "forge.hosted-recovery-readiness.v1",
  "project_ref": "wtvdjndyxegudufrompx",
  "dashboard_verified": true,
  "backup_kind": "daily",
  "verified_at": "<UTC time owner inspected Database > Backups>",
  "latest_restorable_at": "2026-10-28T06:27:08.354Z",
  "recovery_operator": "<named recovery operator>",
  "restore_authorizer": "<named restore authorizer>",
  "owner_approval_reference": "<owner-approved change-window reference>",
  "restore_scope_acknowledged": true,
  "unrelated_data_impact_acknowledged": true
}
```

Daily database backups do not restore deleted Storage objects and do not retain
custom-role passwords. Account for those limitations in the recovery plan. A
PITR add-on and a daily backup are different recovery sources; record only what
the selected authenticated source actually verifies. Current API automation is
fail-closed to completed daily physical backups; use genuine Dashboard evidence
for PITR unless a separately reviewed API contract adds that recovery method.

The release operations have these boundaries:

| Operation | Effect |
| --- | --- |
| Dashboard evidence helper and contract tests | Local private-file or temporary-file writes only; no credential or database access. |
| Management API evidence collector | Authenticated read-only project backup GET plus a private no-overwrite evidence file; no database write. |
| `Preflight` | Connected read-only lineage/history/contract queries plus `db push --dry-run`; applies no migration. |
| `Apply` | Connected schema write through the bounded normal `db push`; requires separate owner authorization and the exact migration token. |
| `PostVerify` | Connected read-only verification of the already-applied state; makes no new schema or data write. |

If evidence is absent, stale, contradictory, lacks independent API corroboration
when v2 is used, or names no authorities/change
window, stop before credential retrieval. If Preflight reports any lineage,
history, hash, or pending-version mismatch, do not Apply. If Apply or immediate
verification fails, do not retry, repair migration history, reverse DDL by hand,
or assume rollback. Preserve sanitized evidence and request owner direction for
a reviewed forward correction or recovery. A backup/PITR restore is a separate,
whole-database operation and always requires a new explicit authorization from
the named restore authorizer; migration approval and the Apply token do not
authorize restoration.

### Anvil recording-authority migration 419

Create and review the private recovery-readiness evidence using the procedure
above. Never commit this operational evidence file.

Confirm that the existing database password has already been enrolled for the
current Windows operator with `invoke-forge-managed-credential.ps1 -Action
Status`. The governed wrapper validates the local project, migration bytes,
recovery evidence, operator, and Apply authorization before it retrieves the
credential. It exposes the password only as process-scoped
`SUPABASE_DB_PASSWORD` around the authorized Supabase operation and clears it
afterward. Then run:

```powershell
./scripts/invoke-anvil-419-hosted-deployment.ps1 `
  -Action Preflight `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

After reviewing the sanitized preflight receipt and obtaining separate owner
authorization for the hosted write, the exact application command is:

```powershell
./scripts/invoke-anvil-419-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-ANVIL-419
```

The entrypoint rejects any project, lineage, installed count, hosted head,
migration hash, or pending-version mismatch. It uses only normal
password-authenticated `supabase db push --linked`, never retries silently, and
immediately verifies the 419-row lineage and venue-neutral decision columns.
For a later independent read-only check, run `-Action PostVerify` with the same
process-scoped password. Application failure or failed post-verification is a
hard stop: retain sanitized evidence, do not repair history, do not submit a
recording decision, and obtain owner direction for PITR/backup recovery or a
reviewed forward correction.

### Hammer H2-C inactive transcription migration 420

Migration 420 uses the same recovery-readiness evidence schema and managed
credential boundary described above. Before any hosted request, run the local
wrapper tests and verify the Dashboard backup/PITR evidence is less than 24
hours old, names both the recovery operator and restore authorizer, references
the owner-approved change window, and acknowledges whole-database restore
impact:

```powershell
pnpm test:db:hammer-h2c:hosted-deployment
./scripts/invoke-hammer-h2c-420-hosted-deployment.ps1 `
  -Action Preflight `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

This Preflight action is read-only. Review its sanitized receipt before seeking
the separate hosted-write authorization.

The preflight must report `historical-v1`, exactly 419 installed migrations,
hosted head `20261027030139`, and exactly one pending version,
`20261028092438`. After the owner separately authorizes the hosted schema
write, the exact application command is:

```powershell
./scripts/invoke-hammer-h2c-420-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-HAMMER-H2C-420
```

This Apply action is the only command in this procedure that changes the hosted
database. Owner authorization to prepare evidence or run Preflight is not Apply
authorization. After Apply returns its immediate verification receipt, run the
independent read-only verification again:

```powershell
./scripts/invoke-hammer-h2c-420-hosted-deployment.ps1 -Action PostVerify
```

The wrapper uses only normal password-authenticated `supabase db push
--linked`. Post-application verification requires 420 history rows, the exact
target as hosted head, five forced-RLS Hammer tables, zero newly installed
authority/operation rows, the `execution_authorized=false` hard stop, no
authenticated table writes, and a fail-closed transcript-prep route. Then the
operator must review Supabase Security and Performance Advisors and retain
sanitized results. A failed apply or post-verification is a hard stop: do not
repair migration history or manually reverse DDL. Preserve evidence and obtain
owner and recovery-operator direction for PITR/backup restoration or a reviewed
forward migration. Restoration can affect unrelated hosted data and therefore
requires a separate restore authorization.

Authentic-history H upgrade certification completed under the one-time Gate 5F owner authorization. The dedicated read-only endpoint returned the authentic 411-row six-column history into an encrypted local capsule; both disposable privilege lanes restored it transactionally, discovered exactly four migrations normally, applied them, and reached 415 rows plus `historical-v1` with the original records unchanged. See the [Gate 5F authentic closeout](baseline/v1-gate5f/AUTHENTIC_CERTIFICATION_CLOSEOUT.md).

The Gate 6H successor is certified locally, without another hosted export, by restoring the approved deterministic 411-row six-column history in both privilege lanes and applying the five ordered pending versions through `20261024164519`:

```powershell
pnpm certify:db:gate6h-successor
```

Success requires 416 rows, `historical-v1`, all seven original-prefix hashes unchanged, catalog equality with B1 at the versioned successor contract, Bar Stock positive/negative/rollback coverage, zero hosted requests and paid operations, and scoped teardown. This is synthetic-history successor certification layered on the prior authentic Gate 5F evidence; it is not a new authentic export or a production-data upgrade test.

Gate 6O extends that certified successor with the sixth pending version through `20261025070300` and a 417-row final history. Run the current two-lineage successor gate with:

```powershell
pnpm certify:db:gate6o-successor
```

It must preserve all seven authentic-prefix hashes, reach `historical-v1`, match the 15,903-entry Gate 6O catalog in both default-privilege lanes, and prove the exact episode deletion-lifecycle column and constraint contract. The Gate 6H command and evidence remain the frozen predecessor record.

Gate 6P extends that certified successor with the seventh pending version through `20261025080943` and a 418-row final history. Run the current two-lineage successor gate with:

```powershell
pnpm certify:db:gate6p-successor
```

It must preserve all seven authentic-prefix hashes, reach `historical-v1`, retain the unchanged 15,903-entry Gate 6O catalog contract, and prove exact, private, idempotent provisioning of `forge-workpieces` and `bellows-capture` without changing Storage objects, policies, RLS, ACLs, or existing compatible rows.

The recording-authority successor preserves the Gate 6P harness unchanged and
normally extends its certified historical chain from the authentic Gate 5F
foundation through the 418-row Gate 6P predecessor and then to 419 rows. Its
static tooling test is always safe to run:

```powershell
pnpm test:db:anvil-recording:historical-tooling
```

The normal two-lane successor command is credential-free and makes no hosted
request:

```powershell
pnpm certify:db:anvil-recording:historical
```

It reconstructs the protected 411-row Gate 5F foundation, verifies and applies
the seven immutable Gate 6H, Gate 6O, and Gate 6P successor versions to the
418-row predecessor, then applies only `20261027030139` and requires 419 rows
plus `historical-v1`. A newly authorized encrypted capsule is reserved for
exceptional re-anchoring with the explicit Authentic mode:

```powershell
pnpm certify:db:anvil-recording:historical -- `
  -Mode Authentic `
  -ProjectRef $projectRef `
  -ScopeAttestationPath $scopeAttestationPath `
  -AuthorizeAuthenticHistoryTransfer
```

Both modes restore only into isolated disposable databases, verify the certified
prefix and 418-row `historical-v1` predecessor, apply only `20261027030139`,
requires 419 rows, proves existing recording-receipt bytes unchanged, and runs
the authority, immutability, Hammer projection, catalog, rejection, rollback,
financial-isolation, and teardown checks. See the [recording-authority historical
successor contract](baseline/v1-recording-authority/HISTORICAL_UPGRADE_CERTIFICATION.md).

The Hammer H2-C successor preserves the recording-authority harness unchanged
and extends the certified chain from 419 to 420. Its safe static tooling and
credential-free two-lane certification commands are:

```powershell
pnpm test:db:hammer-h2c:historical-tooling
pnpm certify:db:hammer-h2c:historical
```

The successor replay reconstructs the protected 411-row Gate 5F foundation,
applies the eight predecessor versions through `20261027030139`, verifies the
419-row `historical-v1` predecessor, then discovers and applies only
`20261028092438`. Both privilege lanes must reach 420 rows with every original
history digest and existing recording receipt unchanged, catalog equality at
16,129 objects, forced RLS, authenticated write denial, zero Hammer H2-C data
rows, no provider or financial calls, and complete scoped teardown.

Migration 421 is admitted only as the explicit successor to the unchanged
Hammer H2-C contract. Its static tooling and credential-free two-lane replay
commands are:

```powershell
pnpm test:db:hammer-first-transcription:historical-tooling
pnpm certify:db:hammer-first-transcription:historical
```

The replay verifies the 420-row `historical-v1` predecessor, discovers and
applies only `20261029004958`, and requires 421 rows in both default-privilege
lanes. It compares the 16,269-object catalog against
`baseline/v1-hammer-first-transcription/successor-catalog-fingerprint.json`
(`a8e8be7eb110d520e29b61e552d76f0378b268cc50ff4ca59c7ed11d524173d5`,
normalized contract
`6d4c9fbea2f11e3562130384ea6da5d0ce95d561668f31dc317ae0a8e42bd293`),
preserves the frozen historical and predecessor anchors, verifies forced RLS,
ACLs, exact-recording authority, Test-funded provider denial, failure relief,
settlement ordering, and zero authority/data rows after migration alone.

Migration 422 is admitted only as the explicit successor to the 421-row Hammer
first-transcription state. Its static tooling and credential-free two-lane replay
commands are:

```powershell
pnpm test:db:hammer-scoped-live-funding:historical-tooling
pnpm certify:db:hammer-scoped-live-funding:historical
```

The replay applies only `20261029033827`, requires 422 `historical-v1` rows,
and compares the 16,332-object catalog against
`baseline/v1-hammer-scoped-live-funding/successor-catalog-fingerprint.json`
(`06440d61d53ec3858afa58acddf2808f68514e738fbd59dd3070c17b531e7f51`,
normalized contract
`930606ea7dd389ad15c519d1fb9a1b3692c328314c62ae6422af53b9e9430de8`).
It checks permissive and restrictive default privileges, forced RLS, ACLs,
Data API behavior, exact customer/workspace/workpiece scope, Live deposit and
processor-fee evidence, global Test preservation, and zero authority or
financial rows after migration alone. The command creates only task-owned
disposable Docker resources and makes no hosted request. Certification does not
authorize applying migration 422, publishing Checkout, taking payment, or
consuming the one-operation authority.

Migration 423 is admitted only as the explicit successor to the 422-row Hammer
scoped-Live-funding state. Its static tooling and credential-free two-lane replay
commands are:

```powershell
pnpm test:db:hammer-trigger-acl-hardening:historical-tooling
pnpm certify:db:hammer-trigger-acl-hardening:historical
```

The replay applies only `20261029110858`, requires 423 `historical-v1` rows,
and compares the 16,332-object catalog against
`baseline/v1-hammer-trigger-acl-hardening/successor-catalog-fingerprint.json`
(`a07a57421d39330de31170bc7046e72beb768fc6ef97dbe6350620839934c873`,
normalized contract
`47b134565e3c1ef88567dbee027fff6a5a0ab48e9c8126948ccd15ae145d6a0f`).
It proves under permissive and restrictive default privileges that the trigger
binding is unchanged, direct anonymous/authenticated execution is denied,
service-role execution remains available, Data API behavior is unchanged, and
no financial or provider state is created. The command uses only task-owned
disposable Docker resources and makes no hosted request. Certification does not
authorize applying migration 423 or installing operational funding authority.

The migration-421 hosted wrapper is locally contract-tested and remains
separately authorization-gated:

```powershell
pnpm test:db:hammer-first-transcription:hosted-deployment
pnpm preflight:db:hammer-first-transcription:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

Preflight is read-only apart from private temporary state: it requires exactly
420 installed rows headed by `20261028092438`, exactly one pending migration,
the certified hash, `historical-v1`, current recovery evidence, and a managed
credential; it then runs linked list and dry-run only. Apply requires a new,
exact owner authorization token and uses the same ordinary linked tail push:

```powershell
./scripts/invoke-hammer-first-transcription-421-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-HAMMER-FIRST-TRANSCRIPTION-421
```

PostVerify independently requires 421 rows, the exact hosted head, unchanged
`historical-v1`, four forced-RLS successor tables, zero successor authority
rows, authenticated write denial, and `halt_new`/inactive routing. Direct CLI
application, `--include-all`, history repair, and reuse of the H2-C 420 token
remain prohibited.

The migration-422 hosted wrapper is likewise version-specific and separately
authorization-gated:

```powershell
pnpm test:db:hammer-scoped-live-funding:hosted-deployment
pnpm preflight:db:hammer-scoped-live-funding:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

Preflight is read-only apart from private temporary state. It requires exactly
421 installed rows headed by `20261029004958`, `historical-v1`, the exact
`20261029033827` migration as the sole pending version, SHA-256
`d395a843a9ab29029404749d187236d3a40efddbf6eb96cd6560c3a46b20f0d2`,
fresh recovery evidence, the managed Windows Credential Manager credential,
and Supabase CLI 2.84.2. It then performs linked migration listing and an
ordinary linked-tail dry run only.

Apply is a hosted write and requires the exact, separately reviewed token:

```powershell
./scripts/invoke-hammer-scoped-live-funding-422-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-HAMMER-SCOPED-LIVE-FUNDING-422
```

PostVerify independently requires 422 rows headed by `20261029033827`,
unchanged `historical-v1`, forced RLS on both scoped-Live tables, no rows in
those tables, no direct Data API writes, service-only authority functions,
global Test preservation, zero Hammer authority/operation/attempt/transcript
rows, and `halt_new`/inactive routing. The wrapper prohibits `--include-all`,
history repair, and direct migration-history writes. A 420 or 421 Apply token
does not authorize migration 422.

The migration-423 trigger-ACL correction uses its own version-pinned hosted
wrapper and remains separately authorization-gated:

```powershell
pnpm test:db:hammer-trigger-acl-hardening:hosted-deployment
pnpm preflight:db:hammer-trigger-acl-hardening:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

Preflight requires exactly 422 installed rows headed by `20261029033827`,
`historical-v1`, the exact `20261029110858` migration as the sole pending
version, SHA-256
`e28ea66618cb681a06323174f6390cd8eeb7afb1d5c744d9ea6cd12290949a7a`,
fresh recovery evidence, the managed Windows Credential Manager credential,
and Supabase CLI 2.84.2. It performs only linked migration listing and the
ordinary linked-tail dry run.

Apply requires the exact, separately reviewed token:

```powershell
./scripts/invoke-hammer-trigger-acl-hardening-423-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-HAMMER-TRIGGER-ACL-HARDENING-423
```

PostVerify requires 423 rows headed by `20261029110858`, unchanged
`historical-v1`, the original trigger binding, denied direct execution for
PUBLIC/anonymous/authenticated roles, retained service-role execution, global
Test preservation, zero Hammer authority/operation/attempt/transcript rows,
and `halt_new`/inactive routing. The wrapper does not install funding authority
or authorize provider execution.

Migration 424 admits the service-only Brad first-transcription authority
installer as the explicit successor to migration 423. Local certification and
the hosted wrapper are:

```powershell
pnpm certify:db:hammer-brad-first-transcription-authority:historical
pnpm test:db:hammer-brad-first-transcription-authority:historical-tooling
pnpm test:db:hammer-brad-first-transcription-authority:hosted-deployment
pnpm preflight:db:hammer-brad-first-transcription-authority:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

Preflight requires exactly 423 installed rows headed by `20261029110858`,
`historical-v1`, the exact `20261029154824` migration as the sole pending
version, SHA-256
`b3699ef0f621f3630671402a278f9b178ebe9c42bdc746d3bf9e3ed8a3ee3850`,
fresh recovery evidence, the managed Windows Credential Manager credential,
and Supabase CLI 2.84.2. Apply uses only the reviewed wrapper and token:

```powershell
./scripts/invoke-hammer-brad-first-transcription-authority-424-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization AUTHORIZE-HAMMER-BRAD-FIRST-TRANSCRIPTION-AUTHORITY-424
```

PostVerify requires 424 rows headed by `20261029154824`, unchanged
`historical-v1`, a PostgreSQL-owned security-definer installer executable only
by `service_role`, global Test preservation, zero authority/funding/provider
rows, and inactive `halt_new` routing. Applying migration 424 installs the
function only. Invoking that function is a distinct production write and must
remain bounded to its exact reviewed Brad authority bundle.

Migration 426 is the explicit successor to the installed 425-row owner-funded
Hammer state. It corrects only the generic owner-budget reservation predicate
so that the exact, active Hammer sponsorship introduced by migration 425 may
reach the existing reservation, aggregate-exposure, and provider-attempt
guards. It installs no authority, funding, reservation, operation, attempt, or
transcript. Local certification and hosted checks are:

```powershell
pnpm certify:db:hammer-owner-sponsorship-reservation-compatibility:historical
pnpm test:db:hammer-owner-sponsorship-reservation-compatibility:hosted-deployment
pnpm preflight:db:hammer-owner-sponsorship-reservation-compatibility:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

Preflight requires exactly 425 installed rows headed by `20261029172356`,
`historical-v1`, migration `20261030090719` as the sole pending version, SHA-256
`de27e8ff38279fdb6c9d33cb45a4cd53d6e5189427fb6aab81ebfd120226b27c`,
fresh recovery evidence, the managed credential, and Supabase CLI 2.84.2.
Apply is a hosted write and requires the exact token:

```powershell
./scripts/invoke-hammer-owner-sponsorship-reservation-compatibility-426-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-HAMMER-OWNER-SPONSORSHIP-RESERVATION-COMPATIBILITY-426
```

PostVerify requires 426 rows headed by `20261030090719`, unchanged
`historical-v1`, both the ordinary owner-budget guard and exact Hammer
sponsorship guard, service-only execution, global Test preservation, and zero
Brad reservation, operation, provider-attempt, transcript, or customer charge
from the failed pre-426 attempts.

Migration 427 is the explicit successor to the installed 426-row Hammer
owner-sponsorship state. It adds an immutable, forced-RLS revocation ledger and
a service-only renewal RPC for an expired or explicitly revoked exact-recording
authority. The renewal contract serializes competing requests, forbids
overlapping active authorities, and preserves a consumed or ambiguous provider
attempt across every renewal. Applying migration 427 creates no authority,
reservation, operation, provider attempt, transcript, or customer charge.

```powershell
pnpm certify:db:hammer-owner-sponsorship-authority-renewal:historical
pnpm test:db:hammer-owner-sponsorship-authority-renewal:hosted-deployment
pnpm preflight:db:hammer-owner-sponsorship-authority-renewal:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

Preflight requires exactly 426 installed rows headed by `20261030090719`,
`historical-v1`, migration `20261030224605` as the sole pending version,
SHA-256
`ae6bbd4c37407ef2c34dd4762827e27c41241c1e8801f328bf2d9aeb6ec330b1`,
fresh release-specific recovery evidence, the managed Windows Credential
Manager credential, and Supabase CLI 2.84.2. Apply is a hosted write and
requires the exact token:

```powershell
./scripts/invoke-hammer-owner-sponsorship-authority-renewal-427-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-HAMMER-OWNER-SPONSORSHIP-AUTHORITY-RENEWAL-427
```

PostVerify requires 427 rows headed by `20261030224605`, unchanged
`historical-v1`, forced RLS and service-only execution, both exact-source
serialization guards, the absence of the obsolete source-uniqueness
constraint, global Test preservation, and zero migration-created revocations,
reservations, operations, provider attempts, transcripts, or customer charges.
Renewing Brad's authority through the RPC is a separate production write and
requires its own exact reviewed authority bundle after PostVerify.

### Forge inactive account-admission authority migration 428

Migration 428 is the sole forward-tail successor to the installed 427-row
Hammer state. It creates the six-table inactive account-admission foundation,
the event-maintained current-state projection, the immutable legacy UUID
snapshot, and the bounded intake/operator/check RPCs. It does not activate an
admission gate, change signup or OAuth configuration, enable Netlify intake,
backfill an application, or alter workspace or financial authority.

Before any hosted operation, certify the migration-specific wrapper and create
fresh recovery evidence using the procedure above:

```powershell
pnpm test:db:account-admission-authority:hosted-deployment
pnpm preflight:db:account-admission-authority:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

The evidence `owner_approval_reference` must start with
`FORGE-ADMISSION-S1-428:` and include a non-empty, unique change-window suffix.
Migration-427 evidence is not valid for migration 428. Preflight requires the
exact project `wtvdjndyxegudufrompx`, `historical-v1`, exactly 427 installed
rows headed by `20261030224605`, migration `20261031123320` as the sole pending
version, SHA-256
`d59bc289ccd2b14f39e811586b9588e3fedc76bcdd9336c318b9c87453689d0d`,
fresh release-specific recovery evidence, the managed credential, and
Supabase CLI 2.84.2. It verifies the immutable database artifacts, snapshots
all pre-existing workspace/financial authority and Auth routines, lists the
linked migrations, and performs only the exact dry run.

The retained migration-428 wrapper imports the shared recovery validator and
can independently corroborate v2 API evidence for a future audit or governed
reconstruction. This tooling compatibility does not alter applied migration
428, its historical bytes, or hosted migration history.

Apply is a hosted schema write and requires separate owner authorization plus
the exact migration-specific token:

```powershell
./scripts/invoke-forge-account-admission-authority-428-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-FORGE-ACCOUNT-ADMISSION-AUTHORITY-428
```

The wrapper permits one normal linked `db push` and immediately verifies 428
rows headed by `20261031123320`; the six forced-RLS tables and explicit table
and function privileges; internally consistent legacy, event, and projection
state; no application backfill; no admission dependency in existing functions,
RLS policies, or database role settings; unchanged pre-existing authority and
Auth routines; and unchanged financial/provider-attempt counters. The pinned
Netlify handler remains fail-closed unless `FORGE_BETA_INTAKE_ENABLED` is
explicitly set to `true`; this procedure does not read or change hosted Netlify
configuration. The release operator must separately confirm the production
environment has not enabled that variable before a later application-intake
release.

An independent read-only database postflight is:

```powershell
./scripts/invoke-forge-account-admission-authority-428-hosted-deployment.ps1 -Action PostVerify
```

Standalone PostVerify proves the resulting database structure and internal
consistency and reports `netlifyIntakeConfigurationVerified=false`; it cannot
reconstruct the exact migration-time Auth population or prove an external
Netlify/Auth platform setting. The immediate Apply postflight
therefore additionally compares the legacy snapshot with its pre-Apply
`auth.users` count and compares the pre/post database fingerprints. Any Apply
or postflight failure is a hard stop. Do not retry Apply, repair history,
manually reverse DDL, enable intake, or mutate admissions. Preserve sanitized
evidence and obtain owner direction for a reviewed forward correction or a
separately authorized whole-database recovery.

### Forge beta invitation and provisioning successor 429

Migration `20261101084703` is the Slice 2A forward-tail successor to hosted
migration 428. It adds one forced-RLS, append-only invitation-event journal,
service-only dispatch/binding RPCs, operator listing, exact-UUID collision
acknowledgement, and admission-aware profile/workspace provisioning. The
journal is audit evidence only: `account_admission_events` remains the canonical
admission authority and `account_admissions` remains its projection. The
migration does not add admission checks to existing RLS, Storage, Realtime, or
financial paths.

The application endpoint is fail-closed unless
`FORGE_BETA_INVITATIONS_ENABLED=true`. Local and production defaults therefore
send no invitations. `FORGE_BETA_INTAKE_ENABLED` remains an independent intake
flag and stays disabled. Public signup is retired only in the application UI;
this successor does not change hosted Auth signup or provider configuration.

Generate `tongs` TypeScript types only from a running, owned disposable B1
workdir that already contains migration 429:

```powershell
./scripts/invoke-forge-database.ps1 -Lineage baseline -Action Types `
  -Workdir $disposableWorkdir `
  -Schema tongs `
  -OutputPath ./packages/tongs/src/db.types.ts
```

The exact local Supabase Auth certification uses CLI `2.84.2`, its pinned
GoTrue image, a disposable B1 stack with Mailpit enabled only in that workdir,
and the owned database container:

```powershell
$env:S2A_LOCAL_SUPABASE_URL = $status.API_URL
$env:S2A_LOCAL_ANON_KEY = $status.ANON_KEY
$env:S2A_LOCAL_SERVICE_ROLE_KEY = $status.SERVICE_ROLE_KEY
$env:S2A_LOCAL_MAILPIT_URL = $status.MAILPIT_URL
$env:SUPABASE_DB_CONTAINER = $ownedContainer
pnpm certify:db:beta-invitation-auth-local
```

The harness proves one Auth UUID under concurrent dispatch, ambiguous-response
reconciliation without duplicate identity creation, explicit confirmed-UUID
acknowledgement, local invitation email/callback intent, atomic grant/binding/
provisioning, and zero hosted requests. Destroy the owned stack afterward; do
not delete immutable journal rows as cleanup.

Run both canonical lanes and the historical successor only after the catalog
contract has been pinned:

```powershell
pnpm certify:db:canonical-baseline
pnpm certify:db:beta-invitation-provisioning:historical
```

#### Governed hosted release for migration 429

Migration 429 has a version-specific governed wrapper. The required release
order is **database before application**. The Slice 2A application contains
authenticated frontend calls to migration-429 RPCs; those calls fail closed on
the hosted migration-428 schema, but an application-first deployment would
still create avoidable failed requests and a manually entered invitation route
could display a missing-RPC error. Applying migration 429 first is compatible
with the currently published application because the migration does not remove
an RPC used by that application, ordinary signup remains fail-open, invited
identities are not created while the invitation endpoint is absent or disabled,
and the new database authority is inactive until explicitly invoked.

Before any hosted operation, run the wrapper policy tests and create fresh
migration-specific recovery evidence using the procedure above:

```powershell
pnpm test:db:beta-invitation-provisioning:hosted-deployment
pnpm preflight:db:beta-invitation-provisioning:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

The evidence `owner_approval_reference` must start with
`FORGE-ADMISSION-S2A-429:` and include a non-empty, unique change-window suffix.
Evidence used for migration 428 or another release is invalid. Preflight
requires project `wtvdjndyxegudufrompx`, lineage `historical-v1`, exactly 428
installed rows headed by `20261031123320`, migration `20261101084703` as the
sole pending version, SHA-256
`12989ba74c00c2bdc8a9d4c5d38ee4e3be3f1f4d23b9b0f8d2a1b145c7b7dbc7`,
fresh release-specific recovery evidence (including a fresh independently
authenticated Management API observation for v2), the enrolled managed
credentials, and Supabase CLI 2.84.2. It verifies immutable database artifacts, fingerprints
pre-existing Auth, workspace, Storage, Realtime, admission, and financial
authority, lists linked migrations, and performs only the exact dry run.

Apply is a hosted schema write and requires separate owner authorization plus
the exact migration-specific token:

```powershell
./scripts/invoke-forge-beta-invitation-provisioning-429-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-FORGE-BETA-INVITATION-PROVISIONING-429
```

The wrapper consumes the release-specific recovery evidence before permitting
one normal linked `db push`; it has no retry, history-repair, `--include-all`,
or historical-root reset path. An interrupted or failed Apply is ambiguous and
must be followed by read-only hosted inspection and owner direction, never a
blind second attempt.

Immediate postflight requires 429 rows headed by `20261101084703`, the exact
seven-table forced-RLS and twenty-two-function ownership/ACL contracts,
effective-role rejection for unexpected inherited privileges, immutable journal
triggers, journal-aware binding, an empty invitation journal, internally
consistent admission projection, unchanged legacy cohort and application
authority, unchanged Auth/workspace/Storage/Realtime authority, and unchanged
financial/provider-attempt counters. It also proves runtime admission
enforcement remains inactive. A later independent read-only check is:

```powershell
./scripts/invoke-forge-beta-invitation-provisioning-429-hosted-deployment.ps1 -Action PostVerify
```

PostVerify reports `netlifyConfigurationVerified=false` and
`authConfigurationVerified=false`; it does not claim to inspect external
Netlify or hosted Auth settings. Before publishing the application, separately
verify that `FORGE_BETA_INVITATIONS_ENABLED` and `FORGE_BETA_INTAKE_ENABLED`
remain absent or false. Then publish through the Git-backed `main` deployment,
verify the exact deployed commit and application health, and leave invitation
dispatch disabled until a separately authorized activation. Local certification
does not authorize any hosted Apply, Git push, deployment, Auth change, or
invitation dispatch.

### Inactive account-admission enforcement successor 430

Migration `20261101201817` is the Slice 2B forward-tail successor to hosted
migration 429. It installs five prepared admission predicates/guards and two
INSERT-only financial guard triggers. It does not register the PostgREST
pre-request function, install a Storage or Realtime policy, or set
`forge.account_admission_enforcement=on`. Server and browser enforcement also
remain disabled unless their separate exact-`true` environment flags are later
activated through a separately authorized rollout.

The required release order is **database before application**. The application
currently published from commit `ae0f4b7c6ac584a1b0bc615248dfb39f40fbae82`
has no migration-430 RPC or flag dependency. Applying migration 430 first is
compatible with that application because all new database objects are additive,
the financial triggers return the unchanged row while the custom setting is not
exactly `on`, and no existing RLS, Storage, Realtime, Auth, workspace, or
financial settlement path is replaced.

Migration 430 uses a version-specific adapter over the established migration-429
governed deployment infrastructure. The adapter reuses the managed database and
Management API credentials, Supabase CLI guard, shared v2 recovery-evidence
policy, and migration-429 predecessor PostVerify. It does not modify or replay
migration 429.

Before any hosted operation, run the focused policy tests and create fresh v2
Management API recovery evidence:

```powershell
pnpm test:db:inactive-admission-enforcement:hosted-deployment
pnpm preflight:db:inactive-admission-enforcement:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

The evidence must be stored under `.git/forge-private-evidence`, use schema
`forge.hosted-recovery-readiness.v2`, and have an `owner_approval_reference`
beginning `FORGE-ADMISSION-S2B-430:` followed by a non-empty, unique change
window. The wrapper independently refreshes the exact backup through the
authenticated Supabase Management API. Dashboard-only v1 evidence, migration-429
evidence, stale observations, and consumed change windows are rejected.

Preflight requires project `wtvdjndyxegudufrompx`, lineage `historical-v1`,
exactly 429 installed migrations headed by `20261101084703`, migration
`20261101201817` as the sole pending version, SHA-256
`ed35a3138ba4b15f63a50b5b8e8624ad45dcb9fdd2a6a9d990d52db42017c1bb`,
Supabase CLI 2.84.2, the enrolled read/database credentials, and the exact
certified inactive application bytes. It runs the migration-429 PostVerify,
captures protected Auth, workspace, Storage, Realtime, admission, and financial
authority, lists linked migrations, and performs only the exact dry run.

Apply is a hosted schema write and requires separate owner authorization plus
the exact migration-specific token:

```powershell
./scripts/invoke-forge-inactive-admission-enforcement-430-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-FORGE-INACTIVE-ADMISSION-ENFORCEMENT-430
```

The adapter consumes the release-specific change window before one normal
linked `db push`. There is no retry, `--include-all`, history repair, or reset
path. An interrupted or failed Apply is ambiguous and requires read-only hosted
inspection and new owner direction; never retry blindly.

Immediate PostVerify requires exactly 430 migrations headed by
`20261101201817`; exact ownership, search paths, ACLs, and effective-role
boundaries for all five new functions; the two reviewed INSERT-only triggers;
an unregistered pre-request function; absent enforcement settings; no installed
Storage or Realtime admission policy; a consistent admission projection; an
empty invitation journal; and unchanged pre/post Auth, workspace, Storage,
Realtime, admission, and financial/provider-attempt snapshots. A later
standalone read-only check is:

```powershell
./scripts/invoke-forge-inactive-admission-enforcement-430-hosted-deployment.ps1 -Action PostVerify
```

Standalone PostVerify proves current structure and inactivity but cannot replace
the immediate Apply-time pre/post snapshot. Its receipt explicitly reports that
Netlify and hosted Auth configuration were not inspected. Local certification
does not authorize Apply, Git push, deployment, admission activation, Auth
changes, invitation dispatch, intake activation, backfill, or financial
activation.

### Account-admission activation-preparation successor 431

Migration `20261102032722` is the inactive Slice 2C preparation successor to
hosted migration 430. It replaces only the prepared admission-contract version
function and the unregistered PostgREST pre-request function. It does not
register `pgrst.db_pre_request`, create a Data API, Storage, or Realtime policy,
persist the financial admission setting, close signup, change Auth providers,
or activate server/frontend enforcement.

The required release order is **database before coordinated activation**.
Installing migration 431 is compatible with the currently published
application because the pre-request function remains unregistered and every
admission-enforcement flag remains disabled by default. The activation and
deactivation SQL files are pinned release inputs but are never executed by this
migration wrapper.

Bellows remains an explicit limited public guest-signaling exception. A holder
of a valid join capability receives the existing bounded session metadata
documented in `docs/admission/ADMISSION_ACTIVATION_CONTRACT.md`, and can use the
public Broadcast/Presence channel only for ephemeral signaling. Revoking a join
link prevents a new resolution but does not immediately disconnect an already
connected public Realtime participant. Migration 431 does not change that
behavior or grant Data API, Storage, credential, workspace, financial, or
provider authority through Bellows.

Before any hosted operation, run the focused policy tests and create fresh v2
Management API recovery evidence:

```powershell
pnpm test:db:account-admission-activation-preparation:hosted-deployment
pnpm preflight:db:account-admission-activation-preparation:hosted -- `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity
```

The evidence must be stored under `.git/forge-private-evidence`, use schema
`forge.hosted-recovery-readiness.v2`, and have an `owner_approval_reference`
beginning `FORGE-ADMISSION-S2C-431:` followed by a non-empty, unique change
window. The wrapper independently refreshes the exact completed backup through
the authenticated Supabase Management API. Dashboard-only v1 evidence, evidence
for an earlier migration, stale observations, and consumed change windows are
rejected.

Preflight requires project `wtvdjndyxegudufrompx`, lineage `historical-v1`,
exactly 430 installed migrations headed by `20261101201817`, migration
`20261102032722` as the sole pending version, SHA-256
`12c3688094eeb00bb294339d6ee738c1b52421cb99204df4af32d92fa3f32cbb`,
Supabase CLI 2.84.2, and the managed read/database credentials. It verifies the
migration-430 database predecessor contract directly, captures protected Auth,
workspace, Storage, Realtime, admission, platform-operator, and financial
authority, lists linked migrations, and performs only the exact dry run.

Apply is a hosted schema write and requires separate owner authorization plus
the exact migration-specific token:

```powershell
./scripts/invoke-forge-account-admission-activation-preparation-431-hosted-deployment.ps1 `
  -Action Apply `
  -RecoveryEvidencePath $recoveryEvidencePath `
  -Operator $operatorIdentity `
  -Authorization APPLY-FORGE-ADMISSION-ACTIVATION-PREPARATION-431
```

The wrapper consumes the migration-431 change window before one normal linked
`db push`. It has no retry, `--include-all`, history repair, historical-root
reset, activation-SQL execution, or deactivation-SQL execution path. An
interrupted or failed Apply is ambiguous and requires read-only hosted
inspection and new owner direction; never retry blindly.

Immediate PostVerify requires exactly 431 migrations headed by
`20261102032722`; contract version v2; exact function ownership, search paths,
ACLs, effective-role boundaries, and six exception paths; unchanged financial
guards; no registered pre-request hook; and no installed Data API, Storage, or
Realtime admission policy. It also compares pre/post Auth, workspace, legacy,
admission, invitation, platform-operator, Storage, Realtime, and
financial/provider-attempt snapshots. A later standalone read-only check is:

```powershell
./scripts/invoke-forge-account-admission-activation-preparation-431-hosted-deployment.ps1 -Action PostVerify
```

Standalone PostVerify proves current structure and inactivity but cannot replace
the immediate Apply-time snapshot comparison. Its receipt does not claim to
inspect Netlify or hosted Auth configuration. Migration 431 installation does
not authorize coordinated activation, signup closure, deployment, canary-user
creation, invitation dispatch, intake activation, backfill, or financial
activation.

### Automated Hammer capacity evidence and authority renewal

Migration 427 remains the only authority-renewal mechanism. The operator helper
does not add a second financial path: it obtains authenticated capacity facts,
creates the private SHA-256 evidence, and invokes that exact service-only RPC.
It never creates a quote, acceptance, reservation, provider attempt, customer
debit, or provider request.

One-time credential enrollment stores a Netlify account-read token and a
Supabase organization billing-read token in Windows Credential Manager. The
tokens must grant no write capability where the platform supports scoped
tokens. They are never command-line arguments, files, output, or Netlify
variables:

```powershell
./scripts/invoke-hammer-capacity-read-credentials.ps1 `
  -Action Enroll `
  -Authorization ENROLL-HAMMER-CAPACITY-READ-CREDENTIALS
```

Status is read-only and reveals no secret:

```powershell
./scripts/invoke-hammer-capacity-read-credentials.ps1 -Action Status
```

Collect a fresh private observation without changing hosted data:

```powershell
./scripts/invoke-hammer-capacity-authority-renewal.ps1 `
  -Action Collect `
  -Operator 42c3de1d-bd24-41fe-abd9-640f17518b2c
```

Collection requires hosted head `20261030224605`, Supabase CLI 2.84.2, the
managed database password, authenticated Pro-plan API responses, Spend Cap on,
the current billing-period uncached-egress counter, a current database-size
query, and zero active Hammer operations. Every source receipt must be within
five minutes of the evidence timestamp. Any missing metric, API/schema change,
stale response, concurrency, or insufficient resource bound stops before a
write. The evidence file is created with no-overwrite semantics under
`.git/forge-private-evidence` and contains response hashes rather than response
bodies or credentials.

After reviewing the sanitized collection receipt, the bounded production write
is a single invocation:

```powershell
./scripts/invoke-hammer-capacity-authority-renewal.ps1 `
  -Action Renew `
  -Operator 42c3de1d-bd24-41fe-abd9-640f17518b2c `
  -Authorization RENEW-HAMMER-BRAD-OWNER-SPONSORSHIP-AUTHORITY
```

The renewal uses fresh UUIDs and immutable rows, retains the exact Brad source,
44,589-micro owner ceiling, zero customer payment/debit, one cross-renewal
provider-attempt limit, and 24-hour maximum validity. It cannot reset consumed
or ambiguous execution authority; the migration-427 serialization and
revocation guards remain authoritative. The returned receipt contains IDs,
expiry, and the evidence digest only.

The authenticated browser route is certified against a uniquely isolated B1-plus-current-tail workdir with synthetic data and process-only local credentials:

```powershell
pnpm certify:db:gate6p-browser
```

This runs Gate 6P fresh missing-row provisioning through the normal B1-plus-tail path, repeated-provisioning idempotency, incompatible-configuration rollback, the bucket/RLS contract, browser fixture authority, and disposable-isolation tests before `pnpm gate:browser`, then removes only its task-created local stack and temporary files. It makes no hosted request and does not invoke a paid provider. The Gate 6O browser command remains predecessor evidence; use the Gate 6P command for the current tail.

The single-purpose Hammer H2-C hosted entrypoint in section 6 is preparation,
not deployment authorization. Gate 5F did not migrate production or exercise
production customer/financial rows. Schema-equivalent B1 certification,
synthetic history, SQL wrapped in a rollback, and linked dry-run remain distinct
evidence and are not substitutes for the recorded authentic-history run. Every
hosted migration still requires backup/PITR verification, read-only production
preflight, exact pending-version review, and separate owner authorization.

Gate 5D Stage 1 provides a synthetic-only guardrail run:

```powershell
./scripts/invoke-gate5d-authentic-history-certification.ps1 `
  -Mode Stage1Synthetic `
  -RepositoryRoot D:\nursery\nursery
```

It makes no hosted request. This command certifies the encrypted-capsule restorer end to end with deterministic 411-row six-column synthetic history, the exact four pending migrations, both default-privilege lanes, catalog/security/application/Data API/financial checks, failure rollback, and scoped teardown. It remains the repeatable local regression lane. A local token-fingerprint attestation does not independently prove Supabase-side token scopes; see [Gate 5D](baseline/v1-gate5d/README.md).

Gate 5D Stage 1C provides a separately frozen dedicated read-only endpoint adapter and mock tests. It is not an operational hosted procedure. The generic adapter remains unchanged; neither adapter may be selected for a hosted call until the owner authorizes the non-confidential probe and names the approved Stage 2 endpoint. See [Stage 1C assessment](baseline/v1-gate5d/STAGE_1C_READ_ONLY_ENDPOINT_ASSESSMENT.md).

Gate 5E provides the dedicated zero-row probe runner and masked owner-preparation helper used before the authentic run. The runner cannot invoke the full-history exporter and always clears its process token. Its completed probe is historical evidence, not reusable authorization for another hosted request. See [Gate 5E](baseline/v1-gate5e/README.md).

Gate 5F Stage A provides the two-lane coordinator and bounded dedicated-endpoint adapter. The locally authorized synthetic procedure is:

```powershell
./scripts/invoke-gate5f-authentic-history-certification.ps1 `
  -Mode StageASynthetic `
  -RepositoryRoot D:\nursery\nursery
```

The authentic mode was exercised once under explicit owner authorization and passed; its scoped token was then revoked. That completed authorization is not reusable. Do not invoke authentic mode again without a new owner-reviewed token, attestation, and explicit transfer authorization. See [Gate 5F](baseline/v1-gate5f/README.md) and its [authentic closeout](baseline/v1-gate5f/AUTHENTIC_CERTIFICATION_CLOSEOUT.md).

Read-only investigation predicts that a dashboard branch will fail while replaying the backdated September credit-economy migration because its lived-in Luna pricing prerequisite is not in earlier stored migration statements. The owner-approval procedure, cost, and mandatory teardown conditions are documented in [DASHBOARD_BRANCH_PREFLIGHT.md](baseline/v1-gate4/DASHBOARD_BRANCH_PREFLIGHT.md). Do not create that branch under this runbook without separate authorization.

## 7. Reset a local development database

Only an assembled, running B1 workdir may be reset:

```powershell
./scripts/invoke-forge-database.ps1 -Lineage baseline -Action Reset -Workdir $workdir
```

The command validates the marker/history before and after reset and disables seed data. Historical-root reset is rejected. If a disposable workdir is ambiguous or damaged, stop it without backup and recreate it from section 4.

## 8. Generate TypeScript types

Generate the canonical checked-in public-schema types from a new certified disposable B1 database:

```powershell
pnpm supabase:types
```

For review-only output at another existing parent directory, start a B1 workdir and run:

```powershell
./scripts/invoke-forge-database.ps1 `
  -Lineage baseline `
  -Action Types `
  -Workdir $workdir `
  -OutputPath $output `
  -Schema public
```

Never generate canonical types with `--linked`, a production project ID, or the historical root.

## 9. Handle a failed migration

1. Stop. Preserve the exact CLI output, migration version, lineage, workdir identity, and non-sensitive catalog/history evidence.
2. Do not retry against production, bypass assertions, edit migration history, use `--include-all`, run `migration repair`, renumber an approved migration, or apply manual hosted SQL.
3. If the target is disposable B1, stop it without backup, correct only an authorized unapplied T migration, and recreate/certify from scratch.
4. If the target is hosted or the migration may have committed partially, perform read-only catalog/history inspection and request owner direction. Do not assume transactional rollback without evidence.
5. If correction requires an additional historical amendment, production behavior change, weaker security/economic checks, or destructive recovery, stop for separate approval.

## 10. Prepare a production deployment for owner review

No command in this section deploys anything.

```powershell
git status --short
node scripts/materialize-frozen-git-evidence.mjs --scope all
node scripts/verify-frozen-git-evidence.mjs --scope all --require-exact-worktree-bytes
pnpm verify:db:historical-integrity
./scripts/verify-forge-database-entrypoints.ps1
./scripts/test-supabase-lineage-guard.ps1
pnpm certify:db:canonical-baseline
./scripts/invoke-forge-database.ps1 -Lineage historical -Action HistoricalPreflight -Workdir (Get-Location)
```

Present the exact commit, changed migrations and hashes, frozen-artifact result, permissive/restrictive catalog results, security/application/financial test results, read-only H preflight, genuine H upgrade evidence, rollback conditions, and unresolved differences. Owner approval is required for every hosted schema change and production write. Never interpret review readiness as deployment permission.

## 11. Record migration and catalog evidence

Retain non-sensitive command output with:

- Git commit and branch.
- Supabase CLI version `2.84.2`.
- `pnpm verify:db:historical-integrity` JSON and the 414-file manifest hash.
- B1 migration SHA-256 and shared T migration SHA-256 values from Git.
- Both certification result objects, including catalog object count, contract hash, default-privilege mode, and approved environmental differences.
- H preflight history count, minimum/maximum version, digest, and dry-run order.
- Test counts and failures/blocks; a blocked hosted-upgrade test is never recorded as passed.

Record the checked-out source identity and canonical frozen-object result with read-only commands:

```powershell
git branch --show-current
git rev-parse HEAD
node scripts/verify-frozen-git-evidence.mjs --scope all --require-exact-worktree-bytes
```

Do not substitute `Get-FileHash` over a platform-dependent checkout for the canonical frozen-object verifier. The unchanged legacy manifest hashes remain audit evidence and are classified, not regenerated. The mechanics and affected verifier inventory are in [Gate 6B.1 cross-platform frozen evidence](baseline/v1-gate6b/CROSS_PLATFORM_FROZEN_EVIDENCE.md).

Authoritative artifacts are linked from `DATABASE_ARCHITECTURE.md`; do not copy their large inventories into a new report. Never retain secrets, API keys, credentials, customer rows, transactions, or operational Stripe/provider data as evidence.

## 12. Recover from certification failure

For B1, use the supported stop command, discard the disposable workdir, and reconstruct it from frozen source. Re-run the failed lane and then the complete certification. Do not normalize a new catalog difference merely to pass.

For H preflight or future hosted-upgrade failure, leave production unchanged, retain read-only evidence, and stop. Recovery requires a separately owner-approved diagnosis and, when applicable, the platform's supported backup/restoration process. Never apply B1, rewrite H, fabricate a marker, or manipulate migration history as recovery.

If the failure reveals drift in a frozen artifact, unknown `wrappers` version, financial activation, customer data in a fixture, or broadened access, treat it as a hard stop requiring owner review.

## 13. Pull requests and hosted write-capable smoke tests

Ordinary pull-request workflows must remain local and disposable. Verify that boundary with:

```powershell
node --test scripts/tests/hosted-smoke-authorization.test.mjs
```

Do not add hosted credentials, service-role keys, management tokens, paid-provider keys, or hosted write tests to `pull_request`, `pull_request_target`, or code checked out from a pull request. Hosted team/Hearth smoke is isolated in `.github/workflows/hosted-nonproduction-smoke.yml`; it is manual, restricted to trusted `main`, and requires the protected `forge-nonproduction-hosted-smoke` environment. A label or typed confirmation is not an authorization boundary.

The hosted workflow is **not operationally authorized** until the owner independently verifies the environment reviewers, main-only deployment policy, nonproduction project ref, environment-scoped secrets, and absence of an automatic production migration path. Exact controls and the external verification checklist are recorded in [Gate 6C PR hosted-write isolation](baseline/v1-gate6c/PR_HOSTED_WRITE_ISOLATION.md).

## 14. Prepare and operate account-admission activation

Migration `20261102032722_forge_admission_activation_preparation.sql` is an inactive shared-tail successor. Certify it in both lineages before any hosted release:

```powershell
pnpm certify:db:canonical-baseline
pnpm certify:db:account-admission-activation-preparation:historical
pnpm test:db:account-admission-activation-preparation:historical-tooling
pnpm test:db:account-admission-activation
```

Applying migration 431 never activates admission enforcement. Hosted migration release requires its own exact version/hash wrapper, fresh v2 recovery evidence, explicit owner Apply authorization, and PostVerify before the activation procedure below can be considered.

The activation procedure is defined by [ADMISSION_ACTIVATION_CONTRACT.md](../admission/ADMISSION_ACTIVATION_CONTRACT.md). It requires fresh authenticated external-state evidence, a unique recovery change window beginning `FORGE-ADMISSION-S2C-ACTIVATION:`, and a separately owner-authorized operational change. Read-only preflight is:

```powershell
./scripts/invoke-forge-account-admission-activation.ps1 `
  -Action Preflight `
  -Operator <named-operator> `
  -ApplicationCommit <reviewed-commit> `
  -RecoveryEvidencePath <private-v2-evidence> `
  -RuntimeProbeBundlePath <private-four-identity-probe-bundle>
```

Only a separately authorized activation may add the exact token:

```powershell
./scripts/invoke-forge-account-admission-activation.ps1 `
  -Action Activate `
  -Operator <named-operator> `
  -ApplicationCommit <reviewed-commit> `
  -RecoveryEvidencePath <private-v2-evidence> `
  -RuntimeProbeBundlePath <private-four-identity-probe-bundle> `
  -Authorization ACTIVATE-FORGE-ACCOUNT-ADMISSION-ENFORCEMENT-V1
```

The wrapper performs exactly one atomic SQL activation and immediate PostVerify. It rejects a stale/reused recovery window, wrong project/lineage/head/catalog/surface, application/remote/deploy mismatch, open public signup, disabled application guards, enabled intake, policy drift, legacy/projection/financial-authority fingerprint drift, or missing/incomplete authenticated runtime probes. The runtime-probe bundle must be private under `.git/forge-private-evidence`, fresh for the change window, and contain four distinct project-bound Auth access tokens representing admitted, unadmitted, revoked, and unadmitted-operator states. Preflight independently validates those tokens and states; PostVerify then performs real PostgREST requests through the active hook. Service-role or simulated-role requests cannot substitute. If representative hosted identities or tokens are unavailable, Preflight reports `BLOCKED`. The wrapper never creates identities or changes Netlify, Auth, admission, or customer data itself.

Catalog certification is lifecycle-specific. Inactive `Preflight`, `Activate`, and `PostDeactivate` use the frozen 16,612-object migration-431 successor catalog. The wrapper first classifies the database as exactly inactive or exactly active from the hook and complete policy definitions; mixed state fails closed. Active `PostVerify` and `Deactivate` use the separate 16,862-object contract in `docs/database/baseline/v1-account-admission-activation-active`. That contract is bound to the reviewed activation SQL and requires exactly 250 added `public`/`tongs` restrictive policies, the resulting dependency-set change, three exact Storage policies, no Realtime policy, and no missing, additional, or modified admission policy. The canonical comparator is unchanged and still verifies every function, trigger, relation owner, ACL, effective privilege, and other catalog entry.

Standalone active-state verification also requires the same fresh bundle:

```powershell
./scripts/invoke-forge-account-admission-activation.ps1 `
  -Action PostVerify `
  -Operator <named-operator> `
  -ApplicationCommit <reviewed-commit> `
  -RuntimeProbeBundlePath <private-four-identity-probe-bundle>
```

`PostVerify` is read-only. Run it only from the reviewed and published tooling commit whose `ApplicationCommit` is also confirmed on GitHub main and the ready Netlify production deployment. It selects the active catalog only after independently verifying the exact active hook and policy state; it never activates, deactivates, migrates, changes Auth/Netlify configuration, or cleans canaries.

Emergency deactivation is also separately authorized. Keep application/server enforcement enabled until the database is certified inactive:

```powershell
./scripts/invoke-forge-account-admission-activation.ps1 `
  -Action Deactivate `
  -Operator <named-operator> `
  -ApplicationCommit <reviewed-commit> `
  -Authorization DEACTIVATE-FORGE-ACCOUNT-ADMISSION-ENFORCEMENT-V1
```

Never retry an interrupted or ambiguous activation/deactivation blindly. Inspect hosted state read-only; do not use `--include-all`, migration repair, historical-root reset, direct migration-history writes, or an application rollback that removes guards before database deactivation.

### Storage complete-tail certification through 446 (isolated only)

Use [STORAGE_FULL_TAIL_CERTIFICATION.md](STORAGE_FULL_TAIL_CERTIFICATION.md) and
its pinned 446-migration contract for PR #89's full-tail certification. This is a
separate scope: existing version-specific exact-prefix guards remain unchanged.
It distinguishes complete B1 operational-fixture results, the synthetic H
prerequisite boundary, and unavailable authentic historical financial evidence.
A blocked authentic H result never counts as complete lineage certification.
No hosted execution or financial activation is authorized by these tests.
