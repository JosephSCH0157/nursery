# H444-ER-1 fenced cold-start contract

Status: **implementation proposal; not an adopted recovery procedure or execution
authorization**. Prepared against `5cddf21b256262463f249d0246a96c3bcc8b9ab2`.

The owner approved H444-ER-1 Revision 2 for bounded implementation and offline
proof preparation. That approval does not authorize authentic handling,
decryption, restoration, target creation, SQL application, hosted migrations,
spending, deployment or a certification PASS.

## What this sequence proves, and what it changes

The cold-start dependency can be ordered without assuming that a future binding
migration exists in H444: import exact metadata into a fenced target, preserve and
check it while applying the reviewed tail in order, install the ordinary forward
binding contract, and only then permit controlled Storage placement. Before that
placement, the target is **metadata-only**, not an already restored H444 service.

This is a proposed successor acceptance contract, not evidence that the existing
exact contract has been met. The existing logical route requires an already
restored H444 predecessor and original Storage body/metadata evidence before
Upgrade; see [the unchanged exact contract](../STORAGE_FULL_TAIL_CERTIFICATION.md#isolated-logical-execution-through-447-v2).
It applies 445/446/447 in order with unchanged Storage fingerprints after every
stage. Its validators and historical results remain unchanged.

ER-1 explicitly relocates **service delivery** acceptance to the recovered final
schema, while retaining each intermediate metadata, history, financial, catalog,
security and migration-behavior obligation. A metadata-only stage must not emit a
Storage-delivery PASS or be presented as an exact H444 restoration. All body and
service obligations remain visibly **outstanding** until actual final
verification. Formal adoption of this changed
lifecycle/acceptance rule is a prerequisite to execution, not a consequence of
the bounded implementation approval.

## Partial order

```text
accepted encrypted commitments (unchanged)
    -> approved handling + target-specific isolation/neutralization
    -> exact H444 SQL metadata/history import, external authority fenced
    -> exact metadata/history/financial/catalog prefix observation
    -> reviewed shared tail, one stage at a time, prefix obligations retained
    -> ordinary forward binding migration becomes present
    -> reviewed scoped placement authority, still fenced and unverified
    -> supported API placement and candidate-generation observation
    -> independent HTTP integrity + disposition + six-control verification
    -> verified append-only bindings and final four-lane convergence evidence
    -> separate independent completion/adoption/release decisions
```

There is no pre-tail mapping table, compatibility overlay or rewritten historical
SQL. H414 is not replayed to create a database. B1 is never applied to H. The
installed private lineage marker and authentic six-column history remain real;
no repair, synthetic predecessor rows, invented hosted reference or renumbering
is allowed. A later-adopted migration whose timestamp sorts inside the source
prefix must receive explicit membership/ordering review against the authentic
history. A count or timestamp alone cannot approve that continuation.

## Transition and evidence ledger

Every transition is bound to one recovery operation, actual target, privilege
lane, source snapshot, exact candidate/program bytes and reviewed obligations.
Evidence values must be observations; this document supplies no hashes for future
receipts, execution window, target identity or credentials.

| State / transition | Required evidence and invariant | Authority and unresolved obligations |
| --- | --- | --- |
| `SEALED` | Accepted envelope, acquisition review and closeout commitments unchanged; no new acquisition. | No authentic inspection or target use. Historical retention/reuse handling decision remains required before access. |
| `ISOLATED` | Separately approved actual target; isolation and neutralization observed before any DDL. No production secrets or Vault root key; explicit target credentials only. | No application, Data API, Storage write/read service, worker, scheduler, callback or financial execution authority. Fence is independently checked, not a UI flag. |
| `METADATA_ONLY_H444` | Approved transactional import of exact authenticated SQL artifacts; preserved original history, financial rows and raw Storage metadata; complete constraints, role/ACL and sequence evidence. | Not restored Storage. Source body commitments remain independently preserved. No provider upload, version translation or body-delivery PASS. |
| `PREFIX_VERIFIED(n)` | Exact expected history membership and original-history hash; unchanged raw source Storage and financial fingerprints; catalog/ACL/RLS and cumulative prefix migration tests. Record each required behavioral check and its scope. | External fence remains. HTTP/application delivery checks are explicitly outstanding, never silently marked successful or removed. A failed prefix check stops advancement. Test fixtures do not become authentic target evidence. |
| `TAIL_INSTALLED` | Each reviewed pending migration applied exactly once in its governed order with durable attempt/receipt and bounded startup/shutdown. The new forward binding migration is now legitimately present. | No public service activation. The existence of a table or generic service-role credential grants no recovery authority. |
| `PLACEMENT_AUTHORIZED` | Independently reviewed target-specific intent for exact source object/path/generation, disposition, expected current target state and bounded operation. Complete RLS/ACL and writer fencing proven. | Candidate placement only; no accounting exclusion, manifest publication, tenant access or inspection readiness is granted by the intent. Unresolved object-ID/FK behavior blocks this transition. |
| `CANDIDATE_PLACED` | Supported Storage API request/response, actual provider object/version identity and raw metadata observed; no fabricated token or unsupported metadata SQL. | Still fenced, unverified and non-serving. Failed, ambiguous, duplicate or interrupted placement stops; no automatic retry. Unknown generated version is not preapproved. |
| `RECOVERY_VERIFIED` | All required objects/states reconciled; independent HTTP size/hash readback; tenant/isolation, quarantine, accounting, CAS/replay/rollback and brand-inspection proofs. Append-only canonical bindings reference actual evidence. | An approved mapping establishes placement/provenance only. Source dispositions and historical evidence remain unchanged; no automatic financial approval or readiness. |
| `CONVERGED` | Actual H/B1 permissive/restrictive lanes reach the same reviewed final tail, catalogs/ACL/RLS/configuration and complete application/financial/Storage obligations; only existing governed environment normalization. | Independent completion and cleanup review still required. No deployment, financial activation, production physical-recovery certification or owner acceptance is implied. |

An obligation ledger must retain the original requirement identity, source
contract, required phase, actual evidence reference, outcome and reviewer. Allowed
outcomes are `OUTSTANDING`, `PASS`, `FAIL` and `BLOCKED`; `NOT_APPLICABLE` is not a
substitute for a relocated original delivery requirement. `METADATA_ONLY`,
`PREFIX_VERIFIED` and `TAIL_INSTALLED` cannot discharge delivery obligations.
Missing, contradictory or unapproved evidence is a hold. The final certificate
cannot be produced while any required obligation remains outstanding, failed or
blocked.

## Placement constraints that the sequence does not solve by itself

H444 already contains the quarantine BEFORE and final AFTER guards. They reject
mutation or reappearance of pinned generations; see
[`20261111201029_storage_historical_quarantine.sql`](../../../supabase/migrations/20261111201029_storage_historical_quarantine.sql).
Consequently, simply importing metadata and calling public upload/upsert will
not constitute a working recovery method. The new forward integration must be
reviewed and proven before placement is enabled.

Any proposed integration must distinguish an independently authorized recovery
intent from ordinary writes. A private operation/target/object-bound intent may
permit a candidate placement only while all external writers remain fenced.
Actual version identity, bytes and disposition must then be independently
verified before a binding becomes authoritative. Service-role possession,
caller-controlled metadata, a matching hash or an arbitrary “restored” flag
cannot create an intent or authority. Source quarantined, retired, revoked,
deleted and unresolved states must retain their restrictions. Ordinary later
writes must receive normal retirement/admission and cannot reuse recovery
authority.

The actual supported public API must preserve provider object IDs needed by
existing foreign keys, or a separate referential-integrity design must be
reviewed. Generation translation alone does not permit object-ID rewriting.
Brand inspection leases, immutable attestations and current-generation joins
must remain exact. If these conditions cannot be satisfied, `PLACEMENT_AUTHORIZED`
is blocked; this sequence does not assert otherwise.

Historical accounting integration must conserve source approval and retirement
semantics without rewriting old rows or creating exemptions from the mapping.
Manifest writes continue to use actual live tokens and strict CAS: an old client
token is never translated into current write permission. Target timestamps
cannot fabricate source age or historical eligibility. Genuine Test predecessor
balances and operational evidence remain unchanged; “financially inactive” means
no new activation or external execution, not resetting authentic state.

## Six controls retained throughout

1. **Canonical identity and integrity:** exact source commitments and Tongs
   relationships survive; target generation mapping is one-to-one within each
   recovery target/lane; all required bytes are independently read and hashed.
2. **Financial accounting:** prefix fingerprints are unchanged before placement;
   controlled placement carries no new financial authority; final accounting
   conservation and ordinary replacement behavior must pass.
3. **Tenant isolation and quarantine:** no service activation during metadata
   advancement; private binding RLS/ACL, owner/member positive checks and unrelated
   or anonymous negative checks must pass before serving.
4. **Stale-writer protection:** drain/fence remains throughout; old tokens/sessions
   remain invalid; live CAS, replay and rollback are proved after placement.
5. **Brand-video inspection authority:** original evidence is immutable; a current
   generation requires controlled binding and any required admitted native
   inspection; an ordinary subsequent change still invalidates prior authority.
6. **Historical provenance and recoverability:** every source state is retained
   and accounted for; raw source/target fingerprints and closed field differences
   remain visible; no synthetic result substitutes for authentic convergence.

## Support history and remaining execution conditions

Supabase ticket **SU-518524**, Hardik Maheshwari's response dated
**November 26, 2026, 04:14:42 UTC** (Gmail message `1a216101905a1324`), was read
through the existing read-only connector during this work; see the
[support-evidence record](H444_ER1_IMPLEMENTATION.md#support-evidence-and-transport-boundary).
It offered the documented Storage migration procedure and identified no supported
exact-identity recovery mechanism. It did not state that exact recovery was
impossible. Further provider confirmation is **not a prerequisite to developing
ER-1** using documented public APIs. An undocumented internal exact-recovery
mechanism would still require its own supported-procedure evidence.

Execution requires formal review/adoption of this successor lifecycle contract;
implemented and independently reviewed migration/RLS, placement and certificate
tooling; authentic handling/reuse approval; a real isolated target and program
package; bounded operator/reviewer, cost, retention and cleanup conditions; and
separate approval bound to actual observations and receipt hashes. The cold-start
partial order removes the pre-tail mapping dependency. It does **not** prove
provider placement compatibility, authentic source disposition inventory,
intermediate SQL execution, target behavior or certification completion. Those
are unexecuted proof obligations, not permission to weaken a gate.
