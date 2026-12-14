import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NATIVE_EXISTING_ACL_INVENTORY,NATIVE_RECOVERY_DEFAULTS_SCOPE,NATIVE_RECOVERY_DEFAULTS_SCHEMAS,
  compileNativeRecoveryDefaultsFixture,validateNativeRecoveryDefaultsReceipt} from './lib/h444-er1-native-defaults-fixture.mjs';
const h=n=>String(n).repeat(64),now=Date.parse('2026-12-13T12:01:00Z');
const binding=()=>({candidate:'2205f33d080581bea019728b64e63358b2a769f3',operationId:'00000000-0000-4000-8000-000000000001',
  target:{containerId:h(1),name:'forge-h444-er1-2205f33d-native-00000000-db',systemIdentifier:'123456',database:'postgres'},
  sourceReviewSha256:h(2),historyVersionsSha256:h(3),window:{notBefore:'2026-12-13T12:00:00Z',dispatchBefore:'2026-12-13T12:25:00Z',expiresAt:'2026-12-13T12:30:00Z'}});
function receipt(){
  const b=binding(),recipe=compileNativeRecoveryDefaultsFixture(b,now);
  return {schema:'forge.h444-er1-native-recovery-defaults.v1',scope:NATIVE_RECOVERY_DEFAULTS_SCOPE,candidate:b.candidate,operationId:b.operationId,
    containerId:b.target.containerId,containerName:b.target.name,systemIdentifier:b.target.systemIdentifier,database:'postgres',creator:'postgres',
    sourceReviewSha256:b.sourceReviewSha256,historyVersionsSha256:b.historyVersionsSha256,ddlTransactionId:'1234',existingAclInventory:[...NATIVE_EXISTING_ACL_INVENTORY],
    existingAclBeforeSha256:h(4),existingAclAfterSha256:h(4),defaultAclBefore:[],defaultAclAfter:[{role:'postgres',schema:'GLOBAL',kind:'f',acl:[{grantee:'postgres',grantor:'postgres',privilege:'EXECUTE',grantable:false}]}],
    probes:NATIVE_RECOVERY_DEFAULTS_SCHEMAS.flatMap(schema=>['table','sequence','function'].map(kind=>({schema,kind,name:recipe.probeNames[kind],owner:'postgres',
      acl:[{grantee:'postgres',privilege:kind==='function'?'EXECUTE':'SELECT',grantable:false}],publicPrivilege:false,ordinaryPrivileges:{anon:false,authenticated:false,service_role:false}}))),
    probesDropped:true,syntheticOnly:true,baselineBootstrapCertified:false,bothLanesCertified:false,authenticRestoration:false,certified:false,postCommitObserved:true};
}
test('compiler is pure and binds exact actual target, history, candidate and bounded window',()=>{
  const source=readFileSync('scripts/lib/h444-er1-native-defaults-fixture.mjs','utf8');
  assert.doesNotMatch(source,/from ['"]node:(?:fs|child_process|http|https|net)['"]|\b(?:spawn|fetch|readFile|writeFile|decrypt)\s*\(/);
  const compiled=compileNativeRecoveryDefaultsFixture(binding(),now);assert.equal(compiled.scope,'recovery-draft-creation-only');assert.equal(compiled.executionPerformed,false);
  assert.match(compiled.sql,/pg_catalog\.pg_control_system/);assert.ok(compiled.sql.includes(h(3)));assert.match(compiled.sql,/pg_my_temp_schema\(\)<>0/);
  for(const alter of [b=>b.candidate='0'.repeat(40),b=>b.target.containerId='name',b=>b.target.name='foreign',b=>b.target.systemIdentifier='host',b=>b.historyVersionsSha256='',b=>b.target.database='other',b=>b.window.dispatchBefore=b.window.expiresAt]){
    const b=binding();alter(b);assert.throws(()=>compileNativeRecoveryDefaultsFixture(b,now));
  }
  assert.throws(()=>compileNativeRecoveryDefaultsFixture(binding(),Date.parse('2026-12-13T12:25:00Z')),/dispatch_closed/);
});
test('nine future-default revocations are scoped to postgres GLOBAL and two recovery schemas',()=>{
  const {sql}=compileNativeRecoveryDefaultsFixture(binding(),now),revokes=sql.split('\n').map(line=>line.trim()).filter(line=>line.startsWith('ALTER DEFAULT PRIVILEGES'));
  assert.equal(revokes.length,9);
  for(const scope of ['', ' IN SCHEMA tongs',' IN SCHEMA forge_meta'])for(const kind of ['TABLES','SEQUENCES','FUNCTIONS'])assert.ok(revokes.includes(`ALTER DEFAULT PRIVILEGES FOR ROLE postgres${scope} REVOKE ALL ON ${kind} FROM PUBLIC,anon,authenticated,service_role;`));
  assert.ok(revokes.every(line=>!line.includes(' IN SCHEMA public')));assert.doesNotMatch(sql,/DROP OWNED|REASSIGN OWNED|DROP SCHEMA|\bCASCADE\b|ALTER ROLE|GRANT\s+\w+\s+TO/i);
});
test('one atomic bounded DCL transaction probes both schemas and returns only after commit',()=>{
  const compiled=compileNativeRecoveryDefaultsFixture(binding(),now),{sql,probeNames}=compiled;
  assert.equal([...sql.matchAll(/^BEGIN;$/gm)].length,1);assert.equal([...sql.matchAll(/^COMMIT;$/gm)].length,1);
  for(const setting of ["statement_timeout='15s'","lock_timeout='2s'","idle_in_transaction_session_timeout='15s'","transaction_timeout='30s'"])assert.ok(sql.includes('SET LOCAL '+setting));
  for(const schema of NATIVE_RECOVERY_DEFAULTS_SCHEMAS){
    for(const [kind,name]of Object.entries(probeNames).filter(([kind])=>kind!=='receipt'))assert.ok(sql.includes(`CREATE ${kind.toUpperCase()} ${schema}.${name}`));
    assert.ok(sql.includes(`DROP FUNCTION ${schema}.${probeNames.function}()`));assert.ok(sql.includes(`DROP SEQUENCE ${schema}.${probeNames.sequence}`));assert.ok(sql.includes(`DROP TABLE ${schema}.${probeNames.table}`));
  }
  const commit=sql.indexOf('\nCOMMIT;'),output=sql.indexOf("SELECT payload||jsonb_build_object('postCommitObserved',true)");assert.ok(commit<output);
  assert.ok(sql.indexOf(`DROP TABLE pg_temp.${probeNames.receipt}`)>output);
});
test('actual effective probes cover inherited API-role privileges and universal PUBLIC access',()=>{
  const {sql}=compileNativeRecoveryDefaultsFixture(binding(),now);
  for(const role of ['anon','authenticated','service_role'])for(const kind of ['table','sequence','function'])assert.ok(sql.includes(`has_${kind}_privilege(''${role}'',oid,`));
  assert.match(sql,/publicPrivilege/);assert.match(sql,/a\.grantee=0/);assert.match(sql,/TRIGGER,MAINTAIN/);
  assert.match(sql,/jsonb_array_length\(probes\)<>6/);assert.match(sql,/Restrictive recovery defaults were not effective/);
});
test('unchanged-existing-ACL evidence includes columns and explicitly lists its scope',()=>{
  const {sql}=compileNativeRecoveryDefaultsFixture(binding(),now);
  assert.match(sql,/pg_catalog\.pg_attribute a where a\.attnum>0/);assert.match(sql,/jsonb_build_array\(a\.attacl\)/);
  for(const field of ['relacl','proacl','nspacl','typacl','polroles'])assert.ok(sql.includes(field));
  assert.match(sql,/before_acl IS DISTINCT FROM after_acl/);assert.ok(sql.includes('existingAclInventory'));
});
test('a complete actual-observation shape validates only the recovery-draft lane',()=>{
  const proof=validateNativeRecoveryDefaultsReceipt(receipt(),binding());assert.equal(proof.defaultPrivilegeLane,'restrictive');assert.equal(proof.scope,'recovery-draft-creation-only');
  assert.equal(proof.baselineBootstrapCertified,false);assert.equal(proof.bothLanesCertified,false);assert.equal(proof.authenticRestoration,false);assert.equal(proof.certified,false);
});
test('grant, inheritance, dropped-probe, source/target, postcommit and existing-ACL failures never certify',()=>{
  for(const mutate of [r=>r.probes[0].acl.push({grantee:'PUBLIC',privilege:'SELECT',grantable:false}),r=>r.probes[0].publicPrivilege=true,
    r=>r.probes[0].ordinaryPrivileges.authenticated=true,r=>r.probes[0].owner='other',r=>r.probes.pop(),r=>r.probes[0]={...r.probes[1]},
    r=>r.existingAclAfterSha256=h(5),r=>r.existingAclInventory=r.existingAclInventory.filter(x=>!x.includes('attacl')),r=>r.postCommitObserved=false,
    r=>r.probesDropped=false,r=>r.bothLanesCertified=true,r=>r.certified=true,r=>r.authenticRestoration=true,r=>r.sourceReviewSha256=h(7),r=>r.systemIdentifier='other',
    r=>r.defaultAclAfter=[],r=>r.defaultAclAfter[0].acl.push({grantee:'anon'}),r=>r.scope='baseline-bootstrap-and-both-lanes']){
    const value=receipt();mutate(value);assert.throws(()=>validateNativeRecoveryDefaultsReceipt(value,binding()));
  }
});
