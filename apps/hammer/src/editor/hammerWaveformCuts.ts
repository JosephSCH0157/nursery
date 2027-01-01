import type { HammerPersistedAudioEdit } from "../persistence/hammerPersistenceContract";
import { getEffectiveCutRegions } from "./hammerAudioEditPlayback";
import type { HammerRenderAssemblyResult } from "./hammerRenderAssembly";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";

export type WaveCut = { startSec: number; endSec: number };
// A manual cut belongs to the program as it stood when the user made it.
// Rebase it in the same history mutation as a later structural delete.
export function rebaseWaveformEdit(edit: HammerPersistedAudioEdit | null, selections: readonly WaveCut[], prior?:HammerEditorialAuthorityGraph|null) {
  if (!edit || !selections.length) return edit;
  const hasPriorRipple=prior?.operations.some(o=>o.lifecycle==="active" && o.instruction.type==="ripple_delete");
  return {...edit,operations:edit.operations.flatMap(op=>{
    if (op.id.startsWith("composition:mirror:") || op.id.startsWith("composition:transcript-delete-range:")) return [op];
    const legacy = op.id.startsWith("cleanup:") || op.id.startsWith("audio-cut:");
    if (legacy && hasPriorRipple) return [op];
    const start_sec = cutTime(op.start_sec,selections);
    const end_sec = cutTime(op.end_sec,selections);
    const id = legacy ? "program:"+op.id : op.id;
    return end_sec > start_sec ? [{...op,id,start_sec,end_sec}] : [];
  })};
}

function independentEdits(edit: HammerPersistedAudioEdit | null | undefined,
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
    if (o.id.startsWith("composition:mirror:") || o.id.startsWith("composition:transcript-delete-range:")) return false;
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
  return operations;
}

export function waveformCuts(edit:HammerPersistedAudioEdit|null|undefined,duration:number,graph:HammerEditorialAuthorityGraph|null) {
  return getEffectiveCutRegions({version:"v1",operations:independentEdits(edit,graph)},duration);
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

type Segment = {segment_id:string;start_sec:number;end_sec:number};

// A join consumes two distinct handles, never the content of an omitted cut.
// The second handle plays over the first. Only its repeat is skipped.
export function crossfadePlan(graph:HammerEditorialAuthorityGraph|null, duration:number,
  manual:WaveCut[], segments?:readonly Segment[]) {
  const joins:WaveCut[] = [];
  const invalid = {valid:false, joins:[], cuts:manual};
  for (const {instruction:i,lifecycle} of graph?.operations ?? []) {
    if (lifecycle !== "active" || i.type !== "crossfade") continue;
    const startSec = i.start_sec, endSec = i.end_sec, d = i.duration_sec;
    if (typeof startSec !== "number" || typeof endSec !== "number" || !Number.isFinite(startSec+endSec+d)
        || startSec<0 || d<2/30 || Math.abs(endSec-startSec-d)>.000001 || endSec+d>duration+.000001
        || !i.segment_id || !i.next_segment_id || i.segment_id===i.next_segment_id
        || manual.some(c=>c.endSec>startSec && c.startSec<endSec+d)) return invalid;
    if (segments) {
      const left = segments.findIndex(s=>s.segment_id===i.segment_id);
      const a = segments[left], b = segments[left+1];
      if (!a || !b || b.segment_id!==i.next_segment_id || startSec<a.start_sec || Math.abs(a.end_sec-b.start_sec)>.000001
        || Math.abs(b.start_sec-endSec)>.000001 || b.end_sec<endSec+d-.000001) return invalid;
    }
    if (graph?.operations.some(({lifecycle,instruction:f})=>lifecycle==="active" &&
      (f.type==="fade_audio" || f.type==="dip_to_black") && f.start_sec<endSec+d && f.end_sec>endSec)) return invalid;
    joins.push({startSec,endSec});
  }
  joins.sort((a,b)=>a.startSec-b.startSec);
  const incoming = joins.map(j=>({startSec:j.endSec,endSec:Math.round((2*j.endSec-j.startSec)*1e6)/1e6}));
  if (joins.some((j,k)=>k>0 && incoming[k-1]!.endSec>j.startSec)) return invalid;
  return {valid:true, joins, cuts:joins.length ? [...manual,...incoming].sort((a,b)=>a.startSec-b.startSec) : manual};
}

export function applyWaveformCuts(assembly: HammerRenderAssemblyResult, edit: HammerPersistedAudioEdit | null | undefined,
  graph: HammerEditorialAuthorityGraph, segments?:readonly Segment[]) {
  const t = assembly.export_timeline;
  const primary = t.audio_layers.find(l=>l.kind==="primary_dialogue");
  if (!primary) return [];
  const duration = primary.end_sec-primary.start_sec;
  const manual = waveformCuts(edit,duration,graph);
  const {valid,joins,cuts} = crossfadePlan(graph,duration,manual,segments);
  if (!valid) t.invalidCrossfade = true;
  if (joins.length) {
    t.audioCuts = manual;
    t.crossfades = joins.map(j=>({startSec:cutTime(j.startSec,manual),endSec:cutTime(j.endSec,manual)}));
    t.sourceDucks = t.audio_layers.filter(l=>l.kind==="duck_region").map(l=>({...l,
      start_sec:primary.start_sec+cutTime(l.start_sec-primary.start_sec,manual),
      end_sec:primary.start_sec+cutTime(l.end_sec-primary.start_sec,manual)}));
  }
  if (independentEdits(edit,graph).some(o=>o.id.startsWith("audio-cut:") || o.id.startsWith("cleanup:"))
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
  // The incoming line is audible over the outgoing one. Preserve both.
  t.caption_timing_map = t.caption_timing_map.map(c=>{
    const mapped = project(c);
    const join = joins.find(j=>c.start_sec>=primary.start_sec+j.endSec && c.start_sec<primary.start_sec+2*j.endSec-j.startSec);
    if (!join) return mapped;
    const delta = at(primary.start_sec+join.startSec)-join.endSec-primary.start_sec;
    return {...mapped,start_sec:c.start_sec+delta,end_sec:c.end_sec<primary.start_sec+2*join.endSec-join.startSec ? c.end_sec+delta : mapped.end_sec};
  }).filter(c=>c.end_sec>c.start_sec).sort((a,b)=>a.start_sec-b.start_sec);
  t.visual_layers = t.visual_layers.map(project);
  t.transition_layers = t.transition_layers.map(project);
  t.audio_layers = t.audio_layers.map(project).filter(l=>l.kind!=="fade_audio" || l.end_sec>l.start_sec);
  t.transition_layers = t.transition_layers.filter(l=>l.kind!=="fade_audio" || l.end_sec>l.start_sec);
  // Descending source ranges stay valid when applied as sequential caption deletes.
  return [...cuts].reverse().map(c=>({start_sec:c.startSec,end_sec:c.endSec,
    ...(joins.some(j=>j.endSec===c.startSec)?{overlap:true}:{})}));
}
