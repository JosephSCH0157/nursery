// Generated, disposable B1 verification only. Never a historical-root loader.
import assert from 'node:assert/strict';
import {createHash, createHmac} from 'node:crypto';
import {readFileSync, lstatSync, realpathSync} from 'node:fs';
import {resolve, basename,dirname,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readPinned} from './forge-storage-full-tail.mjs';
import {NATIVE_IMAGE_PINS} from './h444-er1-native-fixture.mjs';
import {NATIVE_LUNA_PREFIX_VERSIONS,NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL} from './h444-er1-native-luna-fixture.mjs';
import {INTERVENTION_CATALOG_SQL,CATALOG_QUERY_SHA256} from './storage-quench-intervention.mjs';
import {normalizeCatalogForProduction} from './forge-catalog-production-normalization.mjs';
import {catalogLoCapturePrefix,catalogLoSnapshotJsonSql,catalogLoRowsSql,validateCatalogLoSnapshot,validateCatalogLoCaptureReceipt,CATALOG_LO_MAX_BYTES} from './production-certification-catalog-lo.mjs';

export const DATABASE_CLI_SHA256='620a5f6ea7b60f9b4fe112a5d72464ea0e53d04022035641674a2e6d121e0eb5';
export const DATABASE_CLI_BYTES=29936583;
export const DATABASE_CLI_PATH='artifacts/tmp/production-tools/supabase-2.84.2-linux-amd64.tar.gz';
export const DATABASE_PREFIX_HEAD='20261104071802';
export const DATABASE_CHECKPOINT_HEAD='20261104212918';
export const DATABASE_CHECKPOINT_EXPECTED_PATH='docs/database/baseline/v1-hammer-canary-renewal-tooling-compatibility/successor-catalog-fingerprint.json';
export const DATABASE_CURRENT55_EXPECTED_PATH='docs/database/certification/baseline-v1-current55-expected-v1.json';
export const DATABASE_CURRENT55_EXPECTED_RAW_SHA256='88676601a383d46f5238be6684ac4d2f3563f3e5312f78f41efabe11f253a682';
export const DATABASE_CURRENT55_EXPECTED_AGGREGATE_SHA256='96c3f04d60806ba29c79c6faac4ecf1982a868df76d99598f48ec7052ca8a998';
// The obsolete file method is not admitted by this image. Keep its two names
// solely for an explicit absence check; no file-writer proof is claimed.
export const DATABASE_OBSOLETE_CATALOG_PATHS=Object.freeze(['/var/lib/postgresql/data/forge-generated-catalog-26-pgcat.bin','/var/lib/postgresql/data/forge-generated-catalog-55-pgcat.bin']);
export const DATABASE_CATALOG_SNAPSHOT_MAX_BYTES=CATALOG_LO_MAX_BYTES;
export const DATABASE_CATALOG_OUTPUT_MAX_BYTES=8*1024**2;
export const DATABASE_TAIL_HEAD='20261211234322';
export const DATABASE_LOCALE_POLICY=Object.freeze({
 imageInitdbArguments:'--allow-group-access --locale-provider=icu --encoding=UTF-8 --icu-locale=en_US.UTF-8',
 environmentLocale:'en_US.UTF-8',provider:'i',providerLocale:'en-US',encoding:'UTF8',
 explicitInitdbArguments:'--locale-provider=icu --locale=en_US.UTF-8 --icu-locale=en_US.UTF-8 --encoding=UTF-8',
 strictDataDirectoryMode:'0700',groupAccessOmitted:true,
 cliSource:'https://raw.githubusercontent.com/supabase/cli/v2.84.2/internal/db/start/start.go',
 canonicalizationSource:'https://raw.githubusercontent.com/postgres/postgres/REL_17_STABLE/src/bin/initdb/initdb.c',
});
export function verifyDatabaseImageLocale(environment){
 const all=Object.fromEntries(environment.map(value=>[value.slice(0,value.indexOf('=')),value.slice(value.indexOf('=')+1)]));
 assert.equal(all.POSTGRES_INITDB_ARGS,DATABASE_LOCALE_POLICY.imageInitdbArguments);
 for(const key of ['LANG','LC_ALL'])assert.equal(all[key],DATABASE_LOCALE_POLICY.environmentLocale);
 return {POSTGRES_INITDB_ARGS:all.POSTGRES_INITDB_ARGS,LANG:all.LANG,LC_ALL:all.LC_ALL};
}
export function verifyDatabaseRuntimeLocale(value){
 assert.equal(value?.serverEncoding,DATABASE_LOCALE_POLICY.encoding);assert.ok(Number(value.serverVersionNum)>=170000&&Number(value.serverVersionNum)<180000);
 assert.deepEqual(value.databases.map(row=>row.name),['postgres','template0','template1']);
 for(const row of value.databases){assert.equal(row.provider,DATABASE_LOCALE_POLICY.provider);assert.equal(row.providerLocale,DATABASE_LOCALE_POLICY.providerLocale);
  assert.equal(row.collate,DATABASE_LOCALE_POLICY.environmentLocale);assert.equal(row.ctype,DATABASE_LOCALE_POLICY.environmentLocale);}
 return value;
}
export const DATABASE_RUNTIME_LOCALE_SQL=`select jsonb_build_object('serverEncoding',current_setting('server_encoding'),
 'serverVersionNum',current_setting('server_version_num'),'databases',jsonb_agg(jsonb_build_object('name',d.datname,
 'provider',d.datlocprovider,'providerLocale',coalesce(to_jsonb(d)->>'datlocale',to_jsonb(d)->>'daticulocale'),
 'collate',d.datcollate,'ctype',d.datctype) order by d.datname)) from pg_database d where d.datname in('postgres','template0','template1');`;
export const databaseSha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const databaseQuote=value=>"'"+String(value).replaceAll("'","''")+"'";
export const DATABASE_SOURCE_HASH_RULE='SHA256 of UTF-8 source with CRLF normalized to LF; no other normalization. Binding is SHA256 of JSON sorted path/hash rows.';
export function generatedDatabaseCommandFailure(result){
 const flags=Object.fromEntries(['outputLimitExceeded','killRequested','actualClose','stdoutEof','stderrEof','inputComplete','inputError'].map(key=>[key,result[key]===true?true:result[key]===false?false:null]));
 const failureClass=flags.outputLimitExceeded?'OUTPUT_BOUND':flags.inputError?'INPUT_ERROR':flags.actualClose!==true?'PROCESS_CLOSE_UNVERIFIED':flags.killRequested?'PROCESS_TERMINATED':(flags.stdoutEof!==true||flags.stderrEof!==true)?'EOF_UNVERIFIED':flags.inputComplete!==true?'INPUT_INCOMPLETE':'NONZERO_EXIT';
 return JSON.stringify({failureClass,...flags,code:Number.isInteger(result.code)?result.code:null,
  signal:['SIGTERM','SIGKILL','SIGINT','SIGABRT','SIGSEGV',null].includes(result.signal)?result.signal:'OTHER'});
}
export function requireCurrentQuenchContract(value){
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value),'one_typed_Quench_contract_row');
 assert.deepEqual(Object.keys(value).sort(),['contract_schema','storage_contract_ok']);
 assert.equal(value.contract_schema,'forge.quench-current-ci.v1');assert.equal(value.storage_contract_ok,true,'current_Quench_ACL_definition_contract_must_be_true');
 return value;
}
export const DATABASE_DRAFT_POLICY_REFERENCE='supabase/migrations/20261007120000_tongs_non_spending_financial_repairs.sql';
export const DATABASE_PREFIX_EXPECTED_PATH='docs/database/baseline/v1-owner-hearth-aggregate-admission-enforcement/successor-catalog-fingerprint.json';
export const DATABASE_WRAPPERS_COMPATIBILITY_PATH='docs/database/baseline/v1-gate3/wrappers-extension-compatibility.json';
export const DATABASE_FINANCIAL_FIXTURE_ABSENCE_SQL=`select jsonb_build_object(
 'draftTailPolicy',(select count(*) from tongs.restricted_beta_tail_policy_revisions where id='53000000-0000-4000-8000-000000000003' or revision=3),
 'policies',(select count(*) from tongs.restricted_beta_policy_revisions where id in('71000000-0000-4000-8000-000000000030','71000000-0000-4000-8000-000000000050')),
 'capabilities',(select count(*) from tongs.restricted_beta_policy_capabilities where id in('71000000-0000-4000-8000-000000000031','71000000-0000-4000-8000-000000000051')),
 'evidence',(select count(*) from tongs.restricted_beta_cost_evidence_revisions where id='71000000-0000-4000-8000-000000000020'),
 'holds',(select count(*) from tongs.restricted_beta_exposure_holds where id in('71000000-0000-4000-8000-000000000040','71000000-0000-4000-8000-000000000041','71000000-0000-4000-8000-000000000042')),
 'events',(select count(*) from tongs.restricted_beta_exposure_events where hold_id in('71000000-0000-4000-8000-000000000040','71000000-0000-4000-8000-000000000041','71000000-0000-4000-8000-000000000042')),
 'openingCommitments',(select count(*) from tongs.aggregate_exposure_opening_commitments where hold_id in('71000000-0000-4000-8000-000000000040','71000000-0000-4000-8000-000000000041','71000000-0000-4000-8000-000000000042')),
 'halts',(select count(*) from tongs.aggregate_financial_halt_events where policy_revision_id in('71000000-0000-4000-8000-000000000030','71000000-0000-4000-8000-000000000050')));`;
export function requireFinancialFixtureAbsence(value){
 assert.deepEqual(Object.keys(value??{}).sort(),['capabilities','draftTailPolicy','events','evidence','halts','holds','openingCommitments','policies']);
 for(const count of Object.values(value))assert.equal(count,0,'generated_financial_fixture_records_must_be_absent');return value;
}
export function currentNonSpendingFinancialFixture(source,policyReference){
 const text=String(source).replaceAll('\r\n','\n');
 assert.equal(databaseSha(text),'35c3a8bc2f06368232d0e7eda8a95ccfb3846cc58db386fe3ab6ca4bccd1c077','exact_legacy_financial_fixture');
 assert.ok(Buffer.isBuffer(policyReference));assert.equal(policyReference.length,44107);
 assert.equal(databaseSha(policyReference),'4c72affcac23b48aa39072f7b4fe9f755fe5d1dae89590bd25644ade73a76732','exact_inactive_policy_reference_only');
 const reference=policyReference.toString(),start=reference.indexOf('insert into tongs.restricted_beta_tail_policy_revisions('),end=reference.indexOf('\n);',start)+4,draft=reference.slice(start,end);
 assert.ok(start>=0&&end>start);assert.equal(databaseSha(draft),'e950eab48f149979cd69643a604414c0628de7bba15154a317dfc98abac2d4d5');
 assert.equal(Buffer.byteLength(draft),835,'one_inactive_draft_data_insert_only');
 const old="insert into tongs.workspaces(id,name) values\n ('71000000-0000-4000-8000-000000000010','Repair workspace one'),\n ('71000000-0000-4000-8000-000000000011','Repair workspace two');";
 assert.equal(text.split(old).length,2,'one_legacy_workspace_prerequisite');
 const replacement=`insert into tongs.workspaces(id,name,created_by,org_id)
 select fixture.id,fixture.name,fixture.actor_id,o.id from(values
 ('71000000-0000-4000-8000-000000000010'::uuid,'Repair workspace one','71000000-0000-4000-8000-000000000001'::uuid),
 ('71000000-0000-4000-8000-000000000011'::uuid,'Repair workspace two','71000000-0000-4000-8000-000000000002'::uuid)) fixture(id,name,actor_id)
 join tongs.orgs o on o.personal_owner_user_id=fixture.actor_id;
 do $current_fixture$ begin
 if (select count(*) from tongs.workspaces w join tongs.orgs o on o.id=w.org_id
 join tongs.org_members om on om.org_id=o.id and om.user_id=w.created_by and om.org_role='owner'
 join tongs.workspace_members m on m.workspace_id=w.id and m.user_id=w.created_by and m.role='owner'
 where w.id in('71000000-0000-4000-8000-000000000010','71000000-0000-4000-8000-000000000011')
 and o.personal_owner_user_id=w.created_by)<>2 then
 raise exception 'Exact current-schema synthetic workspace owners required';end if;
 end $current_fixture$;
 do $draft_absent$ begin if exists(select 1 from tongs.restricted_beta_tail_policy_revisions
 where id='53000000-0000-4000-8000-000000000003' or revision=3) then raise exception 'Generated draft prerequisite target must be absent';end if;end $draft_absent$;
 create temporary table generated_draft_authority_guard(before_sha text) on commit drop;
 revoke all on table generated_draft_authority_guard from public,anon,authenticated,service_role;
 insert into generated_draft_authority_guard select * from (${NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL}) original_authority;
 ${draft}
 do $draft_authority$ begin if (select before_sha from generated_draft_authority_guard) is distinct from (${NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL}) then
 raise exception 'Inactive draft fixture changed protected financial, credential, pricing or runtime authority';end if;end $draft_authority$;`;
 const prefix=text.slice(0,text.indexOf(old)),suffix=text.slice(text.indexOf(old)+old.length);
 const sql=text.replace(old,replacement),assertionStart="set local request.jwt.claim.role='service_role';";
 assert.ok(sql.startsWith(prefix)&&sql.endsWith(suffix),'unmodified_fixture_prefix_and_suffix');
 assert.equal(text.split(assertionStart).length,2);assert.equal(sql.slice(sql.indexOf(assertionStart)),text.slice(text.indexOf(assertionStart)),'all_financial_assertions_verbatim');
 return {sql,profile:'current-schema-owner-and-inactive-draft-prerequisites-only-v2',sourceSha256:databaseSha(text),derivedSha256:databaseSha(sql),
  inactiveDraftReferenceSha256:databaseSha(policyReference),inactiveDraftInsertSha256:databaseSha(draft),inactiveDraftOnly:true,rollbackRequired:true,
  prefixSha256:databaseSha(prefix),suffixSha256:databaseSha(suffix),replacementSha256:databaseSha(replacement),
  assertionSha256:databaseSha(text.slice(text.indexOf(assertionStart))),assertionsUnchanged:true,originalFixtureChanged:false};
}
export const DATABASE_SOURCE_PATHS=Object.freeze([
 'supabase/migrations/20261230022736_canonical_platform_owner_entitlements.sql',
 'supabase/migrations/20261229180953_hammer_retained_take_selection.sql',
 'supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql',
 'scripts/lib/production-certification-database.mjs','scripts/run-production-certification-database.mjs',
 'scripts/test-production-certification-database.mjs',
 'scripts/test-production-certification-catalog-lo.mjs',
 'scripts/lib/production-certification-quench.mjs','scripts/run-production-certification-linux.mjs',
 'scripts/lib/h444-er1-native-auth-bootstrap.mjs','scripts/lib/h444-er1-native-luna-fixture.mjs',
 'scripts/lib/h444-er1-native-inactive-route-fixture.mjs','scripts/lib/h444-er1-native-execution.mjs',
 'scripts/lib/quench-current-ci-contract.mjs','scripts/lib/forge-storage-full-tail.mjs',
 'scripts/lib/storage-quench-intervention.mjs','supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql',
 'supabase/tests/fixtures/canonical_luna_provider_alignment_authority.sql',
 'supabase/tests/fixtures/canonical_owner_hearth_aggregate_policy_prerequisites.sql',
 'database/canonical-baseline-v1/supabase/config.toml',
 'supabase/tests/provider_request_financial_alignment.sql','supabase/tests/non_spending_financial_repairs.sql',
 DATABASE_DRAFT_POLICY_REFERENCE,
 DATABASE_PREFIX_EXPECTED_PATH,DATABASE_WRAPPERS_COMPATIBILITY_PATH,
 DATABASE_CHECKPOINT_EXPECTED_PATH,
 DATABASE_CURRENT55_EXPECTED_PATH,
]);
export function readDatabaseSources(root){
 const pending=[...DATABASE_SOURCE_PATHS],found=new Map(),base=resolve(root);
 while(pending.length){const path=pending.shift();if(found.has(path))continue;
  const full=resolve(base,path);assert.ok(full.startsWith(base+sep),'public_source_inside_checkout');
  assert.equal(realpathSync(full).toLowerCase(),full.toLowerCase(),'public_source_physical_location');
  assert.ok(lstatSync(full).isFile()&&!lstatSync(full).isSymbolicLink(),'public_source_file');
  const text=readFileSync(full).toString().replaceAll('\r\n','\n');found.set(path,{path,sha256:databaseSha(text)});
  if(path.endsWith('.mjs'))for(const match of text.matchAll(/\bfrom\s+['"]([.]{1,2}\/[^'"]+)['"]|new URL\(['"]([.]{1,2}\/[^'"]+)['"],\s*import[.]meta[.]url\)/g)){
   const target=resolve(dirname(full),match[1]??match[2]);assert.ok(target.startsWith(base+sep),'public_dependency_inside_checkout');
   pending.push(target.slice(base.length+1).split(sep).join('/'));
  }
 }
 return [...found.values()].sort((a,b)=>a.path.localeCompare(b.path,'en'));
}
export function readDatabaseMigrationPlan(root){
 const pinned=readPinned(root);
 const git=path=>execFileSync('git',['-C',root,'show','HEAD:'+path],{maxBuffer:16*1024**2,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}});
 const baseline='database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql';
 const full=[{path:baseline,version:'20261021020814',sha256:pinned.contract.templatesAndFixtures[baseline]},
  ...pinned.repositoryMigrations.filter(f=>f.version>='20261022000000')].map(row=>{
   const bytes=git(row.path);assert.equal(databaseSha(bytes),row.sha256,'reviewed_migration_bytes');
   return {...row,name:basename(row.path),base64:bytes.toString('base64')};
  });
 // The existing executable successor sequence ends at owner 471. Check
 // the separate 472 and Henry candidate bytes without passing them to that runner.
 const all=full.slice(0,55),successors=full.slice(55,58);
 assert.deepEqual(full.slice(58).map(f=>[f.name,f.sha256]),[
  ['20261230112521_anvil_customer_accounting.sql','5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22'],
  ['20261231091702_henry_operating_authority.sql','86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b'],
  ['20261231164803_henry_governed_model_configuration.sql','6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f'],
  ['20270101041326_hammer_editorial_pointer_integrity.sql','add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae'],
  ['20270101064809_hearth_visual_group_decisions.sql','60abb48a1ff4011b46c1090ffa15735461e9b178be2f2cfcd1faf0c4f5866af8'],
  ['20270101113000_tongs_missing_asset_metadata.sql','a0dfe5c16f51b407df12fdc675149571a76c6c542100c78d7d4ab94f9e490d49'],
 ],'exact_separately_certified_anvil_accounting');
 assert.deepEqual(successors.map(f=>[f.name,f.sha256]),[
  ['20261229180953_hammer_retained_take_selection.sql','192e92da76432bd347fd364cbdb716ce3e1885b263de81f5c25641c04651aece'],
  ['20261229193408_anvil_asr_reservation_settlement.sql','eef141d9b28d586993e5cb0e87862c94db0770c5bbacfcfd4e12ab033d25c2d4'],
  ['20261230022736_canonical_platform_owner_entitlements.sql','79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8'],
 ],'exact_hammer_anvil_and_platform_owner_successors');
 assert.equal(all.length,55,'reviewed_B1_tail_membership');assert.equal(all.at(-1).version,DATABASE_TAIL_HEAD);
 assert.deepEqual(all.filter(r=>r.version<=DATABASE_PREFIX_HEAD).map(r=>r.version),NATIVE_LUNA_PREFIX_VERSIONS);
 const configPath='database/canonical-baseline-v1/supabase/config.toml',configBytes=git(configPath);
 assert.equal(databaseSha(configBytes),'855f55f7c2bf89aa84b80a0d6712fac47064bb9520eaca822df66895fdd64ad5','canonical_configuration_bytes');
 const canonicalConfig=configBytes.toString();
 assert.equal((canonicalConfig.match(/^port = 55322$/gm)||[]).length,1,'exact_local_db_port_patch');
 // This documented disposable-only projection prevents CLI remote/TLS fallback.
 const config=canonicalConfig.replace(/^port = 55322$/m,'port = 5432');
 const checkpoint26=all.filter(r=>r.version<=DATABASE_CHECKPOINT_HEAD);assert.equal(checkpoint26.length,26);assert.equal(checkpoint26.at(-1).version,DATABASE_CHECKPOINT_HEAD);
 return {lineage:'baseline-v1',all,successors,prefix:all.filter(r=>r.version<=DATABASE_PREFIX_HEAD),checkpoint26,config,
  canonicalConfigurationSha256:databaseSha(configBytes),localConfigurationSha256:databaseSha(config),
  projection:'db.port 55322 -> 5432 only; task namespace loopback; SSL disabled explicitly',
  versions:all.map(r=>r.version),head:DATABASE_TAIL_HEAD};
}
export function verifyPublicDatabaseCli(root){
 const file=resolve(root,DATABASE_CLI_PATH),item=lstatSync(file);
 assert.ok(item.isFile()&&!item.isSymbolicLink()&&item.nlink===1&&item.size===DATABASE_CLI_BYTES,'exact_public_tool_file');
 assert.equal(realpathSync(file).toLowerCase(),file.toLowerCase(),'public_tool_location');
 assert.equal(databaseSha(readFileSync(file)),DATABASE_CLI_SHA256,'pinned_public_CLI_archive');
 return {path:file,bytes:item.size,sha256:DATABASE_CLI_SHA256,source:'official GitHub supabase/cli v2.84.2 release'};
}
export const DATABASE_RESTRICT_DEFAULTS_SQL=['',' in schema public'].flatMap(scope=>['tables','sequences','functions'].map(kind=>
 `alter default privileges for role postgres${scope} revoke all on ${kind} from anon, authenticated, service_role;`)).join('\n');
export const DATABASE_BOOTSTRAP=`set -eu
umask 077
test "$(id -u)" = 100
while [ ! -f /tmp/forge-generated-isolation-approved ]; do sleep 0.1; done
test -z "$(ls -A /var/lib/postgresql/data)"
initdb -D /var/lib/postgresql/data --username=supabase_admin --auth-local=trust --auth-host=scram-sha-256 ${DATABASE_LOCALE_POLICY.explicitInitdbArguments} > /tmp/initdb.out 2>&1
test "$(stat -c '%a' /var/lib/postgresql/data)" = 700
printf "\\ninclude = '/etc/postgresql-custom/supautils.conf'\\n" >> /var/lib/postgresql/data/postgresql.conf
pg_ctl -D /var/lib/postgresql/data -o "-c listen_addresses=127.0.0.1 -c unix_socket_directories=/var/run/postgresql -c shared_preload_libraries=pg_stat_statements,pg_cron,pg_net,pg_tle -c session_preload_libraries=supautils -c cron.database_name=postgres -c cron.launch_active_jobs=off -c logging_collector=off -c log_statement=none -c log_min_messages=panic -c log_min_error_statement=panic -c ssl=off -c max_connections=50 -c shared_buffers=128MB" -l /tmp/postgres.out -w start
POSTGRES_DB=postgres POSTGRES_HOST=/var/run/postgresql POSTGRES_PASSWORD='' /docker-entrypoint-initdb.d/migrate.sh > /tmp/platform-bootstrap.out 2>&1
touch /tmp/forge-generated-provider-ready
exec sleep 3600
`;
export const DATABASE_BUDGETS=Object.freeze({db:{memory:2560,cpu:2},storage:{memory:512,cpu:.5},auth:{memory:256,cpu:.5},runner:{memory:768,cpu:.5}});
export function databaseContainerName(operationId,lane,kind){
 assert.match(operationId,/^[a-f0-9-]{36}$/);assert.ok(['permissive','restrictive'].includes(lane));assert.ok(Object.hasOwn(DATABASE_BUDGETS,kind));
 return `forge-production-db-${operationId.replaceAll('-','').slice(0,12)}-${lane}-${kind}`;
}
export function databaseContainerArgs({operationId,lane,kind,anchorId,candidateSha}){
 const name=databaseContainerName(operationId,lane,kind),db=kind==='db',budget=DATABASE_BUDGETS[kind];
 assert.match(candidateSha,/^[a-f0-9]{40}$/);if(!db)assert.match(anchorId,/^[a-f0-9]{64}$/);
 const uid=db?'100,gid=101':'1000,gid=1000';
 const args=['create','--name',name,'--label','forge.production.database.operation='+operationId,
  '--label','forge.production.database.candidate='+candidateSha,'--label','forge.production.database.lane='+lane,
  '--pull=never','--network',db?'none':'container:'+anchorId,'--read-only','--cap-drop=ALL',
  '--security-opt=no-new-privileges:true','--log-driver=none','--restart=no','--pids-limit=256','--ulimit','core=0',
  '--memory',budget.memory+'m','--memory-swap',budget.memory+'m','--cpus',String(budget.cpu),
  '--user',db?'100:101':'1000:1000','--tmpfs','/tmp:rw,noexec,nosuid,size=134217728,uid='+uid+',mode=0700'];
 if(db)args.push('--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=1610612736,uid=100,gid=101,mode=0700',
  '--tmpfs','/var/run/postgresql:rw,noexec,nosuid,size=4194304,uid=100,gid=101,mode=0700');
 if(kind==='storage')args.push('--tmpfs','/data:rw,noexec,nosuid,size=67108864,uid=1000,gid=1000,mode=0700');
 if(kind==='runner')args.push('--tmpfs','/tools:rw,exec,nosuid,nodev,size=201326592,uid=1000,gid=1000,mode=0700');
 const image=db?NATIVE_IMAGE_PINS.postgres:kind==='auth'?NATIVE_IMAGE_PINS.auth:NATIVE_IMAGE_PINS.storage;
 const shell=db?DATABASE_BOOTSTRAP:kind==='storage'?'set -eu; while [ ! -s /tmp/forge-generated-storage-start ]; do sleep 0.1; done; exec sh /tmp/forge-generated-storage-start':'exec sleep 3600';
 return [...args,'--entrypoint','sh',image,'-c',shell];
}
export function verifyDatabaseContainer(info,{operationId,lane,kind,candidateSha,id,anchorId},safety=true){
 assert.equal(info.Id,id,'exact_owned_id');assert.equal(info.Name,'/'+databaseContainerName(operationId,lane,kind),'exact_owned_name');
 assert.equal(info.Config.Labels['forge.production.database.operation'],operationId);
 assert.equal(info.Config.Labels['forge.production.database.candidate'],candidateSha);assert.equal(info.Config.Labels['forge.production.database.lane'],lane);
 assert.equal(info.Image,kind==='db'?NATIVE_IMAGE_PINS.postgres:kind==='auth'?NATIVE_IMAGE_PINS.auth:NATIVE_IMAGE_PINS.storage);
 if(!safety)return true;
 const h=info.HostConfig,budget=DATABASE_BUDGETS[kind];
 assert.equal(h.NetworkMode,kind==='db'?'none':'container:'+anchorId);assert.equal(h.Privileged,false);assert.equal(h.ReadonlyRootfs,true);
 assert.deepEqual(h.Binds??[],[]);assert.ok(info.Mounts.every(m=>m.Type==='tmpfs'));assert.deepEqual(h.PortBindings??{},{});
 assert.deepEqual(h.CapAdd??[],[]);assert.equal(h.SecurityOpt.length,1,'no_extra_security_options');
 for(const key of ['PidMode','IpcMode','UTSMode','UsernsMode','CgroupnsMode'])assert.notEqual(h[key],'host','no_host_namespace');
 for(const key of ['Devices','DeviceRequests','VolumesFrom','Links','ExtraHosts'])assert.deepEqual(h[key]??[],[],'no_'+key);
 assert.deepEqual(h.Sysctls??{},{});assert.deepEqual(h.DeviceCgroupRules??[],[]);
 assert.equal(h.LogConfig.Type,'none');assert.equal(h.RestartPolicy.Name,'no');assert.ok(h.CapDrop.includes('ALL'));
 assert.ok(h.SecurityOpt.some(s=>['no-new-privileges','no-new-privileges=true','no-new-privileges:true'].includes(s)));
 assert.equal(h.Memory,budget.memory*1024**2);assert.equal(h.MemorySwap,h.Memory);assert.equal(h.NanoCpus,budget.cpu*1e9);assert.equal(h.PidsLimit,256);
 assert.equal(info.Config.User,kind==='db'?'100:101':'1000:1000');
 assert.ok(h.Ulimits.some(r=>r.Name==='core'&&r.Soft===0&&r.Hard===0));
 const args=databaseContainerArgs({operationId,lane,kind,candidateSha,anchorId});
 const tmpfs=Object.fromEntries(args.flatMap((v,i)=>v==='--tmpfs'?[args[i+1]]:[]).map(v=>[v.slice(0,v.indexOf(':')),v.slice(v.indexOf(':')+1)]));
 assert.deepEqual(h.Tmpfs,tmpfs,'exact_tmpfs_including_exec_tool_exception');return true;
}
export function databaseJwt(secret,role,sub){
 const now=Math.floor(Date.now()/1000),head=[{alg:'HS256',typ:'JWT'},{role,...(sub?{sub}:{}),iss:'supabase',iat:now,exp:now+1800}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');
 return head+'.'+createHmac('sha256',secret).update(head).digest('base64url');
}
export const DATABASE_INSTALL_FILES=`const fs=require('node:fs'),crypto=require('node:crypto');let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{const q=JSON.parse(s),d='/tmp/forge-generated-db/supabase';fs.mkdirSync(d+'/migrations',{recursive:true});if(fs.existsSync(d+'/config.toml')){if(fs.readFileSync(d+'/config.toml','utf8')!==q.config)throw Error('config_drift');}else fs.writeFileSync(d+'/config.toml',q.config,{flag:'wx'});for(const f of q.files){if(!/^\\d{14}_[a-zA-Z0-9_]+[.]sql$/.test(f.name))throw Error('migration_name');const b=Buffer.from(f.base64,'base64');if(crypto.createHash('sha256').update(b).digest('hex')!==f.sha256)throw Error('migration_hash');const p=d+'/migrations/'+f.name;if(fs.existsSync(p)){if(!fs.readFileSync(p).equals(b))throw Error('migration_drift');}else fs.writeFileSync(p,b,{flag:'wx'});}});`;
export const DATABASE_NORMAL_CLI=`let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{const q=JSON.parse(s);const{spawnSync}=require('node:child_process');const r=spawnSync('/tools/supabase',['db','push','--db-url','postgresql://postgres@127.0.0.1:5432/postgres?sslmode=disable','--workdir','/tmp/forge-generated-db','--yes','--agent=no'],{env:{PATH:process.env.PATH,HOME:'/tmp',PGPASSWORD:q.password,SUPABASE_DB_PASSWORD:q.password},encoding:'utf8',timeout:120000,maxBuffer:4194304});if(r.status!==0){process.stderr.write((r.stderr||r.stdout||'migration_failed').replaceAll(q.password,'[target-secret]'));process.exit(1);}process.stdout.write('NORMAL_CLI_MIGRATIONS_COMPLETE');});`;
export const DATABASE_HTTP_CLIENT=`let s='';for await(const c of process.stdin)s+=c;const q=JSON.parse(s);if(!q.path.startsWith('/')||q.path.startsWith('//'))throw Error('fixed_local_path');const r=await fetch('http://127.0.0.1:5000'+q.path,{method:q.method,headers:{Authorization:'Bearer '+q.token,...q.headers},body:q.body===null?undefined:Buffer.from(q.body,'base64'),signal:AbortSignal.timeout(10000)});const b=Buffer.from(await r.arrayBuffer());if(b.length>1048576)throw Error('generated_response_bound');console.log(JSON.stringify({status:r.status,headers:{etag:r.headers.get('etag'),contentType:r.headers.get('content-type')},body:b.toString('base64')}));`;
export function* publicDatabaseToolChunks(bytes){
 assert.ok(Buffer.isBuffer(bytes)&&bytes.length===DATABASE_CLI_BYTES,'exact_public_tool_archive_length');
 for(let offset=0;offset<bytes.length;offset+=8*1024**2){const chunk=bytes.subarray(offset,offset+8*1024**2);
  const value={offset,total:bytes.length,sha256:databaseSha(chunk),base64:chunk.toString('base64')};
  assert.ok(Buffer.byteLength(JSON.stringify(value))<16*1024**2,'bounded_public_tool_stdin_chunk');yield value;
 }
}
// docker cp refuses read-only container rootfs even for a writable tmpfs. This
// stdin writer preserves read-only root and writes only one fixed public-tool
// pathname. Ordered chunks are transport frames, not separate approval output.
export const DATABASE_TOOL_CHUNK_WRITER=`const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{const q=JSON.parse(s);assert.ok(Number.isInteger(q.offset)&&q.offset>=0&&q.offset%8388608===0&&q.total===29936583);const b=Buffer.from(q.base64,'base64');assert.equal(b.length,Math.min(8388608,q.total-q.offset));assert.ok(b.length>0);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),q.sha256);const p='/tools/supabase.tar.gz';if(q.offset===0)fs.writeFileSync(p,b,{flag:'wx',mode:384});else{const fd=fs.openSync(p,'r+');try{const st=fs.fstatSync(fd);assert.ok(st.isFile()&&st.nlink===1);assert.equal(st.size,q.offset);assert.equal(fs.writeSync(fd,b,0,b.length,q.offset),b.length);}finally{fs.closeSync(fd);}}process.stdout.write('PUBLIC_TOOL_CHUNK_STAGED');});`;
// Preserve every canonical row from the unchanged catalog query. Hash exact
// canonical UTF-8 at its source instead of transporting megabytes of repeated
// function text. Default ACL details are additionally retained for the declared
// six-target ambient-default fixture comparison. This is generated evidence,
// unrelated to the protected authentic inspection inventory contract.
export const DATABASE_CATALOG_COMMITMENTS_SQL=`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='30s';SET LOCAL lock_timeout='2s';
SET LOCAL idle_in_transaction_session_timeout='30s';SET LOCAL transaction_timeout='60s';
SET LOCAL search_path=pg_catalog;
WITH frozen_rows AS MATERIALIZED(SELECT value->>'category' category,value->>'identity' identity,value->>'canonical' canonical
 FROM jsonb_array_elements((${INTERVENTION_CATALOG_SQL})::jsonb) value), source_summary AS(
 SELECT count(*) row_count,encode(sha256(convert_to(string_agg(category||'|'||identity||'|'||
 encode(sha256(convert_to(canonical,'UTF8')),'hex'),E'\\n' ORDER BY (category||'|'||identity) COLLATE "C"),'UTF8')),'hex') aggregate_sha256 FROM frozen_rows), committed AS(
 SELECT category,identity,encode(sha256(convert_to(canonical,'UTF8')),'hex') sha256,
 CASE WHEN category='default_acl' THEN canonical ELSE NULL END canonical FROM frozen_rows)
SELECT encode(convert_to(jsonb_build_object('schema','forge.generated-catalog-native-commitments.v1',
 'canonicalQuerySha256','${CATALOG_QUERY_SHA256}','rowCount',count(*),
 'sourceRowCount',(SELECT row_count FROM source_summary),'sourceAggregateSha256',(SELECT aggregate_sha256 FROM source_summary),
 'rows',jsonb_agg(to_jsonb(c) ORDER BY category COLLATE "C",identity COLLATE "C"))::text,'UTF8'),'base64') FROM committed c;
ROLLBACK;`;
export const DATABASE_PREFIX_CATALOG_COMMITMENTS_SQL=DATABASE_CATALOG_COMMITMENTS_SQL
 .replace('SET LOCAL search_path=pg_catalog;\n','')
 .replace("'rows',jsonb_agg", "'captureSearchPath',current_setting('search_path'),'rows',jsonb_agg");
export const DATABASE_CATALOG_SNAPSHOT_USER='supabase_admin';
export const DATABASE_CATALOG_ROLE_COMMITMENTS_SQL=DATABASE_CATALOG_COMMITMENTS_SQL.replace("'rows',jsonb_agg",
 "'captureCurrentUser',current_user,'captureSessionUser',session_user,'captureSearchPath',current_setting('search_path'),'rows',jsonb_agg");
const catalogSplitSql=(expression,delimiter)=>`CASE WHEN ${expression}='' THEN ARRAY['']::text[] ELSE string_to_array(${expression},${delimiter}) END`;
export function databaseCatalogCheckpointSql(){
 const capture=catalogLoCapturePrefix('prefix26',INTERVENTION_CATALOG_SQL);
 return capture.sql+'\n'+DATABASE_CATALOG_COMMITMENTS_SQL
  .replace(`SELECT value->>'category' category,value->>'identity' identity,value->>'canonical' canonical\n FROM jsonb_array_elements((${INTERVENTION_CATALOG_SQL})::jsonb) value`,catalogLoRowsSql('prefix26'))
  .replace("'rows',jsonb_agg",`'snapshot',${catalogLoSnapshotJsonSql('prefix26')},${capture.receiptFieldsSql},'captureCurrentUser',current_user,'captureSessionUser',session_user,'captureSearchPath',current_setting('search_path'),'rows',jsonb_agg`)
  +'\n'+capture.clearSql;
}
export function databaseCatalogDeltaSql(beforeSnapshot){
 validateCatalogLoSnapshot(beforeSnapshot);const capture=catalogLoCapturePrefix('final55',INTERVENTION_CATALOG_SQL);
 return `${capture.sql}
SET statement_timeout='30s';SET lock_timeout='2s';SET idle_in_transaction_session_timeout='30s';SET transaction_timeout='60s';
CREATE TEMP TABLE forge_generated_catalog_before(category text COLLATE "C" NOT NULL,identity text COLLATE "C" NOT NULL,canonical text NOT NULL,PRIMARY KEY(category,identity));
CREATE TEMP TABLE forge_generated_catalog_after(LIKE pg_temp.forge_generated_catalog_before INCLUDING ALL);
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path=pg_catalog;
INSERT INTO pg_temp.forge_generated_catalog_before ${catalogLoRowsSql(beforeSnapshot.oid)};
INSERT INTO pg_temp.forge_generated_catalog_after ${catalogLoRowsSql('final55')};
WITH before_summary AS(select count(*) row_count,encode(sha256(convert_to(string_agg(category||'|'||identity||'|'||encode(sha256(convert_to(canonical,'UTF8')),'hex'),E'\n' ORDER BY(category||'|'||identity)COLLATE "C"),'UTF8')),'hex') aggregate_sha256 from pg_temp.forge_generated_catalog_before),
 after_summary AS(select count(*) row_count,encode(sha256(convert_to(string_agg(category||'|'||identity||'|'||encode(sha256(convert_to(canonical,'UTF8')),'hex'),E'\n' ORDER BY(category||'|'||identity)COLLATE "C"),'UTF8')),'hex') aggregate_sha256 from pg_temp.forge_generated_catalog_after),
 committed AS(select category,identity,encode(sha256(convert_to(canonical,'UTF8')),'hex') sha256,case when category='default_acl' then canonical else null end canonical from pg_temp.forge_generated_catalog_after),
 changes AS(select coalesce(b.category,a.category) category,coalesce(b.identity,a.identity) identity,
 case when b.category is null then 'ADDED' when a.category is null then 'DELETED' else 'CHANGED' end change,
 case when b.category is null then null else jsonb_build_object('sha256',encode(sha256(convert_to(b.canonical,'UTF8')),'hex'),'canonical',b.canonical) end "before",
 case when a.category is null then null else jsonb_build_object('sha256',encode(sha256(convert_to(a.canonical,'UTF8')),'hex'),'canonical',a.canonical) end "after"
 from pg_temp.forge_generated_catalog_before b full join pg_temp.forge_generated_catalog_after a using(category,identity) where b.canonical is distinct from a.canonical),
 original_document AS(SELECT jsonb_build_object('schema','forge.generated-catalog-complete-delta.v1','canonicalQuerySha256','${CATALOG_QUERY_SHA256}',
 'captureCurrentUser',current_user,'captureSessionUser',session_user,'captureSearchPath',current_setting('search_path'),'beforeSnapshot',${catalogLoSnapshotJsonSql(beforeSnapshot.oid)},'afterSnapshot',${catalogLoSnapshotJsonSql('final55')},${capture.receiptFieldsSql},
 'beforeSourceRowCount',(select row_count from before_summary),'beforeSourceAggregateSha256',(select aggregate_sha256 from before_summary),
 'afterCatalog',(select jsonb_build_object('schema','forge.generated-catalog-native-commitments.v1','canonicalQuerySha256','${CATALOG_QUERY_SHA256}',
 'rowCount',count(*),'sourceRowCount',(select row_count from after_summary),'sourceAggregateSha256',(select aggregate_sha256 from after_summary),
 'rows',jsonb_agg(to_jsonb(c)order by category COLLATE "C",identity COLLATE "C"))from committed c),
 'changes',coalesce((select jsonb_agg(to_jsonb(d)order by category COLLATE "C",identity COLLATE "C")from changes d),'[]'::jsonb)) document),
 canonical_parts AS MATERIALIZED(SELECT r.change_ordinal,p.side,p.part->>'canonical' canonical FROM original_document,
 LATERAL jsonb_array_elements(document->'changes')WITH ORDINALITY r(c,change_ordinal),
 LATERAL(VALUES(0,r.c->'before'),(1,r.c->'after'))p(side,part) WHERE p.part<>'null'::jsonb),
 canonical_chunks AS MATERIALIZED(SELECT p.change_ordinal,p.side,l.line_ordinal,s.chunk_ordinal,s.segment COLLATE "C" segment FROM canonical_parts p,
 LATERAL unnest(${catalogSplitSql('p.canonical',"chr(92)||'n'")})WITH ORDINALITY l(line,line_ordinal),
 LATERAL unnest(${catalogSplitSql('l.line',"', '")})WITH ORDINALITY s(segment,chunk_ordinal)),
 segment_dictionary AS MATERIALIZED(SELECT segment,row_number()OVER(ORDER BY segment COLLATE "C")-1 id FROM(
 SELECT DISTINCT segment FROM canonical_chunks)unique_segments),
 referenced_chunks AS MATERIALIZED(SELECT c.change_ordinal,c.side,c.line_ordinal,c.chunk_ordinal,d.id FROM canonical_chunks c JOIN segment_dictionary d USING(segment)),
 referenced_lines AS MATERIALIZED(SELECT change_ordinal,side,line_ordinal,jsonb_agg(id ORDER BY chunk_ordinal)refs FROM referenced_chunks GROUP BY change_ordinal,side,line_ordinal),
 canonical_references AS MATERIALIZED(SELECT change_ordinal,side,jsonb_agg(refs ORDER BY line_ordinal)refs FROM referenced_lines GROUP BY change_ordinal,side),
 compact_document AS(SELECT document,jsonb_build_object('schema','forge.generated-catalog-complete-delta-wire.v2',
 'canonicalSegments',coalesce((SELECT jsonb_agg(segment ORDER BY id)FROM segment_dictionary),'[]'::jsonb),
 'canonicalQuerySha256',document->'canonicalQuerySha256','capture',jsonb_build_array(document->'captureCurrentUser',document->'captureSessionUser',document->'captureSearchPath'),
 'snapshots',jsonb_build_array(document->'beforeSnapshot',document->'afterSnapshot'),'loCapture',document->'loCapture',
 'beforeSource',jsonb_build_array(document->'beforeSourceRowCount',document->'beforeSourceAggregateSha256'),
 'afterCatalog',jsonb_build_array(document#>'{afterCatalog,rowCount}',document#>'{afterCatalog,sourceRowCount}',document#>'{afterCatalog,sourceAggregateSha256}',
 (SELECT jsonb_agg(jsonb_build_array(r->'category',r->'identity',r->'sha256',r->'canonical')ORDER BY ordinal) FROM jsonb_array_elements(document#>'{afterCatalog,rows}') WITH ORDINALITY t(r,ordinal))),
 'changes',(SELECT coalesce(jsonb_agg(jsonb_build_array(r->'category',r->'identity',r->'change',
 CASE WHEN r->'before'='null'::jsonb THEN 'null'::jsonb ELSE jsonb_build_array(r#>'{before,sha256}',b.refs) END,
 CASE WHEN r->'after'='null'::jsonb THEN 'null'::jsonb ELSE jsonb_build_array(r#>'{after,sha256}',a.refs) END)ORDER BY ordinal),'[]'::jsonb)
 FROM jsonb_array_elements(document->'changes')WITH ORDINALITY t(r,ordinal)
 LEFT JOIN canonical_references b ON b.change_ordinal=t.ordinal AND b.side=0
 LEFT JOIN canonical_references a ON a.change_ordinal=t.ordinal AND a.side=1)) compact FROM original_document),
 measured AS(SELECT document,compact,octet_length(convert_to(document::text,'UTF8')) original_bytes,octet_length(convert_to(compact::text,'UTF8')) compact_bytes FROM compact_document)
SELECT CASE WHEN compact_bytes<=${DATABASE_CATALOG_OUTPUT_MAX_BYTES-1} THEN compact ELSE jsonb_build_object('schema','forge.generated-catalog-delta-output-hold.v1','status','HOLD_OUTPUT_LIMIT',
 'originalBytes',original_bytes,'compactBytes',compact_bytes,'limitBytes',${DATABASE_CATALOG_OUTPUT_MAX_BYTES},'sourceRows',(SELECT row_count FROM after_summary),'changeRows',(SELECT count(*)FROM changes),
 'categoryBytes',coalesce((SELECT jsonb_agg(jsonb_build_array(category,n,bytes)ORDER BY category COLLATE "C")FROM(SELECT category,count(*)n,
 sum(coalesce(octet_length(convert_to("before"->>'canonical','UTF8')),0)+coalesce(octet_length(convert_to("after"->>'canonical','UTF8')),0))bytes FROM changes GROUP BY category)scoped_category_stats),'[]'::jsonb),
 'dictionarySegments',(SELECT count(*)FROM segment_dictionary),'dictionaryBytes',(SELECT coalesce(sum(octet_length(convert_to(segment,'UTF8'))),0)FROM segment_dictionary)) END FROM measured;
ROLLBACK;
DROP TABLE pg_temp.forge_generated_catalog_before,pg_temp.forge_generated_catalog_after;
${capture.clearSql}`;
}
export function nativeGeneratedCatalogCheckpoint(value){
 const{snapshot,loCapture,captureSearchPath,captureCurrentUser,captureSessionUser,...catalog}=value;assert.equal(captureSearchPath,'pg_catalog');
 assert.equal(captureCurrentUser,DATABASE_CATALOG_SNAPSHOT_USER);assert.equal(captureSessionUser,DATABASE_CATALOG_SNAPSHOT_USER);validateCatalogLoSnapshot(snapshot);validateCatalogLoCaptureReceipt(loCapture,snapshot);assert.equal(loCapture.stage,'prefix26');
 const result=nativeGeneratedCatalogDocument(catalog);assert.equal(loCapture.readOnly.rowCount,result.objectCount);
 return{snapshot,loCapture,captureSearchPath,authority:{currentUser:captureCurrentUser,sessionUser:captureSessionUser,searchPath:captureSearchPath},catalog:result};
}
export function nativeGeneratedNormalCatalogCapture(value){
 const{captureCurrentUser,captureSessionUser,captureSearchPath,...catalog}=value;assert.equal(captureCurrentUser,'postgres');assert.equal(captureSessionUser,'postgres');assert.equal(captureSearchPath,'pg_catalog');
 return{authority:{currentUser:captureCurrentUser,sessionUser:captureSessionUser,searchPath:captureSearchPath},catalog:nativeGeneratedCatalogDocument(catalog)};
}
export function requireCatalogRoleEquivalence(normal,adminCatalog,adminAuthority){
 assert.deepEqual(normal.authority,{currentUser:'postgres',sessionUser:'postgres',searchPath:'pg_catalog'});
 assert.deepEqual(adminAuthority,{currentUser:DATABASE_CATALOG_SNAPSHOT_USER,sessionUser:DATABASE_CATALOG_SNAPSHOT_USER,searchPath:'pg_catalog'});
 assert.equal(normal.catalog.objectCount,adminCatalog.objectCount,'catalog_role_row_count');assert.equal(normal.catalog.contractSha256,adminCatalog.contractSha256,'catalog_role_aggregate');
 assert.deepEqual(normal.catalog.entries,adminCatalog.entries,'catalog_role_complete_membership');assert.deepEqual(normal.catalog.comparisonRows,adminCatalog.comparisonRows,'catalog_role_default_ACL_canonical');
 return{normalAuthority:normal.authority,adminAuthority,objectCount:normal.catalog.objectCount,contractSha256:normal.catalog.contractSha256,allMembershipAndCommitmentsEqual:true,noRoleOrGrantMutation:true};
}
export function validateGeneratedCatalogDelta(value,before){
 assert.deepEqual(Object.keys(value??{}).sort(),['afterCatalog','afterSnapshot','beforeSnapshot','beforeSourceAggregateSha256','beforeSourceRowCount','canonicalQuerySha256','captureCurrentUser','captureSearchPath','captureSessionUser','changes','loCapture','schema']);
 assert.equal(value.schema,'forge.generated-catalog-complete-delta.v1');assert.equal(value.canonicalQuerySha256,CATALOG_QUERY_SHA256);assert.equal(value.captureSearchPath,'pg_catalog');
 assert.equal(value.captureCurrentUser,DATABASE_CATALOG_SNAPSHOT_USER);assert.equal(value.captureSessionUser,DATABASE_CATALOG_SNAPSHOT_USER);
 validateCatalogLoSnapshot(value.beforeSnapshot);validateCatalogLoSnapshot(value.afterSnapshot);assert.notEqual(value.beforeSnapshot.oid,value.afterSnapshot.oid,'two_distinct_server_created_LOs');assert.deepEqual(value.beforeSnapshot,before.snapshot,'pre_tail_snapshot_bytes_must_not_change');
 assert.equal(value.afterSnapshot.ownerOid,value.beforeSnapshot.ownerOid,'same_existing_snapshot_owner');
 validateCatalogLoCaptureReceipt(value.loCapture,value.afterSnapshot);assert.equal(value.loCapture.stage,'final55');assert.notEqual(value.loCapture.nonce,before.loCapture.nonce,'fresh_capture_nonce');
 assert.equal(value.beforeSourceRowCount,before.catalog.objectCount);assert.equal(value.beforeSourceAggregateSha256,before.catalog.contractSha256);const after=nativeGeneratedCatalogDocument(value.afterCatalog);assert.equal(value.loCapture.readOnly.rowCount,after.objectCount);
 const key=row=>row.category+'|'+row.identity,left=new Map(before.catalog.entries.map(row=>[key(row),row])),right=new Map(after.entries.map(row=>[key(row),row]));
 const expected=[...new Set([...left.keys(),...right.keys()])].filter(k=>left.get(k)?.sha256!==right.get(k)?.sha256).sort((a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b)));
 assert.ok(Array.isArray(value.changes));assert.equal(value.changes.length,expected.length,'complete_catalog_delta_membership');
 for(let i=0;i<expected.length;i++){const row=value.changes[i];assert.deepEqual(Object.keys(row).sort(),['after','before','category','change','identity']);const k=key(row);assert.equal(k,expected[i],'complete_ordered_delta_key');
  assert.equal(row.change,!left.has(k)?'ADDED':!right.has(k)?'DELETED':'CHANGED');
  for(const[name,map]of[['before',left],['after',right]]){const source=map.get(k);if(!source){assert.equal(row[name],null);continue;}assert.deepEqual(Object.keys(row[name]??{}).sort(),['canonical','sha256']);assert.equal(typeof row[name].canonical,'string');assert.equal(row[name].sha256,source.sha256);assert.equal(databaseSha(row[name].canonical),source.sha256,'complete_changed_canonical_UTF8_commitment');}
 }
 return{catalog:after,observations:{schema:value.schema,loCapture:value.loCapture,captureSearchPath:value.captureSearchPath,authority:{currentUser:value.captureCurrentUser,sessionUser:value.captureSessionUser,searchPath:value.captureSearchPath},beforeSnapshot:value.beforeSnapshot,afterSnapshot:value.afterSnapshot,
  beforeSourceRowCount:value.beforeSourceRowCount,beforeSourceAggregateSha256:value.beforeSourceAggregateSha256,afterSourceRowCount:after.objectCount,afterSourceAggregateSha256:after.contractSha256,
  changes:value.changes,completeDeltaMembershipVerified:true,allOriginalCanonicalFieldsCommitted:true,expectationAdoptedByThisObservation:false}};
}
// One lossless wire document. Tuple positions preserve every original field;
// there is no filtering, partial publication or additional output channel.
export function expandGeneratedCatalogDeltaWire(value){
 if(value?.schema==='forge.generated-catalog-delta-output-hold.v1'){
  assert.deepEqual(Object.keys(value).sort(),['categoryBytes','changeRows','compactBytes','dictionaryBytes','dictionarySegments','limitBytes','originalBytes','schema','sourceRows','status']);
  for(const field of ['changeRows','compactBytes','dictionaryBytes','dictionarySegments','limitBytes','originalBytes','sourceRows'])assert.ok(Number.isSafeInteger(value[field])&&value[field]>=0);
  assert.ok(Array.isArray(value.categoryBytes)&&value.categoryBytes.length<=32);let previousCategory='',changedRows=0,canonicalBytes=0;for(const row of value.categoryBytes){assert.ok(Array.isArray(row)&&row.length===3);assert.match(row[0],/^[a-z_]{1,64}$/);assert.ok(row[0]>previousCategory);previousCategory=row[0];for(const n of row.slice(1))assert.ok(Number.isSafeInteger(n)&&n>=0);changedRows+=row[1];canonicalBytes+=row[2];}
  assert.equal(changedRows,value.changeRows);assert.ok(canonicalBytes<=2*DATABASE_CATALOG_SNAPSHOT_MAX_BYTES&&value.dictionaryBytes<=canonicalBytes);
  assert.equal(value.limitBytes,DATABASE_CATALOG_OUTPUT_MAX_BYTES);assert.ok(value.compactBytes>=value.limitBytes);assert.equal(value.status,'HOLD_OUTPUT_LIMIT');
  throw Error('complete_catalog_delta_output_HOLD '+JSON.stringify(value));
 }
 assert.deepEqual(Object.keys(value??{}).sort(),['afterCatalog','beforeSource','canonicalQuerySha256','canonicalSegments','capture','changes','loCapture','schema','snapshots']);
 assert.equal(value.schema,'forge.generated-catalog-complete-delta-wire.v2');
 const tuple=(v,n)=>{assert.ok(Array.isArray(v)&&v.length===n,'complete_catalog_wire_tuple');return v;};
 const[captureCurrentUser,captureSessionUser,captureSearchPath]=tuple(value.capture,3),[beforeSnapshot,afterSnapshot]=tuple(value.snapshots,2),[beforeSourceRowCount,beforeSourceAggregateSha256]=tuple(value.beforeSource,2);
 const[rowCount,sourceRowCount,sourceAggregateSha256,rows]=tuple(value.afterCatalog,4);assert.ok(Array.isArray(rows));assert.ok(Array.isArray(value.changes));
 assert.ok(Array.isArray(value.canonicalSegments));const used=new Set(),segments=value.canonicalSegments,segmentBytes=[],pendingParts=[];let prior=null,expandedBytes=0;
 for(const text of segments){assert.equal(typeof text,'string');const bytes=Buffer.from(text,'utf8');assert.equal(bytes.toString('utf8'),text,'well_formed_UTF8_segment');if(prior!==null)assert.ok(Buffer.compare(prior,bytes)<0,'unique_C_sorted_segments');prior=bytes;segmentBytes.push(bytes.length);}
 const part=v=>{if(v===null)return null;const[sha256,lines]=tuple(v,2);assert.ok(Array.isArray(lines)&&lines.length>0,'complete_ordered_canonical_lines');let bytes=2*(lines.length-1);
  for(const line of lines){assert.ok(Array.isArray(line)&&line.length>0,'complete_ordered_canonical_segments');bytes+=2*(line.length-1);for(const ref of line){assert.ok(Number.isSafeInteger(ref)&&ref>=0&&ref<segments.length,'valid_segment_reference');used.add(ref);bytes+=segmentBytes[ref];assert.ok(bytes<=DATABASE_CATALOG_SNAPSHOT_MAX_BYTES,'decoded_canonical_body_snapshot_budget');}}
  expandedBytes+=bytes;assert.ok(expandedBytes<=2*DATABASE_CATALOG_SNAPSHOT_MAX_BYTES,'decoded_canonical_aggregate_snapshot_budget');
  const output={sha256,canonical:null};pendingParts.push({output,lines,bytes});return output;};
 const result={schema:'forge.generated-catalog-complete-delta.v1',canonicalQuerySha256:value.canonicalQuerySha256,captureCurrentUser,captureSessionUser,captureSearchPath,beforeSnapshot,afterSnapshot,loCapture:value.loCapture,beforeSourceRowCount,beforeSourceAggregateSha256,
  afterCatalog:{schema:'forge.generated-catalog-native-commitments.v1',canonicalQuerySha256:value.canonicalQuerySha256,rowCount,sourceRowCount,sourceAggregateSha256,rows:rows.map(v=>{const[category,identity,sha256,canonical]=tuple(v,4);return{category,identity,sha256,canonical};})},
  changes:value.changes.map(v=>{const[category,identity,change,before,after]=tuple(v,5);return{category,identity,change,before:part(before),after:part(after)};})};
 assert.equal(used.size,segments.length,'all_dictionary_segments_must_be_used');
 // Every reference and both aggregate budgets are accepted before any join.
 for(const{output,lines,bytes}of pendingParts){output.canonical=lines.map(line=>line.map(ref=>segments[ref]).join(', ')).join('\\n');assert.equal(Buffer.byteLength(output.canonical,'utf8'),bytes);}
 return result;
}
export function decodeGeneratedCatalogDeltaWire(text){
 assert.equal(typeof text,'string');assert.ok(Buffer.byteLength(text,'utf8')+1<=DATABASE_CATALOG_OUTPUT_MAX_BYTES,'complete_wire_plus_psql_LF_must_fit_aggregate_limit');
 return expandGeneratedCatalogDeltaWire(JSON.parse(text));
}
function readApprovedCatalogReference(root,path,pins){
 const expectedBytes=readFileSync(resolve(root,path)),compatibilityBytes=readFileSync(resolve(root,DATABASE_WRAPPERS_COMPATIBILITY_PATH));
 assert.equal(databaseSha(expectedBytes),pins.rawSha256);
 assert.equal(databaseSha(compatibilityBytes),'8b82e58a85b835641c42738a51e695b05b4c7871ae922a48dd192dca303defc1');
 const expected=JSON.parse(expectedBytes),compatibility=JSON.parse(compatibilityBytes);
 assert.equal(expected.objectCount,16645);assert.equal(expected.querySha256,'80525c5dbaf1f40fb3c0f88370f4a361075b8c7d0a36f397c4fad339899a3f7f');
 assert.equal(expected.contractSha256,pins.legacyAggregateSha256);
 // Existing normalizer validates the original stored ordering/aggregate and
 // rejects every extension difference except the already approved exact pair.
 const checked=normalizeCatalogForProduction(expected,compatibility);assert.equal(checked.changed,false);
 const entries=[...expected.entries].sort((a,b)=>{const x=a.category+'|'+a.identity,y=b.category+'|'+b.identity;return x<y?-1:x>y?1:0;});
 const cAggregate=databaseSha(entries.map(e=>`${e.category}|${e.identity}|${e.sha256}`).join('\n'));
 assert.equal(cAggregate,pins.cAggregateSha256);
 return {entries,compatibility,rawSha256:databaseSha(expectedBytes),legacyAggregateSha256:expected.contractSha256,cAggregateSha256:cAggregate,
  rawQueryFileSha256:expected.querySha256,framedQuerySha256:CATALOG_QUERY_SHA256,sourceCommit:expected.sourceCommit};
}
export const readApprovedPrefixCatalog=root=>readApprovedCatalogReference(root,DATABASE_PREFIX_EXPECTED_PATH,{
 rawSha256:'aa5700fd825838b95f15514047c7306130087d4695a8ccc029f9febbd0c71499',legacyAggregateSha256:'65bca0ba3569907314bbe3529419018fbb8c63fda48e3f5100d193e03375813a',cAggregateSha256:'db5382822943d2e284fcb13777c9d608ee278f1c188620bea79201d2bd9daa6f'});
export const readApprovedCheckpointCatalog=root=>readApprovedCatalogReference(root,DATABASE_CHECKPOINT_EXPECTED_PATH,{
 rawSha256:'fef1a6263a81f9facefd485958b489573b18c2dca08f7dd1c54ae26086f24e0e',legacyAggregateSha256:'aab422c5c3b9f6de281d3b5ee181063b1f0fe31040d348233cf888fd37ceeee4',cAggregateSha256:'ed55b1897bea55053c58b6dd8f4c47a16cc9dbfe729de3ccb09052fbf1ddebb9'});
export function compareApprovedPrefixCatalog(actual,reference,captureSearchPath){
 assert.ok(typeof captureSearchPath==='string'&&captureSearchPath.length>0&&captureSearchPath.length<=4096,'actual_default_search_path_observed');
 const normalized=normalizeCatalogForProduction({schema:'forge.canonical-baseline-application-catalog-fingerprint.v1',objectCount:actual.objectCount,
  entries:actual.entries,contractSha256:actual.contractSha256},reference.compatibility);
 const expected=new Map(reference.entries.map(row=>[row.category+'|'+row.identity,row.sha256]));
 const observed=new Map(normalized.catalog.entries.map(row=>[row.category+'|'+row.identity,row.sha256])),mismatches=[];
 for(const key of new Set([...expected.keys(),...observed.keys()]))if(expected.get(key)!==observed.get(key))mismatches.push({identity:key,expected:expected.get(key)??null,actual:observed.get(key)??null});
 return {status:mismatches.length===0?'PASS_APPROVED_PREFIX':'MISMATCH',expectedRawSha256:reference.rawSha256,
  expectedLegacyAggregateSha256:reference.legacyAggregateSha256,expectedCFramedAggregateSha256:reference.cAggregateSha256,
  rawQueryFileSha256:reference.rawQueryFileSha256,framedQuerySha256:reference.framedQuerySha256,expectedCount:reference.entries.length,actualCount:actual.objectCount,
  actualUnmodifiedAggregateSha256:actual.contractSha256,actualAfterExistingWrappersExceptionSha256:normalized.contractSha256,
  wrapperCompatibilityApplied:normalized.changed,wrapperSourceSha256:normalized.sourceFingerprint,
  captureSearchPath,historicalSearchPathRecorded:false,context:'Connection default faithfully left unset; historical capture did not record its complete search_path.',
  defaultAclRowsExcluded:false,mismatchCount:mismatches.length,mismatches:mismatches.slice(0,20)};
}
export function validateReviewedCurrent55Contract(value){
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value));
 assert.equal(value.schema,'forge.canonical-baseline-application-catalog-fingerprint.v1');assert.equal(value.contractVersion,1);
 assert.equal(value.status,'REVIEWED_VERSIONED_EXPECTED55_CONTRACT');assert.equal(value.lineage,'baseline-v1');assert.equal(value.migrationCount,55);assert.equal(value.headVersion,DATABASE_TAIL_HEAD);
 assert.equal(value.querySha256,'80525c5dbaf1f40fb3c0f88370f4a361075b8c7d0a36f397c4fad339899a3f7f');assert.equal(value.canonicalQuerySha256,CATALOG_QUERY_SHA256);assert.equal(value.catalogContext,'search_path=pg_catalog');
 assert.equal(value.ordering,'C bytewise(category|identity)');assert.equal(value.aggregateFraming,'UTF8(category|identity|sha256) lines joined by LF, without finalLF');
 assert.equal(value.objectCount,17145);assert.ok(Array.isArray(value.entries)&&value.entries.length===value.objectCount);let previous=null;
 for(const row of value.entries){assert.deepEqual(Object.keys(row).sort(),['category','identity','sha256']);assert.ok(typeof row.category==='string'&&row.category&&typeof row.identity==='string'&&row.identity);assert.match(row.sha256,/^[a-f0-9]{64}$/);
  const key=Buffer.from(row.category+'|'+row.identity,'utf8');if(previous!==null)assert.ok(Buffer.compare(previous,key)<0,'complete_unique_C_ordered_expected_membership');previous=key;}
 assert.equal(databaseSha(value.entries.map(row=>row.category+'|'+row.identity+'|'+row.sha256).join('\n')),DATABASE_CURRENT55_EXPECTED_AGGREGATE_SHA256);assert.equal(value.contractSha256,DATABASE_CURRENT55_EXPECTED_AGGREGATE_SHA256);
 assert.equal(value.entries.filter(row=>row.category==='default_acl').length,9,'all_nine_default_ACL_rows_required');
 assert.equal(value.sourceReviewedCandidate?.sha256,'c24a4ffbfdacc8ec01f803820b35d688abfb0d4bd996a1e8661b25d9023880b4');
 assert.equal(value.sourceProvenance?.completeIndependentSourceReview?.sha256,'eea0d9d7b03b792bebbf61bd990ac454cd6297b83f68fc5b3b2b87dfb138654d');
 assert.equal(value.sourceProvenance.all29ForwardSourcesReviewed,true);assert.equal(value.sourceProvenance.defaultAclRowsExcluded,false);assert.equal(value.sourceProvenance.strictFrozenPredecessorsPreserved,true);
 assert.deepEqual(value.sourceProvenance.completeDelta,{added:502,changed:57,deleted:2,totalKeys:561,sourceMatchedKeys:561,unknownFields:0,completeCanonicalBodyHashesRecomputed:true,dependencyChangedDistinctTriples:777,dependencyAddedInstances:799,dependencyDeletedInstances:14,dependencyUnknownTriples:0});
 assert.ok(Array.isArray(value.sourceProvenance.source55Pins)&&value.sourceProvenance.source55Pins.length===55);
 for(let i=0;i<55;i++){const row=value.sourceProvenance.source55Pins[i];assert.equal(row.ordinal,i+1);assert.match(row.version,/^[0-9]{14}$/);assert.match(row.sha256,/^[a-f0-9]{64}$/);assert.ok(typeof row.path==='string'&&Number.isSafeInteger(row.bytes)&&row.bytes>0);if(i)assert.ok(value.sourceProvenance.source55Pins[i-1].version<row.version);}
 assert.equal(value.base26ContextBridge?.strictFrozenExpectedRawSha256,'fef1a6263a81f9facefd485958b489573b18c2dca08f7dd1c54ae26086f24e0e');assert.equal(value.base26ContextBridge.strictGate?.status,'PASS_APPROVED_PREFIX');
 assert.equal(value.base26ContextBridge.pgCatalogBeforeCount,16645);assert.equal(value.base26ContextBridge.pgCatalogBeforeAggregate,'22362025bcff0bdd0a38819cd7b3a93c31ead5d164fb1868c57a9d42b0d9fa81');assert.equal(value.base26ContextBridge.noSchemaMutationBetweenStrictAndPgCatalogCapture,true);
 assert.equal(value.wrappersException?.existingOnly,true);assert.equal(value.wrappersException.compatibilityRawSha256,'8b82e58a85b835641c42738a51e695b05b4c7871ae922a48dd192dca303defc1');assert.deepEqual(value.wrappersException.changedKeys,['extension|wrappers']);assert.equal(value.wrappersException.allOther17144ExpectedHashesUnchanged,true);
 assert.equal(value.integrationBasis?.sourceReviewComplete,true);assert.equal(value.integrationBasis.newAcceptanceStandard,false);assert.equal(value.integrationBasis.newException,false);
 for(const key of ['authenticInputAccessed','historicalRestorationCertified','productionCertificationPass','releaseAuthorized'])assert.equal(value[key],false);
 return value;
}
export function parseReviewedCurrent55Catalog(bytes){
 assert.ok(Buffer.isBuffer(bytes));assert.equal(databaseSha(bytes),DATABASE_CURRENT55_EXPECTED_RAW_SHA256,'exact_reviewed_current55_contract_bytes');return validateReviewedCurrent55Contract(JSON.parse(bytes));
}
export function readReviewedCurrent55Catalog(root,plan=readDatabaseMigrationPlan(root)){
 const contract=parseReviewedCurrent55Catalog(readFileSync(resolve(root,DATABASE_CURRENT55_EXPECTED_PATH))),compatibilityBytes=readFileSync(resolve(root,DATABASE_WRAPPERS_COMPATIBILITY_PATH));assert.equal(databaseSha(compatibilityBytes),'8b82e58a85b835641c42738a51e695b05b4c7871ae922a48dd192dca303defc1');
 assert.deepEqual(contract.sourceProvenance.source55Pins.map(({version,path,sha256,bytes})=>({version,path,sha256,bytes})),plan.all.map(({version,path,sha256,base64})=>({version,path,sha256,bytes:Buffer.from(base64,'base64').length})),'current55_contract_matches_exact_migration_inventory');
 const compatibility=JSON.parse(compatibilityBytes),checked=normalizeCatalogForProduction(contract,compatibility);assert.equal(checked.changed,false,'reference_is_already_existing_production_wrapper_form');
 return{contract,entries:contract.entries,compatibility,rawSha256:DATABASE_CURRENT55_EXPECTED_RAW_SHA256,contractSha256:contract.contractSha256,sourceReviewSha256:contract.sourceProvenance.completeIndependentSourceReview.sha256};
}
export function compareReviewedCurrent55Catalog(actual,reference){
 assert.deepEqual(actual.authority,{currentUser:'postgres',sessionUser:'postgres',searchPath:'pg_catalog'});assert.equal(actual.catalog.canonicalQuerySha256,CATALOG_QUERY_SHA256);assert.equal(actual.catalog.sourceRowCount,actual.catalog.objectCount);
 assert.ok(Array.isArray(actual.catalog.entries));let previous=null;for(const row of actual.catalog.entries){const key=Buffer.from(row.category+'|'+row.identity,'utf8');if(previous!==null)assert.ok(Buffer.compare(previous,key)<0,'complete_unique_C_ordered_actual_membership');previous=key;}
 const normalized=normalizeCatalogForProduction({schema:'forge.canonical-baseline-application-catalog-fingerprint.v1',objectCount:actual.catalog.objectCount,entries:actual.catalog.entries,contractSha256:actual.catalog.contractSha256},reference.compatibility);
 const expected=new Map(reference.entries.map(row=>[row.category+'|'+row.identity,row.sha256])),observed=new Map(normalized.catalog.entries.map(row=>[row.category+'|'+row.identity,row.sha256])),mismatches=[];
 for(const key of new Set([...expected.keys(),...observed.keys()]))if(expected.get(key)!==observed.get(key))mismatches.push({identity:key,expected:expected.get(key)??null,actual:observed.get(key)??null});
 return{status:mismatches.length===0?'PASS_REVIEWED_CURRENT55':'MISMATCH',expectedPath:DATABASE_CURRENT55_EXPECTED_PATH,expectedRawSha256:reference.rawSha256,sourceReviewSha256:reference.sourceReviewSha256,
  expectedCount:reference.entries.length,actualCount:actual.catalog.objectCount,expectedAggregateSha256:reference.contractSha256,actualUnmodifiedAggregateSha256:actual.catalog.contractSha256,actualAfterExistingWrappersExceptionSha256:normalized.contractSha256,
  wrapperCompatibilityApplied:normalized.changed,wrapperSourceSha256:normalized.sourceFingerprint,catalogContext:'search_path=pg_catalog',allDefaultAclRowsCompared:true,defaultAclRowsExcluded:false,ambientDefaultDifferenceAllowanceApplied:false,
  mismatchCount:mismatches.length,mismatches:mismatches.slice(0,20),authenticHistoricalCertification:false,productionCertificationPass:false};
}
export function nativeGeneratedCatalogDocument(value){
 assert.deepEqual(Object.keys(value??{}).sort(),['canonicalQuerySha256','rowCount','rows','schema','sourceAggregateSha256','sourceRowCount']);
 assert.equal(value?.schema,'forge.generated-catalog-native-commitments.v1');assert.equal(value.canonicalQuerySha256,CATALOG_QUERY_SHA256);
 assert.ok(Array.isArray(value.rows)&&value.rows.length>3&&value.rowCount===value.rows.length&&value.sourceRowCount===value.rowCount,'complete_native_catalog_rows');
 assert.match(value.sourceAggregateSha256,/^[a-f0-9]{64}$/,'complete_source_catalog_aggregate');
 const seen=new Set(),rows=[...value.rows].sort((a,b)=>{const x=a.category+'|'+a.identity,y=b.category+'|'+b.identity;return x<y?-1:x>y?1:0;});
 const entries=rows.map(r=>{
  assert.deepEqual(Object.keys(r).sort(),['canonical','category','identity','sha256']);assert.ok(typeof r.category==='string'&&r.category.length>0&&typeof r.identity==='string'&&r.identity.length>0);
  assert.match(r.sha256,/^[a-f0-9]{64}$/);const key=r.category+'|'+r.identity;assert.ok(!seen.has(key),'duplicate_native_catalog_row');seen.add(key);
  if(r.category==='default_acl'){assert.equal(typeof r.canonical,'string');assert.equal(databaseSha(r.canonical),r.sha256,'default_ACL_detail_commitment');}
  else assert.equal(r.canonical,null,'only_default_ACL_detail_is_transported');
  return {category:r.category,identity:r.identity,sha256:r.sha256};
 });
 const contractSha256=databaseSha(entries.map(e=>`${e.category}|${e.identity}|${e.sha256}`).join('\n'));
 assert.equal(contractSha256,value.sourceAggregateSha256,'complete_original_catalog_aggregate_preserved');
 return {schema:'forge.generated-canonical-catalog-native-hashes.v1',objectCount:entries.length,sourceRowCount:value.sourceRowCount,canonicalQuerySha256:CATALOG_QUERY_SHA256,
  canonicalCommitmentRule:'SHA256 exact canonical UTF-8 per unchanged query row; identical aggregate framing to catalogDocument',entries,
  contractSha256,comparisonRows:rows};
}

// The fixture deliberately changes exactly six ambient postgres defaults. Every
// application object and every unrelated default ACL must still converge. The
// removed default rows represent PostgreSQL's owner-only built-in default.
export function verifyGeneratedCatalogConvergence(permissive,restrictive){
 const map=rows=>new Map(rows.map(r=>[r.category+'|'+r.identity,r]));
 const left=map(permissive),right=map(restrictive),differences=[];
 for(const key of new Set([...left.keys(),...right.keys()])){
  const a=left.get(key),b=right.get(key),commitment=r=>{
   if(!r)return undefined;if(r.sha256===undefined)return databaseSha(r.canonical);
   assert.match(r.sha256,/^[a-f0-9]{64}$/);if(r.canonical!==null)assert.equal(databaseSha(r.canonical),r.sha256,'comparison_detail_matches_commitment');return r.sha256;
  };
  if(commitment(a)===commitment(b))continue;
  assert.equal((a??b).category,'default_acl','unapproved_application_catalog_difference');
  assert.match((a??b).identity,/^(\*|public):postgres:[rSf]$/,'only_six_fixture_default_acl_targets');
  const x=a?JSON.parse(a.canonical):null,y=b?JSON.parse(b.canonical):null;
  for(const v of [x,y].filter(Boolean)){assert.equal(v.owner,'postgres');assert.ok(v.schema===null||v.schema==='public');assert.ok(['r','S','f'].includes(v.object_type));}
  const acl=v=>(v?.acl??[]).filter(s=>! /^(anon|authenticated|service_role)=/.test(s)).sort();
  // Absent global rows have the built-in owner ACL (and PUBLIC function
  // execution); absent schema rows have no extra grants. Preserve those.
  const normalized=(v,other)=>v?acl(v):(other.schema===null?[
   'postgres='+({r:'arwdDxtm',S:'rwU',f:'X'}[other.object_type])+'/postgres',
   ...(other.object_type==='f'?['=X/postgres']:[])].sort():[]);
  assert.deepEqual(normalized(x,y),normalized(y,x),'unrelated_default_ACL_preserved');
  assert.ok((y?.acl??[]).every(s=>!/^(anon|authenticated|service_role)=/.test(s)),'restrictive_default_removes_app_role_grants');
  differences.push({identity:(a??b).identity,reason:'explicit six-target restrictive ambient fixture',permissive:a?.canonical??null,restrictive:b?.canonical??null});
 }
 return {applicationObjectsConverged:true,defaultAclDifferences:differences,fullCatalogEqual:differences.length===0};
}
