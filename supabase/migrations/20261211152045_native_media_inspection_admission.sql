-- Deployment-wide native inspection coordination, not a financial authority.
begin;
create table tongs.native_media_gate(id boolean primary key check(id));
alter table tongs.native_media_gate owner to postgres;
alter table tongs.native_media_gate enable row level security;
revoke all on tongs.native_media_gate from public,anon,authenticated,service_role;
insert into tongs.native_media_gate values(true);
create table tongs.native_media_leases(
 worker_id uuid primary key,workspace_id uuid not null references tongs.workspaces(id),
 actor_id uuid not null references auth.users(id),org_id uuid not null references tongs.orgs(id),expires_at timestamptz not null
);
alter table tongs.native_media_leases owner to postgres;
alter table tongs.native_media_leases enable row level security;
revoke all on tongs.native_media_leases from public,anon,authenticated,service_role;
create function tongs.acquire_native_media_inspection(p_worker_id uuid,p_workspace_id uuid,p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$declare tenant uuid;begin
 perform tongs._require_pricing_service_role();
 if p_worker_id is null or p_actor_id is null or p_workspace_id is null then raise exception 'Inspection authority required' using errcode='42501';end if;
 select org_id into tenant from tongs.workspaces where id=p_workspace_id for share;
 if not found or tenant is null then raise exception 'Workspace tenant required' using errcode='42501';end if;
 perform 1 from tongs.workspaces where id=p_workspace_id and created_by=p_actor_id;
 if not found then
  perform 1 from tongs.workspace_members where workspace_id=p_workspace_id and user_id=p_actor_id and role in('owner','admin','editor') for share;
  if not found then raise exception 'Current workspace editor required' using errcode='42501';end if;
 end if;
 perform 1 from tongs.native_media_gate where id for update;
 if not found then raise exception 'Inspection admission unavailable' using errcode='42501';end if;
 delete from tongs.native_media_leases where expires_at<=clock_timestamp();
 if exists(select 1 from tongs.native_media_leases where org_id=tenant or worker_id=p_worker_id)
  or (select count(*) from tongs.native_media_leases)>=2 then return jsonb_build_object('acquired',false);end if;
 insert into tongs.native_media_leases values(p_worker_id,p_workspace_id,p_actor_id,tenant,clock_timestamp()+interval '5 minutes');
 return jsonb_build_object('acquired',true);
end$$;
create function tongs.release_native_media_inspection(p_worker_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$begin
 perform tongs._require_pricing_service_role();delete from tongs.native_media_leases where worker_id=p_worker_id;
end$$;
alter function tongs.acquire_native_media_inspection(uuid,uuid,uuid) owner to postgres;
alter function tongs.release_native_media_inspection(uuid) owner to postgres;
revoke all on function tongs.acquire_native_media_inspection(uuid,uuid,uuid),tongs.release_native_media_inspection(uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.acquire_native_media_inspection(uuid,uuid,uuid),tongs.release_native_media_inspection(uuid) to service_role;
notify pgrst,'reload schema';
commit;
