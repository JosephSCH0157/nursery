-- Fixed projection for both isolated B1 and linked historical-v1.
with relations as (
 select c.* from pg_class c where c.relnamespace='tongs'::regnamespace
 and c.relkind in ('r','v','p') and (c.relname like 'henry\_%' escape '\' or c.relname in
 ('paid_execution_control_revisions','platform_owner_budget_scopes'))
), items(v) as (
 select jsonb_build_array('fn',p.proname,pg_get_function_identity_arguments(p.oid),p.proowner::regrole::text,
  p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'execute'),
  has_function_privilege('authenticated',p.oid,'execute'),has_function_privilege('service_role',p.oid,'execute'),
  pg_get_functiondef(p.oid)) from pg_proc p where pronamespace='tongs'::regnamespace and
  (proname like 'henry\_%' escape '\' or proname='_current_paid_execution_control')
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
, predicate as (
 select oid from pg_proc p where oid='tongs.current_request_is_admitted()'::regprocedure
 and proowner='postgres'::regrole and prosecdef and provolatile='s'
 and proconfig=array['search_path=pg_catalog']
 and encode(sha256(convert_to(pg_get_functiondef(oid),'UTF8')),'hex')='214bc5f12db103f3aa370470e68273022016ea8099ba46010b5cda68c0a333b9'
 and not has_function_privilege('anon',oid,'execute')
 and has_function_privilege('postgres',oid,'execute')
 and has_function_privilege('authenticated',oid,'execute')
 and has_function_privilege('service_role',oid,'execute')
 and (select array_agg(grantee::regrole::text order by grantee::regrole::text collate "C")
      from aclexplode(p.proacl) where privilege_type='EXECUTE' and not is_grantable and grantor=p.proowner)
      =array['authenticated','postgres','service_role'] and cardinality(proacl)=3
), admission as (
 select p.oid from pg_policy p join relations r on r.oid=p.polrelid
 where r.relname in ('henry_events','henry_message_state','henry_user_preferences')
 and p.polname='forge_account_admission_required_v1' and r.relowner='postgres'::regrole
 and r.relrowsecurity and not r.relforcerowsecurity and not p.polpermissive
 and has_table_privilege('authenticated',r.oid,'SELECT') and has_table_privilege('authenticated',r.oid,'INSERT')
 and has_table_privilege('authenticated',r.oid,'UPDATE') and has_table_privilege('authenticated',r.oid,'DELETE')
 and has_table_privilege('anon',r.oid,'SELECT')
 and not has_table_privilege('anon',r.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 and not has_table_privilege('authenticated',r.oid,'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 and not has_any_column_privilege('anon',r.oid,'INSERT,UPDATE,REFERENCES')
 and not has_any_column_privilege('authenticated',r.oid,'REFERENCES')
 and p.polroles=array['authenticated'::regrole::oid] and p.polcmd='*'
 and pg_get_expr(p.polqual,r.oid)='tongs.current_request_is_admitted()'
 and pg_get_expr(p.polwithcheck,r.oid)='tongs.current_request_is_admitted()'
 and (select count(*)=3 and count(*) filter(where d.refclassid='pg_proc'::regclass
     and d.refobjid=(select oid from predicate) and d.deptype='n')=2
     and count(*) filter(where d.refclassid='pg_class'::regclass and d.refobjid=r.oid and d.deptype='a')=1
     from pg_depend d where d.classid='pg_policy'::regclass and d.objid=p.oid)
)
select count(*)||':'||(select count(*) from predicate)||':'||(select count(*) from admission)||':'||
 encode(sha256(convert_to(string_agg(v::text,chr(10) order by v::text collate "C"),'UTF8')),'hex') as surface from items;
