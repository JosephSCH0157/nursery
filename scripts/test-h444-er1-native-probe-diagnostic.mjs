// Offline recipe contracts only. Native PostgreSQL observations remain required.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildNativeProbeDiagnostic} from './lib/h444-er1-native-probe-diagnostic.mjs';
import {buildNativeProviderProbeChecks} from './lib/h444-er1-native-execution.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const row={objectId:'eeee4444-1111-4111-8111-111111111111',bytes:Buffer.from('abc'),
  contentType:'application/octet-stream',key:'workspaces/synthetic/probe.bin',userMetadata:{kept:true}};
const original=buildNativeProviderProbeChecks(row,'eeee4444-2222-4222-8222-222222222222').rollback;
const context={operationId:'eeee4444-3333-4333-8333-333333333333',attemptId:'eeee4444-4444-4444-8444-444444444444',
  runId:'eeee4444-5555-4555-8555-555555555555',objectId:row.objectId,systemIdentifier:'7580000000000000000',
  planSha256:'a'.repeat(64),notBefore:'2026-12-14T11:00:00.000Z',dispatchBefore:'2026-12-14T11:25:00.000Z',
  expiresAt:'2026-12-14T11:30:00.000Z',originalRollbackSql:original};
const recipes=buildNativeProbeDiagnostic(context);

test('only exact typed target, plan, identities, original recipe and original windows are accepted',()=>{
  for(const change of [{unknown:true},{objectId:"x';drop table storage.objects;--"},{systemIdentifier:'host'},
    {planSha256:'unreviewed'},{dispatchBefore:'2026-12-14T11:26:00.000Z'},{expiresAt:'2026-12-14T11:31:00.000Z'},
    {notBefore:'2026-12-14 11:00:00Z'},{originalRollbackSql:original+'commit;'},{originalRollbackSql:original.replace('rollback;','select 1;rollback;')},
    {originalRollbackSql:original.replace(row.objectId,'eeee4444-9999-4999-8999-999999999999')},
    {originalRollbackSql:original.replace('kept','$capture$')},
    {originalRollbackSql:original.replace('kept','/*comment*/')},
    {originalRollbackSql:original.replace('kept','--comment')}]){
    assert.throws(()=>buildNativeProbeDiagnostic({...context,...change}));
  }
  assert.equal(recipes.diagnosticOnly,true);assert.equal(recipes.requiresDeliberateHold,true);
  assert.equal(recipes.ownerScopeRequiredBeforeEachCapture,true);
  assert.equal(recipes.executionPerformed,false);assert.equal(recipes.certified,false);
});

test('original first positive UPDATE bytes are preserved inside both rollback-only captures',()=>{
  const prefix="begin;set local request.jwt.claims='{\"role\":\"service_role\"}';";
  const update=original.slice(prefix.length,-'rollback;'.length);
  assert.equal(recipes.originalUpdateSql,update);
  assert.equal(recipes.originalProbeSqlSha256,sha(original));assert.equal(recipes.originalUpdateSqlSha256,sha(update));
  for(const sql of[recipes.originalCaptureSql,recipes.beforeCaptureSql]){
    assert.equal(sql.split(update).length,2);
    assert.ok(sql.startsWith(prefix));assert.ok(sql.endsWith('rollback;'));assert.doesNotMatch(sql,/\bcommit\b/i);
    assert.match(sql,/exception when others then\s*get stacked diagnostics state=RETURNED_SQLSTATE,message=MESSAGE_TEXT,detail=PG_EXCEPTION_DETAIL,error_context=PG_EXCEPTION_CONTEXT/);
    assert.match(sql,/session_user is distinct from 'supabase_storage_admin' or current_database\(\)<>'postgres'/);
    assert.ok(sql.indexOf('Synthetic capture session/window boundary failed')<sql.indexOf(update));
    assert.match(sql,/perform pg_catalog\.set_config\('forge\.h444_native_probe_diagnostic',result::text,true\)/);
    assert.ok(sql.indexOf("select current_setting('forge.h444_native_probe_diagnostic')::jsonb;")<sql.lastIndexOf('rollback;'));
  }
});

test('only the exact controlled diagnostic exception can carry structured BEFORE facts',()=>{
  assert.match(recipes.beforeCaptureSql,/state='P0001' and message='FORGE_H444_NATIVE_BEFORE_DIAGNOSTIC'/);
  assert.match(recipes.beforeCaptureSql,/octet_length\(detail\)>65536/);
  assert.match(recipes.beforeCaptureSql,/'beforeContext',detail::jsonb/);
  assert.match(recipes.beforeCaptureSql,/'uncontrolledDetailSha256'/);
  assert.match(recipes.beforeCaptureSql,/pg_catalog\.encode\(pg_catalog\.sha256\(pg_catalog\.convert_to/);
  assert.doesNotMatch(recipes.beforeCaptureSql,/extensions\./);
  assert.doesNotMatch(recipes.beforeCaptureSql,/'uncontrolledDetail',detail|'context',error_context|set_config\([^\n]*false/);
  assert.match(recipes.beforeCaptureSql,/'contextFunctionLines',context_lines,'contextBytes'/);
  assert.match(recipes.beforeCaptureSql,/where line ~ '\^PL\/pgSQL function/);
  assert.match(recipes.beforeCaptureSql,/order by ordinality limit 16/);
  assert.match(recipes.beforeCaptureSql,/octet_length\(result::text\)>65536/);
});

test('diagnostic DDL is exact-target scoped and creates one private new function and trigger',()=>{
  for(const sql of[recipes.scopeSql,recipes.installSql,recipes.catalogSql,recipes.cleanupSql]){
    for(const text of[context.operationId,context.attemptId,context.runId,context.systemIdentifier,context.planSha256,
      '2205f33d080581bea019728b64e63358b2a769f3',"m.evidence_kind='SYNTHETIC_ONLY'",
      "current_database()='postgres'","current_user<>'postgres'",'forge_meta.h444_er1_native_fixture_target',
      "f.phase='placement-open'","f.phase in('candidate-staged','verified','closed')",
      context.notBefore,context.dispatchBefore])assert.ok(sql.includes(text),text);
  }
  assert.match(recipes.installSql,/if to_regprocedure\('[^']+'\) is not null or exists/);
  assert.equal([...recipes.installSql.matchAll(/create function /g)].length,1);
  assert.equal([...recipes.installSql.matchAll(/create trigger /g)].length,1);
  assert.ok(recipes.installSql.includes('alter function forge_meta.'+recipes.functionName+'() owner to postgres;'));
  assert.ok(recipes.installSql.includes('revoke all on function forge_meta.'+recipes.functionName+'() from public,anon,authenticated,service_role,supabase_storage_admin;'));
  assert.match(recipes.installSql,/volatile security definer set search_path=pg_catalog as \$\$/);
  assert.doesNotMatch(recipes.installSql,/create or replace|grant\s+|alter function tongs\.|disable trigger|session_replication_role|drop /i);
});

test('BEFORE observer is first, filtered to one row, never returns a successful candidate',()=>{
  assert.ok(recipes.installSql.includes('for each row when(old.id='+'\''+row.objectId+'\'::uuid)'));
  assert.match(recipes.installSql,/tg_op<>'UPDATE' or tg_when<>'BEFORE' or tg_level<>'ROW' or tg_relid<>'storage\.objects'::regclass/);
  assert.ok(recipes.installSql.includes("old.id is distinct from '"+row.objectId+"'::uuid or new.id is distinct from '"+row.objectId+"'::uuid"));
  assert.match(recipes.installSql,/session_user<>'supabase_storage_admin'/);
  assert.match(recipes.installSql,/\(t\.tgtype & 19\)=19 and t\.tgname collate "C"</);
  assert.match(recipes.installSql,/Diagnostic is not first BEFORE UPDATE row trigger/);
  assert.ok(recipes.installSql.includes('create trigger "'+recipes.triggerName+'" before update'));
  assert.doesNotMatch(recipes.installSql,/create trigger 000_/);
  assert.match(recipes.installSql,/raise exception 'FORGE_H444_NATIVE_BEFORE_DIAGNOSTIC' using errcode='P0001',detail=facts::text;\s*end\$\$;/);
  assert.doesNotMatch(recipes.installSql,/return new|return old|insert into|update storage\.objects|delete from/i);
});

test('allowlisted facts explain each candidate component without erasing generated columns',()=>{
  for(const key of['sessionUser','authRole','storageSessionMatches','serviceRoleMatches','currentProviderProfile',
    'oldCurrentSourceSupported','newCurrentSourceSupported','bucketVersioningStatus','intentCount','runBound','phases','attemptCount',
    'oldDigestMatches','sourceVersionMatches','intentWindowValid','probeMetadataAllowed','finalMetadataAllowed','userMetadataAllowed',
    'newVersionNonempty','versionChanged','updatedAtUnchanged','updatedAtWithinIntentWindow','candidateAllowed','candidateErrorSqlState','immutableChangedFields']){
    assert.ok(recipes.installSql.includes("'"+key+"'"),key);
  }
  assert.match(recipes.installSql,/candidate:=tongs\._storage_recovery_candidate_allowed\(old,new\)/);
  assert.match(recipes.installSql,/to_jsonb\(old\)-array\['version','metadata','updated_at','user_metadata'\]/);
  assert.match(recipes.installSql,/to_jsonb\(new\)-array\['version','metadata','updated_at','user_metadata'\]/);
  assert.match(recipes.installSql,/where o\.value is distinct from n\.value/);
  assert.match(recipes.installSql,/'oldType',jsonb_typeof\(o\.value\),'newType',jsonb_typeof\(n\.value\)/);
  assert.doesNotMatch(recipes.installSql,/'oldValue'|'newValue'|array\[[^\]]*'path_tokens'/);
  assert.match(recipes.installSql,/octet_length\(facts::text\)>60000/);
});

test('actual attribute catalog retains generated, identity, type and exact expression metadata',()=>{
  for(const text of['a.attgenerated','a.attidentity','format_type(a.atttypid,a.atttypmod)','pg_get_expr(d.adbin,d.adrelid)',
    "a.attrelid='storage.objects'::regclass",'not a.attisdropped',"statement_timeout='15s'",'count(*)','>64','>8192']){
    assert.ok(recipes.catalogSql.includes(text),text);
  }
  assert.ok(recipes.catalogSql.endsWith('rollback;'));
});

test('cleanup drops only exact task observer names and separately proves absence',()=>{
  assert.equal([...recipes.cleanupSql.matchAll(/\bdrop /g)].length,2);
  assert.ok(recipes.cleanupSql.includes('drop trigger "'+recipes.triggerName+'" on storage.objects;'));
  assert.ok(recipes.cleanupSql.includes('drop function forge_meta.'+recipes.functionName+'();'));
  assert.doesNotMatch(recipes.cleanupSql,/cascade|if exists|drop schema|drop table|drop function tongs\./i);
  for(const name of[recipes.functionName,recipes.triggerName])assert.ok(recipes.absenceSql.includes(name));
  assert.match(recipes.absenceSql,/'functions'/);assert.match(recipes.absenceSql,/'triggers'/);
});

test('all nine prototype definitions, owners, execution settings and ACLs are committed without mutation',()=>{
  assert.equal([...recipes.prototypeFingerprintSql.matchAll(/to_regprocedure\(/g)].length,9);
  for(const name of['pg_get_functiondef','pg_get_userbyid','p.proacl','p.proconfig','p.prosecdef','p.provolatile']){
    assert.ok(recipes.prototypeFingerprintSql.includes(name),name);
  }
  assert.doesNotMatch(recipes.prototypeFingerprintSql,/grant|revoke|alter |create |drop /i);
  for(const[path,expected]of[
    ['docs/database/proposals/h444-er1-provider-compatibility-successor.draft.sql','70bab0b34ee3ecd89377c41a76095e240150d2f4ddf14668edf18cb301134446'],
    ['docs/database/proposals/h444-er1-provider-current-compatibility-successor.draft.sql','2b7f324b27429fb843b416d0ebb8307ac91663a9b61c9114f637e02c0ff8edac'],
  ])assert.equal(sha(readFileSync(path)),expected);
});

test('all generated dollar-quote bodies remain literal and recipes are deterministic',()=>{
  assert.equal([...recipes.installSql.matchAll(/as \$\$/g)].length,1);
  assert.equal([...recipes.installSql.matchAll(/^end\$\$;/gm)].length,1);
  assert.doesNotMatch(recipes.installSql,/as \$(?!\$)|end\$(?!\$);/);
  for(const tag of['scope','order'])assert.equal(recipes.installSql.split('$'+tag+'$').length,3);
  assert.equal(recipes.originalCaptureSql.split('$capture$').length,3);
  assert.deepEqual(buildNativeProbeDiagnostic(context),recipes);
});
