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
  command: { kind?: string; affectedPlacementIds?: string[] }) {
  if (command.kind !== "visual_adjustment" || !command.affectedPlacementIds?.length) return state;
  const selected = command.affectedPlacementIds[0];
  const timeline = state.visualTimeline;
  return { ...state, playheadSec: live.playheadSec,
    visualTimeline: timeline && selected && timeline.clips.some(clip => clip.clip_id === selected)
      ? { ...timeline, selected_clip_id: selected } : timeline };
}
