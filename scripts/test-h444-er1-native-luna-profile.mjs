// Pure compiler tests only. No SQL, resources or confidential evidence.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {NATIVE_FIXTURE_CANDIDATE,NATIVE_DRAFTS,NATIVE_IMAGE_PINS,nativePlanSha256,compileSyntheticNativeFixture} from './lib/h444-er1-native-fixture.mjs';
import {DISPOSITION_SUCCESSOR} from './lib/h444-er1-native-successor-fixture.mjs';
import {NATIVE_LUNA_PROFILE,NATIVE_LUNA_PROFILE_SCHEMA,compileSyntheticLunaProfileNativeFixture,
  compileSyntheticProviderLunaProfileNativeFixture,NATIVE_PROVIDER_SOURCE,NATIVE_PROVIDER_FUNCTIONS,
  compileSyntheticProviderCurrentLunaProfileNativeFixture,NATIVE_PROVIDER_CURRENT_SOURCE,NATIVE_PROVIDER_CURRENT_FUNCTIONS,
  compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture,NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE,NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS,
  compileSyntheticProviderCurrentTimingLunaProfileNativeFixture,NATIVE_PROVIDER_CURRENT_TIMING_SOURCE,
  compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture,NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE,NATIVE_PROVIDER_CURRENT_GENERATION_FUNCTIONS} from './lib/h444-er1-native-luna-profile.mjs';
import {NATIVE_INACTIVE_ROUTE_SOURCE} from './lib/h444-er1-native-inactive-route-fixture.mjs';

const h=n=>String(n).repeat(64),uuid=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const now=Date.parse('2026-12-13T12:01:00.000Z');
const originals=Object.fromEntries(NATIVE_DRAFTS.map(pin=>[pin.path,execFileSync('git',['show',NATIVE_FIXTURE_CANDIDATE+':'+pin.path],{maxBuffer:1024*1024,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}})]));
const files={...originals,[DISPOSITION_SUCCESSOR.path]:readFileSync(DISPOSITION_SUCCESSOR.path)};
const providerFiles={...files,[NATIVE_PROVIDER_SOURCE.path]:readFileSync(NATIVE_PROVIDER_SOURCE.path)};
const currentFiles={...files,[NATIVE_PROVIDER_CURRENT_SOURCE.path]:readFileSync(NATIVE_PROVIDER_CURRENT_SOURCE.path)};
const beforeFiles={...files,[NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE.path]:readFileSync(NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE.path)};
const timingFiles={...files,[NATIVE_PROVIDER_CURRENT_TIMING_SOURCE.path]:readFileSync(NATIVE_PROVIDER_CURRENT_TIMING_SOURCE.path)};
const generationFiles={...files,[NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE.path]:readFileSync(NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE.path)};

test('generation transport correction is explicit and retains all earlier source contracts',()=>{
  const {plan,expected}=fixture(),compiled=compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture(generationFiles,plan,expected,now);
  const prior=compileSyntheticProviderCurrentTimingLunaProfileNativeFixture(timingFiles,plan,expected,now);
  assert.equal(compiled.boundGenerationTransportSelectedExplicitly,true);assert.equal(compiled.certified,false);
  assert.deepEqual(compiled.draftManifest.slice(0,4),prior.draftManifest.slice(0,4));assert.deepEqual(compiled.draftManifest[4],NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE);
  assert.throws(()=>compileSyntheticProviderCurrentTimingLunaProfileNativeFixture(generationFiles,plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture(timingFiles,plan,expected,now),/five/);
  const raw=generationFiles[NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE.path].toString();
  assert.match(raw,/CURRENT GENERATION PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
  assert.doesNotMatch(compiled.sql,/CURRENT GENERATION PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
});

test('generation source substitutions and original dispatch-window violations remain forbidden',()=>{
  const {plan,expected}=fixture(),path=NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE.path;
  for(const bytes of[Buffer.concat([generationFiles[path],Buffer.from('\n')]),Buffer.from(generationFiles[path].toString().replace('template-metadata','unreviewed-policy'))])
    assert.throws(()=>compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture({...generationFiles,[path]:bytes},plan,expected,now),/provider_successor_(?:bytes|size)_changed/);
  assert.throws(()=>compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture({...generationFiles,...timingFiles},plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture(generationFiles,plan,expected,Date.parse(plan.window.dispatchBefore)),/dispatch_window_closed/);
});

test('eleven private generation-profile functions retain exact owner, volatility and deferred contracts',()=>{
  const {plan,expected}=fixture(),compiled=compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture(generationFiles,plan,expected,now);
  assert.equal(NATIVE_PROVIDER_CURRENT_GENERATION_FUNCTIONS.length,11);
  assert.deepEqual(NATIVE_PROVIDER_CURRENT_GENERATION_FUNCTIONS.slice(0,10),NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS);
  assert.equal(NATIVE_PROVIDER_CURRENT_GENERATION_FUNCTIONS.at(-1).volatility,'s');
  for(const f of NATIVE_PROVIDER_CURRENT_GENERATION_FUNCTIONS)assert.ok(compiled.sql.includes("'"+f.signature+"'"));
  assert.match(compiled.sql,/p.provolatile<>'s'/);assert.match(compiled.sql,/t.tgtype=17 AND t.tgdeferrable AND t.tginitdeferred/);
  assert.equal([...compiled.sql.matchAll(/^BEGIN;$/gm)].length,1);assert.equal([...compiled.sql.matchAll(/^COMMIT;$/gm)].length,1);
});

test('timing alternative explicitly preserves both canonical quarantine phases and earlier compilers',()=>{
  const {plan,expected}=fixture(),compiled=compileSyntheticProviderCurrentTimingLunaProfileNativeFixture(timingFiles,plan,expected,now);
  const prior=compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture(beforeFiles,plan,expected,now);
  assert.equal(compiled.strictAfterQuarantineSelectedExplicitly,true);assert.equal(compiled.certified,false);
  assert.deepEqual(compiled.draftManifest.slice(0,4),prior.draftManifest.slice(0,4));assert.deepEqual(compiled.draftManifest[4],NATIVE_PROVIDER_CURRENT_TIMING_SOURCE);
  assert.throws(()=>compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture(timingFiles,plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentTimingLunaProfileNativeFixture(beforeFiles,plan,expected,now),/five/);
  assert.match(compiled.sql,/tg_when='AFTER' and tg_op='UPDATE' and tongs\._storage_recovery_candidate_allowed\(old,new\)/);
  assert.match(compiled.sql,/tg_when='BEFORE' and tg_op='UPDATE' and tongs\._storage_recovery_before_update_allowed\(old,new\)/);
  assert.doesNotMatch(compiled.sql,/tg_when='AFTER'.*_storage_recovery_before_update_allowed/);
});

test('timing source pin and unchanged authority gates reject omission, substitution and expired dispatch',()=>{
  const {plan,expected}=fixture(),path=NATIVE_PROVIDER_CURRENT_TIMING_SOURCE.path;
  for(const bytes of [Buffer.concat([timingFiles[path],Buffer.from('\n')]),Buffer.from(timingFiles[path].toString().replace("tg_when='AFTER'","tg_when='BEFORE'"))])
    assert.throws(()=>compileSyntheticProviderCurrentTimingLunaProfileNativeFixture({...timingFiles,[path]:bytes},plan,expected,now),/provider_successor_(?:bytes|size)_changed/);
  assert.throws(()=>compileSyntheticProviderCurrentTimingLunaProfileNativeFixture({...timingFiles,...beforeFiles},plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentTimingLunaProfileNativeFixture(timingFiles,plan,expected,Date.parse(plan.window.dispatchBefore)),/dispatch_window_closed/);
});

test('timing compiler emits exact fenced body and all ten private contracts with strict deferred consumption',()=>{
  const {plan,expected}=fixture(),compiled=compileSyntheticProviderCurrentTimingLunaProfileNativeFixture(timingFiles,plan,expected,now);
  const raw=timingFiles[NATIVE_PROVIDER_CURRENT_TIMING_SOURCE.path].toString(),at=raw.indexOf('create function tongs._storage_recovery_current_provider_profile');
  assert.ok(compiled.sql.includes(raw.slice(at,raw.lastIndexOf('commit;\n'))));
  assert.equal([...compiled.sql.matchAll(/^BEGIN;$/gm)].length,1);assert.equal([...compiled.sql.matchAll(/^COMMIT;$/gm)].length,1);
  assert.match(raw,/raise exception 'H444-ER-1 CURRENT TIMING PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
  assert.doesNotMatch(compiled.sql,/raise exception 'H444-ER-1 CURRENT TIMING PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
  for(const f of NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS)assert.ok(compiled.sql.includes("'"+f.signature+"'"));
  assert.match(compiled.sql,/t.tgtype=17 AND t.tgdeferrable AND t.tginitdeferred/);
});

test('BEFORE-generated alternative is explicit and retains the earlier compiler contracts',()=>{
  const {plan,expected}=fixture(),compiled=compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture(beforeFiles,plan,expected,now);
  const prior=compileSyntheticProviderCurrentLunaProfileNativeFixture(currentFiles,plan,expected,now);
  assert.equal(compiled.beforeGeneratedProjectionSelectedExplicitly,true);assert.equal(compiled.certified,false);
  assert.deepEqual(compiled.draftManifest.slice(0,4),prior.draftManifest.slice(0,4));
  assert.deepEqual(compiled.draftManifest[4],NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE);
  assert.equal([...compiled.sql.matchAll(/^BEGIN;$/gm)].length,1);assert.equal([...compiled.sql.matchAll(/^COMMIT;$/gm)].length,1);
  assert.match(beforeFiles[NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE.path].toString(),/raise exception 'H444-ER-1 CURRENT BEFORE PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
  assert.doesNotMatch(compiled.sql,/raise exception 'H444-ER-1 CURRENT BEFORE PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
  assert.throws(()=>compileSyntheticProviderCurrentLunaProfileNativeFixture(beforeFiles,plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture(currentFiles,plan,expected,now),/five/);
});

test('BEFORE alternative rejects substitution, extra sources and expired dispatch',()=>{
  const {plan,expected}=fixture(),path=NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE.path;
  for(const bytes of [Buffer.concat([beforeFiles[path],Buffer.from('\n')]),Buffer.from(beforeFiles[path].toString().replace('tg_when=\'BEFORE\'','tg_when=\'AFTER\''))])
    assert.throws(()=>compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture({...beforeFiles,[path]:bytes},plan,expected,now),/provider_successor_(?:bytes|size)_changed/);
  assert.throws(()=>compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture({...beforeFiles,...currentFiles},plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture(beforeFiles,plan,expected,Date.parse(plan.window.dispatchBefore)),/dispatch_window_closed/);
});

test('all ten BEFORE-alternative function contracts and strict deferred guard survive compilation',()=>{
  const {plan,expected}=fixture(),compiled=compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture(beforeFiles,plan,expected,now);
  assert.equal(NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS.length,10);assert.equal(NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS.filter(f=>!f.securityDefiner).length,3);
  for(const f of NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS)assert.ok(compiled.sql.includes("'"+f.signature+"'"));
  assert.match(compiled.sql,/t.tgtype=17 AND t.tgdeferrable AND t.tginitdeferred/);
  const raw=beforeFiles[NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE.path].toString(),at=raw.indexOf('create function tongs._storage_recovery_current_provider_profile');
  assert.ok(compiled.sql.includes(raw.slice(at,raw.lastIndexOf('commit;\n'))),'entire pinned alternative body survives without reinterpretation');
});
test('current-provider alternative is explicit and keeps prior five-source contract intact',()=>{
  const {plan,expected}=fixture(),current=compileSyntheticProviderCurrentLunaProfileNativeFixture(currentFiles,plan,expected,now);
  const prior=compileSyntheticProviderLunaProfileNativeFixture(providerFiles,plan,expected,now);
  assert.equal(current.currentProviderAlternativeSelectedExplicitly,true);assert.equal(current.certified,false);
  assert.deepEqual(current.draftManifest.slice(0,4),prior.draftManifest.slice(0,4));
  assert.deepEqual(current.draftManifest[4],NATIVE_PROVIDER_CURRENT_SOURCE);
  assert.match(prior.sql,/Observed immediate plain unique/);assert.doesNotMatch(prior.sql,/create function tongs\._storage_recovery_current_source_supported/);
  assert.match(current.sql,/Exact observed Storage CURRENT provider profile required/);
  assert.doesNotMatch(current.sql,/raise exception 'H444-ER-1 CURRENT PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
  assert.match(currentFiles[NATIVE_PROVIDER_CURRENT_SOURCE.path].toString(),/raise exception 'H444-ER-1 CURRENT PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY/);
  assert.throws(()=>compileSyntheticProviderLunaProfileNativeFixture(currentFiles,plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentLunaProfileNativeFixture(providerFiles,plan,expected,now),/five/);
  assert.equal([...current.sql.matchAll(/^BEGIN;$/gm)].length,1);assert.equal([...current.sql.matchAll(/^COMMIT;$/gm)].length,1);
});
test('current-provider source bytes and inherited window/target/journal authority are mandatory',()=>{
  const {plan,expected}=fixture(),path=NATIVE_PROVIDER_CURRENT_SOURCE.path;
  for(const bytes of [Buffer.concat([currentFiles[path],Buffer.from('\n')]),
    Buffer.from(currentFiles[path].toString().replace('(archived_at IS NULL)','(archived_at IS NOT NULL)'))])
    assert.throws(()=>compileSyntheticProviderCurrentLunaProfileNativeFixture({...currentFiles,[path]:bytes},plan,expected,now),/provider_successor_(?:bytes|size)_changed/);
  assert.throws(()=>compileSyntheticProviderCurrentLunaProfileNativeFixture({...currentFiles,...providerFiles},plan,expected,now),/five/);
  assert.throws(()=>compileSyntheticProviderCurrentLunaProfileNativeFixture(currentFiles,plan,expected,Date.parse(plan.window.dispatchBefore)),/dispatch_window_closed/);
});
test('all nine current-provider functions have explicit native ACL and volatility checks',()=>{
  const {plan,expected}=fixture(),current=compileSyntheticProviderCurrentLunaProfileNativeFixture(currentFiles,plan,expected,now);
  assert.equal(NATIVE_PROVIDER_CURRENT_FUNCTIONS.length,9);
  assert.equal(NATIVE_PROVIDER_CURRENT_FUNCTIONS.filter(f=>!f.securityDefiner).length,3);
  for(const f of NATIVE_PROVIDER_CURRENT_FUNCTIONS)assert.ok(current.sql.includes("'"+f.signature+"'"));
  const raw=currentFiles[NATIVE_PROVIDER_CURRENT_SOURCE.path].toString(),at=raw.indexOf('create function tongs._storage_recovery_current_provider_profile');
  assert.ok(current.sql.includes(raw.slice(at,raw.lastIndexOf('commit;\n'))),'literal dollar quotes and all current-only guards survive compilation');
});
test('provider successor requires five exact files and preserves four-source behavior',()=>{
  const {plan,expected}=fixture(),base=compileSyntheticLunaProfileNativeFixture(files,plan,expected,now);
  const compiled=compileSyntheticProviderLunaProfileNativeFixture(providerFiles,plan,expected,now);
  assert.equal(compiled.providerSuccessorSelectedExplicitly,true);
  assert.equal(compiled.authenticRestoration,false);assert.equal(compiled.certified,false);
  assert.deepEqual(compiled.draftManifest.slice(0,4),base.draftManifest);
  assert.deepEqual(compiled.draftManifest[4],NATIVE_PROVIDER_SOURCE);
  assert.equal([...compiled.sql.matchAll(/^BEGIN;$/gm)].length,1);
  assert.equal([...compiled.sql.matchAll(/^COMMIT;$/gm)].length,1);
  assert.doesNotMatch(compiled.sql,/raise exception 'H444-ER-1 PROVIDER COMPATIBILITY SUCCESSOR DRAFT ONLY/);
  assert.match(providerFiles[NATIVE_PROVIDER_SOURCE.path].toString(),/raise exception 'H444-ER-1 PROVIDER COMPATIBILITY SUCCESSOR DRAFT ONLY/);
  assert.ok(compiled.sql.indexOf('add column provider_transport_policy')<compiled.sql.indexOf('DO $native_acl$'));
  assert.doesNotMatch(base.sql,/add column provider_transport_policy/);
  assert.throws(()=>compileSyntheticLunaProfileNativeFixture(providerFiles,plan,expected,now),/four/);
  assert.throws(()=>compileSyntheticProviderLunaProfileNativeFixture(files,plan,expected,now),/five/);
});
test('provider source substitution, extra files, omission and inherited authority changes fail closed',()=>{
  const {plan,expected}=fixture(),path=NATIVE_PROVIDER_SOURCE.path;
  for(const bytes of [Buffer.concat([providerFiles[path],Buffer.from('\n')]),
    Buffer.from(providerFiles[path].toString().replace('strict-tuple-v1','unapproved-mode')),
    Buffer.from(providerFiles[path].toString().replaceAll('\n','\r\n'))])
    assert.throws(()=>compileSyntheticProviderLunaProfileNativeFixture({...providerFiles,[path]:bytes},plan,expected,now),/provider_successor_(?:bytes|size)_changed/);
  assert.throws(()=>compileSyntheticProviderLunaProfileNativeFixture({...providerFiles,extra:Buffer.from('select 1')},plan,expected,now),/five/);
  for(const change of [p=>p.controls.authenticRestoration=true,p=>p.attempt.automaticRetries=1,p=>p.preflight.historyCount=444]){
    const {plan,expected}=fixture();change(plan);expected.planSha256=nativePlanSha256(plan);
    assert.throws(()=>compileSyntheticProviderLunaProfileNativeFixture(providerFiles,plan,expected,now));
  }
});
test('native provider ACL assertions distinguish two pure invokers and retain deferred final-state enforcement',()=>{
  const {plan,expected}=fixture(),compiled=compileSyntheticProviderLunaProfileNativeFixture(providerFiles,plan,expected,now);
  assert.equal(NATIVE_PROVIDER_FUNCTIONS.length,7);
  assert.equal(NATIVE_PROVIDER_FUNCTIONS.filter(f=>!f.securityDefiner).length,2);
  for(const f of NATIVE_PROVIDER_FUNCTIONS){assert.ok(compiled.sql.includes("'"+f.signature+"'"));}
  assert.match(compiled.sql,/p.prosecdef IS DISTINCT FROM false/);
  assert.match(compiled.sql,/p.prosecdef IS DISTINCT FROM true/);
  assert.match(compiled.sql,/t.tgtype=17 AND t.tgdeferrable AND t.tginitdeferred/);
  assert.match(compiled.sql,/a.grantee<>p.proowner/);
  assert.match(compiled.sql,/Partial provider permission probe cannot commit/);
});
function fixture(){
  const plan={schema:NATIVE_LUNA_PROFILE_SCHEMA,candidate:NATIVE_FIXTURE_CANDIDATE,evidenceKind:'synthetic-native-fixture-only',operationId:uuid(1),
    target:{kind:'isolated-local-docker',name:'forge-h444-er1-2205f33d-native-luna-profile',containerId:'a'.repeat(64),systemIdentifier:'123456',database:'postgres'},images:{...NATIVE_IMAGE_PINS},
    preflight:{lineage:'baseline-v1',head:'20261211234322',historyCount:55,historyVersionsSha256:h(1),cliVersion:'2.84.2',isolationReceiptSha256:h(2),profileStateReceiptSha256:h(3),frozenEvidenceReceiptSha256:h(4)},
    resources:{concurrentLanes:1,cpuCeiling:3,memoryMiBCeiling:5632,reserveMiB:2048,pidsLimit:256,publishedPorts:[],externalRoutes:[]},
    controls:{sourceCredentialsAbsent:true,sourceVaultKeyAbsent:true,isolationBeforeDdl:true,writersDrained:true,noPersistentData:true,noContainerLogs:true,authenticInput:false,authenticRestoration:false,productionAccess:false,hostedChanges:false,spending:false,financialActivation:false,deployment:false,certificationPass:false},
    review:{operator:'synthetic-operator',reviewer:'synthetic-reviewer',ownerAuthorizationReference:'SYNTHETIC-NOT-ACTUAL-AUTHORITY',independentReviewSha256:h(5)},
    window:{notBefore:'2026-12-13T12:00:00.000Z',dispatchBefore:'2026-12-13T12:25:00.000Z',expiresAt:'2026-12-13T12:30:00.000Z',cleanupDeadline:'2026-12-13T12:30:00.000Z'},
    attempt:{attemptId:uuid(2),maximumAttempts:1,automaticRetries:0,journalSha256:h(6),createOnly:true,fsynced:true,recordedBeforeDispatch:true},
    fixtureProfile:{profile:NATIVE_LUNA_PROFILE,canonicalSource:NATIVE_FIXTURE_CANDIDATE,fixturePath:'supabase/tests/fixtures/canonical_luna_provider_alignment_authority.sql',fixtureSha256:'b9bc6486a6158f09ea2c0089457366c4cd1c10ef3df57fd6378e9d1ad752f0d0',prefixHistoryCount:24,prefixHead:'20261104071802',prefixHistoryVersionsSha256:'d1a55abb45ac2eecc23c1646a4757fcdaf0e83aac6ed3fde2e5adf6727421390',prefixStateReceiptSha256:h(7),postFixtureStateReceiptSha256:h(8),tailStateReceiptSha256:h(3),prefixIndependentReviewSha256:h(9),
      inactiveRoutePrerequisite:{profile:NATIVE_INACTIVE_ROUTE_SOURCE.profile,sourcePath:NATIVE_INACTIVE_ROUTE_SOURCE.path,
        sourceSha256:NATIVE_INACTIVE_ROUTE_SOURCE.sha256,fragmentSha256:NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256,receiptSha256:h(0),fullCanonicalFixtureApplied:false}}};
  return {plan,expected:{candidate:NATIVE_FIXTURE_CANDIDATE,planSha256:nativePlanSha256(plan),independentReviewSha256:h(5),attemptJournalSha256:h(6)}};
}

test('explicit Luna profile compiles exact four-source SQL without false emptiness',()=>{
  const {plan,expected}=fixture(),result=compileSyntheticLunaProfileNativeFixture(files,plan,expected,now);
  assert.equal(result.profileSelectedExplicitly,true);assert.equal(result.planSha256,expected.planSha256);
  assert.equal(result.executionPerformed,false);assert.equal(result.certified,false);assert.equal(result.authenticRestoration,false);
  assert.equal(result.draftManifest.length,4);assert.deepEqual(result.fixtureProfile,plan.fixtureProfile);
  assert.match(result.sql,/ADD COLUMN fixture_profile jsonb NOT NULL/);assert.ok(result.sql.includes(expected.planSha256));
  assert.match(result.sql,/fe000000-0000-4000-8000-000000000001/);
  assert.match(result.sql,/provider-alignment-certification@example.test/);assert.match(result.sql,/halt_new/);
  assert.doesNotMatch(result.sql,/Native fixture target must have no user\/workspace\/Storage payload|emptyDataReceiptSha256/);
  assert.equal([...result.sql.matchAll(/^BEGIN;$/gm)].length,1);assert.equal([...result.sql.matchAll(/^COMMIT;$/gm)].length,1);
});

test('original compiler cannot silently select the Luna exception profile',()=>{
  const {plan,expected}=fixture();
  assert.throws(()=>compileSyntheticNativeFixture(originals,plan,expected,now),/native_plan/);
  assert.throws(()=>compileSyntheticLunaProfileNativeFixture(files,{...plan,schema:'forge.h444-er1-synthetic-native-plan.v1'},expected,now),/explicit_Luna_profile_schema/);
});

test('fixture source, prefix membership and every profile receipt stay exact reviewed inputs',()=>{
  for(const change of [p=>p.fixtureProfile.canonicalSource='0'.repeat(40),p=>p.fixtureProfile.fixtureSha256=h(0),
    p=>p.fixtureProfile.prefixHistoryCount=23,p=>p.fixtureProfile.prefixHead='20261104143249',p=>p.fixtureProfile.prefixHistoryVersionsSha256=h(0),
    p=>p.fixtureProfile.prefixIndependentReviewSha256='',p=>p.fixtureProfile.tailStateReceiptSha256=h(0),
    p=>p.preflight.emptyDataReceiptSha256=h(0),p=>p.fixtureProfile.extra='unreviewed',
    p=>delete p.fixtureProfile.inactiveRoutePrerequisite,p=>p.fixtureProfile.inactiveRoutePrerequisite.sourceSha256=h(0),
    p=>p.fixtureProfile.inactiveRoutePrerequisite.receiptSha256='',p=>p.fixtureProfile.inactiveRoutePrerequisite.fullCanonicalFixtureApplied=true]){
    const {plan,expected}=fixture();change(plan);expected.planSha256=nativePlanSha256(plan);
    assert.throws(()=>compileSyntheticLunaProfileNativeFixture(files,plan,expected,now));
  }
  const {plan,expected}=fixture();plan.fixtureProfile.prefixStateReceiptSha256=h(0);
  assert.throws(()=>compileSyntheticLunaProfileNativeFixture(files,plan,expected,now),/reviewed_profile_plan_changed/);
});

test('inherited safety gates and four source-byte locks remain mandatory',()=>{
  for(const change of [p=>p.target.kind='hosted',p=>p.preflight.historyCount=54,p=>p.controls.financialActivation=true,
    p=>p.controls.authenticRestoration=true,p=>p.attempt.automaticRetries=1,p=>p.review.reviewer=p.review.operator,
    p=>p.window.expiresAt='2026-12-13T12:31:00.000Z']){
    const {plan,expected}=fixture();change(plan);expected.planSha256=nativePlanSha256(plan);
    assert.throws(()=>compileSyntheticLunaProfileNativeFixture(files,plan,expected,now));
  }
  const {plan,expected}=fixture();
  assert.throws(()=>compileSyntheticLunaProfileNativeFixture({...files,[NATIVE_DRAFTS[0].path]:Buffer.concat([files[NATIVE_DRAFTS[0].path],Buffer.from('\n')])},plan,expected,now),/draft_size_changed/);
  assert.throws(()=>compileSyntheticLunaProfileNativeFixture(files,plan,expected,Date.parse(plan.window.dispatchBefore)),/dispatch_window_closed/);
});

test('profile does not delete its principal, fabricate history or install financial activation',()=>{
  const {plan,expected}=fixture(),result=compileSyntheticLunaProfileNativeFixture(files,plan,expected,now);
  assert.doesNotMatch(result.sql,/delete from auth\.users|delete from tongs\.platform_operators|insert into supabase_migrations|update supabase_migrations|delete from supabase_migrations|session_replication_role\s*=/i);
  assert.doesNotMatch(JSON.stringify(result),/emptyDataReceiptSha256/);
  const source=readFileSync('scripts/lib/h444-er1-native-execution.mjs','utf8');
  assert.match(source,/preCapacityFixtureStateSha256/);assert.doesNotMatch(source,/emptyFinancialSha256/);
});
