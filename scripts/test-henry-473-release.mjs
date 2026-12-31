import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkReceipts,recordOnce,identityFor,digest,laneProof,windowId} from './lib/henry-473-gate.mjs';

// All package receipts live only in memory under a synthetic Git identity.
const candidate='a'.repeat(40),identity=identityFor(candidate),binding='d'.repeat(64);
const iso=delta=>new Date(Date.now()+delta).toISOString();
function fixture(){
 const proof={source:candidate,predecessor:'d5879882954cc5d114910e1f4b88232f033e00e8',
   migration:identity.migrationSha256,completedAt:iso(-100000),lanes:['permissive','restrictive'].map(laneProof)};
 const review={identity:structuredClone(identity),proofSha256:digest(proof),verdict:'APPROVED_473_ONLY',
   reviewers:['/root/henry_gate','/root/henry_runtime'],ciHead:candidate,ciConclusion:'success',ciRun:'1234',reviewedAt:iso(-80000)};
 const approval={identity:structuredClone(identity),owner:'Joe',operator:'Codex',decision:'APPROVE_TARGETED_473_ONLY',
   acceptResidualRisk:true,approvedAt:iso(-60000),startsAt:iso(-40000),endsAt:iso(2000000)};
 const recovery={schema:'forge.hosted-recovery-readiness.v1',backup_kind:'daily',project_ref:identity.projectRef,
   verified_at:iso(-50000),latest_restorable_at:iso(-3600000),restore_scope_acknowledged:true,
   unrelated_data_impact_acknowledged:true,recovery_operator:'Joe',restore_authorizer:'Joe',
   owner_approval_reference:windowId+':'+identity.migrationSha256,dashboard_verified:true};
 const custody={observedAt:recovery.verified_at,storageBodiesExcluded:true,restoreAuthorized:false};
 const map=new Map([['linux-'+candidate+'.json',proof],['independent-'+candidate+'.json',review],
   [windowId+'-owner.json',approval],['recovery.json',recovery],['custody.json',custody]]);
 const storage={exists:k=>map.has(k),load:k=>{assert.ok(map.has(k));return structuredClone(map.get(k));},
   record:(k,v)=>{assert.ok(!map.has(k));map.set(k,structuredClone(v));}};
 const call=(phase,hash=binding,token=windowId)=>checkReceipts({candidate,phase,binding:hash,authorization:token},storage);
 return {call,approval,review,proof,recovery,custody,map};
}
test('owner, candidate, CI, financial evidence and exact window fail closed',()=>{
 for(const change of [
   f=>f.approval.identity.projectRef='other',f=>f.approval.identity.candidate='b'.repeat(40),
   f=>f.approval.identity.migrationSha256=binding,f=>f.approval.identity.window='spent',
   f=>f.approval.owner='other',f=>f.approval.acceptResidualRisk=false,f=>f.approval.endsAt=iso(-1),
   f=>f.approval.startsAt=iso(2000),f=>f.approval.endsAt=iso(3600001),f=>f.approval.decision='draft',
   f=>f.proof.lanes.pop(),f=>f.proof.lanes[1].historicalPre=binding,f=>f.review.proofSha256=binding,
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
test('bounded wrapper retains the historical pins and every legacy protected relation',()=>{
 const ps=readFileSync('scripts/invoke-henry-473-release.ps1','utf8');
 const proof=laneProof('permissive');
 for(const val of ['159:1:3:'+proof.historicalPre,'183:1:3:'+proof.historicalPost,windowId])assert.ok(ps.includes(val));
 assert.equal(ps.match(/'--yes'/g)?.length,1);
 assert.ok(ps.indexOf("Read-Henry473Gate 'consume'")<ps.indexOf("'--yes'"));
 assert.ok(ps.includes("Test-Henry473State $Stage $false"));
 const prior=readFileSync('scripts/invoke-anvil-472-release.ps1','utf8').match(/\$tables=@\((.*?)\)/)[1];
 const sql=readFileSync('scripts/lib/henry-473-protected.sql','utf8');
 for(const name of [...prior.replaceAll("'","").split(','),'henry_events','henry_message_state','henry_user_preferences',
   'account_admission_events','account_authority_classification_events']){
   assert.ok(sql.includes('from tongs.'+name+' t'),name);
 }
 assert.ok(sql.includes('from storage.objects t'));
});
