select (exists(select from supabase_migrations.schema_migrations where version='20261231091702' and name='henry_operating_authority')
 and not exists(select from tongs.henry_terms)
 and not exists(select from pg_attribute where attrelid='tongs.henry_terms'::regclass and attacl is not null)
 and (select count(*)=2 from pg_proc p where oid in (
   'tongs.henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean)'::regprocedure,
   'tongs.henry_finish(uuid,text,integer,integer,integer,boolean)'::regprocedure)
   and proowner='postgres'::regrole and prosecdef and proconfig=array['search_path=pg_catalog']
   and cardinality(proacl)=2 and (select array_agg(grantee::regrole::text order by grantee::regrole::text collate "C")
     from aclexplode(p.proacl) where privilege_type='EXECUTE' and not is_grantable and grantor=p.proowner)
     =array['postgres','service_role'])
 and exists(select from pg_class where oid='tongs.henry_terms'::regclass and relrowsecurity and relforcerowsecurity and relowner='postgres'::regrole)
 and not exists(select from pg_policies where schemaname='tongs' and tablename='henry_terms')
 and not exists(select from unnest(array['anon','authenticated','service_role']) r
   where has_table_privilege(r,'tongs.henry_terms','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES,MAINTAIN'))
 and not exists(select from unnest(array['anon','authenticated','service_role']) r
   cross join unnest(array['tongs.henry_authorize(uuid,uuid,uuid,text,uuid,uuid,text,text,boolean)',
     'tongs.henry_finish(uuid,text,integer,integer,integer,boolean)']) f
   where has_function_privilege(r,f,'execute') is distinct from (r='service_role')))::int as verified;
