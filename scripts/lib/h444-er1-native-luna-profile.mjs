// Explicit SYNTHETIC profile compiler. It preserves the original compiler and
// four SQL source artifacts, and makes the existing governed Luna predecessor
// fixture visible instead of asserting that a populated test target is empty.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {NATIVE_FIXTURE_SCHEMA,NATIVE_FIXTURE_CANDIDATE,NATIVE_DRAFTS,nativePlanSha256,nativeCanonicalJson} from './h444-er1-native-fixture.mjs';
import {compileSyntheticNativeDispositionFixture,DISPOSITION_SUCCESSOR} from './h444-er1-native-successor-fixture.mjs';
import {NATIVE_LUNA_FIXTURE,NATIVE_LUNA_TAIL_GUARD_SQL} from './h444-er1-native-luna-fixture.mjs';
import {NATIVE_INACTIVE_ROUTE_SOURCE} from './h444-er1-native-inactive-route-fixture.mjs';

export const NATIVE_LUNA_PROFILE_SCHEMA='forge.h444-er1-synthetic-native-luna-profile-plan.v3';
export const NATIVE_LUNA_PROFILE='guarded-canonical-luna-provider-alignment-v1';
export const NATIVE_PROVIDER_SOURCE=Object.freeze({
  path:'docs/database/proposals/h444-er1-provider-compatibility-successor.draft.sql',
  bytes:16674,sha256:'70bab0b34ee3ecd89377c41a76095e240150d2f4ddf14668edf18cb301134446',
});
export const NATIVE_PROVIDER_FUNCTIONS=Object.freeze([
  ['_storage_recovery_user_metadata_allowed(tongs.storage_recovery_candidate_intents,jsonb,jsonb)',false],
  ['_storage_recovery_probe_metadata_allowed(tongs.storage_recovery_candidate_intents,storage.objects,storage.objects)',false],
  ['_storage_recovery_candidate_allowed(storage.objects,storage.objects)',true],
  ['_storage_recovery_existing_key_insert_allowed(storage.objects)',true],
  ['_consume_storage_recovery_candidate()',true],['_guard_storage_quarantine()',true],['guard_inspected_brand_object()',true],
].map(([signature,securityDefiner])=>Object.freeze({signature:'tongs.'+signature,securityDefiner})));
export const NATIVE_PROVIDER_CURRENT_SOURCE=Object.freeze({
  path:'docs/database/proposals/h444-er1-provider-current-compatibility-successor.draft.sql',
  bytes:19507,sha256:'2b7f324b27429fb843b416d0ebb8307ac91663a9b61c9114f637e02c0ff8edac',
});
export const NATIVE_PROVIDER_CURRENT_FUNCTIONS=Object.freeze([...NATIVE_PROVIDER_FUNCTIONS,
  Object.freeze({signature:'tongs._storage_recovery_current_provider_profile()',securityDefiner:true}),
  Object.freeze({signature:'tongs._storage_recovery_current_source_supported(storage.objects)',securityDefiner:false}),
]);
export const NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE=Object.freeze({
  path:'docs/database/proposals/h444-er1-provider-current-before-compatibility-successor.draft.sql',
  bytes:22081,sha256:'a5ab66d6975a230e771cd54a9e4f3e8f77c3ab7281cdaf74058bf9d1af7c460b',
});
export const NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS=Object.freeze([...NATIVE_PROVIDER_CURRENT_FUNCTIONS,
  Object.freeze({signature:'tongs._storage_recovery_before_update_allowed(storage.objects,storage.objects)',securityDefiner:true}),
]);
export const NATIVE_PROVIDER_CURRENT_TIMING_SOURCE=Object.freeze({
  path:'docs/database/proposals/h444-er1-provider-current-timing-compatibility-successor.draft.sql',
  bytes:22529,sha256:'53de9c5db3b96447e8beb13f701395752d3c79a599ced487c75e2b68dacf2a08',
});
export const NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE=Object.freeze({
  path:'docs/database/proposals/h444-er1-provider-current-generation-compatibility-successor.draft.sql',
  bytes:31427,sha256:'98f24fb685bedcae5281df631fe8213cc52a6564d38f40023596150404e3666d',
});
export const NATIVE_PROVIDER_CURRENT_GENERATION_FUNCTIONS=Object.freeze([...NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS,
  Object.freeze({signature:'tongs._storage_recovery_generation_user_metadata_allowed(uuid,uuid,text,jsonb,text,text,boolean,text,bigint,text,uuid,text,jsonb,text,text,text)',securityDefiner:true,volatility:'s'}),
]);
const hash=value=>createHash('sha256').update(value).digest('hex');
const lit=value=>"'"+String(value).replaceAll("'","''")+"'";
const digest=(value,label)=>assert.match(value??'',/^[a-f0-9]{64}$/,label);
const OLD_EMPTY_GUARD=" IF EXISTS(SELECT 1 FROM auth.users) OR EXISTS(SELECT 1 FROM tongs.workspaces) OR EXISTS(SELECT 1 FROM storage.objects) THEN RAISE EXCEPTION 'Native fixture target must have no user/workspace/Storage payload';END IF;";
const TARGET_GUARD_END='END $synthetic_target$;\n';
const fields=(value,keys,name)=>{nativeCanonicalJson(value);assert.equal(Object.getPrototypeOf(value),Object.prototype,name);assert.deepEqual(Reflect.ownKeys(value).sort(),keys.sort(),name);};

/** All receipt digests describe observations independently reviewed by the
 * runner; this pure compiler cannot authenticate receipt contents or execute a
 * fixture. The full v2 plan, including the profile, must be reviewed and hashed.
 * The old interface projection is internal only, never an empty-state receipt. */
export function compileSyntheticLunaProfileNativeFixture(files,plan,expected,now){
  nativeCanonicalJson(plan);nativeCanonicalJson(expected);
  assert.equal(plan.schema,NATIVE_LUNA_PROFILE_SCHEMA,'explicit_Luna_profile_schema');
  assert.equal(plan.candidate,NATIVE_FIXTURE_CANDIDATE);
  fields(expected,['candidate','planSha256','independentReviewSha256','attemptJournalSha256'],'reviewed_profile_bindings');
  digest(expected.planSha256,'reviewed_profile_plan_hash');
  assert.equal(nativePlanSha256(plan),expected.planSha256,'reviewed_profile_plan_changed');
  fields(plan.fixtureProfile,['profile','canonicalSource','fixturePath','fixtureSha256','prefixHistoryCount','prefixHead',
    'prefixHistoryVersionsSha256','prefixStateReceiptSha256','postFixtureStateReceiptSha256','tailStateReceiptSha256','prefixIndependentReviewSha256','inactiveRoutePrerequisite'],'exact_Luna_profile');
  const p=plan.fixtureProfile;
  assert.equal(p.profile,NATIVE_LUNA_PROFILE);assert.equal(p.canonicalSource,NATIVE_FIXTURE_CANDIDATE);
  assert.equal(p.fixturePath,NATIVE_LUNA_FIXTURE.path);assert.equal(p.fixtureSha256,NATIVE_LUNA_FIXTURE.sha256);
  assert.equal(p.prefixHistoryCount,24);assert.equal(p.prefixHead,'20261104071802');
  assert.equal(p.prefixHistoryVersionsSha256,'d1a55abb45ac2eecc23c1646a4757fcdaf0e83aac6ed3fde2e5adf6727421390');
  for(const name of ['prefixStateReceiptSha256','postFixtureStateReceiptSha256','tailStateReceiptSha256','prefixIndependentReviewSha256'])digest(p[name],name);
  fields(p.inactiveRoutePrerequisite,['profile','sourcePath','sourceSha256','fragmentSha256','receiptSha256','fullCanonicalFixtureApplied'],'exact_inactive_route_prerequisite');
  const route=p.inactiveRoutePrerequisite;
  assert.equal(route.profile,NATIVE_INACTIVE_ROUTE_SOURCE.profile);assert.equal(route.sourcePath,NATIVE_INACTIVE_ROUTE_SOURCE.path);
  assert.equal(route.sourceSha256,NATIVE_INACTIVE_ROUTE_SOURCE.sha256);assert.equal(route.fragmentSha256,NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256);
  digest(route.receiptSha256,'actual_inactive_route_receipt');assert.equal(route.fullCanonicalFixtureApplied,false,'full_owner_family_claim_forbidden');
  assert.equal(Object.hasOwn(plan.preflight,'emptyDataReceiptSha256'),false,'empty_state_claim_forbidden_for_Luna_profile');
  digest(plan.preflight.profileStateReceiptSha256,'profile_state_receipt');
  assert.equal(plan.preflight.profileStateReceiptSha256,p.tailStateReceiptSha256,'profile_tail_receipt_binding');
  // Reuse every unchanged legacy target/image/lineage/window/journal/ACL gate.
  // The projected field name is never emitted as an actual empty-data claim.
  const {fixtureProfile:unused,...projected}=plan;
  const {profileStateReceiptSha256,...preflight}=plan.preflight;
  const legacyPlan={...projected,schema:NATIVE_FIXTURE_SCHEMA,preflight:{...preflight,emptyDataReceiptSha256:profileStateReceiptSha256}};
  const legacyExpected={...expected,planSha256:nativePlanSha256(legacyPlan)};
  const base=compileSyntheticNativeDispositionFixture(files,legacyPlan,legacyExpected,now);
  assert.equal(base.sql.split(OLD_EMPTY_GUARD).length,2,'one_exact_original_empty_guard');
  assert.equal(base.sql.split(TARGET_GUARD_END).length,2,'one_exact_original_target_guard');
  const inserts=base.sql.split('\n').filter(line=>line.startsWith('INSERT INTO forge_meta.h444_er1_native_fixture_target VALUES('));
  assert.equal(inserts.length,1,'one_exact_original_target_binding');
  assert.equal(inserts[0].split(lit(legacyExpected.planSha256)).length,2,'one_internal_projection_hash_in_marker');
  const actualInsert=inserts[0].replace(lit(legacyExpected.planSha256),lit(expected.planSha256));
  const profileBinding=`ALTER TABLE forge_meta.h444_er1_native_fixture_target ADD COLUMN fixture_profile jsonb NOT NULL DEFAULT ${lit(nativeCanonicalJson(p))}::jsonb;\nALTER TABLE forge_meta.h444_er1_native_fixture_target ALTER COLUMN fixture_profile DROP DEFAULT;`;
  const sql=base.sql.replace(OLD_EMPTY_GUARD,' -- Explicit Luna profile guard below replaces only the original empty-target predicate.')
    .replace(TARGET_GUARD_END,()=>TARGET_GUARD_END+NATIVE_LUNA_TAIL_GUARD_SQL+'\n')
    .replace(inserts[0],()=>actualInsert+'\n'+profileBinding);
  assert.equal([...sql.matchAll(/^BEGIN;$/gm)].length,1,'one_profile_transaction_begin');
  assert.equal([...sql.matchAll(/^COMMIT;$/gm)].length,1,'one_profile_transaction_commit');
  assert.ok(!sql.includes(OLD_EMPTY_GUARD),'no_false_empty_target_guard');
  return {...base,schema:'forge.h444-er1-synthetic-native-luna-profile-payload.v3',planSha256:expected.planSha256,
    sql,sqlSha256:hash(sql),fixtureProfile:structuredClone(p),profileSelectedExplicitly:true,
    internalLegacyProjection:'INTERFACE_ONLY_NOT_PUBLISHED_AS_EMPTY_STATE',
    executionPerformed:false,authenticRestoration:false,certified:false};
}

/** Explicit fifth-source compiler. The four-source API remains unchanged and
 * cannot silently select the provider successor. This emits only reviewed
 * synthetic fixture SQL, never execution authority or historical evidence. */
export function compileSyntheticProviderLunaProfileNativeFixture(files,plan,expected,now){
  return compilePinnedProviderLunaProfile(files,plan,expected,now,NATIVE_PROVIDER_SOURCE,NATIVE_PROVIDER_FUNCTIONS,
    'PROVIDER COMPATIBILITY SUCCESSOR','forge.h444-er1-synthetic-native-provider-luna-payload.v4');
}

export function compileSyntheticProviderCurrentLunaProfileNativeFixture(files,plan,expected,now){
  const result=compilePinnedProviderLunaProfile(files,plan,expected,now,NATIVE_PROVIDER_CURRENT_SOURCE,NATIVE_PROVIDER_CURRENT_FUNCTIONS,
    'CURRENT PROVIDER COMPATIBILITY ALTERNATIVE','forge.h444-er1-synthetic-native-current-provider-luna-payload.v5');
  return {...result,currentProviderAlternativeSelectedExplicitly:true};
}

// Separate explicit alternative: neither earlier five-source compiler selects it.
// The exact new draft retains all four original predecessor source contracts.
export function compileSyntheticProviderCurrentBeforeLunaProfileNativeFixture(files,plan,expected,now){
  const result=compilePinnedProviderLunaProfile(files,plan,expected,now,NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE,NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS,
    'CURRENT BEFORE PROVIDER COMPATIBILITY ALTERNATIVE','forge.h444-er1-synthetic-native-current-before-provider-luna-payload.v6');
  return {...result,currentProviderAlternativeSelectedExplicitly:true,beforeGeneratedProjectionSelectedExplicitly:true};
}

export function compileSyntheticProviderCurrentTimingLunaProfileNativeFixture(files,plan,expected,now){
  const result=compilePinnedProviderLunaProfile(files,plan,expected,now,NATIVE_PROVIDER_CURRENT_TIMING_SOURCE,NATIVE_PROVIDER_CURRENT_BEFORE_FUNCTIONS,
    'CURRENT TIMING PROVIDER COMPATIBILITY ALTERNATIVE','forge.h444-er1-synthetic-native-current-timing-provider-luna-payload.v7');
  return {...result,currentProviderAlternativeSelectedExplicitly:true,beforeGeneratedProjectionSelectedExplicitly:true,
    strictAfterQuarantineSelectedExplicitly:true};
}

export function compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture(files,plan,expected,now){
  const result=compilePinnedProviderLunaProfile(files,plan,expected,now,NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE,NATIVE_PROVIDER_CURRENT_GENERATION_FUNCTIONS,
    'CURRENT GENERATION PROVIDER COMPATIBILITY ALTERNATIVE','forge.h444-er1-synthetic-native-current-generation-provider-luna-payload.v8');
  return {...result,currentProviderAlternativeSelectedExplicitly:true,beforeGeneratedProjectionSelectedExplicitly:true,
    strictAfterQuarantineSelectedExplicitly:true,boundGenerationTransportSelectedExplicitly:true};
}

// Only the closed exported profiles supply these arguments. No caller-selected
// fence, SQL pin, function inventory or privilege contract is accepted.
function compilePinnedProviderLunaProfile(files,plan,expected,now,provider,functions,fenceTitle,payloadSchema){
  assert.ok(files&&Object.getPrototypeOf(files)===Object.prototype,'plain_complete_provider_sources');
  const predecessors=[...NATIVE_DRAFTS.map(pin=>pin.path),DISPOSITION_SUCCESSOR.path];
  assert.deepEqual(Reflect.ownKeys(files).sort(),[...predecessors,provider.path].sort(),'exact_five_reviewed_sources_required');
  const bytes=files[provider.path];
  assert.ok(Buffer.isBuffer(bytes),'exact_provider_source_bytes_required');
  assert.equal(bytes.length,provider.bytes,'provider_successor_size_changed');
  assert.equal(hash(bytes),provider.sha256,'provider_successor_bytes_changed');
  const source=bytes.toString('utf8');
  const fence="do $draft_only$ begin\n raise exception 'H444-ER-1 "+fenceTitle+" DRAFT ONLY: application is not authorized';\nend $draft_only$;";
  assert.equal(source.split(fence).length,2,'one_exact_provider_fence');
  assert.equal(source.split('\nbegin;\n').length,2,'one_provider_outer_begin');
  assert.ok(source.endsWith('commit;\n'),'provider_outer_commit_required');
  const body=source.replace('\nbegin;\n','\n').replace(fence,
    '-- Exact provider successor fence replaced only within this separately reviewed synthetic transaction.').slice(0,-'commit;\n'.length);
  const base=compileSyntheticLunaProfileNativeFixture(Object.fromEntries(predecessors.map(path=>[path,files[path]])),plan,expected,now);
  const sentinel='\nDO $native_acl$\n';
  assert.equal(base.sql.split(sentinel).length,2,'one_original_native_acl_sentinel');
  const functionChecks=functions.map(({signature,securityDefiner,volatility})=>{
    const expectedVolatility=volatility??(securityDefiner?'v':'i');assert.match(expectedVolatility,/^[vis]$/);
    return `
 SELECT x.* INTO p FROM pg_catalog.pg_proc x WHERE x.oid=pg_catalog.to_regprocedure(${lit(signature)});
 IF NOT FOUND OR pg_catalog.pg_get_userbyid(p.proowner)<>'postgres' OR p.prosecdef IS DISTINCT FROM ${securityDefiner}
  OR p.provolatile<>${lit(expectedVolatility)}
  OR NOT coalesce(p.proconfig @> ARRAY['search_path=pg_catalog'],false)
  OR EXISTS(SELECT 1 FROM pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner) THEN
  RAISE EXCEPTION 'Private provider successor function contract failed: %',${lit(signature)};
 END IF;`;}).join('\n');
  const assertions=`DO $provider_native_acl$ DECLARE p record; BEGIN
${functionChecks}
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid='storage.objects'::regclass
  AND t.tgname='storage_recovery_candidate_complete' AND t.tgfoid='tongs._consume_storage_recovery_candidate()'::regprocedure
  AND t.tgtype=17 AND t.tgdeferrable AND t.tginitdeferred AND t.tgenabled='O') THEN
  RAISE EXCEPTION 'Active deferred provider candidate final-state guard required';
 END IF;
END $provider_native_acl$;\n`;
  const sql=base.sql.replace(sentinel,()=>`\n-- Explicit pinned-provider successor; four predecessors retained.\n${body}\n${assertions}${sentinel}`);
  assert.equal([...sql.matchAll(/^BEGIN;$/gm)].length,1,'one_provider_transaction_begin');
  assert.equal([...sql.matchAll(/^COMMIT;$/gm)].length,1,'one_provider_transaction_commit');
  return {...base,schema:payloadSchema,sql,sqlSha256:hash(sql),
    draftManifest:[...base.draftManifest,{...provider}],providerSuccessorSelectedExplicitly:true,
    privateProviderFunctions:functions.map(value=>({...value})),
    executionPerformed:false,authenticRestoration:false,certified:false};
}
