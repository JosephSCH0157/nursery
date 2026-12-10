-- Forward-only publication dispatch authority. No financial activation.
begin;

alter table tongs.youtube_publication_jobs add constraint youtube_job_attempt_operation_fk
  foreign key(publication_attempt_id,publication_operation_id)
  references tongs.publication_attempts(id,publication_operation_id);

create function tongs.youtube_publication_operation_is_authorized(p_operation_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,tongs as $$
  select exists (
    select 1 from tongs.publication_operations o
    join tongs.episodes e on e.id=o.workpiece_id and e.workspace_id=o.workspace_id
    join tongs.publishing_executable_destinations d on d.id=o.executable_destination_id
    join tongs.publishing_provider_accounts pa on pa.id=d.provider_account_id and pa.connection_id=d.connection_id
    join tongs.publishing_provider_connections c on c.id=d.connection_id
    join tongs.publishing_provider_credential_authorities ca on ca.id=c.credential_authority_id and ca.connection_id=c.id
    join tongs.publishing_provider_credential_generations cg on cg.id=ca.current_generation_id and cg.credential_authority_id=ca.id
    join tongs.publishing_destination_capability_revisions cap on cap.id=d.current_capability_revision_id and cap.executable_destination_id=d.id
    join tongs.publishing_workspace_destination_grant_heads gh on gh.workspace_id=o.workspace_id and gh.executable_destination_id=d.id
    join tongs.publishing_workspace_destination_grant_revisions gr on gr.id=gh.current_grant_revision_id
      and gr.workspace_id=gh.workspace_id and gr.executable_destination_id=gh.executable_destination_id
    join tongs.quench_release_decision_sequences ds on ds.workspace_id=o.workspace_id and ds.workpiece_id=o.workpiece_id
      and ds.destination_scope_id=o.release_decision_scope_id and ds.current_decision_id=o.release_decision_id and ds.current_revision=o.release_decision_revision
    join tongs.quench_release_decision_revisions dr on dr.id=ds.current_decision_id and dr.intent_state<>'cancelled'
      and dr.decision_content_hash=o.release_decision_content_hash and dr.manifest_snapshot_id=o.manifest_snapshot_id and dr.manifest_content_hash=o.manifest_content_hash
    where o.id=p_operation_id and e.deleted_at is null and e.archived_at is null
      and d.provider='google' and d.state='active' and pa.state='active' and c.state='active' and ca.state='available'
      and cap.id=o.destination_capability_revision_id and cap.revision=o.destination_capability_revision
      and cap.content_hash=o.destination_capability_content_hash and cap.capabilities_json->'video_upload'='true'::jsonb
      and gr.state='active'
      and exists(select 1 from tongs.account_admissions a where a.user_id=o.established_by and a.effective_state='admitted')
      and exists(select 1 from tongs.account_admissions a where a.user_id=c.owner_user_id and a.effective_state='admitted')
      and (exists(select 1 from tongs.workspaces w where w.id=o.workspace_id and w.created_by=o.established_by)
        or exists(select 1 from tongs.workspace_members wm where wm.workspace_id=o.workspace_id and wm.user_id=o.established_by and tongs.workspace_role_rank(wm.role)>=tongs.workspace_role_rank('editor')))
  );
$$;
alter function tongs.youtube_publication_operation_is_authorized(uuid) owner to postgres;
revoke all on function tongs.youtube_publication_operation_is_authorized(uuid) from public,anon,authenticated,service_role;

create or replace function tongs.enqueue_youtube_publication_job(p_publication_operation_id uuid,p_publication_attempt_id uuid,p_finalized_package_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare v_user uuid:=auth.uid(); v_op tongs.publication_operations%rowtype; v_pkg tongs.quench_destination_package_revisions%rowtype; v_attempt tongs.publication_attempts%rowtype; v_id uuid;
begin
  select * into v_op from tongs.publication_operations where id=p_publication_operation_id;
  if not found or v_user is null or not tongs.has_workspace_role(v_op.workspace_id,'editor') then raise exception 'Not authorized' using errcode='42501'; end if;
  select * into v_attempt from tongs.publication_attempts where id=p_publication_attempt_id and publication_operation_id=v_op.id;
  if not found or v_attempt.state<>'reserved' then return jsonb_build_object('disposition','blocked','code','publication_attempt_mismatch'); end if;
  if tongs.youtube_publication_operation_is_authorized(v_op.id) is not true then return jsonb_build_object('disposition','blocked','code','publication_authority_unavailable'); end if;
  select * into v_pkg from tongs.quench_destination_package_revisions where id=p_finalized_package_id and state='finalized';
  if not found or v_pkg.workspace_id<>v_op.workspace_id or v_pkg.workpiece_id<>v_op.workpiece_id or v_pkg.executable_destination_id<>v_op.executable_destination_id or v_pkg.manifest_snapshot_id<>v_op.manifest_snapshot_id
    or v_pkg.manifest_content_hash<>v_op.manifest_content_hash or v_pkg.destination_capability_revision_id<>v_op.destination_capability_revision_id
    or v_pkg.destination_capability_content_hash<>v_op.destination_capability_content_hash then return jsonb_build_object('disposition','blocked','code','finalized_package_mismatch'); end if;
  insert into tongs.youtube_publication_jobs(publication_operation_id,publication_attempt_id,finalized_package_id,workspace_id,workpiece_id,state,current_stage)
  values(v_op.id,v_attempt.id,v_pkg.id,v_op.workspace_id,v_op.workpiece_id,'queued','queued')
  on conflict(publication_attempt_id) do update set updated_at=tongs.youtube_publication_jobs.updated_at
    where tongs.youtube_publication_jobs.publication_operation_id=excluded.publication_operation_id and tongs.youtube_publication_jobs.finalized_package_id=excluded.finalized_package_id
    returning id into v_id;
  if v_id is null then return jsonb_build_object('disposition','blocked','code','publication_job_idempotency_conflict'); end if;
  insert into tongs.youtube_publication_job_secrets(job_id) values(v_id) on conflict do nothing;
  return jsonb_build_object('disposition','queued','job_id',v_id);
end; $$;
alter function tongs.enqueue_youtube_publication_job(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs.enqueue_youtube_publication_job(uuid,uuid,uuid) from public,anon,service_role;
grant execute on function tongs.enqueue_youtube_publication_job(uuid,uuid,uuid) to authenticated;

create or replace function tongs.claim_youtube_publication_job(p_worker_id text,p_lease_seconds integer default 600)
returns jsonb language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare v_job tongs.youtube_publication_jobs%rowtype;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
  if nullif(btrim(p_worker_id),'') is null then raise exception 'Worker required' using errcode='22023'; end if;
  select * into v_job from tongs.youtube_publication_jobs where state not in('published','scheduled','blocked','failed','outcome_unknown') and next_run_at<=now() and (lease_expires_at is null or lease_expires_at<now()) order by next_run_at,created_at for update skip locked limit 1;
  if not found then return jsonb_build_object('disposition','empty'); end if;
  if tongs.youtube_publication_operation_is_authorized(v_job.publication_operation_id) is not true
    or not exists(select 1 from tongs.publication_attempts a where a.id=v_job.publication_attempt_id and a.publication_operation_id=v_job.publication_operation_id and a.state in('reserved','preparing_execution','submitting')) then
    update tongs.youtube_publication_jobs set state='blocked',retryable=false,user_action_code='publication_authority_unavailable',lease_owner=null,lease_expires_at=null,updated_at=now() where id=v_job.id;
    return jsonb_build_object('disposition','blocked','job_id',v_job.id);
  end if;
  update tongs.youtube_publication_jobs set lease_owner=p_worker_id,lease_expires_at=now()+make_interval(secs=>greatest(30,least(p_lease_seconds,840))),last_heartbeat_at=now(),attempt_count=attempt_count+1,updated_at=now() where id=v_job.id returning * into v_job;
  return jsonb_build_object('disposition','claimed','job_id',v_job.id,'publication_operation_id',v_job.publication_operation_id,'publication_attempt_id',v_job.publication_attempt_id,'attempt_state',(select state from tongs.publication_attempts where id=v_job.publication_attempt_id),'finalized_package_id',v_job.finalized_package_id,'state',v_job.state,'current_stage',v_job.current_stage,'transferred_bytes',v_job.transferred_bytes,'total_bytes',v_job.total_bytes,'attempt_count',v_job.attempt_count,'external_object_id',v_job.external_object_id,
    'resolved_package',(select resolved_package from tongs.quench_destination_package_revisions where id=v_job.finalized_package_id),
    'connection_id',(select d.connection_id from tongs.publication_operations o join tongs.publishing_executable_destinations d on d.id=o.executable_destination_id where o.id=v_job.publication_operation_id),
    'secret',(select jsonb_build_object('encrypted_resumable_session_uri',s.encrypted_resumable_session_uri,'session_encryption_key_version',s.session_encryption_key_version,'session_ciphertext_version',s.session_ciphertext_version,'credential_generation_id',s.credential_generation_id) from tongs.youtube_publication_job_secrets s where s.job_id=v_job.id));
end; $$;
alter function tongs.claim_youtube_publication_job(text,integer) owner to postgres;
revoke all on function tongs.claim_youtube_publication_job(text,integer) from public,anon,authenticated;
grant execute on function tongs.claim_youtube_publication_job(text,integer) to service_role;

create function tongs.authorize_youtube_publication_job_dispatch(p_job_id uuid,p_worker_id text,p_expected_connection_id uuid,p_credential_generation_id uuid default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare v_job tongs.youtube_publication_jobs%rowtype; v_connection uuid; v_generation uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
  select * into v_job from tongs.youtube_publication_jobs where id=p_job_id for update;
  if not found or v_job.lease_owner is distinct from p_worker_id or v_job.lease_expires_at is null or v_job.lease_expires_at<=now() then return jsonb_build_object('authorized',false,'code','publication_lease_lost'); end if;
  select d.connection_id,ca.current_generation_id into v_connection,v_generation from tongs.publication_operations o
    join tongs.publishing_executable_destinations d on d.id=o.executable_destination_id
    join tongs.publishing_provider_connections c on c.id=d.connection_id
    join tongs.publishing_provider_credential_authorities ca on ca.id=c.credential_authority_id where o.id=v_job.publication_operation_id;
  if v_job.state not in('queued','video_upload','provider_processing','thumbnail','captions')
    or v_connection is distinct from p_expected_connection_id or v_generation is null
    or (p_credential_generation_id is not null and v_generation is distinct from p_credential_generation_id)
    or tongs.youtube_publication_operation_is_authorized(v_job.publication_operation_id) is not true
    or not exists(select 1 from tongs.publication_attempts a where a.id=v_job.publication_attempt_id and a.publication_operation_id=v_job.publication_operation_id and a.state in('reserved','preparing_execution','submitting'))
    or not exists(select 1 from tongs.quench_destination_package_revisions p join tongs.publication_operations o on o.id=v_job.publication_operation_id
      where p.id=v_job.finalized_package_id and p.state='finalized' and p.workspace_id=o.workspace_id and p.workpiece_id=o.workpiece_id and p.executable_destination_id=o.executable_destination_id
        and p.manifest_snapshot_id=o.manifest_snapshot_id and p.manifest_content_hash=o.manifest_content_hash and p.destination_capability_revision_id=o.destination_capability_revision_id and p.destination_capability_content_hash=o.destination_capability_content_hash) then
    update tongs.youtube_publication_jobs set state='blocked',retryable=false,user_action_code='publication_authority_unavailable',lease_owner=null,lease_expires_at=null,updated_at=now() where id=v_job.id;
    return jsonb_build_object('authorized',false,'code','publication_authority_unavailable');
  end if;
  return jsonb_build_object('authorized',true,'credential_generation_id',v_generation);
end; $$;
alter function tongs.authorize_youtube_publication_job_dispatch(uuid,text,uuid,uuid) owner to postgres;
revoke all on function tongs.authorize_youtube_publication_job_dispatch(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function tongs.authorize_youtube_publication_job_dispatch(uuid,text,uuid,uuid) to service_role;

commit;
