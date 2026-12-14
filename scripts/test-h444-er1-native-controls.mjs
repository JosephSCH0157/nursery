import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NATIVE_FIXTURE_CANDIDATE} from './lib/h444-er1-native-fixture.mjs';
import {buildNativeProbeDiagnostic} from './lib/h444-er1-native-probe-diagnostic.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const h=n=>String(n).repeat(64),uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const fullFinancialSql='UNIT_55_FINANCIAL_FINGERPRINT_SQL',finiteFixtureSql='UNIT_CANONICAL_FINITE_CAPACITY_FIXTURE_SQL';
let sequence=0;
// Replace only imported side-effect boundaries with private test doubles. The
// composition function itself is imported unchanged from its actual source.
// No production dependency-injection switch, process or container is involved.
async function load(boundaries){
  const key='__H444_CONTROLS_TEST_'+(++sequence);globalThis[key]=boundaries;
  let source=readFileSync('scripts/lib/h444-er1-native-controls.mjs','utf8');
  const bindings=[
    ["import {createNativeSqlTransport} from './h444-er1-native-sql-transport.mjs';",'createNativeSqlTransport'],
    ["import {prepareSyntheticNativeMedia} from './h444-er1-native-media-adapter.mjs';",'prepareSyntheticNativeMedia'],
    ["import {exerciseSyntheticRecoveryNative,makeSyntheticNativeExecutionIds,buildFiniteSyntheticCapacitySeed} from './h444-er1-native-execution.mjs';",'exerciseSyntheticRecoveryNative,makeSyntheticNativeExecutionIds,buildFiniteSyntheticCapacitySeed'],
    ["import {NATIVE_FIXTURE_CANDIDATE} from './h444-er1-native-fixture.mjs';",'NATIVE_FIXTURE_CANDIDATE'],
    ["import {runNativePhaseNegatives} from './h444-er1-native-phase-negatives.mjs';",'runNativePhaseNegatives'],
    ["import {NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL} from './h444-er1-native-luna-fixture.mjs';",'NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL'],
    ["import {buildNativeProbeDiagnostic} from './h444-er1-native-probe-diagnostic.mjs';",'buildNativeProbeDiagnostic'],
  ];
  for(const [needle,names]of bindings){assert.equal(source.split(needle).length,2,'reviewed import boundary changed');source=source.replace(needle,`const {${names}}=globalThis[${JSON.stringify(key)}];`);}
  try{return await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));}finally{delete globalThis[key];}
}
function fixture(changes={}){
  const calls=[],files=new Map();let captured,guardCount=0,financialCall=0;
  const ids={run:uuid(4),snapshot:uuid(5),actor:uuid(6),newOperation:uuid(7)};
  const entry={evidenceKind:'synthetic-native',operationId:uuid(1),targetContainerId:h(1),postgresSystemId:'123456',runId:ids.run,closedIntentInventorySha256:h(7),programClosureSha256:h(8)};
  const plan={evidenceKind:'synthetic-native-fixture-only',candidate:NATIVE_FIXTURE_CANDIDATE,operationId:uuid(1),controls:{authenticInput:false,authenticRestoration:false},attempt:{attemptId:uuid(2)},
    target:{containerId:h(1),systemIdentifier:'123456'},window:{notBefore:new Date(Date.now()-1000).toISOString(),dispatchBefore:new Date(Date.now()+600000).toISOString(),expiresAt:new Date(Date.now()+900000).toISOString()},preflight:{isolationReceiptSha256:h(2)}};
  const context={plan,sourceReviewSha256:h(3),planSha256:h(4),custodyRecordSha256:h(5),migrationManifestSha256:h(6),programClosure:[{path:'synthetic-unit-only',sha256:h(8)}],mediaContainerId:h(9),freshMediaToken:'a'.repeat(64),processEnvironment:{},
    docker:async()=>{throw Error('UNIT_DOCKER_MUST_NOT_RUN');},guard:()=>{guardCount++;calls.push('guard');if(changes.guard)changes.guard(guardCount);},
    http:async(path,settings)=>{calls.push({http:path,settings});return changes.http?changes.http(path,settings):{status:200,body:Buffer.from('SYNTHETIC UNIT BYTES').toString('base64')};},
    createEvidence:(name,value)=>{calls.push({evidence:name,value});if(changes.evidence)changes.evidence(name,value);assert.ok(!files.has(name),'create-only test evidence');files.set(name,value);return {sha256:sha(JSON.stringify(value))};},
    readReview:name=>{calls.push({review:name});const value={schema:'forge.h444-er1-native-intent-review.v1',reviewer:'independent-native-reviewer',verdict:'APPROVED_SYNTHETIC_ONLY',attemptId:plan.attempt.attemptId,sourceReviewSha256:h(3),scenario:context.scenario??'controls',...entry,...changes.review};return {value,sha256:h(9)};},
    emit:value=>calls.push({emit:value}),...changes.context};
  const boundaries={NATIVE_FIXTURE_CANDIDATE,NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL:fullFinancialSql,
    buildFiniteSyntheticCapacitySeed:(operationId,{environmentProfile}={})=>{assert.equal(operationId,plan.operationId);assert.equal(environmentProfile,'canonical-baseline-test-seed-v1','composition must preserve the normal migrated seed');calls.push({capacityEnvironmentProfile:environmentProfile});return {sql:finiteFixtureSql};},
    createNativeSqlTransport:options=>{calls.push({transport:options});return {sql:async(text,user)=>{calls.push({sql:text,user});if(changes.sql){const result=changes.sql(text,user);if(result!==undefined)return result;}if(text===fullFinancialSql)return changes.financial?.[financialCall++]??h(6);return 'UNIT_SQL';},concurrentSql:async()=>{throw Error('UNIT_CONCURRENT_SQL_MUST_NOT_RUN');},close:async()=>calls.push('closed')};},
    buildNativeProbeDiagnostic:options=>changes.diagnosticRecipe?changes.diagnosticRecipe(options):buildNativeProbeDiagnostic(options),
    prepareSyntheticNativeMedia:async options=>{calls.push({media:options});if(changes.media)throw Error(changes.media);return {brandBody:Buffer.from('UNIT SYNTHETIC MEDIA'),contentType:'video/mp4',nativeProbe:async()=>({certified:false}),generationProof:{fixtureOnly:true},startup:{pid:123},receipts:[]};},
    makeSyntheticNativeExecutionIds:()=>ids,
    runNativePhaseNegatives:async options=>{calls.push({phase:options.phase});if(changes.phase)throw Error(changes.phase);return {phase:options.phase,fixtureOnly:true,certified:false};},
    exerciseSyntheticRecoveryNative:async(adapters,options)=>{captured={adapters,options};calls.push('exercise');if(changes.exercise)return changes.exercise(adapters,options,{entry,calls,files});return {status:'HOLD',reason:'UNIT_SYNTHETIC_ONLY',certified:false,authenticRestoration:false};},
  };
  return {context,boundaries,calls,files,entry,captured:()=>captured};
}
async function execute(f){return (await load(f.boundaries)).runSyntheticNativeControls(f.context);}

function diagnosticFixture(failure=null){
  const keys=['scopeSql','originalCaptureSql','catalogSql','installSql','beforeCaptureSql','cleanupSql','prototypeFingerprintSql','absenceSql'];
  const recipes={...Object.fromEntries(keys.map(k=>[k,'UNIT_DIAG_'+k])),functionName:'_unit_diag',triggerName:'000_unit_diag',originalProbeSqlSha256:h(1),originalUpdateSqlSha256:h(2)};
  let fingerprints=0;
  return fixture({context:{probeDiagnosticsOnly:true},diagnosticRecipe:()=>recipes,
    financial:failure==='financial'?[h(1),h(2),h(3)]:[h(1),h(2),h(2)],
    sql:(text)=>{
      if(text===recipes.scopeSql||text===recipes.installSql||text===recipes.cleanupSql)return '';
      if(text===recipes.originalCaptureSql)return JSON.stringify({outcome:'UPDATE_REJECTED',sqlState:'PF002',message:'synthetic guard'});
      if(text===recipes.catalogSql)return '[]';
      if(text===recipes.beforeCaptureSql){if(failure==='capture')throw Error('UNIT_CAPTURE_ERROR');return JSON.stringify({beforeContext:{schema:'forge.h444-er1-native-before-probe-diagnostic.v1',operationId:uuid(1),runId:uuid(4),objectId:uuid(8)}});}
      if(text===recipes.absenceSql)return '{"functions":0,"triggers":0}';
      if(text===recipes.prototypeFingerprintSql)return JSON.stringify({count:9,sha256:failure==='prototype'&&fingerprints++?h(0):h(6)});
    },
    exercise:async adapters=>{
      if(failure!=='checkpoint')await adapters.sql(finiteFixtureSql);
      await adapters.sql('insert into tongs.storage_recovery_candidate_intents(EXACT_UNIT_ONLY)');
      const proof=await adapters.captureProbeDiagnostics({runId:uuid(4),objectId:uuid(8),originalProbeSql:'UNIT_ORIGINAL'});
      assert.equal(proof.evidenceKind,'synthetic-probe-diagnostic-only');
      return {status:'HOLD',reason:'SYNTHETIC_PROBE_DIAGNOSTIC_ONLY',authenticRestoration:false,certified:false};
    }});
}
test('diagnostic composition checks owner scope immediately before each invoker capture and verifies cleanup',async()=>{
  const f=diagnosticFixture();await execute(f);
  const calls=f.calls.filter(c=>c?.sql?.startsWith('UNIT_DIAG_'));
  assert.deepEqual(calls.map(c=>c.sql),['scopeSql','originalCaptureSql','catalogSql','prototypeFingerprintSql','installSql','scopeSql','beforeCaptureSql','cleanupSql','absenceSql','prototypeFingerprintSql'].map(k=>'UNIT_DIAG_'+k));
  for(const key of ['originalCaptureSql','beforeCaptureSql'])assert.equal(calls.find(c=>c.sql==='UNIT_DIAG_'+key).user,'supabase_storage_admin');
  assert.ok(f.files.has('probe-diagnostic-'+uuid(2)+'.json'));assert.equal(f.calls.at(-1),'closed');
  assert.equal(f.files.get('full-financial-conservation-'+uuid(2)+'.json').unchanged,true);
  assert.deepEqual(f.calls.filter(c=>c?.phase).map(c=>c.phase),['prepared']);
});

test('diagnostic completion conserves all55 financial relations and requires its fixture checkpoint',async()=>{
  for(const [failure,message]of[['financial','all55_financial_authority_relations_and_inactive_route_must_be_conserved'],['checkpoint','complete_financial_checkpoint_required']]){
    const f=diagnosticFixture(failure);await assert.rejects(execute(f),new RegExp(message));
    assert.equal(f.files.has('native-controls-'+uuid(2)+'.json'),false);
    assert.ok(!f.calls.some(c=>c?.phase==='sealed'));assert.equal(f.calls.at(-1),'closed');
  }
});
test('diagnostic capture failure still removes exact instrumentation and never records successful completion',async()=>{
  const f=diagnosticFixture('capture');await assert.rejects(execute(f),/UNIT_CAPTURE_ERROR/);
  assert.ok(f.calls.some(c=>c?.sql==='UNIT_DIAG_cleanupSql'));assert.equal(f.files.has('probe-diagnostic-'+uuid(2)+'.json'),false);
  assert.equal(f.calls.at(-1),'closed');
});
test('changed prototype fingerprint cannot be declared unchanged by diagnostic composition',async()=>{
  const f=diagnosticFixture('prototype');await assert.rejects(execute(f),/all_nine_prototype_functions_must_be_unchanged/);
  assert.ok(f.calls.some(c=>c?.sql==='UNIT_DIAG_cleanupSql'));assert.equal(f.files.has('probe-diagnostic-'+uuid(2)+'.json'),false);
  assert.equal(f.calls.at(-1),'closed');
});

test('invalid candidate/authentic scope fails before transport, media or evidence',async()=>{
  for(const change of [{candidate:'0'.repeat(40)},{evidenceKind:'authentic'},{controls:{authenticInput:true,authenticRestoration:false}},{controls:{authenticInput:false,authenticRestoration:true}}]){
    const f=fixture();Object.assign(f.context.plan,change);await assert.rejects(execute(f));assert.equal(f.calls.length,0);
  }
});
test('composition preserves owner/custody provenance and explicitly declines cryptographic signature/PASS',async()=>{
  const f=fixture(),result=await execute(f),binding=[...f.files].find(([name])=>name.startsWith('native-authorization-binding-'))[1];
  assert.equal(binding.cryptographicOwnerSignature,false);assert.equal(binding.approvedSourceReviewSha256,f.context.sourceReviewSha256);assert.equal(binding.custodyRecordSha256,f.context.custodyRecordSha256);
  assert.match(binding.scope,/no authentic restoration.*certification PASS/);assert.equal(f.captured().options.programClosureSha256,sha(JSON.stringify(f.context.programClosure)));
  assert.equal(f.captured().options.finiteCapacityFixtureReviewed,true);assert.equal(f.captured().options.capacityEnvironmentProfile,'canonical-baseline-test-seed-v1');assert.equal(f.captured().options.evidenceKind,'synthetic-native');assert.equal(result.at(-1).result.certified,false);assert.equal(f.calls.at(-1),'closed');
});
test('media, guard or durable-evidence failure closes transport before fixture execution',async()=>{
  for(const changes of [{media:'UNIT_MEDIA_FAILED'},{guard:()=>{throw Error('UNIT_ISOLATION_HOLD');}},{evidence:()=>{throw Error('UNIT_FSYNC_FAILED');}}]){
    const f=fixture(changes);await assert.rejects(execute(f));assert.ok(!f.calls.includes('exercise'));assert.equal(f.calls.at(-1),'closed');
  }
});
test('prepared negative hook follows the exact intent INSERT and precedes independent journal',async()=>{
  const f=fixture({exercise:async(adapters,options,{entry,calls})=>{
    await adapters.sql(finiteFixtureSql);
    await adapters.sql('insert into tongs.storage_recovery_candidate_intents(EXACT_UNIT_ONLY)');
    const journal=await adapters.journal(entry);calls.push('UNIT_FIRST_CANDIDATE_AFTER_JOURNAL');assert.equal(journal.durable,true);assert.equal(journal.independentlyReviewed,true);
    return {status:'HOLD',reason:'AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED',certified:false};
  }});const result=await execute(f);
  assert.deepEqual(f.calls.filter(row=>row?.phase).map(row=>row.phase),['prepared','sealed']);
  const phaseIndex=f.calls.findIndex(row=>row?.phase==='prepared'),requestIndex=f.calls.findIndex(row=>row?.evidence?.startsWith('intent-review-request-')),journalIndex=f.calls.findIndex(row=>row?.evidence?.startsWith('closed-attempt-journal-'));
  assert.ok(phaseIndex<requestIndex&&requestIndex<journalIndex&&journalIndex<f.calls.indexOf('UNIT_FIRST_CANDIDATE_AFTER_JOURNAL'));assert.equal(result.length,3);assert.equal(f.calls.at(-1),'closed');
});
test('all six observed-intent fields are matched before any durable attempt journal',async()=>{
  for(const field of ['operationId','targetContainerId','postgresSystemId','runId','closedIntentInventorySha256','programClosureSha256']){
    const f=fixture({review:{[field]:'CHANGED'},exercise:async(adapters,options,{entry})=>adapters.journal(entry)});
    await assert.rejects(execute(f),new RegExp('observed_intent_review_changed_'+field));assert.ok(![...f.files.keys()].some(name=>name.startsWith('closed-attempt-journal-')));assert.equal(f.calls.at(-1),'closed');
  }
});
test('wrong reviewer/source/verdict/attempt stops at the independent review boundary',async()=>{
  for(const review of [{reviewer:'operator'},{sourceReviewSha256:h(2)},{verdict:'PASS'},{attemptId:uuid(99)}]){
    const f=fixture({review,exercise:async(adapters,options,{entry})=>adapters.journal(entry)});await assert.rejects(execute(f));assert.ok(![...f.files.keys()].some(name=>name.startsWith('closed-attempt-journal-')));assert.equal(f.calls.at(-1),'closed');
  }
});
test('an independent approval for the other scenario cannot open the candidate attempt',async()=>{
  for(const scenario of ['controls','lost-response']){
    const f=fixture({context:{scenario},review:{scenario:scenario==='controls'?'lost-response':'controls'},exercise:async(adapters,options,{entry})=>adapters.journal(entry)});
    await assert.rejects(execute(f),/reviewed_intent_scenario_changed/);assert.ok(![...f.files.keys()].some(name=>name.startsWith('closed-attempt-journal-')));assert.equal(f.calls.at(-1),'closed');
  }
});
test('missing independent review stops when caller guard closes without creating an attempt',async()=>{
  const f=fixture({context:{readReview:()=>null},guard:n=>{if(n>=4)throw Error('UNIT_DISPATCH_CLOSED');},exercise:async(adapters,options,{entry})=>adapters.journal(entry)});
  await assert.rejects(execute(f),/UNIT_DISPATCH_CLOSED/);assert.ok(![...f.files.keys()].some(name=>name.startsWith('closed-attempt-journal-')));assert.equal(f.calls.at(-1),'closed');
});
test('attempt fsync failure prevents the first candidate dispatch',async()=>{
  const f=fixture({evidence:name=>{if(name.startsWith('closed-attempt-journal-'))throw Error('UNIT_ATTEMPT_FSYNC_FAILED');},exercise:async(adapters,options,{entry,calls})=>{await adapters.journal(entry);calls.push('UNIT_CANDIDATE_SENT');}});
  await assert.rejects(execute(f),/UNIT_ATTEMPT_FSYNC_FAILED/);assert.ok(!f.calls.includes('UNIT_CANDIDATE_SENT'));assert.equal(f.calls.at(-1),'closed');
});
test('prepared hook failure prevents journal and no prepared hook can masquerade as completed controls',async()=>{
  const failed=fixture({phase:'UNIT_PHASE_NEGATIVE_FAILED',exercise:async adapters=>adapters.sql('insert into tongs.storage_recovery_candidate_intents(EXACT_UNIT_ONLY)')});
  await assert.rejects(execute(failed),/UNIT_PHASE_NEGATIVE_FAILED/);assert.ok(![...failed.files.keys()].some(name=>name.startsWith('closed-attempt-journal-')));assert.equal(failed.calls.at(-1),'closed');
  const absent=fixture({exercise:async()=>({reason:'AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED'})});await assert.rejects(execute(absent),/prepared_native_proofs_required/);assert.equal(absent.calls.at(-1),'closed');
});
test('all55 financial relations record explicit setup delta and conserved recovery baseline',async()=>{
  const f=fixture({financial:[h(1),h(2),h(2)],exercise:async adapters=>{
    await adapters.sql(finiteFixtureSql);await adapters.sql('insert into tongs.storage_recovery_candidate_intents(EXACT_UNIT_ONLY)');
    return {status:'HOLD',reason:'AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED',certified:false};
  }});await execute(f);
  const delta=[...f.files].find(([name])=>name.startsWith('full-financial-fixture-delta-'))[1],conservation=[...f.files].find(([name])=>name.startsWith('full-financial-conservation-'))[1];
  assert.deepEqual(delta,{relations:55,configurationRelations:['tongs.openai_text_route_policies'],preCapacityFixtureStateSha256:h(1),postCapacityFixtureStateSha256:h(2),syntheticSetupDelta:true,operationalFinancialActivation:false});
  assert.deepEqual(conservation,{relations:55,configurationRelations:['tongs.openai_text_route_policies'],beforeRecoverySha256:h(2),afterRecoverySha256:h(2),unchanged:true});
  assert.equal(f.calls.filter(row=>row?.sql===fullFinancialSql).length,3);assert.equal(f.calls.at(-1),'closed');
});
test('full55 financial drift is recorded and prevents sealed proofs or completion evidence',async()=>{
  const f=fixture({financial:[h(1),h(2),h(3)],exercise:async adapters=>{
    await adapters.sql(finiteFixtureSql);await adapters.sql('insert into tongs.storage_recovery_candidate_intents(EXACT_UNIT_ONLY)');
    return {reason:'AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED'};
  }});await assert.rejects(execute(f),/all55_financial_authority_relations_and_inactive_route_must_be_conserved/);
  const conservation=[...f.files].find(([name])=>name.startsWith('full-financial-conservation-'))[1];assert.equal(conservation.unchanged,false);
  assert.ok(!f.calls.some(row=>row?.phase==='sealed'));assert.ok(![...f.files.keys()].some(name=>name.startsWith('native-controls-')));assert.equal(f.calls.at(-1),'closed');
});
test('missing canonical finite-fixture checkpoint cannot be called complete financial conservation',async()=>{
  const f=fixture({exercise:async adapters=>{await adapters.sql('insert into tongs.storage_recovery_candidate_intents(EXACT_UNIT_ONLY)');return {reason:'AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED'};}});
  await assert.rejects(execute(f),/complete_financial_checkpoint_required/);assert.equal(f.calls.at(-1),'closed');
});
test('ordinary HTTP adapter decodes only canonical base64 bytes',async()=>{
  const success=fixture({exercise:async adapters=>{const r=await adapters.http('/UNIT',{method:'GET'});assert.ok(Buffer.isBuffer(r.body));return {status:'HOLD',certified:false};}});await execute(success);
  for(const body of ['!!!not-base64',null]){
    const f=fixture({http:async()=>({status:200,body}),exercise:async adapters=>adapters.http('/UNIT',{method:'GET'})});await assert.rejects(execute(f));assert.equal(f.calls.at(-1),'closed');
  }
});
test('lost-response proof sends once, withholds accepted response, durably records HOLD and stops',async()=>{
  const bytes=Buffer.from('UNIT SYNTHETIC CANDIDATE');
  const f=fixture({context:{scenario:'lost-response'},exercise:async(adapters,options,{calls})=>{
    assert.equal(options.scenario,'lost-response');let ambiguity;try{await adapters.discardActualResponse('/UNIT',{method:'POST',body:bytes});}catch(error){ambiguity=error;}
    assert.equal(ambiguity.code,'AMBIGUOUS_OUTCOME');assert.match(ambiguity.requestReceiptSha256,/^[a-f0-9]{64}$/);
    const hold=await adapters.holdJournal({disposition:'EXTERNAL_DURABLE_HOLD_WITH_TARGET_DESTRUCTION_REQUIRED',automaticRetries:0,databasePhaseUncancelled:true});assert.equal(hold.durable,true);
    calls.push('UNIT_AMBIGUITY_HOLD_RECORDED');
    return {status:'HOLD',certified:false,authenticRestoration:false,databasePhaseUncancelled:true};
  }});await execute(f);assert.equal(f.calls.filter(row=>row?.http).length,1);assert.ok(!f.calls.some(row=>row?.phase==='sealed'));
  const discarded=[...f.files].find(([name])=>name.startsWith('discarded-response-'))[1];assert.equal(discarded.bodySha256,sha(bytes));assert.equal(discarded.requestCount,1);assert.equal(discarded.responseIntentionallyWithheld,true);assert.equal(discarded.automaticRetries,0);
  assert.ok([...f.files.keys()].some(name=>name.startsWith('external-HOLD-')));assert.equal(f.calls.at(-1),'closed');
  assert.ok(!f.calls.slice(f.calls.indexOf('UNIT_AMBIGUITY_HOLD_RECORDED')).some(row=>row?.sql),'no post-ambiguity financial SQL');
});
test('transport ambiguity or rejected response cannot be falsely labeled accepted-discard proof',async()=>{
  for(const http of [async()=>{throw Error('UNIT_TRANSPORT_AMBIGUITY');},async()=>({status:403,body:''})]){
    const f=fixture({context:{scenario:'lost-response'},http,exercise:async adapters=>adapters.discardActualResponse('/UNIT',{method:'POST',body:Buffer.from('UNIT')})});await assert.rejects(execute(f));
    assert.equal(f.calls.filter(row=>row?.http).length,1);assert.ok(![...f.files.keys()].some(name=>name.startsWith('discarded-response-')));assert.equal(f.calls.at(-1),'closed');
  }
});
