-- Stage-specific statements, owners, entrypoints, RLS and physical schema.
-- Hash the sorted representation. Never return row content or SQL bodies.
with rel as (
 select * from pg_class where relnamespace='tongs'::regnamespace
 and relname in ('visual_group_decisions','asset_metadata_repairs')
), rows(v) as (
 select jsonb_build_array('installed',version,name,to_jsonb(statements))
 from supabase_migrations.schema_migrations where version in ('20270101064809','20270101113000')
 union all select jsonb_build_array('relation',relname,relkind,relowner::regrole::text,relrowsecurity,relforcerowsecurity,relacl)
 from rel
 union all select jsonb_build_array('column',r.relname,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),
 a.attnotnull,a.attacl,pg_get_expr(d.adbin,r.oid))
 from rel r join pg_attribute a on a.attrelid=r.oid and a.attnum>0 and not a.attisdropped
 left join pg_attrdef d on d.adrelid=r.oid and d.adnum=a.attnum
 union all select jsonb_build_array('policy',r.relname,p.polname,p.polcmd,p.polpermissive,
 array(select case when n=0 then 'public' else n::regrole::text end from unnest(p.polroles) n order by 1),
 pg_get_expr(p.polqual,r.oid),pg_get_expr(p.polwithcheck,r.oid)) from rel r join pg_policy p on p.polrelid=r.oid
 union all select jsonb_build_array('index',r.relname,pg_get_indexdef(i.indexrelid),i.indisvalid)
 from rel r join pg_index i on i.indrelid=r.oid
 union all select jsonb_build_array('constraint',r.relname,c.conname,pg_get_constraintdef(c.oid),c.convalidated)
 from rel r join pg_constraint c on c.conrelid=r.oid
 union all select jsonb_build_array('trigger',r.relname,pg_get_triggerdef(t.oid),t.tgenabled)
 from rel r join pg_trigger t on t.tgrelid=r.oid and not t.tgisinternal
 union all select jsonb_build_array('fn',p.proname,p.proowner::regrole::text,p.proacl,pg_get_functiondef(p.oid),
 has_function_privilege('authenticated',p.oid,'execute'),has_function_privilege('anon',p.oid,'execute'),
 has_function_privilege('service_role',p.oid,'execute'))
 from pg_proc p where p.pronamespace='tongs'::regnamespace and p.proname in
 ('visual_group_context','decide_visual_group','repair_missing_asset_metadata','current_request_is_admitted',
 'require_account_admission','has_workspace_role','resolve_canonical_asset_authority')
)
select encode(sha256(convert_to(string_agg(v::text,chr(10) order by v::text collate "C"),'UTF8')),'hex') as delivery from rows;
