import {crossfadePlan,waveformCuts} from "./hammerWaveformCuts";
import { normalizeVisualTimelineForFingerprint } from "../lib/hammerVisualEditIdentity";
import { previewProgram, projectBackgroundTracks } from "./hammerBackgroundProjection";
import { compileHammerRenderPlan } from "../composition/hammerRenderPlanV1";
import { createHammerRenderJob } from "../composition/hammerRenderJobV1";
import { createHammerCompositionHistory } from "../composition/hammerCompositionV2";
import { buildHammerBaseMediaProjection } from "../composition/hammerBaseMediaComposition";
import { projectLegacyHammerCompositionV2 } from "../composition/hammerLegacyCompositionProjection";
import { prepareHammerCompositionTransactionV2, readAcknowledgedHammerCompositionV2 } from "../composition/hammerCompositionTransactionV2";
import { loadHammerRecordingRevisionArtifacts, readHammerRecordingRevision, saveHammerRecordingRevision } from "../persistence/hammerRecordingRevisionPersistence";
import { createWorkpieceJob, fetchWorkpieceJob } from "./hammerWorkpieceJobsApi";
import type { HammerFinalVideoMasterAuthority } from "../../../../packages/contracts/hammer/final-video-master.contract";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import type { HammerExportTimelineAssembly } from "./hammerRenderAssembly";

function stable(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (!value || typeof value !== "object") return JSON.stringify(value);
  const row = value as Record<string, unknown>;
  return "{" + Object.keys(row).sort().filter(k => row[k] !== undefined)
    .map(k => JSON.stringify(k) + ":" + stable(row[k])).join(",") + "}";
}

async function digest(value: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stable(value)));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}

export async function executeBackgroundVideo(args: {
  workspaceId: string; workpieceId: string; recordingRevisionId: string; audioMasterAssetId: string; audioHash: string;
  edit: import("../lib/hammerReleasePrepPackage").HammerReleasePrepPackage["edit_evidence"];
  requireCurrent: () => void;
  graph: HammerEditorialAuthorityGraph; timeline: HammerExportTimelineAssembly; sourceSha: string;
}): Promise<HammerFinalVideoMasterAuthority> {
  const { workspaceId, workpieceId, recordingRevisionId, audioMasterAssetId, graph, timeline } = args;
  const target = { workspaceId, workpieceId };
  const opened = await readHammerRecordingRevision(target, recordingRevisionId);
  if (!opened.ok) throw new Error(opened.error);
  const { revision, canonical_recording: recording } = opened.data;
  if (revision.status !== "active" || revision.id !== recordingRevisionId || revision.canonical_recording_id !== recording.id)
    throw new Error("Reopen the active recording revision before rendering.");
  const result = await loadHammerRecordingRevisionArtifacts(revision);
  if (!result.ok) throw new Error(result.error);
  const saved = result.data;
  if (!saved.editorial_authority || stable(saved.editorial_authority) !== stable(graph)) throw new Error("Save the accepted edit before rendering.");
  const current = saved.composition_transaction;
  if (!current && (revision.composition_v2_path || saved.history_v2 || revision.composition_revision != null))
    throw new Error("The committed composition could not be verified.");
  if (current) readAcknowledgedHammerCompositionV2({ transaction: current, recordingRevisionId,
    acknowledgedRevision: revision.composition_revision ?? null, acknowledgedFingerprint: revision.composition_fingerprint ?? null,
    acknowledgedHistoryHeadId: revision.composition_history_head_id ?? null });
  const duration = previewProgram((recording.media_duration_ms ?? 0)/1000,graph).length;
  const {valid,cuts} = crossfadePlan(graph,duration,waveformCuts(saved.audio_polish?.audio_edit,duration,graph));
  if (!valid || timeline.invalidCrossfade) throw Error("Review the crossfade source handles before rendering.");
  if (stable(cuts) !== stable(timeline.waveformCuts ?? [])) throw Error("Save the current waveform edits before rendering.");
  const projected = projectLegacyHammerCompositionV2(
    await projectBackgroundTracks(buildHammerBaseMediaProjection({ ...target, recordingRevisionId, canonicalRecordingId: recording.id,
      mediaId: recording.media_id ?? recording.id, mediaPath: recording.media_path, mediaSha256: args.sourceSha,
      mimeType: recording.media_content_type ?? null, durationMs: recording.media_duration_ms ?? 0,
      transcriptId: null, createdAt: recording.sealed_at ?? revision.updated_at }), graph, saved.visual_timeline,cuts));
  const history = current?.history ?? createHammerCompositionHistory(projected);
  const audio = { id: audioMasterAssetId, hash: args.audioHash, mix: "program" as const };
  const projection = { tracks: projected.tracks, source_media: projected.source_media,
    packaging: { ...current?.composition.packaging, intro_clip_id: projected.packaging.intro_clip_id,
      outro_clip_id: projected.packaging.outro_clip_id, thumbnail_asset_id: current?.composition.packaging.thumbnail_asset_id ?? null } };
  const tracksChanged = current && (stable(current.composition.tracks) !== stable(projected.tracks)
    || stable(current.composition.source_media) !== stable(projected.source_media));
  if (tracksChanged && (history.entries.slice(0, history.head_index + 1)
    .some(entry => !["set_editorial_authority", "bind_release_projection"].includes(entry.command.type))
    || current.composition.source_groups.length || current.composition.automated_placements.length))
    throw new Error("Review independent composition edits before refreshing the recording tracks.");
  const preview = saved.editor_session?.visual_preview;
  if (!args.edit?.deliveryHeight || preview?.delivery_height !== args.edit.deliveryHeight)
    throw Error("Save your delivery resolution before rendering.");
  const color = { whiteBalance: preview?.white_balance ?? 0, colorAmount: preview?.color_amount ?? 0 };
  if (!args.edit || stable(normalizeVisualTimelineForFingerprint(args.edit.timeline ?? null)) !== stable(normalizeVisualTimelineForFingerprint(saved.visual_timeline ?? null))
    || stable(args.edit.color) !== stable(color))
    throw new Error("Save the current visual positions and color adjustments before rendering.");
  args.requireCurrent();
  const changed = !current || stable(current.composition.color) !== stable(color) || tracksChanged || stable(current.composition.editorial_authority) !== stable(graph)
    || stable(current.composition.rendered_audio) !== stable(audio);
  if (changed && history.head_index !== history.entries.length - 1)
    throw new Error("Resolve pending composition redo before creating a video master.");
  const transaction = changed ? prepareHammerCompositionTransactionV2({ history,
    command: { type: "bind_release_projection", projection, audio, color, authority: { ...saved.editorial_authority } }, label: "Bind accepted video edit",
    expectedRevisionUpdatedAt: revision.updated_at }) : current;
  const composition = transaction.composition;
  const plan = compileHammerRenderPlan(composition);
  const effects = plan.operations.filter(o => o.kind === "background_effect");
  const effect = effects[0]?.payload ?? { effect_kind: "none" };
  const ordinary = effects.length === 0;
  const settings = effect.settings_v1 as { replacement_asset?: { canonical_asset_id?: string } } | undefined;
  const replacementId = effect.effect_kind === "replacement_image" ? settings?.replacement_asset?.canonical_asset_id : null;
  if (effect.effect_kind === "replacement_image" && !replacementId) throw Error("Verify the selected background image.");
  const visuals = saved.visual_timeline?.clips.filter(c => c.enabled) ?? [];
  if (effects.length > 1 || (ordinary ? plan.segmentation_authority !== null
      || timeline.visual_layers.some(layer => layer.kind === "background_effect")
      : !["blur","wash","replacement_solid","replacement_image"].includes(String(effect.effect_kind)) || !plan.segmentation_authority)
      || Math.abs(plan.duration_sec - timeline.final_duration_sec) > 1/30
      || timeline.visual_layers.some(l => !["background_effect", "primary_video", "broll", "dip_to_black", "look_treatment", "exposure_adjustment"].includes(l.kind))
      || timeline.transition_layers.some(l => !["hard_cut","crossfade","dip_to_black","fade_audio"].includes(l.kind) || l.posture !== "authoritative")
      || visuals.some(c => !plan.operations.some(o => o.operation_id === "clip:" + c.clip_id && stable(o.payload.saved_clip) === stable(c)))
      || plan.operations.some(o => o.payload.saved_clip && !visuals.some(c => o.operation_id === "clip:" + c.clip_id))
      || (!saved.visual_timeline && saved.visual_placements?.placements.length)
      || timeline.visual_layers.some(l => l.kind === "broll" && !plan.operations.some(o =>
        o.kind === "video" && Math.round(o.start_sec*1000) === Math.round(l.start_sec*1000) && Math.round(o.end_sec*1000) === Math.round(l.end_sec*1000) && o.payload.asset_ref === l.meta?.asset_ref)))
    throw new Error("The committed video composition does not cover the current timeline. No partial master was submitted.");
  const height = args.edit?.deliveryHeight;
  if (height !== 720 && height !== 1080) throw Error("Choose a video resolution.");
  const width = height === 720 ? 1280 : 1920;
  const rendererVersion = "hammer-kernel-v5", outputProfileId = "hammer-video-"+height+"p30-v1";
  const fingerprint = await digest({ ...target, recordingRevisionId, compositionRevision: composition.revision,
    compositionFingerprint: composition.fingerprint, renderPlanFingerprint: plan.fingerprint, audioMasterAssetId,
    plan: effect, rendererVersion, outputProfileId });
  const jobId = "hammer-video:" + fingerprint;
  let acknowledgedAt = revision.updated_at;
  const jobs = saved.render_jobs ?? [];
  if (!jobs.some(j => j.job_id === jobId)) {
    const job = createHammerRenderJob({ jobId, composition, plan, rendererVersion,
      outputProfile: { profile_id: outputProfileId, container: "mp4", video_codec: "h264", audio_codec: "aac",
        width, height, frame_rate: 30, loudness_lufs: null } });
    args.requireCurrent();
    const acknowledged = await saveHammerRecordingRevision(target, recordingRevisionId, {
      expected_revision_updated_at: revision.updated_at,
      ...(changed ? { composition_v2: { data: transaction } } : {}),
      render_jobs: { data: [...jobs, job] },
    });
    if (!acknowledged.ok) throw new Error(acknowledged.error);
    acknowledgedAt = acknowledged.data.revision.updated_at;
  }
  args.requireCurrent();
  const identity = { workspace_id: workspaceId, workpiece_id: workpieceId, recording_revision_id: recordingRevisionId,
    composition_revision: composition.revision, composition_fingerprint: composition.fingerprint, render_job_id: jobId,
    render_plan_fingerprint: plan.fingerprint, audio_master_asset_id: audioMasterAssetId,
    segmentation_authority: plan.segmentation_authority, replacement_asset_id: replacementId ?? null, background_effect_fingerprint: ordinary ? null : await digest(effect) };
  let status = await createWorkpieceJob({ ...target, jobType: "hammer_final_video_render", payloadJson: {
    ...identity, operation_id: jobId, operation_fingerprint: fingerprint, background_effect_plan: effect,
    renderer_version: rendererVersion, output_profile_id: outputProfileId,
  } });
  const until = Date.now() + 31 * 60_000;
  while (status.ok && ["queued", "running"].includes(status.data.job.status)) {
    if (Date.now() >= until) throw new Error("Video still pending. Retry release preparation to check the same job.");
    await new Promise(resolve => setTimeout(resolve, 4000));
    status = await fetchWorkpieceJob({ ...target, jobId: status.data.job.id });
  }
  if (!status.ok) throw new Error(status.error);
  const done = status.data.job;
  if (done.status !== "completed") throw new Error(done.error_message || "Video rendering did not complete.");
  const receipt = done.result_json?.receipt as Record<string, unknown> | undefined;
  const asset = receipt?.asset as Record<string, unknown> | undefined;
  const meta = asset?.metadata_json as Record<string, unknown> | undefined;
  if (receipt?.disposition !== "committed" || receipt.operation_id !== jobId || receipt.operation_fingerprint !== fingerprint
    || typeof receipt.acknowledged_result_fingerprint !== "string" || !receipt.acknowledged_result_fingerprint
    || !asset || asset.workspace_id !== workspaceId || asset.workpiece_id !== workpieceId || asset.status !== "ready"
    || asset.asset_kind !== "hammer_video_master" || typeof asset.id !== "string" || asset.mime_type !== "video/mp4"
    || typeof asset.content_hash !== "string" || !/^[a-f0-9]{64}$/.test(asset.content_hash)
    || meta?.recording_revision_id !== recordingRevisionId || meta.composition_fingerprint !== composition.fingerprint
    || meta.composition_revision !== composition.revision || meta.render_plan_fingerprint !== plan.fingerprint
    || (meta.replacement_asset_id ?? null) !== identity.replacement_asset_id || meta.background_effect_fingerprint !== identity.background_effect_fingerprint || meta.audio_master_asset_id !== audioMasterAssetId
    || meta.fps !== 30 || meta.width !== width || meta.height !== height || meta.output_profile_id !== outputProfileId
    || !(Math.abs(Number(meta.duration_ms) - timeline.final_duration_ms) < 35))
    throw new Error("The registered video receipt does not match the requested edit.");
  const latest = await readHammerRecordingRevision(target, recordingRevisionId);
  if (!latest.ok || latest.data.revision.updated_at !== acknowledgedAt || latest.data.revision.composition_fingerprint !== composition.fingerprint
      || latest.data.revision.editorial_authority_fingerprint !== revision.editorial_authority_fingerprint)
    throw new Error("The edit changed during rendering. Prepare the current revision again.");
  return { ...identity, output_profile_id: outputProfileId, canonical_asset_id: asset.id, canonical_content_hash: asset.content_hash,
    mime_type: asset.mime_type, duration_ms: Number(meta.duration_ms), width: Number(meta.width), height: Number(meta.height),
    fps: meta.fps, readiness: "ready", acknowledged_result_fingerprint: receipt.acknowledged_result_fingerprint };
}
