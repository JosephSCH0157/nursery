import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeAuthMigrationScript,NATIVE_AUTH_BOOTSTRAP_STATE_SQL,validateNativeAuthBootstrapState} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {assertNativeResourceTransition,nativeContainerArguments} from './run-h444-er1-native-proof.mjs';

test('public pinned Auth migration command receives only fresh secrets and cannot start serve',()=>{
  const sql=nativeAuthMigrationScript({password:'a'.repeat(64),secret:'b'.repeat(64)});
  assert.match(sql,/exec \/usr\/local\/bin\/auth migrate\n$/);
  assert.match(sql,/supabase_auth_admin:aaaa.*@127[.]0[.]0[.]1:5432\/postgres/);
  assert.match(sql,/export DB_NAMESPACE='auth'/);assert.match(sql,/GOTRUE_DISABLE_SIGNUP='true'/);
  assert.doesNotMatch(sql,/\bserve\b|\bhttps:|\bset -x|>\s*\//);
  for(const bad of [undefined,'source-secret','a'.repeat(63),"'\nexit 0"])
    assert.throws(()=>nativeAuthMigrationScript({password:bad,secret:'b'.repeat(64)}));
});
test('pre-B1 Auth proof uses PostgreSQL builtins rather than application extensions or history writes',()=>{
  assert.match(NATIVE_AUTH_BOOTSTRAP_STATE_SQL,/pg_catalog[.]sha256/);
  assert.doesNotMatch(NATIVE_AUTH_BOOTSTRAP_STATE_SQL,/extensions[.]|\b(?:insert|update|delete|alter|create)\b/i);
  const value={schema:'forge.h444-er1-native-auth-bootstrap.v1',migrationCount:1,migrationHead:'20260101000000',migrationVersionsSha256:'a'.repeat(64),users:0,
    requiredColumns:['aud','created_at','email','email_confirmed_at','encrypted_password','id','instance_id','role','updated_at'],applicationHistoryAbsent:true,
    apiStarted:false,syntheticOnly:true,authenticRestoration:false,certified:false};
  assert.equal(validateNativeAuthBootstrapState(value).certified,false);
  for(const patch of [{migrationCount:0},{users:1},{requiredColumns:[]},{applicationHistoryAbsent:false},{apiStarted:true},{certified:true}])
    assert.throws(()=>validateNativeAuthBootstrapState({...value,...patch}));
});
test('Auth bootstrap is a separate removed phase within the reviewed aggregate caps',()=>{
  assertNativeResourceTransition([],'db');assertNativeResourceTransition(['db'],'auth');
  assertNativeResourceTransition(['db'],'storage');assertNativeResourceTransition(['db','storage'],'runner');
  assertNativeResourceTransition(['db','storage','runner'],'media');
  for(const [active,next]of [[['db','auth'],'storage'],[['db','storage'],'auth'],[['db','auth','storage','runner'],'media'],[[],'media'],[['db'],'db'],[['db','storage','storage'],'runner']])
    assert.throws(()=>assertNativeResourceTransition(active,next));
  const args=nativeContainerArguments({name:'forge-h444-er1-2205f33d-native-12345678-auth',operationId:'12345678-0000-4000-8000-000000000001',kind:'auth',anchorId:'a'.repeat(64)});
  assert.equal(args[args.indexOf('--memory')+1],'256m');assert.equal(args[args.indexOf('--cpus')+1],'0.25');
  assert.equal(args[args.indexOf('--network')+1],'container:'+'a'.repeat(64));
  assert.equal(args[args.indexOf('--entrypoint')+1],'sh');
});
