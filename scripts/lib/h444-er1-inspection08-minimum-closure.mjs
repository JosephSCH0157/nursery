// PREPARATION ONLY. Pure validators and an inert, generated-only OS adapter.
// No filesystem, process, private reader, historical PID query or live launcher.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {LATE08_BINDINGS as C} from './h444-er1-inspection08-late-contract.mjs';

export const MINIMUM_CLOSURE_SCHEMA = 'forge.inspection08.minimum-custody-preparation.v1';
export const MINIMUM_CLOSURE_SOURCE_FILES = Object.freeze([
  'scripts/lib/h444-er1-inspection08-minimum-closure.mjs',
  'scripts/prepare-h444-er1-inspection08-minimum-closure.mjs',
  'scripts/test-h444-er1-inspection08-minimum-closure.mjs',
]);
export const MINIMUM_CLOSURE_DEPENDENCY = Object.freeze({
  path: 'scripts/lib/h444-er1-inspection08-late-contract.mjs',
  sha256: '9b9947d5b842088fc7d469dcacd89513ba34a65d6d2a9773ad675e7067a36e83',
});
export const MINIMUM_CLOSURE_RUNTIME_PINS = Object.freeze({
  node: Object.freeze({path: 'C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe', sha256: 'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0'}),
  powershell: Object.freeze({path: 'C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe', sha256: '95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961'}),
});
export const MINIMUM_CLOSURE_PROHIBITIONS = Object.freeze([
  'acquisitionAccess', 'authentication', 'decryption', 'inventoryContent', 'historicalPidQueries',
  'deletion', 'restoration', 'hostedChanges', 'spending', 'financialActivation', 'deployment',
  'certificationPass', 'authenticRetry', 'reboot', 'automaticRetries',
]);
export const minimumClosureSha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const minimumClosureBytes = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const freeze = v => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
function data(v, active = new Set(), count = {n: 0}) {
  assert.ok(++count.n <= 50000, 'MINIMUM_BOUNDED_DATA');
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
  if (typeof v === 'number') { assert.ok(Number.isFinite(v), 'MINIMUM_FINITE'); return; }
  assert.ok(v && typeof v === 'object' && !types.isProxy(v) &&
    (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) && !active.has(v), 'MINIMUM_DATA_ONLY');
  active.add(v);
  for (const k of Reflect.ownKeys(v)) {
    assert.equal(typeof k, 'string', 'MINIMUM_SYMBOL');
    const d = Object.getOwnPropertyDescriptor(v, k); assert.ok(Object.hasOwn(d, 'value'), 'MINIMUM_ACCESSOR');
    if (Array.isArray(v) && k === 'length') continue;
    assert.equal(d.enumerable, true); data(d.value, active, count);
  }
  if (Array.isArray(v)) assert.equal(Reflect.ownKeys(v).length, v.length + 1, 'MINIMUM_DENSE_ARRAY');
  active.delete(v);
}
const exact = (v, keys) => { data(v); assert.ok(v && Object.getPrototypeOf(v) === Object.prototype); assert.deepEqual(Reflect.ownKeys(v).sort(), [...keys].sort(), 'MINIMUM_KEYS'); };
const hash = v => assert.match(v ?? '', /^[a-f0-9]{64}$/, 'MINIMUM_SHA256');
const same = (a, b) => assert.deepEqual(a, b, 'MINIMUM_BINDING');
const utc = v => {
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(v ?? ''); assert.ok(m, 'MINIMUM_UTC');
  const t = Date.parse(m[1] + 'Z'); assert.ok(Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === m[1]);
  return BigInt(t) * 1000000n + BigInt((m[2] ?? '').padEnd(9, '0'));
};
const canonical = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const coreFingerprint = packet => {
  data(packet); assert.ok(Object.hasOwn(packet, 'precheckedReviewSha256')); hash(packet.precheckedReviewSha256);
  return minimumClosureSha256(Buffer.from(canonical(Object.fromEntries(Object.entries(packet).filter(([k]) => k !== 'precheckedReviewSha256')))));
};
const controlNames = ['operator-packet.json', 'parent-waiting.json', 'parent-review-rejected.json', 'independent-inspection-observer-hold.json'];
const absenceNames = [...C.noJob.requiredAbsentNames, 'operator-disposition.json', 'retained-inventory-metadata.json', 'autonomous-attempt-04-independent-terminal-review.json', 'autonomous-attempt-04-terminal.json'];
export const MINIMUM_CLOSURE_READ_MAP = freeze({
  operationId: C.operationId,
  roots: {base: 'D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213', output: 'D:/nursery/nursery/.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213/accepted-inspection-08'},
  controls: controlNames.map(name => ({area: 'output', name, maximumBytes: name === 'operator-packet.json' ? 1048576 : 131072,
    expectedRawSha256: name === 'operator-packet.json' ? C.noJob.operatorPacketRawSha256 : null,
    schema: name === 'operator-packet.json' ? null : C.producerContracts.find(r => r.name === name).schema,
    exactKeys: name === 'operator-packet.json' ? null : C.producerContracts.find(r => r.name === name).exactKeys})),
  absent: absenceNames.map(name => ({area: name.startsWith('autonomous-') ? 'base' : 'output', name, contentRead: false})),
  slots: [{area: 'output', name: C.slot.pendingName, policy: 'ATTRIBUTES_ONLY_NEVER_OPEN_READ_HASH', deviceId: C.slot.deviceId, inodeId: C.slot.inodeId, bytes: 0, links: 1},
    {area: 'output', name: C.slot.finalName, policy: 'ABSENCE_ONLY_NEVER_OPEN_READ_HASH'}],
  boot: {className: 'Win32_OperatingSystem', properties: ['LastBootUpTime'], strictlyAfter: C.originalWindow.expiresAt, context: C.context},
  historicalPidQueryTargets: [],
});
export const MINIMUM_CLOSURE_READ_MAP_SHA256 = minimumClosureSha256(Buffer.from(canonical(MINIMUM_CLOSURE_READ_MAP)));

// This literal is not a live collector. Its only executable mode permits a
// generated temporary directory. Even a supplied approval cannot enable boot or
// protected-path access through it. A reviewed live adapter is still required.
export const MINIMUM_CLOSURE_OS_QUERY_SCRIPT = String.raw`Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
try {
  $t=[Console]::In.ReadToEnd();if([Text.Encoding]::UTF8.GetByteCount($t)-gt 8192){throw 'INPUT_BOUND'}
  $q=$t|Microsoft.PowerShell.Utility\ConvertFrom-Json
  if((@($q.PSObject.Properties.Name|Microsoft.PowerShell.Utility\Sort-Object)-join ',')-cne 'fixtureRoot,mode,runId,schema'){throw 'INPUT_KEYS'}
  if($q.schema-cne 'forge.inspection08.minimum-generated-os-request.v1'-or $q.mode-cne 'GENERATED_ACL_AND_COMMAND_RESOLUTION'){throw 'LIVE_EXECUTOR_NOT_ISSUED'}
  if($q.runId-cnotmatch '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'){throw 'RUN_ID'}
  $expected=[IO.Path]::Combine([IO.Path]::GetTempPath(),'forge-inspection08-minimum-generated-'+$q.runId)
  if([IO.Path]::GetFullPath($q.fixtureRoot)-cne $expected){throw 'FIXTURE_ROOT'}
  for($p=$expected;$p;$p=[IO.Path]::GetDirectoryName($p)){if((Microsoft.PowerShell.Management\Get-Item -LiteralPath $p -Force).Attributes-band [IO.FileAttributes]::ReparsePoint){throw 'REPARSE'}}
  $leaf=[IO.Path]::Combine($expected,'generated-control.json');$i=Microsoft.PowerShell.Management\Get-Item -LiteralPath $leaf -Force
  if($i.PSIsContainer-or ($i.Attributes-band [IO.FileAttributes]::ReparsePoint)-ne 0-or $i.Length-ne 36){throw 'FIXTURE_LEAF'}
  $a=Microsoft.PowerShell.Security\Get-Acl -LiteralPath $leaf
  $commands=@(@('Microsoft.PowerShell.Management\Get-Item','Microsoft.PowerShell.Management'),@('Microsoft.PowerShell.Security\Get-Acl','Microsoft.PowerShell.Security'),@('CimCmdlets\Get-CimInstance','CimCmdlets'))
  $rows=@();foreach($v in $commands){$c=Microsoft.PowerShell.Core\Get-Command -Name $v[0] -CommandType Cmdlet -ErrorAction Stop;if($c.ModuleName-cne $v[1]-or $c.CommandType-ne 'Cmdlet'){throw 'COMMAND_RESOLUTION'};$rows+=@{name=$c.Name;module=$c.ModuleName;commandType='Cmdlet'}}
  [Console]::Out.WriteLine((@{schema='forge.inspection08.minimum-generated-os-receipt.v1';status='GENERATED_ONLY';commands=$rows;aclObserved=($null-ne $a.Owner);bootQueried=$false;protectedPathRead=$false;contentRead=$false;certified=$false}|Microsoft.PowerShell.Utility\ConvertTo-Json -Compress -Depth 5))
}catch{[Console]::Out.WriteLine('{"status":"HOLD","reason":"GENERATED_OS_PREPARATION_REJECTED","bootQueried":false,"protectedPathRead":false,"certified":false}');exit 1}`;
export const MINIMUM_CLOSURE_OS_QUERY_SHA256 = minimumClosureSha256(Buffer.from(MINIMUM_CLOSURE_OS_QUERY_SCRIPT));
export const MINIMUM_CLOSURE_FUTURE_BOOT_QUERY = 'CimCmdlets\\Get-CimInstance -ClassName Win32_OperatingSystem -Property LastBootUpTime';

export function validateMinimumClosureAuthority(value, {at, expectedOwnerSha256, expectedPackageSha256, expectedAmendmentSha256} = {}) {
  exact(value, ['schema', 'owner', 'approved', 'approvedAt', 'packageSha256', 'amendmentSha256', 'metadataNotAfter', 'recordingNotAfter', 'custodyNotAfter', 'maximumCollections', 'prohibited']);
  hash(expectedOwnerSha256); hash(expectedPackageSha256); hash(expectedAmendmentSha256);
  assert.equal(minimumClosureSha256(minimumClosureBytes(value)), expectedOwnerSha256, 'MINIMUM_EXTERNAL_OWNER_HASH');
  assert.equal(value.schema, 'forge.inspection08.minimum-prospective-owner-authority.v1'); assert.equal(value.owner, 'Joe'); assert.equal(value.approved, true);
  assert.equal(value.packageSha256, expectedPackageSha256); assert.equal(value.amendmentSha256, expectedAmendmentSha256); assert.equal(value.maximumCollections, 1);
  assert.equal(value.custodyNotAfter, C.limits.retentionNotAfter); exact(value.prohibited, MINIMUM_CLOSURE_PROHIBITIONS);
  for (const v of Object.values(value.prohibited)) assert.equal(v, false, 'MINIMUM_PROHIBITED');
  assert.ok(utc(value.approvedAt) <= utc(at) && utc(at) < utc(value.metadataNotAfter) && utc(value.metadataNotAfter) <= utc(value.recordingNotAfter) && utc(value.recordingNotAfter) <= utc(value.custodyNotAfter), 'MINIMUM_OWNER_TIME');
  return freeze({authorityShapeVerified: true, liveDispatchAuthorized: false, reason: 'PREPARATION_ONLY_NO_LIVE_COLLECTOR_OR_PUBLISHER', certified: false});
}

function parse(bytes, max) {
  assert.ok(!types.isProxy(bytes) && Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= max, 'MINIMUM_BYTES');
  const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes), value = JSON.parse(text); data(value);
  assert.equal(text, JSON.stringify(value, null, 2) + '\n', 'MINIMUM_FRAMING'); return value;
}
function attributes(r, {slot = false} = {}) {
  exact(r, ['deviceId', 'inodeId', 'bytes', 'links', 'regular', 'reparseFree', 'aclProtected', 'ownerSystemOnly', 'stablePreOpenPost', 'observedAt']);
  for (const k of ['deviceId', 'inodeId']) assert.match(r[k] ?? '', /^\d+$/);
  assert.ok(Number.isSafeInteger(r.bytes) && r.bytes >= 0 && r.links === 1);
  for (const k of ['regular', 'reparseFree', 'aclProtected', 'ownerSystemOnly', 'stablePreOpenPost']) assert.equal(r[k], true, 'MINIMUM_FILE_GUARD');
  if (slot) { assert.equal(r.deviceId, C.slot.deviceId); assert.equal(r.inodeId, C.slot.inodeId); assert.equal(r.bytes, 0); }
  utc(r.observedAt);
}
function producer(name, bytes) {
  const p = parse(bytes, 131072), definition = C.producerContracts.find(r => r.name === name); exact(p, definition.exactKeys);
  assert.equal(p.schema, definition.schema); assert.equal(p.profile, C.noJob.profile); assert.equal(p.operationId, C.operationId); return p;
}
const fixtures = new WeakMap();
function checkFacts(v, bound) {
  const keys = ['schema', 'auditWindow', 'startedAt', 'finishedAt', 'records', 'recordAttributes', 'absent', 'directories', 'pendingSlot', 'finalAbsent', 'boot', 'headroom', 'helperCloses'];
  assert.ok(v && !types.isProxy(v) && Object.getPrototypeOf(v) === Object.prototype);
  const descriptors = Object.getOwnPropertyDescriptors(v); assert.deepEqual(Reflect.ownKeys(descriptors).sort(), keys.sort());
  for (const [key, d] of Object.entries(descriptors)) { assert.ok(d.enumerable && Object.hasOwn(d, 'value')); if (key !== 'records') data(d.value); }
  assert.equal(v.schema, 'forge.inspection08.minimum-supplied-observation.v1'); exact(v.auditWindow, ['notBefore', 'expiresAt']);
  const start = utc(v.startedAt), end = utc(v.finishedAt), a = utc(v.auditWindow.notBefore), z = utc(v.auditWindow.expiresAt);
  assert.ok(a <= start && start <= end && end < z && z - a <= 1800000000000n && z <= utc(C.limits.retentionNotAfter), 'MINIMUM_COLLECTION_WINDOW');
  const inside = x => assert.ok(start <= utc(x) && utc(x) <= end, 'MINIMUM_OBSERVATION_TIME');
  // Buffers are deliberately supplied by a future authorized reader, never read here.
  assert.ok(v.records && !types.isProxy(v.records) && Object.getPrototypeOf(v.records) === Object.prototype);
  assert.deepEqual(Reflect.ownKeys(v.records).sort(), [...controlNames].sort());
  for (const d of Object.values(Object.getOwnPropertyDescriptors(v.records))) assert.ok(d.enumerable && Object.hasOwn(d, 'value'));
  const packet = parse(v.records['operator-packet.json'], 1048576), packetHash = minimumClosureSha256(v.records['operator-packet.json']); assert.equal(packetHash, bound.packetHash, 'MINIMUM_PACKET_RAW');
  assert.equal(coreFingerprint(packet), bound.coreHash, 'MINIMUM_PACKET_CORE');
  const w = producer('parent-waiting.json', v.records['parent-waiting.json']), r = producer('parent-review-rejected.json', v.records['parent-review-rejected.json']);
  const o = producer('independent-inspection-observer-hold.json', v.records['independent-inspection-observer-hold.json']);
  assert.equal(w.packetCoreSha256, bound.coreHash); same(w.window, C.originalWindow);
  const expected = {operatorProgramSha256: C.noJob.operatorProgramSha256, programClosureSha256: C.noJob.workerClosureSha256, moduleGraphProofSha256: C.noJob.moduleGraphSha256, ownerApprovalSha256: C.noJob.ownerApprovalRawSha256, slotRecordSha256: C.noJob.publicationSlotRawSha256, outputDirectorySha256: C.noJob.outputDirectorySha256};
  for (const [key, value] of Object.entries(expected)) assert.equal(w[key], value, 'MINIMUM_ORIGINAL_BINDING');
  for (const p of [w, r]) { assert.equal(p.rootPid, C.noJob.rootPid); assert.equal(p.packetSha256, packetHash); assert.equal(p.precheckedReviewSha256, C.noJob.precheckedReviewRawSha256); assert.equal(p.automaticRetries, 0); assert.equal(p.authenticInputRead, false); assert.equal(p.certified, false); }
  const wait = utc(w.parentWaitingAt), deadline = utc(w.waitDeadline), cutoff = utc(C.originalWindow.dispatchBefore);
  assert.ok(wait >= utc(C.originalWindow.notBefore) && wait < cutoff);
  assert.equal(deadline, wait + 300000000000n < cutoff ? wait + 300000000000n : cutoff, 'MINIMUM_EXACT_WAIT');
  assert.equal(r.status, 'HOLD'); assert.equal(r.childStarted, false); assert.ok(['HANDOFF_DEADLINE_REACHED', 'LIVE_HANDOFF_REJECTED'].includes(r.reason));
  same(r.parentWaitingAt, w.parentWaitingAt); same(r.waitDeadline, w.waitDeadline); assert.equal(r.waitingReceiptSha256, minimumClosureSha256(v.records['parent-waiting.json']));
  assert.ok(utc(r.parentRejectedAt) >= wait && utc(r.parentRejectedAt) < utc(C.originalWindow.expiresAt));
  if (r.reason === 'HANDOFF_DEADLINE_REACHED') assert.ok(utc(r.parentRejectedAt) >= deadline);
  // LIVE_HANDOFF_REJECTED may be recorded after the wait due to bounded I/O.
  for (const key of ['reviewSha256', 'publicationReceiptSha256']) if (r[key] !== null) hash(r[key]);
  assert.equal(o.status, 'HOLD'); assert.equal(o.reason, 'METADATA_READINESS_OR_CLOSURE_UNVERIFIED');
  assert.equal(o.configSha256, C.metadata.find(x => x.name === 'observer-config.json').rawSha256);
  if (o.operatorPacketSha256 !== null) assert.equal(o.operatorPacketSha256, packetHash);
  if (o.waitingReceiptSha256 !== null) assert.equal(o.waitingReceiptSha256, minimumClosureSha256(v.records['parent-waiting.json']));
  for (const key of ['acceptedSourceOpened', 'inventoryContentRead', 'restored', 'certified']) assert.equal(o[key], false);
  assert.ok(utc(o.observedAt) >= utc(C.originalWindow.notBefore) && utc(o.observedAt) < utc(C.originalWindow.expiresAt));
  assert.ok(Array.isArray(o.helperAudits) && o.helperAudits.length <= 64);
  for (const h of o.helperAudits) {
    exact(h, ['pid', 'startedAt', 'finishedAt', 'actualClose', 'code', 'killRequested', 'stdoutBytes', 'stderrBytes']);
    assert.ok(h.pid === null || Number.isSafeInteger(h.pid) && h.pid > 0);
    assert.ok(h.actualClose === null || typeof h.actualClose === 'boolean'); assert.ok(h.code === null || Number.isInteger(h.code)); assert.ok(h.killRequested === null || typeof h.killRequested === 'boolean');
    for (const key of ['stdoutBytes', 'stderrBytes']) assert.ok(Number.isSafeInteger(h[key]) && h[key] >= 0);
    assert.ok(utc(h.startedAt) >= utc(C.originalWindow.notBefore) && utc(h.startedAt) <= utc(h.finishedAt) && utc(h.finishedAt) <= utc(o.observedAt));
  }
  assert.ok(Array.isArray(v.recordAttributes) && v.recordAttributes.length === 4);
  v.recordAttributes.forEach((r, i) => { exact(r, ['name', 'attributes']); assert.equal(r.name, controlNames[i]); attributes(r.attributes); assert.equal(r.attributes.bytes, v.records[r.name].length); inside(r.attributes.observedAt); });
  assert.ok(Array.isArray(v.absent) && v.absent.length === 8);
  v.absent.forEach((r, i) => { exact(r, ['area', 'name', 'state', 'observedAt']); assert.equal(r.area, MINIMUM_CLOSURE_READ_MAP.absent[i].area); assert.equal(r.name, absenceNames[i]); assert.equal(r.state, 'ABSENT', 'MINIMUM_CONTROL_CONFLICT'); inside(r.observedAt); });
  assert.ok(Array.isArray(v.directories) && v.directories.length === 2);
  v.directories.forEach((r, i) => { exact(r, ['area', 'physicalPathMatches', 'ancestorsNoReparse', 'aclProtected', 'ownerSystemOnly', 'stableIdentity', 'observedAt']); assert.equal(r.area, i ? 'output' : 'base'); for (const key of ['physicalPathMatches', 'ancestorsNoReparse', 'aclProtected', 'ownerSystemOnly', 'stableIdentity']) assert.equal(r[key], true, 'MINIMUM_DIRECTORY_GUARD'); inside(r.observedAt); });
  attributes(v.pendingSlot, {slot: true}); inside(v.pendingSlot.observedAt); assert.equal(v.finalAbsent, true, 'MINIMUM_FINAL_CONFLICT');
  exact(v.boot, ['className', 'properties', 'rowCount', 'context', 'bootAt', 'observedAt', 'kernelBootVerified']);
  assert.equal(v.boot.className, 'Win32_OperatingSystem'); same(v.boot.properties, ['LastBootUpTime']); assert.equal(v.boot.rowCount, 1); same(v.boot.context, C.context); assert.equal(v.boot.kernelBootVerified, true);
  inside(v.boot.observedAt); assert.ok(utc(v.boot.bootAt) > utc(C.originalWindow.expiresAt) && utc(v.boot.bootAt) <= utc(v.boot.observedAt), 'MINIMUM_QUALIFYING_BOOT');
  exact(v.headroom, ['platform', 'availableBytes', 'reserveBytes', 'observedAt']); assert.equal(v.headroom.platform, 'win32'); assert.equal(v.headroom.reserveBytes, 2147483648); assert.ok(Number.isSafeInteger(v.headroom.availableBytes) && v.headroom.availableBytes >= 2147483648); assert.ok(utc(v.headroom.observedAt) <= start && start - utc(v.headroom.observedAt) <= 30000000000n);
  assert.ok(Array.isArray(v.helperCloses) && v.helperCloses.length > 0 && v.helperCloses.length <= 16);
  let previousEnd = null; for (const h of v.helperCloses) {
    exact(h, ['pid', 'startedAt', 'finishedAt', 'actualClose', 'code', 'signal', 'killRequested', 'stdoutBytes', 'stderrBytes', 'stdoutEnded', 'stderrEnded', 'monotonicElapsedMs', 'headroomAvailableBytes', 'headroomObservedAt']);
    assert.ok(Number.isSafeInteger(h.pid) && h.pid > 0); assert.equal(h.actualClose, true); assert.equal(h.code, 0); assert.equal(h.signal, null); assert.equal(h.killRequested, false); assert.equal(h.stdoutEnded, true); assert.equal(h.stderrEnded, true);
    assert.ok(Number.isSafeInteger(h.stdoutBytes) && h.stdoutBytes >= 0 && h.stdoutBytes <= 131072 && h.stderrBytes === 0);
    inside(h.startedAt); inside(h.finishedAt); assert.ok(utc(h.startedAt) <= utc(h.finishedAt) && utc(h.finishedAt) - utc(h.startedAt) <= 10000000000n && Number.isFinite(h.monotonicElapsedMs) && h.monotonicElapsedMs >= 0 && h.monotonicElapsedMs <= 10000);
    assert.ok(Number.isSafeInteger(h.headroomAvailableBytes) && h.headroomAvailableBytes >= 2147483648 && utc(h.headroomObservedAt) <= utc(h.startedAt) && utc(h.startedAt) - utc(h.headroomObservedAt) <= 30000000000n, 'MINIMUM_HELPER_HEADROOM');
    if (previousEnd !== null) assert.ok(utc(h.startedAt) >= previousEnd, 'MINIMUM_SEQUENTIAL_HELPERS'); previousEnd = utc(h.finishedAt);
  }
  return {recordHashes: controlNames.map(name => ({name, sha256: minimumClosureSha256(v.records[name]), preexistingCommitment: name === 'operator-packet.json'})), originalHelperCloseFacts: o.helperAudits.map(h => ({pid: h.pid, actualClose: h.actualClose, code: h.code, killRequested: h.killRequested})), bootObservedAt: v.boot.observedAt};
}
export function evaluateMinimumClosureFacts(input, {fixture = null} = {}) {
  const generated = fixture !== null;
  const base = {schema: 'forge.inspection08.minimum-closure-model-result.v1', preparationOnly: true, generatedOnly: generated, adopted: false, liveDispatchAuthorized: false, originalStatus: 'HOLD', originalTimeliness: 'LATE', originalTimelyClosureCertified: false, historicalAbsenceAtOriginalExpiry: 'UNOBSERVED', originalJobLaunched: null, originalJobZeroVerified: null, nextReservationAuthorized: false, certified: false};
  try {
    const bound = generated ? fixtures.get(fixture) : {packetHash: C.noJob.operatorPacketRawSha256, coreHash: C.coreFingerprintSha256}; assert.ok(bound, 'MINIMUM_GENERATED_TOKEN');
    const facts = checkFacts(input, bound); return {...base, status: generated ? 'GENERATED_PREDICATE_VERIFIED' : 'SUPPLIED_FACTS_VALID_NOT_ADOPTED', currentCessationModelSupported: true, originalJobLaunched: false, ...facts};
  } catch { return {...base, status: 'HOLD', currentCessationModelSupported: false, reason: 'REQUIRED_FACT_UNVERIFIED_OR_CONTRADICTORY'}; }
}

export function makeMinimumClosureGeneratedFixture() {
  const observedAt = '2026-12-20T12:00:01.000Z', packet = {profile: C.noJob.profile, operationId: C.operationId, window: C.originalWindow, precheckedReviewSha256: C.noJob.precheckedReviewRawSha256};
  const records = {'operator-packet.json': minimumClosureBytes(packet)}, packetHash = minimumClosureSha256(records['operator-packet.json']), coreHash = coreFingerprint(packet);
  const w = {schema: 'forge.h444-er1-inspection-parent-waiting.v1', profile: C.noJob.profile, operationId: C.operationId, packetCoreSha256: coreHash, precheckedReviewSha256: C.noJob.precheckedReviewRawSha256,
    operatorProgramSha256: C.noJob.operatorProgramSha256, programClosureSha256: C.noJob.workerClosureSha256, moduleGraphProofSha256: C.noJob.moduleGraphSha256, ownerApprovalSha256: C.noJob.ownerApprovalRawSha256, slotRecordSha256: C.noJob.publicationSlotRawSha256, outputDirectorySha256: C.noJob.outputDirectorySha256, rootPid: C.noJob.rootPid,
    parentWaitingAt: '2026-12-19T21:14:22.589Z', waitDeadline: '2026-12-19T21:19:22.589Z', window: C.originalWindow, packetSha256: packetHash, automaticRetries: 0, authenticInputRead: false, certified: false};
  records['parent-waiting.json'] = minimumClosureBytes(w);
  records['parent-review-rejected.json'] = minimumClosureBytes({schema: 'forge.h444-er1-inspection-parent-rejected.v1', status: 'HOLD', profile: C.noJob.profile, operationId: C.operationId, rootPid: C.noJob.rootPid,
    parentWaitingAt: w.parentWaitingAt, waitDeadline: w.waitDeadline, parentRejectedAt: '2026-12-19T21:19:22.589Z', waitingReceiptSha256: minimumClosureSha256(records['parent-waiting.json']), packetSha256: packetHash, precheckedReviewSha256: C.noJob.precheckedReviewRawSha256, reviewSha256: null, publicationReceiptSha256: null, reason: 'HANDOFF_DEADLINE_REACHED', childStarted: false, automaticRetries: 0, authenticInputRead: false, certified: false});
  records['independent-inspection-observer-hold.json'] = minimumClosureBytes({schema: 'forge.h444-er1-inspection-metadata-observer-hold.v1', status: 'HOLD', profile: C.noJob.profile, operationId: C.operationId, observedAt: '2026-12-19T21:20:00.000Z', configSha256: C.metadata.find(r => r.name === 'observer-config.json').rawSha256, operatorPacketSha256: packetHash, waitingReceiptSha256: minimumClosureSha256(records['parent-waiting.json']), reason: 'METADATA_READINESS_OR_CLOSURE_UNVERIFIED', helperAudits: [{pid: null, startedAt: '2026-12-19T21:19:22.589Z', finishedAt: '2026-12-19T21:19:23.000Z', actualClose: null, code: null, killRequested: null, stdoutBytes: 0, stderrBytes: 0}], acceptedSourceOpened: false, inventoryContentRead: false, restored: false, certified: false});
  const attrs = bytes => ({deviceId: C.slot.deviceId, inodeId: C.slot.inodeId, bytes, links: 1, regular: true, reparseFree: true, aclProtected: true, ownerSystemOnly: true, stablePreOpenPost: true, observedAt});
  const observation = {schema: 'forge.inspection08.minimum-supplied-observation.v1', auditWindow: {notBefore: '2026-12-20T12:00:00.000Z', expiresAt: '2026-12-20T12:30:00.000Z'}, startedAt: '2026-12-20T12:00:00.000Z', finishedAt: '2026-12-20T12:00:02.000Z', records,
    recordAttributes: controlNames.map(name => ({name, attributes: attrs(records[name].length)})), absent: MINIMUM_CLOSURE_READ_MAP.absent.map(r => ({area: r.area, name: r.name, state: 'ABSENT', observedAt})),
    directories: ['base', 'output'].map(area => ({area, physicalPathMatches: true, ancestorsNoReparse: true, aclProtected: true, ownerSystemOnly: true, stableIdentity: true, observedAt})), pendingSlot: attrs(0), finalAbsent: true,
    boot: {className: 'Win32_OperatingSystem', properties: ['LastBootUpTime'], rowCount: 1, context: structuredClone(C.context), bootAt: '2026-12-20T00:00:00.000Z', observedAt, kernelBootVerified: true}, headroom: {platform: 'win32', availableBytes: 4294967296, reserveBytes: 2147483648, observedAt: '2026-12-20T12:00:00.000Z'},
    helperCloses: [{pid: 100, startedAt: '2026-12-20T12:00:00.000Z', finishedAt: observedAt, actualClose: true, code: 0, signal: null, killRequested: false, stdoutBytes: 100, stderrBytes: 0, stdoutEnded: true, stderrEnded: true, monotonicElapsedMs: 1000, headroomAvailableBytes: 4294967296, headroomObservedAt: '2026-12-20T12:00:00.000Z'}]};
  const fixture = Object.freeze({evidenceKind: 'GENERATED_ONLY', actualProtectedAccess: false}); fixtures.set(fixture, {packetHash, coreHash}); return {fixture, observation};
}
