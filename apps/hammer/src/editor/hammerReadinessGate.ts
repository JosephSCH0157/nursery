import { invalidJoin, visualReason } from "./hammerAudioReadiness";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import type { HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import {
  evaluateHammerBrollConsistency,
  type HammerBrollConsistencyFinding,
  type HammerBrollConsistencyFindingCode,
} from "./hammerBrollConsistency";
import type { HammerRenderAssemblyResult } from "./hammerRenderAssembly";
import type { HammerBoundAttentionQueueItem } from "./hammerBoundObjects";
import {
  buildHammerReadinessVerdict,
  createHammerReadinessReason,
  type HammerReadinessGateResult,
  type HammerReadinessReason,
  type HammerReadinessReasonCode,
} from "./hammerReadinessTypes";
export type {
  HammerReadinessGateResult,
  HammerReadinessReason,
  HammerReadinessReasonCode,
} from "./hammerReadinessTypes";
export type { HammerReadinessVerdictStatus as HammerReadinessGateStatus } from "./hammerReadinessTypes";

function dedupeReasons(reasons: HammerReadinessReason[]): HammerReadinessReason[] {
  const seen = new Set<string>();
  const rows: HammerReadinessReason[] = [];
  for (const reason of reasons) {
    const key = `${reason.severity}:${reason.code}:${reason.operationId ?? "-"}:${reason.clipId ?? "-"}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(reason);
  }
  return rows;
}

const brollReadinessCode: Record<HammerBrollConsistencyFindingCode, HammerReadinessReasonCode> = {
  timeline_clip_without_operation: "broll_timeline_clip_without_operation",
  operation_without_timeline_clip: "broll_operation_without_timeline_clip",
  duplicate_operation_projection: "broll_duplicate_operation_projection",
  wrong_operation_type: "broll_wrong_operation_type",
  unresolved_operation_has_clip: "broll_unresolved_operation_has_clip",
  asset_binding_mismatch: "broll_asset_binding_mismatch",
  timing_mismatch: "broll_timing_mismatch",
  anchor_mismatch: "broll_anchor_mismatch",
  stale_projection: "broll_stale_projection",
  linked_duck_divergence: "broll_linked_duck_divergence",
};

function brollReadinessReason(finding: HammerBrollConsistencyFinding): HammerReadinessReason {
  const label = finding.code === "timeline_clip_without_operation"
    ? "B-roll cannot be handed off because this visual has no canonical editorial operation."
    : finding.code === "operation_without_timeline_clip"
      ? "B-roll cannot be handed off because canonical intent has no editable visual projection."
      : finding.code === "duplicate_operation_projection"
        ? "B-roll cannot be handed off because one canonical operation has multiple visual projections."
        : finding.code === "wrong_operation_type"
          ? "B-roll cannot be handed off because its visual references the wrong editorial operation."
          : finding.code === "unresolved_operation_has_clip"
            ? "B-roll cannot be handed off because unresolved intent has a premature visual projection."
            : finding.code === "asset_binding_mismatch"
              ? "B-roll cannot be handed off because its canonical and visual assets differ."
              : finding.code === "timing_mismatch"
                ? "B-roll cannot be handed off because canonical and visual timing differ."
                : finding.code === "anchor_mismatch"
                  ? "B-roll cannot be handed off because canonical and visual transcript anchors differ."
                  : finding.code === "stale_projection"
                    ? "B-roll cannot be handed off because an inactive operation still has a visual projection."
                    : "B-roll cannot be handed off because its linked audio duck diverged.";
  return createHammerReadinessReason({
    code: brollReadinessCode[finding.code],
    label,
    severity: finding.severity,
    source: "gate",
    operationId: finding.operationId,
    clipId: finding.clipId,
  });
}

function resolveBoundAttentionCode(objectType: HammerBoundAttentionQueueItem["object_type"]): HammerReadinessReasonCode {
  switch (objectType) {
    case "audio_duck":
      return "bound_attention_audio";
    case "broll":
    case "transition":
    default:
      return "bound_attention_video";
  }
}

function resolvePodcastMasterOperationId(graph: HammerEditorialAuthorityGraph | null): string | null {
  const operation = (graph?.operations ?? []).find((candidate) => (
    candidate.lifecycle === "active" && candidate.instruction.type === "podcast_master_pass"
  )) ?? null;
  return operation?.operation_id ?? null;
}

export function evaluateHammerReadinessGate(args: {
  renderAssembly: HammerRenderAssemblyResult;
  canonicalGraph: HammerEditorialAuthorityGraph | null;
  visualTimeline: HammerVisualTimelineState | null;
  boundAttentionQueue: HammerBoundAttentionQueueItem[];
  unresolvedBrollSuggestionOperationIds: string[];
  audioOnly?: boolean;
}): HammerReadinessGateResult {
  const blocking: HammerReadinessReason[] = [];
  const review: HammerReadinessReason[] = [];
  const brollConsistency = evaluateHammerBrollConsistency({
    graph: args.canonicalGraph,
    visualTimeline: args.visualTimeline,
  });
  for (const finding of brollConsistency.findings) {
    (finding.severity === "blocking" ? blocking : review).push(brollReadinessReason(finding));
  }

  if (args.renderAssembly.export_timeline.ambiguousWaveform) blocking.push(createHammerReadinessReason({
    code:"operation_unavailable",label:"Review the order of historical cuts and ripple edits before export.",
    severity:"blocking",source:"gate",operationId:null,
  }));
  if (invalidJoin(args.renderAssembly.export_timeline)) blocking.push(createHammerReadinessReason({
    code:"operation_unavailable",label:"Review the crossfade. Both adjacent recording ranges must be intact.",
    severity:"blocking",source:"gate",operationId:null,
  }));
  if (args.renderAssembly.export_timeline.export_posture === "unavailable") {
    blocking.push(createHammerReadinessReason({
      code: "export_posture_unavailable",
      label: "Export assembly is unavailable.",
      severity: "blocking",
      source: "gate",
      operationId: null,
    }));
  } else if (args.renderAssembly.export_timeline.export_posture === "degraded") {
    review.push(createHammerReadinessReason({
      code: "export_posture_degraded",
      label: "Export assembly is degraded and needs review.",
      severity: "review",
      source: "gate",
      operationId: null,
    }));
  }

  for (const operation of args.renderAssembly.export_timeline.unsupported_or_degraded_ops) {
    if (operation.posture === "unavailable") {
      blocking.push(createHammerReadinessReason({
        code: "operation_unavailable",
        label: `${operation.type} is unavailable for export.`,
        severity: "blocking",
        source: "gate",
        operationId: operation.operation_id,
      }));
    } else {
      review.push(createHammerReadinessReason({
        code: "operation_degraded",
        label: `${operation.type} is degraded for export.`,
        severity: "review",
        source: "gate",
        operationId: operation.operation_id,
      }));
    }
  }

  for (const attentionItem of args.boundAttentionQueue) {
    review.push(createHammerReadinessReason({
      code: resolveBoundAttentionCode(attentionItem.object_type),
      label: `${attentionItem.label} needs review (${attentionItem.reasons.join(", ")}).`,
      severity: "review",
      source: "gate",
      operationId: attentionItem.object_id,
    }));
  }

  for (const unresolvedOperationId of args.unresolvedBrollSuggestionOperationIds) {
    review.push(createHammerReadinessReason({
      code: "unresolved_broll_intent",
      label: "Unresolved B-roll suggestion still needs editorial resolution.",
      severity: "review",
      source: "gate",
      operationId: unresolvedOperationId,
    }));
  }

  const podcastMasterLayer = args.renderAssembly.export_timeline.audio_layers
    .find((layer) => layer.kind === "podcast_master_pass") ?? null;
  const podcastMasterOperationId = resolvePodcastMasterOperationId(args.canonicalGraph);
  if (podcastMasterLayer) {
    if (podcastMasterLayer.posture === "unavailable") {
      blocking.push(createHammerReadinessReason({
        code: "podcast_master_unavailable",
        label: "Podcast Master is declared but unavailable in this runtime.",
        severity: "blocking",
        source: "gate",
        operationId: podcastMasterOperationId,
      }));
    } else if (podcastMasterLayer.posture === "degraded") {
      review.push(createHammerReadinessReason({
        code: "podcast_master_degraded",
        label: "Podcast Master is declared with degraded stage support.",
        severity: "review",
        source: "gate",
        operationId: podcastMasterOperationId,
      }));
    }
    if (podcastMasterLayer.meta?.preview_mode === "export_only") {
      review.push(createHammerReadinessReason({
        code: "podcast_master_export_only",
        label: "Podcast Master is export-only in this runtime.",
        severity: "review",
        source: "gate",
        operationId: podcastMasterOperationId,
      }));
    }
  }

  const relevant = (reason: HammerReadinessReason) => !args.audioOnly || !visualReason(args.renderAssembly,reason);
  const blockingReasons = dedupeReasons(blocking.filter(relevant));
  const reviewReasons = dedupeReasons(review.filter(relevant));
  return buildHammerReadinessVerdict({
    blockingReasons,
    reviewReasons,
  });
}
