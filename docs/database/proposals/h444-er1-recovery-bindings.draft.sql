-- H444-ER-1 Revision 2: REVIEW DRAFT ONLY, NOT A MIGRATION.
-- No source snapshot or evidence is opened, seeded or reclassified here.
-- No execution/adoption approval exists. A reviewed successor must remove this
-- hard fence before any future migration can be proposed for execution.
begin;
do $draft_only$ begin
  raise exception 'H444-ER-1 DRAFT ONLY: application is not authorized';
end $draft_only$;

do $dependencies$ begin
  if to_regclass('forge_meta.database_lineage') is null
    or to_regclass('storage.objects') is null
    or to_regprocedure('tongs._storage_quarantine_identity(storage.objects)') is null
    or to_regprocedure('extensions.digest(bytea,text)') is null then
    raise exception 'Reviewed lineage/Storage/identity/hash predecessors required';
  end if;
end $dependencies$;

-- Canonical recovery evidence belongs in Tongs, not a caller flag, Storage
-- user_metadata or a local cache. Only a separately approved private operator
-- transaction may eventually append these rows. There is intentionally no
-- application/service-role insert RPC and no grant to application identities.
create table tongs.storage_recovery_snapshots (
  snapshot_id uuid primary key,
  source_project_ref text not null check (source_project_ref ~ '^[a-z]{20}$'),
  source_snapshot_ref text not null check (length(source_snapshot_ref) between 1 and 200),
  accepted_ciphertext_sha256 text not null check (accepted_ciphertext_sha256 ~ '^[a-f0-9]{64}$'),
  accepted_review_sha256 text not null check (accepted_review_sha256 ~ '^[a-f0-9]{64}$'),
  accepted_closeout_sha256 text not null check (accepted_closeout_sha256 ~ '^[a-f0-9]{64}$'),
  original_inventory_sha256 text not null check (original_inventory_sha256 ~ '^[a-f0-9]{64}$'),
  original_financial_sha256 text not null check (original_financial_sha256 ~ '^[a-f0-9]{64}$'),
  original_canonical_references_sha256 text not null check (original_canonical_references_sha256 ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default clock_timestamp(),
  unique(source_project_ref, source_snapshot_ref)
);

create table tongs.storage_recovery_runs (
  run_id uuid primary key,
  snapshot_id uuid not null references tongs.storage_recovery_snapshots(snapshot_id),
  target_id uuid not null unique,
  target_kind text not null check (target_kind = 'isolated-local'),
  lineage text not null check (lineage in ('historical-v1','baseline-v1')),
  privilege_lane text not null check (privilege_lane in ('permissive','restrictive')),
  target_binding_sha256 text not null check (target_binding_sha256 ~ '^[a-f0-9]{64}$'),
  isolation_receipt_sha256 text not null check (isolation_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  owner_execution_authorization_sha256 text not null check (owner_execution_authorization_sha256 ~ '^[a-f0-9]{64}$'),
  independent_package_review_sha256 text not null check (independent_package_review_sha256 ~ '^[a-f0-9]{64}$'),
  handling_reuse_decision_sha256 text not null check (handling_reuse_decision_sha256 ~ '^[a-f0-9]{64}$'),
  migration_manifest_sha256 text not null check (migration_manifest_sha256 ~ '^[a-f0-9]{64}$'),
  final_tail_version text not null check (final_tail_version ~ '^[0-9]{14}$'),
  expected_generation_count integer not null check (expected_generation_count > 0),
  expected_body_count integer not null check (expected_body_count = 475),
  expected_body_bytes bigint not null check (expected_body_bytes = 447475),
  recorded_at timestamptz not null default clock_timestamp(),
  unique(snapshot_id, target_id, lineage, privilege_lane)
);

create table tongs.storage_recovery_generations (
  run_id uuid not null references tongs.storage_recovery_runs(run_id),
  source_object_id uuid not null,
  source_version text,
  source_identity jsonb not null check (jsonb_typeof(source_identity) = 'object'),
  source_disposition text not null check (source_disposition in
    ('ordinary','unresolved','quarantined','historical-approved','historical-retired','historical-revoked','deleted','archived')),
  source_disposition_evidence_sha256 text not null check (source_disposition_evidence_sha256 ~ '^[a-f0-9]{64}$'),
  canonical_references_sha256 text not null check (canonical_references_sha256 ~ '^[a-f0-9]{64}$'),
  bucket_id text not null check (length(bucket_id) > 0),
  object_key text not null check (length(object_key) > 0),
  body_required boolean not null,
  body_sha256 text,
  body_bytes bigint,
  target_disposition text not null check (target_disposition in ('live','archived','absent')),
  target_object_id uuid,
  target_version text,
  target_identity jsonb,
  source_raw_metadata_sha256 text not null check (source_raw_metadata_sha256 ~ '^[a-f0-9]{64}$'),
  target_raw_metadata_sha256 text,
  field_difference_receipt_sha256 text not null check (field_difference_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  http_readback_receipt_sha256 text,
  recorded_at timestamptz not null default clock_timestamp(),
  unique nulls not distinct(run_id, source_object_id, source_version),
  unique(run_id, target_object_id, target_version), -- NULL absent placements have no target generation.
  check ((source_identity->>'object_id' = source_object_id::text) is true),
  check (source_identity ?& array['object_id','bucket','path_sha256','version','byte_size','metadata_sha256','created_at','updated_at','owner','owner_id','user_metadata']),
  check ((source_identity->>'version') is not distinct from source_version),
  check ((source_identity->>'bucket' = bucket_id) is true),
  check ((source_identity->>'path_sha256' = encode(extensions.digest(convert_to(object_key,'UTF8'),'sha256'),'hex')) is true),
  check ((not body_required or (body_sha256 ~ '^[a-f0-9]{64}$' and body_bytes >= 0
    and source_identity->>'byte_size' ~ '^[0-9]{1,18}$'
    and (source_identity->>'byte_size')::numeric = body_bytes)) is true),
  check ((body_sha256 is null) = (body_bytes is null)),
  check (body_sha256 is null or (body_sha256 ~ '^[a-f0-9]{64}$' and body_bytes >= 0)),
  check (not body_required or target_disposition <> 'absent'),
  check ((target_disposition = 'absent' or (
    target_object_id = source_object_id -- Changed provider IDs need a separate reviewed FK design.
    and nullif(target_version,'') is not null
    and jsonb_typeof(target_identity) = 'object'
    and target_identity ?& array['object_id','bucket','path_sha256','version','byte_size','metadata_sha256','created_at','updated_at','owner','owner_id','user_metadata']
    and target_identity->>'object_id' = target_object_id::text
    and target_identity->>'version' = target_version
    and target_identity->>'bucket' = bucket_id
    and target_identity->>'path_sha256' = source_identity->>'path_sha256'
    and target_identity->'owner' is not distinct from source_identity->'owner'
    and target_identity->'owner_id' is not distinct from source_identity->'owner_id'
    and target_identity->'user_metadata' is not distinct from source_identity->'user_metadata'
    and target_identity->'byte_size' is not distinct from source_identity->'byte_size'
    and target_raw_metadata_sha256 ~ '^[a-f0-9]{64}$'
    and http_readback_receipt_sha256 ~ '^[a-f0-9]{64}$')) is true),
  check (source_disposition <> 'deleted' or target_disposition = 'absent'),
  check (target_disposition <> 'absent' or
    (target_object_id is null and target_version is null and target_identity is null and target_raw_metadata_sha256 is null))
);

-- A seal is append-only and is not an assertion that its supplied hashes have
-- cryptographic authenticity. The approved private import/review protocol must
-- authenticate the inputs before insertion. Ordinary caller claims cannot seal.
create table tongs.storage_recovery_seals (
  run_id uuid primary key references tongs.storage_recovery_runs(run_id),
  reconciliation_receipt_sha256 text not null check (reconciliation_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  cold_start_receipt_sha256 text not null check (cold_start_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  frozen_evidence_receipt_sha256 text not null check (frozen_evidence_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  financial_parity_receipt_sha256 text not null check (financial_parity_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  tenant_quarantine_receipt_sha256 text not null check (tenant_quarantine_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  concurrency_receipt_sha256 text not null check (concurrency_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  brand_inspection_receipt_sha256 text not null check (brand_inspection_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  independent_completion_review_sha256 text not null check (independent_completion_review_sha256 ~ '^[a-f0-9]{64}$'),
  sealed_at timestamptz not null default clock_timestamp()
);

create function tongs._deny_storage_recovery_evidence_mutation() returns trigger
language plpgsql set search_path=pg_catalog as $$begin
  raise exception 'Storage recovery evidence is immutable' using errcode='42501';
end$$;

create function tongs._guard_storage_recovery_generation_insert() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare r tongs.storage_recovery_runs;
begin
  select * into strict r from tongs.storage_recovery_runs where run_id=new.run_id for update;
  perform 1 from tongs.storage_recovery_snapshots where snapshot_id=r.snapshot_id for update;
  if exists(select 1 from tongs.storage_recovery_seals where run_id=new.run_id) then
    raise exception 'Sealed recovery inventory is closed' using errcode='42501';
  end if;
  if exists(select 1 from tongs.storage_recovery_generations g
    join tongs.storage_recovery_runs prior on prior.run_id=g.run_id
    where prior.snapshot_id=r.snapshot_id and g.source_object_id=new.source_object_id
      and g.source_version is not distinct from new.source_version
      and (g.source_identity is distinct from new.source_identity
        or g.source_disposition is distinct from new.source_disposition
        or g.source_disposition_evidence_sha256 is distinct from new.source_disposition_evidence_sha256
        or g.canonical_references_sha256 is distinct from new.canonical_references_sha256
        or g.body_required is distinct from new.body_required
        or g.body_sha256 is distinct from new.body_sha256
        or g.body_bytes is distinct from new.body_bytes
        or g.source_raw_metadata_sha256 is distinct from new.source_raw_metadata_sha256)) then
    raise exception 'Immutable source generation differs between recovery lanes' using errcode='23514';
  end if;
  return new;
end$$;
create trigger storage_recovery_inventory_open before insert on tongs.storage_recovery_generations
for each row execute function tongs._guard_storage_recovery_generation_insert();

create function tongs._guard_storage_recovery_seal() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare r tongs.storage_recovery_runs; n bigint; body_n bigint; bytes_n numeric; actual_lineage text;
begin
  select * into strict r from tongs.storage_recovery_runs where run_id=new.run_id for update;
  select lineage into strict actual_lineage from forge_meta.database_lineage where singleton;
  if actual_lineage is distinct from r.lineage then
    raise exception 'Recovery target lineage mismatch' using errcode='23514';
  end if;
  select count(*), count(*) filter(where body_required), coalesce(sum(body_bytes) filter(where body_required),0)
    into n,body_n,bytes_n from tongs.storage_recovery_generations where run_id=r.run_id;
  if n<>r.expected_generation_count or body_n<>r.expected_body_count or bytes_n<>r.expected_body_bytes then
    raise exception 'Recovery inventory incomplete' using errcode='23514';
  end if;
  perform o.id from storage.objects o join tongs.storage_recovery_generations g on g.target_object_id=o.id
    where g.run_id=r.run_id and g.target_disposition='live' for share of o;
  if exists(select 1 from tongs.storage_recovery_generations g
    left join storage.objects o on o.id=g.target_object_id
    where g.run_id=r.run_id and g.target_disposition='live'
      and (o.id is null or g.target_identity is distinct from tongs._storage_quarantine_identity(o)))
    or exists(select 1 from tongs.storage_recovery_generations g
      join storage.objects o on o.bucket_id=g.bucket_id and o.name=g.object_key
      where g.run_id=r.run_id and g.target_disposition='absent') then
    raise exception 'Recovery target placement changed' using errcode='23514';
  end if;
  return new;
end$$;
create trigger storage_recovery_seal_complete before insert on tongs.storage_recovery_seals
for each row execute function tongs._guard_storage_recovery_seal();

-- Deliberately narrow: exact current sealed placement only. This does not return
-- an original provider token, grant tenant access, establish accounting approval,
-- attest media inspection or authorize a write. No application role can call it.
create function tongs._storage_recovery_target_matches(
  p_run_id uuid,p_source_object_id uuid,p_source_version text,p_current storage.objects
) returns boolean language sql stable security definer set search_path=pg_catalog as $$
  select exists(
    select 1 from tongs.storage_recovery_generations g
    join tongs.storage_recovery_runs r on r.run_id=g.run_id
    join tongs.storage_recovery_seals s on s.run_id=r.run_id
    join forge_meta.database_lineage l on l.singleton and l.lineage=r.lineage
    join storage.objects o on o.id=g.target_object_id
    where g.run_id=p_run_id and g.source_object_id=p_source_object_id
      and g.source_version is not distinct from p_source_version
      and g.target_disposition='live'
      and o.id=p_current.id and o.version=p_current.version
      and g.target_version=o.version and g.bucket_id=o.bucket_id and g.object_key=o.name
      and g.target_identity=tongs._storage_quarantine_identity(o)
      and g.target_identity=tongs._storage_quarantine_identity(p_current)
  )
$$;

do $lock_down$ declare n text; signature text; begin
  foreach n in array array['storage_recovery_snapshots','storage_recovery_runs','storage_recovery_generations','storage_recovery_seals'] loop
    execute format('alter table tongs.%I owner to postgres',n);
    execute format('alter table tongs.%I enable row level security',n);
    execute format('alter table tongs.%I force row level security',n);
    execute format('revoke all on table tongs.%I from public,anon,authenticated,service_role',n);
    execute format('create trigger immutable_evidence before update or delete on tongs.%I for each row execute function tongs._deny_storage_recovery_evidence_mutation()',n);
    execute format('create trigger immutable_evidence_truncate before truncate on tongs.%I for each statement execute function tongs._deny_storage_recovery_evidence_mutation()',n);
  end loop;
  foreach signature in array array[
    '_deny_storage_recovery_evidence_mutation()',
    '_guard_storage_recovery_generation_insert()',
    '_guard_storage_recovery_seal()',
    '_storage_recovery_target_matches(uuid,uuid,text,storage.objects)'
  ] loop
    execute 'alter function tongs.'||signature||' owner to postgres';
    execute 'revoke all on function tongs.'||signature||' from public,anon,authenticated,service_role';
  end loop;
end $lock_down$;

-- No policies, grants, source data, recovery authority, activation, credentials,
-- financial state or mutable bypass are created. Effective functions unchanged.
-- To become a real shared-tail migration this draft needs resolved cold-start,
-- source inventory/FK review, complete integration and native certification.
commit;
