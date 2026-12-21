# Hammer saving and recovery review

Read-only observations on 2026-12-21. This proposal grants no hosted authority.
Follow the repository database runbook and keep production release on hold.

## Preserve the current revisions

Read the active sealed recording, revision, registry tuples and exact artifact
bytes through Tongs. Bind every comparison to workspace, episode, recording,
revision, revision timestamp and history pointer. Stop on drift. Retain every
existing pointer, original, history object, patch, transcript and placement.
Do not use Reset to Original, delete objects, or rewrite an immutable head.

| Project | Evidence | Review before any publication |
| --- | --- | --- |
| Florida Oranges | Authority revision 2. Head 11 and all five registry hashes match. Seven active entries end at `449c28d8`, with one redo. The envelope reports `bddcaa28`. | Compare heads 9, 10 and 11. Head 10 added a visual change. Head 11 moved that change to redo but changed only audio. Its stored audio edit differs from the active audio patch. Preserve both versions and review the intended visual undo and audio changes separately. |
| Anvil 20s test | No revision graph pointer or fingerprint, revision counter zero. One legacy entry touches the visual timeline and graph. Its graph has no operations. | Compare the stored timeline with the entry in its original schema before migration. Check the graph against transcript identity and operations. Do not infer authority from an empty operation list. |
| In the Forge 8/26/26 | No revision graph or canonical timeline. Six legacy entries include one graph change and five Studio Rack changes. The audio artifact lacks rack settings. | Preserve the graph operation and last rack patch. Check the transcript, placement anchors, rack settings and original media binding. A placement projection alone cannot certify the missing timeline. |

For each legacy revision, reconstruct a candidate only from verified sources in
an isolated dry run. Verify inverse replay to the declared base and forward
replay to the exact head. Review each difference with the creator. After
storage admission and separate approval, publish verified missing components
through the revision writer and the editorial authority compare-and-swap
contract. Read back the bytes, graph fingerprint and revision counter. Keep
verified legacy history. If it cannot replay, the existing Start History Epoch
workflow requires a complete approved five-component baseline and archives
the exact predecessor before changing its pointer. Prior undo history becomes
non-traversable. This requires a separate explicit decision.

Florida already has an epoch. The legacy transition is inapplicable. Keep
the current revision frozen until a reviewed successor can preserve the full
chain. Validate the chosen state against all five components and replay before
publication. Never substitute an earlier head by changing the pointer directly.
After any authorized correction, independently reopen and check the graph,
transcript, timeline, placements, rack, undo and redo before clearing recovery.

## Storage admission review

The owner resolves. The usage function reports 3,543,796,367 bytes across
1,922 retained objects, zero unknown sizes, and 475 globally unattributed
objects. All 475 are in forge-workpieces and meet the historical time and size
screen. 27 have a workpiece file registration. Review those bindings individually.
The current entitlement is zero bytes. These are independent gates.

The following read-only inventory check is for the authorized historical
connection only. The sorted ID digest was
`2309f61fdda4b65921121f5e9c23312908fd5f12dedaec9bfdac9ca075b3e7c9`.
This detects inventory drift and cannot replace an operator's observation.

```sql
with unresolved as (
  select o.id, o.created_at, o.updated_at, o.metadata->>'size' as size,
    exists(select 1 from tongs.workpiece_files f where f.storage_bucket=o.bucket_id and f.storage_key=o.name) as registered
  from storage.objects o
  where o.bucket_id in ('forge-workpieces','bellows-capture')
    and not tongs._storage_quarantine_matches(o)
    and not tongs._storage_historical_matches(o)
    and not tongs._storage_capacity_temporary(o.bucket_id,o.name)
    and not exists (select 1 from tongs.workspaces w
      where w.id=tongs._storage_capacity_workspace(o.bucket_id,o.name) and w.created_by is not null)
)
select count(*) unresolved, count(*) filter(where registered) registered,
  count(*) filter(where created_at < '2026-11-11T00:00:00Z'::timestamptz and updated_at < '2026-11-11T00:00:00Z'::timestamptz
    and size ~ '^[0-9]{1,18}$') eligible,
  encode(sha256(convert_to(string_agg(id::text,',' order by id),'UTF8')),'hex') inventory_indicator
from unresolved;
```

1. Establish ownership from authoritative records wherever possible. For the
   remaining eligible unresolved objects, a separately authorized authenticated
   platform operator must call `tongs.observe_storage_quarantine` with the exact
   reviewed UUID array. Review the resulting manifest in private. Only after
   approval call `tongs.approve_storage_quarantine` with that observation ID,
   returned manifest SHA-256 and reason. Stop on changed identities. This
   preserves bytes and restricts changes to quarantined objects.
2. Verify the owner's current eligible subscription or storage service period
   and receipt in the existing financial environment. Reconcile only against
   authentic billing evidence. Require capacity for retained usage plus the
   proposed additions including staged components and immutable heads. No
   synthetic entitlement, mode change, credit grant or payment is authorized.
3. Reread usage and entitlement. Require zero unattributed and unknown-size
   counts. Rehearse admission with disposable authorized data before permitting
   creator saves. The existing controls cover both new objects and replacements.
   Transcript, audio, placement, timeline, editor-session, authority, snapshot,
   archive and history JSON writes all require admission when stored as objects.
   Reads and in-memory previews do not prove durable saving. A database-only
   pointer read does not exercise Storage admission.
