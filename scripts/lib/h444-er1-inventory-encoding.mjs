// Versioned DERIVED-metadata encoding only. H444DATA1 acquisition framing and
// its no-compression contract are unchanged. No IO, DPAPI, process or network.
// One complete encoded payload <=32MiB; expanded canonical JSON <=132MiB is a
// separate new representation resource bound, not a claim every source fits.
import {inventoryAssertions,markInventoryAssertion} from './h444-er1-inventory-rejection.mjs';
const assert=inventoryAssertions();
import {createHash} from 'node:crypto';
import {deflateRawSync,inflateRawSync} from 'node:zlib';
import {types} from 'node:util';
import {SOURCE_READBACK_FIELDS} from './h444-er1-authentic-executor-package.mjs';
import {createRoleAclMetadataMatcher,getRoleAclMetadataScope} from './h444-er1-audit-authorization-metadata.mjs';

export const RECOVERY_INVENTORY_ENCODING_SCHEMA='forge.h444-er1-derived-inventory-encoding.v1';
export const RECOVERY_INVENTORY_SCHEMA='forge.h444-er1-expanded-dependency-inventory.v2';
export const MAX_ENCODED_INVENTORY_BYTES=32*1024*1024;
export const MAX_DECODED_INVENTORY_BYTES=132*1024*1024;
const MAX_COMPRESSED_BYTES=Math.floor(MAX_ENCODED_INVENTORY_BYTES/4)*3;
const SLOT_SCHEMA='forge.h444-er1-source-field-retention.v1';
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const sha=v=>createHash('sha256').update(v).digest('hex');
const hash=v=>assert.match(v??'',/^[a-f0-9]{64}$/,'inventory_commitment');
const plain=v=>v&&Object.getPrototypeOf(v)===Object.prototype;
const keys=(v,list)=>assert.ok(plain(v)&&Object.keys(v).length===list.length&&Object.keys(v).sort().join('\0')===[...list].sort().join('\0'),'inventory_fields');
function stringBytes(v){
  let n=2;
  for(let i=0;i<v.length;i++){const c=v.charCodeAt(i);
    if(c===34||c===92||c===8||c===9||c===10||c===12||c===13)n+=2;
    else if(c<32)n+=6;
    else if(c<128)n++;
    else if(c<2048)n+=2;
    else if(c>=0xd800&&c<=0xdbff&&i+1<v.length&&v.charCodeAt(i+1)>=0xdc00&&v.charCodeAt(i+1)<=0xdfff){n+=4;i++;}
    else if(c>=0xd800&&c<=0xdfff)n+=6;
    else n+=3;
    if(n>MAX_DECODED_INVENTORY_BYTES)throw markInventoryAssertion(new Error('decoded_inventory_132MiB_limit'),'decoded_inventory_132MiB_limit');
  }
  return n;
}
// Count canonical bytes before allocating serialization. Reject JSON's silent
// dropping/coercion and accessor execution; aliases are allowed, cycles are not.
export function measureRecoveryInventoryJson(value){
  const active=new WeakSet(),work=[{value,leave:false}];let bytes=0;
  while(work.length){const item=work.pop(),v=item.value;
    if(item.leave){active.delete(v);continue;}
    if(v===null)bytes+=4;
    else if(typeof v==='string')bytes+=stringBytes(v);
    else if(typeof v==='boolean')bytes+=v?4:5;
    else if(typeof v==='number'){assert.ok(Number.isFinite(v)&&!Object.is(v,-0),'inventory_lossless_number');bytes+=JSON.stringify(v).length;}
    else {
      assert.ok(v&&typeof v==='object'&&(Array.isArray(v)||plain(v)),'inventory_plain_json_only');
      assert.ok(Object.getOwnPropertySymbols(v).length===0&&!active.has(v),'inventory_symbol_or_cycle');
      active.add(v);work.push({value:v,leave:true});
      const names=Object.getOwnPropertyNames(v);
      if(Array.isArray(v)){
        assert.ok(names.length===v.length+1&&names[names.length-1]==='length','inventory_dense_array');
        bytes+=2+Math.max(0,v.length-1);
        for(let i=v.length-1;i>=0;i--){const d=Object.getOwnPropertyDescriptor(v,String(i));
          assert.ok(d&&Object.hasOwn(d,'value')&&d.enumerable,'inventory_array_data');
          work.push({value:d.value,leave:false});}
      } else {
        bytes+=2+Math.max(0,names.length-1);
        for(const k of names){const d=Object.getOwnPropertyDescriptor(v,k);
          assert.ok(d&&Object.hasOwn(d,'value')&&d.enumerable,'inventory_object_data');
          bytes+=stringBytes(k)+1;work.push({value:d.value,leave:false});}
      }
    }
    assert.ok(bytes<=MAX_DECODED_INVENTORY_BYTES,'decoded_inventory_132MiB_limit');
  }
  return bytes;
}
// Preserve existing defense-in-depth screening BEFORE compression and after
// decode. This neither replaces authenticity nor claims arbitrary SQL is safe.
const whitespace=c=>c!==undefined&&/\s/.test(c);
const token=c=>c!==undefined&&/[a-z0-9_-]/i.test(c);
const bearerToken=c=>c!==undefined&&/[a-z0-9._~-]/i.test(c);
function skipSpace(t,i){while(i<t.length&&whitespace(t[i]))i++;return i;}
// Equivalent existence checks to the preserved patterns, with bounded-prefix
// candidates and linear delimiter scans. No unbounded regex backtracking stack.
function secretText(t){
  let m,re=/-----BEGIN /ig;
  while((m=re.exec(t))){const start=re.lastIndex;let end=start;
    while(end<t.length&&/[a-z ]/i.test(t[end]))end++;
    const prefix=end-start-11;
    if(t.slice(end-11,end).toUpperCase()==='PRIVATE KEY'&&t.slice(end,end+5)==='-----'
      &&(prefix===0||(prefix>=2&&t[end-12]===' ')))return true;
    re.lastIndex=Math.max(end,re.lastIndex);
  }
  re=/\b(?:sk|rk)[-_]/ig;
  while((m=re.exec(t))){let i=re.lastIndex,n=0;while(n<20&&token(t[i])){i++;n++;}if(n===20)return true;}
  re=/\bBearer/ig;
  while((m=re.exec(t))){const start=re.lastIndex,i=skipSpace(t,start);if(i===start)continue;
    let n=0;while(n<16&&bearerToken(t[i+n]))n++;if(n===16)return true;}
  re=/\beyJ[a-z0-9_-]{12}/ig;
  while((m=re.exec(t))){let end=re.lastIndex;while(token(t[end]))end++;
    if(t[end]==='.'){let next=end+1;while(token(t[next]))next++;
      if(next>end+1&&t[next]==='.'&&token(t[next+1]))return true;}
    re.lastIndex=Math.max(end,re.lastIndex);
  }
  re=/postgres(?:ql)?:\/\//ig;
  while((m=re.exec(t))){const user=re.lastIndex;let i=user;
    while(i<t.length&&!whitespace(t[i])&&![':', '@', '/'].includes(t[i]))i++;
    if(i===user||t[i]!==':')continue;const pass=++i;
    while(i<t.length&&!whitespace(t[i])&&t[i]!=='@')i++;
    if(i>pass&&t[i]==='@')return true;re.lastIndex=Math.max(i,re.lastIndex);
  }
  re=/\bPASSWORD/ig;
  while((m=re.exec(t))){const start=re.lastIndex,i=skipSpace(t,start);if(i===start||t[i]!=="'")continue;
    const end=t.indexOf("'",i+1);if(end>i+1)return true;}
  re=/["'](?:api_key|client_secret|(?:encrypted_)?(?:access_token|refresh_token)|password|authorization)["']/ig;
  while((m=re.exec(t))){let i=skipSpace(t,re.lastIndex);if(t[i]!==':'&&t[i]!=='=')continue;
    i=skipSpace(t,i+1);if(t[i]!=="'"&&t[i]!=='"')continue;const start=++i;
    while(i<t.length&&t[i]!=="'"&&t[i]!=='"')i++;
    if(i>start&&i<t.length)return true;re.lastIndex=Math.max(i,re.lastIndex);
  }
  return false;
}
export function screenRecoveryInventory(value){
  screenInventoryValue(value,null);
}
function screenInventoryValue(value,metadataMatcher){
  const work=[{v:value,path:[]}];
  while(work.length){const {v,path}=work.pop();
    if(Array.isArray(v)){if(metadataMatcher){for(let i=0;i<v.length;i++)work.push({v:v[i],path:path.concat(i)});}else{for(const item of v)work.push({v:item,path});}continue;}
    if(v&&typeof v==='object'){
      for(const [k,item]of Object.entries(v)){
        if(/^(?:encrypted_password|password|password_hash|confirmation_token|recovery_token|reauthentication_token|email_change_token_(?:new|current)|phone_change_token|raw_app_meta_data|raw_user_meta_data|(?:encrypted_)?(?:access_token|refresh_token)|client_secret|api_key|private_key|authorization)$/i.test(k))
          assert.ok(item===null||item===''||(metadataMatcher&&metadataMatcher(v,k,item,path.concat(k))),'secret_content_detected');
        work.push({v:item,path:metadataMatcher?path.concat(k):path});
      }continue;
    }
    if(typeof v==='string')assert.ok(!secretText(v),'secret_content_detected');
  }
}
function resolve(inventory,path){
  assert.ok(Array.isArray(path)&&path.length>0&&path.length<=16,'source_locator');
  let value=inventory;
  for(const part of path){
    assert.ok((typeof part==='string'&&part.length>0&&part.length<=512&&!['__proto__','prototype','constructor'].includes(part))
      ||(Number.isSafeInteger(part)&&part>=0),'source_locator_segment');
    assert.ok(value&&typeof value==='object'&&Object.hasOwn(value,part),'source_locator_missing');
    value=value[part];
  }
  return value;
}
const pathPresent=(v,p)=>{try{return resolve(v,p)!==undefined;}catch{return false;}};
const statementPaths=(v,re)=>(v.schemaStatements??[]).flatMap((s,i)=>re.test(s.sql)?[['schemaStatements',i]]:[]);
const projectionPaths=(v,names)=>(v.projectionRows??[]).flatMap((p,i)=>names.includes(p.name)?[['projectionRows',i]]:[]);
/** Every slot is retention evidence or explicitly UNOBSERVED. Source material,
 * lexical classification and row locators NEVER become a reviewed plan/policy. */
export function buildRecoverySourceFieldCoverage(inventory){
  const groups=Object.fromEntries(Object.entries(SOURCE_READBACK_FIELDS).map(([g,fields])=>[g,
    Object.fromEntries(fields.map(field=>[field,{status:'UNOBSERVED',valueMode:'NONE',
      sourceLocators:[],sourceValueSha256:null,reason:'REVIEWED_SOURCE_OR_PLAN_EVIDENCE_UNAVAILABLE'}]))]));
  function retain(g,f,paths,mode='RAW_SOURCE_VALUE',reason='SOURCE_MATERIAL_REQUIRES_INDEPENDENT_REVIEW'){
    const present=paths.filter(p=>pathPresent(inventory,p));
    if(!present.length)return;
    groups[g][f]={status:'SOURCE_MATERIAL_RETAINED_REQUIRES_REVIEW',valueMode:mode,
      sourceLocators:present,sourceValueSha256:sha(canonical(present.map(p=>resolve(inventory,p)))),reason};
  }
  const p=(...parts)=>[parts];
  retain('artifact-provenance','artifactSet',p('artifactCommitments'));
  retain('artifact-provenance','exportReceipt',p('exportReceipt'));
  retain('artifact-provenance','sourceObservation',p('sourceObservation'));
  retain('artifact-provenance','snapshotConsistency',p('snapshotConsistency'));
  retain('artifact-provenance','interventionBinding',[
    ['roleAndAclManifest','securityIntervention','receipt'],['roleAndAclManifest','securityIntervention','receiptSha256']]);
  retain('schema-dependencies','statementInventory',p('schemaStatements'),'LEXICAL_SOURCE_MATERIAL');
  retain('schema-dependencies','objectDefinitions',statementPaths(inventory,/\b(?:CREATE|ALTER)\s+(?:OR\s+REPLACE\s+)?(?:TABLE|TYPE|DOMAIN|VIEW|MATERIALIZED\s+VIEW|FUNCTION|PROCEDURE|SEQUENCE|SCHEMA|EXTENSION)\b/i),'LEXICAL_SOURCE_MATERIAL');
  retain('schema-dependencies','constraintDefinitions',statementPaths(inventory,/\b(?:CONSTRAINT|PRIMARY\s+KEY|FOREIGN\s+KEY|CHECK|UNIQUE)\b/i),'LEXICAL_SOURCE_MATERIAL');
  retain('schema-dependencies','triggerPolicies',statementPaths(inventory,/\b(?:TRIGGER|POLICY)\b/i),'LEXICAL_SOURCE_MATERIAL');
  retain('schema-dependencies','rlsAcl',statementPaths(inventory,/\b(?:GRANT|REVOKE|POLICY|ROW\s+LEVEL\s+SECURITY)\b/i),'LEXICAL_SOURCE_MATERIAL');
  for(const [f,path]of Object.entries({roleOptions:['rolesAndMemberships','roles'],memberships:['rolesAndMemberships','memberships'],
    defaultAcls:['rolesAndMemberships','defaultAcls'],sequenceState:['sequences','values']}))
    retain('roles-acls-sequences',f,[['roleAndAclManifest',...path]]);
  retain('roles-acls-sequences','ownershipGrants',statementPaths(inventory,/\b(?:GRANT|REVOKE|OWNER\s+TO)\b/i),'LEXICAL_SOURCE_MATERIAL');
  retain('roles-acls-sequences','temporaryPrincipalDisposition',p('roleAndAclManifest','temporaryPrincipalEvidence'),'PARTIAL_SOURCE_VALUE');
  retain('sql-transaction-screen','statementScreen',[['schemaStatements'],['unsupportedStatements'],['dataExceptions']],'LEXICAL_SOURCE_MATERIAL','LEXICAL_INVENTORY_IS_NOT_INDEPENDENT_SQL_REVIEW');
  retain('sql-transaction-screen','metacommandScreen',statementPaths(inventory,/^\s*\\(?:restrict|unrestrict)\b/),'LEXICAL_SOURCE_MATERIAL');
  retain('sql-transaction-screen','transactionScreen',p('unsupportedStatements'),'LEXICAL_SOURCE_MATERIAL','NO_COMPLETE_TRANSACTION_SAFETY_REVIEW');
  retain('history-financial-projections','originalHistoryRows',projectionPaths(inventory,['supabase_migrations.schema_migrations']),'SOURCE_ROW_LOCATORS_ONLY');
  retain('history-financial-projections','originalHistoryMembership',[
    ['sourceObservation','observation','versions'],['sourceObservation','observation','originalHistorySha256']]);
  retain('history-financial-projections','projectionRows',p('projectionRows'),'SOURCE_ROW_LOCATORS_ONLY');
  // No guessed financial-table set from table names: authentic source
  // classification/predecessor review remains UNOBSERVED.
  retain('external-effects','sourceCatalog',p('roleAndAclManifest','securityIntervention','catalog'),'PARTIAL_SOURCE_VALUE');
  retain('storage-policy-identities','preservedBodies',p('storage','bodyCommitments'));
  retain('storage-policy-identities','originalIdentities',p('storage','originalIdentities'));
  retain('storage-policy-identities','allMetadataRows',p('storage','storageMetadataRows'));
  retain('storage-policy-identities','bucketPolicy',projectionPaths(inventory,['storage.buckets']),'SOURCE_ROW_LOCATORS_ONLY');
  retain('canonical-reference-closure','foreignKeys',p('foreignKeys'),'PARTIAL_SOURCE_VALUE','RECOGNIZED_FOREIGN_KEYS_NOT_COMPLETE_REFERENCE_REVIEW');
  const declared=new Set((inventory.projectionRows??[]).map(v=>v.name));
  const canonicalNames=['tongs.workpiece_files','tongs.brand_asset_revisions','tongs.brand_profile_revisions','tongs.workspaces','tongs.episodes'];
  retain('canonical-reference-closure','assetTenantMapping',canonicalNames.filter(n=>declared.has(n)).map(n=>['canonicalReferences',n]),'PARTIAL_SOURCE_VALUE');
  retain('canonical-reference-closure','brandInspectionAuthority',
    ['tongs.brand_asset_revisions','tongs.brand_profile_revisions'].filter(n=>declared.has(n)).map(n=>['canonicalReferences',n]),'PARTIAL_SOURCE_VALUE','HISTORICAL_SOURCE_ONLY_NOT_TARGET_INSPECTION_AUTHORITY');
  return {schema:SLOT_SCHEMA,groups,requiredGroupCount:8,requiredFieldCount:44,
    completenessCertified:false,allSourceValuesRetained:false,originalProjectionSourceRequired:true};
}
function validateInventory(value){
  assert.ok(plain(value)&&value.schema===RECOVERY_INVENTORY_SCHEMA,'expanded_inventory_schema');
  assert.ok(value.inventoryRepresentation==='lossless-deflate-v1','versioned_inventory_representation');
  for(const k of ['complete','restored','certified','executionAuthorized'])assert.ok(value[k]===false,'inventory_authority_closed');
  assert.ok(Array.isArray(value.holds)&&value.holds.every(v=>typeof v==='string')&&value.holds.includes('SOURCE_FIELD_COVERAGE_REQUIRES_REVIEW'),'source_review_hold_required');
  assert.ok(sha(canonical(value.sourceFieldCoverage))===sha(canonical(buildRecoverySourceFieldCoverage(value))),'source_field_retention_binding');
}
function wrapper(bytes){
  assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=MAX_ENCODED_INVENTORY_BYTES,'encoded_inventory_32MiB_limit');
  const text=decoder.decode(bytes),v=JSON.parse(text);
  keys(v,['schema','codec','decodedSchema','decodedBytes','decodedSha256','compressedBytes','data']);
  assert.ok(canonical(v)===text,'canonical_encoding_wrapper');
  assert.ok(v.schema===RECOVERY_INVENTORY_ENCODING_SCHEMA&&v.codec==='deflate-raw/base64'
    &&v.decodedSchema===RECOVERY_INVENTORY_SCHEMA,'inventory_encoding_schema');
  assert.ok(Number.isSafeInteger(v.decodedBytes)&&v.decodedBytes>0&&v.decodedBytes<=MAX_DECODED_INVENTORY_BYTES,'decoded_inventory_132MiB_limit');
  assert.ok(Number.isSafeInteger(v.compressedBytes)&&v.compressedBytes>0&&v.compressedBytes<=MAX_COMPRESSED_BYTES,'compressed_inventory_limit');
  hash(v.decodedSha256);assert.ok(typeof v.data==='string'&&v.data.length===4*Math.ceil(v.compressedBytes/3),'inventory_base64_length');
  return v;
}
export function recoveryInventoryEncodingMetrics(bytes){
  const v=wrapper(bytes);return {encodedBytes:bytes.length,compressedBytes:v.compressedBytes,decodedBytes:v.decodedBytes,
    contentVerified:false}; // sizes only; never a new runtime public-result field
}
function inflateBounded(compressed,limit){
  const result=inflateRawSync(compressed,{info:true,maxOutputLength:limit,chunkSize:65536});
  // Pinned Node20.20.0 lib/zlib.js processChunkSync assigns bytesWritten from
  // inputRead. Reject trailing bytes/second streams, rather than ignoring them.
  if(result.engine.bytesWritten!==compressed.length){result.buffer.fill(0);throw markInventoryAssertion(new Error('single_deflate_stream_required'),'single_deflate_stream_required');}
  return result.buffer;
}
export function encodeRecoveryInventory(value){
  let raw,compressed,roundtrip,encoded,released=false;
  try{
    const size=measureRecoveryInventoryJson(value);validateInventory(value);
    const metadataScope=getRoleAclMetadataScope(value);
    screenInventoryValue(value,metadataScope?createRoleAclMetadataMatcher(value,metadataScope,'CODEC_ENCODE'):null);
    const text=canonical(value);assert.ok(Buffer.byteLength(text)===size,'lossless_inventory_measurement');raw=Buffer.from(text);
    try{compressed=deflateRawSync(raw,{level:9,windowBits:15,memLevel:8,chunkSize:65536,maxOutputLength:MAX_COMPRESSED_BYTES});}
    catch(e){if(e?.code==='ERR_BUFFER_TOO_LARGE')throw markInventoryAssertion(new Error('encoded_inventory_32MiB_limit'),'encoded_inventory_32MiB_limit');throw e;}
    roundtrip=inflateBounded(compressed,size);
    assert.ok(roundtrip.length===size&&roundtrip.equals(raw),'lossless_inventory_roundtrip');
    encoded=Buffer.from(canonical({schema:RECOVERY_INVENTORY_ENCODING_SCHEMA,codec:'deflate-raw/base64',
      decodedSchema:value.schema,decodedBytes:size,decodedSha256:sha(raw),compressedBytes:compressed.length,data:compressed.toString('base64')}));
    assert.ok(encoded.length<=MAX_ENCODED_INVENTORY_BYTES,'encoded_inventory_32MiB_limit');released=true;return encoded;
  } finally {raw?.fill(0);compressed?.fill(0);roundtrip?.fill(0);if(!released)encoded?.fill(0);}
}
export function decodeRecoveryInventory(bytes,options={}){
  let compressed,raw;
  try{
    assert.ok(options&&!types.isProxy(options)&&plain(options)&&Object.getOwnPropertySymbols(options).length===0,'inventory_fields');
    const optionNames=Object.getOwnPropertyNames(options);assert.ok(optionNames.length<=1&&optionNames.every(k=>k==='metadataScope'),'inventory_fields');
    let metadataScope=null;
    if(optionNames.length){const d=Object.getOwnPropertyDescriptor(options,'metadataScope');assert.ok(d?.enumerable&&Object.hasOwn(d,'value'),'inventory_object_data');metadataScope=d.value;}
    const v=wrapper(bytes);compressed=Buffer.from(v.data,'base64');
    assert.ok(compressed.length===v.compressedBytes&&compressed.toString('base64')===v.data,'canonical_inventory_base64');
    raw=inflateBounded(compressed,v.decodedBytes);
    assert.ok(raw.length===v.decodedBytes&&sha(raw)===v.decodedSha256,'decoded_inventory_commitment');
    const text=decoder.decode(raw),value=JSON.parse(text),size=measureRecoveryInventoryJson(value);
    assert.ok(size===raw.length&&sha(canonical(value))===v.decodedSha256,'canonical_decoded_inventory');
    validateInventory(value);screenInventoryValue(value,metadataScope!==null&&metadataScope!==undefined?createRoleAclMetadataMatcher(value,metadataScope,'CODEC_DECODE'):null);return value;
  } finally {compressed?.fill(0);raw?.fill(0);}
}
