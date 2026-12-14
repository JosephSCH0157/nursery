// Explicit, separately reviewed SYNTHETIC native payload successor. This module
// does not alter the original three-draft compiler or dispatch any SQL.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compileSyntheticNativeFixture, NATIVE_DRAFTS} from './h444-er1-native-fixture.mjs';

export const DISPOSITION_SUCCESSOR = Object.freeze({
  path: 'docs/database/proposals/h444-er1-disposition-successor.draft.sql',
  bytes: 15928,
  sha256: '804fcaaf00941193c220c34a1df73956d897e477aa100fceaddb2a22ebaf31a3',
});
export const DISPOSITION_PRIVATE_SIGNATURES = Object.freeze([
  'tongs._storage_recovery_authoritative_disposition(jsonb,text,text)',
  'tongs._assert_storage_recovery_source_disposition(tongs.storage_recovery_generations)',
  'tongs._guard_storage_recovery_source_disposition_insert()',
  'tongs._guard_storage_recovery_source_disposition_seal()',
  'tongs._storage_recovery_disposition_allows_brand(uuid,uuid,text,storage.objects)',
  'tongs._storage_recovery_brand_context(uuid,uuid,uuid,uuid,text)',
  'tongs._storage_recovery_brand_revision_current(uuid,storage.objects)',
]);
const hash = value => createHash('sha256').update(value).digest('hex');
const literal = value => `'${value.replaceAll("'", "''")}'`;
const BASE_ACL_SENTINEL = '\nDO $native_acl$\n';
const FENCE = "do $draft_only$ begin\n  raise exception 'H444-ER-1 DISPOSITION SUCCESSOR DRAFT ONLY: application is not authorized';\nend $draft_only$;";

function dispositionBody(bytes) {
  assert.ok(Buffer.isBuffer(bytes), 'exact_successor_source_bytes_required');
  assert.equal(bytes.length, DISPOSITION_SUCCESSOR.bytes, 'successor_size_changed');
  assert.equal(hash(bytes), DISPOSITION_SUCCESSOR.sha256, 'successor_bytes_changed');
  const sql = bytes.toString('utf8');
  assert.equal(sql.split(FENCE).length, 2, 'one_exact_successor_fence');
  const begin = '\nbegin;\n';
  assert.equal(sql.split(begin).length, 2, 'one_successor_outer_begin');
  assert.ok(sql.endsWith('commit;\n'), 'successor_outer_commit_required');
  return sql.replace(begin, '\n')
    .replace(FENCE, '-- Exact successor fence replaced only within this separately reviewed synthetic transaction.')
    .slice(0, -'commit;\n'.length);
}

function privateDispositionAssertions() {
  return `DO $disposition_private_acl$
DECLARE signature text; p record;
BEGIN
 FOREACH signature IN ARRAY ARRAY[${DISPOSITION_PRIVATE_SIGNATURES.map(literal).join(',')}] LOOP
  SELECT x.* INTO p FROM pg_catalog.pg_proc x WHERE x.oid=pg_catalog.to_regprocedure(signature);
  IF NOT FOUND OR pg_catalog.pg_get_userbyid(p.proowner)<>'postgres' OR NOT p.prosecdef
   OR NOT coalesce(p.proconfig @> ARRAY['search_path=pg_catalog'],false)
   OR EXISTS(SELECT 1 FROM pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner) THEN
   RAISE EXCEPTION 'Private disposition successor function contract failed: %',signature;
  END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t
  WHERE t.tgrelid='tongs.storage_recovery_generations'::regclass AND t.tgname='storage_recovery_disposition_insert'
   AND t.tgfoid='tongs._guard_storage_recovery_source_disposition_insert()'::regprocedure
   AND t.tgtype=7 AND t.tgenabled='O' AND NOT t.tgisinternal)
 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t
  WHERE t.tgrelid='tongs.storage_recovery_seals'::regclass AND t.tgname='storage_recovery_disposition_seal'
   AND t.tgfoid='tongs._guard_storage_recovery_source_disposition_seal()'::regprocedure
   AND t.tgtype=7 AND t.tgenabled='O' AND NOT t.tgisinternal) THEN
  RAISE EXCEPTION 'Active disposition insert/seal guards required';
 END IF;
END $disposition_private_acl$;
`;
}

/** Caller must use an independently reviewed program closure naming THIS module
 * and the pinned successor. The old harness never selects it implicitly. The
 * inherited plan/journal checks remain necessary but do not prove external
 * isolation or fsync; the reviewed runner owns those observations and dispatch. */
export function compileSyntheticNativeDispositionFixture(files, plan, expected, now) {
  assert.ok(files && Object.getPrototypeOf(files) === Object.prototype, 'plain_complete_native_sources');
  assert.deepEqual(Reflect.ownKeys(files).sort(), [...NATIVE_DRAFTS.map(p => p.path), DISPOSITION_SUCCESSOR.path].sort(),
    'exact_four_reviewed_sources_required');
  const baseFiles = Object.fromEntries(NATIVE_DRAFTS.map(pin => [pin.path, files[pin.path]]));
  const base = compileSyntheticNativeFixture(baseFiles, plan, expected, now);
  assert.equal(base.sql.split(BASE_ACL_SENTINEL).length, 2, 'one_exact_original_acl_sentinel');
  assert.ok(base.sql.endsWith('COMMIT;\n'), 'one_original_transaction_commit');
  const body = dispositionBody(files[DISPOSITION_SUCCESSOR.path]);
  // Function replacement preserves SQL dollar quotes/regex anchors literally;
  // String replacement syntax would interpret $$ and $' inside the SQL text.
  const sql = base.sql.replace(BASE_ACL_SENTINEL, () =>
    `\n-- Explicit source-authority successor; original three source drafts retained.\n${body}\n${privateDispositionAssertions()}${BASE_ACL_SENTINEL}`);
  assert.equal([...sql.matchAll(/^BEGIN;$/gm)].length, 1, 'one_native_transaction_begin');
  assert.equal([...sql.matchAll(/^COMMIT;$/gm)].length, 1, 'one_native_transaction_commit');
  return {...base, schema: 'forge.h444-er1-synthetic-native-disposition-payload.v2',
    sql, sqlSha256: hash(sql), draftManifest: [...base.draftManifest, {...DISPOSITION_SUCCESSOR}],
    successorSelectedExplicitly: true, privateDispositionFunctions: [...DISPOSITION_PRIVATE_SIGNATURES],
    executionPerformed: false, authenticRestoration: false, certified: false};
}
