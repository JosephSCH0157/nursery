-- Exact function definitions and privilege arrays observed on both sides.
with expected(name, prior, successor, grants) as (values
  ('acknowledge_hammer_editorial_authority', '81cc9b5cc4a2d5e8c2c96f858886f87113fe87851574e5e50c3cf8f3a2096693',
   '81cc9b5cc4a2d5e8c2c96f858886f87113fe87851574e5e50c3cf8f3a2096693', '6517848c484bcb249056945f10da14673ac18bf9b93c911c4be0676468c7b5cc'),
  ('commit_hammer_history_epoch_head', 'd122c5c4ebfcb510936009359baebb10de3e6b8eec5d2bbaab2bb18e68f9b9b7',
   'd122c5c4ebfcb510936009359baebb10de3e6b8eec5d2bbaab2bb18e68f9b9b7', '6517848c484bcb249056945f10da14673ac18bf9b93c911c4be0676468c7b5cc'),
  ('commit_hammer_history_epoch_head_with_components', 'e6d9da96fe29b1a6a6ce789385cfc0f288d8a613156fd1f28cbff4a35ad84ff8',
   '1782f5d9ecbd1e4480081741ae1189c51e9cfc456028e9dedd142ea21f249203', '6517848c484bcb249056945f10da14673ac18bf9b93c911c4be0676468c7b5cc'),
  ('set_updated_at', '459191a15a928ead1e99bfc0a489d8637273d92ebaabe070b54bed07d06df1d5',
   '459191a15a928ead1e99bfc0a489d8637273d92ebaabe070b54bed07d06df1d5', '33f509b97ae9f17c55a9bf89fad73fe68a2a82280bceb8c64a1d303be506c773')
), actual as (
  select p.proname, p.proowner, encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') as body,
    encode(sha256(convert_to(p.proacl::text,'UTF8')),'hex') as grants
  from pg_proc p where p.pronamespace='tongs'::regnamespace and p.proname in (select name from expected)
), stage as (
  select exists(select from supabase_migrations.schema_migrations where version='20270101041326'
    and name='hammer_editorial_pointer_integrity' and cardinality(statements)>0
    and encode(sha256(convert_to(to_jsonb(statements)::text,'UTF8')),'hex')='b49ed9675a0cbb9a5b3ab4c907ab5680f91999e088662e36a9b9e1907498643a') as installed
)
select case when count(*)=4 and count(distinct a.proname)=4 and bool_and(a.proowner='postgres'::regrole
  and a.grants is not distinct from e.grants and a.body=case when s.installed then e.successor else e.prior end)
  then case when bool_and(s.installed) then '475' else '474' end else 'unexpected' end as hammer
from expected e join actual a on a.proname=e.name cross join stage s;
