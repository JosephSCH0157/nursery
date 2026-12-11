-- Shared forward tail: self-only entitlement reads and checked inspection.
-- Canonical account_balances projection and all funding policy remain unchanged.
begin;

-- Private computation for checked definer wrappers and service-only policy code.
create function tongs._resolve_membership_entitlement_internal(p_user_id uuid,p_org_id uuid,p_workspace_id uuid default null)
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
alter function tongs._resolve_membership_entitlement_internal(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs._resolve_membership_entitlement_internal(uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Private inspection boundary: current admin/service authority plus a coherent
-- target/org/workspace relationship. An org member need not already be assigned
-- to a workspace for an admin to inspect their (possibly absent) workspace role.
create function tongs._inspect_membership_entitlement(p_user_id uuid,p_org_id uuid,p_workspace_id uuid)
returns table(profile_tier text,active_plan_code text,founders_club_flag boolean,is_founder_entitled boolean,
  is_studio_entitled boolean,org_toolbox_allowed boolean,workspace_role text,org_role text,source_meta jsonb)
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if p_user_id is null then raise exception 'p_user_id required' using errcode='22023'; end if;
  if coalesce(auth.role(),'') <> 'service_role' then
    perform tongs.assert_org_role(p_org_id,'admin');
  end if;
  if p_org_id is not null and not exists (
    select 1 from tongs.org_members where org_id=p_org_id and user_id=p_user_id
  ) then raise exception 'Target organization membership required' using errcode='42501'; end if;
  if p_workspace_id is not null and not exists (
    select 1 from tongs.workspaces w where w.id=p_workspace_id and
      ((p_org_id is not null and w.org_id=p_org_id) or
       (p_org_id is null and (w.created_by=p_user_id or exists (
         select 1 from tongs.workspace_members wm where wm.workspace_id=w.id and wm.user_id=p_user_id))))
  ) then raise exception 'Inspection workspace scope denied' using errcode='42501'; end if;
  return query select * from tongs._resolve_membership_entitlement_internal(p_user_id,p_org_id,p_workspace_id);
end; $$;
alter function tongs._inspect_membership_entitlement(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs._inspect_membership_entitlement(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create or replace function tongs.resolve_membership_entitlement(p_user_id uuid,p_org_id uuid,p_workspace_id uuid default null)
returns table(profile_tier text,active_plan_code text,founders_club_flag boolean,is_founder_entitled boolean,
  is_studio_entitled boolean,org_toolbox_allowed boolean,workspace_role text,org_role text,source_meta jsonb)
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if coalesce(auth.role(),'')='service_role' then
    return query select * from tongs._inspect_membership_entitlement(p_user_id,p_org_id,p_workspace_id);
  else
    if auth.uid() is null or auth.uid() is distinct from p_user_id then
      raise exception 'Entitlements may only be read for the current user' using errcode='42501';
    end if;
    return query select * from tongs._resolve_membership_entitlement_internal(p_user_id,p_org_id,p_workspace_id);
  end if;
end; $$;
alter function tongs.resolve_membership_entitlement(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs.resolve_membership_entitlement(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.resolve_membership_entitlement(uuid,uuid,uuid) to authenticated,service_role;

-- Preserve existing administrative projections, policy decisions and funding
-- behavior; route their entitlement reads through the appropriate private path.
CREATE OR REPLACE FUNCTION "tongs"."admin_get_user_ai_inspection"("p_org_id" "uuid", "p_target_user_id" "uuid", "p_workspace_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("target_user_id" "uuid", "profile_tier" "text", "active_plan_code" "text", "founders_club_flag" boolean, "is_founder_entitled" boolean, "is_studio_entitled" boolean, "org_toolbox_allowed" boolean, "org_role" "text", "workspace_role" "text", "org_policy_default_mode" "tongs"."ai_mode", "org_shared_ai_enabled" boolean, "org_member_byo_allowed" boolean, "member_mode_override" "tongs"."ai_mode", "member_allow_heavy_tasks" boolean, "byo_configured" boolean, "byo_provider" "text", "policy_decision_type" "tongs"."ai_decision_type", "policy_reason_code" "text", "selected_funding_source" "tongs"."ai_funding_source", "effective_ai_key_source" "text", "fallback_available" boolean, "fallback_used" boolean, "effective_policy_snapshot" "jsonb")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
declare
  v_org_policy tongs.organization_ai_policy%rowtype;
  v_member_policy tongs.member_ai_policy%rowtype;
  v_membership record;
  v_policy record;
  v_byo_provider text := null;
begin
  perform tongs.assert_org_role(p_org_id, 'admin');

  if p_target_user_id is null then
    raise exception 'p_target_user_id is required'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from tongs.org_members om
    where om.org_id = p_org_id
      and om.user_id = p_target_user_id
  ) then
    raise exception 'Target user is not a member of this organization'
      using errcode = '42501';
  end if;

  select *
  into v_org_policy
  from tongs.organization_ai_policy op
  where op.org_id = p_org_id;

  select *
  into v_member_policy
  from tongs.member_ai_policy mp
  where mp.org_id = p_org_id
    and mp.user_id = p_target_user_id;

  select *
  into v_membership
  from tongs._inspect_membership_entitlement(p_target_user_id, p_org_id, p_workspace_id);

  select k.provider
  into v_byo_provider
  from tongs.user_ai_keys_safe k
  where k.user_id = p_target_user_id
    and k.status = 'active'
  order by k.updated_at desc
  limit 1;

  select *
  into v_policy
  from tongs.resolve_ai_policy(
    p_org_id,
    p_workspace_id,
    p_target_user_id,
    'admin',
    'admin_lookup',
    'inspect_user',
    null,
    (v_byo_provider is not null),
    true,
    null,
    null,
    null,
    null,
    null,
    false
  );

  return query
  select
    p_target_user_id,
    v_membership.profile_tier,
    v_membership.active_plan_code,
    coalesce(v_membership.founders_club_flag, false),
    coalesce(v_membership.is_founder_entitled, false),
    coalesce(v_membership.is_studio_entitled, false),
    coalesce(v_membership.org_toolbox_allowed, false),
    v_membership.org_role,
    v_membership.workspace_role,
    coalesce(v_org_policy.default_mode, 'ORG_FIRST_PERSONAL_FALLBACK'::tongs.ai_mode),
    coalesce(v_org_policy.shared_org_ai_enabled, true),
    coalesce(v_org_policy.member_byo_allowed, true),
    v_member_policy.mode_override,
    coalesce(v_member_policy.allow_heavy_tasks, true),
    (v_byo_provider is not null),
    v_byo_provider,
    v_policy.decision_type,
    v_policy.reason_code,
    v_policy.selected_funding_source,
    case
      when v_policy.selected_funding_source = 'personal_byo_key' then 'user_byo'
      when v_policy.selected_funding_source in ('org_byo_key', 'org_shared_credits') then 'org_shared'
      else 'forge_managed'
    end,
    coalesce(v_policy.fallback_available, false),
    coalesce(v_policy.fallback_used, false),
    coalesce(v_policy.effective_policy_snapshot, '{}'::jsonb);
end;
$$;
ALTER FUNCTION tongs.admin_get_user_ai_inspection("uuid","uuid","uuid") OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.admin_get_user_ai_inspection("uuid","uuid","uuid") FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.admin_get_user_ai_inspection("uuid","uuid","uuid") TO service_role;

CREATE OR REPLACE FUNCTION "tongs"."admin_get_user_ai_access_inspection"("p_org_id" "uuid", "p_target_user_id" "uuid", "p_workspace_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("target_user_id" "uuid", "profile_tier" "text", "active_plan_code" "text", "founders_club_flag" boolean, "is_founder_entitled" boolean, "is_studio_entitled" boolean, "org_toolbox_allowed" boolean, "org_role" "text", "workspace_role" "text", "org_policy_default_mode" "tongs"."ai_mode", "org_shared_ai_enabled" boolean, "org_member_byo_allowed" boolean, "member_mode_override" "tongs"."ai_mode", "member_allow_heavy_tasks" boolean, "byo_configured" boolean, "byo_provider" "text", "policy_decision_type" "tongs"."ai_decision_type", "policy_reason_code" "text", "selected_funding_source" "tongs"."ai_funding_source", "effective_ai_key_source" "text", "fallback_available" boolean, "fallback_used" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
declare
  v_org_policy tongs.organization_ai_policy%rowtype;
  v_member_policy tongs.member_ai_policy%rowtype;
  v_membership record;
  v_policy record;
  v_byo_provider text;
begin
  perform tongs.assert_org_role(p_org_id, 'admin');

  if p_target_user_id is null then
    raise exception 'p_target_user_id is required' using errcode = '22023';
  end if;
  if not exists (
    select 1
    from tongs.org_members membership
    where membership.org_id = p_org_id
      and membership.user_id = p_target_user_id
  ) then
    raise exception 'Target user is not a member of this organization'
      using errcode = '42501';
  end if;

  select * into v_org_policy
  from tongs.organization_ai_policy policy
  where policy.org_id = p_org_id;

  select * into v_member_policy
  from tongs.member_ai_policy policy
  where policy.org_id = p_org_id
    and policy.user_id = p_target_user_id;

  select * into v_membership
  from tongs._inspect_membership_entitlement(
    p_target_user_id,
    p_org_id,
    p_workspace_id
  );

  select safe_key.provider into v_byo_provider
  from tongs.user_ai_keys_safe safe_key
  where safe_key.user_id = p_target_user_id
  order by safe_key.updated_at desc
  limit 1;

  select * into v_policy
  from tongs.resolve_ai_policy(
    p_org_id,
    p_workspace_id,
    p_target_user_id,
    'admin',
    'admin_lookup',
    'inspect_user',
    null,
    (v_byo_provider is not null),
    true,
    null,
    null,
    null,
    null,
    null,
    false
  );

  return query select
    p_target_user_id,
    v_membership.profile_tier,
    v_membership.active_plan_code,
    coalesce(v_membership.founders_club_flag, false),
    coalesce(v_membership.is_founder_entitled, false),
    coalesce(v_membership.is_studio_entitled, false),
    coalesce(v_membership.org_toolbox_allowed, false),
    v_membership.org_role,
    v_membership.workspace_role,
    coalesce(v_org_policy.default_mode, 'ORG_FIRST_PERSONAL_FALLBACK'::tongs.ai_mode),
    coalesce(v_org_policy.shared_org_ai_enabled, true),
    coalesce(v_org_policy.member_byo_allowed, true),
    v_member_policy.mode_override,
    coalesce(v_member_policy.allow_heavy_tasks, true),
    (v_byo_provider is not null),
    v_byo_provider,
    v_policy.decision_type,
    v_policy.reason_code,
    v_policy.selected_funding_source,
    case
      when v_policy.selected_funding_source = 'personal_byo_key' then 'user_byo'
      when v_policy.selected_funding_source in ('org_byo_key', 'org_shared_credits') then 'org_shared'
      else 'forge_managed'
    end,
    coalesce(v_policy.fallback_available, false),
    coalesce(v_policy.fallback_used, false);
end;
$$;
ALTER FUNCTION tongs.admin_get_user_ai_access_inspection("uuid","uuid","uuid") OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.admin_get_user_ai_access_inspection("uuid","uuid","uuid") FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.admin_get_user_ai_access_inspection("uuid","uuid","uuid") TO authenticated,service_role;

CREATE OR REPLACE FUNCTION "tongs"."resolve_ai_policy"("p_org_id" "uuid", "p_workspace_id" "uuid", "p_user_id" "uuid", "p_tool" "text", "p_feature" "text" DEFAULT NULL::"text", "p_action" "text" DEFAULT NULL::"text", "p_requested_mode" "tongs"."ai_mode" DEFAULT NULL::"tongs"."ai_mode", "p_personal_ai_configured" boolean DEFAULT false, "p_org_ai_available" boolean DEFAULT true, "p_requested_funding_source" "tongs"."ai_funding_source" DEFAULT NULL::"tongs"."ai_funding_source", "p_estimated_cost_usd" numeric DEFAULT NULL::numeric, "p_provider" "text" DEFAULT NULL::"text", "p_model" "text" DEFAULT NULL::"text", "p_request_id" "text" DEFAULT NULL::"text", "p_write_ledger" boolean DEFAULT true) RETURNS TABLE("decision_type" "tongs"."ai_decision_type", "reason_code" "text", "selected_funding_source" "tongs"."ai_funding_source", "fallback_available" boolean, "fallback_used" boolean, "effective_policy_snapshot" "jsonb")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
declare
  v_membership record;
  v_feature_key text := lower(btrim(coalesce(p_feature, '')));
begin
  if p_user_id is null then
    raise exception 'p_user_id required'
      using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_tool, '')), '') is null then
    raise exception 'p_tool required'
      using errcode = '22023';
  end if;

  select *
  into v_membership
  from tongs._resolve_membership_entitlement_internal(p_user_id, p_org_id, p_workspace_id);

  if not coalesce(v_membership.org_toolbox_allowed, false) then
    return query
    select
      'HARD_DENY'::tongs.ai_decision_type,
      'MEMBERSHIP_REQUIRED_STUDIO_OR_FOUNDER'::text,
      null::tongs.ai_funding_source,
      false,
      false,
      jsonb_build_object(
        'membership_required', true,
        'profile_tier', v_membership.profile_tier,
        'active_plan_code', v_membership.active_plan_code,
        'source_meta', v_membership.source_meta
      );
    return;
  end if;

  -- Explicit exclusion: Forge credit funding does not cover image-generation flows.
  if v_feature_key = 'image_generation'
     and p_requested_funding_source in (
       'org_shared_credits'::tongs.ai_funding_source,
       'forge_managed_credits'::tongs.ai_funding_source,
       'personal_credits'::tongs.ai_funding_source
     ) then
    if coalesce(p_personal_ai_configured, false) then
      return query
      select
        'SOFT_DENY'::tongs.ai_decision_type,
        'NO_VALID_FUNDING_SOURCE'::text,
        null::tongs.ai_funding_source,
        true,
        false,
        jsonb_build_object(
          'image_generation_credit_excluded', true,
          'feature', 'image_generation',
          'recommended_funding', 'personal_byo_key'
        );
      return;
    end if;

    return query
    select
      'HARD_DENY'::tongs.ai_decision_type,
      'PERSONAL_AI_REQUIRED_NOT_CONFIGURED'::text,
      null::tongs.ai_funding_source,
      false,
      false,
      jsonb_build_object(
        'image_generation_credit_excluded', true,
        'feature', 'image_generation',
        'requires_personal_byo', true
      );
    return;
  end if;

  return query
  select *
  from tongs.resolve_ai_policy_legacy(
    p_org_id,
    p_workspace_id,
    p_user_id,
    p_tool,
    p_feature,
    p_action,
    p_requested_mode,
    p_personal_ai_configured,
    p_org_ai_available,
    p_requested_funding_source,
    p_estimated_cost_usd,
    p_provider,
    p_model,
    p_request_id,
    p_write_ledger
  );
end;
$$;
ALTER FUNCTION tongs.resolve_ai_policy("uuid","uuid","uuid","text","text","text","tongs"."ai_mode",boolean,boolean,"tongs"."ai_funding_source",numeric,"text","text","text",boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.resolve_ai_policy("uuid","uuid","uuid","text","text","text","tongs"."ai_mode",boolean,boolean,"tongs"."ai_funding_source",numeric,"text","text","text",boolean) FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.resolve_ai_policy("uuid","uuid","uuid","text","text","text","tongs"."ai_mode",boolean,boolean,"tongs"."ai_funding_source",numeric,"text","text","text",boolean) TO service_role;

CREATE OR REPLACE FUNCTION "tongs"."resolve_ai_policy_legacy"("p_org_id" "uuid", "p_workspace_id" "uuid", "p_user_id" "uuid", "p_tool" "text", "p_feature" "text" DEFAULT NULL::"text", "p_action" "text" DEFAULT NULL::"text", "p_requested_mode" "tongs"."ai_mode" DEFAULT NULL::"tongs"."ai_mode", "p_personal_ai_configured" boolean DEFAULT false, "p_org_ai_available" boolean DEFAULT true, "p_requested_funding_source" "tongs"."ai_funding_source" DEFAULT NULL::"tongs"."ai_funding_source", "p_estimated_cost_usd" numeric DEFAULT NULL::numeric, "p_provider" "text" DEFAULT NULL::"text", "p_model" "text" DEFAULT NULL::"text", "p_request_id" "text" DEFAULT NULL::"text", "p_write_ledger" boolean DEFAULT true) RETURNS TABLE("decision_type" "tongs"."ai_decision_type", "reason_code" "text", "selected_funding_source" "tongs"."ai_funding_source", "fallback_available" boolean, "fallback_used" boolean, "effective_policy_snapshot" "jsonb")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
declare
  v_membership record;
  v_org_policy tongs.organization_ai_policy%rowtype;
  v_member_policy tongs.member_ai_policy%rowtype;
  v_resolved_mode tongs.ai_mode := 'ORG_FIRST_PERSONAL_FALLBACK'::tongs.ai_mode;
  v_decision tongs.ai_decision_type;
  v_reason text := null;
  v_selected_funding tongs.ai_funding_source := null;
  v_fallback_available boolean := false;
  v_fallback_used boolean := false;
  v_fallback_from tongs.ai_funding_source := null;
  v_fallback_to tongs.ai_funding_source := null;
  v_effective_snapshot jsonb := '{}'::jsonb;
  v_feature_key text := lower(btrim(coalesce(p_feature, '')));
  v_org_features jsonb := jsonb_build_object(
    'heavy_tasks', true,
    'image_generation', true,
    'research_flows', true
  );
  v_org_monthly_cap numeric := null;
  v_member_monthly_cap numeric := null;
  v_org_usage_month numeric := 0;
  v_member_usage_month numeric := 0;
  v_org_allowed boolean := false;
  v_personal_allowed boolean := false;
  v_mode_from text := 'org_default';
  v_org_fallback_allowed boolean := true;
begin
  if p_user_id is null then
    raise exception 'p_user_id required'
      using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_tool, '')), '') is null then
    raise exception 'p_tool required'
      using errcode = '22023';
  end if;

  select *
  into v_membership
  from tongs._resolve_membership_entitlement_internal(p_user_id, p_org_id, p_workspace_id);

  select *
  into v_org_policy
  from tongs.organization_ai_policy op
  where op.org_id = p_org_id;

  select *
  into v_member_policy
  from tongs.member_ai_policy mp
  where mp.org_id = p_org_id
    and mp.user_id = p_user_id;

  if found then
    null;
  end if;

  if v_org_policy.org_id is not null then
    v_resolved_mode := v_org_policy.default_mode;
    v_mode_from := 'org_default';
    v_org_features := coalesce(v_org_policy.feature_flags, v_org_features);
    v_org_monthly_cap := v_org_policy.org_monthly_cap_usd;
    v_org_fallback_allowed := v_org_policy.fallback_allowed;
  end if;

  if v_member_policy.org_id is not null then
    if not v_member_policy.ai_enabled then
      v_resolved_mode := 'AI_DISABLED'::tongs.ai_mode;
      v_mode_from := 'member_ai_enabled_false';
    elsif v_member_policy.mode_override is not null then
      v_resolved_mode := v_member_policy.mode_override;
      v_mode_from := 'member_override';
    end if;

    v_member_monthly_cap := v_member_policy.monthly_cap_usd;
  end if;

  if p_requested_mode is not null then
    v_resolved_mode := p_requested_mode;
    v_mode_from := 'request_override';
  end if;

  v_org_allowed :=
    coalesce(v_org_policy.shared_org_ai_enabled, true)
    and coalesce(p_org_ai_available, true)
    and coalesce(v_membership.org_toolbox_allowed, false);

  v_personal_allowed :=
    coalesce(v_org_policy.member_byo_allowed, true)
    and coalesce(p_personal_ai_configured, false);

  v_fallback_available :=
    (v_resolved_mode = 'ORG_FIRST_PERSONAL_FALLBACK'::tongs.ai_mode)
    and coalesce(v_org_fallback_allowed, true)
    and v_personal_allowed;

  if v_feature_key in ('heavy_tasks', 'image_generation', 'research_flows') then
    if coalesce((v_org_features ->> v_feature_key)::boolean, true) = false then
      v_decision := 'HARD_DENY';
      if v_feature_key = 'heavy_tasks' then
        v_reason := 'FEATURE_DISABLED_HEAVY_TASKS';
      elsif v_feature_key = 'image_generation' then
        v_reason := 'FEATURE_DISABLED_IMAGE';
      else
        v_reason := 'FEATURE_DISABLED_RESEARCH';
      end if;
    elsif v_member_policy.org_id is not null then
      if v_feature_key = 'heavy_tasks' and not v_member_policy.allow_heavy_tasks then
        v_decision := 'HARD_DENY';
        v_reason := 'FEATURE_DISABLED_HEAVY_TASKS';
      elsif v_feature_key = 'image_generation' and not v_member_policy.allow_image_generation then
        v_decision := 'HARD_DENY';
        v_reason := 'FEATURE_DISABLED_IMAGE';
      elsif v_feature_key = 'research_flows' and not v_member_policy.allow_research_flows then
        v_decision := 'HARD_DENY';
        v_reason := 'FEATURE_DISABLED_RESEARCH';
      end if;
    end if;
  end if;

  if v_decision is null then
    if v_resolved_mode = 'AI_DISABLED'::tongs.ai_mode then
      v_decision := 'HARD_DENY';
      v_reason := 'ORG_AI_DISABLED';
    elsif v_resolved_mode = 'ORG_ONLY'::tongs.ai_mode then
      if v_org_allowed then
        v_decision := 'ALLOW';
        v_selected_funding := coalesce(
          case
            when p_requested_funding_source in ('org_byo_key', 'org_shared_credits', 'forge_managed_credits')
              then p_requested_funding_source
            else null
          end,
          'org_shared_credits'::tongs.ai_funding_source
        );
      elsif not coalesce(v_membership.org_toolbox_allowed, false) then
        v_decision := 'HARD_DENY';
        v_reason := 'MEMBERSHIP_REQUIRED_STUDIO_OR_FOUNDER';
      else
        v_decision := 'HARD_DENY';
        v_reason := 'ORG_MEMBER_NOT_AUTHORIZED';
      end if;
    elsif v_resolved_mode = 'PERSONAL_ONLY'::tongs.ai_mode then
      if v_personal_allowed then
        v_decision := 'ALLOW';
        v_selected_funding := coalesce(
          case
            when p_requested_funding_source in ('personal_byo_key', 'personal_credits')
              then p_requested_funding_source
            else null
          end,
          'personal_byo_key'::tongs.ai_funding_source
        );
      else
        v_decision := 'SOFT_DENY';
        v_reason := 'PERSONAL_AI_REQUIRED_NOT_CONFIGURED';
      end if;
    else
      if v_org_allowed then
        v_decision := 'ALLOW';
        v_selected_funding := coalesce(
          case
            when p_requested_funding_source in ('org_byo_key', 'org_shared_credits', 'forge_managed_credits')
              then p_requested_funding_source
            else null
          end,
          'org_shared_credits'::tongs.ai_funding_source
        );
      elsif v_personal_allowed and coalesce(v_org_fallback_allowed, true) then
        v_decision := 'ALLOW';
        v_fallback_used := true;
        v_fallback_from := 'org_shared_credits'::tongs.ai_funding_source;
        v_fallback_to := coalesce(
          case
            when p_requested_funding_source in ('personal_byo_key', 'personal_credits')
              then p_requested_funding_source
            else null
          end,
          'personal_byo_key'::tongs.ai_funding_source
        );
        v_selected_funding := v_fallback_to;
      elsif not coalesce(v_membership.org_toolbox_allowed, false) and not v_personal_allowed then
        v_decision := 'HARD_DENY';
        v_reason := 'MEMBERSHIP_REQUIRED_STUDIO_OR_FOUNDER';
      else
        v_decision := 'SOFT_DENY';
        v_reason := 'NO_VALID_FUNDING_SOURCE';
      end if;
    end if;
  end if;

  if v_decision = 'ALLOW' and v_org_monthly_cap is not null and v_selected_funding in ('org_byo_key', 'org_shared_credits', 'forge_managed_credits') then
    select coalesce(sum(coalesce(l.actual_cost_usd, l.estimated_cost_usd, 0)), 0)
    into v_org_usage_month
    from tongs.ai_usage_ledger l
    where l.org_id = p_org_id
      and l.decision_type = 'ALLOW'
      and l.created_at >= date_trunc('month', now());

    if (v_org_usage_month + coalesce(p_estimated_cost_usd, 0)) > v_org_monthly_cap then
      if v_personal_allowed and v_resolved_mode = 'ORG_FIRST_PERSONAL_FALLBACK'::tongs.ai_mode and coalesce(v_org_fallback_allowed, true) then
        v_fallback_used := true;
        v_fallback_from := v_selected_funding;
        v_fallback_to := coalesce(
          case
            when p_requested_funding_source in ('personal_byo_key', 'personal_credits')
              then p_requested_funding_source
            else null
          end,
          'personal_byo_key'::tongs.ai_funding_source
        );
        v_selected_funding := v_fallback_to;
      else
        v_decision := 'HARD_DENY';
        v_reason := 'ORG_CAP_EXCEEDED';
        v_selected_funding := null;
      end if;
    end if;
  end if;

  if v_decision = 'ALLOW' and v_member_monthly_cap is not null then
    select coalesce(sum(coalesce(l.actual_cost_usd, l.estimated_cost_usd, 0)), 0)
    into v_member_usage_month
    from tongs.ai_usage_ledger l
    where l.user_id = p_user_id
      and l.org_id = p_org_id
      and l.decision_type = 'ALLOW'
      and l.created_at >= date_trunc('month', now());

    if (v_member_usage_month + coalesce(p_estimated_cost_usd, 0)) > v_member_monthly_cap then
      v_decision := 'HARD_DENY';
      v_reason := 'ORG_CAP_EXCEEDED';
      v_selected_funding := null;
    end if;
  end if;

  if v_decision <> 'ALLOW' and v_reason is null then
    v_reason := 'NO_VALID_FUNDING_SOURCE';
  end if;

  v_effective_snapshot := jsonb_build_object(
    'resolved_mode', v_resolved_mode,
    'mode_source', v_mode_from,
    'caps', jsonb_build_object(
      'org_monthly_cap_usd', v_org_monthly_cap,
      'member_monthly_cap_usd', v_member_monthly_cap,
      'org_usage_month_usd', v_org_usage_month,
      'member_usage_month_usd', v_member_usage_month
    ),
    'feature_flags', jsonb_build_object(
      'org', v_org_features,
      'member', jsonb_build_object(
        'allow_heavy_tasks', coalesce(v_member_policy.allow_heavy_tasks, true),
        'allow_image_generation', coalesce(v_member_policy.allow_image_generation, true),
        'allow_research_flows', coalesce(v_member_policy.allow_research_flows, true)
      )
    ),
    'membership_entitlement', jsonb_build_object(
      'profile_tier', v_membership.profile_tier,
      'active_plan_code', v_membership.active_plan_code,
      'founders_club_flag', v_membership.founders_club_flag,
      'is_founder_entitled', v_membership.is_founder_entitled,
      'is_studio_entitled', v_membership.is_studio_entitled,
      'org_toolbox_allowed', v_membership.org_toolbox_allowed,
      'workspace_role', v_membership.workspace_role,
      'org_role', v_membership.org_role,
      'source_meta', v_membership.source_meta
    ),
    'fallback', jsonb_build_object(
      'available', v_fallback_available,
      'used', v_fallback_used,
      'from', v_fallback_from,
      'to', v_fallback_to,
      'org_fallback_allowed', v_org_fallback_allowed
    ),
    'inputs', jsonb_build_object(
      'requested_mode', p_requested_mode,
      'requested_funding_source', p_requested_funding_source,
      'personal_ai_configured', coalesce(p_personal_ai_configured, false),
      'org_ai_available', coalesce(p_org_ai_available, true),
      'tool', btrim(p_tool),
      'feature', nullif(btrim(coalesce(p_feature, '')), ''),
      'action', nullif(btrim(coalesce(p_action, '')), '')
    )
  );

  if coalesce(p_write_ledger, true) then
    insert into tongs.ai_usage_ledger (
      org_id,
      workspace_id,
      user_id,
      tool,
      feature,
      action,
      provider,
      model,
      funding_source,
      estimated_cost_usd,
      actual_cost_usd,
      decision_type,
      reason_code,
      fallback_available,
      fallback_used,
      fallback_from,
      fallback_to,
      request_id,
      effective_policy_snapshot
    )
    values (
      p_org_id,
      p_workspace_id,
      p_user_id,
      btrim(p_tool),
      nullif(btrim(coalesce(p_feature, '')), ''),
      nullif(btrim(coalesce(p_action, '')), ''),
      nullif(btrim(coalesce(p_provider, '')), ''),
      nullif(btrim(coalesce(p_model, '')), ''),
      v_selected_funding,
      p_estimated_cost_usd,
      null,
      v_decision,
      v_reason,
      v_fallback_available,
      v_fallback_used,
      v_fallback_from,
      v_fallback_to,
      nullif(btrim(coalesce(p_request_id, '')), ''),
      v_effective_snapshot
    );
  end if;

  return query
  select
    v_decision,
    v_reason,
    v_selected_funding,
    v_fallback_available,
    v_fallback_used,
    v_effective_snapshot;
end;
$$;
ALTER FUNCTION tongs.resolve_ai_policy_legacy("uuid","uuid","uuid","text","text","text","tongs"."ai_mode",boolean,boolean,"tongs"."ai_funding_source",numeric,"text","text","text",boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.resolve_ai_policy_legacy("uuid","uuid","uuid","text","text","text","tongs"."ai_mode",boolean,boolean,"tongs"."ai_funding_source",numeric,"text","text","text",boolean) FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.resolve_ai_policy_legacy("uuid","uuid","uuid","text","text","text","tongs"."ai_mode",boolean,boolean,"tongs"."ai_funding_source",numeric,"text","text","text",boolean) TO service_role;

notify pgrst, 'reload schema';
commit;
