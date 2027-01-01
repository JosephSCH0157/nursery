import type { HammerPersistedAudioEdit } from "../persistence/hammerPersistenceContract";
import { getEffectiveCutRegions } from "./hammerAudioEditPlayback";
import type { HammerRenderAssemblyResult } from "./hammerRenderAssembly";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";

export type WaveCut = { startSec: number; endSec: number };
// A manual cut belongs to the program as it stood when the user made it.
// Rebase it in the same history mutation as a later structural delete.
export function rebaseWaveformEdit(edit: HammerPersistedAudioEdit | null, selections: readonly WaveCut[]) {
  if (!edit || !selections.length) return edit;
  return {...edit,operations:edit.operations.flatMap(op=>{
    if (op.id.startsWith("composition:transcript-delete-range:") || op.id.startsWith("cleanup:")) return [op];
    const start_sec = cutTime(op.start_sec,selections);
    const end_sec = cutTime(op.end_sec,selections);
    const id = op.id.startsWith("audio-cut:") ? "program:"+op.id : op.id;
    return end_sec > start_sec ? [{...op,id,start_sec,end_sec}] : [];
  })};
}

export function waveformCuts(edit: HammerPersistedAudioEdit | null | undefined, duration: number,
  graph: HammerEditorialAuthorityGraph | null) {
  if (!edit) return [];
  const ripples = graph?.operations.flatMap(o =>
    o.lifecycle === "active" && o.instruction.type === "ripple_delete" ? [o.instruction] : []) ?? [];
  // Transcript deletions also write an audio-edit mirror with optional seam padding.
  // A cleanup can have both structural and independent text cuts.
  const shifts = new Map<string,number>();
  const consumed = new Set<number>();
  const operations = edit.operations.filter(o => {
    if (!ripples.length) return true;
    if (o.id.startsWith("composition:transcript-delete-range:")) return false;
    if (!o.id.startsWith("cleanup:")) return true;
    const batch = o.id.slice(0,o.id.lastIndexOf(":"));
    const shift = o.id.endsWith(":0") ? 0 : shifts.get(batch) ?? 0;
    const index = ripples.findIndex((r,k) => !consumed.has(k) &&
      Math.abs(r.start_sec-o.start_sec+shift)<.0005 && Math.abs(r.end_sec-o.end_sec+shift)<.0005);
    if (index < 0) return true;
    consumed.add(index);
    shifts.set(batch,shift+o.end_sec-o.start_sec);
    return false;
  });
  return getEffectiveCutRegions({...edit,operations},duration);
}

export function cutTime(t:number, cuts:readonly WaveCut[]) {
  return Math.round((t-cuts.reduce((sum,c)=>sum+Math.max(0,Math.min(t,c.endSec)-c.startSec),0))*1e6)/1e6;
}

// Overlay motion and source playback both advance over the omitted frames.
// Use the compositor's absolute frame grid. A 150 ms cut can remove four
// or five frames depending on the bookend offset and the placement end.
export function overlaySkips(from:number,to:number,cuts:readonly WaveCut[],intro=0) {
  const skips: {at:number;frames:number}[] = [];
  const base = intro + cutTime(from,cuts);
  const frame = (time:number) => Math.round(time*30);
  const originalEnd = base + (to-from);
  const finalEnd = base + (cutTime(to,cuts)-cutTime(from,cuts));
  const total = frame(originalEnd)-frame(finalEnd);
  let removed = 0, skipped = 0;
  for (const cut of cuts) {
    const start = Math.max(from,cut.startSec), end = Math.min(to,cut.endSec);
    if (end<=start) continue;
    const at = Math.max(0,Math.min(frame(finalEnd),frame(base+(start-from-removed)))-frame(base));
    removed += end-start;
    const target = Math.abs(originalEnd-removed-finalEnd)<.0000001 ? total
      : Math.min(total,frame(originalEnd)-frame(originalEnd-removed));
    const frames = target-skipped;
    skipped = target;
    if (!frames) continue;
    const last = skips.at(-1);
    if (last && at===last.at) last.frames+=frames;
    else skips.push({at,frames});
  }
  return skips;
}

export function keptSpans(ranges: Array<{start:number;end:number}>,cuts:readonly WaveCut[]) {
  let cursor = 0;
  return ranges.flatMap(({start,end})=>{
    const at = cursor;
    cursor += end-start;
    let from = at;
    const spans = [];
    for (const c of cuts) {
      if (c.startSec >= cursor) break;
      if (c.endSec <= from) continue;
      if (c.startSec > from) spans.push({start:start+(from-at),end:start+(c.startSec-at),at:from});
      from = Math.min(cursor,c.endSec);
    }
    if (from < cursor) spans.push({start:start+(from-at),end,at:from});
    return spans;
  });
}

export function applyWaveformCuts(assembly: HammerRenderAssemblyResult, edit: HammerPersistedAudioEdit | null | undefined,
  graph: HammerEditorialAuthorityGraph) {
  const t = assembly.export_timeline;
  const primary = t.audio_layers.find(l=>l.kind==="primary_dialogue");
  if (!primary) return [];
  const cuts = waveformCuts(edit,primary.end_sec-primary.start_sec,graph);
  if (edit?.operations.some(o=>o.id.startsWith("audio-cut:"))
    && graph.operations.some(o=>o.lifecycle==="active" && o.instruction.type==="ripple_delete")) {
    t.ambiguousWaveform = true;
  }
  if (!cuts.length) return [];
  const at = (sec:number) => primary.start_sec + cutTime(sec-primary.start_sec,cuts);
  const project = <T extends {start_sec:number;end_sec:number}>(l:T) =>
    ({...l,start_sec:at(l.start_sec),end_sec:at(l.end_sec)});
  // Assembly is a new release projection. Never modify the saved graph.
  t.waveformCuts = cuts;
  t.final_duration_sec = at(t.final_duration_sec);
  t.final_duration_ms = Math.round(1000*t.final_duration_sec);
  t.caption_timing_map = t.caption_timing_map.map(project).filter(c=>c.end_sec>c.start_sec);
  t.visual_layers = t.visual_layers.map(project);
  t.transition_layers = t.transition_layers.map(project);
  t.audio_layers = t.audio_layers.map(project);
  // Descending source ranges stay valid when applied as sequential caption deletes.
  return [...cuts].reverse().map(c=>({start_sec:c.startSec,end_sec:c.endSec}));
}
