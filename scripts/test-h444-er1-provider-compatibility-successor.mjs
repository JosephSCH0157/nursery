// Offline SQL-contract checks only. These do not parse/execute PostgreSQL or
// certify provider compatibility; real pinned-runtime/native cases remain due.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {NATIVE_DRAFTS,NATIVE_FIXTURE_CANDIDATE} from './lib/h444-er1-native-fixture.mjs';
import {DISPOSITION_SUCCESSOR} from './lib/h444-er1-native-successor-fixture.mjs';

const path='docs/database/proposals/h444-er1-provider-compatibility-successor.draft.sql';
const sql=readFileSync(path,'utf8');
const controls=readFileSync('docs/database/proposals/h444-er1-control-integration.draft.sql','utf8').replaceAll('\r\n','\n');
const media=readFileSync('docs/database/proposals/h444-er1-media-integration.draft.sql','utf8').replaceAll('\r\n','\n');
const digest=value=>createHash('sha256').update(value).digest('hex');
const extract=(text,name)=>{
  const start=text.search(new RegExp('create (?:or replace )?function tongs\\.'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\('));
  assert.ok(start>=0,'definition '+name);
  const end=text.indexOf('end$$;',start);assert.ok(end>start,'function end '+name);
  return text.slice(start,end+7);
};

test('successor remains fenced and outside active migrations, with explicit native prerequisites',()=>{
  assert.ok(path.startsWith('docs/database/proposals/'));
  assert.match(sql,/This requires a DB migration \/ RLS-contract update/);
  const fence=sql.indexOf("raise exception 'H444-ER-1 PROVIDER COMPATIBILITY SUCCESSOR DRAFT ONLY");
  assert.ok(fence>sql.indexOf('begin;')&&fence<sql.indexOf('alter table'));
  assert.match(sql,/Complete reviewed recovery, media and disposition predecessors required/);
  assert.match(sql,/Provider successor must precede target binding and all placement evidence/);
  assert.match(sql,/47ab0d412d95e9737f1472d007ba07a6502159b1/);
  assert.doesNotMatch(sql,/set_config|disable trigger|session_replication_role|migration repair|include-all/i);
});

test('all four predecessor buffers retain their independently pinned commitments',()=>{
  for(const pin of NATIVE_DRAFTS){
    const bytes=execFileSync('git',['show',NATIVE_FIXTURE_CANDIDATE+':'+pin.path],{maxBuffer:1024*1024,windowsHide:true});
    assert.equal(bytes.length,pin.bytes,pin.path);assert.equal(digest(bytes),pin.sha256,pin.path);
  }
  const bytes=readFileSync(DISPOSITION_SUCCESSOR.path);
  assert.equal(bytes.length,DISPOSITION_SUCCESSOR.bytes);assert.equal(digest(bytes),DISPOSITION_SUCCESSOR.sha256);
});

test('only one private closed intent policy is added, with strict existing behavior as default',()=>{
  assert.match(sql,/add column provider_transport_policy text not null default 'strict-tuple-v1'/);
  assert.match(sql,/provider_transport_policy in\(\s*'strict-tuple-v1','storage-1\.104\.7-exact-user-v1','storage-1\.104\.7-null-to-empty-user-v1'\)/);
  assert.equal([...sql.matchAll(/add column /g)].length,1);
  assert.doesNotMatch(sql,/create table/i);
  const user=extract(sql,'_storage_recovery_user_metadata_allowed');
  assert.match(user,/p_new is not distinct from p_old/);
  assert.match(user,/p_old is null and p_new='\{\}'::jsonb/);
  assert.match(user,/provider_transport_policy='storage-1\.104\.7-null-to-empty-user-v1'/);
  assert.doesNotMatch(user,/coalesce\(p_old|coalesce\(p_new|jsonb_strip_nulls|jsonb_each/);
});

test('transient probe projection is exact, source-derived and explicitly policy-bound',()=>{
  const probe=extract(sql,'_storage_recovery_probe_metadata_allowed');
  assert.match(probe,/provider_transport_policy not in\('storage-1\.104\.7-exact-user-v1','storage-1\.104\.7-null-to-empty-user-v1'\)/);
  assert.match(probe,/jsonb_typeof\(p_new\.metadata\) is distinct from 'object'/);
  assert.match(probe,/jsonb_typeof\(p_old\.metadata->'mimetype'\) is distinct from 'string'/);
  assert.match(probe,/jsonb_build_object\('mimetype',p_old\.metadata->'mimetype','contentLength',i\.expected_bytes\)/);
  assert.match(probe,/jsonb_typeof\(p_old\.metadata->'contentEncoding'\) is distinct from 'string'/);
  assert.match(probe,/return p_new\.metadata=expected/);
  assert.doesNotMatch(probe,/p_new\.metadata\s*[-|]|\? 'size'|@>/);
});

test('pre-conflict permission requires the observed immediate plain unique arbiter and locked source',()=>{
  const helper=extract(sql,'_storage_recovery_existing_key_insert_allowed');
  for(const text of ['i.indisunique','i.indisvalid','i.indisready','i.indimmediate','i.indnkeyatts=2','i.indnatts=2',
    'i.indexprs is null','i.indpred is null',"am.amname='btree'","array['bucket_id','name']::text[]"]){
    assert.ok(helper.includes(text),text);assert.ok(sql.slice(0,sql.indexOf('alter table')).includes(text),text+' dependency');
  }
  assert.match(helper,/o\.name collate "C"=p_new\.name collate "C" for update/);
  assert.match(helper,/if not found then return false/);
  assert.match(helper,/i\.expected_old_object_sha256=encode\(extensions\.digest\(convert_to\(to_jsonb\(prior\)::text/);
  assert.match(helper,/provider_transport_policy in\('storage-1\.104\.7-exact-user-v1','storage-1\.104\.7-null-to-empty-user-v1'\)/);
  assert.match(helper,/candidate:=prior/);
  assert.match(helper,/return tongs\._storage_recovery_candidate_allowed\(prior,candidate\)/);
  assert.doesNotMatch(helper,/candidate\.id\s*:=|candidate\.owner\s*:=|candidate\.owner_id\s*:=|return true/);
});

test('actual UPDATE retains the original source, login, attempt, phase, version and full-field authority',()=>{
  const candidate=extract(sql,'_storage_recovery_candidate_allowed');
  for(const text of ['p_old.id is distinct from p_new.id',"session_user is distinct from t.storage_login",
    "auth.role() is distinct from 'service_role'",'tongs._storage_recovery_run_bound(x.run_id)',
    'tongs.storage_recovery_attempts',"f.phase='placement-open'","f.phase in('candidate-staged','verified','closed')",
    'x.expected_old_object_sha256=', 'clock_timestamp()<i.valid_from','clock_timestamp()>i.valid_until',
    'p.transaction_id<>pg_current_xact_id()::text','p.provider_version is distinct from p_new.version',
    'p_new.version is not distinct from p_old.version','p_new.bucket_id is distinct from i.bucket_id',
    'p_new.name is distinct from i.object_key','p_new.updated_at is null'])assert.ok(candidate.includes(text),text);
  assert.match(candidate,/to_jsonb\(p_new\)-array\['version','metadata','updated_at','user_metadata'\]/);
  assert.match(candidate,/not tongs\._storage_recovery_user_metadata_allowed\(i,p_old\.user_metadata,p_new\.user_metadata\)/);
  assert.match(candidate,/p_new\.metadata->>'size' is not distinct from i\.expected_bytes::text/);
  assert.match(candidate,/or not \(final_metadata or probe_metadata\) then return false/);
});

test('partial probes cannot commit or consume an intent; original final tuple and replay checks remain',()=>{
  const consume=extract(sql,'_consume_storage_recovery_candidate');
  const start=consume.indexOf(' -- Permission probes may execute');
  const end=consume.indexOf(' select * into prior',start);assert.ok(start>0&&end>start);
  const added=consume.slice(start,end);
  assert.match(added,/not tongs\._storage_recovery_metadata_allowed\(i,o\.metadata\) and o\.metadata is distinct from old\.metadata/);
  assert.match(added,/o\.metadata->>'size' is distinct from i\.expected_bytes::text/);
  assert.match(added,/Partial provider permission probe cannot commit.*errcode='23514'/);
  assert.ok(consume.indexOf('Partial provider permission probe cannot commit')<consume.indexOf('insert into tongs.storage_recovery_placements'));
  assert.equal(consume.replace(added,'').replace(/^create or replace function /,'create function '),
    extract(controls,'_consume_storage_recovery_candidate'));
});

test('quarantine ordinary/delete/deletion-reappearance behavior is byte-preserved around one INSERT branch',()=>{
  const current=extract(sql,'_guard_storage_quarantine');
  const addition="  if tg_op='INSERT' and tongs._storage_recovery_existing_key_insert_allowed(new) then return new;end if;\n";
  assert.equal(current.split(addition).length,2);
  assert.equal(current.replace(addition,''),extract(controls,'_guard_storage_quarantine'));
  assert.ok(current.indexOf('tongs.storage_quarantine_deletions where object_id=q.object_id')<current.indexOf(addition));
});

test('brand original attestations, DELETE and all ordinary UPDATE branches remain byte-identical',()=>{
  const current=extract(sql,'guard_inspected_brand_object');
  const addition='  if tongs._storage_recovery_existing_key_insert_allowed(new) then return new;end if;\n';
  assert.equal(current.split(addition).length,2);
  assert.equal(current.replace(addition,''),extract(media,'guard_inspected_brand_object'));
  assert.match(current,/if tg_op='INSERT' then\s*if tongs\._storage_recovery_existing_key_insert_allowed/);
});

test('all seven functions have explicit owner, search path and revoked caller execution',()=>{
  const names=['_storage_recovery_user_metadata_allowed','_storage_recovery_probe_metadata_allowed',
    '_storage_recovery_candidate_allowed','_storage_recovery_existing_key_insert_allowed',
    '_consume_storage_recovery_candidate','_guard_storage_quarantine','guard_inspected_brand_object'];
  assert.equal([...sql.matchAll(/^create (?:or replace )?function /gm)].length,names.length);
  for(const [index,name]of names.entries()){
    const body=extract(sql,name);assert.match(body,/set search_path=pg_catalog/);
    assert.match(body,index<2?/immutable security invoker/:/security definer/);
    assert.ok(sql.slice(sql.indexOf('do $provider_private_acl$')).includes("'"+name+'('),name);
  }
  assert.match(sql,/alter function tongs\.'\|\|sig\|\|' owner to postgres/);
  assert.match(sql,/revoke all on function tongs\.'\|\|sig\|\|' from public,anon,authenticated,service_role/);
  assert.doesNotMatch(sql,/grant\s+|disable row level security|no force row level security/i);
});

test('successor does not rewrite original authority, CAS, readiness, finances or historical migration evidence',()=>{
  assert.doesNotMatch(sql,/create (?:or replace )?function tongs\.(?:_publish_workpiece_manifest|_verify_workpiece_manifest_publication|read_workpiece_manifest_version|_storage_recovery_brand_revision_current)/);
  assert.doesNotMatch(sql,/(?:insert into|update|delete from)\s+(?:supabase_migrations|forge_meta\.database_lineage|tongs\.(?:account_balances|financial_runtime_environment_revisions|storage_historical_approvals|storage_historical_retirements|storage_historical_revocations|brand_asset_revisions|workpiece_manifest_publications))/i);
  assert.match(sql,/^commit;\s*$/m);
});
