import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {makeSyntheticNativeBodies} from './lib/h444-er1-native-cases.mjs';
import {
  makeSyntheticNativeExecutionIds, buildSyntheticNativeIdentitySeed, buildSyntheticNativeConstruction,
  buildFiniteSyntheticCapacitySeed, buildSyntheticNativeRaceFixture, buildSyntheticNativeManifestRace,
  validateNativeCapacityEnvironment,
  nativeHttpFailureSummary,
  requireNativeQuarantineWriteDenial,
  requireNativeQuarantineReadAbsence,
  buildNativePositiveWriteObservation,observeNativePositiveWrite,buildNativeDispositionDenial,
  VERIFY_NATIVE_FOREIGN_KEYS_SQL, NATIVE_TRIGGER_FINGERPRINT_SQL, NATIVE_HISTORY_FINGERPRINT_SQL,
  NATIVE_CONSTRAINT_FINGERPRINT_SQL, NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL,
  exerciseSyntheticRecoveryNative, nativeRecoveryUploadHeaders, buildNativeProviderProbeChecks,
  verifyNativeProbeDiagnosticConservation,
} from './lib/h444-er1-native-execution.mjs';
import {NATIVE_FINANCIAL_FINGERPRINT_SQL} from './lib/h444-er1-native-cases.mjs';

const h=n=>String(n).repeat(64);
const unitGenerationWrite="insert into tongs.storage_recovery_generations(run_id) values('SYNTHETIC-UNIT-ONLY');";
test('positive write observation owns one transaction and retains only bounded structured diagnostics',()=>{
  const recipe=buildNativePositiveWriteObservation('generation-inventory',unitGenerationWrite);
  assert.equal(recipe.originalSqlSha256,createHash('sha256').update(unitGenerationWrite).digest('hex'));
  assert.equal(recipe.sql.split(unitGenerationWrite).length,2);assert.match(recipe.sql,/^begin;/);assert.match(recipe.sql,/commit;$/);
  assert.match(recipe.sql,/set constraints all immediate/);assert.match(recipe.sql,/CONSTRAINT_NAME/);assert.match(recipe.sql,/contextFunctionLines/);
  assert.doesNotMatch(recipe.sql,/'message'\s*,\s*error_message|'context'\s*,\s*error_context|PG_EXCEPTION_DETAIL/);
  for(const [label,sql]of[['other',unitGenerationWrite],['generation-inventory','delete from tongs.storage_recovery_generations;'],
    ['generation-inventory',unitGenerationWrite+'commit;'],['generation-inventory',unitGenerationWrite+'\n\\q']])
    assert.throws(()=>buildNativePositiveWriteObservation(label,sql));
});
test('positive write must actually complete and records exact failure context before rejecting',async()=>{
  for(const failure of[false,true]){
    const evidence=[],calls=[];
    const result={schema:'forge.h444-er1-native-positive-write.v1',label:'generation-inventory',
      outcome:failure?'ROLLED_BACK_ERROR':'EXECUTED_CONSTRAINTS_CHECKED',...(failure?{sqlState:'23514',constraintName:'unit_expected_check',contextFunctionLines:['PL/pgSQL function inline_code_block line 4 at SQL statement']}:{} )};
    const run=()=>observeNativePositiveWrite(async text=>{calls.push(text);assert.equal(evidence[0].name,'actual-positive-write-dispatch');return JSON.stringify(result);},x=>evidence.push(x),'generation-inventory',unitGenerationWrite);
    if(failure)await assert.rejects(run,error=>error.sqlState==='23514');else assert.equal((await run()).outcome,'EXECUTED_CONSTRAINTS_CHECKED');
    assert.equal(calls.length,1);assert.equal(evidence[1].name,'actual-positive-write-result');assert.equal(evidence[1].outcome,result.outcome);
    if(failure)assert.equal(evidence[1].constraintName,'unit_expected_check');
  }
});
test('transport failure or malformed positive observation cannot claim a committed fixture write',async()=>{
  for(const output of['not JSON',JSON.stringify({schema:'forge.h444-er1-native-positive-write.v1',label:'generation-inventory',outcome:'UNVERIFIED'})]){
    await assert.rejects(()=>observeNativePositiveWrite(async()=>output,()=>{},'generation-inventory',unitGenerationWrite));
  }
  const evidence=[];await assert.rejects(()=>observeNativePositiveWrite(async()=>{throw Error('UNIT_TRANSPORT_UNKNOWN');},x=>evidence.push(x),'generation-inventory',unitGenerationWrite),/UNIT_TRANSPORT_UNKNOWN/);
  assert.deepEqual(evidence.map(x=>x.name),['actual-positive-write-dispatch']);
});
test('disposition negatives require their exact original authority guard rather than any23514',()=>{
  const sql=buildNativeDispositionDenial(unitGenerationWrite);
  assert.equal(sql.split(unitGenerationWrite).length,2);assert.match(sql,/exception when sqlstate '23514'/);
  assert.match(sql,/actual_message is distinct from 'Recovery source disposition contradicts original authority'/);
  assert.match(sql,/Wrong source disposition denial/);assert.match(sql,/raise;\s+end;/);
  assert.match(sql,/end \$h444_disposition_denial\$;rollback;$/);
  assert.throws(()=>buildNativeDispositionDenial('delete from tongs.storage_recovery_generations;'));
});
const pf002Frame={statusCode:'500',error:'DatabaseError',message:'database error, code: PF002',code:'DatabaseError'};
const quarantineResponse=(status,body)=>({status,body:Buffer.from(typeof body==='string'?body:JSON.stringify(body))});
test('pinned provider PF002 denial requires its exact observed frame and zero metadata',()=>{
  assert.deepEqual(requireNativeQuarantineWriteDenial(quarantineResponse(500,pf002Frame),'0'),
    {providerProfile:'storage-1.104.7-pf002-denial-v1',status:500,sqlState:'PF002',metadataRows:0});
  assert.equal(createHash('sha256').update(JSON.stringify(pf002Frame)).digest('hex'),'4f33a9375ef621a1cadac215d472919314cda1f06964f9c6d90d6982d3c06f50');
  assert.equal(Buffer.byteLength(JSON.stringify(pf002Frame)),107);
  for(const rows of['1',1,0,null,undefined])assert.throws(()=>requireNativeQuarantineWriteDenial(quarantineResponse(500,pf002Frame),rows));
});
test('generic server failures, other guards, malformed frames and success cannot prove quarantine denial',()=>{
  for(const body of[{...pf002Frame,message:'database error, code: PF001'},{...pf002Frame,message:'database error, code: PF003'},
    {...pf002Frame,message:'Internal Server Error'},{...pf002Frame,error:'InternalError'},{...pf002Frame,statusCode:500},
    {...pf002Frame,code:'Unreviewed'},{statusCode:'500',error:'DatabaseError',message:'database error, code: PF002'},
    {...pf002Frame,extra:'unreviewed'},'not JSON',null,[],{message:'PF002'}])
    assert.throws(()=>requireNativeQuarantineWriteDenial(quarantineResponse(500,body),'0'));
  for(const status of[200,201,202,409,502,503])assert.throws(()=>requireNativeQuarantineWriteDenial(quarantineResponse(status,pf002Frame),'0'));
});
test('existing4xx quarantine assertions retain guard identity and zero-row requirements',()=>{
  for(const status of[400,401,403,404]){
    assert.equal(requireNativeQuarantineWriteDenial(quarantineResponse(status,{message:'historical quarantine forbids reappearance'}),'0').status,status);
    assert.throws(()=>requireNativeQuarantineWriteDenial(quarantineResponse(status,{message:'generic error'}),'0'));
    assert.throws(()=>requireNativeQuarantineWriteDenial(quarantineResponse(status,{message:'PF002'}),'1'));
  }
});
test('quarantine absence requires the exact pinned NoSuchKey frame with zero metadata',()=>{
  const frame={statusCode:'404',error:'not_found',message:'Object not found',code:'NoSuchKey'};
  assert.equal(Buffer.byteLength(JSON.stringify(frame)),88);
  assert.equal(createHash('sha256').update(JSON.stringify(frame)).digest('hex'),'9d2505709301f205e4135106c7c92c66a58d85a1009b5b823475c6a047de1a9c');
  for(const status of[400,404])assert.equal(requireNativeQuarantineReadAbsence(quarantineResponse(status,frame),'0').objectStatus,404);
  for(const rows of['1',1,0,null,undefined])assert.throws(()=>requireNativeQuarantineReadAbsence(quarantineResponse(400,frame),rows));
});
test('unrelated failures or successful responses cannot establish quarantine read absence',()=>{
  const frame={statusCode:'404',error:'not_found',message:'Object not found',code:'NoSuchKey'};
  for(const body of[{...frame,code:'AccessDenied'},{...frame,statusCode:404},{...frame,message:'Internal server error'},
    {...frame,error:'Unauthorized'},{...frame,extra:'unreviewed'},null,[],'not JSON'])
    assert.throws(()=>requireNativeQuarantineReadAbsence(quarantineResponse(400,body),'0'));
  for(const status of[200,201,202,401,403,409,500,503])assert.throws(()=>requireNativeQuarantineReadAbsence(quarantineResponse(status,frame),'0'));
});
test('diagnostic completion requires all five conserved contracts and retains drift before rejection',async()=>{
  const queries={triggers:NATIVE_TRIGGER_FINGERPRINT_SQL,constraints:NATIVE_CONSTRAINT_FINGERPRINT_SQL,
    history:NATIVE_HISTORY_FINGERPRINT_SQL,financial:NATIVE_FINANCIAL_FINGERPRINT_SQL,
    originalAuthority:NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL};
  const baseline=Object.fromEntries(Object.keys(queries).map((key,index)=>[key,h(index+1)]));
  for(const drift of[null,...Object.keys(queries)]){
    const observations=[],calls=[];
    const sql=async query=>{calls.push(query);const key=Object.keys(queries).find(key=>queries[key]===query);assert.ok(key);return key===drift?h(9):baseline[key];};
    const invoke=()=>verifyNativeProbeDiagnosticConservation(sql,baseline,value=>observations.push(value));
    if(drift)await assert.rejects(invoke,new RegExp('diagnostic_'+drift+'_contract_changed'));
    else assert.equal((await invoke()).unchanged,true);
    assert.deepEqual(calls,Object.values(queries));assert.equal(observations.length,1);
    assert.equal(observations[0].complete,true);assert.equal(observations[0].unchanged,drift===null);
    assert.deepEqual(observations[0].before,baseline);
    if(drift)assert.equal(observations[0].after[drift],h(9));
  }
});

test('diagnostic conservation query failures retain partial results and cannot become completed evidence',async()=>{
  const queries=[NATIVE_TRIGGER_FINGERPRINT_SQL,NATIVE_CONSTRAINT_FINGERPRINT_SQL,NATIVE_HISTORY_FINGERPRINT_SQL,
    NATIVE_FINANCIAL_FINGERPRINT_SQL,NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL];
  const baseline={triggers:h(1),constraints:h(2),history:h(3),financial:h(4),originalAuthority:h(5)};
  for(const failureIndex of[0,1,2,3,4]){
    const observations=[];let index=0;
    await assert.rejects(()=>verifyNativeProbeDiagnosticConservation(async query=>{
      assert.equal(query,queries[index]);if(index===failureIndex)throw Error('OBSERVATION_FAILED');return h(++index);
    },baseline,value=>observations.push(value)),/OBSERVATION_FAILED/);
    assert.equal(observations.length,1);assert.equal(observations[0].complete,false);
    assert.equal(observations[0].unchanged,false);assert.equal(Object.keys(observations[0].after).length,failureIndex);
  }
});
test('diagnostic mode is explicit, controls-only and requires its reviewed adapter before IO',async()=>{
  for(const change of [{probeDiagnosticsOnly:'true'},{probeDiagnosticsOnly:true,scenario:'lost-response'},{probeDiagnosticsOnly:true}]){
    const adapters=mockAdapters(),result=await exerciseSyntheticRecoveryNative(adapters,{...options(),...change});
    assert.equal(result.status,'HOLD');assert.equal(adapters.calls.length,0);
    assert.ok(/diagnostic/.test(result.reason));
  }
});
test('native probe recipes exercise rollback, savepoint recovery, commit rejection and principal drift',()=>{
  const checks=buildNativeProviderProbeChecks({objectId:'00000000-0000-4000-8000-000000000002',
    key:'workspaces/00000000-0000-4000-8000-000000000001/native-source.bin',
    contentType:'application/octet-stream',bytes:Buffer.from('synthetic'),userMetadata:{retained:true}},
    '00000000-0000-4000-8000-000000000003');
  assert.match(checks.rollback,/rollback;$/);assert.doesNotMatch(checks.rollback,/commit;/);
  assert.match(checks.savepoint,/rollback to savepoint provider_probe;release savepoint provider_probe;commit;$/);
  assert.match(checks.partialCommit,/commit;$/);assert.doesNotMatch(checks.partialCommit,/rollback/);
  assert.deepEqual(checks.denied.map(c=>c.name),['owner','object-ID','key','user-metadata','archived-state','versioning-state','delete-marker']);
  for(const c of checks.denied)assert.equal([...c.sql.matchAll(/user_metadata=/g)].length,1,'one valid SQL assignment');
  assert.match(checks.wrongRole,/authenticated/);
  for(const kind of ['insertProbeRollback','insertFinalRollback']){
    assert.match(checks[kind],/on conflict\(bucket_id,name collate "C"\) where archived_at is null/);
    assert.match(checks[kind],/rollback;$/);
    assert.doesNotMatch(checks[kind],/do update set[^;]*is_versioned=/);
  }
  for(const c of checks.deniedInsert){
    assert.match(c.sql,/get stacked diagnostics actual_message=MESSAGE_TEXT/);
    assert.match(c.sql,/actual_message is distinct from 'historical quarantine forbids mutation or reappearance'/);
    assert.match(c.sql,/errcode='P0001'/);assert.match(c.sql,/rollback;$/);
  }
  assert.deepEqual(checks.deniedInsert.map(c=>c.name),['archived-provisional','delete-marker-provisional','null-versioning-provisional','enabled-bucket','suspended-bucket']);
  for(const status of ['ENABLED','SUSPENDED']){
    const sql=checks.deniedInsert.find(c=>c.name===status.toLowerCase()+'-bucket').sql;
    assert.match(sql,new RegExp("is distinct from '"+status+"'"));
    assert.match(sql,/Bucket fixture state not observed/);assert.match(sql,/rollback;$/);
  }
});
test('pinned raw uploads explicitly preserve complete user metadata and bind SQL null normalization',()=>{
  const row={contentType:'application/octet-stream',bytes:Buffer.from('synthetic')};
  const original={nested:{tenant_note:'synthetic',array:[1,'two']},other:true};
  const headers=nativeRecoveryUploadHeaders(row,original,false);
  assert.deepEqual(JSON.parse(Buffer.from(headers['x-metadata'],'base64').toString('utf8')),original);
  assert.equal(headers['content-type'],row.contentType);assert.equal(headers['x-upsert'],'true');
  for(const [value,isSqlNull] of [[null,true],[{},false]])
    assert.deepEqual(JSON.parse(Buffer.from(nativeRecoveryUploadHeaders(row,value,isSqlNull)['x-metadata'],'base64').toString('utf8')),{});
  for(const [value,isSqlNull] of [[null,false],[{},true],[undefined,false],[[],false],['scalar',false],[42,false]])
    assert.throws(()=>nativeRecoveryUploadHeaders(row,value,isSqlNull));
  assert.throws(()=>nativeRecoveryUploadHeaders(row,{}),/discriminator/);
  assert.throws(()=>nativeRecoveryUploadHeaders(row,{oversized:'x'.repeat(1024*1024)},false),/metadata_limit/);
  assert.deepEqual(original,{nested:{tenant_note:'synthetic',array:[1,'two']},other:true});
});
test('synthetic provider rejection retains actual status and bounded structured diagnostic identity',()=>{
  const body=Buffer.from(JSON.stringify({statusCode:'403',error:'DatabaseError',message:'Current recovery placement required.',stack:'UNREVIEWED raw stack'}));
  const result=nativeHttpFailureSummary({status:400,body});
  assert.equal(result.status,400);assert.equal(result.responseBytes,body.length);
  assert.equal(result.responseSha256,createHash('sha256').update(body).digest('hex'));
  assert.deepEqual(result.publicError,{statusCode:'403',error:'DatabaseError',message:'Current recovery placement required.'});
  assert.equal(result.stack,undefined);assert.equal(result.body,undefined);
});
test('synthetic provider diagnostics redact connection, token and key material',()=>{
  const secret='d'.repeat(64),jwt='eyJheader.eyJpayload.signature',key='sk_live_SYNTHETICKEY';
  const body=Buffer.from(JSON.stringify({message:'postgresql://user:password@local/db '+jwt+' '+key+' '+secret+' token=SHORTTESTSECRET'}));
  const result=nativeHttpFailureSummary({status:403,body}),text=JSON.stringify(result);
  for(const value of [secret,jwt,key,'SHORTTESTSECRET','user:password'])assert.ok(!text.includes(value));
  assert.ok(result.publicError.message.includes('[redacted]'));
});
test('non-JSON, oversized and unknown diagnostic fields retain only response hash and size',()=>{
  for(const body of [Buffer.from('raw private body'),Buffer.alloc(16385,120),Buffer.from('{"unreviewed":"payload"}')]){
    const result=nativeHttpFailureSummary({status:500,body});
    assert.deepEqual(Object.keys(result).sort(),['responseBytes','responseSha256','status']);
  }
  assert.throws(()=>nativeHttpFailureSummary({status:500,body:'not a buffer'}));
});
const fixedNow=new Date('2026-12-13T12:01:00.000Z');
const options=()=>({evidenceKind:'synthetic-native',candidate:'2205f33d080581bea019728b64e63358b2a769f3',
  operationId:'synthetic-native-unit',targetContainerId:h(1),postgresSystemId:'123456789',
  brandBody:Buffer.from('SYNTHETIC-UNIT-BUFFER-NOT-MEDIA-PROOF'),brandContentType:'video/webm',
  ownerAuthorizationSha256:h(2),independentReviewSha256:h(3),targetBindingSha256:h(4),
  isolationSha256:h(5),migrationManifestSha256:h(6),programClosureSha256:h(7),
  notBefore:'2026-12-13T12:00:00.000Z',dispatchBefore:'2026-12-13T12:25:00.000Z',expiresAt:'2026-12-13T12:30:00.000Z',
  isolationVerified:true,resourceLimitsVerified:true,operatorReference:'synthetic-root',reviewerReference:'synthetic-peer'});

function mockAdapters(overrides={}) {
  const calls=[];
  const adapter={calls,now:()=>fixedNow,
    sql:async(text,user)=>{
      calls.push({kind:'sql',text,user});
      if(text.includes("jsonb_build_object('systemId'"))return JSON.stringify({systemId:'123456789',database:'postgres',lineage:'baseline-v1',count:55,head:'20261211234322',replicationRole:'origin'});
      if(text.includes('select count(*) from pg_trigger'))return '0';
      if([NATIVE_TRIGGER_FINGERPRINT_SQL,NATIVE_HISTORY_FINGERPRINT_SQL,NATIVE_CONSTRAINT_FINGERPRINT_SQL,NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL].includes(text)||text.includes('with protected_rows'))return h(8);
      if(text.includes("set_config('forge.h444_native_positive_write'")){
        const sentinel=text.includes('SYNTHETIC native positive observation sentinel');
        return JSON.stringify({schema:'forge.h444-er1-native-positive-write.v1',label:'observer-selfcheck',outcome:sentinel?'ROLLED_BACK_ERROR':'EXECUTED_CONSTRAINTS_CHECKED',
          ...(sentinel?{sqlState:'23514',messageSha256:createHash('sha256').update('SYNTHETIC native positive observation sentinel').digest('hex')}:{} )});
      }
      if(text==='select count(*) from tongs.storage_recovery_generations;')return '0';
      if(text.includes('insert into auth.users'))return '';
      throw new Error('UNIT_UNEXPECTED_SQL');
    },
    http:async(relative,settings)=>{calls.push({kind:'http',relative,settings});throw new Error('UNIT_PROVIDER_RESPONSE_LOST');},
    nativeProbe:async()=>{calls.push({kind:'probe'});throw new Error('UNIT_NATIVE_PROBE_MUST_NOT_RUN');},
    journal:async()=>{calls.push({kind:'journal'});throw new Error('UNIT_JOURNAL_MUST_NOT_RUN');},
    ...overrides};
  return adapter;
}

test('execution module has no filesystem/process/network or authentic-input implementation',()=>{
  const source=readFileSync('scripts/lib/h444-er1-native-execution.mjs','utf8');
  const imports=[...source.matchAll(/^import .* from ['"]([^'"]+)['"];$/gm)].map(m=>m[1]);
  assert.deepEqual(imports,['node:assert/strict','node:crypto','./h444-er1-native-cases.mjs','./h444-er1-native-luna-fixture.mjs']);
  assert.doesNotMatch(source,/\b(?:fetch|spawn|execFile|readFile|writeFile|decrypt|require)\s*\(|\bprocess\.env\b/);
});

test('invalid candidate, authentic kind, missing isolation or self-review reject before every adapter',async()=>{
  for(const change of [{candidate:'a'.repeat(40)},{evidenceKind:'authentic'},{isolationVerified:false},
    {resourceLimitsVerified:false},{reviewerReference:'synthetic-root'},{targetContainerId:'not-an-id'}]) {
    const adapters=mockAdapters(),result=await exerciseSyntheticRecoveryNative(adapters,{...options(),...change});
    assert.equal(result.status,'HOLD');assert.equal(result.authenticRestoration,false);assert.equal(result.certified,false);
    assert.equal(adapters.calls.length,0);
  }
});

test('dispatch cutoff preserves cleanup reserve and cannot be extended to full expiration',async()=>{
  for(const change of [{dispatchBefore:'2026-12-13T12:30:00Z'},{expiresAt:'2026-12-13T12:31:00Z'},
    {dispatchBefore:'2026-12-13T11:59:59Z'}]) {
    const adapters=mockAdapters(),result=await exerciseSyntheticRecoveryNative(adapters,{...options(),...change});
    assert.equal(result.status,'HOLD');assert.equal(adapters.calls.length,0);
  }
  const adapters=mockAdapters({now:()=>new Date('2026-12-13T12:25:00Z')});
  const result=await exerciseSyntheticRecoveryNative(adapters,options());
  assert.equal(result.status,'HOLD');assert.match(result.reason,/native_dispatch_window_closed/);assert.equal(adapters.calls.length,0);
});

test('durable journal and native probe adapters are mandatory before source fixture work',async()=>{
  for(const field of ['journal','nativeProbe']){
    const adapters=mockAdapters();delete adapters[field];
    const result=await exerciseSyntheticRecoveryNative(adapters,options());
    assert.equal(result.status,'HOLD');assert.match(result.reason,new RegExp(field));assert.equal(adapters.calls.length,0);
  }
});

test('actual PostgreSQL identity mismatch holds before mutation or HTTP',async()=>{
  const adapters=mockAdapters({sql:async()=>JSON.stringify({systemId:'wrong',database:'postgres',lineage:'baseline-v1',count:55,head:'20261211234322',replicationRole:'origin'})});
  const result=await exerciseSyntheticRecoveryNative(adapters,options());
  assert.equal(result.status,'HOLD');assert.match(result.reason,/actual_native_target_changed/);assert.equal(result.providerAttempts,0);
});

test('unreviewed ALWAYS/REPLICA construction trigger holds before fixture mutations',async()=>{
  const adapters=mockAdapters(),original=adapters.sql;
  adapters.sql=async(text,user)=>text.includes('select count(*) from pg_trigger')?'1':original(text,user);
  const result=await exerciseSyntheticRecoveryNative(adapters,options());
  assert.equal(result.status,'HOLD');assert.match(result.reason,/ALWAYS_REPLICA/);
  assert.ok(!adapters.calls.some(call=>call.kind==='http'||call.text?.includes('insert into auth.users')));
});

test('unverified diagnostic selfcheck cannot reach identity construction or provider requests',async()=>{
  const adapters=mockAdapters(),original=adapters.sql;
  adapters.sql=async(text,user)=>text.includes("set_config('forge.h444_native_positive_write'")&&text.includes('SYNTHETIC native positive observation sentinel')?
    JSON.stringify({schema:'forge.h444-er1-native-positive-write.v1',label:'observer-selfcheck',outcome:'ROLLED_BACK_ERROR',sqlState:'23514',messageSha256:h(1)}):original(text,user);
  const result=await exerciseSyntheticRecoveryNative(adapters,options());
  assert.equal(result.status,'HOLD');assert.match(result.reason,/actual_observer_sentinel_hash/);
  assert.ok(!adapters.calls.some(call=>call.kind==='http'||call.text?.includes('insert into auth.users')));
});

test('a lost provider response records HOLD and is not retried or called restoration',async()=>{
  const adapters=mockAdapters(),result=await exerciseSyntheticRecoveryNative(adapters,options());
  assert.equal(result.status,'HOLD');assert.equal(result.phase,'provider-metadata-canary');
  assert.equal(result.providerAttempts,1);assert.equal(result.automaticRetries,0);
  assert.equal(result.authenticRestoration,false);assert.equal(result.certified,false);
  assert.equal(adapters.calls.filter(call=>call.kind==='http').length,1);
  assert.ok(adapters.calls.some(call=>call.text?.includes('insert into auth.users')),'canonical synthetic identities precede provider capability test');
  assert.ok(!adapters.calls.some(call=>['probe','journal'].includes(call.kind)));
});

test('HTTP500 and malformed/base64 adapter payload cannot be counted as successful capability',async()=>{
  for(const response of [{status:500,body:Buffer.from('{"error":"server crashed"}'),headers:{}},
    {status:200,body:'BASE64_IS_NOT_A_BUFFER',headers:{}}]){
    const adapters=mockAdapters({http:async()=>response}),result=await exerciseSyntheticRecoveryNative(adapters,options());
    assert.equal(result.status,'HOLD');assert.equal(result.providerAttempts,1);
    assert.ok(!result.evidence.some(row=>row.name==='actual-provider-metadata-shape'));
  }
});

test('clock crossing after an adapter finishes holds rather than dispatching another operation',async()=>{
  let time=fixedNow;
  const adapters=mockAdapters({now:()=>time});const original=adapters.sql;
  adapters.sql=async(text,user)=>{const value=await original(text,user);time=new Date('2026-12-13T12:25:00Z');return value;};
  const result=await exerciseSyntheticRecoveryNative(adapters,options());
  assert.equal(result.status,'HOLD');assert.match(result.reason,/window_closed/);assert.equal(adapters.calls.length,1);
});

test('synthetic IDs are deterministic and can never contain injected SQL/path text',()=>{
  const first=makeSyntheticNativeExecutionIds('synthetic-test'),second=makeSyntheticNativeExecutionIds('synthetic-test');
  assert.deepEqual(first,second);assert.equal(new Set(Object.values(first)).size,Object.values(first).length);
  for(const value of Object.values(first))assert.match(value,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  assert.throws(()=>makeSyntheticNativeExecutionIds("bad'; delete all"),/synthetic_operation/);
});

test('construction is explicitly synthetic, transactional, restores triggers and read-validates all FKs',()=>{
  const op='unit-native-seed',ids=makeSyntheticNativeExecutionIds(op);
  const fixture=makeSyntheticNativeBodies({workspaceId:ids.workspace,workpieceId:ids.workpiece,brandBody:Buffer.from('FAKE-UNIT-ONLY')});
  const canary=Buffer.from('unit canary'),sample={size:canary.length,eTag:'"'+createHash('md5').update(canary).digest('hex')+'"',mimetype:'application/octet-stream',lastModified:'2026-12-13T12:01:00Z',cacheControl:'max-age=3600'};
  const built=buildSyntheticNativeConstruction({operationId:op,bodies:fixture.bodies,metadataSample:sample,metadataSampleBody:canary,brandContentType:'video/webm'});
  assert.equal(built.rows.length,475);assert.equal(built.rows.reduce((sum,row)=>sum+row.bytes.length,0),447475);
  assert.equal(built.constructionIsAdmissionProof,false);assert.match(built.originalBodyDelivery,/UNDISCHARGED/);
  assert.match(built.sql,/set local session_replication_role='replica'/);assert.match(built.sql,/set local session_replication_role='origin'/);
  assert.ok(built.sql.indexOf("session_replication_role='origin'")<built.sql.indexOf('do $native_fk$'));
  assert.doesNotMatch(built.sql,/create table|create schema|disable trigger|alter.*convalidated|insert into supabase_migrations|insert into forge_meta/i);
  assert.match(VERIFY_NATIVE_FOREIGN_KEYS_SQL,/confmatchtype/);assert.match(VERIFY_NATIVE_FOREIGN_KEYS_SQL,/not exists/);
  assert.doesNotMatch(VERIFY_NATIVE_FOREIGN_KEYS_SQL,/alter\s+table|validate constraint/i);
  assert.equal(built.rows[1].disposition,'historical-approved');assert.equal(built.rows[11].disposition,'unresolved');
  assert.equal(built.rows[0].userMetadata,null);assert.deepEqual(built.rows[1].userMetadata,{});
  assert.deepEqual(built.rows[2].userMetadata,{synthetic_metadata:{preserved:true,index:2}});
  assert.match(built.sql,/metadata,user_metadata,version/);
});

test('identity seeding has no financial activation and full construction can omit only those exact identities',()=>{
  const op='unit-seed',identity=buildSyntheticNativeIdentitySeed(op);
  assert.equal(identity.constructionIsAdmissionProof,false);
  assert.doesNotMatch(identity.sql,/pricing|subscription|credit|financial_runtime|rollout|provider|insert into supabase_migrations/i);
  assert.match(identity.sql,/insert into tongs\.episodes/);assert.match(identity.sql,/native_fk/);
});

test('failed source admission or post-claim query preserves both actual claims before stopping',async()=>{
  for(const scenario of [0,2,'post-query-fault','uncommitted-single']){
    const acquiredCount=typeof scenario==='number'?scenario:1;
    const canary=Buffer.from('SYNTHETIC ER1 metadata capability fixture');
    const sample={size:canary.length,eTag:'"'+createHash('md5').update(canary).digest('hex')+'"',mimetype:'application/octet-stream'};
    const claims=[11,12].map((backendPid,index)=>({backendPid,claim:{acquired:index<acquiredCount}}));
    const snapshots=[];
    let sourceCalls=0,probeCalls=0,journalCalls=0;
    const base=mockAdapters(),adapters={...base,
      sql:async(text,user)=>{
        if(text.includes("jsonb_build_object('transactionIsolation'")){
          if(sourceCalls&&scenario==='post-query-fault')throw Error('UNIT_POST_CLAIM_QUERY_FAILED');
          const committed=sourceCalls&&scenario!=='uncommitted-single'?acquiredCount:0;
          const observation={transactionIsolation:'read committed',nativeGate:{id:true},nativeLeaseCount:committed,brandLeaseCount:committed,nativeLeases:[],brandLeases:[],revision:{state:'pending'},workspace:{}};
          snapshots.push(observation);return JSON.stringify(observation);
        }
        if(text.startsWith('select metadata from storage.objects'))return JSON.stringify(sample);
        if(text.startsWith('select count(*) from storage.objects'))return '0';
        if(text.includes('select tongs.observe_storage_'))return JSON.stringify({id:'ee444000-0000-4000-8000-000000000001',manifest_sha256:h(8)});
        if(text.includes('select tongs._storage_quarantine_identity'))return '{}';
        if(text.startsWith('update tongs.workspaces')||text.includes('insert into storage.objects')||text.includes('insert into tongs.storage_historical_retirements')||text.startsWith('do $native_fk$')||text.includes('approve_storage_')||text.includes('revoke_storage_')||text.includes("storage.allow_delete_query='true'"))return '';
        return base.sql(text,user);
      },
      http:async()=>({status:200,body:Buffer.from('{}')}),
      concurrentSql:async()=>{sourceCalls++;return {outputs:claims.map(row=>JSON.stringify(row)),proof:{overlapVerified:true,observerSource:'pg_stat_activity',waitingBackendPids:[11,12],barrierReceiptSha256:h(9)}};},
      nativeProbe:async()=>{probeCalls++;throw Error('probe after failed claim');},
      journal:async()=>{journalCalls++;throw Error('journal after failed claim');}};
    const result=await exerciseSyntheticRecoveryNative(adapters,options());
    assert.equal(result.reason,scenario==='post-query-fault'?'UNIT_POST_CLAIM_QUERY_FAILED':scenario==='uncommitted-single'?'source_claim_must_commit_one_native_lease':'canonical_source_inspection_concurrency');
    assert.equal(sourceCalls,1);assert.equal(snapshots.length,scenario==='post-query-fault'?1:2);
    assert.deepEqual(result.evidence.find(row=>row.name==='actual-source-claim-preconditions').observation,snapshots[0]);
    const retained=result.evidence.find(row=>row.name==='actual-source-claim-pair-before-assertion');
    assert.deepEqual(retained.claims,claims);
    const postState=result.evidence.find(row=>row.name==='actual-source-claim-post-state');
    if(scenario==='post-query-fault')assert.equal(postState,undefined);
    else assert.deepEqual(postState.observation,snapshots[1]);
    assert.equal(retained.overlapProven,true);assert.equal(probeCalls,0);assert.equal(journalCalls,0);
    assert.equal(result.providerAttempts,2);assert.equal(result.certified,false);
  }
});

test('unsupported provider metadata is held instead of normalizing an arbitrary ETag',()=>{
  const op='unit-meta',ids=makeSyntheticNativeExecutionIds(op),fixture=makeSyntheticNativeBodies({workspaceId:ids.workspace,workpieceId:ids.workpiece});
  assert.throws(()=>buildSyntheticNativeConstruction({operationId:op,bodies:fixture.bodies,metadataSample:{size:1,eTag:'unexplained'},metadataSampleBody:Buffer.from('x'),brandContentType:'video/webm'}),/unsupported_provider_ETag_shape/);
});

test('finite capacity uses canonical Test subscription and receipt paths with no direct balances or activation',()=>{
  const seed=buildFiniteSyntheticCapacitySeed('unit-finite-capacity',{environmentProfile:'canonical-baseline-test-seed-v1'});
  assert.equal(seed.fixtureOnly,true);assert.equal(seed.expectedBytes,5*1024**3);
  assert.equal(seed.environmentSeeded,false);assert.equal(seed.environmentProfile,'canonical-baseline-test-seed-v1');
  assert.match(seed.sql,/environment profile or prior subscription, receipt or journal differs/);
  assert.match(seed.sql,/financial_runtime_environment_revisions/);
  assert.match(seed.sql,/Development and beta use Stripe Test through the canonical financial path[.]/);
  assert.match(seed.sql,/revision=1 and financial_environment='test'/);assert.match(seed.sql,/actor_id is null/);
  assert.match(seed.sql,/upsert_billing_subscription/);assert.match(seed.sql,/record_subscription_cycle_receipt/);
  assert.match(seed.sql,/null,false,'subscription','creator'/);
  assert.doesNotMatch(seed.sql,/insert into tongs\.(?:financial_runtime_environment_revisions|accounting_journal_events|credits|balances)|(?:update|delete from) tongs\.financial_runtime_environment_revisions|update.*activation|set.*enabled|https?:|session_replication_role/i);
});

test('canonical capacity seed reuses exact existing Test row and rejects Live, additional or mutated authority',()=>{
  const row={revision:1,financialEnvironment:'test',reason:'Development and beta use Stripe Test through the canonical financial path.',actorId:null};
  assert.equal(validateNativeCapacityEnvironment([row],'canonical-baseline-test-seed-v1').canonicalSeedReused,true);
  for(const rows of [[],[row,row],[{...row,revision:2}],[{...row,financialEnvironment:'live'}],[{...row,reason:'different'}],[{...row,actorId:'actor'}]]){
    assert.throws(()=>validateNativeCapacityEnvironment(rows,'canonical-baseline-test-seed-v1'),/predecessor_changed/);
  }
  assert.throws(()=>buildFiniteSyntheticCapacitySeed('unit-finite-capacity'),/explicit_synthetic_capacity_environment_profile/);
});

test('empty synthetic environment variant is explicit and cannot overwrite the canonical seed',()=>{
  const seed=buildFiniteSyntheticCapacitySeed('unit-empty-capacity',{environmentProfile:'empty-synthetic-environment-v1'});
  assert.equal(seed.environmentSeeded,true);assert.match(seed.sql,/if exists\(select 1 from tongs.financial_runtime_environment_revisions\)/);
  assert.match(seed.sql,/insert into tongs.financial_runtime_environment_revisions/);
  assert.doesNotMatch(seed.sql,/update tongs.financial_runtime_environment_revisions|delete from tongs.financial_runtime_environment_revisions/i);
  assert.equal(validateNativeCapacityEnvironment([],'empty-synthetic-environment-v1').canonicalSeedReused,false);
  assert.throws(()=>validateNativeCapacityEnvironment([{revision:1}],'empty-synthetic-environment-v1'),/predecessor_changed/);
});

test('finite-capacity dispatch requires explicitly reviewed environment profile before any adapter',async()=>{
  const adapters=mockAdapters();
  const result=await exerciseSyntheticRecoveryNative(adapters,{...options(),finiteCapacityFixtureReviewed:true});
  assert.equal(result.status,'HOLD');assert.match(result.reason,/explicit_synthetic_capacity_environment_profile/);assert.equal(adapters.calls.length,0);
});

test('capacity fixture keeps all canonical guards and only catches PF001 for real two-worker evidence',()=>{
  const ids=makeSyntheticNativeExecutionIds('unit-capacity-race');
  const race=buildSyntheticNativeRaceFixture('unit-capacity-race',ids.workpiece,100,1000);
  assert.equal(race.fillerBytes,882);assert.equal(race.bodyDeliveryProof,false);
  assert.match(race.install,/security invoker set search_path=pg_catalog/);
  assert.equal((race.install.match(/exception when sqlstate 'PF001'/g)??[]).length,2);
  assert.match(race.install,/set constraints all immediate/);
  for(const worker of race.workers)assert.doesNotMatch(worker.sql,/\b(?:begin|commit|rollback)\b/i);
  assert.doesNotMatch(race.setup+race.install,/disable trigger|session_replication_role|create table|grant execute|when others/i);
  assert.equal((race.cleanup.match(/drop function/g)??[]).length,2);
  assert.throws(()=>buildSyntheticNativeRaceFixture('unit-capacity-race',ids.workpiece,990,1000),/capacity/);
});

test('manifest race arranges a separate canonical publication and catches only stale PF003',()=>{
  const ids=makeSyntheticNativeExecutionIds('unit-manifest-race');
  const race=buildSyntheticNativeManifestRace('unit-manifest-race',ids.workspace,ids.actor);
  assert.equal(race.bodyDeliveryProof,false);assert.notEqual(race.workpiece,ids.workpiece);
  assert.match(race.setup,/forge.manifest-cas.v1/);assert.match(race.setup,/"expected_version":null/);
  assert.equal((race.install.match(/exception when sqlstate 'PF003'/g)??[]).length,2);
  assert.match(race.install,/SYNTHETIC-MANIFEST-CAS-INITIAL/);
  assert.doesNotMatch(race.setup+race.install,/insert into tongs\.workpiece_manifest_publications|disable trigger|session_replication_role|when others/i);
  for(const worker of race.workers)assert.doesNotMatch(worker.sql,/\b(?:begin|commit|rollback)\b/i);
  assert.doesNotMatch(race.cleanup,/delete from tongs\.workpiece_manifest_publications/);
});

test('lost-response scenario requires actual discard and durable HOLD adapters before dispatch',async()=>{
  for(const missing of ['discardActualResponse','holdJournal']){
    const adapters=mockAdapters({discardActualResponse:async()=>{},holdJournal:async()=>{}});delete adapters[missing];
    const result=await exerciseSyntheticRecoveryNative(adapters,{...options(),scenario:'lost-response'});
    assert.equal(result.status,'HOLD');assert.match(result.reason,new RegExp(missing));assert.equal(adapters.calls.length,0);
  }
  const source=readFileSync('scripts/lib/h444-er1-native-execution.mjs','utf8');
  const branch=source.slice(source.indexOf("if(options.scenario==='lost-response'){"),source.indexOf('const response=await http(objectPath(row.key)',source.indexOf("if(options.scenario==='lost-response'){")));
  assert.match(branch,/AMBIGUOUS_OUTCOME/);assert.match(branch,/EXTERNAL_DURABLE_HOLD_WITH_TARGET_DESTRUCTION_REQUIRED/);
  assert.match(branch,/databasePhaseUncancelled:true/);assert.match(branch,/automaticRetries:0/);
  assert.doesNotMatch(branch,/await sql\(|await http\(/);
});
