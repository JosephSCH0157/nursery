// Public provider bootstrap only. Never accepts source credentials or serves
// Auth requests. The fixed-image migrator owns its own Auth migration history.
import assert from 'node:assert/strict';

export function nativeAuthMigrationScript({password,secret}) {
  for(const value of [password,secret])assert.match(value??'',/^[a-f0-9]{64}$/,'fresh_target_secret_only');
  const settings={DATABASE_URL:`postgresql://supabase_auth_admin:${password}@127.0.0.1:5432/postgres?sslmode=disable`,
    GOTRUE_DB_DRIVER:'postgres',DB_NAMESPACE:'auth',GOTRUE_JWT_SECRET:secret,
    GOTRUE_SITE_URL:'http://127.0.0.1:9999',API_EXTERNAL_URL:'http://127.0.0.1:9999',
    GOTRUE_DISABLE_SIGNUP:'true',GOTRUE_EXTERNAL_EMAIL_ENABLED:'false',GOTRUE_EXTERNAL_PHONE_ENABLED:'false',
    GOTRUE_TRACING_ENABLED:'false',GOTRUE_METRICS_ENABLED:'false',GOTRUE_PROFILER_ENABLED:'false',
    GOTRUE_DB_MAX_POOL_SIZE:'2',GOTRUE_DB_MAX_IDLE_POOL_SIZE:'1',GOMAXPROCS:'1',LOG_LEVEL:'fatal'};
  return 'set -eu\numask 077\n'+Object.entries(settings).map(([key,value])=>`export ${key}='${value}'`).join('\n')+
    '\nexec /usr/local/bin/auth migrate\n';
}

export const NATIVE_AUTH_BOOTSTRAP_STATE_SQL=`select jsonb_build_object(
 'schema','forge.h444-er1-native-auth-bootstrap.v1',
 'migrationCount',(select count(*) from auth.schema_migrations),
 'migrationHead',(select max(version) from auth.schema_migrations),
 'migrationVersionsSha256',(select encode(pg_catalog.sha256(convert_to(string_agg(version,E'\\n' order by version),'UTF8')),'hex') from auth.schema_migrations),
 'users',(select count(*) from auth.users),
 'requiredColumns',(select jsonb_agg(a.attname order by a.attname) from pg_attribute a
 where a.attrelid='auth.users'::regclass and a.attnum>0 and not a.attisdropped
 and a.attname in('id','instance_id','aud','role','email','encrypted_password','email_confirmed_at','created_at','updated_at')),
 'applicationHistoryAbsent',to_regclass('supabase_migrations.schema_migrations') is null,
 'apiStarted',false,'syntheticOnly',true,'authenticRestoration',false,'certified',false);`;

export function validateNativeAuthBootstrapState(value) {
  assert.equal(value?.schema,'forge.h444-er1-native-auth-bootstrap.v1');
  assert.ok(Number.isSafeInteger(value.migrationCount)&&value.migrationCount>0,'provider_auth_migrations_required');
  assert.match(value.migrationHead??'',/^[0-9]{14}$/);assert.match(value.migrationVersionsSha256??'',/^[a-f0-9]{64}$/);
  assert.equal(value.users,0,'no_auth_users_before_B1');
  assert.deepEqual(value.requiredColumns,['aud','created_at','email','email_confirmed_at','encrypted_password','id','instance_id','role','updated_at']);
  for(const key of ['applicationHistoryAbsent','syntheticOnly'])assert.equal(value[key],true);
  for(const key of ['apiStarted','authenticRestoration','certified'])assert.equal(value[key],false);
  return {providerAuthBootstrapObserved:true,authenticRestoration:false,certified:false};
}
