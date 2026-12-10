# Conditional canonical script publication

Status: implementation candidate; no hosted application authorized by this document.

`script/script.md` remains the logical identity. `tongs.workpiece_files` alone
selects the current revision, SHA-256, size, bucket and physical key. New objects
are create-only at `workpieces/{episode}/script/publications/{operation}/script.md`.
Existing registry-selected legacy objects remain readable.

The forward migration `20261210003101_tongs_atomic_script_publication_forward.sql` adds an
operation/receipt ledger and service-only coordination functions. It changes no
financial records. RLS denies direct ledger access, including service-role table
writes; security-definer functions retain admission and editor checks. The
parent episode lock serializes absent-row creation, updates and archive/deletion.
The registry trigger prevents generic publication and identity rewriting.

Tongs authenticates the actor, prepares an immutable fingerprint, uploads without
overwrite, verifies the complete staged bytes, then invokes transactional CAS.
The expected revision AND hash must match. Registry advancement, terminal receipt
and publication event commit together. A stale basis becomes terminal conflict.
A mismatched reuse of an operation ID is rejected. Storage errors never authorize
an overwrite or a new operation.

HTTP `/tongs/workpieces/{episode}/script-publication`:
- POST: `workspace_id`, UUID `operation_id`, `expected_revision`, `expected_hash`,
  `text`. Same-operation retry recovers interrupted staging or a lost response.
- GET: query `workspace_id`, `operation_id`; authorized durable status/receipt.
- DELETE: same exact scope. Atomically abandon first; only abandoned/conflicted
  uncommitted object keys may be removed. Current/committed objects are rejected.
  An in-flight Storage request can finish after abandonment: it cannot finalize;
  repeat exact-operation cleanup after quiescence if necessary. No prefix deletion.

Manifest publication is deliberately outside CAS. Its script entry carries
`registry_revision` and `storage_key`. Stale projections fail closed; replaying
POST with the same operation reconciles against CURRENT registry state, not an
old receipt. A projection failure can occur after successful canonical commit;
recover the operation rather than assigning a new ID. Generic manifest writers
also derive their script projection from the registry. No cross-system atomicity
is claimed for manifest Storage and registry writes.

Hearth explicit Save persists the frozen reviewed draft and editing basis, then
publishes and validates operation/scope/revision/hash/size acknowledgment. Further
edits invalidate approval eligibility. Autosave only persists drafts. Unchanged
publication retains revision and physical object. Optional review no longer writes
changed scripts; use explicit Save. Approval rechecks acknowledged authority.
A legacy edited draft without a recorded basis fails safely and requires reviewing
canonical content before reapplying edits; the explicit “Reload canonical script” control requires confirmation before replacing the buffer. It is not silently rebased. Browser
recovery hints are not authority; every recovered operation is checked by Tongs.

Committed superseded objects are retained indefinitely by this implementation,
which exceeds the proposed minimum 90-day recovery window. No age-based deletion
job is added. Existing explicit archived-episode full deletion remains an
exception: close pending operations, remove exact episode keys including prior
revisions, preserve immutable terminal receipts. Workspace/member evidence stays.
Receipt retention and Storage retention are distinct. Late upload completion may
require repeat exact-object cleanup; canonical publication remains blocked.

Certification commands:
- `SUPABASE_DB_CONTAINER=supabase_db_forge-gate-e1-pre node scripts/certify-script-publication-isolated.mjs`
- `pnpm --filter @forge/tongs test`
- `pnpm --filter @nursery/hearth test`
- `pnpm --filter nursery test:script-publication` (existing local Vite on 5173)
- `pnpm typecheck`, `pnpm architecture`, `pnpm verify:db:historical-integrity`

The database runner copies schema only into a unique disposable database and drops
it in `finally`. It copies no customer records and tests real competing PostgreSQL
backend processes. This is not empty-B1 or authentic historical financial-state
certification. The pre-existing November 4 Luna fresh-install dependency is outside
this change. Hosted migration and deployment need separate approval and a verified
upgrade preflight. Old clients' generic script writes intentionally fail closed;
coordinate backend/schema/frontend release. Never roll back by restoring unsafe
mutable script writes.

## Episode-split recovery compatibility

Forward migration `20261210003434_tongs_episode_split_atomic_publication_forward.sql`
coordinates `apply_episode_split_recovery` with this ledger without changing the
registered publication migration or its guard. New recoveries require an admitted
workspace owner (including service-transport callers), an active source episode,
`expected_source_script_revision`, `expected_source_script_hash`, and distinct
source/destination publication-operation UUIDs in the hashed manifest. Existing
completed recovery receipts replay before these new fields are required.

Recovery locks admission and membership, then the source episode, registry basis,
and existing authority sequences. It rejects a changed script basis before any
canonical writes. It validates staged scripts against the immutable approval
bytes, hashes, sizes and exact operation-scoped publication paths. The existing
security-definer recovery function creates private prepared ledger entries and
performs the registry updates through the unchanged publication guard. It does
not invoke the service-transport-only publication RPC on an authenticated owner's
behalf or spoof the owner's JWT. Both terminal publication receipts/events and
the original recovery receipt commit in the same transaction. Errors roll back
all database changes; ordinary publication contends on the same episode lock.

The incident operator retains its default dry run and completed-receipt short
circuit. A new operation requires explicitly reviewed
`--expected-script-revision=<integer> --expected-script-hash=<sha256>`; it never
silently rebases. Script staging uses deterministic operation IDs, create-only
uploads, and full readback verification. Only a confirmed 404 permits creation.
Existing staged objects must match; no overwrite or automatic deletion is added.
After interruption, retry the same manifest/operation/basis. If the basis changed,
stop for review. Uncommitted staged objects can remain after failure: retain them
until exact-scope cleanup is separately authorized and current registry/receipt
references have been checked. Never delete committed recovery objects on retry.

Local certification:
`SUPABASE_DB_CONTAINER=supabase_db_forge-gate-e1-pre node scripts/certify-episode-split-publication-isolated.mjs`
uses a schema-only copy from guarded `baseline-v1` head `20261104071802`, seeds
synthetic legacy rows before installing the publication guard, and applies the two
forward publication/recovery migrations in order. It does not replay or fabricate
migration history. This proves narrow schema/behavior compatibility, not full-tail
upgrade or authentic historical financial-state equivalence. No Storage data is
copied. Cross-system Storage integrity and the unresolved production writer-cutover
boundary remain separate release gates.
