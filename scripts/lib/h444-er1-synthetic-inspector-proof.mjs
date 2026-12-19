// SYNTHETIC ONLY. Called only by the gated synthetic processor. It constructs
// its own fake source in memory; no accepted path/key/ciphertext is an input.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {buildExpandedDependencyFixture,buildLargeProjectionDependencyFixture,verifySyntheticSuppliedCommitments,resealSyntheticExpandedBundle,addSyntheticAuditAuthorizationMetadata} from '../fixtures/h444-er1-expanded-dependency.mjs';
import {buildSyntheticInspectionFixture,sealSyntheticCryptoBundle} from '../fixtures/h444-er1-inspection-request.mjs';
import {inspectAcceptedRecoveryDependencies} from './h444-er1-accepted-inspector.mjs';
import {encryptExportBundle,decryptExportBundle,clearExportBundle,decryptMetadataEvidence,verifyOutputDirectory} from './storage-h444-output.mjs';
import {createEncryptedInventoryPublication,verifyPreallocatedInventorySlot} from './h444-er1-inventory-publication.mjs';
import {decodeRecoveryInventory,recoveryInventoryEncodingMetrics,buildRecoverySourceFieldCoverage} from './h444-er1-inventory-encoding.mjs';
import {observeConfidentialWindowsIdentity,verifyConfidentialFileAcl} from './h444-er1-confidential-host-identity.mjs';
import {publishNativeEvidenceJson} from './h444-er1-native-evidence-publication.mjs';
import {validateInventorySlot} from './h444-er1-inventory-slot-policy.mjs';
import {verifySyntheticConfidentialProgramClosure} from './h444-er1-confidential-program-closure.mjs';
import {createRoleAclMetadataScope,getRoleAclMetadataScope} from './h444-er1-audit-authorization-metadata.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const SYNTHETIC_INSPECTOR_MODES=Object.freeze(['inspector-large','inspector-authentication-rejected','inspector-inventory-rejected','inspector-secret-rejected',
  'inspector-before-write','inspector-after-create','inspector-after-write','inspector-after-readback','inspector-link-ack-rejected','inspector-after-link','inspector-before-pending-remove','inspector-late-commit',
  'inspector-stall-after-write','inspector-stall-after-link']);
export async function runSyntheticInspectorProof(payload,context){
  assert.equal(payload.synthetic,true);assert.ok(SYNTHETIC_INSPECTOR_MODES.includes(payload.mode));
  assert.equal(context.binding.jobAssignedBeforeImport,true);assert.equal(context.binding.nonBreakawayJob,true);
  const root=resolve(payload.sourceRoot);assert.equal(root.toLowerCase(),resolve('D:/nursery/nursery').toLowerCase());
  const directory=resolve(payload.outputDirectory);
  assert.ok(directory.toLowerCase().startsWith(resolve(root,'.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213').toLowerCase()+'\\'));
  assert.match(directory.split(/[\\/]/).at(-1),/^offline-inspector-[a-f0-9-]{36}$/);
  await verifyOutputDirectory(directory);
  validateInventorySlot(payload.publicationSlot,{operationId:payload.operationId,outputDirectorySha256:sha(directory)});
  const helperOptions={sourceRoot:root,programs:payload.programs,terminationReceipt:context.terminationReceipt};
  const identity=await observeConfidentialWindowsIdentity(helperOptions);assert.equal(identity.verified,true);
  const verifyFileAcl=async file=>{let currentClose;
    const a=await verifyConfidentialFileAcl([file],{...helperOptions,terminationReceipt:async()=>{currentClose=await context.terminationReceipt();return currentClose;}});
    assert.equal(a.verified,true);assert.equal(a.accountContextSha256,identity.accountContextSha256);return {...a,terminationReceipt:currentClose};};
  const programBytes=new Map(payload.programs.map(p=>{const full=resolve(root,p.path);assert.ok(full.toLowerCase().startsWith(root.toLowerCase()+'\\'));const b=readFileSync(full);assert.equal(sha(b),p.sha256);return [p.path,b];}));
  const generated=(payload.mode==='inspector-large'?buildLargeProjectionDependencyFixture:buildExpandedDependencyFixture)({sha256:sha});
  if(payload.mode==='inspector-secret-rejected'){
    const role=JSON.parse(generated.files.get('role-and-acl-manifest.json'));role.raw_user_meta_data={syntheticFixture:true};
    generated.files.set('role-and-acl-manifest.json',Buffer.from(JSON.stringify(role)));resealSyntheticExpandedBundle(generated,{sha256:sha});
  }
  const source=sealSyntheticCryptoBundle(generated);
  const generatedMetadata=addSyntheticAuditAuthorizationMetadata(source,{sha256:sha});
  // The intentional secret-negative source must reach the real authenticated
  // inspector rejection. It cannot publish or need a positive readback scope.
  const metadataScope=payload.mode==='inspector-secret-rejected'?null:createRoleAclMetadataScope(generatedMetadata);
  const originalRawReceiptSha256=JSON.parse(generatedMetadata.acquisitionApprovalBytes).intervention.receiptSha256;
  const manifestBytes=source.files.get('role-and-acl-manifest.json').length;
  let cipher,ownedResult,metrics,readbackVerified=false,coverageVerified=false,decodedInventoryBytes,faultReached=false,publicationForCleanup,proofRecorded=false,actualSourceGraphVerified=false,suppliedCommitmentCoverage=null;
  try{
    cipher=await encryptExportBundle(source);clearExportBundle(source);
    source.files.clear();source.auxiliary.clear();source.sourceObservationBytes=Buffer.alloc(0);
    const f=buildSyntheticInspectionFixture({ciphertext:cipher,programBytes,operationId:payload.operationId,window:payload.window,now:new Date(),publicationSlot:payload.publicationSlot,
      contextHashes:{1:identity.accountContextSha256,2:sha(directory),6:identity.hostContextSha256},
      adapterProgramPath:'scripts/lib/h444-er1-confidential-synthetic-worker.mjs',bootstrapProgramPath:'scripts/lib/h444-er1-confidential-worker.mjs',supervisorProgramPath:'scripts/lib/h444-er1-confidential-supervisor.ps1'});
    f.input.request.inventoryProfile='full-source-v2';f.input.request.inventoryRepresentation='lossless-deflate-v1';
    const graphBytes=Buffer.from(JSON.stringify(payload.moduleGraphProof,null,2)+'\n');
    assert.equal(sha(graphBytes),context.binding.moduleGraphProofSha256);
    f.input.records.moduleGraphProof=graphBytes;f.input.expected.moduleGraphProofSha256=sha(graphBytes);
    f.input.request.reviewer=payload.moduleGraphProof.reviewer;f.input.expected.reviewer=f.input.request.reviewer;
    f.input.expected.packageSha256=sha(canonical(f.input.request));
    const review=JSON.parse(f.input.records.independentReview);review.packageSha256=f.input.expected.packageSha256;review.reviewer=f.input.request.reviewer;review.moduleGraphProofSha256=sha(graphBytes);
    f.input.records.independentReview=Buffer.from(canonical(review));f.input.expected.independentReviewSha256=sha(f.input.records.independentReview);
    let clock;
    const originalSafeguards=f.adapters.verifySafeguards;
    Object.assign(f.adapters,{
      now:()=>clock??new Date(),terminationReceipt:context.terminationReceipt,recordStageReceipt:context.recordStageReceipt,
      verifySafeguards:async entry=>{
        const checked=await verifySyntheticConfidentialProgramClosure({sourceRoot:root,programs:payload.programs,programBytes,expectedClosureSha256:f.input.expected.programClosureSha256,
          graphProof:payload.moduleGraphProof,graphProofBytes:graphBytes,expectedGraphProofSha256:sha(graphBytes),terminationReceipt:context.terminationReceipt});
        assert.equal(checked.verified,true);
        actualSourceGraphVerified=true;
        await verifyPreallocatedInventorySlot(directory,payload.publicationSlot,{verifyFileAcl,operationId:payload.operationId});
        return {...await originalSafeguards(entry),moduleGraphVerified:checked.verified,moduleGraphProofSha256:checked.moduleGraphProofSha256,programClosureSha256:checked.programClosureSha256};
      },
      beginAttempt:async entry=>{const name='synthetic-attempt-'+payload.operationId+'.json';const stored=publishNativeEvidenceJson(directory,join(directory,name),{schema:'forge.h444-er1-synthetic-inspection-attempt.v1',...entry,recordedAt:new Date().toISOString(),syntheticOnly:true});await verifyFileAcl(join(directory,name));return {durable:true,createOnly:true,sha256:stored.sha256};},
      authenticateEnvelope:async bytes=>{
        if(payload.mode==='inspector-authentication-rejected'){const bad=Buffer.from(bytes);try{bad[bad.length-1]^=1;faultReached=true;return await decryptExportBundle(bad);}finally{bad.fill(0);}}
        const b=await decryptExportBundle(bytes);
        if(payload.mode==='inspector-inventory-rejected'){b.files.get('schema.sql').fill(0);faultReached=true;}
        if(payload.mode==='inspector-secret-rejected'){assert.deepEqual(JSON.parse(b.files.get('role-and-acl-manifest.json')).raw_user_meta_data,{syntheticFixture:true});faultReached=true;}
        return b;
      },clearEnvelope:clearExportBundle,
      createEncryptedInventoryPublication:bytes=>{
        metrics=recoveryInventoryEncodingMetrics(bytes);
        const txn=createEncryptedInventoryPublication(bytes,directory,'h444-er1-inspection-'+payload.operationId+'.h444enc',{slot:payload.publicationSlot,verifyFileAcl,checkpoint:async stage=>{
          const failures={'inspector-before-write':'BEFORE_WRITE','inspector-after-create':'AFTER_CREATE','inspector-after-write':'AFTER_WRITE','inspector-after-readback':'AFTER_READBACK','inspector-link-ack-rejected':'LINK_EFFECT_BEFORE_ACK','inspector-after-link':'AFTER_LINK','inspector-before-pending-remove':'BEFORE_PENDING_REMOVE'};
          if(failures[payload.mode]===stage){faultReached=true;throw Error('SYNTHETIC_PUBLICATION_FAULT');}
          if((payload.mode==='inspector-stall-after-write'&&stage==='AFTER_WRITE')||(payload.mode==='inspector-stall-after-link'&&stage==='AFTER_LINK')){
            publishNativeEvidenceJson(directory,join(directory,'synthetic-stall-'+payload.operationId+'.json'),{
              schema:'forge.h444-er1-synthetic-inspector-stall.v1',operationId:payload.operationId,mode:payload.mode,checkpoint:stage,
              observedAt:new Date().toISOString(),publicationSlot:payload.publicationSlot,actualSourceGraphVerified,
              actualProgramClosureSha256:f.input.expected.programClosureSha256,moduleGraphProofSha256:sha(graphBytes),syntheticOnly:true,acceptedSourceOpened:false});
            await new Promise(()=>{setInterval(()=>{},1000);});
          }
        }});
        publicationForCleanup=txn;
        if(payload.mode!=='inspector-late-commit')return txn;
        return {...txn,commit:async()=>{const r=await txn.commit();clock=new Date(payload.window.dispatchBefore);faultReached=true;return r;}};
      },
    });
    ownedResult=await inspectAcceptedRecoveryDependencies(f.input,f.adapters);
    const file=join(directory,'h444-er1-inspection-'+payload.operationId+'.h444enc');
    if(ownedResult.status==='INSPECTED_WITH_EXPLICIT_HOLDS'){
      const stored=readFileSync(file);assert.equal(sha(stored),ownedResult.encryptedInventorySha256);
      const encoded=await decryptMetadataEvidence(stored);
      try{
        assert.deepEqual(recoveryInventoryEncodingMetrics(encoded),metrics);
        const decoded=decodeRecoveryInventory(encoded,{metadataScope}),expectedCoverage=buildRecoverySourceFieldCoverage(decoded);
        assert.deepEqual(decoded.roleAndAclManifest.securityIntervention,generatedMetadata.roleAndAclManifest.securityIntervention);
        assert.deepEqual(decoded.roleAndAclManifest.managedExecution,generatedMetadata.roleAndAclManifest.managedExecution);
        assert.equal(decoded.roleAndAclManifest.securityIntervention.receiptSha256,originalRawReceiptSha256);
        assert.ok(getRoleAclMetadataScope(decoded),'fresh_decoded_metadata_scope_required');
        assert.deepEqual(decoded.sourceFieldCoverage,expectedCoverage);coverageVerified=true;
        suppliedCommitmentCoverage=verifySyntheticSuppliedCommitments(decoded,{sha256:sha});
        decodedInventoryBytes=Buffer.byteLength(JSON.stringify(decoded));readbackVerified=true;
      }finally{encoded.fill(0);stored.fill(0);}
    }
    const names=readdirSync(directory),pendingSlotPresent=names.includes(payload.publicationSlot.pendingName);
    const partialFiles=names.filter(n=>n.startsWith('partial-')&&n.endsWith('.h444enc'));
    for(const n of partialFiles){assert.equal(n,payload.publicationSlot.pendingName);const s=lstatSync(join(directory,n),{bigint:true});
      assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size===0n&&s.dev.toString()===payload.publicationSlot.deviceId&&s.ino.toString()===payload.publicationSlot.inodeId,'synthetic_partial_inventory_remained');}
    const ownedFinalPresent=names.includes('h444-er1-inspection-'+payload.operationId+'.h444enc');
    if(payload.mode==='inspector-large'){assert.equal(ownedResult.status,'INSPECTED_WITH_EXPLICIT_HOLDS');assert.equal(ownedResult.legacyProjectionDiagnostic,'RANGE_ERROR_REPRODUCED');assert.ok(manifestBytes>=49882640);assert.equal(readbackVerified,true);assert.equal(coverageVerified,true);assert.deepEqual(suppliedCommitmentCoverage,{groups:8,fields:44,verified:true});faultReached=true;}
    else{assert.equal(ownedResult.status,'HOLD');assert.equal(ownedFinalPresent,false);
      const stage=ownedResult.stageReceipts;
      assert.equal(stage.authentication,payload.mode==='inspector-authentication-rejected'?'REJECTED':'COMPLETED');
      assert.equal(stage.inventory,payload.mode==='inspector-authentication-rejected'?'NOT_STARTED':['inspector-inventory-rejected','inspector-secret-rejected'].includes(payload.mode)?'REJECTED':'COMPLETED');
      assert.equal(stage.publication,['inspector-authentication-rejected','inspector-inventory-rejected','inspector-secret-rejected'].includes(payload.mode)?'NOT_STARTED':'REJECTED');
      assert.equal(stage.cleanup,'VERIFIED');
      if(payload.mode==='inspector-inventory-rejected')assert.equal(ownedResult.inventoryRejectionCode,'EXPANDED_EXTRACTION_ARTIFACT_RECEIPT_HASH');
      if(payload.mode==='inspector-secret-rejected'){
        assert.equal(ownedResult.reason,'INSPECTION_OR_SAFEGUARD_REJECTED');
        assert.equal(ownedResult.inventoryRejectionCode,'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED');
        assert.deepEqual(ownedResult.secretScreenDiagnostic,{schema:'forge.h444-er1-secret-screen-diagnostic.v1',rule:'SENSITIVE_FIELD_VALUE',member:'ROLE_ACL_OBJECT',valueKind:'OBJECT'});
      }
    }
    assert.equal(faultReached,true,'intended_synthetic_boundary_not_reached');
    await context.terminationReceipt();
    publishNativeEvidenceJson(directory,join(directory,'synthetic-inspector-proof-'+payload.operationId+'.json'),{
      schema:'forge.h444-er1-synthetic-inspector-proof.v1',mode:payload.mode,operationId:payload.operationId,observedAt:new Date().toISOString(),
      manifestBytes,metrics:metrics??null,decodedInventoryBytes:decodedInventoryBytes??null,readbackVerified,coverageVerified,
      partialInventoryCount:0,pendingSlotPresent,ownedFinalPresent,suppliedCommitmentCoverage,faultWitness:{mode:payload.mode,reached:faultReached},result:ownedResult,
      actualSourceGraphVerified,actualProgramClosureSha256:f.input.expected.programClosureSha256,moduleGraphProofSha256:sha(graphBytes),syntheticOnly:true,acceptedSourceOpened:false,restored:false,certified:false,
    });
    proofRecorded=true;
    return ownedResult;
  }finally{clearExportBundle(source);cipher?.fill(0);if(!proofRecorded&&publicationForCleanup){await publicationForCleanup.abort();await context.terminationReceipt();}}
}
