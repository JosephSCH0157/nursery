import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPORT_AUTHORITY, validateHammerEffectPlan, resolveHammerRenderPayload } from '../dist/server/hammer-render-authority.js';

const plan = () => ({effect_kind:'blur',settings_v1:{edge_feather_px:0,subject_expansion_px:0,temporal_smoothing:0,quality_mode:'medium',fallback_mode:'disable',blur_px:8},export_authority:structuredClone(EXPORT_AUTHORITY)});
test('native effect authority rejects filesystem overrides, alternate authority and resource amplification', () => {
  assert.deepEqual(validateHammerEffectPlan(plan()), plan());
  for (const mutate of [p=>p.export_authority.model_path='/dev/zero',p=>p.export_authority.model_sha256='a'.repeat(64),
    p=>p.export_authority.frame_policy.fps=10000,p=>p.export_authority.ffmpeg_version='6.1',p=>p.settings_v1.blur_px=1e9,p=>p.settings_v1.blur_px='8',
    p=>p.settings_v1.temporal_smoothing=NaN,p=>p.effect_kind='shell',p=>p.temporal_reset_frame_indices=[-1],p=>p.settings_v1.extra='unsafe']) {
    const p=plan();mutate(p);assert.throws(()=>validateHammerEffectPlan(p));
  }
});
function fixture() {
  const composition={rendered_audio:{id:'audio',hash:'a'.repeat(64),mix:'program'},workspace_id:'ws',workpiece_id:'ep',recording_revision_id:'rev',revision:1,fingerprint:'composition',editorial_authority:{operations:[{lifecycle:'active',instruction:{type:'apply_background_effect',...plan()}}]}};
  const job={job_id:'render',workspace_id:'ws',workpiece_id:'ep',recording_revision_id:'rev',composition_revision:1,composition_fingerprint:'composition',render_plan_fingerprint:'plan',renderer_version:'renderer',output_profile:{profile_id:'hammer-video-master-mp4-v1'},status:'queued',segmentation_authority:EXPORT_AUTHORITY};
  const rows={workspace_members:{role:'editor'},workspaces:{created_by:'owner'},recording_revisions:{status:'active',composition_v2_path:'composition.json',render_jobs_path:'jobs.json',composition_revision:1,composition_fingerprint:'composition'},assets:{content_hash:'a'.repeat(64),metadata_json:{recording_revision_id:'rev',composition_fingerprint:'audio-sha256'}}};
  let reads=0;
  const db={from(table){const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:rows[table],error:null})};return q}};
  const supabase={schema:()=>db,storage:{from:()=>({download:async path=>{reads++;return {data:new Blob([JSON.stringify(path.endsWith('composition.json')?{composition}:[job])]),error:null}}})}};
  const payload={operation_id:'attacker-id',operation_fingerprint:'untrusted',recording_revision_id:'rev',composition_revision:1,composition_fingerprint:'composition',render_job_id:'render',render_plan_fingerprint:'plan',renderer_version:'renderer',output_profile_id:'hammer-video-master-mp4-v1',background_effect_plan:plan(),segmentation_authority:EXPORT_AUTHORITY,audio_master_asset_id:'audio'};
  return {composition,job,rows,supabase,payload,reads:()=>reads};
}
test('plain video requires agreement of the committed graph, render job and request',async()=>{
  const f=fixture();
  f.composition.editorial_authority.operations=[];
  Object.assign(f.job,{segmentation_authority:null,background_effect_fingerprint:null});
  Object.assign(f.payload,{segmentation_authority:null,background_effect_fingerprint:null,background_effect_plan:{effect_kind:'none'}});
  const resolve=()=>resolveHammerRenderPayload(f.supabase,'forge-workpieces','ws','ep','editor',f.payload);
  assert.equal((await resolve()).background_effect_fingerprint,null);
  f.job.segmentation_authority=EXPORT_AUTHORITY;
  await assert.rejects(resolve());
  f.job.segmentation_authority=null;
  f.payload.background_effect_plan.extra=true;
  await assert.rejects(resolve());
});

test('canonical payload derives stable operation identity and preserves the separate audio identity', async () => {
  const f=fixture();const resolve=()=>resolveHammerRenderPayload(f.supabase,'forge-workpieces','ws','ep','editor',f.payload);
  const first=await resolve();f.payload.operation_id='another-attacker-id';f.payload.operation_fingerprint='another';
  assert.deepEqual(await resolve(),first);assert.match(first.operation_id,/^hammer-video:[0-9a-f]{64}$/);
});
test('delivery requires the saved 30 fps profile and operation identity changes with the choice', async () => {
  const f=fixture();
  const resolve=()=>resolveHammerRenderPayload(f.supabase,'forge-workpieces','ws','ep','editor',f.payload);
  const ids=new Set();
  for(const [width,height] of [[1280,720],[1920,1080]]) {
    f.payload.output_profile_id='hammer-video-'+height+'p30-v1';
    f.job.output_profile={profile_id:f.payload.output_profile_id,width,height,frame_rate:30,container:'mp4',audio_codec:'aac',video_codec:'h264'};
    ids.add((await resolve()).operation_id);
    for(const patch of [{width:3840},{height:2160},{frame_rate:60},{audio_codec:'mp3'},{video_codec:'vp9'}]){
      const saved=f.job.output_profile;
      f.job.output_profile={...saved,...patch};
      await assert.rejects(resolve(),/hammer_render_profile_mismatch/);
      f.job.output_profile=saved;
    }
  }
  assert.equal(ids.size,2);
});
test('stale/revoked/fabricated plan authority fails before native execution', async () => {
  for (const mutate of [f=>f.rows.workspace_members.role='viewer',f=>f.rows.recording_revisions.status='sealed',
    f=>f.rows.assets.content_hash='b'.repeat(64),f=>f.composition.rendered_audio.id='other',f=>f.payload.composition_revision=2,
    f=>f.job.render_plan_fingerprint='forged',f=>f.payload.background_effect_plan.settings_v1.blur_px=12,
    f=>f.rows.assets.metadata_json.recording_revision_id='foreign',f=>f.composition.editorial_authority.operations=[]]) {
    const f=fixture();mutate(f);
    await assert.rejects(resolveHammerRenderPayload(f.supabase,'forge-workpieces','ws','ep','editor',f.payload));
  }
  const f=fixture();let compiled=0;
  await assert.rejects(resolveHammerRenderPayload(f.supabase,'forge-workpieces','ws','ep','editor',f.payload,()=>{compiled++;throw Error('compiled plan mismatch')}),/compiled plan mismatch/);
  assert.equal(compiled,1);
});
