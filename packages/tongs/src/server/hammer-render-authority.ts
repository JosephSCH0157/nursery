import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../db.types.js';

// Matches the accepted Hammer export contract, independently enforced server-side.
export const EXPORT_AUTHORITY = {
  provider_id: 'mediapipe_tasks_image_segmenter', provider_version: '0.10.21',
  model_id: 'mediapipe_selfie_segmentation_landscape',
  model_sha256: '490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e', model_license: 'Apache-2.0',
  runtime_image: 'forge-ffmpeg:background-effects-v1', runtime_version: 'python-3.11.9',
  ffmpeg_version: '6.1.6', refinement_version: 'forge-matte-v1', confidence_threshold: 0.35,
  failure_policy: 'fail_closed', frame_policy: { fps: 30, timestamp_mode: 'monotonic_milliseconds',
    reset_on_cut: true, reset_on_source_change: true, reset_on_dimension_change: true },
};
const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('hammer_render_authority_invalid');
  return v as Record<string, unknown>;
};
const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable(object(v)[k])}`).join(',')}}` : JSON.stringify(v);
const hash = (v: unknown) => createHash('sha256').update(stable(v)).digest('hex');
const equal = (a: unknown, b: unknown) => stable(a) === stable(b);
export function validateHammerEffectPlan(value: unknown): Record<string, unknown> {
  const p = object(value), s = object(p.settings_v1);
  if (Object.keys(p).some(k => !['effect_kind','settings_v1','export_authority','temporal_reset_frame_indices'].includes(k))
    || !equal(p.export_authority, EXPORT_AUTHORITY)) throw new Error('hammer_render_export_authority_invalid');
  const specific: Record<string, string[]> = { blur: ['blur_px'], wash: ['dim_amount','desaturate_amount'],
    replacement_solid: ['replacement_color'], replacement_image: ['replacement_asset','fit'] };
  const extra = typeof p.effect_kind === 'string' ? specific[p.effect_kind] : undefined;
  if (!extra || Object.keys(s).some(k => !['edge_feather_px','subject_expansion_px','temporal_smoothing','quality_mode','fallback_mode',...extra].includes(k))) throw new Error('hammer_render_settings_invalid');
  for (const [key, max] of [['edge_feather_px',64],['subject_expansion_px',64],['temporal_smoothing',1],
    ...extra.filter(k => ['blur_px','dim_amount','desaturate_amount'].includes(k)).map(k => [k,k === 'blur_px' ? 64 : 1])] as [string,number][]) {
    if (typeof s[key] !== 'number' || !Number.isFinite(s[key]) || s[key] < 0 || s[key] > max) throw new Error('hammer_render_settings_invalid');
  }
  if (typeof s.quality_mode !== 'string' || !['low','medium','high'].includes(s.quality_mode) || typeof s.fallback_mode !== 'string' || !['disable','passthrough'].includes(s.fallback_mode)) throw new Error('hammer_render_settings_invalid');
  if (p.effect_kind === 'replacement_solid' && (typeof s.replacement_color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(s.replacement_color))) throw new Error('hammer_render_settings_invalid');
  if (p.effect_kind === 'replacement_image' && (typeof s.fit !== 'string' || !['cover','contain'].includes(s.fit) || object(s.replacement_asset).readiness !== 'ready')) throw new Error('hammer_render_settings_invalid');
  if (p.temporal_reset_frame_indices !== undefined && (!Array.isArray(p.temporal_reset_frame_indices)
    || p.temporal_reset_frame_indices.length > 108000 || p.temporal_reset_frame_indices.some((n: unknown) => !Number.isSafeInteger(n) || Number(n) < 0 || Number(n) > 108000))) throw new Error('hammer_render_settings_invalid');
  return JSON.parse(JSON.stringify(p));
}

// Both enqueue and execution re-read committed authority; queued client JSON is
// never sufficient authority to invoke the native renderer.
export async function resolveHammerRenderPayload(supabase: SupabaseClient<Database>, bucket: string,
  workspaceId: string, workpieceId: string, actorId: string, value: unknown,
  verifyCompiledPlan?: (composition: Record<string, unknown>, fingerprint: string) => void): Promise<Record<string, unknown>> {
  const p = object(value);
  if(typeof p.recording_revision_id !== 'string' || typeof p.audio_master_asset_id !== 'string')throw new Error('hammer_render_job_authority_mismatch');
  const db = supabase.schema('tongs');
  const membership = await db.from('workspace_members').select('role').eq('workspace_id',workspaceId).eq('user_id',actorId).maybeSingle();
  const workspace = await db.from('workspaces').select('created_by').eq('id',workspaceId).maybeSingle();
  if (membership.error || workspace.error || (workspace.data?.created_by !== actorId && (typeof membership.data?.role !== 'string' || !['owner','admin','editor'].includes(membership.data.role)))) throw new Error('hammer_render_actor_forbidden');
  const result = await db.from('recording_revisions').select('*').eq('id',p.recording_revision_id).eq('workspace_id',workspaceId).eq('workpiece_id',workpieceId).maybeSingle();
  const revision = result.data;
  if (result.error || !revision || revision.status !== "active" || !revision.composition_v2_path || !revision.render_jobs_path
    || revision.composition_revision !== p.composition_revision || revision.composition_fingerprint !== p.composition_fingerprint) throw new Error('hammer_render_composition_stale');
  const read = async (path: string): Promise<unknown> => {
    // Canonical revision paths are relative to the workpiece; never arbitrary buckets/URLs.
    if (path.startsWith('/') || path.includes('..') || path.includes(':')) throw new Error('hammer_render_path_invalid');
    const file = await supabase.storage.from(bucket).download(`workpieces/${workpieceId}/${path}`);
    if (file.error || !file.data || file.data.size > 8 * 1024 * 1024) throw new Error('hammer_render_artifact_unavailable');
    return JSON.parse(await file.data.text());
  };
  const [envelope, jobs] = await Promise.all([read(revision.composition_v2_path),read(revision.render_jobs_path)]);
  const c = object(object(envelope).composition);
  if(typeof p.render_plan_fingerprint !== 'string')throw new Error('hammer_render_job_authority_mismatch');
  verifyCompiledPlan?.(c, p.render_plan_fingerprint);
  const job = Array.isArray(jobs) ? jobs.map(object).find(j => j.job_id === p.render_job_id) : null;
  if (c.workspace_id !== workspaceId || c.workpiece_id !== workpieceId || c.recording_revision_id !== p.recording_revision_id
    || c.revision !== revision.composition_revision || c.fingerprint !== revision.composition_fingerprint
    || !job || job.workspace_id !== workspaceId || job.workpiece_id !== workpieceId || job.recording_revision_id !== p.recording_revision_id
    || job.composition_revision !== c.revision || job.composition_fingerprint !== c.fingerprint
    || job.render_plan_fingerprint !== p.render_plan_fingerprint || job.renderer_version !== p.renderer_version
    || object(job.output_profile).profile_id !== p.output_profile_id || typeof job.status !== 'string' || !['queued','running'].includes(job.status)) throw new Error('hammer_render_job_authority_mismatch');
  const profile = object(job.output_profile);
  if (profile.profile_id !== 'hammer-video-master-mp4-v1') {
    const height = profile.profile_id === 'hammer-video-720p30-v1' ? 720 : profile.profile_id === 'hammer-video-1080p30-v1' ? 1080 : null;
    if (!height || profile.height !== height || profile.width !== (height === 720 ? 1280 : 1920) ||
      profile.frame_rate !== 30 || profile.container !== 'mp4' || profile.audio_codec !== 'aac' || profile.video_codec !== 'h264')
      throw Error('hammer_render_profile_mismatch');
  }
  const operations = object(c.editorial_authority).operations;
  const effects = Array.isArray(operations) ? operations.map(object).filter(op => op.lifecycle === 'active' && op.instruction && typeof op.instruction === 'object' && !Array.isArray(op.instruction) && object(op.instruction).type === 'apply_background_effect') : [];
  if (!Array.isArray(operations) || effects.length > 1) throw new Error('hammer_render_effect_authority_missing');
  const ordinary = effects.length === 0;
  let plan: Record<string, unknown> = { effect_kind: "none" };
  let assetId: unknown = null;
  if (ordinary) {
    if (!equal(plan, p.background_effect_plan) || p.segmentation_authority !== null || job.segmentation_authority !== null
      || p.background_effect_fingerprint !== null || job.background_effect_fingerprint !== null)
      throw new Error('hammer_render_plan_mismatch');
  } else {
  const instruction = object(effects[0].instruction);
  if ((instruction.production_mode ?? 'production') !== 'production') throw new Error('hammer_render_effect_diagnostic');
  plan = validateHammerEffectPlan({ effect_kind: instruction.effect_kind, settings_v1: instruction.settings_v1, export_authority: instruction.export_authority });
  const supplied = validateHammerEffectPlan(p.background_effect_plan);
  if (!equal(plan, supplied) || !equal(p.segmentation_authority, EXPORT_AUTHORITY) || !equal(job.segmentation_authority, EXPORT_AUTHORITY)) throw new Error('hammer_render_plan_mismatch');
  assetId = instruction.effect_kind === 'replacement_image' ? object(object(instruction.settings_v1).replacement_asset).canonical_asset_id : null;
  }
  if ((p.replacement_asset_id ?? null) !== assetId) throw new Error('hammer_render_replacement_mismatch');
  const audio = await db.from('assets').select('*').eq('id',p.audio_master_asset_id).eq('workspace_id',workspaceId).eq('workpiece_id',workpieceId).eq('asset_kind','hammer_audio_master').eq('status','ready').maybeSingle();
  // Audio uses its own SHA-256 composition identity (not CompositionV2's FNV
  // fingerprint); bind through its canonical recording identity instead.
  if (audio.error || !audio.data || !audio.data.metadata_json || typeof audio.data.metadata_json !== 'object' || Array.isArray(audio.data.metadata_json) || audio.data.metadata_json.recording_revision_id !== p.recording_revision_id) throw new Error('hammer_render_audio_authority_mismatch');
  const mix = object(c.rendered_audio);
  if (mix.id !== p.audio_master_asset_id || mix.mix !== "program" || typeof mix.hash !== "string"
    || !/^[0-9a-f]{64}$/.test(mix.hash) || mix.hash !== audio.data.content_hash)
    throw new Error('hammer_render_audio_identity_mismatch');
  const identity = { workspaceId,workpieceId,recordingRevisionId:p.recording_revision_id,compositionRevision:c.revision,
    compositionFingerprint:c.fingerprint,renderPlanFingerprint:job.render_plan_fingerprint,audioMasterAssetId:p.audio_master_asset_id,
    plan,rendererVersion:job.renderer_version,outputProfileId:object(job.output_profile).profile_id };
  const fingerprint = hash(identity);
  return { ...p, audio_master_hash: mix.hash, operation_id: `hammer-video:${fingerprint}`, operation_fingerprint: fingerprint,
    background_effect_plan: plan, segmentation_authority: ordinary ? null : EXPORT_AUTHORITY, background_effect_fingerprint: ordinary ? null : hash(plan), replacement_asset_id: assetId };
}
