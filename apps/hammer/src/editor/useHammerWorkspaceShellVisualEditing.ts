import type { OriginalVideoWindow } from "../visuals/model/hammerVideoWindow";
import { verifiedVideoSeconds, fullVideoEnd } from "./hammerBrollDuration";
import { beginVisualGesture, timelinePaint, visualWindow } from "./hammerVisualGesture";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { beginPackageSelection, measureRegisteredPackageMedia } from "./hammerPackagingTiming";
import { dragBox, fullFrame } from "./hammerOverlayLayout";
import type { Dispatch, MouseEvent, MutableRefObject, SetStateAction } from "react";
import type {
  HammerPassId,
  HammerPersistedVisualPlacements,
  HammerVisualPlacementRecord,
} from "../persistence/hammerPersistenceContract";
import type { HammerEditorStateSerializable, HammerHistoryKind } from "./hammerWorkspaceHistory";
import type { HammerVisualClip, HammerVisualGeometry, HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import type { CanonicalAssetId } from "@forge/tongs/canonical-asset-authority";
import { requireReadyHammerCanonicalAssetAuthority } from "../lib/hammerCanonicalAssetAuthority";
import { selectClipById } from "../visuals/state/hammerVisualSelectors";
import type { HammerVisualTimelineAction } from "../visuals/state/hammerVisualActions";
import { createGovernedBrollPlacement, removeGovernedBrollPlacement, resolveGovernedBrollOperationId, updateGovernedBrollTiming } from "./hammerGovernedBrollMutation";
import { deriveLegacyVisualPlacementsFromTimeline } from "../visuals/persistence/hammerVisualTimelineLegacyAdapter";
import {
  migrateLegacyPlacementRecordToAsset,
  migrateLegacyPlacementRecordToClip,
} from "../visuals/model/hammerVisualMigrations";
import {
  buildIntroOutroCandidateItems,
  buildIntroOutroCandidateItemsById,
  buildIntroOutroPackagingSyncPlan,
  buildWorkspaceIntroOutroDefaultsRepairPlan,
} from "./hammerIntroOutroState";
import {
  copyWorkpieceMediaFile,
  saveWorkspaceIntroOutroDefaults,
  type HammerIntroOutroSelection,
  type HammerStoredMediaFile,
  type HammerWorkspaceIntroOutroDefaults,
} from "../lib/hammerSourceDeskMediaApi";
import type { HammerWorkspaceFocusOverride } from "./hammerWorkspaceTimeline";
import { roundToTenth } from "./hammerWorkspaceTimeline";
import { normalizeWorkpieceRelativePath } from "../../../../packages/contracts/workpiece-paths";
import {
  clampImagePlacementTransform,
  createVisualPlacementId,
  DEFAULT_VISUAL_PLACEMENT_GEOMETRY,
  geometryToTransform,
  LOGO_POSITION_OPTIONS,
  LOGO_SIZE_OPTIONS,
  MIN_IMAGE_PLACEMENT_DURATION_SEC,
  PACKAGING_INTRO_ENTRY_ID,
  PACKAGING_LOGO_ENTRY_ID,
  PACKAGING_OUTRO_ENTRY_ID,
  positionFromLogoOption,
  resolvePlacementGeometry,
  transformToGeometry,
  type HammerImageAnimationContextMenuState,
  type HammerImageAnimationPreset,
  type HammerImagePlacementTransform,
  type HammerLogoOverlayPosition,
  type HammerLogoOverlaySize,
  type HammerPreviewCanvasDragState,
  type HammerTimelineImageDragState,
  type HammerVisualFlowStepId,
} from "./hammerWorkspaceShellVisualUtils";

type HammerApplyHistoryMutationFn = (args: {
  label: string;
  kind: HammerHistoryKind;
  toolId: string;
  affectedSegments?: string[];
  affectedPlacementIds?: string[];
  immediatePersist?: boolean;
  computeAfter: (before: HammerEditorStateSerializable) => HammerEditorStateSerializable;
}) => unknown;

export type UseHammerWorkspaceShellVisualEditingArgs = {
  workpieceId: string;
  workspaceId: string;
  sessionId: string;
  transcriptSourceId: string;
  currentPass: HammerPassId;
  transcriptDurationSec: number;
  timelineDurationSec: number;
  compositionOffsetSec?: number;
  visualPlacementEditingEnabled: boolean;
  compositionDurationSec?: number;
  allowIntentProjection?: boolean;
  previewEditable?: boolean;
  previewOverrides?: Record<string, HammerImagePlacementTransform>;
  onOverlayAdded?: (id: string, updatedAt: string) => void;
  storedMediaFiles: HammerStoredMediaFile[];
  editableVisualTimeline: HammerVisualTimelineState | null;
  editableVisualPlacements: HammerPersistedVisualPlacements | null;
  previewSurfaceRef: MutableRefObject<HTMLDivElement | null>;
  setFocusOverride: Dispatch<SetStateAction<HammerWorkspaceFocusOverride>>;
  setTranscriptTimingHint: Dispatch<SetStateAction<string | null>>;
  setSourceDeskError: Dispatch<SetStateAction<string | null>>;
  setSelectedClipId: (clipId: string | null) => void;
  seekPlayheadToTime: (
    nextTimeSec: number,
    origin?: "timeline" | "playhead",
    options?: { snapToBoundary?: boolean },
  ) => void;
  requestDurablePersistBoundary: () => void;
  applyHistoryMutation: HammerApplyHistoryMutationFn;
  applyVisualTimelineAction: (
    before: HammerEditorStateSerializable,
    action: HammerVisualTimelineAction,
  ) => HammerEditorStateSerializable;
  applyVisualTimelineActions: (
    before: HammerEditorStateSerializable,
    actions: HammerVisualTimelineAction[],
  ) => HammerEditorStateSerializable;
  resolveCanonicalVisualTimeline: (before: HammerEditorStateSerializable) => HammerVisualTimelineState;
  onGeometryCommitted?: (placementId: string) => void;
};

export type UseHammerWorkspaceShellVisualEditingResult = {
  selectedVisualFlowStep: HammerVisualFlowStepId;
  setSelectedVisualFlowStep: Dispatch<SetStateAction<HammerVisualFlowStepId>>;
  imagePlacementTransforms: Record<string, HammerImagePlacementTransform>;
  setImagePlacementTransforms: Dispatch<SetStateAction<Record<string, HammerImagePlacementTransform>>>;
  previewCanvasDragState: HammerPreviewCanvasDragState | null;
  setPreviewCanvasDragState: Dispatch<SetStateAction<HammerPreviewCanvasDragState | null>>;
  imageAnimationContextMenu: HammerImageAnimationContextMenuState | null;
  setImageAnimationContextMenu: Dispatch<SetStateAction<HammerImageAnimationContextMenuState | null>>;
  introOutroSelection: HammerIntroOutroSelection;
  setIntroOutroSelection: Dispatch<SetStateAction<HammerIntroOutroSelection>>;
  packagingLogoAssetPath: string | null;
  setPackagingLogoAssetPath: Dispatch<SetStateAction<string | null>>;
  packagingLogoPosition: HammerLogoOverlayPosition;
  setPackagingLogoPosition: Dispatch<SetStateAction<HammerLogoOverlayPosition>>;
  packagingLogoSize: HammerLogoOverlaySize;
  setPackagingLogoSize: Dispatch<SetStateAction<HammerLogoOverlaySize>>;
  savingIntroOutro: boolean;
  workspaceIntroOutroDefaults: HammerWorkspaceIntroOutroDefaults | null;
  setWorkspaceIntroOutroDefaults: Dispatch<SetStateAction<HammerWorkspaceIntroOutroDefaults | null>>;
  savingWorkspaceIntroOutroDefaults: boolean;
  applyIntroOutroSelectionToFutureEpisodes: boolean;
  setApplyIntroOutroSelectionToFutureEpisodes: Dispatch<SetStateAction<boolean>>;
  applyWorkspaceIntroOutroDefaultsToWorkpiece: (
    defaults: HammerWorkspaceIntroOutroDefaults,
    options?: { existingSelection?: HammerIntroOutroSelection | null; mediaFiles?: HammerStoredMediaFile[] },
  ) => Promise<{
    selection: HammerIntroOutroSelection;
    appliedIntro: boolean;
    appliedOutro: boolean;
  } | null>;
  reconcileIntroOutroSelectionWithPackaging: (args: {
    selection: HammerIntroOutroSelection | null | undefined;
    mediaFiles: HammerStoredMediaFile[];
    introSource: "profile" | "episode" | "manual";
    outroSource: "profile" | "episode" | "manual";
  }) => void;
  persistIntroOutroSelection: (next: HammerIntroOutroSelection) => Promise<void>;
  persistWorkspaceIntroOutroDefaultsNow: () => Promise<void>;
  commitVisualPlacementWindow: (placementId: string, args: { startSec: number; endSec: number; label: string; restore?: OriginalVideoWindow }) => boolean;
  updateVisualPlacementTiming: (placementId: string, deltaSec: number) => void;
  updateImagePlacementTransform: (
    placementId: string,
    updater: (current: HammerImagePlacementTransform) => HammerImagePlacementTransform,
  ) => void;
  commitImagePlacementTransform: (
    placementId: string,
    transform: HammerImagePlacementTransform,
    label: string,
  ) => boolean;
  beginTimelineImagePlacementDrag: (
    event: MouseEvent<HTMLElement | SVGElement>,
    args: { placementId: string; mode: HammerTimelineImageDragState["mode"]; startSec: number; endSec: number },
  ) => void;
  beginPreviewCanvasDrag: (
    event: MouseEvent<HTMLElement>,
    args: { placementId: string; mode: HammerPreviewCanvasDragState["mode"] },
  ) => void;
  openImageAnimationContextMenu: (event: MouseEvent<SVGGElement>, placementId: string) => void;
  applyImageAnimationPreset: (placementId: string, preset: HammerImageAnimationPreset) => void;
  removeVisualPlacement: (placementId: string) => void;
  removePackagingPlacement: (entryId: string, label: string) => void;
  addImagePlacementFromLibrary: (args: { canonicalAssetId: string | null; assetPath: string; label: string; mode?: "transcript" | "timeline" }) => Promise<void>;
  addVisualAssetPlacementFromLibrary: (args: {
    assetPath: string;
    canonicalAssetId: string | null;
    label: string;
    kind: "broll" | "reference_clip";
  }) => void;
  setPackageAudio: (role: "intro" | "outro", id: string) => void;
  applyIntroPlacement: (seconds?: number) => void;
  applyOutroPlacement: (seconds?: number) => void;
  toggleLogoOverlay: () => void;
  applyLogoOverlayStyle: (next: {
    position?: HammerLogoOverlayPosition;
    size?: HammerLogoOverlaySize;
    assetPath?: string | null;
  }) => void;
  flushPendingPlacementDrafts: () => void;
};

export function useHammerWorkspaceShellVisualEditing(
  args: UseHammerWorkspaceShellVisualEditingArgs,
): UseHammerWorkspaceShellVisualEditingResult {
  const programDuration = args.compositionDurationSec ?? args.transcriptDurationSec;
  const [selectedVisualFlowStep, setSelectedVisualFlowStep] = useState<HammerVisualFlowStepId>("media_map");
  const [imagePlacementTransforms, setImagePlacementTransforms] = useState<Record<string, HammerImagePlacementTransform>>({});
  const [previewCanvasDragState, setPreviewCanvasDragState] = useState<HammerPreviewCanvasDragState | null>(null);
  const [imageAnimationContextMenu, setImageAnimationContextMenu] = useState<HammerImageAnimationContextMenuState | null>(null);
  const [introOutroSelection, setIntroOutroSelection] = useState<HammerIntroOutroSelection>({
    schema_version: 1,
    intro_asset_id: null,
    outro_asset_id: null,
    updated_at: new Date().toISOString(),
  });
  const [packagingLogoAssetPath, setPackagingLogoAssetPath] = useState<string | null>(null);
  const [packagingLogoPosition, setPackagingLogoPosition] = useState<HammerLogoOverlayPosition>("top_right");
  const [packagingLogoSize, setPackagingLogoSize] = useState<HammerLogoOverlaySize>("medium");
  const [savingIntroOutro, setSavingIntroOutro] = useState(false);
  const [workspaceIntroOutroDefaults, setWorkspaceIntroOutroDefaults] = useState<HammerWorkspaceIntroOutroDefaults | null>(null);
  const [savingWorkspaceIntroOutroDefaults, setSavingWorkspaceIntroOutroDefaults] = useState(false);
  const [applyIntroOutroSelectionToFutureEpisodes, setApplyIntroOutroSelectionToFutureEpisodes] = useState(false);

  const imagePlacementTransformsRef = useRef<Record<string, HammerImagePlacementTransform>>({});
  const pickerInitializedFromPackagingRef = useRef<string | null>(null);

  const visualPlacementsById = useRef<Map<string, HammerVisualPlacementRecord>>(new Map());
  visualPlacementsById.current = new Map((args.editableVisualPlacements?.placements ?? []).map((placement) => [placement.placement_id, placement]));

  const derivedSourceImageLibraryItems = args.storedMediaFiles.filter(
    (file) => file.kind === "image" && file.roles.includes("timeline_visual"),
  );
  const introOutroCandidateItemsById = buildIntroOutroCandidateItemsById(buildIntroOutroCandidateItems(args.storedMediaFiles));
  const packagingIntroPlacement = (args.editableVisualPlacements?.placements ?? []).find((item) => item.entry_id === PACKAGING_INTRO_ENTRY_ID) ?? null;
  const packagingOutroPlacement = (args.editableVisualPlacements?.placements ?? []).find((item) => item.entry_id === PACKAGING_OUTRO_ENTRY_ID) ?? null;
  const packagingLogoPlacement = (args.editableVisualPlacements?.placements ?? []).find((item) => item.entry_id === PACKAGING_LOGO_ENTRY_ID) ?? null;

  useEffect(() => {
    imagePlacementTransformsRef.current = imagePlacementTransforms;
  }, [imagePlacementTransforms]);

  useEffect(() => {
    const packaging = args.editableVisualTimeline?.packaging;
    if (!packaging || pickerInitializedFromPackagingRef.current === args.workpieceId) return;
    pickerInitializedFromPackagingRef.current = args.workpieceId;
    setIntroOutroSelection({
      schema_version: 1,
      intro_asset_id: packaging.intro_asset_id,
      outro_asset_id: packaging.outro_asset_id,
      updated_at: new Date().toISOString(),
    });
  }, [args.editableVisualTimeline?.packaging, args.workpieceId]);

  const commitVisualPlacementWindow = useCallback((
    placementId: string,
    commitArgs: { startSec: number; endSec: number; label: string; restore?: OriginalVideoWindow },
  ): boolean => {
    const clampedStart = Number(commitArgs.startSec.toFixed(3));
    const clampedEnd = Number(commitArgs.endSec.toFixed(3));
    if (!Number.isFinite(clampedStart + clampedEnd) || clampedStart < 0 || clampedEnd <= clampedStart
      || clampedEnd > programDuration + 0.0005) {
      args.setTranscriptTimingHint("Placement must fit inside the recording.");
      return false;
    }
    const currentClip = args.editableVisualTimeline ? selectClipById(args.editableVisualTimeline, placementId) : null;
    const currentStart = currentClip?.start_sec ?? null;
    const currentEnd = currentClip?.end_sec ?? null;
    if (currentStart === clampedStart && currentEnd === clampedEnd
        && (!commitArgs.restore || currentClip?.footage_extension === commitArgs.restore.extension)) {
      return false;
    }
    const applied = args.applyHistoryMutation({
      label: commitArgs.label,
      kind: "visual_adjustment",
      toolId: "video",
      affectedPlacementIds: [placementId],
      immediatePersist: true,
      computeAfter: (before) => {
        const nowIso = new Date().toISOString();
        const operationId = resolveGovernedBrollOperationId(before, placementId);
        if (!operationId && currentClip?.authority_operation_id && currentClip.visual_mode?.match(/b_?roll|reference_clip/i)) return before;
        return operationId
          ? updateGovernedBrollTiming({ before, clipId: placementId, operationId, restore: commitArgs.restore, startSec: clampedStart, endSec: clampedEnd, nowIso })
          : args.applyVisualTimelineAction(before, { type: "UPDATE_CLIP_TIMING", clip_id: placementId, restore: commitArgs.restore, start_sec: clampedStart, end_sec: clampedEnd, updated_at: nowIso });
      },
    });
    if (applied && !currentClip?.authority_operation_id) {
      args.requestDurablePersistBoundary();
    }
    return Boolean(applied);
  }, [args, programDuration]);

  const commitImagePlacementTransform = useCallback((
    placementId: string,
    transform: HammerImagePlacementTransform,
    label: string,
  ): boolean => {
    const nextGeometry = transformToGeometry(transform);
    const currentClip = args.editableVisualTimeline ? selectClipById(args.editableVisualTimeline, placementId) : null;
    const currentGeometry = currentClip?.geometry ?? resolvePlacementGeometry(visualPlacementsById.current.get(placementId));
    if (
      currentGeometry.x === nextGeometry.x
      && currentGeometry.y === nextGeometry.y
      && currentGeometry.width === nextGeometry.width
      && currentGeometry.height === nextGeometry.height
      && currentGeometry.anchor === nextGeometry.anchor
    ) {
      return false;
    }
    const applied = args.applyHistoryMutation({
      label,
      kind: "visual_adjustment",
      toolId: "video",
      affectedPlacementIds: [placementId],
      immediatePersist: true,
      computeAfter: (before) => args.applyVisualTimelineAction(before, {
        type: "UPDATE_CLIP_GEOMETRY",
        clip_id: placementId,
        geometry: nextGeometry,
        updated_at: new Date().toISOString(),
      }),
    });
    if (applied) {
      args.onGeometryCommitted?.(placementId);
      args.requestDurablePersistBoundary();
      return true;
    }
    return false;
  }, [args]);

  const updateVisualPlacementTiming = useCallback((placementId: string, deltaSec: number): void => {
    const placement = args.editableVisualTimeline ? selectClipById(args.editableVisualTimeline, placementId) : null;
    if (!placement) return;
    const window = visualWindow(placement.start_sec, placement.end_sec, deltaSec, programDuration, "move");
    if (!window) return;
    commitVisualPlacementWindow(placementId, {
      ...window,
      label: "Adjust visual placement timing",
    });
  }, [args.editableVisualTimeline, programDuration, commitVisualPlacementWindow]);

  const updateImagePlacementTransform = useCallback((
    placementId: string,
    updater: (current: HammerImagePlacementTransform) => HammerImagePlacementTransform,
  ): void => {
    setImagePlacementTransforms((current) => {
      const clip = args.editableVisualTimeline ? selectClipById(args.editableVisualTimeline, placementId) : null;
      const base = current[placementId]
        ?? (clip
          ? geometryToTransform(clip.geometry)
          : geometryToTransform(resolvePlacementGeometry(visualPlacementsById.current.get(placementId))));
      return {
        ...current,
        [placementId]: clampImagePlacementTransform(updater(base)),
      };
    });
  }, [args.editableVisualTimeline]);

  const gesture = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => () => gesture.current?.(), [args.workpieceId, args.visualPlacementEditingEnabled]);
  useLayoutEffect(() => {
    if (!args.previewEditable && previewCanvasDragState) gesture.current?.();
  }, [args.previewEditable, previewCanvasDragState]);

  const beginTimelineImagePlacementDrag = useCallback((
    event: MouseEvent<HTMLElement | SVGElement>,
    dragArgs: { placementId: string; mode: HammerTimelineImageDragState["mode"]; startSec: number; endSec: number },
  ): void => {
    if (!args.visualPlacementEditingEnabled) return;
    const { placementId, mode } = dragArgs;
    const timeline = args.editableVisualTimeline;
    const clip = timeline && selectClipById(timeline, placementId);
    if (!clip || clip.locked || event.button !== 0) return;
    const kind = timeline.assets.find(a => a.asset_id === clip.asset_id)?.kind;
    if (mode !== "move" && kind !== "image") return;
    const track = event.currentTarget.closest(".hammer-visual-timeline-lane__track, svg");
    const width = track?.getBoundingClientRect().width;
    if (!width) return;
    const startX = event.clientX;
    const { paint, restore } = timelinePaint(placementId, args.compositionOffsetSec ?? 0, args.timelineDurationSec);
    gesture.current = beginVisualGesture(event, p => visualWindow(clip.start_sec, clip.end_sec,
      (p.clientX - startX) * args.timelineDurationSec / width, programDuration, mode, p.shiftKey),
      paint, restore, value => commitVisualPlacementWindow(placementId, {
        ...value, label: mode === "move" ? "Move visual clip" : "Trim still image",
      }));
  }, [args, commitVisualPlacementWindow, programDuration]);

  const beginPreviewCanvasDrag = useCallback((
    event: MouseEvent<HTMLElement>,
    dragArgs: { placementId: string; mode: HammerPreviewCanvasDragState["mode"] },
  ): void => {
    if (!(args.previewEditable ?? args.visualPlacementEditingEnabled) || event.button !== 0) return;
    const clip = args.editableVisualTimeline ? selectClipById(args.editableVisualTimeline, dragArgs.placementId) : null;
    if (!clip || clip.locked || fullFrame(clip)) return;
    const activeTransform = imagePlacementTransforms[dragArgs.placementId]
      ?? args.previewOverrides?.[dragArgs.placementId] ?? geometryToTransform(clip.geometry);
    event.preventDefault();
    event.stopPropagation();
    args.setFocusOverride("tool-focus");
    args.setSelectedClipId(dragArgs.placementId);
    const box = event.currentTarget.closest<HTMLElement>(".hammer-preview-canvas__bbox");
    const bounds = box?.closest(".hammer-preview-canvas")?.getBoundingClientRect();
    if (!box || !bounds) return;
    const drag = { ...dragArgs, pointerStartX: event.clientX, pointerStartY: event.clientY,
      origin: activeTransform, originAspectRatio: activeTransform.widthPct / Math.max(1, activeTransform.heightPct) };
    const initial = box.style.cssText;
    gesture.current = beginVisualGesture(event, p => dragBox(drag, p, bounds), draft => {
      box.dataset.dragging = "true";
      Object.assign(box.style, { left: draft.leftPct + "%", top: draft.topPct + "%",
        width: draft.widthPct + "%", height: draft.heightPct + "%" });
    }, () => {
      delete box.dataset.dragging;
      box.style.cssText = initial;
      setPreviewCanvasDragState(null);
    }, final => commitImagePlacementTransform(drag.placementId, final, "Adjust visual overlay geometry"));
    if (gesture.current) setPreviewCanvasDragState(drag);
  }, [args, imagePlacementTransforms]);

  const openImageAnimationContextMenu = useCallback((event: MouseEvent<SVGGElement>, placementId: string): void => {
    if (args.currentPass !== "image_placement") return;
    event.preventDefault();
    event.stopPropagation();
    args.setFocusOverride("time-focus");
    args.setSelectedClipId(placementId);
    setImageAnimationContextMenu({ placementId, x: event.clientX, y: event.clientY });
  }, [args]);

  const applyImageAnimationPreset = useCallback((placementId: string, preset: HammerImageAnimationPreset): void => {
    args.applyHistoryMutation({
      label: "Set image animation preset",
      kind: "visual_adjustment",
      toolId: "video",
      affectedPlacementIds: [placementId],
      immediatePersist: true,
      computeAfter: (before) => args.applyVisualTimelineAction(before, {
        type: "UPDATE_CLIP_ANIMATION",
        clip_id: placementId,
        animation: { preset },
        updated_at: new Date().toISOString(),
      }),
    });
    setImageAnimationContextMenu(null);
  }, [args]);

  const removeVisualPlacement = useCallback((placementId: string): void => {
    const placement = args.editableVisualPlacements?.placements.find((item) => item.placement_id === placementId) ?? null;
    args.applyHistoryMutation({
      label: "Remove image placement",
      kind: "visual_adjustment",
      toolId: "video",
      affectedSegments: placement ? [placement.anchor_segment_id] : undefined,
      affectedPlacementIds: [placementId],
      immediatePersist: true,
      computeAfter: (before) => {
        const nowIso = new Date().toISOString();
        const operationId = resolveGovernedBrollOperationId(before, placementId);
        return operationId
          ? removeGovernedBrollPlacement({ before, clipId: placementId, operationId, nowIso })
          : args.applyVisualTimelineAction(before, { type: "DELETE_CLIP", clip_id: placementId, updated_at: nowIso });
      },
    });
  }, [args]);

  const addImagePlacementFromLibrary = useCallback(async (placementArgs: { canonicalAssetId: string | null; assetPath: string; label: string; mode?: "transcript" | "timeline" }): Promise<void> => {
    if (!placementArgs.canonicalAssetId) {
      args.setTranscriptTimingHint("This image has no canonical Tongs asset identity and cannot be placed.");
      return;
    }
    let authority;
    try {
      authority = await requireReadyHammerCanonicalAssetAuthority({
        workspaceId: args.workspaceId, workpieceId: args.workpieceId,
        canonicalAssetId: placementArgs.canonicalAssetId as CanonicalAssetId,
        expectedPath: placementArgs.assetPath,
      });
    } catch (error) {
      args.setTranscriptTimingHint(error instanceof Error ? error.message : "Canonical asset validation failed.");
      return;
    }
    const placementId = createVisualPlacementId();
    const insertedAt = new Date().toISOString();
    const added = args.applyHistoryMutation({
      label: "Add image placement",
      kind: "visual_adjustment",
      toolId: "video",
      affectedPlacementIds: [placementId],
      immediatePersist: true,
      computeAfter: (before) => {
        const anchorSegment = before.selectedSegmentId
          ? before.transcriptSegments.find((segment) => segment.segment_id === before.selectedSegmentId) ?? null
          : before.transcriptSegments[0] ?? null;
        if (!anchorSegment) return before;
        const transcriptPlacement = placementArgs.mode === "transcript";
        const nextStart = transcriptPlacement
          ? Math.max(0, roundToTenth(anchorSegment.start_sec))
          : Math.max(0, roundToTenth(before.playheadSec));
        const nextEnd = transcriptPlacement
          ? Math.max(nextStart + MIN_IMAGE_PLACEMENT_DURATION_SEC, anchorSegment.end_sec)
          : Math.max(nextStart + MIN_IMAGE_PLACEMENT_DURATION_SEC, Math.min(programDuration, nextStart + 3));
        const visualTimeline = args.resolveCanonicalVisualTimeline(before);
        const updatedAt = insertedAt;
        const nextPlacement: HammerVisualPlacementRecord = {
          placement_id: placementId,
          entry_id: `manual:${placementId}`,
          anchor_segment_id: anchorSegment.segment_id,
          matched_segment_ids: [anchorSegment.segment_id],
          anchor_text: anchorSegment.text,
          asset_ref: authority.canonicalAssetId,
          asset_id: authority.canonicalAssetId,
          canonical_asset_id: authority.canonicalAssetId,
          canonical_asset_state: "canonical_proven",
          canonical_asset_workspace_id: authority.workspaceId,
          canonical_asset_workpiece_id: authority.scope?.kind === "workpiece" ? authority.scope.workpieceId : null,
          canonical_asset_content_hash: authority.contentHash ?? null,
          asset_path: placementArgs.assetPath,
          storage_key: authority.storageObjectKey ?? null,
          label: placementArgs.label,
          visual_mode: "still_image",
          start_sec: nextStart,
          end_sec: nextEnd,
          confidence: null,
          timing_source: "ordered_fallback",
          status: "placed",
          ingest_state: "approved",
          uncertainty_flags: [],
          placement_intent: transcriptPlacement ? "transcript_selection" : "timeline_drop",
          transcript_id: "current_transcript",
          asset_roles: ["timeline_visual"],
          overlay_geometry: DEFAULT_VISUAL_PLACEMENT_GEOMETRY,
          animation_preset: "none",
          overlay_opacity: 1,
          overlay_z_index: visualTimeline.clips.length + 1,
        };
        const assetId = authority.canonicalAssetId;
        const migratedClip = migrateLegacyPlacementRecordToClip({ record: nextPlacement, asset_id: assetId, updated_at: updatedAt });
        migratedClip.semantic_anchor = {
          ...migratedClip.semantic_anchor,
          status: "anchored",
          origin: transcriptPlacement ? "hammer_transcript" : "hammer_timeline",
          placement_intent: transcriptPlacement ? "transcript_selection" : "timeline_drop",
          transcript: {
            transcript_id: "current_transcript",
            media_id: null,
            media_signature: null,
            segment_ids: [anchorSegment.segment_id],
            start_sec: anchorSegment.start_sec,
            end_sec: anchorSegment.end_sec,
            resolution_state: "resolved",
          },
          resolution_method: "manual_transcript",
          resolution_confidence: 1,
          resolver_version: "hammer.manual-placement.v1",
          resolved_at: updatedAt,
        };
        migratedClip.divergence = transcriptPlacement ? {
          state: "aligned",
          start_delta_sec: Number((nextStart - anchorSegment.start_sec).toFixed(3)),
          end_delta_sec: Number((nextEnd - anchorSegment.end_sec).toFixed(3)),
        } : {
          state: "review_needed",
          start_delta_sec: Number((nextStart - anchorSegment.start_sec).toFixed(3)),
          end_delta_sec: Number((nextEnd - anchorSegment.end_sec).toFixed(3)),
        };
        return args.applyVisualTimelineActions({
          ...before,
          selectedSegmentId: anchorSegment.segment_id,
        }, [
          {
            type: "UPSERT_ASSETS",
            assets: [migrateLegacyPlacementRecordToAsset({ record: nextPlacement, asset_id: assetId, updated_at: updatedAt })],
            updated_at: updatedAt,
          },
          {
            type: "CREATE_CLIP",
            clip: migratedClip,
            updated_at: updatedAt,
          },
        ]);
      },
    });
    if (added) args.onOverlayAdded?.(placementId, insertedAt);
  }, [args, programDuration]);

  const addVisualAssetPlacementFromLibrary = useCallback(async (placementArgs: {
    assetPath: string;
    canonicalAssetId: string | null;
    label: string;
    kind: "broll" | "reference_clip";
  }): Promise<void> => {
    if (!placementArgs.canonicalAssetId) {
      args.setTranscriptTimingHint("This media has no canonical Tongs asset identity and cannot be placed.");
      return Promise.resolve();
    }
    return requireReadyHammerCanonicalAssetAuthority({
      workspaceId: args.workspaceId, workpieceId: args.workpieceId,
      canonicalAssetId: placementArgs.canonicalAssetId as CanonicalAssetId,
      expectedPath: placementArgs.assetPath,
    }).then(async (authority) => {
    const verifiedDurationSec = await verifiedVideoSeconds(authority, args.workpieceId, placementArgs.assetPath);
    const placementId = createVisualPlacementId();
    const insertedAt = new Date().toISOString();
    const added = args.applyHistoryMutation({
      label: placementArgs.kind === "reference_clip" ? "Add reference clip placement" : "Add b-roll placement",
      kind: "visual_adjustment",
      toolId: "video",
      affectedPlacementIds: [placementId],
      immediatePersist: true,
      computeAfter: (before) => {
        const anchorSegment = before.selectedSegmentId
          ? before.transcriptSegments.find((segment) => segment.segment_id === before.selectedSegmentId) ?? null
          : before.transcriptSegments[0] ?? null;
        if (!anchorSegment) return before;
        const nextStart = Math.max(0, Number((before.playheadSec - (args.compositionOffsetSec ?? 0)).toFixed(3)));
        fullVideoEnd(nextStart, verifiedDurationSec, programDuration);
        const updatedAt = insertedAt;
        return createGovernedBrollPlacement({ before, placementId, canonicalAssetId: authority.canonicalAssetId, canonicalAuthority: authority, assetPath: placementArgs.assetPath,
          label: placementArgs.label, kind: placementArgs.kind, segmentId: anchorSegment.segment_id,
          segmentText: anchorSegment.text, startSec: nextStart, verifiedDurationSec, nowIso: updatedAt,
          identity: { graphId: `${args.workpieceId}:authority`, workspaceId: args.workspaceId,
            workpieceId: args.workpieceId, sessionId: args.sessionId, sourceTranscriptId: args.transcriptSourceId } });
      },
    });
    if (added) args.onOverlayAdded?.(placementId, insertedAt);
    }).catch((error) => {
      args.setTranscriptTimingHint(error instanceof Error ? error.message : "Canonical asset validation failed.");
    });
  }, [args, programDuration]);

  const upsertPackagingPlacement = useCallback((placementArgs: {
    entryId: string;
    assetPath: string;
    assetId: string;
    label: string;
    startSec: number;
    endSec: number;
    visualMode: string;
    uncertaintyFlags?: string[];
    overlayGeometry?: HammerVisualGeometry;
    contentHash?: string | null;
    storageKey?: string | null;
    packageEndMs?: number;
    systemMeta?: {
      system_managed: true;
      system_type: "intro" | "outro";
      system_source: "profile" | "episode" | "manual";
      system_asset_id: string;
    };
  }): void => {
    let reason: string | undefined;
    args.applyHistoryMutation({
      label: `Apply ${placementArgs.label}`,
      kind: "visual_adjustment",
      toolId: "finishing",
      immediatePersist: true,
      computeAfter: (before) => {
        const anchorSegment = before.transcriptSegments[0] ?? null;
        if (!anchorSegment) { reason = "Wait for the transcript to load before applying this placement."; return before; }
        const visualTimeline = args.resolveCanonicalVisualTimeline(before);
        const existingClip = visualTimeline.clips.find((clip) => clip.entry_id === placementArgs.entryId) ?? null;
        if (existingClip?.locked) { reason = "Unlock this placement before changing it."; return before; }
        const placementId = existingClip ? existingClip.clip_id : createVisualPlacementId();
        const updatedAt = new Date().toISOString();
        const nextPlacement: HammerVisualPlacementRecord = {
          placement_id: placementId,
          entry_id: placementArgs.entryId,
          anchor_segment_id: anchorSegment.segment_id,
          matched_segment_ids: [anchorSegment.segment_id],
          anchor_text: anchorSegment.text,
          asset_ref: placementArgs.assetId,
          asset_id: placementArgs.assetId,
          canonical_asset_id: placementArgs.assetId,
          canonical_asset_state: "canonical_proven",
          canonical_asset_workspace_id: args.workspaceId,
          canonical_asset_workpiece_id: args.workpieceId,
          canonical_asset_content_hash: placementArgs.contentHash ?? null,
          asset_path: placementArgs.assetPath,
          storage_key: placementArgs.storageKey ?? null,
          label: placementArgs.label,
          visual_mode: placementArgs.visualMode,
          start_sec: Math.max(0, placementArgs.startSec),
          end_sec: placementArgs.systemMeta ? placementArgs.endSec
            : Math.max(placementArgs.startSec + MIN_IMAGE_PLACEMENT_DURATION_SEC, placementArgs.endSec),
          confidence: null,
          timing_source: "ordered_fallback",
          status: "placed",
          ingest_state: "approved",
          uncertainty_flags: placementArgs.uncertaintyFlags ?? [],
          overlay_geometry: placementArgs.entryId === PACKAGING_LOGO_ENTRY_ID
            ? (placementArgs.overlayGeometry ?? positionFromLogoOption(packagingLogoPosition, packagingLogoSize))
            : { ...DEFAULT_VISUAL_PLACEMENT_GEOMETRY, x: 0, y: 0, width: 1, height: 1 },
          animation_preset: "none",
          overlay_opacity: 1,
          overlay_z_index: existingClip?.z_index ?? (visualTimeline.clips.length + 1),
        };
        const assetId = placementArgs.assetId;
        const nextAsset = migrateLegacyPlacementRecordToAsset({ record: nextPlacement, asset_id: assetId, updated_at: updatedAt });
        if (placementArgs.systemMeta) nextAsset.kind = "broll";
        const nextClipBase = migrateLegacyPlacementRecordToClip({ record: nextPlacement, asset_id: assetId, updated_at: updatedAt });
        const nextClip: HammerVisualClip = placementArgs.systemMeta
          ? {
            ...nextClipBase,
            ...(placementArgs.packageEndMs ? { package_end_ms: placementArgs.packageEndMs } : {}),
            system_managed: true,
            system_type: placementArgs.systemMeta.system_type,
            system_source: placementArgs.systemMeta.system_source,
            system_asset_id: placementArgs.systemMeta.system_asset_id,
          }
          : nextClipBase;
        if (existingClip) {
          let nextState = args.applyVisualTimelineAction(before, {
            type: "UPDATE_CLIP_TIMING",
            clip_id: existingClip.clip_id,
            start_sec: nextClip.start_sec,
            end_sec: nextClip.end_sec,
            updated_at: updatedAt,
          });
          nextState = args.applyVisualTimelineAction(nextState, {
            type: "UPDATE_CLIP_GEOMETRY",
            clip_id: existingClip.clip_id,
            geometry: nextClip.geometry,
            updated_at: updatedAt,
          });
          nextState = args.applyVisualTimelineAction(nextState, {
            type: "UPDATE_CLIP_ANIMATION",
            clip_id: existingClip.clip_id,
            animation: nextClip.animation,
            updated_at: updatedAt,
          });
          const nextTimeline = args.resolveCanonicalVisualTimeline(nextState);
          const nextPackaging = placementArgs.systemMeta ? {
            ...nextTimeline.packaging,
            ...(placementArgs.systemMeta.system_type === "intro"
              ? { intro_asset_id: assetId, intro_source: placementArgs.systemMeta.system_source }
              : { outro_asset_id: assetId, outro_source: placementArgs.systemMeta.system_source }),
          } : nextTimeline.packaging;
          const nextAssets = nextTimeline.assets.some((asset) => asset.asset_id === assetId)
            ? nextTimeline.assets.map((asset) => (asset.asset_id === assetId
              ? nextAsset
              : asset))
            : [...nextTimeline.assets, nextAsset];
          const nextClips = nextTimeline.clips.map((clip) => (
            clip.clip_id === existingClip.clip_id
              ? {
                ...clip,
                asset_id: assetId,
                canonical_asset_id: nextClip.canonical_asset_id,
                canonical_asset_state: nextClip.canonical_asset_state,
                package_end_ms: nextClip.package_end_ms,
                audio_override: clip.asset_id === assetId ? clip.audio_override : undefined,
                start_sec: nextClip.start_sec,
                end_sec: nextClip.end_sec,
                entry_id: nextClip.entry_id,
                system_managed: placementArgs.systemMeta?.system_managed ?? clip.system_managed,
                system_type: placementArgs.systemMeta?.system_type ?? clip.system_type,
                system_source: placementArgs.systemMeta?.system_source ?? clip.system_source,
                system_asset_id: placementArgs.systemMeta?.system_asset_id ?? clip.system_asset_id,
                label: nextClip.label,
                visual_mode: nextClip.visual_mode,
                confidence: nextClip.confidence,
                placement_status: nextClip.placement_status,
                ingest_state: nextClip.ingest_state,
                uncertainty_flags: [...nextClip.uncertainty_flags],
                source_mode: nextClip.source_mode,
                opacity: nextClip.opacity,
                z_index: nextClip.z_index,
                enabled: nextClip.enabled,
                locked: nextClip.locked,
                anchor_hint: { ...nextClip.anchor_hint, matched_segment_ids: [...nextClip.anchor_hint.matched_segment_ids] },
                authority_operation_id: nextClip.authority_operation_id,
                updated_at: updatedAt,
              }
              : clip
          ));
          return {
            ...nextState,
            visualTimeline: {
              ...nextTimeline,
              packaging: nextPackaging,
              assets: nextAssets,
              clips: nextClips,
            },
            visualPlacements: deriveLegacyVisualPlacementsFromTimeline({
              ...nextTimeline,
              packaging: nextPackaging,
              assets: nextAssets,
              clips: nextClips,
            }),
          };
        }
        return args.applyVisualTimelineActions(before, [
          ...(placementArgs.systemMeta ? [{
            type: "SET_PACKAGING_INTENT" as const,
            packaging: {
              ...visualTimeline.packaging,
              ...(placementArgs.systemMeta.system_type === "intro"
                ? { intro_asset_id: assetId, intro_source: placementArgs.systemMeta.system_source }
                : { outro_asset_id: assetId, outro_source: placementArgs.systemMeta.system_source }),
            },
            updated_at: updatedAt,
          }] : []),
          {
            type: "UPSERT_ASSETS",
            assets: [nextAsset],
            updated_at: updatedAt,
          },
          {
            type: "CREATE_CLIP",
            clip: nextClip,
            updated_at: updatedAt,
          },
        ]);
      },
    });
    if (reason) args.setSourceDeskError(reason);
  }, [args, packagingLogoPosition, packagingLogoSize]);

  const packageRequests = useRef(new Map<string, object>());
  useLayoutEffect(() => {
    const requests = packageRequests.current;
    return () => requests.clear();
  }, [args.workpieceId, args.workspaceId, args.sessionId, args.transcriptSourceId]);
  const removePackagingPlacement = useCallback((entryId: string, label: string): void => {
    packageRequests.current.delete(entryId);
    args.applyHistoryMutation({
      label,
      kind: "visual_adjustment",
      toolId: "finishing",
      immediatePersist: true,
      computeAfter: (before) => {
        const timeline = args.resolveCanonicalVisualTimeline(before);
        const clip = timeline.clips.find((candidate) => candidate.entry_id === entryId) ?? null;
        let next = before;
        if (entryId === PACKAGING_INTRO_ENTRY_ID || entryId === PACKAGING_OUTRO_ENTRY_ID) {
          next = args.applyVisualTimelineAction(next, {
            type: "SET_PACKAGING_INTENT",
            packaging: entryId === PACKAGING_INTRO_ENTRY_ID
              ? { ...timeline.packaging, intro_asset_id: null, intro_source: null }
              : { ...timeline.packaging, outro_asset_id: null, outro_source: null },
            updated_at: new Date().toISOString(),
          });
        }
        if (!clip) return next;
        return args.applyVisualTimelineAction(next, {
          type: "DELETE_CLIP",
          clip_id: clip.clip_id,
          updated_at: new Date().toISOString(),
        });
      },
    });
  }, [args]);

  const {
    setTranscriptTimingHint,
    workspaceId,
    workpieceId,
  } = args;

  const applyPackage = useCallback(async (role: "intro" | "outro", assetId: string, assetPath: string,
    source: "profile" | "episode" | "manual", restore = false, seconds?: number) => {
    const entryId = role === "intro" ? PACKAGING_INTRO_ENTRY_ID : PACKAGING_OUTRO_ENTRY_ID;
    const request = beginPackageSelection(packageRequests.current, entryId, restore);
    if (!request) return;
    try {
      const authority = await requireReadyHammerCanonicalAssetAuthority({ workspaceId, workpieceId, canonicalAssetId: assetId as CanonicalAssetId, expectedPath: assetPath });
      const measured = await measureRegisteredPackageMedia(workpieceId, assetId, assetPath);
      const sourceMs = authority.durationMs ?? Math.round(measured * 1000);
      if (!Number.isSafeInteger(sourceMs) || sourceMs <= 0 || Math.abs(measured * 1000 - sourceMs) > 34)
        throw Error("The selected file and registered duration disagree. Check the media before placing it.");
      const endMs = seconds == null ? sourceMs : Math.round(seconds * 1000);
      if (!Number.isSafeInteger(endMs) || endMs <= 0 || endMs > sourceMs)
        throw Error(`Choose a positive duration up to ${sourceMs / 1000} seconds.`);
      const duration = endMs / 1000;
      if (packageRequests.current.get(entryId) !== request) return;
      const startSec = role === "intro" ? 0 : programDuration;
      upsertPackagingPlacement({
        entryId,
        contentHash: authority.contentHash, storageKey: authority.storageObjectKey,
        assetPath, assetId, label: role === "intro" ? "Packaging Intro" : "Packaging Outro",
        packageEndMs: seconds == null ? undefined : endMs,
        startSec, endSec: startSec + duration, visualMode: `packaging_${role}`,
        uncertaintyFlags: [`packaging:${role}`],
        systemMeta: { system_managed: true, system_type: role, system_source: source, system_asset_id: assetId },
      });
    } catch (error) {
      if (packageRequests.current.get(entryId) === request) {
        setTranscriptTimingHint(error instanceof Error ? error.message : `Could not verify the ${role} in Source Desk.`);
      }
    } finally {
      if (packageRequests.current.get(entryId) === request) packageRequests.current.delete(entryId);
    }
  }, [setTranscriptTimingHint, programDuration, upsertPackagingPlacement, workspaceId, workpieceId]);

  const buildWorkspaceDefaultIntroOutroDestPath = useCallback((kind: "intro" | "outro", sourcePath: string): string => {
    const normalized = normalizeWorkpieceRelativePath(args.workpieceId, sourcePath);
    const extMatch = normalized.match(/(\.[a-z0-9]+)$/i);
    const ext = extMatch?.[1]?.toLowerCase() ?? "";
    const filename = kind === "intro" ? `workspace-default-intro${ext}` : `workspace-default-outro${ext}`;
    return `assets/uploads/introoutro/${filename}`;
  }, [args.workpieceId]);

  const applyWorkspaceIntroOutroDefaultsToWorkpiece = useCallback(async (
    defaults: HammerWorkspaceIntroOutroDefaults,
    options?: { existingSelection?: HammerIntroOutroSelection | null; mediaFiles?: HammerStoredMediaFile[] },
  ): Promise<{
    selection: HammerIntroOutroSelection;
    appliedIntro: boolean;
    appliedOutro: boolean;
  } | null> => {
    const candidateItemsById = buildIntroOutroCandidateItemsById(buildIntroOutroCandidateItems(options?.mediaFiles ?? args.storedMediaFiles));
    const repairPlan = buildWorkspaceIntroOutroDefaultsRepairPlan({
      selection: options?.existingSelection ?? null,
      candidateItemsById,
      defaults,
    });
    if (!repairPlan.shouldApply) return null;

    const next: HammerIntroOutroSelection = {
      schema_version: 1,
      intro_asset_id: options?.existingSelection?.intro_asset_id ?? null,
      outro_asset_id: options?.existingSelection?.outro_asset_id ?? null,
      updated_at: new Date().toISOString(),
    };

    let appliedIntro = false;
    let appliedOutro = false;
    if (repairPlan.copyIntro && defaults.intro) {
      try {
        const destPath = buildWorkspaceDefaultIntroOutroDestPath("intro", defaults.intro.path);
        const copied = await copyWorkpieceMediaFile({
          sourceWorkpieceId: defaults.intro.workpiece_id,
          sourcePath: defaults.intro.path,
          destWorkpieceId: args.workpieceId,
          destPath,
          sourceAssetId: defaults.intro.asset_id,
        });
        next.intro_asset_id = copied.assetId;
        appliedIntro = true;
      } catch (error) {
        console.warn("[Hammer][IntroOutroDefaults] Failed to apply intro default:", error);
      }
    }
    if (repairPlan.copyOutro && defaults.outro) {
      try {
        const destPath = buildWorkspaceDefaultIntroOutroDestPath("outro", defaults.outro.path);
        const copied = await copyWorkpieceMediaFile({
          sourceWorkpieceId: defaults.outro.workpiece_id,
          sourcePath: defaults.outro.path,
          destWorkpieceId: args.workpieceId,
          destPath,
          sourceAssetId: defaults.outro.asset_id,
        });
        next.outro_asset_id = copied.assetId;
        appliedOutro = true;
      } catch (error) {
        console.warn("[Hammer][IntroOutroDefaults] Failed to apply outro default:", error);
      }
    }
    if (!appliedIntro && !appliedOutro) return null;
    return { selection: next, appliedIntro, appliedOutro };
  }, [args.storedMediaFiles, args.workpieceId, buildWorkspaceDefaultIntroOutroDestPath]);

  const reconcileIntroOutroSelectionWithPackaging = useCallback((syncArgs: {
    selection: HammerIntroOutroSelection | null | undefined;
    mediaFiles: HammerStoredMediaFile[];
    introSource: "profile" | "episode" | "manual";
    outroSource: "profile" | "episode" | "manual";
  }): void => {
    const candidateItemsById = buildIntroOutroCandidateItemsById(buildIntroOutroCandidateItems(syncArgs.mediaFiles));
    const syncPlan = buildIntroOutroPackagingSyncPlan({
      selection: syncArgs.selection,
      candidateItemsById,
      currentIntroPlacementPath: packagingIntroPlacement?.asset_path ?? null,
      currentOutroPlacementPath: packagingOutroPlacement?.asset_path ?? null,
    });
    if (syncPlan.removeIntro) {
      removePackagingPlacement(PACKAGING_INTRO_ENTRY_ID, "Remove packaging intro");
    } else if (syncPlan.applyIntro) {
      void applyPackage("intro", syncPlan.applyIntro.assetId, syncPlan.applyIntro.path, syncArgs.introSource);
    }
    if (syncPlan.removeOutro) {
      removePackagingPlacement(PACKAGING_OUTRO_ENTRY_ID, "Remove packaging outro");
    } else if (syncPlan.applyOutro) {
      void applyPackage("outro", syncPlan.applyOutro.assetId, syncPlan.applyOutro.path, syncArgs.outroSource);
    }
  }, [packagingIntroPlacement?.asset_path, packagingOutroPlacement?.asset_path, removePackagingPlacement, applyPackage]);

  const persistIntroOutroSelection = useCallback(async (next: HammerIntroOutroSelection): Promise<void> => {
    setIntroOutroSelection(next);
    args.setSourceDeskError(null);
    try {
      if (applyIntroOutroSelectionToFutureEpisodes) {
        const introSourcePath = next.intro_asset_id ? introOutroCandidateItemsById.get(next.intro_asset_id)?.path ?? null : null;
        const outroSourcePath = next.outro_asset_id ? introOutroCandidateItemsById.get(next.outro_asset_id)?.path ?? null : null;
        const defaults: HammerWorkspaceIntroOutroDefaults = {
          schema_version: 1,
          intro: introSourcePath ? { asset_id: next.intro_asset_id, workpiece_id: args.workpieceId, path: introSourcePath } : null,
          outro: outroSourcePath ? { asset_id: next.outro_asset_id, workpiece_id: args.workpieceId, path: outroSourcePath } : null,
          updated_at: new Date().toISOString(),
        };
        setSavingWorkspaceIntroOutroDefaults(true);
        try {
          await saveWorkspaceIntroOutroDefaults({ workspaceId: args.workspaceId, defaults });
          setWorkspaceIntroOutroDefaults(defaults);
        } finally {
          setSavingWorkspaceIntroOutroDefaults(false);
        }
      }
    } catch (error) {
      args.setSourceDeskError(error instanceof Error ? error.message : "Hammer could not save intro/outro selection.");
    } finally {
      setSavingIntroOutro(false);
    }
  }, [applyIntroOutroSelectionToFutureEpisodes, args, introOutroCandidateItemsById]);

  const persistWorkspaceIntroOutroDefaultsNow = useCallback(async (): Promise<void> => {
    args.setSourceDeskError(null);
    const introSourcePath = introOutroSelection.intro_asset_id ? introOutroCandidateItemsById.get(introOutroSelection.intro_asset_id)?.path ?? null : null;
    const outroSourcePath = introOutroSelection.outro_asset_id ? introOutroCandidateItemsById.get(introOutroSelection.outro_asset_id)?.path ?? null : null;
    const defaults: HammerWorkspaceIntroOutroDefaults = {
      schema_version: 1,
      intro: introSourcePath ? { asset_id: introOutroSelection.intro_asset_id, workpiece_id: args.workpieceId, path: introSourcePath } : null,
      outro: outroSourcePath ? { asset_id: introOutroSelection.outro_asset_id, workpiece_id: args.workpieceId, path: outroSourcePath } : null,
      updated_at: new Date().toISOString(),
    };
    setSavingWorkspaceIntroOutroDefaults(true);
    try {
      await saveWorkspaceIntroOutroDefaults({ workspaceId: args.workspaceId, defaults });
      setWorkspaceIntroOutroDefaults(defaults);
    } catch (error) {
      args.setSourceDeskError(error instanceof Error ? error.message : "Hammer could not save workspace intro/outro defaults.");
    } finally {
      setSavingWorkspaceIntroOutroDefaults(false);
    }
  }, [args, introOutroSelection, introOutroCandidateItemsById]);

  const applyIntroToTimeline = useCallback((assetId: string, source: "profile" | "episode" | "manual", seconds?: number): void => {
    const resolved = introOutroCandidateItemsById.get(assetId) ?? null;
    if (!resolved?.path) {
      args.setTranscriptTimingHint("Intro asset is unavailable. Re-upload or re-select it in Intro/Outro Source Desk.");
      return;
    }
    void applyPackage("intro", assetId, resolved.path, source, false, seconds);
  }, [args, applyPackage, introOutroCandidateItemsById]);

  const applyOutroToTimeline = useCallback((assetId: string, source: "profile" | "episode" | "manual", seconds?: number): void => {
    const resolved = introOutroCandidateItemsById.get(assetId) ?? null;
    if (!resolved?.path) {
      args.setTranscriptTimingHint("Outro asset is unavailable. Re-upload or re-select it in Intro/Outro Source Desk.");
      return;
    }
    void applyPackage("outro", assetId, resolved.path, source, false, seconds);
  }, [args, applyPackage, introOutroCandidateItemsById]);

  const setPackageAudio = (role: "intro" | "outro", id: string) => {
    const source = introOutroCandidateItemsById.get(id);
    const replacement = source?.kind === "audio" && source.contentHash && source.durationMs
      ? { id, hash: source.contentHash, durationMs: source.durationMs } : undefined;
    if (id && !replacement) return;
    args.applyHistoryMutation({
      label: "Change standalone " + role + " soundtrack", kind: "visual_adjustment", toolId: "finishing",
      immediatePersist: true, computeAfter(before) {
        const timeline = args.resolveCanonicalVisualTimeline(before);
        const matches = timeline.clips.filter(c => c.enabled && c.system_type === role);
        if (matches.length !== 1 || matches[0]?.locked) return before;
        const clips = timeline.clips.map(c => c === matches[0] ? { ...c, audio_override: replacement } : c);
        return { ...before, visualTimeline: { ...timeline, clips } };
      },
    });
  };

  const applyIntroPlacement = useCallback((seconds?: number): void => {
    const assetId = introOutroSelection.intro_asset_id;
    if (!assetId) {
      args.setTranscriptTimingHint("Select an intro asset first in Intro/Outro Source Desk.");
      return;
    }
    applyIntroToTimeline(assetId, "manual", seconds);
  }, [applyIntroToTimeline, args, introOutroSelection.intro_asset_id]);

  const applyOutroPlacement = useCallback((seconds?: number): void => {
    const assetId = introOutroSelection.outro_asset_id;
    if (!assetId) {
      args.setTranscriptTimingHint("Select an outro asset first in Intro/Outro Source Desk.");
      return;
    }
    applyOutroToTimeline(assetId, "manual", seconds);
  }, [applyOutroToTimeline, args, introOutroSelection.outro_asset_id]);

  useEffect(() => {
    const packaging = args.editableVisualTimeline?.packaging;
    // Legacy timelines can store intent alone. An epoch already has a
    // committed projection and must never acquire an edit just from opening.
    if (!args.allowIntentProjection || !packaging) return;
    if (packaging.intro_asset_id && !packagingIntroPlacement) {
      const asset = introOutroCandidateItemsById.get(packaging.intro_asset_id);
      if (asset?.path) {
        void applyPackage("intro", packaging.intro_asset_id, asset.path, packaging.intro_source === "profile" ? "profile" : packaging.intro_source === "manual" ? "manual" : "episode", true);
      }
    }
    if (packaging.outro_asset_id && !packagingOutroPlacement) {
      const asset = introOutroCandidateItemsById.get(packaging.outro_asset_id);
      if (asset?.path) {
        void applyPackage("outro", packaging.outro_asset_id, asset.path, packaging.outro_source === "profile" ? "profile" : packaging.outro_source === "manual" ? "manual" : "episode", true);
      }
    }
  }, [
    args.allowIntentProjection,
    args.editableVisualTimeline?.packaging,
    introOutroCandidateItemsById,
    packagingIntroPlacement,
    packagingOutroPlacement,
    applyPackage,
  ]);

  const toggleLogoOverlay = useCallback((): void => {
    if (packagingLogoPlacement) {
      removePackagingPlacement(PACKAGING_LOGO_ENTRY_ID, "Remove logo overlay");
      return;
    }
    if (!packagingLogoAssetPath) {
      setTranscriptTimingHint("Select a logo asset before enabling overlay.");
      return;
    }
    setTranscriptTimingHint("This logo selection has only path metadata. Choose a canonically registered Tongs asset before enabling it.");
  }, [packagingLogoAssetPath, packagingLogoPlacement, removePackagingPlacement, setTranscriptTimingHint]);

  const applyLogoOverlayStyle = useCallback((next: {
    position?: HammerLogoOverlayPosition;
    size?: HammerLogoOverlaySize;
    assetPath?: string | null;
  }): void => {
    if (next.position) setPackagingLogoPosition(next.position);
    if (next.size) setPackagingLogoSize(next.size);
    if (typeof next.assetPath !== "undefined") setPackagingLogoAssetPath(next.assetPath);
    if (!packagingLogoPlacement) return;
    const canonicalLogoAssetId = packagingLogoPlacement.canonical_asset_state === "canonical_proven"
      ? packagingLogoPlacement.canonical_asset_id ?? null : null;
    if (!canonicalLogoAssetId) {
      setTranscriptTimingHint("The current logo placement has no validated canonical asset identity.");
      return;
    }
    const position = next.position ?? packagingLogoPosition;
    const size = next.size ?? packagingLogoSize;
    const assetPath = next.assetPath ?? packagingLogoAssetPath ?? packagingLogoPlacement.asset_path ?? "";
    if (!assetPath) return;
    upsertPackagingPlacement({
      entryId: PACKAGING_LOGO_ENTRY_ID,
      assetPath,
      assetId: canonicalLogoAssetId,
      label: `Logo Overlay (${position.replace("_", " ")}, ${size})`,
      startSec: 0,
      endSec: programDuration,
      visualMode: "overlay_graphic",
      overlayGeometry: positionFromLogoOption(position, size),
      uncertaintyFlags: ["packaging:logo", `logo_position:${position}`, `logo_size:${size}`],
    });
  }, [packagingLogoAssetPath, packagingLogoPlacement, packagingLogoPosition, packagingLogoSize, setTranscriptTimingHint, programDuration, upsertPackagingPlacement]);

  const flushPendingPlacementDrafts = useCallback((): void => {
    const transformDrafts = imagePlacementTransformsRef.current;
    for (const [placementId, draft] of Object.entries(transformDrafts)) {
      commitImagePlacementTransform(placementId, draft, "Commit visual overlay geometry");
    }
    if (Object.keys(transformDrafts).length > 0) {
      imagePlacementTransformsRef.current = {};
      setImagePlacementTransforms({});
    }

  }, [commitImagePlacementTransform]);

  useEffect(() => {
    if (packagingLogoAssetPath) return;
    const preferred = packagingLogoPlacement?.asset_path ?? derivedSourceImageLibraryItems[0]?.path ?? null;
    if (preferred) setPackagingLogoAssetPath(preferred);
  }, [derivedSourceImageLibraryItems, packagingLogoAssetPath, packagingLogoPlacement?.asset_path]);

  useEffect(() => {
    if (!packagingLogoPlacement) return;
    const positionFlag = packagingLogoPlacement.uncertainty_flags.find((flag) => flag.startsWith("logo_position:")) ?? null;
    const sizeFlag = packagingLogoPlacement.uncertainty_flags.find((flag) => flag.startsWith("logo_size:")) ?? null;
    const nextPosition = positionFlag?.slice("logo_position:".length) as HammerLogoOverlayPosition | undefined;
    const nextSize = sizeFlag?.slice("logo_size:".length) as HammerLogoOverlaySize | undefined;
    if (nextPosition && LOGO_POSITION_OPTIONS.some((option) => option.id === nextPosition)) setPackagingLogoPosition(nextPosition);
    if (nextSize && LOGO_SIZE_OPTIONS.some((option) => option.id === nextSize)) setPackagingLogoSize(nextSize);
    if (packagingLogoPlacement.asset_path) setPackagingLogoAssetPath(packagingLogoPlacement.asset_path);
  }, [packagingLogoPlacement]);

  useEffect(() => {
    if (!imageAnimationContextMenu) return;
    const closeMenu = (): void => setImageAnimationContextMenu(null);
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setImageAnimationContextMenu(null);
    };
    window.addEventListener("mousedown", closeMenu);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("mousedown", closeMenu);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [imageAnimationContextMenu]);

  useEffect(() => {
    if (args.visualPlacementEditingEnabled) return;
    setImageAnimationContextMenu(null);
  }, [args.visualPlacementEditingEnabled]);

  useEffect(() => {
    if (args.currentPass !== "image_animation") return;
    setSelectedVisualFlowStep("broll");
  }, [args.currentPass]);

  return {
    selectedVisualFlowStep,
    setSelectedVisualFlowStep,
    imagePlacementTransforms,
    setImagePlacementTransforms,
    previewCanvasDragState,
    setPreviewCanvasDragState,
    imageAnimationContextMenu,
    setImageAnimationContextMenu,
    introOutroSelection,
    setIntroOutroSelection,
    packagingLogoAssetPath,
    setPackagingLogoAssetPath,
    packagingLogoPosition,
    setPackagingLogoPosition,
    packagingLogoSize,
    setPackagingLogoSize,
    savingIntroOutro,
    workspaceIntroOutroDefaults,
    setWorkspaceIntroOutroDefaults,
    savingWorkspaceIntroOutroDefaults,
    applyIntroOutroSelectionToFutureEpisodes,
    setApplyIntroOutroSelectionToFutureEpisodes,
    applyWorkspaceIntroOutroDefaultsToWorkpiece,
    reconcileIntroOutroSelectionWithPackaging,
    persistIntroOutroSelection,
    persistWorkspaceIntroOutroDefaultsNow,
    commitVisualPlacementWindow,
    updateVisualPlacementTiming,
    updateImagePlacementTransform,
    commitImagePlacementTransform,
    beginTimelineImagePlacementDrag,
    beginPreviewCanvasDrag,
    openImageAnimationContextMenu,
    applyImageAnimationPreset,
    removeVisualPlacement,
    removePackagingPlacement,
    addImagePlacementFromLibrary,
    addVisualAssetPlacementFromLibrary,
    setPackageAudio,
    applyIntroPlacement,
    applyOutroPlacement,
    toggleLogoOverlay,
    applyLogoOverlayStyle,
    flushPendingPlacementDrafts,
  };
}
