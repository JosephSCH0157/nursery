// Pure SQL recipes for one reviewed, SYNTHETIC native diagnostic only.
// No process, filesystem, network, credential or database execution is imported.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const CANDIDATE='2205f33d080581bea019728b64e63358b2a769f3';
const lit=value=>"'"+String(value).replaceAll("'","''")+"'";
const hash=value=>createHash('sha256').update(value).digest('hex');
const uuid=value=>assert.match(value??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
const CLAIMS="begin;set local request.jwt.claims='{\"role\":\"service_role\"}';";
const GUC='forge.h444_native_probe_diagnostic';
const signatures=[
  '_storage_recovery_current_provider_profile()',
  '_storage_recovery_current_source_supported(storage.objects)',
  '_storage_recovery_user_metadata_allowed(tongs.storage_recovery_candidate_intents,jsonb,jsonb)',
  '_storage_recovery_probe_metadata_allowed(tongs.storage_recovery_candidate_intents,storage.objects,storage.objects)',
  '_storage_recovery_candidate_allowed(storage.objects,storage.objects)',
  '_storage_recovery_existing_key_insert_allowed(storage.objects)',
  '_consume_storage_recovery_candidate()','_guard_storage_quarantine()','guard_inspected_brand_object()',
].map(value=>'tongs.'+value);

// Mandatory adapter contract: execute scopeSql as postgres immediately before
// EACH Storage-login capture on the same already pinned target. Invoker captures
// check accessible session/database/window facts; they gain no private privileges.
export function buildNativeProbeDiagnostic(options){
  assert.ok(options&&Object.getPrototypeOf(options)===Object.prototype);
  assert.deepEqual(Object.keys(options).sort(),['attemptId','dispatchBefore','expiresAt','notBefore','objectId',
    'operationId','originalRollbackSql','planSha256','runId','systemIdentifier'].sort());
  const {operationId,attemptId,runId,objectId,systemIdentifier,notBefore,dispatchBefore,expiresAt,originalRollbackSql,planSha256}=options;
  for(const id of[operationId,attemptId,runId,objectId])uuid(id);
  assert.match(systemIdentifier??'',/^[0-9]{8,30}$/);
  assert.match(planSha256??'',/^[a-f0-9]{64}$/);
  const start=Date.parse(notBefore),cutoff=Date.parse(dispatchBefore),expiry=Date.parse(expiresAt);
  assert.ok([start,cutoff,expiry].every(Number.isFinite));
  assert.equal(cutoff-start,25*60000);assert.equal(expiry-start,30*60000);
  for(const value of[notBefore,dispatchBefore,expiresAt])assert.equal(new Date(Date.parse(value)).toISOString(),value);
  assert.ok(typeof originalRollbackSql==='string'&&originalRollbackSql.startsWith(CLAIMS)&&originalRollbackSql.endsWith('rollback;'));
  const update=originalRollbackSql.slice(CLAIMS.length,-'rollback;'.length);
  assert.ok(update.startsWith("update storage.objects set version='SYNTHETIC-PROVIDER-PROBE',metadata=jsonb_build_object("));
  assert.ok(update.endsWith(' where id='+lit(objectId)+';'));
  assert.equal([...update.matchAll(/;/g)].length,1,'one_closed_original_UPDATE_only');
  assert.ok(!update.includes('$capture$')&&!update.includes('/*')&&!update.includes('--')&&!update.includes('\0'),
    'reviewed_original_recipe_has_no_capture_delimiter_or_comments');
  assert.ok(update.length<16384);
  const token=operationId.replaceAll('-','').slice(0,24);
  const functionName='_h444_probe_diag_'+token,triggerName='000_h444_probe_diag_'+token;
  const triggerIdentifier='"'+triggerName+'"';
  const fn='forge_meta.'+functionName;
  const window=`clock_timestamp()>=${lit(notBefore)}::timestamptz and clock_timestamp()<${lit(dispatchBefore)}::timestamptz`;
  const marker=`exists(select 1 from forge_meta.h444_er1_native_fixture_target m where m.singleton
 and m.operation_id=${lit(operationId)}::uuid and m.attempt_id=${lit(attemptId)}::uuid
 and m.candidate=${lit(CANDIDATE)} and m.plan_sha256=${lit(planSha256)} and m.evidence_kind='SYNTHETIC_ONLY')`;
  const run=`tongs._storage_recovery_run_bound(${lit(runId)}::uuid)
 and exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=${lit(runId)}::uuid and f.phase='placement-open')
 and not exists(select 1 from tongs.storage_recovery_run_phases f where f.run_id=${lit(runId)}::uuid and f.phase in('candidate-staged','verified','closed'))
 and (select count(*) from tongs.storage_recovery_attempts a where a.run_id=${lit(runId)}::uuid)=1`;
  const boundary=`current_database()='postgres' and (select system_identifier::text from pg_catalog.pg_control_system())=${lit(systemIdentifier)}
 and ${marker} and (${run}) and (${window})`;
  const ownerBoundary=`if current_user<>'postgres' or not (${boundary}) then raise exception 'Synthetic diagnostic target boundary failed' using errcode='P0001';end if;`;
  const transaction="begin;set local statement_timeout='15s';set local lock_timeout='2s';set local idle_in_transaction_session_timeout='20s';";
  const scopeSql=`${transaction}\ndo $scope$ begin ${ownerBoundary} end $scope$;\nrollback;`;
  const capture=()=>`${CLAIMS}set local statement_timeout='15s';set local lock_timeout='2s';
do $capture$ declare state text; message text; detail text; error_context text; result jsonb; context_lines jsonb;
begin
 if session_user is distinct from 'supabase_storage_admin' or current_database()<>'postgres' or not (${window}) then
  raise exception 'Synthetic capture session/window boundary failed' using errcode='P0001';end if;
 perform pg_catalog.set_config(${lit(GUC)},'',true);
 begin
  ${update}
  result:=jsonb_build_object('outcome','UPDATE_DID_NOT_REJECT','sqlState',null,'message',null);
 exception when others then
  get stacked diagnostics state=RETURNED_SQLSTATE,message=MESSAGE_TEXT,detail=PG_EXCEPTION_DETAIL,error_context=PG_EXCEPTION_CONTEXT;
  select coalesce(jsonb_agg(left(c.line,300) order by c.ordinality),'[]'::jsonb) into context_lines
  from(select line,ordinality from regexp_split_to_table(coalesce(error_context,''),chr(10)) with ordinality c(line,ordinality)
   where line ~ '^PL/pgSQL function (tongs[.][a-zA-Z0-9_]+[(][a-zA-Z0-9_., ]*[)]|forge_meta[.]_h444_probe_diag_[a-f0-9]{24}[(][)]|inline_code_block) line [0-9]+ at [a-zA-Z ]+$'
   order by ordinality limit 16)c;
  result:=jsonb_build_object('outcome','UPDATE_REJECTED','sqlState',state,'message',left(message,300));
  result:=result||jsonb_build_object('contextFunctionLines',context_lines,'contextBytes',octet_length(coalesce(error_context,'')),
   'contextSha256',pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(error_context,''),'UTF8')),'hex'));
  if state='P0001' and message='FORGE_H444_NATIVE_BEFORE_DIAGNOSTIC' then
   if octet_length(detail)>65536 then raise exception 'Diagnostic detail bound' using errcode='P0001';end if;
   result:=result||jsonb_build_object('beforeContext',detail::jsonb);
  else
   result:=result||jsonb_build_object('uncontrolledDetailBytes',octet_length(coalesce(detail,'')),
    'uncontrolledDetailSha256',pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(detail,''),'UTF8')),'hex'));
  end if;
 end;
 if octet_length(result::text)>65536 then raise exception 'Diagnostic JSON bound' using errcode='P0001';end if;
 perform pg_catalog.set_config(${lit(GUC)},result::text,true);
end $capture$;
select current_setting(${lit(GUC)})::jsonb;
rollback;`;
  const installSql=`${transaction}
do $scope$ begin ${ownerBoundary}
 if to_regprocedure(${lit(fn+'()')}) is not null or exists(select 1 from pg_trigger where tgrelid='storage.objects'::regclass and tgname=${lit(triggerName)}) then
  raise exception 'Diagnostic name already exists' using errcode='P0001';end if;
end $scope$;
create function ${fn}() returns trigger language plpgsql volatile security definer set search_path=pg_catalog as $$
declare i tongs.storage_recovery_candidate_intents; facts jsonb; candidate boolean; candidate_error text;
begin
 if tg_op<>'UPDATE' or tg_when<>'BEFORE' or tg_level<>'ROW' or tg_relid<>'storage.objects'::regclass
 or old.id is distinct from ${lit(objectId)}::uuid or new.id is distinct from ${lit(objectId)}::uuid
 or session_user<>'supabase_storage_admin' or not (${boundary}) then
  raise exception 'Synthetic BEFORE diagnostic boundary failed' using errcode='P0001';end if;
 select x.* into i from tongs.storage_recovery_candidate_intents x where x.run_id=${lit(runId)}::uuid and x.source_object_id=old.id;
 begin candidate:=tongs._storage_recovery_candidate_allowed(old,new);
 exception when others then get stacked diagnostics candidate_error=RETURNED_SQLSTATE;end;
 facts:=jsonb_build_object('schema','forge.h444-er1-native-before-probe-diagnostic.v1',
  'operationId',${lit(operationId)},'runId',${lit(runId)},'objectId',old.id,
  'sessionUser',session_user,'authRole',left(auth.role(),256),
  'storageSessionMatches',session_user='supabase_storage_admin','serviceRoleMatches',auth.role()='service_role',
  'currentProviderProfile',tongs._storage_recovery_current_provider_profile(),
  'oldCurrentSourceSupported',tongs._storage_recovery_current_source_supported(old),
  'newCurrentSourceSupported',tongs._storage_recovery_current_source_supported(new),
  'bucketVersioningStatus',(select b.versioning_status::text from storage.buckets b where b.id=old.bucket_id),
  'intentCount',(select count(*) from tongs.storage_recovery_candidate_intents x where x.run_id=${lit(runId)}::uuid and x.source_object_id=old.id),
  'runBound',tongs._storage_recovery_run_bound(${lit(runId)}::uuid),
  'phases',(select jsonb_agg(f.phase order by f.recorded_at) from tongs.storage_recovery_run_phases f where f.run_id=${lit(runId)}::uuid),
  'attemptCount',(select count(*) from tongs.storage_recovery_attempts a where a.run_id=${lit(runId)}::uuid),
  'oldDigestMatches',i.expected_old_object_sha256=encode(extensions.digest(convert_to(to_jsonb(old)::text,'UTF8'),'sha256'),'hex'),
  'sourceVersionMatches',i.source_version is not distinct from old.version,
  'intentWindowValid',clock_timestamp()>=i.valid_from and clock_timestamp()<=i.valid_until,
  'probeMetadataAllowed',tongs._storage_recovery_probe_metadata_allowed(i,old,new),
  'finalMetadataAllowed',tongs._storage_recovery_metadata_allowed(i,new.metadata),
  'userMetadataAllowed',tongs._storage_recovery_user_metadata_allowed(i,old.user_metadata,new.user_metadata),
  'newVersionNonempty',nullif(new.version,'') is not null,'versionChanged',new.version is distinct from old.version,
  'updatedAtUnchanged',new.updated_at is not distinct from old.updated_at,
  'updatedAtWithinIntentWindow',new.updated_at>=i.valid_from and new.updated_at<=i.valid_until,
  'candidateAllowed',candidate,'candidateErrorSqlState',candidate_error,
  'immutableChangedFields',(select coalesce(jsonb_agg(jsonb_build_object('field',o.key,'oldType',jsonb_typeof(o.value),'newType',jsonb_typeof(n.value),
    'oldSha256',encode(extensions.digest(convert_to(o.value::text,'UTF8'),'sha256'),'hex'),
    'newSha256',encode(extensions.digest(convert_to(n.value::text,'UTF8'),'sha256'),'hex')) order by o.key),'[]'::jsonb)
   from jsonb_each(to_jsonb(old)-array['version','metadata','updated_at','user_metadata']) o
   full join jsonb_each(to_jsonb(new)-array['version','metadata','updated_at','user_metadata']) n on n.key=o.key
   where o.value is distinct from n.value));
 if octet_length(facts::text)>60000 then raise exception 'BEFORE diagnostic JSON bound' using errcode='P0001';end if;
 raise exception 'FORGE_H444_NATIVE_BEFORE_DIAGNOSTIC' using errcode='P0001',detail=facts::text;
end$$;
alter function ${fn}() owner to postgres;
revoke all on function ${fn}() from public,anon,authenticated,service_role,supabase_storage_admin;
create trigger ${triggerIdentifier} before update on storage.objects for each row when(old.id=${lit(objectId)}::uuid) execute function ${fn}();
do $order$ begin
 if exists(select 1 from pg_trigger t where t.tgrelid='storage.objects'::regclass and t.tgenabled in('O','A')
  and (t.tgtype & 19)=19 and t.tgname collate "C"<${lit(triggerName)} collate "C") then
  raise exception 'Diagnostic is not first BEFORE UPDATE row trigger' using errcode='P0001';end if;
end $order$;
commit;`;
  const cleanupSql=`${transaction}
do $scope$ begin ${ownerBoundary} end $scope$;
drop trigger ${triggerIdentifier} on storage.objects;
drop function ${fn}();
commit;`;
  const catalogSql=`${transaction}
do $scope$ begin ${ownerBoundary}
 if (select count(*) from pg_attribute where attrelid='storage.objects'::regclass and attnum>0 and not attisdropped)>64
 or exists(select 1 from pg_attrdef where adrelid='storage.objects'::regclass and octet_length(pg_get_expr(adbin,adrelid))>8192) then
  raise exception 'Storage attribute diagnostic bound' using errcode='P0001';end if;
end $scope$;
select jsonb_agg(jsonb_build_object('position',a.attnum,'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
 'generated',a.attgenerated,'identity',a.attidentity,'notNull',a.attnotnull,
 'expression',pg_get_expr(d.adbin,d.adrelid),'expressionBytes',octet_length(pg_get_expr(d.adbin,d.adrelid))) order by a.attnum)
 from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
 where a.attrelid='storage.objects'::regclass and a.attnum>0 and not a.attisdropped;
rollback;`;
  const prototypeFingerprintSql=`select jsonb_build_object('count',count(*),'sha256',encode(extensions.digest(convert_to(jsonb_agg(jsonb_build_object(
 'signature',p.oid::regprocedure::text,'definition',pg_get_functiondef(p.oid),'owner',pg_get_userbyid(p.proowner),
 'acl',p.proacl,'config',p.proconfig,'securityDefiner',p.prosecdef,'volatility',p.provolatile) order by p.oid::regprocedure::text)::text,'UTF8'),'sha256'),'hex'))
 from pg_proc p where p.oid=any(array[${signatures.map(sig=>'to_regprocedure('+lit(sig)+')').join(',')}]);`;
  const absenceSql=`select jsonb_build_object('functions',(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='forge_meta' and p.proname=${lit(functionName)}),
 'triggers',(select count(*) from pg_trigger where tgrelid='storage.objects'::regclass and tgname=${lit(triggerName)}));`;
  return {schema:'forge.h444-er1-native-probe-diagnostic-recipes.v1',functionName,triggerName,originalProbeSqlSha256:hash(originalRollbackSql),
    originalUpdateSqlSha256:hash(update),originalUpdateSql:update,originalCaptureSql:capture(),beforeCaptureSql:capture(),installSql,cleanupSql,catalogSql,
    prototypeFingerprintSql,absenceSql,scopeSql,ownerScopeRequiredBeforeEachCapture:true,
    diagnosticOnly:true,requiresDeliberateHold:true,executionPerformed:false,certified:false};
}
