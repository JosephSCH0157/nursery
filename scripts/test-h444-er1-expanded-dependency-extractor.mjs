import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {extractExpandedRecoveryDependencies,splitExpandedDependencySql,measureExpandedContainerFraming,EXPANDED_METADATA_LIMIT,screenExpandedDependencySecret}
  from './lib/h444-er1-expanded-dependency-extractor.mjs';
import {secretScreenDiagnostic,validateSecretScreenDiagnostic,inventoryRejectionCode,
 SECRET_DIAGNOSTIC_RULES,SECRET_DIAGNOSTIC_MEMBERS,SECRET_DIAGNOSTIC_VALUE_KINDS}
 from './lib/h444-er1-inventory-rejection.mjs';
const sha256=b=>createHash('sha256').update(b).digest('hex');
import {buildExpandedDependencyFixture,resealSyntheticExpandedBundle,
  syntheticProjectionInsert,SYNTHETIC_EXPANDED_SNAPSHOT_ID}
  from './fixtures/h444-er1-expanded-dependency.mjs';
const j=v=>Buffer.from(JSON.stringify(v)),snapshot=SYNTHETIC_EXPANDED_SNAPSHOT_ID;
const fixture=()=>buildExpandedDependencyFixture({sha256});
const reseal=b=>resealSyntheticExpandedBundle(b,{sha256});
const insert=syntheticProjectionInsert;
const run=(b,extra={})=>extractExpandedRecoveryDependencies(b,{sha256,...extra});
test('expanded extractor retains omitted schema, roles/ACLs, sequences and source proof without claiming authentication',()=>{
  const b=fixture(),r=run(b);
  assert.deepEqual(r.schemaStatements.map(s=>s.sql).join(''),b.files.get('schema.sql').toString()+b.files.get('supabase-migrations-schema.sql').toString());
  assert.deepEqual(r.roleAndAclManifest,JSON.parse(b.files.get('role-and-acl-manifest.json')));
  assert.equal(r.roleAndAclManifest.sequences.values[0].lastValue,'9007199254740993');
  assert.deepEqual(r.sourceObservation,JSON.parse(b.sourceObservationBytes));
  assert.deepEqual(r.snapshotConsistency,JSON.parse(b.files.get('snapshot-consistency.json')));
  assert.equal(r.authentication,'CALLER_RESPONSIBILITY_NOT_ESTABLISHED_BY_EXTRACTOR');
  for(const k of ['complete','restored','certified','executionAuthorized'])assert.equal(r[k],false);
  assert.ok(r.holds.includes('SQL_DEFINITIONS_REQUIRE_INDEPENDENT_COMPLETENESS_REVIEW'));
});
test('all projection rows, empty disposition projections and original bodies have exact commitments',()=>{
  const r=run(fixture()),p=r.projectionRows.find(p=>p.name==='storage.objects');
  assert.equal(p.rowsParsed,475);assert.equal(p.rowCommitments.length,475);
  assert.equal(r.dispositionCommitments.length,9);assert.ok(r.dispositionCommitments.every(p=>p.rowsParsed===0&&p.projectionDeclared));
  assert.equal(r.storage.bodyCount,475);assert.equal(r.storage.bodyBytes,447475);assert.equal(r.storage.bodyCommitments.length,475);
  assert.equal(r.referenceCommitments.length,r.projectionRows.length);
  assert.equal(r.storage.bodyCommitments[0].version,null);
});
test('retains base F94 fields and every prior HOLD; no circular import is needed',()=>{
  const base={schema:'forge.h444-er1-confidential-dependency-inventory.v1',sourceSnapshotId:snapshot,
    foreignKeys:[{table:'tongs.example'}],projections:[{name:'tongs.example'}],holds:['PRIOR_HOLD'],
    storage:{dispositionEvidence:{original:true}},canonicalReferences:{preserved:true}};
  const r=run(fixture(),{baseInventory:base});assert.deepEqual(r.foreignKeys,base.foreignKeys);
  assert.deepEqual(r.projections,base.projections);assert.deepEqual(r.canonicalReferences,base.canonicalReferences);
  assert.deepEqual(r.storage.dispositionEvidence,base.storage.dispositionEvidence);assert.ok(r.holds.includes('PRIOR_HOLD'));
  assert.throws(()=>run(fixture(),{baseInventory:{...base,sourceSnapshotId:'different'}}));
});
test('raw JSON commitments preserve large numeric text and escaped strings without asserting PostgreSQL equivalence',()=>{
  const b=fixture(),s=b.files.get('data.sql').toString()+insert('tongs.example',['id','payload'],null,'{"id":"large-number","payload":9007199254740993}');
  b.files.set('data.sql',Buffer.from(s));reseal(b);const r=run(b),p=r.projectionRows.find(p=>p.name==='tongs.example');
  assert.equal(p.rowCommitments[1].rawJsonSha256,sha256(Buffer.from('{"id":"large-number","payload":9007199254740993}')));
  assert.equal(p.postgresSemanticEqualityCertified,false);assert.equal(p.rowsParsed,2);
});
test('unsupported SQL/data is retained for review and forces explicit HOLD',()=>{
  const b=fixture();b.files.set('schema.sql',Buffer.from('DO $x$ BEGIN PERFORM 1; END $x$;\nVACUUM;\n'));
  b.files.set('data.sql',Buffer.from('COPY "tongs"."example" FROM stdin;\n'));reseal(b);
  const r=run(b);assert.ok(r.holds.includes('UNSUPPORTED_OR_FORBIDDEN_SCHEMA_FORM'));
  assert.ok(r.holds.includes('UNSUPPORTED_DATA_PROJECTION_FORM'));assert.equal(r.unsupportedStatements.length,2);
  assert.equal(r.dataExceptions.length,1);assert.match(r.dataExceptions[0].sql,/^COPY/);
});
test('connection/shell metacommands and unterminated quoted bodies are refused',()=>{
  for(const sql of ['\\connect forbidden\n','\\! echo forbidden\n',"SELECT 'unterminated;","DO $x$ missing;"])
    assert.throws(()=>splitExpandedDependencySql(Buffer.from(sql)));
});
test('lexical scanner preserves nested comments, dollar bodies and original restrict directives',()=>{
  const s=Buffer.from('\\restrict fixture\n/* outer /* inner */ still outer */\nCREATE FUNCTION x() RETURNS text LANGUAGE sql AS $tag$ SELECT \';not separator\'; $tag$;\n\\unrestrict fixture\n');
  const p=splitExpandedDependencySql(s);assert.equal(p.length,3);assert.equal(p.join(''),s.toString());
});
test('artifact/source/snapshot and required role/sequence bindings fail closed',()=>{
  for(const mutate of [b=>b.receipt.artifacts[0].sha256='0'.repeat(64),
    b=>b.receipt.sourceObservationSha256='0'.repeat(64),
    b=>{const p=JSON.parse(b.files.get('snapshot-consistency.json'));p.snapshotId='different';b.files.set('snapshot-consistency.json',j(p));reseal(b);},
    b=>{const p=JSON.parse(b.files.get('role-and-acl-manifest.json'));delete p.sequences;b.files.set('role-and-acl-manifest.json',j(p));reseal(b);}]) {
    const b=fixture();mutate(b);assert.throws(()=>run(b));
  }
});
test('unknown or mismatched projection columns cannot be silently dropped',()=>{
  for(const stmt of [insert('tongs.unknown',['id'],{id:'x'}),
    insert('tongs.example',['payload','id'],{payload:'x',id:'x'}),
    insert('tongs.example',['id','payload'],{id:'x'})]){
    const b=fixture();b.files.set('data.sql',Buffer.from(stmt));reseal(b);assert.throws(()=>run(b));
  }
});
test('preserved body corruption, duplicate receipt and extra member are refused',()=>{
  const b=fixture();b.auxiliary.get([...b.auxiliary.keys()][0])[0]^=1;assert.throws(()=>run(b));
  const c=fixture();c.auxiliary.set('unapproved',Buffer.from('x'));assert.throws(()=>run(c));
  const d=fixture(),receipts=JSON.parse(d.auxiliary.get('storage-byte-receipts.json'));receipts[1]=receipts[0];
  d.auxiliary.set('storage-byte-receipts.json',j(receipts));const approval=j({bodyReceiptsSha256:sha256(j(receipts))});
  d.auxiliary.set('acquisition-approval.json',approval);
  const ids=JSON.parse(d.auxiliary.get('storage-snapshot-identities.json'));ids.approvalSha256=sha256(approval);
  d.auxiliary.set('storage-snapshot-identities.json',j(ids));
  const obs=JSON.parse(d.sourceObservationBytes);obs.observation.provenance.acquisitionApprovalSha256=sha256(approval);
  d.sourceObservationBytes=j(obs);reseal(d);assert.throws(()=>run(d));
});
test('missing source metadata and extra body obligations remain explicit holds',()=>{
  const b=fixture();b.files.set('data.sql',Buffer.from(insert('tongs.example',['id','payload'],{id:'x',payload:'x'})));reseal(b);
  const r=run(b);assert.ok(r.holds.includes('PRESERVED_BODY_METADATA_REFERENCE_UNRESOLVED'));
});
test('secret-bearing content and invalid UTF8 cannot reach expanded metadata',()=>{
  const b=fixture();b.files.set('schema.sql',Buffer.from("ALTER ROLE fixture PASSWORD 'sensitive';"));reseal(b);assert.throws(()=>run(b));
  const c=fixture();c.files.set('schema.sql',Buffer.from([0xff]));reseal(c);assert.throws(()=>run(c));
});
test('secret diagnostic rule families preserve the exact legacy predicate and conservative decisions',()=>{
  const legacy=readFileSync('scripts/lib/storage-h444-secret-screen.mjs','utf8');
  const current=readFileSync('scripts/lib/h444-er1-expanded-dependency-extractor.mjs','utf8');
  const legacyFields=/const fields = \/(.+)\/i;/.exec(legacy)[1];
  assert.equal(/if\(\/(.+)\/i\.test\(k\)\)/.exec(current)[1],legacyFields);
  const lexical=[...current.matchAll(/\['[A-Z_]+',\/(.+)\/i\]/g)].map(m=>m[1]);
  assert.equal(lexical.length,7);
  assert.equal(lexical.join('|'),/if \(\/(.+)\/i\.test\(text\)\)/.exec(legacy)[1]);
  const old=runInNewContext('class ExportHold extends Error{};const fields=/'+legacyFields+'/i;'+
    legacy.slice(legacy.indexOf('export function screenExportValue')).replace('export function','function')+'\nscreenExportValue;',
    {Buffer,TextDecoder},{timeout:1000});
  const outcome=fn=>{try{fn();return {rejected:false};}catch(error){return {rejected:true,error};}};
  function same(value,expected=null,rule=null){
    const before=outcome(()=>old(value)),after=outcome(()=>screenExpandedDependencySecret(value,'LOGICAL_SCHEMA_SQL'));
    assert.equal(after.rejected,before.rejected);
    if(expected!==null)assert.equal(after.rejected,expected);
    const d=secretScreenDiagnostic(after.error);
    if(rule){assert.ok(d);assert.equal(d.rule,rule);validateSecretScreenDiagnostic(d);}
    if(d)assert.equal(inventoryRejectionCode(after.error,'EXPANDED_EXTRACTION'),'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED');
  }
  const triggers=[['PRIVATE_KEY_PEM','-----BEGIN PRIVATE KEY-----'],['PROVIDER_KEY_TOKEN','sk_'+'A'.repeat(20)],
    ['BEARER_TOKEN','Bearer '+'A'.repeat(16)],['JWT_TOKEN','eyJ'+'A'.repeat(12)+'.B.C'],
    ['POSTGRES_CREDENTIAL_URI','postgresql://fixture:synthetic@invalid.example/database'],
    ['SQL_PASSWORD_LITERAL',"PASSWORD 'synthetic-not-a-credential'"],
    ['QUOTED_SECRET_ASSIGNMENT','"password": "synthetic-not-a-credential"']];
  for(const[rule,text]of triggers){
    for(const value of [text,Buffer.from(text),[text],{payload:text},{nested:[{payload:text}]}])same(value,true,rule);
    same('-- generated documentation only: '+text,true,rule);same('/* '+text+' */',true,rule);same(text.toUpperCase(),true,rule);
    for(const prefix of ['',' ','X','\n','/*'])for(const suffix of ['',';','*/','\n'])same(prefix+text+suffix);
  }
  for(const value of ['',null,false,0,[],{},Buffer.alloc(0),'password','"password"',"PASSWORD ''",
    'sk_'+'A'.repeat(19),'Bearer '+'A'.repeat(15),'eyJ'+'A'.repeat(11)+'.B.C',
    'postgresql://fixture@invalid.example/database','"password":""',
    'CREATE TABLE demo (password_required boolean);','-- authorization keyword only'])same(value,false);
  same(Buffer.from([0xff]),true);
  const corpus=['safe',...triggers.map(([,v])=>v),null,'',false,0];
  for(let i=0;i<1024;i++){
    const a=corpus[i%corpus.length],b=corpus[(i*7+3)%corpus.length];
    same(i%3===0?{first:a,second:b}:i%3===1?[a,{nested:b}]:String(a)+' / '+String(b));
  }
});
test('secret structural diagnostics preserve all sensitive-field and empty-value decisions',()=>{
  const names=['encrypted_password','password','password_hash','confirmation_token','recovery_token',
    'reauthentication_token','email_change_token_new','email_change_token_current','phone_change_token',
    'raw_app_meta_data','raw_user_meta_data','access_token','refresh_token','encrypted_access_token',
    'encrypted_refresh_token','client_secret','api_key','private_key','authorization'];
  const kinds=new Set();
  for(const name of names){
    for(const item of [null,''])screenExpandedDependencySecret({[name]:item},'PROJECTION_ROW');
    for(const item of ['synthetic',false,0,[],{},Buffer.alloc(0),1n,undefined,Symbol('fixture'),()=>{}]){
      assert.throws(()=>screenExpandedDependencySecret({[name]:item},'PROJECTION_ROW'),error=>{
        const d=secretScreenDiagnostic(error);validateSecretScreenDiagnostic(d);
        assert.equal(d.rule,'SENSITIVE_FIELD_VALUE');assert.equal(d.member,'PROJECTION_ROW');kinds.add(d.valueKind);return true;
      });
    }
    assert.throws(()=>screenExpandedDependencySecret({[name.toUpperCase()]:'synthetic'},'PROJECTION_ROW'));
  }
  assert.deepEqual([...kinds].sort(),SECRET_DIAGNOSTIC_VALUE_KINDS.filter(k=>k!=='NULL').sort());
  assert.equal(SECRET_DIAGNOSTIC_RULES.length,8);assert.equal(SECRET_DIAGNOSTIC_MEMBERS.length,15);
});
test('secret diagnostics use only fixed logical callsite context and preserve source buffers',()=>{
  const members={
    'schema.sql':'LOGICAL_SCHEMA_SQL','supabase-migrations-schema.sql':'LOGICAL_MIGRATIONS_SCHEMA_SQL',
    'data.sql':'LOGICAL_DATA_SQL','supabase-migrations-data.sql':'LOGICAL_MIGRATIONS_DATA_SQL',
    'role-and-acl-manifest.json':'LOGICAL_ROLE_ACL_JSON','snapshot-consistency.json':'LOGICAL_SNAPSHOT_JSON'};
  for(const[name,member]of Object.entries(members)){
    const b=fixture(),placeholder='-- generated placeholder: Bearer '+'A'.repeat(16);
    b.files.set(name,name.endsWith('.json')?j({...JSON.parse(b.files.get(name)),fixtureNote:placeholder}):Buffer.from(placeholder+'\n'));reseal(b);
    const before=sha256(b.files.get(name));
    assert.throws(()=>run(b),error=>{
      assert.deepEqual(secretScreenDiagnostic(error),{schema:'forge.h444-er1-secret-screen-diagnostic.v1',rule:'BEARER_TOKEN',member,valueKind:'UTF8_BUFFER'});
      assert.equal(inventoryRejectionCode(error,'EXPANDED_EXTRACTION'),'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED');return true;
    });
    assert.equal(sha256(b.files.get(name)),before);
  }
  const b=fixture(),obs=JSON.parse(b.sourceObservationBytes);obs.fixture={authorization:{allowed:false}};b.sourceObservationBytes=j(obs);reseal(b);
  assert.throws(()=>run(b),error=>{const d=secretScreenDiagnostic(error);assert.equal(d.member,'SOURCE_OBSERVATION_OBJECT');assert.equal(d.rule,'SENSITIVE_FIELD_VALUE');assert.equal(d.valueKind,'OBJECT');return true;});
  assert.throws(()=>screenExpandedDependencySecret('safe','caller-selected-path'));
});
test('secret diagnostics cannot be forged by error text, properties or invalid UTF8',()=>{
  for(const error of [new Error('secret_content_detected'),{rule:'PRIVATE_KEY_PEM',member:'LOGICAL_SCHEMA_SQL'},'PRIVATE_FIXTURE',null])
    assert.equal(secretScreenDiagnostic(error),null);
  const error=new Error('generated');Object.defineProperty(error,'secretScreenDiagnostic',{get(){throw Error('getter');}});
  assert.equal(secretScreenDiagnostic(error),null);
  assert.throws(()=>screenExpandedDependencySecret(Buffer.from([0xff]),'LOGICAL_SCHEMA_SQL'),error=>{
    assert.equal(secretScreenDiagnostic(error),null);assert.equal(inventoryRejectionCode(error,'EXPANDED_EXTRACTION'),'EXPANDED_EXTRACTION_TYPE_ERROR');return true;
  });
});
test('fixed 32MiB metadata bound is enforced without caller override',()=>{
  assert.equal(EXPANDED_METADATA_LIMIT,32*1024*1024);
  const b=fixture();b.files.set('schema.sql',Buffer.from('CREATE FUNCTION large() RETURNS text LANGUAGE sql AS $x$ SELECT \''+'x'.repeat(EXPANDED_METADATA_LIMIT)+'\'; $x$;'));
  reseal(b);assert.throws(()=>run(b),/metadata_32MiB_limit/);
});
test('extraction does not mutate source buffers and requires a hash-only commitment function',()=>{
  const b=fixture(),before=[...b.files].map(([name,v])=>[name,sha256(v)]);
  run(b);assert.deepEqual([...b.files].map(([name,v])=>[name,sha256(v)]),before);
  assert.throws(()=>extractExpandedRecoveryDependencies(b));assert.throws(()=>run(b,{sha256:()=> 'invented'}));
});
test('row locators resolve exact original source; full projected values are not copied',()=>{
  const b=fixture(),r=run(b),p=r.projectionRows.find(p=>p.name==='tongs.example'),row=p.rowCommitments[0];
  assert.equal(p.rowStorage,'COMMITMENTS_ONLY_ORIGINAL_SOURCE_REQUIRED');
  assert.equal(row.sourceArtifactSha256,sha256(b.files.get(row.artifact)));
  const statement=splitExpandedDependencySql(b.files.get(row.artifact))[row.ordinal];
  assert.equal(row.statementSha256,sha256(Buffer.from(statement)));
  assert.match(statement,/O''Brien; safe literal/);
  assert.equal(Object.hasOwn(p,'rows'),false);assert.equal(Object.hasOwn(row,'value'),false);
});
test('shared fixture is explicitly fake and resealing refuses nonfixture or production identities',()=>{
  const b=fixture();assert.equal(b.syntheticFixtureOnly,true);
  assert.equal(b.receipt.evidenceKind,'synthetic-contract-fixture');
  assert.equal(b.receipt.sourceProject,'syntheticfixtureonly');
  b.receipt.sourceProject='wtvdjndyxegudufrompx';assert.throws(()=>reseal(b),/fake_project_only/);
  const c=fixture();c.syntheticFixtureOnly=false;assert.throws(()=>reseal(c),/synthetic_bundle_only/);
  assert.throws(()=>buildExpandedDependencyFixture(),/synthetic_hash_only_function_required/);
});
test('shared builder returns independent generated buffers without acquiring source data',()=>{
  const a=fixture(),b=fixture(),member=[...a.auxiliary.keys()][0],original=sha256(b.auxiliary.get(member));
  a.auxiliary.get(member)[0]^=1;assert.equal(sha256(b.auxiliary.get(member)),original);
  assert.notEqual(sha256(a.auxiliary.get(member)),original);
});
test('explicit synthetic-offline receipt requires fake source, false acquisition flags and matching provenance',()=>{
  function synthetic(){const b=fixture(),source=JSON.parse(b.sourceObservationBytes);
    source.observation.provenance.evidenceKind='synthetic-offline';b.sourceObservationBytes=j(source);reseal(b);
    Object.assign(b.receipt,{schema:'forge.h444-synthetic-export-receipt.v1',evidenceKind:'synthetic-offline',acquisitionApproved:false,confidentialityVerified:false});return b;}
  const b=synthetic(),r=run(b,{evidenceKind:'synthetic-offline',representation:'lossless-deflate-v1'});
  assert.deepEqual(r.exportReceipt,b.receipt);assert.equal(r.certified,false);
  assert.throws(()=>run(b),/logical_export_receipt_required/);
  for(const mutate of [x=>x.receipt.sourceProject='wtvdjndyxegudufrompx',x=>x.receipt.acquisitionApproved=true,
    x=>x.receipt.confidentialityVerified=true,x=>x.receipt.evidenceKind='accepted-read-only']){
    const bad=synthetic();mutate(bad);assert.throws(()=>run(bad,{evidenceKind:'synthetic-offline'}));}
});
test('only the explicitly versioned derived representation enables bounded expanded construction',()=>{
  assert.throws(()=>run(fixture(),{representation:'arbitrary-larger-cap'}),/inventory_representation/);
  const raw=run(fixture()),encoded=run(fixture(),{representation:'lossless-deflate-v1'});
  assert.equal(Object.hasOwn(raw,'inventoryRepresentation'),false);
  assert.equal(Object.hasOwn(raw,'sourceFieldCoverage'),false);
  assert.equal(encoded.inventoryRepresentation,'lossless-deflate-v1');assert.equal(encoded.sourceFieldCoverage.requiredFieldCount,44);
});
test('valid large auxiliary metadata uses the combined container ceiling, not an invented 4MiB partition',()=>{
  const b=fixture(),approval=JSON.parse(b.auxiliary.get('acquisition-approval.json'));
  approval.syntheticPadding='x'.repeat(4*1024*1024+1024);const bytes=j(approval),approvalSha=sha256(bytes);
  b.auxiliary.set('acquisition-approval.json',bytes);
  const ids=JSON.parse(b.auxiliary.get('storage-snapshot-identities.json'));ids.approvalSha256=approvalSha;
  b.auxiliary.set('storage-snapshot-identities.json',j(ids));
  const source=JSON.parse(b.sourceObservationBytes);source.observation.provenance.acquisitionApprovalSha256=approvalSha;
  b.sourceObservationBytes=j(source);reseal(b);
  assert.ok([...b.auxiliary.values()].reduce((n,v)=>n+v.length,0)>4*1024*1024);
  const r=run(b),canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  const members=new Map([...b.files,...b.auxiliary,['source-observation.json',b.sourceObservationBytes],['export-receipt.json',Buffer.from(canonical(b.receipt))]]);
  const names=[...members.keys()].sort(),header=Buffer.from(canonical({members:names.map(name=>({name,length:members.get(name).length,sha256:sha256(members.get(name))}))}));
  assert.equal(r.inputFraming.headerBytes,header.length);assert.equal(r.inputFraming.memberCount,486);
  assert.equal(r.inputFraming.packedBytes,9+4+header.length+[...members.values()].reduce((n,v)=>n+v.length,0));
  assert.ok(r.inputFraming.packedBytes<132*1024*1024);assert.equal(r.storage.bodyBytes,447475);
});
test('source observation is outside the six-file limit and still subject to combined framing limit',()=>{
  const b=fixture();b.files.set('schema.sql',Buffer.alloc(125*1024*1024,32));
  const source=JSON.parse(b.sourceObservationBytes);source.syntheticPadding='x'.repeat(5*1024*1024);
  b.sourceObservationBytes=j(source);reseal(b);
  const sixBytes=[...b.files.values()].reduce((n,v)=>n+v.length,0);
  assert.ok(sixBytes<128*1024*1024);assert.ok(sixBytes+b.sourceObservationBytes.length>128*1024*1024);
  const framing=measureExpandedContainerFraming(b,{sha256});
  assert.equal(framing.logicalArtifactBytes,sixBytes);
  assert.ok(framing.packedBytes>128*1024*1024&&framing.packedBytes<132*1024*1024);
  assert.throws(()=>run(b),/metadata_32MiB_limit/);
});
test('combined packed-container and canonical header bounds remain enforced',()=>{
  const b=fixture();b.auxiliary.set('acquisition-approval.json',Buffer.alloc(132*1024*1024,32));
  assert.throws(()=>run(b),/container_size/);
  const c=fixture(),member=[...c.auxiliary.keys()][0],body=c.auxiliary.get(member);
  c.auxiliary.delete(member);c.auxiliary.set('x'.repeat(131072),body);
  assert.throws(()=>run(c),/container_header/);
});
