# Hammer production bundle review

31 December 2026 · Source baseline `27eb9d230043cabd9d4fa4191c892c137988297e` · Local verification on Windows

The baseline below records the original review. See the [populated library follow-up](#populated-library-follow-up) for the subsequent implementation and measurements.

## Decision

Budget the code served by the real Forge router. Keep the library and editor independently accountable, count shared code on cold entry, and cap all reachable Hammer code including deferred work. Both the dedicated Hammer CI build and the ordinary Forge build now run this check. No production settings, runtime imports, editing behavior or release authority changed.

### Why the former limit was misleading

The previous Vite input exported three components in an unused frozen object. Rollup discarded those components. Its module inventory contained the editor stylesheet but omitted the editor TSX implementation. Much of the remaining JavaScript came from initializing Supabase. The 207,866-byte entry, 52,718-byte AI Controls chunk and 5,915-byte hash worker totaled 266,499 JavaScript bytes. With 88,873 bytes of CSS the separate gzip streams took 90,178 bytes, leaving 222 under the former 90,400 limit. The previous raw entry and total JavaScript ceilings were 225,000 and 275,000.

That result cannot be converted into an editor budget with a percentage increase. The former input remains a TypeScript coverage root. Both builds now use the ordinary `index.html`, the same Vite configuration and a manifest traversal starting from the three actual Hammer routes. The dedicated build isolates its output and builds the Bellows dependency required by the full router.

## Measured composition and enforced limits

All values are decimal bytes. JS means minified JavaScript before compression. Gzip includes JS and CSS compressed separately with Node's default gzip settings. Growth percentages use the measured baseline as denominator.

| Scope | JS measured / limit | CSS raw | Gzip measured / limit | Gzip room | Files |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cold library | 880,804 / 950,000 | 45,481 | 275,759 / 300,000 | 24,241 (8.8%) | 22 |
| Cold editor | 2,147,813 / 2,310,000 | 110,633 | 616,221 / 670,000 | 53,779 (8.7%) | 27 |
| Library beyond Forge | 295,228 / 320,000 | 15,431 | 93,048 / 102,000 | 8,952 (9.6%) | 20 |
| Editor beyond Forge | 1,562,237 / 1,680,000 | 80,583 | 433,510 / 470,000 | 36,490 (8.4%) | 25 |
| Both routes and deferred assets | 2,470,396 / 2,650,000 | 118,033 | 720,455 / 780,000 | 59,545 (8.3%) | 37 |

The largest editor-path JS file has a separate 1,220,000-byte ceiling, leaving 90,966 bytes (8.1%). All applicable ceilings must hold together. A change confined to the editor cannot consume the entire 53,779 cold gzip allowance because the incremental limit also applies. These overlapping scopes must never be summed.

- The shared Forge entry contributes 585,576 JS and 30,050 CSS bytes, or 182,711 gzip bytes. The incremental rows subtract its static dependencies. They model a warm shell without assuming any particular browser cache state.
- The largest file, `HammerWorkspaceEditor`, contributes 1,129,034 JS bytes and 289,539 gzip bytes. Its stylesheet adds 12,947 compressed bytes. Vite reported 261 modules in that chunk. The largest contributors by Rollup rendered length were editor orchestration (216,727), workspace shell (171,014), Source Bay (88,981), transcript surfaces (66,796) and background blur preview (61,756). Rendered lengths rank source contributions before final minification. They are not additive compressed sizes.
- Shared visual timeline persistence costs 27,872 gzip bytes. Editor history, cleanup and audio-polish chunks contribute 18,882, 13,994 and 9,865 respectively. The library route file alone is only 23,110 raw JS bytes. Its imported dependencies drive most of the load.
- The union of the initial routes costs 626,243 gzip bytes. Deferred AI Controls and dependencies, segmentation, vision and local hashing add 94,212. The worker URL is embedded in JS outside Vite's static import list. The verifier follows these references, deduplicates files and follows nested dynamic imports from Hammer while stopping at the global router. Other products, HTML, API responses, media, separately retrieved models, fonts, WASM and service overhead are outside this JS/CSS budget.

## Performance basis for the allowance

The [80 cold-start observations](hammer-startup-20261231.csv) use Chromium 145.0.7632.6, a 1440 × 900 viewport, fresh browser contexts, disabled caching and the production files served with gzip on loopback. Desktop simulation used 10 Mbps down, 40 ms latency and native CPU. Constrained simulation used 4 Mbps down, 80 ms latency and 4× CPU slowdown. Both used a 1 Mbps uplink. Each route and profile had ten paired repetitions alternating which payload ran first. Browser resource timing confirmed encoded bytes on every load.

Readiness runs from navigation start until the workspace is selected and the route heading is visible, followed by two animation frames. The library shows Project Library. The actual editor route downloads its editor dependencies and shows the workpiece chooser. The menu check clicks the Hammer menu, waits two frames and verifies that it opened. Frame polling replaced an earlier locator-based pilot whose retries distorted the timings. Values below are nearest-rank percentiles in milliseconds.

| Profile and route | Current p50 / p90 | Expanded p50 / p90 | Menu p90 current / expanded |
| --- | ---: | ---: | ---: |
| Desktop library | 731 / 745 | 745 / 749 | 34 / 34 |
| Desktop editor | 978 / 1,036 | 1,028 / 1,040 | 34 / 34 |
| Constrained library | 1,794 / 1,840 | 1,867 / 1,898 | 117 / 117 |
| Constrained editor | 2,250 / 2,269 | 2,390 / 2,445 | 150 / 120 |

The expanded variant appended inert numeric expressions to each initial JavaScript response in memory until its compressed size increased by at least 12%. Total JS plus CSS grew to 310,623 and 692,102 compressed bytes respectively. With CSS fixed, raw JS grew to 969,672 and 2,349,210 bytes. Request counts stayed constant. The test exercises transfer and parsing without attributing new behavior to experimental bytes.

**Rationale.** The largest observed p90 startup penalty was 176 ms on the constrained editor. Reserve roughly a third of the tested growth for device variance and future execution work. Rounded cold ceilings allow about 8–9% compressed growth, with a corresponding raw JS bound below each stress case. At 4 Mbps, the added 24,241 and 53,779 compressed bytes alone require approximately 48 and 108 ms of serial transfer. This estimate excludes latency, contention and execution. The largest-file and incremental limits keep growth from concentrating in the editor or escaping through a larger shared entry. The full union gets a comparable maintenance allowance as a size control. Optional panel interaction speed was not tested.

Ten runs per cell give a coarse p90. One expanded library run reached 2,035 ms. The smaller menu p90 in one row is within run variability. The fixture uses synthetic identity and workspace responses without creator media. Production CDN performance, large project hydration, first decoded frame, low-memory stability and sustained editing remain unmeasured. Repeat with a representative populated project before adopting a split that changes when project data or preview tools load.

## Optimization experiments

Two separate in-memory Vite builds changed only how imports were resolved. No output or application change was retained. The figures describe potential transfers before optional code is requested. Recheck when the selected tool or project immediately needs that code.

| Experiment | Initial gzip effect | Tradeoff and recommendation |
| --- | --- | --- |
| Move the snapshot import into the recording branch of `loadHammerWorkspaceProjects` in `hammerRuntimeData.ts` | Empty library fell to 252,271, saving 23,488. Editor rose to 616,973. | Best library opportunity. Recorded projects still need snapshots and may incur an extra request. First separate lightweight reads from save-only timeline construction. Measure a populated library and verify selection, reopen and failure handling before adopting. |
| Replace six static Tool Bay surface imports with lazy imports in `HammerTypedAudioCaptionMetadataSurface` and `HammerTypedVisualSurface` | Editor fell to 601,297, saving 14,924. Largest JS fell by 82,081. | Six additional chunks raised the full union by 4,162 gzip bytes. Prefer a small number of infrequently opened panels. Retain the selected tool and editor state during loading, recover from a failed chunk, and test keyboard focus and first-open latency. Avoid splitting the default panel without evidence. |

AI Controls, vision and segmentation already load on demand. The preview layer remains mounted even when an effect is disabled. Delaying its import needs evidence for effect toggles, source changes, matte continuity and frame pacing. Keep recording recovery, authorization, consent, playback scheduling and save acknowledgement on their existing paths. Moving modules between static chunks alone cannot improve the deduplicated route totals.

## Reproduction and maintenance

Local verification passed both the dedicated Hammer build and the ordinary Nursery production build with existing dependencies and generated assets. Their five budget rows matched exactly. Tests covered exact ceilings, a one-byte excess on each limit, missing files, CSS, worker references, shared dependencies, cycles and premature editor loading. Hammer preview performance, architecture, cycle and changed-file lint checks passed. Vite still warns about large chunks. Its warning threshold is unchanged. Hosted builds and Linux CI were outside this local review.

1. Run `pnpm build:hammer` to build dependencies, execute budget regression tests, type-check the three routes and verify a dedicated production build. The existing GitHub Hammer build step runs this command.
2. Build the ordinary Forge application with its workspace dependencies available. `pnpm --filter nursery verify:hammer-bundle` lists actual per-file sizes from `dist`. Use this when investigating a regression. The ordinary Nursery build invokes the check automatically.
3. With Playwright Chromium installed, run `pnpm --filter nursery measure:hammer-startup` against that local build on an idle machine. Use the same profiles for comparisons. No login, remote project, paid request or deployment is required.
4. If a limit fails, compare the affected route, module graph and actual user benefit. Prefer removing unused dependencies, keeping seldom-used work off the initial path, and reducing the largest module. Rebaseline only after measuring representative performance again and recording the rationale. Do not automatically ratchet limits with each release. Timing remains an observational review tool. Deterministic size and integrity assertions run on each build.

## Populated library follow-up

31 December 2026 · Starting commit `8c183f5dcb42532a61759d08cb39580d704b262d` · Local only

The library now reads the normalized state row from the same authenticated Tongs snapshot endpoint used by the editor. It checks the returned workspace and workpiece identities. Only the editor hydrates transcript, audio, timeline and editorial artifacts and constructs saves. Library media intake, thumbnails and media access import the unchanged writer identity directly. This removes an indirect dependency on editor preparation. The dedicated build traverses the static imports of the library and Hammer shell and rejects the return of editor persistence, visual timeline save or preparation modules. An in-memory eager-import experiment reproduced that rejection. All earlier size limits remain in force.

**Measured effect.** Cold library transfers fell by 35,073 gzip bytes (12.7%), 127,716 raw JS bytes and one asset request. The share beyond the Forge shell fell from 93,048 to 57,946 gzip bytes. The editor route changed from 616,221 to 615,844 gzip bytes, with 28 rather than 27 files. Its total raw JS grew by 503 bytes. The complete Hammer union changed from 720,455 to 720,048 gzip bytes. This optimization primarily changes what the library has to load. It does not reduce Tongs response sizes or eliminate recorded-project reads.

| Production build | Library gzip bytes | Files | Desktop ready p50 / p90 ms | Constrained ready p50 / p90 ms |
| --- | ---: | ---: | ---: | ---: |
| Before | 275,759 | 22 | 756 / 782 | 2,003 / 2,122 |
| Separate snapshot reads | 253,599 | 22 | 760 / 774 | 1,931 / 1,986 |
| Also isolate writer identity | 240,686 | 21 | 761 / 777 | 1,927 / 1,953 |

The final constrained p50 improved by 76 ms (3.8%) and p90 by 169 ms (8.0%). Desktop p50 was 5 ms slower and p90 was 5 ms faster. No desktop speedup is established. Constrained menu p90 increased from 129 to 139 ms. Desktop menu p90 stayed at 34 ms.

Run `pnpm --filter nursery measure:hammer-startup 12 --populated` after the ordinary production build. The [72 observations](hammer-populated-library-20261231.csv) cover 12 fresh contexts per build and profile, in sequential build groups using the same profiles and nearest-rank convention as above. Each trial requires twelve synthetic recorded episodes, twelve successful state reads, twelve Ready cards and matching browser-reported asset bytes. Each snapshot includes 300 synthetic transcript segments. No artificial payload growth was used. The sample is small, API responses are local fixtures and shared machine load can vary between groups. The measurements describe library readiness only.

**Functional verification.** All 221 Hammer test files and 19 navigation scenarios passed locally. The browser selected a second retained recording, checked the returned canonical recording ID and reopened the current edit without a second adoption. A separate in-memory Tongs fixture exercised the real library reader, adoption client, transcript edit, save request, response hydration and reopening. It switched back to the original take and then recovered the edited take, checking transcript text, audio edits and the single write. Error tests covered wrong workspace or workpiece, denied and interrupted requests, invalid responses and absent state. The exercises did not write customer data or verify hosted database durability. Hammer lint, architecture, production build checks and application type checks passed. An additional strict compile of the entire test tree still reports the same 245 diagnostics as the starting commit.
