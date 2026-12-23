import { applyHammerVoicePolishPreset, setHammerVoiceCleanupEnabled } from "../src/editor/hammerVoicePolish";
import { buildHammerExactDspFfmpegPlan } from "../src/editor/hammerStudioRackFfmpegPlan";
import assert from "node:assert/strict";
import test from "node:test";
import { buildHammerAudioDspPlan, buildHammerAudioRenderIdentity, canonicalHammerAudioJson } from "../src/editor/hammerAudioDspPlan";
import { createDefaultHammerStudioRackState } from "../src/editor/hammerStudioRack";
import { applyHammerStudioRackNativePreview, buildDeterministicReverbImpulse } from "../src/editor/hammerStudioRackNativePreview";
import { buildHammerExactAudioRenderReceipt, HAMMER_AUDIO_ALGORITHM_VERSIONS, validateHammerExactAudioReleaseReceipt } from "../src/editor/hammerExactAudioReceipt";

test("canonical DSP plan has locked order and stable normalized fingerprint", () => {
  const rack = createDefaultHammerStudioRackState(); rack.is_enabled = true; rack.modules.eq.is_enabled = true; rack.modules.eq.mid_gain_db = 0.30000000004;
  const first = buildHammerAudioDspPlan(rack); rack.modules.eq.mid_gain_db = 0.3; const second = buildHammerAudioDspPlan(rack);
  assert.equal(first.schemaVersion, "HammerAudioDspPlanV1");
  assert.deepEqual(first.operations.map((operation) => operation.order), [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
  assert.equal(first.dspFingerprint, second.dspFingerprint);
  assert.equal(canonicalHammerAudioJson({ b: 2, a: 1 }), '{"a":1,"b":2}');
});

test("render identity separates source and history from DSP intent", () => {
  const dsp = buildHammerAudioDspPlan(createDefaultHammerStudioRackState()).dspFingerprint;
  const a = buildHammerAudioRenderIdentity({ sourceIdentity: "source-a", timelineIdentity: "timeline", historyHead: "head", dspFingerprint: dsp });
  const b = buildHammerAudioRenderIdentity({ sourceIdentity: "source-b", timelineIdentity: "timeline", historyHead: "head", dspFingerprint: dsp });
  assert.equal(a.dspFingerprint, b.dspFingerprint); assert.notEqual(a.renderFingerprint, b.renderFingerprint);
});

test("exact receipt binds operation, loudness, artifact, and render identities", () => {
  const rack = createDefaultHammerStudioRackState(); rack.is_enabled = true; rack.voice_polish!.fixes.level_volume = true;
  const plan = buildHammerAudioDspPlan(rack); const identity = buildHammerAudioRenderIdentity({ sourceIdentity: "asset:source", timelineIdentity: "timeline:1", historyHead: "head:1", dspFingerprint: plan.dspFingerprint });
  const measurement = { integrated_lufs: -16.1, loudness_range_lu: 5, true_peak_dbtp: -1.7, threshold_lufs: -26, offset_lu: 0.1 };
  const receipt = buildHammerExactAudioRenderReceipt({ dspImplementationVersion: plan.implementationVersion, rendererVersion: identity.rendererVersion, algorithmVersions: HAMMER_AUDIO_ALGORITHM_VERSIONS, dspFingerprint: plan.dspFingerprint, renderIdentity: identity, operations: plan.operations.map((operation) => ({ id: operation.id, order: operation.order, state: operation.enabled ? "applied" as const : "bypassed" as const, detail: null })), ffmpegFilterPlan: "[0:a]loudnorm,alimiter[outa]", loudness: { status: "verified", target_lufs: -16, target_lra_lu: 7, true_peak_ceiling_dbtp: -1.5, first_pass: measurement, second_pass_parameters: { measured_I: -20, measured_TP: -4 }, verification: measurement, sample_peak_dbfs: -2 }, output: { canonicalAssetId: "asset:master", contentHash: "a".repeat(64), workpiecePath: "hammer/master.wav", mimeType: "audio/wav", durationMs: 1000, sampleRate: 48000, channels: 2 } });
  assert.equal(validateHammerExactAudioReleaseReceipt({ receipt, plan, renderIdentity: identity, canonicalAssetId: "asset:master", contentHash: "a".repeat(64) }).ok, true);
  assert.equal(validateHammerExactAudioReleaseReceipt({ receipt, plan, renderIdentity: buildHammerAudioRenderIdentity({ sourceIdentity: "asset:other", timelineIdentity: "timeline:1", historyHead: "head:1", dspFingerprint: plan.dspFingerprint }) }).reasons.some((reason) => reason.code === "exact_audio_render_identity_mismatch"), true);
  assert.throws(() => buildHammerExactAudioRenderReceipt({ ...receipt, loudness: { ...receipt.loudness, sample_peak_dbfs: Number.NaN } }));
});

test("deterministic reverb produces the same impulse for the same seed", () => {
  const makeContext = () => ({ sampleRate: 100, createBuffer: (channels: number, frames: number) => { const data = Array.from({ length: channels }, () => new Float32Array(frames)); return { numberOfChannels: channels, getChannelData: (channel: number) => data[channel]! }; } }) as unknown as BaseAudioContext;
  const first = buildDeterministicReverbImpulse(makeContext(), { decaySec: 0.1, seed: "stable" });
  const second = buildDeterministicReverbImpulse(makeContext(), { decaySec: 0.1, seed: "stable" });
  assert.deepEqual(Array.from(first.getChannelData(0)), Array.from(second.getChannelData(0)));
});

test("native preview creates one MediaElementSource and only reroutes downstream", () => {
  let sourceCreations = 0;
  const parameter = () => ({ value: 0, setValueAtTime(value: number) { this.value = value; } });
  const node = () => ({ connect() { return this; }, disconnect() {}, gain: parameter() });
  class MockContext {
    currentTime = 0; destination = node();
    createMediaElementSource() { sourceCreations += 1; return node(); }
    createGain() { return node(); }
    resume() { return Promise.resolve(); }
  }
  const previousWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { AudioContext: MockContext };
  try {
    const media = { addEventListener() {} } as unknown as HTMLMediaElement;
    const rack = createDefaultHammerStudioRackState();
    assert.equal(applyHammerStudioRackNativePreview(media, rack), true);
    assert.equal(applyHammerStudioRackNativePreview(media, rack), true);
    assert.equal(sourceCreations, 1);
  } finally { (globalThis as { window?: unknown }).window = previousWindow; }
});

test("cleanup, preset and advanced controls are independent and reversible", () => {
  const rack = createDefaultHammerStudioRackState();
  rack.is_enabled = true;
  const voice = applyHammerVoicePolishPreset(rack.voice_polish!, "clean_bright");
  voice.advanced.de_esser_strength = "high";
  const cleaned = setHammerVoiceCleanupEnabled(voice, true);
  assert.deepEqual(cleaned, { ...voice, voice_cleanup_enabled: true });
  assert.deepEqual(setHammerVoiceCleanupEnabled(cleaned, false), voice);
  assert.equal(applyHammerVoicePolishPreset(cleaned, "warm_full").voice_cleanup_enabled, true);
  const plan = buildHammerAudioDspPlan({ ...rack, voice_polish: cleaned });
  for (const id of ["de_esser", "noise_reduction", "highpass_cleanup"]) assert.ok(plan.operations.some(o => o.id === id && o.enabled));
});

test("manual EQ, gate, compressor, reverb and tube controls cannot leak through bypass", () => {
  const rack = createDefaultHammerStudioRackState();
  rack.is_enabled = true;
  rack.voice_polish = applyHammerVoicePolishPreset(rack.voice_polish!, "podcast_voice_balanced");
  const filters = () => buildHammerExactDspFfmpegPlan(buildHammerAudioDspPlan(rack)).preLoudnessFilters;
  const baseline = filters();
  rack.modules.eq.mid_gain_db = -8;
  rack.modules.compressor.ratio = 9;
  assert.deepEqual(filters(), baseline);
  for (const module of Object.values(rack.modules)) {
    module.is_enabled = true;
    assert.notDeepEqual(filters(), baseline);
    module.is_bypassed = true;
    assert.deepEqual(filters(), baseline);
  }
  rack.is_bypassed = true;
  assert.deepEqual(filters(), []);
});

test("all four presets differ before loudness normalization", () => {
  const rack = createDefaultHammerStudioRackState();
  rack.is_enabled = true;
  const presets = ["clean_bright", "warm_full", "podcast_voice_balanced", "broadcast_ready"] as const;
  const signatures = presets.map(id => {
    const voice = applyHammerVoicePolishPreset(rack.voice_polish!, id);
    const plan = buildHammerAudioDspPlan({ ...rack, voice_polish: voice });
    return buildHammerExactDspFfmpegPlan(plan).preLoudnessFilters.join(",");
  });
  assert.equal(new Set(signatures).size, 4);
});

test("published speech profiles preserve Balanced, keep the two natural contours distinct and honor manual controls", () => {
  const rack = createDefaultHammerStudioRackState();
  rack.is_enabled = true;
  const filters = () => buildHammerExactDspFfmpegPlan(buildHammerAudioDspPlan(rack)).preLoudnessFilters.join(",");
  rack.voice_polish = applyHammerVoicePolishPreset(rack.voice_polish!, "podcast_voice_balanced");
  assert.equal(filters(), "equalizer=f=320:t=q:w=1.1:g=-2.2,deesser=i=0.40:m=0.65:f=0.58:s=o,acompressor=threshold=0.125893:ratio=2.00:attack=18:release=200:makeup=1,volume=1dB,lowshelf=f=150:g=0,equalizer=f=3000:t=q:w=1:g=1.5,highshelf=f=8000:g=0.5");
  for (const id of ["warm_full", "clean_bright"] as const) {
    rack.voice_polish = applyHammerVoicePolishPreset(rack.voice_polish, id);
    const warm = id === "warm_full";
    assert.ok(filters().includes("agate=threshold=0.010:ratio=1.5:range=0.54:attack=3:release=200:detection=rms"));
    assert.ok(filters().includes("threshold=0.150000:ratio=1.55:attack=22:release=220"));
    assert.equal(filters().includes("equalizer=f=480"), warm);
    assert.ok(filters().includes("lowshelf=f=165:g=" + (warm ? 3.5 : 2)));
    const operations = buildHammerAudioDspPlan(rack).operations;
    assert.equal(operations.find(o => o.id === "de_esser")?.parameters.selective, !warm);
    assert.equal(operations.find(o => o.id === "loudness_normalization")?.parameters.static_gain, true);
    rack.modules.compressor.is_enabled = true;
    rack.modules.compressor.ratio = 3.25;
    assert.ok(filters().includes("ratio=3.25"));
    rack.modules.compressor.is_enabled = false;
    rack.voice_polish.fixes.remove_harsh_sibilance = false;
    assert.ok(!filters().includes("deesser"));
    rack.is_bypassed = true;
    assert.equal(filters(), "");
    rack.is_bypassed = false;
  }
});
