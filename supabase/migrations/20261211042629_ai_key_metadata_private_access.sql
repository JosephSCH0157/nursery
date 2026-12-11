-- Keep key metadata behind existing self-scoped and checked admin RPCs.
begin;
alter view tongs.user_ai_keys_safe owner to postgres;
revoke select on tongs.user_ai_keys_safe from public,anon,authenticated;
do $$ declare columns text; begin
  select string_agg(quote_ident(attname),',') into columns from pg_attribute
    where attrelid='tongs.user_ai_keys_safe'::regclass and attnum>0 and not attisdropped;
  execute format('revoke select(%s) on tongs.user_ai_keys_safe from public,anon,authenticated',columns);
end; $$;
grant select on tongs.user_ai_keys_safe to service_role;

-- The historical view exposes more fields than the fresh baseline view. Read
-- explicit safe fields from the private base table inside existing definer RPCs,
-- preserving their auth.uid predicates and never granting browser table access.
CREATE OR REPLACE FUNCTION "tongs"."connect_user_ai_key"("p_provider" "text", "p_encrypted_api_key" "text", "p_key_label" "text" DEFAULT NULL::"text", "p_provider_account_id" "text" DEFAULT NULL::"text", "p_key_version" integer DEFAULT 1, "p_validation_mode" "text" DEFAULT 'lazy'::"text", "p_last_validated_at" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_last_validation_status" "text" DEFAULT NULL::"text") RETURNS TABLE("provider" "text", "provider_account_id" "text", "key_label" "text", "key_version" integer, "validation_mode" "text", "status" "text", "connected" boolean, "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "last_validated_at" timestamp with time zone, "last_validation_status" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
declare
  v_user_id uuid;
  v_provider text;
  v_validation_mode text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  v_provider := lower(btrim(coalesce(p_provider, '')));
  if v_provider = '' then
    raise exception 'Provider is required' using errcode = '22023';
  end if;

  if btrim(coalesce(p_encrypted_api_key, '')) = '' then
    raise exception 'Encrypted API key is required' using errcode = '22023';
  end if;

  v_validation_mode := lower(btrim(coalesce(p_validation_mode, 'lazy')));
  if v_validation_mode not in ('strict', 'lazy') then
    raise exception 'Invalid validation_mode' using errcode = '22023';
  end if;

  insert into tongs.user_ai_keys (
    user_id,
    provider,
    provider_account_id,
    encrypted_api_key,
    key_label,
    key_version,
    validation_mode,
    status,
    last_validated_at,
    last_validation_status
  )
  values (
    v_user_id,
    v_provider,
    nullif(btrim(coalesce(p_provider_account_id, '')), ''),
    p_encrypted_api_key,
    nullif(btrim(coalesce(p_key_label, '')), ''),
    greatest(1, coalesce(p_key_version, 1)),
    v_validation_mode,
    'active',
    p_last_validated_at,
    nullif(btrim(coalesce(p_last_validation_status, '')), '')
  )
  on conflict on constraint user_ai_keys_user_provider_account_unique
  do update set
    encrypted_api_key = excluded.encrypted_api_key,
    key_label = excluded.key_label,
    key_version = excluded.key_version,
    validation_mode = excluded.validation_mode,
    status = 'active',
    last_validated_at = excluded.last_validated_at,
    last_validation_status = excluded.last_validation_status,
    updated_at = now();

  return query
  select
    s.provider,
    s.provider_account_id,
    s.key_label,
    s.key_version,
    s.validation_mode,
    s.status,
    (s.status = 'active') as connected,
    s.created_at,
    s.updated_at,
    s.last_validated_at,
    s.last_validation_status
  from tongs.user_ai_keys s
  where s.user_id = v_user_id
    and s.provider = v_provider
    and s.provider_account_id is not distinct from nullif(btrim(coalesce(p_provider_account_id, '')), '');
end;
$$;
ALTER FUNCTION tongs.connect_user_ai_key("text","text","text","text",integer,"text",timestamp with time zone,"text") OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.connect_user_ai_key("text","text","text","text",integer,"text",timestamp with time zone,"text") FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.connect_user_ai_key("text","text","text","text",integer,"text",timestamp with time zone,"text") TO authenticated,service_role;

CREATE OR REPLACE FUNCTION "tongs"."disconnect_user_ai_key"("p_provider" "text", "p_provider_account_id" "text" DEFAULT NULL::"text") RETURNS TABLE("provider" "text", "provider_account_id" "text", "status" "text", "connected" boolean, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
declare
  v_user_id uuid;
  v_provider text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  v_provider := lower(btrim(coalesce(p_provider, '')));
  if v_provider = '' then
    raise exception 'Provider is required' using errcode = '22023';
  end if;

  update tongs.user_ai_keys as owned
  set
    status = 'revoked',
    updated_at = now()
  where owned.user_id = v_user_id
    and owned.provider = v_provider
    and owned.provider_account_id is not distinct from nullif(btrim(coalesce(p_provider_account_id, '')), '');

  return query
  select
    s.provider,
    s.provider_account_id,
    s.status,
    (s.status = 'active') as connected,
    s.updated_at
  from tongs.user_ai_keys s
  where s.user_id = v_user_id
    and s.provider = v_provider
    and s.provider_account_id is not distinct from nullif(btrim(coalesce(p_provider_account_id, '')), '');
end;
$$;
ALTER FUNCTION tongs.disconnect_user_ai_key("text","text") OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.disconnect_user_ai_key("text","text") FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.disconnect_user_ai_key("text","text") TO authenticated,service_role;

CREATE OR REPLACE FUNCTION "tongs"."get_my_ai_key_status"("p_provider" "text" DEFAULT NULL::"text") RETURNS TABLE("provider" "text", "provider_account_id" "text", "key_label" "text", "key_version" integer, "validation_mode" "text", "status" "text", "connected" boolean, "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "last_validated_at" timestamp with time zone, "last_validation_status" "text", "last_used_at" timestamp with time zone)
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
  select
    s.provider,
    s.provider_account_id,
    s.key_label,
    s.key_version,
    s.validation_mode,
    s.status,
    (s.status = 'active') as connected,
    s.created_at,
    s.updated_at,
    s.last_validated_at,
    s.last_validation_status,
    s.last_used_at
  from tongs.user_ai_keys s
  where s.user_id = auth.uid()
    and (
      p_provider is null
      or s.provider = lower(btrim(p_provider))
    )
  order by s.updated_at desc;
$$;
ALTER FUNCTION tongs.get_my_ai_key_status("text") OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.get_my_ai_key_status("text") FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.get_my_ai_key_status("text") TO authenticated,service_role;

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
  from tongs.user_ai_keys k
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

CREATE OR REPLACE FUNCTION "tongs"."get_user_ai_key_for_resolution"("p_user_id" "uuid", "p_provider" "text", "p_provider_account_id" "text" DEFAULT NULL::"text") RETURNS TABLE("user_id" "uuid", "provider" "text", "provider_account_id" "text", "encrypted_api_key" "text", "key_version" integer, "validation_mode" "text", "status" "text", "last_validated_at" timestamp with time zone, "last_validation_status" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'tongs', 'public'
    AS $$
declare
  v_provider text;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'p_user_id required' using errcode = '22023';
  end if;

  v_provider := lower(btrim(coalesce(p_provider, '')));
  if v_provider = '' then
    raise exception 'p_provider required' using errcode = '22023';
  end if;

  update tongs.user_ai_keys as owned
  set
    last_used_at = now(),
    updated_at = now()
  where owned.user_id = p_user_id
    and owned.provider = v_provider
    and owned.provider_account_id is not distinct from nullif(btrim(coalesce(p_provider_account_id, '')), '')
    and owned.status = 'active';

  return query
  select
    k.user_id,
    k.provider,
    k.provider_account_id,
    k.encrypted_api_key,
    k.key_version,
    k.validation_mode,
    k.status,
    k.last_validated_at,
    k.last_validation_status
  from tongs.user_ai_keys k
  where k.user_id = p_user_id
    and k.provider = v_provider
    and k.provider_account_id is not distinct from nullif(btrim(coalesce(p_provider_account_id, '')), '');
end;
$$;
ALTER FUNCTION tongs.get_user_ai_key_for_resolution(uuid,text,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION tongs.get_user_ai_key_for_resolution(uuid,text,text) FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION tongs.get_user_ai_key_for_resolution(uuid,text,text) TO service_role;

notify pgrst, 'reload schema';
commit;
