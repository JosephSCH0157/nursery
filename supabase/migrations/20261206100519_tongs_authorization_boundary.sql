-- Tongs browser authorization repair. Shared forward tail for H and B1.
-- Restrictive policies constrain every permissive policy; no alternate member-write path survives.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$ begin
  if not exists (select 1 from forge_meta.database_lineage where singleton and lineage in ('historical-v1','baseline-v1')) then
    raise exception 'A supported installed Forge lineage is required';
  end if;
end $$;

alter table tongs.recording_sessions enable row level security;

create policy tongs_boundary_select_v1 on tongs.recording_sessions
  as restrictive for select to authenticated
  using (tongs.has_workspace_role(workspace_id, 'viewer'::text))
;

create policy tongs_boundary_insert_v1 on tongs.recording_sessions
  as restrictive for insert to authenticated
  with check (tongs.has_workspace_role(workspace_id, 'editor'::text) and created_by = auth.uid())
;

create policy tongs_boundary_update_v1 on tongs.recording_sessions
  as restrictive for update to authenticated
  using (tongs.has_workspace_role(workspace_id, 'editor'::text))
  with check (tongs.has_workspace_role(workspace_id, 'editor'::text))
;

create policy tongs_boundary_delete_v1 on tongs.recording_sessions
  as restrictive for delete to authenticated
  using (tongs.has_workspace_role(workspace_id, 'admin'::text))
;

alter table tongs.hearth_attachments enable row level security;

create policy tongs_boundary_select_v1 on tongs.hearth_attachments
  as restrictive for select to authenticated
  using (tongs.has_workspace_role(workspace_id, 'viewer'::text))
;

create policy tongs_boundary_insert_v1 on tongs.hearth_attachments
  as restrictive for insert to authenticated
  with check (tongs.has_workspace_role(workspace_id, 'editor'::text))
;

create policy tongs_boundary_update_v1 on tongs.hearth_attachments
  as restrictive for update to authenticated
  using (tongs.has_workspace_role(workspace_id, 'editor'::text))
  with check (tongs.has_workspace_role(workspace_id, 'editor'::text))
;

create policy tongs_boundary_delete_v1 on tongs.hearth_attachments
  as restrictive for delete to authenticated
  using (tongs.has_workspace_role(workspace_id, 'editor'::text))
;

alter table tongs.episodes enable row level security;

create policy tongs_boundary_select_v1 on tongs.episodes
  as restrictive for select to authenticated
  using (tongs.has_workspace_role(workspace_id, 'viewer'::text))
;

create policy tongs_boundary_insert_v1 on tongs.episodes
  as restrictive for insert to authenticated
  with check (tongs.has_workspace_role(workspace_id, 'editor'::text))
;

create policy tongs_boundary_update_v1 on tongs.episodes
  as restrictive for update to authenticated
  using (tongs.has_workspace_role(workspace_id, 'editor'::text))
  with check (tongs.has_workspace_role(workspace_id, 'editor'::text))
;

create policy tongs_boundary_delete_v1 on tongs.episodes
  as restrictive for delete to authenticated
  using (tongs.has_workspace_role(workspace_id, 'editor'::text))
;

alter table tongs.recording_session_items enable row level security;

create policy tongs_boundary_select_v1 on tongs.recording_session_items
  as restrictive for select to authenticated
  using (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = session_id), 'viewer'::text))
;

create policy tongs_boundary_insert_v1 on tongs.recording_session_items
  as restrictive for insert to authenticated
  with check (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = session_id), 'editor'::text) and exists (select 1 from tongs.episodes e where e.id = episode_id and e.workspace_id = (select s.workspace_id from tongs.recording_sessions s where s.id = session_id)))
;

create policy tongs_boundary_update_v1 on tongs.recording_session_items
  as restrictive for update to authenticated
  using (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = session_id), 'editor'::text) and exists (select 1 from tongs.episodes e where e.id = episode_id and e.workspace_id = (select s.workspace_id from tongs.recording_sessions s where s.id = session_id)))
  with check (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = session_id), 'editor'::text) and exists (select 1 from tongs.episodes e where e.id = episode_id and e.workspace_id = (select s.workspace_id from tongs.recording_sessions s where s.id = session_id)))
;

create policy tongs_boundary_delete_v1 on tongs.recording_session_items
  as restrictive for delete to authenticated
  using (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = session_id), 'editor'::text))
;

alter table tongs.recording_session_episodes enable row level security;

create policy tongs_boundary_select_v1 on tongs.recording_session_episodes
  as restrictive for select to authenticated
  using (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id), 'viewer'::text))
;

create policy tongs_boundary_insert_v1 on tongs.recording_session_episodes
  as restrictive for insert to authenticated
  with check (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id), 'editor'::text) and exists (select 1 from tongs.episodes e where e.id = episode_id and e.workspace_id = (select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id)))
;

create policy tongs_boundary_update_v1 on tongs.recording_session_episodes
  as restrictive for update to authenticated
  using (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id), 'editor'::text) and exists (select 1 from tongs.episodes e where e.id = episode_id and e.workspace_id = (select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id)))
  with check (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id), 'editor'::text) and exists (select 1 from tongs.episodes e where e.id = episode_id and e.workspace_id = (select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id)))
;

create policy tongs_boundary_delete_v1 on tongs.recording_session_episodes
  as restrictive for delete to authenticated
  using (tongs.has_workspace_role((select s.workspace_id from tongs.recording_sessions s where s.id = recording_session_id), 'editor'::text))
;

alter table tongs.workpiece_files enable row level security;

create policy tongs_boundary_select_v1 on tongs.workpiece_files
  as restrictive for select to authenticated
  using (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'viewer'::text))
;

create policy tongs_boundary_insert_v1 on tongs.workpiece_files
  as restrictive for insert to authenticated
  with check (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
;

create policy tongs_boundary_update_v1 on tongs.workpiece_files
  as restrictive for update to authenticated
  using (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
  with check (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
;

create policy tongs_boundary_delete_v1 on tongs.workpiece_files
  as restrictive for delete to authenticated
  using (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
;

alter table tongs.workpiece_events enable row level security;

create policy tongs_boundary_select_v1 on tongs.workpiece_events
  as restrictive for select to authenticated
  using (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'viewer'::text))
;

create policy tongs_boundary_insert_v1 on tongs.workpiece_events
  as restrictive for insert to authenticated
  with check (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
;

create policy tongs_boundary_update_v1 on tongs.workpiece_events
  as restrictive for update to authenticated
  using (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
  with check (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
;

create policy tongs_boundary_delete_v1 on tongs.workpiece_events
  as restrictive for delete to authenticated
  using (tongs.has_workspace_role((select e.workspace_id from tongs.episodes e where e.id = workpiece_id), 'editor'::text))
;

create or replace function tongs.create_recording_session(
  p_workspace_id uuid,
  p_title text,
  p_created_by uuid,
  p_calendar_event_id uuid default null
)
returns tongs.recording_sessions
language plpgsql
security invoker
set search_path = pg_catalog, tongs
as $$
declare
  v_session tongs.recording_sessions;
  v_title text := coalesce(nullif(btrim(p_title), ''), 'Recording Session');
begin
  if tongs.has_workspace_role(p_workspace_id, 'editor') is not true then
    raise exception 'Editor workspace authority required' using errcode='42501';
  end if;
  if auth.uid() is null or p_created_by is distinct from auth.uid() then
    raise exception 'Recording session actor must be the verified initiating user' using errcode='42501';
  end if;
  if p_workspace_id is null then
    raise exception 'workspace_id is required' using errcode = '22023';
  end if;

  if p_created_by is null then
    raise exception 'created_by is required' using errcode = '22023';
  end if;

  if p_calendar_event_id is not null then
    if not exists (
      select 1
      from tongs.calendar_events ce
      where ce.id = p_calendar_event_id
        and ce.workspace_id = p_workspace_id
    ) then
      raise exception 'calendar_event_mismatch' using errcode = '22023';
    end if;
  end if;

  insert into tongs.recording_sessions (
    workspace_id,
    title,
    created_by,
    calendar_event_id,
    starts_at,
    ends_at,
    status
  )
  values (
    p_workspace_id,
    v_title,
    p_created_by,
    p_calendar_event_id,
    now(),
    null,
    'planned'
  )
  returning *
  into v_session;

  if p_calendar_event_id is not null then
    update tongs.calendar_events
    set session_id = v_session.id
    where id = p_calendar_event_id
      and workspace_id = p_workspace_id;
  end if;

  return v_session;
end;
$$;

alter function tongs.create_recording_session(uuid,text,uuid,uuid) owner to postgres;
revoke all on function tongs.create_recording_session(uuid,text,uuid,uuid) from public, anon;
grant execute on function tongs.create_recording_session(uuid,text,uuid,uuid) to authenticated, service_role;

create or replace function tongs.replace_recording_session_items(
  p_session_id uuid,
  p_items jsonb
)
returns setof tongs.recording_session_items
language plpgsql
security invoker
set search_path = pg_catalog, tongs
as $$
declare
  v_workspace_id uuid;
  v_item jsonb;
  v_position integer := 0;
  v_episode_id uuid;
  v_script_path text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items must be a JSON array' using errcode = '22023';
  end if;

  select rs.workspace_id
  into v_workspace_id
  from tongs.recording_sessions rs
  where rs.id = p_session_id;

  if v_workspace_id is null then
    raise exception 'recording_session_not_found' using errcode = 'P0002';
  end if;

  if tongs.has_workspace_role(v_workspace_id, 'editor') is not true then
    raise exception 'Editor workspace authority required' using errcode='42501';
  end if;

  delete from tongs.recording_session_items
  where session_id = p_session_id;

  for v_item in
    select value
    from jsonb_array_elements(p_items)
  loop
    v_position := v_position + 1;
    v_episode_id := nullif(v_item ->> 'episode_id', '')::uuid;
    v_script_path := btrim(coalesce(v_item ->> 'script_path', ''));

    if v_episode_id is null then
      raise exception 'episode_id is required for each item' using errcode = '22023';
    end if;

    if v_script_path = '' then
      raise exception 'script_path is required for each item' using errcode = '22023';
    end if;

    if not exists (
      select 1
      from tongs.episodes e
      where e.id = v_episode_id
        and e.workspace_id = v_workspace_id
    ) then
      raise exception 'episode workspace mismatch or episode not found' using errcode = '22023';
    end if;

    insert into tongs.recording_session_items (
      session_id,
      position,
      episode_id,
      script_path
    )
    values (
      p_session_id,
      v_position,
      v_episode_id,
      v_script_path
    );
  end loop;

  return query
  select i.*
  from tongs.recording_session_items i
  where i.session_id = p_session_id
  order by i.position asc, i.created_at asc;
end;
$$;

alter function tongs.replace_recording_session_items(uuid,jsonb) owner to postgres;
revoke all on function tongs.replace_recording_session_items(uuid,jsonb) from public, anon;
grant execute on function tongs.replace_recording_session_items(uuid,jsonb) to authenticated, service_role;


-- Direct Data API writes cannot forge the initiating actor or move a session.
create function tongs.enforce_browser_record_attribution_v1() returns trigger
language plpgsql security invoker set search_path = pg_catalog, tongs, auth as $$
begin
  if auth.role() = 'authenticated' then
    if tg_table_name = 'recording_sessions' then
      if tg_op = 'INSERT' then
        if new.created_by is distinct from auth.uid() then
          raise exception 'Recording session actor mismatch' using errcode='42501';
        end if;
      elsif new.workspace_id is distinct from old.workspace_id or new.created_by is distinct from old.created_by then
        raise exception 'Recording session authority is immutable' using errcode='42501';
      end if;
    elsif tg_table_name = 'workpiece_events' then
      new.payload := case when jsonb_typeof(new.payload)='object' then new.payload else jsonb_build_object('value',new.payload) end
        || jsonb_build_object('actor_user_id',auth.uid());
    end if;
  end if;
  return new;
end $$;
alter function tongs.enforce_browser_record_attribution_v1() owner to postgres;
revoke all on function tongs.enforce_browser_record_attribution_v1() from public, anon, authenticated, service_role;
create trigger enforce_browser_session_attribution_v1 before insert or update on tongs.recording_sessions
for each row execute function tongs.enforce_browser_record_attribution_v1();
create trigger enforce_browser_event_attribution_v1 before insert on tongs.workpiece_events
for each row execute function tongs.enforce_browser_record_attribution_v1();

-- Existing STT/brand permissions remain prerequisites. This grants no new Storage access.
-- Other buckets (including Bellows) retain their existing operation-specific rules.
create policy tongs_boundary_object_insert_v1 on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'forge-workpieces' or case
  when name ~ '^workpieces/[0-9a-fA-F-]{36}/' then exists (
    select 1 from tongs.episodes e where e.id=split_part(name,'/',2)::uuid and tongs.has_workspace_role(e.workspace_id,'editor'))
  else true end);
create policy tongs_boundary_object_update_v1 on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'forge-workpieces' or case
  when name ~ '^workpieces/[0-9a-fA-F-]{36}/' then exists (
    select 1 from tongs.episodes e where e.id=split_part(name,'/',2)::uuid and tongs.has_workspace_role(e.workspace_id,'editor'))
  else true end)
with check (bucket_id <> 'forge-workpieces' or case
  when name ~ '^workpieces/[0-9a-fA-F-]{36}/' then exists (
    select 1 from tongs.episodes e where e.id=split_part(name,'/',2)::uuid and tongs.has_workspace_role(e.workspace_id,'editor'))
  else true end);
-- Service-role Storage publication is bound to the actor verified by the app.
-- Reuse canonical role helpers while locking the authority rows until commit.
-- This function is service-only; untrusted clients cannot assert another actor.
create function tongs.assert_verified_storage_actor_v1(p_workspace uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = pg_catalog, tongs, auth as $$
declare previous_claims text := current_setting('request.jwt.claims', true);
begin
  if auth.role() not in ('service_role','authenticated') or p_actor is null then
    raise exception 'Verified Storage actor required' using errcode='42501';
  end if;
  if auth.role()='authenticated' and p_actor is distinct from auth.uid() then
    raise exception 'Storage actor mismatch' using errcode='42501';
  end if;
  perform 1 from tongs.workspaces where id=p_workspace for share;
  perform 1 from tongs.workspace_members where workspace_id=p_workspace and user_id=p_actor for share;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',p_actor,'role','authenticated')::text, true);
  begin
    perform tongs.assert_workspace_role(p_workspace,'editor');
  exception when others then
    perform set_config('request.jwt.claims', coalesce(previous_claims,''), true);
    raise;
  end;
  perform set_config('request.jwt.claims', coalesce(previous_claims,''), true);
end $$;
alter function tongs.assert_verified_storage_actor_v1(uuid,uuid) owner to postgres;
revoke all on function tongs.assert_verified_storage_actor_v1(uuid,uuid) from public, anon, authenticated, service_role;

-- Registry DML remains service-only. Browser commits pass only the actor already
-- verified by the server; canonical membership is locked until registration ends.
create function tongs.register_verified_workpiece_files_v1(p_actor_user_id uuid, p_files jsonb)
returns void language plpgsql security definer set search_path = pg_catalog, tongs, auth as $$
declare item tongs.workpiece_files%rowtype; canonical_workspace uuid;
begin
  if auth.role() is distinct from 'service_role' or p_actor_user_id is null then
    raise exception 'Verified service registry context required' using errcode='42501';
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' then
    raise exception 'Registry rows required' using errcode='22023';
  end if;
  for item in select * from jsonb_populate_recordset(null::tongs.workpiece_files,p_files) loop
    select workspace_id into canonical_workspace from tongs.episodes where id=item.workpiece_id for share;
    perform tongs.assert_verified_storage_actor_v1(canonical_workspace,p_actor_user_id);
    if item.path='manifest.json' or item.storage_bucket<>'forge-workpieces'
       or item.storage_key is distinct from 'workpieces/'||item.workpiece_id::text||'/'||item.path then
      raise exception 'Invalid canonical registry identity' using errcode='42501';
    end if;
    insert into tongs.workpiece_files(workpiece_id,path,file_type,content_type,bytes,hash_algo,hash_value,storage_bucket,storage_key,written_by_tool,written_by_tool_version,written_by_lane)
    values(item.workpiece_id,item.path,item.file_type,item.content_type,item.bytes,item.hash_algo,item.hash_value,item.storage_bucket,item.storage_key,item.written_by_tool,item.written_by_tool_version,item.written_by_lane)
    on conflict(workpiece_id,path) do update set
      file_type=excluded.file_type,content_type=excluded.content_type,bytes=excluded.bytes,
      hash_algo=excluded.hash_algo,hash_value=excluded.hash_value,storage_bucket=excluded.storage_bucket,
      storage_key=excluded.storage_key,written_by_tool=excluded.written_by_tool,
      written_by_tool_version=excluded.written_by_tool_version,written_by_lane=excluded.written_by_lane;
  end loop;
end $$;
alter function tongs.register_verified_workpiece_files_v1(uuid,jsonb) owner to postgres;
revoke all on function tongs.register_verified_workpiece_files_v1(uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function tongs.register_verified_workpiece_files_v1(uuid,jsonb) to service_role;

create function tongs.enforce_storage_actor_publication_v1() returns trigger
language plpgsql security definer set search_path = pg_catalog, tongs, auth, storage as $$
declare proof jsonb := new.user_metadata->'forge_user_authority'; canonical_workspace uuid;
begin
  -- Storage updates last_accessed_at on reads. Those updates do not publish
  -- bytes or change object identity and must not depend on the former writer.
  if tg_op='UPDATE' and new.bucket_id is not distinct from old.bucket_id
    and new.name is not distinct from old.name and new.version is not distinct from old.version
    and new.metadata is not distinct from old.metadata
    and new.user_metadata is not distinct from old.user_metadata then
    return new;
  end if;
  -- Existing internal service contracts remain separate from browser commits.
  if proof is null then return new; end if;
  if new.bucket_id <> 'forge-workpieces' then
    raise exception 'Unsupported authorized publication bucket' using errcode='42501';
  end if;
  if new.name like 'workpieces/%' then
    select workspace_id into canonical_workspace from tongs.episodes where id=split_part(new.name,'/',2)::uuid;
  elsif new.name like 'workspaces/%' then
    canonical_workspace := split_part(new.name,'/',2)::uuid;
  else
    raise exception 'Unsupported authorized publication identity' using errcode='42501';
  end if;
  if canonical_workspace is null or canonical_workspace is distinct from (proof->>'workspace_id')::uuid then
    raise exception 'Storage publication workspace mismatch' using errcode='42501';
  end if;
  perform tongs.assert_verified_storage_actor_v1(canonical_workspace,(proof->>'actor_user_id')::uuid);
  return new;
end $$;
alter function tongs.enforce_storage_actor_publication_v1() owner to postgres;
revoke all on function tongs.enforce_storage_actor_publication_v1() from public, anon, authenticated, service_role;
-- Reject unauthorized publication before Storage can enqueue replacement cleanup.
-- Checking at transaction commit is too late to preserve the previous physical version.
create trigger tongs_storage_actor_publication_v1
before insert or update on storage.objects
for each row execute function tongs.enforce_storage_actor_publication_v1();

create function tongs.lock_browser_artifact_authority_v1() returns trigger
language plpgsql security definer set search_path = pg_catalog, tongs, auth as $$
declare canonical_workspace uuid;
begin
  if auth.role()='authenticated' then
    select workspace_id into canonical_workspace from tongs.episodes where id=new.workpiece_id;
    perform tongs.assert_verified_storage_actor_v1(canonical_workspace,auth.uid());
  end if;
  return new;
end $$;
alter function tongs.lock_browser_artifact_authority_v1() owner to postgres;
revoke all on function tongs.lock_browser_artifact_authority_v1() from public, anon, authenticated, service_role;
create trigger lock_browser_file_authority_v1 before insert or update on tongs.workpiece_files
for each row execute function tongs.lock_browser_artifact_authority_v1();
create trigger lock_browser_event_authority_v1 before insert on tongs.workpiece_events
for each row execute function tongs.lock_browser_artifact_authority_v1();
commit;
