// Pure exact-subset compiler. Does not apply SQL or read accepted evidence.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {NATIVE_LUNA_FIXTURE,NATIVE_LUNA_FINANCIAL_RELATIONS,NATIVE_LUNA_IDENTITY_RELATIONS,NATIVE_LUNA_RUNTIME_GUARD_SQL,NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL} from './h444-er1-native-luna-fixture.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const lit=x=>"'"+String(x).replaceAll("'","''")+"'";
const hash=(x,n)=>assert.match(x??'',/^[a-f0-9]{64}$/,n);
export const NATIVE_INACTIVE_ROUTE_SOURCE=Object.freeze({candidate:NATIVE_LUNA_FIXTURE.canonicalSource,
 path:'supabase/tests/fixtures/canonical_owner_hearth_aggregate_policy_prerequisites.sql',bytes:14555,sha256:'664de0e24e943c562b565f55ff45b6a1757fe8e119ff3dfab706f53135257dfe',
 fragmentBytes:433,fragmentSha256:'94a00b0de7e4ef2429bbf476103da885780c654b7c17c419dc3ba0abaf500172',profile:'single-inactive-hearth-route-only-v1'});
export const NATIVE_INACTIVE_ROUTE_ROW=Object.freeze({route_code:'hearth.chat_completion',product_area:'hearth',provider_operation:'responses',maximum_input_units:128000,maximum_output_units:32000,maximum_attempts:3,requires_result_validation:true,requires_canonical_persistence:true,byo_supported:true,rollout_mode:'inactive',notes:'Includes bounded model-access fallback and structured script/research validation.'});
export function deriveNativeInactiveRouteInsert(bytes){
 assert.ok(Buffer.isBuffer(bytes)&&bytes.length===NATIVE_INACTIVE_ROUTE_SOURCE.bytes);assert.equal(sha(bytes),NATIVE_INACTIVE_ROUTE_SOURCE.sha256,'exact_frozen_full_fixture_source');
 const text=bytes.toString('utf8'),start=text.indexOf('insert into tongs.openai_text_route_policies('),end=text.indexOf('\n);',start)+4;
 assert.ok(start>=0&&end>start);assert.equal(text.indexOf('insert into tongs.openai_text_route_policies(',start+1),-1,'unique_exact_subset');
 const sql=text.slice(start,end);assert.equal(Buffer.byteLength(sql),433);assert.equal(sha(sql),NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256,'verbatim_inactive_route_subset');return sql;
}
const fingerprint=`(${NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL})`;
export const NATIVE_INACTIVE_ROUTE_STATE_SQL=`select jsonb_build_object('routeRows',(select coalesce(jsonb_agg(to_jsonb(r) order by route_code),'[]'::jsonb) from tongs.openai_text_route_policies r),'financialFingerprintSha256',(select * from ${fingerprint} fp));`;
export function compileNativeInactiveRouteFixture(sourceBytes,binding,now=Date.now()){
 const fragment=deriveNativeInactiveRouteInsert(sourceBytes);
 assert.equal(binding.candidate,NATIVE_INACTIVE_ROUTE_SOURCE.candidate);assert.equal(binding.ownerAuthorizationReference,'owner-20261213-h444-er1-native-proof-stage');
 assert.match(binding.operationId??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);assert.match(binding.target?.containerId??'',/^[a-f0-9]{64}$/);
 assert.equal(binding.target.name,'forge-h444-er1-2205f33d-native-'+binding.operationId.replaceAll('-','').slice(0,8)+'-db');assert.equal(binding.target.database,'postgres');assert.match(binding.target.systemIdentifier??'',/^[0-9]{1,20}$/);
 assert.equal(binding.operator,'root-native-operator');assert.equal(binding.reviewer,'independent-native-reviewer');
 for(const key of ['sourceReviewSha256','prefixIndependentReviewSha256','prefixStateReceiptSha256','prefixFinancialFingerprintSha256'])hash(binding[key],key);
 const start=Date.parse(binding.window?.notBefore),cutoff=Date.parse(binding.window?.dispatchBefore),end=Date.parse(binding.window?.expiresAt);
 assert.ok([start,cutoff,end,now].every(Number.isFinite)&&now>=start&&now<cutoff&&cutoff>start&&cutoff-start<=25*60000&&end-start<=30*60000&&end-cutoff>=5*60000,'bounded_exact_target_window');
 assert.ok(!NATIVE_LUNA_FINANCIAL_RELATIONS.includes('openai_text_route_policies'),'route_is_separate_from_55_protected_financial_relations');
 const noFinancial=NATIVE_LUNA_FINANCIAL_RELATIONS.filter(n=>n!=='financial_runtime_environment_revisions').map(n=>`exists(select 1 from tongs.${n})`).join(' OR ');
 const identities=NATIVE_LUNA_IDENTITY_RELATIONS.map(n=>`exists(select 1 from ${n})`).join(' OR ');
 const sql=`SET statement_timeout='15s';SET lock_timeout='2s';SET idle_in_transaction_session_timeout='15s';SET transaction_timeout='30s';
BEGIN;
DO $inactive_route_guard$ BEGIN
 IF current_user<>'postgres' OR current_database()<>'postgres' OR (select system_identifier::text from pg_catalog.pg_control_system())<>${lit(binding.target.systemIdentifier)}
 OR clock_timestamp()<${lit(binding.window.notBefore)}::timestamptz OR clock_timestamp()>=${lit(binding.window.dispatchBefore)}::timestamptz
 OR (select count(*) from forge_meta.database_lineage)<>1 OR (select lineage from forge_meta.database_lineage where singleton) is distinct from 'baseline-v1'
 OR (select count(*) from supabase_migrations.schema_migrations)<>24 OR (select max(version) from supabase_migrations.schema_migrations)<>'20261104071802'
 OR (select encode(extensions.digest(convert_to(string_agg(version,E'\\n' order by version),'UTF8'),'sha256'),'hex') from supabase_migrations.schema_migrations)<>${lit(NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256)}
 THEN RAISE EXCEPTION 'Exact reviewed B1 prefix target/window required' USING ERRCODE='42501';END IF;
 IF ${identities} OR ${noFinancial} OR exists(select 1 from tongs.openai_text_route_policies)
 OR to_regclass('pg_temp.h444_er1_inactive_route_receipt') is not null THEN RAISE EXCEPTION 'Exact inert predecessor required' USING ERRCODE='23514';END IF;
END $inactive_route_guard$;
${NATIVE_LUNA_RUNTIME_GUARD_SQL}
CREATE TEMP TABLE h444_er1_inactive_route_receipt(before_hash text,body jsonb) ON COMMIT PRESERVE ROWS;
REVOKE ALL ON TABLE h444_er1_inactive_route_receipt FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO h444_er1_inactive_route_receipt(before_hash) SELECT * FROM ${fingerprint} fp;
DO $inactive_route_before$ BEGIN IF (select before_hash from h444_er1_inactive_route_receipt)<>${lit(binding.prefixFinancialFingerprintSha256)} THEN RAISE EXCEPTION 'Observed financial prefix changed' USING ERRCODE='23514';END IF;END $inactive_route_before$;
${fragment}
DO $inactive_route_after$ DECLARE after_hash text;route_row jsonb;BEGIN
 SELECT * INTO after_hash FROM ${fingerprint} fp;
 SELECT to_jsonb(r) INTO route_row FROM tongs.openai_text_route_policies r WHERE route_code='hearth.chat_completion';
 IF (select count(*) from tongs.openai_text_route_policies)<>1 OR (route_row-'created_at') IS DISTINCT FROM ${lit(JSON.stringify(NATIVE_INACTIVE_ROUTE_ROW))}::jsonb
 OR route_row->>'created_at' is null OR after_hash IS DISTINCT FROM (select before_hash from h444_er1_inactive_route_receipt)
 THEN RAISE EXCEPTION 'Inactive route or protected financial preservation failed' USING ERRCODE='23514';END IF;
 UPDATE h444_er1_inactive_route_receipt SET body=jsonb_build_object('schema','forge.h444-er1-native-inactive-route-receipt.v1',
 'operationId',${lit(binding.operationId)},'candidate',${lit(binding.candidate)},'systemIdentifier',${lit(binding.target.systemIdentifier)},
 'target',jsonb_build_object('containerId',${lit(binding.target.containerId)},'name',${lit(binding.target.name)},'database',current_database(),'systemIdentifier',(select system_identifier::text from pg_catalog.pg_control_system())),
 'sourceReviewSha256',${lit(binding.sourceReviewSha256)},'prefixIndependentReviewSha256',${lit(binding.prefixIndependentReviewSha256)},'prefixStateReceiptSha256',${lit(binding.prefixStateReceiptSha256)},
 'sourceSha256',${lit(NATIVE_INACTIVE_ROUTE_SOURCE.sha256)},'fragmentSha256',${lit(NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256)},
 'routeRow',route_row,'beforeFinancialSha256',before_hash,'afterFinancialSha256',after_hash,
 'scope','one-verbatim-inactive-route-subset','fullCanonicalFixtureApplied',false,'financialActivation',false,'authenticEvidence',false,'certified',false);
END $inactive_route_after$;
COMMIT;
SELECT body||jsonb_build_object('postCommitObserved',true) FROM h444_er1_inactive_route_receipt;
DROP TABLE h444_er1_inactive_route_receipt;
RESET statement_timeout;RESET lock_timeout;RESET idle_in_transaction_session_timeout;RESET transaction_timeout;
`;
 return {schema:'forge.h444-er1-native-inactive-route-invocation.v1',sql,sqlSha256:sha(sql),source:NATIVE_INACTIVE_ROUTE_SOURCE,
 scope:'one-verbatim-inactive-route-subset',fullCanonicalFixtureApplied:false,financialActivation:false,authenticEvidence:false,certified:false};
}
export function validateNativeInactiveRouteReceipt(value,binding){
 assert.equal(value?.schema,'forge.h444-er1-native-inactive-route-receipt.v1');
 for(const key of ['operationId','candidate','sourceReviewSha256','prefixIndependentReviewSha256','prefixStateReceiptSha256'])assert.equal(value[key],binding[key],key);
 assert.equal(value.systemIdentifier,binding.target.systemIdentifier);assert.equal(value.sourceSha256,NATIVE_INACTIVE_ROUTE_SOURCE.sha256);assert.equal(value.fragmentSha256,NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256);
 assert.deepEqual(value.target,binding.target);assert.equal(value.postCommitObserved,true);
 assert.equal(value.beforeFinancialSha256,binding.prefixFinancialFingerprintSha256);assert.equal(value.afterFinancialSha256,value.beforeFinancialSha256);
 assert.ok(value.routeRow&&Number.isFinite(Date.parse(value.routeRow.created_at)));const {created_at,...row}=value.routeRow;assert.deepEqual(row,NATIVE_INACTIVE_ROUTE_ROW);assert.equal(typeof created_at,'string');
 assert.equal(value.scope,'one-verbatim-inactive-route-subset');for(const key of ['fullCanonicalFixtureApplied','financialActivation','authenticEvidence','certified'])assert.equal(value[key],false);
 return {routeInactive:true,protected55Unchanged:true,fullCanonicalFixtureApplied:false,financialActivation:false,certified:false};
}
