# Hammer canonical and verified local playback — local certification

Status: release candidate; bundle repair follow-up below clears the local size gate.
Not deployed; release CI and hosted acceptance remain pending.
Evidence date: 2026-11-10. Branch: `codex/hammer-verified-local-playback`.

## Baseline and scope

Read-only Netlify inspection identified published production deploy
`6af19e4febbd3d35866488f8`, commit `1181d4d0ab15d83bf0d776f4d8ab9a5424436b37`,
published 2026-11-09T10:22:12.638Z. This candidate starts at that commit;
it does not include the Luna compatibility branch. The original signed-media
identity/duration repairs were already merged and deployed.

Phase 1 commits: `51be9565` (existing signed-duration transport follow-up),
`bb347a16` (handed-off audible/CORS repair), `6510411e` (demonstrated ended-media
replay defect). Replay now resets ended native media to the beginning.
Canonical Chromium certification and the hosted acceptance path below were
established before local-file implementation.

Phase 2 adds an explicit browser file picker, bounded 1 MiB incremental SHA-256
hashing in a terminable worker, and canonical metadata revalidation after hashing.
Size, recording, revision, SHA-256 and duration must agree before a Blob URL is
accepted. No media upload, new revision, database write or authority change occurs.
Local selection is session-only; reopening requires selection again. Changed
identity, mismatches and inaccessible files explain the failure and offer an
explicit **Use cloud playback** action. Object URLs and workers are released on
replacement, cancellation, revision change, failure and unmount.

Local mode plays the verified original; prepared server audio previews require
cloud playback, as the UI explains. Cloud-only source selection remains available.
Cloud preload may already have occurred before selecting a file; this feature
does not promise to eliminate that initial download or required remote processing.

## Initial local checks (before bundle repair)

- Focused canonical/source/transport/local integrity suite: 18/18 passing.
- Existing real-media Chromium suite: 2/2 passing, including cross-origin
  VP9/Opus WebM initially reporting Infinity, playback beyond the former transcript
  terminal position, audible samples, play/pause/seek/replay/end and CORS failures.
- New local Chromium suite: passing with actual production local-source effects,
  worker hashing, playback and repeated seeks, size/hash/receipt/revision rejection,
  cloud recovery, and Blob URL cleanup. Deleting a disposable backing file after
  hashing and before receipt completion exercises genuine inaccessible-file failure.
- Hammer typecheck, type/architecture ratchets and focused new-source ESLint: pass.
- Integration TypeScript and Vite production compilation: pass. Bundle verification:
  **FAIL**, JavaScript 277,849 / 275,000 bytes; independently summed gzip assets
  93,218 / 90,400 bytes. Worker: 5,915 raw bytes, 2,936 gzip bytes. No budget was
  raised and no asset excluded. Gzip includes CSS as required by the verifier.
- Earlier replay regression and test-cache reload failures were resolved; test
  Vite caches are isolated. No customer media, provider processing or publication.

Reproduce from `apps/hammer`: `pnpm run types`, `pnpm run types:ratchet`, and
`node --import tsx --test tests/hammerCanonicalPlayback.test.ts tests/hammerLocalMedia.test.ts tests/hammerTransportDurationAuthority.test.ts tests/hammerPlaybackTransportContract.test.ts tests/hammerSourceDeskMediaApi.test.ts`.
From `apps/nursery`: `pnpm run test:hammer-playback-rendered`,
`pnpm run test:hammer-local-playback`, `pnpm run build:hammer-integration`.

## Browser transfer evidence

Disposable fixture: `fixture-recording` / `fixture-revision`, 12,399 bytes,
2.528 seconds, SHA-256
`b2ae8de86c34f29650d162c099a9cd6b3aacc63ea70cb21af05538387126726e`.
The local rendered test prints correlated CDP response evidence on each run.

| Stage | Media HTTP response bytes | Metadata response bytes |
| --- | ---: | ---: |
| Initial cloud fixture | 12,661 | 626 |
| Verified local selection, playback and seeking | 0 | 626 |
| Rejection/cleanup cases | 0 | 2,504 |
| Explicit cloud fallback | 0 (retained browser buffer) | 626 |
| Final unmount cleanup case | 0 | 626 |

The only media request was `Range: bytes=0-`, HTTP 206,
`Content-Range: bytes 0-12398/12399`. Its body was 12,399 bytes and response
headers accounted for 262 bytes. No overlapping media requests were observed.
All endpoints were loopback: **no Supabase media egress or provider billing was
measured**. CDP encoded response bytes are not complete physical wire bytes:
request headers, TCP/TLS overhead, app/worker assets are excluded from this table.
Savings beyond this fixture are theoretical. This is not a one-finished-hour
baseline, large-file range benchmark, or proof across every supported browser.

## Separate hosted acceptance and release gates

1. Review the focused bundle repair below and require the unchanged budget gate
   to pass in release CI. The local size failure is resolved; gzip headroom is tight.
2. After separate release approval, use the Git-backed production policy in
   `AGENTS.md`; verify the published commit. No merge or deployment is authorized
   by this report.
3. In hosted Hammer, open the affected canonical recording. Verify audible sound,
   playback from the former terminal position beyond that position, pause/resume,
   Space, early/late seeking, natural end, replay and reload. Confirm actual signed
   Storage identity, duration and CORS/206 behavior; fixture tests cannot prove it.
4. Select the matching original file, verify local mode and audible seek/replay;
   inspect network traffic for no additional media retrieval. Try a wrong file,
   switch revision, exercise cloud recovery and reopen. Prepared audio previews
   should remain available after returning to cloud playback.

Hosted acceptance remains pending. Unrelated `forge-nav.json` edits and the other
chat's audible-CORS release report are preserved outside the Phase 2 commit.


## Focused bundle repair — 2026-11-10

The original increase was the new `hashLocalMedia.worker.ts` → `hashLocalMedia.ts`
→ `@noble/hashes/sha2.js` and `utils.js` bundle: 5,915 JS / 2,936 gzip bytes.
SHA-512 was already removed by tree-shaking. Moving code to a lazy chunk would
not reduce this gate's totals: it counts every emitted JS asset, including workers.
The final repair leaves the hashing modules and worker **byte-for-byte unchanged**.

The five-source-file correction removes unrelated eager work:

- `hammerNavigation.ts` imports `dev/hammerStubLaunches.ts`, which imports
  `hammerLaunchPresets.ts` and `transcriptFixtures.ts`. Construct the two fixture
  indexes on first request, preserving cached templates and cloned results.
  This removes about 5.7 KB of otherwise retained initialization from the gate.
- `hammerRevisionEditorialAuthorityWriter.ts` imports the exact
  `packages/tongs/src/hammer-editorial-authority-commit` implementation instead of
  the `@forge/tongs` barrel. This avoids unrelated roles, registry, storage,
  taxonomy and duplicate orchestration initialization; the commit algorithm is
  unchanged. Measured additional reduction: 734 gzip bytes.
- `hammerWorkspaceShellCore.ts` resolves its nine pass entries directly rather
  than allocating an eager Map.
- `packages/tongs/src/hammer-orchestration-contract.ts` marks four static Set
  allocations pure. They remain whenever their validators are used; no allowed
  values, validation branches, defaults or authority rules change.

| Existing gate | Before | After | Limit |
| --- | ---: | ---: | ---: |
| Entry JS | 216,961 | 207,866 | 225,000 |
| All JS, including worker | 277,849 | 268,754 | 275,000 |
| Gzip JS + entry CSS | 93,218 | 90,374 | 90,400 |

Reduction: 9,095 JS bytes and 2,844 gzip bytes. Gzip headroom is **26 bytes**
on this WSL/Node 20.20.0 build; release CI must independently pass the same gate.
No limits, dependency versions, build exclusions or test assertions changed.

Final validation: 46 focused tests pass (including development launch/navigation,
pass routing, persistence, editorial authority and playback/integrity), Hammer
TypeScript, type/architecture ratchets and focused ESLint pass. Built orchestration
validators retain valid values and reject unknown values. Full production integration
compilation and the unchanged bundle verifier pass. All three Chromium tests pass
on the final serial run, including Infinity duration, cross-origin audible output,
terminal-position playback/replay, local integrity failures and cloud recovery.
One concurrent run timed out on fixture-page navigation before playback assertions;
the serial rerun passed without changing timeouts or assertions. Reproduce it from
`apps/nursery` with `node --import tsx --test --test-concurrency=1 tests/hammer-playback-rendered.test.mts tests/hammer-local-playback-rendered.test.mts`.
No merge, deployment, database, billing or infrastructure changes were performed.
