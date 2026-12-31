-- No settings, allocations, model credentials or spending are enabled here.
begin;
create table tongs.henry_terms (
  budget uuid primary key references tongs.owner_operating_budgets(id),
  mode text not null check(mode in ('test','live')),
  -- Approved micro-USD per million tokens. Null customer cap means owner only.
  input_rate bigint not null check(input_rate between 1 and 1000000000),
  cached_rate bigint not null check(cached_rate between 0 and input_rate),
  output_rate bigint not null check(output_rate between 1 and 1000000000),
  customer_limit bigint check(customer_limit > 0)
);
alter table tongs.henry_terms owner to postgres;
alter table tongs.henry_terms enable row level security;
alter table tongs.henry_terms force row level security;
revoke all on tongs.henry_terms from public,anon,authenticated,service_role;

-- Use the shared owner-cost journal as the reservation record. An attempt
-- with no final valuation stays reserved even across failures or restarts.
create function tongs.henry_authorize(
  p_user uuid,p_workspace uuid,p_episode uuid,p_runtime text,p_budget uuid,
  p_operation uuid,p_fingerprint text,p_credential text,p_submit boolean
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  mode_now text := tongs._current_financial_environment();
  terms tongs.henry_terms%rowtype;
  cap bigint; ceiling bigint; used numeric; personal numeric;
  is_owner boolean; receipt jsonb; stamp timestamptz;
begin
  perform tongs._require_accounting_service_role();
  if p_submit is null or not exists(select 1 from tongs.account_admissions
      where user_id=p_user and effective_state='admitted' for share)
    or not exists(select 1 from tongs.workspace_members where workspace_id=p_workspace
      and user_id=p_user and role in ('owner','admin','editor') for share)
    or (p_episode is not null and not exists(select 1 from tongs.episodes
      where workspace_id=p_workspace and id=p_episode for share))
  then raise exception 'Henry access unavailable' using errcode='42501'; end if;

  -- A deployment binds exactly one independently approved Henry budget.
  perform 1 from tongs.owner_operating_budgets b where b.id=p_budget
    and b.environment=p_runtime and b.provider='openai' and b.sku='gpt-5-mini'
    and b.route='henry.guide' and b.currency='USD' and b.workspace_id is null
    and b.owner_testing_user_id is null for update;
  if not found then raise exception 'Henry budget mismatch' using errcode='42501'; end if;
  select * into strict terms from tongs.henry_terms t where t.budget=p_budget and t.mode=mode_now for share;
  select case when r.status='active' then r.maximum_amount_micros end into cap
    from tongs.owner_operating_budget_revisions r where r.budget_id=p_budget order by r.revision desc limit 1;
  -- Bound serialized model input by bytes server-side with envelope headroom.
  ceiling:=ceil((16384::numeric*terms.input_rate+512::numeric*terms.output_rate)/1000000);
  is_owner:=tongs._platform_owner_entitled(p_user);
  select coalesce(sum(x.exposure),0),coalesce(sum(x.exposure) filter(where x.actor=p_user::text),0)
    into used,personal from (
      select o.creation_evidence->>'actor' actor,
        coalesce(v.amount_micros,(o.creation_evidence->>'ceiling')::bigint,cap) exposure
      from tongs.owner_cost_operations o
      left join tongs.owner_cost_provider_attempts a on a.operation_id=o.operation_id and a.attempt_number=1
      left join lateral (select amount_micros from tongs.owner_cost_valuations
        where attempt_id=a.attempt_id and cost_component='henry_text' and recognition_mode='journal_recognized'
        order by revision desc limit 1) v on true
      where o.owner_operating_budget_id=p_budget
    ) x;
  if cap is null or used+ceiling>cap or not exists(select 1 from tongs._current_paid_execution_control()
       where pricing_activation_enabled and owner_budget_spending_enabled and provider_execution_enabled)
    or not exists(select 1 from tongs.owner_operating_budgets b where b.id=p_budget and
       clock_timestamp()>=b.period_start and clock_timestamp()<b.period_end)
    or exists(select 1 from tongs.platform_owner_budget_scopes where budget_id=p_budget)
    or (is_owner is not true and (terms.customer_limit is null or personal+ceiling>terms.customer_limit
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
  then raise exception 'Henry operating authority unavailable' using errcode='42501'; end if;
  if not p_submit then return jsonb_build_object('available',true); end if;
  if p_operation is null or p_credential is null or p_credential !~ '^[a-f0-9]{64}$'
    then raise exception 'Henry operation identity required'; end if;
  stamp:=clock_timestamp();
  receipt:=tongs.establish_owner_cost_operation(p_operation,'henry:guide:'||p_operation,p_fingerprint,
    mode_now,p_runtime,'henry','text_guidance',p_workspace,p_episode,null,null,null,p_budget,
    jsonb_build_object('schema','henry.guide.v1','actor',p_user,'ceiling',ceiling,'owner',is_owner,
      'input_rate',terms.input_rate,'cached_rate',terms.cached_rate,'output_rate',terms.output_rate),stamp);
  if receipt->>'replay' is distinct from 'false' then raise exception 'Henry duplicate'; end if;
  receipt:=tongs.authorize_owner_cost_provider_attempt(p_operation,p_operation,1,'henry:ask:'||p_operation,
    p_fingerprint,'openai','responses','gpt-5-mini','gpt-5-mini',p_credential,'{}',stamp);
  if receipt->>'authorized' is distinct from 'true' then raise exception 'Henry duplicate attempt'; end if;
  receipt:=tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,2,'submitted',null,'{}','{}',stamp);
  if receipt->>'provider_submission_created' is distinct from 'true' then raise exception 'Henry submission denied'; end if;
  return jsonb_build_object('submitted',true);
end $$;

create function tongs.henry_finish(p_operation uuid,p_reference text,p_input integer,p_cached integer,
  p_output integer,p_usable boolean) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare ev jsonb; fact jsonb; amount bigint; stamp timestamptz:=clock_timestamp(); seq integer;
begin
  perform tongs._require_accounting_service_role();
  select o.creation_evidence into strict ev from tongs.owner_cost_operations o
    where o.operation_id=p_operation and o.originating_tool='henry' and o.creation_evidence->>'schema'='henry.guide.v1';
  perform pg_advisory_xact_lock(hashtextextended('henry:finish:'||p_operation,0));
  select max(event_sequence)+1 into seq from tongs.owner_cost_attempt_events where attempt_id=p_operation;
  if p_input is null or p_cached is null or p_output is null or p_usable is null
    or p_input<1 or p_cached not between 0 and p_input or p_output<0 or nullif(btrim(p_reference),'') is null then
    if seq=3 then
      perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,seq,'submission_unknown',null,'{}','{}',stamp);
    end if;
    return;
  end if;
  amount:=ceil(((p_input-p_cached)::numeric*(ev->>'input_rate')::bigint+
    p_cached::numeric*(ev->>'cached_rate')::bigint+p_output::numeric*(ev->>'output_rate')::bigint)/1000000);
  fact:=jsonb_build_object('input_tokens',p_input,'cached_tokens',p_cached,'output_tokens',p_output,'usable',p_usable);
  perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,seq,'response_captured',p_reference,fact,'{}',stamp);
  perform tongs.record_owner_cost_valuation(gen_random_uuid(),'henry:text:'||p_operation,p_operation,
    'henry_text',null,'usage_calculated',amount,'USD','journal_recognized',null,fact,
    jsonb_build_object('schema','henry.guide.v1'),stamp);
  perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),p_operation,seq+1,
    case when p_usable then 'succeeded' else 'failed' end,p_reference,fact,'{}',stamp);
end $$;

alter function tongs.henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean) owner to postgres;
alter function tongs.henry_finish(uuid,text,integer,integer,integer,boolean) owner to postgres;
revoke all on function tongs.henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean),
  tongs.henry_finish(uuid,text,integer,integer,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function tongs.henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean),
  tongs.henry_finish(uuid,text,integer,integer,integer,boolean) to service_role;
commit;
