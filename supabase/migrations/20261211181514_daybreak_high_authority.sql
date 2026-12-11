-- Targeted December 11 high findings. No pricing activation or historical edits.
begin;

create function tongs.bellows_actor_is_host(p_session_id text) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from tongs.bellows_sessions s where s.id=p_session_id
  and tongs.has_workspace_role(s.workspace_id,'editor') and auth.uid() is not null
  and (s.host_user_id=auth.uid()::text or exists(
   select 1 from tongs.bellows_session_participants p where p.session_id=s.id
    and p.workspace_id=s.workspace_id and p.id=s.acting_host_participant_id
    and p.id=any(s.co_host_participant_ids) and p.role_code='S2' and p.user_id=auth.uid())));
$$;
alter function tongs.bellows_actor_is_host(text) owner to postgres;
revoke all on function tongs.bellows_actor_is_host(text) from public,anon,authenticated,service_role;
grant execute on function tongs.bellows_actor_is_host(text) to authenticated,service_role;

create function tongs.guard_bellows_authority() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare s tongs.bellows_sessions; participant text; sid text;
begin
 if tg_table_name='bellows_sessions' then
  if tg_op='INSERT' then
   if auth.uid() is null or new.host_user_id<>auth.uid()::text
     or not tongs.has_workspace_role(new.workspace_id,'editor')
     or (new.acting_host_participant_id is not null and new.acting_host_participant_id is distinct from new.host_participant_id) then
    raise exception 'bellows_host_identity_required' using errcode='42501';
   end if;
   new.acting_host_participant_id:=coalesce(new.acting_host_participant_id,new.host_participant_id);
  else
   if new.id<>old.id or new.workspace_id<>old.workspace_id or new.host_user_id<>old.host_user_id
    or (old.host_participant_id is not null and new.host_participant_id is distinct from old.host_participant_id)
    or not tongs.bellows_actor_is_host(old.id) then
    -- A designated, immutable S2 claim may promote itself through the existing
    -- generation-checked RPC. Generic editor membership never grants authority.
    if not (new.id=old.id and new.workspace_id=old.workspace_id and new.host_user_id=old.host_user_id
     and new.host_participant_id is not distinct from old.host_participant_id
     and new.authority_generation=old.authority_generation+1 and new.acting_authority_state='co_host_promoted'
     and new.co_host_participant_ids=old.co_host_participant_ids
     and tongs.has_workspace_role(old.workspace_id,'editor') and exists(
      select 1 from tongs.bellows_session_participants p where p.session_id=old.id
       and p.workspace_id=old.workspace_id and p.id=new.acting_host_participant_id
       and p.id=any(old.co_host_participant_ids) and p.role_code='S2' and p.user_id=auth.uid())) then
      raise exception 'bellows_host_authority_required' using errcode='42501';
    end if;
   end if;
  end if;
  if new.acting_host_participant_id is distinct from new.host_participant_id and not exists(
   select 1 from tongs.bellows_session_participants p where p.session_id=new.id and p.workspace_id=new.workspace_id
    and p.id=new.acting_host_participant_id and p.id=any(new.co_host_participant_ids) and p.role_code='S2' and p.user_id is not null) then
   raise exception 'bellows_acting_host_unbound' using errcode='42501';
  end if;
  return new;
 end if;
 sid:=new.session_id;
 select * into s from tongs.bellows_sessions where id=sid for update;
 if not found then raise exception 'bellows_session_relationship_invalid' using errcode='42501';end if;
 if tg_table_name<>'bellows_session_checkpoints' then
  if new.workspace_id<>s.workspace_id then raise exception 'bellows_session_relationship_invalid' using errcode='42501';end if;
 end if;
 if tg_table_name='bellows_session_participants' then
  if tg_op<>'INSERT' or auth.uid() is null or not tongs.has_workspace_role(s.workspace_id,'editor')
   or s.host_user_id<>auth.uid()::text
   or (new.role_code='S1' and (new.id is distinct from s.host_participant_id or new.user_id::text is distinct from s.host_user_id))
   or (new.role_code='S2' and (not new.id=any(s.co_host_participant_ids) or new.user_id is null)) then
   raise exception 'bellows_participant_claim_forbidden' using errcode='42501';end if;
 elsif tg_table_name='bellows_session_checkpoints' then
  if not tongs.bellows_actor_is_host(s.id) or new.host_participant_id is distinct from s.host_participant_id
    or new.acting_host_participant_id is distinct from s.acting_host_participant_id
    or (new.co_host_participant_ids is distinct from s.co_host_participant_ids and s.host_user_id<>auth.uid()::text)
    or new.acting_authority_state is distinct from s.acting_authority_state then
   raise exception 'bellows_checkpoint_authority_forbidden' using errcode='42501';end if;
 elsif tg_table_name in ('bellows_capture_packages','bellows_incomplete_acceptances') then
  if not tongs.bellows_actor_is_host(s.id) then raise exception 'bellows_seal_forbidden' using errcode='42501';end if;
  if tg_table_name='bellows_capture_packages' then
   if not exists(select 1 from tongs.episodes e where e.id=new.workpiece_id and e.workspace_id=s.workspace_id) then
    raise exception 'bellows_workpiece_relationship_invalid' using errcode='42501';end if;
  end if;
 else
  participant:=new.participant_id;
  if not tongs.has_workspace_role(s.workspace_id,'editor') or not exists(
    select 1 from tongs.bellows_session_participants p where p.session_id=s.id and p.workspace_id=s.workspace_id
     and p.id=participant and (p.user_id=auth.uid() or tongs.bellows_actor_is_host(s.id))
     and (p.role_code<>'S1' or (p.id=s.host_participant_id and p.user_id::text=s.host_user_id))) then
   raise exception 'bellows_capture_claim_required' using errcode='42501';end if;
  if tg_table_name in ('bellows_segments','bellows_upload_parts') and tg_op='UPDATE'
   and (new.session_id<>old.session_id or new.participant_id<>old.participant_id or new.workspace_id<>old.workspace_id) then
   raise exception 'bellows_capture_identity_immutable' using errcode='42501';end if;
  if tg_table_name='bellows_upload_parts' then
   if not exists(select 1 from tongs.bellows_segments g where g.id=new.segment_id and g.session_id=s.id and g.participant_id=participant) then
    raise exception 'bellows_segment_relationship_invalid' using errcode='42501';end if;
  end if;
 end if;
 return new;
end$$;
alter function tongs.guard_bellows_authority() owner to postgres;
revoke all on function tongs.guard_bellows_authority() from public,anon,authenticated,service_role;
do $$declare t text;begin
 foreach t in array array['bellows_sessions','bellows_session_checkpoints','bellows_session_participants','bellows_tracks','bellows_segments','bellows_upload_parts','bellows_incomplete_acceptances','bellows_capture_packages'] loop
  execute format('create trigger guard_bellows_authority before insert or update on tongs.%I for each row execute function tongs.guard_bellows_authority()',t);
 end loop;
end$$;
-- Existing RPCs remain available; the guard covers invoker, definer and direct
-- table paths alike. Participant claims cannot be rewritten by clients.
create or replace function tongs.register_bellows_capture_segment(
 p_session_id text,p_participant_id text,p_track_id text,p_segment_id text,
 p_recorder_generation integer,p_boundary_reason text,p_mime_type text,
 p_capture_profile jsonb,p_started_at timestamptz,p_start_offset_ms bigint
) returns tongs.bellows_segments language plpgsql security definer set search_path=pg_catalog as $$
declare s tongs.bellows_sessions; g tongs.bellows_segments;
begin
 select * into s from tongs.bellows_sessions where id=p_session_id for update;
 if not found or not tongs.has_workspace_role(s.workspace_id,'editor') then raise exception 'bellows_capture_forbidden' using errcode='42501';end if;
 if not exists(select 1 from tongs.bellows_session_participants where id=p_participant_id and session_id=s.id) then
  -- Only the authenticated original host can bootstrap the existing S1 claim.
  insert into tongs.bellows_session_participants(id,session_id,workspace_id,user_id,role_code)
   values(p_participant_id,s.id,s.workspace_id,auth.uid(),'S1');
 end if;
 if not exists(select 1 from tongs.bellows_session_participants p where p.id=p_participant_id and p.session_id=s.id
  and p.workspace_id=s.workspace_id and (p.user_id=auth.uid() or tongs.bellows_actor_is_host(s.id))
  and (p.role_code<>'S1' or (p.id=s.host_participant_id and p.user_id::text=s.host_user_id))) then
  raise exception 'bellows_capture_claim_required' using errcode='42501';end if;
 insert into tongs.bellows_tracks(id,session_id,participant_id,workspace_id,kind)
  values(p_track_id,s.id,p_participant_id,s.workspace_id,'audio_video') on conflict(id) do nothing;
 if not exists(select 1 from tongs.bellows_tracks where id=p_track_id and session_id=s.id and participant_id=p_participant_id and workspace_id=s.workspace_id) then
  raise exception 'bellows_track_identity_conflict' using errcode='22023';end if;
 select * into g from tongs.bellows_segments where id=p_segment_id;
 if found then
  if g.session_id<>s.id or g.participant_id<>p_participant_id or g.track_id<>p_track_id
   or g.recorder_generation<>p_recorder_generation or g.mime_type<>p_mime_type then
   raise exception 'bellows_segment_identity_conflict' using errcode='22023';end if;
  return g;
 end if;
 insert into tongs.bellows_segments(id,session_id,track_id,participant_id,workspace_id,recorder_generation,boundary_reason,mime_type,capture_profile,started_at,start_offset_ms)
  values(p_segment_id,s.id,p_track_id,p_participant_id,s.workspace_id,p_recorder_generation,p_boundary_reason,p_mime_type,coalesce(p_capture_profile,'{}'),p_started_at,p_start_offset_ms) returning * into g;
 return g;
end$$;
alter function tongs.register_bellows_capture_segment(text,text,text,text,integer,text,text,jsonb,timestamptz,bigint) owner to postgres;
revoke all on function tongs.register_bellows_capture_segment(text,text,text,text,integer,text,text,jsonb,timestamptz,bigint) from public,anon,authenticated,service_role;
grant execute on function tongs.register_bellows_capture_segment(text,text,text,text,integer,text,text,jsonb,timestamptz,bigint) to authenticated,service_role;
revoke insert,update,delete on tongs.bellows_session_participants from public,anon,authenticated;
drop policy bellows_sessions_insert_if_workspace_editor on tongs.bellows_sessions;
create policy bellows_sessions_insert_if_workspace_editor on tongs.bellows_sessions for insert to authenticated
 with check(host_user_id=auth.uid()::text and tongs.has_workspace_role(workspace_id,'editor'));
drop policy bellows_sessions_update_if_workspace_editor on tongs.bellows_sessions;
create policy bellows_sessions_update_if_workspace_editor on tongs.bellows_sessions for update to authenticated
 using(tongs.bellows_actor_is_host(id)) with check(tongs.bellows_actor_is_host(id));
drop policy bellows_session_checkpoints_insert_if_workspace_editor on tongs.bellows_session_checkpoints;
create policy bellows_session_checkpoints_insert_if_workspace_editor on tongs.bellows_session_checkpoints for insert to authenticated
 with check(tongs.bellows_actor_is_host(session_id));
drop policy bellows_capture_operator_insert on storage.objects;
create policy bellows_capture_operator_insert on storage.objects for insert to authenticated with check(
 bucket_id='bellows-capture' and exists(select 1 from tongs.bellows_sessions s
  join tongs.bellows_session_participants p on p.session_id=s.id and p.workspace_id=s.workspace_id
  where s.workspace_id::text=(storage.foldername(name))[1] and s.id=(storage.foldername(name))[2]
   and p.id=(storage.foldername(name))[3] and tongs.has_workspace_role(s.workspace_id,'editor')
   and p.user_id=auth.uid()
   and (p.role_code<>'S1' or (p.id=s.host_participant_id and p.user_id::text=s.host_user_id))));

-- Durable, deployment-wide queue admission; neither new UUIDs nor another
-- workspace in the same organization bypasses limits.
create function tongs.guard_hammer_final_render_queue() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare tenant uuid;
begin
 if new.job_type<>'hammer_final_video_render' and (tg_op='INSERT' or old.job_type<>'hammer_final_video_render') then return new;end if;
 perform tongs._require_pricing_service_role();
 if tg_op='UPDATE' then
  if new.job_type<>old.job_type or new.workspace_id<>old.workspace_id or new.workpiece_id<>old.workpiece_id
   or new.requested_by<>old.requested_by or new.payload_json<>old.payload_json or new.created_at<>old.created_at
   or (old.status in ('completed','failed','canceled') and new.status in ('queued','running')) then
   raise exception 'hammer_render_job_immutable' using errcode='42501';end if;
  return new;
 end if;
 select org_id into tenant from tongs.workspaces where id=new.workspace_id for share;
 if tenant is null or new.requested_by is null or not exists(select 1 from tongs.workspaces w where w.id=new.workspace_id
  and (w.created_by=new.requested_by or exists(select 1 from tongs.workspace_members m where m.workspace_id=w.id and m.user_id=new.requested_by and m.role in('owner','admin','editor')))) then
  raise exception 'hammer_render_actor_forbidden' using errcode='42501';end if;
 if not exists(select 1 from tongs.recording_revisions r where r.id=(new.payload_json->>'recording_revision_id')::uuid
  and r.workspace_id=new.workspace_id and r.workpiece_id=new.workpiece_id and r.composition_revision=(new.payload_json->>'composition_revision')::bigint
  and r.composition_fingerprint=new.payload_json->>'composition_fingerprint') then
  raise exception 'hammer_render_revision_mismatch' using errcode='42501';end if;
 perform pg_advisory_xact_lock(738196240115::bigint);
 if new.status<>'queued' or exists(select 1 from tongs.workpiece_jobs j where j.job_type='hammer_final_video_render'
  and j.status in('queued','running','completed') and j.payload_json->>'operation_id'=new.payload_json->>'operation_id') then
  raise exception 'hammer_render_already_queued' using errcode='23505';end if;
 if (select count(*) from tongs.workpiece_jobs where job_type='hammer_final_video_render' and status in('queued','running'))>=4
  or exists(select 1 from tongs.workpiece_jobs j join tongs.workspaces w on w.id=j.workspace_id
   where j.job_type='hammer_final_video_render' and j.status in('queued','running') and w.org_id=tenant)
  or (select count(*) from tongs.workpiece_jobs j join tongs.workspaces w on w.id=j.workspace_id
   where j.job_type='hammer_final_video_render' and w.org_id=tenant and j.created_at>clock_timestamp()-interval '1 hour')>=4 then
  raise exception 'hammer_render_capacity_exceeded' using errcode='53300';end if;
 new.created_at:=clock_timestamp();
 return new;
end$$;
alter function tongs.guard_hammer_final_render_queue() owner to postgres;
revoke all on function tongs.guard_hammer_final_render_queue() from public,anon,authenticated,service_role;
create trigger guard_hammer_final_render_queue before insert or update on tongs.workpiece_jobs
 for each row execute function tongs.guard_hammer_final_render_queue();
create index workpiece_jobs_final_render_admission_idx on tongs.workpiece_jobs(created_at,workspace_id)
 where job_type='hammer_final_video_render';
notify pgrst,'reload schema';
commit;
