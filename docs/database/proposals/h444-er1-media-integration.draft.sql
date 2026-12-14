-- H444-ER-1 Revision 2 MEDIA INTEGRATION REVIEW DRAFT ONLY.
-- Not a migration, not applied, and not execution/certification authority.
-- This fence aborts before all DDL. Native admission and sandbox executors are
-- unchanged. Original manifest publications and brand attestations are never
-- updated, deleted, relabeled or used as writable aliases for current tokens.
begin;
do $draft_only$ begin
  raise exception 'H444-ER-1 MEDIA DRAFT ONLY: application is not authorized';
end $draft_only$;

do $dependencies$ begin
  if to_regprocedure('tongs._storage_recovery_current_placement(uuid,uuid,text,storage.objects)') is null
    or to_regprocedure('tongs._deny_storage_recovery_evidence_mutation()') is null
    or to_regprocedure('tongs.acquire_native_media_inspection(uuid,uuid,uuid)') is null
    or to_regprocedure('tongs.release_native_media_inspection(uuid)') is null
    or to_regprocedure('tongs.read_workpiece_manifest_version(uuid)') is null
    or to_regprocedure('tongs._assert_brand_actor(uuid,uuid)') is null
    or to_regprocedure('tongs._assert_brand_revision_scope(uuid)') is null
    or to_regprocedure('tongs._brand_requires_video(text,text)') is null
    or to_regprocedure('extensions.digest(bytea,text)') is null then
    raise exception 'Reviewed recovery, CAS, native admission and brand predecessors required';
  end if;
end $dependencies$;

create table tongs.storage_recovery_manifest_receipts (
  run_id uuid not null references tongs.storage_recovery_runs(run_id),
  workpiece_id uuid not null,
  source_object_id uuid not null,
  source_version text,
  source_publication_kind text not null check(source_publication_kind in ('predates-cas','preserved-receipt')),
  source_publication_operation_id uuid references tongs.workpiece_manifest_publications(operation_id),
  source_publication_evidence_sha256 text not null check(source_publication_evidence_sha256 ~ '^[a-f0-9]{64}$'),
  target_object_id uuid not null, -- Immutable audit must not prevent later ordinary deletion.
  target_version text not null check(length(target_version)>0),
  content_sha256 text not null check(content_sha256 ~ '^[a-f0-9]{64}$'),
  bytes bigint not null check(bytes>=0),
  registry_row_sha256 text not null check(registry_row_sha256 ~ '^[a-f0-9]{64}$'),
  target_identity jsonb not null check(jsonb_typeof(target_identity)='object'),
  storage_http_receipt_sha256 text not null check(storage_http_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default clock_timestamp(),
  primary key(run_id,workpiece_id,target_version),
  unique(run_id,target_object_id,target_version),
  check(target_object_id=source_object_id),
  check((source_publication_kind='preserved-receipt')=(source_publication_operation_id is not null))
);

create function tongs._guard_storage_recovery_manifest_receipt() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare o storage.objects; f tongs.workpiece_files; placement jsonb;
begin
  perform 1 from tongs.storage_recovery_runs where run_id=new.run_id for update;
  if not found or exists(select 1 from tongs.storage_recovery_seals where run_id=new.run_id) then
    raise exception 'Recovery receipt collection is closed' using errcode='42501';
  end if;
  select * into o from storage.objects where id=new.target_object_id
    and bucket_id='forge-workpieces'
    and name='workpieces/'||new.workpiece_id::text||'/manifest.json' for share;
  if not found or o.version is distinct from new.target_version or new.source_object_id<>o.id then
    raise exception 'Exact current manifest generation required' using errcode='42501';
  end if;
  placement:=tongs._storage_recovery_current_placement(new.run_id,new.source_object_id,new.source_version,o);
  if placement is null or placement->>'expected_content_sha256' is distinct from new.content_sha256
    or (placement->>'expected_bytes')::bigint is distinct from new.bytes
    or tongs._storage_quarantine_identity(o) is distinct from new.target_identity then
    raise exception 'Manifest recovery placement mismatch' using errcode='42501';
  end if;
  select * into f from tongs.workpiece_files where workpiece_id=new.workpiece_id and path='manifest.json' for share;
  if not found or f.storage_bucket is distinct from o.bucket_id or f.storage_key is distinct from o.name
    or f.hash_algo is distinct from 'sha256' or f.hash_value is distinct from new.content_sha256
    or f.bytes is distinct from new.bytes
    or encode(extensions.digest(convert_to(to_jsonb(f)::text,'UTF8'),'sha256'),'hex') is distinct from new.registry_row_sha256 then
    raise exception 'Canonical manifest registry mismatch' using errcode='42501';
  end if;
  if new.source_publication_operation_id is not null then
    perform 1 from tongs.workpiece_manifest_publications p
      where p.operation_id=new.source_publication_operation_id and p.workpiece_id=new.workpiece_id
        and p.object_id=new.source_object_id and p.provider_version is not distinct from new.source_version
        and p.content_sha256=new.content_sha256 and p.bytes=new.bytes for share;
    if not found then raise exception 'Original manifest receipt mismatch' using errcode='42501';end if;
  elsif exists(select 1 from tongs.workpiece_manifest_publications p
    where p.workpiece_id=new.workpiece_id and p.object_id=new.source_object_id
      and p.provider_version is not distinct from new.source_version) then
    raise exception 'Existing original publication cannot be omitted' using errcode='42501';
  end if;
  -- This receipt does not publish a new ordinary write. It never changes
  -- expected_version, forge_manifest_publication metadata or old receipts.
  return new;
end$$;
create trigger recovery_manifest_receipt_verified before insert on tongs.storage_recovery_manifest_receipts
for each row execute function tongs._guard_storage_recovery_manifest_receipt();

-- Proposed read-only hook for a future reviewed deferred-verifier successor.
-- The one-shot placement intent handles candidate publication separately.
-- A receipt is usable as final recovery evidence only after sealing and only
-- for its exact current target. A later ordinary write cannot reuse it.
create function tongs._storage_recovery_manifest_receipt_matches(p_current storage.objects) returns boolean
language plpgsql stable security definer set search_path=pg_catalog as $$
declare receipt tongs.storage_recovery_manifest_receipts; f tongs.workpiece_files; placement jsonb;
begin
  select r.* into receipt from tongs.storage_recovery_manifest_receipts r
    join tongs.storage_recovery_seals s on s.run_id=r.run_id
    where r.target_object_id=p_current.id and r.target_version=p_current.version;
  if not found or p_current.bucket_id<>'forge-workpieces'
    or p_current.name<>'workpieces/'||receipt.workpiece_id::text||'/manifest.json'
    or tongs._storage_quarantine_identity(p_current) is distinct from receipt.target_identity then return false;end if;
  placement:=tongs._storage_recovery_current_placement(receipt.run_id,receipt.source_object_id,receipt.source_version,p_current);
  if placement is null or placement->>'expected_content_sha256' is distinct from receipt.content_sha256
    or (placement->>'expected_bytes')::bigint is distinct from receipt.bytes then return false;end if;
  select * into f from tongs.workpiece_files where workpiece_id=receipt.workpiece_id and path='manifest.json';
  return found and f.storage_bucket=p_current.bucket_id and f.storage_key=p_current.name
    and f.hash_algo='sha256' and f.hash_value=receipt.content_sha256 and f.bytes=receipt.bytes
    and encode(extensions.digest(convert_to(to_jsonb(f)::text,'UTF8'),'sha256'),'hex')=receipt.registry_row_sha256;
end$$;

create table tongs.storage_recovery_brand_inspection_leases (
  worker_id uuid primary key references tongs.native_media_leases(worker_id) on delete cascade,
  run_id uuid not null references tongs.storage_recovery_runs(run_id),
  revision_id uuid not null references tongs.brand_asset_revisions(id),
  actor_id uuid not null references auth.users(id),
  source_object_id uuid not null,
  source_version text,
  target_object_id uuid not null references storage.objects(id),
  target_version text not null check(length(target_version)>0),
  expected_content_sha256 text not null check(expected_content_sha256 ~ '^[a-f0-9]{64}$'),
  expected_bytes bigint not null check(expected_bytes between 1 and 33554432),
  source_revision_sha256 text not null check(source_revision_sha256 ~ '^[a-f0-9]{64}$'),
  unique(run_id,revision_id),
  check(target_object_id=source_object_id)
);

create table tongs.storage_recovery_brand_inspections (
  run_id uuid not null references tongs.storage_recovery_runs(run_id),
  revision_id uuid not null references tongs.brand_asset_revisions(id),
  actor_id uuid not null references auth.users(id),
  worker_id uuid not null, -- Immutable provenance; consumed native leases are removed.
  source_object_id uuid not null,
  source_version text,
  source_revision_sha256 text not null check(source_revision_sha256 ~ '^[a-f0-9]{64}$'),
  target_object_id uuid not null references storage.objects(id),
  target_version text not null check(length(target_version)>0),
  content_sha256 text not null check(content_sha256 ~ '^[a-f0-9]{64}$'),
  bytes bigint not null check(bytes between 1 and 33554432),
  width integer not null check(width>0), height integer not null check(height>0),
  duration_ms bigint not null check(duration_ms>=0), has_audio boolean not null,
  native_sandbox_receipt_sha256 text not null check(native_sandbox_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  target_identity jsonb not null check(jsonb_typeof(target_identity)='object'),
  recorded_at timestamptz not null default clock_timestamp(),
  primary key(run_id,revision_id,target_version),
  check(target_object_id=source_object_id)
);

-- New current-generation context; it never calls begin_brand_video_inspection
-- because that function intentionally pins/updates the ORIGINAL attestation.
-- A recovery record must preserve that row and its object-ID FK unchanged.
create function tongs._storage_recovery_brand_context(p_run_id uuid,p_revision_id uuid,p_actor_id uuid,
  p_source_object_id uuid,p_source_version text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare r tongs.brand_asset_revisions; o storage.objects; placement jsonb; n bigint;
begin
  perform tongs._require_pricing_service_role();
  perform 1 from tongs.storage_recovery_runs where run_id=p_run_id for update;
  if not found or exists(select 1 from tongs.storage_recovery_seals where run_id=p_run_id) then
    raise exception 'Recovery inspection collection is closed' using errcode='42501';end if;
  select * into r from tongs.brand_asset_revisions where id=p_revision_id for share;
  if not found then raise exception 'Brand revision unavailable' using errcode='42501';end if;
  perform tongs._assert_brand_actor(r.workspace_id,p_actor_id);
  perform tongs._assert_brand_revision_scope(r.id);
  if not tongs._brand_requires_video(r.role,r.mime_type) or r.state not in ('pending','ready')
    or (r.state='pending' and exists(select 1 from tongs.brand_asset_revisions later
      where later.asset_id=r.asset_id and later.revision>r.revision)) then
    raise exception 'Current video revision required' using errcode='42501';
  end if;
  if (r.inspection_object_id is not null and r.inspection_object_id is distinct from p_source_object_id)
    or (r.inspection_object_version is not null and r.inspection_object_version is distinct from p_source_version)
    or (r.inspection_verified_at is not null and (r.inspection_object_id is null or nullif(r.inspection_object_version,'') is null)) then
    raise exception 'Original brand attestation mismatch' using errcode='42501';
  end if;
  select * into o from storage.objects where id=p_source_object_id
    and bucket_id=r.storage_bucket and name=r.storage_key for share;
  if not found or nullif(o.version,'') is null then raise exception 'Exact recovered brand object required' using errcode='42501';end if;
  placement:=tongs._storage_recovery_current_placement(p_run_id,p_source_object_id,p_source_version,o);
  if not exists(select 1 from tongs.storage_recovery_generations g where g.run_id=p_run_id
    and g.source_object_id=p_source_object_id and g.source_version is not distinct from p_source_version
    and g.target_object_id=o.id and g.target_version=o.version and g.target_disposition='live'
    and g.source_disposition in ('ordinary','historical-approved')) then
    raise exception 'Brand recovery cannot elevate a restricted source disposition' using errcode='42501';end if;
  select case when o.metadata->>'size' ~ '^[0-9]{1,10}$' then (o.metadata->>'size')::bigint end into n;
  if placement is null or n is null or n<1 or n>33554432
    or (placement->>'expected_bytes')::bigint is distinct from n
    or placement->>'expected_content_sha256' is null
    or placement->>'expected_content_sha256' !~ '^[a-f0-9]{64}$'
    or (r.content_hash is not null and r.content_hash is distinct from placement->>'expected_content_sha256')
    or (r.bytes is not null and r.bytes>0 and r.bytes is distinct from n) then
    raise exception 'Admitted brand placement/size/hash required' using errcode='42501';
  end if;
  return jsonb_build_object('revision',to_jsonb(r),'object_id',o.id,'object_version',o.version,
    'source_revision_sha256',encode(extensions.digest(convert_to(to_jsonb(r)::text,'UTF8'),'sha256'),'hex'),
    'expected_content_sha256',placement->>'expected_content_sha256','expected_bytes',n,
    'target_identity',tongs._storage_quarantine_identity(o));
end$$;

create function tongs.claim_storage_recovery_brand_inspection(p_run_id uuid,p_revision_id uuid,p_actor_id uuid,
  p_worker_id uuid,p_source_object_id uuid,p_source_version text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare context jsonb; admission jsonb;
begin
  perform tongs._require_pricing_service_role();
  perform 1 from tongs.storage_recovery_runs where run_id=p_run_id for update;
  if not found then raise exception 'Recovery run required' using errcode='42501';end if;
  perform 1 from tongs.native_media_gate where id for update;
  if not found then raise exception 'Native admission unavailable' using errcode='42501';end if;
  context:=tongs._storage_recovery_brand_context(p_run_id,p_revision_id,p_actor_id,p_source_object_id,p_source_version);
  if exists(select 1 from tongs.storage_recovery_seals where run_id=p_run_id) then
    raise exception 'Recovery inspection collection is sealed' using errcode='42501';end if;
  delete from tongs.native_media_leases where expires_at<=clock_timestamp();
  if exists(select 1 from tongs.storage_recovery_brand_inspection_leases where run_id=p_run_id and revision_id=p_revision_id)
    or exists(select 1 from tongs.storage_recovery_brand_inspections where run_id=p_run_id and revision_id=p_revision_id) then
    return jsonb_build_object('acquired',false);
  end if;
  admission:=tongs.acquire_native_media_inspection(p_worker_id,(context->'revision'->>'workspace_id')::uuid,p_actor_id);
  if admission->>'acquired' is distinct from 'true' then return jsonb_build_object('acquired',false);end if;
  insert into tongs.storage_recovery_brand_inspection_leases
    (worker_id,run_id,revision_id,actor_id,source_object_id,source_version,target_object_id,target_version,
      expected_content_sha256,expected_bytes,source_revision_sha256)
    values(p_worker_id,p_run_id,p_revision_id,p_actor_id,p_source_object_id,p_source_version,
      (context->>'object_id')::uuid,context->>'object_version',context->>'expected_content_sha256',
      (context->>'expected_bytes')::bigint,context->>'source_revision_sha256');
  return jsonb_build_object('acquired',true,'context',context);
end$$;

create function tongs.recheck_storage_recovery_brand_inspection(p_run_id uuid,p_revision_id uuid,p_actor_id uuid,
  p_worker_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare lease tongs.storage_recovery_brand_inspection_leases; context jsonb;
begin
  perform tongs._require_pricing_service_role();
  perform 1 from tongs.storage_recovery_runs where run_id=p_run_id for update;
  if not found then raise exception 'Recovery run required' using errcode='42501';end if;
  perform 1 from tongs.native_media_gate where id for update;
  if not found then raise exception 'Native admission unavailable' using errcode='42501';end if;
  select b.* into lease from tongs.storage_recovery_brand_inspection_leases b
    join tongs.native_media_leases l using(worker_id)
    where b.worker_id=p_worker_id and b.run_id=p_run_id and b.revision_id=p_revision_id
      and b.actor_id=p_actor_id and l.actor_id=p_actor_id and l.expires_at>clock_timestamp()
    for update of b,l;
  if not found then raise exception 'Current recovery inspection lease required' using errcode='42501';end if;
  context:=tongs._storage_recovery_brand_context(p_run_id,p_revision_id,p_actor_id,lease.source_object_id,lease.source_version);
  if lease.target_object_id is distinct from (context->>'object_id')::uuid
    or lease.target_version is distinct from context->>'object_version'
    or lease.expected_content_sha256 is distinct from context->>'expected_content_sha256'
    or lease.expected_bytes is distinct from (context->>'expected_bytes')::bigint
    or lease.source_revision_sha256 is distinct from context->>'source_revision_sha256'
    or not exists(select 1 from tongs.native_media_leases l where l.worker_id=p_worker_id
      and l.workspace_id=(context->'revision'->>'workspace_id')::uuid and l.actor_id=p_actor_id
      and l.expires_at>clock_timestamp()) then
    raise exception 'Recovery inspection generation/authority changed' using errcode='42501';
  end if;
  return context;
end$$;

create function tongs._guard_storage_recovery_brand_inspection_receipt() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare context jsonb; lease tongs.storage_recovery_brand_inspection_leases;
begin
  perform 1 from tongs.storage_recovery_runs where run_id=new.run_id for update;
  if not found or exists(select 1 from tongs.storage_recovery_seals where run_id=new.run_id) then
    raise exception 'Recovery receipt collection is closed' using errcode='42501';end if;
  context:=tongs.recheck_storage_recovery_brand_inspection(new.run_id,new.revision_id,new.actor_id,new.worker_id);
  select * into strict lease from tongs.storage_recovery_brand_inspection_leases where worker_id=new.worker_id;
  if new.source_object_id is distinct from lease.source_object_id
    or new.source_version is distinct from lease.source_version
    or new.target_object_id is distinct from (context->>'object_id')::uuid
    or new.target_version is distinct from context->>'object_version'
    or new.source_revision_sha256 is distinct from context->>'source_revision_sha256'
    or new.content_sha256 is distinct from context->>'expected_content_sha256'
    or new.bytes is distinct from (context->>'expected_bytes')::bigint
    or new.target_identity is distinct from context->'target_identity' then
    raise exception 'Recovery inspection readback mismatch' using errcode='42501';end if;
  if context->'revision'->>'inspection_verified_at' is not null and (
    new.width is distinct from (context->'revision'->>'width')::integer
    or new.height is distinct from (context->'revision'->>'height')::integer
    or new.duration_ms is distinct from (context->'revision'->>'duration_ms')::bigint
    or new.has_audio is distinct from (context->'revision'->>'has_audio')::boolean) then
    raise exception 'Original trusted inspection cannot be rewritten' using errcode='42501';end if;
  return new;
end$$;
create trigger recovery_brand_receipt_verified before insert on tongs.storage_recovery_brand_inspections
for each row execute function tongs._guard_storage_recovery_brand_inspection_receipt();

create function tongs.complete_storage_recovery_brand_inspection(p_run_id uuid,p_revision_id uuid,p_actor_id uuid,
  p_worker_id uuid,p_object_id uuid,p_object_version text,p_content_sha256 text,p_bytes bigint,
  p_width integer,p_height integer,p_duration_ms bigint,p_has_audio boolean,p_native_sandbox_receipt_sha256 text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare context jsonb; lease tongs.storage_recovery_brand_inspection_leases;
begin
  context:=tongs.recheck_storage_recovery_brand_inspection(p_run_id,p_revision_id,p_actor_id,p_worker_id);
  select * into strict lease from tongs.storage_recovery_brand_inspection_leases where worker_id=p_worker_id;
  insert into tongs.storage_recovery_brand_inspections
    (run_id,revision_id,actor_id,worker_id,source_object_id,source_version,source_revision_sha256,
      target_object_id,target_version,content_sha256,bytes,width,height,duration_ms,has_audio,
      native_sandbox_receipt_sha256,target_identity)
    values(p_run_id,p_revision_id,p_actor_id,p_worker_id,lease.source_object_id,lease.source_version,
      context->>'source_revision_sha256',p_object_id,p_object_version,p_content_sha256,p_bytes,
      p_width,p_height,p_duration_ms,p_has_audio,p_native_sandbox_receipt_sha256,context->'target_identity');
  perform tongs.release_native_media_inspection(p_worker_id);
  return jsonb_build_object('recovery_inspection_recorded',true,'original_attestation_unchanged',true);
end$$;

create function tongs.release_storage_recovery_brand_inspection(p_run_id uuid,p_revision_id uuid,p_actor_id uuid,
  p_worker_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$begin
  perform tongs._require_pricing_service_role();
  perform 1 from tongs.storage_recovery_runs where run_id=p_run_id for update;
  if not found then raise exception 'Recovery run required' using errcode='42501';end if;
  perform 1 from tongs.native_media_gate where id for update;
  if exists(select 1 from tongs.storage_recovery_brand_inspection_leases b
    join tongs.native_media_leases l using(worker_id) where b.worker_id=p_worker_id
      and b.run_id=p_run_id and b.revision_id=p_revision_id and b.actor_id=p_actor_id and l.actor_id=p_actor_id) then
    perform tongs.release_native_media_inspection(p_worker_id);
  end if;
end$$;

-- Proposed private readiness hook. A future reviewed _brand_video_references_valid
-- successor may call this only alongside all original profile/revision/tenant
-- checks. It never creates state='ready', edits inspection FKs, or ignores a
-- changed live generation. Before sealing it always returns false.
create function tongs._storage_recovery_brand_revision_current(p_revision_id uuid,p_current storage.objects) returns boolean
language plpgsql stable security definer set search_path=pg_catalog as $$
declare receipt tongs.storage_recovery_brand_inspections; r tongs.brand_asset_revisions; placement jsonb;
begin
  select i.* into receipt from tongs.storage_recovery_brand_inspections i
    join tongs.storage_recovery_seals s on s.run_id=i.run_id
    where i.revision_id=p_revision_id and i.target_object_id=p_current.id and i.target_version=p_current.version;
  if not found then return false;end if;
  select * into r from tongs.brand_asset_revisions where id=p_revision_id;
  if not found or r.state<>'ready' or not tongs._brand_requires_video(r.role,r.mime_type)
    or r.storage_bucket<>p_current.bucket_id or r.storage_key<>p_current.name
    or encode(extensions.digest(convert_to(to_jsonb(r)::text,'UTF8'),'sha256'),'hex')<>receipt.source_revision_sha256
    or tongs._storage_quarantine_identity(p_current) is distinct from receipt.target_identity then return false;end if;
  if not exists(select 1 from tongs.storage_recovery_generations g where g.run_id=receipt.run_id
    and g.source_object_id=receipt.source_object_id and g.source_version is not distinct from receipt.source_version
    and g.target_object_id=p_current.id and g.target_version=p_current.version
    and g.source_disposition in ('ordinary','historical-approved') and g.target_disposition='live') then return false;end if;
  placement:=tongs._storage_recovery_current_placement(receipt.run_id,receipt.source_object_id,receipt.source_version,p_current);
  return placement is not null and placement->>'expected_content_sha256'=receipt.content_sha256
    and (placement->>'expected_bytes')::bigint=receipt.bytes;
end$$;

-- Actual proposed trigger successors. Only the private one-shot candidate
-- permits initial COPY transport without pretending H444 had CAS receipts.
-- Every ordinary path below retains its existing live-token preconditions,
-- transactional registry publication and immutable operation receipt.
create or replace function tongs._publish_workpiece_manifest() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare proof jsonb; wp uuid; expected text; writer jsonb;
begin
 if new.bucket_id<>'forge-workpieces' or new.name !~ '^workpieces/[0-9a-f-]{36}/manifest[.]json$' then
  if tg_op='UPDATE' and old.bucket_id='forge-workpieces' and old.name ~ '^workpieces/[0-9a-f-]{36}/manifest[.]json$' then
   raise exception 'manifest binding cannot be moved' using errcode='PF003';end if;
  return new;
 end if;
 if tg_op='UPDATE' then
  if tongs._storage_recovery_candidate_allowed(old,new) then return new;end if;
 end if;
 if tg_op='UPDATE' and new.bucket_id=old.bucket_id and new.name=old.name
  and new.version is not distinct from old.version and new.metadata is not distinct from old.metadata
  and new.user_metadata is not distinct from old.user_metadata then return new;end if;
 if tg_op='UPDATE' and new.bucket_id=old.bucket_id and new.name=old.name
  and new.metadata is not distinct from old.metadata and new.user_metadata is not distinct from old.user_metadata then return new;end if;
 if new.metadata->>'size' is null then return new;end if;
 if auth.role() is distinct from 'service_role' then raise exception 'manifest service authority required' using errcode='42501';end if;
 proof:=new.user_metadata->'forge_manifest_publication';expected:=proof->>'expected_version';writer:=proof->'written_by';
 if proof is null or proof->>'protocol' is distinct from 'forge.manifest-cas.v1'
  or not (proof ? 'expected_version') or proof->>'sha256' is null or proof->>'sha256' !~ '^[a-f0-9]{64}$'
  or proof->>'operation_id' is null or proof->>'operation_id' !~ '^[0-9a-f-]{36}$'
  or nullif(writer->>'tool','') is null or nullif(writer->>'tool_version','') is null or nullif(writer->>'lane','') is null
  or nullif(new.version,'') is null then raise exception 'manifest version precondition required' using errcode='PF003';end if;
 if (tg_op='INSERT' and expected is not null)
  or (tg_op='UPDATE' and (expected is null or old.version is distinct from expected
   or old.bucket_id<>new.bucket_id or old.name<>new.name)) then raise exception 'manifest version conflict' using errcode='PF003';end if;
 wp:=split_part(new.name,'/',2)::uuid;
 insert into tongs.workpiece_files(workpiece_id,path,file_type,content_type,bytes,hash_algo,hash_value,
  storage_bucket,storage_key,written_by_tool,written_by_tool_version,written_by_lane)
 values(wp,'manifest.json','manifest','application/json',(new.metadata->>'size')::bigint,'sha256',proof->>'sha256',
  new.bucket_id,new.name,writer->>'tool',writer->>'tool_version',writer->>'lane')
 on conflict(workpiece_id,path) do update set file_type=excluded.file_type,content_type=excluded.content_type,
  bytes=excluded.bytes,hash_algo=excluded.hash_algo,hash_value=excluded.hash_value,storage_bucket=excluded.storage_bucket,
  storage_key=excluded.storage_key,written_by_tool=excluded.written_by_tool,
  written_by_tool_version=excluded.written_by_tool_version,written_by_lane=excluded.written_by_lane;
 insert into tongs.workpiece_manifest_publications(operation_id,workpiece_id,object_id,provider_version,previous_version,content_sha256,bytes)
 values((proof->>'operation_id')::uuid,wp,new.id,new.version,expected,proof->>'sha256',(new.metadata->>'size')::bigint);
 return new;
end$$;

create or replace function tongs._verify_workpiece_manifest_publication() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare o storage.objects;
begin
 if new.bucket_id<>'forge-workpieces' or new.name !~ '^workpieces/[0-9a-f-]{36}/manifest[.]json$' then return new;end if;
 if tg_op='UPDATE' and new.version is not distinct from old.version
  and new.metadata is not distinct from old.metadata and new.user_metadata is not distinct from old.user_metadata
  and new.name=old.name and new.bucket_id=old.bucket_id then return new;end if;
 select * into o from storage.objects where id=new.id;
 if not found then return new;end if;
 if tg_op='UPDATE' then
  -- Non-serving candidate transport only; the same transaction's deferred
  -- control trigger consumes the intent and captures the actual final tuple.
  -- This is NOT a publication receipt or a passed delivery obligation.
  if tongs._storage_recovery_candidate_allowed(old,o) then return new;end if;
 end if;
 if tongs._storage_recovery_manifest_receipt_matches(o) then return new;end if;
 if not exists(select 1 from tongs.workpiece_manifest_publications p where p.object_id=o.id and p.provider_version=o.version
  and p.operation_id::text=o.user_metadata->'forge_manifest_publication'->>'operation_id'
  and p.content_sha256=o.user_metadata->'forge_manifest_publication'->>'sha256'
  and p.bytes=(o.metadata->>'size')::bigint) then raise exception 'manifest publication incomplete' using errcode='PF003';end if;
 return new;
end$$;

-- No change to read_workpiece_manifest_version or _guard_manifest_registry_identity:
-- readers still get the actual target token; later ordinary publication still
-- writes its own CAS metadata and registry/operation receipt atomically.

create or replace function tongs.guard_inspected_brand_object() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$begin
 if tg_op='UPDATE' then
  if tongs._storage_recovery_candidate_allowed(old,new) then return new;end if;
 end if;
 if tg_op='INSERT' then
  if exists(select 1 from tongs.brand_asset_revisions r where r.inspection_object_id is not null and r.storage_bucket=new.bucket_id and r.storage_key=new.name)
   or exists(select 1 from tongs.storage_recovery_brand_inspections i join tongs.brand_asset_revisions r on r.id=i.revision_id
    where r.storage_bucket=new.bucket_id and r.storage_key=new.name) then
   raise exception 'Inspected brand object is immutable' using errcode='42501';end if;return new;
 end if;
 if exists(select 1 from tongs.brand_asset_revisions r where r.inspection_object_id=old.id or (r.inspection_object_id is not null and r.storage_bucket=old.bucket_id and r.storage_key=old.name))
  or exists(select 1 from tongs.storage_recovery_brand_inspections i join tongs.brand_asset_revisions r on r.id=i.revision_id
    where i.target_object_id=old.id or (r.storage_bucket=old.bucket_id and r.storage_key=old.name)) then
  if tg_op='DELETE' then raise exception 'Inspected brand object is immutable' using errcode='42501';end if;
  if (to_jsonb(new)-'last_accessed_at') is distinct from (to_jsonb(old)-'last_accessed_at') then
   raise exception 'Inspected brand object is immutable' using errcode='42501';end if;
 end if;
 if tg_op='UPDATE' and exists(select 1 from tongs.brand_asset_revisions r where r.inspection_object_id is not null and r.inspection_object_id<>new.id and r.storage_bucket=new.bucket_id and r.storage_key=new.name) then
  raise exception 'Cannot replace an inspected brand object' using errcode='42501';end if;
 if tg_op='DELETE' then return old;end if;return new;
end$$;

create or replace function tongs._brand_video_references_valid(p_rules jsonb,p_workspace_id uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select not exists(select 1 from jsonb_each_text(coalesce(p_rules->'asset_revision_ids','{}'::jsonb)) x
  where x.key in ('video_intro','video_outro') and not exists(
   select 1 from tongs.brand_asset_revisions r
    join tongs.brand_assets a on a.id=r.asset_id and a.workspace_id=r.workspace_id and a.role=r.role
    join storage.objects o on o.bucket_id=r.storage_bucket and o.name=r.storage_key
   where r.id=x.value::uuid and r.workspace_id=p_workspace_id and r.role=x.key and r.state='ready'
    and ((o.id=r.inspection_object_id and o.version=r.inspection_object_version
      and r.inspection_verified_at is not null and r.width>0 and r.height>0 and r.duration_ms>=0 and r.has_audio is not null
      and (o.metadata->>'size')::bigint=r.bytes)
     or tongs._storage_recovery_brand_revision_current(r.id,o))));
$$;

-- Current checked public helper retains its existing ACL and every original
-- workspace/profile/revision/content/validation clause. Its video predicate is
-- the only intentionally extended dependency, through the sealed private hook.
create or replace function tongs.brand_revision_is_bindable(p_workspace_id uuid,p_profile_id uuid,p_revision_id uuid)
returns boolean language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if coalesce(auth.role(),'')='service_role' then
  perform tongs._require_pricing_service_role();
 else
  perform tongs.assert_workspace_role(p_workspace_id,'viewer');
 end if;
 return exists(select 1 from tongs.brand_profile_revisions r join tongs.brand_profiles p on p.id=r.profile_id and p.workspace_id=r.workspace_id
  where tongs._brand_video_references_valid(r.rules_json,r.workspace_id) and r.id=p_revision_id and r.workspace_id=p_workspace_id and r.profile_id=p_profile_id and p.archived_at is null
   and r.state='committed' and r.eligible_for_new_use and r.verified_at is not null and r.content_hash=tongs.brand_rules_hash(r.rules_json)
   and cardinality(tongs.brand_rule_errors(r.rules_json))=0 and coalesce((r.validation_json->>'valid')::boolean,false)
   and not exists(select 1 from jsonb_each_text(coalesce(r.rules_json->'asset_revision_ids','{}'::jsonb)) x
    left join tongs.brand_asset_revisions ar on ar.id=x.value::uuid where ar.id is null or ar.workspace_id<>p_workspace_id or ar.state<>'ready'));
end$$;

do $lock_down$ declare n text; signature text;begin
  foreach n in array array['storage_recovery_manifest_receipts','storage_recovery_brand_inspection_leases','storage_recovery_brand_inspections'] loop
    execute format('alter table tongs.%I owner to postgres',n);
    execute format('alter table tongs.%I enable row level security',n);
    execute format('alter table tongs.%I force row level security',n);
    execute format('revoke all on table tongs.%I from public,anon,authenticated,service_role',n);
  end loop;
  foreach n in array array['storage_recovery_manifest_receipts','storage_recovery_brand_inspections'] loop
    execute format('create trigger immutable_recovery_evidence before update or delete on tongs.%I for each row execute function tongs._deny_storage_recovery_evidence_mutation()',n);
    execute format('create trigger immutable_recovery_evidence_truncate before truncate on tongs.%I for each statement execute function tongs._deny_storage_recovery_evidence_mutation()',n);
  end loop;
  foreach signature in array array[
    '_guard_storage_recovery_manifest_receipt()',
    '_storage_recovery_manifest_receipt_matches(storage.objects)',
    '_storage_recovery_brand_context(uuid,uuid,uuid,uuid,text)',
    'claim_storage_recovery_brand_inspection(uuid,uuid,uuid,uuid,uuid,text)',
    'recheck_storage_recovery_brand_inspection(uuid,uuid,uuid,uuid)',
    '_guard_storage_recovery_brand_inspection_receipt()',
    'complete_storage_recovery_brand_inspection(uuid,uuid,uuid,uuid,uuid,text,text,bigint,integer,integer,bigint,boolean,text)',
    'release_storage_recovery_brand_inspection(uuid,uuid,uuid,uuid)',
    '_storage_recovery_brand_revision_current(uuid,storage.objects)',
    '_publish_workpiece_manifest()',
    '_verify_workpiece_manifest_publication()',
    'guard_inspected_brand_object()',
    '_brand_video_references_valid(jsonb,uuid)'
  ] loop
    execute 'alter function tongs.'||signature||' owner to postgres';
    execute 'revoke all on function tongs.'||signature||' from public,anon,authenticated,service_role';
  end loop;
end $lock_down$;

alter function tongs.brand_revision_is_bindable(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs.brand_revision_is_bindable(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.brand_revision_is_bindable(uuid,uuid,uuid) to authenticated,service_role;

-- No new caller grants, seeded proof, altered old receipt/attestation, CAS translation,
-- native admission/sandbox changes or ACTIVE guard replacement occur here.
-- Runtime hook adoption, real native receipts, SQL behavior/concurrency/cleanup
-- proof and complete catalog/ACL successor review remain execution gates.
commit;
