import { manipulatingVisual } from "../../../editor/hammerVisualGesture";
import { analysisFrameReady } from "../../auto-placement/analysisFrameReady";
import { useEffect, useMemo, useRef } from "react";
import type { FaceAnalysisFrame, FaceAnalysisResult } from "../types";
import { FaceAnalysisFrameCapture, acceptFaceAnalysisForFrame, cloneFaceAnalysisFrame } from "../analysis/faceAnalysisAuthority";
import type { PlacementFrameAnalysisAuthority } from "../../auto-placement/placementFrameAnalysisAuthority";

export default function FaceAnalysisPreviewLayer(props: {
  demand: boolean;
  mediaRevision?: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  analysisAuthority: PlacementFrameAnalysisAuthority;
  onResult(result: FaceAnalysisResult | null): void;
  onCapturedFrame?(frame: FaceAnalysisFrame): void;
}) {
  const capture = useMemo(() => new FaceAnalysisFrameCapture(), []);
  const inFlight = useRef(false);

  useEffect(() => {
    const video = props.videoRef.current;
    if (!props.demand || !video) return;
    let cancelled = false;
    let animationFrame = 0;
    let timer = 0;
    let generation = 0;
    let lastFrame = "";
    let lastShared = -Infinity;

    function schedule() {
      if (cancelled || !video || manipulatingVisual()) return;
      clearTimeout(timer);
      cancelAnimationFrame(animationFrame);
      // Yield between inferences. Paused video wakes only on a media event.
      timer = window.setTimeout(() => {
        animationFrame = requestAnimationFrame(tick);
      }, video.paused ? 250 : 160);
    }

    function invalidate() {
      generation++;
      lastFrame = "";
      props.onResult(null);
      schedule();
    }

    const tick = (nowMs: number) => {
      if (cancelled || manipulatingVisual() || video !== props.videoRef.current) return;
      if (!analysisFrameReady(video, video.currentTime)) {
        props.onResult({ kind: "unavailable", reason: "analysis_frame_unavailable" });
        return;
      }
      if (inFlight.current) return schedule();
      const key = JSON.stringify([video.currentSrc || video.src, video.currentTime, video.videoWidth, video.videoHeight]);
      if (key === lastFrame) {
        if (!video.paused) schedule();
        return;
      }
      const revision = generation;
      let frame: FaceAnalysisFrame;
      try {
        frame = capture.capture({
          source: video,
          sourceIdentity: video.currentSrc || video.src || "hammer-preview-video",
          sourcePresentationTimeSec: video.currentTime,
          width: video.videoWidth,
          height: video.videoHeight,
        });
      } catch {
        if (!video.paused) schedule();
        props.onResult({ kind: "unavailable", reason: "analysis_frame_unavailable" });
        return;
      }
      lastFrame = key;
      inFlight.current = true;
      try {
        if (props.onCapturedFrame && (video.paused || nowMs - lastShared >= 500)) {
          lastShared = nowMs;
          props.onCapturedFrame(cloneFaceAnalysisFrame(frame));
        }
      } catch {
        frame.release();
        inFlight.current = false;
        props.onResult({ kind: "unavailable", reason: "analysis_frame_unavailable" });
        if (!video.paused) schedule();
        return;
      }
      props.onResult(null);
      void props.analysisAuthority.analyzeFace(frame)
        .then((result) => {
          if (cancelled || generation !== revision || video.seeking
            || video.currentSrc !== frame.frameRef.sourceIdentity
            || Math.abs(video.currentTime - frame.frameRef.sourcePresentationTimeSec) > 0.75) return;
          const current = acceptFaceAnalysisForFrame(result, frame.frameRef);
          if (current) props.onResult(current);
        })
        .catch((error) => {
          if (!cancelled && generation === revision) props.onResult({ kind: "failed", frameRef: frame.frameRef, reason: "provider_inference_failed", warnings: [error instanceof Error ? error.message : String(error)] });
        })
        .finally(() => {
          frame.release();
          inFlight.current = false;
          if (!video.paused && generation === revision) schedule();
        });
    };
    window.addEventListener("hammer-gesture-ended", schedule);
    const events = ["loadeddata", "canplay", "seeked", "playing", "pause", "resize"];
    for (const event of events) video.addEventListener(event, schedule);
    video.addEventListener("seeking", invalidate);
    video.addEventListener("emptied", invalidate);
    schedule();
    return () => {
      window.removeEventListener("hammer-gesture-ended", schedule);
      cancelled = true;
      for (const event of events) video.removeEventListener(event, schedule);
      video.removeEventListener("seeking", invalidate);
      video.removeEventListener("emptied", invalidate);
      clearTimeout(timer);
      cancelAnimationFrame(animationFrame);
    };
  }, [capture, props.analysisAuthority, props.demand, props.onCapturedFrame, props.onResult, props.videoRef, props.mediaRevision]);

  return null;
}
