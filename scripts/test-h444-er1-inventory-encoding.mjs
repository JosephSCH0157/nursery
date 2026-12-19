// Synthetic source/transport proofs only: no DPAPI, accepted data or resources.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {deflateRawSync} from 'node:zlib';
import {inventoryAuthenticatedBundle} from './lib/h444-er1-accepted-inspector.mjs';
import {extractExpandedRecoveryDependencies} from './lib/h444-er1-expanded-dependency-extractor.mjs';
import {buildExpandedDependencyFixture,buildLargeExpandedDependencyFixture,addSyntheticAuditAuthorizationMetadata} from './fixtures/h444-er1-expanded-dependency.mjs';
import {sealSyntheticCryptoBundle} from './fixtures/h444-er1-inspection-request.mjs';
import {createRoleAclMetadataScope,getRoleAclMetadataScope} from './lib/h444-er1-audit-authorization-metadata.mjs';
import {SOURCE_READBACK_FIELDS} from './lib/h444-er1-authentic-executor-package.mjs';
import {encodeRecoveryInventory,decodeRecoveryInventory,recoveryInventoryEncodingMetrics,buildRecoverySourceFieldCoverage,
 measureRecoveryInventoryJson,screenRecoveryInventory,MAX_ENCODED_INVENTORY_BYTES,MAX_DECODED_INVENTORY_BYTES,
 RECOVERY_INVENTORY_ENCODING_SCHEMA,RECOVERY_INVENTORY_SCHEMA} from './lib/h444-er1-inventory-encoding.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),MiB=1024*1024;
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const bytes=v=>Buffer.from(canonical(v));
function inventory(bundle=buildExpandedDependencyFixture({sha256:sha})){
 return extractExpandedRecoveryDependencies(bundle,{sha256:sha,baseInventory:inventoryAuthenticatedBundle(bundle),representation:'lossless-deflate-v1'});
}
function wrapRaw(raw,overrides={}){
 const compressed=deflateRawSync(raw),v={schema:RECOVERY_INVENTORY_ENCODING_SCHEMA,codec:'deflate-raw/base64',
 decodedSchema:RECOVERY_INVENTORY_SCHEMA,decodedBytes:raw.length,decodedSha256:sha(raw),
 compressedBytes:compressed.length,data:compressed.toString('base64'),...overrides};compressed.fill(0);return bytes(v);
}
function verify44(v){
 let retained=0,unobserved=0;
 assert.equal(Object.keys(v.sourceFieldCoverage.groups).length,8);
 for(const[g,fields]of Object.entries(SOURCE_READBACK_FIELDS)){
  assert.deepEqual(Object.keys(v.sourceFieldCoverage.groups[g]).sort(),[...fields].sort());
  for(const f of fields){const e=v.sourceFieldCoverage.groups[g][f];
   if(e.status==='UNOBSERVED'){unobserved++;assert.equal(e.sourceValueSha256,null);assert.deepEqual(e.sourceLocators,[]);}
   else{retained++;assert.equal(e.status,'SOURCE_MATERIAL_RETAINED_REQUIRES_REVIEW');
    const values=e.sourceLocators.map(path=>{let x=v;for(const p of path){assert.ok(Object.hasOwn(x,p));x=x[p];}return x;});
    assert.equal(e.sourceValueSha256,sha(canonical(values)));}
  }
 }assert.equal(retained+unobserved,44);assert.ok(retained>0&&unobserved>0);return{retained,unobserved};
}

function governedInventory(){
 const b=sealSyntheticCryptoBundle(buildExpandedDependencyFixture({sha256:sha}));
 const context=addSyntheticAuditAuthorizationMetadata(b,{sha256:sha}),metadataScope=createRoleAclMetadataScope(context);
 const value=extractExpandedRecoveryDependencies(b,{sha256:sha,baseInventory:inventoryAuthenticatedBundle(b),evidenceKind:'synthetic-offline',representation:'lossless-deflate-v1'});
 return{value,metadataScope,context};
}

test('registered governed metadata survives codec gates with fresh decoded identity and unchanged raw receipt reference',()=>{
 const {value,metadataScope,context}=governedInventory();
 assert.throws(()=>screenRecoveryInventory(value),/secret_content_detected/,'public direct screen stays strict on registered roots');
 const encoded=encodeRecoveryInventory(value);try{
  assert.throws(()=>decodeRecoveryInventory(encoded),/secret_content_detected/,'default decode stays strict');
  const decoded=decodeRecoveryInventory(encoded,{metadataScope});assert.deepEqual(decoded,value);verify44(decoded);
  assert.ok(getRoleAclMetadataScope(decoded));assert.notEqual(getRoleAclMetadataScope(decoded),metadataScope);
  assert.equal(decoded.roleAndAclManifest.securityIntervention.receiptSha256,JSON.parse(context.acquisitionApprovalBytes).intervention.receiptSha256);
  const again=encodeRecoveryInventory(decoded);try{assert.deepEqual(decodeRecoveryInventory(again,{metadataScope:getRoleAclMetadataScope(decoded)}),decoded);}finally{again.fill(0);}
 }finally{encoded.fill(0);}
});

test('codec metadata options reject unknown/accessor/proxy and forged or deserialized scope without invoking getters',()=>{
 const {value,metadataScope}=governedInventory(),encoded=encodeRecoveryInventory(value);let calls=0;
 const accessor={};Object.defineProperty(accessor,'metadataScope',{enumerable:true,get(){calls++;return metadataScope;}});
 try{
  for(const options of [null,{extra:true},{metadataScope,extra:true},accessor,new Proxy({metadataScope},{}),{metadataScope:{}},{metadataScope:JSON.parse(JSON.stringify(metadataScope))},{metadataScope:false},{metadataScope:0}])assert.throws(()=>decodeRecoveryInventory(encoded,options));
  assert.equal(calls,0);
 }finally{encoded.fill(0);}
});

test('cloned, moved or stale governed metadata cannot reuse registration or an opaque decode scope',()=>{
 const {value,metadataScope}=governedInventory();assert.throws(()=>encodeRecoveryInventory(structuredClone(value)),/secret_content_detected/);
 const moved=structuredClone(value);moved.extra={authorization:moved.roleAndAclManifest.securityIntervention.receipt.authorization};
 const encodedMoved=wrapRaw(bytes(moved));try{assert.throws(()=>decodeRecoveryInventory(encodedMoved,{metadataScope}),/secret_content_detected/);}finally{encodedMoved.fill(0);}
 const mutated=structuredClone(value);mutated.roleAndAclManifest.securityIntervention.receipt.authorization.ownerApprovalReference='CHANGED_GENERATED_REFERENCE';
 mutated.sourceFieldCoverage=buildRecoverySourceFieldCoverage(mutated);const changed=wrapRaw(bytes(mutated));
 try{assert.throws(()=>decodeRecoveryInventory(changed,{metadataScope}));}finally{changed.fill(0);}
});
test('one derived payload roundtrips every value,44slot binding and original HOLD without granting authority',()=>{
 const v=inventory(),encoded=encodeRecoveryInventory(v);try{
 const d=decodeRecoveryInventory(encoded);assert.deepEqual(d,v);assert.deepEqual(d.holds,v.holds);verify44(d);
 assert.deepEqual(d.sourceFieldCoverage,buildRecoverySourceFieldCoverage(d));
 assert.equal(d.sourceFieldCoverage.completenessCertified,false);assert.equal(d.sourceFieldCoverage.allSourceValuesRetained,false);
 assert.ok(encoded.length<=MAX_ENCODED_INVENTORY_BYTES);
 }finally{encoded.fill(0);}
});
test('generated>=49,882,640B structured role source passes real base+expanded extraction and all44 decoded bindings',()=>{
 const b=sealSyntheticCryptoBundle(buildLargeExpandedDependencyFixture({sha256:sha}));
 const context=addSyntheticAuditAuthorizationMetadata(b,{sha256:sha}),metadataScope=createRoleAclMetadataScope(context);
 const sourceRoleManifestBytes=b.files.get('role-and-acl-manifest.json').length;
 assert.ok(sourceRoleManifestBytes>=49882640);
 const v=extractExpandedRecoveryDependencies(b,{sha256:sha,baseInventory:inventoryAuthenticatedBundle(b),evidenceKind:'synthetic-offline',representation:'lossless-deflate-v1'}),encoded=encodeRecoveryInventory(v);
 try{const m=recoveryInventoryEncodingMetrics(encoded),d=decodeRecoveryInventory(encoded,{metadataScope});
 assert.ok(m.decodedBytes>32*MiB&&m.encodedBytes<=32*MiB);assert.deepEqual(d,v);
 assert.deepEqual(d.roleAndAclManifest,JSON.parse(b.files.get('role-and-acl-manifest.json')));
 assert.equal(d.artifactCommitments.find(a=>a.name==='role-and-acl-manifest.json').sha256,sha(b.files.get('role-and-acl-manifest.json')));
 assert.equal(d.roleAndAclManifest.securityIntervention.receiptSha256,context.roleAndAclManifest.securityIntervention.receiptSha256);
 const counts=verify44(d);assert.ok(counts.retained<44);
 assert.equal(d.sourceFieldCoverage.groups['history-financial-projections'].originalHistoryRows.valueMode,'SOURCE_ROW_LOCATORS_ONLY');
 process.stdout.write('# synthetic-large-inventory '+JSON.stringify({sourceRoleManifestBytes,...m,slots:44,...counts,rssBytes:process.memoryUsage().rss})+'\n');
 }finally{encoded.fill(0);for(const x of b.files.values())x.fill(0);for(const x of b.auxiliary.values())x.fill(0);}
});
test('deleting and mutating EACH44field rejects rather than counting names as completeness',()=>{
 const original=inventory();let count=0;
 for(const[g,fields]of Object.entries(SOURCE_READBACK_FIELDS))for(const f of fields){
  const a=structuredClone(original);delete a.sourceFieldCoverage.groups[g][f];assert.throws(()=>encodeRecoveryInventory(a),/source_field_retention_binding/);
  const b=structuredClone(original);b.sourceFieldCoverage.groups[g][f].sourceValueSha256='0'.repeat(64);
  assert.throws(()=>encodeRecoveryInventory(b),/source_field_retention_binding/);count++;
 }assert.equal(count,44);
});
test('missing plans/policies stay UNOBSERVED while retained locators remain source-only',()=>{
 const encoded=encodeRecoveryInventory(inventory());try{const v=decodeRecoveryInventory(encoded);
 for(const[g,f]of [['schema-dependencies','catalogCollisionPlan'],['sql-transaction-screen','reviewedTransformations'],
 ['sql-transaction-screen','triggerSuppressionPlan'],['sql-transaction-screen','fullConstraintValidationPlan'],
 ['external-effects','neutralizationPlan'],['external-effects','elevenKindCoverage'],
 ['canonical-reference-closure','nonForeignKeyConsumers'],['storage-policy-identities','dispositionPolicy'],
 ['storage-policy-identities','headerLimits'],['canonical-reference-closure','objectIdentityResolution']]){
 const e=v.sourceFieldCoverage.groups[g][f];assert.equal(e.status,'UNOBSERVED');assert.equal(e.sourceValueSha256,null);}
 assert.ok(v.holds.includes('SOURCE_FIELD_COVERAGE_INCOMPLETE'));
 }finally{encoded.fill(0);}
});
test('source mutation/locator substitution/false policy completion/rawlegacy/PASS cannot be hidden by encoding',()=>{
 for(const mutate of[v=>v.roleAndAclManifest.rolesAndMemberships.roles[0].name='changed',
 v=>v.sourceFieldCoverage.groups['artifact-provenance'].artifactSet.sourceLocators=[['holds']],
 v=>v.sourceFieldCoverage.completenessCertified=true,v=>v.inventoryRepresentation='raw-json-v2',v=>v.certified=true]){
 const v=inventory();mutate(v);assert.throws(()=>encodeRecoveryInventory(v));}
});
test('wrapper duplicates/noncanonicalJSON/UTF8/BOM/base64 ambiguity and extra fields are refused',()=>{
 const e=encodeRecoveryInventory(inventory()),v=JSON.parse(e);try{
 for(const bad of[Buffer.from(' '+e.toString()),Buffer.from(e.toString().slice(0,-1)+',"codec":"deflate-raw/base64"}'),
 Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),e]),Buffer.from([0xff]),bytes({...v,data:v.data+'\n'}),
 bytes({...v,data:v.data.slice(0,-1)}),bytes({...v,extra:true})]){assert.throws(()=>decodeRecoveryInventory(bad));bad.fill(0);}
 }finally{e.fill(0);}
});
test('single-stream consumed length rejects trailing,concatenation,truncation',()=>{
 const e=encodeRecoveryInventory(inventory()),v=JSON.parse(e),c=Buffer.from(v.data,'base64');try{
 for(const extra of[Buffer.from('trailing'),c]){const joined=Buffer.concat([c,extra]);
 const bad=bytes({...v,compressedBytes:joined.length,data:joined.toString('base64')});
 assert.throws(()=>decodeRecoveryInventory(bad),/single_deflate_stream_required/);joined.fill(0);bad.fill(0);}
 const cut=c.subarray(0,-1);assert.throws(()=>decodeRecoveryInventory(bytes({...v,compressedBytes:cut.length,data:cut.toString('base64')})));
 }finally{c.fill(0);e.fill(0);}
});
test('declared decoded limit checked beforeinflate; bomb engine bound and length/hash checks hold',()=>{
 const e=encodeRecoveryInventory(inventory()),v=JSON.parse(e);try{
 assert.throws(()=>decodeRecoveryInventory(bytes({...v,decodedBytes:MAX_DECODED_INVENTORY_BYTES+1})),/decoded_inventory_132MiB_limit/);
 const bomb=wrapRaw(Buffer.alloc(1025,32),{decodedBytes:1024});assert.throws(()=>decodeRecoveryInventory(bomb),x=>x.code==='ERR_BUFFER_TOO_LARGE');bomb.fill(0);
 assert.throws(()=>decodeRecoveryInventory(bytes({...v,decodedSha256:'0'.repeat(64)})),/decoded_inventory_commitment/);
 assert.throws(()=>decodeRecoveryInventory(bytes({...v,decodedBytes:v.decodedBytes+1})),/decoded_inventory_commitment/);
 }finally{e.fill(0);}
});
test('duplicate decoded keys/source mutation reject even with new valid transport hash',()=>{
 const v=inventory(),raw=canonical(v),dup=wrapRaw(Buffer.from(raw.slice(0,-1)+',"complete":false}'));
 assert.throws(()=>decodeRecoveryInventory(dup),/canonical_decoded_inventory/);dup.fill(0);
 v.schemaStatements[0].sql+=' -- changed';const bad=wrapRaw(bytes(v));assert.throws(()=>decodeRecoveryInventory(bad),/source_field_retention_binding/);bad.fill(0);
});
test('uncompressed secret screen is preserved before compression and afterdecode',()=>{
 const v=inventory();v.syntheticSecret={password:'synthetic-sensitive-value'};
 assert.throws(()=>encodeRecoveryInventory(v),/secret_content_detected/);const bad=wrapRaw(bytes(v));
 assert.throws(()=>decodeRecoveryInventory(bad),/secret_content_detected/);bad.fill(0);
});
test('large text token/URI/PEM/quoted-secret patterns preserve screening without regex stack exhaustion',()=>{
 for(const text of ['sk-test_'+'x'.repeat(20),'Bearer'+' '.repeat(70000)+'x'.repeat(16),
 'eyJ'+'x'.repeat(70000)+'.payload.signature','postgresql://user:'+'x'.repeat(70000)+'@host',
 'PASSWORD'+' '.repeat(70000)+"'x'",'{"api_key":'+' '.repeat(70000)+'"x"}',
 '-----BEGIN '+'R'.repeat(70000)+' PRIVATE KEY-----']){
 const v=inventory();v.syntheticText=text;assert.throws(()=>encodeRecoveryInventory(v),/secret_content_detected/);
 const encoded=wrapRaw(bytes(v));assert.throws(()=>decodeRecoveryInventory(encoded),/secret_content_detected/);encoded.fill(0);}
});
test('linear text screening matches the preserved policy on boundary and adversarial finite inputs',()=>{
 const prior=/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:sk|rk)[-_](?:live_|test_|proj-)?[A-Za-z0-9_-]{20,}|\bBearer\s+[A-Za-z0-9._~-]{16,}|\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@]+@|\bPASSWORD\s+'[^']+'|["'](?:api_key|client_secret|(?:encrypted_)?(?:access_token|refresh_token)|password|authorization)["']\s*[:=]\s*["'][^"']+["']/i;
 const cases=['-----BEGIN PRIVATE KEY-----','-----BEGIN RSA PRIVATE KEY-----','-----BEGIN  PRIVATE KEY-----','-----BEGIN   PRIVATE KEY-----',
 '-----begin rsa private key-----','sk_'+'x'.repeat(19),'sk_'+'x'.repeat(20),'abcsk_'+'x'.repeat(30),
 'sk-live_'+'x'.repeat(15),'Bearer\u2028'+'x'.repeat(16),'_Bearer '+'x'.repeat(16),
 'eyJ'+'x'.repeat(12)+'.a.b','eyJ'+'x'.repeat(11)+'.a.b','Xpostgres://u:p@h','postgres://u:@h',
 "PASSWORD 'x'","PASSWORD ''",'"authorization":{}','"encrypted_refresh_token":"x"',"'password': 'x\"",'plain safe text'];
 let state=0x23456789,alphabet='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-./:@\"\' \n';
 for(let n=0;n<1000;n++){let text='';for(let i=0;i<96;i++){state^=state<<13;state^=state>>>17;state^=state<<5;text+=alphabet[(state>>>0)%alphabet.length];}cases.push(text);}
 for(const text of cases){let rejected=false;try{screenRecoveryInventory({text});}catch{rejected=true;}assert.equal(rejected,prior.test(text));}
});
test('JSON silentlydropped/coerced values,accessors,cycles and sparse arrays are refused',()=>{
 for(const invalid of[undefined,()=>{},Symbol('x'),1n,NaN,Infinity,-0,[,1],new Date(),new Map()]){
 const v=inventory();v.invalid=invalid;assert.throws(()=>encodeRecoveryInventory(v));}
 const cycle=inventory();cycle.loop=cycle;assert.throws(()=>encodeRecoveryInventory(cycle),/inventory_symbol_or_cycle/);
 const accessor=inventory();Object.defineProperty(accessor,'getter',{enumerable:true,get(){throw new Error('getter must not execute');}});
 assert.throws(()=>encodeRecoveryInventory(accessor),/inventory_object_data/);
});
function structuralBoundary(target){
 const v=inventory(),acl=Array.from({length:32},(_,i)=>'fixture_grantee_'+i+'=arwdDxt/fixture_role'),entry={role:'fixture_role',namespace:100000,type:'r',acl};
 v.roleAndAclManifest.rolesAndMemberships.defaultAcls=[];v.boundaryTail='';v.sourceFieldCoverage=buildRecoverySourceFieldCoverage(v);
 const initial=measureRecoveryInventoryJson(v),per=Buffer.byteLength(canonical(entry))+1,count=Math.floor((target-initial)/per);
 v.roleAndAclManifest.rolesAndMemberships.defaultAcls=Array.from({length:count},(_,i)=>({...entry,namespace:100000+i}));
 v.sourceFieldCoverage=buildRecoverySourceFieldCoverage(v);const remainder=target-measureRecoveryInventoryJson(v);
 assert.ok(remainder>=0&&remainder<per+2);v.boundaryTail='x'.repeat(remainder);assert.equal(measureRecoveryInventoryJson(v),target);return v;
}
test('structural codec-only131/132MiBdecoded boundaries keep one aggregate32MiB wrapper',()=>{
 for(const target of[131*MiB,132*MiB]){const v=structuralBoundary(target),e=encodeRecoveryInventory(v);
 try{const m=recoveryInventoryEncodingMetrics(e),d=decodeRecoveryInventory(e);assert.equal(m.decodedBytes,target);
 assert.ok(m.encodedBytes<=32*MiB);assert.equal(measureRecoveryInventoryJson(d),target);verify44(d);
 process.stdout.write('# synthetic-codec-boundary '+JSON.stringify({...m,rssBytes:process.memoryUsage().rss})+'\n');
 }finally{e.fill(0);}}
 const large=inventory();large.overLimit='x'.repeat(MAX_DECODED_INVENTORY_BYTES);assert.throws(()=>encodeRecoveryInventory(large),/decoded_inventory_132MiB_limit/);
});
test('incompressible metadata HOLDs beforepublication without capincrease/splitting',()=>{
 const v=inventory(),random=Buffer.allocUnsafe(34*MiB),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let state=0x12345678;
 for(let i=0;i<random.length;i++){state^=state<<13;state^=state>>>17;state^=state<<5;random[i]=alphabet.charCodeAt(state&63);}
 v.syntheticIncompressible=random.toString('ascii');random.fill(0);assert.throws(()=>encodeRecoveryInventory(v),/encoded_inventory_32MiB_limit/);
});
