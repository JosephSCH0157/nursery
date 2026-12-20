// Generated catalog fixtures only. Pure SQL/validation; no IO or execution.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const CATALOG_LO_MAX_BYTES = 64 * 1024 ** 2;
export const CATALOG_LO_OWNER = 'supabase_admin';
export const CATALOG_LO_QUERY_SHA256 = '5827792020d43dd397c5700754c87bc5435d6aa838e12139f7a9ab04e4b3ffa1';
export const CATALOG_LO_WRAPPED_QUERY_SHA256 = 'c181d2191b2df048f822a2d98e32fbeb030f71ed12cfcfc8c88a04a922c92edd';
export const CATALOG_LO_DENIAL_ROLES = Object.freeze(['postgres', 'anon', 'authenticated', 'service_role', 'supabase_storage_admin']);
// PostgreSQL REL_17_6 src/include/catalog/pg_proc.dat; verified metadata only.
export const CATALOG_LO_BUILTINS = Object.freeze([
  {oid:964,name:'lo_unlink',argumentTypeOids:[26],resultTypeOid:23,source:'be_lo_unlink'},
  {oid:3457,name:'lo_from_bytea',argumentTypeOids:[26,17],resultTypeOid:26,source:'be_lo_from_bytea'},
  {oid:3459,name:'lo_get',argumentTypeOids:[26,20,23],resultTypeOid:17,source:'be_lo_get_fragment'},
  {oid:3460,name:'lo_put',argumentTypeOids:[26,20,17],resultTypeOid:2278,source:'be_lo_put'},
].map(value=>Object.freeze({...value,argumentTypeOids:Object.freeze(value.argumentTypeOids),namespace:'pg_catalog',language:'internal',securityDefiner:false,config:null})));
const stages = ['prefix26', 'final55'];
const fields = ['payload', 'source_bytes', 'source_sha256', 'source_rows', 'nonce', 'source_read_only', 'source_isolation', 'source_user', 'source_session_user', 'source_search_path', 'oid', 'stored_nonce', 'storage_read_only', 'storage_isolation', 'storage_user', 'storage_session_user', 'storage_search_path'];
const sha = value => createHash('sha256').update(value).digest('hex');
const exact = (value, names) => {assert.ok(value && Object.getPrototypeOf(value) === Object.prototype); assert.deepEqual(Object.keys(value).sort(), [...names].sort());};
const digest = value => assert.match(value ?? '', /^[a-f0-9]{64}$/);
const uuid = value => assert.match(value ?? '', /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
const oid = value => {assert.ok(Number.isSafeInteger(value) && value > 0 && value <= 4294967295, 'catalog_lo_oid'); return value;};
const stage = value => {assert.ok(stages.includes(value), 'catalog_lo_closed_stage'); return value;};
const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
const variable = (s, f, type = 'text') => `(:'forge_catalog_lo_${stage(s)}_${f}')::${type}`;
const oidSql = value => typeof value === 'number' ? `${oid(value)}::oid` : variable(stage(value), 'oid', 'oid');
const limits = "SET LOCAL statement_timeout='30s'; SET LOCAL lock_timeout='2s'; SET LOCAL idle_in_transaction_session_timeout='30s'; SET LOCAL transaction_timeout='60s'; SET LOCAL search_path=pg_catalog;";
const ownerContext = `current_user=${quote(CATALOG_LO_OWNER)} AND session_user=${quote(CATALOG_LO_OWNER)} AND current_setting('lo_compat_privileges')='off' AND current_setting('search_path')='pg_catalog'`;

export const CATALOG_LO_EFFECTIVE_ACL = Object.freeze(['SELECT', 'UPDATE'].map(privilege => Object.freeze({grantee: CATALOG_LO_OWNER, grantor: CATALOG_LO_OWNER, privilege, grantable: false})));

/** One bounded read; a max+1 result is rejected, never accepted as a snapshot. */
export function catalogLoSnapshotJsonSql(value) {
  const id = oidSql(value);
  return `(WITH scoped AS MATERIALIZED (SELECT oid,lomowner,lomacl FROM pg_catalog.pg_largeobject_metadata WHERE oid=${id}),
  body AS MATERIALIZED (SELECT oid,lomowner,lomacl,pg_catalog.lo_get(oid,0,${CATALOG_LO_MAX_BYTES + 1}) AS data FROM scoped)
  SELECT jsonb_build_object('kind','PRIVATE_GENERATED_PG_LO','oid',b.oid::bigint,'bytes',octet_length(b.data),
    'sha256',encode(sha256(b.data),'hex'),'owner',pg_get_userbyid(b.lomowner),'ownerOid',b.lomowner::bigint,
    'effectiveAcl',coalesce((SELECT jsonb_agg(jsonb_build_object('grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
      'grantor',pg_get_userbyid(a.grantor),'privilege',a.privilege_type,'grantable',a.is_grantable)
      ORDER BY a.grantee,a.grantor,a.privilege_type COLLATE "C",a.is_grantable)
      FROM pg_catalog.aclexplode(coalesce(b.lomacl,pg_catalog.acldefault('L',b.lomowner))) a),'[]'::jsonb),
    'loCompatPrivileges',current_setting('lo_compat_privileges')) FROM body b)`;
}

export function catalogLoRowsSql(value) {
  return `SELECT value->>'category' category,value->>'identity' identity,value->>'canonical' canonical
  FROM jsonb_array_elements(convert_from(pg_catalog.lo_get(${oidSql(value)},0,${CATALOG_LO_MAX_BYTES + 1}),'UTF8')::jsonb) value`;
}

export function catalogLoCapturePrefix(s, canonicalQuerySql) {
  stage(s); assert.equal(typeof canonicalQuerySql, 'string');
  assert.equal(sha(canonicalQuerySql), CATALOG_LO_WRAPPED_QUERY_SHA256, 'catalog_lo_unchanged_canonical_query');
  const v = (name, type) => variable(s, name, type);
  const name = field => `forge_catalog_lo_${s}_${field}`;
  const unset = names => names.map(f => `\\unset ${name(f)}`).join('\n');
  const sourceAliases = [
    `encode(data,'base64') AS ${name('payload')}`, `n AS ${name('source_bytes')}`,
    `h AS ${name('source_sha256')}`, `row_count AS ${name('source_rows')}`, `capture_nonce AS ${name('nonce')}`,
    `current_setting('transaction_read_only') AS ${name('source_read_only')}`,
    `current_setting('transaction_isolation') AS ${name('source_isolation')}`,
    `current_user AS ${name('source_user')}`, `session_user AS ${name('source_session_user')}`,
    `current_setting('search_path') AS ${name('source_search_path')}`,
  ];
  const sql = `\\if :{?${name('oid')}}
SELECT 1/0 AS generated_catalog_lo_stage_reuse_rejected;
\\endif
${unset(fields)}
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
${limits}
WITH payload AS MATERIALIZED (SELECT convert_to((${canonicalQuerySql})::text,'UTF8') AS data),
evidence AS MATERIALIZED (SELECT data,octet_length(data) n,encode(sha256(data),'hex') h,
  jsonb_array_length(convert_from(data,'UTF8')::jsonb) row_count,gen_random_uuid() capture_nonce FROM payload),
checked AS MATERIALIZED (SELECT *,1/(CASE WHEN n BETWEEN 1 AND ${CATALOG_LO_MAX_BYTES} AND row_count>0
  AND ${ownerContext} AND current_setting('transaction_read_only')='on'
  AND current_setting('transaction_isolation')='repeatable read' THEN 1 ELSE 0 END) admitted FROM evidence)
SELECT ${sourceAliases.join(',\n  ')} FROM checked WHERE admitted=1
\\gset
ROLLBACK;
BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE;
${limits}
WITH incoming AS MATERIALIZED (SELECT decode(${v('payload')},'base64') AS data),
checked AS MATERIALIZED (SELECT data,1/(CASE WHEN octet_length(data) BETWEEN 1 AND ${CATALOG_LO_MAX_BYTES}
  AND octet_length(data)=${v('source_bytes','bigint')} AND encode(sha256(data),'hex')=${v('source_sha256')}
  AND jsonb_array_length(convert_from(data,'UTF8')::jsonb)=${v('source_rows','bigint')}
  AND ${v('source_read_only')}='on' AND ${v('source_isolation')}='repeatable read'
  AND ${v('source_user')}=${quote(CATALOG_LO_OWNER)} AND ${v('source_session_user')}=${quote(CATALOG_LO_OWNER)}
  AND ${v('source_search_path')}='pg_catalog' AND ${v('nonce','uuid')} IS NOT NULL
  AND (SELECT count(*) FROM pg_catalog.pg_largeobject_metadata)=${s === 'prefix26' ? 0 : 1}
  AND ${ownerContext} AND current_setting('transaction_read_only')='off'
  AND current_setting('transaction_isolation')='read committed' THEN 1 ELSE 0 END) admitted FROM incoming)
SELECT pg_catalog.lo_from_bytea(0,data)::bigint AS ${name('oid')},${v('nonce')} AS ${name('stored_nonce')},
  current_setting('transaction_read_only') AS ${name('storage_read_only')},current_setting('transaction_isolation') AS ${name('storage_isolation')},
  current_user AS ${name('storage_user')},session_user AS ${name('storage_session_user')},current_setting('search_path') AS ${name('storage_search_path')}
FROM checked WHERE admitted=1
\\gset
COMMIT;
${unset(['payload'])}
`;
  const receiptFieldsSql = `'loCapture',jsonb_build_object('schema','forge.generated.catalog-lo-capture.v1','stage',${quote(s)},'nonce',${v('nonce')},
  'readOnly',jsonb_build_object('transactionReadOnly',${v('source_read_only')},'isolation',${v('source_isolation')},
    'currentUser',${v('source_user')},'sessionUser',${v('source_session_user')},'searchPath',${v('source_search_path')},
    'bytes',${v('source_bytes','bigint')},'sha256',${v('source_sha256')},'rowCount',${v('source_rows','bigint')}),
  'storage',jsonb_build_object('transactionReadOnly',${v('storage_read_only')},'isolation',${v('storage_isolation')},
    'currentUser',${v('storage_user')},'sessionUser',${v('storage_session_user')},'searchPath',${v('storage_search_path')},
    'oid',${v('oid','bigint')},'nonce',${v('stored_nonce')}))`;
  return {sql, oidSql: v('oid','oid'), receiptFieldsSql, clearSql: unset(fields)};
}

export function validateCatalogLoSnapshot(value) {
  exact(value, ['kind','oid','bytes','sha256','owner','ownerOid','effectiveAcl','loCompatPrivileges']);
  assert.equal(value.kind, 'PRIVATE_GENERATED_PG_LO'); oid(value.oid); oid(value.ownerOid);
  assert.ok(Number.isSafeInteger(value.bytes) && value.bytes > 0 && value.bytes <= CATALOG_LO_MAX_BYTES);
  digest(value.sha256); assert.equal(value.owner, CATALOG_LO_OWNER); assert.equal(value.loCompatPrivileges, 'off');
  assert.deepEqual(value.effectiveAcl, CATALOG_LO_EFFECTIVE_ACL, 'catalog_lo_owner_only_effective_acl'); return value;
}

export function validateCatalogLoCaptureReceipt(value, snapshot) {
  validateCatalogLoSnapshot(snapshot); exact(value, ['schema','stage','nonce','readOnly','storage']);
  assert.equal(value.schema, 'forge.generated.catalog-lo-capture.v1'); stage(value.stage); uuid(value.nonce);
  exact(value.readOnly, ['transactionReadOnly','isolation','currentUser','sessionUser','searchPath','bytes','sha256','rowCount']);
  exact(value.storage, ['transactionReadOnly','isolation','currentUser','sessionUser','searchPath','oid','nonce']);
  for (const part of [value.readOnly,value.storage]) {
    assert.equal(part.currentUser,CATALOG_LO_OWNER); assert.equal(part.sessionUser,CATALOG_LO_OWNER); assert.equal(part.searchPath,'pg_catalog');
  }
  assert.equal(value.readOnly.transactionReadOnly,'on'); assert.equal(value.readOnly.isolation,'repeatable read');
  assert.equal(value.storage.transactionReadOnly,'off'); assert.equal(value.storage.isolation,'read committed');
  assert.equal(value.readOnly.bytes,snapshot.bytes); assert.equal(value.readOnly.sha256,snapshot.sha256);
  assert.ok(Number.isSafeInteger(value.readOnly.rowCount) && value.readOnly.rowCount > 0);
  assert.equal(value.storage.oid,snapshot.oid); assert.equal(value.storage.nonce,value.nonce); return value;
}

export function catalogLoRoleAdmissionSql() {
  return `SELECT jsonb_build_object('schema','forge.generated.catalog-lo-role-admission.v1','owner',${quote(CATALOG_LO_OWNER)},
  'ownerOid',o.oid::bigint,'ownerSuperuser',o.rolsuper,'currentUser',current_user,'sessionUser',session_user,
  'loCompatPrivileges',current_setting('lo_compat_privileges'),'builtins',coalesce((SELECT jsonb_agg(jsonb_build_object(
    'oid',p.oid::bigint,'namespace',n.nspname,'name',p.proname,
    'argumentTypeOids',(SELECT jsonb_agg(a.typeid::bigint ORDER BY a.ordinal) FROM unnest(p.proargtypes) WITH ORDINALITY a(typeid,ordinal)),
    'resultTypeOid',p.prorettype::bigint,'language',l.lanname,'source',p.prosrc,'securityDefiner',p.prosecdef,'config',to_jsonb(p.proconfig))
    ORDER BY p.oid) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    JOIN pg_catalog.pg_language l ON l.oid=p.prolang WHERE p.oid IN (964,3457,3459,3460)),'[]'::jsonb),
  'roles',coalesce((SELECT jsonb_agg(jsonb_build_object(
    'role',r.rolname,'oid',r.oid::bigint,'superuser',r.rolsuper,'ownerMember',pg_has_role(r.oid,o.oid,'MEMBER'),
    'ownerInherited',pg_has_role(r.oid,o.oid,'USAGE')) ORDER BY r.rolname COLLATE "C") FROM pg_roles r WHERE r.oid<>o.oid),'[]'::jsonb))
FROM pg_roles o WHERE o.rolname=${quote(CATALOG_LO_OWNER)};`;
}

export function validateCatalogLoRoleAdmission(value) {
  exact(value, ['schema','owner','ownerOid','ownerSuperuser','currentUser','sessionUser','loCompatPrivileges','builtins','roles']);
  assert.equal(value.schema,'forge.generated.catalog-lo-role-admission.v1'); assert.equal(value.owner,CATALOG_LO_OWNER); oid(value.ownerOid);
  assert.equal(typeof value.ownerSuperuser,'boolean'); assert.equal(value.currentUser,CATALOG_LO_OWNER); assert.equal(value.sessionUser,CATALOG_LO_OWNER);
  assert.equal(value.loCompatPrivileges,'off'); assert.deepEqual(value.builtins,CATALOG_LO_BUILTINS,'catalog_lo_fixed_pg17_builtins');
  assert.ok(Array.isArray(value.roles) && value.roles.length>=5 && value.roles.length<=256);
  const names = new Set(), ids = new Set(); let prior = '';
  for (const row of value.roles) {
    exact(row,['role','oid','superuser','ownerMember','ownerInherited']); assert.match(row.role,/^[a-z_][a-z0-9_]{0,62}$/); oid(row.oid);
    assert.ok(row.role !== CATALOG_LO_OWNER && row.oid !== value.ownerOid && !names.has(row.role) && !ids.has(row.oid));
    assert.ok(row.role > prior,'catalog_lo_roles_c_order'); prior=row.role; names.add(row.role); ids.add(row.oid);
    assert.equal(row.superuser,false,'catalog_lo_nonowner_superuser'); assert.equal(row.ownerMember,false,'catalog_lo_nonowner_owner_membership'); assert.equal(row.ownerInherited,false,'catalog_lo_nonowner_owner_inheritance');
  }
  for (const name of CATALOG_LO_DENIAL_ROLES) assert.ok(names.has(name),'catalog_lo_required_denial_role'); return value;
}

export function catalogLoDenialSql(snapshot) {
  validateCatalogLoSnapshot(snapshot); const id=oid(snapshot.oid), name=role=>`forge_catalog_lo_denial_${role}`;
  const clear=CATALOG_LO_DENIAL_ROLES.map(r=>`\\unset ${name(r)}`).join('\n');
  return `${clear}\n` + CATALOG_LO_DENIAL_ROLES.map(role=>`BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE;
${limits}
SET LOCAL ROLE ${role};
DO $generated_lo_denial$ DECLARE denied_read boolean:=false; denied_write boolean:=false; BEGIN
  IF current_setting('transaction_read_only')<>'off' OR current_user<>${quote(role)} OR session_user<>${quote(CATALOG_LO_OWNER)} THEN RAISE EXCEPTION 'generated_lo_denial_context'; END IF;
  BEGIN PERFORM pg_catalog.lo_get(${id}::oid,0,1); EXCEPTION WHEN SQLSTATE '42501' THEN denied_read:=true; END;
  IF NOT denied_read THEN RAISE EXCEPTION 'generated_lo_read_not_denied'; END IF;
  BEGIN PERFORM pg_catalog.lo_put(${id}::oid,0,decode('00','hex')); EXCEPTION WHEN SQLSTATE '42501' THEN denied_write:=true; END;
  IF NOT denied_write THEN RAISE EXCEPTION 'generated_lo_write_not_denied'; END IF;
END $generated_lo_denial$;
SELECT jsonb_build_object('role',${quote(role)},'currentUser',current_user,'sessionUser',session_user,
  'transactionReadOnly',current_setting('transaction_read_only'),'readSqlstate','42501','writeSqlstate','42501') AS ${name(role)}
\\gset
ROLLBACK;`).join('\n') + `
SELECT jsonb_build_object('schema','forge.generated.catalog-lo-denials.v1','oid',${id}::bigint,'probes',jsonb_build_array(
  ${CATALOG_LO_DENIAL_ROLES.map(role=>`(:'${name(role)}')::jsonb`).join(',')}));
${clear}\n`;
}

export function validateCatalogLoDenials(value, snapshot) {
  validateCatalogLoSnapshot(snapshot); exact(value,['schema','oid','probes']); assert.equal(value.schema,'forge.generated.catalog-lo-denials.v1'); assert.equal(value.oid,snapshot.oid);
  assert.ok(Array.isArray(value.probes)); assert.equal(value.probes.length,5);
  value.probes.forEach((row,i)=>{exact(row,['role','currentUser','sessionUser','transactionReadOnly','readSqlstate','writeSqlstate']);
    assert.equal(row.role,CATALOG_LO_DENIAL_ROLES[i]); assert.equal(row.currentUser,row.role); assert.equal(row.sessionUser,CATALOG_LO_OWNER); assert.equal(row.transactionReadOnly,'off');
    assert.equal(row.readSqlstate,'42501'); assert.equal(row.writeSqlstate,'42501');}); return value;
}

const twoSnapshots = values => {
  assert.ok(Array.isArray(values) && values.length===2,'catalog_lo_exactly_two_snapshots'); values.forEach(validateCatalogLoSnapshot);
  assert.notEqual(values[0].oid,values[1].oid,'catalog_lo_distinct_snapshots'); assert.equal(values[0].ownerOid,values[1].ownerOid); return values;
};
export function catalogLoCleanupSql(snapshots) {
  twoSnapshots(snapshots); const ids=snapshots.map(x=>x.oid);
  return `BEGIN ISOLATION LEVEL REPEATABLE READ READ WRITE;
${limits}
DO $generated_lo_cleanup$ BEGIN
  IF NOT (${ownerContext}) OR current_setting('transaction_read_only')<>'off' THEN RAISE EXCEPTION 'generated_lo_cleanup_context'; END IF;
  ${snapshots.map(s=>`IF ${catalogLoSnapshotJsonSql(s.oid)} IS DISTINCT FROM ${quote(JSON.stringify(s))}::jsonb THEN RAISE EXCEPTION 'generated_lo_cleanup_identity_changed'; END IF;`).join('\n  ')}
  ${ids.map(id=>`IF pg_catalog.lo_unlink(${id}::oid)<>1 THEN RAISE EXCEPTION 'generated_lo_cleanup_failed'; END IF;`).join('\n  ')}
END $generated_lo_cleanup$;
COMMIT;
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
${limits}
SELECT jsonb_build_object('schema','forge.generated.catalog-lo-cleanup.v1','oids',jsonb_build_array(${ids.join(',')}),
  'currentUser',current_user,'sessionUser',session_user,'transactionReadOnly',current_setting('transaction_read_only'),
  'metadataAbsent',NOT EXISTS(SELECT FROM pg_catalog.pg_largeobject_metadata WHERE oid IN (${ids.join(',')})),
  'pagesAbsent',NOT EXISTS(SELECT FROM pg_catalog.pg_largeobject WHERE loid IN (${ids.join(',')})));
ROLLBACK;`;
}

export function validateCatalogLoCleanup(value,snapshots) {
  twoSnapshots(snapshots); exact(value,['schema','oids','currentUser','sessionUser','transactionReadOnly','metadataAbsent','pagesAbsent']);
  assert.equal(value.schema,'forge.generated.catalog-lo-cleanup.v1'); assert.deepEqual(value.oids,snapshots.map(x=>x.oid));
  assert.equal(value.currentUser,CATALOG_LO_OWNER); assert.equal(value.sessionUser,CATALOG_LO_OWNER); assert.equal(value.transactionReadOnly,'on');
  assert.equal(value.metadataAbsent,true); assert.equal(value.pagesAbsent,true); return value;
}
