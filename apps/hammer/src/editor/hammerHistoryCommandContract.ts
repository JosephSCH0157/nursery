import type { HammerHistoryPostSaveSnapshotRequest } from "./hammerHistorySaveBoundary";
import type { HammerHistoryEpochPersistenceAuthority } from "./hammerHistoryEpochPersistence";
import type { HammerEditorStateSerializable, HammerHistoryDocumentV1, HammerHistoryKind } from "./hammerWorkspaceHistory";
import type { HammerPersistedStructuredTranscript } from "../persistence/hammerPersistenceContract";

type DerivedLayersState = HammerPersistedStructuredTranscript["derived_text_layers"];

export type HammerHistoryCommandAuthorityConfig = {
  workspaceId: string;
  workpieceId: string;
  revisionId: string | null;
  historyPath?: string | null;
  selectionSegmentId: string | null;
  activeTool: string | null;
  captureState: () => HammerEditorStateSerializable;
  normalizeState: (state: HammerEditorStateSerializable) => HammerEditorStateSerializable;
  applyState: (state: HammerEditorStateSerializable, reason: string) => void;
  setDerivedLayers: (layers: DerivedLayersState) => void;
  onHistoryNavigation: () => void;
  getViewingTranscript: () => HammerPersistedStructuredTranscript | null;
  formatDerivedLayerLabel: (layer: NonNullable<DerivedLayersState>["layers"][number]) => string;
  setHistoryStatus: (status: string | null) => void;
  captureSnapshotRequest: (
    document: HammerHistoryDocumentV1,
    state: HammerEditorStateSerializable,
  ) => HammerHistoryPostSaveSnapshotRequest;
  onHistorySaved: (request: HammerHistoryPostSaveSnapshotRequest) => Promise<void>;
  saveDocument?: (document: HammerHistoryDocumentV1) => Promise<{ ok: true } | { ok: false; error: string }>;
  epochPersistence?: HammerHistoryEpochPersistenceAuthority;
  isTransitionPending?: () => boolean;
};
export type HammerHistoryMutationArgs = {
  label: string;
  kind?: HammerHistoryKind;
  affectedSegments?: string[];
  affectedPlacementIds?: string[];
  toolId?: string;
  transactionId?: string;
  allowCoalesce?: boolean;
  immediatePersist?: boolean;
  computeAfter: (before: HammerEditorStateSerializable) => HammerEditorStateSerializable;
};
