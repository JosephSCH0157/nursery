// SYNTHETIC REQUEST/POLICY FIXTURE ONLY. Never accepted acquisition authority.
import {createHash} from 'node:crypto';
import {storageIdentityDigest} from '../lib/storage-h444-exporter.mjs';
import {ACCEPTED_INSPECTOR_SCHEMA,ACCEPTED_INSPECTOR_CANDIDATE,ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS} from '../lib/h444-er1-accepted-inspector.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),h=n=>String(n).repeat(64);
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const op='00000000-0000-4000-8000-000000000001',now=new Date('2026-12-13T12:01:00Z');
const sqlRow=(table,row)=>{const q=table.split('.').map(n=>'"'+n+'"').join('.'),c=Object.keys(row).map(n=>'"'+n+'"').join(',');return `INSERT INTO ${q} (${c}) OVERRIDING SYSTEM VALUE SELECT ${c} FROM jsonb_populate_record(NULL::${q},'${JSON.stringify(row).replaceAll("'","''")}'::jsonb);`;};
function bundle(){
  const object={id:op,bucket_id:'forge-workpieces',name:"synthetic/O'Brien.bin",version:'SYNTHETIC',metadata:{size:1,eTag:'synthetic'}};
  const manifest={relationPrivileges:[{name:'storage.objects',columns:Object.keys(object)}]};
  return {files:new Map([
    ['schema.sql',Buffer.from('ALTER TABLE ONLY "tongs"."brand_asset_revisions"\n ADD CONSTRAINT "inspection_object_fk" FOREIGN KEY ("inspection_object_id") REFERENCES "storage"."objects"("id") ON DELETE RESTRICT;\nCREATE FUNCTION "tongs"."opaque"() RETURNS text LANGUAGE sql AS $$select \'REFERENCES other;\'$$;')],
    ['supabase-migrations-schema.sql',Buffer.from('-- synthetic empty schema\n')],
    ['data.sql',Buffer.from('SET standard_conforming_strings = on;\n'+sqlRow('storage.objects',object))],
    ['supabase-migrations-data.sql',Buffer.from('SET standard_conforming_strings = on;')],
    ['role-and-acl-manifest.json',Buffer.from(JSON.stringify(manifest))],['snapshot-consistency.json',Buffer.from('{}')]]),
    sourceObservationBytes:Buffer.from('{}'),receipt:{snapshotId:'SYNTHETIC-SNAPSHOT',schema:'forge.h444-synthetic-export-receipt.v1'},
    auxiliary:new Map([['storage-snapshot-identities.json',Buffer.from(JSON.stringify({objects:[object]}))]])};
}
export function buildSyntheticInspectionFixture(options={}){
  const op=options.operationId??"00000000-0000-4000-8000-000000000001",now=options.now??new Date("2026-12-13T12:01:00Z");
  const h=n=>options.contextHashes?.[n]??String(n).repeat(64);

  const ciphertext=options.ciphertext??Buffer.from('SYNTHETIC-CIPHER-NOT-AN-ENVELOPE'),cipherSha=sha(ciphertext),calls=[];
  const programBytes=options.programBytes??new Map([...ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS,'scripts/lib/synthetic-inspector-adapter.mjs','scripts/lib/synthetic-inspector-bootstrap.mjs','scripts/lib/synthetic-inspector-supervisor.ps1'].map(p=>[p,Buffer.from('SYNTHETIC REVIEWED PROGRAM ONLY')]));
  const request={schema:ACCEPTED_INSPECTOR_SCHEMA,evidenceKind:'synthetic-offline',candidate:ACCEPTED_INSPECTOR_CANDIDATE,operationId:op,
    maximumAttempts:1,automaticRetries:0,operator:'synthetic-operator',reviewer:'synthetic-independent',adapterProgramPath:options.adapterProgramPath??'scripts/lib/synthetic-inspector-adapter.mjs',
    source:{ciphertextSha256:cipherSha,snapshotId:'SYNTHETIC-SNAPSHOT',project:'syntheticfixtureonly'},
    publicationSlot:options.publicationSlot??{schema:'forge.h444-er1-inventory-slot.v1',operationId:op,outputDirectorySha256:h(2),
      pendingName:'partial-'+op+'.h444enc',finalName:'h444-er1-inspection-'+op+'.h444enc',deviceId:'1',inodeId:'2'},
    window:options.window??{notBefore:'2026-12-13T12:00:00Z',dispatchBefore:'2026-12-13T12:25:00Z',expiresAt:'2026-12-13T12:30:00Z'},
    programs:[...programBytes].map(([path,b])=>({path,sha256:sha(b)}))};
  const parent={schema:'forge.h444-er1-custody-renewal.v1',candidate:request.candidate,ciphertextSha256:cipherSha,reuseApproved:true,reviewRetentionDeadline:'2026-12-21T02:23:21.0365844+00:00'};
  const parentBytes=Buffer.from(canonical(parent));
  const custody={operationId:op,ciphertextSha256:cipherSha,acceptedAcquisitionAttempt:'02',retentionDeadline:request.window.expiresAt,parentCustodySha256:sha(parentBytes),operator:request.operator,hostContextSha256:h(6),
    pathControlMode:'verified-exclusions',syncExcluded:true,backupExcluded:true,syncExclusionProofSha256:h(7),backupExclusionProofSha256:h(8),
    restrictedAclVerified:true,reparseFree:true,gitExcluded:true,servingExcluded:true,deploymentExcluded:true,noPlaintextFiles:true,noRawDiagnostics:true,
    accountContextSha256:h(1),outputDirectorySha256:h(2)};
  const custodyBytes=Buffer.from(canonical(custody));
  const risk={schema:'forge.h444-er1-current-scope-risk-renewal.v1',operationId:op,candidate:request.candidate,scope:'read-only-dependency-inspection',custodyRecordSha256:sha(custodyBytes),
    owner:'Joe Synthetic',ownerApprovalReference:'synthetic-current-risk-renewal',operator:request.operator,approvedAt:options.approvedAt??'2026-12-13T11:59:00Z',notBefore:request.window.notBefore,expiresAt:request.window.expiresAt,accountContextSha256:h(1),hostContextSha256:h(6),
    payloadAccepted:true,decryptionKeyAccepted:true,sameAccountMemoryAccepted:true,residualClasses:['paging','hibernation','crash-dumps','volume-protection-unknown','host-logging-telemetry','same-account-elevated-access','incomplete-memory-erasure','sync-backup-exposure'],
    sourceCredentialsAuthorized:false,credentialRetrievalAuthorized:false,acquisitionAuthorized:false,restorationAuthorized:false};
  const riskBytes=Buffer.from(canonical(risk)),packageSha=sha(canonical(request)),programClosureSha256=sha(canonical([...request.programs].sort((a,b)=>a.path.localeCompare(b.path))));
  const graph={programClosureSha256,reviewer:request.reviewer,verdict:'CLOSED_STATIC_LOCAL_DEPENDENCY_GRAPH',localImportsComplete:true,powerShellDotSourcesComplete:true,dynamicImportsClosed:true,bootstrapProgramPath:options.bootstrapProgramPath??'scripts/lib/synthetic-inspector-bootstrap.mjs',supervisorProgramPath:options.supervisorProgramPath??'scripts/lib/synthetic-inspector-supervisor.ps1'};
  const graphBytes=Buffer.from(canonical(graph));
  const review={packageSha256:packageSha,reviewer:request.reviewer,verdict:'APPROVED_READ_ONLY_DEPENDENCY_INSPECTION',riskRenewalSha256:sha(riskBytes),custodySha256:sha(custodyBytes),parentCustodySha256:sha(parentBytes),programClosureSha256,moduleGraphProofSha256:sha(graphBytes),pathControlMode:'verified-exclusions',syncExclusionProofSha256:h(7),backupExclusionProofSha256:h(8)};
  const records={parentCustody:parentBytes,custody:custodyBytes,riskRenewal:riskBytes,moduleGraphProof:graphBytes,independentReview:Buffer.from(canonical(review))};
  const expected={owner:risk.owner,ownerApprovalReference:risk.ownerApprovalReference,operator:request.operator,reviewer:request.reviewer,accountContextSha256:h(1),hostContextSha256:h(6),programClosureSha256,moduleGraphProofSha256:sha(graphBytes),parentCustodySha256:sha(parentBytes),packageSha256:packageSha,custodySha256:sha(records.custody),riskRenewalSha256:sha(records.riskRenewal),independentReviewSha256:sha(records.independentReview),pathControlMode:'verified-exclusions',syncExclusionProofSha256:h(7),backupExclusionProofSha256:h(8)};
  let published;
  const adapters={now:()=>now,syntheticFixtureOnly:true,syntheticCiphertextSha256:cipherSha,
    verifySafeguards:async()=>{calls.push('safeguards');return {verified:true,accountContextSha256:h(1),hostContextSha256:h(6),outputDirectorySha256:h(2),moduleGraphVerified:true,moduleGraphProofSha256:expected.moduleGraphProofSha256,programClosureSha256,gitExcluded:true,servingExcluded:true,deploymentExcluded:true,restrictedAclVerified:true,reparseFree:true,pathControlMode:expected.pathControlMode,syncExcluded:true,backupExcluded:true,syncExclusionProofSha256:h(7),backupExclusionProofSha256:h(8),pathControlAmendmentVerified:true,pathControlAmendmentSha256:expected.pathControlAmendmentSha256};},
    beginAttempt:async()=>{calls.push('journal');return {durable:true,createOnly:true,sha256:h(3)};},
    authenticateEnvelope:async()=>{calls.push('authenticate');return bundle();},
    clearEnvelope:async b=>{calls.push('clear');for(const bytes of b.files.values())bytes.fill(0);b.sourceObservationBytes.fill(0);},
    createEncryptedInventoryPublication:bytes=>({prepare:async({closureChallenge})=>{calls.push('publish-encrypted');published=Buffer.from(bytes);return {preparedClose:{operationId:op,closureChallenge,receipt:await adapters.terminationReceipt()}};},abort:async()=>{published?.fill(0);published=undefined;return {ownedInventoryAbsent:true,cleanupVerified:true};},commit:async()=>({format:'H444ENC1/AES-256-GCM/DPAPI-CurrentUser',durable:true,readbackVerified:true,restrictedAclVerified:true,noPlaintextPublished:true,sha256:h(4),plaintextSha256:h(9)})}),
    terminationReceipt:async()=>{calls.push('actual-close');return {scope:'all-owned-confidential-children',allClosed:true,observation:'actual-close',sha256:h(5)};}};
  return {input:{request,expected,records,programBytes,ciphertext},adapters,calls,published:()=>published};
}

// Produce a genuine SYNTHETIC envelope contract; never relabel accepted source
// as synthetic or fabricate an authentic receipt after decryption.
export function sealSyntheticCryptoBundle(b){
  if(b.syntheticFixtureOnly!==true||b.receipt.sourceProject!=='syntheticfixtureonly'||b.receipt.snapshotId!=='SYNTHETIC-SNAPSHOT')throw Error('synthetic_bundle_only');
  const snapshotId=b.receipt.snapshotId,sourceProject=b.receipt.sourceProject;
  const identities=JSON.parse(b.auxiliary.get('storage-snapshot-identities.json'));
  const source=JSON.parse(b.sourceObservationBytes);
  source.observation.provenance.evidenceKind='synthetic-offline';
  source.observation.provenance.storageIdentitySha256=storageIdentityDigest(identities.objects);
  b.sourceObservationBytes=Buffer.from(canonical(source));
  const artifacts=()=>[...b.files].map(([name,bytes])=>({name,sizeBytes:bytes.length,sha256:sha(bytes),snapshotId}));
  const at='2026-12-14T00:00:00.000Z',consistencyMethod='single-transaction-snapshot';
  const proof={schema:'forge.storage-h444-logical-snapshot-consistency.v1',sourceProject,snapshotId,consistencyMethod,
    snapshotStartedAt:at,snapshotCompletedAt:at,databaseSnapshotId:snapshotId,migrationHistorySnapshotId:snapshotId,
    financialStateSnapshotId:snapshotId,storageMetadataSnapshotId:snapshotId,sourceObservationSha256:sha(b.sourceObservationBytes),
    artifactSetSha256:sha(JSON.stringify(artifacts().filter(a=>a.name!=='snapshot-consistency.json').map(a=>[a.name,a.sha256,a.sizeBytes]).sort(([a],[c])=>a<c?-1:a>c?1:0)))};
  b.files.set('snapshot-consistency.json',Buffer.from(canonical(proof)));
  b.receipt={schema:'forge.h444-synthetic-export-receipt.v1',evidenceKind:'synthetic-offline',sourceProject,snapshotId,
    acquisitionApproved:false,confidentialityVerified:false,snapshotStartedAt:at,snapshotCompletedAt:at,consistencyMethod,
    consistencyProofSha256:sha(b.files.get('snapshot-consistency.json')),sourceObservationSha256:sha(b.sourceObservationBytes),artifacts:artifacts()};
  return b;
}
