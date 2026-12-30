-- Shared forward tail. No principal, funding authorization or commercial data is seeded.
begin;

-- Admission and platform ownership are both necessary. Neither operator
-- powers nor the transitional test principal can confer product ownership.
create function tongs._platform_owner_entitled(p_user uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
  select exists (
    select 1 from tongs.account_authority_classifications c
    join tongs.account_admissions a on a.user_id=c.user_id
    where c.user_id=p_user and c.account_class='owner' and a.effective_state='admitted'
  )
$$;
alter function tongs._platform_owner_entitled(uuid) owner to postgres;
revoke all on function tongs._platform_owner_entitled(uuid) from public,anon,authenticated,service_role;

-- Keep commercial tiers, organization and workspace roles truthful.
create or replace function tongs._resolve_membership_entitlement_internal(p_user_id uuid,p_org_id uuid,p_workspace_id uuid default null)
returns table(profile_tier text,active_plan_code text,founders_club_flag boolean,is_founder_entitled boolean,
  is_studio_entitled boolean,org_toolbox_allowed boolean,workspace_role text,org_role text,source_meta jsonb)
language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare product_owner boolean:=tongs._platform_owner_entitled(p_user_id); plan_code text; entitled boolean:=false; founder boolean:=false; workspace_role_value text; org_role_value text;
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
    (product_owner or founder or (entitled and coalesce(plan_code in('creator','pro','studio'),false))),
    workspace_role_value,org_role_value,
    jsonb_build_object('authority','tongs.account_balances','plan_item_id',plan_code,'plan_entitled',entitled,'legacy_profile_authority',false,'platform_owner',product_owner);
end; $$;
alter function tongs._resolve_membership_entitlement_internal(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs._resolve_membership_entitlement_internal(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create or replace function tongs._storage_capacity_entitlement(p_owner uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
  with periods as (
    select user_id,stripe_subscription_id,stripe_mode,purchase_type,plan_item_id,period_start,period_end from tongs.subscription_cycle_receipts
    union all
    select user_id,subscription_id,stripe_mode,purchase_type,item_id,period_start,period_end from tongs.subscription_service_periods
  ), eligible as (
    select s.*,
      coalesce((select max(tongs.billing_storage_entitled_bytes(r.plan_item_id))
        from periods r
        where r.user_id=s.user_id and r.stripe_subscription_id=s.stripe_subscription_id
          and r.stripe_mode=tongs._current_financial_environment()
          and r.purchase_type='cloud_storage' and r.period_start<=now() and r.period_end>now()),0) paid_pack_bytes,
      exists(select 1 from periods r
        where r.user_id=s.user_id and r.stripe_subscription_id=s.stripe_subscription_id
          and r.stripe_mode=tongs._current_financial_environment()
          and r.purchase_type='subscription' and tongs.billing_item_is_plan(r.plan_item_id)
          and r.period_start<=now() and r.period_end>now()) paid_membership
    from tongs.billing_subscriptions s where s.user_id=p_owner
      and s.status in ('active','past_due','unpaid')
      and s.current_period_end>now()
  ), totals as (
    select case when coalesce(bool_or(purchase_type='subscription' and tongs.billing_item_is_plan(item_id) and paid_membership),false)
      then 5368709120::bigint else 0::bigint end base_bytes,
      coalesce(sum(case when purchase_type='cloud_storage'
        then least(tongs.billing_storage_entitled_bytes(item_id),paid_pack_bytes) else 0 end),0)::bigint addon_bytes
    from eligible
  ) select case when tongs._platform_owner_entitled(p_owner) then
    jsonb_build_object('term','forge.owner-storage.v1','base_bytes',null,'addon_bytes',null,
      'total_bytes',null,'financial_environment',tongs._current_financial_environment())
    else jsonb_build_object('term','forge.storage-capacity.v1','base_bytes',base_bytes,
    'addon_bytes',addon_bytes,'total_bytes',base_bytes+addon_bytes,
    'financial_environment',tongs._current_financial_environment()) end from totals
$$;
alter function tongs._storage_capacity_entitlement(uuid) owner to postgres;
revoke all on function tongs._storage_capacity_entitlement(uuid) from public,anon,authenticated,service_role;

create or replace function tongs._enforce_storage_capacity()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare v_workspace uuid; v_owner uuid; v_used jsonb; v_entitlement jsonb;
 v_current storage.objects; v_size bigint; v_limit bigint; v_excluded_predecessor boolean:=false;
begin
 select * into v_current from storage.objects where id=new.id;
 if not found then return null; end if;
 if v_current.bucket_id not in ('forge-workpieces','bellows-capture')
  or tongs._storage_capacity_temporary(v_current.bucket_id,v_current.name) then return v_current; end if;
 if tg_op='UPDATE' then
  if tongs._storage_historical_identity(v_current)=tongs._storage_historical_identity(old) then return v_current; end if;
  -- The provider's canUpload upsert assigns version/owner but not metadata.
  -- Only the identity trigger may defer this intermediate shape. Any SQL
  -- statement assigning metadata also fires the publication guard, even when
  -- the assigned metadata equals the old value. Durable version-only writes
  -- still pass the unchanged deferred constraint guard before commit.
  if tg_name='forge_storage_capacity_identity_guard'
   and v_current.version is distinct from old.version
   and (tongs._storage_historical_identity(v_current)-array['version','owner','owner_id'])
     =(tongs._storage_historical_identity(old)-array['version','owner','owner_id']) then return v_current; end if;
  select exists(select 1 from tongs.storage_historical_objects h
   where h.object_id=old.id and h.identity=tongs._storage_historical_identity(old)
    and not exists(select 1 from tongs.storage_historical_revocations v where v.observation_id=h.observation_id)
    and not exists(select 1 from tongs.storage_historical_retirements r
     where r.object_id=h.object_id and r.transaction_id<>pg_current_xact_id()::text))
   into v_excluded_predecessor;
  -- Ordinary descriptive metadata has no accounting exposure. An approved
  -- original is different: changing its pinned metadata retires its exclusion
  -- and therefore requires admission for its entire newly billable size.
  if not v_excluded_predecessor and v_current.id=old.id and v_current.bucket_id=old.bucket_id and v_current.name=old.name
   and v_current.version is not distinct from old.version
   and v_current.metadata->'size' is not distinct from old.metadata->'size'
   and v_current.metadata->'eTag' is not distinct from old.metadata->'eTag'
   and v_current.owner is not distinct from old.owner and v_current.owner_id is not distinct from old.owner_id
   and v_current.created_at is not distinct from old.created_at then return v_current; end if;
 end if;
 v_workspace:=tongs._storage_capacity_workspace(v_current.bucket_id,v_current.name);
 select created_by into v_owner from tongs.workspaces where id=v_workspace;
 if v_owner is null then raise exception 'storage_billing_owner_unresolved' using errcode='PF002'; end if;
 if current_setting('transaction_isolation')<>'read committed' then
  raise exception 'storage_capacity_requires_read_committed' using errcode='25000'; end if;
 perform pg_advisory_xact_lock(hashtextextended('forge-storage-capacity:'||v_owner::text,0));
 if v_current.metadata->>'size' is null or v_current.metadata->>'size' !~ '^[0-9]{1,18}$' then
  raise exception 'storage_usage_size_unverified' using errcode='PF002'; end if;
 v_size:=(v_current.metadata->>'size')::bigint;
 v_entitlement:=tongs._storage_capacity_entitlement(v_owner);
 v_limit:=(v_entitlement->>'total_bytes')::bigint;
 v_used:=tongs._storage_capacity_usage(v_owner,v_current.id);
 if (v_used->>'unknown_size_objects')::bigint>0 or (v_used->>'unattributed_objects')::bigint>0 then
  raise exception 'storage_usage_reconciliation_required' using errcode='PF002'; end if;
 -- Only the plan comparison is inapplicable. Size, attribution, usage,
 -- quarantine, object authorization and provider limits still apply.
 if v_entitlement->>'term'='forge.owner-storage.v1' then return v_current; end if;
 if v_limit is null then raise exception 'storage_capacity_unresolved' using errcode='PF002'; end if;
 if tg_op='UPDATE' and old.metadata->>'size' ~ '^[0-9]{1,18}$' and not v_excluded_predecessor
  and (v_used->>'used_bytes')::numeric+(old.metadata->>'size')::bigint>v_limit then
  raise exception 'storage_capacity_exceeded_delete_only' using errcode='PF001'; end if;
 if v_limit=0 or (v_used->>'used_bytes')::numeric+v_size>v_limit then
  raise exception 'storage_capacity_exceeded_delete_only' using errcode='PF001'; end if;
 return v_current;
end$$;
alter function tongs._enforce_storage_capacity() owner to postgres;
revoke all on function tongs._enforce_storage_capacity() from public,anon,authenticated,service_role;

create or replace function tongs.read_my_storage_capacity()
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare v_user uuid:=auth.uid(); v_entitlement jsonb; v_usage jsonb; v_limit bigint; v_used bigint;
begin
  if v_user is null then raise exception 'authentication required' using errcode='42501'; end if;
  v_entitlement:=tongs._storage_capacity_entitlement(v_user);
  v_usage:=tongs._storage_capacity_usage(v_user);
  v_limit:=(v_entitlement->>'total_bytes')::bigint; v_used:=(v_usage->>'used_bytes')::bigint;
  return v_entitlement || v_usage || jsonb_build_object('remaining_bytes',case when v_limit is not null then greatest(v_limit-v_used,0) end,
    'delete_only',(v_limit is not null and v_used>=v_limit) or ((v_usage->>'unknown_size_objects')::bigint>0 or (v_usage->>'unattributed_objects')::bigint>0),
    'usage_complete',(v_usage->>'unknown_size_objects')::bigint=0 and (v_usage->>'unattributed_objects')::bigint=0,'observed_at',clock_timestamp());
end $$;
alter function tongs.read_my_storage_capacity() owner to postgres;
revoke all on function tongs.read_my_storage_capacity() from public,anon,authenticated,service_role;
grant execute on function tongs.read_my_storage_capacity() to authenticated;

-- No personal budget for the admitted owner. The platform budget, its
-- scope, period, emergency pause, aggregate exposure and settlement stay.
create or replace function tongs.read_anvil_operating_allowance(p_user_id uuid,p_financial_environment text,p_runtime_environment text,p_model text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare platform_id uuid; account_id uuid; platform_count integer; account_count integer;
begin
  perform tongs._require_accounting_service_role();
  select count(*) filter(where r.anvil_allowance_terms->>'beneficiary_user_id' is null),
    count(*) filter(where r.anvil_allowance_terms->>'beneficiary_user_id'=p_user_id::text),
    (array_agg(b.id) filter(where r.anvil_allowance_terms->>'beneficiary_user_id' is null))[1],
    (array_agg(b.id) filter(where r.anvil_allowance_terms->>'beneficiary_user_id'=p_user_id::text))[1]
    into platform_count,account_count,platform_id,account_id
  from tongs.owner_operating_budgets b
  cross join lateral(select * from tongs.owner_operating_budget_revisions r where r.budget_id=b.id order by revision desc limit 1) r
  where b.route='anvil.realtime_transcription' and b.provider='openai' and b.sku=p_model
    and b.environment=p_runtime_environment and b.workspace_id is null and b.owner_testing_user_id is null
    and b.currency='USD' and r.status='active' and r.maximum_amount_micros>0
    and r.anvil_allowance_terms->>'financial_environment'=p_financial_environment
    and clock_timestamp()>=b.period_start and clock_timestamp()<b.period_end;
  if platform_count=1 and tongs._platform_owner_entitled(p_user_id) then
    return jsonb_build_object('reservation_contract','anvil-single-block-v1',
      'funding_basis','platform_owner','platform_budget_id',platform_id,'account_budget_id',null);
  end if;
  if platform_count<>1 or account_count<>1 or p_user_id is null then
    raise exception 'approved platform and account Anvil allowances required' using errcode='42501';
  end if;
  return jsonb_build_object('reservation_contract','anvil-single-block-v1','platform_budget_id',platform_id,'account_budget_id',account_id);
end $$;

create or replace function tongs._assert_anvil_operating_allowance(
  p_platform uuid,p_account uuid,p_user uuid,p_financial text,p_runtime text,p_model text,p_duration numeric,p_prompt_bytes bigint,p_exclude uuid
) returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare b tongs.owner_operating_budgets%rowtype; r tongs.owner_operating_budget_revisions%rowtype;
  ceiling bigint; request_ceiling bigint; held numeric;
begin
  if p_platform is null or (p_account is null and not tongs._platform_owner_entitled(p_user)) or (p_account is not null and p_platform=p_account) or p_user is null
    or p_duration is null or p_duration<=0 or p_duration='NaN'::numeric or p_prompt_bytes is null or p_prompt_bytes<0
  then raise exception 'Anvil operating authority required' using errcode='42501'; end if;
  -- A single block has 16k shared tokens and at most 2k output.
  -- Maximize 3*audio + 1.25*text + 5*output (micros per token).
  if p_model='gpt-4o-mini-transcribe' and (p_duration>2000 or p_prompt_bytes<>0) then
    raise exception 'Anvil allowance request outside single-block bounds' using errcode='42501';
  end if;
  -- Same locks serialize admissions, approval revisions and competing holds.
  for b in select * from tongs.owner_operating_budgets where id in(p_platform,p_account) order by id for update loop
    select * into r from tongs.owner_operating_budget_revisions where budget_id=b.id order by revision desc limit 1;
    request_ceiling:=(r.anvil_allowance_terms->>'request_ceiling_micros')::bigint;
    if b.environment is distinct from p_runtime or b.provider is distinct from 'openai'
      or b.route is distinct from 'anvil.realtime_transcription' or b.sku is distinct from p_model
      or b.currency<>'USD' or b.workspace_id is not null or b.owner_testing_user_id is not null
      or clock_timestamp()<b.period_start or clock_timestamp()>=b.period_end
      or r.status is distinct from 'active' or coalesce(r.maximum_amount_micros,0)<=0
      or r.anvil_allowance_terms->>'financial_environment' is distinct from p_financial
      or (b.id=p_platform and r.anvil_allowance_terms->>'beneficiary_user_id' is not null)
      or (b.id=p_account and r.anvil_allowance_terms->>'beneficiary_user_id' is distinct from p_user::text)
      or coalesce(request_ceiling,0)<=0
      or (p_model='gpt-4o-mini-transcribe' and request_ceiling<52000)
      or coalesce((r.anvil_allowance_terms->>'maximum_duration_ms')::numeric,0)<p_duration
      or coalesce((r.anvil_allowance_terms->>'maximum_prompt_bytes')::bigint,-1)<p_prompt_bytes
    then raise exception 'Anvil allowance inactive, mismatched or request exceeds approved bounds' using errcode='42501'; end if;
    -- When a personal authorization applies its ceiling must agree.
    if ceiling is not null and ceiling<>request_ceiling then raise exception 'Anvil request ceilings disagree' using errcode='42501'; end if;
    ceiling:=request_ceiling;
    -- The committed journal is the settlement record. Never overwrite the
    -- original reservation. Both budgets see the same immutable operation.
    select coalesce(sum(case
      when o.creation_evidence->>'reservation_contract' is distinct from 'anvil-single-block-v1'
        or a.model is distinct from 'gpt-4o-mini-transcribe' then o.anvil_request_ceiling_micros
      when e.lifecycle_state='definitively_rejected' and v.valuation_id is null
        and e.event_sequence=3 and (e.private_provider_evidence->>'http_status')::integer between 400 and 499
        and (e.private_provider_evidence->>'http_status')::integer not in (408,409,425,429) then 0
      when v.recognition_mode='journal_recognized' and v.journal_event_id is not null
        and v.currency='USD' and v.amount_micros>0
        and v.valuation_basis='usage_calculated'
        and v.private_valuation_evidence->>'reservation_contract'='anvil-single-block-v1'
        and v.normalized_usage_evidence=e.normalized_usage_evidence
        and e.lifecycle_state='response_captured' and e.event_sequence=3
        and (e.private_provider_evidence->>'http_status')::integer between 200 and 299
        and (v.normalized_usage_evidence->>'audio_input_tokens')::bigint>0
        and (v.normalized_usage_evidence->>'text_input_tokens')::bigint>=0
        and (v.normalized_usage_evidence->>'output_tokens')::bigint>=0
        and v.amount_micros=ceil(3*(v.normalized_usage_evidence->>'audio_input_tokens')::numeric
          +1.25*(v.normalized_usage_evidence->>'text_input_tokens')::numeric
          +5*(v.normalized_usage_evidence->>'output_tokens')::numeric)
        then v.amount_micros
      -- A corrected recognized amount may increase exposure. Incomplete,
      -- unknown or conflicting evidence never frees the original reservation.
      else greatest(o.anvil_request_ceiling_micros,v.amount_micros)
      end),0) into held
    from tongs.owner_cost_operations o
    left join tongs.owner_cost_provider_attempts a on a.operation_id=o.operation_id and a.attempt_number=1
    left join tongs.owner_cost_attempt_events e on e.attempt_id=a.attempt_id and e.event_sequence=3
    left join lateral (
      select x.* from tongs.owner_cost_valuations x
      where x.attempt_id=a.attempt_id and x.cost_component='openai_asr'
      order by x.revision desc limit 1
    ) v on true
      where (o.owner_operating_budget_id=b.id or o.anvil_account_budget_id=b.id)
        and o.operation_id is distinct from p_exclude;
    held:=held+tongs._owner_operating_budget_effective_consumed(b.id);
    if held+ceiling>r.maximum_amount_micros then raise exception 'Anvil operating allowance exhausted' using errcode='42501'; end if;
  end loop;
  if (select count(*) from tongs.owner_operating_budgets where id in(p_platform,p_account))<>(case when p_account is null then 1 else 2 end)
    or ceiling is null then raise exception 'Anvil operating budgets missing' using errcode='42501'; end if;
  return ceiling;
end $$;

alter function tongs.read_anvil_operating_allowance(uuid,text,text,text) owner to postgres;
alter function tongs._assert_anvil_operating_allowance(uuid,uuid,uuid,text,text,text,numeric,bigint,uuid) owner to postgres;
revoke all on function tongs.read_anvil_operating_allowance(uuid,text,text,text) from public,anon,authenticated;
grant execute on function tongs.read_anvil_operating_allowance(uuid,text,text,text) to service_role;
revoke all on function tongs._assert_anvil_operating_allowance(uuid,uuid,uuid,text,text,text,numeric,bigint,uuid)
  from public,anon,authenticated,service_role;
-- Existing cost coordinator and scoped quote contracts still require the
-- independent legacy financial principal. It cannot confer product access.
create or replace function tongs.resolve_transition_owner_authority(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$

declare
  v_canonical tongs.account_authority_classifications%rowtype;
  v_legacy tongs.owner_testing_principals%rowtype;
  v_canonical_owner boolean := false;
  v_legacy_enabled boolean := false;
  v_state text;
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception 'account user id required' using errcode = '22023';
  end if;

  select * into v_canonical
  from tongs.account_authority_classifications
  where user_id = p_user_id;
  v_canonical_owner := found and v_canonical.account_class = 'owner';

  select * into v_legacy
  from tongs.owner_testing_principals
  where user_id = p_user_id;
  v_legacy_enabled := found and v_legacy.status = 'enabled';

  v_state := case
    when v_canonical_owner and not tongs._platform_owner_entitled(p_user_id) then 'authority_mismatch'
    when v_canonical_owner and v_legacy_enabled then 'eligible'
    when v_canonical_owner <> v_legacy_enabled then 'authority_mismatch'
    else 'not_owner'
  end;

  return jsonb_build_object(
    'user_id', p_user_id,
    'canonical_user_id', v_canonical.user_id,
    'account_class', coalesce(v_canonical.account_class, 'customer'),
    'account_authority_revision', v_canonical.revision,
    'account_authority_explicit', v_canonical.user_id is not null,
    'legacy_user_id', v_legacy.user_id,
    'legacy_principal_status', v_legacy.status,
    'legacy_principal_revision', v_legacy.revision,
    'same_user', (v_canonical.user_id is null or v_canonical.user_id = p_user_id)
      and (v_legacy.user_id is null or v_legacy.user_id = p_user_id),
    'consistent', v_canonical_owner = v_legacy_enabled,
    'eligible', v_state='eligible',
    'state', v_state,
    'authority_mode', 'canonical_legacy_dual_read'
  );
end
$$;
alter function tongs.resolve_transition_owner_authority(uuid) owner to postgres;
revoke all on function tongs.resolve_transition_owner_authority(uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.resolve_transition_owner_authority(uuid) to service_role;

-- Use the established zero-customer-charge payer representation even if
-- there is no preference. Never rewrite the user's stored payer history.
create or replace function tongs._resolve_spending_authority(p_user_id uuid,p_workspace_id uuid,p_route_code text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$

declare
  v_workspace tongs.workspaces%rowtype;
  v_pref tongs.ai_funding_preference_revisions%rowtype;
  v_account tongs.organization_funding_account_revisions%rowtype;
  v_permission tongs.organization_shared_spend_permission_revisions%rowtype;
  v_owner_authority jsonb;
begin
  perform tongs._require_pricing_service_role();
  select * into v_workspace from tongs.workspaces where id=p_workspace_id;
  if not found or not exists(select 1 from tongs.workspace_members wm where wm.workspace_id=p_workspace_id and wm.user_id=p_user_id) then
    raise exception 'workspace membership required' using errcode='42501'; end if;
  select * into v_pref from tongs.ai_funding_preference_revisions where user_id=p_user_id and workspace_id=p_workspace_id order by revision desc limit 1;
  if tongs._platform_owner_entitled(p_user_id) then
    if v_pref.payer_kind is distinct from 'owner_testing' then v_pref.id:=null; end if;
    v_pref.payer_kind:='owner_testing';
  elsif not found or v_pref.payer_kind='personal' then
    return jsonb_build_object('payer_kind','personal','payer_user_id',p_user_id,'preference_revision_id',v_pref.id);
  end if;
  if v_pref.payer_kind='owner_testing' then
    v_owner_authority := tongs.resolve_transition_owner_authority(p_user_id);
    if not coalesce((v_owner_authority->>'eligible')::boolean,false) then
      raise exception 'owner-testing authority is no longer available' using errcode='42501'; end if;
    return jsonb_build_object('payer_kind','owner_testing','payer_user_id',p_user_id,
      'preference_revision_id',v_pref.id,
      'account_authority_revision',(v_owner_authority->>'account_authority_revision')::integer,
      'owner_principal_revision',(v_owner_authority->>'legacy_principal_revision')::integer,
      'owner_authority_mode','canonical_legacy_dual_read');
  end if;
  if v_workspace.org_id is distinct from v_pref.org_id or not exists(select 1 from tongs.org_members om where om.org_id=v_pref.org_id and om.user_id=p_user_id) then
    raise exception 'organization funding membership required' using errcode='42501'; end if;
  select * into v_account from tongs.organization_funding_account_revisions where org_id=v_pref.org_id order by revision desc limit 1;
  select * into v_permission from tongs.organization_shared_spend_permission_revisions where org_id=v_pref.org_id and member_user_id=p_user_id order by revision desc limit 1;
  if v_account.status<>'active' or v_permission.status<>'allowed'
     or (cardinality(v_permission.route_codes)>0 and not p_route_code=any(v_permission.route_codes)) then
    raise exception 'organization shared funding is not authorized for this operation' using errcode='42501'; end if;
  return jsonb_build_object('payer_kind','organization_shared','payer_user_id',v_account.payer_user_id,'org_id',v_pref.org_id,
    'preference_revision_id',v_pref.id,'organization_account_revision_id',v_account.id,
    'organization_permission_revision_id',v_permission.id,'currency',v_account.currency);
end
$$;
alter function tongs._resolve_spending_authority(uuid,uuid,text) owner to postgres;
revoke all on function tongs._resolve_spending_authority(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function tongs._resolve_spending_authority(uuid,uuid,text) to service_role;

-- An existing platform allocation must be an exact provider, SKU, route
-- and environment match. Generic or ASR allocations cannot fund other tools.
-- Financial environment is independent of deployment environment. Only a
-- separately approved binding can dedicate an existing platform allocation
-- to shared owner quotes. The migration creates no bindings or funds.
create table tongs.platform_owner_budget_scopes (
  budget_id uuid primary key references tongs.owner_operating_budgets(id) on delete restrict,
  financial_environment text not null check (financial_environment in ('test','live')),
  approval_reference text not null unique check (length(btrim(approval_reference))>0),
  created_at timestamptz not null default now()
);
alter table tongs.platform_owner_budget_scopes owner to postgres;
alter table tongs.platform_owner_budget_scopes enable row level security;
alter table tongs.platform_owner_budget_scopes force row level security;
revoke all on table tongs.platform_owner_budget_scopes from public,anon,authenticated,service_role;
create trigger immutable_owner_budget_scope before update or delete on tongs.platform_owner_budget_scopes
  for each row execute function tongs._reject_accounting_mutation();
create or replace function tongs._platform_owner_quote_budget(p_quote uuid,p_budget uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
  select exists (
    select 1 from tongs.customer_spending_quotes q
    join tongs.spending_quote_authority_bindings a on a.quote_id=q.id
      and a.acting_user_id=q.user_id and a.payer_kind='owner_testing'
    join tongs.owner_testing_principals p on p.user_id=q.user_id and p.status='enabled'
      and p.revision=a.owner_principal_revision
    join tongs.workspace_members m on m.user_id=q.user_id and m.workspace_id=q.workspace_id
    join tongs.private_pricing_revisions r on r.id=q.pricing_revision_id
    join tongs.private_pricing_policies policy on policy.id=r.policy_id
    join tongs.owner_operating_budgets b on b.id=p_budget and b.currency=q.currency
      and b.route=q.tool and b.provider=policy.provider and b.sku=policy.sku
    join tongs.platform_owner_budget_scopes s on s.budget_id=b.id
      and s.financial_environment=q.financial_environment
    where q.id=p_quote and tongs._platform_owner_entitled(q.user_id)
      and b.workspace_id is null and b.owner_testing_user_id is null
      and b.route<>'anvil.realtime_transcription' and q.expires_at>now()
      and b.period_start<=now() and b.period_end>now()
  );
$$;
alter function tongs._platform_owner_quote_budget(uuid,uuid) owner to postgres;
revoke all on function tongs._platform_owner_quote_budget(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function tongs._quote_owner_budget_allows(p_quote_id uuid,p_budget_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$

  select tongs._platform_owner_quote_budget(p_quote_id,p_budget_id) or exists(
    select 1 from tongs.spending_quote_authority_bindings binding
    join tongs.owner_testing_principals principal on principal.user_id=binding.acting_user_id
      and principal.status='enabled' and principal.revision=binding.owner_principal_revision
    join tongs.owner_operating_budgets budget on budget.id=p_budget_id
      and budget.owner_testing_user_id=binding.acting_user_id
    where binding.quote_id=p_quote_id and binding.payer_kind='owner_testing'
      and tongs._platform_owner_entitled(binding.acting_user_id)
      and tongs._transition_owner_authority_agrees(binding.acting_user_id)
  );
$$;
alter function tongs._quote_owner_budget_allows(uuid,uuid) owner to postgres;
revoke all on function tongs._quote_owner_budget_allows(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs._quote_owner_budget_allows(uuid,uuid) to service_role;

-- Keep the customer selection branch byte-for-byte intact. A stale personal
-- quote must be reissued under owner authority, never silently converted.
create or replace function tongs._select_customer_funding_for_quote(p_quote_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$

declare
  v_quote tongs.customer_spending_quotes%rowtype;
  v_authority tongs.spending_quote_authority_bindings%rowtype;
  v_source record;
  v_control tongs.paid_execution_control_revisions%rowtype;
begin
  perform tongs._require_pricing_service_role();
  select * into v_quote from tongs.customer_spending_quotes where id = p_quote_id;
  if not found then raise exception 'spending quote not found' using errcode = 'P0002'; end if;
  if v_quote.financial_environment not in ('test', 'live') then
    return jsonb_build_object('eligible', false, 'funding_source', 'none',
      'funding_environment', v_quote.financial_environment,
      'customer_label', 'Historical quote has no spendable financial environment');
  end if;
  select * into v_authority from tongs.spending_quote_authority_bindings where quote_id = p_quote_id;
  if not found then
    v_authority.acting_user_id := v_quote.user_id;
    v_authority.payer_kind := 'personal';
    v_authority.payer_user_id := v_quote.user_id;
  end if;

  if tongs._platform_owner_entitled(v_quote.user_id) and v_authority.payer_kind is distinct from 'owner_testing' then
    raise exception 'fresh platform owner quote required' using errcode='42501';
  end if;
  if v_authority.payer_kind = 'owner_testing' then
    select * into v_control from tongs._current_paid_execution_control();
    select 'owner_budget'::text source_type, budget.id source_id,
      'owner_internal'::text funding_environment,
      'Forge operating expense (no customer charge)'::text customer_label,
      budget.period_end sort_time
    into v_source
    from tongs.owner_operating_budgets budget
    join lateral (
      select revision.* from tongs.owner_operating_budget_revisions revision
      where revision.budget_id = budget.id order by revision.revision desc limit 1
    ) latest on true
    left join lateral tongs._active_funding_hold('owner_budget', budget.id) held on true
    where v_control.owner_budget_spending_enabled
      and tongs._quote_owner_budget_allows(p_quote_id,budget.id)
      -- A legacy explicitly selected test mandate is never a default payer.
      and (budget.owner_testing_user_id is null or v_authority.preference_revision_id is not null)
      and latest.status = 'active' and latest.maximum_amount_micros is not null
      and now() >= budget.period_start and now() < budget.period_end
      and budget.currency = v_quote.currency
      and (budget.workspace_id is null or budget.workspace_id = v_quote.workspace_id)
      and (budget.provider is null or lower(budget.provider) = 'openai')
      and (budget.route is null or budget.route = v_quote.tool)
      and latest.maximum_amount_micros - held.wholesale_spend_micros
          - tongs._owner_operating_budget_effective_consumed(budget.id) >= v_quote.full_cost_ceiling_micros
    order by (budget.owner_testing_user_id is null) desc,budget.period_end,budget.id limit 1;
  else
    select candidate.* into v_source from (
      select 'customer_deposit'::text source_type, deposit.id source_id,
        deposit.stripe_mode funding_environment,
        case when v_authority.payer_kind = 'organization_shared'
          then 'Organization shared purchased credits'
          else 'Verified Forge Credit purchase' end customer_label,
        deposit.received_at sort_time
      from tongs.customer_deposits deposit
      join tongs.customer_deposit_processor_fees fee on fee.deposit_id = deposit.id
      left join lateral (
        select coalesce(sum(c.recognized_revenue_micros), 0)::bigint used_charge,
          coalesce(sum(c.credit_units_consumed), 0)::bigint used_units
        from tongs.customer_deposit_consumptions c where c.deposit_id = deposit.id
      ) used on true
      left join lateral (
        select coalesce(sum(r.liability_release_micros), 0)::bigint refunded_charge,
          coalesce(sum(r.refunded_credit_units), 0)::bigint refunded_units
        from tongs.customer_deposit_refunds r where r.deposit_id = deposit.id
      ) refunded on true
      left join lateral tongs._active_funding_hold('customer_deposit', deposit.id) held on true
      where deposit.user_id = v_authority.payer_user_id
        and deposit.stripe_mode = v_quote.financial_environment
        and deposit.currency = v_quote.currency
        and tongs._available_deposit_value_micros(deposit.id) >= v_quote.normal_maximum_charge_micros
        and tongs._available_deposit_credit_units(deposit.id) >= v_quote.customer_credit_units
      union all
      select 'paid_allowance', allowance.id, allowance.financial_environment,
        case when v_authority.payer_kind = 'organization_shared'
          then 'Organization shared paid allowance' else 'Paid-plan allowance' end,
        allowance.period_end
      from tongs.paid_allowance_grants allowance
      left join lateral (
        select coalesce(sum(c.recognized_revenue_micros), 0)::bigint used_charge,
          coalesce(sum(c.entitlement_units_consumed), 0)::bigint used_units,
          coalesce(sum(c.wholesale_spend_micros), 0)::bigint used_wholesale
        from tongs.paid_allowance_consumptions c where c.allowance_grant_id = allowance.id
      ) used on true
      left join lateral tongs._active_funding_hold('paid_allowance', allowance.id) held on true
      where allowance.user_id = v_authority.payer_user_id
        and allowance.financial_environment = v_quote.financial_environment
        and allowance.currency = v_quote.currency
        and now() >= allowance.period_start and now() < allowance.period_end
        and not exists (
          select 1 from tongs.subscription_cycle_adjustments adjustment
          where adjustment.receipt_id = allowance.receipt_id
        )
        and allowance.allocated_revenue_micros - used.used_charge
          - held.customer_charge_micros >= v_quote.normal_maximum_charge_micros
        and allowance.entitlement_units - used.used_units
          - held.credit_units >= v_quote.customer_credit_units
        and allowance.maximum_wholesale_spend_micros - used.used_wholesale
          - held.wholesale_spend_micros >= v_quote.full_cost_ceiling_micros
      union all
      select 'beta_grant', beta.id, beta.financial_environment,
        'Forge Credits', beta.granted_at
      from tongs.beta_credit_grants beta
      left join lateral (
        select coalesce(sum(c.customer_value_micros), 0)::bigint used_charge,
          coalesce(sum(c.credit_units_consumed), 0)::bigint used_units,
          coalesce(sum(c.wholesale_spend_micros), 0)::bigint used_wholesale
        from tongs.beta_credit_consumptions c where c.grant_id = beta.id
      ) used on true
      left join lateral tongs._active_funding_hold('beta_grant', beta.id) held on true
      where beta.user_id = v_authority.payer_user_id
        and beta.workspace_id = v_quote.workspace_id
        and beta.financial_environment = v_quote.financial_environment
        and beta.customer_value_micros - used.used_charge
          - held.customer_charge_micros >= v_quote.normal_maximum_charge_micros
        and beta.credit_units - used.used_units
          - held.credit_units >= v_quote.customer_credit_units
        and beta.maximum_wholesale_capacity_micros - used.used_wholesale
          - held.wholesale_spend_micros >= v_quote.full_cost_ceiling_micros
    ) candidate
    order by case candidate.source_type
      when 'customer_deposit' then 1 when 'paid_allowance' then 2 else 3 end,
      candidate.sort_time asc limit 1;
  end if;
  if not found then
    return jsonb_build_object(
      'eligible', false,
      'funding_source', 'none',
      'funding_environment', v_quote.financial_environment,
      'payer_kind', v_authority.payer_kind,
      'customer_label', case when v_authority.payer_kind = 'owner_testing'
        then 'Forge operating capacity unavailable'
        else 'No verified eligible funds for the active environment' end
    );
  end if;
  return jsonb_build_object(
    'eligible', true,
    'funding_source', v_source.source_type,
    'funding_source_id', v_source.source_id,
    'funding_environment', v_source.funding_environment,
    'payer_kind', v_authority.payer_kind,
    'payer_user_id', v_authority.payer_user_id,
    'customer_label', v_source.customer_label
  );
end
$$;
alter function tongs._select_customer_funding_for_quote(uuid) owner to postgres;
revoke all on function tongs._select_customer_funding_for_quote(uuid) from public,anon,authenticated,service_role;

create or replace function tongs._validate_owner_budget_reservation()
returns trigger language plpgsql volatile security definer set search_path=pg_catalog as $$

declare
  v_budget tongs.owner_operating_budgets%rowtype;
  v_revision tongs.owner_operating_budget_revisions%rowtype;
  v_quote tongs.customer_spending_quotes%rowtype;
  v_pricing tongs.private_pricing_revisions%rowtype;
  v_policy tongs.private_pricing_policies%rowtype;
  v_consumed bigint; v_held bigint;
begin
  if new.funding_source_type<>'owner_budget' then
    if new.funding_source_type<>'none' and tongs._platform_owner_entitled(new.user_id) then
      raise exception 'customer funding forbidden for platform owner' using errcode='42501';
    end if;
    return new;
  end if;
  select * into v_budget from tongs.owner_operating_budgets where id=new.funding_source_id for update;
  select * into v_revision from tongs.owner_operating_budget_revisions
    where budget_id=new.funding_source_id order by revision desc limit 1;
  select * into v_quote from tongs.customer_spending_quotes where id=new.quote_id;
  select * into v_pricing from tongs.private_pricing_revisions where id=v_quote.pricing_revision_id;
  select * into v_policy from tongs.private_pricing_policies where id=v_pricing.policy_id;
  if v_budget.id is null or v_revision.status<>'active' or v_revision.maximum_amount_micros is null
     or now()<v_budget.period_start or now()>=v_budget.period_end
  then raise exception 'active capped owner operating budget required' using errcode='P0001'; end if;
  if exists(select 1 from tongs.platform_owner_budget_scopes where budget_id=new.funding_source_id)
     and (v_quote.user_id is distinct from new.user_id
       or not tongs._platform_owner_quote_budget(new.quote_id,new.funding_source_id))
  then raise exception 'platform allocation scope mismatch' using errcode='42501'; end if;
  if not tongs.is_platform_operator(v_quote.user_id)
     and not tongs._platform_owner_quote_budget(new.quote_id,new.funding_source_id) and not exists(
    select 1 from tongs._active_hammer_owner_sponsorship_for_quote(new.quote_id) sponsorship
    where sponsorship.owner_budget_id=new.funding_source_id
      and sponsorship.beneficiary_user_id=v_quote.user_id
  ) then raise exception 'owner budget requires platform operator or exact sponsored operation identity' using errcode='42501'; end if;
  if v_budget.currency<>new.currency
     or (v_budget.workspace_id is not null and v_budget.workspace_id is distinct from v_quote.workspace_id)
     or (v_budget.provider is not null and lower(v_budget.provider) is distinct from lower(v_policy.provider))
     or (v_budget.route is not null and lower(v_budget.route) is distinct from lower(v_quote.tool))
     or (v_budget.sku is not null and lower(v_budget.sku) is distinct from lower(v_policy.sku))
  then raise exception 'owner budget scope does not cover operation' using errcode='42501'; end if;
  select coalesce(sum(expense_amount_micros),0) into v_consumed
    from tongs.owner_operating_budget_consumptions where budget_id=v_budget.id;
  select coalesce(sum(reservation.reserved_wholesale_spend_micros),0) into v_held
    from tongs.funding_reservations reservation
    where reservation.funding_source_type='owner_budget'
      and reservation.funding_source_id=v_budget.id
      and tongs._funding_reservation_state(reservation.id) not in ('settled','released');
  if exists(select 1 from tongs.platform_owner_budget_scopes where budget_id=v_budget.id) then
    v_consumed:=greatest(v_consumed,tongs._owner_operating_budget_effective_consumed(v_budget.id));
  end if;
  if v_consumed+v_held+new.reserved_wholesale_spend_micros>v_revision.maximum_amount_micros
  then raise exception 'insufficient owner operating budget' using errcode='P0001'; end if;
  if new.reserved_customer_charge_micros<>0 or new.reserved_credit_units<>0
  then raise exception 'owner-funded reservation cannot debit a customer' using errcode='23514'; end if;
  return new;
end
$$;
alter function tongs._validate_owner_budget_reservation() owner to postgres;
revoke all on function tongs._validate_owner_budget_reservation() from public,anon,authenticated,service_role;

create or replace function tongs._guard_platform_owner_dispatch()
returns trigger language plpgsql volatile security definer set search_path=pg_catalog as $$
declare r tongs.funding_reservations%rowtype; o tongs.owner_cost_operations%rowtype; actor uuid;
begin
  if tg_table_name='owner_cost_attempt_events' then
    if new.lifecycle_state<>'submitted' then return new; end if;
    select op.* into o from tongs.owner_cost_operations op
      join tongs.owner_cost_provider_attempts a on a.operation_id=op.operation_id
      where a.attempt_id=new.attempt_id;
    if o.creation_evidence->>'schema'='forge.owner-execution-operation.v2' then
      actor:=(o.creation_evidence->>'authenticated_user_id')::uuid;
      if not tongs._platform_owner_entitled(actor)
         or not exists(select 1 from tongs.account_authority_classifications c
           join tongs.owner_testing_principals p using(user_id)
           join tongs.workspace_members m using(user_id)
           where c.user_id=actor and c.revision=(o.creation_evidence->>'account_authority_revision')::integer
             and p.status='enabled' and p.revision=(o.creation_evidence->>'legacy_owner_principal_revision')::integer
             and m.workspace_id=o.workspace_id)
      then raise exception 'owner execution authority changed' using errcode='42501'; end if;
    end if;
    return new;
  end if;
  if new.event_type<>'provider_attempt_shadowed' then return new; end if;
  select * into strict r from tongs.funding_reservations where id=new.reservation_id;
  if r.funding_source_type in ('customer_deposit','paid_allowance','beta_grant')
    and tongs._platform_owner_entitled(r.user_id)
  then raise exception 'customer dispatch forbidden for platform owner' using errcode='42501'; end if;
  if r.funding_source_type='owner_budget' and exists (
    select 1 from tongs.platform_owner_budget_scopes where budget_id=r.funding_source_id
  ) then
    perform 1 from tongs.owner_operating_budgets where id=r.funding_source_id for update;
    if not tongs._platform_owner_quote_budget(r.quote_id,r.funding_source_id)
      or not exists(select 1 from tongs._current_paid_execution_control()
        where owner_budget_spending_enabled and provider_execution_enabled)
      or (select status from tongs.owner_operating_budget_revisions where budget_id=r.funding_source_id
        order by revision desc limit 1) is distinct from 'active'
    then raise exception 'owner platform funding unavailable' using errcode='42501'; end if;
  end if;
  return new;
end;
$$;
alter function tongs._guard_platform_owner_dispatch() owner to postgres;
revoke all on function tongs._guard_platform_owner_dispatch() from public,anon,authenticated,service_role;

create trigger guard_platform_owner_cost_dispatch before insert on tongs.owner_cost_attempt_events
  for each row execute function tongs._guard_platform_owner_dispatch();
create trigger guard_platform_owner_funding_dispatch before insert on tongs.funding_reservation_events
  for each row execute function tongs._guard_platform_owner_dispatch();

commit;
