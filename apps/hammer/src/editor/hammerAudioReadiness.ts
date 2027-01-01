import type { HammerRenderAssemblyResult } from "./hammerRenderAssembly";

export function invalidJoin(t:HammerRenderAssemblyResult["export_timeline"]) {
  return t.invalidCrossfade || (t.transition_layers?.filter(l=>l.kind==="crossfade").length ?? 0)!==(t.crossfades?.length ?? 0);
}

const visualFindings = new Set([
  "bound_attention_video","unresolved_broll_intent","broll_timeline_clip_without_operation",
  "broll_operation_without_timeline_clip","broll_duplicate_operation_projection","broll_wrong_operation_type",
  "broll_unresolved_operation_has_clip","broll_asset_binding_mismatch","broll_timing_mismatch",
  "broll_anchor_mismatch","broll_stale_projection",
]);
const visualOps = new Set(["insert_broll", "overlay_graphic", "apply_look", "apply_exposure", "apply_background_effect", "dip_to_black"]);

export function onlyVisualFailures(assembly: HammerRenderAssemblyResult) {
  const timeline = assembly.export_timeline;
  const unsupported = timeline.unsupported_or_degraded_ops;
  return Boolean(unsupported?.length) && unsupported.every(op => visualOps.has(op.type))
    && timeline.audio_layers?.every(l => l.posture === "authoritative")
    && !invalidJoin(timeline);
}

export function visualReason(assembly: HammerRenderAssemblyResult, reason: {code:string;operationId?:string|null}) {
  if (visualFindings.has(reason.code)) return true;
  if (!onlyVisualFailures(assembly)) return false;
  if (reason.code === "operation_unavailable" || reason.code === "operation_degraded")
    return assembly.export_timeline.unsupported_or_degraded_ops.some(o => o.operation_id === reason.operationId);
  return reason.code === "export_posture_unavailable" || reason.code === "export_posture_degraded";
}

export function canRenderProgramAudio(assembly: HammerRenderAssemblyResult,
  gate: { blockingReasons: readonly {code:string}[]; reviewReasons: readonly {code:string}[] }) {
  const timeline = assembly.export_timeline;
  if (invalidJoin(timeline)
    || timeline.audio_layers.some(l => l.posture !== "authoritative")
    || timeline.unsupported_or_degraded_ops.some(op => !visualOps.has(op.type))) return false;
  return gate.blockingReasons.every(r => visualReason(assembly,r))
    && gate.reviewReasons.every(r => visualReason(assembly,r) || (r.code === "podcast_master_export_only"
      && timeline.audio_layers.some(l => l.kind === "podcast_master_pass" && l.meta?.preview_mode === "export_only")));
}
