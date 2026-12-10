-- Shared forward tail: close direct identity and membership escalation without
-- changing historical/baseline artifacts or existing owner/invite RPC contracts.
begin;

create function tongs.protect_workspace_identity()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  -- Keep trusted provisioning and FK/account cleanup operational. This is an
  -- invoker trigger: API roles cannot mutate identity even via a future grant.
  if current_user in ('authenticated','anon') and
     (new.id is distinct from old.id or new.created_by is distinct from old.created_by
      or new.org_id is distinct from old.org_id) then
    raise exception 'Workspace identity is server-owned' using errcode='55000';
  end if;
  return new;
end; $$;
alter function tongs.protect_workspace_identity() owner to postgres;
revoke all on function tongs.protect_workspace_identity() from public,anon,authenticated,service_role;
create trigger protect_workspace_identity before update on tongs.workspaces
for each row execute function tongs.protect_workspace_identity();

-- Clear table AND historical column ACLs, including the compatibility view.
revoke update on tongs.workspaces,public.workspaces from public,anon,authenticated;
revoke insert,update,delete,truncate,references,trigger on tongs.workspace_members from public,anon,authenticated;
do $$ declare relation regclass; columns text; begin
  foreach relation in array array['tongs.workspaces'::regclass,'public.workspaces'::regclass] loop
    select string_agg(quote_ident(attname),',') into columns from pg_attribute
      where attrelid=relation and attnum>0 and not attisdropped;
    execute format('revoke update(%s) on %s from public,anon,authenticated',columns,relation);
  end loop;
  select string_agg(quote_ident(attname),',') into columns from pg_attribute
    where attrelid='tongs.workspace_members'::regclass and attnum>0 and not attisdropped;
  execute format('revoke insert(%1$s),update(%1$s),references(%1$s) on tongs.workspace_members from public,anon,authenticated',columns);
end; $$;
grant update(name,adaptive_style_alignment_enabled,adaptive_style_ai_accelerate_enabled,reference_material_review_enabled)
  on tongs.workspaces to authenticated;
grant update(name) on public.workspaces to authenticated;

-- The org-access UI manages non-owner access only. Caller/target scope and
-- attribution are established here; caller-supplied created_by is never trusted.
create function tongs.set_org_workspace_membership(p_org_id uuid,p_workspace_id uuid,p_user_id uuid,p_role text)
returns void language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare actor uuid:=auth.uid(); workspace tongs.workspaces%rowtype; membership tongs.workspace_members%rowtype;
begin
  if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into workspace from tongs.workspaces where id=p_workspace_id and org_id=p_org_id for update;
  if not found then raise exception 'Workspace access denied' using errcode='42501'; end if;
  perform 1 from tongs.org_members where org_id=p_org_id and user_id=actor and org_role in('owner','admin') for share;
  if not found then raise exception 'Organization administration required' using errcode='42501'; end if;
  perform 1 from tongs.org_members where org_id=p_org_id and user_id=p_user_id for share;
  if not found then raise exception 'Target organization membership required' using errcode='42501'; end if;
  if p_role is not null and p_role not in('viewer','editor','admin') then
    raise exception 'Owner authority requires the canonical owner RPC' using errcode='42501';
  end if;
  select * into membership from tongs.workspace_members where workspace_id=p_workspace_id and user_id=p_user_id for update;
  if p_user_id=workspace.created_by or membership.role='owner' then
    raise exception 'Owner membership is protected' using errcode='42501';
  end if;
  if p_role is null then
    delete from tongs.workspace_members where workspace_id=p_workspace_id and user_id=p_user_id;
  else
    insert into tongs.workspace_members(workspace_id,user_id,role,created_by)
      values(p_workspace_id,p_user_id,p_role,actor)
      on conflict(workspace_id,user_id) do update set role=excluded.role;
  end if;
end; $$;
alter function tongs.set_org_workspace_membership(uuid,uuid,uuid,text) owner to postgres;
revoke all on function tongs.set_org_workspace_membership(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function tongs.set_org_workspace_membership(uuid,uuid,uuid,text) to authenticated;
commit;
