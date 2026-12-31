-- 474. Append-only successors to Henry's original budget terms. No allocation,
-- model approval, provider request or change to financial history is installed.
begin;

create table tongs.henry_model_versions (
  version uuid primary key,
  budget uuid not null references tongs.henry_terms(budget),
  runtime text not null check (runtime in ('development','production')),
  mode text not null check (mode in ('test','live')),
  provider text not null check (provider='openai'),
  model text not null check (model ~ '^[a-z0-9][a-z0-9._-]{1,95}$'),
  -- The provider may identify a pinned snapshot instead of the request alias.
  response_model text not null check (response_model ~ '^[a-z0-9][a-z0-9._-]{1,95}$'),
  contract text not null check (contract='responses.strict-text.v1'),
  tier text not null check (tier='default'),
  effort text not null check (effort in ('none','minimal','low','medium','high')),
  input_rate bigint not null check(input_rate between 1 and 1000000000),
  cached_rate bigint not null check(cached_rate between 0 and input_rate),
  output_rate bigint not null check(output_rate between 1 and 1000000000),
  input_limit integer not null check(input_limit between 8192 and 16384),
  -- Responses includes reasoning in max_output_tokens. Never charge it twice.
  output_limit integer not null check(output_limit between 128 and 512),
  starts_at timestamptz not null check(isfinite(starts_at)),
  ends_at timestamptz not null check(isfinite(ends_at) and ends_at>starts_at),
  credential_hash text not null check(credential_hash ~ '^[a-f0-9]{64}$'),
  evidence_ref text not null check(length(btrim(evidence_ref)) between 8 and 200),
  unique(budget,version)
);
create table tongs.henry_model_decisions (
  budget uuid not null,
  revision integer not null check(revision>0),
  version uuid not null,
  state text not null check(state in ('approved','verified','suspended','retired')),
  actor uuid not null references auth.users(id),
  reason text not null check(length(btrim(reason)) between 8 and 200),
  decided_at timestamptz not null default clock_timestamp(),
  primary key(budget,revision),
  foreign key(budget,version) references tongs.henry_model_versions(budget,version)
);
alter table tongs.henry_model_versions owner to postgres;
alter table tongs.henry_model_versions enable row level security;
alter table tongs.henry_model_versions force row level security;
alter table tongs.henry_model_decisions owner to postgres;
alter table tongs.henry_model_decisions enable row level security;
alter table tongs.henry_model_decisions force row level security;
revoke all on tongs.henry_model_versions,tongs.henry_model_decisions from public,anon,authenticated,service_role;

-- Only the governed database operator can append. All authorizations and
-- changes serialize on the same budget. Never fall back to an earlier version.
create function tongs.henry_guard_decision() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare prior tongs.henry_model_decisions%rowtype;
begin
  if tg_op<>'INSERT' then raise exception 'Immutable Henry history'; end if;
  perform 1 from tongs.owner_operating_budgets b
    join tongs.henry_terms t on t.budget=b.id
    join tongs.henry_model_versions m on m.budget=b.id and m.version=new.version
    where b.id=new.budget and b.environment=m.runtime and m.mode=t.mode
    and b.route='henry.guide' and b.provider=m.provider and b.currency='USD'
    and exists(select from tongs.platform_operators where user_id=new.actor) for update of b;
  if not found then raise exception 'Henry decision scope'; end if;
  select * into prior from tongs.henry_model_decisions where budget=new.budget order by revision desc limit 1;
  if new.revision<>coalesce(prior.revision,0)+1 then raise exception 'Stale Henry revision'; end if;
  new.decided_at:=clock_timestamp();
  if new.state='approved' then
    if exists(select from tongs.henry_model_decisions where version=new.version)
      or exists(select from tongs.henry_model_versions where version=new.version and
        (ends_at<=new.decided_at or model in ('gpt-5-mini','gpt-5-mini-2025-08-07')
          or response_model in ('gpt-5-mini','gpt-5-mini-2025-08-07')))
    then raise exception 'Retired or superseded Henry version'; end if;
  elsif prior.version is distinct from new.version or prior.state='retired' then
    raise exception 'Invalid Henry decision';
  elsif new.state='verified' and (prior.state<>'approved' or not exists(
    select from tongs.owner_cost_operations o join tongs.owner_cost_attempt_events e on e.attempt_id=o.operation_id
    join tongs.owner_cost_valuations v on v.attempt_id=e.attempt_id
    where o.owner_operating_budget_id=new.budget and o.originating_tool='henry'
      and o.creation_evidence->>'version'=new.version::text and o.creation_evidence->>'probe'='true'
      and e.lifecycle_state='succeeded' and v.cost_component='henry_text'
      and v.recognition_mode='journal_recognized' and o.created_at>=prior.decided_at)) then
    raise exception 'Successful authorized Henry probe required';
  end if;
  return new;
end $$;
alter function tongs.henry_guard_decision() owner to postgres;
revoke all on function tongs.henry_guard_decision() from public,anon,authenticated,service_role;
create trigger henry_immutable_version before update or delete on tongs.henry_model_versions
  for each row execute function tongs.henry_guard_decision();
create trigger henry_ordered_decision before insert or update or delete on tongs.henry_model_decisions
  for each row execute function tongs.henry_guard_decision();

-- Old clients cannot authorize a fixed model. Keep v1 settlement only for
-- original attempts, including an unresolved submission from the first window.
revoke execute on function tongs.henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean) from service_role;
alter function tongs.henry_finish(uuid,text,integer,integer,integer,boolean) rename to henry_finish_legacy;
revoke execute on function tongs.henry_finish_legacy(uuid,text,integer,integer,integer,boolean) from service_role;
create function tongs.henry_finish(p_operation uuid,p_reference text,p_input integer,p_cached integer,
  p_output integer,p_usable boolean) returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
  perform tongs._require_accounting_service_role();
  if not exists(select from tongs.owner_cost_operations where operation_id=p_operation
    and originating_tool='henry' and creation_evidence->>'schema'='henry.guide.v1')
  then raise exception 'Legacy Henry operation required'; end if;
  if p_reference ~ '^resp_[a-zA-Z0-9_-]{1,160}$' then
    perform pg_advisory_xact_lock(hashtextextended('henry:response:'||p_reference,0));
    if exists(select from tongs.owner_cost_attempt_events where provider_reference_id=p_reference
       and lifecycle_state='response_captured') then raise exception 'Henry response already valued'; end if;
  end if;
  perform tongs.henry_finish_legacy(p_operation,p_reference,p_input,p_cached,p_output,p_usable);
end $$;

-- A status read never reserves. A reservation is not permission to send.
-- The second locked pass consumes that authorization exactly once.
create function tongs.henry_gate(
  p_user uuid,p_workspace uuid,p_episode uuid,p_runtime text,p_budget uuid,
  p_operation uuid,p_fingerprint text,p_credential text,p_phase text,p_version uuid,p_probe boolean
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  m tongs.henry_model_versions%rowtype;
  decision tongs.henry_model_decisions%rowtype;
  binding jsonb; unresolved integer; attempts integer;
  dispatch boolean:=p_phase='dispatch';
  rehearsal boolean:=p_budget='d2595c17-ad02-4477-8785-e61391af0275';
  mode_now text;
  terms tongs.henry_terms%rowtype;
  cap bigint; ceiling bigint; used numeric; personal numeric;
  is_owner boolean; receipt jsonb; stamp timestamptz;
begin
  perform tongs._require_accounting_service_role();
  if p_phase is null or p_phase not in ('status','reserve','dispatch') or p_probe is null or not exists(select 1 from tongs.account_admissions
      where user_id=p_user and effective_state='admitted' for share)
    or not exists(select 1 from tongs.workspace_members where workspace_id=p_workspace
      and user_id=p_user and role in ('owner','admin','editor') for share)
    or (p_episode is not null and not exists(select 1 from tongs.episodes
      where workspace_id=p_workspace and id=p_episode for share))
  then raise exception 'Henry access unavailable' using errcode='42501'; end if;

  -- A deployment binds exactly one independently approved Henry budget.
  perform 1 from tongs.owner_operating_budgets b where b.id=p_budget
    and b.environment=p_runtime and b.provider='openai'
    and b.route='henry.guide' and b.currency='USD' and b.workspace_id is null
    and b.owner_testing_user_id is null for update;
  if not found then raise exception 'Henry budget mismatch' using errcode='42501'; end if;
  if dispatch then perform pg_advisory_xact_lock(hashtextextended('henry:finish:'||p_operation,0)); end if;
  mode_now:=tongs._current_financial_environment();
  select * into terms from tongs.henry_terms t where t.budget=p_budget and t.mode=mode_now for share;
  if not found then raise exception 'Henry configuration missing'; end if;
  select case when r.status='active' then r.maximum_amount_micros end into cap
    from tongs.owner_operating_budget_revisions r where r.budget_id=p_budget order by r.revision desc limit 1;

  -- An overlapping budget must never become a second source of Henry funds.
  if exists(select from tongs.owner_operating_budgets b join tongs.henry_terms h on h.budget=b.id
    where b.id<>p_budget and b.environment=p_runtime and h.mode=mode_now and b.route='henry.guide'
      and b.period_start<=clock_timestamp() and b.period_end>clock_timestamp()
      and (select status from tongs.owner_operating_budget_revisions r where r.budget_id=b.id
           order by revision desc limit 1)='active') then raise exception 'Henry suspended'; end if;
  if cap is null then raise exception 'Henry suspended'; end if;
  select * into decision from tongs.henry_model_decisions where budget=p_budget order by revision desc limit 1;
  if decision.state in ('retired','suspended') then raise exception 'Henry suspended'; end if;
  select * into m from tongs.henry_model_versions where version=decision.version and budget=p_budget
    and runtime=p_runtime and mode=mode_now and starts_at<=clock_timestamp() and ends_at>clock_timestamp();
  if not found or (p_phase<>'status' and p_version is distinct from m.version)
    then raise exception 'Henry configuration missing'; end if;
  if p_credential is distinct from m.credential_hash then raise exception 'Henry credential mismatch'; end if;
  ceiling:=ceil((m.input_limit::numeric*m.input_rate+m.output_limit::numeric*m.output_rate)/1000000);
  is_owner:=tongs._platform_owner_entitled(p_user);
  if p_probe then
    if is_owner is not true or decision.state<>'approved' or exists(
      select from tongs.owner_cost_operations o where o.owner_operating_budget_id=p_budget
       and o.creation_evidence->>'version'=m.version::text and (not dispatch or o.operation_id<>p_operation))
      then raise exception 'Henry probe unavailable'; end if;
  elsif decision.state<>'verified' then raise exception 'Henry verification required';
  end if;
  binding:=(to_jsonb(m)-'credential_hash'-'evidence_ref'-'starts_at'-'ends_at') ||
    jsonb_build_object('schema','henry.guide.v2','actor',p_user,'owner',is_owner,'probe',p_probe,
      'ceiling',ceiling,'decision',decision.revision);

  select coalesce(sum(x.exposure),0),coalesce(sum(x.exposure) filter(where x.actor=p_user::text),0)
     ,count(*),count(*) filter(where x.unresolved)
    into used,personal,attempts,unresolved from (
      select o.creation_evidence->>'actor' actor,v.amount_micros is null unresolved,
        coalesce(v.amount_micros,(o.creation_evidence->>'ceiling')::bigint,cap) exposure
      from tongs.owner_cost_operations o
      left join tongs.owner_cost_provider_attempts a on a.operation_id=o.operation_id and a.attempt_number=1
      left join lateral (select amount_micros from tongs.owner_cost_valuations
        where attempt_id=a.attempt_id and cost_component='henry_text' and recognition_mode='journal_recognized'
        order by revision desc limit 1) v on true
      where o.owner_operating_budget_id=p_budget and (not dispatch or o.operation_id<>p_operation)
    ) x;

  if rehearsal and (is_owner is not true or p_runtime<>'development' or mode_now<>'test'
    or p_user<>'42c3de1d-bd24-41fe-abd9-640f17518b2c' or terms.customer_limit is not null
    or attempts>=10 or unresolved<>0 or ceiling>5120 or cap<>51200)
    then raise exception 'Henry rehearsal stopped'; end if;
  if unresolved<>0 then raise exception 'Henry unresolved'; end if;
  if cap is null or used+ceiling>cap or not exists(select 1 from tongs._current_paid_execution_control()
       where pricing_activation_enabled and owner_budget_spending_enabled and provider_execution_enabled)
    or not exists(select 1 from tongs.owner_operating_budgets b where b.id=p_budget and
       clock_timestamp()>=b.period_start and clock_timestamp()<b.period_end)
    or exists(select 1 from tongs.platform_owner_budget_scopes where budget_id=p_budget)
    then raise exception 'Henry suspended' using errcode='42501'; end if;
  if (is_owner is not true and (terms.customer_limit is null or personal+ceiling>terms.customer_limit
      or not exists(select 1 from tongs.subscription_service_periods s
        join tongs.subscription_refresh_commits rc on rc.token=s.source_refresh_token
        where s.stripe_mode=mode_now and s.user_id=p_user and s.purchase_type='subscription'
        and rc.stripe_mode=mode_now and rc.subscription_id=s.subscription_id
        and rc.service_period=s.evidence and s.evidence->>'status'='paid' and (s.evidence->>'amount_paid')::bigint>0
        and rc.snapshot->>'item_id'=s.item_id and rc.snapshot->>'status'='active'
        and rc.snapshot->>'user_id'=p_user::text
        and s.period_start<=clock_timestamp() and s.period_end>clock_timestamp()
        and not exists(select 1 from tongs.subscription_cycle_receipts r
          join tongs.subscription_cycle_adjustments adj on adj.receipt_id=r.id
          where r.stripe_mode=mode_now and r.stripe_subscription_id=s.subscription_id
            and r.period_start<s.period_end and r.period_end>s.period_start))))
  then raise exception 'Henry entitlement unavailable' using errcode='42501'; end if;

  if mode_now is distinct from tongs._current_financial_environment() or clock_timestamp()>=m.ends_at
    then raise exception 'Henry suspended'; end if;
  if p_phase='status' then return jsonb_build_object('available',true,'config',binding); end if;
  if p_operation is null or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$'
    then raise exception 'Henry operation identity required'; end if;
  stamp:=clock_timestamp();
  if dispatch then
    if not exists(select from tongs.owner_cost_operations o join tongs.owner_cost_provider_attempts a
        on a.attempt_id=o.operation_id and a.operation_id=o.operation_id
      where o.operation_id=p_operation and o.owner_operating_budget_id=p_budget
        and o.workspace_id=p_workspace and o.workpiece_id is not distinct from p_episode
        and o.originating_tool='henry' and o.financial_environment=mode_now and o.runtime_environment=p_runtime
        and o.creation_evidence=binding and o.request_fingerprint=p_fingerprint
        and a.model=m.model and a.provider=m.provider and a.credential_identity_hash=p_credential
        and not exists(select from tongs.owner_cost_attempt_events where attempt_id=p_operation and event_sequence>=2))
    then raise exception 'Henry dispatch mismatch'; end if;
    receipt:=tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,2,'submitted',null,'{}','{}',stamp);
    if receipt->>'provider_submission_created' is distinct from 'true' then raise exception 'Henry submission denied'; end if;
    return jsonb_build_object('submitted',true);
  end if;
  receipt:=tongs.establish_owner_cost_operation(p_operation,'henry:guide:'||p_operation,p_fingerprint,
    mode_now,p_runtime,'henry','text_guidance',p_workspace,p_episode,null,null,null,p_budget,binding,stamp);
  if receipt->>'replay' is distinct from 'false' then raise exception 'Henry duplicate'; end if;
  receipt:=tongs.authorize_owner_cost_provider_attempt(p_operation,p_operation,1,'henry:ask:'||p_operation,
    p_fingerprint,m.provider,'responses',m.model,m.model,p_credential,'{}',stamp);
  if receipt->>'authorized' is distinct from 'true' then raise exception 'Henry duplicate attempt'; end if;
  return jsonb_build_object('reserved',true,'config',binding);
end $$;

-- Read only the operation snapshot. Suspension and expiry never discard a debt.
create function tongs.henry_settle(p_operation uuid,p_reference text,p_input integer,p_cached integer,
  p_output integer,p_usable boolean,p_model text,p_tier text,p_reasoning integer,p_diagnostic text,
  p_request_id text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare ev jsonb; fact jsonb; amount bigint; stamp timestamptz:=clock_timestamp(); seq integer; previous text;
begin
  perform tongs._require_accounting_service_role();
  perform pg_advisory_xact_lock(hashtextextended('henry:finish:'||p_operation,0));
  select o.creation_evidence into strict ev from tongs.owner_cost_operations o
    where o.operation_id=p_operation and o.originating_tool='henry' and o.creation_evidence->>'schema'='henry.guide.v2';
  select event_sequence+1,lifecycle_state into strict seq,previous from tongs.owner_cost_attempt_events
    where attempt_id=p_operation order by event_sequence desc limit 1;
  -- This reservation never crossed the locked dispatch boundary. A submitted
  -- or unknown attempt cannot take this branch, even after a model transition.
  if previous='authorized' and p_diagnostic='dispatch_withheld' and p_usable is false
    and p_reference is null and p_input is null and p_output is null then
    perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,seq,'failed',null,'{}','{"dispatched":false}',stamp);
    perform tongs.record_owner_cost_valuation(gen_random_uuid(),'henry:text:'||p_operation,p_operation,
      'henry_text',null,'usage_calculated',0,'USD','journal_recognized',null,'{"dispatched":false}',
      jsonb_build_object('schema','henry.guide.v2'),stamp);
    return;
  end if;
  if p_diagnostic='dispatch_withheld' then raise exception 'Henry already dispatched'; end if;
  if previous not in ('submitted','submission_unknown') then raise exception 'Henry duplicate or unsent'; end if;
  if p_reference ~ '^resp_[a-zA-Z0-9_-]{1,160}$' then
    perform pg_advisory_xact_lock(hashtextextended('henry:response:'||p_reference,0));
    if exists(select from tongs.owner_cost_attempt_events where provider_reference_id=p_reference
       and lifecycle_state='response_captured') then raise exception 'Henry response already valued'; end if;
  end if;
  fact:=jsonb_build_object('model',case when p_model ~ '^[a-z0-9._-]{1,96}$' then p_model end,
    'tier',case when p_tier ~ '^[a-z_]{1,24}$' then p_tier end,'reasoning_tokens',p_reasoning,
    'observed_input',p_input,'observed_cached',p_cached,'observed_output',p_output,
    'response_id',case when p_reference ~ '^resp_[a-zA-Z0-9_-]{1,160}$' then p_reference end,
    'request_id',case when p_request_id ~ '^[a-zA-Z0-9_-]{1,128}$' then p_request_id end,
    'diagnostic',case when p_diagnostic ~ '^[a-z_]{1,48}$' then p_diagnostic end,'version',ev->>'version');
  if p_diagnostic is null or p_diagnostic not in ('usable','refused','unusable')
    or p_usable is distinct from (p_diagnostic='usable')
    or p_reference is null or p_reference !~ '^resp_[a-zA-Z0-9_-]{1,160}$'
    or p_model is distinct from (ev->>'response_model') or p_tier is distinct from (ev->>'tier')
    or p_input is null or p_cached is null or p_output is null or p_reasoning is null or p_usable is null
    or p_input<1 or p_cached not between 0 and p_input or p_output<0 or p_reasoning not between 0 and p_output
    or p_input>(ev->>'input_limit')::int or p_output>(ev->>'output_limit')::int then
    if previous='submitted' then
      perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,seq,'submission_unknown',null,'{}',fact,stamp);
    end if;
    return;
  end if;
  amount:=ceil(((p_input-p_cached)::numeric*(ev->>'input_rate')::bigint+
    p_cached::numeric*(ev->>'cached_rate')::bigint+p_output::numeric*(ev->>'output_rate')::bigint)/1000000);
  fact:=fact||jsonb_build_object('input_tokens',p_input,'cached_tokens',p_cached,'output_tokens',p_output,'usable',p_usable);
  perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,seq,'response_captured',p_reference,fact,'{}',stamp);
  perform tongs.record_owner_cost_valuation(gen_random_uuid(),'henry:text:'||p_operation,p_operation,
    'henry_text',null,'usage_calculated',amount,'USD','journal_recognized',null,fact,
    jsonb_build_object('schema','henry.guide.v2'),stamp);
  perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,seq+1,
    case when p_usable then 'succeeded' else 'failed' end,p_reference,fact,'{}',stamp);
end $$;

alter function tongs.henry_gate(uuid,uuid,uuid,text,uuid,uuid,text,text,text,uuid,boolean) owner to postgres;
revoke all on function tongs.henry_gate(uuid,uuid,uuid,text,uuid,uuid,text,text,text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function tongs.henry_gate(uuid,uuid,uuid,text,uuid,uuid,text,text,text,uuid,boolean) to service_role;
alter function tongs.henry_finish(uuid,text,integer,integer,integer,boolean) owner to postgres;
revoke all on function tongs.henry_finish(uuid,text,integer,integer,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function tongs.henry_finish(uuid,text,integer,integer,integer,boolean) to service_role;
alter function tongs.henry_settle(uuid,text,integer,integer,integer,boolean,text,text,integer,text,text) owner to postgres;
revoke all on function tongs.henry_settle(uuid,text,integer,integer,integer,boolean,text,text,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function tongs.henry_settle(uuid,text,integer,integer,integer,boolean,text,text,integer,text,text) to service_role;
commit;
