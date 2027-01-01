import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Dispatch, MouseEvent as ReactMouseEvent, MutableRefObject, SetStateAction } from "react";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";
import type { HammerEffectiveCutRegion } from "./hammerAudioEditPlayback";
import {
  DEFAULT_PLAYHEAD_SNAP_TOLERANCE_SEC,
  resolveAdjacentJumpPointTime,
  resolveFocusAfterPlayheadChange,
  roundToTenth,
  snapPlayheadToBoundary,
  type HammerWorkspaceFocusOverride,
} from "./hammerWorkspaceTimeline";
import {
  createTimelineMarkerId,
  type HammerPlaybackTargetRange,
  type HammerPlaybackAuthorityWindow,
  type HammerPlaybackWindow,
  type HammerScrubRate,
  type HammerTimelineMarker,
  PLAYHEAD_WINDOW_EPSILON_SEC,
  POST_ROLL_SEC,
  PRE_ROLL_SEC,
  resolvePlaybackWindowProgress,
  resolveSelectionPlaybackRange,
  SCRUB_SEEK_THRESHOLD_SEC,
  VIDEO_DRIFT_RATE_K,
  VIDEO_HARD_SEEK_COOLDOWN_MS,
  VIDEO_HARD_SEEK_THRESHOLD_SEC,
  VIDEO_PLAYBACK_RATE_MAX,
  VIDEO_PLAYBACK_RATE_MIN,
} from "./hammerWorkspaceShellPlaybackUtils";
import { clampHammerMediaSeekTime } from "./hammerPlaybackReadiness";
import {
  inspectHammerStudioRackNativePreview,
  resumeHammerStudioRackNativePreview,
} from "./hammerStudioRackNativePreview";
export { useHammerPlaybackReadiness } from "./hammerPlaybackReadiness";
export { useHammerTransportDurationAuthority } from "./hammerTransportDurationAuthority";

export type HammerMediaPlaybackFailure = {
  name: string;
  message: string;
  mediaErrorCode: number | null;
  mediaErrorMessage: string | null;
  networkState: number;
  readyState: number;
};

export function describeHammerMediaPlaybackFailure(
  media: HTMLMediaElement,
  reason: unknown,
): HammerMediaPlaybackFailure {
  const error = media.error;
  return {
    name: reason instanceof Error ? reason.name : "MediaPlaybackError",
    message: reason instanceof Error ? reason.message : String(reason ?? "Unknown playback failure"),
    mediaErrorCode: error?.code ?? null,
    mediaErrorMessage: error?.message || null,
    networkState: media.networkState,
    readyState: media.readyState,
  };
}

type PlaybackSelectionOrigin = "system" | "transcript" | "timeline" | "playhead";

export function resolveHammerEndedTransportTime(
  endedMediaTimeSec: number,
  args: Pick<UseHammerWorkspaceShellPlaybackArgs,
    "playbackMediaDurationSec" | "playbackTransportDurationSec" | "resolveTransportTimeForMediaTime">,
): number {
  // A native ended event can precede the accepted source duration by a few
  // frames. Advance through that source's accepted end, not the whole program:
  // intro/composition/outro mappings must still select the next phase.
  const sourceEndSec = Math.max(endedMediaTimeSec, args.playbackMediaDurationSec ?? 0);
  return Math.min(
    args.playbackTransportDurationSec,
    args.resolveTransportTimeForMediaTime(sourceEndSec) + 0.01,
  );
}

export type UseHammerWorkspaceShellPlaybackArgs = {
  editableTranscriptSegments: HammerTranscriptSegment[];
  effectivePlaybackCutRegions: HammerEffectiveCutRegion[];
  hasRippleMapping?: boolean;
  timelineDurationSec: number;
  playbackTransportDurationSec: number;
  playbackMediaDurationSec: number | null;
  playheadBoundaryTimesSec: number[];
  activeTranscriptTargetRange: HammerPlaybackTargetRange | null;
  resolveAudibleTransportTime: (requestedTimeSec: number) => number | null;
  resolveMediaTimeForTransportTime: (transportTimeSec: number) => number;
  resolveTransportTimeForMediaTime: (mediaTimeSec: number) => number;
  playbackMediaSrc: string | null;
  playbackReady: boolean;
  playbackIssue?: string;
  playbackPhase: string;
  previewVideoSrc: string | null;
  segmentationVideoSrc?: string | null;
  visualPolishPreviewActive: boolean;
  focusOverride: HammerWorkspaceFocusOverride;
  playheadSec: number;
  isPlaybackActive: boolean;
  playbackWindow: HammerPlaybackWindow | null;
  isScrubbing: boolean;
  timelineMarkers: HammerTimelineMarker[];
  scrubRate: HammerScrubRate;
  selectionOriginRef: MutableRefObject<PlaybackSelectionOrigin>;
  previewAudioRef: MutableRefObject<HTMLVideoElement | null>;
  previewVideoRef: MutableRefObject<HTMLVideoElement | null>;
  segmentationVideoRef?: MutableRefObject<HTMLVideoElement | null>;
  previewVideoHardSeekAtMsRef: MutableRefObject<number>;
  cutSeekFadeRef: MutableRefObject<{ token: number; timerId: number | null }>;
  scrubRectRef: MutableRefObject<{ left: number; width: number } | null>;
  scrubAutoPlayRef: MutableRefObject<boolean>;
  scrubReturnToPausedRef: MutableRefObject<boolean>;
  playbackOwnerIdRef: MutableRefObject<string>;
  setPlayheadSec: Dispatch<SetStateAction<number>>;
  setIsPlaybackActive: Dispatch<SetStateAction<boolean>>;
  setPlaybackWindow: Dispatch<SetStateAction<HammerPlaybackWindow | null>>;
  setIsScrubbing: Dispatch<SetStateAction<boolean>>;
  setTimelineMarkers: Dispatch<SetStateAction<HammerTimelineMarker[]>>;
  setFocusOverride: Dispatch<SetStateAction<HammerWorkspaceFocusOverride>>;
  setTranscriptTimingHint: Dispatch<SetStateAction<string | null>>;
  pauseAuxiliaryMediaPlayback: () => void;
};

export type UseHammerWorkspaceShellPlaybackResult = {
  isLoopPlaybackActive: boolean;
  playbackModeLabel: string;
  sortedTimelineMarkers: HammerTimelineMarker[];
  markerTimesSec: number[];
  resolveAudibleSeekTarget: (requestedTimeSec: number) => number | null;
  handlePlaybackProgress: (nextTimeSec: number) => void;
  handlePlaybackEnded: (endedMediaTimeSec: number) => void;
  togglePlayback: () => void;
  seekPlayheadToTime: (
    nextTimeSec: number,
    origin?: "timeline" | "playhead",
    options?: { snapToBoundary?: boolean },
  ) => void;
  jumpToSelectionBoundary: (boundary: "start" | "end") => void;
  jumpToEditPoint: (direction: "previous" | "next") => void;
  addMarkerAtPlayhead: () => void;
  removeMarker: (markerId: string) => void;
  jumpToMarker: (direction: "previous" | "next") => void;
  jumpToMarkerById: (markerId: string) => void;
  toggleSelectionLoopPlayback: () => void;
  playSelectionWithRoll: () => void;
  beginTimelineScrub: (event: ReactMouseEvent<HTMLElement>) => void;
  endTimelineScrub: () => void;
  nudgePlayhead: (deltaSec: number) => void;
};

export function useHammerWorkspaceShellPlayback(
  args: UseHammerWorkspaceShellPlaybackArgs,
): UseHammerWorkspaceShellPlaybackResult {
  const setTranscriptTimingHint = args.setTranscriptTimingHint;
  const lastPlaybackMediaSrcRef = useRef<string | null>(null);
  const lastPreviewVideoSrcRef = useRef<string | null>(null);
  const lastSegmentationVideoSrcRef = useRef<string | null>(null);
  const primaryPlayRequestRef = useRef(0);
  const primaryPlayPendingRef = useRef(false);
  const resolveAudibleSeekTarget = useCallback(
    (requestedTimeSec: number): number | null => args.resolveAudibleTransportTime(requestedTimeSec),
    [args.resolveAudibleTransportTime],
  );

  const resolvePlaybackTransportProgress = useCallback((requestedTimeSec: number): {
    nextPlayheadSec: number;
    shouldLoop: boolean;
    shouldStop: boolean;
    shouldSyncMediaTime: boolean;
  } => {
    if (args.playbackTransportDurationSec <= 0) {
      return {
        nextPlayheadSec: 0,
        shouldLoop: false,
        shouldStop: true,
        shouldSyncMediaTime: false,
      };
    }

    let candidate = Math.max(0, Math.min(args.playbackTransportDurationSec, requestedTimeSec));
    let shouldLoop = false;
    let shouldSyncMediaTime = false;
    const maxIterations = Math.max(2, args.effectivePlaybackCutRegions.length + 4);

    for (let index = 0; index < maxIterations; index += 1) {
      const audibleTarget = args.resolveAudibleTransportTime(candidate);

      if (audibleTarget == null) {
        return {
          nextPlayheadSec: args.playbackTransportDurationSec,
          shouldLoop: false,
          shouldStop: true,
          shouldSyncMediaTime: true,
        };
      }

      if (Math.abs(audibleTarget - candidate) > PLAYHEAD_WINDOW_EPSILON_SEC) {
        shouldSyncMediaTime = true;
      }

      const windowProgress = resolvePlaybackWindowProgress({
        nextTimeSec: audibleTarget,
        timelineDurationSec: args.timelineDurationSec,
        playbackWindow: args.playbackWindow,
      });
      if (windowProgress.shouldStop) {
        return {
          nextPlayheadSec: windowProgress.nextPlayheadSec,
          shouldLoop: false,
          shouldStop: true,
          shouldSyncMediaTime: shouldSyncMediaTime
            || Math.abs(windowProgress.nextPlayheadSec - audibleTarget) > PLAYHEAD_WINDOW_EPSILON_SEC,
        };
      }

      if (
        windowProgress.shouldLoop
        || Math.abs(windowProgress.nextPlayheadSec - audibleTarget) > PLAYHEAD_WINDOW_EPSILON_SEC
      ) {
        candidate = windowProgress.nextPlayheadSec;
        shouldLoop = shouldLoop || windowProgress.shouldLoop;
        shouldSyncMediaTime = true;
        continue;
      }

      return {
        nextPlayheadSec: audibleTarget,
        shouldLoop,
        shouldStop: false,
        shouldSyncMediaTime,
      };
    }

    return {
      nextPlayheadSec: candidate,
      shouldLoop,
      shouldStop: false,
      shouldSyncMediaTime,
    };
  }, [
    args.playbackTransportDurationSec,
    args.playbackWindow,
    args.resolveAudibleTransportTime,
    args.timelineDurationSec,
  ]);

  const sortedTimelineMarkers = useMemo(
    () => [...args.timelineMarkers].sort((left, right) => left.timeSec - right.timeSec),
    [args.timelineMarkers],
  );
  const markerTimesSec = useMemo(
    () => sortedTimelineMarkers.map((marker) => marker.timeSec),
    [sortedTimelineMarkers],
  );
  const isLoopPlaybackActive = args.playbackWindow?.mode === "loop";
  const playbackModeLabel = args.isScrubbing
    ? "Scrubbing"
    : args.playbackWindow?.mode === "loop"
    ? `Looping ${args.playbackWindow.label}`
    : args.playbackWindow?.mode === "roll"
    ? `Auditioning ${args.playbackWindow.label}`
    : args.isPlaybackActive
    ? "Playing"
    : "Paused";

  const seekPreviewAudioWithOptionalSeamFade = useCallback((seekArgs: {
    audio: HTMLVideoElement;
    targetTime: number;
    applySeamFade: boolean;
  }): void => {
    const targetTime = seekArgs.targetTime;
    if (!Number.isFinite(targetTime) || targetTime < 0) {
      seekArgs.audio.currentTime = 0;
      return;
    }

    if (!seekArgs.applySeamFade || seekArgs.audio.muted || seekArgs.audio.volume <= 0) {
      seekArgs.audio.currentTime = clampHammerMediaSeekTime(targetTime, seekArgs.audio.duration, args.playbackMediaDurationSec);
      return;
    }

    const restoreVolume = seekArgs.audio.volume;
    const ref = args.cutSeekFadeRef.current;
    ref.token += 1;
    const token = ref.token;
    if (ref.timerId != null) {
      window.clearTimeout(ref.timerId);
      ref.timerId = null;
    }

    const nearSilent = 0.0001;
    seekArgs.audio.volume = nearSilent;
    seekArgs.audio.currentTime = clampHammerMediaSeekTime(targetTime, seekArgs.audio.duration, args.playbackMediaDurationSec);

    ref.timerId = window.setTimeout(() => {
      if (args.cutSeekFadeRef.current.token !== token) return;
      const audio = seekArgs.audio;
      if (!audio) return;
      if (!audio.muted && !audio.dataset?.hammerEnvelope) {
        audio.volume = restoreVolume;
      }
      args.cutSeekFadeRef.current.timerId = null;
    }, 60);
  }, [args.cutSeekFadeRef, args.playbackMediaDurationSec]);

  const claimGlobalPlaybackAuthority = useCallback((previewAudio: HTMLMediaElement): void => {
    const runtimeWindow = window as HammerPlaybackAuthorityWindow;
    const activePreviewAudio = runtimeWindow.__forgeHammerActivePreviewAudio__;
    if (activePreviewAudio && activePreviewAudio !== previewAudio) {
      activePreviewAudio.pause();
      if (!activePreviewAudio.ended) {
        activePreviewAudio.currentTime = 0;
      }
    }
    runtimeWindow.__forgeHammerActivePreviewAudio__ = previewAudio;
    runtimeWindow.__forgeHammerActivePreviewOwnerId__ = args.playbackOwnerIdRef.current;
    args.pauseAuxiliaryMediaPlayback();
  }, [args.pauseAuxiliaryMediaPlayback, args.playbackOwnerIdRef]);

  const releaseGlobalPlaybackAuthority = useCallback((previewAudio: HTMLMediaElement | null): void => {
    const runtimeWindow = window as HammerPlaybackAuthorityWindow;
    if (
      runtimeWindow.__forgeHammerActivePreviewOwnerId__ === args.playbackOwnerIdRef.current
      && runtimeWindow.__forgeHammerActivePreviewAudio__ === previewAudio
    ) {
      runtimeWindow.__forgeHammerActivePreviewAudio__ = undefined;
      runtimeWindow.__forgeHammerActivePreviewOwnerId__ = undefined;
    }
  }, [args.playbackOwnerIdRef]);

  const reportPlaybackFailure = useCallback((media: HTMLMediaElement, reason: unknown, boundary: string): void => {
    const failure = describeHammerMediaPlaybackFailure(media, reason);
    console.error("[HammerPlayback:media_failure]", { boundary, ...failure });
    const crossOriginSource = (() => {
      try { return new URL(media.currentSrc || media.src, window.location.href).origin !== window.location.origin; }
      catch { return false; }
    })();
    const accessHint = crossOriginSource && media.error
      ? " Signed media could not be loaded. Check URL expiry, network access, and Storage CORS authorization."
      : "";
    if (accessHint) console.error("[HammerPlayback:cross_origin_media_load_failed]", { crossOrigin: media.crossOrigin, ...failure });
    setTranscriptTimingHint(`Playback could not start (${failure.name}). ${failure.message}${accessHint}`);
  }, [setTranscriptTimingHint]);

  useEffect(() => {
    const audio = args.previewAudioRef.current;
    const video = args.previewVideoRef.current === audio ? null : args.previewVideoRef.current;
    const onAudioError = () => {
      if (audio) reportPlaybackFailure(audio, audio.error ?? new Error("Canonical audio/video media error."), "canonical_media_error");
    };
    const onVideoError = () => {
      if (video) console.warn("[HammerPlayback:preview_video_media_error]", describeHammerMediaPlaybackFailure(video, video.error ?? new Error("Preview video media error.")));
    };
    audio?.addEventListener("error", onAudioError);
    video?.addEventListener("error", onVideoError);
    return () => {
      audio?.removeEventListener("error", onAudioError);
      video?.removeEventListener("error", onVideoError);
    };
  }, [args.previewAudioRef, args.previewVideoRef, reportPlaybackFailure]);

  useEffect(() => {
    if (args.playbackTransportDurationSec <= 0) return;

    const audibleTarget = resolveAudibleSeekTarget(args.playheadSec);
    if (audibleTarget == null) {
      const terminalPlayheadSec = args.playbackTransportDurationSec;
      if (Math.abs(args.playheadSec - terminalPlayheadSec) >= SCRUB_SEEK_THRESHOLD_SEC) {
        args.setPlayheadSec(terminalPlayheadSec);
      }
      if (
        args.previewAudioRef.current
        && !args.previewAudioRef.current.ended
        && Math.abs(
          args.previewAudioRef.current.currentTime - args.resolveMediaTimeForTransportTime(args.playbackTransportDurationSec),
        ) > SCRUB_SEEK_THRESHOLD_SEC
      ) {
        args.previewAudioRef.current.currentTime = clampHammerMediaSeekTime(args.resolveMediaTimeForTransportTime(args.playbackTransportDurationSec), args.previewAudioRef.current.duration, args.playbackMediaDurationSec);
      }
      if (args.isPlaybackActive) {
        args.setIsPlaybackActive(false);
      }
      if (args.playbackWindow?.mode === "roll") {
        args.setPlaybackWindow(null);
      }
      return;
    }

    if (Math.abs(args.playheadSec - audibleTarget) < SCRUB_SEEK_THRESHOLD_SEC) {
      return;
    }

    const nextPlayheadSec = audibleTarget;
    args.setPlayheadSec(nextPlayheadSec);
    if (
      args.previewAudioRef.current
      && Math.abs(args.previewAudioRef.current.currentTime - audibleTarget) > SCRUB_SEEK_THRESHOLD_SEC
    ) {
      args.previewAudioRef.current.currentTime = clampHammerMediaSeekTime(audibleTarget, args.previewAudioRef.current.duration, args.playbackMediaDurationSec);
    }
  }, [
    args.isPlaybackActive,
    args.playbackMediaDurationSec,
    args.playbackTransportDurationSec,
    args.playbackWindow?.mode,
    args.playheadSec,
    args.previewAudioRef,
    args.setIsPlaybackActive,
    args.setPlaybackWindow,
    args.setPlayheadSec,
    resolveAudibleSeekTarget,
  ]);

  useEffect(() => {
    const previewAudio = args.previewAudioRef.current;
    if (!previewAudio) return;
    const picture = args.previewVideoRef.current;
    const previewVideo = picture === previewAudio ? null : picture;
    // The monitor normally doubles as the analysis source. Never reset its
    // drift correction or seek it a second time for optional processing.
    const segmentationVideo = args.segmentationVideoRef?.current === picture
      ? null : args.segmentationVideoRef?.current ?? null;
    const runtimeWindow = window as HammerPlaybackAuthorityWindow;
    const activeOwnerId = runtimeWindow.__forgeHammerActivePreviewOwnerId__;
    if (args.isPlaybackActive && activeOwnerId && activeOwnerId !== args.playbackOwnerIdRef.current) {
      previewAudio.pause();
      args.setIsPlaybackActive(false);
      return;
    }

    let srcChanged = false;
    if (lastPlaybackMediaSrcRef.current !== args.playbackMediaSrc) {
      if (lastPlaybackMediaSrcRef.current !== null) {
        primaryPlayRequestRef.current += 1;
        primaryPlayPendingRef.current = false;
      }
      lastPlaybackMediaSrcRef.current = args.playbackMediaSrc;
      srcChanged = true;
    }
    let previewVideoSrcChanged = false;
    if (previewVideo && lastPreviewVideoSrcRef.current !== args.previewVideoSrc) {
      lastPreviewVideoSrcRef.current = args.previewVideoSrc;
      previewVideoSrcChanged = true;
    }
    let segmentationVideoSrcChanged = false;
    if (segmentationVideo && lastSegmentationVideoSrcRef.current !== args.segmentationVideoSrc) {
      lastSegmentationVideoSrcRef.current = args.segmentationVideoSrc ?? null;
      segmentationVideoSrcChanged = true;
    }

    if (!args.playbackMediaSrc) {
      previewAudio.pause();
      if (args.isPlaybackActive) args.setIsPlaybackActive(false);
      return;
    }

    // On a phase change React has installed the new src, but Chrome may still
    // expose the ended element. Resume only after the new source is playable.
    if (args.isPlaybackActive && !args.playbackReady && args.playbackMediaSrc) {
      if (args.playbackIssue) {
        previewAudio.pause();
        previewVideo?.pause();
        args.setIsPlaybackActive(false);
        args.setTranscriptTimingHint(args.playbackIssue);
      }
      return;
    }

    if (previewVideo && !args.previewVideoSrc) {
      previewVideo.pause();
    }
    if (segmentationVideo && !args.segmentationVideoSrc) {
      segmentationVideo.pause();
    }

    const transportProgress = args.isPlaybackActive
      ? resolvePlaybackTransportProgress(args.playheadSec)
      : {
        nextPlayheadSec: resolveAudibleSeekTarget(args.playheadSec) ?? args.playbackTransportDurationSec,
        shouldLoop: false,
        shouldStop: false,
        shouldSyncMediaTime: false,
      };
    const targetTransportTime = Math.max(
      0,
      Math.min(
        transportProgress.nextPlayheadSec,
        args.playbackTransportDurationSec > 0 ? args.playbackTransportDurationSec : transportProgress.nextPlayheadSec,
      ),
    );
    const targetMediaTime = args.resolveMediaTimeForTransportTime(targetTransportTime);
    if (Math.abs(args.playheadSec - targetTransportTime) >= SCRUB_SEEK_THRESHOLD_SEC) {
      args.setPlayheadSec(targetTransportTime);
    }
    const shouldSynchronizeCurrentTime = (
      srcChanged
      || !args.isPlaybackActive
      || args.isScrubbing
      || transportProgress.shouldSyncMediaTime
    );
    const targetAudioTime = clampHammerMediaSeekTime(targetMediaTime, previewAudio.duration, args.playbackMediaDurationSec);
    const atNativeTerminal = previewAudio.ended && targetTransportTime >= args.playbackTransportDurationSec;
    if (shouldSynchronizeCurrentTime && !atNativeTerminal && Math.abs(previewAudio.currentTime - targetAudioTime) > SCRUB_SEEK_THRESHOLD_SEC) {
      seekPreviewAudioWithOptionalSeamFade({
        audio: previewAudio,
        targetTime: targetAudioTime,
        applySeamFade: transportProgress.shouldSyncMediaTime,
      });
    }
    if (args.previewVideoSrc && previewVideo) {
      previewVideo.muted = true;
      previewVideo.volume = 0;

      const allowAdaptiveRateSync =
        args.isPlaybackActive
        && !args.isScrubbing
        && !srcChanged
        && !previewVideoSrcChanged
        && !transportProgress.shouldSyncMediaTime;

      if (allowAdaptiveRateSync) {
        const driftSec = previewVideo.currentTime - previewAudio.currentTime;
        if (Number.isFinite(driftSec)) {
          if (Math.abs(driftSec) > VIDEO_HARD_SEEK_THRESHOLD_SEC) {
            const nowMs = Date.now();
            const elapsed = nowMs - args.previewVideoHardSeekAtMsRef.current;
            if (elapsed >= VIDEO_HARD_SEEK_COOLDOWN_MS) {
              args.previewVideoHardSeekAtMsRef.current = nowMs;
              previewVideo.currentTime = previewAudio.currentTime;
            }
            previewVideo.playbackRate = previewAudio.playbackRate;
          } else {
            const correction = Math.max(
              VIDEO_PLAYBACK_RATE_MIN,
              Math.min(VIDEO_PLAYBACK_RATE_MAX, 1 - (driftSec * VIDEO_DRIFT_RATE_K)),
            );
            previewVideo.playbackRate = previewAudio.playbackRate * correction;
          }
        } else {
          previewVideo.playbackRate = previewAudio.playbackRate;
        }
      } else {
        previewVideo.playbackRate = previewAudio.playbackRate;
        // The separate picture may arrive before prepared audio and the saved
        // playhead. Avoid a speculative range seek to the provisional position.
        if (args.playbackReady && shouldSynchronizeCurrentTime && Math.abs(previewVideo.currentTime - targetMediaTime) > SCRUB_SEEK_THRESHOLD_SEC) {
          previewVideo.currentTime = clampHammerMediaSeekTime(targetMediaTime, previewVideo.duration, args.playbackMediaDurationSec);
        }
      }
    }
    if (args.segmentationVideoSrc && segmentationVideo) {
      segmentationVideo.muted = true;
      segmentationVideo.volume = 0;
      segmentationVideo.playbackRate = previewAudio.playbackRate;
      if ((segmentationVideoSrcChanged || shouldSynchronizeCurrentTime) && Math.abs(segmentationVideo.currentTime - targetMediaTime) > SCRUB_SEEK_THRESHOLD_SEC) {
        segmentationVideo.currentTime = clampHammerMediaSeekTime(targetMediaTime, segmentationVideo.duration, args.playbackMediaDurationSec);
      }
    }

    if (transportProgress.shouldStop) {
      previewAudio.pause();
      previewVideo?.pause();
      segmentationVideo?.pause();
      if (args.isPlaybackActive) args.setIsPlaybackActive(false);
      if (args.playbackWindow?.mode === "roll") {
        args.setPlaybackWindow(null);
      }
      return;
    }

    if (!args.isPlaybackActive) {
      primaryPlayRequestRef.current += 1;
      primaryPlayPendingRef.current = false;
      previewAudio.pause();
      previewVideo?.pause();
      segmentationVideo?.pause();
      return;
    }

    previewAudio.muted = false;
    if (previewAudio.volume <= 0 && !previewAudio.dataset?.hammerEnvelope) {
      previewAudio.volume = 1;
    }
    claimGlobalPlaybackAuthority(previewAudio);
    // An ended package is paused too. Its final timeupdate can commit before
    // the next src, and replaying it here races the browser's load algorithm.
    if (previewAudio.ended && !srcChanged && args.playbackPhase !== "composition") return;
    if (previewAudio.paused && !primaryPlayPendingRef.current) {
      const request = ++primaryPlayRequestRef.current;
      primaryPlayPendingRef.current = true;
      void previewAudio.play().then(() => {
        if (request === primaryPlayRequestRef.current) primaryPlayPendingRef.current = false;
      }).catch((reason: unknown) => {
        if (request !== primaryPlayRequestRef.current || previewAudio !== args.previewAudioRef.current) return;
        primaryPlayPendingRef.current = false;
        reportPlaybackFailure(previewAudio, reason, "effect_resume");
        args.setIsPlaybackActive(false);
        releaseGlobalPlaybackAuthority(previewAudio);
      });
    }

    if (args.previewVideoSrc && previewVideo) {
      previewVideo.muted = true;
      previewVideo.volume = 0;
      if (previewVideo.paused) {
        void previewVideo.play().catch((reason: unknown) => {
          console.warn("[HammerPlayback:preview_video_play_rejected]", describeHammerMediaPlaybackFailure(previewVideo, reason));
        });
      }
    }
    if (args.segmentationVideoSrc && segmentationVideo) {
      segmentationVideo.muted = true;
      segmentationVideo.volume = 0;
      if (segmentationVideo.paused) {
        void segmentationVideo.play().catch((reason: unknown) => {
          console.warn("[HammerPlayback:segmentation_video_play_rejected]", describeHammerMediaPlaybackFailure(segmentationVideo, reason));
        });
      }
    }
  }, [
    args.isPlaybackActive,
    args.isScrubbing,
    args.playbackMediaSrc,
    args.playbackReady,
    args.playbackPhase,
    args.playbackIssue,
    args.playbackMediaDurationSec,
    args.playbackOwnerIdRef,
    args.playbackTransportDurationSec,
    args.playbackWindow,
    args.playheadSec,
    args.previewAudioRef,
    args.resolveMediaTimeForTransportTime,
    args.previewVideoHardSeekAtMsRef,
    args.previewVideoRef,
    args.previewVideoSrc,
    args.segmentationVideoRef,
    args.segmentationVideoSrc,
    args.setIsPlaybackActive,
    args.setPlaybackWindow,
    args.setPlayheadSec,
    args.visualPolishPreviewActive,
    claimGlobalPlaybackAuthority,
    releaseGlobalPlaybackAuthority,
    resolveAudibleSeekTarget,
    resolvePlaybackTransportProgress,
    reportPlaybackFailure,
    seekPreviewAudioWithOptionalSeamFade,
  ]);

  useEffect(() => () => {
    const previewAudio = args.previewAudioRef.current;
    previewAudio?.pause();
    releaseGlobalPlaybackAuthority(previewAudio);
    args.pauseAuxiliaryMediaPlayback();
  }, [args.pauseAuxiliaryMediaPlayback, args.previewAudioRef, releaseGlobalPlaybackAuthority]);

  useEffect(() => () => {
    const timerId = args.cutSeekFadeRef.current.timerId;
    if (timerId != null) {
      window.clearTimeout(timerId);
      args.cutSeekFadeRef.current.timerId = null;
    }
    args.cutSeekFadeRef.current.token += 1;
  }, [args.cutSeekFadeRef]);

  useEffect(() => {
    if (args.isPlaybackActive) return;
    releaseGlobalPlaybackAuthority(args.previewAudioRef.current);
  }, [args.isPlaybackActive, args.previewAudioRef, releaseGlobalPlaybackAuthority]);

  useEffect(() => {
    const previewAudio = args.previewAudioRef.current;
    if (!previewAudio) return;
    previewAudio.playbackRate = args.isScrubbing ? args.scrubRate : 1;
  }, [args.isScrubbing, args.previewAudioRef, args.scrubRate]);

  useEffect(() => {
    if (!args.isPlaybackActive) return;
    if (args.playbackTransportDurationSec <= 0) {
      args.setIsPlaybackActive(false);
      return;
    }
    if (args.playbackMediaSrc) return;

    const intervalId = window.setInterval(() => {
      args.setPlayheadSec((current) => {
        const next = Math.min(roundToTenth(current + 0.1), args.playbackTransportDurationSec);
        const transportProgress = resolvePlaybackTransportProgress(next);
        if (transportProgress.shouldStop) {
          window.clearInterval(intervalId);
          args.setIsPlaybackActive(false);
          if (args.playbackWindow?.mode === "roll") {
            args.setPlaybackWindow(null);
          }
        }
        if (!args.playbackWindow && transportProgress.nextPlayheadSec >= args.playbackTransportDurationSec) {
          window.clearInterval(intervalId);
          args.setIsPlaybackActive(false);
        }
        return transportProgress.nextPlayheadSec;
      });
    }, 100);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    args.isPlaybackActive,
    args.playbackMediaSrc,
    args.playbackTransportDurationSec,
    args.playbackWindow,
    args.setIsPlaybackActive,
    args.setPlaybackWindow,
    args.setPlayheadSec,
    resolvePlaybackTransportProgress,
  ]);

  useEffect(() => {
    const runtimeWindow = window as HammerPlaybackAuthorityWindow;
    runtimeWindow.__forgeHammerIsPlaybackActive__ = Boolean(args.isPlaybackActive);
    return () => {
      runtimeWindow.__forgeHammerIsPlaybackActive__ = false;
    };
  }, [args.isPlaybackActive]);

  const handlePlaybackProgress = useCallback((nextTimeSec: number): void => {
    const transportProgress = resolvePlaybackTransportProgress(args.resolveTransportTimeForMediaTime(nextTimeSec));
    // Visual intervals are half-open and can start between display ticks.
    args.setPlayheadSec(transportProgress.nextPlayheadSec);

    if (
      args.previewAudioRef.current
      && (transportProgress.shouldLoop || transportProgress.shouldSyncMediaTime || args.hasRippleMapping)
      && Math.abs(
        args.previewAudioRef.current.currentTime - args.resolveMediaTimeForTransportTime(transportProgress.nextPlayheadSec),
      ) > SCRUB_SEEK_THRESHOLD_SEC
    ) {
      args.previewAudioRef.current.currentTime = clampHammerMediaSeekTime(args.resolveMediaTimeForTransportTime(transportProgress.nextPlayheadSec), args.previewAudioRef.current.duration, args.playbackMediaDurationSec);
    }

    if (transportProgress.shouldLoop) {
      return;
    }

    if (transportProgress.shouldStop) {
      args.setIsPlaybackActive(false);
      if (args.playbackWindow?.mode === "roll") {
        args.setPlaybackWindow(null);
      }
    }
  }, [
    args.playbackWindow?.mode,
    args.playbackMediaDurationSec,
    args.previewAudioRef,
    args.resolveMediaTimeForTransportTime,
    args.resolveTransportTimeForMediaTime,
    args.hasRippleMapping,
    args.setIsPlaybackActive,
    args.setPlaybackWindow,
    args.setPlayheadSec,
    resolvePlaybackTransportProgress,
  ]);

  const handlePlaybackEnded = useCallback((endedMediaTimeSec: number): void => {
    const requestedTransportTime = resolveHammerEndedTransportTime(endedMediaTimeSec, {
      playbackMediaDurationSec: args.playbackMediaDurationSec,
      playbackTransportDurationSec: args.playbackTransportDurationSec,
      resolveTransportTimeForMediaTime: args.resolveTransportTimeForMediaTime,
    });
    const transportProgress = resolvePlaybackTransportProgress(requestedTransportTime);
    if (transportProgress.shouldStop || transportProgress.nextPlayheadSec >= args.playbackTransportDurationSec) {
      args.setIsPlaybackActive(false);
      if (args.playbackWindow?.mode === "roll") {
        args.setPlaybackWindow(null);
      }
      args.setPlayheadSec(Math.min(transportProgress.nextPlayheadSec, args.playbackTransportDurationSec));
      return;
    }
    args.setPlayheadSec(transportProgress.nextPlayheadSec);
  }, [
    args.playbackMediaDurationSec,
    args.playbackTransportDurationSec,
    args.playbackWindow?.mode,
    args.resolveTransportTimeForMediaTime,
    args.setIsPlaybackActive,
    args.setPlaybackWindow,
    args.setPlayheadSec,
    resolvePlaybackTransportProgress,
  ]);

  const togglePlayback = useCallback((): void => {
    if (args.editableTranscriptSegments.length === 0) return;
    if (!args.isPlaybackActive && (!args.playbackMediaSrc || !args.playbackReady)) {
      args.setTranscriptTimingHint(args.playbackIssue ?? (args.playbackMediaSrc
        ? "Loading playback media. Try Play when the preview is ready."
        : "Mapped media unavailable. Check workspace media mapping or source media link."));
      return;
    }
    const previewAudio = args.previewAudioRef.current;
    if (!previewAudio) {
      args.setTranscriptTimingHint("Canonical playback element is unavailable.");
      return;
    }

    const nativePreviewBefore = inspectHammerStudioRackNativePreview(previewAudio);
    console.info("[HammerPlayback:user_activation]", {
      source: args.playbackMediaSrc?.split(":")[0],
      phase: args.playbackPhase,
      readiness: args.playbackReady ? "playable" : "blocked",
      currentSrc: previewAudio.currentSrc.split(":")[0],
      readyState: previewAudio.readyState,
      networkState: previewAudio.networkState,
      duration: previewAudio.duration,
      mediaErrorCode: previewAudio.error?.code ?? null,
      mediaErrorMessage: previewAudio.error?.message || null,
      nativePreview: nativePreviewBefore,
    });

    if (args.isPlaybackActive || !previewAudio.paused) {
      primaryPlayRequestRef.current += 1;
      primaryPlayPendingRef.current = false;
      previewAudio.pause();
      args.previewVideoRef.current?.pause();
      args.segmentationVideoRef?.current?.pause();
      releaseGlobalPlaybackAuthority(previewAudio);
      if (args.playbackWindow?.mode === "roll") args.setPlaybackWindow(null);
      args.setIsPlaybackActive(false);
      return;
    }

    // Start audible playback synchronously in the click/keyboard activation handler.
    // Deferring this play() call to a React effect causes browsers to reject it under
    // their user-activation policy, which previously looked like an immediate pause.
    previewAudio.muted = false;
    if (previewAudio.volume <= 0 && !previewAudio.dataset?.hammerEnvelope) previewAudio.volume = 1;
    claimGlobalPlaybackAuthority(previewAudio);
    const atEnd = previewAudio.ended || args.playheadSec >= args.playbackTransportDurationSec;
    const activationProgress = resolvePlaybackTransportProgress(atEnd ? 0 : args.playheadSec);
    if (!activationProgress.shouldStop) {
      const activationMediaTime = args.resolveMediaTimeForTransportTime(activationProgress.nextPlayheadSec);
      if (Math.abs(previewAudio.currentTime - activationMediaTime) > PLAYHEAD_WINDOW_EPSILON_SEC) {
        previewAudio.currentTime = clampHammerMediaSeekTime(
          activationMediaTime,
          previewAudio.duration,
          args.playbackMediaDurationSec,
        );
      }
      const previewVideo = args.previewVideoRef.current;
      if (previewVideo && previewVideo !== previewAudio && Math.abs(previewVideo.currentTime - activationMediaTime) > PLAYHEAD_WINDOW_EPSILON_SEC) {
        previewVideo.currentTime = clampHammerMediaSeekTime(
          activationMediaTime,
          previewVideo.duration,
          args.playbackMediaDurationSec,
        );
      }
      if (Math.abs(args.playheadSec - activationProgress.nextPlayheadSec) > PLAYHEAD_WINDOW_EPSILON_SEC) {
        args.setPlayheadSec(activationProgress.nextPlayheadSec);
      }
    }
    args.setTranscriptTimingHint(null);
    args.setIsPlaybackActive(true);
    const request = primaryPlayRequestRef.current + 1;
    primaryPlayRequestRef.current = request;
    primaryPlayPendingRef.current = true;
    try {
      const contextResume = resumeHammerStudioRackNativePreview(previewAudio);
      if (contextResume) {
        void contextResume.catch((reason: unknown) => {
          if (primaryPlayRequestRef.current !== request) return;
          console.warn("[HammerPlayback:audio_context_resume_rejected]", {
            reason: reason instanceof Error ? { name: reason.name, message: reason.message } : String(reason),
            runtime: inspectHammerStudioRackNativePreview(previewAudio),
          });
          previewAudio.pause();
          primaryPlayPendingRef.current = false;
          releaseGlobalPlaybackAuthority(previewAudio);
          args.setTranscriptTimingHint("Playback audio output could not start. Select Play again or check browser audio permissions.");
          args.setIsPlaybackActive(false);
        });
      }
      const playRequest = previewAudio.play();
      void playRequest.then(() => {
        if (primaryPlayRequestRef.current === request) primaryPlayPendingRef.current = false;
      }).catch((reason: unknown) => {
        if (primaryPlayRequestRef.current !== request) return;
        primaryPlayPendingRef.current = false;
        reportPlaybackFailure(previewAudio, reason, "user_activation_play");
        releaseGlobalPlaybackAuthority(previewAudio);
        args.setIsPlaybackActive(false);
      });
    } catch (reason) {
      primaryPlayPendingRef.current = false;
      reportPlaybackFailure(previewAudio, reason, "user_activation_play_sync");
      releaseGlobalPlaybackAuthority(previewAudio);
      args.setIsPlaybackActive(false);
    }

    const previewVideo = args.previewVideoRef.current;
    if (previewVideo && previewVideo !== previewAudio && args.previewVideoSrc) {
      previewVideo.muted = true;
      previewVideo.volume = 0;
      void previewVideo.play().catch((reason: unknown) => {
        console.warn("[HammerPlayback:preview_video_play_rejected]", describeHammerMediaPlaybackFailure(previewVideo, reason));
      });
    }
  }, [args.editableTranscriptSegments.length, args.isPlaybackActive, args.playbackMediaDurationSec, args.playbackMediaSrc, args.playbackPhase, args.playbackReady, args.playbackIssue, args.playbackWindow?.mode, args.playheadSec, args.previewAudioRef, args.previewVideoRef, args.previewVideoSrc, args.resolveMediaTimeForTransportTime, args.segmentationVideoRef, args.setIsPlaybackActive, args.setPlaybackWindow, args.setPlayheadSec, args.setTranscriptTimingHint, claimGlobalPlaybackAuthority, releaseGlobalPlaybackAuthority, reportPlaybackFailure, resolvePlaybackTransportProgress]);

  const seekPlayheadToTime = useCallback((
    nextTimeSec: number,
    origin: "timeline" | "playhead" = "timeline",
    options?: { snapToBoundary?: boolean },
  ): void => {
    const clamped = Math.max(0, Math.min(args.timelineDurationSec, nextTimeSec));
    const snapped = options?.snapToBoundary === true
      ? snapPlayheadToBoundary({
        nextPlayheadSec: clamped,
        boundaryTimesSec: args.playheadBoundaryTimesSec,
        toleranceSec: DEFAULT_PLAYHEAD_SNAP_TOLERANCE_SEC,
      })
      : clamped;
    const audibleTarget = resolveAudibleSeekTarget(snapped);
    const transportTarget = audibleTarget ?? args.playbackTransportDurationSec;
    const mediaTarget = args.resolveMediaTimeForTransportTime(transportTarget);
    args.selectionOriginRef.current = origin;
    args.setPlayheadSec(transportTarget);
    const previewAudio = args.previewAudioRef.current;
    if (previewAudio) {
      seekPreviewAudioWithOptionalSeamFade({ audio: previewAudio, targetTime: mediaTarget, applySeamFade: false });
    }
    const previewVideo = args.previewVideoRef.current;
    if (args.playbackReady && previewVideo && previewVideo !== previewAudio) {
      previewVideo.currentTime = clampHammerMediaSeekTime(mediaTarget, previewVideo.duration, args.playbackMediaDurationSec);
    }
    const segmentationVideo = args.segmentationVideoRef?.current;
    if (args.playbackReady && segmentationVideo && segmentationVideo !== previewVideo) {
      segmentationVideo.currentTime = clampHammerMediaSeekTime(mediaTarget, segmentationVideo.duration, args.playbackMediaDurationSec);
    }
    args.setFocusOverride(resolveFocusAfterPlayheadChange(args.focusOverride));
  }, [
    args.focusOverride,
    args.playbackTransportDurationSec,
    args.playheadBoundaryTimesSec,
    args.playbackReady,
    args.playbackMediaDurationSec,
    args.previewAudioRef,
    args.previewVideoRef,
    args.segmentationVideoRef,
    args.resolveMediaTimeForTransportTime,
    args.selectionOriginRef,
    args.setFocusOverride,
    args.setPlayheadSec,
    args.timelineDurationSec,
    resolveAudibleSeekTarget,
    seekPreviewAudioWithOptionalSeamFade,
  ]);

  const jumpToSelectionBoundary = useCallback((boundary: "start" | "end"): void => {
    if (!args.activeTranscriptTargetRange) {
      args.setTranscriptTimingHint("Select one or more segments to jump to selection boundaries.");
      return;
    }
    args.setTranscriptTimingHint(null);
    seekPlayheadToTime(boundary === "start" ? args.activeTranscriptTargetRange.startSec : args.activeTranscriptTargetRange.endSec, "playhead");
  }, [args.activeTranscriptTargetRange, args.setTranscriptTimingHint, seekPlayheadToTime]);

  const jumpToEditPoint = useCallback((direction: "previous" | "next"): void => {
    if (args.playheadBoundaryTimesSec.length === 0) return;
    const target = resolveAdjacentJumpPointTime({
      jumpPointsSec: args.playheadBoundaryTimesSec,
      playheadSec: args.playheadSec,
      direction,
    });
    seekPlayheadToTime(target, "playhead");
  }, [args.playheadBoundaryTimesSec, args.playheadSec, seekPlayheadToTime]);

  const addMarkerAtPlayhead = useCallback((): void => {
    const markerTimeSec = roundToTenth(args.playheadSec);
    const markerAtTime = args.timelineMarkers.find((marker) => marker.timeSec === markerTimeSec) ?? null;
    if (markerAtTime) {
      args.setTranscriptTimingHint(`Marker already exists at ${markerTimeSec.toFixed(1)}s.`);
      return;
    }

    args.setTimelineMarkers((current) => {
      const nextIndex = current.length + 1;
      return [
        ...current,
        {
          id: createTimelineMarkerId(),
          label: `M${nextIndex}`,
          timeSec: markerTimeSec,
        },
      ];
    });
    args.setTranscriptTimingHint(`Added marker at ${markerTimeSec.toFixed(1)}s.`);
  }, [args.playheadSec, args.setTimelineMarkers, args.setTranscriptTimingHint, args.timelineMarkers]);

  const removeMarker = useCallback((markerId: string): void => {
    args.setTimelineMarkers((current) => current.filter((marker) => marker.id !== markerId));
  }, [args.setTimelineMarkers]);

  const jumpToMarker = useCallback((direction: "previous" | "next"): void => {
    if (markerTimesSec.length === 0) {
      args.setTranscriptTimingHint("No timeline markers are set.");
      return;
    }
    const target = resolveAdjacentJumpPointTime({
      jumpPointsSec: markerTimesSec,
      playheadSec: args.playheadSec,
      direction,
    });
    seekPlayheadToTime(target, "playhead");
    args.setTranscriptTimingHint(null);
  }, [args.playheadSec, args.setTranscriptTimingHint, markerTimesSec, seekPlayheadToTime]);

  const jumpToMarkerById = useCallback((markerId: string): void => {
    const marker = sortedTimelineMarkers.find((item) => item.id === markerId) ?? null;
    if (!marker) return;
    seekPlayheadToTime(marker.timeSec, "playhead");
    args.setTranscriptTimingHint(null);
  }, [args.setTranscriptTimingHint, seekPlayheadToTime, sortedTimelineMarkers]);

  const toggleSelectionLoopPlayback = useCallback((): void => {
    if (isLoopPlaybackActive) {
      args.setPlaybackWindow(null);
      args.setTranscriptTimingHint("Loop playback disabled.");
      return;
    }
    if (!args.playbackMediaSrc) {
      args.setTranscriptTimingHint("Mapped media unavailable. Check workspace media mapping or source media link.");
      return;
    }
    if (!args.activeTranscriptTargetRange) {
      args.setTranscriptTimingHint("Select one or more segments to loop playback.");
      return;
    }

    const nextWindow: HammerPlaybackWindow = {
      mode: "loop",
      startSec: args.activeTranscriptTargetRange.startSec,
      endSec: args.activeTranscriptTargetRange.endSec,
      label: args.activeTranscriptTargetRange.label,
    };

    args.setPlaybackWindow(nextWindow);
    seekPlayheadToTime(nextWindow.startSec, "playhead");
    args.setIsPlaybackActive(true);
    args.setFocusOverride("time-focus");
    args.setTranscriptTimingHint(null);
  }, [
    args.activeTranscriptTargetRange,
    args.playbackMediaSrc,
    args.setFocusOverride,
    args.setIsPlaybackActive,
    args.setPlaybackWindow,
    args.setTranscriptTimingHint,
    isLoopPlaybackActive,
    seekPlayheadToTime,
  ]);

  const playSelectionWithRoll = useCallback((): void => {
    if (!args.playbackMediaSrc) {
      args.setTranscriptTimingHint("Mapped media unavailable. Check workspace media mapping or source media link.");
      return;
    }
    const nextWindow = resolveSelectionPlaybackRange({
      activeTranscriptTargetRange: args.activeTranscriptTargetRange,
      preRollSec: PRE_ROLL_SEC,
      postRollSec: POST_ROLL_SEC,
      labelPrefix: "Pre/Post Roll",
      timelineDurationSec: args.timelineDurationSec,
    });
    if (!nextWindow) {
      args.setTranscriptTimingHint("Select one or more segments to audition with pre/post roll.");
      return;
    }

    args.setPlaybackWindow(nextWindow);
    seekPlayheadToTime(nextWindow.startSec, "playhead", { snapToBoundary: false });
    args.setIsPlaybackActive(true);
    args.setFocusOverride("time-focus");
    args.setTranscriptTimingHint(null);
  }, [
    args.activeTranscriptTargetRange,
    args.playbackMediaSrc,
    args.setFocusOverride,
    args.setIsPlaybackActive,
    args.setPlaybackWindow,
    args.setTranscriptTimingHint,
    args.timelineDurationSec,
    seekPlayheadToTime,
  ]);

  const seekPlayheadFromScrubClientX = useCallback((clientX: number): void => {
    const rect = args.scrubRectRef.current;
    if (!rect || rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    seekPlayheadToTime(ratio * args.timelineDurationSec, "playhead", { snapToBoundary: false });
  }, [args.scrubRectRef, args.timelineDurationSec, seekPlayheadToTime]);

  const beginTimelineScrub = useCallback((event: ReactMouseEvent<HTMLElement>): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest(".hammer-timeline-block")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;

    event.preventDefault();
    args.scrubRectRef.current = { left: rect.left, width: rect.width };
    args.scrubAutoPlayRef.current = false;
    args.scrubReturnToPausedRef.current = !args.isPlaybackActive;
    args.setFocusOverride("time-focus");
    args.setIsScrubbing(true);
    seekPlayheadFromScrubClientX(event.clientX);

    if (!args.isPlaybackActive && args.playbackMediaSrc && args.previewAudioRef.current) {
      const previewAudio = args.previewAudioRef.current;
      claimGlobalPlaybackAuthority(previewAudio);
      previewAudio.playbackRate = args.scrubRate;
      void previewAudio.play()
        .then(() => {
          args.scrubAutoPlayRef.current = true;
        })
        .catch(() => {
          args.scrubAutoPlayRef.current = false;
          releaseGlobalPlaybackAuthority(previewAudio);
        });
    }
  }, [
    args.isPlaybackActive,
    args.playbackMediaSrc,
    args.previewAudioRef,
    args.scrubAutoPlayRef,
    args.scrubRate,
    args.scrubRectRef,
    args.scrubReturnToPausedRef,
    args.setFocusOverride,
    args.setIsScrubbing,
    claimGlobalPlaybackAuthority,
    releaseGlobalPlaybackAuthority,
    seekPlayheadFromScrubClientX,
  ]);

  const endTimelineScrub = useCallback((): void => {
    args.setIsScrubbing(false);
    args.scrubRectRef.current = null;
    if (args.previewAudioRef.current) {
      args.previewAudioRef.current.playbackRate = 1;
    }
    if (args.scrubAutoPlayRef.current && args.scrubReturnToPausedRef.current) {
      args.previewAudioRef.current?.pause();
      releaseGlobalPlaybackAuthority(args.previewAudioRef.current);
      args.setIsPlaybackActive(false);
    }
    args.scrubAutoPlayRef.current = false;
    args.scrubReturnToPausedRef.current = false;
  }, [
    args.previewAudioRef,
    args.scrubAutoPlayRef,
    args.scrubRectRef,
    args.scrubReturnToPausedRef,
    args.setIsPlaybackActive,
    args.setIsScrubbing,
    releaseGlobalPlaybackAuthority,
  ]);

  const nudgePlayhead = useCallback((deltaSec: number): void => {
    seekPlayheadToTime(args.playheadSec + deltaSec, "playhead");
  }, [args.playheadSec, seekPlayheadToTime]);

  useEffect(() => {
    if (!args.isScrubbing) return;

    const handleMouseMove = (event: globalThis.MouseEvent): void => {
      if (event.buttons === 0) {
        endTimelineScrub();
        return;
      }
      const rect = args.scrubRectRef.current;
      if (!rect || rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      seekPlayheadToTime(ratio * args.timelineDurationSec, "playhead", { snapToBoundary: false });
    };

    const handleMouseUp = (): void => {
      endTimelineScrub();
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [args.isScrubbing, args.scrubRectRef, args.timelineDurationSec, endTimelineScrub, seekPlayheadToTime]);

  return {
    isLoopPlaybackActive,
    playbackModeLabel,
    sortedTimelineMarkers,
    markerTimesSec,
    resolveAudibleSeekTarget,
    handlePlaybackProgress,
    handlePlaybackEnded,
    togglePlayback,
    seekPlayheadToTime,
    jumpToSelectionBoundary,
    jumpToEditPoint,
    addMarkerAtPlayhead,
    removeMarker,
    jumpToMarker,
    jumpToMarkerById,
    toggleSelectionLoopPlayback,
    playSelectionWithRoll,
    beginTimelineScrub,
    endTimelineScrub,
    nudgePlayhead,
  };
}
