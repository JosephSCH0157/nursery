// Public, non-issuing packages. No live mode or caller-supplied path, clock or policy.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  administrativeTime, administrativeBytes, parseAdministrativeBytes, H444_ADMIN_CUSTODY_CAP,
  H444_REFORM_ORDER_SHA256, H444_ADMIN_SCHEMA, routineCorrectionAssessment,
} from './lib/h444-er1-administrative-closure.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha = b => createHash('sha256').update(b).digest('hex');
const git = (...args) => execFileSync('git', args, {
  cwd: root, timeout: 10000, maxBuffer: 1048576, windowsHide: true, stdio: ['ignore','pipe','pipe'],
});
const common = ['scripts/prepare-h444-certification.mjs','scripts/test-h444-certification.mjs','scripts/lib/h444-er1-administrative-closure.mjs',
  'scripts/record-h444-er1-administrative-closure.mjs','AGENTS.md','docs/database/DATABASE_OPERATIONS.md'];
const lanes = ['linux','custody08','inspection09'];

// Compare raw committed SQL, including exact membership, in one bounded read.
function verifyMigrationBytes(candidate, pins) {
  const paths = git('ls-tree','-r','--name-only','-z',candidate,'--',
    'database/canonical-baseline-v1/supabase/migrations','supabase/migrations')
    .toString().split('\0').filter(p => p.endsWith('.sql') &&
      (p.startsWith('database/') || p.split('/').pop().slice(0,14) >= '20261022000000'));
  assert.deepEqual(paths, pins.map(p => p.path), 'CURRENT55_MEMBERSHIP');
  const batch = execFileSync('git',['cat-file','--batch'], {cwd: root, timeout: 10000,
    windowsHide: true, maxBuffer: 8388608, input: paths.map(p => candidate + ':' + p + '\n').join('')});
  let offset = 0;
  for (const pin of pins) {
    const newline = batch.indexOf(10,offset);
    assert.ok(newline > offset && newline - offset < 80);
    const header = batch.toString('ascii',offset,newline);
    assert.match(header,/^[a-f0-9]{40} blob [0-9]+$/);
    assert.equal(Number(header.split(' ')[2]),pin.bytes);
    offset = newline + 1;
    assert.equal(sha(batch.subarray(offset,offset + pin.bytes)),pin.sha256,'CURRENT55_SQL_BYTES');
    offset += pin.bytes;
    assert.equal(batch[offset++],10);
  }
  assert.equal(offset,batch.length);
}

async function contract(lane,candidate) {
  if (lane === 'linux') {
    const linux = await import('./lib/production-certification-linux.mjs');
    const db = await import('./lib/production-certification-database.mjs');
    const {NATIVE_IMAGE_PINS} = await import('./lib/h444-er1-native-fixture.mjs');
    const reference = execFileSync('git',['show',candidate + ':' + db.DATABASE_CURRENT55_EXPECTED_PATH],
      {cwd: root, timeout: 10000, maxBuffer: 8388608, windowsHide: true});
    assert.equal(sha(reference), db.DATABASE_CURRENT55_EXPECTED_RAW_SHA256);
    const migrations = JSON.parse(reference).sourceProvenance.source55Pins;
    assert.equal(migrations.length,55);
    // Bind the exact reviewed successors separately. The frozen catalog still
    // describes only the 55-file predecessor and grants no successor coverage.
    verifyMigrationBytes(candidate,[...migrations,
      {path:'supabase/migrations/20261229180953_hammer_retained_take_selection.sql',bytes:14777,
        sha256:'192e92da76432bd347fd364cbdb716ce3e1885b263de81f5c25641c04651aece'},
      {path:'supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql',bytes:8339,
        sha256:'eef141d9b28d586993e5cb0e87862c94db0770c5bbacfcfd4e12ab033d25c2d4'},
      {path:'supabase/migrations/20261230022736_canonical_platform_owner_entitlements.sql',bytes:46304,
        sha256:'79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8'},
      // Current inventory only. The generated execution scope stays unchanged.
      {path:'supabase/migrations/20261230112521_anvil_customer_accounting.sql',bytes:55462,
        sha256:'5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22'},
      {path:'supabase/migrations/20261231091702_henry_operating_authority.sql',bytes:9344,
        sha256:'86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b'},
      {path:'supabase/migrations/20261231164803_henry_governed_model_configuration.sql',bytes:22549,
        sha256:'6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f'},
      {path:'supabase/migrations/20270101041326_hammer_editorial_pointer_integrity.sql',bytes:17248,
        sha256:'add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae'},
      {path:'supabase/migrations/20270101064809_hearth_visual_group_decisions.sql',bytes:12770,
        sha256:'52903cf267651137d95605bfdfb9e7b6f6212e7ab7bfa06d0a5ee8907dd428a5'},
      {path:'supabase/migrations/20270101113000_tongs_missing_asset_metadata.sql',bytes:4835,
        sha256:'e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3'},
    ]);
    const sources = db.readDatabaseSources(root);
    return {
      files: [...new Set([...sources, ...migrations].map(x => x.path).concat(linux.LINUX_SOURCE_FILES))],
      authorityContract: 'DOCKER_LINUX_GENERATED_ONLY',
      dataScope: 'DISPOSABLE_FIXTURES_NO_AUTHENTIC_INPUT',
      safeguards: {policyImage: linux.LINUX_IMAGE_ID, policyMemoryBytes: linux.LINUX_MEMORY_BYTES,
        policyPidLimit: linux.LINUX_PIDS_LIMIT, policyNanoCpus: linux.LINUX_NANO_CPUS,
        databaseLimitsMiBAndCpu: db.DATABASE_BUDGETS, databaseImages: NATIVE_IMAGE_PINS,
        cliSha256: db.DATABASE_CLI_SHA256, catalogOutputLimitBytes: db.DATABASE_CATALOG_OUTPUT_MAX_BYTES,
        requirePinnedImages: true, requireIsolation: true, requireOwnedCleanupEvidence: true},
      acceptanceSemantics: {catalogReferenceSha256: db.DATABASE_CURRENT55_EXPECTED_RAW_SHA256,
        head: db.DATABASE_TAIL_HEAD, migrationCount: migrations.length,
        historicalRecoveryCertified: false, releaseAuthorized: false},
    };
  }
  const custody = {originalStatus: 'HOLD', originalTimeliness: 'LATE', originalJobZeroVerified: null,
    currentCessation: 'CLOSURE_UNVERIFIED', slotDisposition: 'UNVERIFIED', standingGateCleared: false};
  const deadlines = {retentionNotAfter: H444_ADMIN_CUSTODY_CAP, metadataNotAfter: null,
    privatePublicationNotAfter: null, confidentialAccessNotAfter: null,
    publicReview: 'HELD_SANITIZED_CONTROLS_ONLY_ACTUAL_TIMES_NO_ACCESS_OR_PUBLICATION_RIGHT'};
  if (lane === 'custody08') {
    const m = await import('./lib/h444-er1-inspection08-minimum-audit.mjs');
    const l = m.AUDIT_LIMITS;
    return {
      files: [...m.AUDIT_FILES, 'scripts/prepare-h444-er1-inspection08-minimum-closure.mjs'],
      authorityContract: {purpose: 'HISTORICAL_LOCAL_METADATA_ONLY', deadlines,
        adoptionRequired: m.AUDIT_ADOPTIONS, separateExactGrantRequired: true},
      dataScope: {proposedReadMapSha256: m.AUDIT_READ_MAP_SHA256, generatedOnlyQuerySha256: m.AUDIT_QUERY_SHA256,
        historicalOperation: m.AUDIT_READ_MAP.operationId, acquisitionAccess: false, inventoryAccess: false},
      safeguards: {maximumCollections: l.maximumCollections, collectionIncludingCleanupMs: l.collectionMs,
        helperMs: l.helperMs, helperWorkMs: l.helperWorkMs, reserveBytes: l.reserveBytes,
        stdoutBytes: l.stdoutBytes, stderrBytes: l.stderrBytes, maximumOwnedProgramActors: 2,
        maximumConsoleHosts: 0, launcherAccounting: 'UNVERIFIED', independentPreflightRequired: true,
        runtimePins: m.AUDIT_RUNTIME_PINS, collector: 'SUPERSEDED_NO_LIVE_ENTRY'},
      acceptanceSemantics: {...custody, independentTerminalRequired: true, timelyClosureCertified: false},
    };
  }
  assert.equal(lane, 'inspection09');
  return {
    files: ['scripts/prepare-h444-er1-inspection09.mjs', 'scripts/lib/h444-er1-inspection09-authority.mjs',
      'scripts/lib/h444-er1-inspection09-directory.ps1'],
    authorityContract: {purpose: 'AUTHENTIC_INVENTORY_HELD', deadlines, prospectiveGrantRequired: true,
      freshOwnerAuthorityRequired: true, maximumAttempts: 1},
    dataScope: 'NO_SOURCE_ADMITTED',
    safeguards: {executor: 'NONE_ADMITTED', requireOriginalUserUnseal: true, retainConfidentialSupervision: true, requireIndependentReview: true,
      requireExactSourceAndRuntimeBindings: true, requireCustodyClosure: true,
      maximumWindowMs: 1800000, maximumDispatchMs: 1500000, minimumCleanupMs: 300000},
    acceptanceSemantics: {...custody, verifiedInventory: false, historicalRecoveryCertified: false},
  };
}

export async function prepareCertification(lane) {
  assert.ok(lanes.includes(lane));
  const candidate = git('rev-parse','HEAD').toString().trim();
  assert.match(candidate, /^[a-f0-9]{40}$/);
  const {files, ...terms} = await contract(lane,candidate);
  // Bind committed sources, never a user-selected tree or historical proposal.
  const paths = [...common,...files].sort();
  const rows = git('ls-tree','-z',candidate,'--',...paths).toString().split('\0').slice(0,-1);
  const bindings = rows.map(row => {
    const [,blob,path] = /^100(?:644|755) blob ([a-f0-9]{40})\t(.+)$/.exec(row);
    return {path,blob};
  });
  assert.deepEqual(bindings.map(x => x.path), paths);
  git('diff','--quiet',candidate,'--',...paths);
  assert.equal(git('rev-parse','HEAD').toString().trim(), candidate);
  return {schema: 'forge.h444.certification-preparation.v2', lane, candidate,
    procedureOrderSha256: H444_REFORM_ORDER_SHA256, administrativeTerminal: H444_ADMIN_SCHEMA,
    status: lane === 'linux' ? 'GENERATED_ONLY' : 'HOLD', ...terms,
    bindings, bindingsSha256: sha(administrativeBytes(bindings)),
    operationId: null, window: null, grant: null, authorityIssued: false, automaticRetries: 0,
    privateMetadataObserved: false, authenticDispatchAuthorized: false, certified: false};
}

export async function verifyCertification(lane, bytes) {
  const value = parseAdministrativeBytes(bytes);
  assert.deepEqual(value, await prepareCertification(lane), 'CURRENT_POLICY_AND_BINDINGS_REQUIRED');
  return value;
}

// Never treats this comparison as an access grant. The previously reviewed
// package hash must come from the independent record, outside the two drafts.
export async function assessReplacement(lane, previousBytes, expectedPreviousSha256, nextBytes, review) {
  assert.equal(sha(previousBytes), expectedPreviousSha256);
  const old = parseAdministrativeBytes(previousBytes);
  const current = await verifyCertification(lane, nextBytes);
  assert.equal(old.schema, current.schema);
  assert.equal(old.lane, lane);
  assert.equal(old.bindingsSha256, sha(administrativeBytes(old.bindings)));
  function terms({bindings, bindingsSha256, candidate, authorityContract, dataScope, safeguards,
    acceptanceSemantics, ...policy}) {
    return {bindingsSha256, authorityContract: {authorityContract, policy}, dataScope, safeguards, acceptanceSemantics};
  }
  return routineCorrectionAssessment(terms(old), terms(current), review);
}

// Validate proposed access bounds separately from review of already held
// controls. No approved-at value or validation result can dispatch or publish.
export async function checkProposedWindow(lane, draftBytes, proposal, at = new Date().toISOString()) {
  const draft = await verifyCertification(lane, draftBytes);
  assert.ok(lane === 'custody08' || lane === 'inspection09');
  const metadataOnly = lane === 'custody08';
  const keys = ['notBefore','workEndsAt','cleanupEndsAt','metadataNotAfter','privatePublicationNotAfter'];
  if (!metadataOnly) keys.push('confidentialAccessNotAfter');
  assert.deepEqual(Object.keys(proposal).sort(), keys.sort());
  const t = Object.fromEntries(keys.map(k => [k, administrativeTime(proposal[k])]));
  const ms = n => BigInt(n) * 1000000n;
  const cap = administrativeTime(draft.authorityContract.deadlines.retentionNotAfter);
  const limits = draft.safeguards;
  assert.ok(administrativeTime(at) < t.workEndsAt && t.notBefore < t.workEndsAt, 'EXPIRED_OR_EMPTY');
  assert.ok(t.cleanupEndsAt - t.notBefore <= ms(metadataOnly ? limits.collectionIncludingCleanupMs : limits.maximumWindowMs));
  assert.ok(t.cleanupEndsAt - t.workEndsAt >= ms(metadataOnly ? limits.helperMs : limits.minimumCleanupMs));
  assert.ok(t.cleanupEndsAt <= t.metadataNotAfter && t.metadataNotAfter <= t.privatePublicationNotAfter &&
    t.privatePublicationNotAfter <= cap, 'CUSTODY_CAP');
  if (!metadataOnly) {
    assert.ok(t.workEndsAt - t.notBefore <= ms(limits.maximumDispatchMs));
    assert.ok(t.cleanupEndsAt <= t.confidentialAccessNotAfter && t.confidentialAccessNotAfter <= cap);
  }
  return {status: 'HOLD', boundsConsistent: true, authorityIssued: false, reviewDeadline: null,
    authenticDispatchAuthorized: false, privatePublicationAuthorized: false};
}

async function input() {
  const chunks = [];
  let size = 0;
  const timer = setTimeout(() => process.stdin.destroy(new Error('INPUT_TIMEOUT')), 10000);
  try {
    for await (const chunk of process.stdin) {
      size += chunk.length;
      assert.ok(size <= 1048576);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } finally { clearTimeout(timer); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [mode,lane] = process.argv.slice(2);
    assert.ok(lanes.includes(lane));
    let result;
    if (mode === '--assess-replacement') {
      assert.equal(process.argv.length, 5);
      const request = parseAdministrativeBytes(await input());
      assert.deepEqual(Object.keys(request).sort(), ['current','previous','review']);
      result = await assessReplacement(lane, administrativeBytes(request.previous), process.argv[4],
        administrativeBytes(request.current), request.review);
    } else {
      assert.equal(process.argv.length, 4);
      assert.ok(['--prepare','--verify','--check-bounds'].includes(mode));
      if (mode === '--check-bounds') {
        const request = parseAdministrativeBytes(await input());
        assert.deepEqual(Object.keys(request).sort(), ['draft','proposal']);
        result = await checkProposedWindow(lane, administrativeBytes(request.draft), request.proposal);
      } else {
        result = mode === '--prepare' ? await prepareCertification(lane) : await verifyCertification(lane, await input());
      }
    }
    process.stdout.write(administrativeBytes(result));
  } catch {
    process.stdout.write('{"status":"HOLD","reason":"CURRENT_POLICY_OR_BINDING_UNVERIFIED","authorityIssued":false}\n');
    process.exitCode = 1;
  }
}
