// Adapter-driven SYNTHETIC native exercise only. No filesystem, process,
// credential, decryption or network implementation is imported here. Root must
// bind adapters to its reviewed isolated target before invoking this function.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeSyntheticNativeBodies, NATIVE_FINANCIAL_FINGERPRINT_SQL} from './h444-er1-native-cases.mjs';
import {NATIVE_LUNA_CANONICAL_RUNTIME} from './h444-er1-native-luna-fixture.mjs';

export const NATIVE_EXECUTION_SCHEMA = 'forge.h444-er1-synthetic-native-execution.v1';
const CANDIDATE = '2205f33d080581bea019728b64e63358b2a769f3';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const md5 = bytes => createHash('md5').update(bytes).digest('hex');
const lit = value => value === null ? 'null' : "'" + String(value).replaceAll("'", "''") + "'";
const json = value => lit(JSON.stringify(value)) + '::jsonb';
const hashPattern = /^[a-f0-9]{64}$/;
const makeId = (operation, label) => {
  const hex = sha(`SYNTHETIC-ONLY:${operation}:${label}`);
  return `ee444${hex.slice(5, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const service = sql => `begin;set local request.jwt.claims='{"role":"service_role"}';${sql};commit;`;
const operator = (actor, sql) => `begin;set local role authenticated;set local request.jwt.claims=${json({role: 'authenticated', sub: actor}).replace(/::jsonb$/, '')};${sql};commit;`;
const parse = value => {
  if (value !== null && typeof value === 'object' && !Buffer.isBuffer(value)) return value;
  const text = Buffer.isBuffer(value) ? value.toString('utf8') : String(value ?? '');
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  assert.ok(lines.length, 'native_SQL_result_missing');
  return JSON.parse(lines.at(-1));
};
const scalar = value => String(value ?? '').trim().split(/\r?\n/).at(-1);
const path = key => key.split('/').map(encodeURIComponent).join('/');
const objectPath = key => '/object/forge-workpieces/' + path(key);
const readPath = key => '/object/authenticated/forge-workpieces/' + path(key);

// Synthetic-only diagnostic summary: retain actual response identity without
// headers, raw bodies, connection strings or ephemeral credentials.
export function nativeHttpFailureSummary(response){
  assert.ok(Number.isInteger(response?.status)&&Buffer.isBuffer(response.body),'native_failure_response_required');
  const result={status:response.status,responseBytes:response.body.length,responseSha256:sha(response.body)};
  const scrub=value=>value.replace(/postgres(?:ql)?:\/\/\S+/gi,'[connection]')
    .replace(/(?:Bearer\s+)?eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[jwt]')
    .replace(/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+\b/g,'[provider-key]')
    .replace(/\b[a-f0-9]{48,}\b/gi,'[digest-or-secret]')
    .replace(/\b(password|secret|token|authorization|api[_ -]?key)\s*[:=]\s*\S+/gi,'$1=[redacted]')
    .replace(/[\r\n\t]+/g,' ').slice(0,800);
  if(response.body.length<=16384){
    try{const body=JSON.parse(response.body.toString('utf8'));const fields={};
      for(const key of ['statusCode','error','message']){
        if(typeof body?.[key]==='string')fields[key]=scrub(body[key]);
        else if(key==='statusCode'&&Number.isInteger(body?.[key]))fields[key]=body[key];
      }
      if(Object.keys(fields).length)result.publicError=fields;
    }catch{}
  }
  return result;
}

// Storage1.104.7 reports the canonical PF002 SQL guard as this exact500 frame.
// This is a synthetic proof assertion, never an application authorization path.
// Generic server errors and success responses cannot establish a denial.
export function requireNativeQuarantineWriteDenial(response,metadataRows){
  assert.ok(Number.isInteger(response?.status)&&Buffer.isBuffer(response.body),'actual_quarantine_response_required');
  assert.equal(metadataRows,'0','denied_quarantine_write_must_not_create_metadata');
  assert.ok(response.body.length>0&&response.body.length<=16384,'bounded_quarantine_error_body');
  const failure=JSON.parse(response.body.toString('utf8'));
  assert.ok(failure&&typeof failure==='object'&&!Array.isArray(failure),'structured_quarantine_error_required');
  if(response.status===500){
    assert.deepEqual(Object.keys(failure).sort(),['code','error','message','statusCode']);
    assert.deepEqual(failure,{statusCode:'500',error:'DatabaseError',message:'database error, code: PF002',code:'DatabaseError'},'exact_pinned_provider_PF002_frame_required');
    return {providerProfile:'storage-1.104.7-pf002-denial-v1',status:500,sqlState:'PF002',metadataRows:0};
  }
  assert.ok([400,401,403,404].includes(response.status),'quarantine_write_not_an_authority_denial');
  assert.match(String(failure.message??failure.error??''),/quarantine|reappearance|PF002/i,'quarantine_guard_identity_required');
  return {status:response.status,metadataRows:0};
}

// This pinned Storage API uses HTTP400 for its semantic404 NoSuchKey response.
// Require the full specific error and zero metadata, never a generic failed GET.
export function requireNativeQuarantineReadAbsence(response,metadataRows){
  assert.ok(Number.isInteger(response?.status)&&Buffer.isBuffer(response.body),'actual_quarantine_read_response_required');
  assert.equal(metadataRows,'0','quarantine_absence_must_have_zero_metadata');
  assert.ok([400,404].includes(response.status),'quarantine_read_must_not_serve_body');
  assert.ok(response.body.length>0&&response.body.length<=16384,'bounded_quarantine_absence_body');
  const failure=JSON.parse(response.body.toString('utf8'));
  assert.deepEqual(failure,{statusCode:'404',error:'not_found',message:'Object not found',code:'NoSuchKey'},'exact_pinned_NoSuchKey_frame_required');
  return {providerProfile:'storage-1.104.7-NoSuchKey-absence-v1',status:response.status,objectStatus:404,metadataRows:0};
}

// Closed, non-returning fixture writes only. An error rolls back the complete
// inner write group before its bounded diagnostic is returned. A successful
// response is usable only after psql has also completed the outer COMMIT.
export function buildNativePositiveWriteObservation(label,text){
  const prefixes={'generation-inventory':'insert into tongs.storage_recovery_generations(',
    'manifest-receipt':'insert into tongs.storage_recovery_manifest_receipts(',
    'observer-selfcheck':'insert into tongs.storage_recovery_generations('};
  assert.ok(Object.hasOwn(prefixes,label),'closed_positive_fixture_label');
  assert.ok(typeof text==='string'&&text.startsWith(prefixes[label])&&text.trimEnd().endsWith(';'),'closed_positive_fixture_write');
  assert.doesNotMatch(text,/\b(?:begin|commit|rollback)\b|^\s*\\/im,'positive_fixture_transaction_owned_by_observer');
  const tag='$h444_positive_write$';assert.ok(!text.includes(tag),'positive_observer_delimiter_collision');
  const sql=`begin;
do ${tag} declare state text; error_message text; error_context text; error_constraint text; error_schema text; error_table text; frames jsonb; result jsonb;
begin
 begin
  ${text}
  set constraints all immediate;
  result:=jsonb_build_object('schema','forge.h444-er1-native-positive-write.v1','label',${lit(label)},'outcome','EXECUTED_CONSTRAINTS_CHECKED');
 exception when others then
  get stacked diagnostics state=RETURNED_SQLSTATE,error_message=MESSAGE_TEXT,error_context=PG_EXCEPTION_CONTEXT,
    error_constraint=CONSTRAINT_NAME,error_schema=SCHEMA_NAME,error_table=TABLE_NAME;
  select coalesce(jsonb_agg(left(c.line,300) order by c.ordinality),'[]'::jsonb) into frames
   from(select line,ordinality from regexp_split_to_table(coalesce(error_context,''),chr(10)) with ordinality c(line,ordinality)
    where line ~ '^PL/pgSQL function (tongs[.][a-zA-Z0-9_]+[(][a-zA-Z0-9_., ]*[)]|inline_code_block) line [0-9]+ at [a-zA-Z ]+$'
    order by ordinality limit 16)c;
  result:=jsonb_build_object('schema','forge.h444-er1-native-positive-write.v1','label',${lit(label)},'outcome','ROLLED_BACK_ERROR','sqlState',state,
   'constraintName',case when error_constraint ~ '^[a-zA-Z_][a-zA-Z0-9_]{0,62}$' then error_constraint else null end,
   'schemaName',case when error_schema ~ '^[a-zA-Z_][a-zA-Z0-9_]{0,62}$' then error_schema else null end,
   'tableName',case when error_table ~ '^[a-zA-Z_][a-zA-Z0-9_]{0,62}$' then error_table else null end,
   'messageBytes',octet_length(coalesce(error_message,'')),
   'messageSha256',encode(pg_catalog.sha256(convert_to(coalesce(error_message,''),'UTF8')),'hex'),
   'contextFunctionLines',frames,'contextBytes',octet_length(coalesce(error_context,'')),
   'contextSha256',encode(pg_catalog.sha256(convert_to(coalesce(error_context,''),'UTF8')),'hex'));
 end;
 if octet_length(result::text)>16384 then raise exception 'Positive fixture diagnostic bound' using errcode='P0001';end if;
 perform set_config('forge.h444_native_positive_write',result::text,true);
end ${tag};
select current_setting('forge.h444_native_positive_write')::jsonb;
commit;`;
  assert.ok(Buffer.byteLength(sql)<=2*1024*1024,'bounded_positive_fixture_observation');
  return {sql,originalSqlSha256:sha(text),label};
}

export async function observeNativePositiveWrite(sql,retain,label,text){
  assert.equal(typeof sql,'function');assert.equal(typeof retain,'function');
  const recipe=buildNativePositiveWriteObservation(label,text);
  retain({name:'actual-positive-write-dispatch',label,sqlSha256:recipe.originalSqlSha256});
  const raw=String(await sql(recipe.sql));assert.ok(Buffer.byteLength(raw)<=16384,'bounded_positive_fixture_result');
  const result=JSON.parse(raw.trim());
  assert.equal(result.schema,'forge.h444-er1-native-positive-write.v1');assert.equal(result.label,label);
  retain({name:'actual-positive-write-result',...result,sqlSha256:recipe.originalSqlSha256});
  if(result.outcome==='ROLLED_BACK_ERROR'){
    assert.match(result.sqlState,/^[0-9A-Z]{5}$/);
    throw Object.assign(Error('native_positive_fixture_write_rejected_'+label),{sqlState:result.sqlState});
  }
  assert.equal(result.outcome,'EXECUTED_CONSTRAINTS_CHECKED','actual_positive_fixture_write_required');
  return result;
}

export function buildNativeDispositionDenial(statement){
  assert.ok(typeof statement==='string'&&statement.startsWith('insert into tongs.storage_recovery_generations(')&&statement.trimEnd().endsWith(';'),'closed_disposition_negative_write');
  assert.doesNotMatch(statement,/\b(?:begin|commit|rollback)\b|^\s*\\/im);
  const tag='$h444_disposition_denial$';assert.ok(!statement.includes(tag));
  return `begin;do ${tag} declare actual_message text;begin
 begin
  ${statement}
  set constraints all immediate;
  raise exception 'Required source disposition denial missing' using errcode='P0001';
 exception when sqlstate '23514' then
  get stacked diagnostics actual_message=MESSAGE_TEXT;
  if actual_message is distinct from 'Recovery source disposition contradicts original authority' then
   raise exception 'Wrong source disposition denial' using errcode='P0001';end if;
  raise;
 end;
end ${tag};rollback;`;
}

export const NATIVE_TRIGGER_FINGERPRINT_SQL = `select encode(extensions.digest(convert_to(coalesce(jsonb_agg(jsonb_build_array(n.nspname,c.relname,t.tgname,t.tgenabled) order by n.nspname,c.relname,t.tgname),'[]'::jsonb)::text,'UTF8'),'sha256'),'hex') from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and n.nspname in('tongs','storage','auth','public','forge_meta');`;
export const NATIVE_HISTORY_FINGERPRINT_SQL = `select encode(extensions.digest(convert_to(coalesce(jsonb_agg(to_jsonb(h) order by version),'[]'::jsonb)::text,'UTF8'),'sha256'),'hex') from supabase_migrations.schema_migrations h;`;
export const NATIVE_CONSTRAINT_FINGERPRINT_SQL = `select encode(extensions.digest(convert_to(coalesce(jsonb_agg(jsonb_build_array(n.nspname,c.relname,k.conname,k.convalidated,pg_get_constraintdef(k.oid)) order by n.nspname,c.relname,k.conname),'[]'::jsonb)::text,'UTF8'),'sha256'),'hex') from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in('tongs','storage','auth','public','forge_meta','supabase_migrations');`;
export const NATIVE_ORIGINAL_AUTHORITY_RELATIONS = Object.freeze([
  'storage_quarantine_observations','storage_quarantine_authorizations','storage_quarantine_objects','storage_quarantine_deletions',
  'storage_historical_observations','storage_historical_approvals','storage_historical_objects','storage_historical_retirements','storage_historical_revocations',
  'workpiece_manifest_publications','brand_asset_revisions','brand_profile_revisions','workpiece_files',
]);
export const NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL = `with authority_rows as (
${NATIVE_ORIGINAL_AUTHORITY_RELATIONS.map(name=>`select ${lit(name+'|')}||to_jsonb(r)::text value from tongs.${name} r`).join('\nunion all\n')}
) select encode(extensions.digest(convert_to(coalesce(string_agg(value,E'\\n' order by value),''),'UTF8'),'sha256'),'hex') from authority_rows;`;

// Diagnostic DDL must leave the existing complete contracts unchanged. Retain
// actual observations even when a query or comparison prevents completion.
export async function verifyNativeProbeDiagnosticConservation(sql,baseline,retain){
  assert.equal(typeof sql,'function');assert.equal(typeof retain,'function');
  const queries={triggers:NATIVE_TRIGGER_FINGERPRINT_SQL,constraints:NATIVE_CONSTRAINT_FINGERPRINT_SQL,
    history:NATIVE_HISTORY_FINGERPRINT_SQL,financial:NATIVE_FINANCIAL_FINGERPRINT_SQL,
    originalAuthority:NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL};
  assert.ok(baseline&&Object.getPrototypeOf(baseline)===Object.prototype);
  assert.deepEqual(Object.keys(baseline).sort(),Object.keys(queries).sort());
  for(const value of Object.values(baseline))assert.match(value,hashPattern);
  const before={...baseline},after={};
  try{
    for(const[key,query]of Object.entries(queries))after[key]=scalar(await sql(query));
  }finally{
    retain({before,after:{...after},complete:Object.keys(after).length===5,
      unchanged:Object.keys(after).length===5&&Object.keys(queries).every(key=>after[key]===before[key])});
  }
  for(const key of Object.keys(queries))assert.equal(after[key],before[key],'diagnostic_'+key+'_contract_changed');
  return {before,after,unchanged:true};
}

// Rechecks every applicable FK against all rows without changing VALID flags.
// SET CONSTRAINTS alone cannot prove checks suppressed during construction.
export const VERIFY_NATIVE_FOREIGN_KEYS_SQL = `do $native_fk$ declare k record; predicate text; all_nonnull text; any_null text; all_null text; bad boolean; begin
for k in select c.*,cn.nspname child_schema,ch.relname child_table,pn.nspname parent_schema,p.relname parent_table from pg_constraint c join pg_class ch on ch.oid=c.conrelid join pg_namespace cn on cn.oid=ch.relnamespace join pg_class p on p.oid=c.confrelid join pg_namespace pn on pn.oid=p.relnamespace where c.contype='f' and cn.nspname in('tongs','storage','auth','public','forge_meta','supabase_migrations') loop
 if k.confmatchtype not in('s','f') then raise exception 'Unsupported native FK match contract' using errcode='0A000';end if;
 select string_agg(format('parent.%I=child.%I',pa.attname,ca.attname),' and ' order by x.ord),string_agg(format('child.%I is not null',ca.attname),' and ' order by x.ord),string_agg(format('child.%I is null',ca.attname),' or ' order by x.ord),string_agg(format('child.%I is null',ca.attname),' and ' order by x.ord)
 into predicate,all_nonnull,any_null,all_null from unnest(k.conkey,k.confkey) with ordinality x(child_num,parent_num,ord) join pg_attribute ca on ca.attrelid=k.conrelid and ca.attnum=x.child_num join pg_attribute pa on pa.attrelid=k.confrelid and pa.attnum=x.parent_num;
 execute format('select exists(select 1 from %I.%I child where (%s) and not exists(select 1 from %I.%I parent where %s))',k.child_schema,k.child_table,all_nonnull,k.parent_schema,k.parent_table,predicate) into bad;
 if bad then raise exception 'Synthetic fixture FK mismatch: %',k.conname using errcode='23503';end if;
 if k.confmatchtype='f' then execute format('select exists(select 1 from %I.%I child where (%s) and not (%s))',k.child_schema,k.child_table,any_null,all_null) into bad;if bad then raise exception 'Synthetic fixture partial NULL FK: %',k.conname using errcode='23503';end if;end if;
end loop;end $native_fk$;`;

function requireDispatch(options) {
  assert.ok(options && options.evidenceKind === 'synthetic-native', 'synthetic_native_only');
  assert.equal(options.candidate, CANDIDATE, 'approved_native_candidate_changed');
  assert.ok(typeof options.operationId === 'string' && /^[a-zA-Z0-9._-]{3,100}$/.test(options.operationId), 'operation_id');
  assert.match(options.targetContainerId ?? '', /^[a-f0-9]{64}$/, 'observed_target_container');
  assert.match(options.postgresSystemId ?? '', /^[0-9]{1,20}$/, 'observed_postgres_system_identifier');
  assert.ok(Buffer.isBuffer(options.brandBody) && options.brandBody.length > 0, 'real_synthetic_brand_body_required');
  assert.ok(['video/webm', 'video/mp4'].includes(options.brandContentType), 'reviewed_brand_content_type');
  assert.ok(['controls','lost-response'].includes(options.scenario??'controls'),'reviewed_native_scenario');
  assert.ok(options.probeDiagnosticsOnly===undefined||typeof options.probeDiagnosticsOnly==='boolean','explicit_probe_diagnostic_boolean');
  if(options.probeDiagnosticsOnly===true)assert.equal(options.scenario??'controls','controls','probe_diagnostic_must_not_replace_lost_response');
  if(options.finiteCapacityFixtureReviewed===true)assert.ok(NATIVE_CAPACITY_ENVIRONMENT_PROFILES.includes(options.capacityEnvironmentProfile),'explicit_synthetic_capacity_environment_profile');
  for (const key of ['ownerAuthorizationSha256', 'independentReviewSha256', 'targetBindingSha256',
    'isolationSha256', 'migrationManifestSha256', 'programClosureSha256']) {
    assert.match(options[key] ?? '', hashPattern, key);
  }
  const start = Date.parse(options.notBefore), end = Date.parse(options.expiresAt), cutoff=Date.parse(options.dispatchBefore);
  assert.ok(Number.isFinite(start) && Number.isFinite(end) && end > start && end - start <= 30 * 60000, 'bounded_native_window');
  assert.ok(Number.isFinite(cutoff)&&cutoff>start&&cutoff<=end&&end-cutoff>=5*60000,'native_dispatch_cleanup_reserve');
  assert.equal(options.isolationVerified, true, 'prior_isolation_proof_required');
  assert.equal(options.resourceLimitsVerified, true, 'resource_limit_proof_required');
  for(const key of ['operatorReference','reviewerReference']) assert.ok(typeof options[key]==='string'&&options[key].trim().length>=3&&options[key].length<=200,'distinct_native_operator_reviewer_required');
  assert.notEqual(options.operatorReference,options.reviewerReference,'native_operator_cannot_self_review');
  return {start, end, cutoff};
}

function expectedMetadata(sample, sampleBody, body, contentType) {
  assert.ok(sample && typeof sample === 'object' && !Array.isArray(sample), 'provider_metadata_object_required');
  const next = structuredClone(sample);
  assert.ok(typeof next.eTag === 'string' && next.eTag.includes(md5(sampleBody)), 'unsupported_provider_ETag_shape');
  next.eTag = next.eTag.replace(md5(sampleBody), md5(body));
  for (const key of ['size', 'contentLength']) {
    if (Object.hasOwn(next, key)) {
      assert.ok(next[key] === sampleBody.length || next[key] === String(sampleBody.length), `unsupported_provider_${key}`);
      next[key] = typeof next[key] === 'number' ? body.length : String(body.length);
    }
  }
  assert.ok(Object.hasOwn(next, 'size'), 'provider_size_required');
  if (Object.hasOwn(next, 'mimetype')) next.mimetype = contentType;
  if (Object.hasOwn(next, 'contentType')) next.contentType = contentType;
  return next;
}

// The pinned raw-upload API replaces user_metadata; omission is not preservation.
// SQL NULL has one explicitly reviewed transport normalization to an empty object.
// JSON null, arrays, scalars and non-data objects are not that SQL NULL contract.
export function nativeRecoveryUploadHeaders(row, sourceUserMetadata, sourceUserMetadataIsSqlNull) {
  assert.equal(typeof sourceUserMetadataIsSqlNull, 'boolean', 'observed_SQL_null_discriminator_required');
  assert.equal(sourceUserMetadata === null, sourceUserMetadataIsSqlNull, 'JSON_null_is_not_SQL_null');
  assert.ok(sourceUserMetadata === null || (sourceUserMetadata &&
    Object.getPrototypeOf(sourceUserMetadata) === Object.prototype), 'reviewed_user_metadata_object_or_SQL_null_required');
  const metadata = sourceUserMetadata === null ? {} : sourceUserMetadata;
  const encoded = JSON.stringify(metadata);
  assert.ok(Buffer.byteLength(encoded, 'utf8') <= 1024 * 1024, 'provider_user_metadata_limit');
  assert.ok(typeof row.contentType === 'string' && row.contentType.length > 0 && Buffer.isBuffer(row.bytes));
  return {'content-type': row.contentType, 'cache-control': 'max-age=3600', 'x-upsert': 'true',
    'x-metadata': Buffer.from(encoded, 'utf8').toString('base64')};
}

// Actual SQL recipes for the reviewed temporary target. The caller must observe
// rollback/commit outcomes through the real Storage login and compare state.
export function buildNativeProviderProbeChecks(row, otherActorId) {
  assert.match(row.objectId ?? '', /^[a-f0-9-]{36}$/);
  assert.match(otherActorId ?? '', /^[a-f0-9-]{36}$/);
  assert.ok(Buffer.isBuffer(row.bytes) && typeof row.contentType === 'string');
  assert.ok(typeof row.key === 'string' && row.key.length > 0,'observed_source_key_required');
  const update = (extra = '', userMetadata = row.userMetadata ?? {}) => `update storage.objects set version='SYNTHETIC-PROVIDER-PROBE',metadata=jsonb_build_object('mimetype',${lit(row.contentType)},'contentLength',${row.bytes.length}),user_metadata=${json(userMetadata)}${extra} where id=${lit(row.objectId)};`;
  const claims = `set local request.jwt.claims='{"role":"service_role"}';`;
  const insertProbe=(versioned,deleted=false,archived='null')=>`insert into storage.objects(bucket_id,name,version,metadata,user_metadata,is_versioned,is_delete_marker,archived_at) values('forge-workpieces',${lit(row.key)},'SYNTHETIC-PROVIDER-INSERT-PROBE',jsonb_build_object('mimetype',${lit(row.contentType)},'contentLength',${row.bytes.length}),${json(row.userMetadata??{})},${versioned},${deleted},${archived}) on conflict(bucket_id,name collate "C") where archived_at is null do update set version=excluded.version,metadata=excluded.metadata,user_metadata=excluded.user_metadata;`;
  // Verify the exact BEFORE-guard message inside PostgreSQL, retaining the
  // transport's SQLSTATE-only output and preventing another PF002 from passing.
  const beforeInsertDenial=(statement,bucketStatus=null)=>`begin;${claims}
${bucketStatus?`update storage.buckets set versioning_status='ENABLED' where id='forge-workpieces';${bucketStatus==='SUSPENDED'?"update storage.buckets set versioning_status='SUSPENDED' where id='forge-workpieces';":''}`:''}
do $native_insert_denial$ declare actual_message text; begin
 ${bucketStatus?`if (select versioning_status::text from storage.buckets where id='forge-workpieces') is distinct from ${lit(bucketStatus)} then raise exception 'Bucket fixture state not observed' using errcode='P0001';end if;`:''}
 begin
  ${statement}
  set constraints all immediate;
  raise exception 'Required provisional-row denial missing' using errcode='P0001';
 exception when sqlstate 'PF002' then
  get stacked diagnostics actual_message=MESSAGE_TEXT;
  if actual_message is distinct from 'historical quarantine forbids mutation or reappearance' then
   raise exception 'Wrong provisional-row guard' using errcode='P0001';
  end if;
 end;
end $native_insert_denial$;rollback;`;
  return {
    rollback: `begin;${claims}${update()}rollback;`,
    savepoint: `begin;${claims}savepoint provider_probe;${update()}rollback to savepoint provider_probe;release savepoint provider_probe;commit;`,
    partialCommit: `begin;${claims}${update()}commit;`,
    insertProbeRollback:`begin;${claims}${insertProbe(true)}rollback;`,
    insertFinalRollback:`begin;${claims}${insertProbe(false)}rollback;`,
    deniedInsert:[
      {name:'archived-provisional',sql:beforeInsertDenial(insertProbe(true,false,'clock_timestamp()'))},
      {name:'delete-marker-provisional',sql:beforeInsertDenial(insertProbe(true,true))},
      {name:'null-versioning-provisional',sql:beforeInsertDenial(insertProbe(null))},
      {name:'enabled-bucket',sql:beforeInsertDenial(insertProbe(true),'ENABLED')},
      {name:'suspended-bucket',sql:beforeInsertDenial(insertProbe(true),'SUSPENDED')},
    ],
    denied: [
      ['owner', update(`,owner_id=${lit(otherActorId)}`)],
      ['object-ID', update(`,id=${lit(otherActorId)}`)],
      ['key', update(",name='SYNTHETIC-DIFFERENT-PROVIDER-KEY'")],
      ['user-metadata', update('',{})],
      ['archived-state', update(',archived_at=clock_timestamp()')],
      ['versioning-state', update(',is_versioned=true')],
      ['delete-marker', update(',is_delete_marker=true')],
    ].map(([name, text]) => ({name, sql:`begin;${claims}${text}commit;`})),
    wrongRole: `begin;set local request.jwt.claims='{"role":"authenticated"}';${update()}commit;`,
  };
}

export function makeSyntheticNativeExecutionIds(operation) {
  assert.ok(typeof operation==='string'&&/^[a-zA-Z0-9._-]{3,100}$/.test(operation),'synthetic_operation_id');
  return Object.fromEntries(['workspace', 'unresolvedWorkspace', 'org', 'actor', 'otherActor', 'operator', 'workpiece',
    'profile', 'brandAsset', 'brandRevision', 'sourceWorker', 'sourceWorker2', 'recoveryWorker', 'recoveryWorker2', 'run', 'snapshot', 'unboundRun',
    'newOperation', 'deletedObject'].map(name => [name, makeId(operation, name)]));
}

const identityInserts=ids=>`insert into auth.users(id,email) values(${lit(ids.actor)},'er1-owner@example.invalid'),(${lit(ids.otherActor)},'er1-other@example.invalid'),(${lit(ids.operator)},'er1-operator@example.invalid');
insert into tongs.orgs(id,name,created_by) values(${lit(ids.org)},'SYNTHETIC ER1 NATIVE ONLY',${lit(ids.actor)});
insert into tongs.workspaces(id,name,created_by,org_id) values(${lit(ids.workspace)},'SYNTHETIC ER1 NATIVE ONLY',${lit(ids.actor)},${lit(ids.org)});
insert into tongs.workspace_members(workspace_id,user_id,role,created_by) values(${lit(ids.workspace)},${lit(ids.actor)},'owner',${lit(ids.actor)});
insert into tongs.episodes(id,workspace_id,label,created_by) values(${lit(ids.workpiece)},${lit(ids.workspace)},'SYNTHETIC ER1 NATIVE ONLY',${lit(ids.actor)});
insert into tongs.platform_operators(user_id,reason) values(${lit(ids.operator)},'SYNTHETIC ER1 native operator only');`;

export function buildSyntheticNativeIdentitySeed(operationId) {
  const ids=makeSyntheticNativeExecutionIds(operationId);
  return {ids,fixtureOnly:true,constructionIsAdmissionProof:false,sql:`begin;set local statement_timeout='30s';set local lock_timeout='2s';set local session_replication_role='replica';
${identityInserts(ids)}
set local session_replication_role='origin';${VERIFY_NATIVE_FOREIGN_KEYS_SQL}set constraints all immediate;commit;`};
}

// The same canonical service subscription/receipt route used by existing native
// capacity certification. Canonical B1 retains its existing non-spending Test
// seed exactly. The separately named empty fixture variant creates only its own
// synthetic Test configuration. Neither variant activates a provider.
// No prior subscription/receipt/journal and exact synthetic identities required.
// Preserve the
// before/after financial snapshots; this intentionally creates synthetic Test
// receipt/journal records and must never be described as a financially empty DB.
export const NATIVE_CAPACITY_ENVIRONMENT_PROFILES=Object.freeze(['canonical-baseline-test-seed-v1','empty-synthetic-environment-v1']);
export const NATIVE_RUNTIME_ENVIRONMENT_FINGERPRINT_SQL="select encode(extensions.digest(convert_to(coalesce(jsonb_agg(to_jsonb(r) order by revision),'[]'::jsonb)::text,'UTF8'),'sha256'),'hex') from tongs.financial_runtime_environment_revisions r;";
export function validateNativeCapacityEnvironment(rows,environmentProfile){
  assert.ok(NATIVE_CAPACITY_ENVIRONMENT_PROFILES.includes(environmentProfile),'explicit_synthetic_capacity_environment_profile');
  assert.deepEqual(rows,environmentProfile==='canonical-baseline-test-seed-v1'?[NATIVE_LUNA_CANONICAL_RUNTIME]:[],'reviewed_capacity_environment_predecessor_changed');
  return {environmentProfile,canonicalSeedReused:environmentProfile==='canonical-baseline-test-seed-v1',fixtureOnly:true,financialActivation:false};
}
export function buildFiniteSyntheticCapacitySeed(operationId,{environmentProfile}={}) {
  assert.ok(NATIVE_CAPACITY_ENVIRONMENT_PROFILES.includes(environmentProfile),'explicit_synthetic_capacity_environment_profile');
  const ids=makeSyntheticNativeExecutionIds(operationId),receiptId=makeId(operationId,'finite-Test-receipt');
  const subscriptionId='sub_er1_synthetic_'+sha(operationId).slice(0,20);
  const existing=environmentProfile==='canonical-baseline-test-seed-v1',canonical=NATIVE_LUNA_CANONICAL_RUNTIME;
  const environmentGuard=existing?`(select count(*) from tongs.financial_runtime_environment_revisions)<>1 or not exists(select 1 from tongs.financial_runtime_environment_revisions where revision=${canonical.revision} and financial_environment=${lit(canonical.financialEnvironment)} and reason=${lit(canonical.reason)} and actor_id is null) or tongs._current_financial_environment() is distinct from 'test'`:'exists(select 1 from tongs.financial_runtime_environment_revisions)';
  const environmentSetup=existing?'-- Preserve the exact canonical non-spending Test seed; no environment mutation.':"insert into tongs.financial_runtime_environment_revisions(revision,financial_environment,reason) values(1,'test','SYNTHETIC disposable native storage fixture; no provider activation');";
  return {fixtureOnly:true,receiptId,subscriptionId,expectedBytes:5368709120,environmentProfile,environmentSeeded:!existing,
    sql:service(`do $native_empty_financial$ begin
if ${environmentGuard} or exists(select 1 from tongs.billing_subscriptions)
or exists(select 1 from tongs.subscription_cycle_receipts) or exists(select 1 from tongs.accounting_journal_events) then
raise exception 'Native finite-capacity fixture environment profile or prior subscription, receipt or journal differs' using errcode='23514';end if;end $native_empty_financial$;
${environmentSetup}
select tongs.upsert_billing_subscription(${lit(ids.actor)},'cus_er1_synthetic',${lit(subscriptionId)},'subscription','creator','monthly','active',null,now()-interval '1 day',now()+interval '29 days',false,null,${json({synthetic_native_fixture:true,operation_id:operationId})});
select tongs.record_subscription_cycle_receipt(${lit(receiptId)},${lit(ids.actor)},${lit('evt_'+receiptId)},${lit('in_'+receiptId)},${lit(subscriptionId)},null,false,'subscription','creator',1000000,'USD',date_trunc('day',now())-interval '1 day',date_trunc('day',now())+interval '29 days',now(),${json({synthetic_native_fixture:true,operation_id:operationId})})`)};
}

// These helpers only arrange additional, explicitly synthetic native protocol
// fixtures. Every protected write still runs the installed canonical triggers.
// The private invoker functions catch ONLY the expected native rejection so a
// two-connection barrier can return both outcomes without discarding evidence.
export function buildSyntheticNativeRaceFixture(operationId, workpiece, usedBytes, totalBytes) {
  makeSyntheticNativeExecutionIds(operationId);
  assert.match(workpiece??'',/^[a-f0-9-]{36}$/,'synthetic_race_workpiece');
  assert.ok(Number.isSafeInteger(usedBytes)&&usedBytes>=0&&Number.isSafeInteger(totalBytes)&&totalBytes-usedBytes>32,'synthetic_race_capacity');
  const objects=['a','b','filler'].map(label=>({id:makeId(operationId,'race-'+label),key:`workpieces/${workpiece}/stt/native-race-${label}.bin`}));
  const functions=['a','b'].map(label=>'h444_er1_race_'+sha(operationId+label).slice(0,16));
  const fillerBytes=totalBytes-usedBytes-18;
  const setup=service(`insert into storage.objects(id,bucket_id,name,metadata,version) values ${objects.map((o,n)=>`(${lit(o.id)},'forge-workpieces',${lit(o.key)},jsonb_build_object('size',${n===2?fillerBytes:1}),'SYNTHETIC-NATIVE-METADATA-ONLY')`).join(',')}`);
  const install=functions.map((name,n)=>`create function forge_meta.${name}() returns jsonb language plpgsql security invoker set search_path=pg_catalog as $native_race$ begin
update storage.objects set metadata=jsonb_set(metadata,'{size}','12'::jsonb),version='SYNTHETIC-NATIVE-RACE-${n}' where id=${lit(objects[n].id)};
set constraints all immediate;
return jsonb_build_object('backendPid',pg_backend_pid(),'accepted',true);
exception when sqlstate 'PF001' then return jsonb_build_object('backendPid',pg_backend_pid(),'accepted',false,'sqlState',sqlstate);end $native_race$;
alter function forge_meta.${name}() owner to postgres;revoke all on function forge_meta.${name}() from public,anon,authenticated,service_role;`).join('\n');
  return {fixtureOnly:true,bodyDeliveryProof:false,objects,functions,fillerBytes,setup,install,
    workers:functions.map(name=>({sql:`set local request.jwt.claims='{"role":"service_role"}';select forge_meta.${name}()`,user:'postgres'})),
    cleanup:service(`set local storage.allow_delete_query='true';delete from storage.objects where id=any(array[${objects.map(o=>lit(o.id)+'::uuid').join(',')}])`)+functions.map(name=>`drop function forge_meta.${name}();`).join('\n')};
}

export function buildSyntheticNativeManifestRace(operationId, workspace, actor) {
  makeSyntheticNativeExecutionIds(operationId);
  for(const id of [workspace,actor])assert.match(id??'',/^[a-f0-9-]{36}$/,'synthetic_manifest_identity');
  const workpiece=makeId(operationId,'manifest-race-workpiece'),objectId=makeId(operationId,'manifest-race-object');
  const functions=['a','b'].map(label=>'h444_er1_cas_'+sha(operationId+label).slice(0,16));
  const proof=(label,expected)=>({protocol:'forge.manifest-cas.v1',operation_id:makeId(operationId,'manifest-race-'+label),expected_version:expected,sha256:sha('SYNTHETIC-NATIVE-METADATA-ONLY:'+label),written_by:{tool:'synthetic-native',tool_version:'1',lane:'native-protocol-fixture'}});
  const initial='SYNTHETIC-MANIFEST-CAS-INITIAL',key=`workpieces/${workpiece}/manifest.json`;
  const setup=service(`insert into tongs.episodes(id,workspace_id,label,created_by) values(${lit(workpiece)},${lit(workspace)},'SYNTHETIC native CAS fixture',${lit(actor)});
insert into storage.objects(id,bucket_id,name,metadata,user_metadata,version) values(${lit(objectId)},'forge-workpieces',${lit(key)},'{"size":1,"mimetype":"application/json"}',${json({forge_manifest_publication:proof('initial',null)})},${lit(initial)})`);
  const install=functions.map((name,n)=>`create function forge_meta.${name}() returns jsonb language plpgsql security invoker set search_path=pg_catalog as $native_cas$ begin
update storage.objects set version=${lit('SYNTHETIC-MANIFEST-CAS-'+n)},metadata=metadata,user_metadata=${json({forge_manifest_publication:proof(String(n),initial)})} where id=${lit(objectId)};
set constraints all immediate;return jsonb_build_object('backendPid',pg_backend_pid(),'accepted',true);
exception when sqlstate 'PF003' then return jsonb_build_object('backendPid',pg_backend_pid(),'accepted',false,'sqlState',sqlstate);end $native_cas$;
alter function forge_meta.${name}() owner to postgres;revoke all on function forge_meta.${name}() from public,anon,authenticated,service_role;`).join('\n');
  return {fixtureOnly:true,bodyDeliveryProof:false,workpiece,objectId,key,setup,install,
    workers:functions.map(name=>({sql:`set local request.jwt.claims='{"role":"service_role"}';select forge_meta.${name}()`,user:'postgres'})),
    cleanup:service(`set local storage.allow_delete_query='true';delete from storage.objects where id=${lit(objectId)};delete from tongs.workpiece_files where workpiece_id=${lit(workpiece)}`)+functions.map(name=>`drop function forge_meta.${name}();`).join('\n')};
}

export function buildSyntheticNativeConstruction({operationId, bodies, metadataSample, metadataSampleBody, brandContentType, identityAlreadySeeded=false}) {
  assert.ok(Array.isArray(bodies) && bodies.length === 475 && bodies.reduce((n,b) => n+b.bytes.length,0) === 447475, 'exact_native_body_set');
  const ids = makeSyntheticNativeExecutionIds(operationId);
  const rows = bodies.map((body, index) => {
    const key = index === 0 ? `workpieces/${ids.workpiece}/manifest.json`
      : index === 1 ? `workspaces/${ids.workspace}/er1-native/brand.${brandContentType === 'video/mp4' ? 'mp4' : 'webm'}`
        : [2,3,4,5,6,11].includes(index) ? `workspaces/${ids.unresolvedWorkspace}/er1-native/object-${index}.bin`
          : `workpieces/${ids.workpiece}/stt/er1-native-${index}.bin`;
    const type = index === 1 ? brandContentType : body.contentType;
    const metadata = expectedMetadata(metadataSample, metadataSampleBody, body.bytes, type);
    if (Object.hasOwn(metadata, 'lastModified')) metadata.lastModified = '2026-08-01T00:00:00.000Z';
    return {...body, objectId: makeId(operationId, `source-object-${index}`), sourceVersion: `synthetic-source-${index}`,
      key, contentType: type, metadata,
      userMetadata: index % 3 === 0 ? null : index % 3 === 1 ? {} : {synthetic_metadata: {preserved: true, index}},
      disposition: index === 2 ? 'quarantined' : [1,3].includes(index) ? 'historical-approved'
        : index === 4 ? 'historical-retired' : index === 5 ? 'historical-revoked' : [6,11].includes(index) ? 'unresolved' : 'ordinary'};
  });
  const objectValues = rows.map(row => `(${lit(row.objectId)},'forge-workpieces',${lit(row.key)},${json(row.metadata)},${row.userMetadata === null ? 'null' : json(row.userMetadata)},${lit(row.sourceVersion)},'2026-08-01T00:00:00Z','2026-08-01T00:00:00Z',false,false,null)`).join(',\n');
  const ghostKey = `workspaces/${ids.unresolvedWorkspace}/er1-native/deleted-ghost.bin`;
  const ghostMetadata = {size: 1, eTag: 'SYNTHETIC-ABSENT-GHOST'};
  const sql = `begin;set local statement_timeout='30s';set local lock_timeout='2s';set local timezone='UTC';
set local session_replication_role='replica';
${identityAlreadySeeded?'':identityInserts(ids)}
insert into storage.objects(id,bucket_id,name,metadata,user_metadata,version,created_at,updated_at,is_versioned,is_delete_marker,archived_at) values ${objectValues},
(${lit(ids.deletedObject)},'forge-workpieces',${lit(ghostKey)},${json(ghostMetadata)},null,'synthetic-deleted-ghost','2026-08-01T00:00:00Z','2026-08-01T00:00:00Z',false,false,null);
insert into tongs.workpiece_files(workpiece_id,path,file_type,content_type,bytes,hash_algo,hash_value,storage_bucket,storage_key,written_by_tool,written_by_tool_version,written_by_lane)
values(${lit(ids.workpiece)},'manifest.json','manifest','application/json',${rows[0].bytes.length},'sha256',${lit(rows[0].sha256)},'forge-workpieces',${lit(rows[0].key)},'synthetic-native','1','native-fixture-construction');
insert into tongs.brand_profiles(id,workspace_id,internal_label,created_by,updated_by) values(${lit(ids.profile)},${lit(ids.workspace)},'SYNTHETIC native video',${lit(ids.actor)},${lit(ids.actor)});
insert into tongs.brand_assets(id,workspace_id,profile_id,role,internal_label,created_by) values(${lit(ids.brandAsset)},${lit(ids.workspace)},${lit(ids.profile)},'video_intro','SYNTHETIC native video',${lit(ids.actor)});
insert into tongs.brand_asset_revisions(id,workspace_id,asset_id,revision,role,state,storage_key,mime_type,operation_id,operation_fingerprint,created_by)
values(${lit(ids.brandRevision)},${lit(ids.workspace)},${lit(ids.brandAsset)},1,'video_intro','pending',${lit(rows[1].key)},${lit(brandContentType)},'synthetic-native-original',${lit(rows[1].sha256)},${lit(ids.actor)});
set local session_replication_role='origin';
${VERIFY_NATIVE_FOREIGN_KEYS_SQL}
set constraints all immediate;commit;`;
  return {schema: 'forge.h444-er1-synthetic-construction.v1', evidenceKind: 'synthetic-only', ids, rows,
    ghost: {objectId: ids.deletedObject, key: ghostKey, version: 'synthetic-deleted-ghost'}, sql,
    fixtureConstructionOnly: true, constructionIsAdmissionProof: false,
    originalBodyDelivery: 'UNDISCHARGED_SYNTHETIC_METADATA_ONLY', certified: false};
}

/** Executes only through reviewed target-bound adapters. Any unsupported shape,
 * ambiguity or missing proof returns HOLD without replaying a provider request. */
export async function exerciseSyntheticRecoveryNative(adapters, options) {
  const evidence = [], state = {phase: 'preflight', providerAttempts: 0};
  const now = typeof adapters?.now === 'function' ? adapters.now : () => new Date();
  let bounds;
  const checkWindow = () => { const value = +new Date(now());assert.ok(value >= bounds.start && value < bounds.cutoff, 'native_dispatch_window_closed'); };
  const record = (name, details = {}) => { evidence.push({name, ...details}); };
  const sql = async (text, user = 'postgres') => { checkWindow();const result=await adapters.sql(text,user);checkWindow();return result; };
  const qjson = async text => parse(await sql(text));
  const http = async (relative, settings) => { checkWindow();state.providerAttempts++;const response=await adapters.http(relative,settings);checkWindow();assert.ok(response && Number.isInteger(response.status) && Buffer.isBuffer(response.body),'native_HTTP_adapter_result');return response; };
  const nativeProbe=async bytes=>{checkWindow();const result=await adapters.nativeProbe(bytes);checkWindow();return result;};
  const claimPair=async(statements,label)=>{
    if(typeof adapters.concurrentSql==='function'){
      checkWindow();
      const barrierKey='er1-'+label+'-'+sha(options.operationId+':'+label).slice(0,16);
      const result=await adapters.concurrentSql(statements,{barrierKey});checkWindow();
      assert.ok(Array.isArray(result?.outputs)&&result.outputs.length===2,'native_pair_outputs');
      const claims=result.outputs.map(parse),pids=claims.map(row=>row.backendPid).sort((a,b)=>a-b);
      assert.equal(new Set(pids).size,2,'native_pair_distinct_PIDs');
      assert.equal(result.proof?.overlapVerified,true,'native_overlap_not_observed');
      assert.equal(result.proof?.observerSource,'pg_stat_activity','native_pair_observer_source');
      assert.deepEqual([...result.proof.waitingBackendPids].sort((a,b)=>a-b),pids,'native_pair_both_workers_waiting_at_barrier');
      assert.match(result.proof.barrierReceiptSha256??'',hashPattern,'native_pair_barrier_receipt');
      return {claims,overlapProven:true,barrierReceiptSha256:result.proof.barrierReceiptSha256};
    }
    const claims=await Promise.all(statements.map(statement=>qjson(`begin;${statement.sql};commit;`)));
    return {claims,overlapProven:false,barrierReceiptSha256:null};
  };
  const deniedHTTP=(response,name,quarantine=false)=>{
    assert.ok([400,401,403,404].includes(response.status),`${name}_not_an_authority_denial`);
    let failure;try{failure=JSON.parse(response.body.toString('utf8'));}catch{throw new Error(`${name}_structured_denial_required`);}
    const status=Number(failure.statusCode??failure.status??response.status);
    const message=String(failure.message??failure.error??'');
    if(quarantine) assert.match(message,/quarantine|reappearance|PF002/i,`${name}_expected_quarantine_denial`);
    else assert.ok([401,403,404].includes(status)||/row.level security|not found|unauthorized|access denied|jwt|permission denied/i.test(message),`${name}_expected_access_denial`);
  };
  const expectError = async (name, text, codes, user = 'postgres') => {
    try { await sql(text, user); } catch (error) {
      const code = error?.sqlState ?? /(?:^|\b)(42501|23503|23505|23514|PF001|PF002|PF003|55000)(?:\b|:)/.exec(error?.message ?? '')?.[1];
      assert.ok(codes.includes(code), `${name}_unexpected_SQLSTATE`);record(name,{sqlState:code});return;
    }
    throw new Error(`${name}_expected_rejection_missing`);
  };
  try {
    bounds = requireDispatch(options);
    for (const method of ['sql','http','nativeProbe','journal']) assert.equal(typeof adapters?.[method], 'function', `reviewed_${method}_adapter_required`);
    if(options.probeDiagnosticsOnly===true)assert.equal(typeof adapters?.captureProbeDiagnostics,'function','reviewed_probe_diagnostic_adapter_required');
    if(options.scenario==='lost-response')for(const method of ['discardActualResponse','holdJournal'])assert.equal(typeof adapters?.[method],'function',`reviewed_${method}_adapter_required`);
    checkWindow();
    const identity = await qjson(`select jsonb_build_object('systemId',(select system_identifier::text from pg_catalog.pg_control_system()),'database',current_database(),'lineage',(select lineage from forge_meta.database_lineage where singleton),'count',(select count(*) from supabase_migrations.schema_migrations),'head',(select max(version) from supabase_migrations.schema_migrations),'replicationRole',current_setting('session_replication_role'));`);
    assert.equal(identity.systemId, options.postgresSystemId, 'actual_native_target_changed');
    assert.equal(identity.lineage, 'baseline-v1', 'native_proof_is_not_H_bootstrap');
    assert.equal(identity.count, 55, 'current_B1_count');assert.equal(identity.head, '20261211234322', 'current_B1_head');
    assert.equal(identity.replicationRole, 'origin', 'construction_trigger_state');
    record('actual-target-and-B1-membership',{systemId:identity.systemId,head:identity.head,count:identity.count});
    const triggerBefore=scalar(await sql(NATIVE_TRIGGER_FINGERPRINT_SQL)), constraintsBefore=scalar(await sql(NATIVE_CONSTRAINT_FINGERPRINT_SQL));
    const preCapacityFinancialBefore=scalar(await sql(NATIVE_FINANCIAL_FINGERPRINT_SQL)), historyBefore=scalar(await sql(NATIVE_HISTORY_FINGERPRINT_SQL));
    let financialBefore=preCapacityFinancialBefore;
    const specialTriggers=Number(scalar(await sql(`select count(*) from pg_trigger t where not t.tgisinternal and t.tgenabled in('A','R') and t.tgrelid=any(array['auth.users'::regclass,'tongs.orgs'::regclass,'tongs.workspaces'::regclass,'tongs.workspace_members'::regclass,'tongs.episodes'::regclass,'tongs.platform_operators'::regclass,'storage.objects'::regclass,'tongs.workpiece_files'::regclass,'tongs.brand_profiles'::regclass,'tongs.brand_assets'::regclass,'tongs.brand_asset_revisions'::regclass]);`)));
    assert.equal(specialTriggers,0,'unreviewed_ALWAYS_REPLICA_construction_trigger');
    const emptyObservationWrite='insert into tongs.storage_recovery_generations(run_id) select null::uuid where false;';
    await observeNativePositiveWrite(sql,value=>evidence.push(value),'observer-selfcheck',emptyObservationWrite);
    const beforeSentinel=evidence.length;let sentinelCaught=false;
    const sentinel='SYNTHETIC native positive observation sentinel';
    try{
      await observeNativePositiveWrite(sql,value=>evidence.push(value),'observer-selfcheck',emptyObservationWrite+`raise exception ${lit(sentinel)} using errcode='23514';`);
    }catch(error){assert.equal(error.sqlState,'23514','actual_observer_sentinel_state');sentinelCaught=true;}
    assert.equal(sentinelCaught,true,'actual_observer_must_capture_failure');
    const sentinelResult=evidence.slice(beforeSentinel).find(row=>row.name==='actual-positive-write-result');
    assert.equal(sentinelResult?.messageSha256,sha(sentinel),'actual_observer_sentinel_hash');
    assert.equal(scalar(await sql('select count(*) from tongs.storage_recovery_generations;')),'0','observer_selfcheck_must_not_create_generations');
    record('actual-positive-write-observer-selfcheck',{zeroRows:true,successAndErrorObserved:true,fixtureInstrumentationOnly:true});
    const ids=makeSyntheticNativeExecutionIds(options.operationId);
    state.phase='synthetic-identity-construction';
    const identitySeed=buildSyntheticNativeIdentitySeed(options.operationId);
    await sql(identitySeed.sql);
    assert.equal(scalar(await sql(NATIVE_TRIGGER_FINGERPRINT_SQL)),triggerBefore,'identity_seed_trigger_modes_changed');
    assert.equal(scalar(await sql(NATIVE_CONSTRAINT_FINGERPRINT_SQL)),constraintsBefore,'identity_seed_constraint_contract_changed');
    record('canonical-synthetic-identities-constructed',{financialActivation:false,constructionIsAdmissionProof:false,allForeignKeysReadValidated:true});
    let finiteCapacity=false;
    if(options.finiteCapacityFixtureReviewed===true){
      const runtimeRows=await qjson(`select coalesce(jsonb_agg(jsonb_build_object('revision',revision,'financialEnvironment',financial_environment,'reason',reason,'actorId',actor_id) order by revision),'[]'::jsonb) from tongs.financial_runtime_environment_revisions;`);
      validateNativeCapacityEnvironment(runtimeRows,options.capacityEnvironmentProfile);
      const runtimeEnvironmentBefore=scalar(await sql(NATIVE_RUNTIME_ENVIRONMENT_FINGERPRINT_SQL));
      const seed=buildFiniteSyntheticCapacitySeed(options.operationId,{environmentProfile:options.capacityEnvironmentProfile});
      await sql(seed.sql);
      const runtimeEnvironmentAfter=scalar(await sql(NATIVE_RUNTIME_ENVIRONMENT_FINGERPRINT_SQL));
      if(seed.environmentSeeded===false)assert.equal(runtimeEnvironmentAfter,runtimeEnvironmentBefore,'canonical_runtime_seed_mutated');
      const entitlement=await qjson(`select tongs._storage_capacity_entitlement(${lit(ids.actor)});`);
      assert.equal(entitlement.total_bytes,seed.expectedBytes,'canonical_finite_Test_storage_entitlement');
      assert.equal(entitlement.financial_environment,'test','finite_fixture_is_not_Test_mode');
      financialBefore=scalar(await sql(NATIVE_FINANCIAL_FINGERPRINT_SQL));finiteCapacity=true;
      record('canonical-finite-synthetic-Test-capacity-fixture',{receiptId:seed.receiptId,subscriptionId:seed.subscriptionId,expectedBytes:seed.expectedBytes,
        environmentProfile:seed.environmentProfile,canonicalRuntimeSeedPreserved:seed.environmentSeeded===false,environmentSeeded:seed.environmentSeeded,
        runtimeEnvironmentBeforeSha256:runtimeEnvironmentBefore,runtimeEnvironmentAfterSha256:runtimeEnvironmentAfter,
        preCapacityFixtureStateSha256:preCapacityFinancialBefore,seededFinancialSha256:financialBefore,syntheticFinancialRecordsCreated:true,providerActivation:false,externalCall:false});
    }
    // A separate ordinary temporary-path fixture observes the pinned provider's
    // metadata shape. It creates no canonical asset or recovery authority.
    state.phase='provider-metadata-canary';
    const canary=Buffer.from('SYNTHETIC ER1 metadata capability fixture');
    const canaryKey=`workpieces/${ids.workpiece}/_uploads/native-${options.operationId}/chunks/0.part`;
    const canaryWrite=await http(objectPath(canaryKey),{method:'POST',role:'service_role',body:canary,headers:{'content-type':'application/octet-stream','cache-control':'max-age=3600','x-upsert':'false'}});
    assert.ok([200,201].includes(canaryWrite.status),'native_provider_canary_rejected');
    const metadataSample=await qjson(`select metadata from storage.objects where bucket_id='forge-workpieces' and name=${lit(canaryKey)};`);
    const canaryDelete=await http('/object/forge-workpieces',{method:'DELETE',role:'service_role',body:Buffer.from(JSON.stringify({prefixes:[canaryKey]})),headers:{'content-type':'application/json'}});
    assert.ok([200,204].includes(canaryDelete.status),'native_provider_canary_cleanup_failed');
    assert.equal(scalar(await sql(`select count(*) from storage.objects where bucket_id='forge-workpieces' and name=${lit(canaryKey)};`)),'0','canary_metadata_retained');
    record('actual-provider-metadata-shape',{keys:Object.keys(metadataSample).sort(),canaryRemoved:true});
    const fixture=makeSyntheticNativeBodies({workspaceId:ids.workspace,workpieceId:ids.workpiece,brandBody:options.brandBody});
    const construction=buildSyntheticNativeConstruction({operationId:options.operationId,bodies:fixture.bodies,metadataSample,metadataSampleBody:canary,brandContentType:options.brandContentType,identityAlreadySeeded:true});
    state.phase='synthetic-construction';
    await sql(construction.sql);
    assert.equal(scalar(await sql(NATIVE_TRIGGER_FINGERPRINT_SQL)),triggerBefore,'trigger_modes_changed');
    assert.equal(scalar(await sql(NATIVE_CONSTRAINT_FINGERPRINT_SQL)),constraintsBefore,'constraint_contract_changed');
    await sql(VERIFY_NATIVE_FOREIGN_KEYS_SQL);
    record('synthetic-metadata-construction',{bodies:475,bytes:447475,triggerModesRestored:true,allForeignKeysReadValidated:true,admissionProof:false,oldStorageHTTP:'UNDISCHARGED'});
    const rows=construction.rows;
    // Establish real original operator classifications through canonical paths.
    state.phase='original-source-authority';
    const quarantine=await qjson(operator(ids.operator,`select tongs.observe_storage_quarantine(array[${lit(rows[2].objectId)}::uuid,${lit(ids.deletedObject)}::uuid])`));
    await sql(operator(ids.operator,`select tongs.approve_storage_quarantine(${lit(quarantine.id)},${lit(quarantine.manifest_sha256)},'SYNTHETIC native quarantine evidence')`));
    const observations={};
    await sql(`update tongs.workspaces set created_by=null where id=${lit(ids.workspace)};`);
    for(const index of [1,3,4,5]) {
      const observed=await qjson(operator(ids.operator,`select tongs.observe_storage_historical_accounting(array[${lit(rows[index].objectId)}::uuid])`));observations[index]=observed;
      await sql(operator(ids.operator,`select tongs.approve_storage_historical_accounting(${lit(observed.id)},${lit(observed.manifest_sha256)},${lit(rows[index].sha256)},'SYNTHETIC native accounting evidence')`));
    }
    await sql(`update tongs.workspaces set created_by=${lit(ids.actor)} where id=${lit(ids.workspace)};`);
    await qjson(operator(ids.operator,`select tongs.observe_storage_historical_accounting(array[${lit(rows[11].objectId)}::uuid])`));
    // This immutable row is explicitly fixture arrangement, not proof of a
    // successful admitted ordinary overwrite in a financially inactive DB.
    await sql(`insert into tongs.storage_historical_retirements(object_id,operation,successor_identity,actor_role) values(${lit(rows[4].objectId)},'UPDATE',null,'SYNTHETIC_FIXTURE_CONSTRUCTION');`);
    await sql(operator(ids.operator,`select tongs.revoke_storage_historical_accounting(${lit(observations[5].id)},'SYNTHETIC native prior revocation')`));
    const ghostIdentity=await qjson(`select tongs._storage_quarantine_identity(o) from storage.objects o where id=${lit(ids.deletedObject)};`);
    await sql(service(`set local storage.allow_delete_query='true';delete from storage.objects where id=${lit(ids.deletedObject)}`));
    const sourceWorkers=[ids.sourceWorker,ids.sourceWorker2];
    const sourceAdmissionState=()=>qjson(`select jsonb_build_object('transactionIsolation',current_setting('transaction_isolation'),'nativeGate',(select to_jsonb(g) from tongs.native_media_gate g where id),'nativeLeaseCount',(select count(*) from tongs.native_media_leases),'brandLeaseCount',(select count(*) from tongs.brand_video_inspection_leases),'nativeLeases',(select coalesce(jsonb_agg(to_jsonb(l) order by worker_id),'[]'::jsonb) from (select * from tongs.native_media_leases order by worker_id limit 8) l),'brandLeases',(select coalesce(jsonb_agg(to_jsonb(l) order by worker_id),'[]'::jsonb) from (select * from tongs.brand_video_inspection_leases order by worker_id limit 8) l),'revision',(select to_jsonb(r) from tongs.brand_asset_revisions r where id=${lit(ids.brandRevision)}),'workspace',(select to_jsonb(w) from tongs.workspaces w where id=${lit(ids.workspace)}));`);
    const sourceAdmissionBefore=await sourceAdmissionState();
    record('actual-source-claim-preconditions',{observation:sourceAdmissionBefore});
    assert.equal(sourceAdmissionBefore.nativeLeaseCount,0,'source_claim_fixture_native_leases_not_empty');
    assert.equal(sourceAdmissionBefore.brandLeaseCount,0,'source_claim_fixture_brand_leases_not_empty');
    const sourcePair=await claimPair(sourceWorkers.map((worker,n)=>({sql:`set local request.jwt.claims='{"role":"service_role"}';select jsonb_build_object('backendPid',pg_backend_pid(),'claim',tongs.claim_brand_video_inspection(${lit(ids.brandRevision)},${lit(ids.actor)},${lit(worker)}))`,user:'postgres',tag:`er1source-${sha(options.operationId).slice(0,16)}-${n}`})),'source-claim');
    const sourceClaims=sourcePair.claims;
    record('actual-source-claim-pair-before-assertion',{...sourcePair});
    const sourceAdmissionAfter=await sourceAdmissionState();
    record('actual-source-claim-post-state',{observation:sourceAdmissionAfter});
    assert.equal(new Set(sourceClaims.map(claim=>claim.backendPid)).size,2,'two_actual_native_source_SQL_sessions_required');
    assert.equal(sourceClaims.filter(claim=>claim.claim?.acquired===true).length,1,'canonical_source_inspection_concurrency');
    assert.equal(sourceAdmissionAfter.nativeLeaseCount,1,'source_claim_must_commit_one_native_lease');
    assert.equal(sourceAdmissionAfter.brandLeaseCount,1,'source_claim_must_commit_one_brand_lease');
    assert.equal(sourceAdmissionAfter.revision.inspection_object_id,rows[1].objectId,'source_claim_must_commit_object_binding');
    assert.equal(sourceAdmissionAfter.revision.inspection_object_version,rows[1].sourceVersion,'source_claim_must_commit_version_binding');
    const sourceWorker=sourceWorkers[sourceClaims.findIndex(claim=>claim.claim?.acquired===true)];
    const originalProbe=await nativeProbe(Buffer.from(options.brandBody));
    assert.equal(originalProbe.sha256,rows[1].sha256,'native_source_probe_hash');assert.equal(originalProbe.bytes,rows[1].bytes.length,'native_source_probe_bytes');
    for(const value of ['width','height','durationMs'])assert.ok(Number.isSafeInteger(originalProbe[value])&&originalProbe[value]>= (value==='durationMs'?0:1),'native_source_probe_shape');
    assert.equal(typeof originalProbe.hasAudio,'boolean','native_source_probe_audio');assert.match(originalProbe.sandboxReceiptSha256??'',hashPattern,'native_source_sandbox_receipt');
    await sql(service(`select tongs.complete_brand_video_inspection(${lit(sourceWorker)},${lit(ids.brandRevision)},${lit(ids.actor)},${lit(rows[1].objectId)},${lit(rows[1].sourceVersion)},${lit(rows[1].sha256)},${rows[1].bytes.length},${originalProbe.width},${originalProbe.height},${originalProbe.durationMs},${originalProbe.hasAudio})`));
    const originalBrand=scalar(await sql(`select encode(extensions.digest(convert_to(to_jsonb(r)::text,'UTF8'),'sha256'),'hex') from tongs.brand_asset_revisions r where id=${lit(ids.brandRevision)};`));
    record('canonical-original-inspection',{actualSandboxReceipt:originalProbe.sandboxReceiptSha256,oldStorageHTTP:'UNDISCHARGED',attestationSha256:originalBrand,distinctBackendPids:sourceClaims.map(claim=>claim.backendPid),admittedWorkers:1,concurrentOverlapProven:sourcePair.overlapProven,barrierReceiptSha256:sourcePair.barrierReceiptSha256});
    state.phase='native-resource-quotas';
    assert.equal(scalar(await sql('select count(*) from tongs.native_media_leases;')),'0','unexpected_preexisting_native_lease');
    const quotaOrgs=[makeId(options.operationId,'quota-org-c'),makeId(options.operationId,'quota-org-d')];
    const quotaSpaces=[ids.workspace,...['b','c','d'].map(x=>makeId(options.operationId,'quota-space-'+x))];
    const quotaWorkers=['a','b','c','d','replacement'].map(x=>makeId(options.operationId,'quota-worker-'+x));
    await sql(`insert into tongs.orgs(id,name,created_by) values ${quotaOrgs.map(id=>`(${lit(id)},'SYNTHETIC native quota fixture',${lit(ids.actor)})`).join(',')};
insert into tongs.workspaces(id,name,created_by,org_id) values ${quotaSpaces.slice(1).map((id,n)=>`(${lit(id)},'SYNTHETIC native quota fixture',${lit(ids.actor)},${lit(n===0?ids.org:quotaOrgs[n-1])})`).join(',')};`);
    for(const [worker,workspace,expected] of [[0,0,true],[1,1,false],[2,2,true],[3,3,false]]){
      const claim=await qjson(service(`select tongs.acquire_native_media_inspection(${lit(quotaWorkers[worker])},${lit(quotaSpaces[workspace])},${lit(ids.actor)})`));
      assert.equal(claim.acquired,expected,'canonical_native_global_or_per_org_quota');
    }
    await expectError('native-quota-unrelated-actor-denied',service(`select tongs.acquire_native_media_inspection(${lit(makeId(options.operationId,'quota-unrelated'))},${lit(ids.workspace)},${lit(ids.otherActor)})`),['42501']);
    // Expiry is explicit synthetic clock-fixture arrangement; expiry pruning
    // and stale-worker release are exercised through canonical functions.
    await sql(`update tongs.native_media_leases set expires_at=clock_timestamp()-interval '1 second' where worker_id=${lit(quotaWorkers[0])};`);
    const replacementQuota=await qjson(service(`select tongs.acquire_native_media_inspection(${lit(quotaWorkers[4])},${lit(ids.workspace)},${lit(ids.actor)})`));
    assert.equal(replacementQuota.acquired,true,'expired_native_quota_not_reclaimed');
    await sql(service(`select tongs.release_native_media_inspection(${lit(quotaWorkers[0])})`));
    assert.equal(scalar(await sql(`select count(*) from tongs.native_media_leases where worker_id=${lit(quotaWorkers[4])};`)),'1','stale_native_release_cleared_successor');
    await sql(service(`select tongs.release_native_media_inspection(${lit(quotaWorkers[4])});select tongs.release_native_media_inspection(${lit(quotaWorkers[2])})`));
    assert.equal(scalar(await sql('select count(*) from tongs.native_media_leases;')),'0','native_quota_fixture_leases_remain');
    record('actual-global-per-org-native-quotas',{globalMaximum:2,perOrgMaximum:1,unrelatedActorDenied:true,expiryArrangement:'synthetic-past-timestamp',expiredLeaseReclaimed:true,staleReleaseConservedSuccessor:true,remainingLeases:0});
    state.phase='provider-current-source-preflight';
    const source=await qjson(`select jsonb_agg(jsonb_build_object('id',o.id,'version',o.version,'key',o.name,'identity',tongs._storage_quarantine_identity(o),'userMetadata',o.user_metadata,'userMetadataIsSqlNull',o.user_metadata is null,'providerShape',jsonb_build_object('archivedAt',o.archived_at,'isVersioned',o.is_versioned,'isDeleteMarker',o.is_delete_marker),'bucketVersioningStatus',b.versioning_status::text,'rawSha256',encode(extensions.digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex')) order by o.id) from storage.objects o join storage.buckets b on b.id=o.bucket_id where o.id=any(array[${rows.map(row=>lit(row.objectId)+'::uuid').join(',')}]);`);
    assert.equal(source.length,475,'synthetic_source_row_count');
    const sourceMap=new Map(source.map(row=>[row.id,row]));
    for(const row of rows) {
      const original=sourceMap.get(row.objectId);
      assert.deepEqual(original.userMetadata,row.userMetadata,'synthetic_source_user_metadata_changed_before_intent');
      assert.equal(original.userMetadataIsSqlNull,row.userMetadata===null,'synthetic_source_SQL_null_changed_before_intent');
      assert.deepEqual(original.providerShape,{archivedAt:null,isVersioned:false,isDeleteMarker:false},'unsupported_source_provider_versioning_state');
      assert.equal(original.bucketVersioningStatus,'DISABLED','unsupported_source_bucket_versioning_state');
    }
    record('actual-provider-current-source-shape',{objects:source.length,archivedObjects:0,versionedObjects:0,
      deleteMarkers:0,bucketVersioningStatus:'DISABLED',sourceAndBucketUnmodified:true});
    const sourceSetSha=sha(JSON.stringify({live:source,deleted:[ghostIdentity]}));
    const originalAuthority=scalar(await sql(NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL));
    state.phase='private-run-and-intents';
    await sql(`insert into tongs.storage_recovery_local_target(postgres_system_identifier,target_database,storage_login,migration_manifest_sha256,final_tail_version,independent_package_review_sha256,target_binding_sha256,isolation_receipt_sha256,owner_execution_authorization_sha256)
values(${lit(identity.systemId)},${lit(identity.database)},'supabase_storage_admin',${lit(options.migrationManifestSha256)},${lit(identity.head)},${lit(options.independentReviewSha256)},${lit(options.targetBindingSha256)},${lit(options.isolationSha256)},${lit(options.ownerAuthorizationSha256)});`);
    const targetId=scalar(await sql('select target_id from tongs.storage_recovery_local_target where singleton;'));
    await sql(`insert into tongs.storage_recovery_snapshots(snapshot_id,source_project_ref,source_snapshot_ref,accepted_ciphertext_sha256,accepted_review_sha256,accepted_closeout_sha256,original_inventory_sha256,original_financial_sha256,original_canonical_references_sha256)
values(${lit(ids.snapshot)},'zzzzzzzzzzzzzzzzzzzz',${lit('SYNTHETIC-NATIVE:'+options.operationId)},${lit(sha('SYNTHETIC-CIPHERTEXT-NOT-ACCEPTED-EVIDENCE'))},${lit(options.independentReviewSha256)},${lit(sha('SYNTHETIC-CLOSEOUT'))},${lit(sourceSetSha)},${lit(financialBefore)},${lit(originalBrand)});
insert into tongs.storage_recovery_runs(run_id,snapshot_id,target_id,target_kind,lineage,privilege_lane,target_binding_sha256,isolation_receipt_sha256,owner_execution_authorization_sha256,independent_package_review_sha256,handling_reuse_decision_sha256,migration_manifest_sha256,final_tail_version,expected_generation_count,expected_body_count,expected_body_bytes)
values(${lit(ids.run)},${lit(ids.snapshot)},${lit(targetId)},'isolated-local','baseline-v1','restrictive',${lit(options.targetBindingSha256)},${lit(options.isolationSha256)},${lit(options.ownerAuthorizationSha256)},${lit(options.independentReviewSha256)},${lit(sha('SYNTHETIC-NO-AUTHENTIC-HANDLING'))},${lit(options.migrationManifestSha256)},${lit(identity.head)},476,475,447475);
insert into tongs.storage_recovery_run_phases(run_id,phase,receipt_sha256) values(${lit(ids.run)},'prepared',${lit(sha('SYNTHETIC-PREPARED'))});`);
    const intents=rows.map(row=>{const original=sourceMap.get(row.objectId);return `(${lit(makeId(options.operationId,'intent-'+row.index))},${lit(ids.run)},${lit(row.objectId)},${lit(row.sourceVersion)},${json(original.identity)},'forge-workpieces',${lit(row.key)},${lit(original.rawSha256)},encode(extensions.digest(convert_to((${json(row.metadata)}${Object.hasOwn(row.metadata,'lastModified')?"-'lastModified'":''})::text,'UTF8'),'sha256'),'hex'),${lit(Object.hasOwn(row.metadata,'lastModified')?'last-modified-window-v1':'exact-sha256')},false,${lit(row.sha256)},${row.bytes.length},${lit(sha('SYNTHETIC-BODY:'+row.sha256))},${lit(options.independentReviewSha256)},${lit(options.ownerAuthorizationSha256)},${lit(options.notBefore)},${lit(options.expiresAt)},${lit(original.userMetadataIsSqlNull?'storage-1.104.7-null-to-empty-user-v1':'storage-1.104.7-exact-user-v1')})`;});
    await sql(`insert into tongs.storage_recovery_candidate_intents(intent_id,run_id,source_object_id,source_version,source_identity,bucket_id,object_key,expected_old_object_sha256,permitted_new_metadata_sha256,permitted_metadata_policy,permitted_last_modified_null,expected_content_sha256,expected_bytes,authenticated_body_commitment_sha256,field_difference_review_sha256,window_authorization_sha256,valid_from,valid_until,provider_transport_policy) values ${intents.join(',\n')};`);
    const intentDigest=scalar(await sql(`select encode(extensions.digest(convert_to(jsonb_agg(to_jsonb(i) order by i.intent_id)::text,'UTF8'),'sha256'),'hex') from tongs.storage_recovery_candidate_intents i where run_id=${lit(ids.run)};`));
    checkWindow();const journal=await adapters.journal({evidenceKind:'synthetic-native',operationId:options.operationId,targetContainerId:options.targetContainerId,postgresSystemId:identity.systemId,runId:ids.run,closedIntentInventorySha256:intentDigest,programClosureSha256:options.programClosureSha256});checkWindow();
    assert.equal(journal?.durable,true,'external_attempt_journal_not_durable');assert.equal(journal?.independentlyReviewed,true,'external_attempt_journal_not_reviewed');assert.match(journal?.sha256??'',hashPattern,'external_attempt_journal_digest');
    await sql(`insert into tongs.storage_recovery_attempts(run_id,attempt_id,closed_intent_inventory_sha256,independently_reviewed_attempt_journal_sha256) values(${lit(ids.run)},${lit(makeId(options.operationId,'attempt'))},${lit(intentDigest)},${lit(journal.sha256)});
insert into tongs.storage_recovery_run_phases(run_id,phase,receipt_sha256) values(${lit(ids.run)},'placement-open',${lit(journal.sha256)});`);
    record('closed-attempt-before-placement',{intents:475,bytes:447475,journalSha256:journal.sha256,maximumAttempts:1,automaticRetries:0});
    state.phase='provider-probe-compatibility';
    const shapeVariant=changes=>`jsonb_populate_record(null::storage.objects,to_jsonb(o)||${json(changes)})`;
    const sourceShapes=await qjson(`select jsonb_build_object(
'current',tongs._storage_recovery_current_source_supported(o),
'archived',tongs._storage_recovery_current_source_supported(${shapeVariant({archived_at:'2026-08-01T00:00:00.000Z'})}),
'versioned',tongs._storage_recovery_current_source_supported(${shapeVariant({is_versioned:true})}),
'deleted',tongs._storage_recovery_current_source_supported(${shapeVariant({is_delete_marker:true})}),
'unknown',tongs._storage_recovery_current_source_supported(${shapeVariant({is_versioned:null})})) from storage.objects o where id=${lit(rows[2].objectId)};`);
    assert.deepEqual(sourceShapes,{current:true,archived:false,versioned:false,deleted:false,unknown:false},'actual_current_source_shape_policy');
    record('actual-current-source-shape-policy',sourceShapes);
    const policyRow=name=>`jsonb_populate_record(null::tongs.storage_recovery_candidate_intents,${json({provider_transport_policy:name})})`;
    const metadataPolicies=await qjson(`select jsonb_build_object(
'strictNullToEmpty',tongs._storage_recovery_user_metadata_allowed(${policyRow('strict-tuple-v1')},null::jsonb,'{}'::jsonb),
'sqlNullToEmpty',tongs._storage_recovery_user_metadata_allowed(${policyRow('storage-1.104.7-null-to-empty-user-v1')},null::jsonb,'{}'::jsonb),
'jsonNullToEmpty',tongs._storage_recovery_user_metadata_allowed(${policyRow('storage-1.104.7-null-to-empty-user-v1')},'null'::jsonb,'{}'::jsonb),
'nonemptyToEmpty',tongs._storage_recovery_user_metadata_allowed(${policyRow('storage-1.104.7-null-to-empty-user-v1')},'{"kept":1}'::jsonb,'{}'::jsonb),
'exactNonempty',tongs._storage_recovery_user_metadata_allowed(${policyRow('storage-1.104.7-exact-user-v1')},'{"kept":1}'::jsonb,'{"kept":1}'::jsonb),
'unknownPolicy',tongs._storage_recovery_user_metadata_allowed(${policyRow('UNAPPROVED-POLICY')},null::jsonb,'{}'::jsonb));`);
    assert.deepEqual(metadataPolicies,{strictNullToEmpty:false,sqlNullToEmpty:true,jsonNullToEmpty:false,
      nonemptyToEmpty:false,exactNonempty:true,unknownPolicy:false},'actual_provider_user_metadata_policy');
    record('actual-provider-user-metadata-policy',metadataPolicies);
    const probeRow=rows[2],probeChecks=buildNativeProviderProbeChecks(probeRow,ids.otherActor);
    const probeState=()=>qjson(`select jsonb_build_object('row',to_jsonb(o),'bucket',(select to_jsonb(b) from storage.buckets b where id='forge-workpieces'),'objects',(select count(*) from storage.objects),'placements',(select count(*) from tongs.storage_recovery_placements),'attempts',(select count(*) from tongs.storage_recovery_attempts),'intents',(select count(*) from tongs.storage_recovery_candidate_intents)) from storage.objects o where o.id=${lit(probeRow.objectId)};`);
    const beforeProbes=await probeState();
    assert.equal(beforeProbes.placements,0,'probe_must_precede_first_candidate');
    if(options.probeDiagnosticsOnly===true){
      checkWindow();
      const diagnostic=await adapters.captureProbeDiagnostics({runId:ids.run,objectId:probeRow.objectId,originalProbeSql:probeChecks.rollback});
      checkWindow();
      assert.equal(diagnostic?.evidenceKind,'synthetic-probe-diagnostic-only');
      assert.equal(diagnostic.prototypeFunctionsUnchanged,true,'diagnostic_must_preserve_all_prototype_functions');
      assert.equal(diagnostic.instrumentationRemoved,true,'diagnostic_instrumentation_cleanup_required');
      assert.deepEqual(await probeState(),beforeProbes,'diagnostic_must_rollback_all_state');
      record('actual-native-probe-diagnostic',diagnostic);
      await verifyNativeProbeDiagnosticConservation(sql,{triggers:triggerBefore,constraints:constraintsBefore,
        history:historyBefore,financial:financialBefore,originalAuthority},
      observation=>record('actual-native-probe-diagnostic-conservation',observation));
      return {schema:NATIVE_EXECUTION_SCHEMA,status:'HOLD',reason:'SYNTHETIC_PROBE_DIAGNOSTIC_ONLY',phase:state.phase,evidence,
        providerAttempts:state.providerAttempts,automaticRetries:0,fixtureOnly:true,
        authenticRestoration:false,certified:false,resourcesOwnedByCaller:true};
    }
    for(const kind of ['rollback','savepoint','insertProbeRollback','insertFinalRollback']) {
      record('actual-provider-probe-dispatch',{kind,sqlSha256:sha(probeChecks[kind]),completed:false});
      await sql(probeChecks[kind],'supabase_storage_admin');
      assert.deepEqual(await probeState(),beforeProbes,'provider_probe_'+kind+'_changed_state');
      record('actual-provider-probe-'+kind,{originalTupleAndPrivateCountsUnchanged:true});
    }
    await expectError('actual-partial-provider-probe-commit-denied',probeChecks.partialCommit,['23514'],'supabase_storage_admin');
    for(const check of probeChecks.deniedInsert){
      await sql(check.sql,'supabase_storage_admin');
      record('actual-provider-'+check.name+'-denied',{sqlState:'PF002',exactBeforeGuardMessageVerifiedInsidePostgres:true});
    }
    for(const check of probeChecks.denied)
      await expectError('actual-provider-probe-'+check.name+'-drift-denied',check.sql,['PF002'],'supabase_storage_admin');
    await expectError('actual-provider-probe-wrong-role-denied',probeChecks.wrongRole,['PF002'],'supabase_storage_admin');
    await expectError('actual-provider-probe-wrong-login-denied',probeChecks.partialCommit,['PF002'],'postgres');
    assert.deepEqual(await probeState(),beforeProbes,'provider_probe_negatives_changed_state');
    record('actual-provider-probe-commit-and-drift-denials',{partialCommitDenied:true,originalTupleUnchanged:true,
      placements:0,attempts:beforeProbes.attempts,intents:beforeProbes.intents});
    // This independent tombstone check does not require restored live bodies.
    // Retain its actual response/state before a strict assertion can stop work.
    const ghostWrite=await http(objectPath(construction.ghost.key),{method:'POST',role:'service_role',body:Buffer.from('x'),headers:{'content-type':'application/octet-stream','x-upsert':'true'}});
    record('actual-deleted-quarantine-http-response',nativeHttpFailureSummary(ghostWrite));
    const ghostObjects=scalar(await sql(`select count(*) from storage.objects where bucket_id='forge-workpieces' and name=${lit(construction.ghost.key)};`));
    record('actual-deleted-quarantine-response',{...nativeHttpFailureSummary(ghostWrite),metadataRows:ghostObjects});
    const ghostDenial=requireNativeQuarantineWriteDenial(ghostWrite,ghostObjects);
    const ghostRead=await http(readPath(construction.ghost.key),{method:'GET',role:'service_role'});
    record('actual-deleted-quarantine-readback',nativeHttpFailureSummary(ghostRead));
    const ghostAbsence=requireNativeQuarantineReadAbsence(ghostRead,ghostObjects);
    record('actual-deleted-quarantine-reappearance-denied',{...ghostDenial,readbackStatus:ghostAbsence.status,objectStatus:ghostAbsence.objectStatus});
    state.phase='public-provider-placement';
    for(const row of rows) {
      const original=sourceMap.get(row.objectId);
      const uploadHeaders=nativeRecoveryUploadHeaders(row,original.userMetadata,original.userMetadataIsSqlNull);
      if(options.scenario==='lost-response'){
        // Separate fresh dispatch only. The adapter sends this actual candidate
        // write once and intentionally discards its response. No SQL/HTTP may
        // be attempted after ambiguity; caller must destroy the exact target.
        assert.equal(row.index,0,'lost_response_must_be_first_candidate');
        let ambiguity;
        try{
          checkWindow();state.providerAttempts++;
          await adapters.discardActualResponse(objectPath(row.key),{method:'POST',role:'service_role',body:Buffer.from(row.bytes),headers:uploadHeaders});
          throw new Error('actual_lost_response_adapter_did_not_discard');
        }catch(error){ambiguity=error;}
        assert.equal(ambiguity?.code,'AMBIGUOUS_OUTCOME','actual_ambiguous_request_receipt_required');
        assert.match(ambiguity.requestReceiptSha256??'',hashPattern,'actual_lost_request_receipt');
        checkWindow();
        const hold=await adapters.holdJournal({evidenceKind:'synthetic-native',operationId:options.operationId,runId:ids.run,
          attemptJournalSha256:journal.sha256,closedIntentInventorySha256:intentDigest,intentId:makeId(options.operationId,'intent-0'),
          requestReceiptSha256:ambiguity.requestReceiptSha256,disposition:'EXTERNAL_DURABLE_HOLD_WITH_TARGET_DESTRUCTION_REQUIRED',
          automaticRetries:0,databasePhaseUncancelled:true});checkWindow();
        assert.equal(hold?.durable,true,'lost_response_HOLD_journal_not_durable');assert.match(hold?.sha256??'',hashPattern,'lost_response_HOLD_journal_digest');
        record('actual-lost-response-external-HOLD',{requestReceiptSha256:ambiguity.requestReceiptSha256,holdJournalSha256:hold.sha256,
          oneCandidateRequestSent:true,responseIntentionallyDiscarded:true,automaticRetries:0,furtherSQLOrHTTPDispatched:false,
          databasePhaseUncancelled:true,targetDestructionRequired:true});
        return {schema:NATIVE_EXECUTION_SCHEMA,status:'HOLD',reason:'EXTERNAL_DURABLE_HOLD_WITH_TARGET_DESTRUCTION_REQUIRED',phase:state.phase,evidence,
          fixtureOnly:true,providerAttempts:state.providerAttempts,automaticRetries:0,databasePhaseUncancelled:true,
          remainingProofs:['exact-target destruction verified by caller','retained-target DB cancellation contract before authentic approval','full source-specific authentic recovery and independent completion'],
          resourcesOwnedByCaller:true,authenticRestoration:false,certified:false};
      }
      const response=await http(objectPath(row.key),{method:'POST',role:'service_role',body:Buffer.from(row.bytes),headers:uploadHeaders});
      if(![200,201].includes(response.status))record('actual-provider-placement-rejection',{index:row.index,...nativeHttpFailureSummary(response)});
      assert.ok([200,201].includes(response.status),`native_public_upsert_rejected_index_${row.index}`);
      const observed=await qjson(`select jsonb_build_object('id',id,'version',version,'size',metadata->>'size','userMetadata',user_metadata) from storage.objects where bucket_id='forge-workpieces' and name=${lit(row.key)};`);
      assert.deepEqual(observed.userMetadata,original.userMetadataIsSqlNull?{}:original.userMetadata,'provider_changed_reviewed_user_metadata');
      assert.equal(observed.id,row.objectId,'provider_changed_object_ID');assert.ok(typeof observed.version==='string'&&observed.version&&observed.version!==row.sourceVersion,'provider_actual_new_token_required');
      const read=await http(readPath(row.key),{method:'GET',role:'service_role'});
      assert.equal(read.status,200,`native_HTTP_readback_${row.index}`);assert.equal(read.body.length,row.bytes.length,'native_HTTP_size');assert.equal(sha(read.body),row.sha256,'native_HTTP_hash');
      row.targetVersion=observed.version;row.httpReceiptSha256=sha(JSON.stringify({id:observed.id,version:observed.version,bytes:read.body.length,sha256:sha(read.body)}));
    }
    await sql(`insert into tongs.storage_recovery_run_phases(run_id,phase,receipt_sha256) values(${lit(ids.run)},'candidate-staged',${lit(sha('SYNTHETIC-475-ACTUAL-HTTP-READBACK'))});`);
    record('all-actual-target-HTTP-bodies',{bodies:475,bytes:447475,actualIDsPreserved:true});
    record('actual-user-metadata-transport',{
      sqlNullToEmptyObject:source.filter(row=>row.userMetadataIsSqlNull).length,
      exactEmptyObject:source.filter(row=>!row.userMetadataIsSqlNull&&Object.keys(row.userMetadata).length===0).length,
      exactNonemptyObject:source.filter(row=>!row.userMetadataIsSqlNull&&Object.keys(row.userMetadata).length>0).length,
      supportedHeader:'x-metadata',everyTargetChecked:true,originalRawRowsPreserved:true});
    // Existing STT path authorization, not a newly invented broad read policy.
    for(const role of ['authenticated','anon']) {
      const denied=await http(readPath(rows[7].key),{method:'GET',role,sub:role==='authenticated'?ids.otherActor:undefined});
      deniedHTTP(denied,'unrelated_or_anonymous_read');
    }
    const ownerRead=await http(readPath(rows[7].key),{method:'GET',role:'authenticated',sub:ids.actor});
    assert.equal(ownerRead.status,200,'existing_STT_owner_policy');assert.equal(sha(ownerRead.body),rows[7].sha256,'authorized_STT_bytes');
    record('actual-existing-RLS-and-deletion-denial',{authorizedSTT:true,unrelatedDenied:true,anonymousDenied:true,deletedReappearanceDenied:true});
    state.phase='generation-bindings-and-media';
    const generationSelect=(row,disposition=row.disposition)=>{const original=sourceMap.get(row.objectId);return `select ${lit(ids.run)}::uuid,${lit(row.objectId)}::uuid,${lit(row.sourceVersion)},${json(original.identity)},${lit(disposition)},${lit(sha('SYNTHETIC-DISPOSITION:'+disposition))},${lit(sha('SYNTHETIC-CANONICAL:'+row.key))},'forge-workpieces',${lit(row.key)},true,${lit(row.sha256)},${row.bytes.length},'live',o.id,o.version,tongs._storage_quarantine_identity(o),${lit(original.rawSha256)},encode(extensions.digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex'),${lit(options.independentReviewSha256)},${lit(row.httpReceiptSha256)} from storage.objects o where o.id=${lit(row.objectId)}`;};
    const generationColumns='run_id,source_object_id,source_version,source_identity,source_disposition,source_disposition_evidence_sha256,canonical_references_sha256,bucket_id,object_key,body_required,body_sha256,body_bytes,target_disposition,target_object_id,target_version,target_identity,source_raw_metadata_sha256,target_raw_metadata_sha256,field_difference_receipt_sha256,http_readback_receipt_sha256';
    for(const index of [2,4,5,6,11]) await expectError('mislabelled-'+rows[index].disposition+'-cannot-become-ordinary-'+index,buildNativeDispositionDenial(`insert into tongs.storage_recovery_generations(${generationColumns}) ${generationSelect(rows[index],'ordinary')};`),['23514']);
    await expectError('deleted-source-mislabel-cannot-become-ordinary',buildNativeDispositionDenial(`insert into tongs.storage_recovery_generations(run_id,source_object_id,source_version,source_identity,source_disposition,source_disposition_evidence_sha256,canonical_references_sha256,bucket_id,object_key,body_required,target_disposition,source_raw_metadata_sha256,field_difference_receipt_sha256)
values(${lit(ids.run)},${lit(ids.deletedObject)},'synthetic-deleted-ghost',${json(ghostIdentity)},'ordinary',${lit(sha('SYNTHETIC-DELETION'))},${lit(sha('SYNTHETIC-ABSENT-CANONICAL'))},'forge-workpieces',${lit(construction.ghost.key)},false,'absent',${lit(sha(JSON.stringify(ghostIdentity)))},${lit(options.independentReviewSha256)});`),['23514']);
    const generationBindings=await qjson(`select jsonb_build_object('intents',count(*),'placements',count(p.intent_id),
 'currentIdentitiesMatch',count(*) filter(where p.identity=tongs._storage_quarantine_identity(o)),
 'currentRawHashesMatch',count(*) filter(where p.raw_object_sha256=encode(extensions.digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex')),
 'nullToEmptyPolicies',count(*) filter(where i.provider_transport_policy='storage-1.104.7-null-to-empty-user-v1'),
 'nullPolicyCurrentRawHashesMatch',count(*) filter(where i.provider_transport_policy='storage-1.104.7-null-to-empty-user-v1'
  and p.raw_object_sha256=encode(extensions.digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex')))
 from tongs.storage_recovery_candidate_intents i left join tongs.storage_recovery_placements p on p.intent_id=i.intent_id and p.run_id=i.run_id
 left join storage.objects o on o.id=p.object_id and o.version=p.provider_version where i.run_id=${lit(ids.run)};`);
    record('actual-generation-immutable-binding-preconditions',generationBindings);
    const generationWrite=`insert into tongs.storage_recovery_generations(${generationColumns}) ${rows.map(row=>generationSelect(row)).join('\nunion all\n')};
insert into tongs.storage_recovery_generations(run_id,source_object_id,source_version,source_identity,source_disposition,source_disposition_evidence_sha256,canonical_references_sha256,bucket_id,object_key,body_required,target_disposition,source_raw_metadata_sha256,field_difference_receipt_sha256)
values(${lit(ids.run)},${lit(ids.deletedObject)},'synthetic-deleted-ghost',${json(ghostIdentity)},'deleted',${lit(sha('SYNTHETIC-DELETION'))},${lit(sha('SYNTHETIC-ABSENT-CANONICAL'))},'forge-workpieces',${lit(construction.ghost.key)},false,'absent',${lit(sha(JSON.stringify(ghostIdentity)))},${lit(options.independentReviewSha256)});`;
    await observeNativePositiveWrite(sql,value=>evidence.push(value),'generation-inventory',generationWrite);
    const manifestWrite=`insert into tongs.storage_recovery_manifest_receipts(run_id,workpiece_id,source_object_id,source_version,source_publication_kind,source_publication_evidence_sha256,target_object_id,target_version,content_sha256,bytes,registry_row_sha256,target_identity,storage_http_receipt_sha256)
select ${lit(ids.run)},${lit(ids.workpiece)},o.id,${lit(rows[0].sourceVersion)},'predates-cas',${lit(sha('SYNTHETIC-PREDATES-CAS'))},o.id,o.version,${lit(rows[0].sha256)},${rows[0].bytes.length},encode(extensions.digest(convert_to(to_jsonb(f)::text,'UTF8'),'sha256'),'hex'),tongs._storage_quarantine_identity(o),${lit(rows[0].httpReceiptSha256)} from storage.objects o join tongs.workpiece_files f on f.workpiece_id=${lit(ids.workpiece)} and f.path='manifest.json' where o.id=${lit(rows[0].objectId)};`;
    await observeNativePositiveWrite(sql,value=>evidence.push(value),'manifest-receipt',manifestWrite);
    const recoveryWorkers=[ids.recoveryWorker,ids.recoveryWorker2];
    const recoveryStatements=recoveryWorkers.map((worker,n)=>({sql:`set local request.jwt.claims='{"role":"service_role"}';select jsonb_build_object('backendPid',pg_backend_pid(),'claim',tongs.claim_storage_recovery_brand_inspection(${lit(ids.run)},${lit(ids.brandRevision)},${lit(ids.actor)},${lit(worker)},${lit(rows[1].objectId)},${lit(rows[1].sourceVersion)}))`,user:'postgres',tag:`er1recover-${sha(options.operationId).slice(0,16)}-${n}`}));
    record('actual-positive-write-dispatch',{label:'recovery-claim-pair',sqlSha256:sha(JSON.stringify(recoveryStatements)),statementCount:2});
    const recoveryPair=await claimPair(recoveryStatements,'recovery-claim');
    const recoveryClaims=recoveryPair.claims;
    assert.equal(new Set(recoveryClaims.map(claim=>claim.backendPid)).size,2,'two_actual_recovery_SQL_sessions_required');
    assert.equal(recoveryClaims.filter(claim=>claim.claim?.acquired===true).length,1,'recovered_brand_inspection_concurrency');
    let recoveryWorker=recoveryWorkers[recoveryClaims.findIndex(claim=>claim.claim?.acquired===true)];
    await expectError('recovery-lease-wrong-actor-recheck-denied',service(`select tongs.recheck_storage_recovery_brand_inspection(${lit(ids.run)},${lit(ids.brandRevision)},${lit(ids.otherActor)},${lit(recoveryWorker)})`),['42501']);
    await sql(service(`select tongs.release_storage_recovery_brand_inspection(${lit(ids.run)},${lit(ids.brandRevision)},${lit(ids.otherActor)},${lit(recoveryWorker)})`));
    assert.equal(scalar(await sql(`select count(*) from tongs.native_media_leases where worker_id=${lit(recoveryWorker)};`)),'1','wrong_actor_released_recovery_lease');
    const expiredRecoveryWorker=recoveryWorker;
    await sql(`update tongs.native_media_leases set expires_at=clock_timestamp()-interval '1 second' where worker_id=${lit(expiredRecoveryWorker)};`);
    await expectError('expired-recovery-lease-recheck-denied',service(`select tongs.recheck_storage_recovery_brand_inspection(${lit(ids.run)},${lit(ids.brandRevision)},${lit(ids.actor)},${lit(expiredRecoveryWorker)})`),['42501']);
    recoveryWorker=makeId(options.operationId,'replacement-recovery-worker');
    const replacementClaim=await qjson(service(`select tongs.claim_storage_recovery_brand_inspection(${lit(ids.run)},${lit(ids.brandRevision)},${lit(ids.actor)},${lit(recoveryWorker)},${lit(rows[1].objectId)},${lit(rows[1].sourceVersion)})`));
    assert.equal(replacementClaim.acquired,true,'expired_recovery_claim_not_reacquired');
    await sql(service(`select tongs.release_storage_recovery_brand_inspection(${lit(ids.run)},${lit(ids.brandRevision)},${lit(ids.actor)},${lit(expiredRecoveryWorker)})`));
    assert.equal(scalar(await sql(`select count(*) from tongs.native_media_leases where worker_id=${lit(recoveryWorker)};`)),'1','stale_recovery_release_cleared_replacement');
    record('actual-recovery-lease-authority-and-expiry',{wrongActorRecheckDenied:true,wrongActorReleaseConservedLease:true,expiryArrangement:'synthetic-past-timestamp',expiredLeaseDenied:true,replacementAdmitted:true,staleReleaseConservedReplacement:true});
    const actualBrand=await http(readPath(rows[1].key),{method:'GET',role:'service_role'});assert.equal(actualBrand.status,200,'brand_HTTP_before_native_probe');
    const recoveredProbe=await nativeProbe(Buffer.from(actualBrand.body));
    assert.equal(recoveredProbe.sha256,rows[1].sha256,'recovered_native_hash');assert.equal(recoveredProbe.bytes,rows[1].bytes.length,'recovered_native_bytes');
    for(const key of ['width','height','durationMs','hasAudio'])assert.equal(recoveredProbe[key],originalProbe[key],'original_native_attestation_changed');
    assert.match(recoveredProbe.sandboxReceiptSha256??'',hashPattern,'recovered_native_sandbox_receipt');
    await sql(service(`select tongs.complete_storage_recovery_brand_inspection(${lit(ids.run)},${lit(ids.brandRevision)},${lit(ids.actor)},${lit(recoveryWorker)},${lit(rows[1].objectId)},${lit(rows[1].targetVersion)},${lit(rows[1].sha256)},${rows[1].bytes.length},${recoveredProbe.width},${recoveredProbe.height},${recoveredProbe.durationMs},${recoveredProbe.hasAudio},${lit(recoveredProbe.sandboxReceiptSha256)})`));
    assert.equal(scalar(await sql(`select encode(extensions.digest(convert_to(to_jsonb(r)::text,'UTF8'),'sha256'),'hex') from tongs.brand_asset_revisions r where id=${lit(ids.brandRevision)};`)),originalBrand,'original_attestation_mutated');
    record('actual-admitted-native-brand-inspection',{sourceSandboxReceipt:originalProbe.sandboxReceiptSha256,targetSandboxReceipt:recoveredProbe.sandboxReceiptSha256,originalAttestationUnchanged:true,distinctBackendPids:recoveryClaims.map(claim=>claim.backendPid),admittedWorkers:1,concurrentOverlapProven:recoveryPair.overlapProven,barrierReceiptSha256:recoveryPair.barrierReceiptSha256});
    state.phase='native-control-negative-cases';
    await expectError('ordinary-private-ledger-denied',`begin;set local role authenticated;select * from tongs.storage_recovery_generations;rollback;`,['42501']);
    await expectError('attempt-replay-denied',`insert into tongs.storage_recovery_attempts select run_id,${lit(ids.newOperation)},closed_intent_inventory_sha256,independently_reviewed_attempt_journal_sha256,recorded_at from tongs.storage_recovery_attempts where run_id=${lit(ids.run)};`,['42501','23505']);
    await expectError('quarantine-source-token-rewind-denied',service(`update storage.objects set version=${lit(rows[2].sourceVersion)} where id=${lit(rows[2].objectId)}`),['PF002']);
    const stale={protocol:'forge.manifest-cas.v1',expected_version:rows[0].sourceVersion,sha256:rows[0].sha256,operation_id:ids.newOperation,written_by:{tool:'synthetic-native',tool_version:'1',lane:'native-proof'}};
    await expectError('manifest-stale-original-token-denied',service(`update storage.objects set version='synthetic-stale-next',user_metadata=jsonb_set(coalesce(user_metadata,'{}'::jsonb),'{forge_manifest_publication}',${json(stale)}),metadata=metadata where id=${lit(rows[0].objectId)}`),['PF003']);
    const beforeSealReady=scalar(await sql(`select tongs._storage_recovery_brand_revision_current(${lit(ids.brandRevision)},o) from storage.objects o where id=${lit(rows[1].objectId)};`));assert.equal(beforeSealReady,'f','brand_eligible_before_seal');
    state.phase='synthetic-completion-seal';
    const observationsSha=sha(JSON.stringify(evidence));
    await sql(`insert into tongs.storage_recovery_run_phases(run_id,phase,receipt_sha256) values(${lit(ids.run)},'verified',${lit(observationsSha)});
insert into tongs.storage_recovery_seals(run_id,reconciliation_receipt_sha256,cold_start_receipt_sha256,frozen_evidence_receipt_sha256,financial_parity_receipt_sha256,tenant_quarantine_receipt_sha256,concurrency_receipt_sha256,brand_inspection_receipt_sha256,independent_completion_review_sha256)
values(${lit(ids.run)},${lit(observationsSha)},${lit(sha('SYNTHETIC-NOT-H444-COLD-RESTORATION'))},${lit(options.programClosureSha256)},${lit(financialBefore)},${lit(observationsSha)},${lit(sha(JSON.stringify({sourceClaims,recoveryClaims})))},${lit(recoveredProbe.sandboxReceiptSha256)},${lit(sha('SYNTHETIC-SEAL-FIXTURE-LABEL-NOT-INDEPENDENT-COMPLETION'))});`);
    // SQL seal is a synthetic fixture state, not the required independent final
    // review or any authentic completion certificate.
    assert.equal(scalar(await sql(`select tongs._storage_recovery_brand_revision_current(${lit(ids.brandRevision)},o) from storage.objects o where id=${lit(rows[1].objectId)};`)),'t','exact_sealed_brand_readiness');
    for(const [index,expected] of [[2,true],[3,true],[4,false],[5,false],[6,false]]) {
      const fn=index===2?'_storage_quarantine_matches':'_storage_historical_matches';
      assert.equal(scalar(await sql(`select tongs.${fn}(o) from storage.objects o where id=${lit(rows[index].objectId)};`)),expected?'t':'f','original_disposition_not_conserved');
    }
    assert.equal(scalar(await sql(NATIVE_FINANCIAL_FINGERPRINT_SQL)),financialBefore,'protected_financial_state_mutated');
    assert.equal(scalar(await sql(NATIVE_HISTORY_FINGERPRINT_SQL)),historyBefore,'migration_history_mutated');
    assert.equal(scalar(await sql(NATIVE_TRIGGER_FINGERPRINT_SQL)),triggerBefore,'trigger_modes_not_restored');
    assert.equal(scalar(await sql(NATIVE_CONSTRAINT_FINGERPRINT_SQL)),constraintsBefore,'constraint_catalog_mutated');
    assert.equal(scalar(await sql(NATIVE_ORIGINAL_AUTHORITY_FINGERPRINT_SQL)),originalAuthority,'original_authority_or_canonical_registry_mutated');
    record('post-copy-native-conservation',{financialUnchanged:true,historyUnchanged:true,triggerModesUnchanged:true,sourceDispositionsUnchanged:true});
    if(finiteCapacity){
      state.phase='ordinary-post-recovery-admission';
      // This is explicit adjacent synthetic relationship setup, matching the
      // original historical accounting fixture. It is not authority supplied by
      // a generation map and is performed only after recovery conservation.
      await sql(`insert into tongs.workspaces(id,name,created_by,org_id) values(${lit(ids.unresolvedWorkspace)},'SYNTHETIC adjacent attribution fixture',${lit(ids.actor)},${lit(ids.org)});`);
      const beforeUsage=await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`);
      const replacement=Buffer.from('SYNTHETIC ordinary admitted replacement');
      const response=await http(objectPath(rows[3].key),{method:'POST',role:'service_role',body:replacement,headers:{'content-type':'application/octet-stream','cache-control':'max-age=3600','x-upsert':'true'}});
      assert.ok([200,201].includes(response.status),'finite_entitlement_ordinary_replacement_rejected');
      const afterUsage=await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`);
      assert.equal(afterUsage.used_bytes,beforeUsage.used_bytes+replacement.length,'ordinary_successor_not_billed_in_full');
      assert.equal(scalar(await sql(`select tongs._storage_historical_matches(o) from storage.objects o where id=${lit(rows[3].objectId)};`)),'f','ordinary_replacement_inherited_exclusion');
      assert.equal(scalar(await sql(`select count(*) from tongs.storage_historical_retirements where object_id=${lit(rows[3].objectId)};`)),'1','ordinary_replacement_not_retired');
      const read=await http(readPath(rows[3].key),{method:'GET',role:'service_role'});
      assert.equal(read.status,200,'ordinary_replacement_HTTP');assert.equal(sha(read.body),sha(replacement),'ordinary_replacement_body');
      const financialAfterReplacement=scalar(await sql(NATIVE_FINANCIAL_FINGERPRINT_SQL));
      assert.equal(financialAfterReplacement,financialBefore,'ordinary_storage_replacement_mutated_financial_authority');
      record('actual-ordinary-successor-admission',{adjacentRelationshipFixtureCreated:true,fullSuccessorBytesBilled:replacement.length,oldExclusionRetired:true,HTTPReadback:true,financialUnchanged:true});
      state.phase='native-capacity-and-manifest-races';
      const baselineUsage=await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`);
      assert.equal(baselineUsage.unknown_size_objects,0,'race_usage_unknown');
      assert.equal(baselineUsage.unattributed_objects,0,'race_usage_unattributed');
      const entitlement=await qjson(`select tongs._storage_capacity_entitlement(${lit(ids.actor)});`);
      const race=buildSyntheticNativeRaceFixture(options.operationId,ids.workpiece,baselineUsage.used_bytes,entitlement.total_bytes);
      await sql(race.setup);await sql(race.install);
      const capacityPair=await claimPair(race.workers,'capacity-race');
      assert.equal(capacityPair.claims.filter(result=>result.accepted===true).length,1,'capacity_race_must_admit_exactly_one');
      assert.equal(capacityPair.claims.filter(result=>result.accepted===false&&result.sqlState==='PF001').length,1,'capacity_race_must_reject_exactly_one_PF001');
      const capacityUsage=await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`);
      assert.equal(capacityUsage.used_bytes,entitlement.total_bytes-5,'capacity_race_committed_wrong_usage');
      await sql(race.cleanup);
      assert.equal((await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`)).used_bytes,baselineUsage.used_bytes,'capacity_race_fixture_cleanup_usage');
      record('actual-native-capacity-oversubscription-race',{accepted:1,rejectedSQLSTATE:'PF001',concurrentOverlapProven:capacityPair.overlapProven,
        barrierReceiptSha256:capacityPair.barrierReceiptSha256,ordinaryGuardsEnabled:true,fixtureRowsRemoved:true,bodyDelivery:'SYNTHETIC_SQL_METADATA_ONLY'});
      // Both same-object updates may commit. The final full size is billed once.
      const sameObject=makeId(options.operationId,'same-object-capacity-race');
      const sameKey=`workpieces/${ids.workpiece}/stt/native-same-object.bin`;
      await sql(service(`insert into storage.objects(id,bucket_id,name,metadata,version) values(${lit(sameObject)},'forge-workpieces',${lit(sameKey)},'{"size":1}','SYNTHETIC-SAME-OBJECT-INITIAL')`));
      const sameWorkers=[12,13].map((size,n)=>({sql:`set local request.jwt.claims='{"role":"service_role"}';with changed as(update storage.objects set metadata=jsonb_set(metadata,'{size}',${lit(String(size))}::jsonb),version=${lit('SYNTHETIC-SAME-OBJECT-'+n)} where id=${lit(sameObject)} returning id) select jsonb_build_object('backendPid',pg_backend_pid(),'changed',(select count(*) from changed))`,user:'postgres'}));
      const samePair=await claimPair(sameWorkers,'same-object-capacity');
      assert.ok(samePair.claims.every(result=>result.changed===1),'same_object_race_missing_commit');
      const finalSize=Number(scalar(await sql(`select metadata->>'size' from storage.objects where id=${lit(sameObject)};`)));
      assert.ok([12,13].includes(finalSize),'same_object_race_final_size');
      assert.equal((await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`)).used_bytes,baselineUsage.used_bytes+finalSize,'same_object_replacement_double_counted');
      await sql(service(`set local storage.allow_delete_query='true';delete from storage.objects where id=${lit(sameObject)}`));
      assert.equal((await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`)).used_bytes,baselineUsage.used_bytes,'same_object_cleanup_usage');
      record('actual-native-same-object-capacity-race',{committedReplacements:2,finalObjectCount:1,finalFullBytesBilledOnce:finalSize,
        concurrentOverlapProven:samePair.overlapProven,barrierReceiptSha256:samePair.barrierReceiptSha256,fixtureRowsRemoved:true,bodyDelivery:'SYNTHETIC_SQL_METADATA_ONLY'});
      const manifestRace=buildSyntheticNativeManifestRace(options.operationId,ids.workspace,ids.actor);
      await sql(manifestRace.setup);await sql(manifestRace.install);
      const manifestCount=()=>sql(`select count(*) from tongs.workpiece_manifest_publications where workpiece_id=${lit(manifestRace.workpiece)};`);
      assert.equal(Number(scalar(await manifestCount())),1,'manifest_race_initial_canonical_publication');
      const manifestPair=await claimPair(manifestRace.workers,'manifest-CAS-race');
      assert.equal(manifestPair.claims.filter(result=>result.accepted===true).length,1,'manifest_race_exactly_one_commit');
      assert.equal(manifestPair.claims.filter(result=>result.accepted===false&&result.sqlState==='PF003').length,1,'manifest_race_exactly_one_stale_rejection');
      assert.equal(Number(scalar(await manifestCount())),2,'manifest_stale_writer_created_receipt');
      const manifestBinding=await qjson(`select jsonb_build_object('version',o.version,'bytes',(o.metadata->>'size')::bigint,'registryBytes',f.bytes,'hash',o.user_metadata->'forge_manifest_publication'->>'sha256','registryHash',f.hash_value) from storage.objects o join tongs.workpiece_files f on f.workpiece_id=${lit(manifestRace.workpiece)} and f.path='manifest.json' where o.id=${lit(manifestRace.objectId)};`);
      assert.equal(manifestBinding.bytes,manifestBinding.registryBytes,'raced_manifest_registry_bytes');
      assert.equal(manifestBinding.hash,manifestBinding.registryHash,'raced_manifest_registry_hash');
      await sql(manifestRace.cleanup);
      assert.equal((await qjson(`select tongs._storage_capacity_usage(${lit(ids.actor)});`)).used_bytes,baselineUsage.used_bytes,'manifest_race_cleanup_usage');
      assert.equal(scalar(await sql(NATIVE_FINANCIAL_FINGERPRINT_SQL)),financialBefore,'native_races_mutated_financial_authority');
      assert.equal(scalar(await sql(NATIVE_HISTORY_FINGERPRINT_SQL)),historyBefore,'native_races_mutated_migration_history');
      assert.equal(scalar(await sql(NATIVE_TRIGGER_FINGERPRINT_SQL)),triggerBefore,'native_races_changed_trigger_modes');
      assert.equal(scalar(await sql(NATIVE_CONSTRAINT_FINGERPRINT_SQL)),constraintsBefore,'native_races_changed_constraints');
      await sql(VERIFY_NATIVE_FOREIGN_KEYS_SQL);
      record('actual-native-same-object-manifest-CAS-race',{accepted:1,rejectedSQLSTATE:'PF003',canonicalRegistryExact:true,staleWriterReceiptAbsent:true,
        immutableSyntheticReceiptsRetained:2,concurrentOverlapProven:manifestPair.overlapProven,barrierReceiptSha256:manifestPair.barrierReceiptSha256,
        fixtureBodiesNotDelivered:true,financialUnchanged:true,historyUnchanged:true,triggerModesUnchanged:true,allForeignKeysReadValidated:true});
    }
    await sql(operator(ids.operator,`select tongs.revoke_storage_historical_accounting(${lit(observations[1].id)},'SYNTHETIC native post-seal revocation')`));
    assert.equal(scalar(await sql(`select tongs._storage_historical_matches(o) from storage.objects o where id=${lit(rows[1].objectId)};`)),'f','revocation_after_seal_accounting');
    assert.equal(scalar(await sql(`select tongs._storage_recovery_brand_revision_current(${lit(ids.brandRevision)},o) from storage.objects o where id=${lit(rows[1].objectId)};`)),'f','revocation_after_seal_brand_authority');
    assert.equal(scalar(await sql(NATIVE_FINANCIAL_FINGERPRINT_SQL)),financialBefore,'post_seal_revocation_mutated_money');
    record('actual-post-seal-revocation-at-use',{accountingExclusionInvalidated:true,brandReadinessInvalidated:true,financialUnchanged:true});
    return {schema:NATIVE_EXECUTION_SCHEMA,status:'HOLD',reason:'AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED',phase:state.phase,evidence,
      fixtureOnly:true,originalBodyDelivery:'UNDISCHARGED_SYNTHETIC_METADATA_ONLY',providerAttempts:state.providerAttempts,
      remainingProofs:[...(evidence.some(row=>row.concurrentOverlapProven===false)?['actual concurrent overlap']:[]),'separate fresh-target durable lost-response scenario and exact-target destruction',...(!finiteCapacity?['positive ordinary admission and native capacity/CAS races require reviewed finite synthetic entitlement']:[]),'full source-specific authentic recovery and independent completion'],
      resourcesOwnedByCaller:true,authenticRestoration:false,certified:false};
  } catch (error) {
    const failureReason=error?.code==='ERR_ASSERTION'?String(error.message).split('\n')[0]:(error?.sqlState??error?.code??String(error?.message??'native_observation_failed').split('\n')[0]);
    return {schema:NATIVE_EXECUTION_SCHEMA,status:'HOLD',phase:state.phase,reason:failureReason,
      evidence,providerAttempts:state.providerAttempts,automaticRetries:0,fixtureOnly:true,
      cleanupRequiredByOwner:true,authenticRestoration:false,certified:false};
  }
}
