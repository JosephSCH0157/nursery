import type { HammerStudioRackState } from "./hammerStudioRack";
import { buildHammerAudioDspPlan } from "./hammerAudioDspPlan";

export type HammerNativePreviewFilter =
  | { kind: "highpass"; frequency: number }
  | { kind: "peaking" | "lowshelf" | "highshelf"; frequency: number; q: number; gain: number }
  | { kind: "compressor" | "limiter"; threshold: number; ratio: number; attack: number; release: number }
  | { kind: "gate"; range: number; threshold: number; ratio: number; attack: number; release: number }
  | { kind: "gain"; gain: number }
  | { kind: "de_esser"; frequency: number; gain: number }
  | { kind: "noise_reduction"; amount: number }
  | { kind: "waveshaper"; amount: number }
  | { kind: "reverb"; mix: number; decaySec: number; predelayMs: number; seed: string };

function numberParam(parameters: Readonly<Record<string, string | number | boolean>>, key: string, fallback = 0): number {
  const value = parameters[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function buildHammerNativePreviewPlan(rack: HammerStudioRackState): HammerNativePreviewFilter[] {
  const filters: HammerNativePreviewFilter[] = [];
  for (const operation of buildHammerAudioDspPlan(rack).operations) {
    if (!operation.enabled || operation.bypassed) continue;
    const p = operation.parameters;
    switch (operation.id) {
      case "input_gain": filters.push({ kind: "gain", gain: 10 ** (numberParam(p, "gain_db") / 20) }); break;
      case "highpass_cleanup": filters.push({ kind: "highpass", frequency: numberParam(p, "frequency_hz", 80) }); break;
      case "noise_reduction": filters.push({ kind: "noise_reduction", amount: numberParam(p, "amount", 0.18) }); break;
      case "gate": filters.push({ kind: "gate", range: numberParam(p,"range_db",-10), threshold: numberParam(p, "threshold_db", -52), ratio: numberParam(p,"ratio",20), attack: numberParam(p, "attack_ms", 12) / 1000, release: numberParam(p, "release_ms", 220) / 1000 }); break;
      case "corrective_eq": filters.push({ kind: "peaking", frequency: numberParam(p, "frequency_hz", 320), q: numberParam(p, "q", 1.1), gain: numberParam(p, "gain_db", -2.7) }); if (p.second_gain_db) filters.push({kind: "peaking", frequency: 480, q: 1.2, gain: -1.2}); break;
      case "de_esser": filters.push({ kind: "de_esser", frequency: numberParam(p, "frequency_hz", 6500), gain: p.strength === "strong" || p.strength === "high" ? -4 : p.strength === "low" ? -1.5 : -2.5 }); break;
      case "compression_level": filters.push({ kind: "compressor", threshold: numberParam(p, "threshold_db", -22), ratio: numberParam(p, "ratio", 2), attack: numberParam(p, "attack_ms", 12) / 1000, release: numberParam(p, "release_ms", 160) / 1000 }, { kind: "gain", gain: 10 ** (numberParam(p, "makeup_gain_db") / 20) }); break;
      case "tonal_eq": filters.push(
        { kind: "lowshelf", frequency: numberParam(p, "low_hz", 120), q: 0.7, gain: numberParam(p, "low_gain_db") },
        { kind: "peaking", frequency: numberParam(p, "mid_hz", 3200), q: numberParam(p, "mid_q", 1), gain: numberParam(p, "mid_gain_db") },
        { kind: "highshelf", frequency: numberParam(p, "high_hz", 9800), q: 0.7, gain: numberParam(p, "high_gain_db") },
      ); break;
      case "tube_saturation": filters.push({ kind: "lowshelf", frequency: 180, q: 0.7, gain: numberParam(p, "warmth") * 2.5 }, { kind: "highshelf", frequency: 8000, q: 0.7, gain: numberParam(p, "air") * 2 }, { kind: "waveshaper", amount: numberParam(p, "amount") }); break;
      case "reverb": filters.push({ kind: "reverb", mix: numberParam(p, "mix"), decaySec: numberParam(p, "decay_sec", 0.55), predelayMs: numberParam(p, "predelay_ms", 12), seed: String(p.seed ?? "hammer-reverb") }); break;
      case "loudness_normalization": if (p.static_gain) break; filters.push({ kind: "compressor", threshold: -18, ratio: 1.6, attack: 0.02, release: 0.18 }, { kind: "gain", gain: numberParam(p, "target_lufs") === -16 ? 1.28 : 1.06 }); break;
      case "output_limiter": filters.push({ kind: "limiter", threshold: numberParam(p, "ceiling_dbfs", -1.5), ratio: 20, attack: 0.002, release: 0.08 }); break;
    }
  }
  return filters;
}

type NativePreviewGraph = { context: AudioContext; program: GainNode; source: MediaElementAudioSourceNode; beforeGain: GainNode; afterInput: GainNode; afterOutput: GainNode; master: GainNode; signature?: string; replaceableNodes: AudioNode[] };
const graphs = new WeakMap<HTMLMediaElement, NativePreviewGraph>();

export type HammerNativePreviewRuntime = Readonly<{
  attached: boolean;
  contextState: AudioContextState | null;
  destinationChannels: number | null;
}>;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const runtime = window as typeof window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? runtime.webkitAudioContext ?? null;
}

function seededUnit(seed: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i += 1) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  return () => { state += 0x6d2b79f5; let value = state; value = Math.imul(value ^ (value >>> 15), value | 1); value ^= value + Math.imul(value ^ (value >>> 7), value | 61); return ((value ^ (value >>> 14)) >>> 0) / 4294967296; };
}

export function buildDeterministicReverbImpulse(context: BaseAudioContext, args: { decaySec: number; seed: string }): AudioBuffer {
  const frames = Math.max(1, Math.round(context.sampleRate * Math.max(0.05, Math.min(4, args.decaySec))));
  const buffer = context.createBuffer(2, frames, context.sampleRate); const random = seededUnit(args.seed);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) { const data = buffer.getChannelData(channel); for (let index = 0; index < frames; index += 1) data[index] = ((random() * 2) - 1) * ((1 - (index / frames)) ** 2); }
  return buffer;
}

function createGraph(element: HTMLMediaElement, Context: typeof AudioContext): NativePreviewGraph {
  const context = new Context(); const source = context.createMediaElementSource(element); const beforeGain = context.createGain(); const afterInput = context.createGain(); const afterOutput = context.createGain(); const master = context.createGain();
  afterOutput.gain.value = 0;
  const program = context.createGain();
  source.connect(program); program.connect(beforeGain); beforeGain.connect(master); program.connect(afterInput); afterOutput.connect(master); master.connect(context.destination);
  return { context, program, source, beforeGain, afterInput, afterOutput, master, replaceableNodes: [] };
}

// Route both handles through the same live rack and comparison switch.
export function joinPreviewInput(primary:HTMLVideoElement, incoming:HTMLVideoElement) {
  const graph=graphs.get(primary);
  if (!graph) return null;
  const node=graph.context.createMediaElementSource(incoming);
  const gain=graph.context.createGain();
  gain.gain.value=0;
  node.connect(gain);
  gain.connect(graph.beforeGain);
  gain.connect(graph.afterInput);
  return {gain:gain.gain,release(){node.disconnect();gain.disconnect();}};
}

export function setPreviewProgramGain(primary:HTMLVideoElement, gain:number) {
  const graph=graphs.get(primary);
  if (!graph) return false;
  graph.program.gain.value=gain;
  return true;
}

export function inspectHammerStudioRackNativePreview(element: HTMLMediaElement | null): HammerNativePreviewRuntime {
  const graph = element ? graphs.get(element) : null;
  return Object.freeze({
    attached: Boolean(graph),
    contextState: graph?.context.state ?? null,
    destinationChannels: graph?.context.destination.channelCount ?? null,
  });
}

export function resumeHammerStudioRackNativePreview(element: HTMLMediaElement | null): Promise<void> | null {
  const graph = element ? graphs.get(element) : null;
  if (!graph || graph.context.state === "running") return null;
  return graph.context.resume();
}

function connectFilter(graph: NativePreviewGraph, tail: AudioNode, filter: HammerNativePreviewFilter): AudioNode {
  let node: AudioNode;
  if (filter.kind === "de_esser") {
    // Use high-band energy to control attenuation instead of permanently dulling the voice.
    const context = graph.context;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = filter.frequency;
    band.Q.value = 1.2;
    const detector = context.createWaveShaper();
    detector.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      filter.gain * Math.min(1, Math.max(0, (Math.abs(i / 2048 - 1) - 0.008) * 36)));
    const smooth = context.createBiquadFilter();
    smooth.type = "lowpass";
    smooth.frequency.value = 40;
    smooth.Q.value = -6;
    const cut = context.createBiquadFilter();
    cut.type = "peaking";
    cut.frequency.value = filter.frequency;
    cut.Q.value = 1.2;
    tail.connect(band).connect(detector).connect(smooth).connect(cut.gain);
    graph.replaceableNodes.push(band, detector, smooth);
    node = cut;
  } else if (filter.kind === "gate" || filter.kind === "noise_reduction") {
    // Side-chain envelope follower. Attenuate gaps, never compress loud speech as a gate.
    const context = graph.context;
    const sense = context.createGain();
    const floor = 10 ** ((filter.kind === "gate" ? filter.range : -Math.min(10, filter.amount * 33)) / 20);
    sense.gain.value = 10 ** (-(filter.kind === "gate" ? filter.threshold : -45) / 20);
    const rectify = context.createWaveShaper();
    const envelope = context.createBiquadFilter();
    envelope.type = "lowpass";
    envelope.frequency.value = 1 / (filter.kind === "gate" ? filter.attack + 0.003 : 0.012);
    envelope.Q.value = -6;
    const expand = context.createWaveShaper();
    const smooth = context.createBiquadFilter();
    smooth.type = "lowpass";
    smooth.frequency.value = 2 / (filter.kind === "gate" ? filter.release : 0.18);
    smooth.Q.value = -6;
    const gain = context.createGain();
    gain.gain.value = floor;
    rectify.curve = Float32Array.from({length: 1025}, (_, i) => Math.abs(i / 512 - 1));
    expand.curve = Float32Array.from({length: 1025}, (_, i) => (1 - floor) * Math.min(1, Math.max(0, (i / 512 - 1.15) * 2)));
    tail.connect(sense).connect(rectify).connect(envelope).connect(expand).connect(smooth).connect(gain.gain);
    graph.replaceableNodes.push(sense, rectify, envelope, expand, smooth);
    node = gain;
  }
  else if (filter.kind === "compressor" || filter.kind === "limiter") { const compressor = graph.context.createDynamicsCompressor(); compressor.threshold.value = filter.threshold; compressor.ratio.value = filter.ratio; compressor.attack.value = filter.attack; compressor.release.value = filter.release; node = compressor; }
  else if (filter.kind === "gain") { const gain = graph.context.createGain(); gain.gain.value = filter.gain; node = gain; }
  else if (filter.kind === "waveshaper") { const shaper = graph.context.createWaveShaper(); const amount = Math.max(0, Math.min(1, filter.amount)); const curve = new Float32Array(2048); for (let i = 0; i < curve.length; i += 1) { const x = ((i / (curve.length - 1)) * 2) - 1; curve[i] = Math.tanh(x * (1 + amount * 5)) / Math.tanh(1 + amount * 5); } shaper.curve = curve; shaper.oversample = "4x"; node = shaper; }
  else if (filter.kind === "reverb") { const merger = graph.context.createGain(); const dry = graph.context.createGain(); const wet = graph.context.createGain(); const delay = graph.context.createDelay(1); const convolver = graph.context.createConvolver(); dry.gain.value = 1 - filter.mix; wet.gain.value = filter.mix; delay.delayTime.value = filter.predelayMs / 1000; convolver.buffer = buildDeterministicReverbImpulse(graph.context, { decaySec: filter.decaySec, seed: filter.seed }); tail.connect(dry); dry.connect(merger); tail.connect(delay); delay.connect(convolver); convolver.connect(wet); wet.connect(merger); graph.replaceableNodes.push(dry, wet, delay, convolver, merger); return merger; }
  else {
    const eq = graph.context.createBiquadFilter();
    eq.type = filter.kind;
    if (!("frequency" in filter)) throw new Error("Missing filter frequency");
    eq.frequency.value = filter.frequency;
    if (filter.kind === "peaking") eq.Q.value = filter.q;
    if ("gain" in filter) eq.gain.value = filter.gain;
    node = eq;
  }
  tail.connect(node); graph.replaceableNodes.push(node); return node;
}

export function applyHammerStudioRackNativePreview(element: HTMLMediaElement | null, rack: HammerStudioRackState): boolean {
  if (!element) return false; const Context = getAudioContextConstructor(); if (!Context) return false;
  let graph = graphs.get(element); try { if (!graph) { graph = createGraph(element, Context); graphs.set(element, graph); } } catch { return false; }
  const filters = buildHammerNativePreviewPlan(rack);
  const signature = JSON.stringify(filters);
  if (graph.signature === signature) return true;
  try {
    graph.afterInput.disconnect();
    for (const node of graph.replaceableNodes) node.disconnect();
    graph.replaceableNodes = [];
    let tail: AudioNode = graph.afterInput;
    for (const filter of filters) tail = connectFilter(graph, tail, filter);
    tail.connect(graph.afterOutput);
    const after = filters.length > 0;
    if (graph.signature === undefined) {
      graph.beforeGain.gain.value = after ? 0 : 1;
      graph.afterOutput.gain.value = after ? 1 : 0;
    } else {
      graph.beforeGain.gain.setTargetAtTime(after ? 0 : 1, graph.context.currentTime, 0.008);
      graph.afterOutput.gain.setTargetAtTime(after ? 1 : 0, graph.context.currentTime, 0.008);
    }
    graph.signature = signature;
    return true;
  } catch {
    graph.signature = undefined;
    graph.beforeGain.gain.setTargetAtTime(1, graph.context.currentTime, 0.008);
    graph.afterOutput.gain.setTargetAtTime(0, graph.context.currentTime, 0.008);
    return false;
  }
}

export function watchHammerAudioContext(element: HTMLMediaElement, refresh: () => void) {
  const context = graphs.get(element)?.context;
  context?.addEventListener("statechange", refresh);
  return () => context?.removeEventListener("statechange", refresh);
}

export function monitorHammerExactAudio(element: HTMLMediaElement, buffer: AudioBuffer,
  segments: readonly { start_sec: number; end_sec: number }[], report: (active: boolean) => void) {
  const graph = graphs.get(element);
  if (!graph) return;
  const { context, afterOutput, master } = graph;
  const level = context.createGain();
  level.connect(master);
  let node: AudioBufferSourceNode | null = null;
  let origin = 0;
  let rate = 1;
  let waiting = false;
  const stop = () => {
    if (node) {
      node.stop();
      node.disconnect();
      node = null;
      afterOutput.gain.setTargetAtTime(1, context.currentTime, 0.006);
    }
    if (element.dataset) delete element.dataset.hammerExact;
    report(false);
  };
  const sync = () => {
    if (waiting || element.paused || element.seeking || element.muted || element.readyState < 2 || context.state !== "running") return stop();
    if (Math.abs(level.gain.value - element.volume) > 0.001) level.gain.setTargetAtTime(element.volume, context.currentTime, 0.004);
    let offset = 0;
    for (const segment of segments) {
      if (element.currentTime >= segment.start_sec && element.currentTime < segment.end_sec) {
        offset += element.currentTime - segment.start_sec;
        if (offset >= buffer.duration) return stop();
        if (node && rate === element.playbackRate && Math.abs(offset - (context.currentTime - origin) * rate) < 0.06) return;
        stop();
        const source = context.createBufferSource();
        source.buffer = buffer;
        rate = element.playbackRate;
        source.playbackRate.value = rate;
        source.connect(level);
        source.onended = () => { if (source === node) stop(); };
        origin = context.currentTime - offset / rate;
        source.start(0, offset);
        node = source;
        afterOutput.gain.setTargetAtTime(0, context.currentTime, 0.004);
        if (element.dataset) element.dataset.hammerExact="1";
        report(true);
        return;
      }
      offset += segment.end_sec - segment.start_sec;
    }
    stop();
  };
  const pause = () => { waiting = true; stop(); };
  const resume = () => { waiting = false; sync(); };
  const events = { seeking: pause, waiting: pause, playing: resume, seeked: resume, pause: stop, ended: stop,
    ratechange: sync, volumechange: sync, timeupdate: sync, emptied: pause };
  for (const [event, handler] of Object.entries(events)) element.addEventListener(event, handler);
  const clock = window.setInterval(sync, 40);
  sync();
  return () => {
    window.clearInterval(clock);
    level.disconnect();
    for (const [event, handler] of Object.entries(events)) element.removeEventListener(event, handler);
    stop();
  };
}
