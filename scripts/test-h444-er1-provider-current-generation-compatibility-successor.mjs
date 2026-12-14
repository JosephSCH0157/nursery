// Offline SQL source contracts only. This suite never dispatches SQL, starts
// resources, reads accepted material or establishes native recovery evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const path='docs/database/proposals/h444-er1-provider-current-generation-compatibility-successor.draft.sql';
const priorPath='docs/database/proposals/h444-er1-provider-current-timing-compatibility-successor.draft.sql';
const bindingsPath='docs/database/proposals/h444-er1-recovery-bindings.draft.sql';
const sql=readFileSync(path,'utf8'),prior=readFileSync(priorPath,'utf8');
const frozen=execFileSync('git',['show','2205f33d080581bea019728b64e63358b2a769f3:'+bindingsPath],{windowsHide:true,maxBuffer:1024*1024});
const original=frozen.toString('utf8');
const sha=value=>createHash('sha256').update(value).digest('hex');
const helperName='_storage_recovery_generation_user_metadata_allowed';
const signature=helperName+'(uuid,uuid,text,jsonb,text,text,boolean,text,bigint,text,uuid,text,jsonb,text,text,text)';
const extract=(source,name)=>{
  const start=source.search(new RegExp('create (?:or replace )?function tongs\\.'+name+'\\('));
  assert.ok(start>=0,name);const end=source.indexOf('end$$;',start);assert.ok(end>start,name);
  return source.slice(start,end+7);
};
const start='check ((target_disposition = \'absent\' or (';
const end="and http_readback_receipt_sha256 ~ '^[a-f0-9]{64}$')) is true)";
const liveCheck=(source,offset=0)=>{
  const a=source.indexOf(start,offset);assert.ok(a>=0,'complete CHECK start');
  const b=source.indexOf(end,a);assert.ok(b>a,'complete CHECK end');return source.slice(a,b+end.length);
};
const strict="target_identity->'user_metadata' is not distinct from source_identity->'user_metadata'";
const alternative=`(${strict}
      or tongs.${helperName}(
       run_id,source_object_id,source_version,source_identity,bucket_id,object_key,body_required,body_sha256,body_bytes,
       target_disposition,target_object_id,target_version,target_identity,source_raw_metadata_sha256,
       target_raw_metadata_sha256,field_difference_receipt_sha256))`;
const appendix=sql.slice(sql.indexOf('-- Generation evidence must retain'));
const helper=extract(sql,helperName);
const replacement=sql.slice(sql.indexOf('do $generation_check_replacement$'));

test('all frozen predecessors and all ten V4 function definitions remain byte-identical',()=>{
  assert.equal(sha(frozen),'734e25bc6621fe21a5c75678cc548742a17c442e5102327a0c797f93cc23b731');
  assert.equal(sha(readFileSync(bindingsPath)),sha(frozen));
  for(const[p,h]of[
    [priorPath,'53de9c5db3b96447e8beb13f701395752d3c79a599ced487c75e2b68dacf2a08'],
    ['docs/database/proposals/h444-er1-provider-current-before-compatibility-successor.draft.sql','a5ab66d6975a230e771cd54a9e4f3e8f77c3ab7281cdaf74058bf9d1af7c460b'],
    ['docs/database/proposals/h444-er1-provider-current-compatibility-successor.draft.sql','2b7f324b27429fb843b416d0ebb8307ac91663a9b61c9114f637e02c0ff8edac'],
    ['docs/database/proposals/h444-er1-provider-compatibility-successor.draft.sql','70bab0b34ee3ecd89377c41a76095e240150d2f4ddf14668edf18cb301134446'],
  ])assert.equal(sha(readFileSync(p)),h,p);
  const names=[...prior.matchAll(/^create (?:or replace )?function tongs\.([a-z_]+)\(/gm)].map(m=>m[1]);
  assert.equal(names.length,10);
  for(const name of names)assert.equal(extract(sql,name),extract(prior,name),name);
  assert.equal([...sql.matchAll(/^create (?:or replace )?function /gm)].length,11);
});

test('the alternative has its own aborting fence and preserves the full V4 payload',()=>{
  const expected=prior.slice(0,prior.lastIndexOf('commit;'))
    .replace('-- H444-ER-1 Storage 1.104.7 CURRENT phase-specific alternative: REVIEW DRAFT ONLY.',
      '-- H444-ER-1 Storage 1.104.7 CURRENT generation alternative: REVIEW DRAFT ONLY.')
    .replace('CURRENT TIMING PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY: application is not authorized',
      'CURRENT GENERATION PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY: application is not authorized');
  assert.equal(sql.slice(0,expected.length),expected);
  assert.equal(sql.split('CURRENT GENERATION PROVIDER COMPATIBILITY ALTERNATIVE DRAFT ONLY: application is not authorized').length,2);
  assert.ok(sql.indexOf('raise exception')<sql.indexOf('create function'));
  assert.match(sql,/^begin;$/m);assert.match(sql,/\ncommit;\n$/);
});

const assertExactCheck=source=>{
  const check=liveCheck(source);
  assert.equal(check.split(alternative).length,2,'one bounded disjunct');
  assert.equal(check.replace(alternative,strict),liveCheck(original),'every other original clause retained');
};
test('normalized probe copies the original CHECK; only one bounded disjunct changes the replacement',()=>{
  assert.equal(liveCheck(sql),liveCheck(original));
  assertExactCheck(replacement);
  for(const mutation of[
    replacement.replace(alternative,'true'),
    replacement.replace("and target_identity->'owner' is not distinct from source_identity->'owner'",''),
    replacement.replace(strict,'true'),
    replacement.replace('field_difference_receipt_sha256))','field_difference_receipt_sha256)) or true'),
  ])assert.throws(()=>assertExactCheck(mutation));
});

test('replacement identifies exactly one complete validated catalog CHECK and drops only its quoted name',()=>{
  assert.match(appendix,/create temporary table _h444_er1_generation_check_probe\s*\(like tongs\.storage_recovery_generations\) on commit drop;/);
  assert.match(appendix,/to_regclass\('pg_temp\._h444_er1_generation_check_probe'\) is not null/);
  assert.match(appendix,/select pg_catalog\.pg_get_constraintdef\(c\.oid\) into strict expected_definition/);
  assert.match(appendix,/pg_catalog\.pg_get_constraintdef\(c\.oid\)=expected_definition/);
  assert.match(appendix,/if matches<>1 then/);
  assert.match(appendix,/c\.convalidated and c\.conislocal and c\.coninhcount=0/);
  assert.match(appendix,/execute pg_catalog\.format\('alter table tongs\.storage_recovery_generations drop constraint %I',old_constraint\)/);
  assert.equal([...appendix.matchAll(/drop constraint/g)].length,1);
  assert.match(appendix,/add constraint storage_recovery_generation_live_target_transport_check\s*check/);
  assert.equal([...appendix.matchAll(/drop table pg_temp\._h444_er1_generation_check_probe;/g)].length,1);
  assert.doesNotMatch(appendix,/not valid|cascade|including constraints|including all/i);
  const dependencies=appendix.slice(0,appendix.indexOf('create function'));
  for(const relation of['generations','candidate_intents','placements','attempts','local_target']){
    assert.match(dependencies,new RegExp('exists\\(select 1 from tongs\\.storage_recovery_'+relation+'\\)'));
  }
});

const requiredBindings=[
  "p_target_disposition='live' and p_body_required",
  'p_target_object_id=p_source_object_id',
  "p_source_identity->'user_metadata'='null'::jsonb",
  "p_target_identity->'user_metadata'='{}'::jsonb",
  'p.intent_id=i.intent_id and p.run_id=i.run_id',
  'i.run_id=p_run_id and i.source_object_id=p_source_object_id',
  'i.source_version is not distinct from p_source_version',
  'i.source_identity=p_source_identity and i.bucket_id=p_bucket_id and i.object_key=p_object_key',
  'i.expected_old_object_sha256=p_source_raw_metadata_sha256',
  'i.field_difference_review_sha256=p_field_difference_receipt_sha256',
  'i.expected_content_sha256=p_body_sha256 and i.expected_bytes=p_body_bytes',
  "i.provider_transport_policy='storage-1.104.7-null-to-empty-user-v1'",
  'p.object_id=p_target_object_id and p.provider_version=p_target_version',
  'p.identity=p_target_identity and p.raw_object_sha256=p_target_raw_metadata_sha256',
  'p.expected_content_sha256=i.expected_content_sha256 and p.expected_bytes=i.expected_bytes',
  "p.publication_kind='template-metadata'",
];
const assertEvidenceBindings=body=>{
  for(const binding of requiredBindings)assert.equal(body.split(binding).length,2,binding);
  assert.match(body,/\)\) is true;\s*end\$\$;\s*$/,'SQL NULL predicate fails closed');
  assert.doesNotMatch(body,/\bor\b|coalesce|nullif/i,'no alternate or wildcard proof');
  assert.deepEqual([...body.matchAll(/\b(?:from|join) (tongs\.[a-z_]+)/g)].map(m=>m[1]),[
    'tongs.storage_recovery_candidate_intents','tongs.storage_recovery_placements',
  ]);
};
test('every source/target/provenance/content/review binding is mandatory and requires the final placement',()=>{
  assertEvidenceBindings(helper);
  for(const binding of requiredBindings){
    assert.throws(()=>assertEvidenceBindings(helper.replace(binding,'true')),binding);
  }
  assert.throws(()=>assertEvidenceBindings(helper.replace("'template-metadata'","'unchanged-metadata-probe'")));
  assert.throws(()=>assertEvidenceBindings(helper.replace("'storage-1.104.7-null-to-empty-user-v1'","'strict-tuple-v1'")));
  assert.throws(()=>assertEvidenceBindings(helper.replace(')) is true;',")) or true;")));
});

test('historical proof has no dependency on current objects, runtime authority or clocks',()=>{
  assert.doesNotMatch(helper,/storage\.objects|storage\.buckets|storage\.migrations|run_phases|local_target|run_bound|provider_profile|clock_timestamp|now\(|pg_control_system|schema_migrations|auth\.|pg_current_xact_id/i);
  // The retained write guard, rather than a JSON-null inference, proves SQL NULL.
  const writePolicy=extract(sql,'_storage_recovery_user_metadata_allowed');
  assert.match(writePolicy,/and p_old is null and p_new='\{\}'::jsonb/);
  assert.equal(writePolicy,extract(prior,'_storage_recovery_user_metadata_allowed'));
  assert.doesNotMatch(helper,/_storage_recovery_user_metadata_allowed\(/);
});

test('the helper is private, owner-bound and safe for the existing compiler contract',()=>{
  assert.match(helper,/returns boolean language plpgsql stable security definer set search_path=pg_catalog as \$\$/);
  assert.ok(appendix.includes('alter function tongs.'+signature+' owner to postgres;'));
  assert.ok(appendix.includes('revoke all on function tongs.'+signature+' from public,anon,authenticated,service_role;'));
  assert.match(appendix,/f\.provolatile<>'s'/);
  assert.match(appendix,/not f\.prosecdef/);
  assert.match(appendix,/pg_catalog\.pg_get_userbyid\(f\.proowner\)<>'postgres'/);
  assert.match(appendix,/a\.grantee<>f\.proowner/);
  assert.doesNotMatch(appendix,/\bgrant\b|disable trigger|session_replication_role|set_config|\b(?:insert into|update|delete from|truncate)\s+(?:tongs\.|storage\.|supabase_migrations|forge_meta\.)/i);
  assert.doesNotMatch(appendix,/alter table (?:storage\.|tongs\.(?!storage_recovery_generations))/i);
  assert.doesNotMatch(appendix,/\b(?:create|alter) policy\b/i);
});
