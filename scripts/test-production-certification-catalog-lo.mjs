import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {INTERVENTION_CATALOG_SQL} from './lib/storage-quench-intervention.mjs';
import {
  CATALOG_LO_MAX_BYTES, CATALOG_LO_OWNER, CATALOG_LO_WRAPPED_QUERY_SHA256,
  CATALOG_LO_DENIAL_ROLES, CATALOG_LO_EFFECTIVE_ACL, CATALOG_LO_BUILTINS,
  catalogLoCapturePrefix, catalogLoSnapshotJsonSql, catalogLoRowsSql,
  validateCatalogLoSnapshot, validateCatalogLoCaptureReceipt,
  catalogLoRoleAdmissionSql, validateCatalogLoRoleAdmission,
  catalogLoDenialSql, validateCatalogLoDenials,
  catalogLoCleanupSql, validateCatalogLoCleanup,
} from './lib/production-certification-catalog-lo.mjs';

const clone = value => structuredClone(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const snapshot = (oid = 91001) => ({kind:'PRIVATE_GENERATED_PG_LO',oid,bytes:8192,
  sha256:'ab'.repeat(32),owner:CATALOG_LO_OWNER,ownerOid:16384,
  effectiveAcl:clone(CATALOG_LO_EFFECTIVE_ACL),loCompatPrivileges:'off'});
const capture = (s = snapshot(), stage = 'prefix26') => ({schema:'forge.generated.catalog-lo-capture.v1',stage,
  nonce:'c18276c2-f9f1-4dd0-8c9a-f00b18a9b710',readOnly:{transactionReadOnly:'on',isolation:'repeatable read',
    currentUser:CATALOG_LO_OWNER,sessionUser:CATALOG_LO_OWNER,searchPath:'pg_catalog',bytes:s.bytes,sha256:s.sha256,rowCount:16645},
  storage:{transactionReadOnly:'off',isolation:'read committed',currentUser:CATALOG_LO_OWNER,sessionUser:CATALOG_LO_OWNER,
    searchPath:'pg_catalog',oid:s.oid,nonce:'c18276c2-f9f1-4dd0-8c9a-f00b18a9b710'}});
const admission = () => ({schema:'forge.generated.catalog-lo-role-admission.v1',owner:CATALOG_LO_OWNER,ownerOid:16384,
  ownerSuperuser:true,currentUser:CATALOG_LO_OWNER,sessionUser:CATALOG_LO_OWNER,loCompatPrivileges:'off',
  builtins:clone(CATALOG_LO_BUILTINS),roles:[...CATALOG_LO_DENIAL_ROLES,'pg_read_all_data'].sort().map((role,i)=>({role,oid:17000+i,
    superuser:false,ownerMember:false,ownerInherited:false}))});
const denials = (s = snapshot()) => ({schema:'forge.generated.catalog-lo-denials.v1',oid:s.oid,
  probes:CATALOG_LO_DENIAL_ROLES.map(role=>({role,currentUser:role,sessionUser:CATALOG_LO_OWNER,
    transactionReadOnly:'off',readSqlstate:'42501',writeSqlstate:'42501'}))});
const cleanup = (ss = [snapshot(),snapshot(91002)]) => ({schema:'forge.generated.catalog-lo-cleanup.v1',
  oids:ss.map(s=>s.oid),currentUser:CATALOG_LO_OWNER,sessionUser:CATALOG_LO_OWNER,
  transactionReadOnly:'on',metadataAbsent:true,pagesAbsent:true});
const changed = (factory, edit) => {const v=factory();edit(v);return v;};

test('unchanged canonical query is bound exactly, including SQL framing',()=>{
  assert.equal(hash(INTERVENTION_CATALOG_SQL),CATALOG_LO_WRAPPED_QUERY_SHA256);
  assert.throws(()=>catalogLoCapturePrefix('prefix26',`${INTERVENTION_CATALOG_SQL}\n`));
  assert.throws(()=>catalogLoCapturePrefix('prefix26','SELECT current_user'));
  assert.throws(()=>catalogLoCapturePrefix('prefix26',null));
});

test('capture has one unchanged query, real readonly capture and separate RW storage',()=>{
  const {sql,oidSql,receiptFieldsSql,clearSql}=catalogLoCapturePrefix('prefix26',INTERVENTION_CATALOG_SQL);
  assert.equal(sql.split(INTERVENTION_CATALOG_SQL).length-1,1);
  assert.ok(sql.indexOf('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;')<sql.indexOf(INTERVENTION_CATALOG_SQL));
  const rollback=sql.indexOf('ROLLBACK;'),rw=sql.indexOf('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE;');
  assert.ok(rollback<rw && rw<sql.indexOf('pg_catalog.lo_from_bytea(0,data)'));
  assert.equal((sql.match(/\\gset/g)||[]).length,2);
  assert.match(sql,/transaction_read_only'\)='on'/);
  assert.match(sql,/transaction_read_only'\)='off'/);
  assert.match(sql,/transaction_isolation'\)='repeatable read'/);
  assert.match(sql,/transaction_isolation'\)='read committed'/);
  assert.equal(oidSql,"(:'forge_catalog_lo_prefix26_oid')::oid");
  assert.match(receiptFieldsSql,/^'loCapture',jsonb_build_object/);
  assert.match(clearSql,/\\unset forge_catalog_lo_prefix26_payload/);
});

test('fresh variables cannot be reused after failed gset or repeated stage',()=>{
  const {sql,clearSql}=catalogLoCapturePrefix('final55',INTERVENTION_CATALOG_SQL);
  assert.match(sql,/^\\if :\{\?forge_catalog_lo_final55_oid\}\nSELECT 1\/0/);
  for(const field of ['payload','source_bytes','source_sha256','source_rows','nonce','oid','stored_nonce','source_read_only','storage_read_only']){
    assert.ok(sql.indexOf(`\\unset forge_catalog_lo_final55_${field}\n`)<sql.indexOf('BEGIN ISOLATION'));
    assert.ok(clearSql.includes(`\\unset forge_catalog_lo_final55_${field}`));
  }
  assert.match(sql,/gen_random_uuid\(\) capture_nonce/);
  assert.ok(sql.indexOf('COMMIT;')<sql.lastIndexOf('\\unset forge_catalog_lo_final55_payload'));
  assert.match(sql,/pg_largeobject_metadata\)=1/);
  assert.match(catalogLoCapturePrefix('prefix26',INTERVENTION_CATALOG_SQL).sql,/pg_largeobject_metadata\)=0/);
});

test('quoted psql values, unchanged byte/hash/array commitments and owner context gate storage',()=>{
  const {sql,receiptFieldsSql}=catalogLoCapturePrefix('prefix26',INTERVENTION_CATALOG_SQL);
  assert.match(sql,/decode\(\(:'forge_catalog_lo_prefix26_payload'\)::text,'base64'\)/);
  assert.match(sql,/octet_length\(data\)=\(:'forge_catalog_lo_prefix26_source_bytes'\)::bigint/);
  assert.match(sql,/encode\(sha256\(data\),'hex'\)=\(:'forge_catalog_lo_prefix26_source_sha256'\)::text/);
  assert.match(sql,/jsonb_array_length\(convert_from\(data,'UTF8'\)::jsonb\)=\(:'forge_catalog_lo_prefix26_source_rows'\)::bigint/);
  assert.match(sql,/source_read_only'\)::text='on'/);
  assert.match(sql,/source_isolation'\)::text='repeatable read'/);
  assert.match(sql,/current_user='supabase_admin' AND session_user='supabase_admin'/);
  assert.match(sql,/current_setting\('lo_compat_privileges'\)='off'/);
  assert.match(receiptFieldsSql,/'nonce',\(:'forge_catalog_lo_prefix26_stored_nonce'\)::text/);
  assert.doesNotMatch(sql,/(^|[^:']):forge_catalog_lo_[a-z0-9_]+/i);
});

test('stages and OID SQL inputs are closed and injection-resistant',()=>{
  for(const value of ['other','PREFIX26',null,{},'prefix26; SELECT 1']){
    assert.throws(()=>catalogLoCapturePrefix(value,INTERVENTION_CATALOG_SQL));
  }
  for(const value of [0,-1,1.5,4294967296,NaN,Infinity,'91001','1);SELECT 1--',null,{}]){
    assert.throws(()=>catalogLoSnapshotJsonSql(value));assert.throws(()=>catalogLoRowsSql(value));
  }
  for(const value of [1,4294967295,'prefix26','final55']){
    assert.equal(typeof catalogLoSnapshotJsonSql(value),'string');
    assert.equal(typeof catalogLoRowsSql(value),'string');
  }
});

test('snapshot reads are bounded max+1, preserve all canonical row fields and inspect effective ACL',()=>{
  const sql=catalogLoSnapshotJsonSql(91001),rows=catalogLoRowsSql(91001);
  assert.match(sql,new RegExp(`lo_get\\(oid,0,${CATALOG_LO_MAX_BYTES+1}\\)`));
  assert.match(rows,new RegExp(`lo_get\\(91001::oid,0,${CATALOG_LO_MAX_BYTES+1}\\)`));
  for(const field of ['category','identity','canonical'])assert.ok(rows.includes(`value->>'${field}' ${field}`));
  assert.match(sql,/aclexplode\(coalesce\(b.lomacl,pg_catalog.acldefault\('L',b.lomowner\)\)\)/);
  assert.match(sql,/a.grantee=0 THEN 'PUBLIC'/);
  assert.match(sql,/current_setting\('lo_compat_privileges'\)/);
});

test('snapshot byte boundaries and complete owner-only identity accepted',()=>{
  for(const bytes of [1,CATALOG_LO_MAX_BYTES])assert.equal(validateCatalogLoSnapshot({...snapshot(),bytes}).bytes,bytes);
  assert.equal(validateCatalogLoSnapshot(snapshot()).oid,91001);
});

for(const [label,edit] of [
  ['oversize',v=>v.bytes=CATALOG_LO_MAX_BYTES+1],['zero',v=>v.bytes=0],['fraction',v=>v.bytes=1.5],
  ['unsafe bytes',v=>v.bytes=Number.MAX_SAFE_INTEGER+1],['invalid oid',v=>v.oid='91001'],
  ['owner',v=>v.owner='postgres'],['compat bypass',v=>v.loCompatPrivileges='on'],
  ['digest',v=>v.sha256='AA'.repeat(32)],['missing ACL',v=>v.effectiveAcl.pop()],
  ['PUBLIC',v=>v.effectiveAcl[0].grantee='PUBLIC'],['grantable',v=>v.effectiveAcl[1].grantable=true],
  ['extra key',v=>v.path='/tmp/anything'],['missing key',v=>delete v.ownerOid],
])test(`snapshot rejects ${label}`,()=>assert.throws(()=>validateCatalogLoSnapshot(changed(snapshot,edit))));

test('capture receipt matches immutable snapshot and preserves source/storage phases',()=>{
  for(const s of ['prefix26','final55'])assert.equal(validateCatalogLoCaptureReceipt(capture(snapshot(),s),snapshot()).stage,s);
});
for(const [label,edit] of [
  ['RO bypass',v=>v.readOnly.transactionReadOnly='off'],['weak isolation',v=>v.readOnly.isolation='read committed'],
  ['RO fake denial',v=>v.storage.transactionReadOnly='on'],['storage isolation',v=>v.storage.isolation='serializable'],
  ['source user',v=>v.readOnly.currentUser='postgres'],['source session',v=>v.readOnly.sessionUser='postgres'],
  ['source context',v=>v.readOnly.searchPath='public'],['storage context',v=>v.storage.searchPath='public'],
  ['byte mismatch',v=>v.readOnly.bytes++],['hash mismatch',v=>v.readOnly.sha256='cd'.repeat(32)],
  ['OID mismatch',v=>v.storage.oid++],['nonce mismatch',v=>v.storage.nonce='f18276c2-f9f1-4dd0-8c9a-f00b18a9b710'],
  ['malformed nonce',v=>v.nonce='not-fresh'],['invalid stage',v=>v.stage='other'],
  ['fraction count',v=>v.readOnly.rowCount=1.2],['zero count',v=>v.readOnly.rowCount=0],
  ['extra commitment',v=>v.readOnly.normalized=true],
])test(`capture receipt rejects ${label}`,()=>assert.throws(()=>validateCatalogLoCaptureReceipt(changed(capture,edit),snapshot())));

test('role admission uses PG17 effective ownership checks without nonexistent helper or grants',()=>{
  const sql=catalogLoRoleAdmissionSql();
  assert.match(sql,/FROM pg_roles r WHERE r.oid<>o.oid/);
  assert.match(sql,/pg_has_role\(r.oid,o.oid,'MEMBER'\)/);
  assert.match(sql,/pg_has_role\(r.oid,o.oid,'USAGE'\)/);
  assert.doesNotMatch(sql,/has_largeobject_privilege|\bGRANT\b|\bREVOKE\b/i);
  assert.equal(validateCatalogLoRoleAdmission(admission()).owner,CATALOG_LO_OWNER);
});
for(const field of ['superuser','ownerMember','ownerInherited'])test(`admission rejects any nonowner ${field}`,()=>{
  assert.throws(()=>validateCatalogLoRoleAdmission(changed(admission,v=>v.roles.find(r=>r.role==='pg_read_all_data')[field]=true)));
});
test('role admission rejects missing, repeated, unsorted or owner-conflicting roles',()=>{
  for(const edit of [v=>v.roles=v.roles.filter(r=>r.role!=='service_role'),v=>v.roles.push(v.roles[0]),
    v=>v.roles.reverse(),v=>v.roles[0].oid=v.ownerOid,v=>v.loCompatPrivileges='on',v=>v.currentUser='postgres']){
    assert.throws(()=>validateCatalogLoRoleAdmission(changed(admission,edit)));
  }
});

test('actual PG17 builtin identities, signatures, internal sources and authority must match all four fixed primitives',()=>{
  const sql=catalogLoRoleAdmissionSql();
  assert.match(sql,/WHERE p.oid IN \(964,3457,3459,3460\)/);
  assert.match(sql,/'securityDefiner',p.prosecdef,'config',to_jsonb\(p.proconfig\)/);
  assert.match(sql,/WITH ORDINALITY a\(typeid,ordinal\)/);
  for(const edit of [v=>v.builtins.pop(),v=>v.builtins.push(v.builtins[0]),v=>v.builtins.reverse(),
    v=>v.builtins[0].oid++,v=>v.builtins[0].namespace='public',v=>v.builtins[1].argumentTypeOids=[26],
    v=>v.builtins[2].resultTypeOid=25,v=>v.builtins[2].source='replaced_reader',
    v=>v.builtins[3].language='sql',v=>v.builtins[3].securityDefiner=true,
    v=>v.builtins[3].config=['search_path=public']]){
    assert.throws(()=>validateCatalogLoRoleAdmission(changed(admission,edit)));
  }
});

test('five real read/write denials are probed in RW rollback against only the existing OID',()=>{
  const sql=catalogLoDenialSql(snapshot());
  assert.equal((sql.match(/BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE;/g)||[]).length,5);
  assert.equal((sql.match(/ROLLBACK;/g)||[]).length,5);
  assert.equal((sql.match(/EXCEPTION WHEN SQLSTATE '42501'/g)||[]).length,10);
  assert.equal((sql.match(/pg_catalog.lo_get\(91001::oid,0,1\)/g)||[]).length,5);
  assert.equal((sql.match(/pg_catalog.lo_put\(91001::oid,0,decode\('00','hex'\)\)/g)||[]).length,5);
  for(const role of CATALOG_LO_DENIAL_ROLES)assert.ok(sql.includes(`SET LOCAL ROLE ${role};`));
  assert.doesNotMatch(sql,/25006|WHEN OTHERS|lo_from_bytea|lo_create|lo_unlink|READ ONLY/);
  assert.equal(validateCatalogLoDenials(denials(),snapshot()).probes.length,5);
});
test('denial results reject transaction-only errors, incorrect role, unknown rows or mismatched OID',()=>{
  for(const edit of [v=>v.probes[0].readSqlstate='25006',v=>v.probes[0].writeSqlstate='P0001',
    v=>v.probes[0].transactionReadOnly='on',v=>v.probes.reverse(),v=>v.probes.pop(),
    v=>v.probes[0].currentUser='supabase_admin',v=>v.oid++,v=>v.extra=true]){
    assert.throws(()=>validateCatalogLoDenials(changed(denials,edit),snapshot()));
  }
});

test('cleanup validates exact identities before unlink and independently checks data plus metadata absence',()=>{
  const ss=[snapshot(),snapshot(91002)],sql=catalogLoCleanupSql(ss);
  assert.equal((sql.match(/pg_catalog.lo_unlink\(/g)||[]).length,2);
  const lastCheck=sql.lastIndexOf('generated_lo_cleanup_identity_changed');
  assert.ok(lastCheck<sql.indexOf('pg_catalog.lo_unlink(91001::oid)'));
  assert.match(sql,/pg_largeobject_metadata WHERE oid IN \(91001,91002\)/);
  assert.match(sql,/pg_largeobject WHERE loid IN \(91001,91002\)/);
  assert.ok(sql.indexOf('COMMIT;')<sql.indexOf('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;'));
  assert.equal(validateCatalogLoCleanup(cleanup(),ss).metadataAbsent,true);
});
test('cleanup rejects anything except two distinct validated same-owner snapshots',()=>{
  for(const ss of [[],[snapshot()],[snapshot(),snapshot()],[snapshot(),{...snapshot(91002),ownerOid:16385}],
    [snapshot(),snapshot(91002),snapshot(91003)]])assert.throws(()=>catalogLoCleanupSql(ss));
  for(const edit of [v=>v.pagesAbsent=false,v=>v.metadataAbsent=false,v=>v.transactionReadOnly='off',
    v=>v.currentUser='postgres',v=>v.oids.reverse(),v=>v.deleted=true]){
    assert.throws(()=>validateCatalogLoCleanup(changed(cleanup,edit),[snapshot(),snapshot(91002)]));
  }
});

test('helper is pure, without schema/grant/config mutations or file/execution APIs',()=>{
  const source=readFileSync(new URL('./lib/production-certification-catalog-lo.mjs',import.meta.url),'utf8');
  assert.deepEqual([...source.matchAll(/from '(.*?)'/g)].map(m=>m[1]),['node:assert/strict','node:crypto']);
  const generated=[catalogLoCapturePrefix('prefix26',INTERVENTION_CATALOG_SQL).sql,catalogLoRoleAdmissionSql(),
    catalogLoDenialSql(snapshot()),catalogLoCleanupSql([snapshot(),snapshot(91002)])].join('\n');
  // The immutable catalog SELECT itself contains object-description keywords.
  const helperSql=generated.replace(INTERVENTION_CATALOG_SQL,'');
  assert.doesNotMatch(helperSql,/\b(?:CREATE|ALTER|GRANT|REVOKE|COPY)\b|lo_import|lo_export|pg_read_file|pg_write_file/i);
});
