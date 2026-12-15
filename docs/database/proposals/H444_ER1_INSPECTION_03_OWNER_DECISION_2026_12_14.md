# H444-ER-1 inspection 03: offline proof and owner decision

Status: **OWNER DECISION REQUIRED.** The corrected program has not processed
accepted input. Authentic historical restoration/full-tail certification and
release remain **NO-GO**. This document issues no approval.

Prepared December 14, 2026 (America/New_York); execution evidence uses UTC.
Runtime source commit: `43ee4eb5477a38b88fcecef71552b6805b1f82ad`.
The coordinator will report the later documentation commit separately.

## Exact package

The single [machine-readable decision package](h444-er1-inspection-03-decision-package.json)
has SHA256:

`f96ee3e6c7d874394b7a54422f2fdb0d20e80fae8747da789bbc209f9e9233d4`

It binds the complete [source inventory](h444-er1-inspection-03-source-bindings.json),
SHA256 `b5d7daeb15652c2d4441313722790a756d33d61d2bc45ce2b243e417532fa4f9`:

| Program boundary | Exact binding |
| --- | --- |
| Real inspector: 44 programs, no synthetic roots | `49fe2cb60890c28495f0db7698fd2766bb9ba29b8a92b191b6698de4494d4b8d` |
| Parent: 9 programs including the launcher | `e2745c7a6419df5a0314be7c04017955cf638d830d0e2918554ed8644a8dd3e2` |
| Canonical parent launcher | `scripts/run-h444-er1-inspection-dispatch.mjs`, SHA256 `bb2916148315e933ce6977bcd79233bd36bf108ecc30ceb91da5ed0f4e89eff8` |

Node 20.20.0, Windows PowerShell 5.1 and TypeScript 5.9.3 remain pinned by
actual byte digests. Runtime records must reproduce the approved source bytes;
a changed program requires a new binding. The launcher was verified by source
review and 18 pure/mocked contracts; an accepted dispatch through it is unperformed.
Its 47-entry `operatorPrograms` union includes worker programs and parent
dependencies; SELF is separately pinned and excluded from that allowlist.

## Completed verification and its limits

| Verification | Actual result |
| --- | --- |
| Offline suite | 543/543 passed across 45 files; zero failures, skips or cancellations; 112.4170937s. TAP SHA256 `0809403f0061b6057015d75950518e237453125b84e0329df87ac9a5cfc94018`. |
| Local workspace gates | Typecheck, production build, lint and architecture all exited 0. Lint: 0 errors, 19 warnings (Anvil 15; Nursery 4). Build emitted a chunk warning; Hearth's bundle budget passed. Receipt `2b84d8e8fdfb91774e06b60952179b86d2d86f5b59cb3db4b7dc56b99480b1b9`. |
| Native regression | All 9 intended process-control cases observed; manifest `66289e189ac58074f1d772a0edfb130f27c7844061a35a3e2466a8f7ab3e466d`; independent review `c9ddd7eb137f8f01a4d18b11166655bdf0127ab4df0b441b945715b13f5da6f7`. |
| Native inspector/parent-slot proof | All 13 intended synthetic cases observed; manifest `b78e7929c7550741c9c0b0a33a4fe85c6ca8a002d092592a0280f47f3e4e8343`; independent review `5bc5fbe2b877f69f36ebd434806ce38362adef6a473dd2b6f1ee896f91ac63fb`. |
| Actual PowerShell policy | 34 fixed cases: 6 legitimate results accepted, 28 invalid cases rejected. The test executes the exact current public validators and RESULT branch under StrictMode, including optional-stage synthetic success and mandatory real-inspector stages. |
| Frozen evidence | 451 frozen files, 53 successor files, zero working-tree byte differences; historical 414 and canonical Git 421 checks passed. Receipt `62c65a00ccece7c28561651ee9650f0ebe4ff4bbd170b1d2c2b00234049a1374`. These are static checks, not authentic database certification. |

Both native aggregates and their post-publication ACL observations were completed
within every original case window. The 9-case ACL observation was
`2026-12-15T02:03:23.806Z`, before the earliest `02:08:03.836Z` expiry.
The 13-case observation was `02:11:05.330Z`, before `02:12:08.702Z`.
Their exact record paths/digests are in the package.

The large case used real synthetic envelope/DPAPI, all 50 actual synthetic-graph
programs, the real inspector, encoding, encrypted publication and in-Job readback.
Its synthetic source role manifest was 49,907,043 bytes, exceeding the already
recorded accepted manifest size of 49,882,640 bytes. That baseline comes from the
public held-handoff/acquisition-review commitment; no acquisition was reopened.
The resulting inventory was
50,552,355 decoded bytes, 413,986 deflated bytes and **552,278 bytes in one complete
encoded payload**. Readback and coverage verifiers passed. Native proof:
`f3d79b63af2f3fcb6c46ccec6d6c93b68f5e122543b3102fcdf9b392f1deb7de`.
The separate algorithm-only result was551,554 encoded bytes because it lacked
the inspector's additional metadata; it is not the native size.

All 8 groups/44 concrete, supplied **synthetic** source/review-plan values survived
with exact decoded locators and recomputed canonical hashes. Each of 44 deletions
and 44 mutations was rejected. Appendix digest:
`da43fc97b77e55be428827676248c22eb76f324f6c269de5401666d1381bc537`.
The primary package lists every canonical group and field name.

This does not supply 44 authentic facts. On that synthetic source, the normal
source mapper still reports 22 retained-source slots requiring review and 22
UNOBSERVED slots. Authentic field counts, reviewed plans, source completeness and
compression/Job fit remain unavailable. General projected rows still require
their original source values; row commitments alone cannot finalize an executor.

The 12 expected rejection/interruption cases left both prebound inventory names
absent after actual parent cleanup. In the 2 forced interruptions, the last worker
frames remained publication STARTED/cleanup UNVERIFIED; no final worker receipt
was invented. Timely parent Job0/identity checks independently established cleanup,
removing one owned name after write and two after link. Later supplemental file
attributes are not substituted for timely execution evidence.

## Representation and preservation

The explicit contract is `full-source-v2` with `lossless-deflate-v1` and
`forge.h444-er1-derived-inventory-encoding.v1`. One aggregate encoded payload,
including wrapper/base64, remains limited to 32 MiB. Decoded canonical inventory has
a separately versioned finite 132 MiB resource bound. Oversize, incompressible,
unsupported, secret-bearing or ambiguous input requires HOLD; fields are not
dropped and output is not split.

The original uncompressed H444DATA1 acquisition/framing contract is unchanged:
128 MiB across six logical artifacts and 132 MiB across the complete packed
container. This derived representation does not rewrite accepted acquisition
evidence or promise that authentic input will fit the unchanged Job.

The [consumed inspection 02 report](H444_ER1_INSPECTION_02_HELD_HANDOFF_2026_12_14.md)
and its journal/HOLD remain intact. Its actual internal failing stage remains
UNKNOWN. The older late-review deficiency is permanent: known PID absence at
`2026-12-14T23:08:17.1981816Z`, earliest expiry `23:10:03.860Z`, review
publication `23:11:01.516Z`. New successful tests do not backdate that review.
All earlier synthetic failures/HOLDs, original evidence and frozen artifacts remain
preserved. The before-run inventory records 688 refs and 8 stashes; its exact scope
and digest are included in the package.

## Single proposed owner decision

The earlier read-only permission was applied. A fresh decision is necessary
because it bound different executable bytes and prohibited substitution.
Additionally, the incorporated [confidential-output design](H444_CONFIDENTIAL_OUTPUT_DESIGN.md)
says at lines163-170 to retain ciphertext partials, treats unknown cleanup as HOLD,
and states that expiry does not permit disposal. The narrowly scoped exception
below is proposed explicitly; it is not inferred from general risk acceptance.

> I approve machine package
> `f96ee3e6c7d874394b7a54422f2fdb0d20e80fae8747da789bbc209f9e9233d4`
> for ONE fresh read-only dependency inspection of accepted acquisition 02,
> using its exact real-worker and parent byte closures and the explicit
> full-source-v2/lossless-deflate-v1 representation.
>
> Retain the accepted ciphertext SHA256
> `9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea`
> and 77,146,614-byte commitment. Do not reacquire or contact the live source.
> Continue exactly the existing residual-risk and conditional exact-path terms
> of approval `182931a1e49c202c569162c6acd175d951898bd71a4a0a8d716e5c7acbd54b7d`,
> rebinding only these corrected programs, fresh inspection03 path, one operation
> and its fixed window. Keep the same designated opaque account/host and all
> prior protections and risk classes, freshly verified.
>
> The selected path-control mode and its exact independently reviewed exclusion
> proofs OR same-profile exact-path amendment must be fixed in immutable
> approval/preparation records BEFORE allocation and dispatch. No automatic
> fallback, generic waiver, new risk class or relaxed profile is authorized.
> Prior approval alone does not authorize 03 or this dispatch; this fresh decision
> expressly approves only the rebind. Unknown protections remain unknown and no
> plaintext-file permission is granted.
>
> The sole new destination is
> `D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/accepted-inspection-03`.
> Its unused, owner/SYSTEM-only protected empty directory may be created.
> The launcher independently requires it already verified before use.
>
> I delegate ONE fresh operation ID and ONE immutable UTC window/request/custody/
> risk/review package to the separate operator and independent reviewer.
> The window must follow approval, last at most 30 minutes, permit dispatch only
> within its first 25 minutes, reserve at least 5 minutes for cleanup and end by
> `2026-12-21T02:23:21.0365844Z`. Preserve 1 GiB/4-process/3-CPU Job bounds,
> 2 GiB host reserve, 16 drains, one attempt, zero retries and no program
> substitution or deadline extension.
>
> I expressly amend only the old partial-retention rule for the TWO newly
> preallocated, same operation's pending/final inventory names inside 03. Before
> worker resume, the parent must durably bind their exact names, BigInt
> device/inode identity and actual ACL. ONLY an ABANDONED outcome with the bound
> supervisor actually closed, worker exit observed, actual Job0, fresh
> owner/SYSTEM ACL, unchanged identity and the original unexpired window permits
> disposal of those known names. Unknown, stale or mismatched facts require
> HOLD and preservation. Acknowledged final output, source evidence, older
> partials, historical records and shared profile/key material may not be deleted.
> Deletion is not a secure-erasure claim; expiry is not disposal permission.
>
> This approval does not authorize authentic restoration, target/database
> creation, production/live-source access, hosted changes, spending, financial
> activation, deployment or certification PASS. It does not preapprove unknown
> future authentic import/continuation receipts.

The package itself issues no operation ID, window, approval or dispatch review.
Those are delegated records to be minted once after approval; no placeholder or
synthetic record may stand in for them.

## Operator acceptance boundary

1. Record actual owner approval, then issue the single fixed window. Fix the
   selected path mode and its exact reviewed proofs/same-profile amendment in
   immutable preparation records before allocation. Verify the bound source,
   runtime, context and path conditions; any mismatch means HOLD.
2. Use `--prepare-slot` with the exact hash-bound preparation/approval records.
   Persist the empty slot descriptor before final request/custody/risk records
   and the fresh independent review. No accepted data is accessed by this phase.
3. Use `--dispatch` once with the exact issued packet/approval hashes. The parent
   performs metadata/public-source operations only; accepted reads, authentication,
   inventory work and DPAPI remain inside the reviewed Job.
4. Persist actual observations before asserting success. Acknowledge and retain
   a verified final inventory, or apply only the guarded ABANDONED exception.
   Uncertainty preserves HOLD and prohibits retry.
5. Independently observe process closure, known PID absence, file disposition and
   metadata ACLs within the original window. Record actual stage results,
   including gaps; no result establishes source completeness or recovery PASS.

Authentic source-specific executor preparation remains nonexecuting and requires
genuine evidence, actual target compatibility/identity, current-tail provenance,
reviewed recovery-contract/import obligations and separately authorized authentic
execution. No target or future receipt is manufactured here. Joe's Anvil physical
recording/playback acceptance is preserved; canonical cloud persistence remains a
separate, unproved certification boundary.

**Disposition: OWNER DECISION REQUIRED; release NO-GO.**
