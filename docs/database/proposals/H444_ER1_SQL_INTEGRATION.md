# H444-ER-1 database integration draft

Status: **Proposal/Draft — bounded preparation only; not installed or adopted**.

Baseline: `5cddf21b256262463f249d0246a96c3bcc8b9ab2`. Owner authorized bounded
implementation/offline proof preparation of Revision 2 on December 13, 2026.
That authorization does not permit decryption, authentic restoration, resources,
SQL application, hosted migrations, spending, deployment or a certification PASS.

**This requires a DB migration / RLS update.** The accompanying
[`h444-er1-recovery-bindings.draft.sql`](h444-er1-recovery-bindings.draft.sql)
provides unapplied SQL. It deliberately aborts before DDL and is outside the
active migration tail. Removing that fence is a new reviewed revision, not a
runtime option. It must never be passed to a database by this preparation.

[`h444-er1-control-integration.draft.sql`](h444-er1-control-integration.draft.sql)
now supplies actual unapplied draft definitions for local target binding,
append-only phase/attempt/intent/placement evidence, the one-shot candidate
matcher and deferred consumption, current-placement/source resolvers, and the
proposed quarantine/historical/retirement/capacity replacements. It also aborts
before DDL. Its ordinary exact branches preserve the current functions; recovery
branches require private target-bound intent or a verified sealed source mapping.
These definitions are review material, not installed application behavior.

[`h444-er1-media-integration.draft.sql`](h444-er1-media-integration.draft.sql)
supplies separate immutable manifest and brand inspection evidence, private
claim/recheck/complete/release functions using the existing native admission,
and actual draft successors for manifest publication/deferred verification,
brand immutability, video references and bindability. The only caller grant
retained is the existing bindability ACL; new recovery helpers have no grants.
Its hard fence also aborts before DDL. Review/install order in a later approved
successor is bindings → controls → media, transactionally before any data.

## What the draft implements

Four private append-only Tongs tables retain accepted snapshot commitments,
one actual target/run per lineage/privilege lane, source-to-target generation
bindings, and a separate immutable completion seal. No rows are seeded. A
target is a local target ID and binding digest, not a fabricated hosted project
ref. The source snapshot may be reused across separate lane targets.

Each target inventory enforces a unique source generation and target generation.
Present bindings require the same provider object ID; automatic object-ID
translation is deliberately unsupported. The key/path digest and exact source
and target identity records remain explicit. Required body counts/bytes retain
the accepted 475 / 447,475 commitments. Archived/deleted/noncurrent metadata
inventory remains an authentic-source prerequisite, not an inferred zero count.

Runs and bindings serialize against sealing. A seal checks the exact installed
lineage and complete declared count/byte inventory, after which new bindings
are rejected. Every table forces RLS, is owned by `postgres`, and revokes all
application and service-role privileges. There are no customer policies or
write RPCs. Only a separately reviewed private operator protocol could insert
future authentic evidence; a supplied hash does not authenticate that evidence.

The private `_storage_recovery_target_matches` helper proves only that the
supplied tuple and the independently fetched current Storage row both match an
exact sealed target placement. It returns no
translated token or source permission and grants no accounting/access/inspection
authority. It has no caller grants. Its equality includes the quarantine
identity's `updated_at`; broader bookkeeping normalization is not authorized.
Source consistency across lane targets serializes on the common snapshot row;
inventory insertion and sealing serialize on the target run. Absent placements
do not collide merely because both target IDs are NULL. No migration history,
lineage marker, original accounting record or old receipt is edited.

The control draft also checks a database-local target nonce, independently bound
PostgreSQL system identifier and database name, installed lineage,
current tail and reviewed run commitments. It does not independently authenticate
external target-isolation, journal or receipt hashes. The private approved
program must bind those to observed evidence. Copying evidence to another target
must never grant authority. A logical copy to a fresh cluster has a different
system identifier and fails the binding. A physical clone preserves that value
and must be fenced/rebound under a separately approved physical-target procedure;
the SQL comparison alone does not certify clone isolation. No such program has
authenticated real inputs here.

Candidate intent windows are capped at 30 minutes; no extension or retry is
implicit. `verified` plus a completion seal retains exact-generation evidence.
`closed` means the target is abandoned or being destroyed and revokes use of its
bindings; it is not a normal serving-state completion transition. Candidate
writes are already disabled by `candidate-staged`/`verified`, without deleting
or expiring the historical provenance of a valid sealed generation.

Metadata policy is closed: exact full metadata, or an individually reviewed
literal `lastModified` UTC value constrained to the approved window while every
other field has an exact template commitment. Actual raw target fingerprints
are recorded afterward. Other dynamic provider shapes fail closed. A scoped
unchanged-metadata permission probe may commit only as an unverified candidate;
it cannot obtain a seal without all independent body and authority proofs.

## Exact integration obligations before adoption

| Effective source | Required integration / preservation |
| --- | --- |
| `20261111201029_storage_historical_quarantine.sql`, `_storage_quarantine_matches`, `_guard_storage_quarantine` | Original observation/approval/identity/deletion rows remain unchanged. A future recovery-aware matcher may accept only a sealed, exact current target corresponding to the original authorized source identity. Before/after mutation and path-reappearance guards still reject ordinary replacement and deletion revival. A map never creates quarantine approval or attribution. |
| `20261113175455_storage_historical_accounting.sql`, `_storage_historical_matches`, `_retire_storage_historical_generation`; effective `20261120161347_storage_accounting_identity_admission.sql` | Preserve original approvals, evidence, eligibility and retirements/revocations. A separately reviewed resolver must check the original historical record and all its invalidators before using a placement binding. Ordinary later replacement creates retirement for that binding and receives full ordinary capacity admission; no source approval may survive replacement or revive after revocation. Never globally change `_storage_historical_identity` into a translation function. |
| `20261113214832_workpiece_manifest_optimistic_concurrency.sql` and `packages/tongs/src/workpiece-commit-api.ts` | Leave `read_workpiece_manifest_version`, write preconditions and live expected-version CAS strict. Preserve existing receipts and append separate recovery/current-generation evidence if needed. The target's live provider version remains the only accepted write token. Deferred publication verification and atomic registry publication must recognize only reviewed recovery evidence, not arbitrary metadata flags. |
| `20261211044957_brand_video_attestation_authority.sql`; `20261211234322_brand_video_inspection_admission.sql` | Existing object-ID FK and attestations remain immutable. A new recovery-only evidence relation would bind the original revision to a current sealed target and admitted inspection; readiness must validate both. Initial/later inspections still use claim, lease, resource admission and native sandbox. A later generation change remains blocked/invalidates old authority. No source ready-flag or old receipt rewrite. |
| Tongs canonical asset reads, workpiece registry and Storage RLS | Preserve canonical IDs, bucket/key, hash/size, workspace/user principals, registry relationships, existing membership and signed-read rules. Generation placement never grants tenancy. Unknown/unresolved ownership remains unresolved. |

The accompanying draft intentionally changes none of these effective functions.
Implementing an accounting or readiness fallback before a lawful import sequence
exists would create unreviewed authority without establishing recoverability.
The final migration must establish all dependent functions, owners, grants,
RLS and integration transactionally; a table-only active migration is insufficient.

## Proposed integration algorithms — not installed code

The algorithms below describe the concrete integration and corresponding draft
definitions. They are not claimed as installed, natively tested or authentic
execution-ready. In particular the final completion
seal cannot authorize initial recovery writes: requiring final financial and
inspection proof before enabling the first write would be circular. A separate,
reviewed candidate-intent protocol must complete initial publication under
isolation without turning an unsealed candidate into normal application authority.

### One-shot candidate intent and publication

1. An approved private operator program validates actual target binding, lineage,
   ordered migration inventory, isolation, source reuse/handling authority and
   an authenticated source generation/body record. It must not accept an
   arbitrary request-body hash or generic `service_role` claim as that proof.
2. In a transaction, lock the target run, exact object/path and relevant original
   source evidence. Append one immutable intent bound to this run, object/path,
   old raw tuple identity, expected source disposition, exact required body
   hash/size and one permitted publication. No wildcard path or caller-selected
   historical cutoff is allowed. A separate append-only consumption record
   makes replay impossible. Ordinary callers receive no intent-creation RPC.
3. A future recovery-specific trigger recognizes only that exact private intent,
   the pinned old tuple and this one Storage transaction. It captures the actual
   new provider generation from the final tuple, validates the closed field
   difference set, and appends a candidate binding/consumption atomically. A
   generation-only provider permission probe is not a durable consumption.
   Deferred checks require complete final metadata and one matching publication;
   commit with missing proof fails and rolls back all database evidence.
4. The admitted provider upload remains fenced from product access. Its exact
   final token, bytes and metadata are HTTP-read back by the independent proof
   program. A partial body or proof failure leaves the isolated run held; it
   does not retry, mark Ready or change original evidence. Cleanup follows the
   owner-approved actual target package; external body rollback is not assumed.
5. Only after all controls and independent completion review pass may a final
   seal make the target eligible for post-recovery application integration.
   All candidate authority is one-shot, target-bound and inaccessible to ordinary
   requests; a later overwrite never receives it by reusing a source token.

The exact initial-write trigger order, admission behavior and body hash trust
boundary require authentic dependency inventory and native provider tests. This
design must not be installed as a session-flag, restored-flag, `user_metadata`,
generic service-role, hash-equality or blanket trigger bypass. If the lawful
cold-start protocol cannot supply the migration before this stage, reject this
algorithm rather than installing an overlay or moving the migration earlier.

The control draft binds the run to a database-local nonce, independently reviewed
target/manifest/isolation/authorization commitments, exact current migration
head, provider database login and JWT role. The JWT or role alone is insufficient.
The phase chain is `prepared` → `placement-open` → `candidate-staged` → `verified`
→ `closed`; only `placement-open` accepts the private one-shot copy. A database
attempt record and independently reviewed external journal commitment precede
opening placement. The database record does not prove that an external call
attempt was durably journaled: the bounded executor must establish that before
calling Storage. No executor or external-attempt durability result is claimed.

An intent pins the observed complete predecessor tuple, path/principals,
authenticated body commitment, closed permitted metadata policy and later
approved execution window. A changed provider token is captured only at the
deferred final-tuple check. The metadata policy is either an exact full JSON
digest, or a reviewed fixed-field projection digest excluding only the literal
`lastModified` key. The latter requires an ISO UTC timestamp within the exact
approved window (or explicitly reviewed JSON-null allowance). ETag, size, MIME,
cache/header and all other metadata remain exact in that projection. This does
not prove the pinned provider emits that shape; any other dynamic field or
format is unsupported and must remain HOLD until separately reviewed. Actual
full raw metadata hashes are captured independently after publication/readback;
the intent does not predict a provider-generated timestamp or token.

The same closed intent can admit a provider permission probe whose metadata is
exactly unchanged; all other old-tuple/path/principal/login/window restrictions
remain. A rolled-back probe leaves no database placement, while the external
durable attempt journal still prevents repeating the API attempt. If a probe is
committed, its actual token is captured as an `unchanged-metadata-probe`
candidate, not accepted restoration. It must still obtain exact current-token
HTTP body/metadata and complete proof before sealing; a missing body cannot be
replaced by the probe record. Spent intents cannot authorize another transaction.
The SQL cannot authenticate
bytes from an ETag or receipt hash. Independent exact HTTP SHA readback and all
other authentic proofs are required before verification/sealing; candidate copy
authority creates no customer balance, ownership, Ready state or ordinary write
exemption. Invalidated or incomplete candidates remain isolated and held.

### Conservation resolver and normal replacements

The resolver first finds a sealed exact-current placement by source generation.
It separately loads the original quarantine/historical observation, immutable
approval, deletion, retirement and revocation rows. It verifies that the binding's
source identity equals the authenticated original identity. It returns a narrowly
typed original disposition only if all original requirements still hold. Mapping
alone returns no historical approval, owner, credit or capacity exemption.

For a normal later mutation, read and lock the exact current target. Run original
tenant and financial admission. If a recovered exclusion is being replaced,
append a recovery retirement tied to the original source and this transaction;
the successor is fully admitted/accounted under the normal contract. Existing
retirement/revocation/deletion rows remain effective and immutable. A later
reappearance or stale intent cannot regain an exclusion. Source age is provenance,
not target eligibility fabricated by changing provider timestamps. The final
resolver needs explicit tests for every original source disposition, not just
the approved-object happy path.

### Manifest recovery receipt and strict CAS

Keep existing `workpiece_manifest_publications` unchanged. Append a distinct
recovery receipt binding its original operation/object/version, current target
generation, exact content hash/bytes and independently read-back registry
identity. The receipt is created only by the approved recovery transaction and
is not accepted from upload metadata. The deferred verifier may recognize this
distinct receipt for the one recovery publication. Registry and current target
must still agree atomically.

Ordinary readers receive the actual current target token. Ordinary publishers
continue comparing `expected_version` with the actual locked live token. Never
resolve a client's old token through the map. A source-token write must fail even
when the bytes are identical; concurrent writes, replay and registry failures
must retain the existing atomic rollback contract.

### Brand generation attestation

Keep the original revision, object-ID FK, inspection token and attestation
unchanged. A separate private recovery inspection record binds the original
revision/attestation and source generation to the exact target generation and
an independently admitted native inspection result. Original actor/scope checks,
resource admission, lease ownership, sandbox and exact read-back size/hash remain
mandatory. A ready profile can resolve through that record only while the live
object is exactly its inspected target and all original scope/state requirements
still hold. Fresh generation or receipt mismatch blocks readiness.

No existing attestation is rewritten to name a different object. The draft
requires provider object IDs to remain unchanged. If a supported recovery API
does not preserve them, a complete separately reviewed FK/immutable-evidence
design is required; this proposal does not silently null, rewrite, drop or
defer the existing FK. Initial H444 may contain none of the later brand
attestations, which authentic inventory must establish rather than assume.

## Cold-start and authentic-source limits

A migration appended after H468 does not exist at H444. The draft cannot be a
bootstrap overlay, be applied early, or authorize skipping intermediate Storage
proofs. The cold-start protocol must be independently established before these
objects can be proposed as executable recovery authority. Frozen H/B1 artifacts,
old certificates and exact-route validators remain unchanged.

The accepted envelope is closed. Its actual object states, null/noncurrent
versions, quarantine inventory, financial predecessor records and FK rows are
not freshly known. Later authentic-source review must enumerate them all.
In particular, do not claim that every one of the 475 accepted objects has the
later manifest/accounting/brand rows: H444 predates those migrations.

## Required proof before a future executable proposal

Offline proofs can validate the contract, draft SQL structure and
fail-closed transitions using labeled fixtures. They cannot establish SQL
execution, authentic HTTP bytes, RLS behavior or provider compatibility.
The SQL has been statically inspected only. No PostgreSQL parser or native
database executed it in this preparation. Static policy tests must not be
reported as SQL syntax, migration or RLS execution certification.

Native proof must eventually cover complete ACL/catalog differences, two
lineages/two privilege lanes, cross-tenant and anonymous denial, source
quarantine/historical replay, retirement/revocation/reappearance, exact live
CAS and stale-writer rollback, brand object-ID/FK/readiness/inspection invariants,
all required body hashes and closed field differences, and teardown. Authentic
recovery requires a later owner-reviewed actual package, source reuse/handling,
target/isolation and execution authority. No such result is claimed here.
