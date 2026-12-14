// Offline source/caller contracts only. Native rollback, final-state and all
// recovery controls remain required on the actual pinned runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const priorPath='docs/database/proposals/h444-er1-provider-current-before-compatibility-successor.draft.sql';
const path='docs/database/proposals/h444-er1-provider-current-timing-compatibility-successor.draft.sql';
const old=readFileSync(priorPath,'utf8'),sql=readFileSync(path,'utf8');
const canonicalPath='supabase/migrations/20261111201029_storage_historical_quarantine.sql';
const canonical=readFileSync(canonicalPath,'utf8');
const brand=readFileSync('supabase/migrations/20261211044957_brand_video_attestation_authority.sql','utf8');
const sha=value=>createHash('sha256').update(value).digest('hex');
const extract=(source,name)=>{
  const start=source.search(new RegExp('create (?:or replace )?function tongs\\.'+name+'\\('));
  assert.ok(start>=0,name);const end=source.indexOf('end$$;',start);assert.ok(end>start,name);
  return source.slice(start,end+7);
};
const quarantine=extract(sql,'_guard_storage_quarantine');
const before="  if tg_when='BEFORE' and tg_op='UPDATE' and tongs._storage_recovery_before_update_allowed(old,new) then return new; end if;";
const after="  if tg_when='AFTER' and tg_op='UPDATE' and tongs._storage_recovery_candidate_allowed(old,new) then return new; end if;";
const assertPhaseContract=body=>{
  assert.equal(body.split(before).length,2,'exact BEFORE projection branch');
  assert.equal(body.split(after).length,2,'exact AFTER strict branch');
  assert.ok(body.indexOf(before)<body.indexOf(after));
  assert.doesNotMatch(body,/tg_when='AFTER'[^\n]*_storage_recovery_before_update_allowed/);
};

test('canonical frozen caller attaches the same quarantine function BEFORE and AFTER',()=>{
  const frozen=execFileSync('git',['show','2205f33d080581bea019728b64e63358b2a769f3:'+canonicalPath],{windowsHide:true,maxBuffer:1024*1024});
  assert.equal(sha(frozen),'98fb99e3b5797d5266efe92d6e6b3cd8cb2e2e436fb4549cfaff1f1aa12563b6');
  assert.equal(sha(readFileSync(canonicalPath)),sha(frozen));
  assert.match(canonical,/create trigger forge_storage_quarantine_guard before insert or update or delete on storage\.objects\s*for each row execute function tongs\._guard_storage_quarantine\(\)/);
  assert.match(canonical,/create trigger forge_storage_00_quarantine_final_guard after insert or update on storage\.objects\s*for each row execute function tongs\._guard_storage_quarantine\(\)/);
  assert.equal([...canonical.matchAll(/execute function tongs\._guard_storage_quarantine\(\)/g)].length,2);
});

test('both canonical quarantine timing phases have separate approved recovery admissions',()=>{
  assertPhaseContract(quarantine);
  assert.equal(quarantine.replace(after+'\n',''),extract(old,'_guard_storage_quarantine'));
  assert.ok(quarantine.indexOf('storage_quarantine_deletions where object_id=q.object_id')<quarantine.indexOf(before));
  assert.ok(quarantine.indexOf(after)<quarantine.indexOf("  if tg_op='INSERT' or"));
});

test('missing AFTER or use of a projected AFTER tuple cannot pass the caller contract',()=>{
  for(const mutated of[quarantine.replace(after,''),quarantine.replace(after,after.replace('_storage_recovery_candidate_allowed','_storage_recovery_before_update_allowed')),
    quarantine.replace(after,after.replace("tg_when='AFTER' and ",''))]){
    assert.throws(()=>assertPhaseContract(mutated));
  }
});

test('brand canonical caller is BEFORE only and its implementation stays byte-identical',()=>{
  assert.match(brand,/create trigger [a-zA-Z0-9_]+\s+before insert or update or delete on storage\.objects\s+for each row execute function tongs\.guard_inspected_brand_object\(\)/i);
  assert.equal([...brand.matchAll(/execute function tongs\.guard_inspected_brand_object\(\)/g)].length,1);
  assert.equal(extract(sql,'guard_inspected_brand_object'),extract(old,'guard_inspected_brand_object'));
  assert.doesNotMatch(extract(sql,'guard_inspected_brand_object'),/tg_when='AFTER'/);
});

test('strict full tuple, BEFORE derivation, INSERT, deferred state, metadata and exact profiles are unchanged',()=>{
  for(const name of['_storage_recovery_current_provider_profile','_storage_recovery_before_update_allowed',
    '_storage_recovery_current_source_supported','_storage_recovery_user_metadata_allowed','_storage_recovery_probe_metadata_allowed',
    '_storage_recovery_candidate_allowed','_storage_recovery_existing_key_insert_allowed','_consume_storage_recovery_candidate']){
    assert.equal(extract(sql,name),extract(old,name),name);
  }
  const strict=extract(sql,'_storage_recovery_candidate_allowed');
  assert.doesNotMatch(strict,/path_tokens|_before_update_allowed/);
  assert.match(extract(sql,'_consume_storage_recovery_candidate'),/to_jsonb\(o\) is distinct from to_jsonb\(new\)/);
  assert.match(extract(sql,'_consume_storage_recovery_candidate'),/Partial provider permission probe cannot commit/);
});

test('all older drafts and ten private function contracts remain preserved under a new fence',()=>{
  assert.equal(sha(old),'a5ab66d6975a230e771cd54a9e4f3e8f77c3ab7281cdaf74058bf9d1af7c460b');
  for(const[p,h]of[
    ['docs/database/proposals/h444-er1-provider-current-compatibility-successor.draft.sql','2b7f324b27429fb843b416d0ebb8307ac91663a9b61c9114f637e02c0ff8edac'],
    ['docs/database/proposals/h444-er1-provider-compatibility-successor.draft.sql','70bab0b34ee3ecd89377c41a76095e240150d2f4ddf14668edf18cb301134446'],
  ])assert.equal(sha(readFileSync(p)),h);
  assert.ok(path.startsWith('docs/database/proposals/'));
  assert.match(sql,/CURRENT TIMING PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY: application is not authorized/);
  assert.ok(sql.indexOf('raise exception')<sql.indexOf('create function'));
  assert.equal(sql.slice(sql.indexOf('do $provider_private_acl$')),old.slice(old.indexOf('do $provider_private_acl$')));
  assert.equal([...sql.matchAll(/^create (?:or replace )?function /gm)].length,10);
  assert.equal([...sql.matchAll(/as \$\$(?:\n|begin)/g)].length,10);
  assert.equal([...sql.matchAll(/^end\$\$;/gm)].length,10);
});

test('no new row, financial, schema privilege, migration or source normalization operation is added',()=>{
  assert.doesNotMatch(sql,/grant\s+|disable trigger|session_replication_role|set_config|alter table storage\./i);
  assert.doesNotMatch(sql,/(?:insert into|update|delete from) storage\.(?:objects|buckets|migrations)/i);
  assert.doesNotMatch(sql,/(?:insert into|update|delete from)\s+(?:supabase_migrations|forge_meta\.database_lineage|tongs\.(?:account_balances|financial_runtime_environment_revisions|storage_historical_approvals|storage_historical_retirements|storage_historical_revocations|brand_asset_revisions|workpiece_manifest_publications))/i);
  assert.match(sql,/^commit;\s*$/m);
});
