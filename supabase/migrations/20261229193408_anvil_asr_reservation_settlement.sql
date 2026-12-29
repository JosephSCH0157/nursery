-- No activation or customer debits. Existing trigger, operator, membership,
-- environment and expiry checks are preserved. No new tables or RLS surface.
begin;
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
  if p_platform is null or p_account is null or p_platform=p_account or p_user is null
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
    -- Both approvers must approve the same wholesale ceiling for this model.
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
  if (select count(*) from tongs.owner_operating_budgets where id in(p_platform,p_account))<>2
    or ceiling is null then raise exception 'Anvil operating budgets missing' using errcode='42501'; end if;
  return ceiling;
end $$;

alter function tongs.read_anvil_operating_allowance(uuid,text,text,text) owner to postgres;
alter function tongs._assert_anvil_operating_allowance(uuid,uuid,uuid,text,text,text,numeric,bigint,uuid) owner to postgres;
revoke all on function tongs.read_anvil_operating_allowance(uuid,text,text,text) from public,anon,authenticated;
grant execute on function tongs.read_anvil_operating_allowance(uuid,text,text,text) to service_role;
revoke all on function tongs._assert_anvil_operating_allowance(uuid,uuid,uuid,text,text,text,numeric,bigint,uuid)
  from public,anon,authenticated,service_role;
commit;
