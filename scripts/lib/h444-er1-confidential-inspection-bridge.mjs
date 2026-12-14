// Real filesystem/DACL/journal bridge, invoked ONLY inside the already-assigned
// confidential Job. No cipher, source credentials, SQL or network is invoked.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstat,realpath,open} from 'node:fs/promises';
import {win32 as path} from 'node:path';
import {verifyOutputDirectory} from './storage-h444-output.mjs';
const ROOT='D:\\nursery\\nursery';
const sha=b=>createHash('sha256').update(b).digest('hex');
const SOURCE=ROOT+'\\.git\\forge-private-evidence\\h444-acquisition\\managed-owner-supervised-7b72ae06-attempt-02\\evidence.h444enc';
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
const TYPESCRIPT_TOOL='node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js';
const RESOURCES=new Set([TYPESCRIPT_TOOL,'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json',
  'docs/database/certification/storage-full-tail-446.json','docs/database/proposals/h444-quench-public-execute-observation.sql',
  'docs/database/proposals/h444-temporary-role-create.sql','docs/database/proposals/h444-temporary-role-cleanup.sql',
  'supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql','supabase/tests/storage_authentic_predecessor.sql','supabase/tests/storage_successor_hosted_release_contract.sql']);
export function validateConfidentialInspectionProgramPath(value){
  assert.ok(typeof value==='string'&&(/^scripts\/lib\/[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$/.test(value)||RESOURCES.has(value)),'closed_public_program_or_resource_path');
  return path.resolve(ROOT,value);
}

export function validateConfidentialInspectionPath(value,kind){
  assert.ok(typeof value==='string'&&/^[A-Za-z]:[\\/]/.test(value)&&!/[\r\n\0]/.test(value),'drive_local_inspection_path');
  assert.ok(!value.split(/[\\/]/).includes('..'),'inspection_path_traversal');
  const full=path.resolve(value),privatePrefix=ROOT+'\\.git\\forge-private-evidence\\';
  if(kind==='cipher')assert.ok(same(full,SOURCE),'only_accepted_attempt02_envelope');
  else{
    assert.ok(full.toLowerCase().startsWith(privatePrefix.toLowerCase()),'private_evidence_path_required');
    const rest=full.slice(privatePrefix.length);
    assert.match(rest,/^h444-er1-[a-z0-9._-]+(?:\\[a-z0-9._-]+)*$/,'current_inspection_custody_path');
    if(kind==='record')assert.match(full,/\.json$/i,'metadata_record_only');
    else assert.equal(kind,'directory','known_private_path_kind');
  }
  return full;
}
async function boundedRegularFile(full,maximum){
  const stat=await lstat(full);assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=maximum,'bounded_regular_inspection_file');
  assert.ok(same(await realpath(full),full),'no_inspection_reparse_or_substitution');
  for(let dir=path.dirname(full);;dir=path.dirname(dir)){
    const parent=await lstat(dir);assert.ok(parent.isDirectory()&&!parent.isSymbolicLink(),'no_reparse_ancestry');if(path.dirname(dir)===dir)break;
  }
  const handle=await open(full,'r');let bytes;
  try{
    const before=await handle.stat();assert.equal(before.size,stat.size);assert.equal(before.ino,stat.ino);
    bytes=Buffer.alloc(before.size+1);const read=await handle.read(bytes,0,bytes.length,0);
    assert.equal(read.bytesRead,before.size,'inspection_file_grew_or_truncated');assert.equal((await handle.stat()).size,before.size);
    return bytes.subarray(0,read.bytesRead);
  }catch(error){bytes?.fill(0);throw error;}finally{await handle.close();}
}
const json=bytes=>JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes));

/** Config contains metadata/paths only, never ciphertext/plaintext. Actual
 * request/records and source program bytes are loaded in the gated worker.
 * Accepted ciphertext is read lazily only after policy/safeguards + journal. */
export async function loadConfidentialInspectionBridge(payload,context){
  assert.equal(payload?.schema,'forge.h444-er1-inspection-worker-payload.v1');
  assert.ok(same(path.resolve(payload.sourceRoot),ROOT),'single_canonical_source_root');
  assert.equal(context?.binding?.jobAssignedBeforeImport,true);assert.equal(context.binding.nonBreakawayJob,true);
  assert.equal(context.binding.packageSha256,payload.expected.packageSha256);
  assert.equal(context.binding.independentReviewSha256,payload.expected.independentReviewSha256);
  assert.equal(context.binding.programClosureSha256,payload.expected.programClosureSha256);
  assert.equal(context.binding.moduleGraphProofSha256,payload.expected.moduleGraphProofSha256);
  const requestPath=validateConfidentialInspectionPath(payload.requestPath,'record');
  const request=json(await boundedRegularFile(requestPath,1024*1024));
  assert.equal(request.evidenceKind,'accepted-read-only','real_bridge_has_no_synthetic_crypto_lane');
  assert.equal(request.candidate,'2205f33d080581bea019728b64e63358b2a769f3');
  const records={},recordPaths={};
  for(const name of ['parentCustody','custody','riskRenewal','independentReview','moduleGraphProof']){
    recordPaths[name]=validateConfidentialInspectionPath(payload.recordPaths[name],'record');
    records[name]=await boundedRegularFile(recordPaths[name],1024*1024);
    assert.equal(sha(records[name]),payload.expected[name+'Sha256'],'approved_record_file_changed');
  }
  const outputDirectory=validateConfidentialInspectionPath(payload.outputDirectory,'directory');
  assert.ok(same(outputDirectory,context.binding.outputDirectory),'gate_output_directory_changed');
  const sourceCipherPath=validateConfidentialInspectionPath(payload.sourceCipherPath,'cipher');
  const programBytes=new Map();let total=0;
  for(const p of request.programs){
    assert.ok(typeof p.path==='string'&&!path.isAbsolute(p.path)&&!p.path.split(/[\\/]/).includes('..'),'relative_reviewed_program_only');
    const full=validateConfidentialInspectionProgramPath(p.path);assert.ok(full.toLowerCase().startsWith(ROOT.toLowerCase()+'\\'),'program_within_source_root');
    const bytes=await boundedRegularFile(full,p.path===TYPESCRIPT_TOOL?16*1024*1024:2*1024*1024);total+=bytes.length;assert.ok(total<=32*1024*1024,'bounded_program_closure');
    assert.equal(sha(bytes),p.sha256,'on_disk_program_changed');assert.ok(!programBytes.has(p.path),'unique_program_closure');programBytes.set(p.path,bytes);
  }
  const input={request,expected:payload.expected,records,programBytes};
  const privateFiles=[requestPath,...Object.values(recordPaths),sourceCipherPath];
  const verifySafeguards=async entry=>{
    const custody=json(records.custody);
    // No current sync/backup exclusion proof has been supplied or verified by
    // this adapter. A generic residual-risk flag does not waive that control.
    // Only the policy-validated, exact owner amendment enables this route.
    assert.equal(custody.pathControlMode,'owner-amended-unknown-exposures','actual_path_exclusion_proof_or_specific_owner_amendment_required');
    const amendment=json(records.riskRenewal).pathControlAmendment;
    assert.equal(sha(JSON.stringify(amendment,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)),payload.expected.pathControlAmendmentSha256);
    // Literal imports are visible to the actual closed-program graph verifier.
    const {verifyConfidentialProgramClosure}=await import('./h444-er1-confidential-program-closure.mjs');
    const {observeConfidentialWindowsIdentity,verifyConfidentialFileAcl}=await import('./h444-er1-confidential-host-identity.mjs');
    const graphProof=json(records.moduleGraphProof);
    const graph=await verifyConfidentialProgramClosure({sourceRoot:ROOT,programs:request.programs,programBytes,
      expectedClosureSha256:payload.expected.programClosureSha256,graphProof,graphProofBytes:records.moduleGraphProof,
      expectedGraphProofSha256:payload.expected.moduleGraphProofSha256,terminationReceipt:context.terminationReceipt});
    assert.equal(graph.verified,true);
    const helperOptions={sourceRoot:ROOT,programs:request.programs,terminationReceipt:context.terminationReceipt};
    const identity=await observeConfidentialWindowsIdentity(helperOptions);
    assert.equal(identity.verified,true);assert.equal(identity.accountContextSha256,payload.expected.accountContextSha256);assert.equal(identity.hostContextSha256,payload.expected.hostContextSha256);
    await verifyOutputDirectory(outputDirectory);await verifyOutputDirectory(path.dirname(sourceCipherPath));
    const files=await verifyConfidentialFileAcl(privateFiles,helperOptions);assert.equal(files.verified,true);
    assert.equal(files.accountContextSha256,payload.expected.accountContextSha256,'private_file_acl_account_changed');
    // The standing single-checkout policy uses restricted .git private evidence,
    // outside canonical source/public/dist serving and deployment inputs. This
    // is a path policy, not a host-wide sync/backup or unknown-server claim.
    return {...identity,verified:true,outputDirectorySha256:sha(outputDirectory),programClosureSha256:graph.programClosureSha256,
      moduleGraphProofSha256:graph.moduleGraphProofSha256,moduleGraphVerified:true,
      pathControlMode:custody.pathControlMode,pathControlAmendmentVerified:true,pathControlAmendmentSha256:payload.expected.pathControlAmendmentSha256,
      gitExcluded:true,servingExcluded:true,deploymentExcluded:true,restrictedAclVerified:true,reparseFree:true};
  };
  const beginAttempt=async entry=>{
    await verifyOutputDirectory(outputDirectory);
    const file=path.join(outputDirectory,'h444-er1-inspection-attempt-'+request.operationId+'.json');
    const bytes=Buffer.from(JSON.stringify({schema:'forge.h444-er1-inspection-attempt.v1',...entry,recordedAt:new Date().toISOString()})+'\n');
    const handle=await open(file,'wx',0o600);try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}
    const stored=await boundedRegularFile(file,65536);assert.equal(sha(stored),sha(bytes));
    const {verifyConfidentialFileAcl}=await import('./h444-er1-confidential-host-identity.mjs');
    const acl=await verifyConfidentialFileAcl([file],{sourceRoot:ROOT,programs:request.programs,terminationReceipt:context.terminationReceipt});
    assert.equal(acl.verified,true);assert.equal(acl.accountContextSha256,payload.expected.accountContextSha256,'journal_acl_account_changed');
    return {durable:true,createOnly:true,sha256:sha(stored)};
  };
  const readAcceptedCiphertext=async()=>{
    await verifyOutputDirectory(path.dirname(sourceCipherPath));
    const {verifyConfidentialFileAcl}=await import('./h444-er1-confidential-host-identity.mjs');
    const acl=await verifyConfidentialFileAcl([sourceCipherPath],{sourceRoot:ROOT,programs:request.programs,terminationReceipt:context.terminationReceipt});
    assert.equal(acl.verified,true);assert.equal(acl.accountContextSha256,payload.expected.accountContextSha256,'accepted_cipher_acl_account_changed');
    return boundedRegularFile(sourceCipherPath,133*1024*1024);
  };
  return {input,outputDirectory,adapters:{verifySafeguards,beginAttempt,readAcceptedCiphertext,terminationReceipt:context.terminationReceipt,now:context.now}};
}
