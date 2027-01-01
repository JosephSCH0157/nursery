import { renderColorSteps } from "../../../hammer/src/editor/hammerColorGrade";
import { resolveActiveLookPreset, resolveActiveExposureAdjustment } from "../../../hammer/src/editor/hammerActiveLook";
import { overlaySamples } from "../../../hammer/src/visuals/model/hammerOverlayMotion";
import type { HammerVisualClip } from "../../../hammer/src/visuals/model/hammerVisualTypes";
import type { HammerCompositionV2 } from "../../../hammer/src/composition/hammerCompositionV2";
import type { HammerRenderPlanV1 } from "../../../hammer/src/composition/hammerRenderPlanV1";
import { createHash } from "node:crypto";

const frame = (seconds: number) => Math.round(seconds * 30);
type Clip = { start: number; end: number; offset: number; asset: number };
type Layer = Clip & { rect: number[]; order: number; cover: boolean; opacity?: number; samples?: ReturnType<typeof overlaySamples> };

// Compile only the committed plan. Browser paths, URLs and arbitrary filter strings
// are never forwarded to the native process.
export function buildBackgroundTimeline(composition: HammerCompositionV2, plan: HammerRenderPlanV1) {
  const clips: Clip[] = [];
  const layers: Layer[] = [];
  const assets: { id: string; hash: string; image: boolean }[] = [];
  let sourceHash = "";
  for (const op of plan.operations) {
    if (["audio", "audio_treatment", "background_effect"].includes(op.kind)) continue;
    if (!["video", "placement"].includes(op.kind) || op.source_sync_offset_sec)
      throw new Error("Unsupported background render operation: " + op.operation_id);
    const media = composition.source_media.find(m => m.media_id === (op.source_media_id ?? op.payload.source_media_id));
    if (!media || media.availability !== "available") throw new Error("Missing canonical video layer.");
    const hash = media.content_fingerprint.toLowerCase().replace(/^sha256:/, "");
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("Video layer has no verified SHA-256.");
    const start = frame(op.start_sec), end = frame(op.end_sec), offset = frame(op.source_start_sec ?? 0);
    if (!(start >= 0 && end > start && offset >= 0 && end <= 216000)
        || (op.source_end_sec != null && media.role !== "image" && Math.abs(frame(op.source_end_sec) - offset - (end - start)) > 1))
      throw new Error("Invalid or retimed video clip.");
    if (media.role === "program_video" && op.package_role === "program" && op.kind === "video") {
      if (sourceHash && sourceHash !== hash) throw new Error("Multiple presenter sources require separate registration.");
      sourceHash = hash;
      clips.push({ start, end, offset, asset: -1 });
      continue;
    }
    const id = media.canonical_asset_id;
    if (!id) throw new Error("Register this visual before rendering.");
    const image = media.role === "image";
    let asset = assets.findIndex(a => a.id === id && a.hash === hash && a.image === image);
    if (asset < 0) asset = assets.push({ id, hash, image }) - 1;
    const clip = { start, end, offset, asset };
    if (op.package_role === "intro" || op.package_role === "outro") clips.push(clip);
    else {
      if (!image && media.role !== "broll") throw new Error("Unsupported video layer.");
      const transform = op.payload.transform ?? op.payload;
      let rect = ["leftPct", "topPct", "widthPct", "heightPct"].map(k => (transform as Record<string,unknown>)[k]);
      if (rect.every(v => v === undefined) && op.kind === "video" && !image) rect = [0, 0, 100, 100];
      if (!rect.every(v => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100))
        throw new Error("Video placement requires a saved rectangle.");
      const saved = op.payload.saved_clip as HammerVisualClip | undefined;
      if (saved && (!Number.isFinite(saved.opacity) || saved.opacity < 0 || saved.opacity > 1))
        throw Error("Invalid layer opacity.");
      const motion = saved ? { opacity: saved.opacity, samples: overlaySamples(saved.animation.preset, end-start) } : {};
      layers.push({ ...clip, ...motion, rect: rect as number[], order: op.layer_index, cover: op.payload.fit === "cover" });
    }
  }
  if (!sourceHash || assets.length > 64 || clips.some((c,i) => c.start !== (clips[i-1]?.end ?? 0))
      || clips.at(-1)?.end !== frame(plan.duration_sec)
      || layers.some(l => !clips.some(c => c.asset === -1 && l.start >= c.start) || l.end > (clips.filter(c => c.asset === -1).at(-1)?.end ?? 0)))
    throw new Error("Video clips do not cover the committed program timeline.");
  const graph = composition.editorial_authority as unknown as Parameters<typeof resolveActiveLookPreset>[0];
  const color = renderColorSteps({lookPreset:resolveActiveLookPreset(graph),exposureAdjustment:resolveActiveExposureAdjustment(graph),
    whiteBalance:composition.color?.whiteBalance ?? 0,colorAmount:composition.color?.colorAmount ?? 0});
  return { color, clips, layers: layers.sort((a,b) => a.order-b.order), assets, sourceHash };
}

export function backgroundRenderBody(timeline: ReturnType<typeof buildBackgroundTimeline>, plan: Record<string, unknown>,
  source: Uint8Array, audio: Uint8Array, replacement: Uint8Array | null, visuals: Uint8Array[]) {
  const verify = (data: Uint8Array, hash: string) => {
    if (createHash("sha256").update(data).digest("hex") !== hash) throw new Error("Video input identity mismatch.");
  };
  verify(source, timeline.sourceHash);
  timeline.assets.forEach((a,i) => verify(visuals[i], a.hash));
  const parts = [source, audio, replacement ?? new Uint8Array(), ...visuals];
  const header = Buffer.from(JSON.stringify({ plan, timeline: { audioMix: "program", color: timeline.color, clips: timeline.clips, layers: timeline.layers,
    images: timeline.assets.map(a => a.image) }, lengths: parts.map(p => p.length) }));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(header.length);
  return [size, header, ...parts];
}
