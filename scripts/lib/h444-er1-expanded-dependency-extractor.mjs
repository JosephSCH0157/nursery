// Pure expanded dependency preparation. No IO, decryption, processes,
// network, publisher or execution authority. The caller supplies only an
// independently reviewed synchronous SHA-256 byte-commitment function.
import {inventoryAssertions,rejectSecretScreenContent,SECRET_DIAGNOSTIC_MEMBERS} from './h444-er1-inventory-rejection.mjs';
const assert=inventoryAssertions();
import {buildRecoverySourceFieldCoverage,measureRecoveryInventoryJson,MAX_DECODED_INVENTORY_BYTES} from './h444-er1-inventory-encoding.mjs';
import {parseH444ProjectionInsert} from './h444-er1-projection-sql.mjs';
import {createRoleAclMetadataScope,createRoleAclMetadataMatcher,registerExtractedRoleAclMetadataInventory} from './h444-er1-audit-authorization-metadata.mjs';
export const EXPANDED_DEPENDENCY_SCHEMA = 'forge.h444-er1-expanded-dependency-inventory.v2';
export const EXPANDED_METADATA_LIMIT = 32 * 1024 * 1024;
const LOGICAL_LIMIT = 128 * 1024 * 1024, PACKED_LIMIT = LOGICAL_LIMIT + 4 * 1024 * 1024;
const REQUIRED = ['schema.sql','supabase-migrations-schema.sql','data.sql',
  'supabase-migrations-data.sql','role-and-acl-manifest.json','snapshot-consistency.json'];
const DISPOSITIONS = ['storage_quarantine_observations','storage_quarantine_authorizations',
  'storage_quarantine_objects','storage_quarantine_deletions','storage_historical_observations',
  'storage_historical_approvals','storage_historical_objects','storage_historical_retirements',
  'storage_historical_revocations'].map(n=>'tongs.'+n);
const EXTERNAL_KINDS = ['background-workers','cron-jobs','database-triggers','database-webhooks',
  'edge-functions','event-triggers','extensions','foreign-servers','foreign-user-mappings',
  'outbound-routines','provider-webhooks'];
const decoder = new TextDecoder('utf-8',{fatal:true});
const parse = bytes => JSON.parse(decoder.decode(bytes));
const object = (v,n) => assert.ok(v && Object.getPrototypeOf(v)===Object.prototype,n);
const hash = (v,n) => assert.match(v??'',/^[a-f0-9]{64}$/,n);
const json = v => Buffer.from(JSON.stringify(v));
// Match storage-h444-exporter.mjs canonical() and storage-h444-output.mjs pack()
// exactly; this measures framing without constructing or encrypting a container.
const canonical = value => JSON.stringify(value, (_,v) => v && typeof v==='object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
// Equivalent prefix stripping without a repeated-regex alternative per
// whitespace character: bounded large source SQL must not exhaust V8's stack.
export function stripDependencySqlPrefix(s) {
  assert.equal(typeof s,'string','SQL_text_required');
  assert.ok(s.length<=LOGICAL_LIMIT,'bounded_SQL_text');
  let offset=0;
  while(offset<s.length){
    const rest=s.slice(offset),trimmed=rest.trimStart();offset+=rest.length-trimmed.length;
    if(s.startsWith('--',offset)){const end=s.indexOf('\n',offset+2);offset=end<0?s.length:end+1;continue;}
    if(s.startsWith('/*',offset)){const end=s.indexOf('*/',offset+2);if(end<0)break;offset=end+2;continue;}
    break;
  }
  return s.slice(offset).trim();
}
const front=stripDependencySqlPrefix;
// Same defense-in-depth scope as the preserved secret screen, without importing
// its IO-bearing exporter dependency. This does not prove arbitrary SQL safe.
// The union of these unchanged, non-global alternatives is the former regex.
// Fixed family priority selects diagnostics only; it changes no acceptance.
const SECRET_LEXICAL_RULES=Object.freeze([
  ['PRIVATE_KEY_PEM',/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/i],
  ['PROVIDER_KEY_TOKEN',/\b(?:sk|rk)[-_](?:live_|test_|proj-)?[A-Za-z0-9_-]{20,}/i],
  ['BEARER_TOKEN',/\bBearer\s+[A-Za-z0-9._~-]{16,}/i],
  ['JWT_TOKEN',/\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/i],
  ['POSTGRES_CREDENTIAL_URI',/postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@]+@/i],
  ['SQL_PASSWORD_LITERAL',/\bPASSWORD\s+'[^']+'/i],
  ['QUOTED_SECRET_ASSIGNMENT',/["'](?:api_key|client_secret|(?:encrypted_)?(?:access_token|refresh_token)|password|authorization)["']\s*[:=]\s*["'][^"']+["']/i],
].map(Object.freeze));
export function screenExpandedDependencySecret(v,member) {
  assert.ok(SECRET_DIAGNOSTIC_MEMBERS.includes(member),'closed_secret_member_callsite');
  screenExpandedValue(v,member,null,[]);
}
function screenExpandedValue(v,member,metadataMatcher,path) {
  if (Array.isArray(v)) {if(metadataMatcher){for(let i=0;i<v.length;i++)screenExpandedValue(v[i],member,metadataMatcher,path.concat(i));}else{for(const item of v)screenExpandedValue(item,member,null,path);}return;}
  if(v&&typeof v==='object'&&!Buffer.isBuffer(v)){
    for(const [k,item]of Object.entries(v)){
      if(/^(?:encrypted_password|password|password_hash|confirmation_token|recovery_token|reauthentication_token|email_change_token_(?:new|current)|phone_change_token|raw_app_meta_data|raw_user_meta_data|(?:encrypted_)?(?:access_token|refresh_token)|client_secret|api_key|private_key|authorization)$/i.test(k))
        if(!(item===null||item==='')&&!(metadataMatcher&&metadataMatcher(v,k,item,path.concat(k))))rejectSecretScreenContent('SENSITIVE_FIELD_VALUE',member,item);
      screenExpandedValue(item,member,metadataMatcher,metadataMatcher?path.concat(k):path);
    }return;
  }
  const t=Buffer.isBuffer(v)?decoder.decode(v):typeof v==='string'?v:'';
  for(const[rule,pattern]of SECRET_LEXICAL_RULES)if(pattern.test(t))rejectSecretScreenContent(rule,member,v);
}
const screen=screenExpandedDependencySecret;
const LOGICAL_SECRET_CONTEXTS=Object.freeze({
  'schema.sql':'LOGICAL_SCHEMA_SQL','supabase-migrations-schema.sql':'LOGICAL_MIGRATIONS_SCHEMA_SQL',
  'data.sql':'LOGICAL_DATA_SQL','supabase-migrations-data.sql':'LOGICAL_MIGRATIONS_DATA_SQL',
  'role-and-acl-manifest.json':'LOGICAL_ROLE_ACL_JSON','snapshot-consistency.json':'LOGICAL_SNAPSHOT_JSON',
});
/** Lexical separation only; routine bodies stay opaque and require review.
 * Derived from the preserved F94 scanner; F94 is not imported or modified. */
export function splitExpandedDependencySql(bytes) {
  assert.ok(Buffer.isBuffer(bytes)&&bytes.length<=LOGICAL_LIMIT,'bounded_SQL_bytes');
  const s=decoder.decode(bytes),out=[];let start=0,i=0,state='plain',tag='',depth=0,escape=false;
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
    if(c==='\\'&&(i===0||s[i-1]==='\n')){const end=s.indexOf('\n',i),stop=end<0?s.length:end;const directive=s.slice(i,stop);
      assert.match(directive,/^\\(?:unrestrict|restrict) [a-zA-Z0-9]+\s*$/,'unsupported_SQL_metacommand');
      const prefix=s.slice(start,i);if(prefix){if(!prefix.trim()&&out.length)out[out.length-1]+=prefix;else out.push(prefix);}
      i=stop+(end<0?0:1);out.push(s.slice(start+prefix.length,i));start=i;continue;}
    if(c===';'){out.push(s.slice(start,i+1));start=++i;continue;}i++;
  }
  assert.ok(['plain','line'].includes(state),'unterminated_SQL_token');
  const suffix=s.slice(start);if(suffix){if(!suffix.trim()&&out.length)out[out.length-1]+=suffix;else out.push(suffix);}return out;
}
function statementKind(s) {
  if(/^\\(?:unrestrict|restrict) [a-zA-Z0-9]+\s*$/.test(s))return 'original-restrict-metacommand';
  if(/^(?:BEGIN|START\s+TRANSACTION|COMMIT|END\b|ROLLBACK|ABORT|SAVEPOINT|RELEASE|PREPARE\s+TRANSACTION|VACUUM|CREATE\s+DATABASE|ALTER\s+SYSTEM|SET\s+(?:(?:LOCAL|SESSION)\s+)?(?:ROLE|SESSION\s+AUTHORIZATION|session_replication_role))\b/i.test(s))return 'forbidden-control';
  if(/^CREATE (?:OR REPLACE )?(?:FUNCTION|PROCEDURE)\b/i.test(s))return 'routine-definition';
  if(/^(?:DO|CALL|COPY)\b/i.test(s))return 'unsupported-executable-form';
  if(/^(?:CREATE|ALTER|COMMENT ON|GRANT|REVOKE|SECURITY LABEL)\b/i.test(s))return 'schema-definition-requires-review';
  if(/^SET\b/i.test(s)||/^SELECT pg_catalog\.set_config\(/i.test(s))return 'session-setting-requires-review';
  return 'unsupported-statement';
}
/** Exact, pure H444DATA1 size accounting; no packing, encryption or publication.
 * Authentication and member-content validation remain the reviewed caller's job. */
export function measureExpandedContainerFraming(bundle,{sha256}={}) {
  assert.equal(typeof sha256,'function','reviewed_hash_only_adapter_required');
  const commit=bytes=>{assert.ok(Buffer.isBuffer(bytes));const value=sha256(bytes);hash(value,'byte_commitment');return value;};
  assert.ok(bundle?.files instanceof Map&&bundle.auxiliary instanceof Map,'container_member_maps');
  assert.deepEqual([...bundle.files.keys()].sort(),[...REQUIRED].sort(),'six_logical_artifacts');
  const logicalBytes=[...bundle.files.values()].reduce((sum,bytes)=>{assert.ok(Buffer.isBuffer(bytes));return sum+bytes.length;},0);
  assert.ok(logicalBytes<=LOGICAL_LIMIT,'logical_input_limit');
  assert.ok(Buffer.isBuffer(bundle.sourceObservationBytes),'source_observation_bytes');
  const receipt=bundle.receipt;object(receipt,'export_receipt_required');
  const members=new Map([...bundle.files,...bundle.auxiliary,
    ['source-observation.json',bundle.sourceObservationBytes],['export-receipt.json',Buffer.from(canonical(receipt))]]);
  assert.equal(members.size,bundle.files.size+bundle.auxiliary.size+2,'container_member_collision');
  const memberNames=[...members.keys()].sort(),header=Buffer.from(canonical({members:memberNames.map(name=>{
    const bytes=members.get(name);assert.ok(bytes.length>0,'container_member_size');
    return {name,length:bytes.length,sha256:commit(bytes)};
  })}));
  assert.ok(header.length>0&&header.length<=131072,'container_header');
  const packedBytes=9+4+header.length+[...members.values()].reduce((sum,bytes)=>sum+bytes.length,0);
  assert.ok(packedBytes<=PACKED_LIMIT,'container_size');
  return {format:'H444DATA1',magicBytes:9,lengthBytes:4,headerBytes:header.length,
    memberCount:members.size,packedBytes,logicalArtifactBytes:logicalBytes};
}
/** The bundle must ALREADY be authenticated by the separately reviewed caller.
 * This extractor cannot authenticate the envelope or approve its own evidence.
 * Retained SQL/rows are confidential; no returned value is public-output-safe. */
export function extractExpandedRecoveryDependencies(bundle,{sha256,baseInventory=null,evidenceKind='accepted-read-only',representation='raw-json-v2'}={}) {
  assert.ok(['accepted-read-only','synthetic-offline'].includes(evidenceKind),'inventory_evidence_kind');
  assert.ok(['raw-json-v2','lossless-deflate-v1'].includes(representation),'inventory_representation');
  const compressedProfile=representation==='lossless-deflate-v1';
  const constructionLimit=compressedProfile?MAX_DECODED_INVENTORY_BYTES:EXPANDED_METADATA_LIMIT;
  const constructionError=compressedProfile?'decoded_inventory_132MiB_limit':'metadata_32MiB_limit';
  assert.equal(typeof sha256,'function','reviewed_hash_only_adapter_required');
  const commit = bytes => {assert.ok(Buffer.isBuffer(bytes));const result=sha256(bytes);hash(result,'byte_commitment');return result;};
  assert.ok(bundle?.files instanceof Map,'authenticated_bundle_files');
  assert.deepEqual([...bundle.files.keys()].sort(),[...REQUIRED].sort(),'six_logical_artifacts');
  assert.ok(bundle.auxiliary instanceof Map,'preserved_auxiliary_required');
  assert.equal(bundle.auxiliary.size,478,'preserved_auxiliary_members');
  let logicalBytes=0,accounted=0;
  const account = value => {accounted+=Buffer.byteLength(JSON.stringify(value));assert.ok(accounted<=constructionLimit,constructionError);return value;};
  for(const [name,b]of bundle.files){assert.ok(Buffer.isBuffer(b)&&b.length>0,'logical_artifact_bytes');logicalBytes+=b.length;screen(b,LOGICAL_SECRET_CONTEXTS[name]);}
  assert.ok(logicalBytes<=LOGICAL_LIMIT,'logical_input_limit');
  assert.ok(Buffer.isBuffer(bundle.sourceObservationBytes),'source_observation_bytes');
  screen(bundle.sourceObservationBytes,'SOURCE_OBSERVATION_BYTES');
  for(const [name,b]of bundle.auxiliary){assert.equal(typeof name,'string');assert.ok(Buffer.isBuffer(b),'auxiliary_bytes');}
  const receipt=bundle.receipt;object(receipt,'export_receipt_required');
  const inputFraming=measureExpandedContainerFraming(bundle,{sha256});
  if(evidenceKind==='synthetic-offline'){
    assert.equal(receipt.schema,'forge.h444-synthetic-export-receipt.v1','synthetic_export_receipt_required');
    assert.equal(receipt.evidenceKind,'synthetic-offline');assert.equal(receipt.sourceProject,'syntheticfixtureonly','synthetic_project_required');
    assert.equal(receipt.acquisitionApproved,false);assert.equal(receipt.confidentialityVerified,false);
  }else assert.equal(receipt.schema,'forge.storage-h444-logical-export-receipt.v1','logical_export_receipt_required');
  assert.ok(Array.isArray(receipt.artifacts),'receipt_artifacts_required');
  assert.deepEqual(receipt.artifacts.map(a=>a.name).sort(),[...REQUIRED].sort(),'receipt_artifact_membership');
  const artifactCommitments=[...bundle.files].map(([name,b])=>{
    const sha=commit(b),a=receipt.artifacts.find(a=>a.name===name);
    assert.equal(a.sha256,sha,'artifact_receipt_hash');assert.equal(a.sizeBytes,b.length,'artifact_receipt_size');
    return account({name,bytes:b.length,sha256:sha});
  });
  assert.equal(commit(bundle.sourceObservationBytes),receipt.sourceObservationSha256,'source_observation_commitment');
  const sourceObservation=parse(bundle.sourceObservationBytes),snapshotConsistency=parse(bundle.files.get('snapshot-consistency.json'));
  object(sourceObservation,'source_observation');object(snapshotConsistency,'snapshot_consistency');
  if(evidenceKind==='synthetic-offline'){
    assert.equal(sourceObservation.sourceProject,'syntheticfixtureonly','synthetic_source_project_required');
    assert.equal(sourceObservation.observation?.provenance?.evidenceKind,'synthetic-offline','synthetic_source_provenance_required');
  }
  assert.equal(sourceObservation.snapshotId,receipt.snapshotId,'source_snapshot_binding');
  assert.equal(snapshotConsistency.snapshotId,receipt.snapshotId,'proof_snapshot_binding');
  assert.equal(snapshotConsistency.sourceObservationSha256,receipt.sourceObservationSha256,'proof_source_binding');
  assert.equal(commit(bundle.files.get('snapshot-consistency.json')),receipt.consistencyProofSha256,'consistency_commitment');
  screen(receipt,'EXPORT_RECEIPT');screen(sourceObservation,'SOURCE_OBSERVATION_OBJECT');screen(snapshotConsistency,'SNAPSHOT_CONSISTENCY_OBJECT');
  account(receipt);account(sourceObservation);account(snapshotConsistency);
  const roleAndAclManifest=parse(bundle.files.get('role-and-acl-manifest.json'));object(roleAndAclManifest,'role_acl_manifest');
  assert.equal(roleAndAclManifest.snapshotId,receipt.snapshotId,'role_snapshot_binding');
  assert.ok(Array.isArray(roleAndAclManifest.rolesAndMemberships?.roles),'role_options_required');
  assert.ok(Object.hasOwn(roleAndAclManifest.rolesAndMemberships,'memberships')&&Object.hasOwn(roleAndAclManifest.rolesAndMemberships,'defaultAcls'),'role_acl_fields');
  assert.ok(Array.isArray(roleAndAclManifest.sequences?.values),'sequence_observations_required');
  assert.equal(roleAndAclManifest.sequences.consistency,'NON_MVCC_OBSERVATIONS_ONLY','sequence_non_mvcc_provenance');
  let metadataScope=null;
  if(Object.hasOwn(roleAndAclManifest,'securityIntervention')){
    const acquisitionApprovalBytes=bundle.auxiliary.get('acquisition-approval.json'),approval=parse(acquisitionApprovalBytes);
    try{metadataScope=createRoleAclMetadataScope({acquisitionApprovalBytes,
      expectedSource:{sourceProject:approval.sourceProject,candidate:approval.candidate,exporterSha256:sourceObservation.observation?.provenance?.exporterSha256},
      roleAndAclManifest,exportReceipt:receipt,sourceObservation});}
    catch(error){screen(roleAndAclManifest,'ROLE_ACL_OBJECT');throw error;}
  }
  screenExpandedValue(roleAndAclManifest,'ROLE_ACL_OBJECT',metadataScope?createRoleAclMetadataMatcher(roleAndAclManifest,metadataScope,'EXTRACT_ROLE'):null,[]);account(roleAndAclManifest);
  const projections=roleAndAclManifest.relationPrivileges;
  assert.ok(Array.isArray(projections)&&projections.length>0,'projection_allowlist_required');
  const rows=new Map(),declarations=new Map();
  for(const p of projections){assert.match(p.name??'',/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/,'projection_name');
    assert.ok(!declarations.has(p.name),'duplicate_projection');assert.ok(Array.isArray(p.columns)&&p.columns.length>0,'projection_columns');
    assert.equal(new Set(p.columns).size,p.columns.length,'duplicate_column');
    for(const c of p.columns)assert.match(c,/^[a-z_][a-z0-9_]*$/,'column_name');
    declarations.set(p.name,p);rows.set(p.name,[]);}
  if(baseInventory!==null){object(baseInventory,'base_inventory');assert.equal(baseInventory.schema,'forge.h444-er1-confidential-dependency-inventory.v1','base_inventory_schema');assert.equal(baseInventory.sourceSnapshotId,receipt.snapshotId,'base_inventory_snapshot');assert.ok(Buffer.byteLength(JSON.stringify(baseInventory))<=constructionLimit,constructionError);}
  const holds=new Set([...(baseInventory?.holds??[]),'SQL_DEFINITIONS_REQUIRE_INDEPENDENT_COMPLETENESS_REVIEW','SOURCE_POLICY_REQUIRES_NATIVE_VALIDATION',
    'EXTERNAL_EFFECT_COVERAGE_REQUIRES_INDEPENDENT_REVIEW','CANONICAL_REFERENCE_CLOSURE_REQUIRES_REVIEW']);
  const schemaStatements=[],unsupportedStatements=[];
  for(const artifact of ['schema.sql','supabase-migrations-schema.sql']){
    let ordinal=0;for(const raw of splitExpandedDependencySql(bundle.files.get(artifact))){
      const s=front(raw),kind=s?statementKind(s):'whitespace-comment-scaffold',sha=commit(Buffer.from(raw));
      const entry=account({artifact,ordinal:ordinal++,kind,sha256:sha,sql:raw});schemaStatements.push(entry);
      if(kind.startsWith('unsupported')||kind==='forbidden-control'){
        holds.add('UNSUPPORTED_OR_FORBIDDEN_SCHEMA_FORM');unsupportedStatements.push({artifact,ordinal:entry.ordinal,sha256:sha,kind});
      }
    }
  }
  const storageMetadataRows=[],dataExceptions=[];
  for(const artifact of ['data.sql','supabase-migrations-data.sql']){
    let ordinal=0;for(const raw of splitExpandedDependencySql(bundle.files.get(artifact))){
      const current=ordinal++,s=front(raw);if(!s||/^SET standard_conforming_strings = on;$/i.test(s))continue;
      const projection=parseH444ProjectionInsert(s);
      if(!projection){
        holds.add('UNSUPPORTED_DATA_PROJECTION_FORM');dataExceptions.push(account({artifact,ordinal:current,sha256:commit(Buffer.from(raw)),sql:raw}));continue;
      }
      const {table,columns:cols,rawJson}=projection,value=JSON.parse(rawJson);
      object(value,'projection_row');screen(value,'PROJECTION_ROW');
      assert.ok(declarations.has(table),'undeclared_data_projection');
      assert.deepEqual(cols,declarations.get(table).columns,'declared_projection_column_order');
      assert.deepEqual(Object.keys(value).sort(),[...cols].sort(),'projection_column_set');
      const entries=rows.get(table);assert.ok(entries.length<100000,'rows_per_projection_limit');
      entries.push(account({artifact,ordinal:current,sourceArtifactSha256:artifactCommitments.find(a=>a.name===artifact).sha256,
        statementSha256:commit(Buffer.from(raw)),rawJsonSha256:commit(Buffer.from(rawJson))}));
      if(table==='storage.objects')storageMetadataRows.push(account(value));
    }
  }
  const projectionRows=[...declarations].map(([name,p])=>{
    const rowCommitments=rows.get(name),rawRowsSha256=commit(json(rowCommitments.map(r=>r.rawJsonSha256)));
    return {name,columns:[...p.columns],rowsParsed:rowCommitments.length,rawRowsSha256,rowCommitments,
      rowStorage:'COMMITMENTS_ONLY_ORIGINAL_SOURCE_REQUIRED',
      locatorFormat:'artifact + zero-based splitExpandedDependencySql ordinal + artifact/statement/raw-JSON SHA256',
      postgresSemanticEqualityCertified:false};
  });
  const referenceCommitments=projectionRows.map(p=>({table:p.name,rowsParsed:p.rowsParsed,rawRowsSha256:p.rawRowsSha256}));
  const dispositionCommitments=DISPOSITIONS.map(table=>{
    const p=projectionRows.find(p=>p.name===table);
    if(!p)holds.add('SOURCE_DISPOSITION_PROJECTION_UNAVAILABLE');
    return {table,projectionDeclared:!!p,rowsParsed:p?.rowsParsed??null,rawRowsSha256:p?.rawRowsSha256??null,policyCertified:false};
  });
  const requiredAux=['acquisition-approval.json','storage-byte-receipts.json','storage-snapshot-identities.json'];
  for(const name of requiredAux)assert.ok(Buffer.isBuffer(bundle.auxiliary.get(name)),'required_auxiliary_metadata');
  const identities=parse(bundle.auxiliary.get('storage-snapshot-identities.json'));
  const bodyReceipts=parse(bundle.auxiliary.get('storage-byte-receipts.json'));
  const acquisitionApproval=parse(bundle.auxiliary.get('acquisition-approval.json'));
  object(identities,'storage_identities');assert.equal(identities.snapshotId,receipt.snapshotId,'body_snapshot_binding');
  const approvalSha256=commit(bundle.auxiliary.get('acquisition-approval.json'));
  assert.equal(identities.approvalSha256,approvalSha256,'body_approval_binding');
  assert.equal(sourceObservation.observation?.provenance?.acquisitionApprovalSha256,approvalSha256,'source_approval_binding');
  assert.equal(acquisitionApproval.bodyReceiptsSha256,commit(bundle.auxiliary.get('storage-byte-receipts.json')),'body_receipt_commitment');
  assert.ok(Array.isArray(identities.objects)&&identities.objects.length===475,'original_identity_count');
  assert.ok(Array.isArray(bodyReceipts)&&bodyReceipts.length===475,'preserved_body_count');
  const objectMap=new Map();for(const o of identities.objects){assert.ok(!objectMap.has(o.id),'duplicate_object_identity');objectMap.set(o.id,o);}
  const seen=new Set(),bodyCommitments=[];let bodyBytes=0;
  for(const r of bodyReceipts){
    assert.match(r.object_id??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,'body_object_id');
    assert.ok(!seen.has(r.object_id),'duplicate_body_receipt');seen.add(r.object_id);
    const original=objectMap.get(r.object_id),member='storage/'+r.object_id+'.bin',body=bundle.auxiliary.get(member);
    assert.ok(original&&Buffer.isBuffer(body),'preserved_body_member');
    assert.equal(original.name,r.path,'body_path_identity');assert.equal(original.version,r.version,'body_version_identity');
    assert.ok(Number.isSafeInteger(r.bytes)&&r.bytes>0&&r.bytes<=65536,'preserved_body_size');
    assert.equal(body.length,r.bytes,'body_bytes');assert.equal(Number(original.metadata?.size),r.bytes,'metadata_body_size');
    hash(r.sha256,'source_body_sha256');assert.equal(commit(body),r.sha256,'body_hash');
    bodyBytes+=r.bytes;bodyCommitments.push(account({objectId:r.object_id,path:r.path,version:r.version,bytes:r.bytes,sha256:r.sha256,member}));
  }
  assert.equal(bodyBytes,447475,'preserved_total_body_bytes');
  assert.deepEqual([...bundle.auxiliary.keys()].sort(),[...requiredAux,...bodyCommitments.map(b=>b.member)].sort(),'exact_auxiliary_membership');
  screen(identities,'STORAGE_IDENTITIES');screen(bodyReceipts,'BODY_RECEIPTS');account(identities);account(bodyReceipts);
  if(storageMetadataRows.some(o=>!seen.has(o.id)))holds.add('ADDITIONAL_STORAGE_BODY_REQUIREMENTS_UNRESOLVED');
  const metadataIds=new Set(storageMetadataRows.map(o=>o.id));
  if([...seen].some(id=>!metadataIds.has(id)))holds.add('PRESERVED_BODY_METADATA_REFERENCE_UNRESOLVED');
  const result={...(baseInventory??{}),schema:EXPANDED_DEPENDENCY_SCHEMA,status:'EXTRACTED_WITH_EXPLICIT_HOLDS',
    authentication:'CALLER_RESPONSIBILITY_NOT_ESTABLISHED_BY_EXTRACTOR',
    sourceSnapshotId:receipt.snapshotId,inputFraming,artifactCommitments,
    exportReceipt:receipt,sourceObservation,snapshotConsistency,roleAndAclManifest,
    schemaStatements,unsupportedStatements,dataExceptions,projectionRows,referenceCommitments,dispositionCommitments,
    storage:{...(baseInventory?.storage??{}),originalIdentities:identities,storageMetadataRows,bodyReceipts,bodyCommitments,bodyCount:475,bodyBytes,
      dispositionsCertified:false,additionalBodiesCertified:false},
    externalEffects:{requiredKinds:EXTERNAL_KINDS,inventoryCertified:false},
    holds:[...holds].sort(),independentCompletenessReview:null,
    complete:false,restored:false,certified:false,executionAuthorized:false};
  if(compressedProfile){
    result.inventoryRepresentation='lossless-deflate-v1';
    result.sourceFieldCoverage=buildRecoverySourceFieldCoverage(result);
    result.holds=[...new Set([...result.holds,'SOURCE_FIELD_COVERAGE_REQUIRES_REVIEW','SOURCE_FIELD_COVERAGE_INCOMPLETE'])].sort();
  }
  if(metadataScope)registerExtractedRoleAclMetadataInventory(result,metadataScope);
  if(compressedProfile){measureRecoveryInventoryJson(result);screenExpandedValue(result,'COMPLETE_INVENTORY',metadataScope?createRoleAclMetadataMatcher(result,metadataScope,'EXTRACT_COMPLETE'):null,[]);}
  else {const output=json(result);try{assert.ok(output.length<=constructionLimit,constructionError);screenExpandedValue(result,'COMPLETE_INVENTORY',metadataScope?createRoleAclMetadataMatcher(result,metadataScope,'EXTRACT_COMPLETE'):null,[]);}finally{output.fill(0);}}
  return result;
}
