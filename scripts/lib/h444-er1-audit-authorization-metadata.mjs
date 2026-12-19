// Pure historical audit-metadata classification. No IO, authority, publication,
// codec or lexer implementation. Existing callers retain all credential rules.
// This accepts exact validated audit metadata previously rejected by its name;
// it does not authenticate the source or reactivate historical authorization.
import {createHash} from 'node:crypto';
const scopes=new WeakMap(),inventoryScopes=new WeakMap(),MAX=132*1024*1024;
const demand=(ok,code='METADATA_RECOGNITION_REJECTED')=>{if(!ok){const e=new Error(code);e.code=code;throw e;}};
const own=(o,k)=>{const d=o&&Object.getOwnPropertyDescriptor(o,k);demand(d&&d.enumerable&&Object.hasOwn(d,'value'));return d.value;};
function keys(o,expected){demand(o&&Object.getPrototypeOf(o)===Object.prototype);const names=Reflect.ownKeys(o);demand(names.length===expected.length&&names.every(k=>typeof k==='string')&&names.slice().sort().join('\0')===expected.slice().sort().join('\0'));for(const k of names)own(o,k);}
const sha=x=>createHash('sha256').update(x).digest('hex');
const hash=x=>demand(typeof x==='string'&&/^[a-f0-9]{64}$/.test(x));
const candidate=x=>demand(typeof x==='string'&&/^[a-f0-9]{40}$/.test(x));
const text=(x,min=1,max=512)=>demand(typeof x==='string'&&x.trim().length>=min&&x.length<=max);
const at=x=>{demand(typeof x==='string'&&Number.isFinite(Date.parse(x)));return Date.parse(x);};
// Canonical byte commitment compatible with the existing exporter replacer.
// Iteration avoids a recursive stack or a second full-size serialized string.
export function metadataCanonicalCommitment(value,newline=false){
 const h=createHash('sha256'),work=[{v:value}],active=new WeakSet();let count=0;
 const put=s=>{count+=Buffer.byteLength(s);demand(count<=MAX);h.update(s);};
 while(work.length){const item=work.pop();if(item.token!==undefined){put(item.token);continue;}if(item.leave){active.delete(item.v);continue;}
  const v=item.v;
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'){
   if(typeof v==='number')demand(Number.isFinite(v)&&!Object.is(v,-0));put(JSON.stringify(v));continue;
  }
  demand(v&&typeof v==='object'&&(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype));demand(!active.has(v)&&Object.getOwnPropertySymbols(v).length===0);active.add(v);work.push({v,leave:true});
  if(Array.isArray(v)){
   const names=Object.getOwnPropertyNames(v);demand(names.length===v.length+1&&names[names.length-1]==='length');work.push({token:']'});
   for(let i=v.length-1;i>=0;i--){const d=Object.getOwnPropertyDescriptor(v,String(i));demand(d&&d.enumerable&&Object.hasOwn(d,'value'));work.push({v:d.value});if(i)work.push({token:','});}work.push({token:'['});
  }else{
   const names=Object.getOwnPropertyNames(v);for(const k of names)own(v,k);
   // Integer-index key enumeration follows Object.fromEntries + JSON.stringify.
   const ordered=Object.keys(Object.fromEntries(names.sort().map(k=>[k,null])));work.push({token:'}'});
   for(let i=ordered.length-1;i>=0;i--){const k=ordered[i];work.push({v:own(v,k)});work.push({token:':'});work.push({token:JSON.stringify(k)});if(i)work.push({token:','});}work.push({token:'{'});
  }
 }if(newline)put('\n');return {sha256:h.digest('hex'),bytes:count};
}
export const metadataCanonicalSha256=(value,newline=false)=>metadataCanonicalCommitment(value,newline).sha256;
const same=(a,b)=>metadataCanonicalSha256(a)===metadataCanonicalSha256(b);
const FUNCTIONS=Object.freeze([
 {signature:'tongs.enqueue_youtube_publication_job(uuid,uuid,uuid)',identity:'tongs.enqueue_youtube_publication_job(p_publication_operation_id uuid, p_publication_attempt_id uuid, p_finalized_package_id uuid)',definitionSha256:'aa751eb4de581055b0b3284d566990336ad27b92e9a8ceaa8e079a85106ff7c7'},
 {signature:'tongs.finalize_quench_destination_package(uuid,uuid,uuid,uuid,uuid,text,integer,text,uuid,jsonb)',identity:'tongs.finalize_quench_destination_package(p_operation_key uuid, p_workspace_id uuid, p_workpiece_id uuid, p_executable_destination_id uuid, p_manifest_snapshot_id uuid, p_manifest_content_hash text, p_metadata_revision integer, p_metadata_content_hash text, p_destination_capability_revision_id uuid, p_resolved_package jsonb)',definitionSha256:'f535a58d9c2787b83810ce0d980427f345e45dc31d161553130191a54f89267d'},
 {signature:'tongs.retry_youtube_publication_stage(uuid,uuid,uuid)',identity:'tongs.retry_youtube_publication_stage(p_workspace_id uuid, p_workpiece_id uuid, p_publication_operation_id uuid)',definitionSha256:'d9cae8b90990d02245a74a2b527134ef03c046712f2dab75852d7229cd0e992f'},
]);
const AUTH_KEYS='schema sourceProject candidate operation ownerApprovalReference securityNecessityReference operator independentReviewer reviewReference recoveryReference costApprovalReference costCeilingUsd notBefore expiresAt sqlSha256 observationSqlSha256 convergenceMigrationSha256 originalCatalogSha256 correctedCatalogSha256 beforeRecordsSha256 afterRecordsSha256 lineageSha256 historySha256 financialSha256 storageSha256'.split(' ');
const STATE_KEYS='sourceProject candidate observedAt snapshotId lineage historyColumns versions lineageSha256 historySha256 financialSha256 storageSha256 recordsJson recordsSha256 catalogSha256 transactionOutcome evidenceReference'.split(' ');
const MANAGED_KEYS='mode credentialReference credentialReadOnly roleName serverVersionNum executionSha256 interventionCandidate independentReviewer reviewReference reviewVerdict riskAcceptanceReference ownerSupervisionReference exclusiveDdlReference recoveryEvidenceSha256 recoveryApprovalPrefix maximumAttempts automaticRetries'.split(' ');
const APPROVAL_KEYS='schema allowedOperation evidenceKind sourceProject candidate planSha256 principal clientImageId ownerApprovalReference independentReviewer operator priorStopSupersededReference scopeReviewReference secretReviewReference riskAcceptanceReference recoveryReference costApprovalReference costCeilingUsd payer notBefore expiresAt cleanupDeadline destination bodyDirectory bodyReceiptsSha256 inventorySha256 lineageSha256 historySha256 financialSha256 storageSha256 limits'.split(' ');
const PROTECTED=['lineageSha256','historySha256','financialSha256','storageSha256'];
export const SYNTHETIC_AUDIT_FIELDS=Object.freeze({
 'artifact-provenance':['artifactSet','exportReceipt','sourceObservation','snapshotConsistency','interventionBinding'],
 'schema-dependencies':['statementInventory','objectDefinitions','dependencyGraph','constraintDefinitions','triggerPolicies','rlsAcl','catalogCollisionPlan'],
 'roles-acls-sequences':['roleOptions','memberships','defaultAcls','ownershipGrants','sequenceState','temporaryPrincipalDisposition'],
 'sql-transaction-screen':['statementScreen','metacommandScreen','transactionScreen','reviewedTransformations','triggerSuppressionPlan','fullConstraintValidationPlan'],
 'history-financial-projections':['originalHistoryRows','originalHistoryMembership','projectionRows','financialPredecessors'],
 'external-effects':['sourceInventory','elevenKindCoverage','sourceCatalog','neutralizationPlan'],
 'storage-policy-identities':['preservedBodies','originalIdentities','allMetadataRows','bucketPolicy','dispositionPolicy','headerLimits','additionalObligations'],
 'canonical-reference-closure':['foreignKeys','nonForeignKeyConsumers','assetTenantMapping','brandInspectionAuthority','objectIdentityResolution'],
});
for(const fields of Object.values(SYNTHETIC_AUDIT_FIELDS))Object.freeze(fields);
function validateSyntheticAppendix(role,s){
 demand(s.evidenceKind==='synthetic-offline'&&s.project==='syntheticfixtureonly'&&role.snapshotId==='SYNTHETIC-SNAPSHOT');
 const a=role.syntheticSuppliedCommitments;keys(a,['schema','evidenceKind','sourceProject','snapshotId','authenticEvidence','executionAuthorized','certified','groups']);
 demand(a.schema==='forge.h444-er1-synthetic-supplied-commitments.v1'&&a.evidenceKind==='SYNTHETIC_ONLY_NOT_AUTHORITY'&&a.sourceProject===s.project&&a.snapshotId===role.snapshotId&&a.authenticEvidence===false&&a.executionAuthorized===false&&a.certified===false);
 keys(a.groups,Object.keys(SYNTHETIC_AUDIT_FIELDS));let count=0;
 for(const [group,fields]of Object.entries(SYNTHETIC_AUDIT_FIELDS)){keys(a.groups[group],fields);for(const field of fields){
  const e=a.groups[group][field];keys(e,['evidenceKind','sourceLocator','value','valueSha256']);
  demand(e.evidenceKind==='SYNTHETIC_ONLY_NOT_AUTHORITY'&&e.value&&typeof e.value==='object'&&Object.keys(e.value).length>0);
  demand(same(e.sourceLocator,['roleAndAclManifest','syntheticSuppliedCommitments','groups',group,field,'value'])&&e.valueSha256===metadataCanonicalSha256(e.value));count++;
 }}demand(count===44);
}
const CATALOG_QUERY='5827792020d43dd397c5700754c87bc5435d6aa838e12139f7a9ab04e4b3ffa1';
const VERSIONS='2b004ba4d86ecb70056134fdc8b23e36e589a94464cfbeb125f4b2afd66b29ca';
function catalog(rows){
 demand(Array.isArray(rows)&&rows.length>3);const seen=new Set();
 const sorted=rows.slice().sort((a,b)=>{const x=a.category+'|'+a.identity,y=b.category+'|'+b.identity;return x<y?-1:x>y?1:0;});
 const h=createHash('sha256');for(let i=0;i<sorted.length;i++){const r=sorted[i];keys(r,['category','identity','canonical']);text(r.category,3);text(r.identity,1,MAX);demand(typeof r.canonical==='string');const k=r.category+'|'+r.identity;demand(!seen.has(k));seen.add(k);if(i)h.update('\n');h.update(k+'|'+sha(r.canonical));}return h.digest('hex');
}
function records(s,phase){
 demand(typeof s==='string');const rows=JSON.parse(s);demand(Array.isArray(rows)&&rows.length===3);
 rows.forEach((r,i)=>{keys(r,'identity oid owner securityDefiner config definitionSha256 acl'.split(' '));demand(r.identity===FUNCTIONS[i].signature&&Number.isSafeInteger(r.oid)&&r.oid>0&&r.owner==='postgres'&&r.securityDefiner===true&&r.definitionSha256===FUNCTIONS[i].definitionSha256);
  demand(same(r.config,[i===1?'search_path=pg_catalog, tongs, extensions':'search_path=pg_catalog, tongs']));
  demand(same(r.acl,(phase==='before'?['PUBLIC','authenticated','postgres','service_role']:['authenticated','postgres','service_role']).map(grantee=>({grantee,grantor:'postgres',privilege:'EXECUTE',grantable:false}))));});return rows;
}
function validateReceipt(r,links){
 keys(r,'schema sourceProject candidate authorization authorizationSha256 attempt before after originalCatalog correctedCatalog catalogQuerySha256 catalogContext independentReview'.split(' '));
 demand(r.schema==='forge.h444-quench-acl-intervention.v1'&&r.sourceProject===links.project&&r.candidate===links.interventionCandidate);
 const a=r.authorization;keys(a,AUTH_KEYS);demand(a.schema==='forge.h444-quench-acl-authorization.v1'&&a.operation==='revoke-three-quench-public-execute'&&a.sourceProject===r.sourceProject&&a.candidate===r.candidate);
 for(const k of ['ownerApprovalReference','securityNecessityReference','operator','independentReviewer','reviewReference','recoveryReference','costApprovalReference'])text(a[k],3);
 demand(a.operator!==a.independentReviewer&&typeof a.costCeilingUsd==='number'&&Number.isFinite(a.costCeilingUsd)&&a.costCeilingUsd>=0);
 for(const k of AUTH_KEYS.filter(k=>k.endsWith('Sha256')))hash(a[k]);
 const start=at(a.notBefore),end=at(a.expiresAt);demand(end>start&&end-start<=1800000);
 demand(a.sqlSha256==='19fa621acdc1312a4d23aba930d3de83f3b9caab87b47bfcec2c6a3ad84708e9'&&a.observationSqlSha256==='b88ede734880193f8d8904ed28963b76d6ced53fb7bdb3bddec2cd94cb727d96'&&a.convergenceMigrationSha256==='89ed0357954f9a23a45dd620a1689bb044a11688419e93cb4703f295b78adde1');
 demand(metadataCanonicalSha256(a)===r.authorizationSha256&&r.authorizationSha256===links.binding.authorizationSha256);
 keys(r.attempt,['authorizationSha256','sqlSha256','startedAt','dispatchCount']);const dispatch=at(r.attempt.startedAt);demand(r.attempt.authorizationSha256===r.authorizationSha256&&r.attempt.sqlSha256===a.sqlSha256&&r.attempt.dispatchCount===1&&dispatch>=start&&dispatch<end);
 const observed=[];for(const phase of ['before','after']){const s=r[phase];keys(s,STATE_KEYS);demand(s.sourceProject===r.sourceProject&&s.candidate===r.candidate&&s.lineage==='historical-v1');text(s.snapshotId,3);text(s.evidenceReference,3);
  demand(same(s.historyColumns,['created_by','idempotency_key','name','rollback','statements','version'])&&Array.isArray(s.versions)&&s.versions.length===444&&metadataCanonicalSha256(s.versions)===VERSIONS);
  const t=at(s.observedAt);demand(t>=start&&t<=end&&t<=links.sourceCaptureAt&&(phase==='before'?t<=dispatch:t>=dispatch));
  demand(s.transactionOutcome===(phase==='before'?'READ_ONLY_ROLLED_BACK':'COMMIT_INDEPENDENTLY_POSTVERIFIED'));
  for(const k of PROTECTED){hash(s[k]);demand(s[k]===a[k]&&a[k]===links.protected[k]);}
  demand(sha(s.recordsJson)===s.recordsSha256&&s.recordsSha256===a[phase+'RecordsSha256']);observed.push(records(s.recordsJson,phase));}
 demand(r.before.snapshotId!==r.after.snapshotId&&same(observed[1],observed[0].map(x=>({...x,acl:x.acl.filter(y=>y.grantee!=='PUBLIC')}))));
 demand(r.catalogContext==='search_path=pg_catalog'&&r.catalogQuerySha256===CATALOG_QUERY);
 const oldHash=catalog(r.originalCatalog),newHash=catalog(r.correctedCatalog);demand(oldHash===links.binding.originalCatalogSha256&&newHash===links.binding.correctedCatalogSha256&&oldHash===a.originalCatalogSha256&&newHash===a.correctedCatalogSha256&&oldHash===r.before.catalogSha256&&newHash===r.after.catalogSha256);
 const old=new Map(r.originalCatalog.map(x=>[x.category+'|'+x.identity,x])),next=new Map(r.correctedCatalog.map(x=>[x.category+'|'+x.identity,x]));demand(same([...old.keys()].sort(),[...next.keys()].sort()));
 demand(same([...old].filter(([k,v])=>v.canonical!==next.get(k).canonical).map(([k])=>k).sort(),FUNCTIONS.map(f=>'function|'+f.identity).sort()));
 for(const f of FUNCTIONS){const before=JSON.parse(old.get('function|'+f.identity).canonical),after=JSON.parse(next.get('function|'+f.identity).canonical);
  demand(before.identity===f.identity&&before.owner==='postgres'&&before.security_definer===true&&sha(before.definition)===f.definitionSha256&&same(before.acl.slice().sort(),['=X/postgres','authenticated=X/postgres','postgres=X/postgres','service_role=X/postgres']));demand(same(after,{...before,acl:before.acl.filter(x=>x!=='=X/postgres')}));}
 keys(r.independentReview,['reviewer','reviewReference','reviewedAt','evidenceSha256','verdict']);const review=r.independentReview;text(review.reviewReference,3);
 demand(review.reviewer===a.independentReviewer&&review.verdict==='PASS_COMMITTED_EXACT_ACL_DELTA'&&review.evidenceSha256===metadataCanonicalSha256(Object.fromEntries(Object.entries(r).filter(([k])=>k!=='independentReview')))&&at(review.reviewedAt)>=at(r.after.observedAt)&&at(review.reviewedAt)<=links.sourceCaptureAt);
 return observed[1];
}
function parseBytes(bytes,max=MAX){demand(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=max);return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
// The caller MUST already have authenticated the acquisition bundle and checked
// its source/package bindings. This function does not establish authenticity.
export function createRoleAclMetadataScope(input){
 keys(input,['acquisitionApprovalBytes','expectedSource','roleAndAclManifest','exportReceipt','sourceObservation']);
 const {acquisitionApprovalBytes,expectedSource,roleAndAclManifest,exportReceipt,sourceObservation}=input;
 keys(expectedSource,['sourceProject','candidate','exporterSha256']);text(expectedSource.sourceProject);candidate(expectedSource.candidate);hash(expectedSource.exporterSha256);
 const approval=parseBytes(acquisitionApprovalBytes,65536),managed=approval.schema==='forge.h444-acquisition-approval.v4';
 demand(managed||approval.schema==='forge.h444-acquisition-approval.v3');keys(approval,[...APPROVAL_KEYS,'intervention',managed?'managedExecutionApproval':'principalApproval']);
 demand(approval.allowedOperation==='read-only-h444-export-reuse-preserved-bodies'&&['synthetic-offline','authentic-logical-acquisition'].includes(approval.evidenceKind)&&approval.sourceProject===expectedSource.sourceProject&&approval.candidate===expectedSource.candidate);
 for(const k of ['ownerApprovalReference','independentReviewer','operator','priorStopSupersededReference','scopeReviewReference','secretReviewReference','riskAcceptanceReference','recoveryReference','costApprovalReference','payer'])text(approval[k],3);
 demand(approval.operator!==approval.independentReviewer&&/^sha256:[a-f0-9]{64}$/.test(approval.clientImageId)&&typeof approval.costCeilingUsd==='number'&&Number.isFinite(approval.costCeilingUsd)&&approval.costCeilingUsd>=0);
 for(const k of ['planSha256','bodyReceiptsSha256','inventorySha256',...PROTECTED])hash(approval[k]);
 text(approval.destination);text(approval.bodyDirectory);demand(approval.destination!==approval.bodyDirectory);
 const maxima={queryMs:30000,dumpMs:180000,sessionMs:600000,lockMs:2000,bytes:128*1024*1024,rowsPerTable:100000};keys(approval.limits,Object.keys(maxima));for(const k of Object.keys(maxima))demand(Number.isSafeInteger(approval.limits[k])&&approval.limits[k]>0&&approval.limits[k]<=maxima[k]);
 keys(approval.intervention,['receiptSha256','authorizationSha256','originalCatalogSha256','correctedCatalogSha256']);for(const x of Object.values(approval.intervention))hash(x);
 for(const k of PROTECTED)hash(approval[k]);let interventionCandidate=approval.candidate;
 if(managed){keys(approval.managedExecutionApproval,MANAGED_KEYS);const m=approval.managedExecutionApproval;candidate(m.interventionCandidate);interventionCandidate=m.interventionCandidate;demand(approval.principal==='postgres'&&m.mode==='CONTROLLED_READ_ONLY_EXECUTION'&&m.credentialReference==='Credential001'&&m.credentialReadOnly===false&&m.roleName==='postgres'&&/^17[0-9]{4}$/.test(m.serverVersionNum)&&m.maximumAttempts===1&&m.automaticRetries===0&&m.independentReviewer===approval.independentReviewer&&m.reviewVerdict==='PASS_REVIEWED_CONTROLLED_READ_ONLY_PATH');
  hash(m.executionSha256);hash(m.recoveryEvidenceSha256);for(const k of ['reviewReference','riskAcceptanceReference','ownerSupervisionReference','exclusiveDdlReference','recoveryApprovalPrefix'])text(m[k],3);
 }else{
  demand(approval.principal==='forge_h444_acquire_01');const p=approval.principalApproval;
  keys(p,'roleOid validUntil privilegesSha256 routinesSha256 createSqlSha256 cleanupSqlSha256 independentReviewer reviewReference routineReviewVerdict publicCapabilitiesRiskAcceptance broadReadRiskAcceptance cleanupAuthorizationReference'.split(' '));
  demand(Number.isSafeInteger(p.roleOid)&&p.roleOid>0&&at(p.validUntil)===at(approval.expiresAt)&&p.independentReviewer===approval.independentReviewer&&p.routineReviewVerdict==='PASS_NO_UNREVIEWED_OR_UNSAFE_CAPABILITIES');
  for(const k of ['privilegesSha256','routinesSha256','createSqlSha256','cleanupSqlSha256'])hash(p[k]);for(const k of ['reviewReference','publicCapabilitiesRiskAcceptance','broadReadRiskAcceptance','cleanupAuthorizationReference'])text(p[k],3);
 }
 const state={project:approval.sourceProject,candidate:approval.candidate,evidenceKind:approval.evidenceKind,exporterSha256:expectedSource.exporterSha256,approvalSha256:sha(acquisitionApprovalBytes),approvalStart:at(approval.notBefore),approvalEnd:at(approval.expiresAt),binding:{...approval.intervention},protected:Object.fromEntries(PROTECTED.map(k=>[k,approval[k]])),interventionCandidate,managed,managedApproval:managed?approval.managedExecutionApproval:null,originalExportReceipt:exportReceipt,originalObservation:sourceObservation,originalRoles:new WeakSet([roleAndAclManifest])};
 demand(state.approvalEnd>state.approvalStart&&state.approvalEnd-state.approvalStart<=(managed?1800000:3600000));
 demand(at(approval.cleanupDeadline)>=state.approvalEnd&&at(approval.cleanupDeadline)-state.approvalEnd<=7*86400000);
 validateRole(roleAndAclManifest,exportReceipt,sourceObservation,state);
 state.roleFingerprint=metadataCanonicalSha256(roleAndAclManifest);state.observationFingerprint=metadataCanonicalSha256(sourceObservation);state.exportFingerprint=metadataCanonicalSha256(exportReceipt);
 const scope=Object.freeze(Object.create(null));scopes.set(scope,state);return scope;
}
function validateRole(role,receipt,observation,s){
 // Fingerprinting validates all object descriptors before any field read.
 metadataCanonicalSha256(role);metadataCanonicalSha256(receipt);metadataCanonicalSha256(observation);
 const optional=['temporaryPrincipalEvidence','managedExecution','syntheticSuppliedCommitments'].filter(k=>Object.hasOwn(role,k));
 keys(role,['schema','evidenceKind','snapshotId','rolesAndMemberships','securityIntervention','relationPrivileges','ddlAclFiles','sequences',...optional]);
 demand(role.schema==='forge.h444-role-acl-export.v1'&&role.evidenceKind===s.evidenceKind&&observation.schema==='forge.storage-h444-logical-source-observation.v1'&&receipt.schema===(s.evidenceKind==='synthetic-offline'?'forge.h444-synthetic-export-receipt.v1':'forge.storage-h444-logical-export-receipt.v1'));
 demand(role.snapshotId===receipt.snapshotId&&receipt.snapshotId===observation.snapshotId&&observation.sourceProject===s.project&&receipt.sourceProject===s.project);
 const p=observation.observation.provenance;demand(p.evidenceKind===s.evidenceKind&&p.candidate===s.candidate&&p.exporterSha256===s.exporterSha256&&p.acquisitionApprovalSha256===s.approvalSha256&&p.interventionReceiptSha256===s.binding.receiptSha256&&p.correctedCatalogSha256===s.binding.correctedCatalogSha256);
 demand(at(p.snapshotStartedAt)>=s.approvalStart&&at(p.snapshotCompletedAt)>=at(p.snapshotStartedAt)&&at(p.snapshotCompletedAt)<=s.approvalEnd);
 demand(receipt.sourceObservationSha256===metadataCanonicalSha256(observation,true));
 for(const k of PROTECTED)demand(observation.observation[k==='historySha256'?'originalHistorySha256':k]===s.protected[k]);
 const names=['schema.sql','supabase-migrations-schema.sql','data.sql','supabase-migrations-data.sql','role-and-acl-manifest.json','snapshot-consistency.json'];
 demand(Array.isArray(receipt.artifacts)&&receipt.artifacts.length===6&&same(receipt.artifacts.map(a=>a.name).sort(),names.sort()));
 for(const item of receipt.artifacts){keys(item,['name','snapshotId','sha256','sizeBytes']);hash(item.sha256);demand(item.snapshotId===role.snapshotId&&Number.isSafeInteger(item.sizeBytes)&&item.sizeBytes>0);}
 const artifact=receipt.artifacts.find(a=>a.name==='role-and-acl-manifest.json'),commitment=metadataCanonicalCommitment(role,true);demand(artifact.sha256===commitment.sha256&&artifact.sizeBytes===commitment.bytes);
 const evidence=role.securityIntervention;keys(evidence,['receipt','receiptSha256','functions','catalog']);demand(evidence.receiptSha256===s.binding.receiptSha256);
 // Preserve the declared ORIGINAL raw receipt reference. Do not hash a JSON
 // reserialization of the canonically embedded object as if it were raw bytes.
 const afterRecords=validateReceipt(evidence.receipt,{...s,sourceCaptureAt:at(p.snapshotStartedAt)});demand(same(evidence.catalog,evidence.receipt.correctedCatalog));keys(evidence.functions,['found','records']);demand(evidence.functions.found===3&&same(evidence.functions.records,afterRecords));
 demand(Boolean(role.managedExecution)===s.managed);
 if(s.managed){keys(role.managedExecution,[...MANAGED_KEYS,'typeEvidence','restorationApproved']);const m=role.managedExecution;demand(m.restorationApproved===false&&same(Object.fromEntries(MANAGED_KEYS.map(k=>[k,m[k]])),s.managedApproval));}
 if(Object.hasOwn(role,'syntheticSuppliedCommitments'))validateSyntheticAppendix(role,s);
}
export const AUDIT_AUTHORIZATION_SCAN_STAGES=Object.freeze(['EXTRACT_ROLE','EXTRACT_COMPLETE','INSPECTOR_COMPLETE','CODEC_ENCODE','CODEC_DECODE']);
function bind(scope,value,stage){
 const s=scopes.get(scope);demand(s&&AUDIT_AUTHORIZATION_SCAN_STAGES.includes(stage));
 const role=stage==='EXTRACT_ROLE'?value:own(value,'roleAndAclManifest');
 if(stage!=='CODEC_DECODE')demand(s.originalRoles.has(role),'PER_EXTRACTION_ROLE_IDENTITY_REQUIRED');
 const observation=stage==='EXTRACT_ROLE'?s.originalObservation:own(value,'sourceObservation'),receipt=stage==='EXTRACT_ROLE'?s.originalExportReceipt:own(value,'exportReceipt');
 demand(metadataCanonicalSha256(role)===s.roleFingerprint&&metadataCanonicalSha256(observation)===s.observationFingerprint&&metadataCanonicalSha256(receipt)===s.exportFingerprint);
 validateRole(role,receipt,observation,s);
 const parent=role.securityIntervention.receipt,node=parent.authorization,nodes=new WeakSet([node]);
 return {parent,node,nodes,path:(stage==='EXTRACT_ROLE'?[]:['roleAndAclManifest']).concat(['securityIntervention','receipt','authorization'])};
}

const INVENTORY_SCHEMA='forge.h444-er1-expanded-dependency-inventory.v2';
function exactInventoryReferences(inventory,state){
 demand(own(inventory,'schema')===INVENTORY_SCHEMA);
 demand(state.originalRoles.has(own(inventory,'roleAndAclManifest')));
 demand(own(inventory,'sourceObservation')===state.originalObservation);
 demand(own(inventory,'exportReceipt')===state.originalExportReceipt);
}
function registerBoundInventory(inventory,scope){
 const state=scopes.get(scope);demand(state);exactInventoryReferences(inventory,state);
 demand(!inventoryScopes.has(inventory)||inventoryScopes.get(inventory)===scope,'INVENTORY_SCOPE_ALREADY_BOUND');
 inventoryScopes.set(inventory,scope);return scope;
}
/** Only the exact expanded result of this already-bound extraction is eligible. */
export function registerExtractedRoleAclMetadataInventory(inventory,scope){
 const state=scopes.get(scope);demand(state);exactInventoryReferences(inventory,state);
 bind(scope,inventory,'EXTRACT_COMPLETE');return registerBoundInventory(inventory,scope);
}
/** Transfer to the inspector's complete object only when all retained source
 * references are exactly the registered originals. No generic mark/set API. */
export function transferRoleAclMetadataScope(fromInventory,toInventory){
 const scope=inventoryScopes.get(fromInventory);if(!scope)return null;
 const state=scopes.get(scope);demand(state);exactInventoryReferences(fromInventory,state);exactInventoryReferences(toInventory,state);
 bind(scope,fromInventory,'EXTRACT_COMPLETE');bind(scope,toInventory,'INSPECTOR_COMPLETE');
 return registerBoundInventory(toInventory,scope);
}
export function getRoleAclMetadataScope(inventory){return inventoryScopes.get(inventory)??null;}
/** Paths include the current field. Strict callers with no scope get no match.
 * Each matcher owns a fresh private node set; nothing is placed in inventory.
 * Decoded roots are fully rebound to a new scope before they can be encoded. */
export function createRoleAclMetadataMatcher(value,scope,stage){
 demand(AUDIT_AUTHORIZATION_SCAN_STAGES.includes(stage));
 if(scope===undefined||scope===null)return()=>false;
 if(stage!=='EXTRACT_ROLE'&&stage!=='CODEC_DECODE')demand(inventoryScopes.get(value)===scope,'REGISTERED_INVENTORY_SCOPE_REQUIRED');
 const view=bind(scope,value,stage);
 if(stage==='CODEC_DECODE'){
  const original=scopes.get(scope),role=own(value,'roleAndAclManifest');demand(own(value,'schema')===INVENTORY_SCHEMA);
  const fresh=Object.freeze(Object.create(null));
  scopes.set(fresh,{...original,originalRoles:new WeakSet([role]),originalObservation:own(value,'sourceObservation'),originalExportReceipt:own(value,'exportReceipt')});
  registerBoundInventory(value,fresh);
 }
 return(parent,key,item,path)=>Boolean(Array.isArray(path)&&key==='authorization'&&parent===view.parent&&item===view.node&&view.nodes.has(item)&&path.length===view.path.length&&path.every((part,i)=>part===view.path[i]));
}
