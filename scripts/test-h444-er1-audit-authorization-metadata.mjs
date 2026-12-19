// Focused pure audit-metadata tests. Public fixture reads only; no native/codec IO,
// compression, authenticated input, approvals or resources are exercised.
import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {interventionFixture} from './fixtures/storage-quench-intervention-fixture.mjs';
import {canonical,digest,validateInterventionReceipt,validateInterventionSnapshot} from './lib/storage-quench-intervention.mjs';
import {screenExpandedDependencySecret} from './lib/h444-er1-expanded-dependency-extractor.mjs';
import {screenRecoveryInventory} from './lib/h444-er1-inventory-encoding.mjs';
import {SOURCE_READBACK_FIELDS} from './lib/h444-er1-authentic-executor-package.mjs';
import {verifySyntheticSuppliedCommitments} from './fixtures/h444-er1-expanded-dependency.mjs';
import {createRoleAclMetadataScope,createRoleAclMetadataMatcher,registerExtractedRoleAclMetadataInventory,transferRoleAclMetadataScope,getRoleAclMetadataScope,metadataCanonicalSha256,metadataCanonicalCommitment,AUDIT_AUTHORIZATION_SCAN_STAGES,SYNTHETIC_AUDIT_FIELDS} from './lib/h444-er1-audit-authorization-metadata.mjs';
import {screenExportValue} from './lib/storage-h444-secret-screen.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),clone=x=>JSON.parse(JSON.stringify(x));
const legacySource=readFileSync(new URL('./lib/storage-h444-secret-screen.mjs',import.meta.url),'utf8');
const SENSITIVE_FIELD_PATTERN=new RegExp(/const fields = \/(.+)\/i;/.exec(legacySource)[1],'i');
const fields=['encrypted_password','password','password_hash','confirmation_token','recovery_token','reauthentication_token','email_change_token_new','email_change_token_current','phone_change_token','raw_app_meta_data','raw_user_meta_data','access_token','refresh_token','encrypted_access_token','encrypted_refresh_token','client_secret','api_key','private_key','authorization'];
function make({receiptChange=()=>{},approvalChange=()=>{},roleChange=()=>{},observationChange=()=>{},artifactChange=()=>{},appendix=false,authentic=false}={}){
 const context={sourceProject:authentic?'synthetic-owned-authentic-format-fixture':'syntheticfixtureonly',candidate:'a'.repeat(40),...Object.fromEntries(['lineageSha256','historySha256','financialSha256','storageSha256'].map(k=>[k,digest(k)]))};
 const original=interventionFixture(context),r=original.receipt;receiptChange(r);
 r.authorizationSha256=digest(canonical(r.authorization));r.attempt.authorizationSha256=r.authorizationSha256;
 r.independentReview.evidenceSha256=digest(canonical(Object.fromEntries(Object.entries(r).filter(([k])=>k!=='independentReview'))));
 const rawReceipt=Buffer.from(JSON.stringify(r)),binding={receiptSha256:sha(rawReceipt),authorizationSha256:r.authorizationSha256,originalCatalogSha256:r.authorization.originalCatalogSha256,correctedCatalogSha256:r.authorization.correctedCatalogSha256};
 const m={mode:'CONTROLLED_READ_ONLY_EXECUTION',credentialReference:'Credential001',credentialReadOnly:false,roleName:'postgres',serverVersionNum:'170006',executionSha256:digest('generated-execution-closure'),interventionCandidate:context.candidate,independentReviewer:'SYNTHETIC_REVIEWER',reviewReference:'SYNTHETIC_ONLY',reviewVerdict:'PASS_REVIEWED_CONTROLLED_READ_ONLY_PATH',riskAcceptanceReference:'SYNTHETIC_ONLY',ownerSupervisionReference:'SYNTHETIC_ONLY',exclusiveDdlReference:'SYNTHETIC_ONLY',recoveryEvidenceSha256:digest('generated-recovery-evidence'),recoveryApprovalPrefix:'SYNTHETIC_ONLY',maximumAttempts:1,automaticRetries:0};
 const approval={schema:'forge.h444-acquisition-approval.v4',allowedOperation:'read-only-h444-export-reuse-preserved-bodies',evidenceKind:authentic?'authentic-logical-acquisition':'synthetic-offline',sourceProject:context.sourceProject,candidate:'b'.repeat(40),planSha256:digest('generated-plan'),principal:'postgres',clientImageId:'sha256:'+digest('generated-image'),ownerApprovalReference:'SYNTHETIC_ONLY',independentReviewer:'SYNTHETIC_REVIEWER',operator:'SYNTHETIC_OPERATOR',priorStopSupersededReference:'SYNTHETIC_ONLY',scopeReviewReference:'SYNTHETIC_ONLY',secretReviewReference:'SYNTHETIC_ONLY',riskAcceptanceReference:'SYNTHETIC_ONLY',recoveryReference:'SYNTHETIC_ONLY',costApprovalReference:'SYNTHETIC_ONLY',costCeilingUsd:0,payer:'SYNTHETIC_ONLY',notBefore:'2026-11-19T21:00:00Z',expiresAt:'2026-11-19T21:30:00Z',cleanupDeadline:'2026-11-26T21:30:00Z',destination:'C:/synthetic-fixture/output',bodyDirectory:'C:/synthetic-fixture/body',bodyReceiptsSha256:digest('generated-bodies'),inventorySha256:digest('generated-identities'),...Object.fromEntries(['lineageSha256','historySha256','financialSha256','storageSha256'].map(k=>[k,context[k]])),limits:{queryMs:30000,dumpMs:180000,sessionMs:600000,lockMs:2000,bytes:134217728,rowsPerTable:100000},intervention:binding,managedExecutionApproval:m};approvalChange(approval);
 const acquisitionApprovalBytes=Buffer.from(canonical(approval));
 const roleObject={schema:'forge.h444-role-acl-export.v1',evidenceKind:approval.evidenceKind,snapshotId:'SYNTHETIC-SNAPSHOT',rolesAndMemberships:{roles:[{name:'fixture_role',superuser:false,inherit:true,createRole:false,createDb:false,login:false,replication:false,bypassRls:false}],memberships:[],defaultAcls:[]},securityIntervention:{receipt:r,receiptSha256:binding.receiptSha256,functions:{found:3,records:JSON.parse(r.after.recordsJson)},catalog:r.correctedCatalog},managedExecution:{...approval.managedExecutionApproval,typeEvidence:{inventorySha256:digest('generated-types'),checkedTypes:1,digestDefinitionSha256:digest('generated-definition'),inventory:{types:[{name:'authorization',output:{name:'textout'}}]}},restorationApproved:false},relationPrivileges:[{name:'synthetic.safe_relation',columns:['id']}],ddlAclFiles:['schema.sql','supabase-migrations-schema.sql'],sequences:{consistency:'NON_MVCC_OBSERVATIONS_ONLY',values:[],restorationInstructionsIncluded:false}};
 if(appendix){const groups={};for(const[group,names]of Object.entries(SOURCE_READBACK_FIELDS)){groups[group]={};for(const field of names){const value={syntheticOnly:true,group,field,rawValue:'generated retained value '+field};groups[group][field]={evidenceKind:'SYNTHETIC_ONLY_NOT_AUTHORITY',sourceLocator:['roleAndAclManifest','syntheticSuppliedCommitments','groups',group,field,'value'],value,valueSha256:digest(canonical(value))};}}
  roleObject.syntheticSuppliedCommitments={schema:'forge.h444-er1-synthetic-supplied-commitments.v1',evidenceKind:'SYNTHETIC_ONLY_NOT_AUTHORITY',sourceProject:'syntheticfixtureonly',snapshotId:'SYNTHETIC-SNAPSHOT',authenticEvidence:false,executionAuthorized:false,certified:false,groups};}
 roleChange(roleObject);const roleBytes=Buffer.from(canonical(roleObject)+'\n'),role=JSON.parse(roleBytes);
 const observation={schema:'forge.storage-h444-logical-source-observation.v1',sourceProject:context.sourceProject,snapshotId:role.snapshotId,observation:{lineageSha256:context.lineageSha256,originalHistorySha256:context.historySha256,financialSha256:context.financialSha256,storageSha256:context.storageSha256,provenance:{evidenceKind:approval.evidenceKind,candidate:approval.candidate,exporterSha256:'ec642fa4d9191a1da3864bf0cabd4221edcb9837cf3282f5924c4e868cf0c114',acquisitionApprovalSha256:sha(acquisitionApprovalBytes),interventionReceiptSha256:binding.receiptSha256,correctedCatalogSha256:binding.correctedCatalogSha256,snapshotStartedAt:'2026-11-19T21:05:00Z',snapshotCompletedAt:'2026-11-19T21:06:00Z'}}};observationChange(observation);
 const artifacts=['schema.sql','supabase-migrations-schema.sql','data.sql','supabase-migrations-data.sql','role-and-acl-manifest.json','snapshot-consistency.json'].map(name=>({name,snapshotId:role.snapshotId,sha256:name==='role-and-acl-manifest.json'?sha(roleBytes):digest('generated '+name),sizeBytes:name==='role-and-acl-manifest.json'?roleBytes.length:1}));
 const exportReceipt={schema:authentic?'forge.storage-h444-logical-export-receipt.v1':'forge.h444-synthetic-export-receipt.v1',sourceProject:context.sourceProject,snapshotId:role.snapshotId,sourceObservationSha256:digest(canonical(observation)+'\n'),artifacts};artifactChange(exportReceipt);
 const args={acquisitionApprovalBytes,expectedSource:{sourceProject:context.sourceProject,candidate:approval.candidate,exporterSha256:'ec642fa4d9191a1da3864bf0cabd4221edcb9837cf3282f5924c4e868cf0c114'},roleAndAclManifest:role,exportReceipt,sourceObservation:observation};
 return{context,original,rawReceipt,binding,args,role,inventory:{schema:'forge.h444-er1-expanded-dependency-inventory.v2',exportReceipt,sourceObservation:observation,roleAndAclManifest:role,complete:false,certified:false,restored:false,executionAuthorized:false}};
}
// This test-only walker delegates field decisions and leaves to the ACTUAL
// frozen legacy function. Recognized metadata loses only its one key wrapper;
// every contained value is still walked. Production owns its existing lexers.
function legacyTypedWalk(value,matcher=()=>false,path=[]){
 if(Array.isArray(value)){for(let i=0;i<value.length;i++)legacyTypedWalk(value[i],matcher,path.concat(i));return;}
 if(value&&typeof value==='object'&&!Buffer.isBuffer(value)){
  for(const [key,item]of Object.entries(value)){const next=path.concat(key);
   if(!matcher(value,key,item,next)){const probe=item&&typeof item==='object'?(Array.isArray(item)?[]:{}):item;screenExportValue({[key]:probe});}
   legacyTypedWalk(item,matcher,next);
  }return;
 }screenExportValue(value);
}
const screenStrictProposal=value=>legacyTypedWalk(value);
const screenWithRoleAclMetadataProposal=(value,scope,stage)=>legacyTypedWalk(value,createRoleAclMetadataMatcher(value,scope,stage));
function registered(f){const scope=createRoleAclMetadataScope(f.args);registerExtractedRoleAclMetadataInventory(f.inventory,scope);return scope;}
test('streamed canonical commitment exactly matches legacy canonical bytes including numeric key ordering',()=>{
 for(const value of [null,'UTF8 漢字',true,12,[1,{z:2,a:1}],{10:'ten',2:'two',a:[3,4]}]){
  assert.deepEqual(metadataCanonicalCommitment(value),{sha256:digest(canonical(value)),bytes:Buffer.byteLength(canonical(value))});
  assert.equal(metadataCanonicalSha256(value,true),digest(canonical(value)+'\n'));
 }
});
test('full original validator/snapshot pass; valid historical metadata is accepted at all five private gates',()=>{
 const f=make();validateInterventionReceipt(f.original.bytes,f.original.binding,f.context);validateInterventionSnapshot(f.original.receipt,{found:3,records:JSON.parse(f.original.receipt.after.recordsJson)},f.original.receipt.correctedCatalog);
 assert.notEqual(sha(f.rawReceipt),digest(JSON.stringify(f.role.securityIntervention.receipt)),'raw receipt ref is not canonical embedded reserialization');
 const scope=registered(f);assert.equal(JSON.stringify(scope),'{}');
 const before=digest(canonical(f.inventory));
 const complete={...f.inventory,inspection:{syntheticOnly:true}};assert.equal(transferRoleAclMetadataScope(f.inventory,complete),scope);
 for(const stage of AUDIT_AUTHORIZATION_SCAN_STAGES.filter(s=>s!=='CODEC_DECODE'))assert.doesNotThrow(()=>screenWithRoleAclMetadataProposal(stage==='EXTRACT_ROLE'?f.role:stage==='EXTRACT_COMPLETE'?f.inventory:complete,scope,stage));
 assert.doesNotThrow(()=>screenWithRoleAclMetadataProposal(clone(complete),scope,'CODEC_DECODE'));
 assert.equal(digest(canonical(f.inventory)),before);assert.equal(f.args.expectedSource.candidate,'b'.repeat(40));assert.equal(f.role.securityIntervention.receipt.candidate,'a'.repeat(40));
});
test('direct public screens and the proposal strict path still reject the legitimate object',()=>{
 const f=make();assert.throws(()=>screenStrictProposal(f.role));assert.throws(()=>screenExpandedDependencySecret(f.role,'ROLE_ACL_OBJECT'));assert.throws(()=>screenRecoveryInventory(f.inventory));
 const scope=createRoleAclMetadataScope(f.args);assert.throws(()=>screenExpandedDependencySecret(f.role,'ROLE_ACL_OBJECT',{scope}));assert.throws(()=>screenRecoveryInventory(f.inventory,{scope}));
});
test('decoded graph gets fresh private identities; forged/serialized context and wrong extraction identities fail',()=>{
 const f=make(),scope=registered(f),decoded=clone(f.inventory);
 assert.notEqual(decoded.roleAndAclManifest,f.role);assert.doesNotThrow(()=>screenWithRoleAclMetadataProposal(decoded,scope,'CODEC_DECODE'));
 const rebound=getRoleAclMetadataScope(decoded);assert.ok(rebound&&rebound!==scope);assert.doesNotThrow(()=>screenWithRoleAclMetadataProposal(decoded,rebound,'CODEC_ENCODE'));
 assert.throws(()=>screenWithRoleAclMetadataProposal(decoded,scope,'EXTRACT_COMPLETE'));
 for(const bad of [{},JSON.parse(JSON.stringify(scope)),true,null])assert.throws(()=>screenWithRoleAclMetadataProposal(f.inventory,bad,'CODEC_DECODE'));
 assert.throws(()=>screenWithRoleAclMetadataProposal(f.inventory,scope,'PUBLIC_DIRECT'));
});
test('exact path AND parent/node identity reject aliases and lookalike objects elsewhere',()=>{
 for(const mutation of [f=>{f.inventory.extra={authorization:f.role.securityIntervention.receipt.authorization};},f=>{f.inventory.extra=f.role.securityIntervention.receipt;},f=>{f.inventory.extra={authorization:clone(f.role.securityIntervention.receipt.authorization)};}]){
  const f=make(),scope=registered(f);mutation(f);assert.throws(()=>screenWithRoleAclMetadataProposal(f.inventory,scope,'EXTRACT_COMPLETE'));
 }
});
test('exact auth keyset, schemas, types, operation, historical dates and independent hashes are required even with refreshed outer commitments',()=>{
 const mutants=[r=>r.authorization.schema='lookalike',r=>r.schema='lookalike',r=>r.authorization.operation='arbitrary-operation',r=>r.authorization.extra='lookalike',r=>delete r.authorization.reviewReference,r=>r.authorization.costCeilingUsd='0',r=>r.authorization.operator=r.authorization.independentReviewer,r=>r.authorization.notBefore='invalid-date',r=>r.authorization.expiresAt='2026-11-19T22:00:00Z',r=>r.authorization.sqlSha256=digest('different'),r=>r.authorization.sourceProject='different',r=>r.authorization.candidate='c'.repeat(40),r=>r.authorization.ownerApprovalReference={},r=>r.after.transactionOutcome='UNKNOWN',r=>r.after.versions.push('unreviewed'),r=>r.after.recordsJson='[]',r=>r.attempt.dispatchCount=2,r=>r.independentReview.reviewedAt='2099-01-01T00:00:00Z',r=>r.correctedCatalog[0].canonical='changed'];
 for(const receiptChange of mutants)assert.throws(()=>createRoleAclMetadataScope(make({receiptChange}).args));
});
test('original exporter/acquisition/source/artifact provenance links fail closed',()=>{
 for(const observationChange of [o=>o.observation.provenance.exporterSha256=digest('different'),o=>o.observation.provenance.acquisitionApprovalSha256=digest('different'),o=>o.observation.provenance.interventionReceiptSha256=digest('different'),o=>o.observation.provenance.correctedCatalogSha256=digest('different'),o=>o.observation.provenance.candidate='c'.repeat(40),o=>o.sourceProject='different',o=>o.snapshotId='different',o=>o.observation.provenance.snapshotCompletedAt='2099-01-01T00:00:00Z'])assert.throws(()=>createRoleAclMetadataScope(make({observationChange}).args));
 for(const roleChange of [r=>r.schema='lookalike',r=>r.extra={},r=>r.securityIntervention.extra={},r=>r.securityIntervention.receiptSha256=digest('different')])assert.throws(()=>createRoleAclMetadataScope(make({roleChange}).args));
 for(const artifactChange of [r=>r.artifacts[4].sha256=digest('different'),r=>r.artifacts[4].sizeBytes++,r=>r.sourceObservationSha256=digest('different'),r=>r.artifacts.push(r.artifacts[0])])assert.throws(()=>createRoleAclMetadataScope(make({artifactChange}).args));
 const f=make();assert.throws(()=>createRoleAclMetadataScope({...f.args,allowMetadata:true}));
});
test('scope cannot silently follow mutation after validation, including getters',()=>{
 let calls=0;const f=make(),scope=createRoleAclMetadataScope(f.args);Object.defineProperty(f.role.securityIntervention.receipt.authorization,'operation',{enumerable:true,get(){calls++;return 'revoke-three-quench-public-execute';}});
 assert.throws(()=>screenWithRoleAclMetadataProposal(f.role,scope,'EXTRACT_ROLE'));assert.equal(calls,0);
 const g=make(),s=createRoleAclMetadataScope(g.args);g.role.securityIntervention.receipt.authorization.operation='changed';assert.throws(()=>screenWithRoleAclMetadataProposal(g.role,s,'EXTRACT_ROLE'));
});
test('all nineteen sensitive fields remain strict at other paths and inside retained values',()=>{
 assert.equal(fields.length,19);for(const field of fields){assert.ok(SENSITIVE_FIELD_PATTERN.test(field));
  for(const value of [{metadata:{[field]:{generated:true}}},{metadata:{[field]:'SYNTHETIC_NOT_A_CREDENTIAL'}}])assert.throws(()=>screenStrictProposal(value));
  const f=make(),scope=registered(f);f.inventory.extra={nested:{[field]:{generated:true}}};assert.throws(()=>screenWithRoleAclMetadataProposal(f.inventory,scope,'EXTRACT_COMPLETE'));
  assert.throws(()=>createRoleAclMetadataScope(make({receiptChange:r=>{r.authorization[field]={generated:true};}}).args));
 }
});
test('same seven lexical rules still examine every retained metadata value',()=>{
 const examples=['-----BEGIN PRIVATE KEY-----','sk'+'_'+'A'.repeat(20),'Bearer '+'A'.repeat(16),'eyJ'+'A'.repeat(12)+'.B.C','postgresql://fixture:synthetic@invalid.example/database',"PASSWORD 'SYNTHETIC_NOT_A_CREDENTIAL'",'"password":"SYNTHETIC_NOT_A_CREDENTIAL"'];
 assert.equal(examples.length,7);
 for(let i=0;i<examples.length;i++){
  assert.throws(()=>screenStrictProposal(examples[i]));
  const f=make({receiptChange:r=>{r.authorization.reviewReference=examples[i];}}),scope=createRoleAclMetadataScope(f.args);
  assert.throws(()=>screenWithRoleAclMetadataProposal(f.role,scope,'EXTRACT_ROLE'));
 }
});
test('synthetic appendix retains every value/hash/locator in eight groups and forty-four fields, including decoded identity rebuild',()=>{
 assert.deepEqual(SYNTHETIC_AUDIT_FIELDS,SOURCE_READBACK_FIELDS);const f=make({appendix:true}),before=canonical(f.inventory),scope=registered(f);
 assert.deepEqual(verifySyntheticSuppliedCommitments(f.inventory,{sha256:sha}),{groups:8,fields:44,verified:true});
 for(const stage of AUDIT_AUTHORIZATION_SCAN_STAGES.filter(s=>s!=='CODEC_DECODE'))screenWithRoleAclMetadataProposal(stage==='EXTRACT_ROLE'?f.role:f.inventory,scope,stage);
 const decoded=clone(f.inventory);screenWithRoleAclMetadataProposal(decoded,scope,'CODEC_DECODE');assert.equal(canonical(f.inventory),before);assert.equal(canonical(decoded),before);
 assert.deepEqual(verifySyntheticSuppliedCommitments(decoded,{sha256:sha}),{groups:8,fields:44,verified:true});
 assert.throws(()=>createRoleAclMetadataScope(make({appendix:true,authentic:true}).args));
 for(const roleChange of [r=>r.syntheticSuppliedCommitments.authenticEvidence=true,r=>delete r.syntheticSuppliedCommitments.groups['artifact-provenance'].artifactSet,r=>r.syntheticSuppliedCommitments.groups['artifact-provenance'].artifactSet.valueSha256=digest('wrong')])assert.throws(()=>createRoleAclMetadataScope(make({appendix:true,roleChange}).args));
});
test('ordinary JSON-domain typed traversal matches the actual frozen legacy function, without copied lexical predicates',()=>{
 const secrets=['-----BEGIN PRIVATE KEY-----','sk'+'_'+'A'.repeat(20),'Bearer '+'A'.repeat(16),'eyJ'+'A'.repeat(12)+'.B.C','postgresql://fixture:synthetic@invalid.example/database',"PASSWORD 'SYNTHETIC_NOT_A_CREDENTIAL'",'"password":"SYNTHETIC_NOT_A_CREDENTIAL"'];
 const leaves=[null,'',false,true,0,12,'safe','UTF8 漢字',...secrets],outcome=fn=>{try{fn();return false;}catch{return true;}};
 for(let i=0;i<2048;i++){
  const leaf=leaves[i%leaves.length],other=leaves[(i*7+1)%leaves.length],key=['safe','authorization','password','not_api_key','api_key'][i%5];
  const value=i%4===0?leaf:i%4===1?{[key]:leaf,nested:{safe:other}}:i%4===2?[leaf,{[key]:other}]:{safe:[{[key]:leaf}],other};
  assert.equal(outcome(()=>legacyTypedWalk(value)),outcome(()=>screenExportValue(value)));
 }
 for(const field of fields)for(const item of [null,'',false,0,[],{},'SYNTHETIC_NOT_A_CREDENTIAL'])assert.equal(outcome(()=>legacyTypedWalk({[field]:item})),outcome(()=>screenExportValue({[field]:item})));
 for(const bytes of [Buffer.from('UTF8 漢字'),Buffer.from([255])])assert.equal(outcome(()=>legacyTypedWalk(bytes)),outcome(()=>screenExportValue(bytes)));
});
test('inventory registration and transfer require exact issued source identities and cannot mark arbitrary roots',()=>{
 const f=make(),scope=createRoleAclMetadataScope(f.args);assert.equal(getRoleAclMetadataScope(f.inventory),null);
 assert.throws(()=>createRoleAclMetadataMatcher(f.inventory,scope,'EXTRACT_COMPLETE'));
 assert.throws(()=>registerExtractedRoleAclMetadataInventory(clone(f.inventory),scope));
 registerExtractedRoleAclMetadataInventory(f.inventory,scope);const complete={...f.inventory,inspection:{syntheticOnly:true}};
 assert.equal(transferRoleAclMetadataScope(f.inventory,complete),scope);assert.equal(getRoleAclMetadataScope(complete),scope);
 for(const key of ['roleAndAclManifest','exportReceipt','sourceObservation']){const other={...f.inventory,[key]:clone(f.inventory[key])};assert.throws(()=>transferRoleAclMetadataScope(f.inventory,other));}
 assert.equal(transferRoleAclMetadataScope({schema:'ordinary'},{}),null);
 assert.equal(getRoleAclMetadataScope({}),null);assert.equal(createRoleAclMetadataMatcher({},null,'CODEC_ENCODE')({},'authorization',{},['authorization']),false);
 assert.throws(()=>registerExtractedRoleAclMetadataInventory(f.inventory,{}));
});
