// Offline SQL-contract checks. Native BEFORE/AFTER execution and all six
// recovery controls must still be demonstrated on the pinned actual runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const oldPath='docs/database/proposals/h444-er1-provider-current-compatibility-successor.draft.sql';
const path='docs/database/proposals/h444-er1-provider-current-before-compatibility-successor.draft.sql';
const old=readFileSync(oldPath,'utf8'),sql=readFileSync(path,'utf8');
const sha=value=>createHash('sha256').update(value).digest('hex');
const extract=(source,name)=>{
  const start=source.search(new RegExp('create (?:or replace )?function tongs\\.'+name+'\\('));
  assert.ok(start>=0,name);const end=source.indexOf('end$$;',start);assert.ok(end>start,name);
  return source.slice(start,end+7);
};
const helper=extract(sql,'_storage_recovery_before_update_allowed');
const profile=extract(sql,'_storage_recovery_current_provider_profile');

test('new alternative is fenced, records actual synthetic observations and preserves previous proposals',()=>{
  assert.equal(sha(old),'2b7f324b27429fb843b416d0ebb8307ac91663a9b61c9114f637e02c0ff8edac');
  assert.equal(sha(readFileSync('docs/database/proposals/h444-er1-provider-compatibility-successor.draft.sql')),
    '70bab0b34ee3ecd89377c41a76095e240150d2f4ddf14668edf18cb301134446');
  assert.ok(path.startsWith('docs/database/proposals/'));
  assert.match(sql,/CURRENT BEFORE PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY: application is not authorized/);
  assert.ok(sql.indexOf('raise exception')<sql.indexOf('create function'));
  for(const hash of['7c0da545266390d0f6b108a3aa7651625eec85488a8b5373b18de6cdff497f69',
    '407abd9928b32e65490145ed67ca5b64276b67136c829dd1200dabf2b8cecad8'])assert.ok(sql.includes(hash));
  assert.match(sql,/not authentic-recovery adoption or certification evidence/);
});

const generatedRequirements=[
  "a.attnum>0 and not a.attisdropped and a.attgenerated<>'')<>1",
  "a.attnum=9 and a.attname='path_tokens'","a.atttypid='text[]'::regtype","a.attgenerated='s'",
  "a.attidentity='' and not a.attnotnull",
  "pg_catalog.pg_get_expr(d.adbin,d.adrelid)='string_to_array(name, ''/''::text)'",
  "a.attnum=3 and a.attname='name'","a.atttypid='text'::regtype",
  "a.attgenerated='' and a.attidentity='' and not a.attnotnull",
  'not exists(select 1 from pg_catalog.pg_attrdef d where d.adrelid=a.attrelid and d.adnum=a.attnum)',
];
const assertExactGeneratedContract=body=>{
  for(const text of generatedRequirements)
    assert.equal(body.split(text).length-1,text==="a.attidentity='' and not a.attnotnull"?2:1,text);
};
test('provider profile accepts exactly the observed sole stored derivation and unchanged plain name input',()=>{
  assertExactGeneratedContract(profile);
  const start=profile.indexOf(' -- PostgreSQL computes stored generated values');
  const end=profile.indexOf(' return exists(select 1 from pg_catalog.pg_index i',start);
  assert.ok(start>0&&end>start);
  assert.equal(profile.slice(0,start)+profile.slice(end),extract(old,'_storage_recovery_current_provider_profile'));
  assert.doesNotMatch(profile,/pg_get_expr[^\n]*(?:like|~)|alter table|alter function|create index|drop index/i);
});

test('additional generated fields or a changed derivation cannot silently broaden the accepted contract',()=>{
  for(const text of generatedRequirements)
    assert.throws(()=>assertExactGeneratedContract(profile.replace(text,'true')),undefined,text);
});

test('private BEFORE projector requires exact derivation inputs and refuses unexpected generated values',()=>{
  for(const text of ['not tongs._storage_recovery_current_provider_profile()',
    'p_old.name is null or p_new.name is distinct from p_old.name',
    "p_old.path_tokens is distinct from pg_catalog.string_to_array(p_old.name,'/'::text)",
    '(p_new.path_tokens is not null and p_new.path_tokens is distinct from p_old.path_tokens) then return false']){
    assert.ok(helper.includes(text),text);
  }
  assert.match(helper,/projected:=p_new;\s*projected\.path_tokens:=p_old\.path_tokens;\s*return tongs\._storage_recovery_candidate_allowed\(p_old,projected\);/);
  assert.equal([...helper.matchAll(/projected\.[a-z_]+:=/g)].length,1);
  assert.doesNotMatch(helper,/return true|return new|return old|p_new\.[a-z_]+\s*:=|update storage\.objects|jsonb_set|coalesce\(p_old\.path_tokens/);
  assert.match(helper,/volatile security definer set search_path=pg_catalog/);
});

test('quarantine changes only the approved recovery UPDATE call, explicitly before generation',()=>{
  const before="  if tg_op='UPDATE' and tongs._storage_recovery_candidate_allowed(old,new) then return new; end if;";
  const after="  if tg_when='BEFORE' and tg_op='UPDATE' and tongs._storage_recovery_before_update_allowed(old,new) then return new; end if;";
  const body=extract(sql,'_guard_storage_quarantine');
  assert.equal(body.split(after).length,2);
  assert.equal(body.replace(after,before),extract(old,'_guard_storage_quarantine'));
  assert.ok(body.indexOf('storage_quarantine_deletions where object_id=q.object_id')<body.indexOf(after));
});

test('brand changes only the approved BEFORE UPDATE recovery call and preserves original attestation branches',()=>{
  const before='  if tongs._storage_recovery_candidate_allowed(old,new) then return new;end if;';
  const after="  if tg_when='BEFORE' and tongs._storage_recovery_before_update_allowed(old,new) then return new;end if;";
  const body=extract(sql,'guard_inspected_brand_object');
  assert.equal(body.split(after).length,2);
  assert.equal(body.replace(after,before),extract(old,'guard_inspected_brand_object'));
  assert.match(body,/if tg_op='UPDATE' then\s*if tg_when='BEFORE'/);
});

test('strict candidate, real AFTER/deferred final state, INSERT projection and all metadata controls remain byte-identical',()=>{
  for(const name of ['_storage_recovery_candidate_allowed','_consume_storage_recovery_candidate',
    '_storage_recovery_existing_key_insert_allowed','_storage_recovery_current_source_supported',
    '_storage_recovery_user_metadata_allowed','_storage_recovery_probe_metadata_allowed']){
    assert.equal(extract(sql,name),extract(old,name),name);
  }
  const strict=extract(sql,'_storage_recovery_candidate_allowed');
  assert.match(strict,/to_jsonb\(p_new\)-array\['version','metadata','updated_at','user_metadata'\]/);
  assert.doesNotMatch(strict,/path_tokens|_before_update_allowed/);
  assert.match(extract(sql,'_consume_storage_recovery_candidate'),/to_jsonb\(o\) is distinct from to_jsonb\(new\)/);
  assert.equal([...sql.matchAll(/_storage_recovery_before_update_allowed\(old,new\)/g)].length,2);
});

test('all ten functions retain explicit ownership, settings and no caller execution widening',()=>{
  assert.equal([...sql.matchAll(/^create (?:or replace )?function /gm)].length,10);
  assert.equal([...sql.matchAll(/as \$\$(?:\n|begin)/g)].length,10);
  assert.equal([...sql.matchAll(/^end\$\$;/gm)].length,10);
  assert.doesNotMatch(sql,/as \$(?!\$)|end\$(?!\$);/);
  assert.ok(sql.includes("'_storage_recovery_before_update_allowed(storage.objects,storage.objects)'"));
  assert.match(sql,/alter function tongs\.'\|\|sig\|\|' owner to postgres/);
  assert.match(sql,/revoke all on function tongs\.'\|\|sig\|\|' from public,anon,authenticated,service_role/);
  assert.doesNotMatch(sql,/grant\s+|disable trigger|session_replication_role|set_config/i);
});

test('alternative introduces no new intent semantics, direct tuple edits, migration/history or financial writes',()=>{
  const policy=source=>source.slice(source.indexOf('alter table tongs.storage_recovery_candidate_intents'),
    source.indexOf('create function tongs._storage_recovery_user_metadata_allowed'));
  assert.equal(policy(sql),policy(old));
  assert.doesNotMatch(sql,/(?:insert into|update|delete from) storage\.(?:objects|buckets|migrations)|alter table storage\.|drop index|create (?:unique )?index/i);
  assert.doesNotMatch(sql,/(?:insert into|update|delete from)\s+(?:supabase_migrations|forge_meta\.database_lineage|tongs\.(?:account_balances|financial_runtime_environment_revisions|storage_historical_approvals|storage_historical_retirements|storage_historical_revocations|brand_asset_revisions|workpiece_manifest_publications))/i);
  assert.match(sql,/^commit;\s*$/m);
});
