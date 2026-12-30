-- Fixed projection for both isolated B1 and linked historical-v1.
with relations as (
 select c.* from pg_class c where c.relnamespace='tongs'::regnamespace
 and c.relkind in ('r','v','p') and (c.relname like 'anvil\_%' escape '\' or c.relname in
 ('account_admissions','account_authority_classifications','workspace_members','workspaces','episodes',
 'subscription_refresh_commits','subscription_service_periods','subscription_cycle_receipts','subscription_cycle_adjustments',
 'owner_cost_operations','owner_cost_attempt_events','owner_cost_provider_attempts','owner_cost_valuations',
 'owner_operating_budgets','owner_operating_budget_revisions','workpiece_files','hammer_transcription_operations',
 'scripts','hammer_workpiece_state','hammer_audio_render_operations','hammer_video_render_operations',
 'quench_release_operation_receipts','canonical_recordings','current_workpiece_recorded_takes'))
), items(v) as (
 select jsonb_build_array('fn',p.proname,pg_get_function_identity_arguments(p.oid),p.proowner::regrole::text,
  p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'execute'),
  has_function_privilege('authenticated',p.oid,'execute'),has_function_privilege('service_role',p.oid,'execute'),
  pg_get_functiondef(p.oid)) from pg_proc p where pronamespace='tongs'::regnamespace and
  (proname like '%anvil%' or proname in ('read_my_hammer_transcription_evidence','read_my_customer_funding',
  'begin_subscription_refresh','commit_subscription_refresh','_platform_owner_entitled','_current_financial_environment',
  '_require_accounting_service_role','_owner_operating_budget_effective_consumed','establish_owner_cost_operation',
  'authorize_owner_cost_provider_attempt','append_owner_cost_attempt_event','record_owner_cost_valuation','has_workspace_role'))
 union all select jsonb_build_array('rel',relname,relowner::regrole::text,relrowsecurity,relforcerowsecurity,
  reloptions,case when relkind='v' then pg_get_viewdef(oid) end) from relations
 union all select jsonb_build_array('col',r.relname,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,
   has_column_privilege('authenticated',r.oid,a.attnum,'select'),has_column_privilege('anon',r.oid,a.attnum,'select'))
  from relations r join pg_attribute a on a.attrelid=r.oid and a.attnum>0 and not a.attisdropped
 union all select jsonb_build_array('acl',r.relname,x.grantee::regrole::text,x.privilege_type,x.is_grantable)
  from relations r cross join lateral aclexplode(coalesce(r.relacl,acldefault('r',r.relowner))) x
 union all select jsonb_build_array('constraint',r.relname,k.conname,k.convalidated,pg_get_constraintdef(k.oid))
  from relations r join pg_constraint k on k.conrelid=r.oid
 union all select jsonb_build_array('trigger',r.relname,t.tgenabled,pg_get_triggerdef(t.oid))
  from relations r join pg_trigger t on t.tgrelid=r.oid and not t.tgisinternal
 union all select to_jsonb(p) from pg_policies p join relations r on r.relname=p.tablename where p.schemaname='tongs'
)
select encode(sha256(convert_to(string_agg(v::text,chr(10) order by v::text collate "C"),'UTF8')),'hex') as surface from items
