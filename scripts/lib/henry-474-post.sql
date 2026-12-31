-- Exact installed identity, empty operator configuration and service-only RPCs.
with private_tables as (
 select * from pg_class where relnamespace='tongs'::regnamespace and relkind='r'
 and relname in ('henry_terms','henry_model_decisions','henry_model_versions')
), functions as (
 select * from pg_proc where pronamespace='tongs'::regnamespace
 and proname in ('henry_authorize','henry_finish_legacy','henry_finish','henry_gate','henry_settle','henry_guard_decision')
)
select (exists(select from supabase_migrations.schema_migrations where version='20261231164803'
  and name='henry_governed_model_configuration' and cardinality(statements)>0
  and encode(sha256(convert_to(to_jsonb(statements)::text,'UTF8')),'hex')='707cc910f7db275f406d447f493e1221dcf8ea97b64aa9a97d76f5c1c8a88de7')
 and not exists(select from tongs.henry_model_versions)
 and not exists(select from tongs.henry_model_decisions)
 and (select count(*)=3 and bool_and(relowner='postgres'::regrole and relrowsecurity and relforcerowsecurity)
      from private_tables)
 and not exists(select from pg_policy where polrelid in (select oid from private_tables))
 and not exists(select from private_tables t join pg_attribute a on a.attrelid=t.oid where a.attacl is not null)
 and not exists(select from private_tables t cross join lateral aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) x
     where x.grantee<>t.relowner)
 and (select count(*)=6 and bool_and(proowner='postgres'::regrole and prosecdef=(proname<>'henry_guard_decision')
     and proconfig=array['search_path=pg_catalog'] and proacl is not null) from functions)
 and not exists(select from functions f cross join lateral aclexplode(f.proacl) x
   where x.grantor<>f.proowner or x.is_grantable or (x.grantee<>f.proowner and
      (x.grantee<>'service_role'::regrole or f.proname not in ('henry_gate','henry_finish','henry_settle'))))
 and not exists(select from functions f cross join unnest(array['anon','authenticated','service_role']) r
   where has_function_privilege(r,f.oid,'execute') is distinct from
     (r='service_role' and f.proname in ('henry_gate','henry_finish','henry_settle')))
 and not exists(select from private_tables t cross join unnest(array['anon','authenticated','service_role']) r
   where has_table_privilege(r,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES,MAINTAIN')))::int as verified;
