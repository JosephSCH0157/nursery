import type { HammerHistoryMutationArgs } from "./hammerHistoryCommandContract";
import {
  applyPatches,
  buildStatePatches,
  cloneEditorState,
  type HammerEditorStateSerializable,
} from "./hammerWorkspaceHistory";

/** Applies only the command-observed delta to the frozen durable history basis. */
export function applyHammerHistoryCommandState(args: {
  liveBefore: HammerEditorStateSerializable;
  computeAfter: (before: HammerEditorStateSerializable) => HammerEditorStateSerializable;
  durableBefore: HammerEditorStateSerializable;
  normalize: (state: HammerEditorStateSerializable) => HammerEditorStateSerializable;
}): HammerEditorStateSerializable | null {
  const liveAfter = cloneEditorState(args.normalize(args.computeAfter(cloneEditorState(args.liveBefore))));
  const commandPatches = buildStatePatches(args.liveBefore, liveAfter).forward;
  if (commandPatches.length === 0) return null;
  return cloneEditorState(args.normalize(applyPatches(args.durableBefore, commandPatches)));
}

// Navigation is transient. Reapplying a history snapshot must not jump to the
// playhead or selection from a previous save after a placement gesture.
export function projectHistoryMutation(state: HammerEditorStateSerializable, live: HammerEditorStateSerializable,
  command: { transactionId?: string | null; kind?: string; affectedPlacementIds?: string[] }) {
  if (command.transactionId?.startsWith("rack:")) return { ...state, playheadSec: live.playheadSec };
  if (command.kind !== "visual_adjustment" || !command.affectedPlacementIds?.length) return state;
  const selected = command.affectedPlacementIds[0];
  const timeline = state.visualTimeline;
  return { ...state, playheadSec: live.playheadSec,
    visualTimeline: timeline && selected && timeline.clips.some(clip => clip.clip_id === selected)
      ? { ...timeline, selected_clip_id: selected } : timeline };
}

export function isRackAdjustment(command: HammerHistoryMutationArgs) {
  return command.toolId === "audio" && command.kind === "editor_state_change"
    && command.transactionId?.startsWith("rack:") === true;
}

export function historyEditRestriction(command: HammerHistoryMutationArgs, hasController: boolean,
  pending: boolean, epoch?: { pending: boolean; lastConflict: string | null } | null) {
  if (epoch?.lastConflict) return "Audio change blocked by an editorial conflict.";
  if (!hasController) return "Audio settings unavailable until editorial history is ready.";
  // Only the installed epoch queue can serialize input behind its pending save.
  if (pending && !(epoch?.pending && (command.kind === "visual_adjustment" || isRackAdjustment(command))))
    return "Audio change blocked during recovery.";
  return null;
}
