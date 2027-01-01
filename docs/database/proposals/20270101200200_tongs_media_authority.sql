-- Candidate after 477. Kept outside the active prefix until 476/477 close.
begin;
set local search_path=pg_catalog,tongs;
do $$begin
 if to_regclass('tongs.asset_metadata_repairs') is null or
    to_regclass('tongs.visual_group_decisions') is null or
    not exists(select from supabase_migrations.schema_migrations where version='20270101113000')
 then raise exception 'Hammer requires verified predecessor 477'; end if;
end$$;

-- One private transfer per existing deterministic import. Provider handles
-- never go in workpiece events, manifests, job payloads or client receipts.
create table tongs.hammer_import_transfers(
 import_id uuid primary key references tongs.hammer_recording_import_requests(id) on delete restrict,
 handle text check(length(handle) between 1 and 4096),
 next_byte bigint not null default 0 check(next_byte>=0),
 lease uuid, lease_end timestamptz,
 expires_at timestamptz not null default clock_timestamp()+interval '23 hours',
 verified_at timestamptz, verified_object uuid, verified_version text,
 check((lease is null)=(lease_end is null))
);
alter table tongs.hammer_import_transfers owner to postgres;
alter table tongs.hammer_import_transfers enable row level security;
revoke all on tongs.hammer_import_transfers from public,anon,authenticated,service_role;

-- Existing billing identity and quota remain authoritative at object creation.
-- The advisory lock also serializes outstanding import holds for one payer.
-- Private physical binding for a Forge Cloud logical key. No public object addresses.
create table tongs.media_generations (
 id uuid primary key default gen_random_uuid(), operation uuid not null unique,
 workspace_id uuid not null references tongs.workspaces(id) on delete restrict,
 workpiece_id uuid not null references tongs.episodes(id) on delete restrict,
 payer uuid not null, actor uuid not null,
 purpose text not null check(purpose in ('import','asset','proxy','checkpoint','wave','video')),
 provider text not null check(provider='r2'), scope text not null check(scope ~ '^[a-z0-9-]{3,63}$'),
 logical_key text not null unique, revision text not null check(revision ~ '^[0-9a-f]{64}$'),
 byte_count bigint not null check(byte_count between 1 and 83886080000),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 phase text not null default 'reserved' check(phase in ('reserved','uploading','sealing','verified','cancelled','aborting')),
 upload_id text, claims jsonb not null default '{}', part_receipts jsonb not null default '{}', object_version text,
 created_at timestamptz not null default clock_timestamp(), verified_at timestamptz,
 unique(scope,id), check ((phase='verified')=(verified_at is not null and object_version is not null))
);
alter table tongs.media_generations owner to postgres;
alter table tongs.media_generations enable row level security;
revoke all on table tongs.media_generations from public,anon,authenticated,service_role;
create index media_generations_payer on tongs.media_generations(payer,phase);

-- Retain the exact legacy attribution, quarantine and size rules. Pending
-- bytes count against competing writes, separately from displayed occupancy.
alter function tongs._storage_capacity_usage(uuid,uuid) rename to _supabase_capacity_usage;
revoke all on function tongs._supabase_capacity_usage(uuid,uuid) from public,anon,authenticated,service_role;
create function tongs._storage_capacity_usage(p_owner uuid,p_exclude uuid default null)
returns jsonb language sql volatile security definer set search_path=pg_catalog as $$
 with prior as (select tongs._supabase_capacity_usage(p_owner,p_exclude) v), media as (
 select coalesce(sum(byte_count) filter(where phase='verified'),0) stored,
 count(*) filter(where phase='verified') retained,
 coalesce(sum(byte_count) filter(where phase not in ('verified','cancelled')),0) held
 from tongs.media_generations where payer=p_owner
 ) select v||jsonb_build_object('used_bytes',(v->>'used_bytes')::numeric+stored+
  case when p_exclude is null then 0 else held end,'reserved_bytes',held,
  'retained_objects',(v->>'retained_objects')::bigint+retained) from prior,media
$$;
alter function tongs._storage_capacity_usage(uuid,uuid) owner to postgres;
revoke all on function tongs._storage_capacity_usage(uuid,uuid) from public,anon,authenticated,service_role;

create function tongs._media_collision() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.bucket_id='forge-workpieces' then
  perform pg_advisory_xact_lock(hashtextextended('forge-media-key:'||new.name,0));
  if exists(select from tongs.media_generations where logical_key=new.name and phase<>'cancelled')
  then raise exception 'Physical key conflict';end if;
 end if;
 return new;
end$$;
alter function tongs._media_collision() owner to postgres;
revoke all on function tongs._media_collision() from public,anon,authenticated,service_role;
create trigger forge_media_collision before insert or update of bucket_id,name on storage.objects
 for each row execute function tongs._media_collision();

-- Service calls only, after identity verification. A proof records verified
-- storage. Publishing still goes through the recording or fenced job RPC.
create function tongs.media_transition(p_actor uuid,p_operation uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare g tongs.media_generations%rowtype; owner_id uuid; u jsonb; ent jsonb; held numeric;
 w uuid:=(p_data->>'workspace')::uuid; e uuid:=(p_data->>'episode')::uuid;
 amount bigint:=(p_data->>'bytes')::bigint; k text:=p_data->>'key'; part text:=p_data->>'part';
 receipt jsonb:=p_data->'receipt'; total int;
begin
 if auth.role() is distinct from 'service_role' or current_setting('transaction_isolation')<>'read committed'
   or p_actor is null or p_operation is null or not coalesce(tongs.is_account_admitted(p_actor),false)
 then raise exception 'Denied';end if;
 select x.created_by into strict owner_id from tongs.workspaces x join tongs.episodes y on y.workspace_id=x.id
 where x.id=w and y.id=e for share;
 if owner_id is distinct from p_actor then
  perform 1 from tongs.workspace_members where workspace_id=w and user_id=p_actor and role in ('admin','editor','owner') for share;
  if not found then raise exception 'Editor required';end if;
 end if;
 if k is null or k !~ ('^workpieces/'||e||'/[a-zA-Z0-9._:/-]+$') or k ~ '(^|/)\.\.?(/|$)|//' or length(k)>768
 then raise exception 'Invalid logical key';end if;
 if p_data->>'purpose'='import' then
  perform 1 from tongs.hammer_recording_import_requests where id=p_operation for update;
 elsif p_data->>'purpose'='video' and p_action not in ('cancel','aborted','read') then
  -- Follow the publication lock order. Never trust a runner merely because
  -- a previous call by that runner received a grant.
  perform tongs.hammer_picture_fence(p_operation,p_data->>'runner',(p_data->>'epoch')::int,
   (p_data->>'attempt')::uuid,'pulse',null,null,null,null);
 elsif p_data->>'purpose'='checkpoint' and p_action not in ('cancel','aborted') then
  perform tongs.hammer_picture_fence((p_data->>'job')::uuid,p_data->>'runner',(p_data->>'epoch')::int,
   (p_data->>'attempt')::uuid,'pulse',null,null,null,null);
  if not exists(select from tongs.workpiece_jobs j where j.id=(p_data->>'job')::uuid and j.requested_by=p_actor
   and j.workpiece_id=e and j.workspace_id=w and j.payload_json->>'operation_fingerprint'=p_data->>'revision'
   and p_operation=left(encode(sha256(convert_to(j.id::text||':'||(p_data->>'start'),'UTF8')),'hex'),32)::uuid
   and (p_data->>'start')::integer>=0)
  then raise exception 'Checkpoint scope';end if;
 elsif p_data->>'purpose'='wave' and p_action not in ('cancel','aborted','read') then
  perform 1 from tongs.hammer_audio_render_operations a join tongs.episodes ep on ep.id=a.workpiece_id
   where a.workspace_id=w and a.workpiece_id=e and a.created_by=p_actor and ep.active_revision_id=a.recording_revision_id
   and a.operation_fingerprint=p_data->>'revision' and a.operation_id=p_data->>'render'
   and a.state in ('pending','rendering') and p_operation=left(a.operation_fingerprint,32)::uuid
   and k ~ ('^workpieces/'||e||'/hammer/render/studio-rack/'||e||'/[a-z0-9_.-]+--[0-9a-f]{12}[.]wav$')
   for share;
  if not found then raise exception 'Audio authority';end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('forge-media-key:'||k,0));
 perform pg_advisory_xact_lock(hashtextextended('forge-storage-capacity:'||owner_id::text,0));
 select * into g from tongs.media_generations where operation=p_operation for update;
 if not found then
  if p_action is distinct from 'reserve' or exists(select from tongs.assets where storage_bucket='forge-workpieces' and storage_key=k)
    or exists(select from tongs.workpiece_files where storage_bucket='forge-workpieces' and storage_key=k)
    or exists(select from storage.objects where bucket_id='forge-workpieces' and name=k)
  then raise exception 'Missing or conflicting operation';end if;
  if p_data->>'purpose'='import' then
   perform 1 from tongs.hammer_recording_import_requests r where r.id=p_operation and r.imported_by=p_actor
    and r.workspace_id=w and r.workpiece_id=e and r.expected_media_hash=p_data->>'sha256'
    and r.expected_media_bytes=amount and r.storage_key=k and r.storage_bucket='forge-workpieces'
    and r.storage_key='workpieces/'||e||'/'||r.media_path
    and r.media_path ~ ('^recordings/imports/'||r.operation_id||'/'||r.expected_media_hash||'[.][a-z0-9]+$')
    and r.request_fingerprint=p_data->>'revision' and r.state<>'committed' for update;
   if not found or exists(select from tongs.hammer_import_transfers where import_id=p_operation)
   then raise exception 'Invalid import';end if;
  elsif p_data->>'purpose'='video' then
   if not exists(select from tongs.workpiece_jobs j where j.id=p_operation and j.workspace_id=w
    and j.workpiece_id=e and j.requested_by=p_actor and j.status='running' and j.lease_expires_at>clock_timestamp()
    and j.job_type='hammer_final_video_render' and j.payload_json->>'operation_fingerprint'=p_data->>'revision'
    and j.payload_json->>'operation_id'='hammer-video:'||(p_data->>'revision')
    and k='workpieces/'||e||'/hammer/renders/video/'||(j.payload_json->>'operation_id')||'.mp4')
   then raise exception 'Video authority';end if;
  elsif p_data->>'purpose'<>'wave' and not coalesce(k='workpieces/'||e||'/media/'||(p_data->>'purpose')||'/'||p_operation,false)
  then raise exception 'Invalid derivative';end if;
  insert into tongs.media_generations(operation,workspace_id,workpiece_id,payer,actor,purpose,provider,scope,logical_key,revision,byte_count,sha256)
   values(p_operation,w,e,owner_id,p_actor,p_data->>'purpose','r2',p_data->>'scope',k,p_data->>'revision',amount,p_data->>'sha256')
   returning * into g;
 end if;
 if (w,e,owner_id,k,amount,p_data->>'sha256',p_data->>'revision',p_data->>'purpose',p_data->>'scope')
   is distinct from (g.workspace_id,g.workpiece_id,g.payer,g.logical_key,g.byte_count,g.sha256,g.revision,g.purpose,g.scope)
   or (p_action is distinct from 'read' and p_actor<>g.actor)
 then raise exception 'Identity conflict';end if;
 if p_action='read' then
  if g.phase<>'verified' then raise exception 'Unverified media';end if;
  return to_jsonb(g)-'upload_id'-'part_receipts';
 end if;
 if g.phase='verified' and p_action in ('reserve','verify') then
  if p_action='verify' and p_data->>'version' is distinct from g.object_version then raise exception 'Changed version';end if;
  return to_jsonb(g);
 end if;
 if p_action in ('reserve','seal','claim','verify') then
  ent:=tongs._storage_capacity_entitlement(owner_id);
  u:=tongs._storage_capacity_usage(owner_id);
  select coalesce(sum(i.expected_media_bytes),0) into held
  from tongs.hammer_import_transfers h join tongs.hammer_recording_import_requests i on h.import_id=i.id
  join tongs.workspaces x on x.id=i.workspace_id where x.created_by=owner_id and i.state<>'committed'
   and h.expires_at>clock_timestamp() and not exists(select from storage.objects z where z.name=i.storage_key
    and z.bucket_id=i.storage_bucket and (z.metadata->>'size')::bigint=i.expected_media_bytes
    and z.user_metadata#>>'{forge_user_authority,actor_user_id}'=i.imported_by::text
    and z.user_metadata#>>'{forge_user_authority,workspace_id}'=i.workspace_id::text);
  if coalesce((u->>'unknown_size_objects')::bigint,1)<>0 or coalesce((u->>'unattributed_objects')::bigint,1)<>0
   or (ent->>'term' is distinct from 'forge.owner-storage.v1' and not coalesce(
    (u->>'used_bytes')::numeric+(u->>'reserved_bytes')::numeric+held <= (ent->>'total_bytes')::numeric,false))
  then raise exception 'Account capacity';end if;
 end if;
 total:=((amount-1)/8388608+1)::int;
 if p_action='reserve' and g.phase in ('reserved','uploading','sealing','aborting','cancelled') then return to_jsonb(g)-'claims';
 elsif p_action='claim' and g.phase='uploading' and part ~ '^[1-9][0-9]{0,4}$' and part::int<=total
   and p_data->>'hash' ~ '^[0-9a-f]{64}$' then
  if g.claims ? part and g.claims->>part is distinct from p_data->>'hash' then raise exception 'Changed part';end if;
  g.claims:=g.claims||jsonb_build_object(part,p_data->>'hash');
 elsif p_action='open' and g.phase='reserved' and length(p_data->>'upload') between 1 and 2048 then
  g.upload_id:=p_data->>'upload';g.phase:='uploading';
 elsif p_action='part' and g.phase='uploading' and part ~ '^[1-9][0-9]{0,4}$' and part::int<=total
  and (not (p_data ? 'generation') or p_data->>'generation'=g.id::text)
  and g.claims->>part=receipt->>'hash' and receipt->>'hash' ~ '^[0-9a-f]{64}$' and length(receipt->>'etag') between 1 and 256
  and (receipt->>'bytes')::bigint=least(8388608,amount-(part::bigint-1)*8388608) then
  if g.part_receipts ? part and g.part_receipts->part is distinct from receipt then raise exception 'Changed part';end if;
  g.part_receipts:=g.part_receipts||jsonb_build_object(part,receipt);
 elsif p_action='seal' and g.phase='uploading' and (select count(*) from jsonb_object_keys(g.part_receipts))=total then
  g.phase:='sealing';
 elsif p_action='verify' and g.phase='sealing' and length(p_data->>'version') between 1 and 512 then
  g.object_version:=p_data->>'version';g.verified_at:=clock_timestamp();g.phase:='verified';
 elsif p_action='cancel' and g.phase in ('reserved','uploading','aborting') then g.phase:='aborting';
 elsif p_action='aborted' and g.phase='aborting' then g.phase:='cancelled';
 else raise exception 'Invalid media transition';end if;
 update tongs.media_generations set claims=g.claims,phase=g.phase,upload_id=g.upload_id,part_receipts=g.part_receipts,
   verified_at=g.verified_at,object_version=g.object_version where id=g.id;
 if p_action in ('claim','part') then
  return (to_jsonb(g)-'part_receipts'-'claims')||jsonb_build_object('part_receipts',
    case when g.part_receipts ? part then jsonb_build_object(part,g.part_receipts->part) else '{}'::jsonb end);
 end if;
 return to_jsonb(g)-'claims';
end$$;
alter function tongs.media_transition(uuid,uuid,text,jsonb) owner to postgres;
revoke all on function tongs.media_transition(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function tongs.media_transition(uuid,uuid,text,jsonb) to service_role;

-- Called after the existing route's file-level authorization. Never sign a
-- pending generation, a checkpoint or an unregistered object for playback.
create function tongs.resolve_media_generation(p_actor uuid,p_workspace uuid,p_episode uuid,p_key text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare g tongs.media_generations%rowtype;
begin
 if auth.role() is distinct from 'service_role' or not coalesce(tongs.is_account_admitted(p_actor),false)
  or not exists(select from tongs.workspaces w join tongs.episodes e on e.workspace_id=w.id
   where w.id=p_workspace and e.id=p_episode and (w.created_by=p_actor or exists(
    select from tongs.workspace_members m where m.workspace_id=w.id and m.user_id=p_actor
      and m.role in ('owner','editor','admin','viewer'))))
  or not coalesce(p_key like 'workpieces/'||p_episode||'/%',false) then raise exception 'Denied'; end if;
 select * into g from tongs.media_generations where logical_key=p_key;
 if not found or g.phase='cancelled' then return null;end if;
 if g.workspace_id<>p_workspace or g.workpiece_id<>p_episode or g.phase<>'verified' or not (
  (g.purpose='import' and exists(select from tongs.hammer_recording_import_requests i where i.id=g.operation
    and i.workspace_id=p_workspace and i.workpiece_id=p_episode and i.state='committed' and i.storage_key=p_key
    and i.verified_media_bytes=g.byte_count and i.verified_media_hash=g.sha256))
  or (g.purpose in ('video','asset','wave','proxy') and exists(select from tongs.assets a where
    a.workspace_id=p_workspace and a.workpiece_id=p_episode and a.storage_key=p_key and a.bytes=g.byte_count
    and a.status='ready' and a.content_hash=g.sha256 and a.storage_bucket='forge-workpieces')))
 then raise exception 'Unregistered media';end if;
 return to_jsonb(g)-'upload_id'-'claims'-'part_receipts';
end$$;
alter function tongs.resolve_media_generation(uuid,uuid,uuid,text) owner to postgres;
revoke all on function tongs.resolve_media_generation(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function tongs.resolve_media_generation(uuid,uuid,uuid,text) to service_role;

-- An asset at a private logical key cannot become ready by echoing a hash
-- while the physical generation is missing or unverified.
create function tongs._guard_media_registration() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare g tongs.media_generations%rowtype;
begin
 if new.storage_bucket='forge-workpieces' and new.status='ready' then
  perform pg_advisory_xact_lock(hashtextextended('forge-media-key:'||new.storage_key,0));
  select * into g from tongs.media_generations where logical_key=new.storage_key and phase<>'cancelled';
  if found and (g.phase<>'verified' or (g.workspace_id,g.workpiece_id,g.sha256,g.byte_count)
    is distinct from (new.workspace_id,new.workpiece_id,new.content_hash,new.bytes)
    or g.purpose not in ('video','wave','asset','proxy')
    or (g.purpose in ('video','wave') and (new.created_by is distinct from g.actor
     or new.operation_fingerprint is distinct from g.revision
     or (g.purpose='video' and new.operation_id is distinct from 'hammer-video:'||g.revision)
     or (g.purpose='wave' and not exists(select from tongs.hammer_audio_render_operations a
      where a.operation_id=new.operation_id and a.operation_fingerprint=g.revision and a.workpiece_id=g.workpiece_id
       and a.workspace_id=g.workspace_id and a.created_by=g.actor))
     or new.asset_kind is distinct from
       (case when g.purpose='wave' then 'hammer_audio_master' else 'hammer_video_master' end))))
  then raise exception 'Unverified generation';end if;
 end if;
 return new;
end$$;
alter function tongs._guard_media_registration() owner to postgres;
revoke all on function tongs._guard_media_registration() from public,anon,authenticated,service_role;
create trigger private_media_registration before insert or update on tongs.assets
 for each row execute function tongs._guard_media_registration();

create function tongs.hammer_import_part(p_id uuid,p_actor uuid,p_fingerprint text,p_lease uuid,
 p_action text,p_position bigint,p_handle text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 r tongs.hammer_recording_import_requests%rowtype;
 s tongs.hammer_import_transfers%rowtype;
 payer uuid; used jsonb; quota bigint; reserved numeric; cap bigint; entitlement jsonb; obj storage.objects%rowtype;
begin
 if auth.role() is distinct from 'service_role' or p_actor is null or p_lease is null
   or not coalesce(tongs.is_account_admitted(p_actor),false) then raise exception 'Denied'; end if;
 select * into strict r from tongs.hammer_recording_import_requests
 where id=p_id and imported_by=p_actor and request_fingerprint=p_fingerprint
 and storage_bucket='forge-workpieces' and storage_key='workpieces/'||workpiece_id||'/'||media_path
 and media_path like 'recordings/imports/'||operation_id||'/'||expected_media_hash||'.%'
 and expected_media_bytes>0 and state<>'committed' for update;
 select w.created_by into strict payer from tongs.workspaces w
 join tongs.episodes e on e.workspace_id=w.id and e.id=r.workpiece_id
 where w.id=r.workspace_id and (w.created_by=p_actor or exists(select from tongs.workspace_members m
 where m.workspace_id=w.id and m.user_id=p_actor and m.role in ('owner','editor','admin')));
 perform pg_advisory_xact_lock(hashtextextended('forge-storage-capacity:'||payer::text,0));
 select * into s from tongs.hammer_import_transfers where import_id=p_id for update;
 if exists(select from tongs.media_generations where operation=p_id and phase<>'cancelled') then raise exception 'Provider conflict';end if;
 if p_action='attest' then
   select * into strict obj from storage.objects where bucket_id=r.storage_bucket and name=r.storage_key
     and (metadata->>'size')::bigint=r.expected_media_bytes for share;
   insert into tongs.hammer_import_transfers(import_id,next_byte,verified_at,verified_object,verified_version)
     values(p_id,r.expected_media_bytes,clock_timestamp(),obj.id,obj.version)
   on conflict(import_id) do update set verified_at=excluded.verified_at,expires_at=excluded.expires_at,
     verified_object=excluded.verified_object,verified_version=excluded.verified_version
   where hammer_import_transfers.handle is null;
   if not found then raise exception 'Transfer conflict'; end if;
   return jsonb_build_object('offset',r.expected_media_bytes);
 end if;
 if p_action='claim' then
   if s.expires_at<=clock_timestamp() then
     if exists(select from storage.objects where bucket_id=r.storage_bucket and name=r.storage_key)
       then raise exception 'Reconcile existing original'; end if;
     -- Preserve identity. Only discard a provider locator after its 24h lifetime.
     if clock_timestamp()<s.expires_at+interval '1 hour' then raise exception 'Transfer expiring'; end if;
     s.import_id:=null;
   end if;
   if s.import_id is null then
     select file_size_limit into strict cap from storage.buckets where id=r.storage_bucket and not public;
     if cap is not null and cap<r.expected_media_bytes then raise exception 'Object capacity'; end if;
     entitlement:=tongs._storage_capacity_entitlement(payer);
     quota:=(entitlement->>'total_bytes')::bigint;
     used:=tongs._storage_capacity_usage(payer);
     select coalesce(sum(i.expected_media_bytes),0) into reserved
     from tongs.hammer_import_transfers h join tongs.hammer_recording_import_requests i on h.import_id=i.id
     join tongs.workspaces w on w.id=i.workspace_id where w.created_by=payer
     and i.state<>'committed' and h.expires_at>clock_timestamp()
     and not exists(select from storage.objects z where z.name=i.storage_key and z.bucket_id=i.storage_bucket
       and (z.metadata->>'size')::bigint=i.expected_media_bytes and z.user_metadata#>>'{forge_user_authority,actor_user_id}'=i.imported_by::text
       and z.user_metadata#>>'{forge_user_authority,workspace_id}'=i.workspace_id::text);
     if coalesce((used->>'unknown_size_objects')::bigint,1)<>0 or coalesce((used->>'unattributed_objects')::bigint,1)<>0
       or (entitlement->>'term' is distinct from 'forge.owner-storage.v1' and not coalesce((used->>'used_bytes')::numeric+(used->>'reserved_bytes')::numeric+reserved+r.expected_media_bytes<=quota,false))
     then raise exception 'Account capacity'; end if;
     insert into tongs.hammer_import_transfers(import_id) values(p_id) on conflict(import_id) do update set handle=null,lease=null,lease_end=null,
       next_byte=0,verified_at=null,verified_object=null,verified_version=null,expires_at=excluded.expires_at returning * into s;
   end if;
   if s.lease_end>clock_timestamp() or s.expires_at<=clock_timestamp() then raise exception 'Transfer unavailable'; end if;
   update tongs.hammer_import_transfers set lease=p_lease,lease_end=least(s.expires_at,clock_timestamp()+interval '120 seconds') where import_id=p_id;
   return jsonb_build_object('handle',s.handle,'offset',s.next_byte);
 end if;
 if s.lease is distinct from p_lease or s.lease_end<=clock_timestamp() or p_position is null
   or p_position<s.next_byte or p_position>r.expected_media_bytes then raise exception 'Stale transfer'; end if;
 if p_action='bind' and s.handle is null and p_handle is not null and p_position=0 then
   update tongs.hammer_import_transfers set handle=p_handle where import_id=p_id;
 elsif p_action='release' and s.handle is not distinct from p_handle then
   update tongs.hammer_import_transfers set next_byte=p_position,lease=null,lease_end=null where import_id=p_id;
 elsif p_action='verify' and p_position=r.expected_media_bytes and s.handle=p_handle then
   select o.* into strict obj from storage.objects o where o.name=r.storage_key and o.bucket_id=r.storage_bucket
    and (o.metadata->>'size')::bigint=p_position and o.user_metadata#>>'{forge_user_authority,actor_user_id}'=p_actor::text
    and o.user_metadata#>>'{forge_user_authority,workspace_id}'=r.workspace_id::text for share;
   update tongs.hammer_import_transfers set next_byte=p_position,verified_at=clock_timestamp(),verified_object=obj.id,verified_version=obj.version,
    lease=null,lease_end=null where import_id=p_id;
 else raise exception 'Invalid transfer transition'; end if;
 return jsonb_build_object('offset',p_position);
end$$;
alter function tongs.hammer_import_part(uuid,uuid,text,uuid,text,bigint,text) owner to postgres;
revoke all on function tongs.hammer_import_part(uuid,uuid,text,uuid,text,bigint,text) from public,anon,authenticated,service_role;
grant execute on function tongs.hammer_import_part(uuid,uuid,text,uuid,text,bigint,text) to service_role;

-- A browser cannot finalize a reserved transfer by echoing the declared hash.
-- Bellows stays on the separately authorized sealed capture route.
create function tongs._hammer_check_transfer() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare s tongs.hammer_import_transfers%rowtype;
begin
 select * into s from tongs.hammer_import_transfers where import_id=new.id;
 if new.storage_bucket='bellows-capture' and exists(select from tongs.bellows_hammer_handoff_receipts b
   join tongs.bellows_capture_packages p on p.id=b.package_id and p.workspace_id=b.workspace_id and p.workpiece_id=b.workpiece_id
   join tongs.bellows_segments v on v.session_id=p.session_id and v.id=new.provenance->>'segment_id'
   where p.session_id=new.provenance->>'session_id' and v.storage_key=new.storage_key and v.storage_bucket=new.storage_bucket
   and v.integrity_state='verified' and v.sha256=new.verified_media_hash and v.byte_length=new.verified_media_bytes
   and b.workspace_id=new.workspace_id and b.workpiece_id=new.workpiece_id and b.created_by=auth.uid()
   and b.operation_id=new.operation_id and b.created_by=new.imported_by and b.state in ('pending','recoverable_failure'))
 then return new; end if;
 if new.storage_bucket='forge-workpieces' and new.imported_by=auth.uid() and tongs.is_account_admitted(new.imported_by)
   and exists(select from tongs.media_generations g where g.operation=new.id and g.purpose='import'
    and g.phase='verified' and g.actor=new.imported_by and g.logical_key=new.storage_key
    and g.workspace_id=new.workspace_id and g.workpiece_id=new.workpiece_id and g.revision=new.request_fingerprint
    and g.byte_count=new.verified_media_bytes and g.sha256=new.verified_media_hash and g.sha256=new.expected_media_hash)
 then return new;end if;
 if s.import_id is null then raise exception 'Missing transfer'; end if;
 if not exists(select from storage.objects where id=s.verified_object and version is not distinct from s.verified_version
    and name=new.storage_key and bucket_id='forge-workpieces' and bucket_id=new.storage_bucket and (metadata->>'size')::bigint=s.next_byte)
   or (s.verified_at is null or s.expires_at<=clock_timestamp() or new.imported_by is distinct from auth.uid()
    or new.verified_media_bytes is distinct from s.next_byte or new.verified_media_hash is distinct from new.expected_media_hash
    or not coalesce(tongs.is_account_admitted(new.imported_by),false))
 then raise exception 'Unverified transfer'; end if;
 return new;
end$$;
alter function tongs._hammer_check_transfer() owner to postgres;
revoke all on function tongs._hammer_check_transfer() from public,anon,authenticated,service_role;
create trigger hammer_import_transfer_proof before update of state on tongs.hammer_recording_import_requests
 for each row when (new.state='committed' and old.state<>'committed') execute function tongs._hammer_check_transfer();

-- Checkpoints are evidence belonging to existing workpiece jobs, never a
-- separate queue. No capability URLs or free-form worker state are stored.
create table tongs.hammer_picture_checkpoints(
 job_id uuid not null references tongs.workpiece_jobs(id) on delete restrict,
 attempt_id uuid not null references tongs.hammer_video_render_attempts(attempt_id) on delete restrict,
 operation_fingerprint text not null check(operation_fingerprint~'^[0-9a-f]{64}$'),
 frame_start integer not null check(frame_start>=0),
 frame_end integer not null check(frame_end>frame_start),
 sha256 text not null check(sha256~'^[0-9a-f]{64}$'),
 byte_count bigint not null check(byte_count>0 and byte_count<=1073741824),
 created_at timestamptz not null default clock_timestamp(),
 primary key(job_id,frame_start)
);
alter table tongs.hammer_picture_checkpoints owner to postgres;
alter table tongs.hammer_picture_checkpoints enable row level security;
revoke all on tongs.hammer_picture_checkpoints from public,anon,authenticated,service_role;

create function tongs.hammer_picture_fence(p_job uuid,p_runner text,p_epoch int,p_attempt uuid,
 p_action text,p_start int,p_end int,p_sha text,p_bytes bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare j tongs.workpiece_jobs%rowtype; o tongs.hammer_video_render_operations%rowtype;
 a tongs.hammer_video_render_attempts%rowtype; c tongs.hammer_picture_checkpoints%rowtype;
 deadline timestamptz; last_frame int;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Denied'; end if;
 select * into strict j from tongs.workpiece_jobs where id=p_job and job_type='hammer_final_video_render'
   and status='running' and runner_id=p_runner and attempt_count=p_epoch for update;
 perform tongs.require_account_admission(j.requested_by);
 perform 1 from tongs.workspaces w where w.id=j.workspace_id and (w.created_by=j.requested_by or exists(
   select from tongs.workspace_members where workspace_id=w.id and user_id=j.requested_by and role in ('owner','editor','admin'))) for share;
 if not found then raise exception 'Editor required'; end if;
 select * into strict o from tongs.hammer_video_render_operations where operation_id=j.payload_json->>'operation_id'
   and operation_fingerprint=j.payload_json->>'operation_fingerprint' and workspace_id=j.workspace_id
   and workpiece_id=j.workpiece_id and created_by=j.requested_by and state='rendering' for update;
 select * into strict a from tongs.hammer_video_render_attempts where attempt_id=p_attempt and lease_owner=p_runner
   and operation_id=o.operation_id and state in ('reserved','running') for update;
 if exists(select from tongs.hammer_video_render_attempts where operation_id=o.operation_id and attempt_number>a.attempt_number)
 then raise exception 'Superseded attempt'; end if;
 -- Recovery never automatically retries an ambiguous publication.
 if p_action='interrupt' and j.lease_expires_at<=clock_timestamp() and a.lease_expires_at<=clock_timestamp() then
   update tongs.hammer_video_render_attempts set state='cancelled',updated_at=clock_timestamp() where attempt_id=p_attempt;
   update tongs.hammer_video_render_operations set state='outcome_unknown',updated_at=clock_timestamp() where operation_id=o.operation_id;
   update tongs.workpiece_jobs set status='failed',error_code='verification_required',lease_expires_at=null where id=p_job;
   return jsonb_build_object('state','verification_required');
 end if;
 if not coalesce(j.lease_expires_at>clock_timestamp() and a.lease_expires_at>clock_timestamp(),false)
 then raise exception 'Expired attempt'; end if;
 deadline:=least(a.lease_expires_at,clock_timestamp()+interval '2 minutes');
 if p_action='pulse' then
   update tongs.workpiece_jobs set heartbeat_at=clock_timestamp(),lease_expires_at=deadline where id=p_job;
 elsif p_action='record' then
   select coalesce(max(frame_end),0) into last_frame from tongs.hammer_picture_checkpoints where job_id=p_job;
   select * into c from tongs.hammer_picture_checkpoints where job_id=p_job and frame_start=p_start;
   if found then
     if (c.frame_end,c.sha256,c.byte_count,c.operation_fingerprint) is distinct from (p_end,p_sha,p_bytes,o.operation_fingerprint)
     then raise exception 'Checkpoint conflict'; end if;
   else
     if p_start is distinct from last_frame then raise exception 'Discontinuous checkpoint'; end if;
     insert into tongs.hammer_picture_checkpoints(job_id,attempt_id,operation_fingerprint,frame_start,frame_end,sha256,byte_count)
     values(p_job,p_attempt,o.operation_fingerprint,p_start,p_end,p_sha,p_bytes);
   end if;
 elsif p_action='lookup' then
   select * into c from tongs.hammer_picture_checkpoints where job_id=p_job and frame_start=p_start
     and operation_fingerprint=o.operation_fingerprint;
   return jsonb_build_object('end',c.frame_end,'bytes',c.byte_count,'sha256',c.sha256);
 else raise exception 'Unexpected fence action'; end if;
 return jsonb_build_object('state','active','until',deadline);
end$$;
alter function tongs.hammer_picture_fence(uuid,text,int,uuid,text,int,int,text,bigint) owner to postgres;
revoke all on function tongs.hammer_picture_fence(uuid,text,int,uuid,text,int,int,text,bigint) from public,anon,authenticated,service_role;
grant execute on function tongs.hammer_picture_fence(uuid,text,int,uuid,text,int,int,text,bigint) to service_role;

-- Prevent an expired or replaced attempt committing via the legacy RPC.
create function tongs._hammer_attempt_transition() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.state='completed' and not coalesce(old.lease_expires_at>clock_timestamp(),false)
   or exists(select from tongs.hammer_video_render_attempts where operation_id=old.operation_id and attempt_number>old.attempt_number)
 then raise exception 'Expired or superseded video attempt'; end if;
 return new;
end$$;
alter function tongs._hammer_attempt_transition() owner to postgres;
revoke all on function tongs._hammer_attempt_transition() from public,anon,authenticated,service_role;
create trigger hammer_attempt_transition before update of state on tongs.hammer_video_render_attempts
 for each row when(new.state in ('completed','failed','outcome_unknown') and old.state in ('reserved','running'))
 execute function tongs._hammer_attempt_transition();
create function tongs._hammer_operation_transition() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if exists(select from tongs.hammer_video_render_attempts where operation_id=old.operation_id and state in ('reserved','running'))
 then raise exception 'Active video attempt'; end if;
 return new;
end$$;
alter function tongs._hammer_operation_transition() owner to postgres;
revoke all on function tongs._hammer_operation_transition() from public,anon,authenticated,service_role;
create trigger hammer_operation_transition before update of state on tongs.hammer_video_render_operations
 for each row when(new.state in ('failed','outcome_unknown') and old.state='rendering')
 execute function tongs._hammer_operation_transition();
-- The job and attempt stay locked through the existing registrar. An expired
-- caller cannot race a handoff or cancel between heartbeat and registration.
create function tongs.commit_hammer_fenced_master(p_job uuid,p_runner text,p_epoch int,p_attempt uuid,p_master jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare j tongs.workpiece_jobs%rowtype; ev jsonb:=p_master->'p_render_evidence';
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Denied'; end if;
 perform tongs.hammer_picture_fence(p_job,p_runner,p_epoch,p_attempt,'pulse',null,null,null,null);
 select * into strict j from tongs.workpiece_jobs where id=p_job for update;
 if (p_master->>'p_operation_id',p_master->>'p_operation_fingerprint',p_master->>'p_attempt_id')
   is distinct from (j.payload_json->>'operation_id',j.payload_json->>'operation_fingerprint',p_attempt::text)
 then raise exception 'Job identity mismatch'; end if;
 perform 1 from tongs.account_admissions where user_id=j.requested_by and effective_state='admitted' for share;
 if not found then raise exception 'Admission required'; end if;
 if not exists(select from tongs.workspaces where id=j.workspace_id and created_by=j.requested_by) then
   perform 1 from tongs.workspace_members where workspace_id=j.workspace_id and user_id=j.requested_by
     and role in ('owner','editor','admin') for share;
   if not found then raise exception 'Editor required'; end if;
 end if;
 if p_master->>'p_path' is distinct from ('hammer/renders/video/'||(p_master->>'p_operation_id')||'.mp4')
   or p_master->>'p_storage_bucket' is distinct from 'forge-workpieces'
   or p_master->>'p_storage_key' is distinct from ('workpieces/'||j.workpiece_id||'/'||(p_master->>'p_path'))
   or p_master->>'p_mime_type' is distinct from 'video/mp4' or (p_master->>'p_fps')::numeric is distinct from 30
   or not exists(select from tongs.hammer_video_render_operations where operation_id=p_master->>'p_operation_id'
       and recording_revision_id::text=ev->>'recording_revision_id' and audio_master_asset_id::text=ev->>'audio_master_asset_id'
       and composition_revision=(j.payload_json->>'composition_revision')::bigint
       and composition_fingerprint=j.payload_json->>'composition_fingerprint'
       and recording_revision_id::text=j.payload_json->>'recording_revision_id'
       and render_plan_fingerprint=j.payload_json->>'render_plan_fingerprint'
       and audio_master_asset_id::text=j.payload_json->>'audio_master_asset_id'
       and output_profile_id=j.payload_json->>'output_profile_id'
       and (output_profile_id='hammer-video-master-mp4-v1' or
         (output_profile_id='hammer-video-720p30-v1' and p_master->>'p_width'='1280' and p_master->>'p_height'='720') or
         (output_profile_id='hammer-video-1080p30-v1' and p_master->>'p_width'='1920' and p_master->>'p_height'='1080')) and renderer_version='hammer-kernel-v5')
 then raise exception 'Master scope mismatch'; end if;
 perform 1 from storage.objects where bucket_id='forge-workpieces' and name=p_master->>'p_storage_key'
  and (metadata->>'size')::bigint=(p_master->>'p_byte_size')::bigint for share;
 if not found and not exists(select from tongs.media_generations g where g.purpose='video'
    and g.phase='verified' and g.workspace_id=j.workspace_id and g.workpiece_id=j.workpiece_id
    and g.actor=j.requested_by and g.operation=j.id and 'hammer-video:'||g.revision=p_master->>'p_operation_id'
    and g.logical_key=p_master->>'p_storage_key' and g.revision=p_master->>'p_operation_fingerprint'
    and g.sha256=p_master->>'p_content_hash' and g.byte_count=(p_master->>'p_byte_size')::bigint)
 then raise exception 'Master not stored'; end if;
 return tongs.commit_hammer_video_master(p_master->>'p_operation_id',p_master->>'p_operation_fingerprint',p_attempt,
   p_master->>'p_path','video/mp4',(p_master->>'p_byte_size')::bigint,p_master->>'p_content_hash',
   'forge-workpieces',p_master->>'p_storage_key',(p_master->>'p_duration_ms')::bigint,
   (p_master->>'p_width')::int,(p_master->>'p_height')::int,30,ev,p_master->>'p_acknowledged_result_fingerprint');
end$$;
alter function tongs.commit_hammer_fenced_master(uuid,text,int,uuid,jsonb) owner to postgres;
revoke all on function tongs.commit_hammer_fenced_master(uuid,text,int,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function tongs.commit_hammer_fenced_master(uuid,text,int,uuid,jsonb) to service_role;
commit;
