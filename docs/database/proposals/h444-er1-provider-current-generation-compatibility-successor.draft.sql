-- H444-ER-1 Storage 1.104.7 CURRENT generation alternative: REVIEW DRAFT ONLY.
-- Preserve prior A5/2b7f/70bab proposals and every actual result unchanged.
-- Canonical dual-phase quarantine caller: 20261111201029_storage_historical_quarantine.sql
-- SHA25698fb99e3b5797d5266efe92d6e6b3cd8cb2e2e436fb4549cfaff1f1aa12563b6.
-- BEFORE uses the private projection; AFTER must recheck the complete real row.
-- Preserve the prior2b7f current-only proposal and its actual native evidence.
-- Actual BEFORE diagnostic7c0da545266390d0f6b108a3aa7651625eec85488a8b5373b18de6cdff497f69.
-- Actual generated catalog407abd9928b32e65490145ed67ca5b64276b67136c829dd1200dabf2b8cecad8.
-- The prior plain-arbiter draft (70bab0b3...) remains immutable and unexecuted.
-- Observed synthetic catalog: cc604b186fbae9a15dc808c92c60d550790df7c7052382f7aa892b75f622c13a.
-- This alternative is not authentic-recovery adoption or certification evidence.
-- The four predecessor drafts and all historical evidence remain immutable.
-- This requires a DB migration / RLS-contract update; none is authorized here.
-- Exact provider source: supabase/storage@47ab0d412d95e9737f1472d007ba07a6502159b1.
-- Its testPermission probes roll back; a partial probe must never commit here.
begin;
do $draft_only$ begin
 raise exception 'H444-ER-1 CURRENT GENERATION PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY: application is not authorized';
end $draft_only$;

do $provider_dependencies$ begin
 if to_regclass('storage.migrations') is null
 or to_regclass('tongs.storage_recovery_candidate_intents') is null
 or to_regclass('tongs.storage_recovery_placements') is null
 or to_regclass('tongs.storage_recovery_attempts') is null
 or to_regclass('tongs.storage_recovery_local_target') is null
 or to_regclass('tongs.storage_recovery_brand_inspections') is null
 or to_regprocedure('tongs._storage_recovery_run_bound(uuid)') is null
 or to_regprocedure('tongs._storage_recovery_metadata_allowed(tongs.storage_recovery_candidate_intents,jsonb)') is null
 or to_regprocedure('tongs._storage_recovery_candidate_allowed(storage.objects,storage.objects)') is null
 or to_regprocedure('tongs._consume_storage_recovery_candidate()') is null
 or to_regprocedure('tongs._guard_storage_quarantine()') is null
 or to_regprocedure('tongs.guard_inspected_brand_object()') is null
 or to_regprocedure('tongs._storage_recovery_authoritative_disposition(jsonb,text,text)') is null then
  raise exception 'Complete reviewed recovery, media and disposition predecessors required';
 end if;
 if exists(select 1 from tongs.storage_recovery_candidate_intents)
 or exists(select 1 from tongs.storage_recovery_attempts)
 or exists(select 1 from tongs.storage_recovery_placements)
 or exists(select 1 from tongs.storage_recovery_local_target) then
  raise exception 'Provider successor must precede target binding and all placement evidence';
 end if;
end $provider_dependencies$;

-- Exact supported CURRENT arbiter, not a generic partial-index exemption.
-- Critical provider migration identities bind the compiled DISABLED-bucket path.
create function tongs._storage_recovery_current_provider_profile() returns boolean
language plpgsql volatile security definer set search_path=pg_catalog as $$
begin
 if (select count(*) from storage.migrations m where (m.id,m.name::text,m.hash::text) in(values
  (62,'object-versioning-core','c6567e688f8c4a76887e7c1b117b2d58f4feccba'),
  (66,'objects-current-version-index','191466c93aa2c46a00e36505577c5fcab8d7cb4b'),
  (67,'objects-null-version-index','15bfe8c35b66642b6c78ba60060fa8793bd2207a'),
  (72,'drop-bucketid-objname-index','302beb09e1b469d7d4db19566f2389d280b64aa3')))<>4 then return false;end if;
 -- PostgreSQL computes stored generated values AFTER BEFORE triggers.
 -- Support only the exact observed single derivation, not generic field masking.
 if (select count(*) from pg_catalog.pg_attribute a where a.attrelid='storage.objects'::regclass
  and a.attnum>0 and not a.attisdropped and a.attgenerated<>'')<>1
 or not exists(select 1 from pg_catalog.pg_attribute a join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where a.attrelid='storage.objects'::regclass and a.attnum=9 and a.attname='path_tokens'
   and not a.attisdropped and a.atttypid='text[]'::regtype and a.attgenerated='s'
   and a.attidentity='' and not a.attnotnull
   and pg_catalog.pg_get_expr(d.adbin,d.adrelid)='string_to_array(name, ''/''::text)')
 or not exists(select 1 from pg_catalog.pg_attribute a where a.attrelid='storage.objects'::regclass
  and a.attnum=3 and a.attname='name' and not a.attisdropped and a.atttypid='text'::regtype
  and a.attgenerated='' and a.attidentity='' and not a.attnotnull
  and not exists(select 1 from pg_catalog.pg_attrdef d where d.adrelid=a.attrelid and d.adnum=a.attnum)) then
  return false;end if;
 return exists(select 1 from pg_catalog.pg_index i
  join pg_catalog.pg_class c on c.oid=i.indexrelid
  join pg_catalog.pg_am am on am.oid=c.relam
  join pg_catalog.pg_attribute bucket on bucket.attrelid=i.indrelid and bucket.attname='bucket_id' and not bucket.attisdropped
  join pg_catalog.pg_attribute name_key on name_key.attrelid=i.indrelid and name_key.attname='name' and not name_key.attisdropped
  join pg_catalog.pg_opclass text_ops on text_ops.opcmethod=am.oid and text_ops.opcname='text_ops' and text_ops.opcnamespace='pg_catalog'::regnamespace
  where i.indrelid='storage.objects'::regclass
   and c.relnamespace='storage'::regnamespace and c.relname='idx_objects_current_version'
   and c.relowner='supabase_storage_admin'::regrole and am.amname='btree'
   and i.indisunique and i.indisvalid and i.indisready and i.indimmediate and i.indislive
   and not i.indisprimary and not i.indisexclusion and not i.indnullsnotdistinct
   and i.indnkeyatts=2 and i.indnatts=2 and i.indexprs is null
   and pg_catalog.pg_get_expr(i.indpred,i.indrelid)='(archived_at IS NULL)'
   and i.indkey[0]=bucket.attnum and i.indkey[1]=name_key.attnum
   and bucket.atttypid='text'::regtype and name_key.atttypid='text'::regtype
   and i.indclass[0]=text_ops.oid and i.indclass[1]=text_ops.oid
   and i.indcollation[0]='pg_catalog."default"'::regcollation and i.indcollation[1]='pg_catalog."C"'::regcollation
   and i.indoption[0]=0 and i.indoption[1]=0);
end$$;

-- No archived, versioned, deleted, or indeterminate source is normalized.
create function tongs._storage_recovery_current_source_supported(p_object storage.objects) returns boolean
language plpgsql immutable security invoker set search_path=pg_catalog as $$
begin
 return p_object.id is not null and p_object.archived_at is null
  and p_object.is_versioned is false and p_object.is_delete_marker is false;
end$$;

do $provider_current_dependencies$ begin
 if not tongs._storage_recovery_current_provider_profile() then
  raise exception 'Exact observed Storage CURRENT provider profile required';end if;
end $provider_current_dependencies$;

-- This named, closed policy is private intent evidence, not upload metadata or
-- a session flag. It is included in the full immutable intent/journal digest.
alter table tongs.storage_recovery_candidate_intents
 add column provider_transport_policy text not null default 'strict-tuple-v1',
 add constraint storage_recovery_provider_transport_policy check(provider_transport_policy in(
  'strict-tuple-v1','storage-1.104.7-exact-user-v1','storage-1.104.7-null-to-empty-user-v1'));
revoke all on tongs.storage_recovery_candidate_intents from public,anon,authenticated,service_role;

create function tongs._storage_recovery_user_metadata_allowed(
 i tongs.storage_recovery_candidate_intents,p_old jsonb,p_new jsonb
) returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $$
begin
 if i.provider_transport_policy not in('strict-tuple-v1','storage-1.104.7-exact-user-v1','storage-1.104.7-null-to-empty-user-v1')
  or i.provider_transport_policy is null then return false;end if;
 if p_new is not distinct from p_old then return true;end if;
 -- SQL NULL only. JSON null, nonempty objects, arrays and scalar rewrites fail.
 return i.provider_transport_policy='storage-1.104.7-null-to-empty-user-v1'
  and p_old is null and p_new='{}'::jsonb;
end$$;

create function tongs._storage_recovery_probe_metadata_allowed(
 i tongs.storage_recovery_candidate_intents,p_old storage.objects,p_new storage.objects
) returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $$
declare expected jsonb;
begin
 if i.provider_transport_policy not in('storage-1.104.7-exact-user-v1','storage-1.104.7-null-to-empty-user-v1')
  or i.provider_transport_policy is null or jsonb_typeof(p_new.metadata) is distinct from 'object'
  or jsonb_typeof(p_old.metadata->'mimetype') is distinct from 'string'
  or nullif(p_old.metadata->>'mimetype','') is null
  or (p_old.metadata ? 'contentEncoding' and p_old.metadata->'contentEncoding'<>'null'::jsonb
   and jsonb_typeof(p_old.metadata->'contentEncoding') is distinct from 'string') then return false;end if;
 expected:=jsonb_build_object('mimetype',p_old.metadata->'mimetype','contentLength',i.expected_bytes);
 if p_old.metadata ? 'contentEncoding' and p_old.metadata->'contentEncoding'<>'null'::jsonb then
  expected:=expected||jsonb_build_object('contentEncoding',p_old.metadata->'contentEncoding');
 end if;
 -- Exact permission-probe projection: no size/ETag/unknown keys or wildcards.
 return p_new.metadata=expected;
end$$;

create or replace function tongs._storage_recovery_candidate_allowed(p_old storage.objects,p_new storage.objects) returns boolean
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare i tongs.storage_recovery_candidate_intents; t tongs.storage_recovery_local_target; p tongs.storage_recovery_placements;
 final_metadata boolean; probe_metadata boolean; bucket_status text;
begin
 if not tongs._storage_recovery_current_provider_profile()
 or not tongs._storage_recovery_current_source_supported(p_old)
 or not tongs._storage_recovery_current_source_supported(p_new)
 or p_old.id is distinct from p_new.id then return false;end if;
 select b.versioning_status::text into bucket_status from storage.buckets b where b.id=p_old.bucket_id for share;
 if not found or bucket_status is distinct from 'DISABLED' then return false;end if;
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
 final_metadata:=(tongs._storage_recovery_metadata_allowed(i,p_new.metadata) or p_new.metadata is not distinct from p_old.metadata)
  and p_new.metadata->>'size' is not distinct from i.expected_bytes::text;
 probe_metadata:=tongs._storage_recovery_probe_metadata_allowed(i,p_old,p_new);
 if nullif(p_new.version,'') is null or p_new.version is not distinct from p_old.version
 or p_new.bucket_id is distinct from i.bucket_id or p_new.name is distinct from i.object_key
 or (to_jsonb(p_new)-array['version','metadata','updated_at','user_metadata']) is distinct from (to_jsonb(p_old)-array['version','metadata','updated_at','user_metadata'])
 or not tongs._storage_recovery_user_metadata_allowed(i,p_old.user_metadata,p_new.user_metadata)
 or p_new.updated_at is null
 or (p_new.updated_at is distinct from p_old.updated_at and (p_new.updated_at<i.valid_from or p_new.updated_at>i.valid_until))
 or not (final_metadata or probe_metadata) then return false; end if;
 return true;
end$$;

-- This permits only the BEFORE INSERT half of an existing-key ON CONFLICT.
-- Provisional INSERT defaults/IDs never become canonical: both tuples satisfy
-- the exact CURRENT unique predicate, forcing conflict on the locked current key.
-- Provider permission probes set provisional is_versioned=true; the conflict
-- UPDATE excludes that flag and must still preserve the false source flag.
-- PRIVATE BEFORE UPDATE projection only. Real NEW is never modified or returned.
-- Generated NEW values are not a persisted identity. The unchanged name and
-- pinned stored expression force PostgreSQL to compute the original tokens.
-- AFTER manifest and deferred consumption still compare the complete real row.
create function tongs._storage_recovery_before_update_allowed(p_old storage.objects,p_new storage.objects) returns boolean
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare projected storage.objects;
begin
 if not tongs._storage_recovery_current_provider_profile()
 or p_old.name is null or p_new.name is distinct from p_old.name
 or p_old.path_tokens is distinct from pg_catalog.string_to_array(p_old.name,'/'::text)
 or (p_new.path_tokens is not null and p_new.path_tokens is distinct from p_old.path_tokens) then return false;end if;
 projected:=p_new;
 projected.path_tokens:=p_old.path_tokens;
 return tongs._storage_recovery_candidate_allowed(p_old,projected);
end$$;

create function tongs._storage_recovery_existing_key_insert_allowed(p_new storage.objects) returns boolean
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare prior storage.objects; candidate storage.objects; bucket_status text;
begin
 if not tongs._storage_recovery_current_provider_profile()
 or p_new.archived_at is not null or p_new.is_delete_marker is distinct from false
 or p_new.is_versioned is null then return false;end if;
 select b.versioning_status::text into bucket_status from storage.buckets b where b.id=p_new.bucket_id for share;
 if not found or bucket_status is distinct from 'DISABLED' then return false;end if;
 select o.* into prior from storage.objects o where o.bucket_id=p_new.bucket_id
  and o.name collate "C"=p_new.name collate "C" and o.archived_at is null for update;
 if not found or not tongs._storage_recovery_current_source_supported(prior) then return false;end if;
 if not exists(select 1 from tongs.storage_recovery_candidate_intents i
  where i.source_object_id=prior.id and i.source_version is not distinct from prior.version
   and i.provider_transport_policy in('storage-1.104.7-exact-user-v1','storage-1.104.7-null-to-empty-user-v1')
   and i.expected_old_object_sha256=encode(extensions.digest(convert_to(to_jsonb(prior)::text,'UTF8'),'sha256'),'hex')
   and tongs._storage_recovery_run_bound(i.run_id)) then return false;end if;
 candidate:=prior;
 candidate.version:=p_new.version;candidate.metadata:=p_new.metadata;
 candidate.user_metadata:=p_new.user_metadata;candidate.updated_at:=p_new.updated_at;
 return tongs._storage_recovery_candidate_allowed(prior,candidate);
end$$;

create or replace function tongs._consume_storage_recovery_candidate() returns trigger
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
 -- Permission probes may execute, but their partial projection cannot commit.
 -- Provider ROLLBACK / ROLLBACK TO SAVEPOINT discards all probe trigger events.
 if (not tongs._storage_recovery_metadata_allowed(i,o.metadata) and o.metadata is distinct from old.metadata)
  or o.metadata->>'size' is distinct from i.expected_bytes::text then
  raise exception 'Partial provider permission probe cannot commit' using errcode='23514';end if;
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
  if tg_op='INSERT' and tongs._storage_recovery_existing_key_insert_allowed(new) then return new;end if;
  if tg_when='BEFORE' and tg_op='UPDATE' and tongs._storage_recovery_before_update_allowed(old,new) then return new; end if;
  if tg_when='AFTER' and tg_op='UPDATE' and tongs._storage_recovery_candidate_allowed(old,new) then return new; end if;
  if tg_op='INSERT' or (tg_op='UPDATE' and tongs._storage_quarantine_identity(new) is distinct from tongs._storage_quarantine_identity(old))
   or (q.identity is distinct from tongs._storage_quarantine_identity(new)
    and q.identity is distinct from tongs._storage_recovery_source_for_tuple(new)) then
    raise exception 'historical quarantine forbids mutation or reappearance' using errcode='PF002'; end if;
 end if;
 return new;
end$$;

create or replace function tongs.guard_inspected_brand_object() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$begin
 if tg_op='UPDATE' then
  if tg_when='BEFORE' and tongs._storage_recovery_before_update_allowed(old,new) then return new;end if;
 end if;
 if tg_op='INSERT' then
  if tongs._storage_recovery_existing_key_insert_allowed(new) then return new;end if;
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

do $provider_private_acl$ declare sig text;
begin
 foreach sig in array array[
  '_storage_recovery_current_provider_profile()',
  '_storage_recovery_before_update_allowed(storage.objects,storage.objects)',
  '_storage_recovery_current_source_supported(storage.objects)',
  '_storage_recovery_user_metadata_allowed(tongs.storage_recovery_candidate_intents,jsonb,jsonb)',
  '_storage_recovery_probe_metadata_allowed(tongs.storage_recovery_candidate_intents,storage.objects,storage.objects)',
  '_storage_recovery_candidate_allowed(storage.objects,storage.objects)',
  '_storage_recovery_existing_key_insert_allowed(storage.objects)',
  '_consume_storage_recovery_candidate()',
  '_guard_storage_quarantine()',
  'guard_inspected_brand_object()'
 ] loop
  execute 'alter function tongs.'||sig||' owner to postgres';
  execute 'revoke all on function tongs.'||sig||' from public,anon,authenticated,service_role';
 end loop;
end $provider_private_acl$;

-- Generation evidence must retain the authenticated original identity, including
-- its JSON null user_metadata field. Only the matching immutable placement can
-- prove that the predecessor write-time guard observed SQL NULL and admitted
-- the named provider transport. JSON null alone is never that proof.
-- No current object, phase, clock, target binding or migration-head lookup belongs
-- in this historical CHECK: later ordinary writes cannot invalidate old evidence.
do $generation_dependencies$ begin
 if to_regclass('tongs.storage_recovery_generations') is null then
  raise exception 'Reviewed original recovery generation relation required';end if;
 if exists(select 1 from tongs.storage_recovery_generations)
 or exists(select 1 from tongs.storage_recovery_candidate_intents)
 or exists(select 1 from tongs.storage_recovery_placements)
 or exists(select 1 from tongs.storage_recovery_attempts)
 or exists(select 1 from tongs.storage_recovery_local_target) then
  raise exception 'Generation compatibility must precede target binding and all recovery evidence';end if;
 if to_regclass('pg_temp._h444_er1_generation_check_probe') is not null then
  raise exception 'Task-only generation CHECK probe already exists';end if;
end $generation_dependencies$;

create function tongs._storage_recovery_generation_user_metadata_allowed(
 p_run_id uuid,p_source_object_id uuid,p_source_version text,p_source_identity jsonb,
 p_bucket_id text,p_object_key text,p_body_required boolean,p_body_sha256 text,p_body_bytes bigint,
 p_target_disposition text,p_target_object_id uuid,p_target_version text,p_target_identity jsonb,
 p_source_raw_metadata_sha256 text,p_target_raw_metadata_sha256 text,p_field_difference_receipt_sha256 text
) returns boolean language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 return (p_target_disposition='live' and p_body_required
  and p_target_object_id=p_source_object_id
  and p_source_identity->'user_metadata'='null'::jsonb
  and p_target_identity->'user_metadata'='{}'::jsonb
  and exists(select 1 from tongs.storage_recovery_candidate_intents i
   join tongs.storage_recovery_placements p on p.intent_id=i.intent_id and p.run_id=i.run_id
   where i.run_id=p_run_id and i.source_object_id=p_source_object_id
    and i.source_version is not distinct from p_source_version
    and i.source_identity=p_source_identity and i.bucket_id=p_bucket_id and i.object_key=p_object_key
    and i.expected_old_object_sha256=p_source_raw_metadata_sha256
    and i.field_difference_review_sha256=p_field_difference_receipt_sha256
    and i.expected_content_sha256=p_body_sha256 and i.expected_bytes=p_body_bytes
    and i.provider_transport_policy='storage-1.104.7-null-to-empty-user-v1'
    and p.object_id=p_target_object_id and p.provider_version=p_target_version
    and p.identity=p_target_identity and p.raw_object_sha256=p_target_raw_metadata_sha256
    and p.expected_content_sha256=i.expected_content_sha256 and p.expected_bytes=i.expected_bytes
    and p.publication_kind='template-metadata')) is true;
end$$;
alter function tongs._storage_recovery_generation_user_metadata_allowed(uuid,uuid,text,jsonb,text,text,boolean,text,bigint,text,uuid,text,jsonb,text,text,text) owner to postgres;
revoke all on function tongs._storage_recovery_generation_user_metadata_allowed(uuid,uuid,text,jsonb,text,text,boolean,text,bigint,text,uuid,text,jsonb,text,text,text) from public,anon,authenticated,service_role;

-- PostgreSQL normalizes the exact frozen expression against the real column
-- types. LIKE copies columns only: this probe never imports constraints, rows,
-- grants, triggers, identities or any source evidence. Its exact name is private
-- to this transaction and is explicitly removed after the validated replacement.
create temporary table _h444_er1_generation_check_probe
 (like tongs.storage_recovery_generations) on commit drop;
alter table pg_temp._h444_er1_generation_check_probe add constraint expected_generation_live_target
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
    and http_readback_receipt_sha256 ~ '^[a-f0-9]{64}$')) is true);

do $generation_check_replacement$
declare expected_definition text; old_constraint name; matches bigint;
begin
 select pg_catalog.pg_get_constraintdef(c.oid) into strict expected_definition
  from pg_catalog.pg_constraint c
  where c.conrelid='pg_temp._h444_er1_generation_check_probe'::regclass
   and c.conname='expected_generation_live_target' and c.contype='c' and c.convalidated;
 select count(*),min(c.conname::text)::name into matches,old_constraint
  from pg_catalog.pg_constraint c
  where c.conrelid='tongs.storage_recovery_generations'::regclass and c.contype='c'
   and pg_catalog.pg_get_constraintdef(c.oid)=expected_definition;
 if matches<>1 then
  raise exception 'Exactly one complete original generation live-target CHECK required';end if;
 if not exists(select 1 from pg_catalog.pg_constraint c
  where c.conrelid='tongs.storage_recovery_generations'::regclass and c.conname=old_constraint
   and c.contype='c' and c.convalidated and c.conislocal and c.coninhcount=0)
 or exists(select 1 from pg_catalog.pg_constraint c
  where c.conrelid='tongs.storage_recovery_generations'::regclass
   and c.conname='storage_recovery_generation_live_target_transport_check') then
  raise exception 'Original generation CHECK validation or replacement identity conflict';end if;
 execute pg_catalog.format('alter table tongs.storage_recovery_generations drop constraint %I',old_constraint);
 alter table tongs.storage_recovery_generations
  add constraint storage_recovery_generation_live_target_transport_check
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
    and (target_identity->'user_metadata' is not distinct from source_identity->'user_metadata'
      or tongs._storage_recovery_generation_user_metadata_allowed(
       run_id,source_object_id,source_version,source_identity,bucket_id,object_key,body_required,body_sha256,body_bytes,
       target_disposition,target_object_id,target_version,target_identity,source_raw_metadata_sha256,
       target_raw_metadata_sha256,field_difference_receipt_sha256))
    and target_identity->'byte_size' is not distinct from source_identity->'byte_size'
    and target_raw_metadata_sha256 ~ '^[a-f0-9]{64}$'
    and http_readback_receipt_sha256 ~ '^[a-f0-9]{64}$')) is true);
end $generation_check_replacement$;
drop table pg_temp._h444_er1_generation_check_probe;

do $generation_private_acl$ declare f record;
begin
 select p.* into strict f from pg_catalog.pg_proc p
  where p.oid='tongs._storage_recovery_generation_user_metadata_allowed(uuid,uuid,text,jsonb,text,text,boolean,text,bigint,text,uuid,text,jsonb,text,text,text)'::regprocedure;
 if pg_catalog.pg_get_userbyid(f.proowner)<>'postgres' or not f.prosecdef or f.provolatile<>'s'
 or not coalesce(f.proconfig @> array['search_path=pg_catalog'],false)
 or exists(select 1 from pg_catalog.aclexplode(coalesce(f.proacl,pg_catalog.acldefault('f',f.proowner))) a
  where a.grantee<>f.proowner) then
  raise exception 'Private generation transport helper contract required';end if;
end $generation_private_acl$;
commit;
