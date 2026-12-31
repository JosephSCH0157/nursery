import { useToolExit } from "../hooks/useToolExit";
import type { User } from "@supabase/supabase-js";
import { createBellowsPresenceConnection, type BellowsPresenceConnection } from "../lib/bellows/bellowsPresenceConnection";
import type { EpisodeWorkspaceReadModel } from "@forge/shared/episode-workspace";
import { listMyWorkspaces, type Workspace } from "@barstock/lib/tongs-api";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type {
  BellowsDeviceReadinessState,
  BellowsEventActorType,
  BellowsLifecycleState,
  BellowsOffsetMs,
  BellowsOperatorDispatchRecord,
  BellowsOperatorConsoleHarness,
  BellowsOperatorConsoleSnapshot,
  BellowsPersistenceObservation,
  BellowsRoleCode,
  BellowsRuntimeDispatchResult,
  BellowsRecordOnlyStatus,
  BellowsSession,
  BellowsSessionAction,
  BellowsStudioShellObservation,
  BellowsTongsCheckpointKind,
  BellowsTongsJoinLinkRecord,
  BellowsTongsRecoveryCheckpointRecord,
  ParticipantId,
  RecordingCaptureAuthorityId,
  SessionEventId,
  SessionId,
  UserId,
  WorkpieceId,
  WorkspaceId,
} from "@forge/bellows";
import {
  BELLOWS_TONGS_RECOVERY_SNAPSHOT_SCHEMA_VERSION,
  createBellowsOperatorConsoleHarness,
} from "@forge/bellows";
import {
  buildForgeRouteHref,
  parseForgeRouteContext,
} from "../lib/forge-route-context";
import {
  createBellowsTongsRepository,
  isBellowsTerminalLifecycle,
  supportsBellowsRehydration,
  type NurseryBellowsTongsRepository,
  type NurseryBellowsTongsSessionRepository,
} from "../lib/bellows/bellowsTongsRepository";
import {
  BELLOWS_HOST_SESSION_SIGNAL_EVENT,
  buildBellowsHostSessionSignal,
  buildBellowsHostPresencePayload,
  listBellowsParticipantPresencePayloads,
  type BellowsAudioActivityState,
  type BellowsGuestPresencePayload,
  type BellowsHostSessionSignal,
  type BellowsParticipantPresencePayload,
} from "../lib/bellows/bellowsSessionPresence";
import { useBellowsLocalMediaReadiness } from "../lib/bellows/useBellowsLocalMediaReadiness";
import { deriveBellowsRecordingView } from "../lib/bellows/bellowsRecordingView";
import {
  createBellowsRecordOnlyCaptureController,
  readBellowsGateACompatibility,
  readBellowsStorageReadiness,
  type BellowsRecordOnlyCaptureController,
} from "../lib/bellows/bellowsRecordOnlyCapture";
import { supabase, tongsSupabase } from "../lib/supabase";
import { useWorkspaceBootstrap } from "../hooks/useWorkspaceBootstrap";
import {
  useEpisodeWorkspaceLoading,
  useEpisodeWorkspaceReadModel,
} from "../workspace/useEpisodeWorkspaceReadModel";
import "./BellowsStandalone.css";

const ACTIVE_WORKSPACE_KEY = "forge_workspace_id_v1";
const LEGACY_BARSTOCK_WORKSPACE_KEY = "barstock_workspace_id";
const BELLOWS_HOST_INVITE_CACHE_KEY = "forge_bellows_host_join_links_v1";
const BELLOWS_INVITE_ROLE_CODES = ["S2", "G1", "G2"] as const;

function resolveBellowsEpisodeDisplayStatus(recordingState: string | null | undefined): string {
  switch (recordingState) {
    case "countdown":
    case "sync_initializing":
    case "idle":
      return "scheduled";
    case "active":
    case "degraded":
    case "offline_local":
    case "rejoining":
    case "recording_active":
    case "recording_degraded":
    case "recording_offline_local":
    case "recording_rejoining":
      return "recording";
    case "stopping":
    case "stopped":
    case "uploading":
    case "upload_degraded":
      return "recorded";
    default:
      return "scheduled";
  }
}

type BellowsRuntimeShell = {
  readonly harness: BellowsOperatorConsoleHarness;
  readonly hostParticipantId: ParticipantId;
  readonly nextOffsetMs: () => BellowsOffsetMs;
  readonly sessionOriginLabel: string;
};

type BellowsOperatorReport = {
  readonly title: string;
  readonly detail: string;
  readonly stateLabel: string;
  readonly technical: string;
};

type BellowsRecoveryRestoreTargets = {
  readonly latest: BellowsTongsRecoveryCheckpointRecord | null;
  readonly baseline: BellowsTongsRecoveryCheckpointRecord | null;
  readonly previousPhase: BellowsTongsRecoveryCheckpointRecord | null;
};

type BellowsInviteRoleCode = (typeof BELLOWS_INVITE_ROLE_CODES)[number];

type BellowsHostInviteLinkCacheEntry = {
  readonly sessionId: string;
  readonly roleCode: BellowsRoleCode;
  readonly joinUrl: string;
  readonly cachedAt: string;
};

type BellowsHostInviteSeat = {
  readonly roleCode: BellowsInviteRoleCode;
  readonly roleLabel: string;
  readonly link: BellowsTongsJoinLinkRecord | null;
  readonly liveGuests: readonly BellowsGuestPresencePayload[];
  readonly latestGuest: BellowsGuestPresencePayload | null;
  readonly guestStatusLabel: string;
  readonly guestStatusDetail: string;
  readonly copyReady: boolean;
  readonly joinUrl: string | null;
};

function asParticipantId(value: string): ParticipantId {
  return value as ParticipantId;
}

function asSessionId(value: string): SessionId {
  return value as SessionId;
}

function asUserId(value: string): UserId {
  return value as UserId;
}

function asWorkspaceId(value: string): WorkspaceId {
  return value as WorkspaceId;
}

function readBellowsHostInviteLinkCache(): Record<string, BellowsHostInviteLinkCacheEntry> {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.sessionStorage.getItem(BELLOWS_HOST_INVITE_CACHE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? parsed as Record<string, BellowsHostInviteLinkCacheEntry>
      : {};
  } catch {
    return {};
  }
}

function writeBellowsHostInviteLinkCache(
  cache: Record<string, BellowsHostInviteLinkCacheEntry>,
): void {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(BELLOWS_HOST_INVITE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore session storage failures
  }
}

function readBellowsHostInviteUrls(sessionId: SessionId | null): Record<string, string> {
  if (!sessionId) return {};

  const cache = readBellowsHostInviteLinkCache();
  return Object.entries(cache).reduce<Record<string, string>>((result, [joinLinkId, entry]) => {
    if (entry.sessionId === sessionId) {
      result[joinLinkId] = entry.joinUrl;
    }
    return result;
  }, {});
}

function persistBellowsHostInviteUrl(args: {
  joinLinkId: string;
  sessionId: SessionId;
  roleCode: BellowsRoleCode;
  joinUrl: string;
}): Record<string, string> {
  const cache = readBellowsHostInviteLinkCache();
  cache[args.joinLinkId] = {
    sessionId: args.sessionId,
    roleCode: args.roleCode,
    joinUrl: args.joinUrl,
    cachedAt: new Date().toISOString(),
  };
  writeBellowsHostInviteLinkCache(cache);
  return readBellowsHostInviteUrls(args.sessionId);
}

function searchFromHref(href: string): string {
  const q = href.indexOf("?");
  return q >= 0 ? href.slice(q) : "";
}

function createBellowsId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildBellowsJoinHref(sessionId: SessionId, token: string): string {
  const path = `/apps/bellows/join/${sessionId}`;
  if (typeof window === "undefined") {
    return `${path}#token=${encodeURIComponent(token)}`;
  }

  const url = new URL(path, window.location.origin);
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}

function formatTimestamp(value: string | null): string {
  if (!value) return "Not available";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function describeInviteRole(roleCode: BellowsInviteRoleCode): string {
  switch (roleCode) {
    case "S2":
      return "Studio Seat Two";
    case "G1":
      return "Guest Seat One";
    case "G2":
      return "Guest Seat Two";
  }
}

function describeReadinessState(state: BellowsDeviceReadinessState | null | undefined): string {
  switch (state) {
    case "ready":
      return "Ready";
    case "blocked":
      return "Needs attention";
    case "pending":
      return "Checking";
    default:
      return "Unknown";
  }
}

function describeAudioActivity(activity: BellowsAudioActivityState): string {
  switch (activity) {
    case "active":
      return "Voice activity";
    case "silent":
      return "Listening";
    default:
      return "Mic idle";
  }
}

function resolveParticipantRoleCode(
  session: BellowsSession,
  participantId: ParticipantId | null,
): BellowsRoleCode {
  if (participantId) {
    const participant = session.participants[participantId];
    if (participant?.roleCode) {
      return participant.roleCode;
    }

    const slot = session.draft.participantSlots.find((entry) => entry.participantId === participantId);
    if (slot) {
      return slot.roleCode;
    }
  }

  return "S1";
}

function selectLatestGuestPresence(
  entries: readonly BellowsGuestPresencePayload[],
): BellowsGuestPresencePayload | null {
  let latest: BellowsGuestPresencePayload | null = null;

  for (const entry of entries) {
    if (!latest) {
      latest = entry;
      continue;
    }

    const currentTime = Date.parse(entry.updatedAt);
    const latestTime = Date.parse(latest.updatedAt);
    if (!Number.isFinite(latestTime) || currentTime > latestTime) {
      latest = entry;
    }
  }

  return latest;
}

function describeJoinLinkLifecycle(link: BellowsTongsJoinLinkRecord | null): string {
  if (!link) return "No link issued";
  if (link.revokedAt) return "Revoked";
  if (link.useCount >= link.maxUses) return "Use limit reached";
  return "Active";
}

function selectInviteLinkForRole(
  joinLinks: readonly BellowsTongsJoinLinkRecord[],
  roleCode: BellowsInviteRoleCode,
): BellowsTongsJoinLinkRecord | null {
  return joinLinks.find((link) =>
    link.roleCode === roleCode && !link.revokedAt && link.useCount < link.maxUses)
    ?? joinLinks.find((link) => link.roleCode === roleCode)
    ?? null;
}

function describeGuestInviteStatus(args: {
  roleCode: BellowsInviteRoleCode;
  link: BellowsTongsJoinLinkRecord | null;
  liveGuests: readonly BellowsGuestPresencePayload[];
}): {
  readonly label: string;
  readonly detail: string;
} {
  const readyCount = args.liveGuests.filter((guest) => guest.readiness.overall === "ready").length;
  if (readyCount > 0) {
    return {
      label: "Ready for host",
      detail: `${readyCount} live guest${readyCount === 1 ? "" : "s"} reached device-ready state on this seat.`,
    };
  }

  const blockedCount = args.liveGuests.filter((guest) => guest.readiness.overall === "blocked").length;
  if (blockedCount > 0) {
    return {
      label: "Permissions blocked",
      detail: `${blockedCount} guest${blockedCount === 1 ? "" : "s"} arrived, but Bellows still needs microphone or camera access.`,
    };
  }

  if (args.liveGuests.length > 0) {
    return {
      label: "Permissions pending",
      detail: `${args.liveGuests.length} live guest${args.liveGuests.length === 1 ? "" : "s"} arrived and Bellows is still checking devices.`,
    };
  }

  if (args.link?.lastUsedAt || (args.link?.useCount ?? 0) > 0) {
    return {
      label: "Guest arrived",
      detail: "A guest resolved this link, but no active presence is live on the session channel right now.",
    };
  }

  if (args.link && !args.link.revokedAt && args.link.useCount < args.link.maxUses) {
    return {
      label: "Link issued",
      detail: `Waiting for ${describeInviteRole(args.roleCode)} to open the invite link.`,
    };
  }

  if (args.link?.revokedAt) {
    return {
      label: "Link revoked",
      detail: "This seat has no active invite link right now.",
    };
  }

  if (args.link && args.link.useCount >= args.link.maxUses) {
    return {
      label: "Link used",
      detail: "This seat's latest link reached its use limit and should be replaced.",
    };
  }

  return {
    label: "Awaiting invite",
    detail: `Issue a join link when ${describeInviteRole(args.roleCode)} should enter Bellows.`,
  };
}

function createOffsetClock(startAt: number): () => BellowsOffsetMs {
  let current = startAt;

  return () => current++ as BellowsOffsetMs;
}

function readStoredWorkspaceId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_WORKSPACE_KEY)
      ?? window.localStorage.getItem(LEGACY_BARSTOCK_WORKSPACE_KEY);
  } catch {
    return null;
  }
}

function persistStoredWorkspaceId(workspaceId: string | null): void {
  if (typeof window === "undefined") return;

  try {
    if (workspaceId) {
      window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
      window.localStorage.setItem(LEGACY_BARSTOCK_WORKSPACE_KEY, workspaceId);
      return;
    }

    window.localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
    window.localStorage.removeItem(LEGACY_BARSTOCK_WORKSPACE_KEY);
  } catch {
    // ignore storage errors
  }
}

function describeUser(user: User | null): string {
  if (!user) return "Guest";

  const metadata = user.user_metadata ?? {};
  const displayName = typeof metadata.display_name === "string" && metadata.display_name.trim()
    ? metadata.display_name.trim()
    : typeof metadata.full_name === "string" && metadata.full_name.trim()
    ? metadata.full_name.trim()
    : null;

  return displayName
    ?? user.email?.trim()
    ?? user.phone?.trim()
    ?? `User ${user.id.slice(0, 8)}`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object") {
    const row = error as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };

    const parts = [
      typeof row.message === "string" ? row.message.trim() : "",
      typeof row.details === "string" ? row.details.trim() : "",
      typeof row.hint === "string" ? row.hint.trim() : "",
      typeof row.code === "string" ? `[${row.code.trim()}]` : "",
    ].filter(Boolean);

    if (parts.length > 0) {
      return parts.join(" ");
    }
  }

  return fallback;
}

function workspaceRoleRank(value: string | null | undefined): number {
  switch (value) {
    case "owner":
      return 4;
    case "admin":
      return 3;
    case "editor":
      return 2;
    case "viewer":
      return 1;
    default:
      return 0;
  }
}

function isAccessibleWorkspaceId(
  workspaceId: string | null,
  workspaces: Workspace[],
  hasLoadedWorkspaces: boolean,
): string | null {
  if (!workspaceId) return null;
  if (!hasLoadedWorkspaces) return workspaceId;
  return workspaces.some((workspace) => workspace.id === workspaceId) ? workspaceId : null;
}

function resolveHostParticipantId(session: BellowsSession): ParticipantId {
  if (session.authorityState.actingHostParticipantId) {
    return session.authorityState.actingHostParticipantId;
  }

  if (session.authorityState.hostParticipantId) {
    return session.authorityState.hostParticipantId;
  }

  const participants = Object.values(session.participants);
  const hostLikeParticipant = participants.find((participant) =>
    participant.authorityTier === "host" || participant.authorityTier === "co_host");
  if (hostLikeParticipant) {
    return hostLikeParticipant.participantId;
  }

  const firstParticipant = participants[0];
  if (firstParticipant) {
    return firstParticipant.participantId;
  }

  throw new Error("Bellows session has no participant available to act as host authority.");
}

function nextOffsetSeed(session: BellowsSession): number {
  return session.events.reduce((highest, event) => {
    const offset = Number(event.offsetMs);
    return Number.isFinite(offset) ? Math.max(highest, offset) : highest;
  }, -1) + 1;
}

function createHarnessState(session: BellowsSession): {
  readonly harness: BellowsOperatorConsoleHarness;
  readonly hostParticipantId: ParticipantId;
  readonly nextOffsetMs: () => BellowsOffsetMs;
} {
  const hostParticipantId = resolveHostParticipantId(session);
  const nextOffsetMs = createOffsetClock(nextOffsetSeed(session));
  const eventPrefix = createBellowsId("bellows-evt");
  let eventCounter = session.events.length;

  return {
    harness: createBellowsOperatorConsoleHarness({
      initialState: session,
      engineContext: {
        nextEventId: () => `${eventPrefix}-${++eventCounter}` as SessionEventId,
      },
      hostParticipantId,
      nextOffsetMs,
    }),
    hostParticipantId,
    nextOffsetMs,
  };
}

function createSeedSession(args: {
  workspaceId: WorkspaceId;
  hostUserId: UserId;
  workpieceId: WorkpieceId | null;
}): BellowsSession {
  const sessionId = asSessionId(createBellowsId("bellows-session"));
  const hostParticipantId = asParticipantId(createBellowsId("bellows-host"));

  return {
    sessionId,
    workspaceId: args.workspaceId,
    workpieceId: args.workpieceId,
    recordingCaptureAuthorityId: args.workpieceId
      ? (`bellows:${args.workpieceId}` as RecordingCaptureAuthorityId)
      : null,
    hostUserId: args.hostUserId,
    authorityState: {
      actingAuthorityState: "host_present",
      hostParticipantId,
      actingHostParticipantId: hostParticipantId,
      coHostParticipantIds: [],
    },
    draft: {
      sessionId,
      workspaceId: args.workspaceId,
      workpieceId: args.workpieceId,
      hostUserId: args.hostUserId,
      mode: "record_only",
      sessionType: "solo",
      title: "Bellows record-only session",
      participantSlots: [
        { roleCode: "S1", participantId: hostParticipantId },
      ],
      scriptReference: null,
      broadcastIntent: "none",
      broadcastTargets: [],
      scheduledTimeUtc: null,
    },
    participants: {
      [hostParticipantId]: {
        participantId: hostParticipantId,
        userId: args.hostUserId,
        displayName: "Host",
        roleCode: "S1",
        authorityTier: "host",
        presenceState: "ready",
        joinState: "approved",
        joinedAtOffsetMs: 0 as BellowsOffsetMs,
        leftAtOffsetMs: null,
      },
    } as BellowsSession["participants"],
    tracks: {},
    segments: {},
    machineState: {
      lifecycle: "idle",
      broadcast: "not_broadcasting",
      outcome: null,
    },
    recordingState: "idle",
    broadcastState: "not_broadcasting",
    uploadState: "not_started",
    sealState: "not_started",
    timeline: {
      t0OffsetMs: null,
      startTimeUtc: null,
      endTimeUtc: null,
      trackIds: [],
      segmentIds: [],
      syncMarkers: [],
    },
    integrityFlags: [],
    events: [],
  };
}

function createHostAction(
  type: string,
  payload: Record<string, unknown>,
  hostParticipantId: ParticipantId,
  nextOffsetMs: () => BellowsOffsetMs,
): BellowsSessionAction {
  return {
    source: "host",
    type,
    payload,
    meta: {
      actorId: hostParticipantId,
      offsetMs: nextOffsetMs(),
    },
  } as BellowsSessionAction;
}

function createEngineAction(
  type: string,
  payload: Record<string, unknown>,
  actorId: "engine" | "system",
  source: "engine" | "capture",
  nextOffsetMs: () => BellowsOffsetMs,
): BellowsSessionAction {
  return {
    source,
    type,
    payload,
    meta: {
      actorId,
      offsetMs: nextOffsetMs(),
    },
  } as BellowsSessionAction;
}

function resolveActorType(
  session: BellowsSession,
  action: BellowsSessionAction,
): BellowsEventActorType | null {
  const actorId = action.meta.actorId;

  if (actorId === "engine") return "engine";
  if (actorId === "system") return "system";

  const participant = session.participants[actorId as ParticipantId];
  if (!participant) return null;

  if (participant.authorityTier === "host") return "host";
  if (participant.authorityTier === "co_host") return "co_host";
  return "participant";
}

function classifyCheckpointKind(
  action: BellowsSessionAction,
  session: BellowsSession,
): BellowsTongsCheckpointKind {
  if (action.type === "HOST_UPDATE_DRAFT") return "draft_updated";
  if (action.source === "recovery") return "recovery_checkpoint";
  if (session.machineState.lifecycle === "archived" || action.type === "ARCHIVE_REQUESTED") {
    return "archive_checkpoint";
  }
  if (
    session.machineState.lifecycle === "verifying_integrity"
    || session.machineState.lifecycle === "assembling_manifest"
  ) {
    return "integrity_checkpoint";
  }
  if (
    session.machineState.lifecycle === "sealing_session"
    || session.machineState.lifecycle === "sealed"
    || session.machineState.lifecycle === "incomplete_capture"
    || session.machineState.lifecycle === "failed_capture"
  ) {
    return "seal_checkpoint";
  }
  return "runtime_transition";
}

function buildCheckpointDelta(
  action: BellowsSessionAction,
  result: BellowsRuntimeDispatchResult,
): Readonly<Record<string, unknown>> {
  return {
    transitionKind: result.transition.kind,
    lifecycleBefore: result.previousState.machineState.lifecycle,
    lifecycleAfter: result.currentState.machineState.lifecycle,
    effectDispatches: result.effectDispatches.map((dispatch) => ({
      adapter: dispatch.adapter,
      effectType: dispatch.effectType,
    })),
    actionSource: action.source,
    actionType: action.type,
    rejection:
      result.transition.kind === "rejected"
        ? {
          code: result.transition.rejection.code,
          message: result.transition.rejection.message,
        }
        : null,
  };
}

function buildBlockedRecoveryMessage(args: {
  scopeLabel: string;
  sessionId: SessionId;
  lifecycle: BellowsLifecycleState;
  checkpointId: string | null;
  checkpointSchemaVersion: number | null;
}): string {
  if (!args.checkpointId) {
    return `${args.scopeLabel} Bellows session ${args.sessionId} is in ${args.lifecycle} but has no latest recovery checkpoint. Tongs truth must be repaired before this console can continue.`;
  }

  if (
    args.checkpointSchemaVersion !== null
    && args.checkpointSchemaVersion !== BELLOWS_TONGS_RECOVERY_SNAPSHOT_SCHEMA_VERSION
  ) {
    return `${args.scopeLabel} Bellows session ${args.sessionId} points at checkpoint ${args.checkpointId} with snapshot schema ${args.checkpointSchemaVersion}. This console only supports schema ${BELLOWS_TONGS_RECOVERY_SNAPSHOT_SCHEMA_VERSION}.`;
  }

  return `${args.scopeLabel} Bellows session ${args.sessionId} has an unusable recovery checkpoint. Tongs truth must be repaired before this console can continue.`;
}

function isSupportedRecoveryCheckpoint(
  checkpoint: BellowsTongsRecoveryCheckpointRecord,
): boolean {
  return checkpoint.snapshotSchemaVersion === BELLOWS_TONGS_RECOVERY_SNAPSHOT_SCHEMA_VERSION;
}

function findLatestSupportedCheckpoint(
  checkpoints: readonly BellowsTongsRecoveryCheckpointRecord[],
): BellowsTongsRecoveryCheckpointRecord | null {
  for (let index = checkpoints.length - 1; index >= 0; index -= 1) {
    const checkpoint = checkpoints[index];
    if (isSupportedRecoveryCheckpoint(checkpoint)) {
      return checkpoint;
    }
  }

  return null;
}

function findBaselineSupportedCheckpoint(
  checkpoints: readonly BellowsTongsRecoveryCheckpointRecord[],
): BellowsTongsRecoveryCheckpointRecord | null {
  for (const checkpoint of checkpoints) {
    if (isSupportedRecoveryCheckpoint(checkpoint)) {
      return checkpoint;
    }
  }

  return null;
}

function findPreviousPhaseCheckpoint(
  checkpoints: readonly BellowsTongsRecoveryCheckpointRecord[],
): BellowsTongsRecoveryCheckpointRecord | null {
  const latest = findLatestSupportedCheckpoint(checkpoints);
  if (!latest) return null;

  for (let index = checkpoints.length - 1; index >= 0; index -= 1) {
    const checkpoint = checkpoints[index];
    if (!isSupportedRecoveryCheckpoint(checkpoint)) continue;
    if (checkpoint.checkpointId === latest.checkpointId) continue;
    if (checkpoint.lifecycleState !== latest.lifecycleState) {
      return checkpoint;
    }
  }

  return null;
}

function deriveRecoveryRestoreTargets(
  checkpoints: readonly BellowsTongsRecoveryCheckpointRecord[],
): BellowsRecoveryRestoreTargets {
  return {
    latest: findLatestSupportedCheckpoint(checkpoints),
    baseline: findBaselineSupportedCheckpoint(checkpoints),
    previousPhase: findPreviousPhaseCheckpoint(checkpoints),
  };
}

function humanizeCode(value: string): string {
  const label = value
    .trim()
    .toLowerCase()
    .replace(/_/g, " ");
  if (!label) return value;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function describeLifecycleForOperator(lifecycle: BellowsLifecycleState): string {
  switch (lifecycle) {
    case "idle":
      return "Bellows is idle and ready for setup.";
    case "configuring":
      return "Session setup is open and draft changes are allowed.";
    case "linking_accounts":
      return "Account linking is in progress.";
    case "inviting":
      return "Invite generation is in progress.";
    case "waiting_for_participants":
      return "Waiting for participants before preflight can proceed.";
    case "preflight_ready":
      return "Participants are ready and Bellows can run preflight.";
    case "preflight_checks":
      return "Preflight is running and checking studio readiness.";
    case "ready_to_start":
      return "Preflight passed; microphones detected and Bellows is ready to start.";
    case "countdown":
      return "Countdown is live and Bellows is preparing the start.";
    case "sync_initializing":
      return "Countdown complete; initializing sync.";
    case "recording_active":
      return "Capture is live for all required participants.";
    case "recording_degraded":
      return "Capture is live with degraded participant coverage.";
    case "recording_offline_local":
      return "Remote capture degraded; Bellows is relying on local recovery.";
    case "recording_rejoining":
      return "A participant is rejoining while Bellows keeps the session alive.";
    case "finalizing_local":
      return "Capture has stopped and local segments are finalizing.";
    case "uploading":
      return "Uploads are in progress.";
    case "upload_degraded":
      return "Uploads are degraded and may need operator attention.";
    case "upload_paused":
      return "Uploads are paused.";
    case "upload_resuming":
      return "Bellows is resuming pending uploads.";
    case "upload_complete_pending_verification":
      return "Uploads complete; verification pending.";
    case "verifying_integrity":
      return "Upload verification is in progress.";
    case "assembling_manifest":
      return "Verification passed; assembling the session package.";
    case "sealing_session":
      return "Session sealing in progress.";
    case "sealed":
      return "Session sealed; recovery state finalized.";
    case "incomplete_capture":
      return "Capture completed with gaps and needs review.";
    case "failed_capture":
      return "Capture failed and recovery review is required.";
    case "archived":
      return "Session archived; operator actions are closed.";
  }
}

function describeActionTitle(actionType: BellowsOperatorDispatchRecord["actionType"]): string {
  switch (actionType) {
    case "HOST_BEGIN_SETUP":
      return "Setup opened";
    case "HOST_UPDATE_DRAFT":
      return "Draft updated";
    case "HOST_BEGIN_ACCOUNT_LINK":
      return "Account linking started";
    case "HOST_BEGIN_INVITES":
      return "Invite generation started";
    case "HOST_WAIT_FOR_PARTICIPANTS":
      return "Waiting for participants";
    case "HOST_RUN_PREFLIGHT":
      return "Preflight started";
    case "HOST_START_SHOW":
      return "Show start accepted";
    case "HOST_ABORT_START":
      return "Countdown canceled";
    case "CAPTURE_STARTED_FOR_ALL_REQUIRED_PARTICIPANTS":
      return "Capture confirmed";
    case "CAPTURE_STARTED_WITH_MISSING_PARTICIPANT":
      return "Capture started degraded";
    case "HOST_END_SESSION":
      return "Session ended";
    case "LOCAL_SEGMENTS_FINALIZED":
      return "Local segments finalized";
    case "BEGIN_INTEGRITY_VERIFICATION":
      return "Verification started";
    case "ARCHIVE_REQUESTED":
      return "Archive requested";
    default:
      return humanizeCode(actionType);
  }
}

function formatStudioShellReport(
  observation: BellowsStudioShellObservation,
): BellowsOperatorReport {
  if (observation.effectType === "run_preflight_checks") {
    if (observation.followUpActionType === "PREFLIGHT_PASSED") {
      return {
        title: "Preflight passed",
        detail: "Microphones detected and the studio is ready to start.",
        stateLabel: "Studio ready",
        technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
      };
    }

    if (observation.followUpActionType === "PREFLIGHT_FAILED") {
      return {
        title: "Preflight blocked",
        detail: "A studio readiness check failed and Bellows returned to setup.",
        stateLabel: "Operator attention needed",
        technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
      };
    }

    return {
      title: "Preflight running",
      detail: "Bellows is checking studio readiness before the countdown.",
      stateLabel: "Waiting for preflight result",
      technical: `${observation.triggerActionType} -> manual`,
    };
  }

  if (observation.followUpActionType === "COUNTDOWN_COMPLETED") {
    return {
      title: "Countdown complete",
      detail: "Bellows is initializing sync and preparing capture.",
      stateLabel: "Sync initialization",
      technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
    };
  }

  return {
    title: "Countdown started",
    detail: "Bellows is holding at countdown until the operator confirms the next move.",
    stateLabel: "Countdown live",
    technical: `${observation.triggerActionType} -> manual`,
  };
}

function formatPersistenceReport(
  observation: BellowsPersistenceObservation,
): BellowsOperatorReport {
  switch (observation.effectType) {
    case "resume_pending_uploads":
      if (observation.followUpActionType === "UPLOADS_COMPLETE") {
        return {
          title: "Upload recovery complete",
          detail: "Pending uploads were resolved and Bellows can continue recovery safely.",
          stateLabel: "Recovery clear",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      if (observation.followUpActionType === "UPLOAD_DEGRADED") {
        return {
          title: "Upload recovery degraded",
          detail: "Bellows resumed uploads, but the session still needs operator attention.",
          stateLabel: "Degraded recovery",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      if (observation.followUpActionType === "UPLOAD_PAUSED") {
        return {
          title: "Upload recovery paused",
          detail: "Bellows paused upload recovery and is waiting for the next operator decision.",
          stateLabel: "Paused",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      return {
        title: "Upload recovery running",
        detail: "Bellows is evaluating pending uploads before it can continue.",
        stateLabel: "Recovery in progress",
        technical: `${observation.triggerActionType} -> manual`,
      };

    case "verify_integrity":
      if (observation.followUpActionType === "INTEGRITY_VERIFIED") {
        return {
          title: "Upload verification passed",
          detail: "Bellows verified the uploaded material and can move toward sealing.",
          stateLabel: "Verification clear",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      if (observation.followUpActionType === "INTEGRITY_PARTIAL_BUT_USABLE") {
        return {
          title: "Upload verification usable with gaps",
          detail: "Bellows found issues, but the session can still proceed toward sealing.",
          stateLabel: "Usable with warnings",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      if (observation.followUpActionType === "INTEGRITY_FATAL") {
        return {
          title: "Upload verification failed",
          detail: "Bellows found a fatal integrity issue and the session is no longer safe to seal cleanly.",
          stateLabel: "Fatal verification issue",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      return {
        title: "Upload verification pending",
        detail: "Bellows is still validating the upload set.",
        stateLabel: "Verification pending",
        technical: `${observation.triggerActionType} -> manual`,
      };

    case "assemble_manifest":
      if (observation.followUpActionType === "MANIFEST_ASSEMBLED") {
        return {
          title: "Session package assembled",
          detail: "Bellows prepared the session manifest and is ready for sealing.",
          stateLabel: "Manifest ready",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      return {
        title: "Manifest assembly pending",
        detail: "Bellows is holding before the session package is finalized.",
        stateLabel: "Waiting for manifest",
        technical: `${observation.triggerActionType} -> manual`,
      };

    case "seal_session_record":
      if (observation.followUpActionType === "SESSION_SEALED") {
        return {
          title: "Session sealed",
          detail: "Bellows finalized the session record and recovery truth is locked.",
          stateLabel: "Sealed",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      if (observation.followUpActionType === "SESSION_SEALED_WITH_GAPS") {
        return {
          title: "Session sealed with gaps",
          detail: "Bellows closed the session, but the final record carries known gaps.",
          stateLabel: "Sealed with warnings",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      if (observation.followUpActionType === "SESSION_SEAL_FAILED_FATAL") {
        return {
          title: "Session sealing failed",
          detail: "Bellows could not complete sealing and the session requires recovery review.",
          stateLabel: "Seal failure",
          technical: `${observation.triggerActionType} -> ${observation.followUpActionType}`,
        };
      }

      return {
        title: "Session sealing in progress",
        detail: "Bellows is finalizing the session record.",
        stateLabel: "Sealing",
        technical: `${observation.triggerActionType} -> manual`,
      };
  }
}

function formatDispatchReport(
  record: BellowsOperatorDispatchRecord,
): BellowsOperatorReport {
  if (record.transitionKind === "rejected") {
    return {
      title: `${describeActionTitle(record.actionType)} blocked`,
      detail: record.rejection?.message ?? "Bellows rejected the action.",
      stateLabel: `Held in ${humanizeCode(record.lifecycleBefore)}`,
      technical:
        `${record.actionSource}:${record.actionType}`
        + (record.rejection?.code ? ` -> ${record.rejection.code}` : ""),
    };
  }

  return {
    title: describeActionTitle(record.actionType),
    detail: describeLifecycleForOperator(record.lifecycleAfter),
    stateLabel: `${humanizeCode(record.lifecycleBefore)} -> ${humanizeCode(record.lifecycleAfter)}`,
    technical:
      record.effectDispatches.length > 0
        ? `${record.actionSource}:${record.actionType} | ${record.effectDispatches.map((dispatch) => `${dispatch.adapter}:${dispatch.effectType}`).join(", ")}`
        : `${record.actionSource}:${record.actionType}`,
  };
}

function canArchive(lifecycle: BellowsLifecycleState): boolean {
  return lifecycle === "sealed"
    || lifecycle === "incomplete_capture"
    || lifecycle === "failed_capture";
}

function canEndSession(lifecycle: BellowsLifecycleState): boolean {
  return lifecycle === "recording_active"
    || lifecycle === "recording_degraded"
    || lifecycle === "recording_offline_local"
    || lifecycle === "recording_rejoining";
}

function formatDispatchSummary(
  snapshot: BellowsOperatorConsoleSnapshot,
  options: { checkpointStored?: boolean } = {},
): string {
  const last = snapshot.dispatchLog.at(-1);

  if (!last) {
    return "Bellows is waiting for the first operator action.";
  }

  if (last.transitionKind === "rejected") {
    const base = `${describeActionTitle(last.actionType)} blocked: ${last.rejection?.message ?? "Unknown rejection."}`;
    return options.checkpointStored ? `${base} Checkpoint stored; recovery safe.` : base;
  }

  const base = describeLifecycleForOperator(last.lifecycleAfter);
  return options.checkpointStored ? `${base} Checkpoint stored; recovery safe.` : base;
}

export default function BellowsStandalone() {
  const repository = useMemo<NurseryBellowsTongsRepository>(
    () => createBellowsTongsRepository(tongsSupabase),
    [],
  );
  const location = useLocation();
  const navigate = useNavigate();
  const routeContext = useMemo(
    () => parseForgeRouteContext(location.search),
    [location.search],
  );
  useWorkspaceBootstrap({ episodeId: routeContext.workpieceId ?? undefined });

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [hasLoadedWorkspaces, setHasLoadedWorkspaces] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [storedWorkspaceId, setStoredWorkspaceId] = useState<string | null>(() => readStoredWorkspaceId());

  const [runtimeShell, setRuntimeShell] = useState<BellowsRuntimeShell | null>(null);
  const [snapshot, setSnapshot] = useState<BellowsOperatorConsoleSnapshot | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("Bellows is waiting for persisted runtime truth.");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bootstrapMessage, setBootstrapMessage] = useState("Bellows is waiting for workspace context.");
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [loadingRuntime, setLoadingRuntime] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const pendingLoadModeRef = useRef<"auto" | "forceFresh">("auto");
  const pendingReloadSummaryRef = useRef<string | null>(null);
  const [recoveryTargets, setRecoveryTargets] = useState<BellowsRecoveryRestoreTargets>({
    latest: null,
    baseline: null,
    previousPhase: null,
  });
  const [loadingRecoveryTargets, setLoadingRecoveryTargets] = useState(false);
  const [recoveryTargetsError, setRecoveryTargetsError] = useState<string | null>(null);
  const [joinLinks, setJoinLinks] = useState<readonly BellowsTongsJoinLinkRecord[]>([]);
  const [loadingJoinLinks, setLoadingJoinLinks] = useState(false);
  const [joinLinksError, setJoinLinksError] = useState<string | null>(null);
  const [inviteStatusMessage, setInviteStatusMessage] = useState(
    "Issue a join link to invite S2, G1, or G2 into the live Bellows session.",
  );
  const [participantPresenceEntries, setParticipantPresenceEntries] = useState<readonly BellowsParticipantPresencePayload[]>([]);
  const [invitePresenceError, setInvitePresenceError] = useState<string | null>(null);
  const [hostSessionSignalError, setHostSessionSignalError] = useState<string | null>(null);
  const [joinLinkUrls, setJoinLinkUrls] = useState<Record<string, string>>({});
  const [hostPresenceConnected, setHostPresenceConnected] = useState(false);
  const hostPreviewRef = useRef<HTMLVideoElement | null>(null);
  const hostPresenceChannelRef = useRef<BellowsPresenceConnection | null>(null);
  const hostPresenceJoinedAtRef = useRef<string | null>(null);
  const publishedHostPresenceRef = useRef<string>("");
  const publishedHostSessionSignalRef = useRef<string>("");
  const recordOnlyControllerRef = useRef<BellowsRecordOnlyCaptureController | null>(null);
  const [recordOnlyStatus, setRecordOnlyStatus] = useState<BellowsRecordOnlyStatus>({
    phase: "idle",
    segment: null,
    partCount: 0,
    bytesHeldLocally: 0,
    uploadedPartCount: 0,
    message: "Waiting for a canonical Bellows session.",
  });
  const [creatorTitle, setCreatorTitle] = useState("Untitled recording");
  const [elapsedMs, setElapsedMs] = useState(0);
  const recordingStartedAtRef = useRef<number | null>(null);
  const workpieceOperationKeyRef = useRef(`bellows:create:${crypto.randomUUID()}`);
  const [storageReadiness, setStorageReadiness] = useState<{
    readonly supported: boolean;
    readonly quotaBytes: number | null;
    readonly usageBytes: number | null;
  }>({ supported: false, quotaBytes: null, usageBytes: null });
  const gateACompatibility = useMemo(() => readBellowsGateACompatibility(), []);

  const viewerLabel = describeUser(authUser);
  const isAuthenticated = Boolean(authUser);
  const accessibleRouteWorkspaceId = useMemo(
    () => isAccessibleWorkspaceId(routeContext.workspaceId, workspaces, hasLoadedWorkspaces),
    [hasLoadedWorkspaces, routeContext.workspaceId, workspaces],
  );
  const accessibleStoredWorkspaceId = useMemo(
    () => (isAuthenticated
      ? isAccessibleWorkspaceId(storedWorkspaceId, workspaces, hasLoadedWorkspaces)
      : null),
    [hasLoadedWorkspaces, isAuthenticated, storedWorkspaceId, workspaces],
  );
  const workspaceId = accessibleRouteWorkspaceId
    ?? accessibleStoredWorkspaceId
    ?? (hasLoadedWorkspaces ? workspaces[0]?.id ?? null : null);
  const activeWorkspace = workspaces.find((workspace) => workspace.id === workspaceId) ?? null;
  const workspaceName = activeWorkspace?.name ?? null;
  const workspaceRole = activeWorkspace?.role ?? null;
  const loginHref = `/login?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`;
  const backHref = buildForgeRouteHref("/app", {
    workspaceId,
  });
  const resetWorkspaceContextState = useCallback(() => {
    setWorkspaces([]);
    setWorkspaceError(null);
    setLoadingWorkspaces(false);
    setHasLoadedWorkspaces(true);
  }, []);
  const beginWorkspaceContextLoad = useCallback(() => {
    setLoadingWorkspaces(true);
    setHasLoadedWorkspaces(false);
    setWorkspaceError(null);
  }, []);
  const syncStoredWorkspaceContext = useCallback((nextWorkspaceId: string | null) => {
    setStoredWorkspaceId((current) => current === nextWorkspaceId ? current : nextWorkspaceId);
  }, []);
  const applyRuntimeBootstrapIdleState = useCallback((message: string, error: string | null = null) => {
    setRuntimeShell(null);
    setSnapshot(null);
    setLoadingRuntime(false);
    setBootstrapError(error);
    setBootstrapMessage(message);
  }, []);
  const beginRuntimeBootstrapLoad = useCallback((message: string) => {
    setLoadingRuntime(true);
    setBusyAction(null);
    setErrorMessage(null);
    setBootstrapError(null);
    setBootstrapMessage(message);
  }, []);
  const applyRuntimeBootstrapSuccess = useCallback((
    nextRuntimeShell: BellowsRuntimeShell,
    nextSnapshot: BellowsOperatorConsoleSnapshot,
    nextStatusMessage: string,
  ) => {
    setRuntimeShell(nextRuntimeShell);
    setSnapshot(nextSnapshot);
    setDraftTitle(nextSnapshot.session.draft.title);
    setStatusMessage(nextStatusMessage);
    setBootstrapMessage(nextStatusMessage);
  }, []);
  const resetRecoveryTargetsState = useCallback((error: string | null = null) => {
    setRecoveryTargets({
      latest: null,
      baseline: null,
      previousPhase: null,
    });
    setRecoveryTargetsError(error);
    setLoadingRecoveryTargets(false);
  }, []);
  const beginRecoveryTargetsLoad = useCallback(() => {
    setLoadingRecoveryTargets(true);
    setRecoveryTargetsError(null);
  }, []);
  const resetJoinLinksState = useCallback(() => {
    setJoinLinks([]);
    setJoinLinksError(null);
    setLoadingJoinLinks(false);
    setJoinLinkUrls({});
  }, []);
  const beginJoinLinksLoad = useCallback((sessionId: SessionId) => {
    setLoadingJoinLinks(true);
    setJoinLinksError(null);
    setJoinLinkUrls(readBellowsHostInviteUrls(sessionId));
  }, []);
  const clearHostPresenceState = useCallback((args?: {
    participantEntries?: readonly BellowsParticipantPresencePayload[];
    invitePresenceError?: string | null;
    hostSessionSignalError?: string | null;
  }) => {
    setParticipantPresenceEntries(args?.participantEntries ?? []);
    setInvitePresenceError(args?.invitePresenceError ?? null);
    setHostSessionSignalError(args?.hostSessionSignalError ?? null);
    setHostPresenceConnected(false);
    hostPresenceChannelRef.current = null;
    hostPresenceJoinedAtRef.current = null;
    publishedHostPresenceRef.current = "";
    publishedHostSessionSignalRef.current = "";
  }, []);
  const bellowsEpisodeReadModel = useMemo(() => {
    const episodeId = routeContext.workpieceId?.trim() ?? "";
    const title = (draftTitle || snapshot?.session.draft.title || "").trim();
    if (!episodeId || !snapshot?.session || !title) return null;
    return {
      episodeId,
      title,
      phase: "record",
      displayStatus: resolveBellowsEpisodeDisplayStatus(snapshot.session.recordingState),
      sessionId: snapshot.session.sessionId,
    } satisfies EpisodeWorkspaceReadModel;
  }, [draftTitle, routeContext.workpieceId, snapshot?.session]);
  useEpisodeWorkspaceLoading(
    routeContext.workpieceId ?? null,
    Boolean(routeContext.workpieceId && loadingRuntime && !bellowsEpisodeReadModel),
  );
  useEpisodeWorkspaceReadModel(bellowsEpisodeReadModel);

  useEffect(() => {
    let active = true;

    const applyUser = (user: User | null) => {
      if (!active) return;
      setAuthUser(user);
    };

    void supabase.auth.getUser().then(({ data }) => {
      applyUser(data.user ?? null);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authUser?.id) {
      resetWorkspaceContextState();
      return;
    }

    let active = true;
    beginWorkspaceContextLoad();

    void listMyWorkspaces()
      .then((nextWorkspaces) => {
        if (!active) return;
        setWorkspaces(nextWorkspaces);
      })
      .catch((error) => {
        if (!active) return;
        setWorkspaceError(getErrorMessage(error, "Bellows could not load workspace context."));
      })
      .finally(() => {
        if (!active) return;
        setLoadingWorkspaces(false);
        setHasLoadedWorkspaces(true);
      });

    return () => {
      active = false;
    };
  }, [authUser?.id, beginWorkspaceContextLoad, resetWorkspaceContextState]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const syncWorkspaceContext = () => {
      setStoredWorkspaceId(readStoredWorkspaceId());
    };

    window.addEventListener("storage", syncWorkspaceContext);
    window.addEventListener("focus", syncWorkspaceContext);
    return () => {
      window.removeEventListener("storage", syncWorkspaceContext);
      window.removeEventListener("focus", syncWorkspaceContext);
    };
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    persistStoredWorkspaceId(workspaceId);
    syncStoredWorkspaceContext(workspaceId);
  }, [syncStoredWorkspaceContext, workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;

    const nextHref = buildForgeRouteHref(location.pathname, {
      search: location.search,
      workspaceId,
      workpieceId: routeContext.workpieceId,
    });
    const nextSearch = searchFromHref(nextHref);
    if (nextSearch === location.search) return;

    navigate(
      {
        pathname: location.pathname,
        search: nextSearch,
      },
      { replace: true },
    );
  }, [location.pathname, location.search, navigate, routeContext.workpieceId, workspaceId]);

  useEffect(() => {
    if (!authUser?.id) {
      applyRuntimeBootstrapIdleState("Sign in to load Bellows from Tongs.");
      return;
    }

    if (!hasLoadedWorkspaces && !workspaceError) {
      applyRuntimeBootstrapIdleState("Loading workspace context...");
      return;
    }

    if (!workspaceId) {
      applyRuntimeBootstrapIdleState(
        loadingWorkspaces
          ? "Loading workspace context..."
          : workspaceError
          ? workspaceError
          : "Bellows needs an active workspace before it can load runtime truth.",
      );
      return;
    }

    let active = true;
    const workspace = asWorkspaceId(workspaceId);
    const hostUserId = asUserId(authUser.id);
    const loadMode = pendingLoadModeRef.current;
    pendingLoadModeRef.current = "auto";

    beginRuntimeBootstrapLoad(
      loadMode === "forceFresh"
        ? "Creating a fresh Bellows session in Tongs..."
        : "Loading Bellows from Tongs...",
    );

    void (async () => {
      try {
        let session: BellowsSession;
        let sessionOriginLabel = "Tongs resume";
        let nextStatusMessage = "Rehydrated Bellows from Tongs.";

        if (loadMode === "forceFresh") {
          session = createSeedSession({
            workspaceId: workspace,
            hostUserId,
            workpieceId: (routeContext.workpieceId ?? null) as WorkpieceId | null,
          });
          await repository.createSessionHeader({ session });
          await repository.appendRecoveryCheckpoint({
            session,
            checkpointKind: "session_created",
            triggerActionSource: "engine",
            triggerActionType: "SESSION_CREATED",
            actorType: "engine",
            actorId: "engine",
            occurredAt: new Date().toISOString(),
            delta: {
              bootstrapMode: "forceFresh",
            },
          });
          sessionOriginLabel = "Fresh session";
          nextStatusMessage = "Created a fresh Bellows session in Tongs. Checkpoint stored; recovery safe.";
        } else {
          const openBundle = await repository.loadMostRecentOpenSession(workspace);

          if (openBundle) {
            if (!supportsBellowsRehydration(openBundle)) {
              throw new Error(buildBlockedRecoveryMessage({
                scopeLabel: "Active",
                sessionId: openBundle.header.sessionId,
                lifecycle: openBundle.header.lifecycleState,
                checkpointId: openBundle.header.latestCheckpointId,
                checkpointSchemaVersion: openBundle.latestCheckpoint?.snapshotSchemaVersion ?? null,
              }));
            }

            session = openBundle.latestCheckpoint.sessionSnapshot;
            sessionOriginLabel = "Active resume";
            nextStatusMessage = `Rehydrated Bellows from checkpoint ${openBundle.latestCheckpoint.checkpointId}.`;
          } else {
            const latestBundle = await repository.loadMostRecentSession(workspace);

            if (!latestBundle) {
              session = createSeedSession({
                workspaceId: workspace,
                hostUserId,
                workpieceId: (routeContext.workpieceId ?? null) as WorkpieceId | null,
              });
              await repository.createSessionHeader({ session });
              await repository.appendRecoveryCheckpoint({
                session,
                checkpointKind: "session_created",
                triggerActionSource: "engine",
                triggerActionType: "SESSION_CREATED",
                actorType: "engine",
                actorId: "engine",
                occurredAt: new Date().toISOString(),
                delta: {
                  bootstrapMode: "auto_create",
                },
              });
              sessionOriginLabel = "Fresh session";
              nextStatusMessage = "Created a new Bellows session in Tongs. Checkpoint stored; recovery safe.";
            } else {
              if (!supportsBellowsRehydration(latestBundle)) {
                throw new Error(buildBlockedRecoveryMessage({
                  scopeLabel: "Latest",
                  sessionId: latestBundle.header.sessionId,
                  lifecycle: latestBundle.header.lifecycleState,
                  checkpointId: latestBundle.header.latestCheckpointId,
                  checkpointSchemaVersion: latestBundle.latestCheckpoint?.snapshotSchemaVersion ?? null,
                }));
              }

              session = latestBundle.latestCheckpoint.sessionSnapshot;
              sessionOriginLabel = isBellowsTerminalLifecycle(latestBundle.header.lifecycleState)
                ? "Terminal load"
                : "Latest session";
              nextStatusMessage = isBellowsTerminalLifecycle(latestBundle.header.lifecycleState)
                ? "Loaded the latest terminal Bellows session from Tongs."
                : "Loaded the latest Bellows session from Tongs.";
            }
          }
        }

        if (pendingReloadSummaryRef.current) {
          sessionOriginLabel = "Recovery restore";
          nextStatusMessage = pendingReloadSummaryRef.current;
          pendingReloadSummaryRef.current = null;
        }

        const harnessState = createHarnessState(session);
        const nextSnapshot = harnessState.harness.getSnapshot();

        if (!active) return;

        applyRuntimeBootstrapSuccess({
          ...harnessState,
          sessionOriginLabel,
        }, nextSnapshot, nextStatusMessage);
      } catch (error) {
        if (!active) return;
        applyRuntimeBootstrapIdleState(
          "Bellows is waiting for persisted runtime truth.",
          getErrorMessage(error, "Bellows could not load persisted runtime truth."),
        );
      } finally {
        if (active) {
          setLoadingRuntime(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [
    authUser?.id,
    applyRuntimeBootstrapIdleState,
    applyRuntimeBootstrapSuccess,
    beginRuntimeBootstrapLoad,
    hasLoadedWorkspaces,
    loadingWorkspaces,
    reloadToken,
    repository,
    routeContext.workpieceId,
    workspaceError,
    workspaceId,
  ]);

  const session = snapshot?.session ?? null;
  const studioShellObservations = snapshot?.studioShellObservations ?? [];
  const persistenceObservations = snapshot?.persistenceObservations ?? [];
  const dispatchLog = snapshot?.dispatchLog ?? [];
  const persistenceSnapshots = snapshot?.persistenceSnapshots ?? [];
  const currentHostParticipantId = runtimeShell?.hostParticipantId ?? null;
  const currentSessionId = session?.sessionId ?? null;
  const currentHostRoleCode = session
    ? resolveParticipantRoleCode(session, currentHostParticipantId)
    : "S1";
  const hostLocalMedia = useBellowsLocalMediaReadiness(
    Boolean(session && runtimeShell && hostPresenceConnected),
  );
  const hostPresenceAudioLevelPct = Math.max(
    0,
    Math.min(100, Math.round(hostLocalMedia.audioLevelPct / 10) * 10),
  );

  useEffect(() => {
    if (!currentSessionId || !workspaceId || !currentHostParticipantId || !routeContext.workpieceId) {
      recordOnlyControllerRef.current = null;
      return;
    }
    const controller = createBellowsRecordOnlyCaptureController({
      workspaceId: asWorkspaceId(workspaceId),
      sessionId: currentSessionId,
      participantId: currentHostParticipantId,
      workpieceId: routeContext.workpieceId as WorkpieceId,
      onStatus: setRecordOnlyStatus,
    });
    recordOnlyControllerRef.current = controller;
    void controller.inspectRecovery().catch((error: unknown) => {
      setRecordOnlyStatus((current) => ({
        ...current,
        phase: "failed",
        message: getErrorMessage(error, "Bellows could not inspect local recovery custody."),
      }));
    });
    void readBellowsStorageReadiness().then(setStorageReadiness).catch(() => {
      setStorageReadiness({ supported: false, quotaBytes: null, usageBytes: null });
    });
    return () => {
      if (recordOnlyControllerRef.current === controller) {
        recordOnlyControllerRef.current = null;
      }
    };
  }, [currentHostParticipantId, currentSessionId, routeContext.workpieceId, workspaceId]);

  useToolExit(() => ["recording", "uploading", "recoverable"].includes(recordOnlyStatus.phase)
    ? "Finish saving or recover the recording before leaving Bellows." : null);
  useEffect(() => {
    const unsafe = recordOnlyStatus.phase === "recording"
      || recordOnlyStatus.phase === "uploading"
      || recordOnlyStatus.phase === "recoverable";
    if (!unsafe) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const inspectOnVisible = () => {
      if (document.visibilityState === "visible") {
        void recordOnlyControllerRef.current?.inspectRecovery();
      }
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    document.addEventListener("visibilitychange", inspectOnVisible);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("visibilitychange", inspectOnVisible);
    };
  }, [recordOnlyStatus.phase]);

  useEffect(() => {
    if (recordOnlyStatus.phase !== "recording") return;
    if (recordingStartedAtRef.current === null) recordingStartedAtRef.current = performance.now();
    const update = () => setElapsedMs(Math.max(0, performance.now() - (recordingStartedAtRef.current ?? performance.now())));
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [recordOnlyStatus.phase]);
  const guestPresenceSignalKey = useMemo(
    () => participantPresenceEntries
      .filter((entry) => entry.participantKind === "guest")
      .map((entry) => entry.presenceKey)
      .sort()
      .join("|"),
    [participantPresenceEntries],
  );
  const outboundHostSessionSignal = useMemo<BellowsHostSessionSignal | null>(
    () => session
      ? buildBellowsHostSessionSignal({
        sessionId: session.sessionId,
        lifecycle: session.machineState.lifecycle,
        hostParticipantId: currentHostParticipantId,
        hostDisplayName: viewerLabel,
      })
      : null,
    [
      currentHostParticipantId,
      session,
      viewerLabel,
    ],
  );

  useEffect(() => {
    const node = hostPreviewRef.current;
    if (!node) return;

    node.srcObject = hostLocalMedia.stream;
    return () => {
      if (node.srcObject === hostLocalMedia.stream) {
        node.srcObject = null;
      }
    };
  }, [hostLocalMedia.stream]);

  useEffect(() => {
    if (!session) {
      resetRecoveryTargetsState();
      return;
    }

    let active = true;
    beginRecoveryTargetsLoad();

    void repository.loadRecoveryStream(session.sessionId)
      .then((checkpoints) => {
        if (!active) return;
        setRecoveryTargets(deriveRecoveryRestoreTargets(checkpoints));
      })
      .catch((error) => {
        if (!active) return;
        setRecoveryTargets({
          latest: null,
          baseline: null,
          previousPhase: null,
        });
        setRecoveryTargetsError(getErrorMessage(error, "Bellows could not load recovery history."));
      })
      .finally(() => {
        if (!active) return;
        setLoadingRecoveryTargets(false);
      });

    return () => {
      active = false;
    };
  }, [beginRecoveryTargetsLoad, repository, resetRecoveryTargetsState, session, session?.sessionId, session?.events.length]);

  useEffect(() => {
    if (!session) {
      resetJoinLinksState();
      return;
    }

    let active = true;
    beginJoinLinksLoad(session.sessionId);

    void repository.loadJoinLinks(session.sessionId)
      .then((links) => {
        if (!active) return;
        setJoinLinks(links);
      })
      .catch((error) => {
        if (!active) return;
        setJoinLinks([]);
        setJoinLinksError(getErrorMessage(error, "Bellows could not load join links."));
      })
      .finally(() => {
        if (!active) return;
        setLoadingJoinLinks(false);
      });

    return () => {
      active = false;
    };
  }, [beginJoinLinksLoad, repository, resetJoinLinksState, session, session?.sessionId]);

  useEffect(() => {
    if (!session || !currentHostParticipantId) {
      clearHostPresenceState();
      return;
    }

    let active = true;
    const joinedAt = new Date().toISOString();
    hostPresenceJoinedAtRef.current = joinedAt;
    publishedHostPresenceRef.current = "";
    publishedHostSessionSignalRef.current = "";
    const channel = createBellowsPresenceConnection(tongsSupabase, session.sessionId);
    hostPresenceChannelRef.current = channel;

    const syncPresence = () => {
      if (!active) return;
      setParticipantPresenceEntries(listBellowsParticipantPresencePayloads(channel.presenceState?.() ?? {}));
    };

    clearHostPresenceState();
    channel.on("presence", { event: "sync" }, syncPresence);
    channel.on("presence", { event: "join" }, syncPresence);
    channel.on("presence", { event: "leave" }, syncPresence);

    channel.subscribe((status: string) => {
      if (!active) return;

      if (status === "SUBSCRIBED") {
        setHostPresenceConnected(true);
        void channel.track(buildBellowsHostPresencePayload({
          presenceKey: currentHostParticipantId,
          displayName: viewerLabel,
          sessionId: session.sessionId,
          roleCode: currentHostRoleCode,
          readiness: {
            microphone: "pending",
            camera: "pending",
            overall: "pending",
          },
          audioLevelPct: 0,
          audioActivity: "unknown",
          hasPreview: false,
          joinedAt,
        }))
          .then(syncPresence)
          .catch((error: unknown) => {
            if (!active) return;
            setInvitePresenceError(getErrorMessage(error, "Bellows could not publish host media presence."));
          });
        return;
      }

      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setHostPresenceConnected(false);
        setParticipantPresenceEntries([]);
        setInvitePresenceError("Bellows could not observe session presence on the live Bellows channel.");
      }
    });

    return () => {
      active = false;
      clearHostPresenceState();
      void channel.unsubscribe();
    };
  }, [clearHostPresenceState, currentHostParticipantId, currentHostRoleCode, session, session?.sessionId, viewerLabel]);

  useEffect(() => {
    if (
      !session
      || !currentHostParticipantId
      || !hostPresenceConnected
      || !hostPresenceChannelRef.current
      || !hostPresenceJoinedAtRef.current
    ) {
      return;
    }

    const payload = buildBellowsHostPresencePayload({
      presenceKey: currentHostParticipantId,
      displayName: viewerLabel,
      sessionId: session.sessionId,
      roleCode: currentHostRoleCode,
      readiness: hostLocalMedia.readiness,
      audioLevelPct: hostPresenceAudioLevelPct,
      audioActivity: hostLocalMedia.audioActivity,
      hasPreview: hostLocalMedia.hasPreview,
      joinedAt: hostPresenceJoinedAtRef.current,
      updatedAt: new Date().toISOString(),
    });

    const signature = JSON.stringify({
      readiness: payload.readiness,
      audioLevelPct: payload.audioLevelPct,
      audioActivity: payload.audioActivity,
      hasPreview: payload.hasPreview,
      presenceState: payload.presenceState,
    });

    if (signature === publishedHostPresenceRef.current) {
      return;
    }

    publishedHostPresenceRef.current = signature;

    void hostPresenceChannelRef.current.track(payload)
      .then(() => {
        setParticipantPresenceEntries(
          listBellowsParticipantPresencePayloads(
            hostPresenceChannelRef.current?.presenceState?.() ?? {},
          ),
        );
      })
      .catch((error: unknown) => {
        setInvitePresenceError(getErrorMessage(error, "Bellows could not publish host media readiness."));
      });
  }, [
    currentHostParticipantId,
    currentHostRoleCode,
    hostLocalMedia.audioActivity,
    hostLocalMedia.hasPreview,
    hostLocalMedia.readiness,
    hostPresenceAudioLevelPct,
    hostPresenceConnected,
    session,
    session?.sessionId,
    viewerLabel,
  ]);

  useEffect(() => {
    if (
      !outboundHostSessionSignal
      || !hostPresenceConnected
      || !hostPresenceChannelRef.current
    ) {
      return;
    }

    const signature = JSON.stringify({
      kind: outboundHostSessionSignal.kind,
      lifecycle: outboundHostSessionSignal.lifecycle,
      guestPresenceSignalKey,
    });

    if (signature === publishedHostSessionSignalRef.current) {
      return;
    }

    publishedHostSessionSignalRef.current = signature;

    void hostPresenceChannelRef.current.send({
      type: "broadcast",
      event: BELLOWS_HOST_SESSION_SIGNAL_EVENT,
      payload: outboundHostSessionSignal,
    })
      .then(() => {
        setHostSessionSignalError(null);
      })
      .catch((error: unknown) => {
        publishedHostSessionSignalRef.current = "";
        setHostSessionSignalError(getErrorMessage(error, "Bellows could not publish host session signaling."));
      });
  }, [
    guestPresenceSignalKey,
    hostPresenceConnected,
    outboundHostSessionSignal,
  ]);

  async function persistRuntimeTransition(
    repositoryImpl: NurseryBellowsTongsSessionRepository,
    action: BellowsSessionAction,
    result: BellowsRuntimeDispatchResult,
  ) {
    const session = result.currentState;

    await repositoryImpl.appendRecoveryCheckpoint({
      session,
      checkpointKind: classifyCheckpointKind(action, session),
      triggerActionSource: action.source,
      triggerActionType: action.type,
      actorType: resolveActorType(session, action),
      actorId: String(action.meta.actorId),
      offsetMs: action.meta.offsetMs,
      occurredAt: new Date().toISOString(),
      delta: buildCheckpointDelta(action, result),
    });

    await repositoryImpl.syncSessionHeader({
      sessionId: session.sessionId,
      title: session.draft.title,
      mode: session.draft.mode,
      sessionType: session.draft.sessionType,
      authority: session.authorityState,
    });
  }

  function triggerRuntimeReload(mode: "auto" | "forceFresh") {
    pendingLoadModeRef.current = mode;
    setReloadToken((value) => value + 1);
  }

  async function runRecoveryRestore(
    actionKey: "reset-baseline" | "step-back-phase",
    target: BellowsTongsRecoveryCheckpointRecord | null,
  ) {
    if (!session || !activeRuntime) return;

    setBusyAction(actionKey);
    setErrorMessage(null);

    try {
      if (!target) {
        throw new Error(
          actionKey === "reset-baseline"
            ? "Bellows has no earlier baseline checkpoint to restore."
            : "Bellows has no earlier lifecycle phase to restore.",
        );
      }

      const restoredCheckpoint = await repository.appendRecoveryCheckpoint({
        session: target.sessionSnapshot,
        checkpointKind: "recovery_checkpoint",
        triggerActionSource: "recovery",
        triggerActionType:
          actionKey === "reset-baseline"
            ? "RESTORE_BASELINE_CHECKPOINT"
            : "RESTORE_PREVIOUS_LIFECYCLE_PHASE",
        actorType: "host",
        actorId: activeRuntime.hostParticipantId,
        occurredAt: new Date().toISOString(),
        delta: {
          recoveryMode:
            actionKey === "reset-baseline"
              ? "baseline_reset"
              : "step_back_phase",
          restoredFromCheckpointId: target.checkpointId,
          restoredFromSequenceNo: target.sequenceNo,
          restoredFromLifecycle: target.lifecycleState,
          latestCheckpointBeforeRestore: recoveryTargets.latest?.checkpointId ?? null,
          latestLifecycleBeforeRestore: recoveryTargets.latest?.lifecycleState ?? session.machineState.lifecycle,
        },
      });

      pendingReloadSummaryRef.current =
        actionKey === "reset-baseline"
          ? `Restored Bellows to baseline from checkpoint ${target.checkpointId}. Checkpoint ${restoredCheckpoint.checkpointId} stored; recovery safe.`
          : `Stepped Bellows back to ${humanizeCode(target.lifecycleState)} from checkpoint ${target.checkpointId}. Checkpoint ${restoredCheckpoint.checkpointId} stored; recovery safe.`;

      triggerRuntimeReload("auto");
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Bellows recovery restore failed."));
    } finally {
      setBusyAction(null);
    }
  }

  async function issueJoinLink(roleCode: BellowsInviteRoleCode) {
    if (!session || !authUser?.id) return;
    if (!canManageInvites) {
      setJoinLinksError("Bellows invite management requires editor workspace access.");
      return;
    }

    setBusyAction(`invite-issue:${roleCode}`);
    setJoinLinksError(null);
    setInviteStatusMessage(`Issuing ${describeInviteRole(roleCode)} link...`);

    try {
      const currentActiveLinks = joinLinks.filter((link) =>
        link.roleCode === roleCode && !link.revokedAt && link.useCount < link.maxUses);

      const created = await repository.createJoinLink({
        sessionId: session.sessionId,
        roleCode,
        maxUses: 1,
        expiresHours: 24,
        createdByUserId: authUser.id,
      });

      const joinUrl = buildBellowsJoinHref(session.sessionId, created.token);
      setJoinLinkUrls(persistBellowsHostInviteUrl({
        joinLinkId: created.joinLink.joinLinkId,
        sessionId: session.sessionId,
        roleCode,
        joinUrl,
      }));

      const priorLinkIds = currentActiveLinks
        .map((link) => link.joinLinkId)
        .filter((joinLinkId) => joinLinkId !== created.joinLink.joinLinkId);

      const revocations = await Promise.allSettled(
        priorLinkIds.map((joinLinkId) => repository.revokeJoinLink(joinLinkId)),
      );

      const revokedCount = revocations.reduce((count, result) => {
        return count + (result.status === "fulfilled" && result.value ? 1 : 0);
      }, 0);

      const refreshedLinks = await repository.loadJoinLinks(session.sessionId);
      setJoinLinks(refreshedLinks);

      setInviteStatusMessage(
        revokedCount > 0
          ? `${describeInviteRole(roleCode)} link issued. ${revokedCount} earlier active invite${revokedCount === 1 ? "" : "s"} for this seat were revoked.`
          : `${describeInviteRole(roleCode)} link issued. Copy it from this panel before you leave this tab.`,
      );
    } catch (error) {
      setJoinLinksError(getErrorMessage(error, "Bellows could not issue a join link."));
    } finally {
      setBusyAction(null);
    }
  }

  async function copyJoinLink(link: BellowsTongsJoinLinkRecord | null) {
    if (!link) return;

    const joinUrl = joinLinkUrls[link.joinLinkId];
    if (!joinUrl) {
      setJoinLinksError(
        "Bellows can only re-copy links that were issued in this tab. Create a replacement link to issue a fresh secret.",
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      setJoinLinksError("Bellows could not access the clipboard in this browser context.");
      return;
    }

    try {
      await navigator.clipboard.writeText(joinUrl);
      setJoinLinksError(null);
      setInviteStatusMessage(`${describeInviteRole(link.roleCode as BellowsInviteRoleCode)} link copied to the clipboard.`);
    } catch (error) {
      setJoinLinksError(getErrorMessage(error, "Bellows could not copy this join link."));
    }
  }

  async function revokeJoinLink(link: BellowsTongsJoinLinkRecord | null) {
    if (!session || !link || link.revokedAt) return;
    if (!canManageInvites) {
      setJoinLinksError("Bellows invite management requires editor workspace access.");
      return;
    }

    setBusyAction(`invite-revoke:${link.joinLinkId}`);
    setJoinLinksError(null);
    setInviteStatusMessage(`Revoking ${describeInviteRole(link.roleCode as BellowsInviteRoleCode)} link...`);

    try {
      await repository.revokeJoinLink(link.joinLinkId);
      const refreshedLinks = await repository.loadJoinLinks(session.sessionId);
      setJoinLinks(refreshedLinks);
      setInviteStatusMessage(`${describeInviteRole(link.roleCode as BellowsInviteRoleCode)} link revoked.`);
    } catch (error) {
      setJoinLinksError(getErrorMessage(error, "Bellows could not revoke this join link."));
    } finally {
      setBusyAction(null);
    }
  }

  async function runAction(actionKey: string, buildAction: () => BellowsSessionAction) {
    if (!runtimeShell || !snapshot) return;

    setBusyAction(actionKey);
    setErrorMessage(null);

    let result: BellowsRuntimeDispatchResult | null = null;

    try {
      const action = buildAction();
      result = await runtimeShell.harness.dispatch(action);
      await persistRuntimeTransition(repository, action, result);

      const nextSnapshot = runtimeShell.harness.getSnapshot();
      setSnapshot(nextSnapshot);
      setDraftTitle(nextSnapshot.session.draft.title);
      setStatusMessage(formatDispatchSummary(nextSnapshot, { checkpointStored: true }));
    } catch (error) {
      const message = getErrorMessage(error, "Bellows action failed.");
      if (result) {
        setErrorMessage(`${message} Reloading canonical Tongs state.`);
        triggerRuntimeReload("auto");
      } else {
        setErrorMessage(message);
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function createCreatorRecording() {
    if (!workspaceId || !creatorTitle.trim()) return;
    setBusyAction("creator-create");
    setErrorMessage(null);
    try {
      const { data, error } = await tongsSupabase.rpc("create_recording_workpiece", {
        p_workspace_id: workspaceId,
        p_title: creatorTitle.trim(),
        p_origin_venue: "bellows",
        p_operation_key: workpieceOperationKeyRef.current,
      });
      if (error) throw error;
      const receipt = data as { outcome?: string; workpiece_id?: string } | null;
      if (!receipt?.workpiece_id || !["created", "existing"].includes(receipt.outcome ?? "")) {
        throw new Error(`Bellows could not create the recording (${receipt?.outcome ?? "unknown"}).`);
      }
      pendingLoadModeRef.current = "forceFresh";
      navigate(buildForgeRouteHref(location.pathname, {
        search: location.search,
        workspaceId,
        workpieceId: receipt.workpiece_id,
      }), { replace: true });
      setReloadToken((value) => value + 1);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Bellows could not create this recording."));
    } finally {
      setBusyAction(null);
    }
  }

  function startAnotherCreatorRecording() {
    workpieceOperationKeyRef.current = crypto.randomUUID();
    setCreatorTitle("");
    pendingLoadModeRef.current = "forceFresh";
    navigate(buildForgeRouteHref(location.pathname, {
      search: location.search,
      workspaceId,
      workpieceId: null,
    }), { replace: true });
    setReloadToken((value) => value + 1);
  }

  async function advanceRecordOnlyEngineToCapture(): Promise<void> {
    const shell = runtimeShell;
    if (!shell) throw new Error("Bellows session authority is not ready.");
    for (let step = 0; step < 8; step += 1) {
      const current = shell.harness.getSnapshot().session;
      const currentLifecycle = current.machineState.lifecycle;
      if (currentLifecycle === "sync_initializing" || currentLifecycle === "recording_active") return;
      let action: BellowsSessionAction;
      if (currentLifecycle === "idle") {
        action = createHostAction("HOST_BEGIN_SETUP", {}, shell.hostParticipantId, shell.nextOffsetMs);
      } else if (currentLifecycle === "configuring") {
        action = createHostAction("HOST_WAIT_FOR_PARTICIPANTS", {}, shell.hostParticipantId, shell.nextOffsetMs);
      } else if (currentLifecycle === "waiting_for_participants" || currentLifecycle === "preflight_ready") {
        action = createHostAction("HOST_RUN_PREFLIGHT", {}, shell.hostParticipantId, shell.nextOffsetMs);
      } else if (currentLifecycle === "ready_to_start") {
        action = createHostAction("HOST_START_SHOW", {}, shell.hostParticipantId, shell.nextOffsetMs);
      } else {
        throw new Error(`Bellows must recover the current ${humanizeCode(currentLifecycle)} session before recording.`);
      }
      const result = await shell.harness.dispatch(action);
      await persistRuntimeTransition(repository, action, result);
      if (result.transition.kind === "rejected") throw new Error(result.transition.rejection.message);
    }
    throw new Error("Bellows could not prepare the recording session.");
  }

  async function startRealLocalCapture() {
    const controller = recordOnlyControllerRef.current;
    const shell = runtimeShell;
    if (!controller || !hostLocalMedia.stream || !shell) {
      setErrorMessage("Bellows needs ready camera and microphone media before recording.");
      return;
    }
    if (!routeContext.workpieceId) {
      setErrorMessage("Open Bellows from a canonical workpiece before recording so Hammer handoff has an owner.");
      return;
    }
    setBusyAction("record-only-start");
    setErrorMessage(null);
    try {
      await advanceRecordOnlyEngineToCapture();
      recordingStartedAtRef.current = performance.now();
      setElapsedMs(0);
      await controller.start(
        hostLocalMedia.stream,
        recordOnlyStatus.phase === "recoverable" ? "page_recovery" : "initial",
      );
      if (shell.harness.getSnapshot().session.machineState.lifecycle === "sync_initializing") {
        const action = createEngineAction(
          "CAPTURE_STARTED_FOR_ALL_REQUIRED_PARTICIPANTS",
          {},
          "system",
          "capture",
          shell.nextOffsetMs,
        );
        const result = await shell.harness.dispatch(action);
        await persistRuntimeTransition(repository, action, result);
      }
      setSnapshot(shell.harness.getSnapshot());
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Bellows could not start real local capture."));
    } finally {
      setBusyAction(null);
    }
  }

  async function stopAndUploadRealCapture() {
    const controller = recordOnlyControllerRef.current;
    if (!controller) return;
    setBusyAction("record-only-stop-upload");
    setErrorMessage(null);
    try {
      await controller.stopAndUpload();
      hostLocalMedia.retry();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Bellows could not finalize and upload local capture."));
    } finally {
      setBusyAction(null);
    }
  }

  async function resumeRealCaptureUpload() {
    const controller = recordOnlyControllerRef.current;
    if (!controller) return;
    setBusyAction("record-only-resume-upload");
    setErrorMessage(null);
    try {
      await controller.resumeUpload();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Bellows could not resume canonical upload."));
    } finally {
      setBusyAction(null);
    }
  }

  async function releaseVerifiedRecoveryMedia() {
    const controller = recordOnlyControllerRef.current;
    if (!controller) return;
    setBusyAction("record-only-release-local");
    setErrorMessage(null);
    try {
      await controller.releaseVerifiedLocalMedia();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Bellows could not release local recovery media."));
    } finally {
      setBusyAction(null);
    }
  }

  const activeRuntime = session && runtimeShell ? runtimeShell : null;
  const lifecycle = session?.machineState.lifecycle ?? "idle";
  const terminal = session ? canArchive(lifecycle) : false;
  const controlsDisabled = busyAction !== null || loadingRuntime || !activeRuntime;
  const canStartFreshSession = Boolean(
    session && isBellowsTerminalLifecycle(session.machineState.lifecycle),
  );
  const baselineTarget = recoveryTargets.baseline;
  const previousPhaseTarget = recoveryTargets.previousPhase;
  const canResetToBaseline = Boolean(
    baselineTarget
      && recoveryTargets.latest
      && baselineTarget.checkpointId !== recoveryTargets.latest.checkpointId,
  );
  const canStepBackPhase = Boolean(previousPhaseTarget);
  const canManageInvites = workspaceRoleRank(workspaceRole) >= 2;
  const canIssueInvites = Boolean(activeRuntime) && !terminal && canManageInvites;
  const invitePresenceEntries = useMemo(
    () => participantPresenceEntries.filter(
      (entry): entry is BellowsGuestPresencePayload => entry.participantKind === "guest",
    ),
    [participantPresenceEntries],
  );
  const hostPresenceEntry = useMemo(
    () => participantPresenceEntries.find((entry) => entry.participantKind === "host") ?? null,
    [participantPresenceEntries],
  );
  const inviteSeats = useMemo<readonly BellowsHostInviteSeat[]>(() => {
    return BELLOWS_INVITE_ROLE_CODES.map((roleCode) => {
      const link = selectInviteLinkForRole(joinLinks, roleCode);
      const liveGuests = invitePresenceEntries.filter((entry) => entry.roleCode === roleCode);
      const latestGuest = selectLatestGuestPresence(liveGuests);
      const guestStatus = describeGuestInviteStatus({
        roleCode,
        link,
        liveGuests,
      });

      return {
        roleCode,
        roleLabel: describeInviteRole(roleCode),
        link,
        liveGuests,
        latestGuest,
        guestStatusLabel: guestStatus.label,
        guestStatusDetail: guestStatus.detail,
        copyReady: Boolean(
          link
            && !link.revokedAt
            && link.useCount < link.maxUses
            && joinLinkUrls[link.joinLinkId],
        ),
        joinUrl: link ? joinLinkUrls[link.joinLinkId] ?? null : null,
      };
    });
  }, [invitePresenceEntries, joinLinks, joinLinkUrls]);
  const manualSnapshot = useMemo(
    () => session
      ? JSON.stringify(
        {
          lifecycle: session.machineState.lifecycle,
          recordingState: session.recordingState,
          broadcastState: session.broadcastState,
          uploadState: session.uploadState,
          sealState: session.sealState,
          outcome: session.machineState.outcome,
          integrityFlags: session.integrityFlags,
          eventCount: session.events.length,
        },
        null,
        2,
      )
      : "",
    [session],
  );

  const diagnosticsEnabled = import.meta.env.DEV
    && new URLSearchParams(location.search).get("debug") === "1";
  const devicesReady = hostLocalMedia.readiness.overall === "ready"
    && Boolean(hostLocalMedia.stream?.getAudioTracks().some((track) => track.readyState === "live"))
    && Boolean(hostLocalMedia.stream?.getVideoTracks().some((track) => track.readyState === "live"));
  const authorityNeedsRecovery = recordOnlyStatus.phase === "idle"
    && (session?.machineState.lifecycle === "sync_initializing"
      || session?.machineState.lifecycle === "recording_active");
  const creatorWorkflow = deriveBellowsRecordingView({
    hasWorkpiece: Boolean(routeContext.workpieceId),
    hasSession: Boolean(session),
    devicesReady,
    capture: recordOnlyStatus,
    packageSealed: recordOnlyStatus.phase === "verified" || recordOnlyStatus.message.includes("sealed safely"),
    hammerHandoffComplete: recordOnlyStatus.phase === "verified",
    hasIntegrityFindings: false,
    authorityNeedsRecovery,
  });
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const elapsedLabel = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, "0")}:${String(elapsedSeconds % 60).padStart(2, "0")}`;

  if (isAuthenticated && workspaceId && session && activeRuntime && !diagnosticsEnabled) {
    const recording = creatorWorkflow === "recording";
    const saving = creatorWorkflow === "saving" || creatorWorkflow === "hammer_handoff";
    const canStart = creatorWorkflow === "ready" && gateACompatibility.supported && storageReadiness.supported;
    return (
      <div className="bellows-creator" data-testid="bellows-creator-workflow" data-workflow={creatorWorkflow}>
        <header className="bellows-creator__header">
          <div>
            <span className="bellows-creator__eyebrow">Podcaster&apos;s Forge</span>
            <h1>Bellows</h1>
            <p>Record your conversation. Bellows keeps it safe and prepares it for editing.</p>
          </div>
          <Link to={backHref}>Back to Forge</Link>
        </header>

        <main className="bellows-creator__main">
          {!routeContext.workpieceId ? (
            <section className="bellows-creator__card bellows-creator__create">
              <span className="bellows-creator__step">1 · New recording</span>
              <h2>What are you recording?</h2>
              <p>Give this recording a name. Bellows will create its editing project automatically.</p>
              <label htmlFor="bellows-creator-title">Recording title</label>
              <input id="bellows-creator-title" value={creatorTitle} onChange={(event) => setCreatorTitle(event.target.value)} autoFocus />
              <button type="button" className="bellows-creator__primary" disabled={busyAction !== null || !creatorTitle.trim()} onClick={() => void createCreatorRecording()}>
                {busyAction === "creator-create" ? "Creating recording…" : "Create recording"}
              </button>
            </section>
          ) : (
            <>
              <section className="bellows-creator__card bellows-creator__preview-card">
                <div className="bellows-creator__section-heading">
                  <div>
                    <span className="bellows-creator__step">1 · Camera and microphone</span>
                    <h2>Look and sound right</h2>
                  </div>
                  {!hostLocalMedia.setupRequested ? (
                    <button type="button" className="bellows-creator__primary" onClick={hostLocalMedia.setup}>Set up devices</button>
                  ) : null}
                </div>

                <div className="bellows-creator__preview">
                  <video ref={hostPreviewRef} autoPlay muted playsInline />
                  {!hostLocalMedia.hasPreview ? <div>{hostLocalMedia.setupRequested ? "Waiting for your camera…" : "Your camera preview will appear here."}</div> : null}
                  {recording ? <span className="bellows-creator__recording-badge"><i /> Recording {elapsedLabel}</span> : null}
                </div>

                {hostLocalMedia.setupRequested ? (
                  <div className="bellows-creator__device-grid">
                    <label>Camera
                      <select value={hostLocalMedia.selectedVideoInputId} disabled={recording || saving} onChange={(event) => hostLocalMedia.selectVideoInput(event.target.value)}>
                        {hostLocalMedia.videoInputs.map((device, index) => <option value={device.deviceId} key={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}
                      </select>
                    </label>
                    <label>Microphone
                      <select value={hostLocalMedia.selectedAudioInputId} disabled={recording || saving} onChange={(event) => hostLocalMedia.selectAudioInput(event.target.value)}>
                        {hostLocalMedia.audioInputs.map((device, index) => <option value={device.deviceId} key={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}
                      </select>
                    </label>
                    <div className="bellows-creator__meter">
                      <span>Microphone level</span>
                      <progress max={100} value={hostLocalMedia.audioLevelPct} aria-label="Microphone level" />
                    </div>
                  </div>
                ) : null}
                {hostLocalMedia.deviceError ? <p className="bellows-creator__error">{hostLocalMedia.deviceError}</p> : null}
              </section>

              <section className="bellows-creator__card bellows-creator__action-card">
                <span className="bellows-creator__step">2 · Record</span>
                {creatorWorkflow === "recover" ? (
                  <>
                    <h2>Finish saving your recording</h2>
                    <p>{authorityNeedsRecovery ? "Bellows found an interrupted session checkpoint. It will not declare the studio ready until that interruption is resolved." : recordOnlyStatus.message} Your local recording will stay here until the canonical copy is verified.</p>
                    {recordOnlyStatus.phase === "recoverable" ? <button type="button" className="bellows-creator__primary" onClick={() => void resumeRealCaptureUpload()}>Recover recording</button> : null}
                    {authorityNeedsRecovery && recordOnlyStatus.bytesHeldLocally === 0 ? <button type="button" onClick={startAnotherCreatorRecording}>Start another recording</button> : null}
                  </>
                ) : recording ? (
                  <>
                    <h2>Recording in progress</h2>
                    <strong className="bellows-creator__timer">{elapsedLabel}</strong>
                    <button type="button" className="bellows-creator__stop" disabled={busyAction !== null} onClick={() => void stopAndUploadRealCapture()}>Stop recording</button>
                  </>
                ) : saving ? (
                  <>
                    <h2>Saving your recording</h2>
                    <p>{recordOnlyStatus.message}</p>
                    <progress max={Math.max(1, recordOnlyStatus.partCount)} value={recordOnlyStatus.uploadedPartCount} aria-label="Saving progress" />
                  </>
                ) : creatorWorkflow === "retry_saving" ? (
                  <>
                    <h2>Your recording is safe</h2>
                    <p>{recordOnlyStatus.message}</p>
                    <button type="button" className="bellows-creator__primary" onClick={() => void resumeRealCaptureUpload()}>Retry saving</button>
                  </>
                ) : creatorWorkflow === "complete" ? (
                  <>
                    <h2>Ready to edit</h2>
                    <p>Your recording is sealed, verified, and available in Hammer. The local recovery copy remains until you release it.</p>
                    <Link className="bellows-creator__primary bellows-creator__link-button" to={buildForgeRouteHref("/app/hammer/editor", { workspaceId, workpieceId: routeContext.workpieceId })}>Open in Hammer</Link>
                  </>
                ) : (
                  <>
                    <h2>{devicesReady ? "Ready when you are" : "Set up your devices to begin"}</h2>
                    <p>{devicesReady ? "Your camera, microphone, and recovery storage are ready." : "Choose the camera and microphone you want to record."}</p>
                    <button type="button" className="bellows-creator__record" disabled={!canStart || busyAction !== null} onClick={() => void startRealLocalCapture()}>
                      <span /> Start recording
                    </button>
                  </>
                )}
                {errorMessage ? <p className="bellows-creator__error">{errorMessage}</p> : null}
                <small>{recordOnlyStatus.bytesHeldLocally > 0 ? "A recoverable local copy is being preserved." : "Nothing is recorded until you press Start recording."}</small>
              </section>
            </>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="bellows-standalone">
      <header className="bellows-standalone__header">
        <div>
          <div className="bellows-standalone__eyebrow">Forge Tool Surface</div>
          <div className="bellows-standalone__title-row">
            <h1 className="bellows-standalone__title">Bellows</h1>
            <span className="bellows-standalone__title-badge">Recording setup</span>
          </div>
          <p className="bellows-standalone__subtitle">
            Choose a workspace to start or resume a remote recording.
          </p>
        </div>

        <div className="bellows-standalone__header-actions">
          <span className="bellows-standalone__pill">
            Operator: <strong>{viewerLabel}</strong>
          </span>
          <span className="bellows-standalone__pill">
            Workspace: <strong>{workspaceName ?? workspaceId ?? "unresolved"}</strong>
          </span>
          <span className="bellows-standalone__pill">
            Role: <strong>{workspaceRole ?? "unknown"}</strong>
          </span>
          {session ? (
            <>
              <span className="bellows-standalone__pill">
                Lifecycle: <strong>{session.machineState.lifecycle}</strong>
              </span>
              <span className="bellows-standalone__pill">
                Events: <strong>{session.events.length}</strong>
              </span>
            </>
          ) : null}
          <Link to={backHref} className="bellows-standalone__back-link">
            Back to Forge
          </Link>
        </div>
      </header>

      {!isAuthenticated ? (
        <main className="bellows-standalone__main">
          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Sign In Required</h2>
                <p>Sign in to your workspace to start or recover a recording.</p>
              </div>
              <Link to={loginHref} className="bellows-standalone__back-link">
                Sign In
              </Link>
            </div>
            <div className="bellows-standalone__status-banner" data-state="error">
              Sign in to load Bellows from Tongs.
            </div>
          </section>
        </main>
      ) : !workspaceId ? (
        <main className="bellows-standalone__main">
          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Workspace Required</h2>
                <p>Bellows needs a valid Forge workspace before it can rehydrate a session.</p>
              </div>
            </div>
            <div className="bellows-standalone__status-banner" data-state={workspaceError ? "error" : "ok"}>
              {workspaceError ?? bootstrapMessage}
            </div>
          </section>
        </main>
      ) : !session || !activeRuntime ? (
        <main className="bellows-standalone__main">
          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Opening your session</h2>
                <p>Bellows is resolving persisted session truth for the active workspace.</p>
              </div>
              <button
                type="button"
                disabled={loadingRuntime || loadingWorkspaces}
                onClick={() => triggerRuntimeReload("auto")}
              >
                Reload from Tongs
              </button>
            </div>
            <div className="bellows-standalone__status-banner" data-state={bootstrapError ? "error" : "ok"}>
              {bootstrapError ?? bootstrapMessage}
            </div>
          </section>
        </main>
      ) : (
        <main className="bellows-standalone__main">
          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Session status</h2>
                <p>Bellows is running real engine transitions over a runtime restored from Tongs-backed recovery checkpoints.</p>
              </div>
              <div className="bellows-standalone__header-actions">
                <span className="bellows-standalone__pill">
                  Source: <strong>{activeRuntime.sessionOriginLabel}</strong>
                </span>
                <button
                  type="button"
                  disabled={loadingRuntime}
                  onClick={() => triggerRuntimeReload("auto")}
                >
                  Reload from Tongs
                </button>
                <button
                  type="button"
                  disabled={loadingRuntime || busyAction !== null || !canStartFreshSession}
                  onClick={() => triggerRuntimeReload("forceFresh")}
                >
                  Start New Session
                </button>
              </div>
            </div>

            <div className="bellows-standalone__status-banner" data-state={errorMessage ? "error" : "ok"}>
              {errorMessage ?? statusMessage}
            </div>

            <div className="bellows-standalone__state-grid">
              <article className="bellows-standalone__state-card">
                <span>Recording</span>
                <strong>{session.recordingState}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Broadcast</span>
                <strong>{session.broadcastState}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Upload</span>
                <strong>{session.uploadState}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Seal</span>
                <strong>{session.sealState}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Outcome</span>
                <strong>{session.machineState.outcome ?? "in_progress"}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Integrity</span>
                <strong>{session.integrityFlags.length > 0 ? session.integrityFlags.join(", ") : "clean"}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Guest Signal</span>
                <strong>{outboundHostSessionSignal?.headline ?? "Unavailable"}</strong>
              </article>
            </div>
          </section>

          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Media Readiness</h2>
                <p>Device readiness and preview for the real record-only capture path. Recovery custody begins only after recording starts.</p>
              </div>
              <button type="button" onClick={hostLocalMedia.retry}>
                Retry Devices
              </button>
            </div>

            <div className="bellows-standalone__status-banner" data-state={hostLocalMedia.deviceError ? "error" : "ok"}>
              {hostLocalMedia.deviceError ?? (
                hostPresenceConnected
                  ? hostLocalMedia.deviceMessage
                  : "Connecting Bellows host presence before local device checks begin."
              )}
            </div>

            <div className="bellows-standalone__media-grid">
              <article className="bellows-standalone__media-card">
                <div className="bellows-standalone__panel-header">
                  <div>
                    <h3>Local Host Preview</h3>
                    <p>Camera preview and microphone activity for the Bellows operator surface.</p>
                  </div>
                </div>

                <div className="bellows-standalone__preview-shell" data-state={hostLocalMedia.hasPreview ? "ready" : "pending"}>
                  <video
                    ref={hostPreviewRef}
                    className="bellows-standalone__preview-video"
                    autoPlay
                    muted
                    playsInline
                  />
                  {!hostLocalMedia.hasPreview ? (
                    <div className="bellows-standalone__preview-empty">
                      {hostLocalMedia.readiness.camera === "blocked"
                        ? "Bellows needs camera permission before host preview can go live."
                        : "Bellows will show the local camera preview here once device checks finish."}
                    </div>
                  ) : null}
                </div>

                <div className="bellows-standalone__meter-card">
                  <div className="bellows-standalone__meter-header">
                    <span>Mic Activity</span>
                    <strong>{describeAudioActivity(hostLocalMedia.audioActivity)}</strong>
                  </div>
                  <progress
                    className="bellows-standalone__meter-progress"
                    max={100}
                    value={hostLocalMedia.audioLevelPct}
                    aria-label="Host microphone activity level"
                  />
                </div>

                <ul className="bellows-standalone__media-details">
                  <li>
                    <span>Role</span>
                    <strong>{currentHostRoleCode}</strong>
                  </li>
                  <li>
                    <span>Presence</span>
                    <strong>{hostPresenceEntry?.presenceState ?? "joining"}</strong>
                  </li>
                  <li>
                    <span>Microphone</span>
                    <strong>{describeReadinessState(hostLocalMedia.readiness.microphone)}</strong>
                  </li>
                  <li>
                    <span>Camera</span>
                    <strong>{describeReadinessState(hostLocalMedia.readiness.camera)}</strong>
                  </li>
                  <li>
                    <span>Preview</span>
                    <strong>{hostLocalMedia.hasPreview ? "Live preview" : "Preview unavailable"}</strong>
                  </li>
                  <li>
                    <span>Audio Level</span>
                    <strong>{`${hostLocalMedia.audioLevelPct}%`}</strong>
                  </li>
                </ul>
              </article>

              <article className="bellows-standalone__media-card">
                <div className="bellows-standalone__panel-header">
                  <div>
                    <h3>Remote Seat Readiness</h3>
                    <p>Guest presence reports the current device state for each issued seat.</p>
                  </div>
                </div>

                <ul className="bellows-standalone__readiness-seat-list">
                  {inviteSeats.map((seat) => (
                    <li key={`readiness-${seat.roleCode}`} className="bellows-standalone__readiness-seat">
                      <strong>{seat.roleLabel}</strong>
                      <span>{seat.guestStatusLabel}</span>
                      <p>{seat.guestStatusDetail}</p>
                      <dl className="bellows-standalone__invite-meta">
                        <div>
                          <dt>Participant</dt>
                          <dd>{seat.latestGuest?.displayName ?? "Awaiting guest"}</dd>
                        </div>
                        <div>
                          <dt>Microphone</dt>
                          <dd>{describeReadinessState(seat.latestGuest?.readiness.microphone)}</dd>
                        </div>
                        <div>
                          <dt>Camera</dt>
                          <dd>{describeReadinessState(seat.latestGuest?.readiness.camera)}</dd>
                        </div>
                        <div>
                          <dt>Preview</dt>
                          <dd>{seat.latestGuest?.hasPreview ? "Preview confirmed" : "No preview signal yet"}</dd>
                        </div>
                        <div>
                          <dt>Audio</dt>
                          <dd>{seat.latestGuest ? describeAudioActivity(seat.latestGuest.audioActivity) : "No live guest"}</dd>
                        </div>
                        <div>
                          <dt>Presence</dt>
                          <dd>{seat.latestGuest?.presenceState ?? "Awaiting guest"}</dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          </section>

          <section className="bellows-standalone__panel bellows-standalone__panel--wide" data-testid="bellows-record-only-foundation">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Record-Only Foundation</h2>
                <p>Real browser media capture with IndexedDB recovery custody, idempotent upload parts, checksum readback, and a canonical playable segment.</p>
              </div>
            </div>

            <div className="bellows-standalone__status-banner" data-state={recordOnlyStatus.phase === "failed" ? "error" : "ok"}>
              {recordOnlyStatus.message}
            </div>
            <p>{gateACompatibility.reason}</p>

            <div className="bellows-standalone__state-grid">
              <article className="bellows-standalone__state-card">
                <span>Capture</span>
                <strong>{recordOnlyStatus.phase}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Local Parts</span>
                <strong>{recordOnlyStatus.partCount}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Verified Parts</span>
                <strong>{`${recordOnlyStatus.uploadedPartCount}/${recordOnlyStatus.partCount}`}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Recovery Bytes</span>
                <strong>{`${(recordOnlyStatus.bytesHeldLocally / 1024 / 1024).toFixed(1)} MB`}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Storage</span>
                <strong>{storageReadiness.supported ? "IndexedDB ready" : "Unavailable"}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Gate A Browser</span>
                <strong>{gateACompatibility.supported ? gateACompatibility.browser : "unsupported"}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Available</span>
                <strong>{storageReadiness.quotaBytes !== null && storageReadiness.usageBytes !== null
                  ? `${Math.max(0, (storageReadiness.quotaBytes - storageReadiness.usageBytes) / 1024 / 1024).toFixed(0)} MB`
                  : "Unknown"}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Segment Integrity</span>
                <strong>{recordOnlyStatus.segment?.integrityState ?? "not_started"}</strong>
              </article>
              <article className="bellows-standalone__state-card">
                <span>Recorder Generation</span>
                <strong>{recordOnlyStatus.segment?.recorderGeneration ?? 0}</strong>
              </article>
            </div>

            <div className="bellows-standalone__control-grid">
              <button
                type="button"
                disabled={controlsDisabled || recordOnlyStatus.phase === "recording" || !hostLocalMedia.stream || !routeContext.workpieceId || !gateACompatibility.supported}
                onClick={() => void startRealLocalCapture()}
              >
                Start Real Recording
              </button>
              <button
                type="button"
                disabled={controlsDisabled || recordOnlyStatus.phase !== "recording"}
                onClick={() => void stopAndUploadRealCapture()}
              >
                Stop and Upload
              </button>
              <button
                type="button"
                disabled={controlsDisabled || recordOnlyStatus.phase !== "recoverable"}
                onClick={() => void resumeRealCaptureUpload()}
              >
                Resume Upload
              </button>
              <button
                type="button"
                disabled={controlsDisabled || recordOnlyStatus.phase !== "verified" || recordOnlyStatus.partCount === 0}
                onClick={() => void releaseVerifiedRecoveryMedia()}
              >
                Release Verified Local Copy
              </button>
              {routeContext.workpieceId && recordOnlyStatus.phase === "verified" ? (
                <Link to={buildForgeRouteHref("/app/hammer/editor", {
                  workspaceId,
                  workpieceId: routeContext.workpieceId,
                })}>
                  Open Verified Result in Hammer
                </Link>
              ) : null}
            </div>
          </section>

          <section className="bellows-standalone__panel">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Recovery Restore</h2>
                <p>Append-only restore: Bellows writes a new canonical recovery checkpoint from an earlier trusted snapshot. Existing recovery history is never rewritten.</p>
              </div>
            </div>

            <div className="bellows-standalone__status-banner" data-state={recoveryTargetsError ? "error" : "ok"}>
              {recoveryTargetsError
                ?? (loadingRecoveryTargets
                  ? "Loading recovery history..."
                  : canResetToBaseline || canStepBackPhase
                  ? "Bellows recovery controls are ready."
                  : "Bellows is already at baseline, or no earlier lifecycle phase is available.")}
            </div>

            <div className="bellows-standalone__control-grid">
              <button
                type="button"
                disabled={controlsDisabled || loadingRecoveryTargets || !canStepBackPhase}
                onClick={() => void runRecoveryRestore("step-back-phase", previousPhaseTarget)}
              >
                Restore Earlier Phase
              </button>
              <button
                type="button"
                disabled={controlsDisabled || loadingRecoveryTargets || !canResetToBaseline}
                onClick={() => void runRecoveryRestore("reset-baseline", baselineTarget)}
              >
                Append Baseline Restore
              </button>
              <button
                type="button"
                disabled={loadingRuntime}
                onClick={() => triggerRuntimeReload("auto")}
              >
                Reload Persisted Truth
              </button>
            </div>

            <ul className="bellows-standalone__snapshot-list">
              <li>
                <strong>Latest checkpoint</strong>
                <span>{recoveryTargets.latest?.checkpointId ?? "Unavailable"}</span>
                <span>{recoveryTargets.latest ? humanizeCode(recoveryTargets.latest.lifecycleState) : "No supported checkpoint"}</span>
              </li>
              <li>
                <strong>Previous phase target</strong>
                <span>{previousPhaseTarget?.checkpointId ?? "Unavailable"}</span>
                <span>{previousPhaseTarget ? humanizeCode(previousPhaseTarget.lifecycleState) : "No earlier lifecycle phase"}</span>
              </li>
              <li>
                <strong>Baseline target</strong>
                <span>{baselineTarget?.checkpointId ?? "Unavailable"}</span>
                <span>{baselineTarget ? humanizeCode(baselineTarget.lifecycleState) : "No baseline checkpoint"}</span>
              </li>
            </ul>
          </section>

          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Invite / Join Links</h2>
                <p>Host-side invite management over canonical Tongs join links, live Bellows guest presence, and outbound guest session signaling.</p>
              </div>
              <div className="bellows-standalone__header-actions">
                <span className="bellows-standalone__pill">
                  Guest Signal: <strong>{outboundHostSessionSignal?.headline ?? "Unavailable"}</strong>
                </span>
              </div>
            </div>

            <div className="bellows-standalone__status-banner" data-state={joinLinksError || invitePresenceError || hostSessionSignalError ? "error" : "ok"}>
              {joinLinksError
                ?? invitePresenceError
                ?? hostSessionSignalError
                ?? (loadingJoinLinks
                  ? "Loading canonical join links..."
                  : !canManageInvites
                  ? `Invite management requires editor workspace access. Current role: ${workspaceRole ?? "unknown"}.`
                  : canIssueInvites
                  ? inviteStatusMessage
                  : "Invite issuance is unavailable once the Bellows session reaches a terminal state.")}
            </div>

            <ul className="bellows-standalone__invite-list">
              {inviteSeats.map((seat) => (
                <li key={seat.roleCode} className="bellows-standalone__invite-card">
                  <div className="bellows-standalone__invite-header">
                    <div>
                      <strong>{seat.roleLabel}</strong>
                      <span>{seat.guestStatusLabel}</span>
                    </div>
                    <div className="bellows-standalone__invite-actions">
                      <button
                        type="button"
                        disabled={loadingJoinLinks || busyAction !== null || !canIssueInvites}
                        onClick={() => void issueJoinLink(seat.roleCode)}
                      >
                        {seat.link && !seat.link.revokedAt && seat.link.useCount < seat.link.maxUses
                          ? "Replace Link"
                          : "Issue Link"}
                      </button>
                      <button
                        type="button"
                        disabled={!seat.copyReady}
                        onClick={() => void copyJoinLink(seat.link)}
                      >
                        Copy Link
                      </button>
                      <button
                        type="button"
                        disabled={!seat.link || Boolean(seat.link.revokedAt) || busyAction !== null}
                        onClick={() => void revokeJoinLink(seat.link)}
                      >
                        Revoke Link
                      </button>
                    </div>
                  </div>

                  <p className="bellows-standalone__invite-note">{seat.guestStatusDetail}</p>

                  <dl className="bellows-standalone__invite-meta">
                    <div>
                      <dt>Link State</dt>
                      <dd>{describeJoinLinkLifecycle(seat.link)}</dd>
                    </div>
                    <div>
                      <dt>Join Link Id</dt>
                      <dd>{seat.link?.joinLinkId ?? "Not issued"}</dd>
                    </div>
                    <div>
                      <dt>Expires</dt>
                      <dd>{formatTimestamp(seat.link?.expiresAt ?? null)}</dd>
                    </div>
                    <div>
                      <dt>Uses</dt>
                      <dd>{seat.link ? `${seat.link.useCount}/${seat.link.maxUses}` : "Not issued"}</dd>
                    </div>
                    <div>
                      <dt>Live Guest</dt>
                      <dd>{seat.liveGuests.length > 0 ? seat.liveGuests.map((guest) => guest.displayName).join(", ") : "No live guest"}</dd>
                    </div>
                    <div>
                      <dt>Copy State</dt>
                      <dd>{seat.joinUrl ? "Reusable in this tab" : seat.link ? "Create or replace to issue a fresh secret" : "No secret issued yet"}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>

          <section className="bellows-standalone__panel">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Host Controls</h2>
                <p>Operator actions dispatch through the Bellows runtime, then checkpoint back into Tongs.</p>
              </div>
            </div>

            <label className="bellows-standalone__label" htmlFor="bellows-draft-title">
              Draft title
            </label>
            <div className="bellows-standalone__draft-row">
              <input
                id="bellows-draft-title"
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                placeholder="Bellows session title"
              />
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "configuring"}
                onClick={() => void runAction(
                  "update-draft",
                  () => createHostAction(
                    "HOST_UPDATE_DRAFT",
                    {
                      draft: {
                        ...session.draft,
                        title: draftTitle.trim() || session.draft.title,
                      },
                    },
                    activeRuntime.hostParticipantId,
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Apply Draft
              </button>
            </div>

            <div className="bellows-standalone__control-grid">
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "idle"}
                onClick={() => void runAction(
                  "begin-setup",
                  () => createHostAction(
                    "HOST_BEGIN_SETUP",
                    {},
                    activeRuntime.hostParticipantId,
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Begin Setup
              </button>
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "configuring"}
                onClick={() => void runAction(
                  "wait-for-participants",
                  () => createHostAction(
                    "HOST_WAIT_FOR_PARTICIPANTS",
                    {},
                    activeRuntime.hostParticipantId,
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Wait for Participants
              </button>
              <button
                type="button"
                disabled={controlsDisabled || (lifecycle !== "waiting_for_participants" && lifecycle !== "preflight_ready")}
                onClick={() => void runAction(
                  "run-preflight",
                  () => createHostAction(
                    "HOST_RUN_PREFLIGHT",
                    {},
                    activeRuntime.hostParticipantId,
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Run Preflight
              </button>
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "ready_to_start"}
                onClick={() => void runAction(
                  "start-show",
                  () => createHostAction(
                    "HOST_START_SHOW",
                    {},
                    activeRuntime.hostParticipantId,
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Start Show
              </button>
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "countdown"}
                onClick={() => void runAction(
                  "abort-start",
                  () => createHostAction(
                    "HOST_ABORT_START",
                    {},
                    activeRuntime.hostParticipantId,
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Abort Countdown
              </button>
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "sync_initializing"}
                onClick={() => void runAction(
                  "confirm-capture",
                  () => createEngineAction(
                    "CAPTURE_STARTED_FOR_ALL_REQUIRED_PARTICIPANTS",
                    {},
                    "system",
                    "capture",
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Confirm Capture Ready
              </button>
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "sync_initializing"}
                onClick={() => void runAction(
                  "confirm-capture-degraded",
                  () => createEngineAction(
                    "CAPTURE_STARTED_WITH_MISSING_PARTICIPANT",
                    {},
                    "system",
                    "capture",
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Confirm Capture Degraded
              </button>
              <button
                type="button"
                disabled={controlsDisabled || !canEndSession(lifecycle)}
                onClick={() => void runAction(
                  "end-session",
                  () => createHostAction(
                    "HOST_END_SESSION",
                    {},
                    activeRuntime.hostParticipantId,
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                End Session
              </button>
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "finalizing_local"}
                onClick={() => void runAction(
                  "finalize-local-segments",
                  () => createEngineAction(
                    "LOCAL_SEGMENTS_FINALIZED",
                    {},
                    "system",
                    "capture",
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Finalize Local Segments
              </button>
              <button
                type="button"
                disabled={controlsDisabled || lifecycle !== "upload_complete_pending_verification"}
                onClick={() => void runAction(
                  "begin-integrity-verification",
                  () => createEngineAction(
                    "BEGIN_INTEGRITY_VERIFICATION",
                    {},
                    "engine",
                    "engine",
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Begin Integrity Verification
              </button>
              <button
                type="button"
                disabled={controlsDisabled || !terminal}
                onClick={() => void runAction(
                  "archive-session",
                  () => createEngineAction(
                    "ARCHIVE_REQUESTED",
                    {},
                    "engine",
                    "engine",
                    activeRuntime.nextOffsetMs,
                  ),
                )}
              >
                Archive Session
              </button>
            </div>
          </section>

          <section className="bellows-standalone__panel">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Studio Reports</h2>
                <p>Stubbed shell activity translated into operator-facing studio language.</p>
              </div>
            </div>
            <ul className="bellows-standalone__log">
              {studioShellObservations.length === 0 ? (
                <li className="bellows-standalone__log-empty">No studio reports yet.</li>
              ) : studioShellObservations.map((observation, index) => {
                const report = formatStudioShellReport(observation);
                return (
                  <li key={`${observation.effectType}-${index}`} className="bellows-standalone__log-item">
                    <strong className="bellows-standalone__log-title">{report.title}</strong>
                    <span className="bellows-standalone__log-detail">{report.detail}</span>
                    <span className="bellows-standalone__log-meta">{report.stateLabel}</span>
                    <code>{report.technical}</code>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="bellows-standalone__panel">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Recovery Reports</h2>
                <p>Stubbed persistence activity phrased as the status a human operator would actually care about.</p>
              </div>
            </div>
            <ul className="bellows-standalone__log">
              {persistenceObservations.length === 0 ? (
                <li className="bellows-standalone__log-empty">No recovery reports yet.</li>
              ) : persistenceObservations.map((observation, index) => {
                const report = formatPersistenceReport(observation);
                return (
                  <li key={`${observation.effectType}-${index}`} className="bellows-standalone__log-item">
                    <strong className="bellows-standalone__log-title">{report.title}</strong>
                    <span className="bellows-standalone__log-detail">{report.detail}</span>
                    <span className="bellows-standalone__log-meta">{report.stateLabel}</span>
                    <code>{report.technical}</code>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Action Timeline</h2>
                <p>Every operator or system action, translated into the language of the session surface.</p>
              </div>
            </div>
            <ul className="bellows-standalone__log bellows-standalone__log--dispatch">
              {dispatchLog.length === 0 ? (
                <li className="bellows-standalone__log-empty">No timeline entries yet.</li>
              ) : dispatchLog.map((record, index) => {
                const report = formatDispatchReport(record);
                return (
                  <li key={`${record.actionType}-${index}`} className="bellows-standalone__log-item">
                    <strong className="bellows-standalone__log-title">{report.title}</strong>
                    <span className="bellows-standalone__log-detail">{report.detail}</span>
                    <span className="bellows-standalone__log-meta">{report.stateLabel}</span>
                    <code>{report.technical}</code>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="bellows-standalone__panel bellows-standalone__panel--wide">
            <div className="bellows-standalone__panel-header">
              <div>
                <h2>Snapshots</h2>
                <p>Bellows’ current runtime state plus the persistence adapter’s observed snapshots.</p>
              </div>
            </div>

            <div className="bellows-standalone__snapshot-grid">
              <div>
                <h3>Current session</h3>
                <pre>{manualSnapshot}</pre>
              </div>
              <div>
                <h3>Persistence snapshots</h3>
                <ul className="bellows-standalone__snapshot-list">
                  {persistenceSnapshots.length === 0 ? (
                    <li>No snapshots recorded yet.</li>
                  ) : persistenceSnapshots.map((entry, index) => (
                    <li key={`${entry.lifecycle}-${index}`}>
                      <strong>{entry.lifecycle}</strong>
                      <span>{entry.uploadState}</span>
                      <span>{entry.sealState}</span>
                      <span>events: {entry.eventCount}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
