-- One canonical queue-draining worker across function instances. This is job
-- coordination only: no publication, provider or financial authority is granted.
begin;

create table tongs.youtube_publication_worker_lease (
  slot text primary key check (slot='youtube'),
  worker_id uuid not null,
  acquired_at timestamptz not null,
  expires_at timestamptz not null check (expires_at>acquired_at)
);
alter table tongs.youtube_publication_worker_lease owner to postgres;
alter table tongs.youtube_publication_worker_lease enable row level security;
revoke all on tongs.youtube_publication_worker_lease from public,anon,authenticated,service_role;

create function tongs.acquire_youtube_publication_worker_lease(p_worker_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare claimed uuid;
begin
  perform tongs._require_pricing_service_role();
  if p_worker_id is null then raise exception 'worker identity required' using errcode='22023'; end if;
  insert into tongs.youtube_publication_worker_lease(slot,worker_id,acquired_at,expires_at)
    values('youtube',p_worker_id,clock_timestamp(),clock_timestamp()+interval '16 minutes')
  on conflict(slot) do update set worker_id=excluded.worker_id,
    acquired_at=excluded.acquired_at,expires_at=excluded.expires_at
    where tongs.youtube_publication_worker_lease.expires_at<=clock_timestamp()
  returning worker_id into claimed;
  return jsonb_build_object('acquired',claimed is not null);
end $$;

create function tongs.release_youtube_publication_worker_lease(p_worker_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
  perform tongs._require_pricing_service_role();
  delete from tongs.youtube_publication_worker_lease where slot='youtube' and worker_id=p_worker_id;
end $$;

alter function tongs.acquire_youtube_publication_worker_lease(uuid) owner to postgres;
alter function tongs.release_youtube_publication_worker_lease(uuid) owner to postgres;
revoke all on function tongs.acquire_youtube_publication_worker_lease(uuid),
  tongs.release_youtube_publication_worker_lease(uuid) from public,anon,authenticated;
grant execute on function tongs.acquire_youtube_publication_worker_lease(uuid),
  tongs.release_youtube_publication_worker_lease(uuid) to service_role;

comment on table tongs.youtube_publication_worker_lease is
  'Private global worker lease. Sixteen minutes exceeds the Netlify background hard lifetime (15 minutes); handlers stop admitting work at 12 minutes. No caller-supplied lease duration or financial activation.';
commit;
