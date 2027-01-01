import { cutTime, type WaveCut } from "../../../hammer/src/editor/hammerWaveformCuts";
import { renderColorSteps } from "../../../hammer/src/editor/hammerColorGrade";
import { resolveActiveLookPreset, resolveActiveExposureAdjustment } from "../../../hammer/src/editor/hammerActiveLook";
import { overlaySamples } from "../../../hammer/src/visuals/model/hammerOverlayMotion";
import type { HammerVisualClip } from "../../../hammer/src/visuals/model/hammerVisualTypes";
import type { HammerCompositionV2 } from "../../../hammer/src/composition/hammerCompositionV2";
import type { HammerRenderPlanV1 } from "../../../hammer/src/composition/hammerRenderPlanV1";
import { createHash } from "node:crypto";

const frame = (seconds: number) => Math.round(seconds * 30);
type Clip = { start: number; end: number; offset: number; asset: number };
type Layer = Clip & { skips?: {at:number;frames:number}[]; extension?: "hold" | "loop"; rect: number[]; order: number; cover: boolean; opacity?: number; samples?: ReturnType<typeof overlaySamples> };

// Compile only the committed plan. Browser paths, URLs and arbitrary filter strings
// are never forwarded to the native process.
export function buildBackgroundTimeline(composition: HammerCompositionV2, plan: HammerRenderPlanV1) {
  const clips: Clip[] = [];
  const layers: Layer[] = [];
  const assets: { id: string; hash: string; image: boolean }[] = [];
  let sourceHash = "";
  let dipCuts:WaveCut[] = [];
  for (const op of plan.operations) {
    if (["audio", "audio_treatment", "background_effect"].includes(op.kind)) continue;
    if (!["video", "placement"].includes(op.kind) || op.source_sync_offset_sec)
      throw new Error("Unsupported background render operation: " + op.operation_id);
    const media = composition.source_media.find(m => m.media_id === (op.source_media_id ?? op.payload.source_media_id));
    if (!media || media.availability !== "available") throw new Error("Missing canonical video layer.");
    const hash = media.content_fingerprint.toLowerCase().replace(/^sha256:/, "");
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("Video layer has no verified SHA-256.");
    const start = frame(op.start_sec), end = frame(op.end_sec), offset = frame(op.source_start_sec ?? 0);
    const saved = op.payload.saved_clip as HammerVisualClip | undefined;
    const extension = saved?.footage_extension;
    const skips = op.payload.frame_skips ?? [];
    if (!Array.isArray(skips) || skips.length>1000 || skips.some((s,i) =>
        !Number.isInteger(s?.at) || s.at <= (skips[i-1]?.at ?? -1) || s.at > end-start
        || !Number.isSafeInteger(s.frames) || s.frames <= 0)) throw Error("Invalid layer cuts.");
    const frames = end-start + skips.reduce((sum,s)=>sum+s.frames,0);
    if (skips.length && (!saved || saved.system_type || !["image","broll"].includes(media.role) || frames > 216000
        || Math.abs(frame(saved.end_sec-saved.start_sec)-frames)>1
        || (media.role==="broll" && !extension && (!media.duration_ms || frames > frame(media.duration_ms/1000)+1))))
      throw Error("Unverified overlay source interval.");
    if (extension && (media.role !== "broll" || !["hold","loop"].includes(extension) || offset !== 0
      || !media.duration_ms || !op.source_end_sec || Math.round(op.source_end_sec*1000) !== media.duration_ms
      || !saved || Math.round((saved.end_sec-saved.start_sec)*1000) <= media.duration_ms)) throw Error("Invalid footage extension.");
    if (!(start >= 0 && end > start && offset >= 0 && end <= 216000)
        || (!extension && op.source_end_sec != null && media.role !== "image" && Math.abs(frame(op.source_end_sec) - offset - (end - start)) > 1))
      throw new Error("Invalid or retimed video clip.");
    if (media.role === "program_video" && op.package_role === "program" && op.kind === "video") {
      if (sourceHash && sourceHash !== hash) throw new Error("Multiple presenter sources require separate registration.");
      const cuts = op.payload.dip_cuts;
      if (cuts !== undefined) {
        if (sourceHash || !Array.isArray(cuts) || cuts.length>1000 || cuts.some((c,i) =>
          !Number.isFinite(c?.startSec) || !Number.isFinite(c?.endSec) || c.startSec < (cuts[i-1]?.endSec ?? 0)
          || c.endSec <= c.startSec || c.endSec > (media.duration_ms ?? 0)/1000)) throw Error("Invalid dip timing.");
        dipCuts = cuts;
      }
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
      if (saved && (!Number.isFinite(saved.opacity) || saved.opacity < 0 || saved.opacity > 1))
        throw Error("Invalid layer opacity.");
      const motion = saved ? { opacity: saved.opacity, samples: overlaySamples(saved.animation.preset, frames) } : {};
      layers.push({ ...clip, ...(skips.length ? {skips} : {}), ...(extension ? {extension} : {}), ...motion, rect: rect as number[], order: op.layer_index, cover: op.payload.fit === "cover" });
    }
  }
  if (!sourceHash || assets.length > 64 || clips.some((c,i) => c.start !== (clips[i-1]?.end ?? 0))
      || clips.at(-1)?.end !== frame(plan.duration_sec)
      || layers.some(l => !clips.some(c => c.asset === -1 && l.start >= c.start) || l.end > (clips.filter(c => c.asset === -1).at(-1)?.end ?? 0)))
    throw new Error("Video clips do not cover the committed program timeline.");
  const graph = composition.editorial_authority as unknown as Parameters<typeof resolveActiveLookPreset>[0];
  const color = renderColorSteps({lookPreset:resolveActiveLookPreset(graph),exposureAdjustment:resolveActiveExposureAdjustment(graph),
    whiteBalance:composition.color?.whiteBalance ?? 0,colorAmount:composition.color?.colorAmount ?? 0});
  const first = clips.find(c => c.asset === -1)!.start;
  const last = clips.filter(c => c.asset === -1).at(-1)!.end;
  // Locate the actual incoming source on the pre-overlap program clock.
  // A join ends at a presenter split and must have a matching skipped head.
  const blends = (graph?.operations ?? []).flatMap(({lifecycle,instruction:i})=>{
    if (lifecycle!=="active" || i.type!=="crossfade") return [];
    const a = i.start_sec, b = i.end_sec, d = i.duration_sec;
    if (typeof a!=="number" || typeof b!=="number" || !Number.isFinite(a+b+d)
      || i.segment_id===i.next_segment_id || Math.abs(b-a-d)>.000001
      || !dipCuts.some(c=>c.startSec===b && Math.abs(c.endSec-b-d)<.000001)) throw Error("Unverified crossfade.");
    const outgoing = clips.find(c=>c.asset===-1 && Math.abs(c.end-first-frame(cutTime(b,dipCuts)))<=1);
    if (!outgoing) throw Error("Missing outgoing crossfade frames.");
    // Walk structural cuts backwards to recover the head of the incoming shot.
    let offset = b, limit = b+d;
    for (const op of [...graph!.operations].sort((x,y)=>y.sequence-x.sequence)) {
      const cut = op.instruction;
      if (op.lifecycle!=="active" || cut.type!=="ripple_delete") continue;
      if (offset>=cut.start_sec) {
        offset+=cut.end_sec-cut.start_sec;
        limit+=cut.end_sec-cut.start_sec;
      } else if (limit>cut.start_sec+.000001) throw Error("A cut interrupts the incoming crossfade.");
    }
    const media = composition.source_media.find(m=>m.role==="program_video");
    if (limit>(media?.duration_ms ?? 0)/1000+.000001) throw Error("Insufficient incoming frames.");
    // Count frames on the incoming source grid up to its resumed offset.
    // Anchor the overlap to the absolute end of the outgoing clip. Rounding
    // the intro and program separately can repeat a frame at the join.
    const start=outgoing.end-(frame(limit)-frame(offset));
    if (start<outgoing.start || outgoing.end-start<2) throw Error("Missing outgoing crossfade frames.");
    return [{start,end:outgoing.end,offset:frame(offset)}];
  }).sort((a,b)=>a.start-b.start);
  if (blends.some((b,i)=>i>0 && b.start<blends[i-1]!.end)) throw Error("Overlapping crossfade handles.");
  const dips = (graph?.operations ?? []).flatMap(({lifecycle,instruction:i})=>{
    if (lifecycle !== "active" || i.type !== "dip_to_black") return [];
    const start = first + frame(cutTime(i.start_sec,dipCuts)), end = first + frame(cutTime(i.end_sec,dipCuts));
    if (!(start >= first && end <= last && end-start >= 2)) throw Error("Check the dip-to-black frame range.");
    return [{start,end}];
  });
  return { color, ...(blends.length ? {blends}:{}), ...(dips.length ? {dips}:{}), clips, layers: layers.sort((a,b) => a.order-b.order), assets, sourceHash };
}

export function backgroundRenderBody(timeline: ReturnType<typeof buildBackgroundTimeline>, plan: Record<string, unknown>,
  source: Uint8Array, audio: Uint8Array, replacement: Uint8Array | null, visuals: Uint8Array[], deliveryHeight?: 720 | 1080) {
  const verify = (data: Uint8Array, hash: string) => {
    if (createHash("sha256").update(data).digest("hex") !== hash) throw new Error("Video input identity mismatch.");
  };
  verify(source, timeline.sourceHash);
  timeline.assets.forEach((a,i) => verify(visuals[i], a.hash));
  const parts = [source, audio, replacement ?? new Uint8Array(), ...visuals];
  const header = Buffer.from(JSON.stringify({ plan, deliveryHeight, timeline: { audioMix: "program", blends:timeline.blends, dips:timeline.dips, color: timeline.color, clips: timeline.clips, layers: timeline.layers,
    images: timeline.assets.map(a => a.image) }, lengths: parts.map(p => p.length) }));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(header.length);
  return [size, header, ...parts];
}
