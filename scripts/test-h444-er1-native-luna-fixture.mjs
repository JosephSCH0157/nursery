import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NATIVE_LUNA_FIXTURE,NATIVE_LUNA_OPERATOR,NATIVE_LUNA_CANONICAL_RUNTIME,NATIVE_LUNA_INACTIVE_ROUTE_POLICY,NATIVE_LUNA_PREFIX_VERSIONS,NATIVE_LUNA_ROW_COUNTS,NATIVE_LUNA_TAIL_ROW_COUNTS,
  NATIVE_LUNA_FINANCIAL_RELATIONS,NATIVE_LUNA_OPERATIONAL_RELATIONS,NATIVE_LUNA_IDENTITY_RELATIONS,NATIVE_LUNA_STATE_SQL,
  NATIVE_LUNA_TAIL_GUARD_SQL,compileNativeLunaFixture,validateNativeLunaState} from './lib/h444-er1-native-luna-fixture.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex'),h=n=>String(n).repeat(64);
const source=()=>readFileSync(NATIVE_LUNA_FIXTURE.path),now=Date.parse('2026-12-13T12:01:00Z');
const binding=()=>({candidate:NATIVE_LUNA_FIXTURE.canonicalSource,ownerAuthorizationReference:'owner-20261213-h444-er1-native-proof-stage',
  operationId:'00000000-0000-4000-8000-000000000001',target:{containerId:h(1),name:'forge-h444-er1-2205f33d-native-00000000-db',systemIdentifier:'123456',database:'postgres'},
  operator:'root-native-operator',reviewer:'independent-native-reviewer',sourceReviewSha256:h(2),prefixIndependentReviewSha256:h(3),prefixStateReceiptSha256:h(4),
  window:{notBefore:'2026-12-13T12:00:00Z',dispatchBefore:'2026-12-13T12:25:00Z',expiresAt:'2026-12-13T12:30:00Z'}});
function state(stage){
  const fixture=stage!=='prefix',tail=stage==='tail',op=NATIVE_LUNA_OPERATOR,org='00000000-0000-4000-8000-000000000011',workspace='00000000-0000-4000-8000-000000000012';
  const counts=Object.fromEntries([...NATIVE_LUNA_IDENTITY_RELATIONS,...NATIVE_LUNA_FINANCIAL_RELATIONS.map(n=>'tongs.'+n)].map(name=>[name,0]));
  counts['tongs.financial_runtime_environment_revisions']=1;
  if(fixture){for(const name of ['auth.users','public.profiles','tongs.platform_operators','tongs.orgs','tongs.org_members','tongs.workspaces','tongs.workspace_members'])counts[name]=1;for(const [name,count]of Object.entries(tail?NATIVE_LUNA_TAIL_ROW_COUNTS:NATIVE_LUNA_ROW_COUNTS))counts['tongs.'+name]=count;}
  return {schema:'forge.h444-er1-native-luna-state.v1',evidenceKind:'synthetic-fixture-state-only',systemIdentifier:'123456',database:'postgres',lineage:'baseline-v1',
    historyCount:tail?55:24,historyHead:tail?'20261211234322':NATIVE_LUNA_FIXTURE.prefixHead,historyVersionsSha256:tail?h(5):NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256,
    financialFingerprintSha256:h(6),financialEnvironment:'test',financialRuntimeConfigured:true,counts,
    runtimeRevisions:[{revision:1,financial_environment:'test',reason:NATIVE_LUNA_CANONICAL_RUNTIME.reason,actor_id:null,created_at:'2026-12-13T12:00:00Z'}],
    routePolicies:fixture?[{...NATIVE_LUNA_INACTIVE_ROUTE_POLICY,created_at:'2026-12-13T12:00:00Z'}]:[],
    principals:fixture?[{id:op.id,email:op.email,aud:'authenticated',role:'authenticated',hasPassword:false}]:[],
    operators:fixture?[{userId:op.id,grantedBy:op.id,reason:op.reason}]:[],
    signup:fixture?{profiles:[op.id],orgs:[{id:org,name:'Personal Org',createdBy:op.id,personalOwnerUserId:op.id}],orgMembers:[{orgId:org,userId:op.id,role:'owner',createdBy:op.id}],
      workspaces:[{id:workspace,name:'My Workspace',createdBy:op.id,orgId:org}],workspaceMembers:[{workspaceId:workspace,userId:op.id,role:'owner',createdBy:op.id}]}:{profiles:[],orgs:[],orgMembers:[],workspaces:[],workspaceMembers:[]},
    rollouts:fixture?[{route_code:'hearth.chat_completion',revision:12,mode:'enforce',funding_scope:'all',cost_policy_revision_id:'10000000-0000-4000-8000-000000000010'},...(tail?[{route_code:'hearth.chat_completion',revision:13,mode:'halt_new',funding_scope:'all',cost_policy_revision_id:'10000000-0000-4000-8000-000000000011'}]:[])]:[],
    pricingPublications:fixture?[{id:'db0f0843-b67f-498b-9657-5843f92b2441',action:'published'},...(tail?[{id:'b4c4472f-0325-4c2e-b2ef-9aef5e59e64c',action:'published'}]:[])]:[],
    authenticEvidence:false,emptyBaselineCertification:false,financialActivation:false,certified:false};
}
test('canonical exact fixture and normal prefix membership are pinned without source alteration',()=>{
  assert.equal(source().length,NATIVE_LUNA_FIXTURE.bytes);assert.equal(sha(source()),NATIVE_LUNA_FIXTURE.sha256);
  assert.equal(NATIVE_LUNA_PREFIX_VERSIONS.length,24);assert.equal(sha(NATIVE_LUNA_PREFIX_VERSIONS.join('\n')),NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256);
  const compiled=compileNativeLunaFixture(source(),binding(),now);
  assert.equal(compiled.sql.split(source().toString()).length,2,'entire original fixture is preserved once');
  assert.equal(compiled.intentionallySeedsPublishedPricing,true);assert.equal(compiled.intentionallySeedsEnforcePredecessor,true);
  assert.equal(compiled.normalCliContinuationRequired,true);assert.equal(compiled.emptyBaselineCertification,false);assert.equal(compiled.certified,false);
  assert.doesNotMatch(compiled.sql,/insert\s+into\s+(?:supabase_migrations|forge_meta)|migration\s+repair|include-all|disable\s+trigger|session_replication_role/i);
});
test('guard binds actual physical target, exact history and canonical non-spending precursor before disposable marker',()=>{
  const compiled=compileNativeLunaFixture(source(),binding(),now);
  assert.match(compiled.sql,/pg_catalog\.pg_control_system/);assert.match(compiled.sql,/n<>24/);assert.match(compiled.sql,/head<>'20261104071802'/);
  assert.ok(compiled.sql.indexOf('Luna fixture requires exact non-spending synthetic predecessor')<compiled.sql.indexOf("set_config('forge.provider_alignment_fixture'"));
  for(const name of NATIVE_LUNA_OPERATIONAL_RELATIONS)assert.ok(compiled.sql.includes('exists(select 1 from tongs.'+name+')'));
  for(const name of NATIVE_LUNA_IDENTITY_RELATIONS)assert.ok(compiled.sql.includes('exists(select 1 from '+name+')'));
});
test('derived prerequisite remains one exact inactive route and cannot carry an enforced route into recovery',()=>{
  const v=state('post-fixture');assert.equal(validateNativeLunaState(v,'post-fixture',{systemIdentifier:'123456'}).certified,false);
  for(const changed of [[],[{...v.routePolicies[0],rollout_mode:'enforce'}],[{...v.routePolicies[0],byo_supported:false}],
    [{...v.routePolicies[0],notes:'unreviewed'}],[...v.routePolicies,v.routePolicies[0]]])
    assert.throws(()=>validateNativeLunaState({...v,routePolicies:changed},'post-fixture',{systemIdentifier:'123456'}));
  assert.throws(()=>validateNativeLunaState({...state('prefix'),routePolicies:v.routePolicies},'prefix',{systemIdentifier:'123456'}));
  assert.match(NATIVE_LUNA_TAIL_GUARD_SQL,/Exact inactive synthetic route prerequisite required/);
});
test('session timing bounds remain active across guard COMMIT and verbatim fixture BEGIN',()=>{
  const compiled=compileNativeLunaFixture(source(),binding(),now),fixtureAt=compiled.sql.indexOf(source().toString());
  for(const setting of ['statement_timeout','lock_timeout','idle_in_transaction_session_timeout','transaction_timeout']){
    assert.ok(compiled.sql.indexOf('SET '+setting)<fixtureAt);assert.ok(compiled.sql.indexOf('RESET '+setting)>fixtureAt+source().length);
  }
  assert.match(compiled.sql,/END \$native_luna_prefix\$;COMMIT;/);assert.doesNotMatch(compiled.sql.slice(0,fixtureAt),/SET LOCAL/);
});
test('altered source, candidate, target, reviewer or expired window is rejected without execution',()=>{
  const changed=Buffer.from(source());changed[0]^=1;assert.throws(()=>compileNativeLunaFixture(changed,binding(),now),/source_changed/);
  for(const alter of [b=>b.candidate=h(0).slice(0,40),b=>b.target.systemIdentifier='not-native',b=>b.target.containerId='friendly-name',b=>b.target.name='other',b=>b.reviewer=b.operator,b=>b.prefixIndependentReviewSha256='',b=>b.window.dispatchBefore=b.window.expiresAt]){
    const b=binding();alter(b);assert.throws(()=>compileNativeLunaFixture(source(),b,now));
  }
  assert.throws(()=>compileNativeLunaFixture(source(),binding(),Date.parse('2026-12-13T12:25:00Z')),/dispatch_window/);
});
test('all direct relation counts are defined by genuine B1 plus its exact prefix, with no absence waiver',()=>{
  const paths=['database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql',...readdirSync('supabase/migrations').filter(name=>/^\d{14}_/.test(name)&&name.slice(0,14)>='20261022000000'&&name.slice(0,14)<=NATIVE_LUNA_FIXTURE.prefixHead).map(name=>'supabase/migrations/'+name)];
  const text=paths.map(path=>readFileSync(path,'utf8')).join('\n');
  for(const name of NATIVE_LUNA_FINANCIAL_RELATIONS)assert.match(text,new RegExp('create\\s+(?:unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?"?tongs"?\\."?'+name+'"?(?:\\s|\\()','i'),name+' must genuinely exist at prefix');
  assert.doesNotMatch(NATIVE_LUNA_TAIL_GUARD_SQL,/to_regclass.*is null|undefined_table|exception when others/i);
});
test('state query avoids PostgreSQL 100-argument object limit and reports canonical runtime configuration',()=>{
  assert.ok(NATIVE_LUNA_FINANCIAL_RELATIONS.length+NATIVE_LUNA_IDENTITY_RELATIONS.length>50);
  assert.match(NATIVE_LUNA_STATE_SQL,/'counts',\(select jsonb_object_agg\(name,n\) from\(values /);
  assert.doesNotMatch(NATIVE_LUNA_STATE_SQL,/tongs\._current_financial_environment\(/);
  assert.match(NATIVE_LUNA_STATE_SQL,/'financialRuntimeConfigured',exists/);assert.match(NATIVE_LUNA_STATE_SQL,/'vaultRelation',to_regclass\('vault.secrets'\)/);
  assert.match(NATIVE_LUNA_STATE_SQL,/'runtimeRevisions',\(select coalesce\(jsonb_agg\(to_jsonb\(r\)/);
});
test('three real-state shapes are explicitly synthetic and preserve enforced precursor/final halt',()=>{
  for(const stage of ['prefix','post-fixture','tail']){
    const result=validateNativeLunaState(state(stage),stage,{systemIdentifier:'123456',historyVersionsSha256:h(5)});
    assert.equal(result.stage,stage);assert.equal(result.syntheticOnly,true);assert.equal(result.authenticEvidence,false);assert.equal(result.certified,false);
  }
  assert.match(NATIVE_LUNA_TAIL_GUARD_SQL,/revision=12[\s\S]+mode='enforce'/);assert.match(NATIVE_LUNA_TAIL_GUARD_SQL,/revision=13[\s\S]+mode='halt_new'/);
});
test('additional principal, unknown/missing relation, active runtime, funding or missing halt never pass',()=>{
  for(const mutate of [v=>v.counts['auth.users']=2,v=>delete v.counts['tongs.funding_reservations'],v=>v.counts['tongs.EXTRA']=0,
    v=>v.financialEnvironment='live',v=>v.financialRuntimeConfigured=false,v=>v.counts['tongs.funding_reservations']=1,
    v=>v.counts['tongs.credential_lifecycle_records']=1,v=>v.rollouts[1].mode='enforce',v=>v.principals[0].hasPassword=true,
    v=>v.signup.workspaceMembers[0].userId='unrelated',v=>v.counts['tongs.workspaces']=0,
    v=>v.runtimeRevisions[0].revision=2,v=>v.runtimeRevisions[0].actor_id=NATIVE_LUNA_OPERATOR.id,
    v=>v.runtimeRevisions[0].reason='Unapproved replacement',v=>v.runtimeRevisions.push({...v.runtimeRevisions[0],revision:2})]){
    const value=state('tail');mutate(value);assert.throws(()=>validateNativeLunaState(value,'tail',{systemIdentifier:'123456',historyVersionsSha256:h(5)}));
  }
});
test('normal shared migration installs exactly the canonical non-spending Test seed before prefix24',()=>{
  const path='supabase/migrations/20261103234636_repair_shared_spending_quote_financial_environment.sql',text=readFileSync(path,'utf8');
  assert.ok(NATIVE_LUNA_PREFIX_VERSIONS.includes('20261103234636'));
  const seed=text.split('$runtime_seed$')[1];assert.ok(seed,'actual normal migration seed block');
  assert.match(seed,/if v_count = 0 then\s+insert into tongs\.financial_runtime_environment_revisions/);
  assert.match(seed,/values\s*\(\s*1,\s*'test',\s*'Development and beta use Stripe Test through the canonical financial path\.',\s*null\s*\)/);
  assert.match(seed,/elsif v_count <> 1[\s\S]+revision = 1[\s\S]+actor_id is null/);
  assert.doesNotMatch(seed,/\b(?:update|delete|truncate)\b/i);
  const compiled=compileNativeLunaFixture(source(),binding(),now);
  assert.match(compiled.sql,/Exact canonical non-spending Test seed required/);
  assert.doesNotMatch(compiled.sql,/insert into tongs\.financial_runtime_environment_revisions|update tongs\.financial_runtime_environment_revisions|delete from tongs\.financial_runtime_environment_revisions/i);
});
test('all55 normal migration direct financial DML is confined to the seed and unchanged Luna alignment',()=>{
  const paths=readdirSync('supabase/migrations').filter(name=>/^\d{14}_/.test(name)&&name.slice(0,14)>='20261022000000').sort();
  assert.equal(paths.length,54,'reviewed shared-tail inventory');
  const direct=[];
  for(const path of paths){
    let text=readFileSync('supabase/migrations/'+path,'utf8').replace(/--[^\n]*|\/\*[\s\S]*?\*\//g,' ');
    // Stored function bodies are installed, not invoked by migration discovery.
    // This contract audits direct source DML, including DO blocks; it is not a
    // generic SQL safety parser or permission to execute dynamic SQL.
    text=text.replace(/\bcreate\s+(?:or\s+replace\s+)?function\b[\s\S]*?\bas\s+(\$[A-Za-z0-9_]*\$)[\s\S]*?\1\s*;/gi,' ');
    text=text.replace(/'(?:''|[^'])*'/g,"''");
    assert.doesNotMatch(text,/\b(?:select|perform|call)\s+(?:"?(?:tongs|public)"?\.)"?[a-z_]+"?\s*\(/i,path+' must not invoke a financial installer outside a stored function');
    const tables=[...text.matchAll(/\b(?:insert\s+into|update|delete\s+from)\s+(?:"?tongs"?\.)"?([a-z_]+)"?/gi)].map(match=>match[1]).filter(name=>NATIVE_LUNA_FINANCIAL_RELATIONS.includes(name));
    if(tables.length)direct.push({path,tables:[...new Set(tables)].sort()});
  }
  assert.deepEqual(direct,[
    {path:'20261103234636_repair_shared_spending_quote_financial_environment.sql',tables:['financial_runtime_environment_revisions']},
    {path:'20261104143249_align_provider_requests_and_luna_financial_authority.sql',tables:['openai_text_cost_policy_revisions','openai_text_rate_condition_revisions','openai_text_rollout_revisions','private_pricing_cost_components','private_pricing_publications','private_pricing_revision_markup_sources','private_pricing_revisions']},
  ]);
});
