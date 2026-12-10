-- Explicit enqueue authority cannot be revived by revoke/reconnect or regrant.
-- Existing rows retain NULL pins; missing historical authority is never invented.
begin;
alter table tongs.youtube_publication_jobs
  add column pinned_connection_authorization_revision integer check(pinned_connection_authorization_revision>0),
  add column pinned_destination_grant_revision_id uuid references tongs.publishing_workspace_destination_grant_revisions(id);

create function tongs.pin_youtube_publication_job_authority()
returns trigger language plpgsql security definer set search_path=pg_catalog,tongs as $$
begin
  if tg_op='UPDATE' then
    if new.publication_operation_id is distinct from old.publication_operation_id or new.publication_attempt_id is distinct from old.publication_attempt_id
      or new.finalized_package_id is distinct from old.finalized_package_id or new.workspace_id is distinct from old.workspace_id or new.workpiece_id is distinct from old.workpiece_id
      or new.pinned_connection_authorization_revision is distinct from old.pinned_connection_authorization_revision
      or new.pinned_destination_grant_revision_id is distinct from old.pinned_destination_grant_revision_id then
      raise exception 'Publication job authority is immutable' using errcode='55000';
    end if;
    return new;
  end if;
  if tongs.youtube_publication_operation_is_authorized(new.publication_operation_id) is not true then raise exception 'Publication authority unavailable' using errcode='42501'; end if;
  select c.authorization_revision,gh.current_grant_revision_id into new.pinned_connection_authorization_revision,new.pinned_destination_grant_revision_id
    from tongs.publication_operations o
    join tongs.publishing_executable_destinations d on d.id=o.executable_destination_id
    join tongs.publishing_provider_connections c on c.id=d.connection_id
    join tongs.publishing_workspace_destination_grant_heads gh on gh.workspace_id=o.workspace_id and gh.executable_destination_id=d.id
    where o.id=new.publication_operation_id and o.workspace_id=new.workspace_id and o.workpiece_id=new.workpiece_id;
  if new.pinned_connection_authorization_revision is null or new.pinned_destination_grant_revision_id is null then
    raise exception 'Publication authority unavailable' using errcode='42501';
  end if;
  return new;
end; $$;
alter function tongs.pin_youtube_publication_job_authority() owner to postgres;
revoke all on function tongs.pin_youtube_publication_job_authority() from public,anon,authenticated,service_role;
create trigger youtube_publication_job_authority_pins before insert or update on tongs.youtube_publication_jobs
  for each row execute function tongs.pin_youtube_publication_job_authority();

create function tongs.youtube_publication_job_revision_matches(p_job_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,tongs as $$
  select exists(select 1 from tongs.youtube_publication_jobs j
    join tongs.publication_operations o on o.id=j.publication_operation_id
    join tongs.publishing_executable_destinations d on d.id=o.executable_destination_id
    join tongs.publishing_provider_connections c on c.id=d.connection_id
    join tongs.publishing_workspace_destination_grant_heads gh on gh.workspace_id=o.workspace_id and gh.executable_destination_id=d.id
    where j.id=p_job_id and c.authorization_revision=j.pinned_connection_authorization_revision
      and gh.current_grant_revision_id=j.pinned_destination_grant_revision_id);
$$;
alter function tongs.youtube_publication_job_revision_matches(uuid) owner to postgres;
revoke all on function tongs.youtube_publication_job_revision_matches(uuid) from public,anon,authenticated,service_role;

-- Preserve the preceding forward implementation as a private implementation;
-- the public RPC names always enforce the additional immutable revision boundary.
alter function tongs.claim_youtube_publication_job(text,integer) rename to claim_youtube_publication_job_before_revision_pins;
revoke all on function tongs.claim_youtube_publication_job_before_revision_pins(text,integer) from public,anon,authenticated,service_role;
create function tongs.claim_youtube_publication_job(p_worker_id text,p_lease_seconds integer default 600)
returns jsonb language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare result jsonb; job uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
  result:=tongs.claim_youtube_publication_job_before_revision_pins(p_worker_id,p_lease_seconds);
  if result->>'disposition'<>'claimed' then return result; end if;
  job:=(result->>'job_id')::uuid;
  if tongs.youtube_publication_job_revision_matches(job) is not true then
    update tongs.youtube_publication_jobs set state='blocked',retryable=false,user_action_code='publication_reauthorization_required',lease_owner=null,lease_expires_at=null,updated_at=now() where id=job;
    return jsonb_build_object('disposition','blocked','job_id',job,'code','publication_reauthorization_required');
  end if;
  return result;
end; $$;
alter function tongs.claim_youtube_publication_job(text,integer) owner to postgres;
revoke all on function tongs.claim_youtube_publication_job(text,integer) from public,anon,authenticated;
grant execute on function tongs.claim_youtube_publication_job(text,integer) to service_role;

alter function tongs.authorize_youtube_publication_job_dispatch(uuid,text,uuid,uuid) rename to authorize_youtube_job_dispatch_before_revision_pins;
revoke all on function tongs.authorize_youtube_job_dispatch_before_revision_pins(uuid,text,uuid,uuid) from public,anon,authenticated,service_role;
create function tongs.authorize_youtube_publication_job_dispatch(p_job_id uuid,p_worker_id text,p_expected_connection_id uuid,p_credential_generation_id uuid default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,tongs as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
  -- Evaluate pins after any competing job transaction has completed. Checking
  -- before this lock could approve stale revisions while waiting for the row.
  perform 1 from tongs.youtube_publication_jobs where id=p_job_id for update;
  if not found then return jsonb_build_object('authorized',false,'code','publication_lease_lost'); end if;
  if tongs.youtube_publication_job_revision_matches(p_job_id) is not true then
    update tongs.youtube_publication_jobs set state='blocked',retryable=false,user_action_code='publication_reauthorization_required',lease_owner=null,lease_expires_at=null,updated_at=now()
      where id=p_job_id and lease_owner=p_worker_id and lease_expires_at>now();
    return jsonb_build_object('authorized',false,'code','publication_reauthorization_required');
  end if;
  return tongs.authorize_youtube_job_dispatch_before_revision_pins(p_job_id,p_worker_id,p_expected_connection_id,p_credential_generation_id);
end; $$;
alter function tongs.authorize_youtube_publication_job_dispatch(uuid,text,uuid,uuid) owner to postgres;
revoke all on function tongs.authorize_youtube_publication_job_dispatch(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function tongs.authorize_youtube_publication_job_dispatch(uuid,text,uuid,uuid) to service_role;
commit;
