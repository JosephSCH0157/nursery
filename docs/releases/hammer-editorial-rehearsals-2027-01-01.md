# Hammer editorial parity and disposable rehearsals

2027-01-01 · Local development · Production HOLD

This updates the [previous delivery review](hammer-metadata-and-delivery-2027-01-01.md) for the exercised operations. It records no hosted change or creator approval.

## Recording joins

Select the outgoing recording segment, open **Recording crossfades**, enter the overlap in seconds and choose **Blend**. Both segments must be distinct, consecutive and meet at their boundary. Each must contain enough uncut media for the entire overlap. The duration must resolve to at least two video frames. The editor does not manufacture footage or guess the incoming segment for invalid historical instructions. Review conflicting cuts, dips, fades or joins before export. Removal is an explicit history operation.

The overlap uses the outgoing tail and the incoming head simultaneously. A 600 ms blend consumes 600 ms of program time exactly once. The monitor stages the next source, mixes both handles and skips the already played head. Caption timing retains text from that head. The final worker uses a 48 kHz linear audio blend and a 30 fps picture dissolve before visual effects. The Studio Rack processes the mix and its tail ends with the program. Native browser playback remains a live monitor with scheduling and DSP differences from the final file.

Independent review called out invalid source pairs, competing handles, caption survival, cut order, frame rounding and preview gain and composition. The implementation validates handles, preserves source timing across edits and renders both inputs. The signal tests exposed a further reverb tail that made the worker reject an otherwise valid duration. The corrected render keeps the original duration check and the worker request limits.

## Measured outputs

All three disposable cases used a 0.600 s join, a 2 s outro and a synthetic 7.168 s introduction. Legacy A preserved an explicit 6 s trim. The other two kept the full source. Two ambiguous timing decisions were rejected before the test supplied explicit fixture decisions. No actual historical project or creator media entered these tests.

| Fixture | Source | Visual placements | Program WAV | Standalone WAV | MP4 at 30 fps |
| --- | ---: | ---: | ---: | ---: | ---: |
| Legacy A | 420 s | 30 | 419.400 s | 427.400 s | 12,822 frames |
| Legacy B | 300 s | 3 | 299.400 s | 308.568 s | 9,257 frames |
| Current | 360 s | 4 | 359.400 s | 368.568 s | 11,057 frames |

The two legacy cases used placement conversion. The current case also passed a separate run using the visual timeline reducer for assets, clips and packaging. Save and reopen used serialized fixture snapshots. The Linux tests ran with external networking disabled, two CPUs and 3 GiB of memory. They used authenticated loopback workers, simulated registration and 640 × 360 output. Complete streams decoded with fatal error checking. Audio and picture durations agreed within a frame. Samples verified the 18-frame color transition and both the 400 Hz and 900 Hz signals around its midpoint.

- Legacy A sampled eight animation presets and masked edges. Shorter fixtures exercised simultaneous overlays, deliberate overlap, loops, held frames, dips, trim offsets and background effects. Six color treatments were compared with Chromium reference values.
- Paired audio signals exercised EQ, gate, compression, tube and reverb. Each test retained 1.600 s after a 400 ms join on a 2 s source. Separate cases exercised standalone soundtrack substitution, malformed requests, authorization and mismatched media.
- Chromium exercised a real two-shot preview and the skip boundary. A separate editor hook rehearsal exercised duration, trim, undo, redo, save and reopen with mocked persistence.
- Quench used disposable files from the worker runs with an intercepted transport. All nine media downloads matched their file hashes. Each project also downloaded episode notes and passed YouTube and Rumble draft validation. Transistor used the manual audio package. No publishing or account connection was attempted.

## Local regression results

Hammer passed 222 of 222 discovered test files and the lint ratchet. Nursery type checking, the Quench suite and the production build passed. The complete Hammer bundle measured 740,643 gzip bytes against the unchanged 780,000-byte limit. Repository lint reported five warnings and zero errors. A separate comparison of the strict test boundary against the starting commit found 238 diagnostics on both sides and no new diagnostics. That comparison establishes no regression and leaves the existing diagnostics outstanding.

## Repeating the checks

Run `pnpm test:hammer`, `pnpm --filter nursery test:hammer-studio-rack-render-route` and `node apps/nursery/scripts/rehearse-hammer-crossfade.mjs`. The Windows route fixture needs the guarded temporary media reader. The sandboxed route attempt failed and the same test passed with that reader available.

Check `docker info` before Linux work. Build the fixture with `node apps/nursery/scripts/build-hammer-worker.mjs --test-fixture`. From the repository root, with the existing local image, run the following in PowerShell.

```powershell
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --cpus 2 --memory 3g --pids-limit 256 `
  -e HAMMER_LONG_FORM=1 `
  --mount "type=bind,source=$PWD/forge-ffmpeg/server.mjs,target=/app/server.mjs,readonly" `
  --mount "type=bind,source=$PWD/forge-ffmpeg/background-effects-render.py,target=/app/background-effects-render.py,readonly" `
  --mount "type=bind,source=$PWD/forge-ffmpeg/media-probe.mjs,target=/app/media-probe.mjs,readonly" `
  --mount "type=bind,source=$PWD/forge-ffmpeg/hammer-audio.mjs,target=/app/hammer-audio.mjs,readonly" `
  --mount "type=bind,source=$PWD/apps/nursery/node_modules/hammer-audio-linux.test.mjs,target=/app/fixture.mjs,readonly" `
  --entrypoint node forge-ffmpeg:founder-67894ce1 --experimental-global-webcrypto /app/fixture.mjs
```

For optional download verification, bind a fresh writable `apps/nursery/node_modules/hammer-rehearsal-<digits>` directory at `/results` and set `HAMMER_SAVE_SYNTHETIC=1` on the same container. Use `node apps/nursery/scripts/rehearse-hammer-downloads.mjs hammer-rehearsal-<digits>` with the same directory name. These files are synthetic test outputs only.

## Boundaries for Founder review

The application needs matching `hammer-kernel-v5` and `hammer-audio-ffmpeg.7` workers before rollout. The browser and worker checks used separate fixtures with simulated Tongs services. Hosted registration, real account publishing, production-resolution resource headroom and exhaustive combinations of effects remain unverified. Unmapped legacy cuts, uncertain operation order and graphics without placement evidence still require review. The [Florida Oranges checklist](hammer-render-review-2027-01-01.md#florida-oranges-recovery-scope-for-founder-review) remains separate and unexecuted.
