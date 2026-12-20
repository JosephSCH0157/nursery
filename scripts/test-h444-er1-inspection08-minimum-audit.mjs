// Pure gates by default. The disposable Windows fixture is explicit and must
// be independently reviewed before use. No original paths/boot/PIDs are read.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {tmpdir, freemem} from 'node:os';
import {resolve, dirname, join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {AUDIT_FILES, AUDIT_LIMITS, AUDIT_ADOPTIONS, AUDIT_RUNTIME_PINS, AUDIT_READ_MAP,
  AUDIT_READ_MAP_SHA256, AUDIT_QUERY_SCRIPT, AUDIT_QUERY_SHA256, auditBytes, auditSha256,
  validateAuditAuthorization, validateAuditGeneratedRoot, verifyAuditHelperReceipt,
  validateAuditOsReceipt, validateAuditCreationParent, validateAuditHeldResult, validateAuditParentReceipt, makeAuditGeneratedFixture, collectMinimumAudit} from './lib/h444-er1-inspection08-minimum-audit.mjs';
import {parseAuditArguments} from './prepare-h444-er1-inspection08-minimum-audit.mjs';
import {LATE08_BINDINGS as C} from './lib/h444-er1-inspection08-late-contract.mjs';
import {evaluateMinimumClosureFacts} from './lib/h444-er1-inspection08-minimum-closure.mjs';

const at = '2026-12-20T12:00:00.000Z';
function authorization() {
  const programs = AUDIT_FILES.map(path => ({path, sha256: 'a'.repeat(64), gitSha256: 'a'.repeat(64)}));
  const p = {schema: 'forge.inspection08.minimum-audit-package.v1', candidate: '1'.repeat(40), programs,
    sourceVectorSha256: auditSha256(Buffer.from(JSON.stringify(programs.map(({path, sha256}) => ({path, sha256}))))),
    runtimePins: AUDIT_RUNTIME_PINS, querySha256: AUDIT_QUERY_SHA256, readMapSha256: AUDIT_READ_MAP_SHA256,
    limits: AUDIT_LIMITS, adoptions: AUDIT_ADOPTIONS, generatedProofSha256: 'b'.repeat(64), generatedReviewSha256: 'c'.repeat(64), authorityIssued: false, executionReady: false};
  const packageBytes = auditBytes(p), packageSha256 = auditSha256(packageBytes);
  const a = {schema: 'forge.inspection08.minimum-audit-adoption.v1', owner: 'Joe', approved: true, approvedAt: '2026-12-20T10:00:00Z', packageSha256,
    adoptions: AUDIT_ADOPTIONS, noHistoricalReclassification: true, noReleaseGateChange: true};
  const amendmentBytes = auditBytes(a), amendmentSha256 = auditSha256(amendmentBytes);
  const o = {schema: 'forge.inspection08.minimum-audit-owner-grant.v1', owner: 'Joe', approved: true, approvedAt: '2026-12-20T10:01:00Z', packageSha256, amendmentSha256,
    operationId: '11111111-1111-4111-8111-111111111111', window: {notBefore: at, workEndsAt: '2026-12-20T12:29:00Z', cleanupEndsAt: '2026-12-20T12:30:00Z', metadataNotAfter: '2026-12-20T18:00:00Z', recordingNotAfter: '2026-12-21T01:23:21.0365844Z', custodyNotAfter: C.limits.retentionNotAfter},
    maximumCollections: 1, automaticRetries: 0, resourceCreation: 'ONE_NEW_RESTRICTED_TASK_DIRECTORY_AND_CREATE_NEW_METADATA_RECORDS',
    prohibited: ['acquisition', 'inventoryContent', 'authentication', 'decryption', 'historicalPidQueries', 'deletion', 'restoration', 'hostedChanges', 'spending', 'financialActivation', 'deployment', 'certificationPass', 'authenticDispatch']};
  const ownerBytes = auditBytes(o), ownerSha256 = auditSha256(ownerBytes);
  const r = {schema: 'forge.inspection08.minimum-audit-preflight.v1', reviewer: '/root/final_stage_review', verdict: 'APPROVED_ONE_METADATA_COLLECTION', reviewedAt: '2026-12-20T11:59:00Z', ownerSha256, amendmentSha256, packageSha256,
    operationId: o.operationId, window: o.window, candidate: p.candidate, sourceVectorSha256: p.sourceVectorSha256, runtimePins: AUDIT_RUNTIME_PINS,
    launcherAccounting: {sourceSha256: 'a'.repeat(64), maximumOwnedProgramActors: 2, maximumConsoleHosts: 0, allLaunchersIncluded: true, closureMethodReviewed: true}, currentHostControlsVerified: true};
  const preflightBytes = auditBytes(r), preflightSha256 = auditSha256(preflightBytes);
  return {packageBytes, packageSha256, amendmentBytes, amendmentSha256, ownerBytes, ownerSha256, preflightBytes, preflightSha256};
}
function changed(section, change) { const b = authorization(), v = JSON.parse(b[section + 'Bytes']); change(v); b[section + 'Bytes'] = auditBytes(v); b[section + 'Sha256'] = auditSha256(b[section + 'Bytes']); return b; }
test('new authorization is exact and prospective; fixtures cannot establish actual authority', () => {
  const b = authorization(); assert.equal(validateAuditAuthorization(b, at).owner.maximumCollections, 1);
  assert.equal(JSON.parse(b.packageBytes).authorityIssued, false); assert.equal(JSON.parse(b.packageBytes).executionReady, false);
});
for (const [name, section, mutate] of [
  ['missing owner approval', 'owner', v => {v.approved = false;}],
  ['old metadata schema', 'owner', v => {v.schema = 'forge.inspection08.minimum-prospective-owner-authority.v1';}],
  ['another package', 'owner', v => {v.packageSha256 = 'e'.repeat(64);}],
  ['two collections', 'owner', v => {v.maximumCollections = 2;}],
  ['automatic retry', 'owner', v => {v.automaticRetries = 1;}],
  ['deletion scope', 'owner', v => {v.prohibited = v.prohibited.filter(k => k !== 'deletion');}],
  ['unbounded creation', 'owner', v => {v.resourceCreation = true;}],
  ['expired window', 'owner', v => {v.window.workEndsAt = at;}],
  ['oversized window', 'owner', v => {v.window.cleanupEndsAt = '2026-12-20T12:30:00.001Z';}],
  ['custody extension', 'owner', v => {v.window.custodyNotAfter = '2026-12-22T02:23:21Z';}],
  ['late metadata grant', 'owner', v => {v.window.metadataNotAfter = '2026-12-22T00:00:00Z';}],
  ['known metadata cap extension', 'owner', v => {v.window.metadataNotAfter = '2026-12-20T18:00:00.001Z';}],
  ['known recording cap extension', 'owner', v => {v.window.recordingNotAfter = '2026-12-21T01:23:21.0365845Z';}],
  ['original08 operation ID reuse', 'owner', v => {v.operationId = C.operationId;}],
  ['consumed587 operation ID reuse', 'owner', v => {v.operationId = '3f70f451-4e93-4400-ae4b-83814eb890dd';}],
  ['changed original disposition', 'amendment', v => {v.noHistoricalReclassification = false;}],
  ['release hold waiver', 'amendment', v => {v.noReleaseGateChange = false;}],
  ['missing mechanism adoption', 'amendment', v => {v.adoptions = v.adoptions.slice(0, 2);}],
  ['self-review', 'preflight', v => {v.reviewer = '/root/reform_deadline_inventory';}],
  ['review at window start', 'preflight', v => {v.reviewedAt = at;}],
  ['another operation', 'preflight', v => {v.operationId = randomUUID();}],
  ['missing launcher accounting', 'preflight', v => {v.launcherAccounting.allLaunchersIncluded = false;}],
  ['unreviewed closure', 'preflight', v => {v.launcherAccounting.closureMethodReviewed = false;}],
  ['another parent executable source', 'preflight', v => {v.launcherAccounting.sourceSha256 = 'd'.repeat(64);}],
  ['extra launcher actor', 'preflight', v => {v.launcherAccounting.maximumOwnedProgramActors = 3;}],
  ['unaccounted console host', 'preflight', v => {v.launcherAccounting.maximumConsoleHosts = 1;}],
  ['unverified host controls', 'preflight', v => {v.currentHostControlsVerified = false;}],
  ['unbound source', 'package', v => {v.programs[0].gitSha256 = null;}],
  ['missing generated proof', 'package', v => {v.generatedProofSha256 = null;}],
  ['changed scope', 'package', v => {v.readMapSha256 = 'f'.repeat(64);}],
  ['unknown source module', 'package', v => {v.programs[0].path = 'scripts/elsewhere.mjs';}],
]) test(name + ' rejects before protected IO', () => { assert.throws(() => validateAuditAuthorization(changed(section, mutate), at)); });
test('external authority raw hash is mandatory', () => {const b = authorization(); b.ownerSha256 = 'f'.repeat(64); assert.throws(() => validateAuditAuthorization(b, at));});
test('before window and at work expiry both reject', () => {assert.throws(() => validateAuditAuthorization(authorization(), '2026-12-20T11:59:59.999Z')); assert.throws(() => validateAuditAuthorization(authorization(), '2026-12-20T12:29:00Z'));});
test('only preparation, exact worker and named public authorization execution arguments exist', () => {
  assert.equal(parseAuditArguments([]).mode, 'PREPARE'); assert.equal(parseAuditArguments(['--prepare']).mode, 'PREPARE'); assert.equal(parseAuditArguments(['--worker']).mode, 'WORKER');
  assert.equal(parseAuditArguments(['--execute', '--authorization=C:/public/a.json', '--authorization-sha256=' + 'a'.repeat(64)]).sha256, 'a'.repeat(64));
  for (const argv of [['--execute'], ['--root=D:/private'], ['--boot'], ['--restore'], ['--worker', '--path=anything']]) assert.throws(() => parseAuditArguments(argv));
});
test('generated roots cannot select private paths or another UUID', () => {
  const id = randomUUID(); assert.equal(validateAuditGeneratedRoot(join(tmpdir(), 'forge-minimum-audit-' + id), id).includes(id), true);
  for (const p of ['D:/nursery/nursery/.git/forge-private-evidence/x', join(tmpdir(), 'forge-minimum-audit-' + randomUUID())]) assert.throws(() => validateAuditGeneratedRoot(p, id));
});
const helper = () => ({pid: 100, startedAt: at, finishedAt: '2026-12-20T12:00:01Z', actualClose: true, code: 0, signal: null, killRequested: false, stdoutBytes: 100, stderrBytes: 0, stdoutEnded: true, stderrEnded: true, monotonicElapsedMs: 1000, headroomAvailableBytes: 4294967296});
test('actual close and EOF are separate requirements', () => { assert.equal(verifyAuditHelperReceipt(helper(), '2026-12-20T12:00:10Z', 100).pid, 100); });
for (const [name, change] of [
  ['unknown close', h => {h.actualClose = false;}], ['kill requested', h => {h.killRequested = true;}], ['missing stdout EOF', h => {h.stdoutEnded = false;}],
  ['missing stderr EOF', h => {h.stderrEnded = false;}], ['nonzero exit', h => {h.code = 1;}], ['unexpected stderr', h => {h.stderrBytes = 1;}],
  ['too much aggregate output', h => {h.stdoutBytes = 101;}], ['late monotonic close', h => {h.monotonicElapsedMs = 10000.001;}], ['late UTC close', h => {h.finishedAt = '2026-12-20T12:00:10.001Z';}],
  ['low reserve', h => {h.headroomAvailableBytes = 2147483647;}],
]) test(name + ' remains HOLD', () => {const h = helper(); change(h); assert.throws(() => verifyAuditHelperReceipt(h, '2026-12-20T12:00:10Z', 100));});
test('OS literal is exact metadata-only and cannot read a control body, inventory or old PID', () => {
  assert.equal(auditSha256(Buffer.from(AUDIT_QUERY_SCRIPT)), AUDIT_QUERY_SHA256);
  assert.match(AUDIT_QUERY_SCRIPT, /CimCmdlets\\Get-CimInstance -ClassName Win32_OperatingSystem -Property LastBootUpTime/);
  assert.match(AUDIT_QUERY_SCRIPT, /Microsoft\.PowerShell\.Security\\Get-Acl/);
  assert.doesNotMatch(AUDIT_QUERY_SCRIPT, /Add-Type|Reflection\.Emit|Get-Process|QueryInformationJobObject|Get-Content|Remove-Item|Unprotect|Aes|Decrypt/);
  assert.equal(AUDIT_READ_MAP.controls.length, 4); assert.equal(AUDIT_READ_MAP.absent.length, 8); assert.deepEqual(AUDIT_READ_MAP.historicalPidQueryTargets, []);
});
test('POST receipt must never claim a second boot observation', () => {
  const v = {schema: 'forge.inspection08.minimum-audit-os-receipt.v1', phase: 'POST', generatedOnly: true,
    rows: ['base', 'output', ...AUDIT_READ_MAP.controls.map(x => x.name), 'pending'].map(id => ({id, aclSha256: 'a'.repeat(64), observedAt: at})),
    absentVerified: true, finalAbsent: true, bootAt: null, context: null, bootQueried: false, observedAt: at, outputAclSha256: 'a'.repeat(64)};
  validateAuditOsReceipt(v, 'POST', true); assert.throws(() => validateAuditOsReceipt({...v, bootAt: at}, 'POST', true));
});

function heldModel() {
  const f = makeAuditGeneratedFixture(); f.observation.finishedAt = '2026-12-20T12:00:10Z'; f.observation.boot.observedAt = '2026-12-20T12:00:02.500Z'; const result = evaluateMinimumClosureFacts(f.observation, {fixture: f.fixture});
  const pre = {schema: 'forge.inspection08.minimum-audit-os-receipt.v1', phase: 'PRE', generatedOnly: true,
    rows: ['base', 'output', ...AUDIT_READ_MAP.controls.map(x => x.name), 'pending'].map(id => ({id, aclSha256: 'a'.repeat(64), observedAt: '2026-12-20T12:00:02.500Z'})),
    absentVerified: true, finalAbsent: true, bootAt: '2026-12-20T00:00:00Z', context: C.context, bootQueried: false, observedAt: result.bootObservedAt, outputAclSha256: 'a'.repeat(64)};
  const post = {...pre, rows: pre.rows.map(x => ({...x, observedAt: '2026-12-20T12:00:04.500Z'})), observedAt: '2026-12-20T12:00:04.500Z', phase: 'POST', bootAt: null, context: null};
  const identities = Object.fromEntries(['base', 'output', ...AUDIT_READ_MAP.controls.map(x => x.name), 'pending'].map(id => [id, {deviceId: '1', inodeId: '2', bytes: 0, links: 1, mtimeNs: '1', ctimeNs: '1'}]));
  for (const x of AUDIT_READ_MAP.controls) identities[x.name].bytes = f.observation.records[x.name].length;
  const marker = (name, ino) => ({name, identity: {deviceId: '1', inodeId: String(ino), bytes: 100, links: 1, mtimeNs: '1', ctimeNs: '1'}, sha256: 'a'.repeat(64)});
  const allocation = {schema: 'forge.inspection08.minimum-audit-allocated.v1', identity: {deviceId: '1', inodeId: '100', bytes: 0, links: 1, mtimeNs: '1', ctimeNs: '1'}, creationMarker: marker('collection-started.json', 200)};
  const creationParent = {schema: 'forge.inspection08.minimum-audit-parent-admission.v1', generatedOnly: true, inheritableOwnerSystemOnly: true, aclSha256: 'a'.repeat(64), observedAt: '2026-12-20T12:00:00.500Z'};
  const helpers = ['ADMIT', 'ALLOCATE', 'PRE', 'READ', 'POST', 'VERIFY'].map((phase, i) => ({...helper(), kind: ['ADMIT', 'PRE', 'POST'].includes(phase) ? 'POWERSHELL' : 'NODE', phase, pid: i + 100,
    startedAt: '2026-12-20T12:00:0' + i + 'Z', finishedAt: '2026-12-20T12:00:0' + (i + 1) + 'Z', stdoutBytes: 100,
    stdoutSha256: 'a'.repeat(64), stdoutEndedAt: '2026-12-20T12:00:0' + (i + 1) + 'Z', stderrEndedAt: '2026-12-20T12:00:0' + (i + 1) + 'Z', headroomObservedAt: at}));
  return {schema: 'forge.inspection08.minimum-audit-held-result.v1', operationId: '11111111-1111-4111-8111-111111111111', packageSha256: null, ownerSha256: null, amendmentSha256: null, preflightSha256: null,
    startedAt: at, observationsFinishedAt: '2026-12-20T12:00:06Z', window: {notBefore: at, workEndsAt: '2026-12-20T12:01:00Z', cleanupEndsAt: '2026-12-20T12:01:10Z'}, generatedOnly: true,
    creationParent, allocation, pre, post, read: {schema: 'forge.inspection08.minimum-audit-read.v1', result, identities, creationMarker: marker('read-started.json', 201), finishedAt: '2026-12-20T12:00:04Z', generatedSlotIdentityTranslation: true, bootObservationKind: 'GENERATED_FIXED_BOOT_MODEL'},
    verified: {schema: 'forge.inspection08.minimum-audit-verify.v1', identitiesStable: true, creationMarker: marker('verify-started.json', 202), verifiedAt: '2026-12-20T12:00:05.500Z'}, helpers, aggregateSanitizedChildStdoutBytes: 600,
    allObservationHelpersActuallyClosed: true, publisherOwnCloseClaimed: false, originalStatus: 'HOLD', originalTimeliness: 'LATE', standingGateCleared: false, authenticDispatchAuthorized: false, certified: false};
}
test('immutable model result is reused with sanitized publication schema and historical unknowns', () => {
  const h = validateAuditHeldResult(heldModel()); assert.equal(h.read.result.originalHelperCloseFacts[0].actualClose, null);
  assert.equal(h.publisherOwnCloseClaimed, false); assert.equal(h.read.result.originalJobZeroVerified, null);
});
function liveShapeModel() {
  const v = heldModel(); v.generatedOnly = false; for (const k of ['packageSha256', 'ownerSha256', 'amendmentSha256', 'preflightSha256']) v[k] = 'a'.repeat(64);
  Object.assign(v.window, {metadataNotAfter: AUDIT_LIMITS.metadataNotAfter, recordingNotAfter: AUDIT_LIMITS.recordingNotAfter, custodyNotAfter: AUDIT_LIMITS.custodyNotAfter});
  v.creationParent.generatedOnly = false; v.pre.generatedOnly = false; v.pre.bootQueried = true; v.post.generatedOnly = false;
  v.read.generatedSlotIdentityTranslation = false; v.read.bootObservationKind = 'ACTUAL_SINGLE_CIM_PROPERTY'; v.read.result.generatedOnly = false; v.read.result.status = 'SUPPLIED_FACTS_VALID_NOT_ADOPTED';
  v.read.result.recordHashes[0].sha256 = C.noJob.operatorPacketRawSha256; Object.assign(v.read.identities.pending, {deviceId: C.slot.deviceId, inodeId: C.slot.inodeId}); return v;
}
test('live-shape model is data-only and retains fixed deadline caps', () => {assert.equal(validateAuditHeldResult(liveShapeModel()).generatedOnly, false);});
for (const [name, change] of [
  ['metadata cap', v => {v.window.metadataNotAfter = '2026-12-20T18:00:00.001Z';}],
  ['submillisecond recording cap', v => {v.window.recordingNotAfter = '2026-12-21T01:23:21.0365845Z';}],
  ['original operation ID', v => {v.operationId = C.operationId;}],
  ['consumed587 ID', v => {v.operationId = '3f70f451-4e93-4400-ae4b-83814eb890dd';}],
  ['less than10s cleanup', v => {v.window.cleanupEndsAt = '2026-12-20T12:01:09.999Z';}],
]) test('held validator independently rejects ' + name, () => {const v = liveShapeModel(); change(v); assert.throws(() => validateAuditHeldResult(v));});
for (const [name, change] of [
  ['unknown publication field', v => {v.sourcePlaintext = 'must never be written';}],
  ['unknown result field', v => {v.read.result.secret = 'never publish';}],
  ['raw metadata hidden in helper', v => {v.helpers[0].body = 'never publish';}],
  ['overlapping helpers', v => {v.helpers[2].startedAt = at;}],
  ['false prior Job zero', v => {v.read.result.originalJobZeroVerified = true;}],
  ['retrospective timely closure', v => {v.read.result.originalTimelyClosureCertified = true;}],
  ['cleared reservation', v => {v.standingGateCleared = true;}],
  ['source dispatch authority', v => {v.authenticDispatchAuthorized = true;}],
  ['publisher own exit claim', v => {v.publisherOwnCloseClaimed = true;}],
  ['partial helper list', v => {v.helpers.pop();}],
  ['incorrect aggregate count', v => {v.aggregateSanitizedChildStdoutBytes = 499;}],
  ['changed ACL between stages', v => {v.post.rows[0] = {...v.post.rows[0], aclSha256: 'f'.repeat(64)};}],
  ['READ timestamp before own helper', v => {v.read.finishedAt = at;}],
  ['READ timestamp after own helper', v => {v.read.finishedAt = '2026-12-20T12:00:10Z';}],
  ['invalid READ timestamp', v => {v.read.finishedAt = 'unparseable';}],
  ['VERIFY timestamp outside own helper', v => {v.verified.verifiedAt = at;}],
  ['PRE row outside actual helper', v => {v.pre.rows[0].observedAt = at;}],
  ['POST receipt outside actual helper', v => {v.post.observedAt = at;}],
  ['parent ACL observation after allocator', v => {v.creationParent.observedAt = '2026-12-20T12:00:10Z';}],
  ['noninheritable creation parent', v => {v.creationParent.inheritableOwnerSystemOnly = false;}],
]) test(name + ' cannot be published', () => {const v = heldModel(); change(v); assert.throws(() => validateAuditHeldResult(v));});

function parentModel() {
  const h = heldModel(), body = auditBytes(h), digest = auditSha256(body), more = ['PUBLISH', 'FINAL'].map((phase, i) => ({...h.helpers[0], phase, kind: i === 0 ? 'POWERSHELL' : 'NODE', pid: 300 + i,
    startedAt: '2026-12-20T12:00:0' + (6 + i) + 'Z', finishedAt: '2026-12-20T12:00:0' + (7 + i) + 'Z', stdoutEndedAt: '2026-12-20T12:00:0' + (7 + i) + 'Z', stderrEndedAt: '2026-12-20T12:00:0' + (7 + i) + 'Z'}));
  const p = {schema: 'forge.inspection08.minimum-audit-parent-close.v1', operationId: h.operationId, status: 'COLLECTED_AND_PUBLISHED_PENDING_INDEPENDENT_REVIEW', startedAt: h.startedAt, finishedAt: '2026-12-20T12:00:08.500Z', window: h.window, generatedOnly: true,
    helpers: [...h.helpers, ...more], publication: {schema: 'forge.inspection08.minimum-audit-publication.v1', sha256: digest, bytes: body.length, aclSha256: 'a'.repeat(64), atomicProtectedCreate: true, sameHandleAclBeforeWrite: true, sameHandleReadback: true, publishedAt: '2026-12-20T12:00:06.500Z', publisherOwnCloseClaimed: false},
    preflightSha256: null, allocationIdentity: h.allocation.identity, ownedOutputs: [h.allocation.creationMarker, h.read.creationMarker, h.verified.creationMarker],
    final: {schema: 'forge.inspection08.minimum-audit-final-identity.v1', sha256: digest, bytes: body.length, identity: {deviceId: '1', inodeId: '250', links: 1, bytes: body.length, mtimeNs: '1', ctimeNs: '1'}, verifiedAt: '2026-12-20T12:00:07.500Z'},
    heldResultSha256: digest, aggregateSanitizedChildStdoutBytes: 800, processAccounting: {declaredMaximumSimultaneousProgramActors: 2, actualTransitiveProcessCountMeasuredByCollector: false, launcherAndConsoleHostAdmission: 'NOT_A_LIVE_AUTHORITY_PROOF'},
    originalStatus: 'HOLD', originalTimeliness: 'LATE', originalTimelyClosureCertified: false, standingGateCleared: false, authenticDispatchAuthorized: false, certified: false};
  return {p, h, digest, bytes: body.length};
}
test('complete parent chain binds atomic protected publish, final identity and six observed phases', () => {const f = parentModel(); assert.equal(validateAuditParentReceipt(f.p, f.h, f.digest, f.bytes), f.p);});
for (const [name, change] of [
  ['different preflight', p => {p.preflightSha256 = 'e'.repeat(64);}], ['non-atomic publication', p => {p.publication.atomicProtectedCreate = false;}],
  ['ACL checked only after write', p => {p.publication.sameHandleAclBeforeWrite = false;}], ['unverified readback', p => {p.publication.sameHandleReadback = false;}],
  ['wrong final hash', p => {p.final.sha256 = 'e'.repeat(64);}], ['final hardlink', p => {p.final.identity.links = 2;}],
  ['missing FINAL close', p => {p.helpers.pop();}], ['wrong publisher executable', p => {p.helpers[6].kind = 'NODE';}],
  ['publication before observations', p => {p.helpers[6].startedAt = at;}], ['final timestamp before own helper', p => {p.final.verifiedAt = at;}],
  ['untrue transitive process measurement', p => {p.processAccounting.actualTransitiveProcessCountMeasuredByCollector = true;}],
  ['replaced allocated directory', p => {p.allocationIdentity = {...p.allocationIdentity, inodeId: '9'};}],
]) test(name + ' cannot be accepted as parent closure', () => {const f = parentModel(); change(f.p); assert.throws(() => validateAuditParentReceipt(f.p, f.h, f.digest, f.bytes));});

const selected = process.argv.includes('--generated-os-fixture');
let generatedDispatchHeld = false;
test('ACL rule principals use the SID identity overload at every generated/live publisher site', () => {
  assert.equal((AUDIT_QUERY_SCRIPT.match(/FileSystemAccessRule\]::new\(\[Security\.Principal\.SecurityIdentifier\]::new\(/g) || []).length, 3);
  assert.doesNotMatch(AUDIT_QUERY_SCRIPT, /FileSystemAccessRule\]::new\(\$(?:s|who),/);
});
test('OS receipt producers use canonical UTC Z while offset timestamps remain rejected', () => {
  assert.doesNotMatch(AUDIT_QUERY_SCRIPT, /\[DateTimeOffset\]::UtcNow\.ToString\('o'\)/);
  assert.equal((AUDIT_QUERY_SCRIPT.match(/\[DateTime\]::UtcNow\.ToString\('o'\)/g) || []).length, 4);
  const value = {schema: 'forge.inspection08.minimum-audit-parent-admission.v1', generatedOnly: true, inheritableOwnerSystemOnly: true, aclSha256: 'a'.repeat(64), observedAt: '2026-12-20T12:00:00.1234567Z'};
  assert.equal(validateAuditCreationParent(value, true), value);
  assert.throws(() => validateAuditCreationParent({...value, observedAt: '2026-12-20T12:00:00.1234567+00:00'}, true));
});
function safeGeneratedContinuation(expected, proof, cleanup) {
  return expected === true && Array.isArray(proof?.helpers) && proof.helpers.length > 0 && proof.helpers.every(h => h.actualClose === true && h.stdoutEnded === true && h.stderrEnded === true) && cleanup.status === 'REMOVED_VERIFIED';
}
test('an unknown prior helper or cleanup prevents every later generated dispatch', () => {
  const p = {helpers: [{actualClose: true, stdoutEnded: true, stderrEnded: true}]}, clean = {status: 'REMOVED_VERIFIED'};
  assert.equal(safeGeneratedContinuation(true, p, clean), true);
  assert.equal(safeGeneratedContinuation(false, p, clean), false);
  assert.equal(safeGeneratedContinuation(true, {helpers: [{...p.helpers[0], actualClose: false}]}, clean), false);
  assert.equal(safeGeneratedContinuation(true, {helpers: [{...p.helpers[0], stdoutEnded: false}]}, clean), false);
  assert.equal(safeGeneratedContinuation(true, p, {status: 'PRESERVED_UNKNOWN_OR_REPLACED_IDENTITY'}), false);
});
async function generatedOsCase(t, generatedFault) {
  assert.equal(generatedDispatchHeld, false, 'GENERATED_SEQUENCE_HELD_NO_FURTHER_DISPATCH');
  generatedDispatchHeld = true; // Setup uncertainty must hold every later case.
  assert.equal(process.platform, 'win32'); assert.ok(freemem() >= AUDIT_LIMITS.reserveBytes);
  for (const pin of Object.values(AUDIT_RUNTIME_PINS)) assert.equal(auditSha256(fs.readFileSync(pin.path)), pin.sha256);
  const parent = resolve(tmpdir()); for (let p = parent;; p = dirname(p)) {const s = fs.lstatSync(p); assert.ok(s.isDirectory() && !s.isSymbolicLink()); assert.equal(fs.realpathSync(p).toLowerCase(), p.toLowerCase()); if (dirname(p) === p) break;}
  assert.doesNotMatch(parent + '/', /[\\/](?:\.git|forge-private-evidence|accepted-inspection[^\\/]*)[\\/]/i);
  const operationId = randomUUID(), root = validateAuditGeneratedRoot(join(parent, 'forge-minimum-audit-' + operationId), operationId), model = makeAuditGeneratedFixture();
  const identity = s => ({deviceId: String(s.dev), inodeId: String(s.ino), links: Number(s.nlink), bytes: Number(s.size)});
  const directories = new Map(), source = join(root, 'base/output'), inputReceipts = [], creationReceipts = [];
  let proof = null, expectedOutcomeVerified = false, cleanup = {status: 'PRESERVED_UNTIL_KNOWN_CLOSURE', startedAt: null, finishedAt: null};
  const recordCreation = entry => {
    const receipt = {schema: 'forge.inspection08.generated-creation-observation.v1', generatedOnly: true, operationId, sequence: creationReceipts.length + 1, observedAt: new Date().toISOString(), root, ...entry};
    const line = Buffer.from('# MINIMUM_AUDIT_GENERATED_CREATION ' + JSON.stringify(receipt) + '\n');
    assert.ok(line.length <= 4096); creationReceipts.push(receipt);
    // Emit before dispatch so an ADMIT/setup failure cannot lose known IDs.
    // External capture must still verify this actual write and its own close.
    assert.equal(fs.writeSync(process.stdout.fd, line), line.length);
  };
  try {
    for (const dir of [root, join(root, 'base'), source]) {
      fs.mkdirSync(dir); const owned = identity(fs.lstatSync(dir, {bigint: true})); directories.set(dir, owned);
      recordCreation({kind: 'DIRECTORY_CREATED', relativePath: dir.slice(root.length), identity: owned, sha256: null});
    }
    for (const [name, body] of [...Object.entries(model.observation.records), [AUDIT_READ_MAP.slots[0].name, Buffer.alloc(0)]]) {
      const fd = fs.openSync(join(source, name), 'wx'); let owned;
      try {
        recordCreation({kind: 'FILE_CREATED_BEFORE_WRITE', relativePath: 'base/output/' + name, identity: identity(fs.fstatSync(fd, {bigint: true})), sha256: null});
        assert.equal(fs.writeSync(fd, body), body.length); fs.fsyncSync(fd); owned = identity(fs.fstatSync(fd, {bigint: true}));
      } finally {fs.closeSync(fd);}
      inputReceipts.push({name, identity: owned, sha256: auditSha256(body)});
      recordCreation({kind: 'FILE_CLOSED_AFTER_FLUSH', relativePath: 'base/output/' + name, identity: owned, sha256: auditSha256(body)});
    }
    proof = await collectMinimumAudit({generatedOnly: true, fixtureRoot: root, operationId, generatedFault});
    assert.equal(proof.generatedOnly, true); assert.equal(proof.certified, false); assert.ok(proof.aggregateSanitizedChildStdoutBytes <= AUDIT_LIMITS.stdoutBytes);
    if (generatedFault === null) {
      assert.equal(proof.status, 'COLLECTED_AND_PUBLISHED_PENDING_INDEPENDENT_REVIEW');
      assert.ok(proof.helpers.every(h => h.actualClose && h.code === 0 && !h.killRequested && h.stdoutEnded && h.stderrEnded));
      const saved = fs.readFileSync(join(root, 'audit-output/sanitized-result.json')); assert.equal(auditSha256(saved), proof.heldResultSha256);
      const held = JSON.parse(saved); validateAuditParentReceipt(proof, held, auditSha256(saved), saved.length); assert.equal(held.pre.bootQueried, false); assert.equal(held.post.bootQueried, false); assert.equal(held.read.result.status, 'GENERATED_PREDICATE_VERIFIED');
      assert.equal(held.read.result.originalHelperCloseFacts[0].actualClose, null); assert.equal(held.read.generatedSlotIdentityTranslation, true);
      assert.equal(held.originalStatus, 'HOLD'); assert.equal(held.originalTimeliness, 'LATE'); assert.equal(held.publisherOwnCloseClaimed, false);
      assert.doesNotMatch(saved.toString('utf8'), /"precheckedReviewSha256"|"packetCoreSha256"|"operatorProgramSha256"/);
    } else {
      assert.equal(proof.status, 'HOLD'); assert.equal(proof.publication, null); assert.equal(proof.helpers.at(-1).actualClose, true);
      if (generatedFault === 'NODE_READ_STALL') {assert.equal(proof.helpers.at(-1).phase, 'READ'); assert.equal(proof.helpers.at(-1).killRequested, true); assert.equal(fs.existsSync(join(root, 'audit-output/sanitized-result.json')), false);}
      else {assert.equal(proof.helpers.at(-1).phase, 'PUBLISH'); assert.equal(proof.helpers.at(-1).code, 1); assert.equal(fs.existsSync(join(root, 'audit-output/sanitized-result.json')), false);}
    }
    expectedOutcomeVerified = true;
  } finally {
    try {
    if (proof?.allocationIdentity && proof.helpers.every(h => h.actualClose)) {
      cleanup.startedAt = new Date().toISOString(); const out = join(root, 'audit-output'); directories.set(out, proof.allocationIdentity);
      const outputReceipts = [...proof.ownedOutputs]; if (proof.final) outputReceipts.push({name: 'sanitized-result.json', identity: proof.final.identity, sha256: proof.final.sha256});
      const checkedDirectory = dir => {const s = fs.lstatSync(dir, {bigint: true}); assert.ok(s.isDirectory() && !s.isSymbolicLink()); const expected = directories.get(dir); assert.equal(String(s.dev), expected.deviceId); assert.equal(String(s.ino), expected.inodeId); assert.equal(fs.realpathSync(dir).toLowerCase(), dir.toLowerCase());};
      const checkedFile = (dir, r) => {assert.ok(!/[\\/]/.test(r.name)); const file = join(dir, r.name), s = fs.lstatSync(file, {bigint: true}); assert.ok(s.isFile() && !s.isSymbolicLink() && s.nlink === 1n); const actual = identity(s);
        for (const key of ['deviceId', 'inodeId', 'links', 'bytes']) assert.equal(actual[key], r.identity[key]); assert.equal(auditSha256(fs.readFileSync(file)), r.sha256);};
      try {
        // Validate EVERY known creation identity before deleting any fixture.
        // An unknown/partial output or replacement preserves the whole tree.
        for (const dir of directories.keys()) checkedDirectory(dir);
        for (const [dir, receipts] of [[source, inputReceipts], [out, outputReceipts]]) {assert.deepEqual(fs.readdirSync(dir).sort(), receipts.map(r => r.name).sort()); for (const r of receipts) checkedFile(dir, r);}
        for (const [dir, receipts] of [[source, inputReceipts], [out, outputReceipts]]) {for (const r of receipts) {checkedDirectory(dir); checkedFile(dir, r); fs.unlinkSync(join(dir, r.name));} checkedDirectory(dir); fs.rmdirSync(dir);}
        checkedDirectory(join(root, 'base')); fs.rmdirSync(join(root, 'base')); checkedDirectory(root); fs.rmdirSync(root); assert.equal(fs.existsSync(root), false); cleanup.status = 'REMOVED_VERIFIED';
      } catch (e) {cleanup.status = 'PRESERVED_UNKNOWN_OR_REPLACED_IDENTITY'; throw e;} finally {cleanup.finishedAt = new Date().toISOString();}
    }
    } finally {
      generatedDispatchHeld = !safeGeneratedContinuation(expectedOutcomeVerified, proof, cleanup);
      t.diagnostic('MINIMUM_AUDIT_GENERATED_OBSERVATION ' + JSON.stringify({generatedFault, creationReceipts, proof, cleanup, laterGeneratedDispatchHeld: generatedDispatchHeld, bootQueried: false, protectedAccess: false, certified: false}));
    }
  }
}
for (const [label, fault] of [['normal complete path', null], ['owned READ worker stall', 'NODE_READ_STALL'], ['publication rejection leaves final name absent', 'PUBLISH_REJECT']])
  test('explicit generated OS: ' + label, {skip: !selected}, t => generatedOsCase(t, fault));
