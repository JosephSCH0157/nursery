import { invalidJoin } from "./hammerAudioReadiness";
import { keptSpans } from "./hammerWaveformCuts";
import { presenterRanges } from "./hammerBackgroundProjection";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import type { MediaRef } from "../../../../packages/contracts/hammer/media-resolver.contract";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";
import type { HammerMediaBackboneRuntimeSummary } from "../media/hammerMediaBackbone";
import { executeDialogueAudioRenderWithBackend, type HammerDialogueRenderExecutionResult } from "./hammerAudioProcessingBackend";
import type { HammerRenderAssemblyResult } from "./hammerRenderAssembly";
import type { HammerStudioRackState } from "./hammerStudioRack";
import { canonicalHammerAudioJson, HAMMER_AUDIO_RENDERER_VERSION, buildHammerAudioDspPlan, buildHammerAudioRenderIdentity } from "./hammerAudioDspPlan";

async function sha256Json(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export { canRenderProgramAudio } from "./hammerAudioReadiness";

// A transcript annotates the recording. Silence, music beds and non-speech
// intervals remain in the program unless the edit removes them.
export function buildProgramSegments(segments: HammerTranscriptSegment[], renderAssembly: HammerRenderAssemblyResult,
  graph: HammerEditorialAuthorityGraph | null, durationMs: number | undefined) {
  if (renderAssembly.export_timeline.ambiguousWaveform) throw Error("Review the historical manual cut and ripple order before exporting.");
  const t = renderAssembly.export_timeline;
  const overlaps = t.crossfades ?? [];
  if (invalidJoin(t) || (graph?.operations.filter(op=>op.lifecycle==="active" && op.instruction.type==="crossfade").length ?? 0)!==overlaps.length)
    throw Error("Review the crossfade before export. Both source ranges must be known to mix the transition.");
  const layers = renderAssembly.export_timeline.audio_layers;
  const primary = layers.find(layer => layer.kind === "primary_dialogue");
  const ducks = t.sourceDucks ?? layers.filter(layer => layer.kind === "duck_region");
  if (!primary || !durationMs || durationMs <= 0) throw Error("Verify the recording length before exporting audio.");
  if (layers.some(l => l.posture !== "authoritative"))
    throw Error("This audio treatment needs a matching final renderer.");
  const ranges = graph ? presenterRanges(durationMs / 1000, graph) : [{start:0,end:durationMs/1000}];
  let cursor = primary.start_sec;
  const output = keptSpans(ranges,t.audioCuts ?? t.waveformCuts ?? []).flatMap(({start,end,at}, index) => {
    const shift = cursor - start;
    cursor += end - start;
    // Transcript edits are on the rippled program clock, before packaging.
    const sourceTime = (t:number) => Math.round((t + start - at) * 1e6) / 1e6;
    const points = new Set([start,end]);
    const add = (s: number) => {
      const point = Math.round(s * 1e6) / 1e6;
      if (point - start > 1e-7 && end - point > 1e-7) points.add(point);
    };
    for (const s of segments) {
      if (s.is_disabled || s.gain_db) { add(sourceTime(s.start_sec)); add(sourceTime(s.end_sec)); }
    }
    for (const duck of ducks) { add(duck.start_sec - shift); add(duck.end_sec - shift); }
    const sorted = [...points].sort((a,b) => a-b);
    return sorted.slice(1).map((to,i) => {
      const from = sorted[i]!;
      const active = segments.filter(s => sourceTime(s.start_sec) < to && sourceTime(s.end_sec) > from);
      const gain = active.reduce((sum,s) => sum + Number(s.gain_db ?? 0), 0);
      const midpoint = (from + to) / 2 + shift;
      const duck = ducks.reduce((sum,d) => midpoint >= d.start_sec && midpoint < d.end_sec
        ? sum + Number(d.meta?.duck_gain_db ?? 0) : sum, 0);
      return {segment_id: `program:${index}:${i}`,start_sec:from,end_sec:to,
        is_muted:active.some(s => !!s.is_disabled),gain_db:gain+duck};
    });
  });
  if (!output.length || Math.abs(cursor - primary.end_sec - overlaps.reduce((s,j)=>s+j.endSec-j.startSec,0)) > 0.001)
    throw Error("Audio and video program ranges disagree. Check the saved edit.");
  return output;
}

export async function executeHammerFinalAudioRender(args: {
  workspaceId: string; workpieceId: string; recordingRevisionId: string | null; timelineRevision: string | null;
  mediaRef: MediaRef | null; preferredPlayback: { kind: "raw" | "polished" | "none"; local_relpath: string | null; workpiece_path: string | null; mime_type: string | null };
  playbackLocalRootAbs: string | null; transcriptSegments: HammerTranscriptSegment[]; studioRack: HammerStudioRackState;
  bookends?: import("../lib/hammerAudioBookends").Bookend[];
  canonicalGraph: HammerEditorialAuthorityGraph | null; renderAssembly: HammerRenderAssemblyResult; runtimeSummary: HammerMediaBackboneRuntimeSummary;
}): Promise<HammerDialogueRenderExecutionResult> {
  if (!args.mediaRef) {
    return {
      status: "skipped",
      requestedBackend: args.studioRack.backend_preference,
      resolvedBackend: "native",
      mode: "render",
      message: "No canonical source media is attached to this workpiece. Studio Rack render was skipped.",
      outputLocalRelpath: null,
      outputWorkpiecePath: null,
      outputMimeType: null,
      outputDurationMs: null,
      rawResponse: null,
      exactAudioReceipt: null,
    };
  }
  if (!args.recordingRevisionId) {
    throw new Error("Final audio rendering requires the canonical recording revision.");
  }
  const timelineSegments = buildProgramSegments(args.transcriptSegments, args.renderAssembly, args.canonicalGraph, args.mediaRef.duration_ms);
  const layers = args.renderAssembly.export_timeline.audio_layers;
  const offset = layers.find(l=>l.kind==="primary_dialogue")!.start_sec;
  const fades = layers.filter(l=>l.kind==="fade_audio").map(l=>({
    start:Math.round(1000*(l.start_sec-offset))/1000,end:Math.round(1000*(l.end_sec-offset))/1000,
    curve:l.meta?.fade_curve ?? "linear" as const,
  }));
  const compositionRevision = Math.max(1, args.canonicalGraph?.graph_version ?? 1);
  const compositionFingerprint = await sha256Json({ recording_revision_id: args.recordingRevisionId, timeline_revision: args.timelineRevision, transcript_segments: args.transcriptSegments, studio_rack: args.studioRack, editorial_authority: args.canonicalGraph, render_assembly: args.renderAssembly.export_timeline });
  const renderPlanFingerprint = await sha256Json({ bookends: args.bookends, renderer_version: HAMMER_AUDIO_RENDERER_VERSION, composition_fingerprint: compositionFingerprint, timeline_segments: timelineSegments, rack: args.studioRack, audio_layers: args.renderAssembly.export_timeline.audio_layers });
  const renderJobId = `hammer-audio:${renderPlanFingerprint}`;
  const operationFingerprint = await sha256Json({ render_job_id: renderJobId, composition_fingerprint: compositionFingerprint, render_plan_fingerprint: renderPlanFingerprint });
  const masterOperation = args.canonicalGraph?.operations.find((candidate) => candidate.lifecycle === "active" && candidate.instruction.type === "podcast_master_pass");
  const podcastMaster = masterOperation?.instruction.type === "podcast_master_pass" ? { noise_cleanup: masterOperation.instruction.noise_cleanup, normalization_lufs: masterOperation.instruction.normalization_lufs, compression_amount: masterOperation.instruction.compression_amount, limiter_ceiling_dbtp: masterOperation.instruction.limiter_ceiling_dbtp } : null;
  const dspPlan = buildHammerAudioDspPlan(args.studioRack, { podcastMaster });
  const renderIdentity = buildHammerAudioRenderIdentity({ sourceIdentity: args.recordingRevisionId, timelineIdentity: renderPlanFingerprint, historyHead: args.timelineRevision ?? compositionFingerprint, dspFingerprint: dspPlan.dspFingerprint });
  const polished = args.preferredPlayback.kind === "polished";
  const result = await executeDialogueAudioRenderWithBackend({
    workspaceId: args.workspaceId, workpieceId: args.workpieceId, mediaKind: args.mediaRef.kind,
    timelineSegments: timelineSegments, rackState: { ...args.studioRack, backend_preference: "ffmpeg" },
    sourceSha256: polished ? null : args.mediaRef.sha256,
    localRootAbs: args.bookends || polished && !args.preferredPlayback.local_relpath ? null : args.playbackLocalRootAbs, localRelpath: polished ? args.preferredPlayback.local_relpath : (args.mediaRef.local_relpath ?? null),
    canonicalWorkpiecePath: polished ? args.preferredPlayback.workpiece_path : args.mediaRef.local_relpath,
    mimeType: polished ? args.preferredPlayback.mime_type : null, runtimeSummary: args.runtimeSummary, renderPurpose: "final",
    crossfades: args.renderAssembly.export_timeline.crossfades,
    fades: fades.length ? fades : undefined, bookends: args.bookends,
    finalAudioIdentity: { recording_revision_id: args.recordingRevisionId, composition_revision: compositionRevision, composition_fingerprint: compositionFingerprint, render_job_id: renderJobId, render_plan_fingerprint: renderPlanFingerprint, operation_fingerprint: operationFingerprint, renderer_version: renderIdentity.rendererVersion, output_profile_id: "hammer-audio-master-wav-v1" },
    podcastMaster, renderIdentity,
  });
  if (result.exactAudioReceipt && canonicalHammerAudioJson(result.exactAudioReceipt.renderIdentity) !== canonicalHammerAudioJson(renderIdentity))
    throw new Error("The audio receipt belongs to a different recording, timeline or mix.");
  return result;
}
