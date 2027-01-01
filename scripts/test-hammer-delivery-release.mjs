import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stageGate,predecessor,checkPrefix,digest,laneProof,longFormSurface,longFormMigration} from './lib/hammer-delivery-gate.mjs';
const {identityFor,windowId,recordOnce,checkReceipts}=stageGate('476');

// All package receipts live only in memory under a synthetic Git identity.
const candidate='a'.repeat(40),identity=identityFor(candidate),binding='d'.repeat(64);
const iso=delta=>new Date(Date.now()+delta).toISOString();
function fixture(){
 const proof={source:candidate,predecessor,
   migration:identity.migrationSha256,completedAt:iso(-100000),lanes:['permissive','restrictive'].map(laneProof)};
 const review={identity:structuredClone(identity),proofSha256:digest(proof),verdict:'APPROVED_476_ONLY',
   reviewers:['/root/hammer_requirements','/root/groups_review'],ciHead:candidate,ciConclusion:'success',ciRun:'1234',frozenRun:'1235',checksPassed:17,mechanismTests:'passed',reviewedAt:iso(-80000)};
 const approval={identity:structuredClone(identity),owner:'Joe',operator:'Codex',decision:'APPROVE_TARGETED_476_ONLY',
   acceptResidualRisk:true,approvedAt:iso(-60000),startsAt:iso(-40000),endsAt:iso(2000000)};
 const recovery={schema:'forge.hosted-recovery-readiness.v1',backup_kind:'daily',project_ref:identity.projectRef,
   verified_at:iso(-50000),latest_restorable_at:iso(-3600000),restore_scope_acknowledged:true,
   unrelated_data_impact_acknowledged:true,recovery_operator:'Joe',restore_authorizer:'Joe',
   owner_approval_reference:windowId+':'+identity.migrationSha256,dashboard_verified:true};
 const custody={observedAt:recovery.verified_at,storageBodiesExcluded:true,restoreAuthorized:false};
 const map=new Map([['linux-'+candidate+'.json',proof],['independent-476-'+candidate+'.json',review],
   [windowId+'-owner.json',approval],[windowId+'-recovery.json',recovery],[windowId+'-custody.json',custody]]);
 const storage={exists:k=>map.has(k),load:k=>{assert.ok(map.has(k));return structuredClone(map.get(k));},
   record:(k,v)=>{assert.ok(!map.has(k));map.set(k,structuredClone(v));}};
 const call=(phase,hash=binding,token=windowId)=>checkReceipts({candidate,phase,binding:hash,authorization:token},storage);
 return {storage,call,approval,review,proof,recovery,custody,map};
}
test('owner, candidate, CI, financial evidence and exact window fail closed',()=>{
 for(const change of [
   f=>f.approval.identity.projectRef='other',f=>f.approval.identity.candidate='b'.repeat(40),
   f=>f.approval.identity.migrationSha256=binding,f=>f.approval.identity.window='spent',
   f=>f.map.delete(windowId+'-owner.json'),f=>f.approval.operator='other',f=>f.approval.identity.migrationPath='wrong',
   f=>f.review.checksPassed=16,f=>f.review.reviewers.pop(),f=>f.review.frozenRun=f.review.ciRun,
   f=>f.approval.owner='other',f=>f.approval.acceptResidualRisk=false,f=>f.approval.endsAt=iso(-1),
   f=>f.approval.startsAt=iso(2000),f=>f.approval.endsAt=iso(3600001),f=>f.approval.decision='draft',
   f=>f.proof.lanes.pop(),f=>f.proof.lanes[0].protectedUnchanged=false,f=>f.proof.lanes[1].delta=binding,f=>f.proof.lanes[0].crossFamily=false,f=>f.proof.lanes[1].surfaces[2]=binding,f=>f.review.proofSha256=binding,
   f=>f.review.ciHead='other',f=>f.review.ciConclusion='pending',f=>f.review.verdict='rejected',
   f=>f.custody.restoreAuthorized=true,f=>f.recovery.latest_restorable_at=iso(-49*3600000),
   f=>f.recovery.latest_restorable_at=iso(-200000).slice(0,-1),f=>f.recovery.dashboard_verified=false,
   f=>f.recovery.project_ref='other',f=>f.recovery.unrelated_data_impact_acknowledged=false,
   f=>{f.custody.observedAt=f.recovery.verified_at=iso(-25*3600000);f.recovery.latest_restorable_at=iso(-30*3600000);}
 ]){
   const f=fixture();change(f);assert.throws(()=>f.call('inspect'),undefined,String(change));
 }
});
test('preflight, exactly one claim, interruption containment and protected post-verification',()=>{
 const {call,map}=fixture();
 assert.throws(()=>call('verify'));
 assert.throws(()=>call('consume'));
 call('inspect');call('preflight');
 assert.throws(()=>call('preflight'));
 assert.equal(call('check').protectedSha256,binding);
 assert.throws(()=>call('consume',binding,'wrong'));
 assert.throws(()=>call('consume','1'.repeat(64)));
 assert.ok(call('consume').deadline>Date.now());
 // No dispatch result. Even an uncertain claim permits only read-only reconciliation.
 for(const phase of ['inspect','preflight','check','consume'])assert.throws(()=>call(phase));
 assert.equal(call('verify').protectedSha256,binding);
 assert.throws(()=>call('confirm','2'.repeat(64)));
 call('close');call('confirm');call('confirm');
 assert.ok(map.has(windowId+'-verified.json'));
 assert.throws(()=>call('consume'));
});
test('changed package after preflight or partially written claim cannot dispatch',()=>{
 const f=fixture();f.call('preflight');f.approval.endsAt=iso(5000);
 assert.throws(()=>f.call('consume'));
 const other=fixture();other.call('preflight');other.map.set(windowId+'-consumed.json',null);
 assert.throws(()=>other.call('consume'));assert.throws(()=>other.call('verify'));
});
test('exclusive receipt creation preserves the first writer',()=>{
 const dir=mkdtempSync(join(tmpdir(),'henry-receipt-')),file=join(dir,'synthetic.json');
 try{
   recordOnce(file,{fixture:1});assert.throws(()=>recordOnce(file,{fixture:2}),{code:'EEXIST'});
   assert.deepEqual(JSON.parse(readFileSync(file)),{fixture:1});
 }finally{unlinkSync(file);rmdirSync(dir);}
});


import {createHash} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';

test('release prefix binds the exact reviewed candidate, checksum and only one successor',()=>{
 const files=Array.from({length:477},()=>({}));
 for(const [index,path] of ['20270101041326_hammer_editorial_pointer_integrity.sql',identity.migrationPath.split('/').at(-1),stageGate('477').identityFor(candidate).migrationPath.split('/').at(-1)].entries()){
   const file='supabase/migrations/'+path;
   files[474+index]={version:path.slice(0,14),path:file,sha256:createHash('sha256').update(readFileSync(file)).digest('hex')};
 }
 checkPrefix(candidate,candidate,files);
 const [successorName,sha]=longFormMigration;
 const successor={path:'supabase/migrations/'+successorName,version:successorName.slice(0,14),sha256:sha};
 assert.equal(createHash('sha256').update(readFileSync('docs/database/proposals/'+successorName)).digest('hex'),sha);
 checkPrefix(candidate,candidate,files.concat(successor),'478');
 assert.throws(()=>checkPrefix(candidate,candidate,files,'478'));
 assert.throws(()=>checkPrefix(candidate,candidate,files.concat(successor),'477'));
 assert.throws(()=>checkPrefix(candidate,candidate,files.concat({...successor,sha256:binding}),'478'));
 assert.throws(()=>checkPrefix(candidate,'b'.repeat(40),files));
 assert.throws(()=>checkPrefix(candidate,candidate,files.concat(files.at(-1))));
 for(const n of [474,475,476])for(const patch of [{version:'wrong'},{path:'wrong'},{sha256:binding}]){
   const copy=files.slice();
   copy[n]={...copy[n],...patch};
   assert.throws(()=>checkPrefix(candidate,candidate,copy));
 }
});
test('477 depends on verified 476 on the same commit and a separate single-use approval',()=>{
 const f=fixture(),next=stageGate('477'),id=next.identityFor(candidate);
 const call=(phase,authorization=id.window)=>next.checkReceipts({candidate,phase,authorization,binding},f.storage);
 f.map.set('independent-477-'+candidate+'.json',{...f.review,identity:id,verdict:'APPROVED_477_ONLY'});
 f.map.set(id.window+'-owner.json',{...f.approval,identity:id,decision:'APPROVE_TARGETED_477_ONLY'});
 f.map.set(id.window+'-recovery.json',{...f.recovery,owner_approval_reference:id.window+':'+id.migrationSha256});
 f.map.set(id.window+'-custody.json',f.custody);
 assert.throws(()=>call('inspect'));
 f.call('preflight');f.call('consume');
 assert.throws(()=>call('preflight'));
 f.call('close');
 const close=f.map.get(windowId+'-applied.json');
 close.protectedSha256='0'.repeat(64);
 assert.throws(()=>call('preflight'));
 close.protectedSha256=binding;
 assert.throws(()=>call('preflight'));
 const post={identity:close.identity,closureSha256:digest(close),reviewedAt:iso(0),reviewer:'/root/groups_review',verdict:'VERIFIED_476'};
 f.map.set(windowId+'-post-review.json',post);
 call('preflight');
 assert.throws(()=>call('consume',windowId));
 call('consume');call('close');
 assert.throws(()=>call('consume'));
 const onward=stageGate('478'),successor=onward.identityFor(candidate);
 const act=(phase,authorization=successor.window)=>onward.checkReceipts({candidate,phase,authorization,binding},f.storage);
 assert.throws(()=>act('inspect'));
 const closure=f.map.get(id.window+'-applied.json');
 f.map.set(id.window+'-post-review.json',{...post,identity:closure.identity,closureSha256:digest(closure),reviewedAt:iso(0),verdict:'VERIFIED_477'});
 const longForm=['permissive','restrictive'].map(lane=>({lane,migrationSha256:longFormMigration[1],
   catalog:'bf506e9776a5aa33690e328f76a7081300f7294757e4d191827e852f47cf3e5d',surface:longFormSurface,
   protectedUnchanged:true,interruptedUpload:true,fencedPublication:true}));
 const proof={...f.proof,longForm};
 f.map.set('linux-'+candidate+'.json',proof);
 f.map.set('independent-478-'+candidate+'.json',{...f.review,proofSha256:digest(proof),identity:successor,verdict:'APPROVED_478_ONLY',importDrainRequired:true});
 const approval={...f.approval,identity:successor,decision:'APPROVE_TARGETED_478_ONLY',rollbackRetainsAttestation:true};
 f.map.set(successor.window+'-owner.json',approval);
 f.map.set(successor.window+'-recovery.json',{...f.recovery,owner_approval_reference:successor.window+':'+successor.migrationSha256});
 f.map.set(successor.window+'-custody.json',f.custody);
 assert.throws(()=>act('inspect'));
 approval.importsPausedAndAttestationPrepared=true;
 act('preflight');
 assert.throws(()=>act('consume',id.window));
 act('consume');act('close');
 assert.throws(()=>act('consume'));
});
test('competing processes can commit only one dispatch claim',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hammer475-'));
 const file=join(dir,'consumed.json');
 try{
   const compete=async()=>{
     const child=spawn(process.execPath,['--input-type=module','-e',
      "import {stageGate} from './scripts/lib/hammer-delivery-gate.mjs';const {recordOnce}=stageGate('476');try{recordOnce(process.argv[1],{claimed:true})}catch(e){if(e.code!=='EEXIST')throw e;process.exitCode=2}",file]);
     return (await once(child,'close'))[0];
   };
   assert.deepEqual((await Promise.all([compete(),compete(),compete()])).sort(),[0,2,2]);
   assert.deepEqual(JSON.parse(readFileSync(file)),{claimed:true});
 }finally{unlinkSync(file);rmdirSync(dir);}
});
test('both prefix and verification entrypoints parse and reject invalid stage selection',()=>{
 for(const file of ['prepare-hammer-delivery-prefix','verify-hammer-delivery-release']){
   const path='scripts/'+file+'.mjs';
   execFileSync(process.execPath,['--check',path]);
   assert.throws(()=>execFileSync(process.execPath,[path,'475','observe'],{stdio:'pipe'}));
 }
});
test('retired hosted 478 cannot be selected, even with the superseded token',()=>{
 const script=readFileSync('scripts/invoke-hammer-delivery-release.ps1','utf8');
 const prefix=script.split('$required=')[0];
 assert.match(prefix,/if \(\$Stage -eq 478\) \{ throw '478 withheld\./);
 assert.doesNotMatch(prefix,/Invoke-RestMethod|Start-Process|Invoke-HammerDeliverySequence|Get-Content|supabase db/);
});
test('real PowerShell dispatch control flow with offline transports',()=>{
 for(const stage of ['476','477','478']){
 const result=execFileSync('pwsh',['-NoProfile','-File','scripts/test-hammer-delivery-wrapper.ps1',stage],{encoding:'utf8'});
 assert.ok(result.includes(stage+' wrapper passed'),result);
 }
});
test('a consumed claim can be inspected after expiry but can never dispatch again',()=>{
 const f=fixture();
 f.call('preflight');
 f.call('consume');
 const saved=Date.now;
 try{
   Date.now=()=>saved()+86400001;
   assert.throws(()=>f.call('consume'));
   assert.equal(f.call('verify').protectedSha256,binding);
   f.call('confirm');
 }finally{Date.now=saved;}
});
test('every protected predecessor relation and original policy assertion is retained',()=>{
 const previous=readFileSync('scripts/lib/henry-474-protected.sql','utf8').replaceAll('\r','');
 const current=readFileSync('scripts/lib/hammer-475-protected.sql','utf8').replaceAll('\r','');
 assert.ok(current.endsWith(previous.split('with protected_rows as (\n')[1]));
 for(const name of ['hammer_history_epoch_heads','hammer_history_epoch_atomic_parent_evidence','hammer_history_epoch_head_transitions','henry_model_decisions','henry_model_versions','henry_terms','owner_cost_provider_attempts','owner_cost_valuations','account_admissions','storage.objects','recording_sessions','recording_takes','recording_capture_authorities','workspace_grants','owner_cost_operation_links','supplier_expenses','openai_supplier_expense_obligation_settlement_events','openai_supplier_expense_reconciliation_adjustments','supplier_recovery_claims','supplier_recoveries','accounting_unmatched_provider_events','legacy_credit_opening_balances','legacy_supplier_opening_commitments','ai_credits','ai_credit_corrections','ai_credit_purchases','ai_credit_quotes','ai_credit_quote_usage_components','ai_credit_unfunded_expenses','ai_token_ledger','ai_usage_events','ai_usage_ledger','beta_credit_consumptions','beta_credit_grants','billing_customers','billing_events','billing_one_time_purchases','customer_deposits','customer_deposit_consumptions','customer_deposit_processor_fees','customer_deposit_refunds','customer_product_availability_revisions','customer_subscription_allowance_terms','plan_credit_grants','financial_runtime_environment_revisions','financial_environment_configuration_revisions','openai_text_operation_cost_allocations','openai_text_test_certification_reservations','openai_text_test_certification_reservation_events','openai_text_test_certification_settlements','openai_text_test_certification_operations','openai_text_test_certification_expenses','openai_text_usage_evidence','test_funding_reservations','test_funding_reservation_events','test_paid_execution_settlements','ai_credit_reservation_events'])assert.ok(current.includes(name));
 const ps=readFileSync('scripts/invoke-hammer-delivery-release.ps1','utf8');
 assert.equal(ps.match(/'--yes'/g)?.length,1);
 assert.ok(ps.includes('henry-473-surface.sql'));
 assert.ok(ps.includes('default_transaction_read_only=on'));
 assert.ok(ps.includes('Open-HammerDeliveryLock'));
});
