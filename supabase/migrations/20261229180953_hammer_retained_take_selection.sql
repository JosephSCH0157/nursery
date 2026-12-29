begin;

-- Keep only the compatibility projection for the most recently parked revision.
-- Media, transcript artifacts and history remain at their revision-owned paths.
create table tongs.hammer_parked_revisions (
  recording_id uuid primary key references tongs.canonical_recordings(id) on delete cascade,
  revision_id uuid not null references tongs.recording_revisions(id) on delete cascade,
  projection jsonb
);
alter table tongs.hammer_parked_revisions owner to postgres;
alter table tongs.hammer_parked_revisions enable row level security;
revoke all on tongs.hammer_parked_revisions from public, anon, authenticated, service_role;

create function tongs.list_hammer_retained_takes(p_workspace_id uuid, p_workpiece_id uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
  select jsonb_build_object('current_id',e.canonical_recording_id,'takes',coalesce((
    select jsonb_agg(jsonb_build_object(
      'keep_id',r.keep_id,'captured_at',r.completed_at,
      'duration_ms',coalesce(v.duration_ms,c.media_duration_ms),
      'selected',coalesce(c.id=e.canonical_recording_id,false)
    ) order by r.completed_at,r.keep_id)
    from tongs.current_workpiece_recorded_takes r
    left join tongs.anvil_recording_completion_requests a on a.id=r.completion_id
    left join tongs.recording_media_verification_receipts v on v.id=a.media_verification_receipt_id
    left join lateral (
      select x.id,x.media_duration_ms,x.status from tongs.canonical_recordings x
      where x.workspace_id=e.workspace_id and x.workpiece_id=e.id
        and x.source_kind=r.source_kind and x.source_authority_id=r.source_authority_id
      order by (x.id=e.canonical_recording_id) desc,x.created_at desc,x.id desc limit 1
    ) c on true
    where r.workspace_id=e.workspace_id and r.workpiece_id=e.id and r.keep_id is not null
      and c.status is distinct from 'failed'
  ),'[]'::jsonb))
  from tongs.episodes e where e.id=p_workpiece_id and e.workspace_id=p_workspace_id
    and auth.uid() is not null and tongs.has_workspace_role(p_workspace_id,'editor')
$$;
alter function tongs.list_hammer_retained_takes(uuid,uuid) owner to postgres;
revoke all on function tongs.list_hammer_retained_takes(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.list_hammer_retained_takes(uuid,uuid) to authenticated;

create function tongs.select_hammer_retained_take(
  p_workspace_id uuid,p_workpiece_id uuid,p_keep_id uuid,p_expected_current_id uuid,p_operation_key text
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  actor uuid := auth.uid();
  ep tongs.episodes%rowtype;
  chosen record;
  target tongs.canonical_recordings%rowtype;
  rev tongs.recording_revisions%rowtype;
  parked tongs.hammer_parked_revisions%rowtype;
  state tongs.hammer_workpiece_state%rowtype;
  receipt tongs.hammer_take_adoption_receipts%rowtype;
  key_text text := btrim(coalesce(p_operation_key,''));
  fingerprint text := md5(jsonb_build_array(p_workspace_id,p_workpiece_id,p_keep_id,p_expected_current_id,actor)::text);
  outcome text := 'adopted';
begin
  if actor is null or not coalesce(tongs.has_workspace_role(p_workspace_id,'editor'),false) then
    return jsonb_build_object('outcome','denied','reason','editor_required');
  end if;
  if length(key_text) not between 8 and 200 or p_keep_id is null then
    return jsonb_build_object('outcome','conflict','reason','invalid_selection');
  end if;
  select * into ep from tongs.episodes where workspace_id=p_workspace_id and id=p_workpiece_id for update;
  if not found then return jsonb_build_object('outcome','not_found'); end if;
  select * into receipt from tongs.hammer_take_adoption_receipts
    where workspace_id=p_workspace_id and operation_key=key_text;
  if found then
    if receipt.request_fingerprint<>fingerprint or receipt.adopted_canonical_recording_id is distinct from ep.canonical_recording_id then
      return jsonb_build_object('outcome','conflict','reason','selection_changed');
    end if;
    outcome:='duplicate';
  elsif ep.canonical_recording_id is distinct from p_expected_current_id then
    return jsonb_build_object('outcome','conflict','reason','selection_changed');
  end if;

  select r.*,a.capture_authority_id,v.duration_ms into chosen
  from tongs.current_workpiece_recorded_takes r
  left join tongs.anvil_recording_completion_requests a on a.id=r.completion_id
  left join tongs.recording_media_verification_receipts v on v.id=a.media_verification_receipt_id
  where r.workspace_id=p_workspace_id and r.workpiece_id=p_workpiece_id and r.keep_id=p_keep_id;
  if not found then return jsonb_build_object('outcome','blocked','reason','canonical_recording_missing_take'); end if;
  select * into target from tongs.canonical_recordings
    where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id
      and source_kind=chosen.source_kind and source_authority_id=chosen.source_authority_id
    order by (id=ep.canonical_recording_id) desc,created_at desc,id desc limit 1 for update;
  -- Older sealed imports predate canonical signatures. Match Tongs' original
  -- registration and committed receipt on every selection. Never backfill.
  if found and (target.status='failed' or target.media_path is distinct from chosen.media_path
    or chosen.media_hash is null or lower(chosen.media_hash) !~ '^[0-9a-f]{64}$'
    or (lower(target.media_signature) is distinct from lower(chosen.media_hash)
      and not exists (
        select 1 from tongs.workpiece_files f
        join tongs.hammer_recording_import_requests h
          on h.workpiece_id=f.workpiece_id and h.media_path=f.path
        where target.media_signature is null and target.status='sealed' and target.sealed_at is not null
          and target.source_kind='hammer_import' and h.id=target.source_authority_id
          and h.workspace_id=p_workspace_id and h.workpiece_id=p_workpiece_id and h.state='committed'
          and f.path=target.media_path and f.storage_bucket='forge-workpieces'
          and f.storage_key='workpieces/'||p_workpiece_id::text||'/'||f.path
          and h.storage_bucket=f.storage_bucket and h.storage_key=f.storage_key
          and f.hash_algo='sha256' and lower(f.hash_value)=lower(chosen.media_hash)
          and h.verified_media_hash=lower(f.hash_value) and f.bytes between 1 and 9007199254740991
          and f.bytes=target.media_bytes and f.bytes=h.verified_media_bytes and f.bytes=chosen.media_bytes
      ))) then
    return jsonb_build_object('outcome','blocked','reason','recording_identity_mismatch');
  end if;
  if outcome='duplicate' then
    if target.id is distinct from ep.canonical_recording_id then return jsonb_build_object('outcome','conflict'); end if;
    return jsonb_build_object('outcome',outcome,'canonical_recording',to_jsonb(target),'receipt',to_jsonb(receipt));
  end if;
  if target.id=ep.canonical_recording_id then
    outcome:='already_current';
  else
    select * into state from tongs.hammer_workpiece_state
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id for update;
    if ep.active_revision_id is not null then
      update tongs.recording_revisions set status='superseded',updated_by=actor
        where id=ep.active_revision_id and workspace_id=p_workspace_id and workpiece_id=p_workpiece_id
          and canonical_recording_id=ep.canonical_recording_id and status='active';
      if not found then raise exception 'stale active recording revision'; end if;
      insert into tongs.hammer_parked_revisions values(ep.canonical_recording_id,ep.active_revision_id,to_jsonb(state))
        on conflict(recording_id) do update set revision_id=excluded.revision_id,projection=excluded.projection;
    end if;
    update tongs.hammer_preparation_attempts as prep set state='superseded'
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id and prep.state not in ('ready','blocked','superseded');
    if target.id is null then
      insert into tongs.canonical_recordings(workspace_id,workpiece_id,status,media_path,media_content_type,
        media_bytes,media_duration_ms,recording_session_id,anvil_capture_session_id,media_id,media_signature,
        source_kind,source_authority_id,source_capture_authority_id,created_by,updated_by)
      values(p_workspace_id,p_workpiece_id,'draft',chosen.media_path,chosen.media_content_type,chosen.media_bytes,
        chosen.duration_ms,chosen.recording_session_id,chosen.capture_session_id::text,
        (case when chosen.source_kind='anvil_capture' then 'anvil-completion:' else 'hammer-import:' end)||chosen.source_authority_id,
        lower(chosen.media_hash),chosen.source_kind,chosen.source_authority_id,chosen.capture_authority_id,actor,actor)
      returning * into target;
    end if;
    select * into parked from tongs.hammer_parked_revisions where recording_id=target.id;
    select * into rev from tongs.recording_revisions
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id and canonical_recording_id=target.id
        and status in ('active','superseded') and (parked.revision_id is null or id=parked.revision_id)
      order by updated_at desc,created_at desc,id desc limit 1 for update;
    if found then
      update tongs.recording_revisions set status='active',updated_by=actor where id=rev.id;
    elsif parked.revision_id is not null then
      raise exception 'parked recording revision unavailable';
    else
      insert into tongs.recording_revisions(workspace_id,workpiece_id,canonical_recording_id,status,label,created_by,updated_by)
        values(p_workspace_id,p_workpiece_id,target.id,'active','Fresh lineage for selected take',actor,actor) returning * into rev;
    end if;
    update tongs.episodes set canonical_recording_id=target.id,active_revision_id=rev.id,updated_at=now()
      where workspace_id=p_workspace_id and id=p_workpiece_id;
    state:=jsonb_populate_record(null::tongs.hammer_workpiece_state,coalesce(parked.projection,'{}'));
    update tongs.hammer_workpiece_state set
      active_session_id=null,prep_status=coalesce(state.prep_status,'idle'),
      alignment_status=coalesce(state.alignment_status,'not_started'),
      current_pass=coalesce(state.current_pass,'transcript_cleanup'),pass_status=coalesce(state.pass_status,'{}'),
      editor_session_path=state.editor_session_path,transcript_artifact_path=state.transcript_artifact_path,
      speaker_map_artifact_path=state.speaker_map_artifact_path,visual_placement_artifact_path=state.visual_placement_artifact_path,
      audio_polish_artifact_path=state.audio_polish_artifact_path,edit_plan_artifact_path=state.edit_plan_artifact_path,
      transcript_versions_artifact_path=state.transcript_versions_artifact_path,edit_plan_signature=state.edit_plan_signature,
      macro_recipe_ref=state.macro_recipe_ref,last_macro_run_ref=state.last_macro_run_ref,updated_at=now(),updated_by=actor
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id;
  end if;
  insert into tongs.hammer_take_adoption_receipts(workspace_id,workpiece_id,operation_key,request_fingerprint,
    prior_canonical_recording_id,adopted_canonical_recording_id,source_kind,source_authority_id,adopted_by)
  values(p_workspace_id,p_workpiece_id,key_text,fingerprint,ep.canonical_recording_id,target.id,
    chosen.source_kind,chosen.source_authority_id,actor) returning * into receipt;
  return jsonb_build_object('outcome',outcome,'canonical_recording',to_jsonb(target),'receipt',to_jsonb(receipt));
end $$;
alter function tongs.select_hammer_retained_take(uuid,uuid,uuid,uuid,text) owner to postgres;
revoke all on function tongs.select_hammer_retained_take(uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function tongs.select_hammer_retained_take(uuid,uuid,uuid,uuid,text) to authenticated;
-- The existing "Use New Take" command must also reuse a retained identity.
create or replace function tongs.adopt_latest_kept_take_for_hammer(
  p_workspace_id uuid,p_workpiece_id uuid,p_operation_key text
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  active_id uuid;
  latest_id uuid;
  previous tongs.hammer_take_adoption_receipts%rowtype;
  result jsonb;
  original_fingerprint text := md5(concat_ws('|',p_workspace_id,p_workpiece_id,'latest_kept_take'));
begin
  if auth.uid() is null or not coalesce(tongs.has_workspace_role(p_workspace_id,'editor'),false) then
    return jsonb_build_object('outcome','denied','reason','editor_required');
  end if;
  select canonical_recording_id into active_id from tongs.episodes
    where workspace_id=p_workspace_id and id=p_workpiece_id for update;
  if not found then return jsonb_build_object('outcome','not_found'); end if;
  select * into previous from tongs.hammer_take_adoption_receipts
    where workspace_id=p_workspace_id and operation_key=btrim(p_operation_key);
  if found then
    if previous.request_fingerprint<>original_fingerprint or previous.adopted_by<>auth.uid()
       or previous.adopted_canonical_recording_id is distinct from active_id then
      return jsonb_build_object('outcome','conflict','reason','hammer_take_adoption_idempotency_conflict');
    end if;
    return jsonb_build_object('outcome','duplicate','receipt',to_jsonb(previous),
      'canonical_recording',(select to_jsonb(c) from tongs.canonical_recordings c where c.id=active_id));
  end if;
  select keep_id into latest_id from tongs.current_workpiece_recorded_takes
    where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id and keep_id is not null
    order by kept_at desc nulls last,completed_at desc,source_authority_id desc limit 1;
  if not found then return jsonb_build_object('outcome','blocked','reason','canonical_recording_missing_take'); end if;
  result:=tongs.select_hammer_retained_take(p_workspace_id,p_workpiece_id,latest_id,active_id,p_operation_key);
  if result->>'outcome' in ('adopted','already_current') then
    update tongs.hammer_take_adoption_receipts set request_fingerprint=original_fingerprint
      where id=(result->'receipt'->>'id')::uuid returning * into previous;
    result:=jsonb_set(result,'{receipt}',to_jsonb(previous));
    result:=result||jsonb_build_object('recording_revision',(select to_jsonb(r) from tongs.recording_revisions r
      join tongs.episodes e on e.active_revision_id=r.id where e.id=p_workpiece_id and e.workspace_id=p_workspace_id));
  end if;
  return result;
end $$;
alter function tongs.adopt_latest_kept_take_for_hammer(uuid,uuid,text) owner to postgres;
revoke all on function tongs.adopt_latest_kept_take_for_hammer(uuid,uuid,text) from public,anon;
grant execute on function tongs.adopt_latest_kept_take_for_hammer(uuid,uuid,text) to authenticated,service_role;
commit;
