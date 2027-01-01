import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync, spawnSync} from 'node:child_process';
import {prepareRecoveryEquivalence, RECOVERY_PREPARATION_FILES} from './prepare-storage-recovery-equivalence.mjs';

test('ER-1 preparation binds current source while leaving all execution authorities closed', () => {
  const p = prepareRecoveryEquivalence();
  assert.equal(p.schema, 'forge.h444-er1-source-preparation.v1');
  assert.match(p.candidate, /^[a-f0-9]{40}$/);
  for (const key of ['connected', 'decrypted', 'restored', 'executionAuthorized', 'certified']) {
    assert.equal(p[key], false, key);
  }
  assert.equal(p.target, 'NOT_CREATED');
  assert.equal(p.acceptedSource.bodyCount, 475);
  assert.equal(p.acceptedSource.bodyBytes, 447475);
  assert.match(p.acceptedSource.basis, /NOT_NEW_AUTHENTIC_INSPECTION/);
  assert.equal(p.lineage.historicalCount, 477);
  assert.equal(p.lineage.baselineCount, 64);
  assert.equal(p.lineage.head, '20270101113000');
  assert.equal(p.lineage.cliVersion, '2.84.2');
  assert.equal(p.lineage.draftIsInSharedTail, false);
  assert.equal(p.files.length, RECOVERY_PREPARATION_FILES.length);
  assert.match(p.sourceProgramSetSha256, /^[a-f0-9]{64}$/);
  assert.equal(p.boundedPlanProof.executionAuthorized, false);
  assert.equal(p.boundedPlanProof.certified, false);
  assert.equal(p.boundedPlan.inventory.programClosureSha256, p.sourceProgramSetSha256);
  assert.equal(p.support.ticket, 'SU-518524');
  assert.equal(p.support.furtherConfirmationRequiredForAlternativeDevelopment, false);
  assert.equal(p.implementationBoundary.productionSemanticsChanged, false);
  assert.equal(p.implementationBoundary.authenticGenerationBindingsCreated, false);
  assert.match(p.coldStart.deliveryObligations, /OUTSTANDING/);
  assert.match(p.coldStart.intermediateDeliveryRelocation, /REQUIRES_FORMAL/);
  assert.match(p.coldStart.originalExactGates, /UNCHANGED_NOT_CLAIMED/);
  assert.match(p.coldStart.executionFeasibility, /NOT_ESTABLISHED/);
});

test('ER-1 CLI rejects execution, credentials and authentic evidence flags', () => {
  for (const flag of ['--execute', '--authorization', '--connection-file', '--decrypt',
    '--ciphertext', '--restore', '--create-target', '--apply', '--certify']) {
    const result = spawnSync(process.execPath,
      ['scripts/prepare-storage-recovery-equivalence.mjs', flag, 'inert'],
      {encoding: 'utf8', timeout: 5000});
    assert.notEqual(result.status, 0, flag);
    assert.match(result.stderr, /accepts no target, private inputs, credentials, approvals or execution flags/, flag);
    assert.equal(result.stdout, '', flag);
  }
});

test('pure proof validation and lifecycle cannot import credentials, transport or execution', () => {
  for (const path of ['scripts/lib/storage-recovery-equivalence.mjs', 'scripts/lib/storage-recovery-protocol.mjs']) {
    const source = readFileSync(path, 'utf8');
    const imports = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
    assert.ok(imports.length > 0, path);
    assert.ok(imports.every(name => ['node:assert/strict', 'node:crypto'].includes(name)), path);
    assert.doesNotMatch(source, /\b(?:require|fetch|eval)\s*\(|\bimport\s*\(|\bprocess\.env\b|\bnew Function\b/, path);
  }
});

test('all integration proposals abort before DDL and stay outside the migration inventory', () => {
  for (const path of ['docs/database/proposals/h444-er1-control-integration.draft.sql',
    'docs/database/proposals/h444-er1-media-integration.draft.sql']) {
    const sql = readFileSync(path, 'utf8');
    const firstDdl = sql.search(/\bcreate\s+(?:or replace\s+)?(?:table|function)/i);
    const fence = sql.search(/raise exception[^;]*DRAFT/i);
    assert.ok(fence >= 0 && firstDdl > fence, path);
    const grants = sql.match(/^grant[^;]+;/gim) ?? [];
    const originalBindableGrant = 'grant execute on function tongs.brand_revision_is_bindable(uuid,uuid,uuid) to authenticated,service_role;';
    if (path.includes('media-integration')) {
      const original = readFileSync('supabase/migrations/20261211190213_daybreak_remaining_authority.sql', 'utf8');
      assert.ok(original.includes(originalBindableGrant), 'existing bindability ACL source');
      assert.deepEqual(grants, [originalBindableGrant], 'preserve only the existing callable ACL');
    } else assert.deepEqual(grants, [], 'no new ordinary-caller grants');
    assert.doesNotMatch(sql, /supabase_migrations\.schema_migrations\s*\(/i, path);
  }
});

test('draft integration retains independent admission, separate receipts and exact current generation hooks', () => {
  const control = readFileSync('docs/database/proposals/h444-er1-control-integration.draft.sql', 'utf8');
  const media = readFileSync('docs/database/proposals/h444-er1-media-integration.draft.sql', 'utf8');
  for (const name of ['_storage_recovery_candidate_allowed', '_storage_recovery_metadata_allowed',
    '_guard_storage_recovery_attempt', '_guard_storage_recovery_control_seal',
    '_storage_quarantine_matches', '_guard_storage_quarantine', '_storage_historical_matches',
    '_retire_storage_historical_generation', '_enforce_storage_capacity']) {
    assert.match(control, new RegExp(`create (?:or replace )?function tongs\\.${name}\\(`), name);
  }
  for (const name of ['_publish_workpiece_manifest', '_verify_workpiece_manifest_publication',
    'guard_inspected_brand_object', '_brand_video_references_valid', 'brand_revision_is_bindable']) {
    assert.match(media, new RegExp(`create or replace function tongs\\.${name}\\(`), name);
  }
  assert.match(media, /tongs\.acquire_native_media_inspection\(/);
  assert.match(media, /tongs\.release_native_media_inspection\(/);
  assert.match(media, /33554432/);
  assert.match(media, /storage_recovery_manifest_receipts/);
  assert.match(media, /storage_recovery_brand_inspections/);
  assert.match(media, /_storage_recovery_candidate_allowed\(old,/);
  assert.match(media, /expected_version/);
  assert.match(control, /pg_catalog\.pg_control_system\(\)/);
  assert.match(control, /t\.target_database=current_database\(\)/);
  assert.match(control, /valid_until<=valid_from\+interval '30 minutes'/);
  assert.doesNotMatch(media, /update tongs\.(?:brand_asset_revisions|workpiece_manifest_publications)\s+set/i);
  // These are scoped static checks. Runtime SQL behavior remains unverified.
});

test('exact-route validators and effective six-control implementation retain original bytes', () => {
  const paths = [
    'scripts/lib/storage-authentic-certification.mjs',
    'scripts/lib/storage-logical-restoration-certification.mjs',
    'scripts/lib/storage-h444-restoration-preparation.mjs',
    'scripts/lib/forge-storage-full-tail.mjs',
    'docs/database/STORAGE_FULL_TAIL_CERTIFICATION.md',
    'docs/database/proposals/H444_ISOLATED_RESTORATION_PREPARATION.md',
    'supabase/migrations/20261111201029_storage_historical_quarantine.sql',
    'supabase/migrations/20261113175455_storage_historical_accounting.sql',
    'supabase/migrations/20261113214832_workpiece_manifest_optimistic_concurrency.sql',
    'supabase/migrations/20261120161347_storage_accounting_identity_admission.sql',
    'supabase/migrations/20261211044957_brand_video_attestation_authority.sql',
    'supabase/migrations/20261211234322_brand_video_inspection_admission.sql',
    'packages/tongs/src/canonical-asset-authority.ts',
    'packages/tongs/src/workpiece-commit-api.ts',
  ];
  for (const path of paths) {
    const original = execFileSync('git', ['show', `5cddf21b256262463f249d0246a96c3bcc8b9ab2:${path}`],
      {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}});
    // Existing Git checkout conversion is permitted; frozen verifier is stricter.
    const normalized = bytes => bytes.toString('utf8').replaceAll('\r\n', '\n');
    let expected = normalized(original);
    if (path === 'packages/tongs/src/workpiece-commit-api.ts') {
      // Reconstruct the reviewed Hammer playback successor from the original.
      const playback = normalized(execFileSync('git', ['show',
        `56c7857147f4662bbb4e08d8e6345c761489ebb9:${path}`],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const start = expected.indexOf('  async openHammerAuthority(');
      const end = expected.indexOf('  async advanceHammerPreparation(', start);
      const replacementEnd = playback.indexOf('  async advanceHammerPreparation(', start);
      assert.ok(start > 0 && end > start && replacementEnd > start);
      assert.ok(playback.startsWith('  private async registeredOriginalSha256(', start));
      expected = expected.slice(0, start) + playback.slice(start, replacementEnd) + expected.slice(end);
      assert.ok(expected === playback, 'Playback successor must leave every other byte unchanged');
      // The Kernel 14 successor guards render job writes against stale revisions.
      // Pin both edits literally and compare the complete file at both revisions.
      const render = normalized(execFileSync('git', ['show',
        `259ea8b6b1b0cf6349cee2835fd0ee10f8d9cb06:${path}`],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      expected = playback.replace('    const usesHammerV2 = Boolean(', `    if (input.render_jobs && input.expected_revision_updated_at && revision.updated_at !== input.expected_revision_updated_at) {
      throw new HttpError(409, "composition_revision_conflict", "The recording changed before video preparation.");
    }
    const usesHammerV2 = Boolean(`).replace(
        '    if (input.composition_v2 && input.expected_revision_updated_at)',
        '    if ((input.composition_v2 || input.render_jobs) && input.expected_revision_updated_at)',
      );
      assert.ok(expected === render, 'Render job guards must leave every other byte unchanged');
      // Only the retained-takes interface, service method and route were added.
      const selection = normalized(execFileSync('git', ['show',
        'f5d18cbd53be678c2fb273f68e0049195bc9eb89:' + path],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const lines = selection.split('\n');
      for (const [start, count] of [[43642,18],[12262,22],[3635,4]]) lines.splice(start-1,count);
      assert.ok(lines.join('\n') === render, 'Take selection must leave every prior byte unchanged');
      // Preserve the previous projections. Admit only the reviewed inventory,
      // file registration, take selection and retention edits in the successor.
      const library = normalized(execFileSync('git', ['show',
        '3ffbf5031e376313994cdeb5c373ed575adbfc29:' + path],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const previous = selection.split('\n');
      const candidate = library.split('\n');
      // Zero-based, bottom up, so replacements cannot shift earlier offsets.
      for (const [offset, removed, start, added] of [
        [37145,0,37165,17],
        [37144,0,37158,6],
        [37131,1,37145,1],
        [37106,1,37120,1],
        [36912,5,36925,6],
        [36883,27,36917,6],
        [36877,0,36890,21],
        [25838,0,25846,5],
        [25794,33,25826,9],
        [25593,1,25625,1],
        [25270,10,25311,1],
        [25269,0,25307,3],
        [25231,37,25278,28],
        [25230,0,25274,3],
        [25203,26,25230,43],
        [13083,0,13109,1],
        [13064,0,13081,9],
        [12303,0,12317,3],
        [12280,0,12289,5],
        [12268,0,12272,5],
        [2453,0,2455,2],
        [2439,0,2426,15],
        [891,13,891,0],
      ]) previous.splice(offset, removed, ...candidate.slice(start, start + added));
      assert.ok(previous.join('\n') === library, 'Episode library must preserve all other Tongs bytes');
      // Project only the reviewed inventory, readiness and lifecycle hunks.
      // Every other byte must still match the independently pinned predecessor.
      const reviewed = normalized(execFileSync('git', ['show',
        '2c8fa8cfd8c197341b925161221db045157d6abb:' + path],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const projected = library.split('\n'), source = reviewed.split('\n');
      for (const [offset, removed, start, added] of [
        [26339,70,26254,11],
        [26337,0,26248,4],
        [26288,33,26232,0],
        [26265,0,26208,1],
        [26259,0,26201,1],
        [26244,1,26186,1],
        [25895,32,25869,0],
        [25881,1,25855,1],
        [25875,0,25848,1],
        [25868,2,25842,1],
        [25851,0,25771,54],
        [25826,0,25744,2],
        [25804,1,25722,1],
        [25309,1,25221,7],
        [25306,0,25217,1],
        [25301,4,25209,7],
        [25295,0,25202,1],
        [25291,1,25197,2],
        [25284,1,25190,1],
        [25278,1,25184,1],
        [25275,0,25171,10],
        [25251,1,25147,1],
        [25231,0,25125,2],
        [10113,1,10007,1],
        [9980,112,9986,0],
        [9979,0,9983,2],
        [2427,0,2428,3],
        [2426,0,2426,1],
      ]) projected.splice(offset,removed,...source.slice(start,start+added));
      assert.ok(projected.join('\n') === reviewed, 'Storage changes outside the reviewed lifecycle and inventory edits');
      // Keep the preceding inventory comparison intact. Permit exactly the
      // nine visual package / metadata hunks from the reviewed development tree.
      const groups = normalized(execFileSync('git', ['show',
        '8bc3bedfade6ee1668cedde83a500f6266dd34d5:' + path],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const next = reviewed.split('\n'), additions = groups.split('\n');
      for (const [offset, removed, start, added] of [
        [28198,0,28172,1], [27768,0,27741,1], [27652,1,27625,1],
        [27651,0,27607,17], [26512,47,26514,1], [26504,1,26506,1],
        [26495,1,26497,1], [1694,0,1695,1], [1600,0,1600,1],
      ]) next.splice(offset,removed,...additions.slice(start,start+added));
      assert.ok(next.join('\n') === groups, 'Unexpected Tongs edits outside visual package projection');
      // Admit only the pinned Hammer stream, proxy and master verification edits.
      // Compare every other byte to the visual package successor above.
      const transport = normalized(execFileSync('git', ['show',
        '38258cf6221bb8260f7625ba3d49010bb22eed21:' + path],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const rebuilt = groups.split('\n'), changes = transport.split('\n');
      for (const [offset, removed, start, added] of [
        [43388,1,43496,2], [43385,2,43493,2], [43382,0,43489,1], [41157,1,41263,2],
        [41135,1,41233,9], [37583,0,37674,7], [18412,1,18503,1], [18329,1,18420,1],
        [18318,0,18403,6], [18307,1,18392,1], [18302,0,18386,1], [18263,0,18323,24],
        [18262,0,18315,7], [18225,1,18278,1], [18193,1,18246,1], [18157,1,18210,1],
        [18155,1,18208,1], [18136,12,18189,12], [18134,1,18187,1], [17170,0,17210,13],
        [16852,1,16892,1], [16816,1,16854,3], [16797,1,16835,1], [16773,1,16811,1],
        [16752,1,16790,1], [16732,1,16770,1], [16714,2,16739,15], [16706,1,16731,1],
        [16699,1,16719,6], [16686,1,16706,1], [13227,0,13235,12], [13225,1,13233,1],
        [9688,0,9695,1], [9687,0,9692,2], [9664,0,9667,2], [3785,1,3788,1],
        [2356,0,2358,1], [0,0,0,2],
      ]) rebuilt.splice(offset, removed, ...changes.slice(start, start + added));
      assert.ok(rebuilt.join('\n') === transport, 'Unexpected Tongs edits outside Hammer transport projection');
      // Reviewed resumable intake and service-side attestation only.
      const resumed = normalized(execFileSync('git', ['show',
        '8e412b3a5d38c1e3ffa2fa3a3acd11ab369b87ed:' + path],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const priorTransport = transport.split('\n'), partial = resumed.split('\n');
      for (const [offset, removed, start, added] of [
        [41234,1,41269,7], [37681,0,37715,1], [18497,0,18530,1], [18387,0,18412,8],
        [18336,8,18367,2], [18326,0,18333,24], [18191,1,18195,4], [9696,0,9699,1],
        [9694,0,9696,1], [9667,0,9668,1], [2358,1,2359,1], [0,0,0,1],
      ]) priorTransport.splice(offset, removed, ...partial.slice(start, start + added));
      assert.ok(priorTransport.join('\n') === resumed, 'Unexpected Tongs edits outside Hammer resume');
      // Forward projection for the reviewed private-media routes only.
      // Rebuild from the prior pinned bytes before comparing the whole file.
      const privateMedia = normalized(execFileSync('git', ['show',
        'd6cf8750e38e70bd2fffa5352a0a3791032f7381:' + path],
        {maxBuffer: 8 * 1024 * 1024, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}}));
      const beforeMedia = resumed.split('\n'), mediaLines = privateMedia.split('\n');
      for (const [offset, removed, start, added] of [
        [41304,2,41343,2], [41283,0,41318,4], [27386,0,27416,5], [27381,1,27411,1],
        [27376,0,27405,1], [27369,1,27398,1], [24643,1,24672,1], [24638,0,24666,1],
        [18530,0,18557,1], [18412,1,18439,1], [18330,1,18348,10], [18195,1,18210,4],
        [17216,1,17231,1], [16754,0,16768,1], [16746,0,16750,10], [16710,1,16714,1],
        [13494,1,13498,1], [13478,1,13479,4], [13253,1,13254,1], [2359,1,2360,1],
        [0,0,0,1],
      ]) beforeMedia.splice(offset, removed, ...mediaLines.slice(start, start + added));
      assert.ok(beforeMedia.join('\n') === privateMedia, 'Unexpected Tongs edits outside private media integration');
      expected = privateMedia;
    }
    assert.ok(normalized(readFileSync(path)) === expected, path);
  }
});

test('SQL review draft aborts before DDL and has no ordinary-caller write authority', () => {
  const sql = readFileSync('docs/database/proposals/h444-er1-recovery-bindings.draft.sql', 'utf8');
  const firstDdl = sql.search(/create table/i), fence = sql.indexOf("raise exception 'H444-ER-1 DRAFT ONLY");
  assert.ok(fence > 0 && fence < firstDdl);
  assert.doesNotMatch(sql, /^\s*(?:grant\s|insert into\s|create or replace\s|alter table storage\.)/im);
  const tables = [...sql.matchAll(/^create table tongs\.([a-z_]+)\s*\(/gm)].map(m => m[1]);
  assert.equal(tables.length, 4);
  for (const table of tables) assert.ok(sql.includes(`'${table}'`), `${table} lockdown membership`);
  assert.match(sql, /alter table tongs\.%I owner to postgres/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on table tongs\.%I from public,anon,authenticated,service_role/);
  assert.match(sql, /revoke all on function tongs\./);
  assert.match(sql, /before update or delete/);
  assert.match(sql, /before truncate/);
  assert.match(sql, /unique nulls not distinct\(run_id, source_object_id, source_version\)/);
  assert.match(sql, /target_object_id = source_object_id/);
  assert.match(sql, /source_disposition <> 'deleted' or target_disposition = 'absent'/);
  assert.match(sql, /Sealed recovery inventory is closed/);
  assert.match(sql, /Recovery inventory incomplete/);
  // Structural review only: this test does not parse, apply or certify SQL.
});
