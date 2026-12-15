// Import ONLY after the reviewed parent assigns the gated process to its
// non-breakaway Windows Job. No top-level cipher, filesystem or process call.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectAcceptedRecoveryDependencies} from './h444-er1-accepted-inspector.mjs';
import {decryptExportBundle,clearExportBundle,verifyOutputDirectory} from './storage-h444-output.mjs';
import {createEncryptedInventoryPublication,verifyPreallocatedInventorySlot} from './h444-er1-inventory-publication.mjs';
import {INSPECTION_STAGE_RECEIPTS_SCHEMA} from './h444-er1-inspection-stage-receipts.mjs';
import {verifyConfidentialFileAcl} from './h444-er1-confidential-host-identity.mjs';
import {loadConfidentialInspectionBridge} from './h444-er1-confidential-inspection-bridge.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');

/** The bootstrap supplies REAL reviewed custody/account/host/module-graph and
 * create-only fsynced journal implementations. It must not synthesize them from
 * payload booleans. terminationReceipt is the parent Job process-list handshake
 * while this worker is paused: no owned child may remain. No process.exit here.
 * Payload contains approved metadata paths only. The real bridge reads records
 * inside the gated Job and loads accepted ciphertext lazily after all safeguards
 * and a durable journal. Nothing authentic is read by merely importing this. */
export async function runConfidentialInspectionWorker(payload,context){
  try{
    assert.equal(payload?.schema,'forge.h444-er1-inspection-worker-payload.v1','real_worker_requires_metadata_only_descriptor');
    assert.equal(context?.binding?.jobAssignedBeforeImport,true,'gate_assignment_required');
    assert.equal(context.binding.nonBreakawayJob,true,'non_breakaway_job_required');
    assert.equal(context.binding.programClosureSha256,payload.expected.programClosureSha256);
    assert.equal(context.binding.moduleGraphProofSha256,payload.expected.moduleGraphProofSha256);
    assert.equal(typeof context.terminationReceipt,'function','real_reviewed_termination_receipt_required');
    assert.equal(typeof context.recordStageReceipt,'function','real_reviewed_stage_receipt_required');
    assert.ok(typeof payload.outputDirectory==='string'&&payload.outputDirectory===context.binding.outputDirectory,'exact_private_output_directory');
    const bridge=await loadConfidentialInspectionBridge(payload,context),input=bridge.input;
    const custody=JSON.parse(input.records.custody.toString('utf8'));
    assert.equal(sha(payload.outputDirectory),custody.outputDirectorySha256,'output_directory_binding');
    const verifyFileAcl=async file=>{let currentClose;
      const checked=await verifyConfidentialFileAcl([file],{sourceRoot:'D:/nursery/nursery',programs:input.request.programs,terminationReceipt:async()=>{currentClose=await context.terminationReceipt();return currentClose;}});
      assert.equal(checked.verified,true);assert.equal(checked.accountContextSha256,payload.expected.accountContextSha256);
      return {...checked,terminationReceipt:currentClose};};
    const result=await inspectAcceptedRecoveryDependencies(input,{
      ...bridge.adapters,
      recordStageReceipt:context.recordStageReceipt,
      verifySafeguards:async entry=>{
        const verified=await bridge.adapters.verifySafeguards(entry);
        await verifyOutputDirectory(payload.outputDirectory);
        await verifyPreallocatedInventorySlot(payload.outputDirectory,input.request.publicationSlot,{verifyFileAcl,operationId:input.request.operationId});
        return verified;
      },
      authenticateEnvelope:decryptExportBundle,clearEnvelope:clearExportBundle,
      createEncryptedInventoryPublication:bytes=>{
        const operationId=input.request.operationId;
        return createEncryptedInventoryPublication(bytes,payload.outputDirectory,'h444-er1-inspection-'+operationId+'.h444enc',{
          slot:input.request.publicationSlot,
          verifyFileAcl,
        });
      },
    });
    return result;
  }catch{return {schema:'forge.h444-er1-confidential-worker.v1',status:'HOLD',reason:'WORKER_BINDING_OR_PREREQUISITE_REJECTED',restored:false,certified:false,automaticRetries:0,
    stageReceipts:{schema:INSPECTION_STAGE_RECEIPTS_SCHEMA,authentication:'NOT_STARTED',inventory:'NOT_STARTED',publication:'NOT_STARTED',cleanup:'NOT_REQUIRED'}};}
}
