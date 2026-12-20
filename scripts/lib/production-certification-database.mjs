// Generated, disposable B1 verification only. Never a historical-root loader.
import assert from 'node:assert/strict';
import {createHash, createHmac} from 'node:crypto';
import {readFileSync, lstatSync, realpathSync} from 'node:fs';
import {resolve, basename,dirname,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readPinned} from './forge-storage-full-tail.mjs';
import {NATIVE_IMAGE_PINS} from './h444-er1-native-fixture.mjs';
import {NATIVE_LUNA_PREFIX_VERSIONS} from './h444-er1-native-luna-fixture.mjs';
import {INTERVENTION_CATALOG_SQL,CATALOG_QUERY_SHA256} from './storage-quench-intervention.mjs';

export const DATABASE_CLI_SHA256='620a5f6ea7b60f9b4fe112a5d72464ea0e53d04022035641674a2e6d121e0eb5';
export const DATABASE_CLI_BYTES=29936583;
export const DATABASE_CLI_PATH='artifacts/tmp/production-tools/supabase-2.84.2-linux-amd64.tar.gz';
export const DATABASE_PREFIX_HEAD='20261104071802';
export const DATABASE_TAIL_HEAD='20261211234322';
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
export function currentNonSpendingFinancialFixture(source){
 const text=String(source).replaceAll('\r\n','\n');
 assert.equal(databaseSha(text),'35c3a8bc2f06368232d0e7eda8a95ccfb3846cc58db386fe3ab6ca4bccd1c077','exact_legacy_financial_fixture');
 const old="insert into tongs.workspaces(id,name) values\n ('71000000-0000-4000-8000-000000000010','Repair workspace one'),\n ('71000000-0000-4000-8000-000000000011','Repair workspace two');";
 assert.equal(text.split(old).length,2,'one_legacy_workspace_prerequisite');
 const replacement=`insert into tongs.workspaces(id,name,created_by,org_id)
 select fixture.id,fixture.name,fixture.actor_id,o.id from(values
 ('71000000-0000-4000-8000-000000000010'::uuid,'Repair workspace one','71000000-0000-4000-8000-000000000001'::uuid),
 ('71000000-0000-4000-8000-000000000011'::uuid,'Repair workspace two','71000000-0000-4000-8000-000000000002'::uuid)) fixture(id,name,actor_id)
 join tongs.orgs o on o.personal_owner_user_id=fixture.actor_id;
 insert into tongs.workspace_members(workspace_id,user_id,role,created_by)
 select id,created_by,'owner',created_by from tongs.workspaces where id in(
 '71000000-0000-4000-8000-000000000010','71000000-0000-4000-8000-000000000011');
 do $current_fixture$ begin
 if (select count(*) from tongs.workspaces w join tongs.orgs o on o.id=w.org_id
 join tongs.org_members om on om.org_id=o.id and om.user_id=w.created_by and om.org_role='owner'
 join tongs.workspace_members m on m.workspace_id=w.id and m.user_id=w.created_by and m.role='owner'
 where w.id in('71000000-0000-4000-8000-000000000010','71000000-0000-4000-8000-000000000011')
 and o.personal_owner_user_id=w.created_by)<>2 then
 raise exception 'Exact current-schema synthetic workspace owners required';end if;
 end $current_fixture$;`;
 const prefix=text.slice(0,text.indexOf(old)),suffix=text.slice(text.indexOf(old)+old.length);
 const sql=text.replace(old,replacement),assertionStart="set local request.jwt.claim.role='service_role';";
 assert.ok(sql.startsWith(prefix)&&sql.endsWith(suffix),'unmodified_fixture_prefix_and_suffix');
 assert.equal(text.split(assertionStart).length,2);assert.equal(sql.slice(sql.indexOf(assertionStart)),text.slice(text.indexOf(assertionStart)),'all_financial_assertions_verbatim');
 return {sql,profile:'current-schema-owner-prerequisites-only-v1',sourceSha256:databaseSha(text),derivedSha256:databaseSha(sql),
  prefixSha256:databaseSha(prefix),suffixSha256:databaseSha(suffix),replacementSha256:databaseSha(replacement),
  assertionSha256:databaseSha(text.slice(text.indexOf(assertionStart))),assertionsUnchanged:true,originalFixtureChanged:false};
}
export const DATABASE_SOURCE_PATHS=Object.freeze([
 'scripts/lib/production-certification-database.mjs','scripts/run-production-certification-database.mjs',
 'scripts/test-production-certification-database.mjs',
 'scripts/lib/production-certification-quench.mjs','scripts/run-production-certification-linux.mjs',
 'scripts/lib/h444-er1-native-auth-bootstrap.mjs','scripts/lib/h444-er1-native-luna-fixture.mjs',
 'scripts/lib/h444-er1-native-inactive-route-fixture.mjs','scripts/lib/h444-er1-native-execution.mjs',
 'scripts/lib/quench-current-ci-contract.mjs','scripts/lib/forge-storage-full-tail.mjs',
 'scripts/lib/storage-quench-intervention.mjs','supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql',
 'supabase/tests/fixtures/canonical_luna_provider_alignment_authority.sql',
 'supabase/tests/fixtures/canonical_owner_hearth_aggregate_policy_prerequisites.sql',
 'database/canonical-baseline-v1/supabase/config.toml',
 'supabase/tests/provider_request_financial_alignment.sql','supabase/tests/non_spending_financial_repairs.sql',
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
 const all=[{path:baseline,version:'20261021020814',sha256:pinned.contract.templatesAndFixtures[baseline]},
  ...pinned.repositoryMigrations.filter(f=>f.version>='20261022000000')].map(row=>{
   const bytes=git(row.path);assert.equal(databaseSha(bytes),row.sha256,'reviewed_migration_bytes');
   return {...row,name:basename(row.path),base64:bytes.toString('base64')};
  });
 assert.equal(all.length,55,'reviewed_B1_tail_membership');assert.equal(all.at(-1).version,DATABASE_TAIL_HEAD);
 assert.deepEqual(all.filter(r=>r.version<=DATABASE_PREFIX_HEAD).map(r=>r.version),NATIVE_LUNA_PREFIX_VERSIONS);
 const configPath='database/canonical-baseline-v1/supabase/config.toml',configBytes=git(configPath);
 assert.equal(databaseSha(configBytes),'855f55f7c2bf89aa84b80a0d6712fac47064bb9520eaca822df66895fdd64ad5','canonical_configuration_bytes');
 const canonicalConfig=configBytes.toString();
 assert.equal((canonicalConfig.match(/^port = 55322$/gm)||[]).length,1,'exact_local_db_port_patch');
 // This documented disposable-only projection prevents CLI remote/TLS fallback.
 const config=canonicalConfig.replace(/^port = 55322$/m,'port = 5432');
 return {lineage:'baseline-v1',all,prefix:all.filter(r=>r.version<=DATABASE_PREFIX_HEAD),config,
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
initdb -D /var/lib/postgresql/data --username=supabase_admin --auth-local=trust --auth-host=scram-sha-256 > /tmp/initdb.out 2>&1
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
