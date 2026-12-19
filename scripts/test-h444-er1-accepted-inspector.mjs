// Synthetic adapter tests. No accepted input, DPAPI, encryption or resources.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {buildExpandedDependencyFixture,resealSyntheticExpandedBundle,addSyntheticAuditAuthorizationMetadata} from './fixtures/h444-er1-expanded-dependency.mjs';
import {ACCEPTED_INSPECTOR_SCHEMA,ACCEPTED_INSPECTOR_CANDIDATE,ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS,
  splitInspectionSql,inventoryAuthenticatedBundle,inspectAcceptedRecoveryDependencies,validateInspectionSourceScope,ACCEPTED_INSPECTOR_CIPHER_SHA256} from './lib/h444-er1-accepted-inspector.mjs';
import {buildSyntheticInspectionFixture as fixture,sealSyntheticCryptoBundle} from './fixtures/h444-er1-inspection-request.mjs';
import {decodeRecoveryInventory} from './lib/h444-er1-inventory-encoding.mjs';
import {rejectSecretScreenContent} from './lib/h444-er1-inventory-rejection.mjs';
import {screenExportValue} from './lib/storage-h444-secret-screen.mjs';
import {createRoleAclMetadataScope,createRoleAclMetadataMatcher,getRoleAclMetadataScope,transferRoleAclMetadataScope} from './lib/h444-er1-audit-authorization-metadata.mjs';
import {extractExpandedRecoveryDependencies} from './lib/h444-er1-expanded-dependency-extractor.mjs';
import {interventionFixture} from './fixtures/storage-quench-intervention-fixture.mjs';
import {validateInterventionReceipt} from './lib/storage-quench-intervention.mjs';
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
const run=f=>inspectAcceptedRecoveryDependencies(f.input,f.adapters);
const preparedFake=async(f,{closureChallenge})=>({preparedClose:{operationId:f.input.request.operationId,closureChallenge,receipt:await f.adapters.terminationReceipt()}});

test('prepared closure must bind this operation and challenge to an actual-close observation',async()=>{
  for(const corruption of ['missing','stale','not-closed']){
    const f=fixture(),factory=f.adapters.createEncryptedInventoryPublication;let commits=0;
    f.adapters.createEncryptedInventoryPublication=bytes=>{const t=factory(bytes);return {...t,prepare:async args=>{
      const p=await t.prepare(args);
      if(corruption==='missing')delete p.preparedClose;
      if(corruption==='stale')p.preparedClose.closureChallenge=h(9);
      if(corruption==='not-closed')p.preparedClose.receipt.allClosed=false;
      return p;
    },commit:async()=>{commits++;return t.commit();}};};
    const r=await run(f);assert.equal(r.status,'HOLD');assert.equal(commits,0);
    assert.equal(r.stageReceipts.publication,'REJECTED');assert.equal(f.published(),undefined);
  }
});

test('coalesced real-path observation budget stays at fifteen drains, sixteen after a late-commit rollback',async()=>{
  for(const late of [false,true]){
    const f=fixture(),originalSafe=f.adapters.verifySafeguards,originalJournal=f.adapters.beginAttempt,factory=f.adapters.createEncryptedInventoryPublication;
    let drains=0,time=now;const cipher=Buffer.from(f.input.ciphertext);delete f.input.ciphertext;
    f.adapters.now=()=>time;
    f.adapters.terminationReceipt=async()=>{assert.ok(++drains<=16,'unchanged_drain_limit');return {scope:'all-owned-confidential-children',allClosed:true,observation:'actual-close',sha256:h(5)};};
    f.adapters.verifySafeguards=async args=>{for(let i=0;i<8;i++)await f.adapters.terminationReceipt();return originalSafe(args);};
    f.adapters.beginAttempt=async args=>{await f.adapters.terminationReceipt();return originalJournal(args);};
    f.adapters.readAcceptedCiphertext=async()=>{await f.adapters.terminationReceipt();return cipher;};
    f.adapters.createEncryptedInventoryPublication=bytes=>{const t=factory(bytes);return {...t,
      prepare:async args=>{await f.adapters.terminationReceipt();return t.prepare(args);},
      commit:async()=>{await f.adapters.terminationReceipt();const r=await t.commit();if(late)time=new Date('2026-12-13T12:25:00Z');return r;},
    };};
    const r=await run(f);assert.equal(r.status,late?'HOLD':'INSPECTED_WITH_EXPLICIT_HOLDS');assert.equal(drains,late?16:15);
    assert.equal(r.stageReceipts.cleanup,'VERIFIED');if(late)assert.equal(f.published(),undefined);
  }
});

test('live receipts record only five fixed milestones and retain unverified cleanup until finally completes',async()=>{
  const f=fixture(),frames=[];
  f.adapters.recordStageReceipt=(snapshot,options)=>{assert.equal(options.final,false);frames.push(snapshot);};
  const r=await run(f);assert.equal(r.status,'INSPECTED_WITH_EXPLICIT_HOLDS');
  assert.deepEqual(frames.map(s=>[s.authentication,s.inventory,s.publication,s.cleanup]),[
    ['STARTED','NOT_STARTED','NOT_STARTED','UNVERIFIED'],['COMPLETED','NOT_STARTED','NOT_STARTED','UNVERIFIED'],
    ['COMPLETED','STARTED','NOT_STARTED','UNVERIFIED'],['COMPLETED','COMPLETED','NOT_STARTED','UNVERIFIED'],
    ['COMPLETED','COMPLETED','STARTED','UNVERIFIED'],
  ]);
  assert.equal(r.stageReceipts.publication,'COMPLETED');assert.equal(r.stageReceipts.cleanup,'VERIFIED');
  assert.ok(frames.every(s=>s.publication!=='COMPLETED'));
});

test('allowlisted stage receipts distinguish authentication, construction and publication rejection without diagnostics',async()=>{
  for(const failure of ['authentication','inventory','prepare','commit']){
    const f=fixture();let aborted=false;
    if(failure==='authentication')f.adapters.authenticateEnvelope=async()=>{throw Error('SOURCE_CANARY');};
    if(failure==='inventory')f.adapters.authenticateEnvelope=async()=>({receipt:{snapshotId:'SYNTHETIC-SNAPSHOT'},files:new Map(),sourceObservationBytes:Buffer.from('{}')});
    if(['prepare','commit'].includes(failure))f.adapters.createEncryptedInventoryPublication=()=>({
      prepare:async args=>{if(failure==='prepare')throw Error('SOURCE_CANARY');return preparedFake(f,args);},
      commit:async()=>{throw Error('SOURCE_CANARY');},abort:async()=>{aborted=true;return {ownedInventoryAbsent:true,cleanupVerified:true};},
    });
    const r=await run(f),s=r.stageReceipts;
    assert.equal(r.status,'HOLD');assert.equal(s.cleanup,'VERIFIED');assert.ok(!JSON.stringify(r).includes('SOURCE_CANARY'));
    assert.equal(s.authentication,failure==='authentication'?'REJECTED':'COMPLETED');
    assert.equal(s.inventory,failure==='authentication'?'NOT_STARTED':failure==='inventory'?'REJECTED':'COMPLETED');
    assert.equal(s.publication,['prepare','commit'].includes(failure)?'REJECTED':'NOT_STARTED');
    assert.equal(aborted,['prepare','commit'].includes(failure));assert.equal(r.encryptedInventorySha256,undefined);
  }
});

test('late commit and post-publication clearing failure roll back the owned inventory and cannot retain success receipts',async()=>{
  for(const fault of ['late-commit','clear']){
    const f=fixture();let time=now,owned=false,aborts=0;
    f.adapters.now=()=>time;
    if(fault==='clear')f.adapters.clearEnvelope=async()=>{throw Error('SOURCE_CANARY');};
    f.adapters.createEncryptedInventoryPublication=()=>({prepare:args=>preparedFake(f,args),commit:async()=>{
      owned=true;if(fault==='late-commit')time=new Date('2026-12-13T12:25:00Z');
      return {format:'H444ENC1/AES-256-GCM/DPAPI-CurrentUser',durable:true,readbackVerified:true,restrictedAclVerified:true,noPlaintextPublished:true,sha256:h(4)};
    },abort:async()=>{aborts++;owned=false;return {ownedInventoryAbsent:true,cleanupVerified:true};}});
    const r=await run(f);assert.equal(r.status,'HOLD');assert.equal(owned,false);assert.equal(aborts,1);
    assert.equal(r.stageReceipts.publication,'REJECTED');assert.equal(r.encryptedInventorySha256,undefined);
    assert.equal(r.stageReceipts.cleanup,fault==='clear'?'UNVERIFIED':'VERIFIED');
  }
});

test('cleanup uncertainty remains explicit and never fabricates absence',async()=>{
  const f=fixture();f.adapters.createEncryptedInventoryPublication=()=>({prepare:async()=>{throw Error();},commit:async()=>{},abort:async()=>{throw Error('SOURCE_CANARY');}});
  const r=await run(f);assert.equal(r.status,'HOLD');assert.equal(r.stageReceipts.cleanup,'UNVERIFIED');
  assert.equal(r.encryptedPublication,'MAY_HAVE_OCCURRED');assert.ok(!JSON.stringify(r).includes('SOURCE_CANARY'));
});
function rewriteRecord(f,name,mutate){
  const value=JSON.parse(f.input.records[name]);mutate(value);f.input.records[name]=Buffer.from(canonical(value));f.input.expected[name+'Sha256']=sha(f.input.records[name]);
  if(name==='custody'){
    const risk=JSON.parse(f.input.records.riskRenewal);risk.custodyRecordSha256=f.input.expected.custodySha256;
    f.input.records.riskRenewal=Buffer.from(canonical(risk));f.input.expected.riskRenewalSha256=sha(f.input.records.riskRenewal);
  }
  const review=JSON.parse(f.input.records.independentReview);
  for(const k of ['custodySha256','riskRenewalSha256','parentCustodySha256','moduleGraphProofSha256'])review[k]=f.input.expected[k];
  f.input.records.independentReview=Buffer.from(canonical(review));f.input.expected.independentReviewSha256=sha(f.input.records.independentReview);
}
function useSyntheticPathAmendment(f){
  const a={schema:'forge.h444-er1-path-exclusion-amendment.v1',owner:f.input.expected.owner,ownerApprovalReference:'SYNTHETIC-EXPLICIT-PATH-AMENDMENT',
    operationId:op,candidate:f.input.request.candidate,accountContextSha256:h(1),hostContextSha256:h(6),outputDirectorySha256:h(2),parentCustodySha256:f.input.expected.parentCustodySha256,
    sourceCiphertextSha256:f.input.request.source.ciphertextSha256,sourcePathPolicy:'ACCEPTED_ATTEMPT02_ONLY',
    change:'ACCEPT_UNKNOWN_SYNC_AND_AUTOMATIC_BACKUP_PATH_EXPOSURE_FOR_THIS_OPERATION',plaintextFilesAuthorized:false,sourceCredentialsAuthorized:false,
    approvedAt:'2026-12-13T11:59:00Z',expiresAt:f.input.request.window.expiresAt};
  f.input.expected.pathControlMode='owner-amended-unknown-exposures';f.input.expected.pathControlAmendmentReference=a.ownerApprovalReference;f.input.expected.pathControlAmendmentSha256=sha(canonical(a));
  rewriteRecord(f,'custody',c=>{c.pathControlMode=f.input.expected.pathControlMode;c.syncExcluded=false;c.backupExcluded=false;});
  rewriteRecord(f,'riskRenewal',r=>r.pathControlAmendment=a);
  const review=JSON.parse(f.input.records.independentReview);review.pathControlMode=f.input.expected.pathControlMode;review.pathControlAmendmentSha256=f.input.expected.pathControlAmendmentSha256;
  f.input.records.independentReview=Buffer.from(canonical(review));f.input.expected.independentReviewSha256=sha(f.input.records.independentReview);
}

test('source is target-free and defines no cipher, process, network, SQL execution or stdout',()=>{
  const s=readFileSync('scripts/lib/h444-er1-accepted-inspector.mjs','utf8');
  assert.doesNotMatch(s,/from ['"]node:(?:fs|child_process|net|http|https)['"]|\b(?:spawn|fetch|createCipheriv|createDecipheriv|console\.log|process\.stdout|execFile)\s*\(/);
});
test('synthetic adapters inspect only after custody/risk/program review and durable one-attempt journal',async()=>{
  const f=fixture(),result=await run(f);
  assert.equal(result.status,'INSPECTED_WITH_EXPLICIT_HOLDS');assert.equal(result.certified,false);assert.equal(result.complete,false);assert.equal(result.restored,false);
  assert.ok(f.calls.indexOf('safeguards')<f.calls.indexOf('journal')&&f.calls.indexOf('journal')<f.calls.indexOf('authenticate'));
  assert.ok(f.calls.indexOf('actual-close')<f.calls.indexOf('publish-encrypted'));assert.ok(f.calls.includes('clear'));
  assert.equal(result.foreignKeyCount,1);assert.ok(!JSON.stringify(result).includes("O'Brien"));assert.ok(!JSON.stringify(result).includes('plaintextSha256'));
  const inventory=JSON.parse(f.published());assert.equal(inventory.storage.allMetadataRows[0].name,"synthetic/O'Brien.bin");assert.equal(inventory.storage.dispositionsCertified,false);
});
test('missing/changed current renewal, program closure, reviewer or ciphertext prevents every authentication',async()=>{
  for(const change of [f=>f.input.ciphertext=Buffer.from('different'),f=>f.input.records.riskRenewal=Buffer.from('{}'),
    f=>f.input.expected.reviewer=f.input.expected.operator,f=>f.input.programBytes.delete(ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS[0]),
    f=>f.input.programBytes.set(ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS[1],Buffer.from('changed'))]){
    const f=fixture();change(f);assert.equal((await run(f)).status,'HOLD');assert.ok(!f.calls.includes('authenticate'));
  }
});
test('accepted mode cannot be reached by labeling synthetic ciphertext as accepted',async()=>{
  const f=fixture();f.input.request.evidenceKind='accepted-read-only';f.input.expected.packageSha256=sha(canonical(f.input.request));
  assert.equal((await run(f)).status,'HOLD');assert.equal(f.calls.length,0);
});
test('accepted cipher cannot be mislabeled synthetic and synthetic adapters must bind their exact fake input',async()=>{
  assert.throws(()=>validateInspectionSourceScope({ciphertextSha256:ACCEPTED_INSPECTOR_CIPHER_SHA256,project:'syntheticfixtureonly'},'synthetic-offline'),/accepted_cipher_cannot_enter_synthetic_lane/);
  for(const change of [a=>a.syntheticFixtureOnly=false,a=>a.syntheticCiphertextSha256=h(9)]){const f=fixture();change(f.adapters);assert.equal((await run(f)).status,'HOLD');assert.equal(f.calls.length,0);}
});
test('accepted inspection requires the complete source profile while legacy synthetic fixtures remain explicit',()=>{
  const source={ciphertextSha256:ACCEPTED_INSPECTOR_CIPHER_SHA256,
    acquisitionReviewSha256:'60ecc84992da862918b5fad6aae0f9e6e59112956648a45b3909c8932a46aed4',
    project:'wtvdjndyxegudufrompx',snapshotId:'00000008-000097FC-1'};
  assert.throws(()=>validateInspectionSourceScope(source,'accepted-read-only'),/accepted_inspection_requires_full_source_inventory/);
  assert.throws(()=>validateInspectionSourceScope(source,'accepted-read-only','core-v1'),/accepted_inspection_requires_full_source_inventory/);
  assert.doesNotThrow(()=>validateInspectionSourceScope(source,'accepted-read-only','full-source-v2'));
  assert.throws(()=>validateInspectionSourceScope(source,'accepted-read-only','unknown'),/known_dependency_inventory_profile/);
});
test('full source profile reaches the encrypted publisher with roles, complete schema and all projection commitments',async()=>{
  const f=fixture(),b=buildExpandedDependencyFixture({sha256:sha});
  f.input.request.inventoryProfile='full-source-v2';
  f.input.request.inventoryRepresentation='lossless-deflate-v1';
  f.input.expected.packageSha256=sha(canonical(f.input.request));
  rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);
  f.adapters.authenticateEnvelope=async()=>{f.calls.push('authenticate');return sealSyntheticCryptoBundle(b);};
  const result=await run(f),inventory=decodeRecoveryInventory(f.published());
  assert.equal(result.status,'INSPECTED_WITH_EXPLICIT_HOLDS');
  assert.equal(inventory.schema,'forge.h444-er1-expanded-dependency-inventory.v2');
  assert.ok(inventory.schemaStatements.some(s=>s.sql.includes('CREATE POLICY')));
  assert.equal(inventory.roleAndAclManifest.sequences.values[0].lastValue,'9007199254740993');
  assert.ok(inventory.projectionRows.some(p=>p.name==='tongs.example'&&p.rowsParsed>0));
  assert.equal(inventory.storage.bodyCount,475);assert.equal(inventory.storage.bodyBytes,447475);
  assert.equal(result.projectionCount,inventory.projections.length);
  assert.ok(f.calls.indexOf('journal')<f.calls.indexOf('authenticate'));
  assert.ok(f.calls.indexOf('actual-close')<f.calls.indexOf('publish-encrypted'));
  assert.equal(result.plaintextPublished,false);assert.equal(result.certified,false);
  assert.ok(!JSON.stringify(result).includes('fixture_seq'));
});

test('full-source governed approval metadata passes the real fifth gate and retains its original raw receipt reference',async()=>{
  const f=fixture(),b=sealSyntheticCryptoBundle(buildExpandedDependencyFixture({sha256:sha}));
  const context=addSyntheticAuditAuthorizationMetadata(b,{sha256:sha}),metadataScope=createRoleAclMetadataScope(context);
  const expectedRole=structuredClone(context.roleAndAclManifest),originalRawSha=expectedRole.securityIntervention.receiptSha256;
  const approval=JSON.parse(context.acquisitionApprovalBytes),interventionContext={sourceProject:approval.sourceProject,candidate:approval.managedExecutionApproval.interventionCandidate,
    ...Object.fromEntries(['lineageSha256','historySha256','financialSha256','storageSha256'].map(k=>[k,approval[k]]))};
  const reference=interventionFixture(interventionContext);
  assert.deepEqual(validateInterventionReceipt(reference.bytes,reference.binding,interventionContext),expectedRole.securityIntervention.receipt);
  assert.equal(reference.binding.receiptSha256,originalRawSha,'raw receipt reference comes from the independent reference generator bytes');
  assert.notEqual(originalRawSha,sha(canonical(expectedRole.securityIntervention.receipt)+'\n'));
  Object.assign(f.input.request,{inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1'});
  f.input.expected.packageSha256=sha(canonical(f.input.request));rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);
  f.adapters.authenticateEnvelope=async()=>b;
  const result=await run(f);assert.equal(result.status,'INSPECTED_WITH_EXPLICIT_HOLDS');
  assert.throws(()=>decodeRecoveryInventory(f.published()),/secret_content_detected/,'default decode stays strict');
  const decoded=decodeRecoveryInventory(f.published(),{metadataScope});
  assert.deepEqual(decoded.roleAndAclManifest,expectedRole);assert.equal(decoded.roleAndAclManifest.securityIntervention.receiptSha256,originalRawSha);
  assert.ok(getRoleAclMetadataScope(decoded));assert.notEqual(getRoleAclMetadataScope(decoded),metadataScope);
  assert.equal(result.stageReceipts.inventory,'COMPLETED');assert.equal(result.stageReceipts.publication,'COMPLETED');
  assert.ok(f.calls.includes('publish-encrypted'));assert.ok(f.calls.includes('clear'));
});

test('private full-source adapter retains the actual frozen legacy walk on ordinary generated JSON',()=>{
  const source=readFileSync(new URL('./lib/h444-er1-accepted-inspector.mjs',import.meta.url),'utf8');
  const start='function screenFullSourceInventory(value,metadataScope){',end='\nconst text=';
  assert.equal(source.split(start).length,2);const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(last>first);assert.equal(source.indexOf(end,last+end.length),-1);
  const actualAdapter=Function('screenExportValue','createRoleAclMetadataMatcher','return ('+source.slice(first,last).trim()+');')(screenExportValue,createRoleAclMetadataMatcher);
  const corpus=[null,'',false,0,'safe',{authorization:null},{authorization:''},{password:'generated'},
    {nested:[{raw_user_meta_data:{generated:true}}]},'Bearer '+'A'.repeat(20),{type:{name:'encrypted_password',type:25}}];
  const outcome=fn=>{try{fn();return false;}catch{return true;}};
  const b=sealSyntheticCryptoBundle(buildExpandedDependencyFixture({sha256:sha}));addSyntheticAuditAuthorizationMetadata(b,{sha256:sha});
  const inventory=extractExpandedRecoveryDependencies(b,{sha256:sha,baseInventory:inventoryAuthenticatedBundle(b),evidenceKind:'synthetic-offline',representation:'lossless-deflate-v1'});
  for(let i=0;i<256;i++){
    const value=i<corpus.length?corpus[i]:{first:corpus[i%corpus.length],rest:[corpus[(i*7+2)%corpus.length]]};
    assert.equal(outcome(()=>actualAdapter(value,null)),outcome(()=>screenExportValue(value)));
    const complete={...inventory,ordinaryProbe:value};transferRoleAclMetadataScope(inventory,complete);
    assert.equal(outcome(()=>actualAdapter(complete,getRoleAclMetadataScope(complete))),outcome(()=>screenExportValue({ordinaryProbe:value})),'contextual walk keeps the frozen decisions for every ordinary value');
  }
});

test('valid governed metadata does not hide an unrelated structural secret before publication',async()=>{
  const f=fixture(),b=buildExpandedDependencyFixture({sha256:sha});
  const role=JSON.parse(b.files.get('role-and-acl-manifest.json'));role.raw_user_meta_data={syntheticFixture:true};
  b.files.set('role-and-acl-manifest.json',Buffer.from(JSON.stringify(role)));resealSyntheticExpandedBundle(b,{sha256:sha});
  addSyntheticAuditAuthorizationMetadata(sealSyntheticCryptoBundle(b),{sha256:sha});
  Object.assign(f.input.request,{inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1'});
  f.input.expected.packageSha256=sha(canonical(f.input.request));rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);
  f.adapters.authenticateEnvelope=async()=>b;
  const result=await run(f);assert.equal(result.status,'HOLD');assert.equal(result.inventoryRejectionCode,'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED');
  assert.deepEqual(result.secretScreenDiagnostic,{schema:'forge.h444-er1-secret-screen-diagnostic.v1',rule:'SENSITIVE_FIELD_VALUE',member:'ROLE_ACL_OBJECT',valueKind:'OBJECT'});
  assert.equal(result.stageReceipts.authentication,'COMPLETED');assert.equal(result.stageReceipts.publication,'NOT_STARTED');assert.equal(result.stageReceipts.cleanup,'VERIFIED');
  assert.equal(f.published(),undefined);
});
test('full source profile refuses incomplete role evidence before encrypted publication and clears the bundle',async()=>{
  const f=fixture(),b=buildExpandedDependencyFixture({sha256:sha});
  const role=JSON.parse(b.files.get('role-and-acl-manifest.json'));delete role.rolesAndMemberships;
  b.files.set('role-and-acl-manifest.json',Buffer.from(JSON.stringify(role)));
  resealSyntheticExpandedBundle(b,{sha256:sha});
  f.input.request.inventoryProfile='full-source-v2';
  f.input.request.inventoryRepresentation='lossless-deflate-v1';
  f.input.expected.packageSha256=sha(canonical(f.input.request));
  rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);
  f.adapters.authenticateEnvelope=async()=>{f.calls.push('authenticate');return sealSyntheticCryptoBundle(b);};
  assert.equal((await run(f)).status,'HOLD');
  assert.ok(!f.calls.includes('publish-encrypted'));assert.ok(f.calls.includes('clear'));
  assert.ok([...b.files.values()].every(bytes=>bytes.every(value=>value===0)));
});

test('expanded structural secret rejection carries only the closed diagnostic after authentication and clears all source bytes',async()=>{
  const f=fixture(),b=buildExpandedDependencyFixture({sha256:sha});
  const role=JSON.parse(b.files.get('role-and-acl-manifest.json'));role.raw_user_meta_data={syntheticFixture:true};
  b.files.set('role-and-acl-manifest.json',Buffer.from(JSON.stringify(role)));resealSyntheticExpandedBundle(b,{sha256:sha});
  Object.assign(f.input.request,{inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1'});
  f.input.expected.packageSha256=sha(canonical(f.input.request));rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);
  f.adapters.authenticateEnvelope=async()=>{f.calls.push('authenticate');return sealSyntheticCryptoBundle(b);};
  const result=await run(f);
  assert.equal(result.status,'HOLD');assert.equal(result.inventoryRejectionCode,'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED');
  assert.deepEqual(result.secretScreenDiagnostic,{schema:'forge.h444-er1-secret-screen-diagnostic.v1',rule:'SENSITIVE_FIELD_VALUE',member:'ROLE_ACL_OBJECT',valueKind:'OBJECT'});
  assert.deepEqual(result.stageReceipts,{schema:'forge.h444-er1-inspection-stage-receipts.v1',authentication:'COMPLETED',inventory:'REJECTED',publication:'NOT_STARTED',cleanup:'VERIFIED'});
  assert.ok(!f.calls.includes('publish-encrypted'));assert.ok(f.calls.includes('clear'));assert.equal(f.published(),undefined);
  assert.ok([...b.files.values()].every(bytes=>bytes.every(value=>value===0)));
  assert.ok(!JSON.stringify(result).includes('raw_user_meta_data'));assert.ok(!JSON.stringify(result).includes('syntheticFixture'));
});

test('even a trusted secret annotation during authentication cannot claim an expanded inventory diagnostic',async()=>{
  const f=fixture();f.adapters.authenticateEnvelope=async()=>{f.calls.push('authenticate');rejectSecretScreenContent('SENSITIVE_FIELD_VALUE','ROLE_ACL_OBJECT',{synthetic:true});};
  const result=await run(f);assert.equal(result.status,'HOLD');assert.equal(result.stageReceipts.authentication,'REJECTED');
  assert.equal(result.stageReceipts.inventory,'NOT_STARTED');assert.equal(Object.hasOwn(result,'secretScreenDiagnostic'),false);assert.equal(Object.hasOwn(result,'inventoryRejectionCode'),false);
  assert.ok(!f.calls.includes('publish-encrypted'));
});

test('secret rejection with uncertain cleanup retains closure and umbrella facts while omitting only the optional diagnostic',async()=>{
  const f=fixture(),b=buildExpandedDependencyFixture({sha256:sha}),role=JSON.parse(b.files.get('role-and-acl-manifest.json'));
  role.raw_user_meta_data={syntheticFixture:true};b.files.set('role-and-acl-manifest.json',Buffer.from(JSON.stringify(role)));resealSyntheticExpandedBundle(b,{sha256:sha});
  Object.assign(f.input.request,{inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1'});f.input.expected.packageSha256=sha(canonical(f.input.request));
  rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);f.adapters.authenticateEnvelope=async()=>sealSyntheticCryptoBundle(b);
  const clear=f.adapters.clearEnvelope;f.adapters.clearEnvelope=async value=>{await clear(value);throw Error('SYNTHETIC_CLEAR_ACK_UNVERIFIED');};
  const result=await run(f);assert.equal(result.status,'HOLD');assert.equal(result.reason,'CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED');assert.equal(result.terminationVerified,false);
  assert.equal(result.inventoryRejectionCode,'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED');assert.equal(result.stageReceipts.cleanup,'UNVERIFIED');
  assert.equal(Object.hasOwn(result,'secretScreenDiagnostic'),false);assert.equal(result.stageReceipts.publication,'NOT_STARTED');assert.ok(!f.calls.includes('publish-encrypted'));
});
test('future/expired windows and lost journal stop before authentication with no retry',async()=>{
  for(const time of ['2026-12-13T11:59:59Z','2026-12-13T12:25:00Z']){const f=fixture();f.adapters.now=()=>new Date(time);assert.equal((await run(f)).status,'HOLD');assert.equal(f.calls.length,0);}
  const f=fixture();f.adapters.beginAttempt=async()=>{f.calls.push('journal');throw Error('SECRET diagnostic must never escape');};const result=await run(f);
  assert.equal(result.status,'HOLD');assert.equal(result.automaticRetries,0);assert.ok(!JSON.stringify(result).includes('SECRET'));assert.ok(!f.calls.includes('authenticate'));
});
test('authentication crossing dispatch cutoff still clears the returned plaintext bundle',async()=>{
  const f=fixture();let clock=now;
  f.adapters.now=()=>clock;
  f.adapters.authenticateEnvelope=async()=>{f.calls.push('authenticate');clock=new Date('2026-12-13T12:25:00Z');return bundle();};
  const result=await run(f);assert.equal(result.status,'HOLD');assert.ok(f.calls.includes('clear'));assert.ok(!f.calls.includes('publish-encrypted'));
});
test('lazy accepted-file reads occur only after all current safeguards and durable journal',async()=>{
  const f=fixture(),cipher=Buffer.from(f.input.ciphertext);delete f.input.ciphertext;
  f.adapters.readAcceptedCiphertext=async()=>{f.calls.push('read-cipher');return cipher;};
  assert.equal((await run(f)).status,'INSPECTED_WITH_EXPLICIT_HOLDS');
  assert.ok(f.calls.indexOf('safeguards')<f.calls.indexOf('journal')&&f.calls.indexOf('journal')<f.calls.indexOf('read-cipher')&&f.calls.indexOf('read-cipher')<f.calls.indexOf('authenticate'));
  assert.ok(cipher.every(b=>b===0));
});
test('late lazy cipher reads retain ownership for cleanup and never reach authentication',async()=>{
  const f=fixture(),cipher=Buffer.from(f.input.ciphertext);delete f.input.ciphertext;let time=now;
  f.adapters.now=()=>time;f.adapters.readAcceptedCiphertext=async()=>{time=new Date('2026-12-13T12:25:00Z');return cipher;};
  assert.equal((await run(f)).status,'HOLD');assert.ok(cipher.every(b=>b===0));assert.ok(!f.calls.includes('authenticate'));
});
test('kill-only and unknown termination never authorize encrypted publication or claim closedness',async()=>{
  for(const receipt of [{scope:'all-owned-confidential-children',allClosed:false,observation:'kill-requested',sha256:h(5)},null]){
    const f=fixture();f.adapters.terminationReceipt=async()=>receipt;const result=await run(f);
    assert.equal(result.status,'HOLD');assert.equal(result.reason,'CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED');assert.equal(result.terminationVerified,false);assert.equal(result.automaticRetries,0);assert.ok(!f.calls.includes('publish-encrypted'));
  }
});
test('unknown SQL/FK forms and absent-at-scope disposition evidence stay explicit HOLDs',()=>{
  const b=bundle();b.files.set('schema.sql',Buffer.from('CREATE TABLE "tongs"."x" (id uuid REFERENCES "storage"."objects"(id));'));
  b.files.set('data.sql',Buffer.from('COPY "storage"."objects" FROM stdin;'));
  const result=inventoryAuthenticatedBundle(b);
  assert.ok(result.holds.includes('UNSUPPORTED_FOREIGN_KEY_FORM'));assert.ok(result.holds.includes('UNSUPPORTED_DATA_PROJECTION_FORM'));
  assert.equal(result.storage.dispositionEvidence['tongs.storage_historical_objects'].rowsParsed,null);assert.equal(result.storage.dispositionEvidence['tongs.storage_historical_objects'].projectionDeclared,false);assert.equal(result.complete,false);
});
test('lexer keeps semicolons/quotes/dollar bodies opaque and rejects executable metacommands',()=>{
  assert.equal(splitInspectionSql(Buffer.from("select 'a;''b';create function f() returns text as $$select ';'$$ language sql;")).length,2);
  assert.throws(()=>splitInspectionSql(Buffer.from('\\! echo forbidden\n')),/unsupported_SQL_metacommand/);
  assert.throws(()=>splitInspectionSql(Buffer.from("select 'unterminated")),/unterminated_SQL_token/);
});
test('base classification handles large leading trivia without losing original statement commitments',()=>{
  const b=bundle(),original=b.files.get('schema.sql');
  b.files.set('schema.sql',Buffer.concat([Buffer.from(' '.repeat(1024*1024)+'-- synthetic leading comment\n'),original]));
  const inventory=inventoryAuthenticatedBundle(b);
  assert.equal(inventory.foreignKeys.length,1);assert.equal(inventory.routines.length,1);
  assert.equal(inventory.foreignKeys[0].statementSha256,sha(Buffer.from(splitInspectionSql(b.files.get('schema.sql'))[0])));
});
test('additional Storage objects without accepted body membership remain unresolved',()=>{
  const b=bundle();b.files.set('data.sql',Buffer.from(sqlRow('storage.objects',{id:op+'other',metadata:{size:2}})));
  const result=inventoryAuthenticatedBundle(b);assert.ok(result.holds.includes('ADDITIONAL_STORAGE_BODY_REQUIREMENTS_UNRESOLVED'));
});
test('plaintext publisher, secret values and cleanup failures never produce inspected success',async()=>{
  const f=fixture();f.adapters.createEncryptedInventoryPublication=()=>({prepare:args=>preparedFake(f,args),commit:async()=>({format:'plaintext'}),abort:async()=>({ownedInventoryAbsent:true,cleanupVerified:true})});assert.equal((await run(f)).status,'HOLD');
  const secret=fixture();secret.adapters.authenticateEnvelope=async()=>{const b=bundle();b.files.set('data.sql',Buffer.from('"api_key":"SYNTHETIC_API_KEY_NOT_A_CREDENTIAL"'));return b;};assert.equal((await run(secret)).status,'HOLD');assert.ok(!secret.calls.includes('publish-encrypted'));
  const cleanup=fixture();cleanup.adapters.clearEnvelope=async()=>{throw Error('SECRET');};const result=await run(cleanup);assert.equal(result.status,'HOLD');assert.equal(result.reason,'CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED');
});

test('even rehashed reviews cannot waive named owner, UTC interval, account/host/operator or memory risk renewal',async()=>{
  for(const mutate of [r=>r.owner='Someone else',r=>r.ownerApprovalReference='',r=>r.operator='other',r=>r.accountContextSha256=h(9),r=>r.hostContextSha256=h(9),
    r=>r.approvedAt='2026-12-13T12:00:01Z',r=>r.approvedAt='2026-12-13T07:00:00-05:00',r=>r.expiresAt='2026-12-13T12:29:59Z',
    r=>r.notBefore='2026-12-13T12:00:01Z',r=>r.residualClasses=r.residualClasses.filter(k=>k!=='incomplete-memory-erasure'),r=>r.sourceCredentialsAuthorized=true]){
    const f=fixture();rewriteRecord(f,'riskRenewal',mutate);assert.equal((await run(f)).status,'HOLD');assert.ok(!f.calls.includes('authenticate'));assert.equal(f.calls.length,0);
  }
});
test('current parent custody bounds cannot be extended even by a fraction below millisecond precision',async()=>{
  for(const deadline of ['2026-12-21T02:23:21.0365845+00:00','2026-12-22T00:00:00Z']){
    const f=fixture();rewriteRecord(f,'custody',c=>c.retentionDeadline=deadline);
    assert.equal((await run(f)).status,'HOLD');assert.equal(f.calls.length,0);
  }
  const f=fixture();rewriteRecord(f,'custody',c=>c.retentionDeadline='2026-12-20T21:23:21.0365844-05:00');
  assert.equal((await run(f)).status,'INSPECTED_WITH_EXPLICIT_HOLDS');
});
test('minimum programs without a reviewed closed dependency graph do not authorize input authentication',async()=>{
  for(const mutate of [g=>g.localImportsComplete=false,g=>g.powerShellDotSourcesComplete=false,g=>g.dynamicImportsClosed=false,g=>g.supervisorProgramPath='UNREVIEWED',g=>g.programClosureSha256=h(9)]){
    const f=fixture();rewriteRecord(f,'moduleGraphProof',mutate);assert.equal((await run(f)).status,'HOLD');assert.equal(f.calls.length,0);
  }
  const f=fixture();f.adapters.verifySafeguards=async()=>({verified:true,accountContextSha256:h(1),hostContextSha256:h(6),outputDirectorySha256:h(2),moduleGraphVerified:false});
  assert.equal((await run(f)).status,'HOLD');assert.ok(!f.calls.includes('authenticate'));
});
test('ordinary pg_dump spaced composite FK lists and exact exporter column joins remain supported',()=>{
  const b=bundle();b.files.set('schema.sql',Buffer.from('ALTER TABLE ONLY "tongs"."x"\n ADD CONSTRAINT "pair" FOREIGN KEY ("id", "version") REFERENCES "storage"."objects"("id", "version");'));
  const inventory=inventoryAuthenticatedBundle(b);
  assert.deepEqual(inventory.foreignKeys[0].columns,['id','version']);assert.deepEqual(inventory.foreignKeys[0].referenceColumns,['id','version']);
  assert.equal(inventory.storage.allMetadataRows.length,1);assert.ok(!inventory.holds.includes('UNSUPPORTED_DATA_PROJECTION_FORM'));
});
test('generic risk acceptance cannot waive incorporated sync/backup path controls',async()=>{
  for(const mutate of [c=>c.syncExcluded=false,c=>c.backupExcluded=false,c=>c.syncExclusionProofSha256=h(9)]){
    const f=fixture();rewriteRecord(f,'custody',mutate);assert.equal((await run(f)).status,'HOLD');assert.equal(f.calls.length,0);
  }
  const missing=fixture();missing.input.expected.pathControlMode='owner-amended-unknown-exposures';rewriteRecord(missing,'custody',c=>c.pathControlMode='owner-amended-unknown-exposures');
  assert.equal((await run(missing)).status,'HOLD');assert.equal(missing.calls.length,0);
});
test('only a specific reviewed current owner path-control amendment can accept unknown exposures',async()=>{
  const f=fixture();useSyntheticPathAmendment(f);assert.equal((await run(f)).status,'INSPECTED_WITH_EXPLICIT_HOLDS');
  for(const field of ['owner','ownerApprovalReference','operationId','candidate','outputDirectorySha256','accountContextSha256','hostContextSha256','sourceCiphertextSha256','sourcePathPolicy']){
    const bad=fixture();useSyntheticPathAmendment(bad);rewriteRecord(bad,'riskRenewal',r=>r.pathControlAmendment[field]='CHANGED');
    const risk=JSON.parse(bad.input.records.riskRenewal);bad.input.expected.pathControlAmendmentSha256=sha(canonical(risk.pathControlAmendment));
    const review=JSON.parse(bad.input.records.independentReview);review.pathControlAmendmentSha256=bad.input.expected.pathControlAmendmentSha256;
    bad.input.records.independentReview=Buffer.from(canonical(review));bad.input.expected.independentReviewSha256=sha(bad.input.records.independentReview);
    assert.equal((await run(bad)).status,'HOLD');assert.equal(bad.calls.length,0);
  }
});
