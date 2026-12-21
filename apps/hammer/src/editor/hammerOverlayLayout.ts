import type { HammerVisualClip } from "../visuals/model/hammerVisualTypes";
import { geometryToTransform, clampImagePlacementTransform, type HammerPreviewCanvasDragState } from "./hammerWorkspaceShellVisualUtils";
import type { PreviewPlacementTransform as Box } from "./hammerAutoPreviewPosition";

export function fullFrame(clip: HammerVisualClip) {
  return clip.geometry.width >= 1 && clip.geometry.height >= 1;
}

export function previewBox(clip: HammerVisualClip): Box {
  return fullFrame(clip) ? { leftPct: 0, topPct: 0, widthPct: 100, heightPct: 100 }
    : geometryToTransform(clip.geometry);
}

// A new manual insertion has a default box until the creator chooses a position.
// Reopened approved clips and custom geometry always belong to the creator.
export function canSuggestPosition(clip: HammerVisualClip, fresh: boolean) {
  if (clip.locked || clip.system_managed || clip.source_mode === "packaging" || fullFrame(clip)) return false;
  if (fresh) return true;
  if (clip.source_mode === "manual" || clip.ingest_state === "approved" || clip.authority_operation_id) return false;
  const { x, y, width, height, anchor } = clip.geometry;
  return (anchor === "center" && x === 0.5 && y === 0.5 && width === 0.4 && height === 0.4)
    || (anchor === "top_left" && ((x === 0.28 && y === 0.22 && width === 0.44 && height === 0.34)
      || (x === 0.08 && y === 0.08 && width === 0.84 && height === 0.84)));
}

export function neighbors(clips: readonly HammerVisualClip[], target: HammerVisualClip) {
  return clips.filter(c => c.clip_id !== target.clip_id && c.enabled && c.opacity > 0
    && c.placement_status === "placed" && !fullFrame(c)
    && c.start_sec < target.end_sec && target.start_sec < c.end_sec);
}

export function toFrameRect(box: Box, frame: { width: number; height: number }) {
  return { x: frame.width * box.leftPct / 100, y: frame.height * box.topPct / 100,
    width: frame.width * box.widthPct / 100, height: frame.height * box.heightPct / 100 };
}

export function dragBox(drag: HammerPreviewCanvasDragState, pointer: { clientX: number; clientY: number },
  canvas: { width: number; height: number }): Box | null {
  if (!(canvas.width > 0 && canvas.height > 0)) return null;
  const dx = (pointer.clientX - drag.pointerStartX) * 100 / canvas.width;
  const dy = (pointer.clientY - drag.pointerStartY) * 100 / canvas.height;
  const { origin, originAspectRatio: ratio } = drag;
  if (drag.mode === "move") return clampImagePlacementTransform({
    ...origin, leftPct: origin.leftPct + dx, topPct: origin.topPct + dy,
  });
  const delta = Math.abs(dx) >= Math.abs(dy * ratio) ? dx : dy * ratio;
  const max = Math.min(92, 100 - origin.leftPct, Math.min(92, 100 - origin.topPct) * ratio);
  const widthPct = Math.min(max, Math.max(8, 8 * ratio, origin.widthPct + delta));
  return clampImagePlacementTransform({ ...origin, widthPct, heightPct: widthPct / ratio });
}
