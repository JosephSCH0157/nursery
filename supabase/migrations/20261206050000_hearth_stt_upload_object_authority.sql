begin;

create table tongs.hearth_stt_uploads (
  id uuid primary key,
  workspace_id uuid not null,
  workpiece_id uuid not null,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  storage_bucket text not null default 'forge-workpieces'
    check (storage_bucket = 'forge-workpieces'),
  storage_key text not null unique,
  file_extension text not null
    check (file_extension in ('webm', 'mp3', 'wav', 'ogg', 'm4a')),
  mime_type text not null
    check (mime_type in (
      'audio/webm', 'video/webm', 'audio/mpeg', 'audio/mp3',
      'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/x-m4a'
    )),
  byte_size bigint not null check (byte_size between 1 and 10485760),
  state text not null default 'prepared'
    check (state in ('prepared', 'ready', 'consumed')),
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  consumed_at timestamptz,
  constraint hearth_stt_uploads_workpiece_workspace_fk
    foreign key (workpiece_id, workspace_id)
    references tongs.episodes(id, workspace_id) on delete cascade,
  constraint hearth_stt_uploads_storage_key_check check (
    storage_key = format(
      'workpieces/%s/stt/%s.%s',
      workpiece_id::text,
      id::text,
      file_extension
    )
  ),
  constraint hearth_stt_uploads_file_type_check check (
    (file_extension = 'webm' and mime_type in ('audio/webm', 'video/webm'))
    or (file_extension = 'mp3' and mime_type in ('audio/mpeg', 'audio/mp3'))
    or (file_extension = 'wav' and mime_type in ('audio/wav', 'audio/x-wav'))
    or (file_extension = 'ogg' and mime_type = 'audio/ogg')
    or (file_extension = 'm4a' and mime_type in ('audio/mp4', 'audio/x-m4a'))
  ),
  constraint hearth_stt_uploads_state_timestamps_check check (
    (state = 'prepared' and ready_at is null and consumed_at is null)
    or (state = 'ready' and ready_at is not null and consumed_at is null)
    or (state = 'consumed' and ready_at is not null and consumed_at is not null)
  )
);

alter table tongs.hearth_stt_uploads owner to postgres;

create index hearth_stt_uploads_uploader_state_idx
  on tongs.hearth_stt_uploads(uploaded_by, state, created_at desc);

alter table tongs.hearth_stt_uploads enable row level security;
alter table tongs.hearth_stt_uploads force row level security;

revoke all on table tongs.hearth_stt_uploads
  from public, anon, authenticated, service_role;

create or replace function tongs.prepare_hearth_stt_upload(
  p_workpiece_id uuid,
  p_mime_type text,
  p_byte_size bigint
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
  v_workspace_id uuid;
  v_upload_id uuid := gen_random_uuid();
  v_mime_type text := lower(split_part(btrim(coalesce(p_mime_type, '')), ';', 1));
  v_extension text;
  v_storage_key text;
begin
  if v_actor is null then
    raise exception 'hearth_stt_upload_not_available' using errcode = '42501';
  end if;
  if p_workpiece_id is null or p_byte_size is null or p_byte_size not between 1 and 10485760 then
    raise exception 'invalid_hearth_stt_upload' using errcode = '22023';
  end if;

  v_extension := case v_mime_type
    when 'audio/webm' then 'webm'
    when 'video/webm' then 'webm'
    when 'audio/mpeg' then 'mp3'
    when 'audio/mp3' then 'mp3'
    when 'audio/wav' then 'wav'
    when 'audio/x-wav' then 'wav'
    when 'audio/ogg' then 'ogg'
    when 'audio/mp4' then 'm4a'
    when 'audio/x-m4a' then 'm4a'
    else null
  end;
  if v_extension is null then
    raise exception 'unsupported_hearth_stt_mime_type' using errcode = '22023';
  end if;

  select e.workspace_id into v_workspace_id
  from tongs.episodes e
  where e.id = p_workpiece_id;
  if v_workspace_id is null or not tongs.has_workspace_role(v_workspace_id, 'viewer') then
    raise exception 'hearth_stt_upload_not_available' using errcode = '42501';
  end if;

  v_storage_key := format(
    'workpieces/%s/stt/%s.%s',
    p_workpiece_id::text,
    v_upload_id::text,
    v_extension
  );
  insert into tongs.hearth_stt_uploads(
    id, workspace_id, workpiece_id, uploaded_by, storage_key,
    file_extension, mime_type, byte_size
  ) values (
    v_upload_id, v_workspace_id, p_workpiece_id, v_actor, v_storage_key,
    v_extension, v_mime_type, p_byte_size
  );

  return jsonb_build_object(
    'upload_id', v_upload_id,
    'workspace_id', v_workspace_id,
    'workpiece_id', p_workpiece_id,
    'storage_bucket', 'forge-workpieces',
    'storage_key', v_storage_key,
    'mime_type', v_mime_type,
    'byte_size', p_byte_size,
    'state', 'prepared'
  );
end
$$;

create or replace function tongs.finalize_hearth_stt_upload(
  p_upload_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
  v_upload tongs.hearth_stt_uploads%rowtype;
  v_object_size bigint;
  v_object_owner_id text;
begin
  select * into v_upload
  from tongs.hearth_stt_uploads
  where id = p_upload_id
  for update;

  if v_actor is null or v_upload.id is null
     or v_upload.uploaded_by is distinct from v_actor
     or v_upload.state not in ('prepared', 'ready')
     or not exists (
       select 1 from tongs.episodes e
       where e.id = v_upload.workpiece_id
         and e.workspace_id = v_upload.workspace_id
     )
     or not tongs.has_workspace_role(v_upload.workspace_id, 'viewer') then
    raise exception 'hearth_stt_upload_not_available' using errcode = '42501';
  end if;

  select (o.metadata ->> 'size')::bigint, o.owner_id
    into v_object_size, v_object_owner_id
  from storage.objects o
  where o.bucket_id = v_upload.storage_bucket
    and o.name = v_upload.storage_key;
  if v_object_size is null
     or v_object_size is distinct from v_upload.byte_size
     or v_object_owner_id is distinct from v_actor::text then
    raise exception 'hearth_stt_upload_object_mismatch' using errcode = '42501';
  end if;

  if v_upload.state = 'prepared' then
    update tongs.hearth_stt_uploads
    set state = 'ready', ready_at = now()
    where id = v_upload.id
    returning * into v_upload;
  end if;

  return jsonb_build_object(
    'upload_id', v_upload.id,
    'workspace_id', v_upload.workspace_id,
    'workpiece_id', v_upload.workpiece_id,
    'storage_bucket', v_upload.storage_bucket,
    'storage_key', v_upload.storage_key,
    'mime_type', v_upload.mime_type,
    'byte_size', v_upload.byte_size,
    'state', v_upload.state
  );
end
$$;

create or replace function tongs.resolve_hearth_stt_upload(
  p_upload_id uuid
) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
  v_upload tongs.hearth_stt_uploads%rowtype;
  v_object_size bigint;
  v_object_owner_id text;
begin
  select * into v_upload
  from tongs.hearth_stt_uploads
  where id = p_upload_id;

  if v_actor is null or v_upload.id is null
     or v_upload.uploaded_by is distinct from v_actor
     or v_upload.state <> 'ready'
     or not exists (
       select 1 from tongs.episodes e
       where e.id = v_upload.workpiece_id
         and e.workspace_id = v_upload.workspace_id
     )
     or not tongs.has_workspace_role(v_upload.workspace_id, 'viewer') then
    raise exception 'hearth_stt_upload_not_available' using errcode = '42501';
  end if;

  select (o.metadata ->> 'size')::bigint, o.owner_id
    into v_object_size, v_object_owner_id
  from storage.objects o
  where o.bucket_id = v_upload.storage_bucket
    and o.name = v_upload.storage_key;
  if v_object_size is null
     or v_object_size is distinct from v_upload.byte_size
     or v_object_owner_id is distinct from v_actor::text then
    raise exception 'hearth_stt_upload_object_mismatch' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'upload_id', v_upload.id,
    'workspace_id', v_upload.workspace_id,
    'workpiece_id', v_upload.workpiece_id,
    'storage_bucket', v_upload.storage_bucket,
    'storage_key', v_upload.storage_key,
    'mime_type', v_upload.mime_type,
    'byte_size', v_upload.byte_size,
    'state', v_upload.state
  );
end
$$;

create or replace function tongs.consume_hearth_stt_upload(
  p_upload_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
  v_upload tongs.hearth_stt_uploads%rowtype;
  v_object_size bigint;
  v_object_owner_id text;
begin
  select * into v_upload
  from tongs.hearth_stt_uploads
  where id = p_upload_id
  for update;

  if v_actor is null or v_upload.id is null
     or v_upload.uploaded_by is distinct from v_actor
     or v_upload.state <> 'ready'
     or not exists (
       select 1 from tongs.episodes e
       where e.id = v_upload.workpiece_id
         and e.workspace_id = v_upload.workspace_id
     )
     or not tongs.has_workspace_role(v_upload.workspace_id, 'viewer') then
    raise exception 'hearth_stt_upload_not_available' using errcode = '42501';
  end if;

  select (o.metadata ->> 'size')::bigint, o.owner_id
    into v_object_size, v_object_owner_id
  from storage.objects o
  where o.bucket_id = v_upload.storage_bucket
    and o.name = v_upload.storage_key;
  if v_object_size is null
     or v_object_size is distinct from v_upload.byte_size
     or v_object_owner_id is distinct from v_actor::text then
    raise exception 'hearth_stt_upload_object_mismatch' using errcode = '42501';
  end if;

  update tongs.hearth_stt_uploads
  set state = 'consumed', consumed_at = now()
  where id = v_upload.id
  returning * into v_upload;

  return jsonb_build_object(
    'upload_id', v_upload.id,
    'workspace_id', v_upload.workspace_id,
    'workpiece_id', v_upload.workpiece_id,
    'storage_bucket', v_upload.storage_bucket,
    'storage_key', v_upload.storage_key,
    'mime_type', v_upload.mime_type,
    'byte_size', v_upload.byte_size,
    'state', v_upload.state
  );
end
$$;

alter function tongs.prepare_hearth_stt_upload(uuid, text, bigint) owner to postgres;
alter function tongs.finalize_hearth_stt_upload(uuid) owner to postgres;
alter function tongs.resolve_hearth_stt_upload(uuid) owner to postgres;
alter function tongs.consume_hearth_stt_upload(uuid) owner to postgres;

revoke all on function tongs.prepare_hearth_stt_upload(uuid, text, bigint)
  from public, anon, authenticated, service_role;
revoke all on function tongs.finalize_hearth_stt_upload(uuid)
  from public, anon, authenticated, service_role;
revoke all on function tongs.resolve_hearth_stt_upload(uuid)
  from public, anon, authenticated, service_role;
revoke all on function tongs.consume_hearth_stt_upload(uuid)
  from public, anon, authenticated, service_role;

grant execute on function tongs.prepare_hearth_stt_upload(uuid, text, bigint)
  to authenticated;
grant execute on function tongs.finalize_hearth_stt_upload(uuid)
  to authenticated;
grant execute on function tongs.resolve_hearth_stt_upload(uuid)
  to authenticated;
grant execute on function tongs.consume_hearth_stt_upload(uuid)
  to authenticated;

commit;
