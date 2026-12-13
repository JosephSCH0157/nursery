import assert from 'node:assert/strict';
import test from 'node:test';
import {hasHearthDraftChangedSinceApproval,isScriptApprovalStateEqual,NO_CANONICAL_SCRIPT_APPROVAL} from '../src/lib/hearth-approval-authority';
const text='[s1]A reviewed script.\n[/s1]\n';
const ready={scriptHash:'a'.repeat(64),scriptRevision:3};
const approval={hasApprovedScript:true,approvedScriptVersion:7,approvedAt:1000,approvedScriptText:text,approvedScriptHash:ready.scriptHash,approvedSourceFileRevision:ready.scriptRevision};
test('reload and session restoration use exact approved content, independent of draft/approval clocks',()=>{
  for(const approvedAt of [1,1000,999999,null]){
    assert.equal(hasHearthDraftChangedSinceApproval({...approval,approvedAt},text,ready),false);
  }
  assert.equal(hasHearthDraftChangedSinceApproval(approval,'\ufeff'+text.replaceAll('\n','\r\n'),ready),false);
});
test('editing approved bytes invalidates readiness immediately, even without a newer timestamp',()=>{
  for(const body of [text+' ',text.replace('reviewed','different'),'','[s1]Other workpiece.[/s1]'])
    assert.equal(hasHearthDraftChangedSinceApproval(approval,body,ready),true);
});
test('a Ready cache or milestone cannot replace missing canonical approval content',()=>{
  assert.equal(hasHearthDraftChangedSinceApproval(NO_CANONICAL_SCRIPT_APPROVAL,text,ready),true);
  assert.equal(hasHearthDraftChangedSinceApproval({...approval,approvedScriptText:undefined},text,ready),true);
  assert.equal(hasHearthDraftChangedSinceApproval(approval,null,ready),true);
  assert.equal(hasHearthDraftChangedSinceApproval(NO_CANONICAL_SCRIPT_APPROVAL,text),false);
  assert.equal(hasHearthDraftChangedSinceApproval(approval,text,{...ready,scriptHash:'b'.repeat(64)}),true);
  assert.equal(hasHearthDraftChangedSinceApproval(approval,text,{...ready,scriptRevision:4}),true);
});
test('approval equality includes current canonical content, not merely version and time',()=>{
  assert.equal(isScriptApprovalStateEqual(approval,{...approval,approvedScriptText:text+' '}),false);
  assert.equal(isScriptApprovalStateEqual(approval,{...approval}),true);
});
