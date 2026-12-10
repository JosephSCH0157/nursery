-- Included Anvil service uses existing approved operating budgets and immutable
-- owner-cost operation evidence. No balances, allowances, prices or activation
-- are created here. Full approved request ceilings remain held for the period,
-- including uncertain submissions; this is deliberately conservative.
begin;

alter table tongs.owner_operating_budget_revisions add column anvil_allowance_terms jsonb
  not null default '{}'::jsonb check(jsonb_typeof(anvil_allowance_terms)='object');
alter table tongs.owner_cost_operations
  add column anvil_account_budget_id uuid references tongs.owner_operating_budgets(id) on delete restrict,
  add column anvil_operating_user_id uuid references auth.users(id) on delete restrict,
  add column anvil_request_ceiling_micros bigint check(anvil_request_ceiling_micros>0);

-- Approval is an owner action recorded in the existing accounting journal.
-- Generic budget revisions omit the included-service terms and fail closed.
create function tongs.revise_anvil_operating_allowance(
  p_budget_id uuid,p_status text,p_maximum_amount_micros bigint,p_terms jsonb,p_reason text
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare b tongs.owner_operating_budgets%rowtype; n integer; e uuid:=gen_random_uuid(); u uuid:=auth.uid();
begin
  if u is null or not tongs.is_platform_operator(u) then raise exception 'platform operator required' using errcode='42501'; end if;
  select * into b from tongs.owner_operating_budgets where id=p_budget_id for update;
  if b.id is null or b.route is distinct from 'anvil.realtime_transcription' or b.provider is distinct from 'openai'
    or b.currency<>'USD' or b.workspace_id is not null or b.owner_testing_user_id is not null
    or b.sku not in ('whisper-1','gpt-4o-transcribe','gpt-4o-mini-transcribe')
    or p_status not in ('draft','active','paused','closed') or length(btrim(p_reason))=0
    or jsonb_typeof(p_terms) is distinct from 'object'
    or coalesce(p_terms->>'financial_environment','') not in ('test','live')
    or coalesce((p_terms->>'maximum_duration_ms')::numeric,0)<=0
    or (p_terms->>'maximum_duration_ms')::numeric='NaN'::numeric
    or coalesce((p_terms->>'maximum_prompt_bytes')::bigint,-1)<0
    or coalesce((p_terms->>'request_ceiling_micros')::bigint,0)<=0
    or (p_status='active' and coalesce(p_maximum_amount_micros,0)<=0)
  then raise exception 'invalid included-service allowance' using errcode='22023'; end if;
  if p_terms->>'beneficiary_user_id' is not null and not exists(select 1 from auth.users where id=(p_terms->>'beneficiary_user_id')::uuid)
  then raise exception 'allowance beneficiary not found' using errcode='23503'; end if;
  select coalesce(max(revision),0)+1 into n from tongs.owner_operating_budget_revisions where budget_id=p_budget_id;
  perform tongs._create_accounting_event(e,'owner-budget:'||p_budget_id||':revision:'||n,
    'owner_operating_budget_revised','owner_internal','owner_operating_budget',p_budget_id::text,
    b.currency,null,null,u,jsonb_build_object('budget_id',p_budget_id,'revision',n,'status',p_status,
      'maximum_amount_micros',p_maximum_amount_micros,'anvil_allowance_terms',p_terms,'reason',p_reason),clock_timestamp());
  insert into tongs.owner_operating_budget_revisions(budget_id,revision,status,maximum_amount_micros,reason,actor_id,journal_event_id,anvil_allowance_terms)
    values(p_budget_id,n,p_status,p_maximum_amount_micros,p_reason,u,e,p_terms);
  return jsonb_build_object('budget_id',p_budget_id,'revision',n);
end $$;

create function tongs.read_anvil_operating_allowance(p_user_id uuid,p_financial_environment text,p_runtime_environment text,p_model text)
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
  if platform_count<>1 or account_count<>1 or p_user_id is null then
    raise exception 'approved platform and account Anvil allowances required' using errcode='42501';
  end if;
  return jsonb_build_object('platform_budget_id',platform_id,'account_budget_id',account_id);
end $$;

create function tongs._assert_anvil_operating_allowance(
  p_platform uuid,p_account uuid,p_user uuid,p_financial text,p_runtime text,p_model text,p_duration numeric,p_prompt_bytes bigint,p_exclude uuid
) returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare b tongs.owner_operating_budgets%rowtype; r tongs.owner_operating_budget_revisions%rowtype;
  ceiling bigint; request_ceiling bigint; held numeric;
begin
  if p_platform is null or p_account is null or p_platform=p_account or p_user is null
    or p_duration is null or p_duration<=0 or p_duration='NaN'::numeric or p_prompt_bytes is null or p_prompt_bytes<0
  then raise exception 'Anvil operating authority required' using errcode='42501'; end if;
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
      or coalesce((r.anvil_allowance_terms->>'maximum_duration_ms')::numeric,0)<p_duration
      or coalesce((r.anvil_allowance_terms->>'maximum_prompt_bytes')::bigint,-1)<p_prompt_bytes
    then raise exception 'Anvil allowance inactive, mismatched or request exceeds approved bounds' using errcode='42501'; end if;
    -- Both approvers must approve the same wholesale ceiling for this model.
    if ceiling is not null and ceiling<>request_ceiling then raise exception 'Anvil request ceilings disagree' using errcode='42501'; end if;
    ceiling:=request_ceiling;
    select coalesce(sum(o.anvil_request_ceiling_micros),0) into held from tongs.owner_cost_operations o
      where (o.owner_operating_budget_id=b.id or o.anvil_account_budget_id=b.id)
        and o.operation_id is distinct from p_exclude;
    held:=held+tongs._owner_operating_budget_effective_consumed(b.id);
    if held+ceiling>r.maximum_amount_micros then raise exception 'Anvil operating allowance exhausted' using errcode='42501'; end if;
  end loop;
  if (select count(*) from tongs.owner_operating_budgets where id in(p_platform,p_account))<>2
    or ceiling is null then raise exception 'Anvil operating budgets missing' using errcode='42501'; end if;
  return ceiling;
end $$;

create function tongs._enforce_anvil_operating_admission() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if new.originating_tool<>'anvil' or new.operation_type<>'openai_asr_chunk' then return new; end if;
  new.anvil_operating_user_id:=(new.creation_evidence->>'operating_user_id')::uuid;
  new.anvil_account_budget_id:=(new.creation_evidence->>'account_operating_budget_id')::uuid;
  if new.workspace_id is null or new.workpiece_id is null or not exists(
    select 1 from tongs.episodes e where e.id=new.workpiece_id and e.workspace_id=new.workspace_id
      and exists(select 1 from tongs.workspace_members m where m.workspace_id=e.workspace_id and m.user_id=new.anvil_operating_user_id)
  ) then raise exception 'authenticated Anvil workspace authority required' using errcode='42501'; end if;
  new.anvil_request_ceiling_micros:=tongs._assert_anvil_operating_allowance(new.owner_operating_budget_id,
    new.anvil_account_budget_id,new.anvil_operating_user_id,new.financial_environment,new.runtime_environment,
    new.creation_evidence->>'model',(new.creation_evidence->>'verified_duration_ms')::numeric,(new.creation_evidence->>'verified_prompt_bytes')::bigint,null);
  return new;
end $$;
create trigger enforce_anvil_operating_admission before insert on tongs.owner_cost_operations
  for each row execute function tongs._enforce_anvil_operating_admission();

create function tongs._enforce_anvil_operating_dispatch() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare o tongs.owner_cost_operations%rowtype; a tongs.owner_cost_provider_attempts%rowtype; ceiling bigint;
begin
  select * into a from tongs.owner_cost_provider_attempts where attempt_id=new.attempt_id;
  select * into o from tongs.owner_cost_operations where operation_id=a.operation_id;
  if o.originating_tool<>'anvil' or o.operation_type<>'openai_asr_chunk' or new.lifecycle_state<>'submitted' then return new; end if;
  if a.attempt_number<>1 or a.provider<>'openai' or a.service<>'audio_transcriptions'
    or a.model is distinct from o.creation_evidence->>'model'
    or not exists(select 1 from tongs.workspace_members where workspace_id=o.workspace_id and user_id=o.anvil_operating_user_id)
  then raise exception 'Anvil submission authority invalid' using errcode='42501'; end if;
  ceiling:=tongs._assert_anvil_operating_allowance(o.owner_operating_budget_id,o.anvil_account_budget_id,
    o.anvil_operating_user_id,o.financial_environment,o.runtime_environment,a.model,
    (o.creation_evidence->>'verified_duration_ms')::numeric,(o.creation_evidence->>'verified_prompt_bytes')::bigint,o.operation_id);
  if ceiling<>o.anvil_request_ceiling_micros then raise exception 'Anvil allowance changed; new admission required' using errcode='42501'; end if;
  return new;
end $$;
create trigger enforce_anvil_operating_dispatch before insert on tongs.owner_cost_attempt_events
  for each row execute function tongs._enforce_anvil_operating_dispatch();

-- Dedicated included-service budgets cannot also fund ordinary reservations.
create function tongs._protect_anvil_budget_scope() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if new.funding_source_type='owner_budget' and exists(select 1 from tongs.owner_operating_budgets
    where id=new.funding_source_id and route='anvil.realtime_transcription')
  then raise exception 'Anvil included-service admission required' using errcode='42501'; end if;
  return new;
end $$;
create trigger protect_anvil_budget_scope before insert on tongs.funding_reservations
  for each row execute function tongs._protect_anvil_budget_scope();

-- A checkout reversal can arrive after reservation and before dispatch. Recheck
-- the same canonical deposit under its refund lock at the attempt boundary.
create function tongs._enforce_reversed_deposit_dispatch() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare r tongs.funding_reservations%rowtype; units bigint;
begin
  if new.event_type<>'provider_attempt_shadowed' then return new; end if;
  select * into r from tongs.funding_reservations where id=new.reservation_id;
  if r.funding_source_type<>'customer_deposit' then return new; end if;
  perform 1 from tongs.customer_deposits where id=r.funding_source_id for update;
  if not found then raise exception 'canonical deposit required' using errcode='42501'; end if;
  select credit_units into units from tongs._active_funding_hold('customer_deposit',r.funding_source_id);
  if tongs._unconsumed_deposit_credit_units(r.funding_source_id)<greatest(coalesce(units,0),r.reserved_credit_units)
  then raise exception 'reversed credits cannot authorize provider execution' using errcode='42501'; end if;
  return new;
end $$;
create trigger enforce_reversed_deposit_dispatch before insert on tongs.funding_reservation_events
  for each row execute function tongs._enforce_reversed_deposit_dispatch();

-- Historical projections remain for evidence, never for new spending. Canonical
-- deposit refund/dispute records already remove reversed units from availability.
create or replace function tongs.get_my_ai_credit_account()
returns table(settled_balance bigint,reserved_balance bigint,available_balance bigint,billing_mode text)
language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=auth.uid();
begin
  if u is null then raise exception 'authentication required' using errcode='42501'; end if;
  return query select coalesce(c.token_balance,0),tongs._ai_credit_active_holds(u),0::bigint,coalesce(c.billing_mode,'forge')
    from (values(1)) seed(n) left join tongs.ai_credits c on c.user_id=u;
end $$;
create or replace function tongs.reserve_ai_credits(p_user_id uuid,p_operation_id text,p_tool text,p_purpose text,p_media_class text,
  p_amount bigint,p_request_fingerprint text,p_authorization_json jsonb,p_reservation_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin raise exception 'canonical_funding_required: legacy credits are not spendable' using errcode='42501'; end $$;
create or replace function tongs.apply_ai_token_delta(p_user_id uuid,p_delta integer,p_reason text,p_request_id uuid,p_provider_request_id text default null)
returns table(token_balance bigint,billing_mode text) language plpgsql security definer set search_path=pg_catalog as $$
begin raise exception 'canonical_funding_required: legacy credits are not spendable' using errcode='42501'; end $$;

alter function tongs.revise_anvil_operating_allowance(uuid,text,bigint,jsonb,text) owner to postgres;
alter function tongs.read_anvil_operating_allowance(uuid,text,text,text) owner to postgres;
alter function tongs._assert_anvil_operating_allowance(uuid,uuid,uuid,text,text,text,numeric,bigint,uuid) owner to postgres;
alter function tongs._enforce_anvil_operating_admission() owner to postgres;
alter function tongs._enforce_anvil_operating_dispatch() owner to postgres;
alter function tongs._protect_anvil_budget_scope() owner to postgres;
alter function tongs._enforce_reversed_deposit_dispatch() owner to postgres;
alter function tongs.reserve_ai_credits(uuid,text,text,text,text,bigint,text,jsonb,uuid) owner to postgres;
alter function tongs.apply_ai_token_delta(uuid,integer,text,uuid,text) owner to postgres;
alter function tongs.get_my_ai_credit_account() owner to postgres;
revoke all on function tongs.get_my_ai_credit_account() from public,anon;
grant execute on function tongs.get_my_ai_credit_account() to authenticated,service_role;
revoke all on function tongs.reserve_ai_credits(uuid,text,text,text,text,bigint,text,jsonb,uuid),
  tongs.apply_ai_token_delta(uuid,integer,text,uuid,text) from public,anon,authenticated;
grant execute on function tongs.reserve_ai_credits(uuid,text,text,text,text,bigint,text,jsonb,uuid),
  tongs.apply_ai_token_delta(uuid,integer,text,uuid,text) to service_role;
revoke all on function tongs.revise_anvil_operating_allowance(uuid,text,bigint,jsonb,text) from public,anon,service_role;
grant execute on function tongs.revise_anvil_operating_allowance(uuid,text,bigint,jsonb,text) to authenticated;
revoke all on function tongs.read_anvil_operating_allowance(uuid,text,text,text) from public,anon,authenticated;
grant execute on function tongs.read_anvil_operating_allowance(uuid,text,text,text) to service_role;
revoke all on function tongs._assert_anvil_operating_allowance(uuid,uuid,uuid,text,text,text,numeric,bigint,uuid),
  tongs._enforce_anvil_operating_admission(),tongs._enforce_anvil_operating_dispatch(),tongs._protect_anvil_budget_scope(),tongs._enforce_reversed_deposit_dispatch()
  from public,anon,authenticated,service_role;
commit;
