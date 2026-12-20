// Public source preparation ONLY. No private reader, boot query or OS dispatch.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {
  MINIMUM_CLOSURE_SCHEMA, MINIMUM_CLOSURE_SOURCE_FILES, MINIMUM_CLOSURE_DEPENDENCY,
  MINIMUM_CLOSURE_READ_MAP, MINIMUM_CLOSURE_READ_MAP_SHA256, MINIMUM_CLOSURE_RUNTIME_PINS,
  MINIMUM_CLOSURE_OS_QUERY_SCRIPT, MINIMUM_CLOSURE_OS_QUERY_SHA256, MINIMUM_CLOSURE_FUTURE_BOOT_QUERY,
  minimumClosureSha256,
} from './lib/h444-er1-inspection08-minimum-closure.mjs';

export const MINIMUM_PROPOSAL = Object.freeze({
  path: 'C:/Users/Iam11/.codex/visualizations/2026/12/11/01a2664d-135c-7661-b437-4098433a12bc/forge-production-custody-and-authentic-owner-decision-proposal-20261220-v2.json',
  sha256: 'b29aef6b3d04a290effb0114aeb127020becc29e17f8965801686b0065a175dc',
});
const PUBLIC = dirname(MINIMUM_PROPOSAL.path);
function sourceBytes(path, maximum = 1048576, maximumLinks = 1) {
  const full = resolve(path); for (let p = full; ; p = dirname(p)) {
    const st = fs.lstatSync(p); assert.ok(!st.isSymbolicLink(), 'MINIMUM_PUBLIC_SOURCE_LINK');
    assert.equal(fs.realpathSync(p).toLowerCase(), p.toLowerCase()); if (dirname(p) === p) break;
  }
  const pre = fs.lstatSync(full); assert.ok(pre.isFile() && pre.nlink >= 1 && pre.nlink <= maximumLinks && pre.size > 0 && pre.size <= maximum);
  const fd = fs.openSync(full, 'r'); try {
    const open = fs.fstatSync(fd), bytes = fs.readFileSync(fd), post = fs.lstatSync(full);
    for (const key of ['dev', 'ino', 'nlink', 'size', 'mtimeMs']) { assert.equal(pre[key], open[key]); assert.equal(pre[key], post[key]); }
    assert.equal(bytes.length, pre.size); return bytes;
  } finally { fs.closeSync(fd); }
}
export function prepareMinimumClosure({root = process.cwd(), generatedProofSha256 = null} = {}) {
  assert.equal(resolve(root).toLowerCase(), resolve('D:/nursery/nursery').toLowerCase(), 'MINIMUM_CANONICAL_CHECKOUT');
  const git = args => execFileSync('git', ['-C', root, ...args], {encoding: 'utf8', timeout: 10000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']}).trim();
  const candidate = git(['rev-parse', 'HEAD']); assert.match(candidate, /^[a-f0-9]{40}$/);
  const programs = [...MINIMUM_CLOSURE_SOURCE_FILES, MINIMUM_CLOSURE_DEPENDENCY.path].map(path => {
    const body = sourceBytes(join(root, path)), sha256 = minimumClosureSha256(body); let gitBlobSha256 = null;
    try { gitBlobSha256 = minimumClosureSha256(execFileSync('git', ['-C', root, 'show', candidate + ':' + path], {timeout: 10000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']})); } catch { /* New public source may be uncommitted; record it truthfully. */ }
    if (path === MINIMUM_CLOSURE_DEPENDENCY.path) assert.equal(sha256, MINIMUM_CLOSURE_DEPENDENCY.sha256);
    return {path, sha256, bytes: body.length, gitBlobSha256, rawMatchesGit: gitBlobSha256 === sha256};
  });
  const proposalRaw = sourceBytes(MINIMUM_PROPOSAL.path); assert.equal(minimumClosureSha256(proposalRaw), MINIMUM_PROPOSAL.sha256);
  const proposal = JSON.parse(proposalRaw); assert.equal(proposal.proposedMinimalClosure.readMapCounts.contentMetadata, 4);
  assert.equal(proposal.proposedMinimalClosure.readMapCounts.absenceOnlyHistoricalControls, 8);
  assert.equal(proposal.proposedMinimalClosure.readMapCounts.historicalPidQueries, 0);
  assert.deepEqual(proposal.proposedMinimalClosure.strictMetadataReads.map(r => r.name), MINIMUM_CLOSURE_READ_MAP.controls.map(r => r.name));
  assert.deepEqual(proposal.proposedMinimalClosure.absenceOnlyReads.map(r => ({area: r.area, name: r.name})), MINIMUM_CLOSURE_READ_MAP.absent.map(({area, name}) => ({area, name})));
  const runtimes = Object.fromEntries(Object.entries(MINIMUM_CLOSURE_RUNTIME_PINS).map(([key, p]) => {
    // The fixed Windows system binary has its existing WinSxS hardlink; public
    // sources remain single-link. Exact runtime hash/location still apply.
    const body = sourceBytes(p.path, key === 'node' ? 134217728 : 4194304, key === 'powershell' ? 2 : 1); assert.equal(minimumClosureSha256(body), p.sha256); return [key, {...p, bytes: body.length}];
  }));
  let generatedProof = null;
  if (generatedProofSha256 !== null) {
    assert.match(generatedProofSha256, /^[a-f0-9]{64}$/); const name = 'forge-inspection08-minimum-generated-proof-' + generatedProofSha256 + '.json';
    const raw = sourceBytes(join(PUBLIC, name)), proof = JSON.parse(raw); assert.equal(minimumClosureSha256(raw), generatedProofSha256);
    assert.equal(proof.schema, 'forge.inspection08.minimum-generated-proof.v1'); assert.equal(proof.generatedOnly, true);
    assert.equal(proof.protectedAccess, false); assert.equal(proof.bootQueried, false); assert.equal(proof.certified, false);
    assert.equal(proof.status, 'PASSED'); assert.equal(proof.queryLiteralSha256, MINIMUM_CLOSURE_OS_QUERY_SHA256);
    assert.deepEqual(proof.sourceBindings, programs.map(({path, sha256}) => ({path, sha256})));
    assert.ok(proof.testCounts.tests > 0 && proof.testCounts.pass === proof.testCounts.tests && proof.testCounts.fail === 0 && proof.testCounts.skipped === 0);
    generatedProof = {path: join(PUBLIC, name), sha256: generatedProofSha256, bytes: raw.length};
  }
  return {schema: MINIMUM_CLOSURE_SCHEMA, status: 'PREPARATION_ONLY', preparedAt: new Date().toISOString(), candidate,
    workingTreeClean: git(['status', '--porcelain=v1']) === '', programs, programVectorSha256: minimumClosureSha256(Buffer.from(JSON.stringify(programs.map(({path, sha256}) => ({path, sha256}))))),
    runtimePins: runtimes, proposal: MINIMUM_PROPOSAL, readMap: MINIMUM_CLOSURE_READ_MAP, readMapSha256: MINIMUM_CLOSURE_READ_MAP_SHA256,
    osAdapter: {sha256: MINIMUM_CLOSURE_OS_QUERY_SHA256, bytes: Buffer.byteLength(MINIMUM_CLOSURE_OS_QUERY_SCRIPT), executableModes: ['GENERATED_ACL_AND_COMMAND_RESOLUTION'], bootQueried: false,
      futureBootQuery: MINIMUM_CLOSURE_FUTURE_BOOT_QUERY, liveBootQueryImplemented: false, protectedCollectorImplemented: false, privatePublisherImplemented: false},
    generatedProof, generatedProofVerified: generatedProof !== null,
    requiredFutureAdoption: ['REDUCED_4_CONTROL_8_ABSENCE_2_SLOT_1_BOOT_GATE', 'NOJOB_PLUS_LATER_KERNEL_BOOT_CURRENT_CESSATION', 'REPLACEMENT_OF_METADATA_JOB_AND_RESOURCE_MECHANICS'],
    limits: {maximumCollections: 1, automaticRetries: 0, maximumCollectionMilliseconds: 1800000, maximumHelperMilliseconds: 10000, maximumSanitizedStdoutBytes: 131072, maximumStderrBytes: 4096, maximumOwnedConcurrentActors: 2, helperActorsSequential: true, standaloneHostReserveBytes: 2147483648, custodyNotAfter: '2026-12-21T02:23:21.0365844Z'},
    unissued: ['OWNER_ADOPTION', 'EXACT_OWNER_METADATA_GRANT', 'LIVE_COLLECTOR_AND_PROTECTED_PUBLICATION_REVIEW', 'OPERATION_ID', 'WINDOW', 'CURRENT_HOST_BOOT_AND_ACL_SLOT_OBSERVATIONS', 'INDEPENDENT_EXECUTABLE_PREFLIGHT'],
    liveExecutionReady: false, protectedAccess: false, bootQueried: false, original08ClosureEstablished: false, standingGateCleared: false, authenticInputRead: false, certified: false};
}
export function parseMinimumPreparationArguments(argv) {
  assert.ok(Array.isArray(argv)); assert.ok(argv.length === 1 || argv.length === 2); assert.equal(argv[0], '--prepare', 'MINIMUM_PREPARE_ONLY');
  if (argv.length === 1) return {generatedProofSha256: null};
  assert.match(argv[1], /^--generated-proof-sha256=[a-f0-9]{64}$/, 'MINIMUM_PUBLIC_PROOF_ONLY'); return {generatedProofSha256: argv[1].slice(25)};
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseMinimumPreparationArguments(process.argv.slice(2));
    assert.equal(args.generatedProofSha256, null, 'HISTORICAL_PROOF_NOT_CURRENT_AUTHORITY');
    const {prepareCertification} = await import('./prepare-h444-certification.mjs');
    process.stdout.write(JSON.stringify(await prepareCertification('custody08'), null, 2) + '\n'); }
  catch { process.stdout.write('{"status":"HOLD","reason":"PUBLIC_PREPARATION_BINDING_UNVERIFIED","liveExecutionReady":false,"protectedAccess":false,"bootQueried":false,"certified":false}\n'); process.exitCode = 1; }
}
