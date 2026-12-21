# Florida Oranges editorial reconciliation

2026-12-21 UTC. This updates the Florida assessment in
[the recovery review](HAMMER_SAVING_RECOVERY_REVIEW.md). No deployment or release approval.

## What failed

For revision `f642b5d9-cec2-4656-804e-49bb33bc0cb5`, strict reads verified
the bytes and parent hashes of heads 9 through 11. Head 9 replayed seven
entries to `449c28d8`. Head 10 placed the visual at 67.67–71.67 seconds at
4.4% left and 51.8% top, yielding `3a83812c`. Head 11 moved that entry to
redo while updating only audio. Its result `bddcaa28` disagreed with the
active ledger. Reopening the same pointer could never repair that mismatch.

The later prepared audio at registry revision 221 contained no cuts. The
earlier audio edits remain in history at 28.745–30.387, 44.309–45.826,
63.582–66.834, 79.643–85.578 and 491.567–494.746 seconds. The registered
visuals matched head 10. Replaying the original patches verified the original
base `5d6bc1c6` and each active result. Older visual records lacked the empty
packaging block and four null asset fields introduced by normalization.

## Approved successor

The owner approved keeping the current visuals and prepared audio, retaining
the eight original entries and appending one reconciliation transaction.
The Tongs atomic writer committed head 12 at 16:00:12 UTC under the existing
epoch. Its parent was head 11, SHA-256
`7008a7390649b17bdbc9662435078b0f2a8e5b5d6794440d484c025ce977bb10`.
Head 12 SHA-256 was
`7217c7bbb58632344587b4925c3250670f849b31a7a81428e61c1d9455301f4e`.
Readback matched all five component authorities. Transcript and editorial
graph were unchanged. The editor installed nine undo entries. Creating an
empty revision would have switched the active pointer before carrying across
the existing editorial components.

## Unexpected automatic save on reopen

Only head 12 and read-only checks were authorized. During the first reopen
Source Desk automatically reapplied the workspace default and saved head 13
at 16:01:56 UTC, SHA-256
`1c2ba8af246e931c4687a19175fde406b1d2077f89c7547ffb4a2e321b78c415`.
The intro retained its clip ID and path. The source changed from episode
to profile, the legacy asset reference changed to the registered ID, and
the span changed from 6 to 7.168 seconds. The old timeline asset entry
remains. The profile and episode media registrations matched by content
hash and duration. One of 29 clips changed. No rollback was attempted.

The local correction prevents profile bootstrap on saved history. The
registered intro lookup had also enriched two null fields on both the asset
and its projected placement. Those lookup results are validated without
changing the persisted edit during hydration. A fresh open installed ten
undo entries and zero redo entries. Readback after the check still showed
head 13. Use the repaired client for this revision. Do not reset or
substitute an older pointer. Further creator edits were outside the
read-only verification approval.
