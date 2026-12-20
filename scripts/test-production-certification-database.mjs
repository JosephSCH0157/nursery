import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as crypto from 'node:crypto';
import {
 DATABASE_RESTRICT_DEFAULTS_SQL,DATABASE_NORMAL_CLI,DATABASE_CLI_SHA256,
 readDatabaseMigrationPlan,databaseContainerArgs,databaseContainerName,
 verifyDatabaseContainer,verifyGeneratedCatalogConvergence,requireCurrentQuenchContract,
 publicDatabaseToolChunks,DATABASE_TOOL_CHUNK_WRITER,DATABASE_CLI_BYTES,databaseSha,
 nativeGeneratedCatalogDocument,
 generatedDatabaseCommandFailure,
 currentNonSpendingFinancialFixture,
 requireFinancialFixtureAbsence,DATABASE_DRAFT_POLICY_REFERENCE,
 DATABASE_PREFIX_CATALOG_COMMITMENTS_SQL,DATABASE_CATALOG_COMMITMENTS_SQL,readApprovedPrefixCatalog,compareApprovedPrefixCatalog,
 DATABASE_LOCALE_POLICY,DATABASE_BOOTSTRAP,verifyDatabaseImageLocale,verifyDatabaseRuntimeLocale,
 readApprovedCheckpointCatalog,DATABASE_CHECKPOINT_HEAD,DATABASE_CATALOG_SNAPSHOT_PATHS,DATABASE_CATALOG_SNAPSHOT_MAX_BYTES,
 databaseCatalogCheckpointSql,databaseCatalogDeltaSql,nativeGeneratedCatalogCheckpoint,validateGeneratedCatalogDelta,
 DATABASE_CATALOG_SNAPSHOT_USER,DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,nativeGeneratedNormalCatalogCapture,requireCatalogRoleEquivalence,
 databaseCatalogSnapshotProgram,databaseCatalogCreateOnlyProbeSql,requireCatalogProgramRejection,requireCatalogWriterVersion,
} from './lib/production-certification-database.mjs';
import {LOCAL_WRAPPERS_FINGERPRINT_SHA256} from './lib/forge-catalog-production-normalization.mjs';
import {catalogDocument,CATALOG_QUERY_SHA256} from './lib/storage-quench-intervention.mjs';
import {NATIVE_IMAGE_PINS} from './lib/h444-er1-native-fixture.mjs';
const operationId='11111111-2222-4333-8444-555555555555',candidateSha='a'.repeat(40),id='b'.repeat(64),anchorId='c'.repeat(64);
const expected={operationId,lane:'permissive',kind:'runner',candidateSha,id,anchorId};
function inspection(options=expected){
 const args=databaseContainerArgs(options),get=name=>args[args.indexOf(name)+1];
 return {Id:options.id,Name:'/'+databaseContainerName(options.operationId,options.lane,options.kind),Image:options.kind==='db'?NATIVE_IMAGE_PINS.postgres:options.kind==='auth'?NATIVE_IMAGE_PINS.auth:NATIVE_IMAGE_PINS.storage,
  Config:{User:get('--user'),Labels:{'forge.production.database.operation':options.operationId,'forge.production.database.candidate':options.candidateSha,'forge.production.database.lane':options.lane}},
  Mounts:[],HostConfig:{NetworkMode:get('--network'),Privileged:false,ReadonlyRootfs:true,Binds:null,PortBindings:null,
   LogConfig:{Type:'none'},RestartPolicy:{Name:'no'},CapDrop:['ALL'],SecurityOpt:['no-new-privileges:true'],
   Memory:Number(get('--memory').slice(0,-1))*1024**2,MemorySwap:Number(get('--memory-swap').slice(0,-1))*1024**2,
   NanoCpus:Number(get('--cpus'))*1e9,PidsLimit:256,Ulimits:[{Name:'core',Soft:0,Hard:0}],
   Tmpfs:Object.fromEntries(args.flatMap((v,i)=>v==='--tmpfs'?[args[i+1]]:[]).map(v=>[v.slice(0,v.indexOf(':')),v.slice(v.indexOf(':')+1)]))}};
}
test('fixed selector proves frozen B1 plus shared tail, exact24 prefix and31 pending',()=>{
 const plan=readDatabaseMigrationPlan(process.cwd());assert.equal(plan.all.length,55);assert.equal(plan.prefix.length,24);
 assert.equal(plan.all.filter(r=>!plan.prefix.includes(r)).length,31);assert.equal(plan.lineage,'baseline-v1');
 assert.ok(plan.all.every(r=>r.version==='20261021020814'||r.version>='20261022000000'));
 assert.equal(plan.config.match(/^port = 5432$/gm)?.length,1);assert.equal(plan.canonicalConfigurationSha256,'855f55f7c2bf89aa84b80a0d6712fac47064bb9520eaca822df66895fdd64ad5');
});
test('public CLI exact digest and fixed CLI local-only arguments',()=>{
 assert.equal(DATABASE_CLI_SHA256,'620a5f6ea7b60f9b4fe112a5d72464ea0e53d04022035641674a2e6d121e0eb5');
 assert.ok(DATABASE_NORMAL_CLI.includes("'2.84.2'")===false); // Actual version is checked independently by launcher.
 for(const token of ['127.0.0.1:5432/postgres?sslmode=disable','--agent=no','--yes','/tools/supabase'])assert.ok(DATABASE_NORMAL_CLI.includes(token));
 for(const forbidden of ['--include-all','migration repair','schema_migrations'])assert.ok(!DATABASE_NORMAL_CLI.includes(forbidden));
});
test('bounded process failure reason contains allowlisted facts and no input or raw output',()=>{
 const base={actualClose:true,stdoutEof:true,stderrEof:true,inputComplete:true,inputError:false,outputLimitExceeded:false,killRequested:false,code:1,signal:null};
 for(const [change,expected]of [[{outputLimitExceeded:true,killRequested:true},'OUTPUT_BOUND'],[{inputError:true},'INPUT_ERROR'],[{actualClose:false},'PROCESS_CLOSE_UNVERIFIED'],[{stdoutEof:false},'EOF_UNVERIFIED'],[{inputComplete:false},'INPUT_INCOMPLETE'],[{},'NONZERO_EXIT']]){
  const text=generatedDatabaseCommandFailure({...base,...change,input:'SECRET INPUT',generatedStderr:'SECRET STDERR',stdout:'SECRET OUTPUT'});assert.equal(JSON.parse(text).failureClass,expected);assert.ok(!text.includes('SECRET'));
 }
});
test('pinned public archive transfers through ordered bounded stdin without relaxing readonly root',()=>{
 const bytes=Buffer.alloc(DATABASE_CLI_BYTES,37),chunks=[...publicDatabaseToolChunks(bytes)];
 assert.equal(chunks.length,4);assert.deepEqual(chunks.map(r=>r.offset),[0,8388608,16777216,25165824]);
 assert.ok(chunks.every(r=>Buffer.byteLength(JSON.stringify(r))<16*1024**2));
 let stored=null,outputs=0,closeCount=0;
 const fs={writeFileSync:(path,body,options)=>{assert.equal(path,'/tools/supabase.tar.gz');assert.equal(options.flag,'wx');assert.equal(options.mode,384);assert.equal(stored,null);stored=Buffer.from(body);},
  openSync:(path,mode)=>{assert.equal(path,'/tools/supabase.tar.gz');assert.equal(mode,'r+');assert.ok(stored);return 7;},
  fstatSync:()=>({size:stored.length,nlink:1,isFile:()=>true}),
  writeSync:(fd,body,offset,length,position)=>{assert.equal(fd,7);assert.equal(position,stored.length);assert.equal(offset,0);assert.equal(length,body.length);stored=Buffer.concat([stored,body]);return body.length;},closeSync:()=>closeCount++};
 const apply=chunk=>runInNewContext(DATABASE_TOOL_CHUNK_WRITER,{
  Buffer,require:name=>({'node:fs':fs,'node:crypto':crypto,'node:assert/strict':assert})[name],
  process:{stdin:{on:(name,callback)=>{if(name==='data')callback(JSON.stringify(chunk));if(name==='end')callback();}},
   stdout:{write:value=>{assert.equal(value,'PUBLIC_TOOL_CHUNK_STAGED');outputs++;}}},
 });
 assert.throws(()=>apply(chunks[1]));assert.equal(stored,null);
 assert.throws(()=>apply({...chunks[0],total:DATABASE_CLI_BYTES+1}));assert.equal(stored,null);
 assert.throws(()=>apply({...chunks[0],sha256:'0'.repeat(64)}));assert.equal(stored,null);
 assert.throws(()=>apply({...chunks[0],base64:Buffer.alloc(1).toString('base64')}));assert.equal(stored,null);
 apply(chunks[0]);const firstHash=databaseSha(stored);
 assert.throws(()=>apply(chunks[0]));assert.equal(databaseSha(stored),firstHash);
 assert.throws(()=>apply(chunks[2]));assert.equal(databaseSha(stored),firstHash);
 for(const chunk of chunks.slice(1))apply(chunk);
 assert.equal(stored.length,DATABASE_CLI_BYTES);assert.equal(databaseSha(stored),databaseSha(bytes));assert.equal(outputs,4);assert.ok(closeCount>=3);
 assert.throws(()=>[...publicDatabaseToolChunks(Buffer.alloc(DATABASE_CLI_BYTES-1))]);
});
test('restrictive bootstrap removes six explicit ambient grants before B1',()=>{
 const rows=DATABASE_RESTRICT_DEFAULTS_SQL.split('\n');assert.equal(rows.length,6);
 for(const kind of ['tables','sequences','functions'])assert.equal(rows.filter(r=>r.includes('on '+kind+' ')).length,2);
 assert.ok(rows.every(r=>r.endsWith('from anon, authenticated, service_role;')));
});
test('manual bootstrap preserves pinned provider ICU defaults and strict0700, rejecting locale drift',()=>{
 const environment=['LANG=en_US.UTF-8','LC_ALL=en_US.UTF-8','POSTGRES_INITDB_ARGS='+DATABASE_LOCALE_POLICY.imageInitdbArguments];
 assert.equal(verifyDatabaseImageLocale(environment).LANG,'en_US.UTF-8');
 assert.throws(()=>verifyDatabaseImageLocale(environment.map(v=>v.startsWith('LC_ALL=')?'LC_ALL=C':v)));
 const value={serverEncoding:'UTF8',serverVersionNum:'170006',databases:['postgres','template0','template1'].map(name=>({name,provider:'i',providerLocale:'en-US',collate:'en_US.UTF-8',ctype:'en_US.UTF-8'}))};
 assert.deepEqual(verifyDatabaseRuntimeLocale(value),value);
 for(const change of [{provider:'c'},{providerLocale:'fr-FR'},{collate:'C'},{ctype:'C'}]){
  const changed=structuredClone(value);Object.assign(changed.databases[0],change);assert.throws(()=>verifyDatabaseRuntimeLocale(changed));
 }
 assert.throws(()=>verifyDatabaseRuntimeLocale({...value,serverEncoding:'SQL_ASCII'}));
 assert.ok(DATABASE_BOOTSTRAP.includes(DATABASE_LOCALE_POLICY.explicitInitdbArguments));
 assert.ok(!DATABASE_BOOTSTRAP.includes('--allow-group-access'));assert.ok(DATABASE_BOOTSTRAP.includes("stat -c '%a'"));
});
test('current financial fixture changes only mandatory owner prerequisites and preserves every financial assertion',()=>{
 const source=readFileSync(new URL('../supabase/tests/non_spending_financial_repairs.sql',import.meta.url),'utf8'),reference=readFileSync(DATABASE_DRAFT_POLICY_REFERENCE),compiled=currentNonSpendingFinancialFixture(source,reference);
 assert.equal(compiled.assertionsUnchanged,true);assert.equal(compiled.originalFixtureChanged,false);
 const marker="set local request.jwt.claim.role='service_role';";
 assert.equal(compiled.sql.slice(compiled.sql.indexOf(marker)),source.replaceAll('\r\n','\n').slice(source.replaceAll('\r\n','\n').indexOf(marker)));
 const normalized=source.replaceAll('\r\n','\n'),start=normalized.indexOf('insert into tongs.workspaces(id,name) values'),end=normalized.indexOf(';',start)+1;
 assert.equal(compiled.prefixSha256,databaseSha(normalized.slice(0,start)));assert.equal(compiled.suffixSha256,databaseSha(normalized.slice(end)));
 assert.ok(compiled.sql.startsWith(normalized.slice(0,start)));assert.ok(compiled.sql.endsWith(normalized.slice(end)));
 assert.ok(compiled.sql.includes('join tongs.orgs o on o.personal_owner_user_id=fixture.actor_id'));
 assert.ok(!compiled.sql.includes('insert into tongs.workspace_members'));
 assert.ok(compiled.sql.includes("m.user_id=w.created_by and m.role='owner'"),'real workspace AFTER trigger must establish owner membership');
 assert.throws(()=>currentNonSpendingFinancialFixture(source.replace('first hold failed','weakened assertion'),reference));
 assert.equal(compiled.inactiveDraftOnly,true);assert.equal(compiled.rollbackRequired,true);assert.ok(compiled.sql.includes("3,'draft',30,1048576,'unfunded_block'"));
 assert.ok(compiled.sql.indexOf('insert into tongs.restricted_beta_tail_policy_revisions(')>compiled.sql.indexOf('begin;'));
 assert.ok(compiled.sql.indexOf('insert into tongs.restricted_beta_tail_policy_revisions(')<compiled.sql.indexOf(marker));
 assert.ok(!compiled.sql.includes('create table tongs.bounded_provider_quote_request_bindings'));
 assert.throws(()=>currentNonSpendingFinancialFixture(source,Buffer.from(reference.toString().replace("3,'draft'","3,'active'"))));
});
test('exact draft and Beta fixture records must be absent before and after rollback',()=>{
 const empty={capabilities:0,draftTailPolicy:0,events:0,evidence:0,halts:0,holds:0,openingCommitments:0,policies:0};assert.deepEqual(requireFinancialFixtureAbsence(empty),empty);
 for(const key of Object.keys(empty))assert.throws(()=>requireFinancialFixtureAbsence({...empty,[key]:1}));
 assert.throws(()=>requireFinancialFixtureAbsence({...empty,extra:0}));
});
for(const kind of ['db','auth','storage','runner'])test('exact no-egress tmpfs containment '+kind,()=>{
 const options={...expected,kind};assert.equal(verifyDatabaseContainer(inspection(options),options),true);
 const args=databaseContainerArgs(options);assert.ok(args.includes('--pull=never'));assert.ok(!args.includes('-p'));assert.ok(!args.includes('--mount'));
});
for(const [name,mutate]of Object.entries({
 wrongId:i=>i.Id='d'.repeat(64),wrongOwner:i=>i.Config.Labels['forge.production.database.operation']='other',
 writableRoot:i=>i.HostConfig.ReadonlyRootfs=false,hostBind:i=>i.Mounts=[{Type:'bind'}],
 unexpectedPort:i=>i.HostConfig.PortBindings={'5000/tcp':[{}]},wrongNetwork:i=>i.HostConfig.NetworkMode='bridge',
 expandedToolTmpfs:i=>i.HostConfig.Tmpfs['/tools']=i.HostConfig.Tmpfs['/tools'].replace('201326592','402653184'),
 noResourceBound:i=>i.HostConfig.Memory=0,
 addedCapability:i=>i.HostConfig.CapAdd=['SYS_ADMIN'],extraSecurity:i=>i.HostConfig.SecurityOpt.push('seccomp=unconfined'),
 hostPid:i=>i.HostConfig.PidMode='host',hostDevice:i=>i.HostConfig.Devices=[{}],borrowedVolume:i=>i.HostConfig.VolumesFrom=['other'],
}))test('containment rejects '+name,()=>{const info=inspection();mutate(info);assert.throws(()=>verifyDatabaseContainer(info,expected));});
test('cleanup identity verification does not waive exact resource ownership',()=>{
 const info=inspection();info.HostConfig.ReadonlyRootfs=false;assert.equal(verifyDatabaseContainer(info,expected,false),true);
 info.Id='d'.repeat(64);assert.throws(()=>verifyDatabaseContainer(info,expected,false));
});
const catalog=(identity,canonical,category='relation')=>({category,identity,canonical:JSON.stringify(canonical)});
test('native catalog representation commits every original canonical field with exact legacy aggregate',()=>{
 const original=[catalog('tongs.a',{owner:'postgres',rls:true,columns:['a','b']}),catalog('tongs.b',{definition:'UTF8 π🙂',acl:['owner']}),
  catalog('tongs.c',{dependencies:['x'],configuration:['search_path=pg_catalog']}),catalog('*:postgres:r',{schema:null,owner:'postgres',object_type:'r',acl:['postgres=arwdDxtm/postgres']},'default_acl')];
 const legacy=catalogDocument(original),value={schema:'forge.generated-catalog-native-commitments.v1',canonicalQuerySha256:CATALOG_QUERY_SHA256,rowCount:original.length,sourceRowCount:original.length,sourceAggregateSha256:legacy.contractSha256,
  rows:original.map(r=>({...r,sha256:databaseSha(r.canonical),canonical:r.category==='default_acl'?r.canonical:null}))};
 const result=nativeGeneratedCatalogDocument(value);assert.equal(result.contractSha256,legacy.contractSha256);assert.deepEqual(result.entries,legacy.entries);
 const copy=()=>JSON.parse(JSON.stringify(value));
 let bad=copy();bad.rows.pop();assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.rows.pop();bad.rowCount--;bad.sourceRowCount--;assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.rows[0].identity='tongs.changed';assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.rows[1].sha256=databaseSha('changed non-ACL field');assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.rows[1]={...bad.rows[0]};assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.rows[3].canonical='{}';assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.schema='wrong';assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.rows[0].extra=true;assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 bad=copy();bad.canonicalQuerySha256='f'.repeat(64);assert.throws(()=>nativeGeneratedCatalogDocument(bad));
 const changed=result.comparisonRows.map(r=>r.identity==='tongs.a'?{...r,sha256:'0'.repeat(64)}:r);
 assert.throws(()=>verifyGeneratedCatalogConvergence(result.comparisonRows,changed),'different non-ACL commitments must fail convergence');
});
test('approved prefix reuses exact frozen expectation and wrapper-only exception with default path context',()=>{
 const reference=readApprovedPrefixCatalog(process.cwd()),entries=reference.entries.map(row=>({...row}));
 const wrapper=entries.find(row=>row.category==='extension'&&row.identity==='wrappers');wrapper.sha256=LOCAL_WRAPPERS_FINGERPRINT_SHA256;
 const actual=rows=>({objectCount:rows.length,entries:rows,contractSha256:databaseSha(rows.map(e=>`${e.category}|${e.identity}|${e.sha256}`).join('\n'))});
 const result=compareApprovedPrefixCatalog(actual(entries),reference,'"$user", public');
 assert.equal(result.status,'PASS_APPROVED_PREFIX');assert.equal(result.defaultAclRowsExcluded,false);assert.equal(result.historicalSearchPathRecorded,false);assert.equal(result.wrapperCompatibilityApplied,true);
 assert.equal(result.expectedCount,16645);assert.equal(result.expectedLegacyAggregateSha256,'65bca0ba3569907314bbe3529419018fbb8c63fda48e3f5100d193e03375813a');
 assert.notEqual(result.rawQueryFileSha256,result.framedQuerySha256);
 for(const category of ['column','default_acl']){
  const changed=entries.map(row=>({...row}));changed.find(row=>row.category===category).sha256='0'.repeat(64);
  const gate=compareApprovedPrefixCatalog(actual(changed),reference,'"$user", public');assert.equal(gate.status,'MISMATCH');assert.equal(gate.mismatchCount,1);
 }
 const omitted=entries.slice(1);assert.equal(compareApprovedPrefixCatalog(actual(omitted),reference,'"$user", public').status,'MISMATCH');
 const unknown=entries.map(row=>({...row}));unknown.find(row=>row.category==='extension'&&row.identity==='wrappers').sha256='0'.repeat(64);assert.throws(()=>compareApprovedPrefixCatalog(actual(unknown),reference,'"$user", public'));
 assert.ok(DATABASE_CATALOG_COMMITMENTS_SQL.includes('SET LOCAL search_path=pg_catalog;'));
 assert.ok(!DATABASE_PREFIX_CATALOG_COMMITMENTS_SQL.includes('SET LOCAL search_path=pg_catalog;'));
 assert.ok(DATABASE_PREFIX_CATALOG_COMMITMENTS_SQL.includes("current_setting('search_path')"));
});
test('full catalog equality accepted without invented expected catalog',()=>{
 const rows=[catalog('tongs.x',{owner:'postgres'})];assert.deepEqual(verifyGeneratedCatalogConvergence(rows,rows),{applicationObjectsConverged:true,defaultAclDifferences:[],fullCatalogEqual:true});
});
test('approved26 remains the exact frozen default-context reference with all nine ACLs',()=>{
 const reference=readApprovedCheckpointCatalog(process.cwd());assert.equal(reference.rawSha256,'fef1a6263a81f9facefd485958b489573b18c2dca08f7dd1c54ae26086f24e0e');assert.equal(reference.cAggregateSha256,'ed55b1897bea55053c58b6dd8f4c47a16cc9dbfe729de3ccb09052fbf1ddebb9');assert.equal(reference.entries.filter(r=>r.category==='default_acl').length,9);
 assert.equal(compareApprovedPrefixCatalog({objectCount:reference.entries.length,entries:reference.entries,contractSha256:reference.cAggregateSha256},reference,'"$user", public').status,'PASS_APPROVED_PREFIX');
 const plan=readDatabaseMigrationPlan(process.cwd());assert.equal(plan.checkpoint26.length,26);assert.equal(plan.checkpoint26.at(-1).version,DATABASE_CHECKPOINT_HEAD);assert.equal(plan.all.length-plan.checkpoint26.length,29);
});
function deltaFixture(){
 const original=[catalog('tongs.a',{owner:'postgres',definition:'select 1',configuration:['search_path=pg_catalog']}),catalog('tongs.b',{rls:true,acl:['owner']}),catalog('tongs.c',{columns:['legacy']}),catalog('tongs.d',{dependencies:['x']}),catalog('*:postgres:r',{acl:['owner']},'default_acl')];
 const final=[original[0],catalog('tongs.b',{rls:false,acl:['owner'],definition:'UTF8 π🙂\nline'}),original[3],original[4],catalog('tongs.e',{owner:'postgres',complete:['new','fields']})];
 const native=rows=>{const doc=catalogDocument(rows);return{schema:'forge.generated-catalog-native-commitments.v1',canonicalQuerySha256:CATALOG_QUERY_SHA256,rowCount:rows.length,sourceRowCount:rows.length,sourceAggregateSha256:doc.contractSha256,rows:rows.map(r=>({...r,sha256:databaseSha(r.canonical),canonical:r.category==='default_acl'?r.canonical:null}))};};
 const before=nativeGeneratedCatalogCheckpoint({...native(original),captureCurrentUser:DATABASE_CATALOG_SNAPSHOT_USER,captureSessionUser:DATABASE_CATALOG_SNAPSHOT_USER,captureSearchPath:'pg_catalog',snapshot:{path:DATABASE_CATALOG_SNAPSHOT_PATHS.prefix26,bytes:123,sha256:'a'.repeat(64)}});
 const part=r=>r?{sha256:databaseSha(r.canonical),canonical:r.canonical}:null;
 const value={schema:'forge.generated-catalog-complete-delta.v1',canonicalQuerySha256:CATALOG_QUERY_SHA256,captureCurrentUser:DATABASE_CATALOG_SNAPSHOT_USER,captureSessionUser:DATABASE_CATALOG_SNAPSHOT_USER,captureSearchPath:'pg_catalog',beforeSnapshot:{...before.snapshot},afterSnapshot:{path:DATABASE_CATALOG_SNAPSHOT_PATHS.final55,bytes:234,sha256:'b'.repeat(64)},beforeSourceRowCount:before.catalog.objectCount,beforeSourceAggregateSha256:before.catalog.contractSha256,afterCatalog:native(final),
  changes:[{category:'relation',identity:'tongs.b',change:'CHANGED',before:part(original[1]),after:part(final[1])},{category:'relation',identity:'tongs.c',change:'DELETED',before:part(original[2]),after:null},{category:'relation',identity:'tongs.e',change:'ADDED',before:null,after:part(final[4])}]};return{before,value};
}
test('same-context canonical delta preserves full changed/add/delete bodies and all original row commitments',()=>{
 const{before,value}=deltaFixture(),result=validateGeneratedCatalogDelta(value,before);assert.equal(result.catalog.objectCount,5);assert.equal(result.observations.completeDeltaMembershipVerified,true);assert.equal(result.observations.expectedFull55Adopted,false);assert.equal(result.observations.changes[0].after.canonical,value.changes[0].after.canonical);assert.equal(result.catalog.comparisonRows.filter(r=>r.category==='default_acl').length,1);
});
for(const[name,mutate]of Object.entries({
 missingChanged:v=>v.changes.pop(),duplicateKey:v=>v.changes[1]=v.changes[0],changedNonAclField:v=>v.changes[0].after.canonical+=' altered',
 missingBefore:v=>v.changes[0].before=null,extraCanonicalField:v=>v.changes[0].after.filtered=true,wrongKind:v=>v.changes[0].change='ADDED',
 beforeFileChanged:v=>v.beforeSnapshot.sha256='c'.repeat(64),otherSnapshotPath:v=>v.afterSnapshot.path='/tmp/other',
 oversizedSnapshot:v=>v.afterSnapshot.bytes=DATABASE_CATALOG_SNAPSHOT_MAX_BYTES+1,contextDrift:v=>v.captureSearchPath='public',beforeCountDrift:v=>v.beforeSourceRowCount--,
 snapshotRoleDrift:v=>v.captureCurrentUser='postgres',snapshotSessionDrift:v=>v.captureSessionUser='postgres',
 beforeAggregateDrift:v=>v.beforeSourceAggregateSha256='c'.repeat(64),queryDrift:v=>v.canonicalQuerySha256='c'.repeat(64),missingUnchangedCommitment:v=>v.afterCatalog.rows.shift(),
}))test('complete catalog delta rejects '+name,()=>{const{before,value}=deltaFixture();mutate(value);assert.throws(()=>validateGeneratedCatalogDelta(value,before));});
test('normal-role capture validates the complete unchanged-query commitment map and exact caller context',()=>{
 const{value}=deltaFixture(),input={...value.afterCatalog,captureCurrentUser:'postgres',captureSessionUser:'postgres',captureSearchPath:'pg_catalog'},result=nativeGeneratedNormalCatalogCapture(input);
 assert.equal(result.catalog.objectCount,5);assert.deepEqual(result.authority,{currentUser:'postgres',sessionUser:'postgres',searchPath:'pg_catalog'});
 for(const change of[{captureCurrentUser:'supabase_admin'},{captureSessionUser:'supabase_admin'},{captureSearchPath:'public'},{rowCount:4}])assert.throws(()=>nativeGeneratedNormalCatalogCapture({...input,...change}));
 assert.ok(DATABASE_CATALOG_ROLE_COMMITMENTS_SQL.includes("'captureCurrentUser',current_user,'captureSessionUser',session_user"));
 assert.ok(DATABASE_CATALOG_ROLE_COMMITMENTS_SQL.includes('SET LOCAL search_path=pg_catalog;'));assert.doesNotMatch(DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,/SET ROLE|ALTER ROLE|GRANT /);
});
test('privileged snapshot must equal every normal-role key and commitment without a new ACL exception',()=>{
 const{before}=deltaFixture(),normal={authority:{currentUser:'postgres',sessionUser:'postgres',searchPath:'pg_catalog'},catalog:structuredClone(before.catalog)};
 const result=requireCatalogRoleEquivalence(normal,before.catalog,before.authority);assert.equal(result.allMembershipAndCommitmentsEqual,true);assert.equal(result.noRoleOrGrantMutation,true);
 for(const mutate of[n=>n.catalog.objectCount--,n=>n.catalog.contractSha256='0'.repeat(64),n=>n.catalog.entries[0].identity+='changed',n=>n.catalog.comparisonRows.find(r=>r.category==='default_acl').canonical+='changed',n=>n.authority.currentUser='supabase_admin']){
  const changed=structuredClone(normal);mutate(changed);assert.throws(()=>requireCatalogRoleEquivalence(changed,before.catalog,before.authority));
 }
 assert.throws(()=>requireCatalogRoleEquivalence(normal,before.catalog,{...before.authority,sessionUser:'postgres'}));
});
test('binary snapshot SQL stays in fixed task-owned existing data tmpfs and complete unmodified catalog query context',()=>{
 const before=databaseCatalogCheckpointSql(),after=databaseCatalogDeltaSql();for(const sql of[before,after]){assert.match(sql,/REPEATABLE READ READ ONLY/);assert.match(sql,/SET LOCAL search_path=pg_catalog/);assert.match(sql,/WITH\(FORMAT BINARY\)/);assert.ok(sql.includes(DATABASE_CATALOG_SNAPSHOT_PATHS.prefix26));assert.doesNotMatch(sql,/ALTER DEFAULT PRIVILEGES|migration repair|include-all|CREATE SCHEMA|DROP SCHEMA/);}
 assert.match(before,/pg_stat_file\([^\n]+,true\)\)\.size IS NOT NULL/);assert.doesNotMatch(before,/IF pg_stat_file\([^\n]+\) IS NOT NULL/);assert.match(before,/n IS NULL OR n<1/);assert.match(after,/n IS NULL OR n<1/);
 assert.match(before,/COPY \(select category,identity,canonical from \(select value->>'category' category/);assert.match(before,/\) generated_catalog_rows order by category COLLATE "C",identity COLLATE "C"\) TO/,'COLLATE expressions resolve real subquery columns rather than bare SELECT aliases');
 assert.match(after,/PRIMARY KEY\(category,identity\)/);assert.match(after,/FULL JOIN|full join/);assert.match(after,/canonical is distinct from/);assert.ok(after.indexOf('CREATE TEMP TABLE')<after.indexOf('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));assert.match(after,/ROLLBACK;\s*DROP TABLE pg_temp\./);assert.ok(after.includes(DATABASE_CATALOG_SNAPSHOT_PATHS.final55));assert.equal(DATABASE_CATALOG_SNAPSHOT_MAX_BYTES*2,128*1024**2);
 const runner=readFileSync(new URL('./run-production-certification-database.mjs',import.meta.url),'utf8');assert.match(runner,/maximumStdout:8\*1024\*\*2/);assert.match(runner,/pendingAppliedAfter26:29/);
 assert.match(runner,/sql\(databaseCatalogCheckpointSql\(\),\{user:DATABASE_CATALOG_SNAPSHOT_USER/);assert.match(runner,/sql\(databaseCatalogDeltaSql\(\),\{user:DATABASE_CATALOG_SNAPSHOT_USER/);
 for(const label of ['checkpoint26-normal-role-complete-commitments','checkpoint55-normal-role-complete-commitments'])assert.ok(runner.includes(label));
});
test('snapshot writer creates exclusively without following links at only two literal destinations',()=>{
 for(const path of Object.values(DATABASE_CATALOG_SNAPSHOT_PATHS)){
  assert.equal(databaseCatalogSnapshotProgram(path),'umask 077; exec /usr/bin/dd bs=65536 conv=excl oflag=nofollow status=none of='+path);
  assert.ok(databaseCatalogCreateOnlyProbeSql(path).includes("TO PROGRAM '"+databaseCatalogSnapshotProgram(path)+"' WITH(FORMAT BINARY)"));
 }
 for(const path of ['/tmp/other','/etc/passwd',DATABASE_CATALOG_SNAPSHOT_PATHS.prefix26+';bad','.git/forge-private-evidence'])assert.throws(()=>databaseCatalogSnapshotProgram(path));
 const before=databaseCatalogCheckpointSql(),after=databaseCatalogDeltaSql();for(const sql of[before,after]){assert.match(sql,/TO PROGRAM 'umask 077; exec \/usr\/bin\/dd/);assert.doesNotMatch(sql,/chmod|ALTER ROLE|GRANT /);}
 const runner=readFileSync(new URL('./run-production-certification-database.mjs',import.meta.url),'utf8');for(const text of ['fixed-snapshot-writer-version','atomic-writer-existing-file-rejection','existing_snapshot_inode_and_mode_preserved',"['dangling','fifo']",'rejected_negative_fixture_identity_unchanged','unlink-exact-new-negative-fixture','negative-target-remains-absent'])assert.ok(runner.includes(text));
});
test('writer version admits exact GNU coreutils forms with FSF license metadata and rejects other implementations',()=>{
 const metadata='\nCopyright (C) 2020 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\n';
 for(const header of ['dd (coreutils) 8.32','dd (coreutils) 9.1','dd (GNU coreutils) 9.4'])assert.equal(requireCatalogWriterVersion(header+metadata).versionHeader,header);
 for(const text of ['dd (uutils coreutils) 0.1.0'+metadata,'BusyBox v1.36.1'+metadata,'dd (coreutils) 9.1','dd (coreutils) 9.1-unknown'+metadata,'dd (coreutils) 9.1'+metadata.replace('Free Software Foundation, Inc.','unknown'),('x'.repeat(8193))])assert.throws(()=>requireCatalogWriterVersion(text));
});
test('native writer rejection requires its exact nonzero result and complete bounded actual SQL close',()=>{
 const path=DATABASE_CATALOG_SNAPSHOT_PATHS.prefix26,result={actualClose:true,code:3,signal:null,killRequested:false,inputComplete:true,inputError:false,stdoutEof:true,stderrEof:true,outputLimitExceeded:false};
 const diagnostic='ERROR: program "'+databaseCatalogSnapshotProgram(path)+'" failed\nDETAIL: child process exited with exit code 1';
 assert.equal(requireCatalogProgramRejection(result,diagnostic,path).actualSqlCloseVerified,true);
 for(const change of[{actualClose:false},{code:0},{signal:'SIGTERM'},{killRequested:true},{inputComplete:false},{inputError:true},{stdoutEof:false},{stderrEof:false},{outputLimitExceeded:true}])assert.throws(()=>requireCatalogProgramRejection({...result,...change},diagnostic,path));
 for(const text of ['permission denied','Broken pipe',...['2','10','127','1unknown'].map(code=>diagnostic.replace('exit code 1','exit code '+code)),diagnostic.replace(path,DATABASE_CATALOG_SNAPSHOT_PATHS.final55)])assert.throws(()=>requireCatalogProgramRejection(result,text,path));
});
test('read-only Quench contract must return exactly one typed true predicate, not merely exit zero',()=>{
 const row={contract_schema:'forge.quench-current-ci.v1',storage_contract_ok:true};assert.deepEqual(requireCurrentQuenchContract(row),row);
 for(const value of [null,[],[row],{...row,storage_contract_ok:false},{...row,storage_contract_ok:'t'},{...row,extra:true},{...row,contract_schema:'wrong'}])assert.throws(()=>requireCurrentQuenchContract(value));
});
test('only the explicit ambient postgres default grant removal is permitted',()=>{
 const make=acl=>catalog('*:postgres:r',{schema:null,owner:'postgres',object_type:'r',acl},'default_acl');
 const a=[make(['postgres=arwdDxtm/postgres','anon=arwdDxtm/postgres'])],b=[];
 assert.equal(verifyGeneratedCatalogConvergence(a,b).defaultAclDifferences.length,1);
 assert.throws(()=>verifyGeneratedCatalogConvergence(a,[make(['postgres=arwdDxtm/postgres','authenticated=r/postgres'])]));
 assert.throws(()=>verifyGeneratedCatalogConvergence([catalog('tongs.a',{owner:'postgres'})],[]));
 assert.throws(()=>verifyGeneratedCatalogConvergence([catalog('tongs:postgres:r',{schema:'tongs',owner:'postgres',object_type:'r',acl:[]},'default_acl')],[]));
});
test('inspection and authentic source paths cannot be supplied through entry point',()=>{
 const source=readFileSync(new URL('./run-production-certification-database.mjs',import.meta.url),'utf8');
 assert.ok(source.includes("v==='--prepare'||v==='--execute'||v.startsWith('--review=')||v.startsWith('--output=')"));
 assert.ok(!source.includes('forge-private-evidence'));assert.ok(!source.includes('accepted-acquisition'));assert.ok(!source.includes('migration repair'));
});

// Dynamic import waits only for the sibling independently owned fixture module.
test('independent review rejects stale candidate, invalid publication and self review',async()=>{
 const {verifyDatabaseSourceReview}=await import('./run-production-certification-database.mjs');
 const fields={candidateSha,sourceBindingSha256:'d'.repeat(64),now:Date.parse('2026-12-20T12:00:00Z')};
 const review={schema:'forge.production-generated-database-source-review.v1',verdict:'APPROVED_GENERATED_ONLY',candidateSha,sourceBindingSha256:fields.sourceBindingSha256,independent:true,reviewer:'independent-peer',reviewedAt:'2026-12-20T11:00:00Z'};
 assert.equal(verifyDatabaseSourceReview(review,fields),true);
 for(const change of [{candidateSha:'e'.repeat(40)},{sourceBindingSha256:'f'.repeat(64)},{independent:false},{reviewer:'database-operator'},{reviewedAt:'2026-12-20T13:00:00Z'}])assert.throws(()=>verifyDatabaseSourceReview({...review,...change},fields));
});
test('documented prepare is read-only mode; mixed, duplicate and unsupported flags are rejected',async()=>{
 const {parseGeneratedDatabaseArguments}=await import('./run-production-certification-database.mjs');
 assert.equal(parseGeneratedDatabaseArguments(['--prepare']).execute,false);
 assert.equal(parseGeneratedDatabaseArguments([]).execute,false);
 assert.equal(parseGeneratedDatabaseArguments(['--execute','--review=public.json']).execute,true);
 for(const args of [['--prepare','--execute'],['--prepare','--prepare'],['--execute'],['--prepare','--output='],['--review=one','--review=two'],['--authentic'],['--restore']])assert.throws(()=>parseGeneratedDatabaseArguments(args));
});
test('entire Storage fixture validates lifecycle, denial conservation and immutable canonical identity',async()=>{
 const {runStorageFixture}=await import('./run-production-certification-database.mjs');
 const ids={actor:'owner',otherActor:'other',workpiece:'workpiece'},identity={ids};let state=null,body=null,n=0;const observations=[];
 const sql=async query=>query.includes('from storage.objects')?(query.includes('count(*)')?String(state?1:0):JSON.stringify(state)):'fixed-financial-fingerprint';
 const http=async(path,request={})=>{
  const owner=request.role==='authenticated'&&request.sub===ids.actor;
  if(request.method==='DELETE'&&request.role==='service_role'){state=null;body=null;return{status:200};}
  if(!owner)return{status:403};
  if(request.method==='DELETE')return{status:200};
  if(request.method==='POST'){
   n++;body=request.body;const metadata=JSON.parse(Buffer.from(request.headers['x-metadata'],'base64'));
   state={id:'11111111-2222-4333-8444-555555555555',version:'generation-'+n,userMetadata:metadata,bytes:body.length,owner:'owner',bucket:'forge-workpieces',name:'workpieces/workpiece/stt/generated-current-tail.bin'};return{status:200};
  }
  return{status:200,body:body.toString('base64')};
 };
 await runStorageFixture({sql,http,record:(name,value)=>observations.push({name,value}),identity,operationId,lane:'permissive'});
 assert.equal(n,2);assert.equal(state,null);assert.ok(observations.some(r=>r.name==='Storage-canonical-identity-integrity'));assert.equal(observations.filter(r=>r.name==='Storage-tenant-isolation').length,2);
});
