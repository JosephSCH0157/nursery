-- Shared forward tail: workspace creation is atomic and organization-authorized.
begin;
alter table tongs.workspaces enable row level security;
drop policy if exists workspaces_insert_self on tongs.workspaces;
drop policy if exists workspaces_insert_any on tongs.workspaces;

-- Close base-table, compatibility-view and historical column-grant bypasses.
revoke insert on tongs.workspaces,public.workspaces from public,anon,authenticated;
do $$ declare relation regclass; columns text; begin
  foreach relation in array array['tongs.workspaces'::regclass,'public.workspaces'::regclass] loop
    select string_agg(quote_ident(attname),',') into columns from pg_attribute
      where attrelid=relation and attnum>0 and not attisdropped;
    execute format('revoke insert(%s) on %s from public,anon,authenticated',columns,relation);
  end loop;
end; $$;

-- The two-argument form shares one creation boundary with the existing personal
-- API. No caller-supplied creator/owner is accepted. No default second argument:
-- existing named/positional one-argument calls remain unambiguous in PostgREST.
create function tongs.create_workspace_with_owner(_name text,_org_id uuid)
returns table(id uuid,name text,created_by uuid,created_at timestamptz)
language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid:=auth.uid(); target_org uuid; workspace tongs.workspaces%rowtype;
begin
  if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if _org_id is null then
    target_org:=tongs.ensure_personal_org(actor);
  else
    -- Hold authorization through this transaction: revocation/demotion cannot
    -- race between this check and the workspace/owner insert.
    perform 1 from tongs.org_members
      where org_id=_org_id and user_id=actor and org_role in ('owner','admin') for share;
    if not found then raise exception 'Organization administration required' using errcode='42501'; end if;
    target_org:=_org_id;
  end if;
  insert into tongs.workspaces(name,created_by,org_id)
    values(coalesce(nullif(btrim(_name),''),'Workspace'),actor,target_org)
    returning * into workspace;
  -- The existing insert trigger also creates this membership transactionally;
  -- retain the RPC's explicit guarantee for supported installation contracts.
  insert into tongs.workspace_members(workspace_id,user_id,role,created_at,created_by)
    values(workspace.id,actor,'owner',now(),actor)
    on conflict(workspace_id,user_id) do update set role=excluded.role,
      created_by=coalesce(tongs.workspace_members.created_by,excluded.created_by);
  return query select workspace.id,workspace.name,workspace.created_by,workspace.created_at;
end; $$;
alter function tongs.create_workspace_with_owner(text,uuid) owner to postgres;
revoke all on function tongs.create_workspace_with_owner(text,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.create_workspace_with_owner(text,uuid) to authenticated,service_role;

create or replace function tongs.create_workspace_with_owner(_name text default 'Workspace')
returns table(id uuid,name text,created_by uuid,created_at timestamptz)
language sql security definer set search_path=pg_catalog as $$
  select * from tongs.create_workspace_with_owner(_name,null::uuid);
$$;
alter function tongs.create_workspace_with_owner(text) owner to postgres;
revoke all on function tongs.create_workspace_with_owner(text) from public,anon,authenticated,service_role;
grant execute on function tongs.create_workspace_with_owner(text) to authenticated,service_role;
commit;
