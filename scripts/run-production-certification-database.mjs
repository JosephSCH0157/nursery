// Disposable generated fixtures. This entry point has no authentic source input.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,lstatSync,realpathSync,existsSync} from 'node:fs';
import {resolve,join,dirname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import {freemem} from 'node:os';
import {dockerCommand,localDockerTransport} from './run-production-certification-linux.mjs';
import {NATIVE_IMAGE_PINS} from './lib/h444-er1-native-fixture.mjs';
import {nativeAuthMigrationScript,NATIVE_AUTH_BOOTSTRAP_STATE_SQL,validateNativeAuthBootstrapState} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {NATIVE_LUNA_STATE_SQL,NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL,validateNativeLunaState} from './lib/h444-er1-native-luna-fixture.mjs';
import {deriveNativeInactiveRouteInsert,NATIVE_INACTIVE_ROUTE_SOURCE} from './lib/h444-er1-native-inactive-route-fixture.mjs';
import {buildSyntheticNativeIdentitySeed,buildFiniteSyntheticCapacitySeed} from './lib/h444-er1-native-execution.mjs';
import {currentQuenchCiContractSql} from './lib/quench-current-ci-contract.mjs';
import {runProductionQuenchFixture} from './lib/production-certification-quench.mjs';
import {exerciseHammerAnvil} from './lib/hammer-anvil-linux.mjs';
import {catalogLoRoleAdmissionSql,validateCatalogLoRoleAdmission,catalogLoDenialSql,validateCatalogLoDenials,catalogLoCleanupSql,validateCatalogLoCleanup,catalogLoSnapshotJsonSql} from './lib/production-certification-catalog-lo.mjs';
import {
 databaseSha,databaseQuote as quote,readDatabaseSources,readDatabaseMigrationPlan,verifyPublicDatabaseCli,
 DATABASE_RESTRICT_DEFAULTS_SQL,databaseContainerName,databaseContainerArgs,verifyDatabaseContainer,
 DATABASE_INSTALL_FILES,DATABASE_NORMAL_CLI,DATABASE_HTTP_CLIENT,databaseJwt,verifyGeneratedCatalogConvergence,DATABASE_SOURCE_HASH_RULE,requireCurrentQuenchContract,
 publicDatabaseToolChunks,DATABASE_TOOL_CHUNK_WRITER,
 nativeGeneratedCatalogDocument,
 generatedDatabaseCommandFailure,
 currentNonSpendingFinancialFixture,
 DATABASE_DRAFT_POLICY_REFERENCE,DATABASE_FINANCIAL_FIXTURE_ABSENCE_SQL,requireFinancialFixtureAbsence,
 DATABASE_PREFIX_CATALOG_COMMITMENTS_SQL,readApprovedPrefixCatalog,compareApprovedPrefixCatalog,
 DATABASE_LOCALE_POLICY,verifyDatabaseImageLocale,verifyDatabaseRuntimeLocale,DATABASE_RUNTIME_LOCALE_SQL,
 readApprovedCheckpointCatalog,databaseCatalogCheckpointSql,nativeGeneratedCatalogCheckpoint,databaseCatalogDeltaSql,validateGeneratedCatalogDelta,decodeGeneratedCatalogDeltaWire,
 DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,DATABASE_CATALOG_SNAPSHOT_USER,nativeGeneratedNormalCatalogCapture,requireCatalogRoleEquivalence,
 DATABASE_OBSOLETE_CATALOG_PATHS,
 readReviewedCurrent55Catalog,compareReviewedCurrent55Catalog,DATABASE_CURRENT55_EXPECTED_PATH,
} from './lib/production-certification-database.mjs';
const iso=()=>new Date().toISOString();
const successful=r=>r.actualClose&&r.code===0&&r.signal===null&&!r.killRequested&&r.inputComplete===true&&r.inputError===false&&r.stdoutEof===true&&r.stderrEof===true&&r.outputLimitExceeded===false;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
export function parseGeneratedDatabaseArguments(args){
 assert.ok(Array.isArray(args)&&args.every(v=>v==='--prepare'||v==='--execute'||v.startsWith('--review=')||v.startsWith('--output=')),'fixed_generated_arguments');
 for(const option of ['--prepare','--execute','--review=','--output='])assert.ok(args.filter(v=>option.endsWith('=')?v.startsWith(option):v===option).length<=1,'duplicate_argument');
 assert.ok(!(args.includes('--prepare')&&args.includes('--execute')),'prepare_execute_exclusive');
 const execute=args.includes('--execute'),reviewPath=args.find(v=>v.startsWith('--review='))?.slice(9),output=args.find(v=>v.startsWith('--output='))?.slice(9);
 assert.ok(!execute||reviewPath,'independent_source_review_required');
 if(args.some(v=>v.startsWith('--review=')))assert.ok(reviewPath,'nonempty_review_path');
 if(args.some(v=>v.startsWith('--output=')))assert.ok(output,'nonempty_output_path');
 return {execute,reviewPath,output};
}
export function generatedDatabaseEvidencePath(root,path,{existing=false}={}){
 const directory=resolve(root,'artifacts/tmp/production-certification'),target=resolve(root,path);
 assert.ok(target.startsWith(directory+sep)&&target.endsWith('.json'),'generated_public_evidence_path_only');
 for(let cursor=target;;cursor=dirname(cursor)){
  if(existsSync(cursor)){assert.ok(!lstatSync(cursor).isSymbolicLink(),'public_evidence_link');assert.equal(realpathSync(cursor).toLowerCase(),cursor.toLowerCase(),'public_evidence_physical_location');}
  if(dirname(cursor)===cursor)break;
 }
 if(existing){const s=lstatSync(target);assert.ok(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=262144,'bounded_public_source_review');}
 else assert.equal(existsSync(target),false,'create_only_generated_evidence');
 return target;
}
export function verifyDatabaseSourceReview(review,{candidateSha,sourceBindingSha256,now=Date.now()}){
 assert.equal(review?.schema,'forge.production-generated-database-source-review.v1');
 assert.equal(review.verdict,'APPROVED_GENERATED_ONLY');assert.equal(review.candidateSha,candidateSha);
 assert.equal(review.sourceBindingSha256,sourceBindingSha256);assert.equal(review.independent,true);
 assert.ok(typeof review.reviewer==='string'&&review.reviewer.length>3);assert.notEqual(review.reviewer,'database-operator');
 assert.ok(Number.isFinite(Date.parse(review.reviewedAt))&&Date.parse(review.reviewedAt)<=now,'prior_independent_review');
 return true;
}
export async function runGeneratedDatabaseCertification({root=process.cwd(),execute=false,review=null,
 command=dockerCommand,operationId=randomUUID(),lanes=['permissive','restrictive']}={}){
 assert.deepEqual(lanes,['permissive','restrictive'],'both_bootstrap_privilege_lanes_required');
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();
 const candidateSha=git('rev-parse','HEAD'),sources=readDatabaseSources(root),plan=readDatabaseMigrationPlan(root),cli=verifyPublicDatabaseCli(root),current55Reference=readReviewedCurrent55Catalog(root,plan);
 const sourceBindingSha256=databaseSha(JSON.stringify(sources));
 const result={schema:'forge.production-generated-database-proof.v1',evidenceKind:'GENERATED_LINUX_B1_ONLY',operationId,candidateSha,
  startedAt:iso(),finishedAt:null,status:'PREPARED',sourceBindingSha256,sourceHashRule:DATABASE_SOURCE_HASH_RULE,sources,cli:{...cli,path:'public ignored tool cache'},
  lineage:'baseline-v1',prefixVersions:plan.prefix.map(r=>r.version),checkpointVersions:plan.checkpoint26.map(r=>r.version),tailVersions:plan.versions,
  canonicalConfigurationSha256:plan.canonicalConfigurationSha256,localConfigurationSha256:plan.localConfigurationSha256,configurationProjection:plan.projection,
  reviewedCurrent55Reference:{path:DATABASE_CURRENT55_EXPECTED_PATH,rawSha256:current55Reference.rawSha256,contractSha256:current55Reference.contractSha256,objectCount:current55Reference.entries.length,sourceReviewSha256:current55Reference.sourceReviewSha256,catalogContext:'search_path=pg_catalog'},
  lanes:[],commands:[],cleanup:[],limitations:['No authentic historical root or restoration executed.','The reviewed expected55 reference qualifies generated B1 current-tail catalogs; it does not certify authentic H restoration, cloud persistence or production release.'],
  authenticInputAccessed:false,historicalRestorationCertified:false,certificationPass:false,deploymentAuthorized:false};
 const secrets=[];
 const assertSource=()=>{
  assert.equal(git('rev-parse','HEAD'),candidateSha,'candidate_HEAD_changed');
  assert.equal(databaseSha(JSON.stringify(readDatabaseSources(root))),sourceBindingSha256,'reviewed_source_changed');
 };
 const sanitize=text=>secrets.reduce((s,secret)=>s.replaceAll(secret,'[generated-target-secret]'),String(text)).slice(0,12000);
 async function call(name,args,options={}){
  const r=await command(args,{...options,captureGeneratedStderr:true});
  const {stdout,generatedStderr,generatedStderrSha256,...facts}=r;
  result.commands.push({name,...facts,...(!successful(r)?{diagnostic:sanitize(generatedStderr??'')}: {})});
  return r;
 }
 async function must(name,args,options={}){
  const r=await call(name,args,options);assert.ok(successful(r),name+': '+generatedDatabaseCommandFailure(r)+' '+sanitize(r.generatedStderr??''));
  if(options.input!==undefined)assert.equal(r.inputComplete,true,name+'_input_complete');return r.stdout.trim();
 }
 async function inspect(id){return JSON.parse(await must('inspect-owned',['inspect','--type','container',id]))[0];}
 try{
  result.transport={...localDockerTransport(),environment:undefined,executable:undefined,remoteEndpointsAllowed:false};
  assert.equal(JSON.parse(await must('docker-info',['info','--format','{{json .OSType}}'])),'linux');
  for(const imageId of new Set([NATIVE_IMAGE_PINS.postgres,NATIVE_IMAGE_PINS.storage,NATIVE_IMAGE_PINS.auth])){
   const image=JSON.parse(await must('cached-image',['image','inspect',imageId]))[0];
   assert.equal(image.Id,imageId);assert.equal(image.Os,'linux');assert.equal(image.Architecture,'amd64');
   // Provider image-declared volumes must not become unbounded anonymous volumes.
   result.commands.push({name:'cached-image-volumes',imageId,volumes:Object.keys(image.Config.Volumes??{})});
   if(imageId===NATIVE_IMAGE_PINS.postgres)result.providerBootstrapConfiguration={imageId,observedImageLocaleDefaults:verifyDatabaseImageLocale(image.Config.Env),appliedPolicy:DATABASE_LOCALE_POLICY};
  }
  if(!execute){result.status='PREPARED_CACHED_LINUX';return result;}
  assert.equal(git('status','--porcelain=v1'),'','source_checkout_must_be_clean');
  verifyDatabaseSourceReview(review,{candidateSha,sourceBindingSha256});result.sourceReview=review;
  for(const lane of lanes){
   const proof={lane,startedAt:iso(),finishedAt:null,status:'RUNNING',observations:[],containers:[],metrics:[]};result.lanes.push(proof);
   const created=[],removed=new Set();let db,runner,storage;
   const record=(name,value)=>{const encoded=JSON.stringify(value);assert.ok(encoded.length<=2*1024**2,'bounded_generated_observation');proof.observations.push({name,observedAt:iso(),value});};
   const own=item=>({operationId,lane,candidateSha,...item,anchorId:db});
   async function metrics(label){
    for(const item of created.filter(r=>!removed.has(r.id))){
     const r=await call('resource-stats',['stats','--no-stream','--format','{{json .}}',item.id],{timeoutMs:5000});
     if(successful(r))proof.metrics.push({label,observedAt:iso(),kind:item.kind,value:JSON.parse(r.stdout)});
     const info=await inspect(item.id);record('process-state-'+label+'-'+item.kind,{running:info.State.Running,oomKilled:info.State.OOMKilled,exitCode:info.State.ExitCode});
     assert.equal(info.State.OOMKilled,false,'bounded_resource_not_OOM');
     const cgroup=await must('cgroup-peak-'+item.kind,['exec',item.id,'sh','-c','cat /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory.current /sys/fs/cgroup/cpu.stat'],{timeoutMs:5000});
     record('cgroup-resources-'+label+'-'+item.kind,{memoryPeakBytes:Number(cgroup.split('\n')[0]),memoryCurrentBytes:Number(cgroup.split('\n')[1]),cpuStat:cgroup.split('\n').slice(2)});
    }
   }
   async function cleanup(only){
    for(const item of [...created].reverse().filter(r=>(!only||r.id===only)&&!removed.has(r.id))){
     const entry={lane,id:item.id,kind:item.kind,startedAt:iso(),status:'HOLD'};result.cleanup.push(entry);
     try{verifyDatabaseContainer(await inspect(item.id),own(item),false);
      await must('remove-exact-owned',['rm','--force','--volumes',item.id],{timeoutMs:15000});
      assert.equal(await must('verify-exact-owned-absent',['ps','-a','--no-trunc','--filter','id='+item.id,'--format','{{.ID}}']),'');
      removed.add(item.id);entry.status='REMOVED_VERIFIED';
     }catch(e){entry.reason=sanitize(e.message);}entry.finishedAt=iso();
    }
   }
   async function create(kind){
    assertSource();
    const hostAvailableBytes=freemem();assert.ok(hostAvailableBytes>=512*1024**2,'generated_host_reserve_512MiB');
    const guestAvailableKiB=db?Number((await must('guest-memory-before-'+kind,['exec',db,'sh','-c',"awk '/^MemAvailable:/ {print $2}' /proc/meminfo"])).trim()):null;
    if(guestAvailableKiB!==null)assert.ok(guestAvailableKiB>=512*1024,'generated_guest_reserve_512MiB');
    record('allocation-reserve-'+kind,{hostAvailableBytes,guestAvailableKiB,minimumReserveBytes:512*1024**2,syntheticSafeguardOnly:true});
    const item={kind,id:null,name:databaseContainerName(operationId,lane,kind)};
    assert.ok(!created.some(r=>r.kind===kind),'no_automatic_resource_recreation');
    assert.equal(await must('fresh-exact-name-absent',['ps','-a','--filter','name=^/'+item.name+'$','--format','{{.ID}}']),'','fresh_resource_name_must_be_absent');
    const r=await call('create-'+kind,databaseContainerArgs({operationId,lane,kind,anchorId:db,candidateSha}));
    if(!successful(r)||!/^[a-f0-9]{64}$/.test(r.stdout.trim())){
     // A CLI timeout may leave a resource. Identify only this exact fresh name.
     const pending=await call('reconcile-exact-create',['inspect','--type','container',item.name]);
     let resolved=false;
     if(successful(pending))try{const info=JSON.parse(pending.stdout)[0];item.id=info.Id;assert.match(item.id,/^[a-f0-9]{64}$/);verifyDatabaseContainer(info,own(item),false);created.push(item);resolved=true;}catch{}
     if(!resolved)result.cleanup.push({lane,kind,name:item.name,status:'UNRESOLVED_CREATE_HOLD',observedAt:iso(),reason:'Failed or malformed create and no positively bound exact-name reconciliation; no resource absence or closure claim.'});
     throw Error('create_'+kind+'_failed_no_retry');
    }
    item.id=r.stdout.trim();assert.match(item.id,/^[a-f0-9]{64}$/);created.push(item);
    verifyDatabaseContainer(await inspect(item.id),own(item));proof.containers.push({...item,verifiedAt:iso()});
    await must('start-'+kind,['start',item.id]);return item.id;
   }
   async function waitFile(id,path,label){
    const until=Date.now()+60000;
    while(Date.now()<until){const r=await call('wait-'+label,['exec',id,'test','-f',path]);if(successful(r))return;
     const info=await inspect(id);assert.equal(info.State.Running,true,label+'_stopped');await delay(500);}
    throw Error(label+'_startup_60_second_bound');
   }
   async function sql(text,{user='postgres',label='fixture'}={}){
    assert.ok(['postgres','supabase_admin'].includes(user));assert.ok(Buffer.byteLength(text)<=12*1024**2,'bounded_generated_SQL');
    return must('sql-'+label,['exec','-i',db,'psql','-XqAt','--no-password','-v','ON_ERROR_STOP=1','-U',user,'-d','postgres'],
     {input:Buffer.from(text),timeoutMs:90000,maximumStdout:8*1024**2});
   }
   const qjson=async text=>JSON.parse(await sql(text));
   try{
    db=await create('db');
    const guestBeforeDdl=Number(await must('guest-memory-before-DDL',['exec',db,'sh','-c',"awk '/^MemAvailable:/ {print $2}' /proc/meminfo"]));
    assert.ok(guestBeforeDdl>=512*1024,'generated_guest_reserve_512MiB');record('guest-reserve-before-DDL',{availableKiB:guestBeforeDdl,minimumReserveBytes:512*1024**2});
    assert.equal(await must('network-links',['exec',db,'sh','-c','ls -1 /sys/class/net']),'lo');
    assert.equal((await must('network-routes',['exec',db,'cat','/proc/net/route'])).split('\n').length,1);
    record('pre-DDL-isolation',{loopbackOnly:true,noRoutes:true,noPorts:true,noHostMounts:true,readOnlyRoot:true,sourceReviewSha256:databaseSha(JSON.stringify(review))});
    await must('release-provider-bootstrap',['exec',db,'sh','-c',': > /tmp/forge-generated-isolation-approved']);
    await waitFile(db,'/tmp/forge-generated-provider-ready','provider');
    assert.equal(await sql("select current_setting('cron.launch_active_jobs');",{user:'supabase_admin'}),'off');
    record('provider-runtime',await qjson("select jsonb_build_object('version',version(),'systemIdentifier',(select system_identifier::text from pg_control_system()),'cronActive',current_setting('cron.launch_active_jobs'));"));
    record('actual-provider-locale',verifyDatabaseRuntimeLocale(await qjson(DATABASE_RUNTIME_LOCALE_SQL)));
    const admitLoRoles=async label=>{const actual=JSON.parse(await sql(catalogLoRoleAdmissionSql(),{user:DATABASE_CATALOG_SNAPSHOT_USER,label}));record(label+'-observed',actual);const value=validateCatalogLoRoleAdmission(actual);record(label+'-verified',{owner:value.owner,ownerOid:value.ownerOid,roleCount:value.roles.length,builtinCount:value.builtins.length,strictAdmissionPassed:true});return value;};
    await admitLoRoles('private-catalog-LO-role-admission');
    for(const path of DATABASE_OBSOLETE_CATALOG_PATHS)await must('obsolete-snapshot-file-absent',['exec',db,'sh','-c','test ! -e "$1" && test ! -L "$1"','--',path]);
    record('obsolete-catalog-file-writer',{status:'NOT_PASSED_REPLACED_BY_PRIVATE_GENERATED_LO',bothFixedPathsAbsent:true,priorFailedEvidencePreserved:true});
    const password=randomBytes(32).toString('hex'),secret=randomBytes(32).toString('hex');secrets.push(password,secret);
    await sql(`alter role supabase_storage_admin password ${quote(password)};alter role postgres password ${quote(password)};alter role supabase_auth_admin password ${quote(password)};`,{user:'supabase_admin'});
    const auth=await create('auth');
    assert.match(await must('auth-version',['exec',auth,'/usr/local/bin/auth','version']),/\bv2[.]188[.]1\b/);
    await must('auth-provider-migrations',['exec','-i',auth,'sh','-s'],{input:Buffer.from(nativeAuthMigrationScript({password,secret})),timeoutMs:60000});
    const authState=await qjson(NATIVE_AUTH_BOOTSTRAP_STATE_SQL);validateNativeAuthBootstrapState(authState);record('auth-provider-bootstrap',authState);
    await cleanup(auth);assert.ok(removed.has(auth),'auth_migrator_removed_before_app');
    storage=await create('storage');runner=await create('runner');
    const settings={DATABASE_URL:'postgresql://supabase_storage_admin:'+password+'@127.0.0.1:5432/postgres',AUTH_JWT_SECRET:secret,
     ANON_KEY:databaseJwt(secret,'anon'),SERVICE_KEY:databaseJwt(secret,'service_role'),STORAGE_BACKEND:'file',FILE_STORAGE_BACKEND_PATH:'/data',
     TENANT_ID:'forge-generated-'+operationId,GLOBAL_S3_BUCKET:'forge-generated',REGION:'local',STORAGE_S3_REGION:'local',
     FILE_SIZE_LIMIT:'33554432',ENABLE_IMAGE_TRANSFORMATION:'false',S3_PROTOCOL_ENABLED:'false',DB_INSTALL_ROLES:'false',LOG_LEVEL:'fatal'};
    secrets.push(settings.ANON_KEY,settings.SERVICE_KEY);
    const script='set -eu\n'+Object.entries(settings).map(([k,v])=>'export '+k+'='+quote(v)).join('\n')+'\ncd /app\nexec node dist/start/server.js > /tmp/storage-start.out 2>&1\n';
    await must('stage-storage-config',['exec','-i',storage,'sh','-c','umask 077; cat > /tmp/forge-generated-storage-start.part; mv /tmp/forge-generated-storage-start.part /tmp/forge-generated-storage-start'],{input:Buffer.from(script)});
    const until=Date.now()+60000;let storageReady=false;
    while(Date.now()<until){const r=await call('storage-ready',['exec',runner,'node','-e',"fetch('http://127.0.0.1:5000/status',{signal:AbortSignal.timeout(500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],{timeoutMs:2000});if(successful(r)){storageReady=true;break;}await delay(500);}
    assert.equal(storageReady,true,'storage_startup_60_second_bound');
    verifyPublicDatabaseCli(root);
    let toolFrames=0;
    for(const chunk of publicDatabaseToolChunks(readFileSync(cli.path))){
     assert.equal(await must('stage-pinned-public-cli-frame',['exec','-i',runner,'node','-e',DATABASE_TOOL_CHUNK_WRITER],{input:Buffer.from(JSON.stringify(chunk)),timeoutMs:30000}),'PUBLIC_TOOL_CHUNK_STAGED');toolFrames++;
    }
    assert.equal(await must('verify-copied-public-cli',['exec',runner,'node','-e',"const fs=require('node:fs'),c=require('node:crypto');process.stdout.write(c.createHash('sha256').update(fs.readFileSync('/tools/supabase.tar.gz')).digest('hex'));"]),cli.sha256);
    await must('extract-pinned-public-cli',['exec',runner,'tar','-xzf','/tools/supabase.tar.gz','-C','/tools','supabase']);
    assert.equal(await must('actual-linux-cli-version',['exec',runner,'/tools/supabase','--version']),'2.84.2');
    record('actual-CLI',{version:'2.84.2',archiveSha256:cli.sha256,toolFrames,archiveBytes:cli.bytes,maximumFrameBytes:8*1024**2,wholeArchiveVerifiedBeforeExtraction:true,toolsTmpfsExecutable:true,dataTmpfsNoExec:true});
    if(lane==='restrictive')await sql(DATABASE_RESTRICT_DEFAULTS_SQL,{user:'supabase_admin',label:'restrict-defaults-before-B1'});
    record('pre-B1-default-privileges',{mode:lane,revocationBeforeAnyApplicationMigration:lane==='restrictive',applicationHistoryAbsent:(await sql("select to_regclass('supabase_migrations.schema_migrations') is null;"))==='t'});
    assert.equal(await sql("select to_regclass('supabase_migrations.schema_migrations') is null;"),'t');
    const install=files=>{assertSource();return must('stage-pinned-migrations',['exec','-i',runner,'node','-e',DATABASE_INSTALL_FILES],{input:Buffer.from(JSON.stringify({config:plan.config,files})),maximumStdout:65536});};
    const migrate=()=>must('normal-cli-migrations',['exec','-i',runner,'node','-e',DATABASE_NORMAL_CLI],{input:Buffer.from(JSON.stringify({password})),timeoutMs:130000,maximumStdout:4*1024**2});
    await install(plan.prefix);await migrate();
    assert.deepEqual((await sql('select version from supabase_migrations.schema_migrations order by version;')).split('\n'),plan.prefix.map(r=>r.version));
    const target={containerId:db,systemIdentifier:await sql('select system_identifier::text from pg_control_system();'),database:'postgres'};
    const capture=async stage=>{const state=await qjson(NATIVE_LUNA_STATE_SQL);validateNativeLunaState(state,stage,{systemIdentifier:target.systemIdentifier,historyVersionsSha256:databaseSha(plan.versions.join('\n'))});record('Luna-'+stage,state);return state;};
    const prefixState=await capture('prefix');
    // This independent approved-reference check never adopts an observation as
    // a new expectation or blocks unrelated generated full-tail verification.
    try{
     const prefixText=await sql(DATABASE_PREFIX_CATALOG_COMMITMENTS_SQL,{label:'approved-prefix-catalog-default-context'});
     const {captureSearchPath,...payload}=JSON.parse(Buffer.from(prefixText.replaceAll('\n',''),'base64').toString());
     proof.prefixCaptureContext={captureSearchPath,defaultSearchPathLeftUnset:true,base64OutputBytes:Buffer.byteLength(prefixText),historicalSearchPathRecorded:false};
     proof.prefixCatalog=nativeGeneratedCatalogDocument(payload);delete proof.prefixCatalog.comparisonRows;
     proof.approvedPrefixGate=compareApprovedPrefixCatalog(proof.prefixCatalog,readApprovedPrefixCatalog(root),captureSearchPath);
    }catch(error){proof.approvedPrefixGate={status:'CAPTURE_OR_COMPARISON_FAILED',reason:sanitize(error.message),canonicalQualificationHeld:true,
     captureContext:proof.prefixCaptureContext??null,actualCount:proof.prefixCatalog?.objectCount??null,actualAggregateSha256:proof.prefixCatalog?.contractSha256??null};}
    record('approved-prefix-catalog-independent-gate',proof.approvedPrefixGate);
    const routeBytes=execFileSync('git',['-C',root,'show','HEAD:'+NATIVE_INACTIVE_ROUTE_SOURCE.path],{maxBuffer:1024**2});
    const routeSql=deriveNativeInactiveRouteInsert(routeBytes);
    await sql('begin;'+routeSql+'commit;', {label:'exact-inactive-route-subset'});
    assert.equal(await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL),prefixState.financialFingerprintSha256,'inactive_route_preserves_finances');
    const luna=readFileSync(join(root,'supabase/tests/fixtures/canonical_luna_provider_alignment_authority.sql'),'utf8');
    await sql("set forge.provider_alignment_fixture='disposable-baseline-v1';\n"+luna,{label:'guarded-generated-Luna-predecessor'});
    await capture('post-fixture');await metrics('prefix');
    await install(plan.checkpoint26);await migrate();
    assert.deepEqual((await sql('select version from supabase_migrations.schema_migrations order by version;')).split('\n'),plan.checkpoint26.map(r=>r.version));
    try{
     const text=await sql(DATABASE_PREFIX_CATALOG_COMMITMENTS_SQL,{label:'approved-checkpoint26-default-context'}),{captureSearchPath,...payload}=JSON.parse(Buffer.from(text.replaceAll('\n',''),'base64').toString());
     const actual=nativeGeneratedCatalogDocument(payload);delete actual.comparisonRows;proof.checkpoint26DefaultCatalog=actual;
     proof.approvedCheckpoint26Gate=compareApprovedPrefixCatalog(actual,readApprovedCheckpointCatalog(root),captureSearchPath);
     proof.checkpoint26DefaultContext={captureSearchPath,defaultSearchPathLeftUnset:true,historicalSearchPathRecorded:false,base64OutputBytes:Buffer.byteLength(text)};
    }catch(error){proof.approvedCheckpoint26Gate={status:'CAPTURE_OR_COMPARISON_FAILED',reason:sanitize(error.message),canonicalQualificationHeld:true};}
    record('approved-checkpoint26-independent-gate',proof.approvedCheckpoint26Gate);
    const normalCapture=async label=>nativeGeneratedNormalCatalogCapture(JSON.parse(Buffer.from((await sql(DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,{label})).replaceAll('\n',''),'base64').toString()));
    const normal26=await normalCapture('checkpoint26-normal-role-complete-commitments'),loFinancial26=await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL);
    const loAuthority26=await admitLoRoles('checkpoint26-private-LO-fresh-role-admission');
    const checkpointText=await sql(databaseCatalogCheckpointSql(),{user:DATABASE_CATALOG_SNAPSHOT_USER,label:'checkpoint26-same-context-complete-snapshot'}),checkpoint=nativeGeneratedCatalogCheckpoint(JSON.parse(Buffer.from(checkpointText.replaceAll('\n',''),'base64').toString()));
    record('checkpoint26-normal-admin-complete-equivalence',requireCatalogRoleEquivalence(normal26,checkpoint.catalog,checkpoint.authority));
    proof.checkpoint26PgCatalog=checkpoint;record('checkpoint26-complete-private-LO',{...checkpoint.snapshot,sourceRowCount:checkpoint.catalog.objectCount,sourceAggregateSha256:checkpoint.catalog.contractSha256,captureSearchPath:checkpoint.captureSearchPath,base64OutputBytes:Buffer.byteLength(checkpointText),loCapture:checkpoint.loCapture});
    const verifySnapshot=async(snapshot,label)=>{const actual=JSON.parse(await sql('select '+catalogLoSnapshotJsonSql(snapshot.oid)+';',{user:DATABASE_CATALOG_SNAPSHOT_USER,label}));assert.deepEqual(actual,snapshot,'private_LO_bytes_owner_ACL_must_remain_exact');return actual;};
    const denySnapshot=async(snapshot,label)=>{const value=validateCatalogLoDenials(JSON.parse(await sql(catalogLoDenialSql(snapshot),{user:DATABASE_CATALOG_SNAPSHOT_USER,label})),snapshot);await verifySnapshot(snapshot,label+'-unchanged');record(label,value);};
    await denySnapshot(checkpoint.snapshot,'checkpoint26-private-LO-nonowner-denials');
    record('checkpoint26-LO-only-catalog-conservation',requireCatalogRoleEquivalence(await normalCapture('checkpoint26-normal-role-after-LO-storage'),normal26.catalog,checkpoint.authority));
    assert.equal(await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL),loFinancial26,'LO_storage_and_denials_preserve_financial_authority');
    record('checkpoint26-LO-financial-conservation',{before:loFinancial26,after:loFinancial26,unchanged:true});
    await install(plan.all);await migrate();
    assert.deepEqual((await sql('select version from supabase_migrations.schema_migrations order by version;')).split('\n'),plan.versions);
    await capture('tail');record('normal-CLI-full-tail',{count:55,pendingAppliedAfter24:2,pendingAppliedAfter26:29,head:plan.head,marker:await sql('select lineage from forge_meta.database_lineage where singleton;'),versionsSha256:databaseSha(plan.versions.join('\n'))});
    const normal55Before=await normalCapture('checkpoint55-normal-role-before-LO-storage'),loFinancial55=await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL);
    await verifySnapshot(checkpoint.snapshot,'checkpoint26-private-LO-retained-through-tail');
    const loAuthority55=await admitLoRoles('checkpoint55-private-LO-fresh-role-admission');assert.deepEqual(loAuthority55,loAuthority26,'role_and_primitive_authority_must_remain_exact_through_tail');
    const catalogText=await sql(databaseCatalogDeltaSql(checkpoint.snapshot),{user:DATABASE_CATALOG_SNAPSHOT_USER,label:'complete-native-catalog-and-canonical-delta'}),delta=validateGeneratedCatalogDelta(decodeGeneratedCatalogDeltaWire(catalogText),checkpoint);
    assert.notEqual(delta.observations.loCapture.nonce,checkpoint.loCapture.nonce,'fresh_distinct_capture_nonce');
    record('checkpoint55-before-storage-normal-admin-complete-equivalence',requireCatalogRoleEquivalence(normal55Before,delta.catalog,delta.observations.authority));
    const normal55=await normalCapture('checkpoint55-normal-role-complete-commitments');
    record('checkpoint55-normal-admin-complete-equivalence',requireCatalogRoleEquivalence(normal55,delta.catalog,delta.observations.authority));
    proof.catalog=delta.catalog;proof.catalogDelta=delta.observations;
    proof.reviewedCurrent55Gate=compareReviewedCurrent55Catalog(normal55,current55Reference);
    record('reviewed-current55-strict-independent-gate',proof.reviewedCurrent55Gate);
    assert.equal(proof.reviewedCurrent55Gate.status,'PASS_REVIEWED_CURRENT55','all_reviewed_current55_entries_must_match');
    await denySnapshot(delta.observations.afterSnapshot,'checkpoint55-private-LO-nonowner-denials');
    await verifySnapshot(checkpoint.snapshot,'checkpoint26-private-LO-after-final-capture');
    record('checkpoint55-LO-only-catalog-conservation',requireCatalogRoleEquivalence(await normalCapture('checkpoint55-normal-role-after-LO-denials'),normal55Before.catalog,delta.observations.authority));
    assert.equal(await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL),loFinancial55,'final_LO_storage_and_denials_preserve_financial_authority');
    record('checkpoint55-LO-financial-conservation',{before:loFinancial55,after:loFinancial55,unchanged:true});
    const snapshots=[checkpoint.snapshot,delta.observations.afterSnapshot];
    record('private-LO-exact-cleanup',validateCatalogLoCleanup(JSON.parse(await sql(catalogLoCleanupSql(snapshots),{user:DATABASE_CATALOG_SNAPSHOT_USER,label:'exact-two-private-LO-unlink-and-absence'})),snapshots));
    record('private-LO-cleanup-catalog-conservation',requireCatalogRoleEquivalence(await normalCapture('checkpoint55-normal-role-after-LO-cleanup'),normal55Before.catalog,delta.observations.authority));
    assert.equal(await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL),loFinancial55,'LO_cleanup_preserves_financial_authority');
    assert.deepEqual(await admitLoRoles('private-LO-after-cleanup-role-admission'),loAuthority55,'role_and_primitive_authority_preserved_after_cleanup');
    record('private-LO-cleanup-financial-conservation',{before:loFinancial55,after:loFinancial55,unchanged:true});
    record('complete-canonical-delta-summary',{beforeCount:checkpoint.catalog.objectCount,afterCount:proof.catalog.objectCount,changedKeys:delta.observations.changes.length,beforeSnapshotUnchanged:true,allChangedFieldsRetained:true,expectationAdoptedByThisObservation:false,reviewedCurrent55Gate:proof.reviewedCurrent55Gate.status});
    proof.catalogRows=proof.catalog.comparisonRows;delete proof.catalog.comparisonRows;
    record('complete-catalog-commitment-transport',{outputBytes:Buffer.byteLength(catalogText),encoding:'UTF8_JSON_LOSSLESS_TUPLES_AND_SEGMENT_DICTIONARY',singleAggregateLimitBytes:8*1024**2,objectCount:proof.catalog.objectCount,canonicalQuerySha256:proof.catalog.canonicalQuerySha256,allRowsCommitted:true});
    record('ambient-default-ACL',proof.catalogRows.filter(r=>r.category==='default_acl'));
    const financialBefore=await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL);
    for(const path of ['supabase/tests/provider_request_financial_alignment.sql','supabase/tests/non_spending_financial_repairs.sql']){
     const financial=path.endsWith('/non_spending_financial_repairs.sql');
     if(financial)record('financial-fixture-absent-before',requireFinancialFixtureAbsence(await qjson(DATABASE_FINANCIAL_FIXTURE_ABSENCE_SQL)));
     const source=readFileSync(join(root,path),'utf8'),invocation=financial?currentNonSpendingFinancialFixture(source,readFileSync(join(root,DATABASE_DRAFT_POLICY_REFERENCE))):{sql:source};
     await sql(invocation.sql,{label:path.split('/').at(-1)});
     if(financial)record('financial-fixture-absent-after-rollback',requireFinancialFixtureAbsence(await qjson(DATABASE_FINANCIAL_FIXTURE_ABSENCE_SQL)));
     const fixtureProof=Object.fromEntries(Object.entries(invocation).filter(([key])=>key!=='sql'));
     record('installed-SQL-contract',{path,passed:true,...fixtureProof});
    }
    const quenchContract=requireCurrentQuenchContract(await qjson('select row_to_json(proof) from ('+currentQuenchCiContractSql(root)+') proof;'));
    record('current-Quench-ACL-definition-contract',quenchContract);
    assert.equal(await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL),financialBefore,'rollback_contracts_preserve_finances');
    record('financial-rollback-conservation',{before:financialBefore,after:await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL),unchanged:true});
    const identity=buildSyntheticNativeIdentitySeed(operationId+'-'+lane+'-storage');await sql(identity.sql,{label:'generated-storage-identities'});
    const capacity=buildFiniteSyntheticCapacitySeed(operationId+'-'+lane+'-storage',{environmentProfile:'canonical-baseline-test-seed-v1'});await sql(capacity.sql,{label:'canonical-Test-receipt-finite-capacity'});
    const http=async(path,{method='GET',role='service_role',sub,body=null,headers={}}={})=>{
     const token=databaseJwt(secret,role,sub);secrets.push(token);
     return JSON.parse(await must('native-local-storage-HTTP',['exec','-i',runner,'node','--input-type=module','-e',DATABASE_HTTP_CLIENT],
      {input:Buffer.from(JSON.stringify({path,method,token,body:body===null?null:Buffer.from(body).toString('base64'),headers})),timeoutMs:15000,maximumStdout:2*1024**2}));
    };
    await runStorageFixture({sql,http,record,identity,operationId,lane});
    await runProductionQuenchFixture({sql,record,operationId,lane,target});
    proof.hammerAnvil=await exerciseHammerAnvil({sql,install,migrate,normalCapture,plan,ids:identity.ids,
      financialSql:NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL});
    const id=identity.ids;
    const owner={...id,actor:id.otherActor,otherActor:id.actor,workspace:id.unresolvedWorkspace,workpiece:id.newOperation};
    await runStorageFixture({sql,http,record,identity:{ids:owner},operationId,lane});
    assert.equal(await sql(`select tongs._platform_owner_entitled('${owner.actor}') and
      not exists(select from tongs.billing_subscriptions where user_id='${owner.actor}');`),'t');
    proof.ownerStorageWithoutSubscription=true;
    await metrics('completed');proof.status='GENERATED_VERIFIED';
   }catch(e){proof.status='FAILED';proof.reason=sanitize(e.message);throw e;}
   finally{await cleanup();proof.finishedAt=iso();assert.ok(created.every(r=>removed.has(r.id)),'exact_owned_cleanup_unverified');}
  }
  result.catalogConvergence=verifyGeneratedCatalogConvergence(result.lanes[0].catalogRows,result.lanes[1].catalogRows);
  assert.deepEqual(result.lanes[0].hammerAnvil,result.lanes[1].hammerAnvil,'identical_56_57_commitments_and_behavior');
  result.successorVersions=plan.successors.map(row=>row.version);
  assertSource();
  const finalPlan=readDatabaseMigrationPlan(root);assert.equal(databaseSha(JSON.stringify(finalPlan)),databaseSha(JSON.stringify(plan)),'reviewed_migration_and_configuration_drift');
  assert.equal(git('status','--porcelain=v1'),'','final_source_checkout_must_be_clean');
  assert.ok(result.cleanup.every(r=>r.status==='REMOVED_VERIFIED'),'unresolved_creation_or_cleanup_HOLD');
  result.finalSourceAndMigrationGuard={observedAt:iso(),candidateSha,sourceBindingSha256,exactUnchanged:true};
  result.generatedCurrentTailVerified=true;
  result.current55CatalogQualified=result.lanes.length===2&&result.lanes.every(row=>row.reviewedCurrent55Gate?.status==='PASS_REVIEWED_CURRENT55');
  assert.equal(result.current55CatalogQualified,true,'both_privilege_lanes_require_strict_current55_contract');
  result.canonicalPrefixQualified=result.lanes.every(row=>row.approvedPrefixGate?.status==='PASS_APPROVED_PREFIX'&&row.approvedCheckpoint26Gate?.status==='PASS_APPROVED_PREFIX');
  result.status=result.canonicalPrefixQualified?'GENERATED_VERIFIED':'GENERATED_VERIFIED_CANONICAL_PREFIX_HELD';
 }catch(e){result.status='FAILED';result.reason=sanitize(e.message);}
 finally{result.finishedAt=iso();}
 return result;
}

export async function runStorageFixture({sql,http,record,identity,operationId,lane}){
 const {ids}=identity,key=`workpieces/${ids.workpiece}/stt/generated-current-tail.bin`,encoded=key.split('/').map(encodeURIComponent).join('/');
 const object='/object/forge-workpieces/'+encoded,read='/object/authenticated/forge-workpieces/'+encoded;
 const body=Buffer.from('GENERATED Linux current-tail storage '+operationId+' '+lane),metadata={synthetic:true,operationId,lane,retained:'exact'};
 const headers={'content-type':'application/octet-stream','x-upsert':'false','x-metadata':Buffer.from(JSON.stringify(metadata)).toString('base64')};
 const financial=await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL);
 const response=await http(object,{method:'POST',role:'authenticated',sub:ids.actor,body,headers});
 record('allowed-Storage-upload-status',{status:response.status});assert.ok([200,201].includes(response.status),'canonical_owner_upload');
 const state=async()=>JSON.parse(await sql(`select jsonb_build_object('id',id,'version',version,'userMetadata',user_metadata,'bytes',(metadata->>'size')::bigint,'owner',coalesce(owner_id,owner::text),'bucket',bucket_id,'name',name) from storage.objects where bucket_id='forge-workpieces' and name=${quote(key)};`));
 const first=await state();assert.equal(first.bytes,body.length);assert.deepEqual(first.userMetadata,metadata);assert.match(first.id,/^[a-f0-9-]{36}$/);assert.ok(first.version);
 assert.equal(first.owner,ids.actor,'canonical_tenant_owner');assert.equal(first.bucket,'forge-workpieces');assert.equal(first.name,key);
 const allowed=await http(read,{role:'authenticated',sub:ids.actor});assert.equal(allowed.status,200);assert.equal(databaseSha(Buffer.from(allowed.body,'base64')),databaseSha(body));
 for(const role of ['anon','authenticated']){
  const denied=await http(read,{role,sub:role==='authenticated'?ids.otherActor:undefined});
  assert.ok([400,401,403,404].includes(denied.status),'non_member_read_denied');
  const writeDenied=await http(object,{method:'POST',role,sub:role==='authenticated'?ids.otherActor:undefined,body:Buffer.from('DENIED'),headers:{...headers,'x-upsert':'true'}});
  assert.ok([400,401,403,404].includes(writeDenied.status),'non_member_replace_denied');
  const deleteDenied=await http('/object/forge-workpieces',{method:'DELETE',role,sub:role==='authenticated'?ids.otherActor:undefined,body:Buffer.from(JSON.stringify({prefixes:[key]})),headers:{'content-type':'application/json'}});
  assert.ok([200,400,401,403,404].includes(deleteDenied.status),'non_member_delete_response_bounded');
  assert.deepEqual(await state(),first,'rejected_provider_run_no_partial_metadata');
  const unchanged=await http(read,{role:'authenticated',sub:ids.actor});assert.equal(unchanged.status,200);assert.equal(databaseSha(Buffer.from(unchanged.body,'base64')),databaseSha(body),'denied_body_unchanged');
  record('Storage-tenant-isolation',{role,readStatus:denied.status,writeStatus:writeDenied.status,deleteStatus:deleteDenied.status,objectUnchanged:true,bodyUnchanged:true});
 }
 const replacement=Buffer.from('GENERATED replacement with same canonical asset key '+lane);
 const updated=await http(object,{method:'POST',role:'authenticated',sub:ids.actor,body:replacement,headers:{...headers,'x-upsert':'true'}});
 assert.ok([200,201].includes(updated.status),'canonical_owner_replace');const second=await state();
 assert.equal(second.id,first.id,'canonical_object_ID_preserved');assert.notEqual(second.version,first.version,'provider_generation_changes');assert.equal(second.bytes,replacement.length);assert.deepEqual(second.userMetadata,metadata);
 assert.equal(second.owner,first.owner);assert.equal(second.name,key);assert.equal(second.bucket,'forge-workpieces');
 const fresh=await http(read,{role:'authenticated',sub:ids.actor});assert.equal(fresh.status,200);assert.equal(databaseSha(Buffer.from(fresh.body,'base64')),databaseSha(replacement));
 assert.equal(await sql(NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL),financial,'ordinary_storage_no_financial_ledger_mutation');
 record('Storage-canonical-identity-integrity',{objectId:second.id,key,owner:first.owner,bytes:second.bytes,sha256:databaseSha(replacement),userMetadataPreserved:true,oldGeneration:first.version,newGeneration:second.version,financialFingerprintUnchanged:true});
 const deletion={method:'DELETE',body:Buffer.from(JSON.stringify({prefixes:[key]})),headers:{'content-type':'application/json'}};
 const ownerDelete=await http('/object/forge-workpieces',{...deletion,role:'authenticated',sub:ids.actor});
 assert.ok([200,400,401,403,404].includes(ownerDelete.status));assert.deepEqual(await state(),second,'STT_has_no_direct_authenticated_delete_policy');
 record('Storage-owner-direct-delete-excluded',{status:ownerDelete.status,rowUnchanged:true,reason:'Installed STT policies intentionally grant no authenticated DELETE.'});
 const deleted=await http('/object/forge-workpieces',{...deletion,role:'service_role'});
 assert.equal(deleted.status,200);assert.equal(await sql(`select count(*) from storage.objects where bucket_id='forge-workpieces' and name=${quote(key)};`),'0');
 record('Storage-service-fixture-cleanup',{status:deleted.status,rowAbsent:true});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const {execute,reviewPath,output}=parseGeneratedDatabaseArguments(process.argv.slice(2));
 const reviewFile=reviewPath?generatedDatabaseEvidencePath(process.cwd(),reviewPath,{existing:true}):null;
 const outputFile=output?generatedDatabaseEvidencePath(process.cwd(),output):null;
 const result=await runGeneratedDatabaseCertification({execute,review:reviewFile?JSON.parse(readFileSync(reviewFile,'utf8')):null});
 if(outputFile){mkdirSync(dirname(outputFile),{recursive:true});generatedDatabaseEvidencePath(process.cwd(),output);writeFileSync(outputFile,JSON.stringify(result,null,2)+'\n',{flag:'wx'});}
 console.log(JSON.stringify({schema:result.schema,candidateSha:result.candidateSha,operationId:result.operationId,status:result.status,
  startedAt:result.startedAt,finishedAt:result.finishedAt,reason:result.reason??null,sourceBindingSha256:result.sourceBindingSha256,
  lanes:result.lanes.map(row=>({lane:row.lane,status:row.status,reason:row.reason??null,catalogObjectCount:row.catalog?.objectCount??null})),
  cleanup:result.cleanup,outputFile:outputFile??null,outputSha256:outputFile?databaseSha(readFileSync(outputFile)):null,
  canonicalPrefixQualified:result.canonicalPrefixQualified??false,current55CatalogQualified:result.current55CatalogQualified??false,generatedCurrentTailVerified:result.generatedCurrentTailVerified??false,
  authenticInputAccessed:false,certificationPass:false}));process.exitCode=['FAILED','GENERATED_VERIFIED_CANONICAL_PREFIX_HELD'].includes(result.status)?1:0;
}
