-- Resource admission only; reuses the existing deployment-wide native gate.
begin;
create table tongs.brand_video_inspection_leases (
 worker_id uuid primary key references tongs.native_media_leases(worker_id) on delete cascade,
 revision_id uuid not null unique references tongs.brand_asset_revisions(id),
 object_id uuid not null references storage.objects(id), object_version text not null,
 expected_bytes bigint not null check(expected_bytes between 1 and 33554432)
);
alter table tongs.brand_video_inspection_leases owner to postgres;
alter table tongs.brand_video_inspection_leases enable row level security;
revoke all on tongs.brand_video_inspection_leases from public,anon,authenticated,service_role;

create function tongs.guard_brand_video_size() returns trigger language plpgsql security definer set search_path=pg_catalog as $$begin
 if exists(select 1 from tongs.brand_asset_revisions r where r.storage_bucket=new.bucket_id and r.storage_key=new.name and tongs._brand_requires_video(r.role,r.mime_type))
 and (new.metadata->>'size')::numeric>33554432 then raise exception 'Brand video exceeds 32MiB' using errcode='22023';end if;
 return new;
end$$;
alter function tongs.guard_brand_video_size() owner to postgres;
revoke all on function tongs.guard_brand_video_size() from public,anon,authenticated,service_role;
create trigger guard_brand_video_size before insert or update of metadata,bucket_id,name on storage.objects for each row execute function tongs.guard_brand_video_size();

create function tongs.claim_brand_video_inspection(p_revision_id uuid,p_actor_id uuid,p_worker_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare r jsonb; n bigint; admission jsonb;begin
 perform tongs._require_pricing_service_role();
 perform 1 from tongs.native_media_gate where id for update;
 if not found then raise exception 'Media admission unavailable' using errcode='42501';end if;
 r:=tongs.begin_brand_video_inspection(p_revision_id,p_actor_id);
 if r->>'state'='ready' and r->>'inspection_verified_at' is not null then return jsonb_build_object('already_finalized',true,'revision',r);end if;
 select case when metadata->>'size' ~ '^[0-9]{1,10}$' then (metadata->>'size')::bigint else null end into n from storage.objects where id=(r->>'inspection_object_id')::uuid;
 if n is null or n<1 or n>33554432 then raise exception 'Invalid brand video size' using errcode='22023';end if;
 -- Expiry pruning cascades the revision association. A live same-revision claim
 -- cannot acquire another worker, even through a second editor.
 delete from tongs.native_media_leases where expires_at<=clock_timestamp();
 if exists(select 1 from tongs.brand_video_inspection_leases where revision_id=p_revision_id) then return jsonb_build_object('acquired',false);end if;
 admission:=tongs.acquire_native_media_inspection(p_worker_id,(r->>'workspace_id')::uuid,p_actor_id);
 if admission->>'acquired' is distinct from 'true' then return jsonb_build_object('acquired',false);end if;
 insert into tongs.brand_video_inspection_leases values(p_worker_id,p_revision_id,(r->>'inspection_object_id')::uuid,r->>'inspection_object_version',n);
 return jsonb_build_object('acquired',true,'revision',r,'expected_bytes',n);
end$$;

create function tongs.recheck_brand_video_inspection(p_revision_id uuid,p_actor_id uuid,p_worker_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare r jsonb; lease tongs.brand_video_inspection_leases%rowtype; n bigint;begin
 perform tongs._require_pricing_service_role();
 perform 1 from tongs.native_media_gate where id for update;
 r:=tongs.begin_brand_video_inspection(p_revision_id,p_actor_id);
 select b.* into lease from tongs.brand_video_inspection_leases b join tongs.native_media_leases l using(worker_id)
 where b.worker_id=p_worker_id and b.revision_id=p_revision_id and l.actor_id=p_actor_id and l.workspace_id=(r->>'workspace_id')::uuid and l.expires_at>clock_timestamp() for update of b,l;
 if not found or lease.object_id is distinct from (r->>'inspection_object_id')::uuid or lease.object_version is distinct from r->>'inspection_object_version' then raise exception 'Current inspection claim required' using errcode='42501';end if;
 select case when metadata->>'size' ~ '^[0-9]{1,10}$' then (metadata->>'size')::bigint else null end into n from storage.objects where id=lease.object_id;
 if n is distinct from lease.expected_bytes then raise exception 'Inspected object size changed' using errcode='42501';end if;
 return r;
end$$;

create function tongs.complete_brand_video_inspection(p_worker_id uuid,p_revision_id uuid,p_actor_id uuid,p_object_id uuid,p_object_version text,p_content_hash text,p_bytes bigint,p_width int,p_height int,p_duration_ms bigint,p_has_audio boolean) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$declare r jsonb;begin
 r:=tongs.recheck_brand_video_inspection(p_revision_id,p_actor_id,p_worker_id);
 if not exists(select 1 from tongs.brand_video_inspection_leases where worker_id=p_worker_id and expected_bytes=p_bytes) then raise exception 'Exact inspection readback required' using errcode='42501';end if;
 r:=tongs.finalize_inspected_brand_video(p_revision_id,p_actor_id,p_object_id,p_object_version,p_content_hash,p_bytes,p_width,p_height,p_duration_ms,p_has_audio);
 perform tongs.release_native_media_inspection(p_worker_id);
 return r;
end$$;

create function tongs.release_brand_video_inspection(p_worker_id uuid,p_revision_id uuid,p_actor_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$begin
 perform tongs._require_pricing_service_role();
 perform 1 from tongs.native_media_gate where id for update;
 if exists(select 1 from tongs.brand_video_inspection_leases b join tongs.native_media_leases l using(worker_id) where b.worker_id=p_worker_id and b.revision_id=p_revision_id and l.actor_id=p_actor_id) then perform tongs.release_native_media_inspection(p_worker_id);end if;
end$$;
-- Old finalization remains an owner-internal implementation; callers must prove
-- the current worker claim through complete_brand_video_inspection.
revoke all on function tongs.finalize_inspected_brand_video(uuid,uuid,uuid,text,text,bigint,int,int,bigint,boolean) from public,anon,authenticated,service_role;
alter function tongs.claim_brand_video_inspection(uuid,uuid,uuid) owner to postgres;
alter function tongs.recheck_brand_video_inspection(uuid,uuid,uuid) owner to postgres;
alter function tongs.complete_brand_video_inspection(uuid,uuid,uuid,uuid,text,text,bigint,int,int,bigint,boolean) owner to postgres;
alter function tongs.release_brand_video_inspection(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs.claim_brand_video_inspection(uuid,uuid,uuid),tongs.recheck_brand_video_inspection(uuid,uuid,uuid),tongs.complete_brand_video_inspection(uuid,uuid,uuid,uuid,text,text,bigint,int,int,bigint,boolean),tongs.release_brand_video_inspection(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.claim_brand_video_inspection(uuid,uuid,uuid),tongs.recheck_brand_video_inspection(uuid,uuid,uuid),tongs.complete_brand_video_inspection(uuid,uuid,uuid,uuid,text,text,bigint,int,int,bigint,boolean),tongs.release_brand_video_inspection(uuid,uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
