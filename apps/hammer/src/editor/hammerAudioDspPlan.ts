import type { HammerStudioRackState } from "./hammerStudioRack";

export const HAMMER_AUDIO_DSP_SCHEMA_VERSION = "HammerAudioDspPlanV1" as const;
export const HAMMER_AUDIO_DSP_IMPLEMENTATION_VERSION = "hammer-audio-dsp.4" as const;
export const HAMMER_AUDIO_RENDERER_VERSION = "hammer-audio-ffmpeg.4" as const;

export type HammerAudioDspOperationId =
  | "input_gain" | "highpass_cleanup" | "noise_reduction" | "gate"
  | "corrective_eq" | "de_esser" | "compression_level" | "tonal_eq"
  | "tube_saturation" | "reverb" | "loudness_normalization" | "output_limiter";

export type HammerAudioDspOperationV1 = Readonly<{
  id: HammerAudioDspOperationId;
  order: number;
  enabled: boolean;
  bypassed: boolean;
  parameters: Readonly<Record<string, string | number | boolean>>;
  support: Readonly<{ live: "exact" | "approximate"; render: "exact" }>;
}>;

export type HammerAudioDspPlanV1 = Readonly<{
  schemaVersion: typeof HAMMER_AUDIO_DSP_SCHEMA_VERSION;
  implementationVersion: typeof HAMMER_AUDIO_DSP_IMPLEMENTATION_VERSION;
  operations: readonly HammerAudioDspOperationV1[];
  dspFingerprint: string;
}>;

export type HammerAudioRenderIdentityV1 = Readonly<{
  sourceIdentity: string;
  timelineIdentity: string;
  historyHead: string;
  dspFingerprint: string;
  rendererVersion: string;
  algorithmVersions: Readonly<Record<string, string>>;
  renderFingerprint: string;
}>;

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function rounded(value: number, places = 6): number {
  const factor = 10 ** places;
  return Math.round(finite(value) * factor) / factor;
}

function canonicalize(value: unknown): unknown {
  if (typeof value === "number") return rounded(value);
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, canonicalize(child)]));
  }
  return value;
}

export function canonicalHammerAudioJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

// Stable non-cryptographic content identity. Artifact authorization remains on
// the canonical Tongs identities; this fingerprint only detects semantic drift.
export function fingerprintHammerAudio(value: unknown): string {
  const bytes = new TextEncoder().encode(canonicalHammerAudioJson(value));
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

export function buildHammerAudioDspPlan(rack: HammerStudioRackState, exact?: { podcastMaster?: { normalization_lufs: number; limiter_ceiling_dbtp: number; noise_cleanup?: "off" | "light"; compression_amount?: "light" | "medium" } | null }): HammerAudioDspPlanV1 {
  const active = rack.is_enabled && !rack.is_bypassed;
  const voice = rack.voice_polish;
  const cleanup = active && voice?.voice_cleanup_enabled === true;
  const fixes = voice?.fixes;
  const preset = voice?.preset_id ?? null;
  // A separately approved master pass still applies when the independent rack is bypassed.
  const isMasterStage = (id: HammerAudioDspOperationId) => Boolean(exact?.podcastMaster)
    && ["noise_reduction", "compression_level", "loudness_normalization", "output_limiter"].includes(id);
  const op = (id: HammerAudioDspOperationId, order: number, enabled: boolean, parameters: Record<string, string | number | boolean>, live: "exact" | "approximate" = "exact"): HammerAudioDspOperationV1 => Object.freeze({
    id, order, enabled: enabled && (active || isMasterStage(id)), bypassed: !active && !isMasterStage(id), parameters: Object.freeze(canonicalize(parameters) as Record<string, string | number | boolean>), support: Object.freeze({ live, render: "exact" as const }),
  });
  const { compressor, eq, tubeMicCharacter } = rack.modules;
  const manualCompression = compressor.is_enabled && !compressor.is_bypassed;
  const manualEq = eq.is_enabled && !eq.is_bypassed;
  const broadcast = preset === "broadcast_ready";
  const warm = preset === "warm_full";
  const bright = preset === "clean_bright";
  const clarity = fixes?.enhance_voice_clarity === true;
  const master = exact?.podcastMaster;
  const natural = warm || bright;
  const expansion = natural && !cleanup && !master && !(rack.modules.gate.is_enabled && !rack.modules.gate.is_bypassed);
  const compressorSettings = master
    ? { threshold_db: master.compression_amount === "medium" ? -21 : -18, ratio: master.compression_amount === "medium" ? 3 : 2, attack_ms: 20, release_ms: 250, makeup_gain_db: 0 }
    : manualCompression
      ? { threshold_db: compressor.threshold_db, ratio: compressor.ratio, attack_ms: compressor.attack_ms, release_ms: compressor.release_ms, makeup_gain_db: compressor.makeup_gain_db }
      : natural ? { threshold_db: 20 * Math.log10(0.15), ratio: 1.55, attack_ms: 22, release_ms: 220, makeup_gain_db: 0 }
      : { threshold_db: broadcast ? -23 : -18, ratio: broadcast ? 3 : 2, attack_ms: broadcast ? 8 : 18, release_ms: 200, makeup_gain_db: 1 };
  const profile = voice?.advanced.eq_profile;
  const operations: HammerAudioDspOperationV1[] = [
    op("input_gain", 10, false, { gain_db: 0 }),
    op("highpass_cleanup", 20, cleanup || natural, { frequency_hz: cleanup ? 80 : 68 }),
    op("noise_reduction", 30, cleanup || exact?.podcastMaster?.noise_cleanup === "light", { amount: exact?.podcastMaster?.noise_cleanup === "light" ? 0.25 : 0.18 }, "approximate"),
    op("gate", 40, expansion || (rack.modules.gate.is_enabled && !rack.modules.gate.is_bypassed), expansion ? { speech_expansion: true, threshold_db: -40, range_db: 20 * Math.log10(.54), attack_ms: 3, release_ms: 200, ratio: 1.5 } : { threshold_db: rack.modules.gate.threshold_db, range_db: rack.modules.gate.range_db, attack_ms: rack.modules.gate.attack_ms, release_ms: rack.modules.gate.release_ms }, "approximate"),
    op("corrective_eq", 50, fixes?.reduce_room_boxiness === true, { frequency_hz: 320, q: 1.1, gain_db: broadcast ? -3.2 : warm ? -1.6 : -2.2, ...(warm ? { second_gain_db: -1.2 } : {}) }),
    op("de_esser", 60, fixes?.remove_harsh_sibilance === true, { strength: bright && voice?.advanced.de_esser_strength === "high" ? "strong" : voice?.advanced.de_esser_strength ?? "medium", frequency_hz: 6500, selective: voice?.advanced.de_esser_strength === "high" || (bright && voice?.advanced.de_esser_strength === "medium") }, "approximate"),
    op("compression_level", 70, Boolean(master) || cleanup || fixes?.level_volume === true || manualCompression, compressorSettings, "approximate"),
    op("tonal_eq", 80, clarity || warm || manualEq || profile === "bright", {
      low_hz: manualEq ? eq.low_shelf_hz : natural ? 165 : 150,
      low_gain_db: (manualEq ? eq.low_shelf_gain_db : 0) + (warm ? 3.5 : bright ? 2 : 0),
      mid_hz: manualEq ? eq.mid_hz : 3000,
      mid_gain_db: (manualEq ? eq.mid_gain_db : 0) + (clarity ? warm ? 1 : broadcast ? 2.5 : 1.5 : 0),
      mid_q: manualEq ? eq.mid_q : 1,
      high_hz: manualEq ? eq.high_shelf_hz : 8000,
      high_gain_db: (manualEq ? eq.high_shelf_gain_db : 0) + (profile === "bright" ? 3 : profile === "flat" ? 0 : warm ? -0.6 : bright ? 0 : 0.5),
    }),
    op("tube_saturation", 90, rack.modules.tubeMicCharacter.is_enabled && !rack.modules.tubeMicCharacter.is_bypassed, { amount: rack.modules.tubeMicCharacter.amount, air: rack.modules.tubeMicCharacter.air, warmth: rack.modules.tubeMicCharacter.warmth }, "approximate"),
    op("reverb", 100, rack.modules.reverb.is_enabled && !rack.modules.reverb.is_bypassed, { mix: rack.modules.reverb.mix, decay_sec: rack.modules.reverb.decay_sec, predelay_ms: rack.modules.reverb.predelay_ms, seed: fingerprintHammerAudio({ decay: rack.modules.reverb.decay_sec, predelay: rack.modules.reverb.predelay_ms, version: HAMMER_AUDIO_DSP_IMPLEMENTATION_VERSION }) }, "approximate"),
    op("loudness_normalization", 110, Boolean(exact?.podcastMaster) || cleanup || fixes?.level_volume === true, { static_gain: natural && !master && !cleanup, target_lufs: exact?.podcastMaster?.normalization_lufs ?? (cleanup || preset === "broadcast_ready" ? -16 : -18), lra: exact?.podcastMaster ? 11 : cleanup ? 11 : 7, true_peak_dbtp: exact?.podcastMaster?.limiter_ceiling_dbtp ?? -1.5 }, "approximate"),
    op("output_limiter", 120, Boolean(exact?.podcastMaster) || cleanup || fixes?.level_volume === true || (tubeMicCharacter.is_enabled && !tubeMicCharacter.is_bypassed), { ceiling_dbfs: exact?.podcastMaster?.limiter_ceiling_dbtp ?? (natural && !cleanup ? 20 * Math.log10(.80) : -1.5) }, "approximate"),
  ];
  const seed = { schemaVersion: HAMMER_AUDIO_DSP_SCHEMA_VERSION, implementationVersion: HAMMER_AUDIO_DSP_IMPLEMENTATION_VERSION, operations };
  return Object.freeze({ ...seed, operations: Object.freeze(operations), dspFingerprint: fingerprintHammerAudio(seed) });
}

export function buildHammerAudioRenderIdentity(args: { sourceIdentity: string; timelineIdentity: string; historyHead: string; dspFingerprint: string; rendererVersion?: string; algorithmVersions?: Record<string, string> }): HammerAudioRenderIdentityV1 {
  const seed = { sourceIdentity: args.sourceIdentity, timelineIdentity: args.timelineIdentity, historyHead: args.historyHead, dspFingerprint: args.dspFingerprint, rendererVersion: args.rendererVersion ?? HAMMER_AUDIO_RENDERER_VERSION, algorithmVersions: args.algorithmVersions ?? { dsp: HAMMER_AUDIO_DSP_IMPLEMENTATION_VERSION, ffmpeg_filter_plan: "ffmpeg-filter-plan.4", loudness: "ffmpeg-loudnorm-two-pass.1", sample_limiter: "ffmpeg-alimiter.1" } };
  return Object.freeze({ ...seed, algorithmVersions: Object.freeze(seed.algorithmVersions), renderFingerprint: fingerprintHammerAudio(seed) });
}
