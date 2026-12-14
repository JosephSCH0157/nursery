// Synthetic adapter tests. No accepted input, DPAPI, encryption or resources.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {buildExpandedDependencyFixture,resealSyntheticExpandedBundle} from './fixtures/h444-er1-expanded-dependency.mjs';
import {ACCEPTED_INSPECTOR_SCHEMA,ACCEPTED_INSPECTOR_CANDIDATE,ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS,
  splitInspectionSql,inventoryAuthenticatedBundle,inspectAcceptedRecoveryDependencies,validateInspectionSourceScope,ACCEPTED_INSPECTOR_CIPHER_SHA256} from './lib/h444-er1-accepted-inspector.mjs';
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
function fixture(){
  const ciphertext=Buffer.from('SYNTHETIC-CIPHER-NOT-AN-ENVELOPE'),cipherSha=sha(ciphertext),calls=[];
  const programBytes=new Map([...ACCEPTED_INSPECTOR_MINIMUM_PROGRAMS,'scripts/lib/synthetic-inspector-adapter.mjs','scripts/lib/synthetic-inspector-bootstrap.mjs','scripts/lib/synthetic-inspector-supervisor.ps1'].map(p=>[p,Buffer.from('SYNTHETIC REVIEWED PROGRAM ONLY')]));
  const request={schema:ACCEPTED_INSPECTOR_SCHEMA,evidenceKind:'synthetic-offline',candidate:ACCEPTED_INSPECTOR_CANDIDATE,operationId:op,
    maximumAttempts:1,automaticRetries:0,operator:'synthetic-operator',reviewer:'synthetic-independent',adapterProgramPath:'scripts/lib/synthetic-inspector-adapter.mjs',
    source:{ciphertextSha256:cipherSha,snapshotId:'SYNTHETIC-SNAPSHOT',project:'syntheticfixtureonly'},
    window:{notBefore:'2026-12-13T12:00:00Z',dispatchBefore:'2026-12-13T12:25:00Z',expiresAt:'2026-12-13T12:30:00Z'},
    programs:[...programBytes].map(([path,b])=>({path,sha256:sha(b)}))};
  const parent={schema:'forge.h444-er1-custody-renewal.v1',candidate:request.candidate,ciphertextSha256:cipherSha,reuseApproved:true,reviewRetentionDeadline:'2026-12-21T02:23:21.0365844+00:00'};
  const parentBytes=Buffer.from(canonical(parent));
  const custody={operationId:op,ciphertextSha256:cipherSha,acceptedAcquisitionAttempt:'02',retentionDeadline:'2026-12-14T12:30:00Z',parentCustodySha256:sha(parentBytes),operator:request.operator,hostContextSha256:h(6),
    pathControlMode:'verified-exclusions',syncExcluded:true,backupExcluded:true,syncExclusionProofSha256:h(7),backupExclusionProofSha256:h(8),
    restrictedAclVerified:true,reparseFree:true,gitExcluded:true,servingExcluded:true,deploymentExcluded:true,noPlaintextFiles:true,noRawDiagnostics:true,
    accountContextSha256:h(1),outputDirectorySha256:h(2)};
  const custodyBytes=Buffer.from(canonical(custody));
  const risk={schema:'forge.h444-er1-current-scope-risk-renewal.v1',operationId:op,candidate:request.candidate,scope:'read-only-dependency-inspection',custodyRecordSha256:sha(custodyBytes),
    owner:'Joe Synthetic',ownerApprovalReference:'synthetic-current-risk-renewal',operator:request.operator,approvedAt:'2026-12-13T11:59:00Z',notBefore:request.window.notBefore,expiresAt:request.window.expiresAt,accountContextSha256:h(1),hostContextSha256:h(6),
    payloadAccepted:true,decryptionKeyAccepted:true,sameAccountMemoryAccepted:true,residualClasses:['paging','hibernation','crash-dumps','volume-protection-unknown','host-logging-telemetry','same-account-elevated-access','incomplete-memory-erasure','sync-backup-exposure'],
    sourceCredentialsAuthorized:false,credentialRetrievalAuthorized:false,acquisitionAuthorized:false,restorationAuthorized:false};
  const riskBytes=Buffer.from(canonical(risk)),packageSha=sha(canonical(request)),programClosureSha256=sha(canonical([...request.programs].sort((a,b)=>a.path.localeCompare(b.path))));
  const graph={programClosureSha256,reviewer:request.reviewer,verdict:'CLOSED_STATIC_LOCAL_DEPENDENCY_GRAPH',localImportsComplete:true,powerShellDotSourcesComplete:true,dynamicImportsClosed:true,bootstrapProgramPath:'scripts/lib/synthetic-inspector-bootstrap.mjs',supervisorProgramPath:'scripts/lib/synthetic-inspector-supervisor.ps1'};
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
    publishEncryptedInventory:async bytes=>{calls.push('publish-encrypted');published=Buffer.from(bytes);return {format:'H444ENC1/AES-256-GCM/DPAPI-CurrentUser',durable:true,readbackVerified:true,restrictedAclVerified:true,noPlaintextPublished:true,sha256:h(4),plaintextSha256:h(9)};},
    terminationReceipt:async()=>{calls.push('actual-close');return {scope:'all-owned-confidential-children',allClosed:true,observation:'actual-close',sha256:h(5)};}};
  return {input:{request,expected,records,programBytes,ciphertext},adapters,calls,published:()=>published};
}
const run=f=>inspectAcceptedRecoveryDependencies(f.input,f.adapters);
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
  f.input.expected.packageSha256=sha(canonical(f.input.request));
  rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);
  f.adapters.authenticateEnvelope=async()=>{f.calls.push('authenticate');return b;};
  const result=await run(f),inventory=JSON.parse(f.published());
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
test('full source profile refuses incomplete role evidence before encrypted publication and clears the bundle',async()=>{
  const f=fixture(),b=buildExpandedDependencyFixture({sha256:sha});
  const role=JSON.parse(b.files.get('role-and-acl-manifest.json'));delete role.rolesAndMemberships;
  b.files.set('role-and-acl-manifest.json',Buffer.from(JSON.stringify(role)));
  resealSyntheticExpandedBundle(b,{sha256:sha});
  f.input.request.inventoryProfile='full-source-v2';
  f.input.expected.packageSha256=sha(canonical(f.input.request));
  rewriteRecord(f,'independentReview',r=>r.packageSha256=f.input.expected.packageSha256);
  f.adapters.authenticateEnvelope=async()=>{f.calls.push('authenticate');return b;};
  assert.equal((await run(f)).status,'HOLD');
  assert.ok(!f.calls.includes('publish-encrypted'));assert.ok(f.calls.includes('clear'));
  assert.ok([...b.files.values()].every(bytes=>bytes.every(value=>value===0)));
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
  const f=fixture();f.adapters.publishEncryptedInventory=async()=>({format:'plaintext'});assert.equal((await run(f)).status,'HOLD');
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
