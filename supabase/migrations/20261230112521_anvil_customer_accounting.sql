begin;
-- Keep the v4 customer projection and internal eligibility predicates.
create or replace function tongs.read_my_customer_funding()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_user uuid := auth.uid();
  v_environment text;
  v_environments jsonb;
  v_active jsonb;
  v_reservations jsonb;
  v_legacy jsonb;
  v_deposits jsonb;
begin
  if v_user is null then raise exception 'authentication required' using errcode = '42501'; end if;
  v_environment := tongs._current_financial_environment();
  with environment_names as (
    select unnest(array['test'::text,'live'::text]) environment
  ), deposit_balances as (
    select deposit.*,
      exists(select 1 from tongs.customer_deposit_processor_fees fee where fee.deposit_id=deposit.id) fee_verified,
      coalesce(used.used_charge,0)::bigint used_charge,
      coalesce(refunded.refunded_charge,0)::bigint refunded_charge,
      coalesce(held.customer_charge_micros,0)::bigint held_charge,
      tongs._effective_deposit_credit_units(deposit.id) effective_units,
      tongs._available_deposit_credit_units(deposit.id) available_units
    from tongs.customer_deposits deposit
    left join lateral (
      select coalesce(sum(c.recognized_revenue_micros),0) used_charge
      from tongs.customer_deposit_consumptions c where c.deposit_id=deposit.id
    ) used on true
    left join lateral (
      select coalesce(sum(r.liability_release_micros),0) refunded_charge
      from tongs.customer_deposit_refunds r where r.deposit_id=deposit.id
    ) refunded on true
    left join lateral tongs._active_funding_hold('customer_deposit',deposit.id) held on true
    where deposit.user_id=v_user
  ), allowance_balances as (
    select allowance.*,
      coalesce(used.used_revenue,0)::bigint used_revenue,
      coalesce(used.used_units,0)::bigint used_units,
      coalesce(used.used_wholesale,0)::bigint used_wholesale,
      coalesce(held.customer_charge_micros,0)::bigint held_charge,
      coalesce(held.credit_units,0)::bigint held_units,
      coalesce(held.wholesale_spend_micros,0)::bigint held_wholesale
    from tongs.paid_allowance_grants allowance
    left join lateral (
      select coalesce(sum(c.recognized_revenue_micros),0) used_revenue,
        coalesce(sum(c.entitlement_units_consumed),0) used_units,
        coalesce(sum(c.wholesale_spend_micros),0) used_wholesale
      from tongs.paid_allowance_consumptions c where c.allowance_grant_id=allowance.id
    ) used on true
    left join lateral tongs._active_funding_hold('paid_allowance',allowance.id) held on true
    where allowance.user_id=v_user and now()>=allowance.period_start and now()<allowance.period_end
      and not exists(select 1 from tongs.subscription_cycle_adjustments a where a.receipt_id=allowance.receipt_id)
  ), beta_balances as (
    select beta.*,
      coalesce(used.used_value,0)::bigint used_value,
      coalesce(used.used_units,0)::bigint used_units,
      coalesce(used.used_wholesale,0)::bigint used_wholesale,
      coalesce(held.customer_charge_micros,0)::bigint held_value,
      coalesce(held.credit_units,0)::bigint held_units,
      coalesce(held.wholesale_spend_micros,0)::bigint held_wholesale
    from tongs.beta_credit_grants beta
    left join lateral (
      select coalesce(sum(c.customer_value_micros),0) used_value,
        coalesce(sum(c.credit_units_consumed),0) used_units,
        coalesce(sum(c.wholesale_spend_micros),0) used_wholesale
      from tongs.beta_credit_consumptions c where c.grant_id=beta.id
    ) used on true
    left join lateral tongs._active_funding_hold('beta_grant',beta.id) held on true
    where beta.user_id=v_user
  ), summaries as (
    select environment_names.environment, jsonb_build_object(
      'purchased', jsonb_build_object(
        'currency','USD',
        'available_micros',coalesce(sum(tongs._available_deposit_value_micros(d.id)) filter(where d.fee_verified),0),
        'available_credit_units',coalesce(sum(d.available_units) filter(where d.fee_verified),0),
        'pending_fee_deposit_count',count(d.id) filter(where not d.fee_verified),
        'pending_fee_micros',coalesce(sum(d.gross_amount_micros) filter(where not d.fee_verified),0),
        'provider_execution_eligible',coalesce(sum(d.available_units) filter(where d.fee_verified),0)>0
      ),
      'allowances', jsonb_build_object(
        'currency','USD',
        'available_revenue_micros',coalesce((select sum(greatest(a.allocated_revenue_micros-a.used_revenue-a.held_charge,0)) from allowance_balances a where a.financial_environment=environment_names.environment),0),
        'available_entitlement_units',coalesce((select sum(greatest(a.entitlement_units-a.used_units-a.held_units,0)) from allowance_balances a where a.financial_environment=environment_names.environment),0),
        'provider_execution_eligible',coalesce((select bool_or(a.entitlement_units-a.used_units-a.held_units>0 and a.maximum_wholesale_spend_micros-a.used_wholesale-a.held_wholesale>0) from allowance_balances a where a.financial_environment=environment_names.environment),false)
      ),
      'beta_grants', jsonb_build_object(
        'currency','USD',
        'available_customer_value_micros',coalesce((select sum(greatest(b.customer_value_micros-b.used_value-b.held_value,0)) from beta_balances b where b.financial_environment=environment_names.environment),0),
        'available_credit_units',coalesce((select sum(greatest(b.credit_units-b.used_units-b.held_units,0)) from beta_balances b where b.financial_environment=environment_names.environment),0),
        'provider_execution_eligible',coalesce((select bool_or(b.credit_units-b.used_units-b.held_units>0 and b.maximum_wholesale_capacity_micros-b.used_wholesale-b.held_wholesale>0) from beta_balances b where b.financial_environment=environment_names.environment),false)
      )
    ) summary
    from environment_names
    left join deposit_balances d on d.stripe_mode=environment_names.environment
    group by environment_names.environment
  ) select jsonb_object_agg(environment,summary) into v_environments from summaries;
  v_active := coalesce(v_environments->v_environment,'{}'::jsonb);
  select jsonb_build_object(
    'reservation_count',count(*),
    'reserved_customer_charge_micros',coalesce(sum(reserved_customer_charge_micros),0),
    'reserved_credit_units',coalesce(sum(reserved_credit_units),0)
  ) into v_reservations
  from tongs.funding_reservations reservation
  where reservation.user_id=v_user and reservation.funding_environment=v_environment
    and tongs._funding_reservation_state(reservation.id)
      in('reserved','attempt_started','provider_attempt_shadowed','submission_unknown');
  select jsonb_build_object(
    'credit_units',coalesce(sum(opening.credit_units),0),
    'provider_execution_eligible',false,'reason','legacy_unverified'
  ) into v_legacy from tongs.legacy_credit_opening_balances opening where opening.user_id=v_user;
  select coalesce(jsonb_agg(jsonb_build_object(
    'deposit_id',deposit.id,'financial_environment',deposit.stripe_mode,
    'pack_id',deposit.pack_id,'currency',deposit.currency,
    'gross_amount_micros',deposit.gross_amount_micros,
    'source_credit_units',deposit.credit_units,
    'credit_units',tongs._effective_deposit_credit_units(deposit.id),
    'available_credit_units',tongs._available_deposit_credit_units(deposit.id),
    'conversion_value_remainder_micros',coalesce(conversion.value_remainder_micros,0),
    'received_at',deposit.received_at
  ) order by deposit.received_at desc),'[]'::jsonb) into v_deposits
  from tongs.customer_deposits deposit
  left join tongs.legacy_deposit_credit_conversions conversion on conversion.deposit_id=deposit.id
  where deposit.user_id=v_user;
  return jsonb_build_object(
    'contract_version','forge.customer-funding.v4',
    'credit_contract','forge.credit-economy.v1',
    'active_environment',v_environment,
    'environments',coalesce(v_environments,'{}'::jsonb),
    'active_spendable',coalesce(v_active,'{}'::jsonb),
    'active_reservations',coalesce(v_reservations,'{}'::jsonb),
    'legacy_unverified',coalesce(v_legacy,'{}'::jsonb),
    'deposits',coalesce(v_deposits,'[]'::jsonb)
  );
end $$;

revoke all on function tongs.read_my_customer_funding() from public, anon;
grant execute on function tongs.read_my_customer_funding() to authenticated, service_role;
alter function tongs.read_my_customer_funding() owner to postgres;
revoke select on tongs.hammer_transcription_operations from public,anon,authenticated;
revoke select(complete_wholesale_ceiling_micros) on tongs.hammer_transcription_operations from public,anon,authenticated;
grant select(id,user_id,workspace_id,operation_id,state,financial_environment,accepted_customer_charge_micros,maximum_provider_attempts,execution_authorized,canonical_transcript_id,settled_at) on tongs.hammer_transcription_operations to authenticated;

create or replace function tongs.read_my_hammer_transcription_evidence(p_operation_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = pg_catalog as $$
declare operation record;
begin
  select id,operation_id,state,financial_environment,accepted_customer_charge_micros,maximum_provider_attempts,execution_authorized,canonical_transcript_id,settled_at into operation from tongs.hammer_transcription_operations where id=p_operation_id;
  if operation.id is null then return null; end if;
  return jsonb_build_object(
    'operation',jsonb_build_object(
      'id',operation.id,'operation_id',operation.operation_id,'state',operation.state,
      'financial_environment',operation.financial_environment,
      'accepted_customer_charge_micros',operation.accepted_customer_charge_micros,
      'maximum_provider_attempts',operation.maximum_provider_attempts,
      'provider_execution_authorized',operation.execution_authorized,
      'canonical_transcript_id',operation.canonical_transcript_id,'settled_at',operation.settled_at
    ),
    'attempts',coalesce((select jsonb_agg(jsonb_build_object(
      'attempt_number',attempt.attempt_number,'state',attempt.state,
      'provider_request_id',attempt.provider_request_id,'submitted_at',attempt.submitted_at,
      'completed_at',attempt.completed_at
    ) order by attempt.attempt_number) from tongs.hammer_transcription_provider_attempts attempt
      where attempt.operation_id=operation.id),'[]'::jsonb),
    'stages',coalesce((select jsonb_agg(receipt.stage order by receipt.recorded_at)
      from tongs.hammer_transcription_stage_receipts receipt
      where receipt.operation_id=operation.id),'[]'::jsonb),
    'canonical_transcript',coalesce((select jsonb_build_object(
      'id',transcript.id,'provider',transcript.provider,'model',transcript.model,
      'provider_request_id',transcript.provider_request_id,
      'source_sha256',transcript.source_sha256,'transcript_sha256',transcript.transcript_sha256,
      'artifact_path',transcript.artifact_path,'persisted_at',transcript.persisted_at
    ) from tongs.hammer_canonical_transcripts_v2 transcript
      where transcript.operation_id=operation.id),'null'::jsonb)
  );
end $$;

revoke all on function tongs.read_my_hammer_transcription_evidence(uuid) from public,anon;
grant execute on function tongs.read_my_hammer_transcription_evidence(uuid) to authenticated,service_role;
alter function tongs.read_my_hammer_transcription_evidence(uuid) owner to postgres;

-- Terms are immutable and deliberately empty. An activation must identify the
-- funded platform budget as well as the subscription-level supplier ceiling.
create table tongs.anvil_terms (
  id uuid primary key default gen_random_uuid(),
  mode text not null check(mode in ('test','live')),
  plan text not null check(plan in ('creator','pro','studio')),
  cadence text not null check(cadence in ('monthly','quarterly')),
  effective_at timestamptz not null, granted_ms bigint not null check(granted_ms>0),
  budget uuid not null references tongs.owner_operating_budgets(id),
  ceiling_micros bigint not null check(ceiling_micros>0),
  unique(mode,plan,cadence,effective_at)
);
create trigger immutable_anvil_terms before update or delete on tongs.anvil_terms
 for each row execute function tongs._reject_accounting_mutation();

create table tongs.anvil_sponsors (
  workspace uuid references tongs.workspaces(id), mode text check(mode in ('test','live')),
  subscription text not null, primary key(workspace,mode)
);
create table tongs.anvil_periods (
  id uuid primary key default gen_random_uuid(), mode text not null, subscription text not null,
  payer uuid not null references auth.users(id), starts timestamptz not null, ends timestamptz not null,
  terms uuid not null references tongs.anvil_terms(id), invoice text not null,
  granted bigint not null, held bigint not null default 0, used bigint not null default 0,
  ceiling bigint not null check(ceiling>0),
  unique(mode,subscription,ends), check(ends>starts),
  check(held>=0 and used>=0 and used+held<=granted and granted>0)
);
-- Units are 1/48 ms, exact for the worker's 48 kHz PCM and 16 kHz PCM.
create table tongs.anvil_holds (
  operation uuid primary key references tongs.owner_cost_operations(operation_id) deferrable initially deferred,
  pool uuid not null references tongs.anvil_periods(id), actor uuid not null,
  workspace uuid not null, project uuid not null, revision text not null,
  units bigint not null check(units>0), created timestamptz not null default clock_timestamp(),
  state text not null default 'held' check(state in ('held','submitted','used','released')),
  unique(actor,workspace,project,revision)
);
create index anvil_pool_operations on tongs.anvil_holds(pool,state);
create table tongs.anvil_notices (
  pool uuid references tongs.anvil_periods(id), recipient uuid, threshold int check(threshold in(75,90,100)),
  channel text check(channel in ('app','email')), created timestamptz not null default clock_timestamp(),
  delivered timestamptz, primary key(pool,recipient,threshold,channel)
);

-- Recompute deltas in effective-time order even when paid invoices arrive
-- out of order. A downgrade or replay never applies a negative delta.
create function tongs._anvil_provision(m text, sub text, finish timestamptz) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare r record; first_at timestamptz; prior bigint:=0; cost bigint:=0; total numeric:=0;
 dollars numeric:=0; fraction numeric; chosen uuid; customer uuid; inv text;
begin
 perform pg_advisory_xact_lock(hashtextextended(m||':'||sub,0));
 for r in
  select s.*,t.id tid,t.granted_ms,t.ceiling_micros from tongs.subscription_service_periods s
  join tongs.subscription_refresh_commits c on c.token=s.source_refresh_token
    and c.subscription_id=s.subscription_id and c.stripe_mode=s.stripe_mode
    and c.service_period=s.evidence and c.snapshot->>'user_id'=s.user_id::text
    and c.snapshot->>'item_id'=s.item_id and c.snapshot->>'status'='active'
  join lateral (select * from tongs.anvil_terms
    where mode=s.stripe_mode and plan=s.item_id and cadence=c.snapshot->>'interval'
      and effective_at<=s.period_start order by effective_at desc limit 1) t on true
  where s.stripe_mode=m and s.subscription_id=sub and s.period_end=finish
    and s.purchase_type='subscription' and s.evidence->>'status'='paid'
    and (s.evidence->>'amount_paid')::bigint>0
  order by s.period_start,(s.evidence->>'billing_reason'='subscription_update'),s.invoice_id
 loop
  if r.period_start>clock_timestamp() and r.evidence->>'billing_reason'='subscription_update' then continue; end if;
  if first_at is null then
   if r.evidence->>'billing_reason'='subscription_update' then continue; end if;
   first_at:=r.period_start; customer:=r.user_id;
  end if;
  if customer<>r.user_id then raise exception 'Anvil payer conflict'; end if;
  if r.granted_ms<=prior then continue; end if;
  fraction:=extract(epoch from finish-r.period_start)/extract(epoch from finish-first_at);
  total:=total+(r.granted_ms-prior)*fraction;
  dollars:=dollars+(r.ceiling_micros-cost)*fraction;
  prior:=r.granted_ms; cost:=r.ceiling_micros; chosen:=r.tid; inv:=r.invoice_id;
 end loop;
 if chosen is null then return; end if;
 insert into tongs.anvil_periods(mode,subscription,payer,starts,ends,terms,invoice,granted,ceiling)
 values(m,sub,customer,first_at,finish,chosen,inv,floor(total)*48,floor(dollars))
 on conflict(mode,subscription,ends) do update set
  terms=excluded.terms,invoice=excluded.invoice,granted=excluded.granted,ceiling=excluded.ceiling
 where anvil_periods.payer=excluded.payer and anvil_periods.starts=excluded.starts
 and excluded.granted>=anvil_periods.granted;
 if not found then raise exception 'Conflicting Anvil service period evidence'; end if;
end $$;
create function tongs._anvil_paid() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.purchase_type='subscription' then
  perform tongs._anvil_provision(new.stripe_mode,new.subscription_id,new.period_end);
 end if;
 return new;
end $$;
create trigger anvil_paid after insert on tongs.subscription_service_periods for each row execute function tongs._anvil_paid();

create function tongs._anvil_access(u uuid,w uuid,e uuid,m text) returns uuid
language plpgsql security definer set search_path=pg_catalog as $$
declare ids uuid[]; stale uuid; due record;
begin
 if m is distinct from tongs._current_financial_environment() or u is null or
    not exists(select 1 from tongs.account_admissions where user_id=u and effective_state='admitted' for share)
    or not exists(select 1 from tongs.workspace_members where workspace_id=w and user_id=u
      and role in ('owner','admin','editor') for share)
    or (e is not null and not exists(select 1 from tongs.episodes where id=e and workspace_id=w for share))
 then raise exception 'Anvil workspace authority required' using errcode='42501'; end if;
 if tongs._platform_owner_entitled(u) then return null; end if;
 perform 1 from tongs.anvil_sponsors where workspace=w and mode=m for share;
 -- A future-dated paid upgrade may mature without a second webhook.
 for due in select distinct p.subscription,p.ends from tongs.anvil_periods p
  join tongs.workspaces ws on ws.created_by=p.payer and ws.id=w
  join tongs.subscription_service_periods s on s.stripe_mode=p.mode and s.subscription_id=p.subscription
   and s.period_end=p.ends and s.period_start<=clock_timestamp()
  join tongs.subscription_refresh_commits rc on rc.token=s.source_refresh_token
  join tongs.anvil_terms t on t.id=p.terms
  where p.mode=m and p.ends>clock_timestamp() and s.evidence->>'billing_reason'='subscription_update'
   and (s.item_id<>t.plan or rc.snapshot->>'interval'<>t.cadence)
   and s.period_start>=(select period_start from tongs.subscription_service_periods
    where stripe_mode=m and invoice_id=p.invoice)
  order by p.subscription,p.ends loop
  perform tongs._anvil_provision(m,due.subscription,due.ends);
 end loop;
 select array_agg(p.id) into ids from tongs.anvil_periods p join tongs.anvil_terms t on t.id=p.terms
 join tongs.workspaces ws on ws.id=w and ws.created_by=p.payer
 left join tongs.anvil_sponsors s on s.workspace=w and s.mode=m
 where p.mode=m and p.starts<=clock_timestamp() and p.ends>clock_timestamp()
 and ((s.subscription=p.subscription and t.plan='studio')
    or (s.subscription is null and t.plan<>'studio' and p.payer=u))
 and exists(select 1 from tongs.account_admissions where user_id=p.payer and effective_state='admitted' for share)
 and not exists(select 1 from tongs.subscription_cycle_receipts r
    join tongs.subscription_cycle_adjustments a on a.receipt_id=r.id
    where r.stripe_mode=m and r.stripe_subscription_id=p.subscription
      and r.period_start<p.ends and r.period_end>p.starts);
 if cardinality(ids) is distinct from 1 then raise exception 'Anvil paid allowance unavailable' using errcode='42501'; end if;
 -- Reclaim customer time even when a previous browser disappeared. The
 -- independent supplier journal retains every ambiguous submission.
 for stale in select operation from tongs.anvil_holds where pool=ids[1]
   and state in ('held','submitted') and created<clock_timestamp()-interval '15 minutes' order by operation limit 100 loop
   perform tongs._anvil_finish(stale,false);
 end loop;
 return ids[1];
end $$;

create or replace function tongs.read_anvil_operating_allowance(p_user_id uuid,p_financial_environment text,p_runtime_environment text,p_model text,p_workspace uuid,p_project uuid)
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
  if p_project is null then raise exception 'Anvil workspace authority required'; end if;
  perform tongs._anvil_access(p_user_id,p_workspace,p_project,p_financial_environment);
  if platform_count=1 and tongs._platform_owner_entitled(p_user_id) then
    return jsonb_build_object('reservation_contract','anvil-single-block-v1',
      'funding_basis','platform_owner','platform_budget_id',platform_id,'account_budget_id',null);
  end if;
  if platform_count<>1 or p_project is null or not exists(
   select 1 from tongs.anvil_periods p join tongs.anvil_terms t on t.id=p.terms
    where p.id=tongs._anvil_access(p_user_id,p_workspace,p_project,p_financial_environment)
      and t.budget=platform_id and p.used+p.held<p.granted)
  then raise exception 'approved Anvil allowance unavailable' using errcode='42501'; end if;
  return jsonb_build_object('reservation_contract','anvil-single-block-v1',
    'funding_basis','subscription','platform_budget_id',platform_id,'account_budget_id',null,
    'period_id',tongs._anvil_access(p_user_id,p_workspace,p_project,p_financial_environment));
end $$;

-- Same platform lock, conservative supplier valuation and request checks as
-- migration 471. Subscription authority is additionally locked and capped.

create or replace function tongs._assert_anvil_funded_request(p_pool uuid,
  p_platform uuid,p_account uuid,p_user uuid,p_financial text,p_runtime text,p_model text,p_duration numeric,p_prompt_bytes bigint,p_exclude uuid
) returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare b tongs.owner_operating_budgets%rowtype; r tongs.owner_operating_budget_revisions%rowtype;
  ceiling bigint; request_ceiling bigint; held numeric;
begin
  if p_platform is null or (p_account is null and p_pool is null and not tongs._platform_owner_entitled(p_user)) or (p_account is not null and p_platform=p_account) or p_user is null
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
      when exists(select from tongs.anvil_holds x where x.operation=o.operation_id and x.state='released')
       and not exists(select from tongs.owner_cost_attempt_events y where y.attempt_id=a.attempt_id and y.lifecycle_state='submitted')
       then 0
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
create function tongs._anvil_check(o tongs.owner_cost_operations, dispatch boolean)
returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare pool_id uuid; p tongs.anvil_periods; ceiling bigint; held numeric; units bigint;
begin
 if o.workpiece_id is null then raise exception 'Anvil workspace authority required'; end if;
 pool_id:=tongs._anvil_access(o.anvil_operating_user_id,o.workspace_id,o.workpiece_id,o.financial_environment);
 if pool_id is distinct from (o.creation_evidence->>'period_id')::uuid or o.anvil_account_budget_id is not null
 then raise exception 'Anvil allowance changed'; end if;
 ceiling:=tongs._assert_anvil_funded_request(pool_id,o.owner_operating_budget_id,null,
  o.anvil_operating_user_id,o.financial_environment,o.runtime_environment,o.creation_evidence->>'model',
  (o.creation_evidence->>'verified_duration_ms')::numeric,(o.creation_evidence->>'verified_prompt_bytes')::bigint,
  case when dispatch then o.operation_id end);
 if pool_id is null then return ceiling; end if;
 select * into strict p from tongs.anvil_periods where id=pool_id for update;
 if p.ends<=clock_timestamp() or not exists(select 1 from tongs.anvil_terms where id=p.terms and budget=o.owner_operating_budget_id)
 then raise exception 'Anvil allowance changed'; end if;
 if not exists(select 1 from tongs.anvil_sessions s where s.mode=p.mode
  and s.workspace=o.workspace_id and s.actor=o.anvil_operating_user_id and s.state='active'
  and s.ticket=(o.creation_evidence->>'session_ticket')::uuid and s.expires>clock_timestamp() for share)
 then raise exception 'Anvil allowance requires active session'; end if;

    select coalesce(sum(case
      when h.state='released' and not exists(select from tongs.owner_cost_attempt_events y
        where y.attempt_id=a.attempt_id and y.lifecycle_state='submitted') then 0
      when op.creation_evidence->>'reservation_contract' is distinct from 'anvil-single-block-v1'
        or a.model is distinct from 'gpt-4o-mini-transcribe' then op.anvil_request_ceiling_micros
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
      else greatest(op.anvil_request_ceiling_micros,v.amount_micros)
      end),0) into held
    from tongs.owner_cost_operations op
    left join tongs.owner_cost_provider_attempts a on a.operation_id=op.operation_id and a.attempt_number=1
    left join tongs.owner_cost_attempt_events e on e.attempt_id=a.attempt_id and e.event_sequence=3
    left join lateral (
      select x.* from tongs.owner_cost_valuations x
      where x.attempt_id=a.attempt_id and x.cost_component='openai_asr'
      order by x.revision desc limit 1
    ) v on true
      join tongs.anvil_holds h on h.operation=op.operation_id where h.pool=pool_id
        and op.operation_id is distinct from ($1).operation_id;
 if held+ceiling>p.ceiling then raise exception 'Anvil operating allowance exhausted'; end if;
 if dispatch then
  update tongs.anvil_holds set state='submitted' where operation=o.operation_id and pool=pool_id and state='held';
  if not found then raise exception 'Anvil allowance hold missing'; end if;
 else
  units:=(o.creation_evidence->>'duration_units')::bigint;
  if units is null or units<=0 or ceil(units/48.0) is distinct from (o.creation_evidence->>'verified_duration_ms')::numeric
   or units>p.granted-p.used-p.held then raise exception 'Anvil allowance exhausted'; end if;
  update tongs.anvil_periods set held=anvil_periods.held+units where id=pool_id;
  insert into tongs.anvil_holds(operation,pool,actor,workspace,project,revision,units)
    values(o.operation_id,pool_id,o.anvil_operating_user_id,o.workspace_id,o.workpiece_id,
       nullif(o.creation_evidence->>'source_asset_revision',''),units);
 end if;
 return ceiling;
end $$;
create or replace function tongs._enforce_anvil_operating_admission() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if new.originating_tool<>'anvil' or new.operation_type<>'openai_asr_chunk' then return new; end if;
  new.anvil_operating_user_id:=(new.creation_evidence->>'operating_user_id')::uuid;
  new.anvil_account_budget_id:=(new.creation_evidence->>'account_operating_budget_id')::uuid;
  if new.workspace_id is null or new.workpiece_id is null or not exists(
    select 1 from tongs.episodes e where e.id=new.workpiece_id and e.workspace_id=new.workspace_id
      and exists(select 1 from tongs.workspace_members m where m.workspace_id=e.workspace_id and m.user_id=new.anvil_operating_user_id)
  ) then raise exception 'authenticated Anvil workspace authority required' using errcode='42501'; end if;
  new.anvil_request_ceiling_micros:=tongs._anvil_check(new,false);
  return new;
end $$;
create or replace function tongs._enforce_anvil_operating_dispatch() returns trigger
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
  ceiling:=tongs._anvil_check(o,true);
  if ceiling<>o.anvil_request_ceiling_micros then raise exception 'Anvil allowance changed; new admission required' using errcode='42501'; end if;
  return new;
end $$;

create function tongs._anvil_finish(op uuid, success boolean) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare h tongs.anvil_holds; p tongs.anvil_periods;
begin
 select * into p from tongs.anvil_periods where id=(select pool from tongs.anvil_holds where operation=op) for update;
 if not found then return; end if;
 update tongs.anvil_holds set state=case when success then 'used' else 'released' end
 where operation=op and (state='submitted' or (state='held' and not success)) returning * into h;
 if not found then return; end if;
 update tongs.anvil_periods set held=held-h.units,used=used+case when success then h.units else 0 end
 where id=p.id returning * into p;
 if success then
  insert into tongs.anvil_notices(pool,recipient,threshold,channel)
   select distinct p.id,m.user_id,n,c from tongs.anvil_sponsors s
   join tongs.workspace_members m on m.workspace_id=s.workspace
   cross join unnest(array[75,90,100]) n cross join unnest(array['app','email']) c
   where s.mode=p.mode and s.subscription=p.subscription and m.role in ('owner','admin')
   and (c='app' or n>=90) and p.used::numeric*100>=p.granted::numeric*n
   and (p.used-h.units)::numeric*100<p.granted::numeric*n on conflict do nothing;
 end if;
end $$;
create function tongs.release_unsent_anvil(p_operation uuid,p_actor uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform tongs._require_accounting_service_role();
 perform 1 from tongs.anvil_periods where id=(select pool from tongs.anvil_holds where operation=p_operation) for update;
 if exists(select 1 from tongs.anvil_holds where operation=p_operation and actor=p_actor and state='held') then
  perform tongs._anvil_finish(p_operation,false);
 end if;
end $$;
alter function tongs.release_unsent_anvil(uuid,uuid) owner to postgres;
revoke all on function tongs.release_unsent_anvil(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.release_unsent_anvil(uuid,uuid) to service_role;

create function tongs._anvil_terminal() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.lifecycle_state in ('failed','definitively_rejected','submission_unknown') then
  perform tongs._anvil_finish((select operation_id from tongs.owner_cost_provider_attempts where attempt_id=new.attempt_id),
    false);
 end if;
 return new;
end $$;
create trigger anvil_terminal after insert on tongs.owner_cost_attempt_events for each row execute function tongs._anvil_terminal();

-- Provider success alone does not prove delivery to the active Anvil run.
-- A receipt can only settle its original hold and cannot grant new access.
create function tongs.ack_anvil_result(p_operation uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if exists(select 1 from tongs.anvil_holds h join tongs.owner_cost_provider_attempts a on a.operation_id=h.operation
   join tongs.owner_cost_attempt_events e on e.attempt_id=a.attempt_id
   where h.operation=p_operation and h.actor=auth.uid() and h.state='submitted'
   and h.created>clock_timestamp()-interval '15 minutes' and e.lifecycle_state='succeeded') then
  perform tongs._anvil_finish(p_operation,true);
 end if;
 return exists(select 1 from tongs.anvil_holds where operation=p_operation and actor=auth.uid() and state='used');
end $$;
alter function tongs.ack_anvil_result(uuid) owner to postgres;
revoke all on function tongs.ack_anvil_result(uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.ack_anvil_result(uuid) to authenticated;

create function tongs.recover_anvil_holds() returns void language plpgsql security definer set search_path=pg_catalog as $$
declare r record;
begin
 perform tongs._require_accounting_service_role();
 for r in select operation from tongs.anvil_holds where state in ('held','submitted')
   and created<clock_timestamp()-interval '15 minutes' order by pool,operation limit 100 loop
   perform tongs._anvil_finish(r.operation,false);
 end loop;
end $$;

create function tongs.read_my_anvil_usage(p_workspace uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=auth.uid(); pid uuid; management boolean; p tongs.anvil_periods;
begin
 pid:=tongs._anvil_access(u,p_workspace,null,tongs._current_financial_environment());
 if pid is null then return jsonb_build_object('owner',true); end if;
 select * into strict p from tongs.anvil_periods where id=pid;
 management:=exists(select 1 from tongs.workspace_members where workspace_id=p_workspace and user_id=u and role in ('admin','owner'));
 return jsonb_build_object('included_ms',p.granted/48,'used_ms',p.used/48,
  'remaining_ms',(p.granted-p.held-p.used)/48,'reset_at',p.ends,
  'notice',case when management then (select max(threshold) from tongs.anvil_notices
   where pool=pid and recipient=u and channel='app') end,
  'usage',coalesce((select jsonb_agg(row_to_json(x)) from
   (select actor,project,sum(units)/48 as used_ms from tongs.anvil_holds
    where pool=pid and workspace=p_workspace and state='used' and (management or actor=u)
    group by actor,project) x),'[]'::jsonb));
end $$;


-- Empty until capacity is measured and approved. Waiting never reserves time.
create table tongs.anvil_capacity(mode text primary key check(mode in ('test','live')),
 slots integer not null check(slots>0), queue_limit integer not null check(queue_limit>=0));
create table tongs.anvil_sessions(mode text references tongs.anvil_capacity(mode), actor uuid,
 workspace uuid not null, ticket uuid not null default gen_random_uuid(), created timestamptz not null default clock_timestamp(),
 state text not null check(state in ('waiting','offered','active')), expires timestamptz not null,
 primary key(mode,actor),unique(ticket));

create function tongs.anvil_session(p_workspace uuid,p_action text,p_ticket uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=auth.uid(); m text:=tongs._current_financial_environment(); cap tongs.anvil_capacity;
 s tongs.anvil_sessions; free int; pid uuid; ts timestamptz;
begin
 pid:=tongs._anvil_access(u,p_workspace,null,m);
 if pid is null then return jsonb_build_object('state','owner'); end if;
 if p_action in ('join','wait','accept','renew') and not exists(
  select 1 from tongs.anvil_periods where id=pid and used+case when p_action='renew' then 0 else held end<granted)
 then return jsonb_build_object('state','exhausted'); end if;
 select * into cap from tongs.anvil_capacity where mode=m for update;
 if not found then return jsonb_build_object('state','unavailable'); end if;
 ts:=clock_timestamp();
 delete from tongs.anvil_sessions where mode=m and expires<=ts;
 if p_action='leave' then delete from tongs.anvil_sessions where mode=m and actor=u and ticket=p_ticket; end if;
 free:=cap.slots-(select count(*) from tongs.anvil_sessions where mode=m and state<>'waiting');
 update tongs.anvil_sessions set state='offered',expires=ts+interval '60 seconds'
 where ticket in(select ticket from tongs.anvil_sessions where mode=m and state='waiting' order by created,ticket limit greatest(free,0));
 select * into s from tongs.anvil_sessions where mode=m and actor=u;
 if found then
   if s.workspace<>p_workspace or s.ticket is distinct from p_ticket then return jsonb_build_object('state','busy'); end if;
   if (s.state='offered' and p_action='accept') or (s.state='active' and p_action='renew') then
    update tongs.anvil_sessions set state='active',expires=ts+interval '90 seconds' where ticket=s.ticket returning * into s;
   end if;
 elsif p_action in ('join','wait') then
   if cap.slots>(select count(*) from tongs.anvil_sessions where mode=m and state<>'waiting') then
    insert into tongs.anvil_sessions(mode,actor,workspace,state,expires)
    values(m,u,p_workspace,case when p_action='wait' then 'offered' else 'active' end,
      ts+case when p_action='wait' then interval '60 seconds' else interval '90 seconds' end) returning * into s;
   elsif p_action='wait' and cap.queue_limit>(select count(*) from tongs.anvil_sessions where mode=m and state='waiting') then
    insert into tongs.anvil_sessions(mode,actor,workspace,state,expires)
    values(m,u,p_workspace,'waiting',ts+interval '10 minutes') returning * into s;
   end if;
 end if;
 return jsonb_build_object('state',coalesce(s.state,'full'),'ticket',s.ticket,'expires',s.expires);
end $$;

-- Original event time determines the reporting period. No opening reset,
-- historical update, or baseline transition is performed by this migration.
create table tongs.anvil_reporting_boundaries(
 phase text primary key check(phase in ('beta','commercial')), effective_at timestamptz unique not null,
 owner_decision text not null check(length(owner_decision)>0));
create trigger immutable_anvil_reporting_boundaries before update or delete on tongs.anvil_reporting_boundaries
 for each row execute function tongs._reject_accounting_mutation();
create table tongs.anvil_observations(
 source_key text primary key, occurred timestamptz not null, observed timestamptz not null default clock_timestamp(),
 workspace uuid, project uuid, actor uuid, stage text not null, operation uuid, evidence jsonb not null,
 classification text not null check(classification in ('observed','allocated','estimated','unmatched','fixture')));
create trigger immutable_anvil_observations before update or delete on tongs.anvil_observations
 for each row execute function tongs._reject_accounting_mutation();

create function tongs._anvil_record_usage() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if tg_table_name='owner_cost_operations' then
  if new.originating_tool='anvil' and new.operation_type='openai_asr_chunk' then
   insert into tongs.anvil_observations(source_key,occurred,workspace,project,actor,stage,operation,evidence,classification)
   values('normalize:'||new.operation_id,clock_timestamp(),new.workspace_id,new.workpiece_id,new.anvil_operating_user_id,
    'normalize',new.operation_id,jsonb_build_object('environment',new.financial_environment,
      'runtime',new.runtime_environment,'session',new.recording_session_id,'capture',new.anvil_capture_execution_id,
      'transfer_bytes',new.creation_evidence->'upload_bytes','normalized_bytes',new.creation_evidence->'normalized_bytes'),'observed');
  end if;
 elsif tg_table_name='owner_cost_attempt_events' then
  if new.lifecycle_state='succeeded' and new.private_provider_evidence ? 'worker_elapsed_ms' then
   insert into tongs.anvil_observations(source_key,occurred,workspace,project,actor,stage,operation,evidence,classification)
    select 'worker:'||n.operation,n.occurred,n.workspace,n.project,n.actor,'worker',n.operation,
     jsonb_build_object('environment',n.evidence->'environment','processing_ms',new.private_provider_evidence->'worker_elapsed_ms'),'observed'
    from tongs.owner_cost_provider_attempts a join tongs.anvil_observations n on n.source_key='normalize:'||a.operation_id
    where a.attempt_id=new.attempt_id;
  end if;
 elsif new.state in ('used','released') then
  insert into tongs.anvil_observations(source_key,occurred,workspace,project,actor,stage,operation,evidence,classification)
  values('duration:'||new.operation,new.created,new.workspace,new.project,new.actor,'recognition',new.operation,
    jsonb_build_object('pool',new.pool,'state',new.state,'usage_units',case when new.state='used' then new.units else 0 end,
    'delivery_unconfirmed',new.state='released' and exists(
       select from tongs.owner_cost_provider_attempts a join tongs.owner_cost_attempt_events x using(attempt_id)
       where a.operation_id=new.operation and x.lifecycle_state='succeeded'),
    'environment',(select mode from tongs.anvil_periods where id=new.pool)),'observed');
 end if;
 return new;
end $$;
alter function tongs._anvil_record_usage() owner to postgres;
revoke all on function tongs._anvil_record_usage() from public,anon,authenticated,service_role;
create trigger anvil_record_normalization after insert on tongs.owner_cost_operations
 for each row execute function tongs._anvil_record_usage();
create trigger anvil_record_worker after insert on tongs.owner_cost_attempt_events
 for each row execute function tongs._anvil_record_usage();
create trigger anvil_record_duration after update of state on tongs.anvil_holds
 for each row execute function tongs._anvil_record_usage();

do $guard$
declare n text; fn regprocedure;
begin
 foreach n in array array['anvil_terms','anvil_sponsors','anvil_periods','anvil_holds','anvil_notices',
 'anvil_capacity','anvil_sessions','anvil_reporting_boundaries','anvil_observations'] loop
  execute format('alter table tongs.%I owner to postgres',n);
  execute format('alter table tongs.%I enable row level security',n);
  execute format('revoke all on tongs.%I from public,anon,authenticated,service_role',n);
 end loop;
 foreach fn in array array[
  'tongs._anvil_access(uuid,uuid,uuid,text)'::regprocedure,
  'tongs._anvil_provision(text,text,timestamptz)'::regprocedure,
  'tongs._anvil_paid()'::regprocedure,'tongs._anvil_check(tongs.owner_cost_operations,boolean)'::regprocedure,
  'tongs._assert_anvil_funded_request(uuid,uuid,uuid,uuid,text,text,text,numeric,bigint,uuid)'::regprocedure,
  'tongs._anvil_finish(uuid,boolean)'::regprocedure,'tongs._anvil_terminal()'::regprocedure,
  'tongs._enforce_anvil_operating_admission()'::regprocedure,'tongs._enforce_anvil_operating_dispatch()'::regprocedure,
  'tongs.recover_anvil_holds()'::regprocedure,'tongs.anvil_session(uuid,text,uuid)'::regprocedure,
  'tongs.read_my_anvil_usage(uuid)'::regprocedure,'tongs.read_anvil_operating_allowance(uuid,text,text,text,uuid,uuid)'::regprocedure
 ] loop
  execute format('alter function %s owner to postgres',fn);
  execute format('revoke all on function %s from public,anon,authenticated,service_role',fn);
 end loop;
end $guard$;
grant execute on function tongs.anvil_session(uuid,text,uuid),tongs.read_my_anvil_usage(uuid) to authenticated;
grant execute on function tongs.read_anvil_operating_allowance(uuid,text,text,text,uuid,uuid),tongs.recover_anvil_holds() to service_role;

-- Evidence is deliberately separate from posted accounting. No content,
-- URLs, transcripts, credentials or provider bodies enter the observations.
create function tongs._anvil_observe() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare j jsonb:=to_jsonb(new); w uuid; project_id uuid; actor_id uuid; op uuid;
 at_time timestamptz:=clock_timestamp(); detail jsonb; source text; stage_name text:=tg_table_name;
begin
 project_id:=(j->>'workpiece_id')::uuid;
 w:=(j->>'workspace_id')::uuid;
 actor_id:=(j->>'created_by')::uuid;
 detail:=jsonb_strip_nulls(jsonb_build_object('environment',tongs._current_financial_environment(),
   'revision',j->'revision','state',j->'state',
   'file_bytes',j->'bytes','tool',j->'written_by_tool','action',j->'mutation_kind',
   'started',j->'created_at','updated',j->'updated_at'));
 if tg_table_name='owner_cost_valuations' then
  select o.operation_id,o.workspace_id,o.workpiece_id,o.anvil_operating_user_id,coalesce(n.occurred,o.created_at),
    jsonb_build_object('environment',o.financial_environment,'runtime',o.runtime_environment,'tool',o.originating_tool,
     'session',o.recording_session_id,'capture',o.anvil_capture_execution_id,'component',new.cost_component,
     'revision',new.revision,'micros',new.amount_micros,'currency',new.currency,'basis',new.valuation_basis,
     'recognition',new.recognition_mode,'attempt',new.attempt_id,'journal',new.journal_event_id)
  into strict op,w,project_id,actor_id,at_time,detail from tongs.owner_cost_provider_attempts a
  join tongs.owner_cost_operations o on o.operation_id=a.operation_id
  left join tongs.anvil_observations n on n.source_key='normalize:'||o.operation_id where a.attempt_id=new.attempt_id;
 elsif tg_table_name='scripts' then
  actor_id:=new.owner_user_id; detail:=detail||jsonb_build_object('script',new.id);
 elsif tg_table_name='workpiece_files' then
  select workspace_id into w from tongs.episodes where id=project_id;
  detail:=detail||jsonb_build_object('hash',new.hash_value);
 end if;
 source:=stage_name||':'||gen_random_uuid()::text;
 insert into tongs.anvil_observations(source_key,occurred,workspace,project,actor,stage,operation,evidence,classification)
 values(source,at_time,w,project_id,actor_id,stage_name,op,detail,'observed');
 return new;
end $$;
alter function tongs._anvil_observe() owner to postgres;
revoke all on function tongs._anvil_observe() from public,anon,authenticated,service_role;
do $triggers$
declare relation text;
begin
 foreach relation in array array['scripts','workpiece_files','owner_cost_valuations','hammer_workpiece_state',
  'hammer_audio_render_operations','hammer_video_render_operations','quench_release_operation_receipts'] loop
  execute format('create trigger anvil_observe after insert or update on tongs.%I for each row execute function tongs._anvil_observe()',relation);
 end loop;
end $triggers$;

-- Reporting scope is selected by original time, including for late revisions.
create view tongs.anvil_operating_report with(security_invoker=true) as
 select o.*,coalesce((select phase from tongs.anvil_reporting_boundaries where effective_at<=o.occurred
  order by effective_at desc limit 1),'pre-beta') as phase
 from tongs.anvil_observations o;
alter view tongs.anvil_operating_report owner to postgres;
revoke all on tongs.anvil_operating_report from public,anon,authenticated,service_role;

-- Observe each durable generation, including incomplete commits. Unknown
-- and unlinked objects remain counted by the capacity authority. Exclude
-- temporary paths and never inspect any object body.
create view tongs.anvil_recording_inventory with(security_invoker=true) as
 select o.id,o.version,o.updated_at,o.bucket_id,o.name,o.metadata->>'size' as bytes,
 e.workspace_id,e.id as project,f.revision,f.hash_value,
 case when exists(select from tongs.canonical_recordings c where c.workpiece_id=e.id and c.media_path=f.path)
        then 'canonical'
      when exists(select from tongs.current_workpiece_recorded_takes k where k.workpiece_id=e.id and k.media_path=f.path)
        then 'retained'
      when f.workpiece_id is null then 'unmatched'
      else 'review' end as disposition
 from storage.objects o left join tongs.workpiece_files f on f.storage_bucket=o.bucket_id and f.storage_key=o.name
 left join tongs.episodes e on e.id=f.workpiece_id
 where o.bucket_id='forge-workpieces' and o.name like 'workpieces/%/recordings/%'
 and not tongs._storage_capacity_temporary(o.bucket_id,o.name)
 and not tongs._storage_quarantine_matches(o) and not tongs._storage_historical_matches(o);
alter view tongs.anvil_recording_inventory owner to postgres;
revoke all on tongs.anvil_recording_inventory from public,anon,authenticated,service_role;
commit;
