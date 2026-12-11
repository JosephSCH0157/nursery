-- Item 5 only: trusted video attestation and immutable inspected object identity.
begin;
alter table tongs.brand_asset_revisions
  add column inspection_object_id uuid references storage.objects(id),
  add column inspection_object_version text,
  add column inspection_verified_at timestamptz;
revoke insert,update,delete on tongs.brand_asset_revisions from public,anon,authenticated;
do $$declare columns text;begin
 select string_agg(quote_ident(attname),',') into columns from pg_attribute where attrelid='tongs.brand_asset_revisions'::regclass and attnum>0 and not attisdropped;
 execute format('revoke insert(%1$s),update(%1$s) on tongs.brand_asset_revisions from public,anon,authenticated',columns);
end$$;
drop policy if exists brand_asset_revisions_write on tongs.brand_asset_revisions;

create function tongs._brand_requires_video(p_role text,p_mime text) returns boolean
language sql immutable set search_path=pg_catalog as $$select coalesce(p_role in('video_intro','video_outro') or lower(p_mime) like 'video/%',false)$$;
alter function tongs._brand_requires_video(text,text) owner to postgres;
revoke all on function tongs._brand_requires_video(text,text) from public,anon,authenticated,service_role;

create function tongs._assert_brand_actor(p_workspace_id uuid,p_actor_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$begin
 if p_actor_id is null then raise exception 'Actor required' using errcode='42501';end if;
 perform 1 from tongs.workspaces where id=p_workspace_id and created_by=p_actor_id for share;
 if not found then
  perform 1 from tongs.workspace_members where workspace_id=p_workspace_id and user_id=p_actor_id and role in('editor','admin','owner') for share;
  if not found then raise exception 'Current workspace editor required' using errcode='42501';end if;
 end if;
end$$;
alter function tongs._assert_brand_actor(uuid,uuid) owner to postgres;
revoke all on function tongs._assert_brand_actor(uuid,uuid) from public,anon,authenticated,service_role;

create function tongs._assert_brand_revision_scope(p_revision_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$begin
 perform 1 from tongs.brand_asset_revisions r join tongs.brand_assets a on a.id=r.asset_id and a.workspace_id=r.workspace_id and a.role=r.role
   join tongs.brand_profiles p on p.id=a.profile_id and p.workspace_id=r.workspace_id where r.id=p_revision_id and a.archived_at is null and p.archived_at is null for share of a,p;
 if not found then
  raise exception 'Brand revision scope is invalid' using errcode='42501';end if;
end$$;
alter function tongs._assert_brand_revision_scope(uuid) owner to postgres;
revoke all on function tongs._assert_brand_revision_scope(uuid) from public,anon,authenticated,service_role;

-- A separate guard closes sibling ready transitions, including nested triggers.
create function tongs.guard_brand_video_attestation() returns trigger
language plpgsql set search_path=pg_catalog as $$begin
 if tg_op='UPDATE' and old.state='ready' and old.inspection_verified_at is null and new.inspection_verified_at is null and coalesce(auth.role(),'')='service_role'
   and new.inspection_object_id is not null and new.inspection_object_version is not null
   and (to_jsonb(new)-'inspection_object_id'-'inspection_object_version')=(to_jsonb(old)-'inspection_object_id'-'inspection_object_version') then
  return new; -- Pin-only preparation is not a trusted attestation.
 end if;
 if new.state='ready' and (new.role in('video_intro','video_outro') or lower(new.mime_type) like 'video/%') then
  if coalesce(auth.role(),'')<>'service_role' or new.inspection_object_id is null or new.inspection_object_version is null or new.inspection_verified_at is null
    or new.content_hash is null or new.bytes<=0 or new.width is null or new.width<=0 or new.height is null or new.height<=0
    or new.duration_ms is null or new.duration_ms<0 or new.has_audio is null then
   raise exception 'Trusted video inspection required' using errcode='42501';end if;
 end if;return new;
end$$;
alter function tongs.guard_brand_video_attestation() owner to postgres;
revoke all on function tongs.guard_brand_video_attestation() from public,anon,authenticated,service_role;
create trigger guard_brand_video_attestation before insert or update on tongs.brand_asset_revisions for each row execute function tongs.guard_brand_video_attestation();

-- Initial upload may finish normally. Once pinned, object content and identity
-- cannot change even via a service API; reads may update access timestamps.
create function tongs.guard_inspected_brand_object() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$begin
 if tg_op='INSERT' then
  if exists(select 1 from tongs.brand_asset_revisions r where r.inspection_object_id is not null and r.storage_bucket=new.bucket_id and r.storage_key=new.name) then
   raise exception 'Inspected brand object is immutable' using errcode='42501';end if;return new;
 end if;
 if exists(select 1 from tongs.brand_asset_revisions r where r.inspection_object_id=old.id or (r.inspection_object_id is not null and r.storage_bucket=old.bucket_id and r.storage_key=old.name)) then
  if tg_op='DELETE' then raise exception 'Inspected brand object is immutable' using errcode='42501';end if;
  if (to_jsonb(new)-'last_accessed_at') is distinct from (to_jsonb(old)-'last_accessed_at') then
   raise exception 'Inspected brand object is immutable' using errcode='42501';end if;
 end if;
 if tg_op='UPDATE' and exists(select 1 from tongs.brand_asset_revisions r where r.inspection_object_id is not null and r.inspection_object_id<>new.id and r.storage_bucket=new.bucket_id and r.storage_key=new.name) then
  raise exception 'Cannot replace an inspected brand object' using errcode='42501';end if;
 if tg_op='DELETE' then return old;end if;return new;
end$$;
alter function tongs.guard_inspected_brand_object() owner to postgres;
revoke all on function tongs.guard_inspected_brand_object() from public,anon,authenticated,service_role;
create trigger guard_inspected_brand_object before insert or update or delete on storage.objects for each row execute function tongs.guard_inspected_brand_object();

create function tongs.begin_brand_video_inspection(p_revision_id uuid,p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare r tongs.brand_asset_revisions%rowtype;o storage.objects%rowtype;
begin
 perform tongs._require_pricing_service_role();
 select * into r from tongs.brand_asset_revisions where id=p_revision_id for update;
 if not found then raise exception 'Revision unavailable' using errcode='42501';end if;
 perform tongs._assert_brand_actor(r.workspace_id,p_actor_id);
 perform pg_advisory_xact_lock(hashtextextended(r.workspace_id::text||':'||r.asset_id::text,0));
 perform tongs._assert_brand_revision_scope(r.id);
 if not tongs._brand_requires_video(r.role,r.mime_type) or r.state not in('pending','ready') then raise exception 'Video revision not inspectable' using errcode='42501';end if;
 if r.state='pending' and exists(select 1 from tongs.brand_asset_revisions where asset_id=r.asset_id and revision>r.revision) then raise exception 'Stale video revision' using errcode='42501';end if;
 select * into o from storage.objects where bucket_id=r.storage_bucket and name=r.storage_key for update;
 if not found or nullif(o.version,'') is null then raise exception 'Uploaded object unavailable' using errcode='42501';end if;
 if r.inspection_object_id is not null and (r.inspection_object_id is distinct from o.id or r.inspection_object_version is distinct from o.version) then raise exception 'Inspected object changed' using errcode='42501';end if;
 if r.inspection_object_id is null then
  perform set_config('tongs.brand_controlled_transition','on',true);
  update tongs.brand_asset_revisions set inspection_object_id=o.id,inspection_object_version=o.version where id=r.id returning * into r;
  perform set_config('tongs.brand_controlled_transition','off',true);
 end if;
 return to_jsonb(r);
end$$;
alter function tongs.begin_brand_video_inspection(uuid,uuid) owner to postgres;
revoke all on function tongs.begin_brand_video_inspection(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.begin_brand_video_inspection(uuid,uuid) to service_role;

create function tongs.finalize_inspected_brand_video(p_revision_id uuid,p_actor_id uuid,p_object_id uuid,p_object_version text,
 p_content_hash text,p_bytes bigint,p_width int,p_height int,p_duration_ms bigint,p_has_audio boolean) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare r tongs.brand_asset_revisions%rowtype;o storage.objects%rowtype;
begin
 perform tongs._require_pricing_service_role();
 select * into r from tongs.brand_asset_revisions where id=p_revision_id for update;
 if not found then raise exception 'Revision unavailable' using errcode='42501';end if;
 perform tongs._assert_brand_actor(r.workspace_id,p_actor_id);
 perform pg_advisory_xact_lock(hashtextextended(r.workspace_id::text||':'||r.asset_id::text,0));
 perform tongs._assert_brand_revision_scope(r.id);
 if not tongs._brand_requires_video(r.role,r.mime_type) or r.state not in('pending','ready') then raise exception 'Video revision not finalizable' using errcode='42501';end if;
 if r.state='pending' and exists(select 1 from tongs.brand_asset_revisions where asset_id=r.asset_id and revision>r.revision) then raise exception 'Stale video revision' using errcode='42501';end if;
 if p_object_id is null or p_object_version is null or r.inspection_object_id is distinct from p_object_id or r.inspection_object_version is distinct from p_object_version then raise exception 'Inspection object mismatch' using errcode='42501';end if;
 select * into o from storage.objects where id=p_object_id and bucket_id=r.storage_bucket and name=r.storage_key for share;
 if not found or o.version is distinct from p_object_version or (o.metadata->>'size')::bigint is distinct from p_bytes then raise exception 'Inspection readback mismatch' using errcode='42501';end if;
 if p_content_hash is null or p_content_hash!~'^[a-f0-9]{64}$' or p_bytes is null or p_bytes<=0 or p_width is null or p_width<=0 or p_height is null or p_height<=0 or p_duration_ms is null or p_duration_ms<0 or p_has_audio is null then raise exception 'Complete inspection required' using errcode='22023';end if;
 if r.state='ready' and r.inspection_verified_at is not null then
  if r.content_hash is distinct from p_content_hash or r.bytes is distinct from p_bytes or r.width is distinct from p_width or r.height is distinct from p_height or r.duration_ms is distinct from p_duration_ms or r.has_audio is distinct from p_has_audio then raise exception 'Ready inspection mismatch' using errcode='42501';end if;return to_jsonb(r);
 end if;
 perform set_config('tongs.brand_controlled_transition','on',true);
 update tongs.brand_asset_revisions set state='ready',content_hash=p_content_hash,bytes=p_bytes,width=p_width,height=p_height,duration_ms=p_duration_ms,has_audio=p_has_audio,inspection_verified_at=now(),ready_at=now(),failure_message=null where id=r.id returning * into r;
 perform set_config('tongs.brand_controlled_transition','off',true);return to_jsonb(r);
end$$;
alter function tongs.finalize_inspected_brand_video(uuid,uuid,uuid,text,text,bigint,int,int,bigint,boolean) owner to postgres;
revoke all on function tongs.finalize_inspected_brand_video(uuid,uuid,uuid,text,text,bigint,int,int,bigint,boolean) from public,anon,authenticated,service_role;
grant execute on function tongs.finalize_inspected_brand_video(uuid,uuid,uuid,text,text,bigint,int,int,bigint,boolean) to service_role;

create or replace function tongs.finalize_brand_asset_revision(p_workspace_id uuid,p_revision_id uuid,p_operation_id text,p_content_hash text,p_bytes bigint,p_width int default null,p_height int default null,p_duration_ms bigint default null,p_has_audio boolean default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare r tongs.brand_asset_revisions%rowtype;
begin
 perform tongs.assert_workspace_role(p_workspace_id,'editor');
 select * into r from tongs.brand_asset_revisions where id=p_revision_id and workspace_id=p_workspace_id for update;
 if not found then raise exception 'Revision unavailable' using errcode='42501';end if;
 perform tongs._assert_brand_revision_scope(r.id);
 if tongs._brand_requires_video(r.role,r.mime_type) then raise exception 'Use trusted video inspection' using errcode='42501';end if;
 if p_operation_id is null or r.operation_id is distinct from p_operation_id then raise exception 'Operation mismatch' using errcode='22023';end if;
 if p_content_hash is null or p_content_hash!~'^[a-f0-9]{64}$' or p_bytes is null or p_bytes<=0 then raise exception 'Hash and bytes required' using errcode='22023';end if;
 if r.state='ready' then
  if r.content_hash is distinct from p_content_hash or r.bytes is distinct from p_bytes then raise exception 'Ready asset mismatch' using errcode='22023';end if;return to_jsonb(r);
 end if;
 if r.state<>'pending' then raise exception 'Asset not pending' using errcode='42501';end if;
 perform set_config('tongs.brand_controlled_transition','on',true);
 update tongs.brand_asset_revisions set state='ready',content_hash=p_content_hash,bytes=p_bytes,width=p_width,height=p_height,duration_ms=p_duration_ms,has_audio=p_has_audio,ready_at=now(),failure_message=null where id=r.id returning * into r;
 perform set_config('tongs.brand_controlled_transition','off',true);return to_jsonb(r);
end$$;
alter function tongs.finalize_brand_asset_revision(uuid,uuid,text,text,bigint,int,int,bigint,boolean) owner to postgres;
revoke all on function tongs.finalize_brand_asset_revision(uuid,uuid,text,text,bigint,int,int,bigint,boolean) from public,anon,authenticated,service_role;
grant execute on function tongs.finalize_brand_asset_revision(uuid,uuid,text,text,bigint,int,int,bigint,boolean) to authenticated,service_role;
CREATE OR REPLACE FUNCTION "tongs"."mark_thumbnail_brand_asset_ready"("p_workspace_id" "uuid", "p_operation_id" "uuid", "p_operation_fingerprint" "text", "p_actor_id" "uuid", "p_content_hash" "text", "p_bytes" bigint, "p_width" integer DEFAULT NULL::integer, "p_height" integer DEFAULT NULL::integer) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'tongs'
    AS $_$
declare v_op tongs.thumbnail_brand_setup_operations%rowtype;v_asset tongs.brand_asset_revisions%rowtype;
begin if not exists(select 1 from tongs.workspace_members where workspace_id=p_workspace_id and user_id=p_actor_id and tongs.workspace_role_rank(role)>=tongs.workspace_role_rank('editor')) then raise exception 'Insufficient workspace role (requires editor)' using errcode='42501';end if;select * into v_op from tongs.thumbnail_brand_setup_operations where workspace_id=p_workspace_id and operation_id=p_operation_id for update;
 if not found then raise exception 'Thumbnail brand setup operation not found' using errcode='P0002';end if;if v_op.operation_fingerprint<>p_operation_fingerprint then raise exception 'Operation identity was reused with a different payload.' using errcode='22023';end if;
 if v_op.state<>'pending' then return tongs.thumbnail_brand_setup_json(v_op.id);end if;
 select * into v_asset from tongs.brand_asset_revisions where id=v_op.logo_asset_revision_id for update;
 if v_asset.workspace_id is distinct from p_workspace_id or v_asset.role not in('primary_logo','transparent_logo','watermark_logo') or lower(v_asset.mime_type) not like 'image/%' then raise exception 'Logo revision required' using errcode='42501';end if;
 perform tongs._assert_brand_revision_scope(v_asset.id);
 if v_asset.role is distinct from v_op.logo_role or not exists(select 1 from tongs.brand_assets where id=v_asset.asset_id and profile_id=v_op.profile_id) then raise exception 'Logo operation scope mismatch' using errcode='42501';end if;
 if v_asset.state='ready' and (v_asset.content_hash<>p_content_hash or v_asset.bytes<>p_bytes) then raise exception 'Ready asset readback mismatch' using errcode='22023';end if;
 if v_asset.state<>'ready' then
  if p_content_hash!~'^[a-f0-9]{64}$' or p_bytes<=0 then raise exception 'Verified hash and bytes are required' using errcode='22023';end if;
  perform set_config('tongs.brand_controlled_transition','on',true);update tongs.brand_asset_revisions set state='ready',content_hash=p_content_hash,bytes=p_bytes,width=p_width,height=p_height,ready_at=now(),failure_message=null where id=v_asset.id;perform set_config('tongs.brand_controlled_transition','off',true);
 end if;
 perform set_config('tongs.thumbnail_brand_setup_transition','on',true);update tongs.thumbnail_brand_setup_operations set state='asset_ready',logo_content_hash=p_content_hash,failed_stage=null,failure_code=null,failure_message=null,updated_at=now() where id=v_op.id;perform set_config('tongs.thumbnail_brand_setup_transition','off',true);
 return tongs.thumbnail_brand_setup_json(v_op.id);
end $_$;
ALTER FUNCTION tongs.mark_thumbnail_brand_asset_ready("uuid","uuid","text","uuid","text",bigint,integer,integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.mark_thumbnail_brand_asset_ready("uuid","uuid","text","uuid","text",bigint,integer,integer) FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.mark_thumbnail_brand_asset_ready("uuid","uuid","text","uuid","text",bigint,integer,integer) TO service_role;


-- A nonvideo ready revision cannot be relabeled through a profile's video slot.
create function tongs._brand_video_references_valid(p_rules jsonb,p_workspace_id uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select not exists(select 1 from jsonb_each_text(coalesce(p_rules->'asset_revision_ids','{}'::jsonb)) x
  where x.key in('video_intro','video_outro') and not exists(
   select 1 from tongs.brand_asset_revisions r join tongs.brand_assets a on a.id=r.asset_id and a.workspace_id=r.workspace_id and a.role=r.role
    join storage.objects o on o.id=r.inspection_object_id and o.version=r.inspection_object_version and o.bucket_id=r.storage_bucket and o.name=r.storage_key
   where r.id=x.value::uuid and r.workspace_id=p_workspace_id and r.role=x.key and r.state='ready'
    and r.inspection_verified_at is not null and r.width>0 and r.height>0 and r.duration_ms>=0 and r.has_audio is not null
    and (o.metadata->>'size')::bigint=r.bytes));
$$;
alter function tongs._brand_video_references_valid(jsonb,uuid) owner to postgres;
revoke all on function tongs._brand_video_references_valid(jsonb,uuid) from public,anon,authenticated,service_role;
create function tongs.guard_brand_video_references() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$begin
 if not tongs._brand_video_references_valid(new.rules_json,new.workspace_id) then
  raise exception 'Video slots require matching inspected video revisions' using errcode='42501';end if;return new;
end$$;
alter function tongs.guard_brand_video_references() owner to postgres;
revoke all on function tongs.guard_brand_video_references() from public,anon,authenticated,service_role;
create trigger guard_brand_video_references before insert or update on tongs.brand_profile_revisions for each row execute function tongs.guard_brand_video_references();
CREATE OR REPLACE FUNCTION "tongs"."brand_revision_is_bindable"("p_workspace_id" "uuid", "p_profile_id" "uuid", "p_revision_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
 select exists(select 1 from tongs.brand_profile_revisions r join tongs.brand_profiles p on p.id=r.profile_id and p.workspace_id=r.workspace_id
  where tongs._brand_video_references_valid(r.rules_json,r.workspace_id) and r.id=p_revision_id and r.workspace_id=p_workspace_id and r.profile_id=p_profile_id and p.archived_at is null
   and r.state='committed' and r.eligible_for_new_use and r.verified_at is not null and r.content_hash=tongs.brand_rules_hash(r.rules_json)
   and cardinality(tongs.brand_rule_errors(r.rules_json))=0 and coalesce((r.validation_json->>'valid')::boolean,false)
   and not exists(select 1 from jsonb_each_text(coalesce(r.rules_json->'asset_revision_ids','{}'::jsonb)) x
    left join tongs.brand_asset_revisions ar on ar.id=x.value::uuid where ar.id is null or ar.workspace_id<>p_workspace_id or ar.state<>'ready')) $$;
ALTER FUNCTION tongs.brand_revision_is_bindable(uuid,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.brand_revision_is_bindable(uuid,uuid,uuid) FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.brand_revision_is_bindable(uuid,uuid,uuid) TO authenticated,service_role;

notify pgrst,'reload schema';
commit;
