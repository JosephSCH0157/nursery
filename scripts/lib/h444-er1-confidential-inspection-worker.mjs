// Import ONLY after the reviewed parent assigns the gated process to its
// non-breakaway Windows Job. No top-level cipher, filesystem or process call.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectAcceptedRecoveryDependencies} from './h444-er1-accepted-inspector.mjs';
import {decryptExportBundle,clearExportBundle,writeEncryptedMetadataEvidence,verifyOutputDirectory} from './storage-h444-output.mjs';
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
    assert.ok(typeof payload.outputDirectory==='string'&&payload.outputDirectory===context.binding.outputDirectory,'exact_private_output_directory');
    const bridge=await loadConfidentialInspectionBridge(payload,context),input=bridge.input;
    const custody=JSON.parse(input.records.custody.toString('utf8'));
    assert.equal(sha(payload.outputDirectory),custody.outputDirectorySha256,'output_directory_binding');
    const result=await inspectAcceptedRecoveryDependencies(input,{
      ...bridge.adapters,
      verifySafeguards:async entry=>{
        const verified=await bridge.adapters.verifySafeguards(entry);
        await verifyOutputDirectory(payload.outputDirectory);
        return verified;
      },
      authenticateEnvelope:decryptExportBundle,clearEnvelope:clearExportBundle,
      publishEncryptedInventory:async bytes=>{
        const operationId=input.request.operationId;
        const stored=await writeEncryptedMetadataEvidence(bytes,payload.outputDirectory,'h444-er1-inspection-'+operationId+'.h444enc');
        // The writer returns plaintextSha256 too. Never expose that, raw paths,
        // source rows or inventory details to the supervisor/public stdout.
        return {format:'H444ENC1/AES-256-GCM/DPAPI-CurrentUser',sha256:stored.sha256,
          durable:true,readbackVerified:true,restrictedAclVerified:true,noPlaintextPublished:true};
      },
    });
    return result;
  }catch{return {schema:'forge.h444-er1-confidential-worker.v1',status:'HOLD',reason:'WORKER_BINDING_OR_PREREQUISITE_REJECTED',restored:false,certified:false,automaticRetries:0};}
}
