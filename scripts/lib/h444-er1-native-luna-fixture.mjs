// Pure, separately reviewed SYNTHETIC predecessor recipe. No IO, SQL execution,
// resources, credentials or historical data are acquired by this module.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {NATIVE_FINANCIAL_RELATIONS} from './h444-er1-native-cases.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const lit=value=>"'"+String(value).replaceAll("'","''")+"'";
const digest=(value,name)=>assert.match(value??'',/^[a-f0-9]{64}$/,name);
export const NATIVE_LUNA_FIXTURE=Object.freeze({
  profile:'guarded-canonical-luna-provider-alignment-v1',
  canonicalSource:'2205f33d080581bea019728b64e63358b2a769f3',
  path:'supabase/tests/fixtures/canonical_luna_provider_alignment_authority.sql',
  bytes:8138,sha256:'b9bc6486a6158f09ea2c0089457366c4cd1c10ef3df57fd6378e9d1ad752f0d0',
  prefixHistoryCount:24,prefixHead:'20261104071802',
  prefixHistoryVersionsSha256:'d1a55abb45ac2eecc23c1646a4757fcdaf0e83aac6ed3fde2e5adf6727421390',
});
export const NATIVE_LUNA_PREFIX_VERSIONS=Object.freeze([
  '20261021020814','20261022000000','20261024164519','20261025070300','20261025080943','20261027030139',
  '20261028092438','20261029004958','20261029033827','20261029110858','20261029154824','20261029172356',
  '20261030090719','20261030224605','20261031123320','20261101084703','20261101201817','20261102032722',
  '20261103173603','20261103185024','20261103193845','20261103234636','20261104003358','20261104071802',
]);
export const NATIVE_LUNA_OPERATOR=Object.freeze({id:'fe000000-0000-4000-8000-000000000001',
  email:'provider-alignment-certification@example.test',aud:'authenticated',role:'authenticated',
  reason:'Disposable-only provider request and Luna authority certification.'});
// Shared migration20261103234636 installs this exact non-spending baseline row.
// It is not fabricated by the Luna fixture and must never be reset or renewed.
export const NATIVE_LUNA_CANONICAL_RUNTIME=Object.freeze({revision:1,financialEnvironment:'test',
  reason:'Development and beta use Stripe Test through the canonical financial path.',actorId:null});
export const NATIVE_LUNA_INACTIVE_ROUTE_POLICY=Object.freeze({route_code:'hearth.chat_completion',product_area:'hearth',provider_operation:'responses',
  maximum_input_units:128000,maximum_output_units:32000,maximum_attempts:3,requires_result_validation:true,
  requires_canonical_persistence:true,byo_supported:true,rollout_mode:'inactive',
  notes:'Includes bounded model-access fallback and structured script/research validation.'});
export const NATIVE_LUNA_ROUTE_GUARD_SQL=`DO $native_inactive_route$ BEGIN
 IF (select count(*) from tongs.openai_text_route_policies)<>1 OR NOT EXISTS(select 1 from tongs.openai_text_route_policies
 where route_code='hearth.chat_completion' and product_area='hearth' and provider_operation='responses'
 and maximum_input_units=128000 and maximum_output_units=32000 and maximum_attempts=3
 and requires_result_validation and requires_canonical_persistence and byo_supported and rollout_mode='inactive'
 and notes=${lit(NATIVE_LUNA_INACTIVE_ROUTE_POLICY.notes)}) THEN
 RAISE EXCEPTION 'Exact inactive synthetic route prerequisite required' USING ERRCODE='23514';END IF;
END $native_inactive_route$;`;
const runtimeInvalid=`(select count(*) from tongs.financial_runtime_environment_revisions)<>1
 OR NOT EXISTS(select 1 from tongs.financial_runtime_environment_revisions where revision=1 and financial_environment='test'
 and reason=${lit(NATIVE_LUNA_CANONICAL_RUNTIME.reason)} and actor_id is null)`;
export const NATIVE_LUNA_RUNTIME_GUARD_SQL=`DO $native_luna_runtime$ BEGIN IF ${runtimeInvalid} THEN
 RAISE EXCEPTION 'Exact canonical non-spending Test seed required' USING ERRCODE='23514';END IF;END $native_luna_runtime$;`;
export const NATIVE_LUNA_ROW_COUNTS=Object.freeze({
  openai_text_provider_rate_revisions:1,openai_text_rate_condition_revisions:1,openai_text_cost_policy_revisions:1,
  private_markup_rule_revisions:1,private_pricing_policies:1,private_pricing_revisions:1,
  private_pricing_cost_components:2,private_pricing_revision_markup_sources:1,private_pricing_publications:1,
  openai_text_rollout_revisions:1,
});
export const NATIVE_LUNA_TAIL_ROW_COUNTS=Object.freeze({...NATIVE_LUNA_ROW_COUNTS,
  openai_text_rate_condition_revisions:2,openai_text_cost_policy_revisions:2,private_pricing_revisions:2,
  private_pricing_cost_components:4,private_pricing_revision_markup_sources:2,private_pricing_publications:2,
  openai_text_rollout_revisions:2,
});
// These must stay empty before/after the predecessor and forward tail. A fake
// price/publication/rollout is admitted only as an inert guarded fixture; it is
// never permission to create executable provider/funding/customer authority.
export const NATIVE_LUNA_OPERATIONAL_RELATIONS=Object.freeze([...new Set([
  ...NATIVE_FINANCIAL_RELATIONS.filter(name=>name!=='financial_runtime_environment_revisions'&&!Object.hasOwn(NATIVE_LUNA_ROW_COUNTS,name)),
  'account_balances','accounting_unmatched_provider_events','organization_funding_account_revisions',
  'owner_hearth_authorizations','owner_hearth_operation_authorizations','funding_reservation_events',
  'test_funding_reservations','test_funding_reservation_events','bounded_provider_quote_request_bindings',
  'bounded_provider_request_bindings','openai_text_provider_captures','owner_cost_provider_attempts',
  'paid_media_provider_attempts','credential_lifecycle_records','credential_lifecycle_events','credential_lifecycle_alerts',
  'publishing_provider_accounts','publishing_provider_connections','publishing_provider_credential_authorities',
  'publishing_provider_credential_generations','publishing_oauth_connection_attempts','youtube_publication_job_secrets',
])].sort());
export const NATIVE_LUNA_FINANCIAL_RELATIONS=Object.freeze([...new Set([
  ...NATIVE_LUNA_OPERATIONAL_RELATIONS,...Object.keys(NATIVE_LUNA_ROW_COUNTS),'financial_runtime_environment_revisions',
])].sort());
const noOperational=NATIVE_LUNA_OPERATIONAL_RELATIONS.map(name=>`exists(select 1 from tongs.${name})`).join('\n OR ');
const allEmpty=NATIVE_LUNA_FINANCIAL_RELATIONS.filter(name=>name!=='financial_runtime_environment_revisions').map(name=>`exists(select 1 from tongs.${name})`).join('\n OR ');
const tailCounts=Object.entries(NATIVE_LUNA_TAIL_ROW_COUNTS).map(([name,count])=>`(select count(*) from tongs.${name})<>${count}`).join('\n OR ');
export const NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL=`with financial_rows as (
${NATIVE_LUNA_FINANCIAL_RELATIONS.map(name=>`select ${lit('tongs.'+name+'|')}||to_jsonb(r)::text value from tongs.${name} r`).join('\nunion all\n')}
) select encode(extensions.digest(convert_to(coalesce(string_agg(value,E'\\n' order by value),''),'UTF8'),'sha256'),'hex') from financial_rows`;
// Protect the additional inactive configuration row during recovery without
// mislabelling it as one of the original55 financial relations. The prerequisite
// compiler still uses the unchanged55-only fingerprint to prove its own delta.
export const NATIVE_LUNA_RECOVERY_FINGERPRINT_SQL=`select encode(extensions.digest(convert_to(
 (${NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL})||'|route|'||coalesce((select jsonb_agg(to_jsonb(r) order by route_code)::text from tongs.openai_text_route_policies r),'[]'),
 'UTF8'),'sha256'),'hex')`;

/** Insert only into an outer reviewed synthetic compiler transaction. This is
 * not an empty-baseline gate and grants no ordinary or paid execution access. */
export const NATIVE_LUNA_TAIL_GUARD_SQL=NATIVE_LUNA_RUNTIME_GUARD_SQL+'\n'+NATIVE_LUNA_ROUTE_GUARD_SQL+`\nDO $native_luna_tail$ BEGIN
 IF (select lineage from forge_meta.database_lineage where singleton) is distinct from 'baseline-v1'
 OR (select count(*) from supabase_migrations.schema_migrations)<>55
 OR (select max(version) from supabase_migrations.schema_migrations)<>'20261211234322' THEN
 RAISE EXCEPTION 'Exact governed B1 tail required for Luna fixture profile' USING ERRCODE='23514';END IF;
 IF (select count(*) from auth.users)<>1 OR NOT EXISTS(select 1 from auth.users where id=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid
 AND email=${lit(NATIVE_LUNA_OPERATOR.email)} AND aud='authenticated' AND role='authenticated' AND encrypted_password='')
 OR (select count(*) from tongs.platform_operators)<>1 OR NOT EXISTS(select 1 from tongs.platform_operators where user_id=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid
 AND granted_by=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid AND reason=${lit(NATIVE_LUNA_OPERATOR.reason)})
 OR (select count(*) from public.profiles)<>1 OR NOT EXISTS(select 1 from public.profiles where user_id=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid)
 OR (select count(*) from tongs.orgs)<>1 OR (select count(*) from tongs.org_members)<>1
 OR (select count(*) from tongs.workspaces)<>1 OR (select count(*) from tongs.workspace_members)<>1
 OR NOT EXISTS(select 1 from tongs.workspaces w join tongs.orgs o on o.id=w.org_id
 join tongs.org_members om on om.org_id=o.id join tongs.workspace_members wm on wm.workspace_id=w.id
 where o.personal_owner_user_id=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid and o.created_by=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid and o.name='Personal Org'
 and w.created_by=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid and w.name='My Workspace'
 and om.user_id=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid and om.org_role='owner' and om.created_by=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid
 and wm.user_id=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid and wm.role='owner' and wm.created_by=${lit(NATIVE_LUNA_OPERATOR.id)}::uuid)
 OR exists(select 1 from storage.objects) OR exists(select 1 from public.account_balances) OR exists(select 1 from tongs.episodes) THEN
 RAISE EXCEPTION 'Only the exact synthetic Luna principal/operator is permitted' USING ERRCODE='23514';END IF;
 IF ${noOperational} THEN RAISE EXCEPTION 'Luna fixture cannot carry operational financial/credential authority' USING ERRCODE='42501';END IF;
 IF ${tailCounts} THEN RAISE EXCEPTION 'Luna fixture financial inventory changed' USING ERRCODE='23514';END IF;
 IF NOT EXISTS(select 1 from tongs.openai_text_rollout_revisions where route_code='hearth.chat_completion' and revision=12
 AND mode='enforce' AND funding_scope='all' AND cost_policy_revision_id='10000000-0000-4000-8000-000000000010'::uuid)
 OR NOT EXISTS(select 1 from tongs.openai_text_rollout_revisions where route_code='hearth.chat_completion' and revision=13
 AND mode='halt_new' AND funding_scope='all' AND cost_policy_revision_id='10000000-0000-4000-8000-000000000011'::uuid)
 OR NOT EXISTS(select 1 from tongs.private_pricing_publications where id='db0f0843-b67f-498b-9657-5843f92b2441'::uuid
 AND pricing_revision_id='b4c4472f-0325-4c2e-b2ef-9aef5e59e64a'::uuid and action='published')
 OR NOT EXISTS(select 1 from tongs.private_pricing_publications where id='b4c4472f-0325-4c2e-b2ef-9aef5e59e64c'::uuid
 AND pricing_revision_id='b4c4472f-0325-4c2e-b2ef-9aef5e59e64b'::uuid and action='published') THEN
 RAISE EXCEPTION 'Canonical synthetic Luna predecessor/successor or fail-closed halt changed' USING ERRCODE='23514';END IF;
END $native_luna_tail$;`;

export const NATIVE_LUNA_IDENTITY_RELATIONS=Object.freeze(['auth.users','public.profiles','public.account_balances','tongs.platform_operators',
  'tongs.orgs','tongs.org_members','tongs.workspaces','tongs.workspace_members','tongs.episodes','storage.objects']);
const countRelations=[...NATIVE_LUNA_IDENTITY_RELATIONS,...NATIVE_LUNA_FINANCIAL_RELATIONS.map(n=>'tongs.'+n)];
export const NATIVE_LUNA_STATE_SQL=`select jsonb_build_object(
 'schema','forge.h444-er1-native-luna-state.v1','evidenceKind','synthetic-fixture-state-only',
 'systemIdentifier',(select system_identifier::text from pg_catalog.pg_control_system()),'database',current_database(),
 'lineage',(select lineage from forge_meta.database_lineage where singleton),'historyCount',(select count(*) from supabase_migrations.schema_migrations),
 'historyHead',(select max(version) from supabase_migrations.schema_migrations),
 'historyVersionsSha256',(select encode(extensions.digest(convert_to(string_agg(version,E'\\n' order by version),'UTF8'),'sha256'),'hex') from supabase_migrations.schema_migrations),
 'counts',(select jsonb_object_agg(name,n) from(values ${countRelations.map(name=>`(${lit(name)},(select count(*) from ${name}))`).join(',')}) closed_counts(name,n)),
 'principals',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,'aud',aud,'role',role,'hasPassword',encrypted_password is distinct from '') order by id) from auth.users),'[]'::jsonb),
 'operators',coalesce((select jsonb_agg(jsonb_build_object('userId',user_id,'grantedBy',granted_by,'reason',reason) order by user_id) from tongs.platform_operators),'[]'::jsonb),
 'signup',jsonb_build_object(
 'profiles',coalesce((select jsonb_agg(user_id order by user_id) from public.profiles),'[]'::jsonb),
 'orgs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'createdBy',created_by,'personalOwnerUserId',personal_owner_user_id) order by id) from tongs.orgs),'[]'::jsonb),
 'orgMembers',coalesce((select jsonb_agg(jsonb_build_object('orgId',org_id,'userId',user_id,'role',org_role,'createdBy',created_by) order by org_id,user_id) from tongs.org_members),'[]'::jsonb),
 'workspaces',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'createdBy',created_by,'orgId',org_id) order by id) from tongs.workspaces),'[]'::jsonb),
 'workspaceMembers',coalesce((select jsonb_agg(jsonb_build_object('workspaceId',workspace_id,'userId',user_id,'role',role,'createdBy',created_by) order by workspace_id,user_id) from tongs.workspace_members),'[]'::jsonb)),
 'rollouts',coalesce((select jsonb_agg(to_jsonb(r) order by route_code,revision) from tongs.openai_text_rollout_revisions r),'[]'::jsonb),
 'pricingPublications',coalesce((select jsonb_agg(to_jsonb(r) order by policy_id,publication_revision) from tongs.private_pricing_publications r),'[]'::jsonb),
 'financialEnvironment',(select financial_environment from tongs.financial_runtime_environment_revisions order by revision desc limit 1),
 'financialRuntimeConfigured',exists(select 1 from tongs.financial_runtime_environment_revisions),
 'runtimeRevisions',(select coalesce(jsonb_agg(to_jsonb(r) order by revision),'[]'::jsonb) from tongs.financial_runtime_environment_revisions r),
 'routePolicies',(select coalesce(jsonb_agg(to_jsonb(r) order by route_code),'[]'::jsonb) from tongs.openai_text_route_policies r),
 'financialFingerprintSha256',(${NATIVE_LUNA_FINANCIAL_FINGERPRINT_SQL}),
 'vaultRelation',to_regclass('vault.secrets')::text,
 'authenticEvidence',false,'emptyBaselineCertification',false,'financialActivation',false,'certified',false);`;

export function validateNativeLunaState(value,stage,expected){
  assert.ok(['prefix','post-fixture','tail'].includes(stage),'reviewed_Luna_stage');
  assert.equal(value?.schema,'forge.h444-er1-native-luna-state.v1');assert.equal(value.evidenceKind,'synthetic-fixture-state-only');
  assert.equal(value.systemIdentifier,expected.systemIdentifier);assert.equal(value.database,'postgres');assert.equal(value.lineage,'baseline-v1');
  for(const key of ['authenticEvidence','emptyBaselineCertification','financialActivation','certified'])assert.equal(value[key],false);
  assert.deepEqual(Object.keys(value.counts).sort(),countRelations.slice().sort(),'closed_synthetic_Luna_count_inventory');
  digest(value.financialFingerprintSha256,'actual_financial_fingerprint');digest(value.historyVersionsSha256,'actual_history_fingerprint');
  assert.equal(value.financialRuntimeConfigured,true);assert.equal(value.financialEnvironment,'test','canonical non-spending environment must remain Test');
  assert.equal(value.counts['tongs.financial_runtime_environment_revisions'],1,'one_canonical_non_spending_seed');
  assert.equal(value.runtimeRevisions?.length,1,'one_canonical_runtime_revision');const runtime=value.runtimeRevisions[0];
  assert.deepEqual(Object.keys(runtime).sort(),['revision','financial_environment','reason','actor_id','created_at'].sort(),'closed_canonical_runtime_fields');
  assert.equal(runtime.revision,1);assert.equal(runtime.financial_environment,'test');assert.equal(runtime.reason,NATIVE_LUNA_CANONICAL_RUNTIME.reason);assert.equal(runtime.actor_id,null);
  assert.ok(typeof runtime.created_at==='string'&&Number.isFinite(Date.parse(runtime.created_at)),'observed_canonical_seed_creation_time');
  assert.ok(Array.isArray(value.routePolicies),'actual_route_prerequisite_inventory');
  if(stage==='prefix')assert.deepEqual(value.routePolicies,[],'inactive_route_not_yet_installed');
  else{
    assert.equal(value.routePolicies.length,1,'one_inactive_route_prerequisite');const [route]=value.routePolicies;
    assert.ok(typeof route.created_at==='string'&&Number.isFinite(Date.parse(route.created_at)),'observed_route_creation_time');
    const {created_at,...policy}=route;assert.deepEqual(policy,NATIVE_LUNA_INACTIVE_ROUTE_POLICY,'exact_inactive_route_must_remain_unchanged');
  }
  for(const name of ['storage.objects','public.account_balances','tongs.episodes'])assert.equal(value.counts[name],0,'synthetic_signup_has_no_payload_or_funds:'+name);
  for(const name of NATIVE_LUNA_OPERATIONAL_RELATIONS)assert.equal(value.counts['tongs.'+name],0,'operational_authority_forbidden:'+name);
  if(stage==='prefix'){
    assert.equal(value.historyCount,24);assert.equal(value.historyHead,NATIVE_LUNA_FIXTURE.prefixHead);assert.equal(value.historyVersionsSha256,NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256);
    for(const [name,count]of Object.entries(value.counts))if(name!=='tongs.financial_runtime_environment_revisions')assert.equal(count,0,'no_other_prefix_financial_or_identity_state');
    assert.deepEqual(value.principals,[]);assert.deepEqual(value.operators,[]);assert.deepEqual(value.rollouts,[]);assert.deepEqual(value.pricingPublications,[]);
    assert.deepEqual(value.signup,{profiles:[],orgs:[],orgMembers:[],workspaces:[],workspaceMembers:[]});
  }else{
    assert.equal(value.counts['auth.users'],1);assert.equal(value.counts['tongs.platform_operators'],1);
    assert.deepEqual(value.principals,[{id:NATIVE_LUNA_OPERATOR.id,email:NATIVE_LUNA_OPERATOR.email,aud:'authenticated',role:'authenticated',hasPassword:false}]);
    assert.deepEqual(value.operators,[{userId:NATIVE_LUNA_OPERATOR.id,grantedBy:NATIVE_LUNA_OPERATOR.id,reason:NATIVE_LUNA_OPERATOR.reason}]);
    for(const name of ['public.profiles','tongs.orgs','tongs.org_members','tongs.workspaces','tongs.workspace_members'])assert.equal(value.counts[name],1,'exact_canonical_signup_count:'+name);
    assert.deepEqual(value.signup.profiles,[NATIVE_LUNA_OPERATOR.id]);assert.equal(value.signup.orgs.length,1);assert.equal(value.signup.workspaces.length,1);
    const [org]=value.signup.orgs,[workspace]=value.signup.workspaces;
    for(const id of [org.id,workspace.id])assert.match(id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
    assert.deepEqual(org,{id:org.id,name:'Personal Org',createdBy:NATIVE_LUNA_OPERATOR.id,personalOwnerUserId:NATIVE_LUNA_OPERATOR.id});
    assert.deepEqual(workspace,{id:workspace.id,name:'My Workspace',createdBy:NATIVE_LUNA_OPERATOR.id,orgId:org.id});
    assert.deepEqual(value.signup.orgMembers,[{orgId:org.id,userId:NATIVE_LUNA_OPERATOR.id,role:'owner',createdBy:NATIVE_LUNA_OPERATOR.id}]);
    assert.deepEqual(value.signup.workspaceMembers,[{workspaceId:workspace.id,userId:NATIVE_LUNA_OPERATOR.id,role:'owner',createdBy:NATIVE_LUNA_OPERATOR.id}]);
    for(const [name,count]of Object.entries(stage==='tail'?NATIVE_LUNA_TAIL_ROW_COUNTS:NATIVE_LUNA_ROW_COUNTS))assert.equal(value.counts['tongs.'+name],count,'synthetic_Luna_count:'+name);
    assert.equal(value.rollouts.length,stage==='tail'?2:1);assert.equal(value.pricingPublications.length,stage==='tail'?2:1);
    const ordered=[...value.rollouts].sort((a,b)=>a.revision-b.revision);
    for(const [index,row]of ordered.entries()){assert.equal(row.route_code,'hearth.chat_completion');assert.equal(row.revision,12+index);assert.equal(row.mode,index===0?'enforce':'halt_new');assert.equal(row.funding_scope,'all');assert.equal(row.cost_policy_revision_id,index===0?'10000000-0000-4000-8000-000000000010':'10000000-0000-4000-8000-000000000011');}
    const publications=value.pricingPublications.map(row=>row.id).sort();assert.deepEqual(publications,(stage==='tail'?['db0f0843-b67f-498b-9657-5843f92b2441','b4c4472f-0325-4c2e-b2ef-9aef5e59e64c']:['db0f0843-b67f-498b-9657-5843f92b2441']).sort());
    assert.ok(value.pricingPublications.every(row=>row.action==='published'));
    assert.equal(value.historyCount,stage==='tail'?55:24);assert.equal(value.historyHead,stage==='tail'?'20261211234322':NATIVE_LUNA_FIXTURE.prefixHead);
    if(stage==='tail')digest(expected.historyVersionsSha256,'reviewed_tail_membership');
    assert.equal(value.historyVersionsSha256,stage==='tail'?expected.historyVersionsSha256:NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256);
  }
  return {stage,profile:NATIVE_LUNA_FIXTURE.profile,financialFingerprintSha256:value.financialFingerprintSha256,
    stateSha256:sha(JSON.stringify(value)),syntheticOnly:true,authenticEvidence:false,certified:false};
}

export function compileNativeLunaFixture(fixtureBytes,binding,now=Date.now()){
  assert.ok(Buffer.isBuffer(fixtureBytes)&&fixtureBytes.length===NATIVE_LUNA_FIXTURE.bytes,'exact_canonical_Luna_bytes');assert.equal(sha(fixtureBytes),NATIVE_LUNA_FIXTURE.sha256,'canonical_Luna_source_changed');
  assert.equal(binding?.candidate,NATIVE_LUNA_FIXTURE.canonicalSource);assert.equal(binding.ownerAuthorizationReference,'owner-20261213-h444-er1-native-proof-stage');
  assert.match(binding.operationId??'',/^[a-f0-9-]{36}$/);assert.match(binding.target?.containerId??'',/^[a-f0-9]{64}$/);
  assert.equal(binding.target.name,'forge-h444-er1-2205f33d-native-'+binding.operationId.replaceAll('-','').slice(0,8)+'-db');
  assert.match(binding.target.systemIdentifier??'',/^[0-9]{1,20}$/);assert.equal(binding.target.database,'postgres');
  assert.equal(binding.operator,'root-native-operator');assert.equal(binding.reviewer,'independent-native-reviewer');
  for(const field of ['sourceReviewSha256','prefixIndependentReviewSha256','prefixStateReceiptSha256'])digest(binding[field],field);
  const start=Date.parse(binding.window?.notBefore),cutoff=Date.parse(binding.window?.dispatchBefore),end=Date.parse(binding.window?.expiresAt);
  assert.ok([start,cutoff,end,now].every(Number.isFinite)&&now>=start&&now<cutoff&&cutoff-start<=25*60000&&end-start<=30*60000&&end-cutoff>=5*60000,'bounded_Luna_dispatch_window');
  // Session bounds deliberately survive the guard COMMIT and remain active in
  // the exact original fixture's own BEGIN/COMMIT transaction.
  const guardSql=`SET statement_timeout='15s';SET lock_timeout='2s';SET idle_in_transaction_session_timeout='15s';SET transaction_timeout='30s';\nBEGIN;
DO $native_luna_prefix$ DECLARE n bigint;head text;versions text;BEGIN
 IF current_user<>'postgres' OR current_database()<>'postgres' OR (select system_identifier::text from pg_catalog.pg_control_system())<>${lit(binding.target.systemIdentifier)}
 OR clock_timestamp()<${lit(binding.window.notBefore)}::timestamptz OR clock_timestamp()>=${lit(binding.window.dispatchBefore)}::timestamptz
 OR (select lineage from forge_meta.database_lineage where singleton) is distinct from 'baseline-v1' THEN RAISE EXCEPTION 'Reviewed synthetic Luna target/window required' USING ERRCODE='42501';END IF;
 SELECT count(*),max(version),string_agg(version,E'\\n' order by version) INTO n,head,versions FROM supabase_migrations.schema_migrations;
 IF n<>24 OR head<>'20261104071802' OR encode(extensions.digest(convert_to(versions,'UTF8'),'sha256'),'hex')<>${lit(NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256)} THEN RAISE EXCEPTION 'Exact normal 24-version Luna prefix required' USING ERRCODE='23514';END IF;
 IF ${runtimeInvalid} THEN RAISE EXCEPTION 'Exact canonical non-spending Test seed required' USING ERRCODE='23514';END IF;
 IF ${NATIVE_LUNA_IDENTITY_RELATIONS.map(name=>`exists(select 1 from ${name})`).join('\n OR ')}
 OR ${allEmpty} THEN RAISE EXCEPTION 'Luna fixture requires exact non-spending synthetic predecessor' USING ERRCODE='23514';END IF;
 PERFORM set_config('forge.provider_alignment_fixture','disposable-baseline-v1',false);
END $native_luna_prefix$;COMMIT;\n`;
  const sql=guardSql+NATIVE_LUNA_ROUTE_GUARD_SQL+'\n'+fixtureBytes.toString('utf8')+"\nselect set_config('forge.provider_alignment_fixture','',false);\nRESET statement_timeout;RESET lock_timeout;RESET idle_in_transaction_session_timeout;RESET transaction_timeout;\n";
  return {schema:'forge.h444-er1-native-luna-invocation.v1',binding,fixture:NATIVE_LUNA_FIXTURE,sql,sqlSha256:sha(sql),
    syntheticOnly:true,intentionallySeedsPublishedPricing:true,intentionallySeedsEnforcePredecessor:true,
    normalCliContinuationRequired:true,emptyBaselineCertification:false,authenticEvidence:false,financialActivation:false,certified:false};
}
