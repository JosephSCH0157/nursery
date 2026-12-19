// Public diagnostics only. These finite identifiers contain no source values,
// Error text, stack, actual/expected values, table names or member names.
import nodeAssert from 'node:assert/strict';
import {types} from 'node:util';

export const INVENTORY_DIAGNOSTIC_PHASES=Object.freeze([
  'BASE_INVENTORY','EXPANDED_EXTRACTION','COMPLETE_INVENTORY_BINDING',
  'ENCODING','ENCODED_OUTPUT_BOUND',
]);
export const INVENTORY_ASSERTION_IDS=Object.freeze((`
  artifact_buffer artifact_receipt_hash artifact_receipt_size authenticated_bundle_files
  auxiliary_bytes base_inventory base_inventory_schema base_inventory_snapshot body_approval_binding
  body_bytes body_hash body_object_id body_path_identity body_receipt_commitment body_snapshot_binding
  body_version_identity bounded_SQL_bytes bounded_SQL_text canonical_decoded_inventory
  canonical_encoding_wrapper canonical_inventory_base64 column_name compressed_inventory_limit
  consistency_commitment container_header container_member_collision container_member_maps
  container_member_size container_size declared_projection_column_order decoded_inventory_commitment
  decoded_inventory_132MiB_limit duplicate_body_receipt duplicate_column duplicate_object_identity
  duplicate_projection exact_auxiliary_membership existing_metadata_cipher_output_limit
  encoded_inventory_32MiB_limit expanded_inventory_schema export_receipt_required inventory_array_data inventory_authority_closed
  inventory_base64_length inventory_commitment inventory_dense_array inventory_encoding_schema
  inventory_evidence_kind inventory_fields inventory_lossless_number inventory_object_data
  inventory_plain_json_only inventory_representation inventory_symbol_or_cycle logical_artifact_bytes
  logical_export_receipt_required logical_input_limit lossless_inventory_measurement
  lossless_inventory_roundtrip metadata_32MiB_limit metadata_body_size original_identity_count
  preserved_auxiliary_members preserved_auxiliary_required preserved_body_count preserved_body_member
  preserved_body_size preserved_total_body_bytes projection_allowlist_required projection_column_set
  projection_columns projection_name projection_row projection_SQL_text_required bounded_projection_SQL_text
  projection_diagnostic_sink proof_snapshot_binding proof_source_binding receipt_artifact_membership receipt_artifacts_required
  required_auxiliary_metadata reviewed_hash_only_adapter_required role_acl_fields role_acl_manifest
  role_options_required role_snapshot_binding rows_per_projection_limit secret_content_detected
  sequence_non_mvcc_provenance sequence_observations_required single_deflate_stream_required six_logical_artifacts snapshot_consistency
  source_field_retention_binding source_locator source_locator_missing source_locator_segment
  source_observation source_observation_bytes source_observation_commitment source_review_hold_required
  source_snapshot_binding storage_identities synthetic_export_receipt_required synthetic_project_required
  synthetic_source_project_required synthetic_source_provenance_required undeclared_data_projection
  unsupported_SQL_metacommand unterminated_SQL_token versioned_inventory_representation
`.trim().split(/\s+/)).map(x=>x.toUpperCase()));
const ids=new Set(INVENTORY_ASSERTION_IDS),annotations=new WeakMap();
const fallback=Object.freeze(['UNCLASSIFIED_ASSERTION','RANGE_ERROR','JSON_OR_UTF8_ERROR','TYPE_ERROR','UNKNOWN']);
export const INVENTORY_REJECTION_CODES=Object.freeze(INVENTORY_DIAGNOSTIC_PHASES.flatMap(
  phase=>[...INVENTORY_ASSERTION_IDS,...fallback].map(id=>phase+'_'+id)));
const codes=new Set(INVENTORY_REJECTION_CODES);

// These labels identify a conservative screen rule and a literal call site.
// They never contain the matched text, source key/path, length or digest.
export const SECRET_DIAGNOSTIC_RULES=Object.freeze([
  'SENSITIVE_FIELD_VALUE','PRIVATE_KEY_PEM','PROVIDER_KEY_TOKEN','BEARER_TOKEN',
  'JWT_TOKEN','POSTGRES_CREDENTIAL_URI','SQL_PASSWORD_LITERAL','QUOTED_SECRET_ASSIGNMENT',
]);
export const SECRET_DIAGNOSTIC_MEMBERS=Object.freeze([
  'LOGICAL_SCHEMA_SQL','LOGICAL_MIGRATIONS_SCHEMA_SQL','LOGICAL_DATA_SQL',
  'LOGICAL_MIGRATIONS_DATA_SQL','LOGICAL_ROLE_ACL_JSON','LOGICAL_SNAPSHOT_JSON',
  'SOURCE_OBSERVATION_BYTES','EXPORT_RECEIPT','SOURCE_OBSERVATION_OBJECT',
  'SNAPSHOT_CONSISTENCY_OBJECT','ROLE_ACL_OBJECT','PROJECTION_ROW',
  'STORAGE_IDENTITIES','BODY_RECEIPTS','COMPLETE_INVENTORY',
]);
export const SECRET_DIAGNOSTIC_VALUE_KINDS=Object.freeze([
  'STRING','UTF8_BUFFER','OBJECT','ARRAY','BOOLEAN','NUMBER','BIGINT',
  'UNDEFINED','SYMBOL','FUNCTION','NULL',
]);
const secretAnnotations=new WeakMap();
function secretValueKind(value){
  if(value===null)return 'NULL';
  if(Buffer.isBuffer(value))return 'UTF8_BUFFER';
  if(Array.isArray(value))return 'ARRAY';
  return typeof value==='object'?'OBJECT':typeof value==='string'?'STRING':typeof value==='boolean'?'BOOLEAN':
    typeof value==='number'?'NUMBER':typeof value==='bigint'?'BIGINT':typeof value==='undefined'?'UNDEFINED':
    typeof value==='symbol'?'SYMBOL':'FUNCTION';
}
export function validateSecretScreenDiagnostic(value){
  nodeAssert.ok(value&&typeof value==='object'&&!types.isProxy(value)&&Object.getPrototypeOf(value)===Object.prototype,'closed_secret_diagnostic');
  const keys=Reflect.ownKeys(value);
  nodeAssert.ok(keys.every(key=>typeof key==='string'),'closed_secret_diagnostic_keys');
  nodeAssert.deepEqual(keys.sort(),['schema','rule','member','valueKind'].sort(),'closed_secret_diagnostic_keys');
  const own=key=>{
    const d=Object.getOwnPropertyDescriptor(value,key);
    nodeAssert.ok(d?.enumerable&&Object.hasOwn(d,'value'),'closed_secret_diagnostic_data');
    return d.value;
  };
  nodeAssert.equal(own('schema'),'forge.h444-er1-secret-screen-diagnostic.v1');
  nodeAssert.ok(SECRET_DIAGNOSTIC_RULES.includes(own('rule')),'closed_secret_diagnostic_rule');
  nodeAssert.ok(SECRET_DIAGNOSTIC_MEMBERS.includes(own('member')),'closed_secret_diagnostic_member');
  nodeAssert.ok(SECRET_DIAGNOSTIC_VALUE_KINDS.includes(own('valueKind')),'closed_secret_diagnostic_kind');
  return value;
}
export function secretScreenDiagnostic(error){return secretAnnotations.get(error)??null;}
// Called only by the reviewed screen. Diagnostics come from this private map,
// never Error properties, messages, stacks or thrown source values.
export function rejectSecretScreenContent(rule,member,value){
  nodeAssert.ok(SECRET_DIAGNOSTIC_RULES.includes(rule),'closed_secret_diagnostic_rule');
  nodeAssert.ok(SECRET_DIAGNOSTIC_MEMBERS.includes(member),'closed_secret_diagnostic_member');
  try{nodeAssert.ok(false,'secret_content_detected');}catch(error){
    markInventoryAssertion(error,'secret_content_detected');
    secretAnnotations.set(error,Object.freeze({schema:'forge.h444-er1-secret-screen-diagnostic.v1',rule,member,valueKind:secretValueKind(value)}));
    throw error;
  }
}

// The label is a reviewed call-site argument, not Error.message. Only labels
// present in this literal allowlist can cross the confidential boundary.
export function markInventoryAssertion(error,label){
  if(error&&typeof error==='object'){
    const id=typeof label==='string'?label.toUpperCase():'';
    annotations.set(error,ids.has(id)?id:'UNCLASSIFIED_ASSERTION');
  }
  return error;
}
export function inventoryAssertions(){
  const methods={ok:1,equal:2,notEqual:2,deepEqual:2,notDeepEqual:2,
    strictEqual:2,notStrictEqual:2,deepStrictEqual:2,notDeepStrictEqual:2,match:2,notMatch:2};
  const result=(...args)=>result.ok(...args);
  for(const[method,index]of Object.entries(methods))result[method]=(...args)=>{
    try{return nodeAssert[method](...args);}catch(error){throw markInventoryAssertion(error,args[index]);}
  };
  return Object.freeze(result);
}
export function inventoryRejectionCode(error,phase){
  nodeAssert.ok(INVENTORY_DIAGNOSTIC_PHASES.includes(phase),'closed_inventory_phase');
  let id=null;
  try{
    // Native-error detection does not invoke a Proxy's prototype traps. Exact
    // prototype comparisons also avoid traversing attacker-provided chains.
    if(types.isNativeError(error)){
      const prototype=Object.getPrototypeOf(error);
      if(prototype===RangeError.prototype)id='RANGE_ERROR';
      else id=annotations.get(error)??(prototype===SyntaxError.prototype?'JSON_OR_UTF8_ERROR':prototype===TypeError.prototype?'TYPE_ERROR':null);
    }else if(error&&typeof error==='object')id=annotations.get(error);
  }catch{/* Classification must not replace cleanup or rejection bookkeeping. */}
  id??='UNKNOWN';
  const code=phase+'_'+id;
  nodeAssert.ok(codes.has(code),'closed_inventory_rejection_code');
  return code;
}
export function validateInventoryRejectionCode(value){
  nodeAssert.ok(typeof value==='string'&&codes.has(value),'closed_inventory_rejection_code');
  return value;
}

export const LEGACY_PROJECTION_DIAGNOSTIC_CODES=Object.freeze([
  'NOT_RUN','NO_RANGE_ERROR_OBSERVED','RANGE_ERROR_REPRODUCED','INCOMPLETE',
]);
export function validateLegacyProjectionDiagnostic(value){
  nodeAssert.ok(typeof value==='string'&&LEGACY_PROJECTION_DIAGNOSTIC_CODES.includes(value),'closed_legacy_projection_diagnostic');
  return value;
}
export function validateInventoryDiagnosticFields(value,stages){
  const property=(object,key)=>{
    const descriptor=Object.getOwnPropertyDescriptor(object??{},key);
    nodeAssert.ok(descriptor?.enumerable&&Object.hasOwn(descriptor,'value'),'diagnostic_data_property');
    return descriptor.value;
  };
  if(Object.hasOwn(value,'inventoryRejectionCode')){
    validateInventoryRejectionCode(property(value,'inventoryRejectionCode'));
    nodeAssert.ok(property(value,'status')==='HOLD'&&property(stages,'inventory')==='REJECTED','inventory_diagnostic_causality');
  }
  if(Object.hasOwn(value,'legacyProjectionDiagnostic')){
    validateLegacyProjectionDiagnostic(property(value,'legacyProjectionDiagnostic'));
    nodeAssert.ok(property(stages,'authentication')==='COMPLETED'&&property(stages,'inventory')!=='NOT_STARTED','legacy_diagnostic_causality');
  }
  if(Object.hasOwn(value,'secretScreenDiagnostic')){
    validateSecretScreenDiagnostic(property(value,'secretScreenDiagnostic'));
    nodeAssert.ok(property(value,'schema')==='forge.h444-er1-accepted-dependency-inspection.v1'
      &&property(value,'status')==='HOLD'&&property(value,'reason')==='INSPECTION_OR_SAFEGUARD_REJECTED'
      &&property(stages,'authentication')==='COMPLETED'
      &&property(stages,'inventory')==='REJECTED'&&property(stages,'publication')==='NOT_STARTED'
      &&property(value,'inventoryRejectionCode')==='EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED','secret_diagnostic_causality');
  }
}
