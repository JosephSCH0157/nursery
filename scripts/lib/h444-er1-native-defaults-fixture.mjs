// Pure task-owned recovery-default fixture compiler/receipt validator.
// No filesystem, process, credential, SQL or resource execution occurs here.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {NATIVE_LUNA_TAIL_GUARD_SQL} from './h444-er1-native-luna-fixture.mjs';

export const NATIVE_RECOVERY_DEFAULTS_SCOPE='recovery-draft-creation-only';
export const NATIVE_RECOVERY_DEFAULTS_SCHEMAS=Object.freeze(['tongs','forge_meta']);
export const NATIVE_RECOVERY_DEFAULTS_ROLES=Object.freeze(['anon','authenticated','service_role']);
export const NATIVE_EXISTING_ACL_INVENTORY=Object.freeze(['pg_class.relacl/owner/RLS','pg_attribute.attacl','pg_proc.proacl/owner/security/config',
  'pg_namespace.nspacl/owner','pg_type.typacl/owner','pg_policy.roles/definition']);
const candidate='2205f33d080581bea019728b64e63358b2a769f3';
const sha=value=>createHash('sha256').update(value).digest('hex');
const lit=value=>"'"+String(value).replaceAll("'","''")+"'";
const digest=(value,name)=>assert.match(value??'',/^[a-f0-9]{64}$/,name);
const exact=(value,keys,name)=>{
  assert.ok(value&&Object.getPrototypeOf(value)===Object.prototype,name);
  assert.deepEqual(Reflect.ownKeys(value).sort(),[...keys].sort(),name);
  for(const key of keys)assert.ok('value' in Object.getOwnPropertyDescriptor(value,key),name+'_data_properties');
};
function checkBinding(binding,now){
  exact(binding,['candidate','operationId','target','sourceReviewSha256','historyVersionsSha256','window'],'closed_recovery_defaults_binding');
  assert.equal(binding.candidate,candidate);
  assert.match(binding.operationId??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  exact(binding.target,['containerId','name','systemIdentifier','database'],'closed_recovery_defaults_target');
  assert.match(binding.target.containerId??'',/^[a-f0-9]{64}$/);
  assert.equal(binding.target.name,'forge-h444-er1-2205f33d-native-'+binding.operationId.replaceAll('-','').slice(0,8)+'-db');
  assert.match(binding.target.systemIdentifier??'',/^[0-9]{1,20}$/);assert.equal(binding.target.database,'postgres');
  digest(binding.sourceReviewSha256,'reviewed_defaults_source');digest(binding.historyVersionsSha256,'reviewed_defaults_membership');
  exact(binding.window,['notBefore','dispatchBefore','expiresAt'],'closed_recovery_defaults_window');
  const start=Date.parse(binding.window.notBefore),cutoff=Date.parse(binding.window.dispatchBefore),end=Date.parse(binding.window.expiresAt);
  assert.ok([start,cutoff,end].every(Number.isFinite)&&cutoff>start&&cutoff-start<=25*60000&&end-start<=30*60000&&end-cutoff>=5*60000,'bounded_defaults_window');
  if(now!==undefined)assert.ok(Number.isFinite(now)&&now>=start&&now<cutoff,'defaults_dispatch_closed');
}
// Includes existing relation/function/type/schema/policy authority. Probe
// objects are dropped before the after-snapshot. The private temp carrier is
// created before BOTH snapshots, so its own metadata is identical in each.
export const NATIVE_EXISTING_ACL_FINGERPRINT_SQL=`with object_acl as (
 select 'relation' kind,c.oid::text object_id,jsonb_build_array(c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity) authority from pg_catalog.pg_class c
 union all select 'column',a.attrelid::text||'.'||a.attnum::text,jsonb_build_array(a.attacl) from pg_catalog.pg_attribute a where a.attnum>0
 union all select 'function',p.oid::text,jsonb_build_array(p.proowner,p.proacl,p.prosecdef,p.proconfig) from pg_catalog.pg_proc p
 union all select 'namespace',n.oid::text,jsonb_build_array(n.nspowner,n.nspacl) from pg_catalog.pg_namespace n
 union all select 'type',t.oid::text,jsonb_build_array(t.typowner,t.typacl) from pg_catalog.pg_type t
 union all select 'policy',p.oid::text,jsonb_build_array(p.polrelid,p.polroles,p.polcmd,p.polpermissive,p.polqual::text,p.polwithcheck::text) from pg_catalog.pg_policy p
) select encode(extensions.digest(convert_to(coalesce(jsonb_agg(jsonb_build_array(kind,object_id,authority) order by kind,object_id),'[]'::jsonb)::text,'UTF8'),'sha256'),'hex') from object_acl`;
const defaultAclSql=`select coalesce(jsonb_agg(jsonb_build_object('role',pg_get_userbyid(d.defaclrole),'schema',coalesce(n.nspname,'GLOBAL'),'kind',d.defaclobjtype,
 'acl',(select coalesce(jsonb_agg(jsonb_build_object('grantee',case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type,a.grantor),'[]'::jsonb) from aclexplode(d.defaclacl) a)) order by d.defaclnamespace,d.defaclobjtype),'[]'::jsonb)
 from pg_catalog.pg_default_acl d left join pg_catalog.pg_namespace n on n.oid=d.defaclnamespace
 where d.defaclrole='postgres'::regrole and d.defaclobjtype in('r','S','f') and (d.defaclnamespace=0 or n.nspname in('tongs','forge_meta'))`;

export function compileNativeRecoveryDefaultsFixture(binding,now=Date.now()){
  checkBinding(binding,now);
  const stem='h444_er1_defaults_'+binding.operationId.replaceAll('-','').slice(0,20);
  const names={table:stem+'_table',sequence:stem+'_sequence',function:stem+'_function',receipt:stem+'_receipt'};
  const revoke=[];
  for(const scope of ['',...NATIVE_RECOVERY_DEFAULTS_SCHEMAS.map(name=>' IN SCHEMA '+name)])for(const kind of ['TABLES','SEQUENCES','FUNCTIONS'])
    revoke.push(`ALTER DEFAULT PRIVILEGES FOR ROLE postgres${scope} REVOKE ALL ON ${kind} FROM PUBLIC,anon,authenticated,service_role;`);
  const create=[],drop=[];
  for(const schema of NATIVE_RECOVERY_DEFAULTS_SCHEMAS){
    create.push(`IF to_regclass('${schema}.${names.table}') IS NOT NULL OR to_regclass('${schema}.${names.sequence}') IS NOT NULL OR to_regprocedure('${schema}.${names.function}()') IS NOT NULL THEN RAISE EXCEPTION 'Recovery-default probe already exists' USING ERRCODE='23505';END IF;
CREATE TABLE ${schema}.${names.table}(value integer);
CREATE SEQUENCE ${schema}.${names.sequence};
CREATE FUNCTION ${schema}.${names.function}() RETURNS boolean LANGUAGE sql AS 'select true';`);
    drop.push(`DROP FUNCTION ${schema}.${names.function}();DROP SEQUENCE ${schema}.${names.sequence};DROP TABLE ${schema}.${names.table};`);
  }
  const ordinary=kind=>`jsonb_build_object(${NATIVE_RECOVERY_DEFAULTS_ROLES.map(role=>`${lit(role)},${kind==='function'?`has_function_privilege(${lit(role)},oid,'EXECUTE')`:kind==='sequence'?`has_sequence_privilege(${lit(role)},oid,'USAGE,SELECT,UPDATE')`:`has_table_privilege(${lit(role)},oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')`}`).join(',')})`;
  const acl=`(select coalesce(jsonb_agg(jsonb_build_object('grantee',case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type),'[]'::jsonb) from aclexplode(effective_acl) a)`;
  const probeSql=`with probes as (
 select n.nspname schema_name,case when c.relkind='S' then 'sequence' else 'table' end object_kind,c.relname object_name,c.oid,c.relowner owner,
 coalesce(c.relacl,acldefault(case when c.relkind='S' then 'S'::"char" else 'r'::"char" end,c.relowner)) effective_acl
 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('tongs','forge_meta') and c.relname in(${lit(names.table)},${lit(names.sequence)})
 union all select n.nspname,'function',p.proname,p.oid,p.proowner,coalesce(p.proacl,acldefault('f',p.proowner)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('tongs','forge_meta') and p.proname=${lit(names.function)} and p.pronargs=0
) select coalesce(jsonb_agg(jsonb_build_object('schema',schema_name,'kind',object_kind,'name',object_name,'owner',pg_get_userbyid(owner),
 'acl',${acl},'publicPrivilege',exists(select 1 from aclexplode(effective_acl) a where a.grantee=0),
 'ordinaryPrivileges',case when object_kind='function' then ${ordinary('function')} when object_kind='sequence' then ${ordinary('sequence')} else ${ordinary('table')} end) order by schema_name,object_kind),'[]'::jsonb) from probes`;
  const sql=`BEGIN;
SET LOCAL statement_timeout='15s';SET LOCAL lock_timeout='2s';SET LOCAL idle_in_transaction_session_timeout='15s';SET LOCAL transaction_timeout='30s';
DO $native_defaults_target$ DECLARE versions text;BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' OR current_database()<>'postgres'
 OR (select system_identifier::text from pg_catalog.pg_control_system())<>${lit(binding.target.systemIdentifier)}
 OR clock_timestamp()<${lit(binding.window.notBefore)}::timestamptz OR clock_timestamp()>=${lit(binding.window.dispatchBefore)}::timestamptz
 OR pg_my_temp_schema()<>0 THEN RAISE EXCEPTION 'Exact fresh recovery-default session/target/window required' USING ERRCODE='42501';END IF;
 SELECT string_agg(version,E'\\n' order by version) INTO versions FROM supabase_migrations.schema_migrations;
 IF encode(extensions.digest(convert_to(versions,'UTF8'),'sha256'),'hex')<>${lit(binding.historyVersionsSha256)} THEN RAISE EXCEPTION 'Recovery-default membership changed' USING ERRCODE='23514';END IF;
END $native_defaults_target$;
${NATIVE_LUNA_TAIL_GUARD_SQL}
CREATE TEMP TABLE ${names.receipt}(payload jsonb NOT NULL) ON COMMIT PRESERVE ROWS;
REVOKE ALL ON TABLE pg_temp.${names.receipt} FROM PUBLIC,anon,authenticated,service_role;
DO $native_recovery_defaults$ DECLARE before_acl text;after_acl text;before_defaults jsonb;after_defaults jsonb;probes jsonb;
BEGIN
 EXECUTE ${lit(NATIVE_EXISTING_ACL_FINGERPRINT_SQL)} INTO before_acl;
 EXECUTE ${lit(defaultAclSql)} INTO before_defaults;
 ${revoke.join('\n ')}
 ${create.join('\n ')}
 EXECUTE ${lit(probeSql)} INTO probes;
 IF jsonb_array_length(probes)<>6 OR EXISTS(select 1 from jsonb_array_elements(probes) p
 where p->>'owner'<>'postgres' or jsonb_array_length(p->'acl')=0 or (p->>'publicPrivilege')::boolean
 or exists(select 1 from jsonb_array_elements(p->'acl') a where a->>'grantee'<>'postgres')
 or p->'ordinaryPrivileges'<>'{"anon":false,"authenticated":false,"service_role":false}'::jsonb) THEN
 RAISE EXCEPTION 'Restrictive recovery defaults were not effective' USING ERRCODE='42501';END IF;
 ${drop.join('\n ')}
 EXECUTE ${lit(NATIVE_EXISTING_ACL_FINGERPRINT_SQL)} INTO after_acl;
 EXECUTE ${lit(defaultAclSql)} INTO after_defaults;
 IF before_acl IS DISTINCT FROM after_acl THEN RAISE EXCEPTION 'Existing object ACL authority changed' USING ERRCODE='23514';END IF;
 IF clock_timestamp()>=${lit(binding.window.dispatchBefore)}::timestamptz THEN RAISE EXCEPTION 'Recovery-default window expired' USING ERRCODE='42501';END IF;
 INSERT INTO pg_temp.${names.receipt} VALUES(jsonb_build_object(
 'schema','forge.h444-er1-native-recovery-defaults.v1','scope',${lit(NATIVE_RECOVERY_DEFAULTS_SCOPE)},'candidate',${lit(candidate)},
 'operationId',${lit(binding.operationId)},'containerId',${lit(binding.target.containerId)},'containerName',${lit(binding.target.name)},
 'systemIdentifier',(select system_identifier::text from pg_catalog.pg_control_system()),'database',current_database(),'creator',current_user,
 'sourceReviewSha256',${lit(binding.sourceReviewSha256)},'historyVersionsSha256',${lit(binding.historyVersionsSha256)},
 'ddlTransactionId',pg_current_xact_id()::text,'existingAclInventory',${lit(JSON.stringify(NATIVE_EXISTING_ACL_INVENTORY))}::jsonb,
 'existingAclBeforeSha256',before_acl,'existingAclAfterSha256',after_acl,
 'defaultAclBefore',before_defaults,'defaultAclAfter',after_defaults,'probes',probes,'probesDropped',true,
 'syntheticOnly',true,'baselineBootstrapCertified',false,'bothLanesCertified',false,'authenticRestoration',false,'certified',false));
END $native_recovery_defaults$;
COMMIT;
SELECT payload||jsonb_build_object('postCommitObserved',true) FROM pg_temp.${names.receipt};
DROP TABLE pg_temp.${names.receipt};
`;
  return {schema:'forge.h444-er1-native-recovery-defaults-recipe.v1',scope:NATIVE_RECOVERY_DEFAULTS_SCOPE,binding,sql,sqlSha256:sha(sql),probeNames:names,
    creator:'postgres',syntheticOnly:true,executionPerformed:false,baselineBootstrapCertified:false,bothLanesCertified:false,certified:false};
}

export function validateNativeRecoveryDefaultsReceipt(receipt,binding){
  checkBinding(binding);
  exact(receipt,['schema','scope','candidate','operationId','containerId','containerName','systemIdentifier','database','creator','sourceReviewSha256','historyVersionsSha256',
    'ddlTransactionId','existingAclInventory','existingAclBeforeSha256','existingAclAfterSha256','defaultAclBefore','defaultAclAfter','probes','probesDropped','syntheticOnly',
    'baselineBootstrapCertified','bothLanesCertified','authenticRestoration','certified','postCommitObserved'],'closed_recovery_defaults_receipt');
  assert.equal(receipt.schema,'forge.h444-er1-native-recovery-defaults.v1');assert.equal(receipt.scope,NATIVE_RECOVERY_DEFAULTS_SCOPE);assert.equal(receipt.candidate,candidate);
  for(const field of ['operationId','sourceReviewSha256','historyVersionsSha256'])assert.equal(receipt[field],binding[field],field+'_binding');
  for(const [field,value]of Object.entries({containerId:binding.target.containerId,containerName:binding.target.name,systemIdentifier:binding.target.systemIdentifier,database:'postgres',creator:'postgres'}))assert.equal(receipt[field],value,field+'_binding');
  assert.match(receipt.ddlTransactionId,/^[0-9]+$/);digest(receipt.existingAclBeforeSha256,'before_object_ACL');digest(receipt.existingAclAfterSha256,'after_object_ACL');assert.equal(receipt.existingAclAfterSha256,receipt.existingAclBeforeSha256,'existing_object_ACLs_must_be_unchanged');
  assert.deepEqual(receipt.existingAclInventory,NATIVE_EXISTING_ACL_INVENTORY,'explicit_existing_ACL_inventory');
  for(const field of ['probesDropped','syntheticOnly','postCommitObserved'])assert.equal(receipt[field],true);
  for(const field of ['baselineBootstrapCertified','bothLanesCertified','authenticRestoration','certified'])assert.equal(receipt[field],false);
  assert.ok(Array.isArray(receipt.defaultAclBefore)&&Array.isArray(receipt.defaultAclAfter),'actual_default_ACL_inventory');
  for(const row of receipt.defaultAclAfter){exact(row,['role','schema','kind','acl'],'default_ACL_row');assert.equal(row.role,'postgres');assert.ok(['GLOBAL',...NATIVE_RECOVERY_DEFAULTS_SCHEMAS].includes(row.schema));assert.ok(['r','S','f'].includes(row.kind));assert.ok(Array.isArray(row.acl));assert.ok(row.acl.every(entry=>entry.grantee==='postgres'),'non_owner_future_grant_forbidden');}
  assert.ok(receipt.defaultAclAfter.some(row=>row.schema==='GLOBAL'&&row.kind==='f'),'actual_global_PUBLIC_function_revoke_record_required');
  assert.ok(Array.isArray(receipt.probes)&&receipt.probes.length===6,'six_actual_effective_probes');
  const names=compileNativeRecoveryDefaultsFixture(binding,Date.parse(binding.window.notBefore)).probeNames,seen=new Set();
  for(const probe of receipt.probes){
    exact(probe,['schema','kind','name','owner','acl','publicPrivilege','ordinaryPrivileges'],'effective_default_probe');assert.ok(NATIVE_RECOVERY_DEFAULTS_SCHEMAS.includes(probe.schema));assert.ok(['table','sequence','function'].includes(probe.kind));
    const key=probe.schema+'.'+probe.kind;assert.ok(!seen.has(key),'duplicate_default_probe');seen.add(key);assert.equal(probe.name,names[probe.kind]);assert.equal(probe.owner,'postgres');
    assert.ok(Array.isArray(probe.acl)&&probe.acl.length>0&&probe.acl.every(entry=>entry.grantee==='postgres'),'PUBLIC_or_other_probe_grant_forbidden');
    assert.equal(probe.publicPrivilege,false,'universal_PUBLIC_access_forbidden');
    assert.deepEqual(probe.ordinaryPrivileges,{anon:false,authenticated:false,service_role:false},'effective_ordinary_privilege_forbidden');
  }
  return {scope:NATIVE_RECOVERY_DEFAULTS_SCOPE,creator:'postgres',schemas:[...NATIVE_RECOVERY_DEFAULTS_SCHEMAS],
    receiptSha256:sha(JSON.stringify(receipt)),existingAclSha256:receipt.existingAclBeforeSha256,defaultPrivilegeLane:'restrictive',
    syntheticOnly:true,baselineBootstrapCertified:false,bothLanesCertified:false,authenticRestoration:false,certified:false};
}
