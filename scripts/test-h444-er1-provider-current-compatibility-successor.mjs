// Offline SQL-contract checks only. PostgreSQL parsing, actual provider conflict
// semantics and rollback/commit behavior require the separate native proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const priorPath='docs/database/proposals/h444-er1-provider-compatibility-successor.draft.sql';
const path='docs/database/proposals/h444-er1-provider-current-compatibility-successor.draft.sql';
const prior=readFileSync(priorPath,'utf8');
const sql=readFileSync(path,'utf8');
const hash=value=>createHash('sha256').update(value).digest('hex');
const extract=(source,name)=>{
  const start=source.search(new RegExp('create (?:or replace )?function tongs\\.'+name+'\\('));
  assert.ok(start>=0,'function exists: '+name);
  const end=source.indexOf('end$$;',start);assert.ok(end>start,'function ends: '+name);
  return source.slice(start,end+7);
};
const profile=extract(sql,'_storage_recovery_current_provider_profile');
const sourceShape=extract(sql,'_storage_recovery_current_source_supported');
const candidate=extract(sql,'_storage_recovery_candidate_allowed');
const insert=extract(sql,'_storage_recovery_existing_key_insert_allowed');

const assertLiteralFunctionQuotes=source=>{
  assert.equal([...source.matchAll(/\bas \$\$(?:\n|begin)/g)].length,9);
  assert.equal([...source.matchAll(/^end\$\$;/gm)].length,9);
  assert.doesNotMatch(source,/\bas \$(?!\$)|^end\$(?!\$);/m);
};
test('all SQL function dollar quotes survive source transport literally',()=>{
  assertLiteralFunctionQuotes(sql);
  // JavaScript replacement-string expansion of $$ must never enter SQL bytes.
  assert.throws(()=>assertLiteralFunctionQuotes(sql.replace('as $$','as $')));
  assert.throws(()=>assertLiteralFunctionQuotes(sql.replace('end$$;','end$;')));
});

test('prior rejected plain-arbiter proposal remains exact and alternative is fenced outside migrations',()=>{
  assert.equal(hash(prior),'70bab0b34ee3ecd89377c41a76095e240150d2f4ddf14668edf18cb301134446');
  assert.ok(path.startsWith('docs/database/proposals/'));
  assert.match(sql,/This requires a DB migration \/ RLS-contract update/);
  const fence=sql.indexOf("raise exception 'H444-ER-1 CURRENT PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY");
  assert.ok(fence>sql.indexOf('begin;')&&fence<sql.indexOf('create function'));
  assert.match(sql,/not authentic-recovery adoption or certification evidence/);
  assert.match(sql,/cc604b186fbae9a15dc808c92c60d550790df7c7052382f7aa892b75f622c13a/);
  assert.match(sql,/to_regclass\('storage\.migrations'\) is null/);
  assert.match(sql,/if not tongs\._storage_recovery_current_provider_profile\(\) then\s*raise exception 'Exact observed Storage CURRENT provider profile required'/);
});

test('provider capability requires all four exact critical migration identities',()=>{
  for(const identity of [
    "(62,'object-versioning-core','c6567e688f8c4a76887e7c1b117b2d58f4feccba')",
    "(66,'objects-current-version-index','191466c93aa2c46a00e36505577c5fcab8d7cb4b')",
    "(67,'objects-null-version-index','15bfe8c35b66642b6c78ba60060fa8793bd2207a')",
    "(72,'drop-bucketid-objname-index','302beb09e1b469d7d4db19566f2389d280b64aa3')",
  ])assert.ok(profile.includes(identity),identity);
  assert.match(profile,/from storage\.migrations m where \(m\.id,m\.name::text,m\.hash::text\) in\(values/);
  assert.match(profile,/\)\)\)<>4 then return false/);
});

const requiredIndexChecks=[
  "c.relnamespace='storage'::regnamespace","c.relname='idx_objects_current_version'",
  "c.relowner='supabase_storage_admin'::regrole","am.amname='btree'",
  'i.indisunique','i.indisvalid','i.indisready','i.indimmediate','i.indislive',
  'not i.indisprimary','not i.indisexclusion','not i.indnullsnotdistinct',
  'i.indnkeyatts=2','i.indnatts=2','i.indexprs is null',
  "pg_catalog.pg_get_expr(i.indpred,i.indrelid)='(archived_at IS NULL)'",
  'i.indkey[0]=bucket.attnum','i.indkey[1]=name_key.attnum',
  "bucket.atttypid='text'::regtype","name_key.atttypid='text'::regtype",
  "text_ops.opcname='text_ops'","text_ops.opcnamespace='pg_catalog'::regnamespace",
  'i.indclass[0]=text_ops.oid','i.indclass[1]=text_ops.oid',
  `i.indcollation[0]='pg_catalog."default"'::regcollation`,
  `i.indcollation[1]='pg_catalog."C"'::regcollation`,
  'i.indoption[0]=0','i.indoption[1]=0',
];
const assertClosedIndex=body=>{
  for(const check of requiredIndexChecks)assert.ok(body.includes(check),check);
  assert.doesNotMatch(body,/i\.indpred is null|pg_get_expr[^\n]*(?:like|~|@>)|create (?:unique )?index|drop index/i);
};
test('only the exact observed current arbiter qualifies, including key ordering, collation and opclass',()=>{
  assertClosedIndex(profile);
  assert.match(profile,/bucket\.attname='bucket_id' and not bucket\.attisdropped/);
  assert.match(profile,/name_key\.attname='name' and not name_key\.attisdropped/);
});

test('adversarial arbiter changes cannot silently remove any required profile predicate',()=>{
  // This validates assertion sensitivity, not PostgreSQL execution. Each mutant
  // represents a broadened source contract and must fail the offline gate.
  for(const check of requiredIndexChecks){
    assert.throws(()=>assertClosedIndex(profile.replace(check,'true')),undefined,check);
  }
});

test('unsupported archived, versioned, deleted and indeterminate source shapes have no normalization',()=>{
  assert.match(sourceShape,/return p_object\.id is not null and p_object\.archived_at is null\s*and p_object\.is_versioned is false and p_object\.is_delete_marker is false;/);
  assert.doesNotMatch(sourceShape,/coalesce|:=|update |insert |delete |is not true/);
  for(const object of ['p_old','p_new'])assert.ok(candidate.includes('not tongs._storage_recovery_current_source_supported('+object+')'));
  assert.match(insert,/if not found or not tongs\._storage_recovery_current_source_supported\(prior\) then return false/);
});

test('both actual UPDATE and pre-conflict INSERT lock a strictly DISABLED bucket',()=>{
  for(const [body,key]of [[candidate,'p_old'],[insert,'p_new']]){
    assert.ok(body.includes('select b.versioning_status::text into bucket_status from storage.buckets b where b.id='+key+'.bucket_id for share;'));
    assert.match(body,/if not found or bucket_status is distinct from 'DISABLED' then return false/);
    assert.match(body,/not tongs\._storage_recovery_current_provider_profile\(\)/);
    assert.doesNotMatch(body,/coalesce\([^\n]*versioning|update storage\.buckets|ENABLED|SUSPENDED/);
  }
});

test('provisional INSERT must satisfy current predicate and lock the existing current row before projection',()=>{
  assert.match(insert,/p_new\.archived_at is not null or p_new\.is_delete_marker is distinct from false\s*or p_new\.is_versioned is null then return false/);
  assert.match(insert,/o\.name collate "C"=p_new\.name collate "C" and o\.archived_at is null for update/);
  assert.ok(insert.indexOf('bucket_status is distinct')<insert.indexOf('select o.* into prior'));
  assert.ok(insert.indexOf('current_source_supported(prior)')<insert.indexOf('candidate:=prior;'));
  assert.match(insert,/candidate:=prior;\s*candidate\.version:=p_new\.version;candidate\.metadata:=p_new\.metadata;\s*candidate\.user_metadata:=p_new\.user_metadata;candidate\.updated_at:=p_new\.updated_at;/);
  assert.doesNotMatch(insert,/candidate\.(?:id|owner|owner_id|bucket_id|name|archived_at|is_versioned|is_delete_marker)\s*:=|return true/);
  assert.match(insert,/return tongs\._storage_recovery_candidate_allowed\(prior,candidate\)/);
});

test('actual UPDATE preserves the full prior authority contract after current-only prerequisite checks',()=>{
  const priorCandidate=extract(prior,'_storage_recovery_candidate_allowed');
  const unchanged=body=>body.slice(body.indexOf(' select * into t from tongs.storage_recovery_local_target'));
  assert.equal(unchanged(candidate),unchanged(priorCandidate));
  assert.match(candidate,/p_old\.id is distinct from p_new\.id then return false/);
  assert.match(candidate,/to_jsonb\(p_new\)-array\['version','metadata','updated_at','user_metadata'\]/);
  // The actual UPDATE exclusion cannot include provider flags, identity or principals.
  assert.doesNotMatch(candidate,/array\[[^\]]*'(?:id|owner|owner_id|archived_at|is_versioned|is_delete_marker)'/);
});

test('existing user policy, exact probes, deferred commit denial, quarantine and brand guards stay byte-identical',()=>{
  for(const name of ['_storage_recovery_user_metadata_allowed','_storage_recovery_probe_metadata_allowed',
    '_consume_storage_recovery_candidate','_guard_storage_quarantine','guard_inspected_brand_object']){
    assert.equal(extract(sql,name),extract(prior,name),name);
  }
  const policy=source=>source.slice(source.indexOf('alter table tongs.storage_recovery_candidate_intents'),source.indexOf('create function tongs._storage_recovery_user_metadata_allowed'));
  assert.equal(policy(sql),policy(prior));
});

test('all nine functions retain explicit owner, search path and closed caller execution contracts',()=>{
  const signatures=[
    '_storage_recovery_current_provider_profile()',
    '_storage_recovery_current_source_supported(storage.objects)',
    '_storage_recovery_user_metadata_allowed(tongs.storage_recovery_candidate_intents,jsonb,jsonb)',
    '_storage_recovery_probe_metadata_allowed(tongs.storage_recovery_candidate_intents,storage.objects,storage.objects)',
    '_storage_recovery_candidate_allowed(storage.objects,storage.objects)',
    '_storage_recovery_existing_key_insert_allowed(storage.objects)',
    '_consume_storage_recovery_candidate()','_guard_storage_quarantine()','guard_inspected_brand_object()',
  ];
  assert.equal([...sql.matchAll(/^create (?:or replace )?function /gm)].length,signatures.length);
  for(const sig of signatures){
    const name=sig.slice(0,sig.indexOf('('));
    const body=extract(sql,name);assert.match(body,/set search_path=pg_catalog/);
    assert.match(body,['_storage_recovery_current_source_supported','_storage_recovery_user_metadata_allowed','_storage_recovery_probe_metadata_allowed'].includes(name)?/immutable security invoker/:/security definer/);
    assert.ok(sql.slice(sql.indexOf('do $provider_private_acl$')).includes("'"+sig+"'"),sig);
  }
  assert.match(sql,/alter function tongs\.'\|\|sig\|\|' owner to postgres/);
  assert.match(sql,/revoke all on function tongs\.'\|\|sig\|\|' from public,anon,authenticated,service_role/);
});

test('alternative contains no index, bucket, source tuple, history, financial or ordinary authority rewrite',()=>{
  assert.doesNotMatch(sql,/\b(?:create|drop|alter) (?:unique )?index\b|(?:update|delete from|insert into) storage\.(?:buckets|objects|migrations)\b/i);
  assert.doesNotMatch(sql,/set_config|disable trigger|session_replication_role|grant\s+|disable row level security/i);
  assert.doesNotMatch(sql,/(?:insert into|update|delete from)\s+(?:supabase_migrations|forge_meta\.database_lineage|tongs\.(?:account_balances|financial_runtime_environment_revisions|storage_historical_approvals|storage_historical_retirements|storage_historical_revocations|brand_asset_revisions|workpiece_manifest_publications))/i);
  assert.match(sql,/^commit;\s*$/m);
});
