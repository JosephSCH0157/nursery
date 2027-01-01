-- Only the trusted inspector can submit measurements. No storage or editorial writes.
begin;

create table tongs.asset_metadata_repairs (
  operation_id uuid primary key,
  actor_id uuid not null,
  asset_identity jsonb not null,
  original jsonb not null,
  measured jsonb not null,
  result jsonb not null,
  recorded_at timestamptz not null default clock_timestamp()
);
alter table tongs.asset_metadata_repairs owner to postgres;
alter table tongs.asset_metadata_repairs enable row level security;
revoke all on tongs.asset_metadata_repairs from public, anon, authenticated, service_role;

create function tongs.repair_missing_asset_metadata(
  p_operation uuid, p_actor uuid, p_workspace uuid, p_workpiece uuid, p_asset uuid,
  p_identity jsonb, p_original jsonb, p_measured jsonb
) returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare
  a tongs.assets%rowtype;
  prior tongs.asset_metadata_repairs%rowtype;
  observed jsonb;
  w integer;
  h integer;
  ms bigint;
begin
  perform tongs.require_account_admission(p_actor);
  perform 1 from tongs.workspace_members
    where workspace_id=p_workspace and user_id=p_actor
      and role in ('owner','admin','editor') for share;
  if not found then raise exception 'Editor required' using errcode='42501'; end if;
  perform 1 from tongs.episodes where id=p_workpiece and workspace_id=p_workspace for share;
  if not found then raise exception 'Episode mismatch'; end if;
  select * into a from tongs.assets where id=p_asset and workspace_id=p_workspace
    and workpiece_id=p_workpiece and asset_scope='workpiece' for update;
  if not found or a.status<>'ready' or a.ready_at is null or a.bytes<=0 or a.content_hash is null
    or a.provenance_classification not in ('canonical_native','legacy_resolved')
    or a.asset_kind not in ('image_map_candidate_image','reference_visual_image','reference_clip_video',
      'broll_candidate_video','source_desk_video','source_desk_audio')
    or a.variant_kind<>'original' or jsonb_typeof(a.metadata_json)<>'object'
    or p_identity is distinct from jsonb_build_object(
      'workspace_id',p_workspace,'workpiece_id',p_workpiece,'id',a.id,'asset_kind',a.asset_kind,
      'storage_bucket',a.storage_bucket,'storage_key',a.storage_key,'path',a.path,
      'mime_type',a.mime_type,'content_hash',a.content_hash,'bytes',a.bytes)
  then raise exception 'Asset evidence mismatch'; end if;
  observed:=jsonb_build_object('width',a.width,'height',a.height,
    'duration_ms',a.metadata_json->'duration_ms','has_duration',a.metadata_json ? 'duration_ms');
  select * into prior from tongs.asset_metadata_repairs where operation_id=p_operation;
  if found then
    if prior.actor_id=p_actor and prior.asset_identity=p_identity and prior.original=p_original
       and prior.measured=p_measured and prior.result=observed then return p_operation; end if;
    raise exception 'Repair operation conflict';
  end if;
  if observed is distinct from p_original then raise exception 'Stale asset metadata'; end if;

  if a.mime_type like 'image/%' and (a.width is null or a.height is null) then
    w:=(p_measured->>'width')::integer;
    h:=(p_measured->>'height')::integer;
    if w is null or h is null or w<=0 or h<=0 or a.width<>w or a.height<>h
      or p_measured is distinct from jsonb_build_object('width',w,'height',h)
    then raise exception 'Invalid image measurement'; end if;
    update tongs.assets set width=coalesce(width,w),height=coalesce(height,h)
      where id=p_asset returning * into strict a;
  elsif (a.mime_type like 'video/%' or a.mime_type like 'audio/%')
    and a.metadata_json->>'duration_ms' is null then
    ms:=(p_measured->>'duration_ms')::bigint;
    if ms is null or ms<=0 or p_measured is distinct from jsonb_build_object('duration_ms',ms)
    then raise exception 'Invalid duration measurement'; end if;
    update tongs.assets set metadata_json=jsonb_set(metadata_json,'{duration_ms}',to_jsonb(ms))
      where id=p_asset returning * into strict a;
  else raise exception 'No eligible missing measurement';
  end if;
  insert into tongs.asset_metadata_repairs(operation_id,actor_id,asset_identity,original,measured,result)
    values(p_operation,p_actor,p_identity,observed,p_measured,jsonb_build_object(
      'width',a.width,'height',a.height,'duration_ms',a.metadata_json->'duration_ms',
      'has_duration',a.metadata_json ? 'duration_ms'));
  return p_operation;
end;
$$;
alter function tongs.repair_missing_asset_metadata(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb) owner to postgres;
revoke all on function tongs.repair_missing_asset_metadata(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function tongs.repair_missing_asset_metadata(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb)
  to service_role;
commit;
