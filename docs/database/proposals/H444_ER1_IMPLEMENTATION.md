# H444-ER-1 Revision 2: bounded implementation

Status: **conditional implementation and offline proof preparation; not an
adopted executable recovery contract**. Source baseline:
`5cddf21b256262463f249d0246a96c3bcc8b9ab2`.

The owner approved bounded implementation of Revision 2 on December 13, 2026.
The approved proposal's SHA-256 is
`a746c36368ed3afbd8278d459c1d6f2b516ef6a4fb6e50c5d9fdb497ff18c4f2`.
That approval excludes authentic handling/decryption, restoration, resource
creation, SQL application, hosted migrations, spending, deployment and PASS.
It is not permission to weaken an existing control or amend frozen evidence.

## What is implemented

- `scripts/lib/storage-recovery-equivalence.mjs`: pure, closed-field validators
  for bounded preparation, generation relations, obligation retention and fenced
  migration ordering. It imports only Node assertion/cryptographic primitives.
  It cannot read private input, connect, authenticate, decrypt, launch a process,
  execute SQL or generate an authentic completion certificate.
- `scripts/prepare-storage-recovery-equivalence.mjs`: a separate read-only source
  inventory. It verifies the existing pinned migration/configuration lineage,
  hashes this implementation's actual files and identifies open execution
  conditions. No target, connection, credentials or execution arguments exist.
- `scripts/lib/storage-recovery-protocol.mjs`: executable synthetic lifecycle
  model for fenced sequencing, one-shot candidate placement, independent readback,
  six-control verification, stale writes and irreversible HOLD transitions. It
  supplies no transport or authentic execution authority.
- Three unapplied, abort-before-DDL SQL drafts for private canonical evidence,
  one-shot placement, accounting/quarantine integration, separate manifest
  recovery receipts and admitted brand inspection/readiness successors; see
  [SQL integration](H444_ER1_SQL_INTEGRATION.md). They are deliberately outside
  `supabase/migrations`. There is no active migration or fallback in effective
  application/security functions.
- [Cold-start lifecycle and obligation ledger](H444_ER1_COLD_START.md), including
  the precise proposed successor acceptance rule and unresolved placement limits.

These are usable preparation/verification components and a database design,
not a functioning authentic recovery executor. No ordinary caller gains a new
authority. An internally consistent JSON document is not authentic evidence.

## Support evidence and transport boundary

Supabase ticket **SU-518524**, Hardik Maheshwari's response dated
**November 26, 2026, 04:14:42 UTC** (Gmail message `1a216101905a1324`), was read
through the existing read-only connector during this work. It offered the
[documented Storage migration procedure](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore#migrating-storage-objects).
No exact-identity recovery method was identified; impossibility was not stated.
Further provider confirmation is not a prerequisite to developing this
alternative. The old support-request draft is preserved, not a new dependency.

The documented transfer uses ordinary Storage download/upload with upsert.
ER-1 would reuse the accepted local bodies rather than reacquire them from the
source, and would bind actual resulting generations instead of pretending they
are the originals. This does not establish compatibility with Forge's guards.
No provider-internal FileBackend call or unsupported metadata rewrite is part
of the alternative design.

## Lawful ordering versus restored-service acceptance

The proposed partial order is exact fenced H444 metadata → unchanged per-prefix
observations and ordered shared tail → ordinary forward binding migration →
controlled candidate placement → final HTTP/integrity/authority proof. A binding
is never assumed to exist before its migration. H is never bootstrapped by
replaying its historical root or applying B1. Each actual pending version must
match the reviewed inventory; counts do not authorize missing/backdated members.

This removes the circular *ordering* dependency. It does not prove that an
authentic target can execute the sequence. In particular, the existing H444
predecessor HTTP gate cannot pass before bodies are materialized. ER-1 explicitly
carries that requirement to final recovery as **undischarged**, together with
all other delivery obligations. This relocation needs formal successor-contract
adoption. The unchanged exact-route validators continue to reject such a target.
No stage may call metadata-only state restored, remove an obligation, or turn a
fixture into an authentic receipt.

## Six-control implementation boundary

| Control | Offline enforcement / preserved implementation | Execution proof still required |
| --- | --- | --- |
| Canonical identity and bytes | Closed bijective generation relation; unchanged paths, canonical IDs, principals, hashes and sizes; provider object-ID substitution rejected. | Complete authentic state inventory, required FK compatibility and independent HTTP readback of all required bodies. |
| Financial accounting | Source financial/provenance commitments and dispositions cannot change; a map grants no exclusion/credit/approval. Effective accounting and admission SQL is unchanged. | Recovery-aware source-disposition resolution, ordinary retirement/revocation/replacement behavior and unchanged genuine Test accounting. |
| Tenant isolation/quarantine | Private forced-RLS draft with no application/service grants; generation proofs cannot grant tenancy or bypass quarantine. Original guards remain installed. | Real ACL/RLS negatives and narrowly controlled candidate placement while fenced; deleted/retired/revoked/quarantined states conserved. |
| Stale writers | Any claim to translate stale client tokens is rejected; original live-token CAS/receipt implementation is unchanged. | Fencing/drain, actual current-token write, replay, concurrency and rollback behavior. |
| Brand inspection | No ready assertion, immutable receipt rewrite or automatic object-ID/FK translation accepted. Original native admission and attestation controls remain installed. | Admitted current-generation inspection/recovery evidence and later-generation invalidation, without rewriting old attestations. |
| Immutable provenance/recoverability | Original/raw fingerprints retained; exact declared per-field difference set; source/target/lane scoping; open obligation ledger. | Authentic reconciliation, lawful SQL execution through the final tail, full four-lane convergence and independent completion/cleanup review. |

No offline result establishes the execution-proof column. Timestamps/ETags are
individual reviewed differences, not globally ignored fields. Financially
inactive means no new activation or external execution; it never means deleting
genuine Test predecessor balances, flags or financial evidence.

## Independently executable checks

Run from the canonical checkout without credentials or targets:

```powershell
node --test scripts/test-storage-recovery-equivalence.mjs scripts/test-storage-recovery-equivalence-wiring.mjs scripts/test-storage-recovery-protocol.mjs
node scripts/prepare-storage-recovery-equivalence.mjs
node scripts/verify-frozen-git-evidence.mjs --scope all --require-exact-worktree-bytes
node --test scripts/test-storage-authentic-certification.mjs scripts/test-storage-logical-restoration-certification.mjs scripts/test-storage-logical-execution-wiring.mjs scripts/test-storage-h444-restoration-preparation.mjs scripts/test-current-tail-certification-preparation.mjs
```

Negative proofs include malformed/altered commitments, missing/merged mappings,
tenant/content/financial drift, stale-token and ready-flag claims, undeclared
metadata changes, premature bindings, skipped/reordered migrations and claimed
execution authority. SQL structural checks are not a parser, native execution,
RLS behavior or certification. No parser/SQL behavior result may be invented.

## One consolidated execution decision boundary

The next owner decision is **whether to authorize a governed isolated ER-1 proof
stage**. Its scope must explicitly cover any requested target creation, local
SQL/native tests, accepted-input reuse/handling and confidential dependency
inventory. None is covered by the current approval. Bind the actual reviewed
programs and proposed target images/names, distinct operator/reviewer, fencing
before DDL, no production credentials/Vault key, one attempt/zero retries,
specific cost/retention/cleanup limits and treatment of the historical expired
retention record. The accepted acquisition must not be repeated.

The same consolidated review must show the complete later recovery requirements:
formal successor adoption, complete reviewed placement/control integration,
authentic import authority, actual source/target/import receipts, exact
continuation/package approval and four-lane convergence/cleanup. Existing
governance forbids preapproving hashes of future receipts; grouping requirements
in one decision does not create those observations or silently remove their
stage-specific approval gates. This source-only preparation is not an executable
import-approval package and requests no immediate restoration authorization.

If the owner authorizes only a native/dependency proof stage, authentic
restoration still stays held. If an implementation or provider behavior cannot
conserve the six controls, it must fail closed rather than reinterpret approval.
The final disposition must distinguish those remaining implementation/capability
proofs from missing owner authorization. No Netlify release or hosted migration
is part of this decision.
