-- Candidate-only projection. Include stored statements and every new effective
-- privilege. Independent of changes to unrelated catalog objects.
with rel as (
 select * from pg_class where relnamespace='tongs'::regnamespace
 and relname in ('hammer_import_transfers','hammer_picture_checkpoints','media_generations')
), rows(v) as (
 select jsonb_build_array('migration',version,name,to_jsonb(statements))
 from supabase_migrations.schema_migrations where version='20270101200200'
 union all select jsonb_build_array('table',relname,relowner::regrole::text,relrowsecurity,relforcerowsecurity,relacl)
 from rel
 union all select jsonb_build_array('column',r.relname,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),
 a.attnotnull,a.attacl,pg_get_expr(d.adbin,r.oid))
 from rel r join pg_attribute a on a.attrelid=r.oid and a.attnum>0 and not a.attisdropped
 left join pg_attrdef d on d.adrelid=r.oid and d.adnum=a.attnum
 union all select to_jsonb(p) from pg_policies p join rel r on r.relname=p.tablename where p.schemaname='tongs'
 union all select jsonb_build_array('index',r.relname,pg_get_indexdef(i.indexrelid),i.indisvalid)
 from rel r join pg_index i on i.indrelid=r.oid
 union all select jsonb_build_array('constraint',r.relname,c.conname,pg_get_constraintdef(c.oid),c.convalidated)
 from rel r join pg_constraint c on c.conrelid=r.oid
 union all select jsonb_build_array('trigger',r.relname,pg_get_triggerdef(t.oid),t.tgenabled)
 from pg_class r join pg_trigger t on t.tgrelid=r.oid and not t.tgisinternal
 where (r.relnamespace='storage'::regnamespace and t.tgname='forge_media_collision') or r.relnamespace='tongs'::regnamespace and (r.oid in(select oid from rel)
 or t.tgname in ('private_media_registration','hammer_import_transfer_proof','hammer_attempt_transition','hammer_operation_transition'))
 union all select jsonb_build_array('fn',p.proname,p.proowner::regrole::text,p.proacl,pg_get_functiondef(p.oid),
 has_function_privilege('authenticated',p.oid,'execute'),has_function_privilege('anon',p.oid,'execute'),
 has_function_privilege('service_role',p.oid,'execute'))
 from pg_proc p where p.pronamespace='tongs'::regnamespace and to_regclass('tongs.media_generations') is not null and p.proname in
 ('_guard_media_registration','resolve_media_generation','media_transition','_media_collision','_storage_capacity_usage','_supabase_capacity_usage','hammer_import_part','_hammer_check_transfer','hammer_picture_fence','_hammer_attempt_transition',
  '_hammer_operation_transition','commit_hammer_fenced_master')
)
select encode(sha256(convert_to(coalesce(string_agg(v::text,chr(10) order by v::text collate "C"),''),'UTF8')),'hex') as successor from rows;
