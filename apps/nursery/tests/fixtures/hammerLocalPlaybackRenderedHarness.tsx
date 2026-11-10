import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { useHammerLocalPlayback } from "../../../hammer/src/editor/useHammerLocalPlayback";
import { HammerLocalPlaybackControl } from "../../../hammer/src/editor/HammerLocalPlaybackControl";
import { HammerAudibleMedia } from "../../../hammer/src/editor/HammerAudibleMedia";
import { useHammerAudioFinishingPreviewEffects, useHammerAudioFinishingPreviewRefs } from "../../../hammer/src/editor/useHammerWorkspaceShellAudioFinishing";
import { createDefaultHammerStudioRackState } from "../../../hammer/src/editor/hammerStudioRack";
import { buildHammerMediaBackboneRuntimeSummary } from "../../../hammer/src/media/hammerMediaBackbone";
import type { HammerRawPlaybackSource } from "../../../hammer/src/editor/hammerCanonicalPlayback";
import type { HammerDialogueRenderExecutionResult } from "../../../hammer/src/editor/hammerAudioProcessingBackend";
import type { MediaRef } from "../../../../packages/contracts/hammer/media-resolver.contract";

const media: MediaRef = { media_id: "disposable", kind: "recording_video", source_hint: "cloud", local_relpath: "recordings/fixture.webm",
  byte_size: 12399, duration_ms: 2528, sha256: "b2ae8de86c34f29650d162c099a9cd6b3aacc63ea70cb21af05538387126726e" };
const runtime = buildHammerMediaBackboneRuntimeSummary();
const rack = createDefaultHammerStudioRackState();
const segments: never[] = [];
const preferred = { kind: "raw" };
const inferMime = () => "video/webm";
function Harness() {
  const [revision, setRevision] = useState("fixture-revision");
  const local = useHammerLocalPlayback({ workspaceId: "fixture-workspace", workpieceId: "fixture-workpiece", canonicalRecordingId: "fixture-recording", recordingRevisionId: revision, mediaRef: media });
  const [src, setSrc] = useState<string | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [raw, setRaw] = useState<HammerRawPlaybackSource | null>(null);
  const [processed, setProcessed] = useState<string | null>(null);
  const [, setRenderStatus] = useState<HammerDialogueRenderExecutionResult | null>(null);
  const refs = useHammerAudioFinishingPreviewRefs();
  useHammerAudioFinishingPreviewEffects({ localPlayback: local, activeTool: "transcript", currentPass: "edit", compareMode: "before",
    rack, transcriptSegments: segments, workspaceId: "fixture-workspace", workpieceId: "fixture-workpiece", canonicalRecordingId: "fixture-recording",
    recordingRevisionId: revision, historyHeadEntryId: null, runtime, mediaRef: media, localRootAbs: null, preferredPlayback: preferred,
    hasAudibleProcessing: false, ffmpegAvailable: false, playbackMediaSrc: src, previewVideoSrc: videoSrc,
    setPlaybackMediaSrc: setSrc, setPreviewVideoSrc: setVideoSrc, setRawPlaybackSource: setRaw, setRenderStatus, inferMime }, processed, setProcessed, refs);
  return <main><HammerLocalPlaybackControl playback={local} />
    <HammerAudibleMedia src={src ?? undefined} controls preload="auto" />
    <output data-testid="source-kind">{raw?.kind ?? "none"}</output>
    <button onClick={() => setRevision((value) => value === "fixture-revision" ? "other-revision" : "fixture-revision")}>Change revision</button>
  </main>;
}
function App() {
  const [open, setOpen] = useState(true);
  return open ? <><button onClick={() => setOpen(false)}>Close playback</button><Harness /></> : <p>Closed</p>;
}
createRoot(document.getElementById("root")!).render(<App />);
