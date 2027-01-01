-- OWNER REVIEW ONLY. Not in the migration tree. No historical payload erasure.
-- Requires both current publishing authority contracts and platform owner entitlements.
begin;
create table tongs.youtube_withdrawal_cases (
  connection_id uuid primary key references tongs.publishing_provider_connections(id) on delete restrict,
  opened_at timestamptz not null,
  due_at timestamptz not null,
  check (due_at <= opened_at + interval '168 hours')
);
alter table tongs.youtube_withdrawal_cases owner to postgres;
alter table tongs.youtube_withdrawal_cases enable row level security;
revoke all on tongs.youtube_withdrawal_cases from public,anon,authenticated,service_role;
grant select on tongs.youtube_withdrawal_cases to service_role;

-- Terminal IDs cannot be recycled by refresh, callback or reconnect.
-- New consent needs a new connection and fresh grants.
create function tongs.guard_youtube_preview() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare
  g tongs.publishing_workspace_destination_grant_revisions%rowtype;
  next_id uuid;
  opened timestamptz;
begin
  if new.provider <> 'google' then return new; end if;
  if tg_op='UPDATE' and old.state in ('revoked','disconnected') then
    if new.state <> old.state then raise exception 'fresh_connection_required'; end if;
    new.revoked_at := old.revoked_at;
    return new;
  end if;
  if new.state in ('pending_authorization','active') and not tongs._platform_owner_entitled(new.owner_user_id)
    then raise exception 'platform_owner_required'; end if;
  if tg_op='UPDATE' and new.state in ('revoked','disconnected') then
    opened := least(clock_timestamp(), new.revoked_at);
    insert into tongs.youtube_withdrawal_cases values(new.id,opened,opened+interval '168 hours')
      on conflict(connection_id) do nothing;
    for g in
      select r.* from tongs.publishing_workspace_destination_grant_heads h
      join tongs.publishing_workspace_destination_grant_revisions r on r.id=h.current_grant_revision_id
      where r.connection_id=new.id and r.state='active'
      order by h.workspace_id,h.executable_destination_id for update of h
    loop
      next_id := gen_random_uuid();
      insert into tongs.publishing_workspace_destination_grant_revisions
        (id,workspace_id,executable_destination_id,connection_id,revision,previous_grant_revision_id,state,granted_by_user_id,reason)
      values(next_id,g.workspace_id,g.executable_destination_id,new.id,g.revision+1,g.id,'revoked',new.owner_user_id,'connection_withdrawal');
      update tongs.publishing_workspace_destination_grant_heads
        set current_grant_revision_id=next_id,current_revision=g.revision+1,updated_at=clock_timestamp()
        where current_grant_revision_id=g.id;
      if not found then raise exception 'grant_head_conflict'; end if;
    end loop;
  end if;
  return new;
end $$;
alter function tongs.guard_youtube_preview() owner to postgres;
revoke all on function tongs.guard_youtube_preview() from public,anon,authenticated,service_role;
create trigger guard_youtube_preview before insert or update on tongs.publishing_provider_connections
  for each row execute function tongs.guard_youtube_preview();

create function tongs.guard_youtube_grant() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare c tongs.publishing_provider_connections%rowtype;
begin
  if new.state='active' then
    select * into strict c from tongs.publishing_provider_connections where id=new.connection_id for update;
    if c.provider='google' and (c.state <> 'active' or not tongs._platform_owner_entitled(c.owner_user_id))
      then raise exception 'inactive_preview_authority'; end if;
  end if;
  return new;
end $$;
alter function tongs.guard_youtube_grant() owner to postgres;
revoke all on function tongs.guard_youtube_grant() from public,anon,authenticated,service_role;
create trigger guard_youtube_grant before insert on tongs.publishing_workspace_destination_grant_revisions
  for each row execute function tongs.guard_youtube_grant();

-- Keep the existing service-only contract and bind generation ID to the same snapshot.
alter function tongs.get_publishing_credential_execution_authority(uuid)
  rename to _publishing_execution_before_generation_id;
revoke all on function tongs._publishing_execution_before_generation_id(uuid) from public,anon,authenticated,service_role;
create function tongs.get_publishing_credential_execution_authority(p_connection_id uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
  select tongs._publishing_execution_before_generation_id(p_connection_id)
    || jsonb_build_object('credential_generation_id', a.current_generation_id)
  from tongs.publishing_provider_credential_authorities a
  where a.connection_id=p_connection_id and auth.role()='service_role'
$$;
alter function tongs.get_publishing_credential_execution_authority(uuid) owner to postgres;
revoke all on function tongs.get_publishing_credential_execution_authority(uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.get_publishing_credential_execution_authority(uuid) to service_role;
commit;
