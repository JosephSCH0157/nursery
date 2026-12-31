-- Return only the verified budget deadline. No actor, provider evidence or media leaves Postgres.
with budget as (
 select * from tongs.owner_operating_budgets where route='henry.guide'
), ops as (
 select * from tongs.owner_cost_operations where originating_tool='henry'
   or owner_operating_budget_id in (select id from budget)
)
select case when (select count(*)=1 from budget)
 and (select count(*)=1 from tongs.henry_terms)
 and (select count(*)=1 from ops)
 and exists (
  select from budget b join tongs.henry_terms t on t.budget=b.id
   join ops o on o.owner_operating_budget_id=b.id
   join tongs.owner_cost_provider_attempts a on a.operation_id=o.operation_id
   join lateral (select * from tongs.owner_operating_budget_revisions
                 where budget_id=b.id order by revision desc limit 1) r on true
  where b.id='d2595c17-ad02-4477-8785-e61391af0275' and b.environment='development'
    and b.provider='openai' and b.sku='gpt-5-mini' and b.currency='USD'
    and b.workspace_id is null and b.owner_testing_user_id is null
    and r.status='paused' and r.maximum_amount_micros=51200 and r.revision=3
    and t.mode='test' and t.customer_limit is null
    and (t.input_rate,t.cached_rate,t.output_rate)=(250000,25000,2000000)
    and o.operation_id='cc295965-67ae-8426-a6d9-17497dd0f2ad'
    and o.originating_tool='henry' and o.operation_type='text_guidance' and o.payer='forge'
    and o.runtime_environment='development' and o.financial_environment='test'
    and o.creation_evidence @> '{"schema":"henry.guide.v1","actor":"42c3de1d-bd24-41fe-abd9-640f17518b2c","owner":true,"ceiling":5120,"input_rate":250000,"cached_rate":25000,"output_rate":2000000}'::jsonb
    and a.attempt_id=o.operation_id and a.attempt_number=1 and a.provider='openai'
    and a.service='responses' and a.model='gpt-5-mini' and a.sku=a.model
    and (select count(*)=1 from tongs.owner_cost_provider_attempts where operation_id=o.operation_id)
    and (select array_agg(lifecycle_state order by event_sequence)=array['authorized','submitted','submission_unknown']
         and bool_and(provider_reference_id is null) from tongs.owner_cost_attempt_events where attempt_id=a.attempt_id)
    and not exists(select from tongs.owner_cost_valuations where attempt_id=a.attempt_id)
    and not exists(select from tongs.platform_owner_budget_scopes where budget_id=b.id)
 )
 then (select to_char(period_end at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from budget)
 else 'invalid' end as rehearsal;
