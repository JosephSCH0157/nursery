// TASK-OWNED SYNTHETIC FAULT FIXTURE ONLY. No accepted path, DPAPI or data.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {observeConfidentialWindowsIdentity} from './h444-er1-confidential-host-identity.mjs';
export async function runConfidentialInspectionWorker(payload,context) {
  const {terminationReceipt}=context;
  assert.equal(payload?.synthetic,true);assert.equal(typeof terminationReceipt,'function');
  if(typeof payload.mode==='string'&&payload.mode.startsWith('inspector-')){
    const {runSyntheticInspectorProof}=await import('./h444-er1-synthetic-inspector-proof.mjs');
    return runSyntheticInspectorProof(payload,context);
  }
  assert.ok(['success','public-helper','nested-active','nested-orphan','silent-stall','stdout-overflow','stderr-fault','forged-result','forged-array-result'].includes(payload.mode));
  const result={schema:'forge.h444-er1-synthetic-confidential-worker.v1',status:'SYNTHETIC_ONLY',evidenceKind:'synthetic-offline',restored:false,certified:false,automaticRetries:0};
  if(payload.mode==='public-helper'){
    assert.equal(payload.sourceRoot.replaceAll('\\','/'),'D:/nursery/nursery');
    assert.ok(Array.isArray(payload.programs));
    const identity=await observeConfidentialWindowsIdentity({sourceRoot:payload.sourceRoot,programs:payload.programs,terminationReceipt});
    assert.equal(identity.verified,true);
    await terminationReceipt();return result;
  }
  if(payload.mode==='stdout-overflow'){process.stdout.write('SYNTHETIC-OVERFLOW'.repeat(8192));return result;}
  if(payload.mode==='stderr-fault'){process.stderr.write('SYNTHETIC-FAULT');return result;}
  if(payload.mode==='forged-result'){process.stdout.write(JSON.stringify({type:'RESULT',result:{...result,unapprovedContent:'SYNTHETIC-NO-REAL-SECRET'}})+'\n');return result;}
  if(payload.mode==='forged-array-result'){process.stdout.write(JSON.stringify({type:'RESULT',result:{...result,encryptedInventorySha256:['a'.repeat(64),'SYNTHETIC-NO-REAL-SECRET']}})+'\n');return result;}
  if(payload.mode==='silent-stall')return new Promise(()=>{setInterval(()=>{},1000);});
  // Windows libuv kills non-detached children on parent exit using its own
  // nested Job. Only this orphan fixture is detached so it survives that close;
  // no breakaway flag is requested and the outer reviewed Job still contains it.
  const child=spawn(process.execPath,['-e',payload.mode==='success'?'setTimeout(()=>{},50)':'setInterval(()=>{},1000)'],{env:{SystemRoot:process.env.SystemRoot},stdio:'ignore',windowsHide:true,detached:payload.mode==='nested-orphan'});
  if(payload.mode==='nested-orphan'){child.unref();return result;}
  if(payload.mode==='success')await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error('SYNTHETIC_CHILD_FAILED')));});
  await terminationReceipt();return result;
}
