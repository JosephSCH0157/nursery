// GATE-ONLY bootstrap. It imports no cipher, inspector, source path, or supplied
// module until the Windows parent has assigned and observed its non-breakaway Job.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createInterface} from 'node:readline';
const send=x=>process.stdout.write(JSON.stringify(x)+'\n');
const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
let gated=false,finished=false,sequence=0,gateResolve,gateReject;const pending=new Map();
const gate=new Promise((resolve,reject)=>{gateResolve=resolve;gateReject=reject;});
let received=0;
lines.on('line',line=>{
  try{
    received+=Buffer.byteLength(line);if(received>512*1024)throw Error();const value=JSON.parse(line);
    if(!gated){if(value.type!=='OPEN_GATE'||value.schema!=='forge.h444-er1-confidential-job.v1')throw Error();gated=true;gateResolve(value);return;}
    if(value.type!=='DRAIN_RECEIPT'||!pending.has(value.sequence))throw Error();const waiter=pending.get(value.sequence);pending.delete(value.sequence);
    if(value.receipt?.allClosed!==true||value.receipt?.observation!=='actual-close')throw Error();waiter.resolve(value.receipt);
  }catch{gateReject(Error('PRIVATE_PROTOCOL_REJECTED'));for(const w of pending.values())w.reject(Error('PRIVATE_PROTOCOL_REJECTED'));pending.clear();process.exitCode=2;lines.close();}
});
lines.on('close',()=>{if(!finished){gateReject(Error('PRIVATE_INPUT_CLOSED'));for(const w of pending.values())w.reject(Error('PRIVATE_INPUT_CLOSED'));pending.clear();}});
send({type:'READY',schema:'forge.h444-er1-confidential-job.v1'});
try{
  const config=await gate;
  const processor=config.processor;
  if(!processor||!/^([A-Za-z]:[\\/])/.test(processor.absolutePath)||!/^[a-f0-9]{64}$/.test(processor.sha256))throw Error();
  if(!['h444-er1-confidential-inspection-worker.mjs','h444-er1-confidential-synthetic-worker.mjs'].some(n=>processor.absolutePath.replaceAll('\\','/').endsWith('/'+n)))throw Error();
  const bytes=await readFile(processor.absolutePath);if(createHash('sha256').update(bytes).digest('hex')!==processor.sha256)throw Error();bytes.fill(0);
  const module=await import(pathToFileURL(processor.absolutePath).href);if(typeof module.runConfidentialInspectionWorker!=='function')throw Error();
  const terminationReceipt=()=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});send({type:'DRAIN_CHECK',sequence:id});});
  if(config.binding?.jobAssignedBeforeImport!==true||config.binding?.nonBreakawayJob!==true)throw Error();
  const {validateInspectionStageReceipts,validateInspectionStageReceiptFrame,INSPECTION_STAGE_FRAME_SCHEMA}=await import('./h444-er1-inspection-stage-receipts.mjs');
  const {validateInventoryDiagnosticFields}=await import('./h444-er1-inventory-rejection.mjs');
  let lastStageFrame=null;
  const recordStageReceipt=(snapshot,{final=false}={})=>{
    const frame=validateInspectionStageReceiptFrame({schema:INSPECTION_STAGE_FRAME_SCHEMA,sequence:(lastStageFrame?.sequence??0)+1,final,stageReceipts:snapshot},lastStageFrame);
    send({type:'STAGE_RECEIPT',frame});lastStageFrame=frame;
  };
  const result=await module.runConfidentialInspectionWorker(config.payload,{terminationReceipt,binding:config.binding,recordStageReceipt});
  // Never forward arbitrary diagnostics or a plaintext inventory. These are the
  // inspector's public, low-cardinality result fields only.
  const allowed=new Set(['schema','status','reason','evidenceKind','encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes','complete','restored','certified','plaintextPublished','automaticRetries','terminationVerified','encryptedPublication','stageReceipts','inventoryRejectionCode','legacyProjectionDiagnostic','secretScreenDiagnostic']);
  if(!result||Object.getPrototypeOf(result)!==Object.prototype||Reflect.ownKeys(result).some(k=>typeof k!=='string'||!allowed.has(k)))throw Error();
  if(Object.values(Object.getOwnPropertyDescriptors(result)).some(p=>!p.enumerable||!Object.hasOwn(p,'value')))throw Error();
  if(result.restored!==false||result.certified!==false||result.automaticRetries!==0)throw Error();
  if(!['forge.h444-er1-accepted-dependency-inspection.v1','forge.h444-er1-synthetic-confidential-worker.v1','forge.h444-er1-confidential-worker.v1'].includes(result.schema)||!['INSPECTED_WITH_EXPLICIT_HOLDS','HOLD','SYNTHETIC_ONLY'].includes(result.status))throw Error();
  if(result.reason!==undefined&&!['INSPECTION_OR_SAFEGUARD_REJECTED','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED','WORKER_BINDING_OR_PREREQUISITE_REJECTED'].includes(result.reason))throw Error();
  if(result.evidenceKind!==undefined&&!['accepted-read-only','synthetic-offline'].includes(result.evidenceKind))throw Error();
  if(result.encryptedInventorySha256!==undefined&&!/^[a-f0-9]{64}$/.test(result.encryptedInventorySha256))throw Error();
  for(const key of ['foreignKeyCount','projectionCount'])if(result[key]!==undefined&&(!Number.isSafeInteger(result[key])||result[key]<0||result[key]>1000000))throw Error();
  if(result.holdCodes!==undefined&&(!Array.isArray(result.holdCodes)||result.holdCodes.length>64||result.holdCodes.some(c=>typeof c!=='string'||!/^[-A-Z0-9_]{1,100}$/.test(c))))throw Error();
  for(const key of ['complete','plaintextPublished'])if(result[key]!==undefined&&result[key]!==false)throw Error();
  if(result.terminationVerified!==undefined&&typeof result.terminationVerified!=='boolean')throw Error();
  if(result.encryptedPublication!==undefined&&!['MAY_HAVE_OCCURRED','NOT_STARTED'].includes(result.encryptedPublication))throw Error();
  const requireStages=['forge.h444-er1-accepted-dependency-inspection.v1','forge.h444-er1-confidential-worker.v1'].includes(result.schema);
  if(requireStages&&!Object.hasOwn(result,'stageReceipts'))throw Error();
  const stages=Object.hasOwn(result,'stageReceipts')?validateInspectionStageReceipts(result.stageReceipts):null;
  validateInventoryDiagnosticFields(result,stages);
  if(result.status==='INSPECTED_WITH_EXPLICIT_HOLDS'){
    if(result.schema!=='forge.h444-er1-accepted-dependency-inspection.v1'||!stages||['authentication','inventory','publication'].some(k=>stages[k]!=='COMPLETED')||stages.cleanup!=='VERIFIED'||typeof result.encryptedInventorySha256!=='string')throw Error();
  }
  if(result.status==='HOLD'&&(stages?.publication==='COMPLETED'||['encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes'].some(k=>Object.hasOwn(result,k))))throw Error();
  if(Buffer.byteLength(JSON.stringify(result))>4096)throw Error();
  // The core has returned through finally. No intermediate frame may claim
  // completed publication before cleanup, and this is the final worker fact.
  if(stages)recordStageReceipt(stages,{final:true});
  send({type:'RESULT',result});finished=true;lines.close();process.stdin.destroy();
}catch{finished=true;send({type:'FAULT',reason:'CONFIDENTIAL_WORKER_REJECTED'});process.exitCode=2;lines.close();process.stdin.destroy();}
// No process.exit: actual child/DPAPI handles must drain naturally. Parent still
// independently requires WaitForExit AND observed Job ActiveProcesses=0.
