# Hammer metadata and delivery review • 1 January 2027

**Local development only. Production HOLD.** This adds evidence to the [initial Hammer review](hammer-render-review-2027-01-01.md). The prior metadata proposal was approved for preparation and isolated verification only. Earlier historical observations remain separate from this work.

## Migration 477

[SQL](../../supabase/migrations/20270101113000_tongs_missing_asset_metadata.sql) • [Trusted inspector](../../apps/nursery/server/tongs/hammer-metadata-repair.ts) • [Isolated tests](../../scripts/test-visual-groups-linux.mjs)

| Evidence | Value |
| --- | --- |
| Database source commit | `30085564e913b5268702dcc39194bd96aff034f9` |
| SQL size and SHA-256 | 4,835 bytes • `e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3` |
| Isolated completion | 2027-01-01 12:00:34 UTC |
| Baseline with candidate 476 | `5c87ed96122b584ef30690b0ea55c9417c91356e38fd3c2a7ec0bd853c7f0aa9` |
| Added metadata catalog entries | 12 • `b1becc90cde10dc32205f8963972df71f66068272c2551778272f7a00d459d1d` |
| Successor | `d8e2465d223e1b571ba2aa0f412b8d73280b32a426d2f720379c07ddfff202cb` |

Both permissive and restrictive disposable Linux baseline runs agreed. One intermediate proof was invalidated by an inventory change during verification. The final run used the corrected immutable inventory. Shared tail inventories now include 477. No historical replay, protected acquisition, hosted verification or restoration took place.

The function locks the admitted editor's workspace membership, episode and original asset, compares the exact approved identity and original measurements, and fills missing fields only. RLS is on. Direct audit table privileges are revoked and only the service role can execute the function through the app. One operation UUID can replay the same result after a lost acknowledgement. A different measurement, changed identity or new operation against stale values fails. Two competing operations produced one successful write. Tests also covered absent and JSON-null durations, partial image dimensions, viewer and tenant denials, invalid measurements, conflicting hashes, unrelated metadata and direct access.

The operator helper verifies the user and byte digest, decodes supported stills, checks the video stream clock and rereads canonical authority. A real MP4 with a 400 ms picture and a one-second soundtrack returned separate durations. Multiple video streams, attached pictures and absent picture duration supply no trusted repair measurement. A partial PNG failed decode. The helper does not offer audio-only duration repair or infer a relative historical object key. It has no customer route and never runs on open. Hosted qualification, any application of 476 or 477 and any repair require distinct future authorization.

## Release behavior checked locally

- The editor uses recording duration and active ripple cuts for placement. Transcript end is a fallback. Existing spans retain their saved intent. The creator can choose full length, trim, hold the final frame or loop verified footage. The last two choices apply to footage overlays. Images retain their chosen placement duration.
- A temporary Chromium rehearsal exercised the actual editor hook with mocked registration, trim, undo, redo, save and reopen. Registered 7.168 s survived browser measurement of 7.2 s. A deliberate 6.000 s trim survived separately. The earlier report traces the old six-second default and the separate lost-placement bug.
- A network-isolated Linux render decoded the full WAV and MP4. At 30 fps the two synthetic programs yielded 305 and 270 frames, with 215 and 180 intro frames respectively. Checks included different section tones, an offset trim, simultaneous layers, intentional overlap, transparency, loop, held frame, brightness and a dip through black. Authenticated worker checks covered ordinary video, blur, wash and both replacement modes. The new application requires video kernel 4 and exact audio renderer `hammer-audio-ffmpeg.6`.
- Program WAV keeps the edited presenter. Standalone WAV uses the intro and outro soundtracks unless a creator selects independent full audio replacements. The render identity and receipt bind the selected media. A protected synthetic mix decoded to 11.168 s with a 7.168 s video soundtrack, two seconds of program and a two-second audio replacement. The gateway refused a changed hash. A video-associated program WAV remains separate from that mix.
- Preview preserves the clock during a mute. Final mute and gain apply to the original source ranges after ripple edits. Waveform cuts use program time, exclude duplicate structural cuts, and move subsequent dips and captions. Test cases cover both cut orders and a two-cut cleanup. Linear and logarithmic fades passed decoded sample checks. The adopted fade interpretation is in at the start, out at the end and through silence in the interior. A dip affects picture only.
- SRT and VTT checks cover intro offsets, deleted cues and remaining text. An audio-only profile can proceed past visual-only findings. Linked audio duck divergence and unavailable mastering still block the affected output. A preview-only advisory for supported mastering does not prevent WAV creation. Synthetic Chromium checks covered Hearth approval and stale decisions, Quench WAV and MP4 data, missing video and corrupted downloads. These were separate rehearsals with mocked services.

## Review and reproducibility

Independent read-only review identified the missing inventory hash, replay handling, soundtrack versus picture duration, worker version mismatch, transcript-based ceiling, visually blocked audio handoff, export-only mastering advisory, mute timing, duplicate cleanup cuts, intro offsets and dip timing. The corrected editor interprets a marked cut on program time. The waveform projection removes structural mirrors and moves independent cuts across later deletes. A cut through footage carries a validated sequence of frame skips. A 7.168 s intro followed by a one-second clip with a 150 ms cut previously risked requesting 31 frames. The shared frame grid now gives 26 displayed plus four omitted frames. The isolated decoder checked color on both sides of the cut and the full output length.

All 221 Hammer test files passed. The final rounding change was also checked directly with the kernel tests, TypeScript, a new Linux decoder case and a fresh application build. Both workspace and Hammer lint gates passed with existing warnings. The production build stayed within all enforced budgets. Hammer complete measured 737,294 gzip bytes against 780,000. The 29 focused Storage and frozen-evidence wiring tests passed. No new GitHub CI run was requested under the local-only order.

Reproduce locally with the repository toolchain. Use `pnpm test:hammer`, `pnpm --filter nursery typecheck`, `pnpm lint` and `pnpm build`. The focused metadata, brand inspection, playback, registration and gateway suite passed 13/13. The native Linux suite passed 5/5. The Windows development media security suite hit an initial EPERM on fixture rename. A fresh isolated rerun passed 30 with one OS-restricted symlink check skipped. Both generated proof files were preserved locally outside served source. A separate TypeScript test-boundary comparison found 238 existing diagnostic sites and no additional sites. This comparison does not turn that legacy check green.

For isolated database evidence, verify Docker availability first and run `node scripts/test-visual-groups-linux.mjs` using the checked-in migration inventory. For media tests use the protected Linux worker fixtures in [native media](../../forge-ffmpeg/native-media.test.mjs), [ordinary video](../../forge-ffmpeg/ordinary-video.test.py) and [audio](../../apps/nursery/tests/linux/hammer-audio-linux.test.mts). Isolate synthetic inputs, deny external networking, bind the candidate worker files and rebuild the generated audio worker before testing. Do not contact a provider or the original project.

## Remaining Founder decisions and verification

| Area | Consequence |
| --- | --- |
| Crossfade | The current transition can refer to a single segment twice. It supplies no verified pair of overlapping source intervals. Both exports reject this operation. A two-source crossfade needs explicit source handles, duration and sync semantics before claiming support. |
| Historical instructions | Unmapped legacy range cuts stop both outputs. Graph-only graphics without placement stop video. An older manual cut combined with a ripple of unknown order needs review. Do not infer the edit from a filename, expected episode length or a previous default. |
| Complex cuts | Cuts through overlays advance source and animation phase. A cut removing an entire layer or a transition too short to represent requires review. Independent audio remains possible when its edit is verifiable. Repeat compounded cleanup, dead-air edits and subsequent manual changes on disposable projects. |
| Other editorial parity | Full pixel comparisons for all masks, transforms, color and motion combinations, and reference-signal verification for every Studio Rack setting remain open. Monitor-only controls include seek, zoom, comparison and preview diagnostics. A warning alone does not complete an editing feature. |
| Operations | Repeat browser-to-worker registration, download, reopen and destination packaging on full-length disposable historical and new projects with a matched application and worker. Validate resource headroom and all four destination packages without publishing. No hosted capacity claim follows from these short tests. |

The development candidate is unsuitable for unconditional editing parity or external beta sign-off. No production release, hosted worker update, additional expenditure, merge or push was performed. The [deferred Florida Oranges checklist](hammer-render-review-2027-01-01.md#florida-oranges-recovery-scope-for-founder-review) remains unexecuted. No original episode or media was opened. No historical placement, registration or recording was changed.
