// TARGET-FREE read-only accepted-input inspector. Adapters must be separately
// reviewed bindings to the existing H444 envelope/DPAPI and encrypted publisher.
// No filesystem, network, SQL executor, process launcher or cipher is defined.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {screenExportValue} from './storage-h444-secret-screen.mjs';
import {extractExpandedRecoveryDependencies,stripDependencySqlPrefix} from './h444-er1-expanded-dependency-extractor.mjs';
import {encodeRecoveryInventory} from './h444-er1-inventory-encoding.mjs';
import {validateInspectionStageReceipts,INSPECTION_STAGE_RECEIPTS_SCHEMA} from './h444-er1-inspection-stage-receipts.mjs';
import {validateInventorySlot} from './h444-er1-inventory-slot-policy.mjs';
import {parseH444ProjectionInsert,probeLegacyProjectionInsert} from './h444-er1-projection-sql.mjs';
import {inventoryAssertions,inventoryRejectionCode,markInventoryAssertion,secretScreenDiagnostic} from './h444-er1-inventory-rejection.mjs';
import {createRoleAclMetadataMatcher,transferRoleAclMetadataScope,getRoleAclMetadataScope} from './h444-er1-audit-authorization-metadata.mjs';
const inventoryAssert=inventoryAssertions();

export const ACCEPTED_INSPECTOR_SCHEMA='forge.h444-er1-accepted-dependency-inspection.v1';
export const ACCEPTED_INSPECTOR_CIPHER_SHA256='9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea';
export const ACCEPTED_INSPECTOR_REVIEW_SHA256='60ecc84992da862918b5fad6aae0f9e6e59112956648a45b3909c8932a46aed4';
export const ACCEPTED_INSPECTOR_CANDIDATE='2205f33d080581bea019728b64e63358b2a769f3';
export const ACCEPTED_INSPECTOR_PARENT_CUSTODY_SHA256='1a1f68f0d07a6148244b4ce5259bd6555e9bf6de5ef1563fdd9641c07ac0d11f';
export const ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS=Object.freeze([
  'scripts/lib/h444-er1-accepted-inspector.mjs','scripts/lib/storage-h444-output.mjs',
  'scripts/lib/storage-h444-process.mjs','scripts/lib/storage-h444-windows.ps1',
  'scripts/lib/storage-h444-exporter.mjs','scripts/lib/storage-h444-preserved-bodies.mjs',
  'scripts/lib/storage-h444-secret-screen.mjs','scripts/lib/storage-logical-restoration-certification.mjs',
  'scripts/lib/h444-er1-expanded-dependency-extractor.mjs',
  'scripts/lib/h444-er1-inventory-encoding.mjs','scripts/lib/h444-er1-inventory-publication.mjs',
  'scripts/lib/h444-er1-inspection-stage-receipts.mjs',
  'scripts/lib/h444-er1-inventory-slot-policy.mjs',
  'scripts/lib/h444-er1-projection-sql.mjs','scripts/lib/h444-er1-inventory-rejection.mjs',
]);
const REQUIRED=['schema.sql','supabase-migrations-schema.sql','data.sql','supabase-migrations-data.sql','role-and-acl-manifest.json','snapshot-consistency.json'];
const RISKS=['paging','hibernation','crash-dumps','volume-protection-unknown','host-logging-telemetry','same-account-elevated-access','incomplete-memory-erasure','sync-backup-exposure'];
const sha=b=>createHash('sha256').update(b).digest('hex');
const hash=(v,n)=>assert.match(v??'',/^[a-f0-9]{64}$/,n);
const uuid=v=>assert.match(v??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,'operation_id');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const object=(v,n)=>inventoryAssert.ok(v&&Object.getPrototypeOf(v)===Object.prototype,n);
const parse=b=>JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(b));
// This private full-source adapter retains the frozen legacy walk and delegates
// every leaf to its unchanged lexical screen. Only the exact independently
// bound historical authorization field can avoid the generic name heuristic.
function screenFullSourceInventory(value,metadataScope){
  if(!metadataScope){screenExportValue(value);return;}
  const recognized=createRoleAclMetadataMatcher(value,metadataScope,'INSPECTOR_COMPLETE');
  function visit(v,path){
    if(Array.isArray(v)){for(let i=0;i<v.length;i++)visit(v[i],path.concat(i));return;}
    if(v&&typeof v==='object'&&!Buffer.isBuffer(v)){
      for(const[key,item]of Object.entries(v)){
        const next=path.concat(key);
        if(/^(?:encrypted_password|password|password_hash|confirmation_token|recovery_token|reauthentication_token|email_change_token_(?:new|current)|phone_change_token|raw_app_meta_data|raw_user_meta_data|(?:encrypted_)?(?:access_token|refresh_token)|client_secret|api_key|private_key|authorization)$/i.test(key)
          &&item!==null&&item!==''&&!recognized(v,key,item,next))screenExportValue({[key]:item});
        visit(item,next);
      }return;
    }
    screenExportValue(v);
  }
  visit(value,[]);
}
const text=b=>new TextDecoder('utf8',{fatal:true}).decode(b);
const ident='"[a-z_][a-z0-9_]*"',qualified=ident+'\\.'+ident,columns=ident+'(?:\\s*,\\s*'+ident+')*';
const unquote=s=>s.trim().replaceAll('"','');
function preciseTime(value,utc=false){
  const m=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(value??'');assert.ok(m,'explicit_time_required');
  if(utc)assert.ok(['Z','+00:00'].includes(m[3]),'UTC_required');
  assert.equal(new Date(Date.parse(m[1]+'Z')).toISOString().slice(0,19),m[1],'valid_calendar_required');
  const base=Date.parse(m[1]+m[3]);assert.ok(Number.isFinite(base),'valid_time_required');
  return BigInt(base)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));
}
export function validateInspectionSourceScope(source,evidenceKind,inventoryProfile='core-v1'){
  assert.ok(['core-v1','full-source-v2'].includes(inventoryProfile),'known_dependency_inventory_profile');
  if(evidenceKind==='accepted-read-only'){
    assert.equal(inventoryProfile,'full-source-v2','accepted_inspection_requires_full_source_inventory');
    assert.equal(source.ciphertextSha256,ACCEPTED_INSPECTOR_CIPHER_SHA256);assert.equal(source.acquisitionReviewSha256,ACCEPTED_INSPECTOR_REVIEW_SHA256);
    assert.equal(source.project,'wtvdjndyxegudufrompx');assert.equal(source.snapshotId,'00000008-000097FC-1');
  }else{
    assert.equal(evidenceKind,'synthetic-offline');assert.notEqual(source.ciphertextSha256,ACCEPTED_INSPECTOR_CIPHER_SHA256,'accepted_cipher_cannot_enter_synthetic_lane');
    assert.notEqual(source.project,'wtvdjndyxegudufrompx','synthetic_source_must_be_fake');
  }
}

// Lexical statement separation only. Dollar bodies are opaque: they are never
// executed or interpreted as dependency-free routines. Unknown forms stay HOLD.
export function splitInspectionSql(bytes){
  inventoryAssert.ok(Buffer.isBuffer(bytes)&&bytes.length<=128*1024*1024,'bounded_SQL_bytes');
  const s=text(bytes),out=[];let start=0,i=0,state='plain',tag='',depth=0,escape=false;
  while(i<s.length){const c=s[i],n=s[i+1];
    if(state==='line'){if(c==='\n')state='plain';i++;continue;}
    if(state==='block'){if(c==='/'&&n==='*'){depth++;i+=2;}else if(c==='*'&&n==='/'){if(--depth===0)state='plain';i+=2;}else i++;continue;}
    if(state==='single'){if(c==="'"&&n==="'"){i+=2;continue;}if(escape&&c==='\\'){i+=2;continue;}if(c==="'")state='plain';i++;continue;}
    if(state==='double'){if(c==='"'&&n==='"'){i+=2;continue;}if(c==='"')state='plain';i++;continue;}
    if(state==='dollar'){if(s.startsWith(tag,i)){i+=tag.length;state='plain';}else i++;continue;}
    if(c==='-'&&n==='-'){state='line';i+=2;continue;}if(c==='/'&&n==='*'){state='block';depth=1;i+=2;continue;}
    if(c==="'"){escape=/[eE]/.test(s[i-1]??'')&&!/[a-z0-9_]/i.test(s[i-2]??'');state='single';i++;continue;}
    if(c==='"'){state='double';i++;continue;}
    if(c==='$'){const m=/^\$(?:[a-z_][a-z0-9_]*)?\$/i.exec(s.slice(i));if(m){tag=m[0];state='dollar';i+=tag.length;continue;}}
    if(c==='\\'&&(i===0||s[i-1]==='\n')){const end=s.indexOf('\n',i),stop=end<0?s.length:end;const directive=s.slice(i,stop);inventoryAssert.match(directive,/^\\(?:unrestrict|restrict) [a-zA-Z0-9]+\s*$/,'unsupported_SQL_metacommand');if(s.slice(start,i).trim())out.push(s.slice(start,i));out.push(directive);i=stop+(end<0?0:1);start=i;continue;}
    if(c===';'){out.push(s.slice(start,i+1));start=++i;continue;}i++;
  }
  inventoryAssert.ok(['plain','line'].includes(state),'unterminated_SQL_token');if(s.slice(start).trim())out.push(s.slice(start));return out;
}
const front=stripDependencySqlPrefix;

export function inventoryAuthenticatedBundle(bundle,{projectionDiagnostic=null}={}){
  inventoryAssert.ok(bundle?.files instanceof Map,'authenticated_bundle_files');
  inventoryAssert.deepEqual([...bundle.files.keys()].sort(),[...REQUIRED].sort(),'six_logical_artifacts');
  inventoryAssert.ok(projectionDiagnostic===null||typeof projectionDiagnostic==='function','projection_diagnostic_sink');
  for(const b of [...bundle.files.values(),bundle.sourceObservationBytes]){
    inventoryAssert.ok(Buffer.isBuffer(b),'artifact_buffer');
    try{screenExportValue(b);}catch(error){throw markInventoryAssertion(error,'secret_content_detected');}
  }
  inventoryAssert.ok([...bundle.files.values()].reduce((n,b)=>n+b.length,0)<=128*1024*1024,'logical_input_limit');
  const holds=new Set(),foreignKeys=[],routines=[],opaqueStatements=[],rows=new Map();
  const fk=new RegExp('^ALTER TABLE (?:ONLY )?('+qualified+')\\s+ADD CONSTRAINT ('+ident+') FOREIGN KEY \\(('+columns+')\\) REFERENCES ('+qualified+')\\(('+columns+')\\)([\\s\\S]*);$','i');
  for(const name of ['schema.sql','supabase-migrations-schema.sql'])for(const raw of splitInspectionSql(bundle.files.get(name))){
    const s=front(raw);if(!s)continue;
    if(/^CREATE (?:OR REPLACE )?(?:FUNCTION|PROCEDURE)\b/i.test(s)){routines.push({artifact:name,sha256:sha(raw),sql:raw});holds.add('ROUTINE_DEPENDENCIES_REQUIRE_INDEPENDENT_REVIEW');continue;}
    const m=fk.exec(s);
    if(m){foreignKeys.push({artifact:name,table:unquote(m[1]),constraint:unquote(m[2]),columns:m[3].split(',').map(unquote),references:unquote(m[4]),referenceColumns:m[5].split(',').map(unquote),suffix:m[6],statementSha256:sha(raw)});continue;}
    if(/\b(?:FOREIGN KEY|REFERENCES)\b/i.test(s)){holds.add('UNSUPPORTED_FOREIGN_KEY_FORM');opaqueStatements.push({artifact:name,sha256:sha(raw),sql:raw});}
    if(/^(?:DO|CALL|COPY)\b/i.test(s)){holds.add('EXECUTABLE_OR_COPY_SCHEMA_FORM_REQUIRES_REVIEW');opaqueStatements.push({artifact:name,sha256:sha(raw),sql:raw});}
  }
  for(const name of ['data.sql','supabase-migrations-data.sql'])for(const raw of splitInspectionSql(bundle.files.get(name))){
    const s=front(raw);if(!s||/^SET standard_conforming_strings = on;$/i.test(s))continue;
    if(projectionDiagnostic!==null)projectionDiagnostic(s);
    const projection=parseH444ProjectionInsert(s);
    if(!projection){holds.add('UNSUPPORTED_DATA_PROJECTION_FORM');opaqueStatements.push({artifact:name,sha256:sha(raw),sql:raw});continue;}
    const row=JSON.parse(projection.rawJson),cols=projection.columns,table=projection.table;object(row,'projection_row');
    if(canonical(Object.keys(row).sort())!==canonical([...cols].sort())){holds.add('PROJECTION_COLUMN_MISMATCH');continue;}
    try{screenExportValue(row);}catch(error){throw markInventoryAssertion(error,'secret_content_detected');}
    if(!rows.has(table))rows.set(table,[]);rows.get(table).push(row);
  }
  const manifest=parse(bundle.files.get('role-and-acl-manifest.json'));
  const projections=manifest.relationPrivileges;
  if(!Array.isArray(projections)||!projections.length)holds.add('PROJECTION_ALLOWLIST_UNAVAILABLE');
  const declared=new Set((projections??[]).map(p=>p.name));
  for(const table of rows.keys())if(!declared.has(table))holds.add('UNDECLARED_DATA_PROJECTION');
  const metadata=bundle.auxiliary?.get('storage-snapshot-identities.json');
  const identities=metadata?parse(metadata):null;
  if(!Array.isArray(identities?.objects))holds.add('AUTHENTIC_STORAGE_IDENTITIES_UNAVAILABLE');
  // Preserve all original disposition evidence for independent/native policy
  // validation. Offline JSON equality is not PostgreSQL jsonb identity hashing.
  const dispositionTables=['storage_quarantine_observations','storage_quarantine_authorizations','storage_quarantine_objects','storage_quarantine_deletions','storage_historical_observations','storage_historical_approvals','storage_historical_objects','storage_historical_retirements','storage_historical_revocations'];
  const dispositionEvidence=Object.fromEntries(dispositionTables.map(n=>['tongs.'+n,{projectionDeclared:declared.has('tongs.'+n),rowsParsed:rows.get('tongs.'+n)??null,complete:false}]));
  for(const n of dispositionTables)if(!declared.has('tongs.'+n))holds.add('SOURCE_DISPOSITION_PROJECTION_UNAVAILABLE');
  holds.add('SOURCE_DISPOSITION_POLICY_REQUIRES_NATIVE_VALIDATION');
  const allObjects=rows.get('storage.objects')??[];
  const requiredIds=new Set((identities?.objects??[]).map(o=>o.id));
  if(allObjects.some(o=>!requiredIds.has(o.id)))holds.add('ADDITIONAL_STORAGE_BODY_REQUIREMENTS_UNRESOLVED');
  return {schema:'forge.h444-er1-confidential-dependency-inventory.v1',sourceSnapshotId:bundle.receipt?.snapshotId,
    artifactCommitments:[...bundle.files].map(([name,b])=>({name,bytes:b.length,sha256:sha(b)})),
    projections:(projections??[]).map(p=>({name:p.name,columns:p.columns,rowsParsed:(rows.get(p.name)??[]).length,complete:false})),
    foreignKeys,routines,opaqueStatements,storage:{originalIdentities:identities,allMetadataRows:allObjects,
      requiredMetadataKeys:[...new Set(allObjects.flatMap(o=>Object.keys(o.metadata??{})))].sort(),
      references:foreignKeys.filter(f=>f.references==='storage.objects'),dispositionEvidence,dispositionsCertified:false},
    canonicalReferences:Object.fromEntries(['tongs.workpiece_files','tongs.brand_asset_revisions','tongs.brand_profile_revisions','tongs.workspaces','tongs.episodes'].map(n=>[n,rows.get(n)??[]])),
    holds:[...holds].sort(),complete:false,restored:false,certified:false};
}

/** Adapters: verifySafeguards (actual current custody/account/output checks),
 * beginAttempt (create-only fsynced journal), authenticateEnvelope (existing
 * decryptExportBundle), clearEnvelope (existing clearExportBundle), and
 * createEncryptedInventoryPublication (reviewed prepare/commit/abort using the
 * existing metadata envelope ONLY). No fallback one-phase publisher is allowed.
 * Adapter source and every crypto dependency must be in reviewed programBytes. */
export async function inspectAcceptedRecoveryDependencies({request,expected,records,programBytes,ciphertext},adapters){
  let bundle,payload,ownedCiphertext,publication,ownedOperations=false,cleanupFailed=false,result,clearAttempted=false,sourceReleased=false,closureFresh=false;
  let inventoryPhase='BASE_INVENTORY',rejectionCode=null,legacyDiagnostic='NOT_RUN',secretDiagnostic=null;
  const stages={schema:INSPECTION_STAGE_RECEIPTS_SCHEMA,authentication:'NOT_STARTED',inventory:'NOT_STARTED',publication:'NOT_STARTED',cleanup:'NOT_REQUIRED'};
  const reject=()=>{for(const key of ['authentication','inventory','publication'])if(stages[key]==='STARTED')stages[key]='REJECTED';};
  const diagnostics=(reason='INSPECTION_OR_SAFEGUARD_REJECTED')=>({...(rejectionCode?{inventoryRejectionCode:rejectionCode}:{}),...(legacyDiagnostic!=='NOT_RUN'?{legacyProjectionDiagnostic:legacyDiagnostic}:{}),
    ...(secretDiagnostic&&reason==='INSPECTION_OR_SAFEGUARD_REJECTED'&&rejectionCode==='EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED'&&stages.authentication==='COMPLETED'&&stages.inventory==='REJECTED'&&stages.publication==='NOT_STARTED'?{secretScreenDiagnostic:secretDiagnostic}:{})});
  const holdResult=(reason='INSPECTION_OR_SAFEGUARD_REJECTED')=>({schema:ACCEPTED_INSPECTOR_SCHEMA,status:'HOLD',reason,restored:false,certified:false,plaintextPublished:false,automaticRetries:0,...diagnostics(reason)});
  const now=adapters?.now??(()=>new Date());
  const recordStage=()=>{if(typeof adapters?.recordStageReceipt==='function')adapters.recordStageReceipt(validateInspectionStageReceipts({...stages}),{final:false});};
  const clock=()=>{const at=+new Date(now());assert.ok(at>=Date.parse(request.window.notBefore)&&at<Date.parse(request.window.dispatchBefore),'inspection_window_closed');};
  const invoke=async(name,...args)=>{clock();ownedOperations=true;closureFresh=false;stages.cleanup='UNVERIFIED';const r=await adapters[name](...args);clock();return r;};
  const validateClose=receipt=>{assert.equal(receipt?.scope,'all-owned-confidential-children');assert.equal(receipt.allClosed,true);assert.equal(receipt.observation,'actual-close');hash(receipt.sha256,'actual_close_receipt');return receipt;};
  const closed=async()=>{closureFresh=false;const receipt=validateClose(await adapters.terminationReceipt());closureFresh=true;return receipt;};
  try{
    object(request,'inspection_request');object(expected,'independent_bindings');
    screenExportValue(request);
    assert.equal(request.schema,ACCEPTED_INSPECTOR_SCHEMA);assert.ok(['accepted-read-only','synthetic-offline'].includes(request.evidenceKind));
    assert.equal(request.candidate,ACCEPTED_INSPECTOR_CANDIDATE);uuid(request.operationId);
    assert.equal(request.maximumAttempts,1);assert.equal(request.automaticRetries,0);
    for(const name of ['verifySafeguards','beginAttempt','authenticateEnvelope','clearEnvelope','createEncryptedInventoryPublication','terminationReceipt'])assert.equal(typeof adapters?.[name],'function','reviewed_'+name);
    assert.equal(request.operator,expected.operator);assert.equal(request.reviewer,expected.reviewer);assert.notEqual(request.operator,request.reviewer);
    assert.ok(typeof expected.owner==='string'&&expected.owner.trim().length>=3,'named_owner_required');
    assert.ok(typeof expected.ownerApprovalReference==='string'&&expected.ownerApprovalReference.trim().length>=3,'owner_approval_reference_required');
    for(const k of ['accountContextSha256','hostContextSha256','programClosureSha256','moduleGraphProofSha256'])hash(expected[k],k);
    hash(expected.packageSha256,'independent_package_hash');assert.equal(sha(canonical(request)),expected.packageSha256,'reviewed_package_changed');
    const start=Date.parse(request.window.notBefore),cutoff=Date.parse(request.window.dispatchBefore),end=Date.parse(request.window.expiresAt);
    for(const t of Object.values(request.window))preciseTime(t,true);
    assert.ok([start,cutoff,end].every(Number.isFinite)&&cutoff>start&&end-start<=30*60000&&end-cutoff>=5*60000,'bounded_inspection_window');clock();
    const checkCipher=bytes=>{assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=133*1024*1024,'bounded_ciphertext');assert.equal(sha(bytes),request.source.ciphertextSha256,'accepted_ciphertext_changed');};
    if(ciphertext!==undefined)checkCipher(ciphertext);else assert.equal(typeof adapters.readAcceptedCiphertext,'function','reviewed_lazy_cipher_reader_required');
    validateInspectionSourceScope(request.source,request.evidenceKind,request.inventoryProfile);
    if(request.inventoryProfile==='full-source-v2')assert.equal(request.inventoryRepresentation,'lossless-deflate-v1','explicit_derived_inventory_representation_required');
    if(request.evidenceKind==='accepted-read-only'){
      assert.equal(request.source.ciphertextSha256,ACCEPTED_INSPECTOR_CIPHER_SHA256);assert.equal(request.source.acquisitionReviewSha256,ACCEPTED_INSPECTOR_REVIEW_SHA256);
      assert.equal(request.source.project,'wtvdjndyxegudufrompx');assert.equal(request.source.snapshotId,'00000008-000097FC-1');
      assert.equal(expected.parentCustodySha256,ACCEPTED_INSPECTOR_PARENT_CUSTODY_SHA256,'current_parent_custody_required');
    }else{
      assert.equal(adapters.syntheticFixtureOnly,true,'synthetic_adapter_must_not_bind_authentic_cipher');assert.equal(adapters.syntheticCiphertextSha256,request.source.ciphertextSha256,'synthetic_fixture_binding');
    }
    for(const name of ['parentCustody','custody','riskRenewal','independentReview','moduleGraphProof']){
      assert.ok(Buffer.isBuffer(records?.[name]),'review_record_bytes');hash(expected[name+'Sha256'],'review_record_digest');assert.equal(sha(records[name]),expected[name+'Sha256'],'review_record_changed');
    }
    const parent=parse(records.parentCustody),custody=parse(records.custody),risk=parse(records.riskRenewal),review=parse(records.independentReview),graph=parse(records.moduleGraphProof);
    if(request.inventoryProfile==='full-source-v2')validateInventorySlot(request.publicationSlot,{operationId:request.operationId,outputDirectorySha256:custody.outputDirectorySha256});
    for(const record of [parent,custody,risk,review,graph])screenExportValue(record);
    assert.equal(parent.schema,'forge.h444-er1-custody-renewal.v1');assert.equal(parent.candidate,request.candidate);
    assert.equal(parent.ciphertextSha256,request.source.ciphertextSha256);assert.equal(parent.reuseApproved,true);
    assert.equal(custody.operationId,request.operationId);assert.equal(custody.ciphertextSha256,request.source.ciphertextSha256);
    assert.equal(custody.parentCustodySha256,expected.parentCustodySha256,'child_custody_parent_binding');
    assert.equal(custody.operator,request.operator);assert.equal(custody.accountContextSha256,expected.accountContextSha256);assert.equal(custody.hostContextSha256,expected.hostContextSha256);
    assert.equal(custody.acceptedAcquisitionAttempt,'02');assert.ok(preciseTime(custody.retentionDeadline)>=preciseTime(request.window.expiresAt)&&preciseTime(custody.retentionDeadline)<=preciseTime(parent.reviewRetentionDeadline),'parent_retention_may_not_be_extended');
    for(const k of ['restrictedAclVerified','reparseFree','gitExcluded','servingExcluded','deploymentExcluded','noPlaintextFiles','noRawDiagnostics'])assert.equal(custody[k],true,'mandatory_safeguard_'+k);
    assert.equal(risk.schema,'forge.h444-er1-current-scope-risk-renewal.v1');assert.equal(risk.operationId,request.operationId);assert.equal(risk.candidate,request.candidate);
    assert.equal(risk.scope,'read-only-dependency-inspection');assert.equal(risk.custodyRecordSha256,expected.custodySha256);
    assert.equal(risk.owner,expected.owner);assert.equal(risk.ownerApprovalReference,expected.ownerApprovalReference);assert.equal(risk.operator,request.operator);
    assert.equal(risk.accountContextSha256,expected.accountContextSha256);assert.equal(risk.hostContextSha256,expected.hostContextSha256);
    assert.ok(preciseTime(risk.approvedAt,true)<=preciseTime(request.window.notBefore,true),'approval_must_precede_current_window');
    assert.ok(preciseTime(risk.notBefore,true)<=preciseTime(request.window.notBefore,true)&&preciseTime(risk.expiresAt,true)>=preciseTime(request.window.expiresAt,true),'risk_renewal_must_cover_current_window');
    for(const k of ['payloadAccepted','decryptionKeyAccepted','sameAccountMemoryAccepted'])assert.equal(risk[k],true,'renewed_risk_'+k);
    assert.deepEqual([...risk.residualClasses].sort(),[...RISKS].sort(),'complete_current_residual_profile');
    for(const k of ['sourceCredentialsAuthorized','credentialRetrievalAuthorized','acquisitionAuthorized','restorationAuthorized'])assert.equal(risk[k],false,'inspection_excludes_'+k);
    // Persistent-output path controls come from the incorporated confidential
    // procedure. Unknown sync/backup exposure needs a SPECIFIC owner amendment,
    // not an inferred waiver from generic residual-risk acceptance.
    assert.equal(custody.pathControlMode,expected.pathControlMode,'reviewed_path_control_mode');
    assert.ok(['verified-exclusions','owner-amended-unknown-exposures'].includes(expected.pathControlMode),'explicit_path_controls');
    if(expected.pathControlMode==='verified-exclusions'){
      assert.equal(custody.syncExcluded,true);assert.equal(custody.backupExcluded,true);
      for(const k of ['syncExclusionProofSha256','backupExclusionProofSha256']){hash(expected[k],k);assert.equal(custody[k],expected[k]);assert.equal(review[k],expected[k]);}
    }else{
      const a=risk.pathControlAmendment;object(a,'explicit_owner_path_control_amendment');hash(expected.pathControlAmendmentSha256,'reviewed_path_amendment');
      assert.equal(sha(canonical(a)),expected.pathControlAmendmentSha256);assert.equal(review.pathControlAmendmentSha256,expected.pathControlAmendmentSha256);
      assert.equal(a.schema,'forge.h444-er1-path-exclusion-amendment.v1');assert.equal(a.owner,expected.owner);assert.equal(a.ownerApprovalReference,expected.pathControlAmendmentReference);
      assert.ok(typeof expected.pathControlAmendmentReference==='string'&&expected.pathControlAmendmentReference.length>=3,'specific_owner_amendment_reference');
      assert.equal(a.operationId,request.operationId);assert.equal(a.accountContextSha256,expected.accountContextSha256);assert.equal(a.hostContextSha256,expected.hostContextSha256);
      assert.equal(a.candidate,request.candidate);assert.equal(a.sourceCiphertextSha256,request.source.ciphertextSha256);assert.equal(a.sourcePathPolicy,'ACCEPTED_ATTEMPT02_ONLY');
      assert.equal(a.outputDirectorySha256,custody.outputDirectorySha256);assert.equal(a.parentCustodySha256,expected.parentCustodySha256);
      assert.equal(a.change,'ACCEPT_UNKNOWN_SYNC_AND_AUTOMATIC_BACKUP_PATH_EXPOSURE_FOR_THIS_OPERATION');
      assert.equal(a.plaintextFilesAuthorized,false);assert.equal(a.sourceCredentialsAuthorized,false);
      assert.ok(preciseTime(a.approvedAt,true)<=preciseTime(request.window.notBefore,true)&&preciseTime(a.expiresAt,true)>=preciseTime(request.window.expiresAt,true),'path_amendment_window');
    }
    assert.equal(review.pathControlMode,expected.pathControlMode);
    assert.equal(review.packageSha256,expected.packageSha256);assert.equal(review.reviewer,request.reviewer);assert.equal(review.verdict,'APPROVED_READ_ONLY_DEPENDENCY_INSPECTION');
    assert.equal(review.riskRenewalSha256,expected.riskRenewalSha256);assert.equal(review.custodySha256,expected.custodySha256);
    assert.equal(review.parentCustodySha256,expected.parentCustodySha256);assert.equal(review.programClosureSha256,expected.programClosureSha256);assert.equal(review.moduleGraphProofSha256,expected.moduleGraphProofSha256);
    assert.equal(sha(canonical([...request.programs].sort((a,b)=>a.path.localeCompare(b.path)))),expected.programClosureSha256,'actual_declared_program_closure_changed');
    assert.equal(graph.programClosureSha256,expected.programClosureSha256);assert.equal(graph.reviewer,request.reviewer);assert.equal(graph.verdict,'CLOSED_STATIC_LOCAL_DEPENDENCY_GRAPH');
    for(const k of ['localImportsComplete','powerShellDotSourcesComplete','dynamicImportsClosed'])assert.equal(graph[k],true,'closed_module_graph_'+k);
    assert.ok(programBytes instanceof Map&&Array.isArray(request.programs),'actual_program_byte_closure');
    assert.deepEqual([...programBytes.keys()].sort(),request.programs.map(p=>p.path).sort(),'closed_program_membership');
    for(const path of [...ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS,request.adapterProgramPath,graph.bootstrapProgramPath,graph.supervisorProgramPath])assert.ok(programBytes.has(path),'required_reviewed_program_'+path);
    for(const p of request.programs){assert.ok(Buffer.isBuffer(programBytes.get(p.path))&&programBytes.get(p.path).length>0,'program_bytes');assert.equal(sha(programBytes.get(p.path)),p.sha256,'reviewed_program_changed');}
    const safe=await invoke('verifySafeguards',{request,custody,risk,review});
    assert.equal(safe?.verified,true);assert.equal(safe.accountContextSha256,custody.accountContextSha256);assert.equal(safe.hostContextSha256,custody.hostContextSha256);assert.equal(safe.outputDirectorySha256,custody.outputDirectorySha256);
    assert.equal(safe.moduleGraphVerified,true);assert.equal(safe.moduleGraphProofSha256,expected.moduleGraphProofSha256);assert.equal(safe.programClosureSha256,expected.programClosureSha256);
    for(const k of ['gitExcluded','servingExcluded','deploymentExcluded','restrictedAclVerified','reparseFree'])assert.equal(safe[k],true,'actual_safeguard_'+k);
    assert.equal(safe.pathControlMode,expected.pathControlMode);
    if(expected.pathControlMode==='verified-exclusions'){
      assert.equal(safe.syncExcluded,true);assert.equal(safe.backupExcluded,true);
      assert.equal(safe.syncExclusionProofSha256,expected.syncExclusionProofSha256);assert.equal(safe.backupExclusionProofSha256,expected.backupExclusionProofSha256);
    }else{assert.equal(safe.pathControlAmendmentVerified,true);assert.equal(safe.pathControlAmendmentSha256,expected.pathControlAmendmentSha256);}
    const journal=await invoke('beginAttempt',{operationId:request.operationId,packageSha256:expected.packageSha256,ciphertextSha256:request.source.ciphertextSha256,maximumAttempts:1,automaticRetries:0});
    assert.equal(journal?.durable,true);assert.equal(journal?.createOnly,true);hash(journal?.sha256,'durable_inspection_attempt');
    if(ciphertext===undefined){clock();ownedOperations=true;ownedCiphertext=await adapters.readAcceptedCiphertext();clock();checkCipher(ownedCiphertext);ciphertext=ownedCiphertext;}
    // Assign returned plaintext ownership before any post-call deadline check.
    // A callback that crosses the cutoff must still reach finally/clearEnvelope.
    clock();ownedOperations=true;closureFresh=false;stages.cleanup='UNVERIFIED';stages.authentication='STARTED';recordStage();clock();bundle=await adapters.authenticateEnvelope(ciphertext);clock();
    assert.equal(bundle.receipt?.snapshotId,request.source.snapshotId,'authenticated_snapshot_changed');
    if(request.evidenceKind==='accepted-read-only')assert.equal(bundle.receipt?.schema,'forge.storage-h444-logical-export-receipt.v1');
    await closed();clock();stages.authentication='COMPLETED';recordStage();clock();stages.inventory='STARTED';recordStage();clock();
    inventoryPhase='BASE_INVENTORY';
    // Compare only the frozen parser on this same already-authenticated input.
    // No captures, source values or extra decrypt/read leave this worker.
    const baseInventory=inventoryAuthenticatedBundle(bundle,{projectionDiagnostic:sql=>{
      if(legacyDiagnostic==='RANGE_ERROR_REPRODUCED')return;
      legacyDiagnostic='INCOMPLETE';
      legacyDiagnostic=probeLegacyProjectionInsert(sql);
    }});
    inventoryPhase='EXPANDED_EXTRACTION';
    const inventory=request.inventoryProfile==='full-source-v2'
      ?extractExpandedRecoveryDependencies(bundle,{sha256:sha,baseInventory,evidenceKind:request.evidenceKind,representation:request.inventoryRepresentation})
      :baseInventory;
    inventoryPhase='COMPLETE_INVENTORY_BINDING';
    const completeInventory={...inventory,inspection:{candidate:request.candidate,operationId:request.operationId,packageSha256:expected.packageSha256,
      custodySha256:expected.custodySha256,riskRenewalSha256:expected.riskRenewalSha256,journalSha256:journal.sha256,evidenceKind:request.evidenceKind}};
    if(request.inventoryProfile==='full-source-v2')transferRoleAclMetadataScope(inventory,completeInventory);
    try{if(request.inventoryProfile==='full-source-v2')screenFullSourceInventory(completeInventory,getRoleAclMetadataScope(completeInventory));else screenExportValue(completeInventory);}catch(error){throw markInventoryAssertion(error,'secret_content_detected');}
    inventoryPhase='ENCODING';
    payload=request.inventoryProfile==='full-source-v2'?encodeRecoveryInventory(completeInventory):Buffer.from(JSON.stringify(completeInventory));
    inventoryPhase='ENCODED_OUTPUT_BOUND';
    inventoryAssert.ok(payload.length<=32*1024*1024,'existing_metadata_cipher_output_limit');
    try{screenExportValue(payload);}catch(error){throw markInventoryAssertion(error,'secret_content_detected');}
    clock();stages.inventory='COMPLETED';recordStage();clock();stages.publication='STARTED';recordStage();clock();
    publication=adapters.createEncryptedInventoryPublication(payload,{operationId:request.operationId,outputDirectorySha256:custody.outputDirectorySha256});
    for(const name of ['prepare','commit','abort'])assert.equal(typeof publication?.[name],'function','reviewed_inventory_transaction_'+name);
    const closureChallenge=sha(canonical({operationId:request.operationId,packageSha256:expected.packageSha256,stage:'encrypted-inventory-readback'}));
    closureFresh=false;const prepared=await publication.prepare({closureChallenge});
    assert.equal(prepared?.preparedClose?.operationId,request.operationId);assert.equal(prepared.preparedClose.closureChallenge,closureChallenge);
    validateClose(prepared.preparedClose.receipt);closureFresh=true;clock();
    // The reviewed clearer is memory-only. Release source BEFORE commit;
    // the actual postcommit DRAIN also serves as the final DRAIN.
    clearAttempted=true;closureFresh=false;await adapters.clearEnvelope(bundle);sourceReleased=true;
    payload.fill(0);ownedCiphertext?.fill(0);clock();closureFresh=false;
    const published=await publication.commit();
    await closed();clock();
    assert.equal(published?.format,'H444ENC1/AES-256-GCM/DPAPI-CurrentUser');
    for(const k of ['durable','readbackVerified','restrictedAclVerified','noPlaintextPublished'])assert.equal(published[k],true,'encrypted_publication_'+k);
    hash(published.sha256,'encrypted_inventory_digest');
    stages.publication='COMPLETED';
    result={schema:ACCEPTED_INSPECTOR_SCHEMA,status:'INSPECTED_WITH_EXPLICIT_HOLDS',evidenceKind:request.evidenceKind,encryptedInventorySha256:published.sha256,
      foreignKeyCount:inventory.foreignKeys.length,projectionCount:inventory.projections.length,holdCodes:inventory.holds,
      complete:false,restored:false,certified:false,plaintextPublished:false,automaticRetries:0,...diagnostics()};
  }catch(error){
    if(stages.inventory==='STARTED'){
      rejectionCode=inventoryRejectionCode(error,inventoryPhase);
      if(inventoryPhase==='EXPANDED_EXTRACTION'&&rejectionCode==='EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED'&&stages.authentication==='COMPLETED'&&stages.publication==='NOT_STARTED')secretDiagnostic=secretScreenDiagnostic(error);
    }
    reject();result=holdResult();
  }
  finally{
    payload?.fill(0);ownedCiphertext?.fill(0);
    try{
      if(bundle&&!clearAttempted){clearAttempted=true;closureFresh=false;await adapters.clearEnvelope(bundle);sourceReleased=true;}
      if(ownedOperations&&!closureFresh)await closed();
    }catch{result={...holdResult('CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'),terminationVerified:false};cleanupFailed=true;}
    if(result?.status==='HOLD'&&publication){
      stages.publication='REJECTED';closureFresh=false;
      try{const cleanup=await publication.abort();assert.equal(cleanup?.ownedInventoryAbsent,true);assert.equal(cleanup.cleanupVerified,true);}
      catch{cleanupFailed=true;result={...holdResult(),encryptedPublication:'MAY_HAVE_OCCURRED'};}
      try{await closed();}catch{cleanupFailed=true;result={...holdResult('CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'),terminationVerified:false};}
    }
    if(bundle&&!sourceReleased){cleanupFailed=true;result={...result,reason:'CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED',terminationVerified:false};}
    stages.cleanup=ownedOperations?(cleanupFailed?'UNVERIFIED':'VERIFIED'):'NOT_REQUIRED';
  }
  if(result&&result.reason!=='INSPECTION_OR_SAFEGUARD_REJECTED')delete result.secretScreenDiagnostic;
  validateInspectionStageReceipts(stages);
  return {...result,stageReceipts:{...stages}};
}
