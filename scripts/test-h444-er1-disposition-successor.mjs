// Static proposal/source checks only. No SQL is parsed/applied and no native
// classification, authentic source inventory or certification is claimed.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const draft = readFileSync('docs/database/proposals/h444-er1-disposition-successor.draft.sql', 'utf8');
const media = readFileSync('docs/database/proposals/h444-er1-media-integration.draft.sql', 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');
const normalize = text => text.replace(/\s+/g, ' ').trim();
function fn(text, name) {
  const start = text.search(new RegExp(`create (?:or replace )?function tongs\\.${name}\\(`));
  assert.ok(start >= 0, name);
  const end = text.indexOf('\nend$$;', start);
  assert.ok(end > start, name);
  return text.slice(start, end + '\nend$$;'.length);
}

test('disposition successor remains a new hard-fenced proposal with no original authority writes', () => {
  const fence = draft.indexOf("raise exception 'H444-ER-1 DISPOSITION SUCCESSOR DRAFT ONLY");
  assert.ok(fence > 0 && fence < draft.indexOf('create function'));
  assert.doesNotMatch(draft, /^\s*(?:grant\s|insert\s+into\s|update\s+tongs\.|delete\s+from\s|alter\s+table\s|drop\s+)/im);
  assert.doesNotMatch(draft, /(?:include-all|migration repair|session_replication_role|disable trigger)/i);
  assert.match(draft, /Complete reviewed recovery\/media and original authority predecessors required/);
});

test('authoritative classification never trusts an operator disposition label', () => {
  const authority = fn(draft, '_storage_recovery_authoritative_disposition');
  assert.doesNotMatch(authority, /source_disposition|restored_flag|user_metadata\s*->|auth\.role\(/);
  for (const relation of ['storage_quarantine_objects', 'storage_quarantine_deletions',
    'storage_historical_objects', 'storage_historical_observations', 'storage_historical_approvals',
    'storage_historical_retirements', 'storage_historical_revocations']) {
    assert.ok(authority.includes(`tongs.${relation}`), relation);
  }
  assert.match(authority, /p_source_identity->>'bucket'=p_bucket/);
  assert.match(authority, /p_source_identity->>'path_sha256' is distinct from path_hash/);
  assert.match(authority, /x\.object_id=source_id or \(x\.bucket=p_bucket and x\.path_sha256=path_hash\)/);
  assert.match(authority, /q\.identity is distinct from p_source_identity/);
  assert.ok(authority.indexOf("return 'deleted'") < authority.indexOf("return 'quarantined'"));
});

test('historical disposition is generation-specific and validates original approval provenance', () => {
  const authority = fn(draft, '_storage_recovery_authoritative_disposition');
  assert.match(authority, /h\.identity=\(p_source_identity-'updated_at'\)/);
  assert.match(authority, /approval\.manifest_sha256 is distinct from observation\.manifest_sha256/);
  assert.match(authority, /observation\.manifest_sha256 is distinct from encode\(extensions\.digest/);
  assert.match(authority, /observation\.manifest->>'policy' is distinct from 'forge\.storage-historical-accounting\.v1'/);
  assert.match(authority, /observation\.manifest->'objects' @> jsonb_build_array\(h\.identity\)/);
  assert.match(authority, /retirement\.operation='DELETE' then return 'deleted'/);
  assert.match(authority, /return 'historical-retired'/);
  assert.match(authority, /return 'historical-revoked'/);
  assert.ok(authority.indexOf("return 'historical-retired'") < authority.indexOf("return 'historical-approved'"));
  assert.ok(authority.indexOf("return 'historical-revoked'") < authority.indexOf("return 'historical-approved'"));
  assert.match(authority, /Changed historical generation lacks original retirement/);
});

test('unapproved observation and unresolved ownership cannot become ordinary authority', () => {
  const authority = fn(draft, '_storage_recovery_authoritative_disposition');
  assert.match(authority, /not exists\(select 1 from tongs\.storage_historical_approvals a where a\.observation_id=x\.id\)/);
  assert.match(authority, /jsonb_build_array\(p_source_identity-'updated_at'\)/);
  assert.match(authority, /select w\.created_by into owner_id from tongs\.workspaces/);
  assert.match(authority, /tongs\._storage_capacity_workspace\(p_bucket,p_key\)/);
  assert.match(authority, /if owner_id is null then return 'unresolved'/);
  assert.ok(authority.lastIndexOf("return 'unresolved'") < authority.indexOf("return 'ordinary'"));
});

test('insert and final seal reject false labels and recheck source state before completion', () => {
  const check = fn(draft, '_assert_storage_recovery_source_disposition');
  assert.match(check, /g\.source_disposition is distinct from actual/);
  assert.match(check, /g\.source_disposition='archived' or g\.target_disposition='archived'/);
  assert.match(check, /actual='deleted' and \(g\.target_disposition<>'absent' or g\.body_required\)/);
  assert.match(draft, /create trigger storage_recovery_disposition_insert before insert on tongs\.storage_recovery_generations/);
  assert.match(draft, /create trigger storage_recovery_disposition_seal before insert on tongs\.storage_recovery_seals/);
  for (const name of ['_guard_storage_recovery_source_disposition_insert', '_guard_storage_recovery_source_disposition_seal']) {
    const guard = fn(draft, name);
    assert.match(guard, /storage_recovery_runs where run_id=new\.run_id for update/);
    assert.match(guard, /_assert_storage_recovery_source_disposition\(/);
  }
  assert.match(fn(draft, '_guard_storage_recovery_source_disposition_seal'), /order by o\.id for share of o/);
});

test('runtime brand authority rechecks original rows and actual target instead of trusting a sealed enum', () => {
  const helper = fn(draft, '_storage_recovery_disposition_allows_brand');
  assert.match(helper, /_storage_recovery_run_bound\(p_run_id\)/);
  assert.match(helper, /join storage\.objects o on o\.id=x\.target_object_id/);
  assert.match(helper, /x\.target_version=o\.version/);
  assert.match(helper, /x\.target_identity=tongs\._storage_quarantine_identity\(o\)/);
  assert.match(helper, /to_jsonb\(o\)=to_jsonb\(p_current\)/);
  assert.match(helper, /_storage_recovery_authoritative_disposition\(g\.source_identity,g\.bucket_id,g\.object_key\)/);
  assert.match(helper, /g\.source_disposition=actual and actual in \('ordinary','historical-approved'\)/);
  assert.match(fn(draft, '_storage_recovery_brand_context'), /_storage_recovery_disposition_allows_brand\(p_run_id,p_source_object_id,p_source_version,o\)/);
  assert.match(fn(draft, '_storage_recovery_brand_revision_current'), /_storage_recovery_disposition_allows_brand\(receipt\.run_id,receipt\.source_object_id,receipt\.source_version,p_current\)/);
});

test('private media successors preserve every original check outside the replaced enum predicate', () => {
  const originalContext = fn(media, '_storage_recovery_brand_context').replace('create function', 'create or replace function');
  const contextStart = originalContext.indexOf('  if not exists(select 1 from tongs.storage_recovery_generations g');
  const contextEnd = originalContext.indexOf(' then\n', contextStart);
  assert.ok(contextStart > 0 && contextEnd > contextStart);
  const expectedContext = originalContext.slice(0, contextStart)
    + '  if not tongs._storage_recovery_disposition_allows_brand(p_run_id,p_source_object_id,p_source_version,o)'
    + originalContext.slice(contextEnd);
  assert.equal(normalize(fn(draft, '_storage_recovery_brand_context')), normalize(expectedContext));
  const originalReady = fn(media, '_storage_recovery_brand_revision_current').replace('create function', 'create or replace function');
  const readyStart = originalReady.indexOf('  if not exists(select 1 from tongs.storage_recovery_generations g');
  const readyEnd = originalReady.indexOf(' then return false;end if;', readyStart);
  assert.ok(readyStart > 0 && readyEnd > readyStart);
  const expectedReady = originalReady.slice(0, readyStart)
    + '  if not tongs._storage_recovery_disposition_allows_brand(receipt.run_id,receipt.source_object_id,receipt.source_version,p_current)'
    + ' then\n    return false;\n  end if;'
    + originalReady.slice(readyEnd + ' then return false;end if;'.length);
  assert.equal(normalize(fn(draft, '_storage_recovery_brand_revision_current')), normalize(expectedReady));
});

test('all new or replaced functions retain explicit postgres ownership and zero caller grants', () => {
  const definitions = [...draft.matchAll(/^create (?:or replace )?function tongs\.([a-z_]+)\(/gm)].map(m => m[1]);
  assert.equal(definitions.length, 7);
  for (const name of definitions) assert.ok(draft.includes(`'${name}(`), `${name} lockdown membership`);
  assert.match(draft, /alter function tongs\.'\|\|signature\|\|' owner to postgres/);
  assert.match(draft, /revoke all on function tongs\.'\|\|signature\|\|' from public,anon,authenticated,service_role/);
  assert.equal([...draft.matchAll(/security definer set search_path=pg_catalog/g)].length, definitions.length);
});

test('original reviewed 2205 draft bytes are preserved', () => {
  for (const [path, expected] of [
    ['docs/database/proposals/h444-er1-recovery-bindings.draft.sql','734e25bc6621fe21a5c75678cc548742a17c442e5102327a0c797f93cc23b731'],
    ['docs/database/proposals/h444-er1-control-integration.draft.sql','61f78549319128ccc4fb37c7c629347296f0fea4d5eb81b345da62d45c6c7861'],
    ['docs/database/proposals/h444-er1-media-integration.draft.sql','1c967cf5751bbef8e996782bf6a726252cd2bf5077d78ee8e396728493f397e4'],
  ]) assert.equal(hash(Buffer.from(readFileSync(path, 'utf8').replaceAll('\r\n','\n'))), expected, path);
});
