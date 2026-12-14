-- H444-ER-1 authoritative source-disposition successor: REVIEW DRAFT ONLY.
-- Separate from the immutable 2205f33d drafts. Never run as an active migration.
-- No source authority, historical approval, evidence or ordinary caller grant
-- is created. This successor requires independent compilation/native review.
begin;
do $draft_only$ begin
  raise exception 'H444-ER-1 DISPOSITION SUCCESSOR DRAFT ONLY: application is not authorized';
end $draft_only$;

do $dependencies$ begin
 if to_regclass('tongs.storage_recovery_generations') is null
 or to_regclass('tongs.storage_recovery_seals') is null
 or to_regclass('tongs.storage_quarantine_objects') is null
 or to_regclass('tongs.storage_quarantine_deletions') is null
 or to_regclass('tongs.storage_historical_objects') is null
 or to_regclass('tongs.storage_historical_observations') is null
 or to_regclass('tongs.storage_historical_approvals') is null
 or to_regclass('tongs.storage_historical_retirements') is null
 or to_regclass('tongs.storage_historical_revocations') is null
 or to_regprocedure('tongs._storage_recovery_brand_context(uuid,uuid,uuid,uuid,text)') is null
 or to_regprocedure('tongs._storage_recovery_brand_revision_current(uuid,storage.objects)') is null then
  raise exception 'Complete reviewed recovery/media and original authority predecessors required';
 end if;
end $dependencies$;

-- A caller-written enum is an assertion to validate, never authority. Original
-- quarantine applies by pinned ID OR bucket/path; history applies to the exact
-- historical generation. Ordinary later generations do not inherit an old
-- accounting approval merely because an object ID is reused.
create function tongs._storage_recovery_authoritative_disposition(
 p_source_identity jsonb,p_bucket text,p_key text
) returns text language plpgsql stable security definer set search_path=pg_catalog as $$
declare source_id uuid; path_hash text; q tongs.storage_quarantine_objects;
 h tongs.storage_historical_objects; observation tongs.storage_historical_observations;
 approval tongs.storage_historical_approvals; retirement tongs.storage_historical_retirements;
 owner_id uuid; q_count bigint;
begin
 if (jsonb_typeof(p_source_identity)='object'
   and p_source_identity ?& array['object_id','bucket','path_sha256','version','byte_size','metadata_sha256','created_at','updated_at','owner','owner_id','user_metadata']
   and p_source_identity->>'object_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   and p_source_identity->>'bucket'=p_bucket and p_bucket is not null and p_key is not null) is not true then
  raise exception 'Complete original source identity required' using errcode='23514';
 end if;
 source_id:=(p_source_identity->>'object_id')::uuid;
 path_hash:=encode(extensions.digest(convert_to(p_key,'UTF8'),'sha256'),'hex');
 if p_source_identity->>'path_sha256' is distinct from path_hash then
  raise exception 'Original source path identity mismatch' using errcode='23514';
 end if;
 select count(*) into q_count from tongs.storage_quarantine_objects x
  where x.object_id=source_id or (x.bucket=p_bucket and x.path_sha256=path_hash);
 if q_count>1 then raise exception 'Conflicting quarantine identities require reconciliation' using errcode='23514';end if;
 select * into q from tongs.storage_quarantine_objects x
  where x.object_id=source_id or (x.bucket=p_bucket and x.path_sha256=path_hash);
 if found then
  if exists(select 1 from tongs.storage_quarantine_deletions d where d.object_id=q.object_id) then return 'deleted';end if;
  if q.object_id is distinct from source_id or q.identity is distinct from p_source_identity then
   raise exception 'Original quarantine identity conflict' using errcode='23514';
  end if;
  return 'quarantined';
 end if;
 select * into h from tongs.storage_historical_objects x where x.object_id=source_id;
 if found then
  select * into retirement from tongs.storage_historical_retirements x where x.object_id=h.object_id;
  if h.identity=(p_source_identity-'updated_at') then
   select * into observation from tongs.storage_historical_observations x where x.id=h.observation_id;
   select * into approval from tongs.storage_historical_approvals x where x.observation_id=h.observation_id;
   if observation.id is null or approval.observation_id is null
    or approval.manifest_sha256 is distinct from observation.manifest_sha256
    or observation.manifest_sha256 is distinct from encode(extensions.digest(convert_to(observation.manifest::text,'UTF8'),'sha256'),'hex')
    or observation.manifest->>'policy' is distinct from 'forge.storage-historical-accounting.v1'
    or jsonb_typeof(observation.manifest->'objects') is distinct from 'array'
    or not (observation.manifest->'objects' @> jsonb_build_array(h.identity)) then
    raise exception 'Original historical approval/provenance conflict' using errcode='23514';
   end if;
   if retirement.object_id is not null then
    if retirement.operation='DELETE' then return 'deleted';end if;
    return 'historical-retired';
   end if;
   if exists(select 1 from tongs.storage_historical_revocations x where x.observation_id=h.observation_id) then
    return 'historical-revoked';
   end if;
   return 'historical-approved';
  end if;
  -- A different current generation is ordinary only through normal ownership
  -- and admission. Its predecessor must actually have retired; revocation alone
  -- does not prove that a changed identity was a legitimate replacement.
  if retirement.object_id is null then
   raise exception 'Changed historical generation lacks original retirement' using errcode='23514';
  end if;
 end if;
 -- An observed but unapproved original generation stays unresolved. A later
 -- attribution or caller label cannot turn that old observation into approval.
 if exists(select 1 from tongs.storage_historical_observations x
   where jsonb_typeof(x.manifest->'objects')='array'
    and x.manifest->'objects' @> jsonb_build_array(p_source_identity-'updated_at')
    and not exists(select 1 from tongs.storage_historical_approvals a where a.observation_id=x.id)) then
  return 'unresolved';
 end if;
 select w.created_by into owner_id from tongs.workspaces w
  where w.id=tongs._storage_capacity_workspace(p_bucket,p_key);
 if owner_id is null then return 'unresolved';end if;
 return 'ordinary';
end$$;

create function tongs._assert_storage_recovery_source_disposition(g tongs.storage_recovery_generations)
returns void language plpgsql stable security definer set search_path=pg_catalog as $$
declare actual text;
begin
 if g.source_disposition='archived' or g.target_disposition='archived' then
  raise exception 'Archived provider-state authority requires separate reviewed proof' using errcode='23514';
 end if;
 actual:=tongs._storage_recovery_authoritative_disposition(g.source_identity,g.bucket_id,g.object_key);
 if g.source_disposition is distinct from actual then
  raise exception 'Recovery source disposition contradicts original authority' using errcode='23514';
 end if;
 if actual='deleted' and (g.target_disposition<>'absent' or g.body_required) then
  raise exception 'Deleted source cannot be materialized' using errcode='23514';
 end if;
end$$;

create function tongs._guard_storage_recovery_source_disposition_insert() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$begin
 perform 1 from tongs.storage_recovery_runs where run_id=new.run_id for update;
 if not found then raise exception 'Recovery run required' using errcode='23514';end if;
 perform tongs._assert_storage_recovery_source_disposition(new);
 return new;
end$$;
create trigger storage_recovery_disposition_insert before insert on tongs.storage_recovery_generations
for each row execute function tongs._guard_storage_recovery_source_disposition_insert();

create function tongs._guard_storage_recovery_source_disposition_seal() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare g tongs.storage_recovery_generations;
begin
 perform 1 from tongs.storage_recovery_runs where run_id=new.run_id for update;
 if not found then raise exception 'Recovery run required' using errcode='23514';end if;
 -- Existing revocation serializes against these same preserved object IDs.
 perform 1 from storage.objects o join tongs.storage_recovery_generations x on x.target_object_id=o.id
  where x.run_id=new.run_id order by o.id for share of o;
 for g in select * from tongs.storage_recovery_generations where run_id=new.run_id loop
  perform tongs._assert_storage_recovery_source_disposition(g);
 end loop;
 return new;
end$$;
create trigger storage_recovery_disposition_seal before insert on tongs.storage_recovery_seals
for each row execute function tongs._guard_storage_recovery_source_disposition_seal();

-- Runtime checks repeat original authority after a seal, so later revocation or
-- quarantine/deletion cannot be hidden by an old enum or immutable receipt.
create function tongs._storage_recovery_disposition_allows_brand(
 p_run_id uuid,p_source_object_id uuid,p_source_version text,p_current storage.objects
) returns boolean language plpgsql stable security definer set search_path=pg_catalog as $$
declare g tongs.storage_recovery_generations; actual text;
begin
 if not tongs._storage_recovery_run_bound(p_run_id) then return false;end if;
 select x.* into g from tongs.storage_recovery_generations x join storage.objects o on o.id=x.target_object_id
  where x.run_id=p_run_id and x.source_object_id=p_source_object_id
   and x.source_version is not distinct from p_source_version and x.target_disposition='live'
   and x.target_version=o.version and x.target_identity=tongs._storage_quarantine_identity(o)
   and to_jsonb(o)=to_jsonb(p_current);
 if not found then return false;end if;
 actual:=tongs._storage_recovery_authoritative_disposition(g.source_identity,g.bucket_id,g.object_key);
 return g.source_disposition=actual and actual in ('ordinary','historical-approved');
end$$;

-- The two existing private media helpers are replaced below without changing
-- actor/scope/admission, generation/receipt, lease or immutable source checks.
create or replace function tongs._storage_recovery_brand_context(p_run_id uuid,p_revision_id uuid,p_actor_id uuid,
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
  if not tongs._storage_recovery_disposition_allows_brand(p_run_id,p_source_object_id,p_source_version,o) then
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

create or replace function tongs._storage_recovery_brand_revision_current(p_revision_id uuid,p_current storage.objects) returns boolean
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
  if not tongs._storage_recovery_disposition_allows_brand(receipt.run_id,receipt.source_object_id,receipt.source_version,p_current) then
    return false;
  end if;
  placement:=tongs._storage_recovery_current_placement(receipt.run_id,receipt.source_object_id,receipt.source_version,p_current);
  return placement is not null and placement->>'expected_content_sha256'=receipt.content_sha256
    and (placement->>'expected_bytes')::bigint=receipt.bytes;
end$$;

do $lock_down$ declare signature text;begin
 foreach signature in array array[
  '_storage_recovery_authoritative_disposition(jsonb,text,text)',
  '_assert_storage_recovery_source_disposition(tongs.storage_recovery_generations)',
  '_guard_storage_recovery_source_disposition_insert()',
  '_guard_storage_recovery_source_disposition_seal()',
  '_storage_recovery_disposition_allows_brand(uuid,uuid,text,storage.objects)',
  '_storage_recovery_brand_context(uuid,uuid,uuid,uuid,text)',
  '_storage_recovery_brand_revision_current(uuid,storage.objects)'
 ] loop
  execute 'alter function tongs.'||signature||' owner to postgres';
  execute 'revoke all on function tongs.'||signature||' from public,anon,authenticated,service_role';
 end loop;
end $lock_down$;
-- No INSERT/UPDATE/DELETE of original authority, no new approval or grant.
-- Actual native negative-state and concurrency proof remains required.
commit;
