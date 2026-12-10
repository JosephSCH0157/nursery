-- Server-owned financial identity cannot be supplied through a profile.
-- No customer data, legacy tier promotion, pricing or financial activation.
begin;
revoke insert,update,delete,truncate,references,trigger on public.profiles from public,anon,authenticated;
do $$ declare columns text; begin
  select string_agg(quote_ident(attname),',') into columns from pg_attribute
    where attrelid='public.profiles'::regclass and attnum>0 and not attisdropped;
  execute format('revoke insert(%1$s),update(%1$s),references(%1$s) on public.profiles from public,anon,authenticated',columns);
end; $$;
grant insert(user_id,display_name,settings,settings_rev,settings_updated_at,asr_settings,asr_calibration_profiles,asr_updated_at,email,avatar_url,updated_at)
  on public.profiles to authenticated;
grant update(display_name,settings,settings_rev,settings_updated_at,asr_settings,asr_calibration_profiles,asr_updated_at,email,avatar_url,updated_at)
  on public.profiles to authenticated;

-- Preserve the compatibility result shape, but derive authority exclusively
-- from the server-owned Tongs balance projection. Legacy profile/user-plan
-- flags are not evidence of a purchase or a manually authorized entitlement.
create or replace function tongs.resolve_membership_entitlement(p_user_id uuid,p_org_id uuid,p_workspace_id uuid default null)
returns table(profile_tier text,active_plan_code text,founders_club_flag boolean,is_founder_entitled boolean,
  is_studio_entitled boolean,org_toolbox_allowed boolean,workspace_role text,org_role text,source_meta jsonb)
language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare plan_code text; entitled boolean:=false; founder boolean:=false; workspace_role_value text; org_role_value text;
begin
  if p_user_id is null then raise exception 'p_user_id required' using errcode='22023'; end if;
  select nullif(lower(btrim(ab.plan_item_id)),''),ab.plan_entitled into plan_code,entitled
    from tongs.account_balances ab where ab.user_id=p_user_id;
  entitled:=coalesce(entitled,false);
  founder:=entitled and coalesce(plan_code in('founder','founders_club','founders club','founder''s club'),false);
  if p_workspace_id is not null then
    select case when w.created_by=p_user_id then 'owner' else wm.role end into workspace_role_value
    from tongs.workspaces w left join tongs.workspace_members wm on wm.workspace_id=w.id and wm.user_id=p_user_id
    where w.id=p_workspace_id;
  end if;
  if p_org_id is not null then
    select om.org_role into org_role_value from tongs.org_members om where om.org_id=p_org_id and om.user_id=p_user_id;
  end if;
  return query select case when entitled then coalesce(plan_code,'free') else 'free' end,plan_code,founder,founder,
    (entitled and coalesce(plan_code='studio',false)),
    (founder or (entitled and coalesce(plan_code in('creator','pro','studio'),false))),
    workspace_role_value,org_role_value,
    jsonb_build_object('authority','tongs.account_balances','plan_item_id',plan_code,'plan_entitled',entitled,'legacy_profile_authority',false);
end; $$;
alter function tongs.resolve_membership_entitlement(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs.resolve_membership_entitlement(uuid,uuid,uuid) from public,anon;
grant execute on function tongs.resolve_membership_entitlement(uuid,uuid,uuid) to authenticated,service_role;

-- A service may refresh its own user's customer projection, but cannot move a
-- Stripe identity from another user. Conflicts roll back the entire operation.
create or replace function tongs.upsert_billing_customer(p_user_id uuid,p_stripe_customer_id text,
  p_email text default null,p_customer_name text default null,p_metadata jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare customer_id text:=nullif(btrim(p_stripe_customer_id),''); bound_user uuid;
begin
  perform tongs._require_pricing_service_role();
  if p_user_id is null or customer_id is null then raise exception 'User and customer required' using errcode='22023'; end if;
  delete from tongs.billing_customers where user_id=p_user_id and stripe_customer_id<>customer_id;
  insert into tongs.billing_customers(user_id,stripe_customer_id,email,customer_name,metadata_json)
    values(p_user_id,customer_id,nullif(btrim(p_email),''),nullif(btrim(p_customer_name),''),coalesce(p_metadata,'{}'::jsonb))
  on conflict(stripe_customer_id) do update set
    email=coalesce(excluded.email,tongs.billing_customers.email),
    customer_name=coalesce(excluded.customer_name,tongs.billing_customers.customer_name),
    metadata_json=tongs.billing_customers.metadata_json||excluded.metadata_json,updated_at=now()
  where tongs.billing_customers.user_id=excluded.user_id returning user_id into bound_user;
  if bound_user is null then raise exception 'Stripe customer belongs to a different user' using errcode='42501'; end if;
end; $$;
alter function tongs.upsert_billing_customer(uuid,text,text,text,jsonb) owner to postgres;
revoke all on function tongs.upsert_billing_customer(uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function tongs.upsert_billing_customer(uuid,text,text,text,jsonb) to service_role;
commit;
