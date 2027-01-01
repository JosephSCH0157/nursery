# Hammer editorial save integrity · candidate 475

Local verification record, 2027-01-01. No hosted application or data repair is authorized by this record. The production release remains on hold. Use [DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md) for governed operations.

## Scope

The history commit could advance the registered editorial artifact without advancing the fingerprint on the recording revision. A subsequent session correctly refused to hydrate that inconsistent pair. This affects saves through the shared component transaction, so an episode-specific exception would leave the cause in place.

[Forward SQL](../../supabase/migrations/20270101041326_hammer_editorial_pointer_integrity.sql) replaces only `tongs.commit_hammer_history_epoch_head_with_components`. It checks the prior revision and file authority, binds the staged artifact to the requested head and result, and advances the revision fingerprint and authority counter in the same transaction. A conflicting write rolls back the component and history changes. The returned transition receipt and timestamp stay valid. An inconsistent starting pair remains blocked. The migration has no data repair step.

## Isolated verification

[Linux runner](../../scripts/test-hammer-475-linux.mjs) and [synthetic fixture](../../scripts/lib/hammer-475-fixture.mjs) completed at 2027-01-01T04:24:05.741Z using source `90c4ebf3b1cc78ffaf21dfd94f91a368e5d2bf2d` and predecessor `e72e4c63f024bd405098b573ff0099b7833f2476`. Both permissive and restrictive B1 reconstructions through 474 reproduced the original discrepancy. The forward test passed in both modes, including authorization, replay, conflict handling, protected-state comparison and post-verification. Each run confirmed removal of four disposable containers.

| Evidence | Matching results in both modes |
| --- | --- |
| Migration SHA-256 | `add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae` |
| Prior catalog | `0b859a63615b5c35fead6d5cfed41fe1dad03a975cdb3e347b90c61a364fe7a0` |
| Successor catalog | `f09b03f8e4b97056e4fce59ae871eaeb7b235b42f45443f5bcbe4387f9ccc488` |
| Catalog delta, one changed entry among 17,453 | `eb263b8160f7c340dfe46a8395ad3e651bd1cb8bef6da8700473c0c3ce258218` |
| Installed statements | `b49ed9675a0cbb9a5b3ab4c907ab5680f91999e088662e36a9b9e1907498643a` |

These results qualify the isolated reconstruction only. They cannot establish exact hosted historical conditions, object contents or the current hosted predecessor. Before any hosted application, separately verify the target, 474 predecessor, relevant catalog and grants, recovery evidence and protected data. Bind a reviewed one-use procedure to the exact authorized bytes and window. Stop on unexplained drift. Verify installed statements, catalog delta, data preservation and disposable save/reopen behavior afterward.

## Existing episodes

Keep original recordings, history and authority artifacts intact. For Florida Oranges, obtain separate authority to validate the exact revision and object bytes against the transition history and rehearse recovery on a disposable fixture. A proposed repair must demonstrate coherent replay and undo/redo, conditional preconditions and an audit trail. Return for explicit approval before any hosted change. Never accept an artifact by replacing a digest merely to clear a mismatch.
