// Composition for reviewed synthetic fixtures only. Caller owns resources,
// durable private evidence, independent reviews and final exact-ID destruction.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNativeSqlTransport} from './h444-er1-native-sql-transport.mjs';
import {prepareSyntheticNativeMedia} from './h444-er1-native-media-adapter.mjs';
import {exerciseSyntheticRecoveryNative,makeSyntheticNativeExecutionIds,buildFiniteSyntheticCapacitySeed} from './h444-er1-native-execution.mjs';
import {NATIVE_FIXTURE_CANDIDATE} from './h444-er1-native-fixture.mjs';
import {runNativePhaseNegatives} from './h444-er1-native-phase-negatives.mjs';
import {NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL} from './h444-er1-native-luna-fixture.mjs';
import {buildNativeProbeDiagnostic} from './h444-er1-native-probe-diagnostic.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');

export async function runSyntheticNativeControls(context) {
  const {plan,sourceReviewSha256,programClosure,mediaContainerId,docker,guard,http,
    processEnvironment,freshMediaToken,createEvidence,readReview,emit,scenario='controls',probeDiagnosticsOnly=false}=context;
  assert.equal(plan?.evidenceKind,'synthetic-native-fixture-only');
  assert.equal(plan.candidate,NATIVE_FIXTURE_CANDIDATE);
  assert.equal(plan?.controls?.authenticInput,false);assert.equal(plan?.controls?.authenticRestoration,false);
  assert.ok(['controls','lost-response'].includes(scenario));
  assert.equal(typeof probeDiagnosticsOnly,'boolean');
  if(probeDiagnosticsOnly)assert.equal(scenario,'controls');
  for(const digest of [sourceReviewSha256,context.planSha256,context.custodyRecordSha256,context.migrationManifestSha256])assert.match(digest??'',/^[a-f0-9]{64}$/);
  for(const callback of [docker,guard,http,createEvidence,readReview,emit])assert.equal(typeof callback,'function');
  const attemptId=plan.attempt.attemptId,closureSha=sha(JSON.stringify(programClosure));
  const transport=createNativeSqlTransport({containerId:plan.target.containerId,operationId:plan.operationId,
    notBefore:plan.window.notBefore,dispatchBefore:plan.window.dispatchBefore,expiresAt:plan.window.expiresAt,
    guard,env:processEnvironment});
  const observations=[];
  try {
    guard();
    const media=await prepareSyntheticNativeMedia({docker,guard,containerId:mediaContainerId,
      operationId:plan.operationId,freshServiceToken:freshMediaToken,dispatchBefore:plan.window.dispatchBefore});
    createEvidence('media-generation-'+attemptId+'.json',{generationProof:media.generationProof,startup:media.startup});
    emit('SYNTHETIC_NATIVE_MEDIA_READY');
    const custodyAuthorization=createEvidence('native-authorization-binding-'+attemptId+'.json',{
      schema:'forge.h444-er1-native-authorization-binding.v1',candidate:plan.candidate,
      ownerReference:'owner-20261213-h444-er1-native-proof-stage',
      scope:'Synthetic native proof only; no authentic restoration, hosted access, spending, activation, deployment or certification PASS',
      approvedSourceReviewSha256:sourceReviewSha256,operationId:plan.operationId,
      custodyRecordSha256:context.custodyRecordSha256,cryptographicOwnerSignature:false});
    const journal=async entry=>{
      guard();
      createEvidence('intent-review-request-'+attemptId+'.json',{
        schema:'forge.h444-er1-native-intent-review-request.v1',attemptId,
        sourceReviewSha256,entry,window:plan.window,scenario});
      emit('WAITING_INDEPENDENT_CLOSED_INTENT_REVIEW');
      let review;
      while(!(review=readReview('intent-review-'+attemptId+'.json'))){guard();await new Promise(resolve=>setTimeout(resolve,100));}
      guard();const value=review.value;
      assert.equal(value.schema,'forge.h444-er1-native-intent-review.v1');
      assert.equal(value.reviewer,'independent-native-reviewer');
      assert.equal(value.verdict,'APPROVED_SYNTHETIC_ONLY');assert.equal(value.attemptId,attemptId);
      assert.equal(value.scenario,scenario,'reviewed_intent_scenario_changed');
      assert.equal(value.sourceReviewSha256,sourceReviewSha256);
      for(const field of ['operationId','targetContainerId','postgresSystemId','runId','closedIntentInventorySha256','programClosureSha256'])
        assert.equal(value[field],entry[field],'observed_intent_review_changed_'+field);
      const result=createEvidence('closed-attempt-journal-'+attemptId+'.json',{
        schema:'forge.h444-er1-native-closed-attempt-journal.v1',entry,
        independentReviewSha256:review.sha256,maximumAttempts:1,automaticRetries:0,
        recordedBeforeFirstCandidate:true,scenario});
      return {sha256:result.sha256,durable:true,independentlyReviewed:true};
    };
    const adaptedHttp=async(path,settings)=>{
      guard();const response=await http(path,settings);guard();
      assert.ok(response&&typeof response.body==='string');
      const body=Buffer.from(response.body,'base64');assert.equal(body.toString('base64'),response.body);
      return {...response,body};
    };
    const ids=makeSyntheticNativeExecutionIds(plan.operationId);
    const phaseContext={fixtureOnly:true,candidate:plan.candidate,runId:ids.run,snapshotId:ids.snapshot,
      actorId:ids.actor,newOperationId:ids.newOperation,postgresSystemId:plan.target.systemIdentifier};
    let preparedChecked=false;
    let financialCheckpoint;
    const initialFinancial=String(await transport.sql(NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL)).trim();
    assert.match(initialFinancial,/^[a-f0-9]{64}$/,'initial_closed_financial_fingerprint_required');
    const finiteFixtureSql=buildFiniteSyntheticCapacitySeed(plan.operationId,{environmentProfile:'canonical-baseline-test-seed-v1'}).sql;
    const checkedSql=async(text,user)=>{
      const value=await transport.sql(text,user);
      if(text===finiteFixtureSql){
        assert.equal(financialCheckpoint,undefined,'finite_financial_fixture_may_not_replay');
        financialCheckpoint=String(await transport.sql(NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL)).trim();
        assert.match(financialCheckpoint,/^[a-f0-9]{64}$/,'post_fixture_closed_financial_fingerprint_required');
        createEvidence('full-financial-fixture-delta-'+attemptId+'.json',{relations:55,configurationRelations:['tongs.openai_text_route_policies'],
          preCapacityFixtureStateSha256:initialFinancial,postCapacityFixtureStateSha256:financialCheckpoint,
          syntheticSetupDelta:true,operationalFinancialActivation:false});
      }
      if(text.startsWith('insert into tongs.storage_recovery_candidate_intents(')){
        assert.equal(preparedChecked,false,'prepared_phase_may_not_replay');
        preparedChecked=true;
        const proof=await runNativePhaseNegatives({sql:transport.sql,context:phaseContext,phase:'prepared',guard});
        createEvidence('prepared-negative-proofs-'+attemptId+'.json',proof);observations.push(proof);
      }
      return value;
    };
    const captureProbeDiagnostics=async({runId,objectId,originalProbeSql})=>{
      guard();assert.equal(probeDiagnosticsOnly,true);assert.equal(runId,ids.run);
      const recipes=buildNativeProbeDiagnostic({operationId:plan.operationId,attemptId,runId,objectId,
        systemIdentifier:plan.target.systemIdentifier,planSha256:context.planSha256,
        ...Object.fromEntries(['notBefore','dispatchBefore','expiresAt'].map(key=>[key,plan.window[key]])),
        originalRollbackSql:originalProbeSql});
      const query=async(text,user='postgres')=>{
        guard();const raw=String(await transport.sql(text,user));guard();
        assert.ok(Buffer.byteLength(raw,'utf8')<=65536,'bounded_probe_diagnostic_result');
        return JSON.parse(raw.trim().split(/\r?\n/).at(-1));
      };
      await transport.sql(recipes.scopeSql);guard();
      const original=await query(recipes.originalCaptureSql,'supabase_storage_admin');
      createEvidence('probe-original-rejection-'+attemptId+'.json',{original,recipeSha256:recipes.originalProbeSqlSha256});
      const catalog=await query(recipes.catalogSql);
      assert.ok(Array.isArray(catalog)&&catalog.length<=64,'bounded_attribute_diagnostic');
      createEvidence('probe-generated-catalog-'+attemptId+'.json',{catalog});
      const prototypeBefore=await query(recipes.prototypeFingerprintSql);
      assert.equal(prototypeBefore.count,9);assert.match(prototypeBefore.sha256,/^[a-f0-9]{64}$/);
      let installed=false,before;
      try{
        await transport.sql(recipes.installSql);installed=true;guard();
        await transport.sql(recipes.scopeSql);guard();
        before=await query(recipes.beforeCaptureSql,'supabase_storage_admin');
        createEvidence('probe-before-context-'+attemptId+'.json',{before,functionName:recipes.functionName,triggerName:recipes.triggerName});
      }finally{if(installed){await transport.sql(recipes.cleanupSql);guard();}}
      const absence=await query(recipes.absenceSql),prototypeAfter=await query(recipes.prototypeFingerprintSql);
      assert.deepEqual(absence,{functions:0,triggers:0},'diagnostic_objects_must_be_absent');
      assert.deepEqual(prototypeAfter,prototypeBefore,'all_nine_prototype_functions_must_be_unchanged');
      assert.equal(before?.beforeContext?.schema,'forge.h444-er1-native-before-probe-diagnostic.v1');
      assert.equal(before.beforeContext.operationId,plan.operationId);assert.equal(before.beforeContext.runId,runId);
      assert.equal(before.beforeContext.objectId,objectId);
      const receipt=createEvidence('probe-diagnostic-'+attemptId+'.json',{
        schema:'forge.h444-er1-native-probe-diagnostic-result.v1',operationId:plan.operationId,runId,objectId,
        original,before,catalog,absence,prototypeBefore,prototypeAfter,
        originalProbeSqlSha256:recipes.originalProbeSqlSha256,originalUpdateSqlSha256:recipes.originalUpdateSqlSha256,
        prototypeFunctionsUnchanged:true,instrumentationRemoved:true,authenticInput:false,certified:false});
      return {evidenceKind:'synthetic-probe-diagnostic-only',receiptSha256:receipt.sha256,
        prototypeFunctionsUnchanged:true,instrumentationRemoved:true};
    };
    const result=await exerciseSyntheticRecoveryNative({sql:checkedSql,concurrentSql:transport.concurrentSql,
      http:adaptedHttp,nativeProbe:media.nativeProbe,journal,
      captureProbeDiagnostics,
      discardActualResponse:async(path,settings)=>{
        // Send exactly once. Never hand the response to the fixture executor.
        guard();const discarded=await http(path,settings);guard();
        assert.ok([200,201].includes(discarded.status),'lost_response_request_not_admitted');
        const receipt=createEvidence('discarded-response-'+attemptId+'.json',{
          schema:'forge.h444-er1-native-discarded-response.v1',operationId:plan.operationId,
          targetContainerId:plan.target.containerId,path,method:settings.method,
          bodySha256:sha(settings.body),bodyBytes:settings.body.length,requestCount:1,
          faultInjection:'accepted response withheld from executor',responseStatus:discarded.status,
          responseIntentionallyWithheld:true,automaticRetries:0});
        throw Object.assign(new Error('synthetic_provider_response_discarded'),{code:'AMBIGUOUS_OUTCOME',requestReceiptSha256:receipt.sha256});
      },holdJournal:async entry=>{
        guard();const receipt=createEvidence('external-HOLD-'+attemptId+'.json',entry);guard();
        return {sha256:receipt.sha256,durable:true};
      }},{evidenceKind:'synthetic-native',candidate:plan.candidate,operationId:plan.operationId,
      targetContainerId:plan.target.containerId,postgresSystemId:plan.target.systemIdentifier,
      brandBody:media.brandBody,brandContentType:media.contentType,scenario,probeDiagnosticsOnly,
      ownerAuthorizationSha256:custodyAuthorization.sha256,independentReviewSha256:sourceReviewSha256,
      targetBindingSha256:context.planSha256,isolationSha256:plan.preflight.isolationReceiptSha256,
      migrationManifestSha256:context.migrationManifestSha256,programClosureSha256:closureSha,
      ...plan.window,isolationVerified:true,resourceLimitsVerified:true,
      operatorReference:'root-native-operator',reviewerReference:'independent-native-reviewer',finiteCapacityFixtureReviewed:true,
      capacityEnvironmentProfile:'canonical-baseline-test-seed-v1'});
    const completedControls=scenario==='controls'&&result.reason==='AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED';
    const completedDiagnostic=scenario==='controls'&&probeDiagnosticsOnly&&result.reason==='SYNTHETIC_PROBE_DIAGNOSTIC_ONLY';
    if(completedControls||completedDiagnostic){
      assert.equal(preparedChecked,true,'prepared_native_proofs_required');
      assert.match(financialCheckpoint??'',/^[a-f0-9]{64}$/,'complete_financial_checkpoint_required');
      const finalFinancial=String(await transport.sql(NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL)).trim();
      createEvidence('full-financial-conservation-'+attemptId+'.json',{relations:55,configurationRelations:['tongs.openai_text_route_policies'],
        beforeRecoverySha256:financialCheckpoint,afterRecoverySha256:finalFinancial,unchanged:finalFinancial===financialCheckpoint});
      assert.equal(finalFinancial,financialCheckpoint,'all55_financial_authority_relations_and_inactive_route_must_be_conserved');
      if(completedControls){
        const proof=await runNativePhaseNegatives({sql:transport.sql,context:phaseContext,phase:'sealed',guard});
        createEvidence('sealed-negative-proofs-'+attemptId+'.json',proof);observations.push(proof);
      }
    }
    createEvidence('native-controls-'+attemptId+'.json',{result,mediaReceipts:media.receipts,
      note:'Native fixture observations only. No authentic recovery or certification PASS.'});
    observations.push({name:'synthetic-native-controls',result});
    return observations;
  } finally {await transport.close();}
}
