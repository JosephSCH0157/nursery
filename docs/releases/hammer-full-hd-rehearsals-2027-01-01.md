# Hammer production-resolution rehearsals

2027-01-01 · Development evidence · Production HOLD

All three disposable projects rendered, decoded and passed the editorial checks at 1920 × 1080 and 30 fps. The slowest render took 12 min 14 s against the 30-minute video transport deadline. Measured throughput was 16.5–17.5 output frames per second. Delivery is asynchronous and slower than playback. The smallest observed worker memory reserve was 26.5% on these inputs.

| Case | Recording | Visuals | MP4 frames | Video request | Video time | Worker peak | Fixture client peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Legacy A | 420 s | 30 | 12,822 | 86,698,939 B | 734.040 s | 753 MiB | 1,239 MiB |
| Legacy B | 300 s | 3 | 9,257 | 61,804,471 B | 559.361 s | 560 MiB | 927 MiB |
| Current | 360 s | 4 | 11,057 | 74,156,064 B | 664.959 s | 716 MiB | 1,084 MiB |

Video time runs from authenticated request to full response. The complete client cases, including media generation and local decoding, took 911.261, 687.226 and 815.040 seconds respectively. All three separate worker cgroups reported zero OOM events. The 1 GiB limit applies to the worker alone. **Do not combine the gateway, fixture and worker within 1 GiB.** The first combined seven-minute run was killed for memory exhaustion (exit 137). The combined five- and six-minute runs finished at peaks of 841 and 995 MiB. Their three files per project matched the separate runs by SHA-256. The client numbers include synthetic registration and cannot establish hosted gateway capacity.

## Editorial results

- Chromium reproduced a seek to 2.600000 s reported as 2.599999 s. The envelope called for a second skip. The preview now uses the audible resolver's existing end tolerance and still advances a consecutive cut. Regression tests cover the exact values. The SD and HD browser passes each skipped once. HD checked all 18 blend frames against the two actual decoded primaries. Chromium's HD color conversion differed from SD, so the test measures the endpoints directly and separately checks their channel dominance.
- Independent FFmpeg scans of all three MP4s confirmed every dissolve frame, the moving marker immediately before and after the overlap, all 37 visual placements, presenter visibility between the two regions, intro and outro frame boundaries and soundtrack changes. Each master and both WAV variants decoded fully. The program WAV durations were 419.400, 299.400 and 359.400 seconds. Standalone durations were 427.400, 308.568 and 368.568 seconds. Video duration agreed within one frame.
- Additional 1080p fixtures exercised eight simultaneous overlays, deliberate stacking, transparency, loop and hold, brightness, dips, source offsets and skips. The long program sampled the eight animation presets. Chromium checked six look configurations. Separate short signal probes covered the five Studio Rack modules. These checks do not exhaust all combinations.
- Chromium downloaded the program WAV, standalone WAV, edited MP4 and notes for every project. All nine media hashes matched. YouTube and Rumble passed draft validation, with manual Transistor audio and local export exercised. No uploads took place.
- Local coverage passed 222/222 files and the 380-file manifest. The production build passed at 740,666/780,000 gzip bytes for Hammer. Nursery types and Hammer lint passed. The strict test-boundary comparison found 238 existing diagnostics with no additions. Runtime pins and protected native tests passed with the sandbox in its required location. An earlier test mount outside the runtime directory could not find the sandbox. The CI certification stage now includes the missing color fixture.

## Rehearsal method

These are disposable synthetic fixtures. Two episodes use legacy placement conversion and the third uses current visual timeline commands. Serialization and reopening, asset authority, gateway registration and Quench delivery use synthetic identities. The Linux worker receives authenticated requests through the real audio gateway and the video master's HTTP transport. The service token is a disposable fixture constant confined to an offline loopback. No customer session, genuine workpiece, provider invocation or publication is involved.

For the split runs a single worker handled one project, limited to one CPU, 1 GiB RAM, no swap and 256 processes. That matches the repository worker's CPU count and memory allocation. Docker CPU quotas do not reproduce shared-host scheduling. The client container had two CPUs and 2 GiB and includes the source generator, gateway, mocked Tongs, registrar and decoder. The worker and client shared only loopback for communication. Separate workers running at the same time do not demonstrate multiple concurrent renders on one machine. Cgroup peaks include file cache. They describe these fixtures, not a safe admission rate.

The full-length programs use 1920 × 1080, 30 fps, generated video with a moving marker, changing tones, an 18-frame crossfade, still images and B-roll. The compressed source is intentionally simple. A 7.168-second intro is used in full or explicitly trimmed to six seconds. The standalone WAV and the video include a two-second outro. The program WAV excludes the bookends.

### Capacity boundaries

With no overrides, the worker accepts 64 MiB on the Studio Rack route and 192 MiB for a binary video request. The latter includes the recording, program WAV, visuals and metadata. The seven-minute program WAV alone occupies about 76.8 MiB. A seven-minute recording averaging 1.28 Mbit/s already exceeds the default audio envelope before headers or bookends. Higher-detail video at the same resolution can therefore fail admission even when the compositor has time and memory left. No service thresholds, concurrency settings, authorization rules or billing controls were changed.

This is a local single-render result. Production sign-off still needs the actual authorized host configuration, representative high-detail input sizes and a complete hosted registration and download path. There is no capacity claim for full-length segmentation, concurrent customers, every effect combination or external beta. The existing [historical review boundaries](hammer-editorial-rehearsals-2027-01-01.md#boundaries-for-founder-review) still apply.

## Reproduction

1. Check Docker availability with `docker info`. Run `node apps/nursery/scripts/build-hammer-worker.mjs --test-fixture`. Use the [same pinned local runtime and read-only worker mounts](hammer-editorial-rehearsals-2027-01-01.md#repeating-the-checks) as the earlier rehearsals.
2. For each case, run a fresh, network-disabled worker with the resource limits above, `HOST=127.0.0.1` and the test-only Netlify service token from `hammer-audio-linux.test.mts`. Use the normal worker entrypoint. Do not pass real credentials.
3. Start the disposable client with `--network container:<worker-name>`, `--entrypoint node`, the read-only fixture at `/app/fixture.mjs` and `--experimental-global-webcrypto /app/fixture.mjs`. Set `HAMMER_ISOLATED_WORKER=1`, `HAMMER_LONG_FORM=1`, `HAMMER_FULL_HD=1`, `HAMMER_SAVE_SYNTHETIC=1` and `HAMMER_REHEARSAL_CASE` to one of `legacy-A`, `legacy-B` or `current`. Bind the same fresh directory under `apps/nursery/node_modules/hammer-rehearsal-<digits>` at `/results` on each client. Output creation is exclusive. Read the worker's `/sys/fs/cgroup/memory.peak` and `memory.events` before stopping that disposable worker.
4. Set `HAMMER_FULL_HD=1` for `node apps/nursery/scripts/rehearse-hammer-crossfade.mjs` and for the offline Linux `python ordinary-video.test.py` run. The latter renders at full size and samples normalized image positions after decoding. The long-form checks also inspect native-resolution scanlines.
5. Pass the directory name to both `node apps/nursery/scripts/verify-hammer-full-hd.mjs` and `node apps/nursery/scripts/rehearse-hammer-downloads.mjs`. The first requires FFmpeg on PATH and checks the masters independently. The second uses intercepted requests in Chromium.
