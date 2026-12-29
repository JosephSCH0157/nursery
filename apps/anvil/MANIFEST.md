# Anvil Manifest (SSOT Map)
Version: v1.8.5 (2026-02-20)

This is the canonical manifest for Anvil's runtime architecture.
Purpose: **one map, one truth** -- where state lives, who owns it, and which modules are allowed to publish globals.

If a behavior is confusing, start here before editing code.

---

## Funding and cost policy

Anvil transcription is a Forge-funded platform service. Forge pays and tracks
its provider expenses separately from customer prepaid credits and BYOK
execution. Included transcription does not deduct prepaid credits, use customer
balances as a funding or limit basis, or require BYOK credentials.

[Forge Financial Architecture §3.1](../../docs/billing/FORGE_FINANCIAL_ARCHITECTURE.md#31-anvil-and-henry-forge-funded-cost-tracked-assistance)
owns the operating policy and its economic evidence requirements. Monthly
allowances based on subscription tier and actual wholesale costs are preferred
for evaluation. Amounts, eligibility, reset timing, and shared-versus-separate
Anvil/Henry allowances remain unapproved; costs must be separately measurable.

Per-account limits and aggregate platform exposure controls are required.
Intended enforcement must admit billable work through existing Tongs authority
and stop further billable transcription when the applicable allowance is
exhausted. Recording and other non-AI functionality remain available independently
of ASR availability. Forge-funded does not mean unlimited spending.

Cost records alone do not prove financial admission or allowance enforcement.
This policy update makes no implementation or hosted-enforcement claim and
does not resolve the investigation's confirmed Anvil admission defects or other
financial certification gaps.

## Creator scroll modes

Timed uses the profile's wpmTarget (60–260, default 150) and the rendered
script's measured reading distance. The existing router owns the motor.
Manual uses step controls. Legacy WPM maps to Timed and rehearsal to Manual.
Hybrid remains an internal compatibility mode. ASR stays commit-driven.
Changing pace or recognition availability never changes recording intent.

## 0) Golden Rules

1. **SSOT beats convenience.** "UI mode" and "engine mode" are not the same thing.
2. **One owner per truth.** If two modules can "own" the same state, we will eventually get split-brain.
3. **Globals are views.** `window.*` exports are allowed only as thin wrappers around SSOT.
4. **Dialects must translate.** Any subsystem with its own mode vocabulary must map into canonical types.
5. **ASR is an isolated semantic + visual recovery lane.** In `scrollMode='asr'`, scrolling must remain owned by the ASR lane. Semantic advancement is commit-driven only: only validated ASR commits may advance cursor truth. Visual movement may occur through bounded ASR-owned recovery/protection paths when geometry proves the trusted semantic line is no longer readable near the marker. These visual paths must never advance semantic commits, never chase raw `matchBestIdx`, and must remain gated by live ASR safety checks.
6. **Viewer is the canonical scroller.** Runtime scroll reads/writes must resolve through `getScrollerEl()` and target `main#viewer.viewer` (fallback `#viewer`) for main viewer role.

---

## 1) Canonical SSOT Definitions

### 1.1 EngineScrollMode (CANON)

These are the only real engine modes:

- `timed`
- `wpm`
- `hybrid`
- `asr`
- `step`
- `rehearsal`

Everything else (`auto`, `off`, `manual`) is a UI/legacy convenience state, not an engine mode.

### 1.2 Runtime SSOT Keys

`scrollMode`
- **Owner:** `appStore`
- **Type:** `EngineScrollMode`
- **Read:** `appStore.get('scrollMode')`
- **Write:** `appStore.set('scrollMode', nextMode)`

`scrollEnabled`
- **Owner:** `appStore`
- **Type:** `boolean`
- **Purpose:** Represents run-state (`on/off`) without mutating engine mode identity.
- **Contract:** Required SSOT key. `Auto Off but mode=hybrid` must be representable as `scrollMode='hybrid' && scrollEnabled=false`.

`session.asrEngaged` / `session.asrArmed`
- **Owner:** `src/state/session.ts`
- **Type:** `boolean`
- **Contract:** Must gate ASR subscription and commit handling.
- **Arm path:** `Start speech sync` while `scrollMode='asr'` must set `session.asrArmed=true` before preroll/live driver creation.

### 1.2.1 Speed Shortcut Contract

- `ArrowUp` / `ArrowDown` are speed-command adapters only in canonical `timed`, `wpm`, and `hybrid` modes. Timed delegates to the auto-speed control authority; WPM/Hybrid emit the existing WPM intent. The shortcut must not directly move the viewport, drive a motor, or persist state, and all other modes retain native arrow behavior.

### 1.3 ASR Mode Invariants (Hard Boundaries)

- Pending-reanchor packet continuity is visual-only: one independently qualified final packet may attempt one bounded local step. It never commits, confirms reanchor, changes accepted evidence, or contributes corroboration; normal semantic packet processing remains separate.

Reanchor landing has one ephemeral, driver-owned pending frame, separate from general pursuit. General pursuit may delegate scheduling but cannot execute landing steps. Each frame is single-use and bound to the confirmed landing revision, semantic and response epochs, run identity, focus generation, exact target, and canonical viewer/script context. Replacement, reset, disposal, response invalidation, run change, and focus quarantine invalidate old frames; cancellation alone never grants safety or authority. No landing state is persisted.

In `scrollMode='asr'`:
- Must not wire auto-intent listeners.
- Must not start timed/hybrid/wpm motors.
- Hybrid velocity refresh/apply paths must gate on effective SSOT mode (`scrollMode`) each tick; stale local router mode must never allow hybrid velocity math or motor activity while ASR is active.
- Router auto-intent motor normalization is motorless in ASR: requested motor kinds are `auto|hybrid` only, and ASR gate blocking reason must remain `blocked:mode-asr-motorless` (no `asr` motor lane).
- Must not use preroll to trigger any scrolling.
- `session.scrollAutoOnLive` must not gate ASR startup/attach decisions.
- ASR driver attach/readiness is independent from movement arming: mode selection with script blocks present should attach/create driver + ingest path before live.
- `session.asrArmed` gates ASR movement permission only (commit may process bookkeeping while unarmed, but must not write scroll).
- ASR is teleprompter assistance, never recording authority. A storage-verified upload completes the take even when ASR is disabled, unavailable, non-terminal, or has unresolved lines. Anvil does not publish Hammer's durable production transcript and there is no post-upload keep/discard gate.
- Live ASR movement authority is absolute: every ASR-driven movement path must pass `canAsrMove()` (`scrollMode==='asr'`, live, armed, focused, `visibilityState==='visible'`, fresh post-focus final proof). If this gate is false (`asr_focus_lost_movement_hold`), block all movement classes: ASR commits, forced commits, bridge commits, rescue/watchdog commits, readability nudges, marker snaps, writer truth corrections, and recovery snaps. On focus regain, movement remains blocked until one fresh post-focus final ASR proof is observed, and transcript accumulated while unfocused must not be consumed as movement proof.
- Reader leash limits are speakable-first, never physical-line-first: leash advancement is measured by next strict speakable landing(s) from fresh proof, so cue/blank/ignorable intermediates must not block a proven next-speakable bridge commit.
- Reader leash must be proof-gated in live ASR: forward commits without fresh local proof are not allowed to advance ahead of the fresh-proof base (unproven readable-ahead budget = 0); only fresh-proof commits may use the small readable-ahead allowance.
- Fresh-proof admission must be local-evidence first: commit gating may rely on local VAD/silence freshness and must not wait for WhisperBridge/runtime-status packet timing before accepting adjacent proof-backed forward commits.
- Must only move on ASR commit (`tp:asr:commit` or canonical equivalent).
- ASR movement authority is single-lane: `speech-loader -> asr-scroll-driver` commit path owns movement in ASR mode.
- Transcript/ASR lifecycle wiring must be single-instance per window: repeated mode-router or scroll-router init/toggle cycles must not stack duplicate subscriptions/listeners.
- Runtime auto-motor authority is single-lane: `scroll-router` owns `__tpAuto` enablement; ASR bridge helpers must not toggle auto enablement.
- Legacy namespace recognizer backend (`window.__tpSpeech.startRecognizer`) is compatibility-only and opt-in (`window.__tpAllowLegacySpeechNamespace === true` or `?legacySpeechNs=1`).
- Legacy `window.__tpAsrMode` runtime is compatibility-only and opt-in (`window.__tpAllowLegacyAsrMode === true` or `?legacyAsrMode=1`); default runtime must use speech-loader shim ownership.
- Legacy ASR intent lane (`AsrMode` -> `tp:scroll:intent`) is compatibility-only and must not drive movement unless explicitly dev-overridden.
- Must prefer `ScrollWriter.seekToBlockAnimated()` (writer-first) only when line-addressable commit anchors are present in meaningful quantity.
- ASR commit movement is conditionally writer-first (`seekToBlockAnimated(...)`) with commit-target refinement: writer resolves block mapping first when the DOM is line-addressable; otherwise ASR must use the non-writer targetTop path (no free-running motor lane).
- In ASR mode, every hard seek or snap must land the confirmed active line on the configured marker Y by default; block-top viewport alignment is not an acceptable fallback. Only physical document limits may clamp the landing, and bottom-limit settles must preserve the existing settled-at-scroll-limit path.
- Pixel commit path is debug-only (`asr_pixel` / explicit override); dev mode must not implicitly force pixel commits.
- After a successful ASR commit seek, run a post-commit readability guarantee: keep the active line near the marker band (not pinned at top) while preserving forward readable lines (minimum lookahead target) so commits remain readable without jumping ahead.
- Post-commit readability nudges must preserve a tight marker-centered active-line band (with responsive same-line recenter cadence), should prioritize restoring forward readable lookahead when it is clipped, and may not push the active line above that band solely to satisfy lookahead.
- Post-commit readability must prioritize immediate continuity: when the next speakable line approaches clipping below the viewport (small guard margin), nudge to reveal it before deeper lookahead targets.
- Post-commit readability nudge is bounded to roughly one line of forward movement per commit settle pass, preventing readability stacking from overshooting unspoken content.
- Same-line recenter guard is proximity-only: `same_line_noop` applies only when marker delta is already near target; large same-line marker deltas must continue through bounded recenter/creep attempts (no hard noop veto).
- Small ASR marker-error correction must use hysteresis ownership: inside the hold band emit no scroll write, only enter correction outside the larger engage band, and do not allow low-pocket/deadband reconcile to compete with a fresh forward visual owner or protected recovery target in the same semantic epoch.
- Live ASR transport may force interim capture for responsiveness; movement remains commit-gated and thresholds still arbitrate advancement.
- Forward-evidence gating must not block strong small-delta forward/same matches (`delta>=0` within relaxed-small window) when similarity is at or above required threshold.
- Forward scan must evaluate speakable multi-line windows (next-line to small joined windows) instead of single-line-only probes so natural 2-4 line utterances can advance.
- Score arbitration must bias forward continuation when transcript evidence is longer than the current line and a forward multi-line window (`span>=2`) scores at/near current-line score (within small slack) and above floor.
- If current-line match has weak lexical overlap (token-poor anchor) while a forward candidate clears floor and near-score slack, prefer forward candidate over same-line recenter.
- Weak-current forward rescue is bounded to near-forward continuity (`delta<=2`, `span<=2`) so token-poor anchors cannot trigger paragraph jumps.
- Weak-current forward rescue may activate before LOST_FORWARD when same-line overlap is sparse (token-poor anchor) and bounded forward evidence is competitive, but only with strong evidence (final/strong-score or stable-growing interim) and never from LOST_FORWARD state alone; this must remain continuity-bounded (`+1` near start, max `+2` otherwise).
- If match arbitration regresses behind the current line after a forward commit, continuation recovery must stay near-forward (`+1` preferred, max `+2`) and must not long-jump.
- First near-start commit continuity is capped (`delta<=1`, non-forced) to avoid startup overshoot from buffered multi-line transcript bursts.
- Match selection must be band-preferred: choose best candidate from the active band first (with at most a tiny backward tolerance), but allow forward-window continuation/fallback before hard rejecting.
- Live block sync (`blocks:*`) must not overwrite ASR cursor truth (`currentIndex`/driver line index); index seeding is pre-live/bootstrap behavior only.
- In live ASR after the first commit, external cursor/index sync inputs must be monotonic: they may advance cursor truth but must not regress below the committed cursor floor.
- Successful ASR commits must publish canonical cursor truth (`currentIndex`, commit index signal) immediately so downstream sync paths read the committed line.
- During continuous interim growth (`bufferGrowing`), block arbitration may use a temporary forward lookahead up to `+2` blocks and score merged forward block text (`N + N+1`) before guard arbitration, without changing global similarity thresholds.
- After forward/forced commit movement, reseed the forward match band around the committed index (small back tolerance + forward window) so stale pre-commit windows cannot trigger immediate `match_out_of_band` lockout.
- If out-of-band guard blocks a candidate, it must be non-destructive (no evidence-buffer clear and no backward reseed/poisoning side effects); continue listening for in-band forward evidence.
- Add a stuck watchdog fail-safe: in live armed ASR sessions, if commit count does not change for the watchdog window while transcript traffic continues (finals, or sustained interim bursts in long-endpoint sessions), attempt a bounded forward recovery commit from the forward scan at a low floor.
- Watchdog recovery commit clamp is explicitly bounded: weak-confidence watchdog recovery may raise commit clamp only to a small cap (default `+2` lines), not an unbounded jump.
- Watchdog forward recovery must be suppressed when a strong behind competitor is present (`idx<cursor` and `sim>=max(strongBackSim, requiredThreshold)`), so stale/lagging speech fragments cannot force a forward recovery commit.
- When watchdog selects a forward recovery candidate in a growing interim stream, treat that candidate as forward-progress evidence: do not let `interim_unstable` re-block it, and carry watchdog floor into low-sim arbitration for that recovery attempt.
- Add a progressive forward continuity floor for live armed ASR: after the first forward commit, when transcript evidence is still growing and best candidate is at/forward of cursor with no strong behind competitor, allow bounded forward continuity at a low floor (default `sim>=0.20`) without lowering global thresholds.
- Add a stable interim nudge bridge: in live armed ASR after first commit, if interim transcript shows meaningful prefix stability (stable leading phrase with append-only/minor tail edits) for ~0.4-0.5s while matching current line at/above progressive floor, trigger the same one-line nudge path used by final confirmations.
- Same-line nudge/confirmation paths must apply a cue-boundary bridge: when immediate forward lines are skippable (`blank` or cue-only), allow advancing to the first speakable line within `+3` before declaring same-line/noop.
- Cue-boundary bridge progression for multi-line advancement requires an actual bridge (`>=1` skipped skippable line). Same-line final confirmation may plain-advance only `+1` to the adjacent speakable line when confidence is strong (`sim>=0.82`); otherwise plain advancement without a bridge is disallowed.
- Same-line strong-final plain `+1` nudge may bypass short-line ambiguity HOLD only when current-line lexical overlap is strong (high token hit count and ratio), with no bridge skip and adjacent speakable target only.
- Same-line final forward promotion is commit-priority, not recenter-priority: bounded speakable advance may proceed even when current-line marker delta is outside recenter-near band, as long as commit clamps/floors are satisfied.
- Strict matcher lane may apply a bounded final-forward fallback (`forceReason='final-forward-fallback'`) when same-line final confidence/overlap are strong but no forward pick survived nudge arbitration; fallback target remains cue-bridge bounded and speakable.
- Dev tuning may run a permissive matcher lane (enabled explicitly by `__tpAsrPermissiveMatcher` / `asr_matcher=permissive`): tie/low-sim/ambiguity guards log diagnostics but should not hard-stop forward commit selection.
- In permissive matcher lane, same-line final completions may promote to bounded `+1` speakable advance (`forceReason='permissive-final-advance'`) and pending commit gating must honor that bypass at progressive floor.
- Permissive same-line final forward promotion requires lexical overlap and marker-position consistency: bounded advance may proceed only with minimum overlap evidence (`>=2` overlap tokens and overlap ratio floor) unless cursor has drifted materially ahead of marker; marker-ahead lag scenarios may still permissively advance.
- Same-line final forward promotions (`final-forward-nudge` / `final-forward-fallback` / `permissive-final-advance`) must propagate into pending gating so low-sim/tie arbitration cannot re-block bounded forward progress in live armed ASR.
- Same-line final forward promotions that carry a valid cue-bridge delta (`+2..+3`) may raise commit clamp to that bounded cue-bridge cap so clamp does not demote the commit onto a cue-only line and trigger `cue_commit_blocked`.
- In permissive matcher lane, ambiguity HOLD is diagnostic-only: active hold must not suppress bounded forward final advance when same-line final evidence is strong enough to progress.
- Cue-boundary bridge widening applies to same-line confirm/nudge flow only; full commit target resolution remains bounded by the normal commit clamp window.
- When same-line cue bridge selects a forward target, pending commit must carry the same bounded bridge delta (`<=+3`) through clamp arbitration; it must not clamp back to `+1` and re-block on an intermediate cue-only line.
- Pending commit cue-bridge bypass must be true bridge-only: intermediate skipped lines must all be cue/blank/note/speaker skippable, capped to a small span (`<=2` skipped lines), and target must be speakable.
- Multi-line same-line promotions and cue-bridge fallbacks must use a stricter bridge proof than general cue detection: only blank lines, bracketed cue tags, note blocks, and speaker tags may be skipped. Bare cue-ish short text must not justify a `+2..+3` commit.
- Multi-line cue-bridge commits must satisfy a stronger floor (`sim>=0.45`); low-floor (`~0.20`) bypass is not allowed for multi-line bridge jumps.
- Bounded same-line final cue-bridge promotions may apply a small multi-jump floor epsilon (`<=0.08`) to prevent float-boundary stalls; this is limited to `final-forward-nudge` / `final-forward-fallback` / `permissive-final-advance` with valid cue-bridge pathing, and does not change the hard deny floor (`sim<0.30`).
- Live armed ASR speech stalls may trigger `tp:asr:rescue`; driver may convert that into a bounded cue-bridge forward commit (`forceReason='stall-rescue'`) only when skipped lines are cue/meta/blank and the target speakable line is within the cue bridge cap (`+3`).
- Live armed ASR cue-stall auto-rescue must not synthesize forward progression on its own. Automatic stall probes may log/arm diagnostics, but only explicit/manual `tp:asr:rescue` may schedule a bounded forward commit, and only with strict cue-bridge proof.
- Automatic stall rescue must defer while ASR manual-anchor adoption is pending so Kick/manual reposition can re-lock from local speech instead of being overridden by a later stall-rescue jump.
- ASR cursor back-jump guard is strict by default, but must allow trusted recovery/manual-adopt reasons (`manualAdopt`, `behind-recovery`, `grace-rollback`, `behind-reanchor`, `anchor-sync`, `block-anchor-sync`, plus reset/script-change reasons) so manual reposition and bounded rollback recovery cannot be hard-blocked.
- Recovery/reconcile commits must arm a one-packet landing hold: while active, chained autonomous recovery/reconcile forward commits are blocked (`asr_recovery_chain_blocked`) until one stable same-line packet or direct local adjacent proof packet clears hold (`asr_recovery_landing_hold_cleared`).
- Stall rescue request latching is schedule-bound: `stallRescueRequested` may arm only when a bounded rescue is actually scheduled; blocked content-line auto-stall probes must clear/leave latch false.
- Cue-bridge nudge/confirm into speakable content requires strong evidence (`strongSim` or large sim-gap or multi-event stability); low-sim nudges must not bridge content lines.
- Add progress-based LOST_FORWARD recovery with staged forward ramping: track a no-progress streak per ingest (reset when cursor advances). At streak `>=4`, enter LOST_FORWARD stage 0 (`+10` forward window), then stage 1 (`+25`) and stage 2 (`+60`) if no progress continues; exit/reset immediately on the next forward commit.
- LOST streaking must not escalate while confidently locked on the current line: when `bestIndex===cursorLine` with healthy lock confidence (`sim>=~0.58`), treat as healthy lock and reset streak/LOST state.
- Starvation-triggered LOST_FORWARD relock is bounded and local: when starvation is detected while LOST_FORWARD is active, attempt a forward re-anchor scan only within a small bounded window (`+5` lines), choose the best local candidate, and clear LOST_FORWARD only if that candidate clears a relock threshold slightly below normal commit need. This must not widen global windows or relax global thresholds.
- Logical starvation recovery must trigger early (before time-based starvation): when `lost_forward_gate` rejects and low-sim arbitration blocks immediate continuation (`delta=0..+1`) for the configured consecutive wall streak (`>=3`), attempt the same bounded forward relock immediately.
- Add controlled final-continuation leniency: for final transcripts only, when candidate continuity is same-line or immediate-forward (`delta=0..+1`) and similarity is within a tiny epsilon of commit need (`sim >= need - 0.02`), allow continuation pathing instead of low-sim rejection. This must not apply to larger forward jumps.
- ASR token normalization must canonicalize number forms across script and ASR text: recombine split tens+ones number tokens (for example `60 8 -> 68`) and normalize `%` to `percent` so `68%` and `68 percent` share comparable tokens.
- ASR line resolution and marker resolution must use indexed script lines only (`data-i|data-index|data-line(-idx)` / `tp-line-*` identity). Positional `.line` NodeList fallback is not allowed for ASR commit/index truth.
- LOST_FORWARD teleport commits must be gated: long-enough phrase evidence and forward-only cap (`+25` unless deep-lost `+60`), with either (a) anchor-token overlap (numbers/rare tokens) at strong threshold, or (b) competitive read-ahead reseek evidence at lower floor (`sim>=~0.33`) backed by meaningful content-token overlap / earliest in-window overlap.
- LOST_FORWARD may apply a bounded behind-marker catch-up when marker is ahead of cursor and forward content evidence exists: keep low floor (`sim>=0.20`), default cap progression per commit to `+1`, and allow `+2` only under strong evidence; keep candidate window bounded (`<=+6`).
- In `low_sim_wait`, allow a bounded micro re-lock preference to `cursor-1` only when the previous line is speakable, in the same block, and clearly stronger (`simPrev >= need` and `simPrev - simCurrent >= margin`), with strict one-line scope and cooldown.
- In same-line/behind low-sim states, apply a small relaxed threshold lane (bounded slack, still floor-clamped) so stable same-line evidence can continue recenter/progression without waiting for strict full-threshold confidence.
- `Reset Script` must perform a hard ASR engine reset: stop+abort active recognizers, clear recognizer handlers/references, clear ASR runtime streak/interim state, detach/dispose ASR driver state, and require a fresh recognizer instance on the next start.
- ASR commit target selection must never land on ignorable cue-only lines (`[pause]`, `[beat]`, blank/meta lines). If a commit target is cue-only, first advance to the next speakable line within the active forward clamp window; if none exists there, run a bounded cue-bridge scan from cursor (`+3`) and use that speakable target; only block commit when both fail.
- Marker-derived ASR anchor block resolution must be cue-safe: if `computeMarkerLineIndex()` lands on an ignorable cue/meta/blank line, probe only within the bounded cue-bridge window (`+3`) for the next speakable line; if none exists, ignore marker anchoring and fall back to committed/corpus anchors.
- Marker-based consistency gating (`nearMarker`) must use the same cue-safe marker index; when the marker lands on cue/meta/blank content and no speakable line exists within the bounded probe window (`+3`), disable near-marker rejection for that sample rather than rejecting forward spoken matches against a cue marker.
- ASR writer-first commit eligibility is based on commit block mapping + line addressability; `__tpScrollWrite` bridge presence alone must not demote ASR commits to pixel fallback when `seekToBlockAnimated(...)` can execute.
- ASR writer commits use a single-authority commit window: while writer glide/seek is active, writer is the only scroll authority and helper paths (readability nudge, truth-correction `scrollIntoView`, rollback helpers) are advisory/no-write; after writer release (`seek inactive` + safety window), run one deferred readability pass, then one truth check/correction pass; if mismatch persists, emit `scroll_desync` and enter bounded resync without advancing commit cursor state.
- Commit settle in ASR is monotonic forward with bounded ahead tolerance: deferred readability and truth correction may move forward, but backward correction is skipped only for small ahead-of-target settle deltas (about one line). Larger ahead landings must be corrected back to prevent active-line off-screen drift.
- Too-short interim fragments are noise-gated before matcher arbitration (default `<3` tokens and `<12` normalized chars): they must not run matcher arbitration or perturb forward-evidence/band state.
- Commit-time safety clamp: before ASR writer/pixel commit finalization, bound forward index delta for all commits. Baseline clamp is `+1` line; force-qualified bounded paths (cue-bridge / lost-forward / hold-anchor / watchdog-recovery) may raise only to their capped windows. Outside those capped paths, allow full jump only when confidence is strong (default `sim>=0.82`); otherwise clamp and emit a dev `ASR_CLAMP` line.
- Commit-time hard deny: any forward commit jump beyond `+1` line must satisfy multi-jump confidence floor (`sim>=0.45`), with a hard deny floor (`sim<0.30`) that never permits multi-line commit.
- Ambiguity arbitration is hold-first: when near-line candidates are low-confidence, near-tied, or low-information weak matches, enter HOLD (no commit), keep ingesting, and only exit on resolved confidence or strong forward anchor relock.
- Short-line ambiguity rule: when best candidate line is short (`<=7` content tokens), runner-up is nearby (`±1..2`) with a small sim gap (`<=0.08`), and confidence is weak/moderate, enter HOLD immediately (no commit, no cue-bridge) when overlap is sparse (`<=2`) or best/runner-up are near-duplicate in structure (shared start/end tokens or same-shape high-prefix match).
- Short-line ambiguity must not block clear anchor recovery: if a strong long-anchor candidate is present in the bounded forward window (`+8`), skip HOLD for that sample and prefer the long-anchor candidate (bounded leap) over adjacent short-line tie candidates.
- While short-line ambiguity HOLD applies to non-final evidence, forced recovery paths (`lost-forward`/watchdog/progressive-floor forcing) and cue-bridge progression are suppressed; keep ingesting until strong anchor rescue resolves.
- HOLD anchor rescue must stay bounded and strong: while HOLD is active, scan only the bounded forward window (`+8` lines) and relock only on long anchor evidence (long content line, strong similarity, meaningful shared content, and margin over runner-up).
- LOST_FORWARD rescue must de-prioritize adjacent short-line tie pockets (`±1..2` short candidates with near-tied scores) and prefer bounded strong long-anchor relock when present.
- AUTO_INTENT `reason='scriptEnd'` must never terminate live armed ASR sessions; router must ignore that stop-intent in `mode='asr' && phase='live' && session.asrArmed=true`.
- End-of-script completion in live armed ASR is explicit and confirmation-gated: when commit lands on the last speakable line, driver emits one-shot `tp:asr:script-end` (arm). Runtime transitions session to `wrap` only after final transcript confirmation (route line at/after last speakable or last-line token overlap evidence), then dispatches session-intent stop (`active=false`) plus `tp:session:stop` to prevent EOF stall/restart loops and premature tail cutoff.
- Post-commit grace rollback is one-shot, bounded, and final-only: within a short post-commit window, if `cursor-1` is decisively stronger than current final evidence, allow a single one-line rollback correction and apply cooldown to prevent backstep oscillation.
- Same-line final confirmations must prefer the bounded nudge path over forced outrun escalation: when final best match equals cursor with sufficient confidence, suppress forced outrun arbitration and let nudge/select-forward logic decide the next line.
- Scroll-event brake classification must treat recent ASR/writer programmatic scroll writes as `programmatic-writer` and must not emit `manual-scroll` brake reasons for those writes.
- ASR guard profile defaults are relaxed for forward continuity: shorter same-line throttle, lower forced-evidence floors, and earlier watchdog recovery with a still-bounded forward window.
- Non-finite (`NaN`/`Infinity`) values in ASR target/scroll math must be guarded at the writer and commit path choke points; reject the write/step and emit a dev-only diagnostic guard line.
- Forward-evidence gating may still block backward moves, large forward skips, and ambiguous multi-line collisions.
- For short-final utterances inside the recent-forward window, strong forward candidates above floor may satisfy forced-evidence without requiring the general token/char minima.
- Pixel `driveToLine` is fallback only when writer or block mapping is unavailable.
- WebSpeech `onend` while ASR session is active must auto-restart recognizer; explicit stop must not auto-restart.

### ASR Visual Authority and Recovery Invariants

- Pending packet decisions bind the exact pending owner, run/response identity, immutable serialized raw/assembled and capture lineage, original freshness, semantic/visual epochs, script/viewer/scroller/focus context, semantic anchor, candidate and geometry. New current-context packets invalidate old decisions before early returns; replay cannot refresh or repeat an attempt. Stale runs cannot replace current ownership.
- The narrow pending-packet exception permits only an already-local current/current-plus-one speakable candidate, with verified direct support or voice-backed multi-request lineage. Hash equality and source labels alone confer no authority. Unsupported/contradictory evidence freezes; no far candidate is clamped into permission. Negative pixels still require existing backward permission, and pocket-wall/terminal/focus guards remain mandatory.

- Semantic acceptance, visual selection, measured movement, and visual completion are distinct. The existing post-commit release record retains ephemeral completion ownership; evaluation never consumes it.
- Completion binds semantic/visual epochs, run/response/focus and script/scroller identity, accepted evidence, semantic line, and the exact canonical target. Stale authority is retired, not reported as success.
- Completion uses measured post-write pixels, including zero. Partial movement retains residual debt; no-progress and rejected writers retain valid pending work without another fallback attempt in the same pass. Only current-authoritative target satisfaction or a document-bound terminal outcome completes without movement.
- Qualified same-line accepted evidence may finalize local visual ownership without a new semantic commit. Existing safety, landing ownership, and immutable backward-decision checks still apply.
- Target-derived blockers remain tied to their originating context. Only proven canonical supersession may discard them; delegation/duplicate suppression is not evidence of movement. Finalized completion cannot be replayed into another write, protection arm, or success transition.

- Backward visual permission is an immutable, ephemeral candidate decision, not a generic allowance. Selection retains the exact source/writer, anchor, target pixels, evidence identity, semantic/response/run context, freshness, and viewer/script identity. Negative pixels require validation even when the candidate is labeled `hold`.
- A preserved forward pixel target without retained backward anchor identity cannot borrow the current semantic/visual anchor to become a backward candidate. Its forward behavior is unchanged; backward use must earn exact authority.
- Ordinary pullback, negative pocket-drift correction, and backward landing steps revalidate at the existing guarded actuator. Changed or superseded decisions are rejected, never retargeted; rejection does not arm a settle lock, consume a replacement, or alter semantic coverage. Only qualified fresh/local accepted evidence or fresh canonical committed proof may supersede an older anchor; raw matcher indices alone cannot.
- Landing ownership remains with the existing single-use RAF scheduler. Its frame/revision checks and the backward decision are cumulative requirements, not alternative authority. Corroborated rereads remain supported; semantic confirmation alone is not pixel permission. No backward authority is persisted.
- A landing callback must revalidate its captured authority immediately before the guarded canonical actuator. An obsolete callback cannot clear or complete its replacement. Unchanged reinforcement retains one pending frame; changed targets replace it. Each valid continuation remains bounded by existing marker geometry and document limits. Focus regain alone never resurrects a cancelled landing.
- ASR semantic cursor truth and ASR visual scroll target are separate concerns.
  - Semantic truth is owned by validated ASR commits.
  - Visual target correction is allowed only to keep the trusted semantic line readable near the marker.
- Visual recovery paths must never advance semantic cursor truth.
- Visual recovery paths must never use raw `matchBestIdx` as the scroll target.
- Visual recovery targets must be derived from trusted current/committed semantic line anchors.
- Visual recovery must be forward-only or protective-hold only unless an explicitly trusted rollback/reanchor reason applies.
- Visual recovery must be bounded to a small safe step, normally one line-height or a capped safe pixel delta.
- Visual recovery must stand down during:
  - noMatch/offscript
  - stopped/session mismatch
  - bridge lifecycle / pending bridge / bridge trap / reduced bridge context
  - contradiction
  - true visual silence
  - stale visual recovery evidence
  - focus-loss movement hold
- Recovery/protection diagnostics must prove why movement was allowed or blocked.

### ASR Bounded Visual Recovery Lanes

Allowed ASR-owned visual correction paths include:

- **One-shot pending-packet continuity**
  - Uses the existing actuator and guarded writer synchronously, without a lease, RAF chain, retry, or post-commit completion consumption. A new packet must qualify independently. Normal corroboration alone may transfer ownership to the existing confirmed-landing scheduler. Measure actual pixels, including zero; no progress is not completion.

- **Post-commit visual follow**
  - Uses the existing guarded actuator and residual pacing, never another RAF/recovery manager. Finality is checked before execution and ownership again after the writer; synchronous replacement cannot finalize newer work.
  - After a validated semantic commit, ASR may perform bounded visual follow to keep the committed/current line near the marker.
  - This does not create a new commit.
- **Post-release protection**
  - After a valid post-commit visual release, ASR may briefly preserve the accepted release target against lower competing authority targets.
- **Visual-debt flatline recovery**
  - When semantic indices are caught up or nearly caught up but geometry shows the trusted line is still far below the marker, ASR may apply a bounded visual correction toward the current/committed semantic anchor.
- **Lead-pressure visual-debt floor**
  - Lead-pressure capping remains globally active.
  - If a mature visual-debt case would otherwise be capped to zero movement, ASR may apply a narrow forward floor toward the current/committed semantic anchor.
- **Post-floor authority protection**
  - After a visual-debt floor is applied, ASR may briefly preserve the floored target against lower competing authority targets.
- **Post-floor pocket-wall protection**
  - During active post-floor protection, pocket-wall backward correction must not roll below the protected floor target while the same/compatible semantic line remains active and visual debt remains large.
- **Safe live pocket correction**
  - ASR may apply narrow local correction when the trusted current/committed line is visually outside the acceptable marker pocket and safety gates pass.
- **Bottom-drift / comfort corrections**
  - ASR may apply bounded reader-comfort correction when the trusted semantic line drifts materially outside the marker pocket near viewport bottom, without advancing semantic truth.

### ASR Diagnostic Contract

`ASR_PENDING_PACKET_CONTINUITY` distinguishes qualification, identity/provenance/locality rejection, replay/staleness, lost authority, measured movement, backward denial, and no progress. It is never evidence of a semantic commit or completed reanchor.

`ASR_POST_COMMIT_COMPLETION` distinguishes pending, ownership rejection, target authorization, measured movement, residual/no-progress, superseded blockers, stale authority, and one terminal completion. Target selection and attempted writes are not successful-motion evidence.

`ASR_BACKWARD_VISUAL_DECISION` reports rejection reason, writer, candidate, and semantic epoch. Existing actuator/landing diagnostics remain the evidence of actual movement; rejecting authority is not an actuator success or semantic transition.

Reanchor scheduling emits only landing-local `ASR_REANCHOR_FRAME` outcomes: scheduled, superseded, stale, applied, zero_movement, or actuator_no_progress. Existing scroll-limit settlement remains distinct. Movement bookkeeping uses the measured post-write position (including zero), and only actual pixel movement updates movement timestamps; these frames never create semantic commits or coverage.

ASR diagnostics are part of the runtime contract. New ASR movement/recovery paths must emit enough information to prove:

- which authority selected the target
- which semantic line anchor was used
- whether the target came from current/committed semantic truth rather than raw matcher output
- whether movement was forward, backward, or held
- whether the movement was bounded
- whether safety gates passed or rejected
- why a recovery/protection path applied or stood down
- current marker geometry:
  - markerY / markerOffset
  - host height
  - line height
  - current line viewport Y
  - matched/spoken line viewport Y
  - visual debt
  - marker error
- relevant freshness state:
  - visualRecoveryFresh
  - transcript freshness
  - final freshness
  - speech freshness
  - trueVisualSilence
- relevant ASR lifecycle blockers:
  - noMatch/offscript
  - stopped/session mismatch
  - bridge lifecycle
  - contradiction
  - focus loss

Current important ASR visual diagnostics include:

- `ASR_POST_COMMIT_VISUAL_FOLLOW_RELEASE`
- `ASR_POST_RELEASE_AUTHORITY_PROTECTED`
- `ASR_VISUAL_DEADLOCK_ESCAPE`
- `ASR_LEAD_PRESSURE_VISUAL_DEBT_FLOOR_EVALUATED`
- `ASR_LEAD_PRESSURE_VISUAL_DEBT_FLOOR_APPLIED`
- `ASR_POST_FLOOR_AUTHORITY_PROTECTED`
- `ASR_POST_FLOOR_POCKET_WALL_PROTECTED`
- `ASR_VISUAL_AUTHORITY_LEAD_PRESSURE_CAPPED`
- `ASR_POCKET_WALL_EVALUATED`
- `ASR_READER_COMFORT_NUDGE`
- `ASR_VISUAL_DEBT_CATCHUP_BLOCKED`
- `ASR_SAFE_LIVE_POCKET_CORRECTION_APPLIED`
- `ASR_PURSUE`
- `ASR_READER_LINE_MARKER_ERROR`

### 1.4 Hybrid Mode Invariants (Matcher Readiness)

In `scrollMode='hybrid'`:
- Hybrid matcher/runtime readiness must resolve from the same ASR block SSOT used by ASR driver (`asr-block-store` metadata + runtime readiness globals), and diagnostics should include `blocksReady`, `blockCount`, matcher source feed, and current script hash/sig.
- When speech activity is present but blocks are not yet ready (`backendReady && !blocksReady && speechHeardRecently`), Hybrid must enter a temporary blocks-not-ready hold lane.
- In that hold lane, no-match/off-script degradation is diagnostic-only (no hard off-script decay or hard-no-match gating), and velocity should remain in stable fallback/recovery behavior until blocks become ready.
- Hybrid speed setting unit is WPM (`wpmTarget` / `tp_baseline_wpm`); Hybrid base px/s is derived via runtime WPM conversion (`convertWpmToPxPerSec`) with a Hybrid-only calibration multiplier (`HYBRID_WPM_CAL_MULT`, default 2.0; optional override `tp_hybrid_wpm_cal_mult`), and timed/auto px/s is fallback seed only when no valid WPM source is available.
- Hybrid pre-clamp velocity math must apply finite guards and bounded per-multiplier caps (reactive/policy/assist/correction factors) before composition; capped/non-finite multipliers are dev-traced for root-cause attribution.
- Hybrid max velocity ceiling must be dynamic (`max(basePxps * K, ABS_MIN)` with policy-dependent `K`), so `max_clamp` remains a spike guard rather than the dominant steady-state limiter.
- Hybrid speech-presence ownership is activity-driven (recognizer/VAD traffic), not semantic match-driven (`noMatch`/low-sim must not be interpreted as silence).
- Hybrid speech-presence uses a cadence-safe hysteresis hold (short post-activity window) so brief gaps between words do not flip to silence.
- `tp:asr:silence` is structural telemetry and must not force immediate Hybrid pause/stop on receipt; pause/stop is grace-window/timer driven.
- While speech is present, off-script/no-match behavior must run the slow/decay lane (bounded reduced speed) rather than a hard stop.
- During active speech, sustained hard no-match (`hardNoMatch` beyond a short grace) must activate Hybrid off-script scaling/decay; hard no-match cannot remain semantic-noop.
- During active speech off-script decay, Hybrid velocity must keep a non-zero floor; hard stop is silence-grace owned only.
- `tp:asr:guard` is structural commit-suppression telemetry (`commit suppressed`), not semantic off-script truth; Hybrid/router must not map guard events directly to off-script evidence or decay.
- Matcher-unavailable fallback lanes must be neutral: emit `noMatch=true` with non-candidate index (`bestIdx<0`) and omit similarity (`sim`/`bestSim`) so Hybrid does not treat fallback as low-sim off-script evidence.
- Catch Up manual action in Hybrid must stay usable even when ASR manual-anchor adopt is pending: pending-adopt hard-block applies to ASR mode only; Hybrid may proceed and can fall back to visual marker index when ASR anchor index is unavailable.

---

## 2) Folder Map and Responsibilities

### `src/state/`
**App-wide SSOT state and persistence.**
- `src/state/app-store.ts`
  - defines storage keys for scroll prefs (timed speed, WPM target, hybrid attack/release/idle, step px, rehearsal prefs)
  - performs migration/normalization of stored modes
- `src/state/session.ts`
  - session-phase & ASR readiness/arming flags used to gate runtime behavior

**Rule:** state belongs here; other folders read/write via appStore only.

---

### `src/scroll/`
**Scroll engines and the engine routing layer.**
- `src/scroll/scroll-brain.ts`
  - canonical engine-mode union (currently the best "truth" location for mode vocabulary)
  - coordination logic for hybrid/timed/asr behavior (PLL/catchup, silence gating, etc.)
- `src/scroll/mode-router.ts`
  - maps engineMode -> which engines enable/disable
- `src/scroll/asr-mode.ts`, `src/scroll/asr-bridge.ts`
  - ASR-driven scrolling engine + event bridge (`tp:asr:*`)
- `src/scroll/wpm.ts`, `src/scroll/wpmSpeed.ts`, `src/scroll/wpm-bridge.ts`
  - WPM -> px/sec conversion and sidebar plumbing (`tp:wpm:change`)
- `src/scroll/step-scroll.ts`
  - discrete step scrolling; respects rehearsal clamp
- `src/scroll/rehearsal.ts`
  - clamp/guard behavior for rehearsal mode
- `src/scroll/scroll-control.ts`
  - core tick/RAF controller for continuous movement
- `src/scroll/scroller.ts`
  - canonical scroller resolver (`getScrollerEl('main'|'display')`)
  - `main` role resolves `main#viewer.viewer` then `#viewer`
  - all movement paths must reuse this resolver (no direct `document.scrollingElement` fallbacks)

**Rule:** This folder controls engines. It should not invent new mode unions outside canon.

---

### `src/features/scroll/`
**UI-to-engine glue layer (mode chips, router helpers, UI state).**
- `src/features/scroll/mode-router.ts`
  - currently defines a broader dialect including `auto` and `off`
- `src/features/scroll/mode-chip.ts`
  - UI control surface for selecting mode

**Rule:** Allowed to speak UI dialect, but must translate to canonical engine modes before touching SSOT.

---

### `src/features/kick/`
**Manual scroll nudge contract.**
- `src/features/kick/kick.ts`
  - Kick is manual movement and must not depend on motors or auto-intent.
  - Kick resolves scroller by viewer role (`main` vs `display`) before moving.
  - Kick path:
    - in `scrollMode='asr'`, Kick is manual forward assist (advance to next ASR block via writer seek)
    - prefer writer seek when block mapping is available
    - otherwise perform a small pixel nudge fallback
    - in `scrollMode='asr'`, Kick must also arm manual-anchor adoption around the assisted location so ASR waits for local evidence instead of staying pinned to the old cursor
  - Kick must be wired from typed bindings only (hotkeys + button).
  - Hotkey typing-target suppression may only block true typing surfaces (`input`, `textarea`, or contenteditable); actionable buttons (including `#recBtn`) must not suppress Kick.
  - Dev-only debug global is allowed; production global publish is forbidden.

---

### `src/ui/`
**UI rendering and user interactions.**
- `src/ui/scrollMode.ts`
  - UI-level ScrollMode union currently missing `auto/off`
- `src/ui/dom.ts`
  - UI utilities and (currently) some `getScrollMode` hooks

**Rule:** UI should not own SSOT. It asks SSOT what is true.

---

### `src/hud/`
**HUD / indicators and display widgets.**
- `src/hud/scroll-strip.ts`
  - ScrollMode union used for display strip

**Rule:** HUD reads state; it should not define "truth unions" that drift.

---

### `src/settings/`
**UI prefs not strictly "engine state."**
- `src/settings/uiPrefs.ts`
  - UI preference schema (ex: `hybridGate`)

---

### `src/speech/`
**Speech subsystems (ASR loader, speech hooks).**
- (varies)
- `src/features/speech-loader.ts`
  - tracks last scroll mode as observed and may react to mode changes
  - for `reason='blocks:scroll-mode'`, ASR index seeding is block-native:
    - resolve block cursor first
    - derive line cursor from block range
    - skip cue-only lines (`[pause]`, `[beat]`, `[reflective pause]`) to first speakable line in the block
  - ASR cursor/evidence domain is speakable-line based (rendered cue/tag/note-only lines remain visible but are excluded from match/cursor math)

---

### `src/profile/`
**User profile schema and persistence for cross-device settings.**
- `src/profile/profile-schema.ts`
  - profile scroll mode dialect: `timed | wpm | asr | hybrid | off`

**Rule:** profile is a dialect; must map into canonical engine modes.
**Hydrate rule:** profile hydration may not change runtime `scrollMode` unless ASR is already engaged or the user explicitly selected ASR in this session.
**Audit rule:** hydrate writes must be attributable (`withScrollModeWriter` metadata) so scroll-audit output identifies source.

---

### `src/index-app.ts`
**Primary runtime assembly + global bindings.**
- Defines `UiScrollMode`
- exports globals:
  - `window.setScrollMode(mode)`
  - `window.getScrollMode()`
  - `window.__tpUiScrollMode`
  - `window.__tpScrollMode = { setMode, getMode }`

**Rule:** This is the only approved publisher of the above window globals.
**Forbidden outside `src/index-app.ts`:**
- `window.setScrollMode = ...`
- `window.getScrollMode = ...`
- `window.__tpScrollMode = ...`
- `window.kick = ...` or `window.__tpKickScroll = ...` (allowed only as dev-only export path from `index-app.ts`)

---

### `src/index-hooks/*`
**Legacy hooks and compatibility shims.**
- `asr.ts`, `asr-legacy.ts` (+ compiled js copy)
  - contain their own `getScrollMode()` logic

**Rule:** Hooks must not become owners of truth. They may query via published globals.

---

## 3) Canonical Mode Translation Table

### UI dialect (`off | auto | timed | wpm | hybrid | asr | step | rehearsal`)
-> Canon engineMode:

- timed     -> timed
- wpm       -> wpm
- hybrid    -> hybrid
- asr       -> asr
- step      -> step
- rehearsal -> rehearsal
- auto      -> keep `scrollMode` (fallback `hybrid`) + `scrollEnabled=true`
- off       -> keep `scrollMode` + `scrollEnabled=false`

### Profile dialect (`timed | wpm | asr | hybrid | off`)
-> Canon engineMode:

- timed  -> timed
- wpm    -> wpm
- asr    -> asr
- hybrid -> hybrid
- off    -> keep `scrollMode` + `scrollEnabled=false`

---

## 4) Known Drift Risks (Current Reality)

These modules define different ScrollMode unions today:

- `src/scroll/scroll-brain.ts` (canon-like)
- `src/features/scroll/mode-router.ts` (includes `auto/off`)
- `src/ui/scrollMode.ts` (missing `auto/off`)
- `src/hud/scroll-strip.ts` (UI display union)
- `src/profile/profile-schema.ts` (profile dialect; missing step/rehearsal)

**Policy:** SSOT doc wins. Code must converge toward a single canonical union + adapters.

---

## 5) Work Plan Pointer

Primary modernization objective:
- Centralize mode types + adapters into one module (SSOT)
- Replace local unions with imported canonical types
- Ensure only `index-app.ts` publishes scroll-related window globals

Secondary modernization objective:
- Formalize ASR semantic/visual authority separation.
- Preserve semantic commit discipline while allowing bounded visual recovery.
- Keep visual recovery paths ASR-owned, safety-gated, diagnostic-rich, and non-semantic-advancing.
- Add session-level ASR run summaries so human-reader geometry metrics can be compared across runs.

See `scroll-mode-ssot.md` for detailed Phase 1A tasks.
See `docs/scroll-contract.md` for executable runtime boundaries and allowed/forbidden flows.

## Recording integration ownership

Local-finalization repair contract (November 26, 2026): a required mapped local
file close owns Core Stop completion. Artifact verification and existing cloud
commit/completion run as a separate background stage; an unresponsive cloud call
cannot retain local capture ownership. Cloud status is pending until resolved,
never manufactured as success. Each stage retains its captured authority,
strategy and media diagnostics; stale results must not relabel a newer take or
open a stale decision dialog. Failed local writes retain the existing explicit
retry and block another take. Deliberate cloud-only configuration retains its
existing canonical-completion requirements; no local receipt is invented.

Arm cleanup binds to the acquired API/stream identity. A replacement mic/camera
acquisition belongs to its new consumer and must survive both Disarm and failure
cleanup. Cleanup ownership never establishes readiness: current live mic/camera
state determines Core armed status, including after Stop and external closure.

Control/readiness contract (November 26, 2026): the upper-right OBS pill is
visible independently of the session summary and is rendered only by
`obs-status-bind` from authenticated connection state. Connection, arming and
confirmed capture are separate truths. `recording-arm-control` consumes registry
confirmation, never legacy `rec:state`, for active capture. Engine changes await
owned-resource cleanup and never arm the next engine implicitly. OBS arming and
selection must not request browser capture devices.

Toolbar and Settings expose the same manual Start/Stop commands, independently
of Auto-record. `recording-readiness` projects the current Auto-record preference,
arm snapshot, connection state, session refusal reason and persistent command
failure into both surfaces. Scrolling with Auto-record off does not capture;
revoking that preference during pre-roll cancels automatic capture on live.
These views do not grant capture authorization or own destination management.

Refinement contract (November 26, 2026): destination warning UI is a read-only
projection of the existing Hearth/Forge directory API. Mapping/grants remain in
the existing settings. Core Start is blocked until those requirements recover;
OBS bypasses the Core-only folder projection. Mapping notifications, storage
events and focus/visibility return refresh readiness without reloading a take.

OBS command confirmation observes RecordStateChanged before sending a command,
retains early events, and uses bounded status polling for Start as a fallback.
A successful StopRecord saved-path response is completion evidence; a subsequent
status RPC is not required. Uncertain capture retains Stop ownership separately
from confirmed-active truth. Local completion and cloud persistence have distinct
messages. Cloud feedback includes its take's output path for correlation; it
cannot undo a successful local Stop or relabel a newer take.

- `recorders-core.ts` owns the in-session selected recording engine and capture mode.
  `src/recording/recording-settings.ts` translates that selection for device ownership,
  pre-roll and command dispatch. The existing settings cache must preserve fields
  owned by the OBS configuration store and must never retain the OBS password.
- `src/recording/recorderRegistry.ts` owns active capture command routing and Stop
  ownership. Manual capture is independent of Auto-record. Automatic capture starts
  on the authorized live phase after pre-roll. No selected-engine failure starts a
  different engine. Core-specific session/speech event listeners must not bypass it.
- `adapters/obsBridge.js` owns the authenticated OBS connection. Socket-open events
  are insufficient: identification and a successful request establish readiness.
  Concurrent callers share the connection attempt; disarm invalidates stale attempts.
  `src/obs/obs-connection.ts` projects its events into `state/recorder-settings.ts`.
  Header/settings binders render that state, including newly mounted controls.
- OBS owns its capture devices and local output directory. Its StopRecord result
  confirms a stopped output and supplies its finalized local path. The existing
  `obs-finished-import.ts` separately handles authorized access/import to Tongs.
- Core owns its capture streams until MediaRecorder flushes its last chunk. Stop
  awaits finalization. `local-destination.ts` uses the existing Hearth/Nursery managed
  directory API, snapshots the authorized destination for the take, and writes and
  closes that file independently of cloud completion. No automatic Downloads fallback
  or second destination preference is introduced. A failed local write retains the
  encoded bytes for explicit retry; that in-memory recovery does not survive reload.
- Existing Tongs capture authority and approved-script gates remain mandatory.
  Local file success does not establish canonical recording completion or cloud
  persistence. See the dated PR #88 acceptance record under `docs/releases/`.
