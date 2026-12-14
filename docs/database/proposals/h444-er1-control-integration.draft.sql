-- H444-ER-1r2 REVIEW DRAFT ONLY. Not active tail SQL or execution authority.
-- Requires the separately reviewed bindings draft and lawful cold-start proof.
-- No authentic input is read, no rows are seeded and no source approval exists.
begin;
do $draft_only$ begin
  raise exception 'H444-ER-1 CONTROL DRAFT ONLY: application is not authorized';
end $draft_only$;

do $dependencies$ begin
 if to_regclass('tongs.storage_recovery_runs') is null
 or to_regclass('tongs.storage_recovery_seals') is null
 or to_regprocedure('tongs._storage_quarantine_identity(storage.objects)') is null
 or to_regprocedure('tongs._storage_historical_identity(storage.objects)') is null
 or to_regprocedure('tongs._enforce_storage_capacity()') is null then
   raise exception 'Reviewed recovery bindings/current Storage predecessors required';
 end if;
end $dependencies$;

-- This nonce is created only after actual target approval. It is not restored
-- from H444 and cannot be invented as a hosted project ref. External isolation
-- and approval receipts must be authenticated by the private operator program.
create table tongs.storage_recovery_local_target (
 singleton boolean primary key default true check(singleton),
 target_id uuid not null unique default gen_random_uuid(),
 postgres_system_identifier text not null check(postgres_system_identifier ~ '^[0-9]{1,20}$'),
 target_database name not null,
 storage_login name not null,
 migration_manifest_sha256 text not null check(migration_manifest_sha256 ~ '^[a-f0-9]{64}$'),
 final_tail_version text not null check(final_tail_version ~ '^[0-9]{14}$'),
 independent_package_review_sha256 text not null check(independent_package_review_sha256 ~ '^[a-f0-9]{64}$'),
 target_binding_sha256 text not null check(target_binding_sha256 ~ '^[a-f0-9]{64}$'),
 isolation_receipt_sha256 text not null check(isolation_receipt_sha256 ~ '^[a-f0-9]{64}$'),
 owner_execution_authorization_sha256 text not null check(owner_execution_authorization_sha256 ~ '^[a-f0-9]{64}$')
);
create table tongs.storage_recovery_run_phases (
 run_id uuid not null references tongs.storage_recovery_runs(run_id),
 phase text not null check(phase in('prepared','placement-open','candidate-staged','verified','closed')),
 receipt_sha256 text not null check(receipt_sha256 ~ '^[a-f0-9]{64}$'),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(run_id,phase)
);
create table tongs.storage_recovery_candidate_intents (
 intent_id uuid primary key,
 run_id uuid not null references tongs.storage_recovery_runs(run_id),
 source_object_id uuid not null,
 source_version text,
 source_identity jsonb not null check(jsonb_typeof(source_identity)='object'),
 bucket_id text not null,
 object_key text not null,
 expected_old_object_sha256 text not null check(expected_old_object_sha256 ~ '^[a-f0-9]{64}$'),
 permitted_new_metadata_sha256 text not null check(permitted_new_metadata_sha256 ~ '^[a-f0-9]{64}$'),
 permitted_metadata_policy text not null check(permitted_metadata_policy in('exact-sha256','last-modified-window-v1')),
 permitted_last_modified_null boolean not null default false,
 expected_content_sha256 text not null check(expected_content_sha256 ~ '^[a-f0-9]{64}$'),
 expected_bytes bigint not null check(expected_bytes>=0),
 authenticated_body_commitment_sha256 text not null check(authenticated_body_commitment_sha256 ~ '^[a-f0-9]{64}$'),
 field_difference_review_sha256 text not null check(field_difference_review_sha256 ~ '^[a-f0-9]{64}$'),
 window_authorization_sha256 text not null check(window_authorization_sha256 ~ '^[a-f0-9]{64}$'),
 valid_from timestamptz not null,
 valid_until timestamptz not null check(valid_until>valid_from and valid_until<=valid_from+interval '30 minutes'),
 unique nulls not distinct(run_id,source_object_id,source_version),
 unique(run_id,bucket_id,object_key),
 check((source_identity->>'object_id'=source_object_id::text) is true),
 check((source_identity->>'version') is not distinct from source_version),
 check((source_identity->>'bucket'=bucket_id) is true),
 check((source_identity->>'byte_size' ~ '^[0-9]{1,18}$'
   and (source_identity->>'byte_size')::numeric=expected_bytes) is true),
 check((source_identity->>'path_sha256'=encode(extensions.digest(convert_to(object_key,'UTF8'),'sha256'),'hex')) is true)
 ,check(permitted_metadata_policy<>'exact-sha256' or not permitted_last_modified_null)
);
create table tongs.storage_recovery_placements (
 intent_id uuid primary key references tongs.storage_recovery_candidate_intents(intent_id),
 run_id uuid not null references tongs.storage_recovery_runs(run_id),
 object_id uuid not null,
 provider_version text not null check(length(provider_version)>0),
 identity jsonb not null,
 raw_object_sha256 text not null check(raw_object_sha256 ~ '^[a-f0-9]{64}$'),
 expected_content_sha256 text not null check(expected_content_sha256 ~ '^[a-f0-9]{64}$'),
 expected_bytes bigint not null check(expected_bytes>=0),
 publication_kind text not null check(publication_kind in('template-metadata','unchanged-metadata-probe')),
 transaction_id text not null,
 recorded_at timestamptz not null default clock_timestamp(),
 unique(run_id,object_id,provider_version)
);
create table tongs.storage_recovery_attempts (
 run_id uuid primary key references tongs.storage_recovery_runs(run_id),
 attempt_id uuid not null unique,
 closed_intent_inventory_sha256 text not null check(closed_intent_inventory_sha256 ~ '^[a-f0-9]{64}$'),
 independently_reviewed_attempt_journal_sha256 text not null check(independently_reviewed_attempt_journal_sha256 ~ '^[a-f0-9]{64}$'),
 recorded_at timestamptz not null default clock_timestamp()
);

create function tongs._storage_recovery_run_bound(p_run_id uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from tongs.storage_recovery_runs r
 join tongs.storage_recovery_local_target t on t.singleton and t.target_id=r.target_id
   and t.postgres_system_identifier=(select system_identifier::text from pg_catalog.pg_control_system())
   and t.target_database=current_database()
   and t.target_binding_sha256=r.target_binding_sha256
   and t.isolation_receipt_sha256=r.isolation_receipt_sha256
   and t.owner_execution_authorization_sha256=r.owner_execution_authorization_sha256
   and t.migration_manifest_sha256=r.migration_manifest_sha256 and t.final_tail_version=r.final_tail_version
   and t.independent_package_review_sha256=r.independent_package_review_sha256
 join forge_meta.database_lineage l on l.singleton and l.lineage=r.lineage
 where r.run_id=p_run_id
 and (select max(version) from supabase_migrations.schema_migrations)=r.final_tail_version)
$$;

create function tongs._guard_storage_recovery_phase() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare phases constant text[]:=array['prepared','placement-open','candidate-staged','verified','closed']; prior integer;
begin
 perform 1 from tongs.storage_recovery_runs where run_id=new.run_id for update;
 if not found or not tongs._storage_recovery_run_bound(new.run_id) then
   raise exception 'Actual recovery target/run binding required' using errcode='42501'; end if;
 select count(*)::integer into prior from tongs.storage_recovery_run_phases where run_id=new.run_id;
 if prior>=cardinality(phases) or new.phase is distinct from phases[prior+1] then
   raise exception 'Recovery phase order conflict' using errcode='23514'; end if;
 if new.phase='candidate-staged' and exists(
   select 1 from tongs.storage_recovery_candidate_intents i left join tongs.storage_recovery_placements p on p.intent_id=i.intent_id
   where i.run_id=new.run_id and p.intent_id is null) then
   raise exception 'Incomplete candidate placements' using errcode='23514'; end if;
 if new.phase in('placement-open','candidate-staged') and
   (select count(*) from tongs.storage_recovery_candidate_intents where run_id=new.run_id)
   is distinct from (select expected_body_count from tongs.storage_recovery_runs where run_id=new.run_id) then
   raise exception 'Closed required-body intent set incomplete' using errcode='23514'; end if;
 if new.phase='placement-open' and not exists(select 1 from tongs.storage_recovery_attempts where run_id=new.run_id) then
   raise exception 'One independently journaled attempt required before Storage calls' using errcode='42501'; end if;
 return new;
end$$;
create trigger storage_recovery_phase_order before insert on tongs.storage_recovery_run_phases
for each row execute function tongs._guard_storage_recovery_phase();

create function tongs._guard_storage_recovery_intent() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare o storage.objects; r tongs.storage_recovery_runs;
begin
 select * into strict r from tongs.storage_recovery_runs where run_id=new.run_id for update;
 if not tongs._storage_recovery_run_bound(new.run_id)
 or not exists(select 1 from tongs.storage_recovery_run_phases where run_id=new.run_id and phase='prepared')
 or exists(select 1 from tongs.storage_recovery_run_phases where run_id=new.run_id and phase<>'prepared')
 or exists(select 1 from tongs.storage_recovery_seals where run_id=new.run_id)
 or exists(select 1 from tongs.storage_recovery_attempts where run_id=new.run_id)
 or (select count(*) from tongs.storage_recovery_candidate_intents where run_id=new.run_id)>=r.expected_body_count then
   raise exception 'Closed private recovery preparation required' using errcode='42501'; end if;
 select * into strict o from storage.objects where id=new.source_object_id for share;
 if o.bucket_id is distinct from new.bucket_id or o.name is distinct from new.object_key
 or o.version is distinct from new.source_version
 or new.source_identity is distinct from tongs._storage_quarantine_identity(o)
 or new.expected_old_object_sha256 is distinct from encode(extensions.digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex')
 or exists(select 1 from tongs.storage_quarantine_deletions where object_id=o.id) then
   raise exception 'Exact authentic predecessor/absence disposition required' using errcode='23514'; end if;
 return new;
end$$;
create trigger storage_recovery_intent_closed before insert on tongs.storage_recovery_candidate_intents
for each row execute function tongs._guard_storage_recovery_intent();

create function tongs._guard_storage_recovery_attempt() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare actual_digest text; count_n bigint; bytes_n numeric; r tongs.storage_recovery_runs;
begin
 select * into strict r from tongs.storage_recovery_runs where run_id=new.run_id for update;
 if not tongs._storage_recovery_run_bound(new.run_id)
 or not exists(select 1 from tongs.storage_recovery_run_phases where run_id=new.run_id and phase='prepared')
 or exists(select 1 from tongs.storage_recovery_run_phases where run_id=new.run_id and phase<>'prepared') then
   raise exception 'Attempt must be privately journaled before placement opens' using errcode='42501'; end if;
 select count(*),coalesce(sum(i.expected_bytes),0),
   encode(extensions.digest(convert_to(coalesce(jsonb_agg(to_jsonb(i) order by i.intent_id),'[]'::jsonb)::text,'UTF8'),'sha256'),'hex')
 into count_n,bytes_n,actual_digest from tongs.storage_recovery_candidate_intents i where run_id=new.run_id;
 if count_n<>r.expected_body_count or bytes_n<>r.expected_body_bytes
 or new.closed_intent_inventory_sha256 is distinct from actual_digest then
   raise exception 'Exact complete intent inventory must precede the attempt journal' using errcode='23514'; end if;
 return new;
end$$;
create trigger storage_recovery_attempt_before_calls before insert on tongs.storage_recovery_attempts
for each row execute function tongs._guard_storage_recovery_attempt();

-- Closed metadata template: exactly one named dynamic provider field may use
-- window semantics. All remaining metadata (including eTag, size, content type,
-- cache/header and unknown keys) stays in the exact reviewed projection digest.
-- This is a policy candidate, not proof v1.104.7 emits this particular shape.
create function tongs._storage_recovery_metadata_allowed(i tongs.storage_recovery_candidate_intents,p_metadata jsonb) returns boolean
language plpgsql immutable set search_path=pg_catalog as $$
declare projected jsonb; stamp timestamptz; value text;
begin
 if p_metadata is null or jsonb_typeof(p_metadata)<>'object' then return false; end if;
 projected:=p_metadata;
 if i.permitted_metadata_policy='last-modified-window-v1' then
  if not (p_metadata ? 'lastModified') then return false; end if;
  if p_metadata->'lastModified'='null'::jsonb then
   if not i.permitted_last_modified_null then return false; end if;
  else
   if jsonb_typeof(p_metadata->'lastModified')<>'string' then return false; end if;
   value:=p_metadata->>'lastModified';
   if value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?Z$' then return false; end if;
   stamp:=value::timestamptz;
   if stamp<i.valid_from or stamp>i.valid_until then return false; end if;
  end if;
  projected:=p_metadata-'lastModified';
 elsif i.permitted_metadata_policy<>'exact-sha256' then return false;
 end if;
 return encode(extensions.digest(convert_to(projected::text,'UTF8'),'sha256'),'hex')=i.permitted_new_metadata_sha256;
exception when invalid_datetime_format or datetime_field_overflow then return false;
end$$;

-- This is only a fenced isolated transport capability. It is NOT a historical
-- approval, final binding, customer-write exemption, body verification or Ready.
-- No token is predicted: the Storage-assigned nonempty token is observed later.
create function tongs._storage_recovery_candidate_allowed(p_old storage.objects,p_new storage.objects) returns boolean
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare i tongs.storage_recovery_candidate_intents; t tongs.storage_recovery_local_target; p tongs.storage_recovery_placements;
begin
 if p_old.id is null or p_new.id is null or p_old.id is distinct from p_new.id then return false; end if;
 select * into t from tongs.storage_recovery_local_target where singleton;
 if not found or session_user is distinct from t.storage_login or auth.role() is distinct from 'service_role' then return false; end if;
 select x.* into i from tongs.storage_recovery_candidate_intents x
 where x.source_object_id=p_old.id and x.source_version is not distinct from p_old.version
 and tongs._storage_recovery_run_bound(x.run_id)
 and exists(select 1 from tongs.storage_recovery_attempts a where a.run_id=x.run_id)
 and exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=x.run_id and f.phase='placement-open')
 and not exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=x.run_id and f.phase in('candidate-staged','verified','closed'))
 and x.expected_old_object_sha256=encode(extensions.digest(convert_to(to_jsonb(p_old)::text,'UTF8'),'sha256'),'hex')
 for update;
 if not found or clock_timestamp()<i.valid_from or clock_timestamp()>i.valid_until then return false; end if;
 select * into p from tongs.storage_recovery_placements where intent_id=i.intent_id;
 if found and (p.transaction_id<>pg_current_xact_id()::text or p.provider_version is distinct from p_new.version) then return false; end if;
 if nullif(p_new.version,'') is null or p_new.version is not distinct from p_old.version
 or p_new.bucket_id is distinct from i.bucket_id or p_new.name is distinct from i.object_key
 or (to_jsonb(p_new)-array['version','metadata','updated_at']) is distinct from (to_jsonb(p_old)-array['version','metadata','updated_at'])
 or p_new.updated_at is null
 or (p_new.updated_at is distinct from p_old.updated_at and (p_new.updated_at<i.valid_from or p_new.updated_at>i.valid_until))
 or (not tongs._storage_recovery_metadata_allowed(i,p_new.metadata)
   and p_new.metadata is distinct from p_old.metadata)
 or p_new.metadata->>'size' is distinct from i.expected_bytes::text then return false; end if;
 return true;
end$$;

create function tongs._consume_storage_recovery_candidate() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare i tongs.storage_recovery_candidate_intents; o storage.objects; prior tongs.storage_recovery_placements;
begin
 if not tongs._storage_recovery_candidate_allowed(old,new) then return null; end if;
 select * into strict i from tongs.storage_recovery_candidate_intents where source_object_id=old.id
 and source_version is not distinct from old.version
 and expected_old_object_sha256=encode(extensions.digest(convert_to(to_jsonb(old)::text,'UTF8'),'sha256'),'hex')
 and tongs._storage_recovery_run_bound(run_id) for update;
 select * into strict o from storage.objects where id=new.id for share;
 if to_jsonb(o) is distinct from to_jsonb(new) then
   raise exception 'Final candidate tuple changed before commit' using errcode='23514'; end if;
 select * into prior from tongs.storage_recovery_placements where intent_id=i.intent_id;
 if found then
   if prior.transaction_id<>pg_current_xact_id()::text or prior.provider_version is distinct from o.version
    or prior.identity is distinct from tongs._storage_quarantine_identity(o) then
     raise exception 'Recovery intent replay conflict' using errcode='23505'; end if;
   return null;
 end if;
 insert into tongs.storage_recovery_placements(intent_id,run_id,object_id,provider_version,identity,raw_object_sha256,
   expected_content_sha256,expected_bytes,publication_kind,transaction_id)
 values(i.intent_id,i.run_id,o.id,o.version,tongs._storage_quarantine_identity(o),
   encode(extensions.digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex'),i.expected_content_sha256,i.expected_bytes,
   case when tongs._storage_recovery_metadata_allowed(i,o.metadata) then 'template-metadata' else 'unchanged-metadata-probe' end,
   pg_current_xact_id()::text);
 return null;
end$$;
create constraint trigger storage_recovery_candidate_complete after update on storage.objects
deferrable initially deferred for each row execute function tongs._consume_storage_recovery_candidate();

-- Pre-seal evidence lookup for separately admitted proof only. No receipt hash
-- here authenticates body bytes; those remain independent HTTP/native proofs.
create function tongs._storage_recovery_current_placement(p_run_id uuid,p_source_object_id uuid,p_source_version text,p_current storage.objects) returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('run_id',p.run_id,'object_id',p.object_id,'provider_version',p.provider_version,
   'expected_content_sha256',p.expected_content_sha256,'expected_bytes',p.expected_bytes,
   'publication_kind',p.publication_kind,'candidate_only',true)
 from tongs.storage_recovery_placements p join tongs.storage_recovery_candidate_intents i on i.intent_id=p.intent_id and i.run_id=p.run_id
 join storage.objects o on o.id=p.object_id
 where p.run_id=p_run_id and i.source_object_id=p_source_object_id and i.source_version is not distinct from p_source_version
 and tongs._storage_recovery_run_bound(p.run_id)
 and exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=p.run_id and f.phase='candidate-staged')
 and not exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=p.run_id and f.phase='closed')
 and o.version=p.provider_version and p.identity=tongs._storage_quarantine_identity(o)
 and to_jsonb(o)=to_jsonb(p_current)
$$;
create function tongs._storage_recovery_placement_run(p_current storage.objects) returns uuid
language sql stable security definer set search_path=pg_catalog as $$
 select p.run_id from tongs.storage_recovery_placements p join tongs.storage_recovery_candidate_intents i on i.intent_id=p.intent_id
 where tongs._storage_recovery_current_placement(p.run_id,i.source_object_id,i.source_version,p_current) is not null
$$;

-- Tuple-only lookup is PRIVATE for trusted OLD trigger tuples after a write.
-- It cannot be used as a client stale-token resolver. Final sealed identity only.
create function tongs._storage_recovery_source_for_tuple(p_tuple storage.objects) returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 select g.source_identity from tongs.storage_recovery_generations g
 join tongs.storage_recovery_seals s on s.run_id=g.run_id
 where g.target_disposition='live' and g.target_object_id=p_tuple.id and g.target_version=p_tuple.version
 and g.target_identity=tongs._storage_quarantine_identity(p_tuple)
 and tongs._storage_recovery_run_bound(g.run_id)
 and exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=g.run_id and f.phase='verified')
 and not exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=g.run_id and f.phase='closed')
$$;
create function tongs._storage_recovery_source_identity(p_current storage.objects) returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 select tongs._storage_recovery_source_for_tuple(o) from storage.objects o
 where o.id=p_current.id and to_jsonb(o)=to_jsonb(p_current)
$$;

create function tongs._guard_storage_recovery_control_seal() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$begin
 perform 1 from tongs.storage_recovery_runs where run_id=new.run_id for update;
 if not tongs._storage_recovery_run_bound(new.run_id)
 or not exists(select 1 from tongs.storage_recovery_run_phases where run_id=new.run_id and phase='verified')
 or exists(select 1 from tongs.storage_recovery_run_phases where run_id=new.run_id and phase='closed')
 or exists(select 1 from tongs.storage_recovery_generations g
   left join tongs.storage_recovery_candidate_intents i on i.run_id=g.run_id and i.source_object_id=g.source_object_id
     and i.source_version is not distinct from g.source_version
   left join tongs.storage_recovery_placements p on p.intent_id=i.intent_id and p.run_id=g.run_id
   where g.run_id=new.run_id and g.body_required and (p.intent_id is null
     or g.source_identity is distinct from i.source_identity
     or g.target_object_id is distinct from p.object_id or g.target_version is distinct from p.provider_version
     or g.target_identity is distinct from p.identity or g.body_sha256 is distinct from p.expected_content_sha256
     or g.body_bytes is distinct from p.expected_bytes)) then
   raise exception 'Verified actual placements required before recovery seal' using errcode='23514'; end if;
 if to_regclass('tongs.storage_recovery_manifest_receipts') is null
 or to_regclass('tongs.storage_recovery_brand_inspections') is null then
   raise exception 'Reviewed media recovery integration required before seal' using errcode='23514'; end if;
 if exists(select 1 from tongs.storage_recovery_generations g
   where g.run_id=new.run_id and g.target_disposition='live' and g.bucket_id='forge-workpieces'
   and g.object_key ~ '^workpieces/[0-9a-f-]{36}/manifest[.]json$'
   and not exists(select 1 from tongs.storage_recovery_manifest_receipts m where m.run_id=g.run_id
     and m.target_object_id=g.target_object_id and m.target_version=g.target_version
     and m.source_object_id=g.source_object_id and m.source_version is not distinct from g.source_version
     and m.content_sha256=g.body_sha256 and m.bytes=g.body_bytes and m.target_identity=g.target_identity))
 or exists(select 1 from tongs.storage_recovery_generations g
   join tongs.brand_asset_revisions b on b.storage_bucket=g.bucket_id and b.storage_key=g.object_key
   where g.run_id=new.run_id and g.target_disposition='live' and b.state='ready'
   and tongs._brand_requires_video(b.role,b.mime_type)
   and not exists(select 1 from tongs.storage_recovery_brand_inspections m where m.run_id=g.run_id
     and m.revision_id=b.id and m.target_object_id=g.target_object_id and m.target_version=g.target_version
     and m.source_object_id=g.source_object_id and m.source_version is not distinct from g.source_version
     and m.content_sha256=g.body_sha256 and m.bytes=g.body_bytes and m.target_identity=g.target_identity)) then
   raise exception 'Exact manifest/brand proof required before recovery seal' using errcode='23514'; end if;
 return new;
end$$;
create trigger storage_recovery_control_seal before insert on tongs.storage_recovery_seals
for each row execute function tongs._guard_storage_recovery_control_seal();

-- Proposed effective replacements preserve exact behavior first. Recovery
-- identity is usable only for a sealed current placement plus ORIGINAL approval.
create or replace function tongs._storage_quarantine_matches(o storage.objects) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from tongs.storage_quarantine_objects q where q.object_id=o.id
 and (q.identity=tongs._storage_quarantine_identity(o) or q.identity=tongs._storage_recovery_source_identity(o))
 and not exists(select 1 from tongs.storage_quarantine_deletions d where d.object_id=q.object_id))
$$;
create or replace function tongs._guard_storage_quarantine() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare q tongs.storage_quarantine_objects;
begin
 if tg_op='DELETE' then
  insert into tongs.storage_quarantine_deletions(object_id,actor_id,actor_role)
  select object_id,auth.uid(),auth.role() from tongs.storage_quarantine_objects where object_id=old.id;
  return old;
 end if;
 select * into q from tongs.storage_quarantine_objects where object_id=new.id
 or (bucket=new.bucket_id and path_sha256=encode(extensions.digest(convert_to(new.name,'UTF8'),'sha256'),'hex'))
 or (tg_op='UPDATE' and object_id=old.id) limit 1;
 if found then
  if exists(select 1 from tongs.storage_quarantine_deletions where object_id=q.object_id) then
    raise exception 'historical quarantine forbids mutation or reappearance' using errcode='PF002'; end if;
  if tg_op='UPDATE' and tongs._storage_recovery_candidate_allowed(old,new) then return new; end if;
  if tg_op='INSERT' or (tg_op='UPDATE' and tongs._storage_quarantine_identity(new) is distinct from tongs._storage_quarantine_identity(old))
   or (q.identity is distinct from tongs._storage_quarantine_identity(new)
    and q.identity is distinct from tongs._storage_recovery_source_for_tuple(new)) then
    raise exception 'historical quarantine forbids mutation or reappearance' using errcode='PF002'; end if;
 end if;
 return new;
end$$;
create or replace function tongs._storage_historical_matches(o storage.objects) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from tongs.storage_historical_objects h where h.object_id=o.id
 and (h.identity=tongs._storage_historical_identity(o) or h.identity=(tongs._storage_recovery_source_identity(o)-'updated_at'))
 and not exists(select 1 from tongs.storage_historical_retirements r where r.object_id=h.object_id)
 and not exists(select 1 from tongs.storage_historical_revocations r where r.observation_id=h.observation_id))
$$;
create or replace function tongs._retire_storage_historical_generation() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if tg_op='UPDATE' and tongs._storage_recovery_candidate_allowed(old,new) then
   return null; -- Dedicated deferred placement receipt replaces no source audit row.
 end if;
 if tg_op='DELETE' or tongs._storage_historical_identity(new) is distinct from tongs._storage_historical_identity(old) then
  insert into tongs.storage_historical_retirements(object_id,operation,successor_identity,actor_id,actor_role)
  select object_id,tg_op,case when tg_op='UPDATE' then tongs._storage_historical_identity(new) end,auth.uid(),auth.role()
  from tongs.storage_historical_objects where object_id=old.id on conflict(object_id) do nothing;
 end if;
 return null;
end$$;

-- Full current admission contract with one exact isolated-copy branch and a
-- source-aware OLD exclusion check. Ordinary writes never match a spent intent.
create or replace function tongs._enforce_storage_capacity()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare v_workspace uuid; v_owner uuid; v_used jsonb; v_entitlement jsonb;
 v_current storage.objects; v_size bigint; v_limit bigint; v_excluded_predecessor boolean:=false;
begin
 select * into v_current from storage.objects where id=new.id;
 if not found then return null; end if;
 if v_current.bucket_id not in ('forge-workpieces','bellows-capture')
  or tongs._storage_capacity_temporary(v_current.bucket_id,v_current.name) then return v_current; end if;
 if tg_op='UPDATE' then
  if tongs._storage_recovery_candidate_allowed(old,v_current) then return v_current; end if;
  if tongs._storage_historical_identity(v_current)=tongs._storage_historical_identity(old) then return v_current; end if;
  if tg_name='forge_storage_capacity_identity_guard' and v_current.version is distinct from old.version
   and (tongs._storage_historical_identity(v_current)-array['version','owner','owner_id'])
    =(tongs._storage_historical_identity(old)-array['version','owner','owner_id']) then return v_current; end if;
  select exists(select 1 from tongs.storage_historical_objects h where h.object_id=old.id
   and (h.identity=tongs._storage_historical_identity(old) or h.identity=(tongs._storage_recovery_source_for_tuple(old)-'updated_at'))
   and not exists(select 1 from tongs.storage_historical_revocations v where v.observation_id=h.observation_id)
   and not exists(select 1 from tongs.storage_historical_retirements r where r.object_id=h.object_id and r.transaction_id<>pg_current_xact_id()::text))
   into v_excluded_predecessor;
  if not v_excluded_predecessor and v_current.id=old.id and v_current.bucket_id=old.bucket_id and v_current.name=old.name
   and v_current.version is not distinct from old.version and v_current.metadata->'size' is not distinct from old.metadata->'size'
   and v_current.metadata->'eTag' is not distinct from old.metadata->'eTag'
   and v_current.owner is not distinct from old.owner and v_current.owner_id is not distinct from old.owner_id
   and v_current.created_at is not distinct from old.created_at then return v_current; end if;
 end if;
 v_workspace:=tongs._storage_capacity_workspace(v_current.bucket_id,v_current.name);
 select created_by into v_owner from tongs.workspaces where id=v_workspace;
 if v_owner is null then raise exception 'storage_billing_owner_unresolved' using errcode='PF002'; end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'storage_capacity_requires_read_committed' using errcode='25000'; end if;
 perform pg_advisory_xact_lock(hashtextextended('forge-storage-capacity:'||v_owner::text,0));
 if v_current.metadata->>'size' is null or v_current.metadata->>'size' !~ '^[0-9]{1,18}$' then raise exception 'storage_usage_size_unverified' using errcode='PF002'; end if;
 v_size:=(v_current.metadata->>'size')::bigint; v_entitlement:=tongs._storage_capacity_entitlement(v_owner);
 v_limit:=(v_entitlement->>'total_bytes')::bigint; v_used:=tongs._storage_capacity_usage(v_owner,v_current.id);
 if (v_used->>'unknown_size_objects')::bigint>0 or (v_used->>'unattributed_objects')::bigint>0 then
   raise exception 'storage_usage_reconciliation_required' using errcode='PF002'; end if;
 if tg_op='UPDATE' and old.metadata->>'size' ~ '^[0-9]{1,18}$' and not v_excluded_predecessor
  and (v_used->>'used_bytes')::numeric+(old.metadata->>'size')::bigint>v_limit then
   raise exception 'storage_capacity_exceeded_delete_only' using errcode='PF001'; end if;
 if v_limit=0 or (v_used->>'used_bytes')::numeric+v_size>v_limit then
   raise exception 'storage_capacity_exceeded_delete_only' using errcode='PF001'; end if;
 return v_current;
end$$;

do $lock_down$ declare n text; signature text; begin
 foreach n in array array['storage_recovery_local_target','storage_recovery_run_phases','storage_recovery_candidate_intents','storage_recovery_placements','storage_recovery_attempts'] loop
  execute format('alter table tongs.%I owner to postgres',n);
  execute format('alter table tongs.%I enable row level security',n);
  execute format('alter table tongs.%I force row level security',n);
  execute format('revoke all on table tongs.%I from public,anon,authenticated,service_role',n);
  execute format('create trigger immutable_evidence before update or delete on tongs.%I for each row execute function tongs._deny_storage_recovery_evidence_mutation()',n);
  execute format('create trigger immutable_evidence_truncate before truncate on tongs.%I for each statement execute function tongs._deny_storage_recovery_evidence_mutation()',n);
 end loop;
 foreach signature in array array[
  '_storage_recovery_run_bound(uuid)','_guard_storage_recovery_phase()','_guard_storage_recovery_intent()',
  '_guard_storage_recovery_attempt()',
  '_storage_recovery_metadata_allowed(tongs.storage_recovery_candidate_intents,jsonb)',
  '_storage_recovery_candidate_allowed(storage.objects,storage.objects)','_consume_storage_recovery_candidate()',
  '_storage_recovery_current_placement(uuid,uuid,text,storage.objects)','_storage_recovery_placement_run(storage.objects)',
  '_storage_recovery_source_for_tuple(storage.objects)','_storage_recovery_source_identity(storage.objects)',
  '_guard_storage_recovery_control_seal()',
  '_storage_quarantine_matches(storage.objects)','_guard_storage_quarantine()','_storage_historical_matches(storage.objects)',
  '_retire_storage_historical_generation()','_enforce_storage_capacity()'
 ] loop
  execute 'alter function tongs.'||signature||' owner to postgres';
  execute 'revoke all on function tongs.'||signature||' from public,anon,authenticated,service_role';
 end loop;
end $lock_down$;
-- No GRANT, seed, source approval, token translation or application authority.
-- Source dispositions remain exact; final adoption/native proof is still HOLD.
commit;
