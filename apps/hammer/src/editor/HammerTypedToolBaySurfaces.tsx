import type { JSX } from "react";
import type {
  HammerExportToolBayContext,
  HammerPassCompletionToolBayContext,
  HammerReleaseReadinessToolBayContext,
  HammerUnsupportedToolBayContext,
  HammerAudioFinalizationToolBayContext,
  HammerAudioAdjustmentsToolBayContext,
  HammerCaptionsToolBayContext,
  HammerMetadataToolBayContext,
  HammerTranscriptCleanupToolBayContext,
  HammerRetakesToolBayContext,
  HammerGapPacingToolBayContext,
  HammerTranscriptPolishToolBayContext,
  HammerPackagingToolBayContext,
  HammerFinishingToolBayContext,
  HammerVisualPolishToolBayContext,
  HammerImagePlacementToolBayContext,
  HammerImageTimingToolBayContext,
  HammerImageTransformToolBayContext,
  HammerImageAnimationToolBayContext,
  HammerBrollToolBayContext,
  HammerReferenceClipToolBayContext,
} from "./hammerToolBayContext";
import { HammerTypedAudioCaptionMetadataSurface } from "./HammerTypedAudioCaptionMetadataSurface";
import { HammerTypedVisualSurface } from "./HammerTypedVisualSurface";
import { HammerTypedBrollReferenceSurface } from "./HammerTypedBrollReferenceSurface";

export type HammerMigratedToolBayBodyContext =
  | HammerUnsupportedToolBayContext
  | HammerReleaseReadinessToolBayContext
  | HammerExportToolBayContext
  | HammerAudioFinalizationToolBayContext
  | HammerAudioAdjustmentsToolBayContext
  | HammerCaptionsToolBayContext
  | HammerMetadataToolBayContext
  | HammerTranscriptCleanupToolBayContext
  | HammerRetakesToolBayContext
  | HammerGapPacingToolBayContext
  | HammerTranscriptPolishToolBayContext
  | HammerPackagingToolBayContext
  | HammerFinishingToolBayContext
  | HammerVisualPolishToolBayContext
  | HammerImagePlacementToolBayContext
  | HammerImageTimingToolBayContext
  | HammerImageTransformToolBayContext
  | HammerImageAnimationToolBayContext
  | HammerBrollToolBayContext
  | HammerReferenceClipToolBayContext;

export function HammerTypedPassCompletionHeader(props: { context: HammerPassCompletionToolBayContext }): JSX.Element {
  const { data, commands } = props.context;
  return (
    <header className="hammer-bay-head" data-hammer-tool-bay-surface="pass_completion">
      <strong>Tool Rack</strong>
      <div className="hammer-pass-head">
        <span>{data.passLabel}</span>
        <span className={`hammer-pass-badge hammer-pass-badge--${data.passStatus}`}>{data.passStatus}</span>
        <button type="button" onClick={commands.markPassComplete}>Mark Complete</button>
      </div>
    </header>
  );
}

function UnsupportedSurface(props: { context: HammerUnsupportedToolBayContext }): JSX.Element {
  const { data } = props.context;
  return (
    <section className="hammer-tool-card" data-hammer-tool-bay-surface="unsupported" data-hammer-tool-bay-route-reason={data.reason}>
      <header className="hammer-tool-card__head">Unsupported Tool Bay State</header>
      <div className="hammer-tool-hint">Route unavailable: {data.reason}</div>
    </section>
  );
}

function DeliveryResolution({ choice, disabled }: {
  choice: HammerReleaseReadinessToolBayContext["commands"]["delivery"];
  disabled: boolean;
}) {
  if (!choice) return null;
  return <label>Video resolution
    <select value={choice.height ?? ""} disabled={disabled} onChange={({target}) => {
      if (target.value === "720" || target.value === "1080") choice.select(target.value === "720" ? 720 : 1080);
    }}>
      <option value="" disabled>Choose resolution</option>
      <option value="720">720p · 30 fps</option>
      <option value="1080">1080p · 30 fps</option>
    </select>
  </label>;
}

function ReadinessSurface(props: { context: HammerReleaseReadinessToolBayContext }): JSX.Element {
  const { data, commands } = props.context;
  return (
    <section className="hammer-tool-card" data-hammer-tool-bay-surface="release_readiness">
      <header className="hammer-tool-card__head">Ready State</header>
      <div className="hammer-tool-hint">Hammer prepares and hands off. Quench publishes and distributes.</div>
      <div className="hammer-source-list">
        {data.summaryAreas.map((item) => (
          <article key={`ready-${item.id}`} className="hammer-source-card">
            <header className="hammer-source-card__head"><strong>{item.label}</strong><span>{item.status.replace("_", " ")}</span></header>
          </article>
        ))}
      </div>
      <div className="hammer-tool-hint">Readiness: {data.readinessLabel}{` · blockers ${data.blockerCount} · review ${data.reviewCount}`}</div>
      <div className="hammer-tool-hint">Export packet: {data.exportStatusLabel}</div>
      <DeliveryResolution choice={commands.delivery} disabled={data.loading || data.sending}/>
      <button type="button" onClick={commands.sendToQuench} disabled={data.sending || data.loading || data.blocked || Boolean(commands.delivery && !commands.delivery.height)}>
        {data.sending ? "Sending..." : data.sendLabel}
      </button>
      {data.handoffStatus ? <div className="hammer-tool-hint">Handoff status: {data.handoffStatus.status} · {data.handoffStatus.message}</div> : null}
    </section>
  );
}

function ExportSurface(props: { context: HammerExportToolBayContext }): JSX.Element {
  const { data, commands } = props.context;
  return (
    <section className="hammer-tool-card" data-hammer-tool-bay-surface="export">
      <header className="hammer-tool-card__head">Quench Handoff</header>
      {commands.downloadStandaloneAudio && <>
        <button type="button" disabled={data.sending || data.loading} onClick={commands.downloadStandaloneAudio}>Download standalone WAV</button>
        <p className="hammer-tool-hint">Includes the selected intro and outro soundtracks or their audio replacements.</p>
      </>}
      {commands.downloadProgramAudio && <>
        <button type="button" disabled={data.sending || data.loading} onClick={commands.downloadProgramAudio}>Download program WAV</button>
        <p className="hammer-tool-hint">Edited recording only. Excludes intro and outro. Your video handoff stays unchanged.</p>
      </>}
      <div className="hammer-tool-hint">{data.handoffAvailable ? "Handoff path available." : "Handoff path unavailable."}</div>
      <div className="hammer-tool-hint">Export status: {data.exportStatusLabel}</div>
      <div className="hammer-tool-hint">Readiness gate: {data.readinessLabel}{` · blockers ${data.blockerCount} · review ${data.reviewCount}`}</div>
      <div className="hammer-tool-hint">Output source: {data.outputSelectionSummary}</div>
      <div className="hammer-tool-hint">Preview truth: {data.previewTruthPosture}</div>
      <div className="hammer-tool-hint">Export truth: {data.exportTruthPosture}</div>
      <div className="hammer-tool-hint">Handoff truth: {data.handoffTruthPosture}</div>
      {data.previewTruthPosture !== "authoritative" ? <div className="hammer-tool-hint">Preview is {data.previewTruthPosture}; at least one active operation is not fully previewable in this runtime.</div> : null}
      {data.unresolvedBrollCount > 0 ? <div className="hammer-tool-hint">{data.unresolvedBrollCount} unresolved B-roll intent(s) need binding before authoritative visual handoff.</div> : null}
      {data.blockingReasons.length > 0 ? <div className="hammer-tool-hint">Blocking reasons: {data.blockingReasons.slice(0, 3).map((reason) => reason.label).join(" ")}</div> : null}
      {data.reviewReasons.length > 0 ? <div className="hammer-tool-hint">Review reasons: {data.reviewReasons.slice(0, 3).map((reason) => reason.label).join(" ")}</div> : null}
      {(data.blockingReasons.length > 0 || data.reviewReasons.length > 0) ? <button type="button" onClick={commands.focusIssue}>Review Next Issue</button> : null}
      <div className={`hammer-caption-release-summary hammer-caption-release-summary--${data.captionSafetyState}`}>
        <div className="hammer-caption-release-summary__head"><strong>Caption release truth</strong><span>{data.captionSafetyLabel}</span></div>
        <div className="hammer-caption-release-summary__meta">{data.captionSummaryLine}</div>
        <div className="hammer-caption-release-summary__basis">Basis: {data.captionSourceLabel}</div>
        <div className="hammer-caption-release-summary__detail">{data.captionSafetyDetail}</div>
      </div>
      {data.renderStatus ? <>
        <div className="hammer-tool-hint">Studio Rack render: {data.renderStatus.message}</div>
        <div className="hammer-tool-hint">Render receipt: requested lane {data.renderStatus.requestedBackend}, resolved lane {data.renderStatus.resolvedBackend}, status {data.renderStatus.status}</div>
        {data.renderStatus.outputWorkpiecePath ? <div className="hammer-tool-hint">Render artifact path: {data.renderStatus.outputWorkpiecePath}</div> : null}
        {data.renderStatus.appliedModules.length > 0 ? <div className="hammer-tool-hint">Render applied modules: {data.renderStatus.appliedModules.join(", ")}</div> : null}
        {data.renderStatus.deferredModules.length > 0 ? <div className="hammer-tool-hint">Requested but not yet rendered in v1: {data.renderStatus.deferredModules.join(", ")}</div> : null}
      </> : null}
      <div className="hammer-tool-hint">Layer selection lives in Source Desk → Advanced.</div>
      {data.loading ? <div className="hammer-tool-hint">Checking Quench packet state...</div> : null}
      {data.preparedPackage ? <>
        <div className="hammer-tool-hint">Last exported {new Date(data.preparedPackage.preparedAt).toLocaleString()}.</div>
        {data.preparedPackage.transcriptFingerprint ? <div className="hammer-tool-hint">Basis {data.preparedPackage.transcriptFingerprint.slice(0, 18)}...</div> : null}
      </> : null}
      {data.exportTruthState === "stale" && data.staleReasons.length > 0 ? <div className="hammer-tool-hint">Changes since last prepare: {data.staleReasons.join("; ")}.</div> : null}
      <DeliveryResolution choice={commands.delivery} disabled={data.loading || data.sending}/>
      <button type="button" onClick={commands.sendToQuench} disabled={data.sending || data.loading || data.readinessStatus === "blocked" || Boolean(commands.delivery && !commands.delivery.height)}>{data.sending ? "Sending..." : data.sendLabel}</button>
      {data.handoffStatus ? <div className="hammer-tool-hint">Handoff status: {data.handoffStatus.status} · {data.handoffStatus.message}</div> : null}
      {data.savedPackage ? <div className="hammer-tool-hint">
        {data.readinessStatus === "ready" ? "Ready for Quench." : data.readinessStatus === "blocked" ? "Prepared packet is blocked for handoff." : "Prepared packet needs review before handoff."}
        {" "}Exported {new Date(data.savedPackage.preparedAt).toLocaleString()}. Status {data.savedPackage.overallStatus}. Subtitle artifacts {data.savedPackage.subtitleArtifactCount}.
      </div> : null}
      {data.error ? <div className="hammer-tool-hint">{data.error}</div> : null}
      {data.openHref && data.exportTruthState !== "never_prepared" ? <a href={data.openHref}>{data.readinessStatus === "blocked" ? "Open in Quench (blocked)" : data.exportTruthState === "current" ? "Open in Quench" : "Open in Quench (stale)"}</a> : null}
    </section>
  );
}

export function HammerTypedToolBayBody(props: { context: HammerMigratedToolBayBodyContext }): JSX.Element {
  if (props.context.surface === "unsupported") return <UnsupportedSurface context={props.context} />;
  if (props.context.surface === "release_readiness") return <ReadinessSurface context={props.context} />;
  if (props.context.surface === "audio_finalization" || props.context.surface === "audio_adjustments" || props.context.surface === "captions" || props.context.surface === "metadata" || props.context.surface === "transcript_cleanup" || props.context.surface === "retakes" || props.context.surface === "gap_pacing" || props.context.surface === "transcript_polish" || props.context.surface === "packaging" || props.context.surface === "finishing") return <HammerTypedAudioCaptionMetadataSurface context={props.context} />;
  if (props.context.surface === "visual_polish" || props.context.surface === "image_placement" || props.context.surface === "image_timing" || props.context.surface === "image_transform" || props.context.surface === "image_animation") return <HammerTypedVisualSurface context={props.context} />;
  if (props.context.surface === "broll" || props.context.surface === "reference_clip") return <HammerTypedBrollReferenceSurface context={props.context} />;
  return <ExportSurface context={props.context} />;
}
