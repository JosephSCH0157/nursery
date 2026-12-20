// Generated facts only by default. The OS fixture is an explicit separate mode
// requiring independent source review before its first Windows invocation.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {tmpdir, freemem} from 'node:os';
import {join, win32} from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {
  MINIMUM_CLOSURE_READ_MAP, MINIMUM_CLOSURE_OS_QUERY_SCRIPT, MINIMUM_CLOSURE_OS_QUERY_SHA256,
  MINIMUM_CLOSURE_RUNTIME_PINS, MINIMUM_CLOSURE_PROHIBITIONS,
  evaluateMinimumClosureFacts, makeMinimumClosureGeneratedFixture, minimumClosureBytes,
  minimumClosureSha256, validateMinimumClosureAuthority,
} from './lib/h444-er1-inspection08-minimum-closure.mjs';
import {parseMinimumPreparationArguments} from './prepare-h444-er1-inspection08-minimum-closure.mjs';

const fixture = () => makeMinimumClosureGeneratedFixture();
function mutateRecord(f, name, change) {
  const value = JSON.parse(f.observation.records[name]); change(value);
  f.observation.records[name] = minimumClosureBytes(value);
  f.observation.recordAttributes.find(r => r.name === name).attributes.bytes = f.observation.records[name].length;
}
const evaluate = f => evaluateMinimumClosureFacts(f.observation, {fixture: f.fixture});
function guardGeneratedTempParent(parent, io = fs) {
  assert.ok(typeof parent === 'string' && /^[A-Za-z]:[\\/]/.test(parent) && !/[\x00-\x1f]/.test(parent));
  const normalized = win32.resolve(parent), parts = normalized.replaceAll('\\', '/').split('/');
  assert.ok(!parts.some(p => p.toLowerCase() === '.git' || /^(?:forge-private-evidence|accepted-inspection(?:-|$))/i.test(p)), 'GENERATED_PRIVATE_ROOT_FORBIDDEN');
  assert.ok(!parent.replaceAll('\\', '/').split('/').some(p => p === '.' || p === '..'), 'GENERATED_TEMP_ALIAS');
  for (let p = normalized; ; p = win32.dirname(p)) {
    const s = io.lstatSync(p); assert.ok(s.isDirectory() && !s.isSymbolicLink(), 'GENERATED_TEMP_REPARSE');
    assert.equal(io.realpathSync(p).toLowerCase(), p.toLowerCase(), 'GENERATED_TEMP_PHYSICAL');
    if (win32.dirname(p) === p) break;
  }
  return normalized;
}
function sameGeneratedIdentity(before, after, directory = false) {
  assert.ok(directory ? after.isDirectory() : after.isFile()); assert.equal(after.isSymbolicLink(), false);
  for (const key of ['dev', 'ino', 'nlink', 'size']) assert.equal(after[key], before[key], 'GENERATED_FIXTURE_IDENTITY');
  if (!directory) assert.equal(after.nlink, 1, 'GENERATED_FIXTURE_LINK');
}
test('fixed scope is exactly four controls/eight absence checks/two slots/one OS property/no PIDs', () => {
  assert.equal(MINIMUM_CLOSURE_READ_MAP.controls.length, 4); assert.equal(MINIMUM_CLOSURE_READ_MAP.absent.length, 8);
  assert.equal(MINIMUM_CLOSURE_READ_MAP.slots.length, 2); assert.deepEqual(MINIMUM_CLOSURE_READ_MAP.historicalPidQueryTargets, []);
  assert.deepEqual(MINIMUM_CLOSURE_READ_MAP.boot.properties, ['LastBootUpTime']);
  assert.ok(Object.isFrozen(MINIMUM_CLOSURE_READ_MAP.controls[0]));
});
test('positive generated chain supports later cessation only; original unknown close stays null', () => {
  const value = evaluate(fixture()); assert.equal(value.status, 'GENERATED_PREDICATE_VERIFIED');
  assert.equal(value.originalStatus, 'HOLD'); assert.equal(value.originalTimeliness, 'LATE');
  assert.equal(value.originalJobLaunched, false); assert.equal(value.originalJobZeroVerified, null);
  assert.equal(value.originalHelperCloseFacts[0].actualClose, null); assert.equal(value.certified, false);
  assert.equal(value.liveDispatchAuthorized, false); assert.equal(value.nextReservationAuthorized, false);
});
test('generated packet cannot pass the original protected-case raw-hash contract', () => {
  const f = fixture(); assert.equal(evaluateMinimumClosureFacts(f.observation).status, 'HOLD');
  assert.equal(evaluateMinimumClosureFacts(f.observation, {fixture: {evidenceKind: 'GENERATED_ONLY'}}).status, 'HOLD');
});
test('unobserved original helper close false is preserved with a qualified later boot', () => {
  const f = fixture(); mutateRecord(f, 'independent-inspection-observer-hold.json', v => {v.helperAudits[0].actualClose = false; v.helperAudits[0].killRequested = true;});
  const v = evaluate(f); assert.equal(v.status, 'GENERATED_PREDICATE_VERIFIED'); assert.equal(v.originalHelperCloseFacts[0].actualClose, false); assert.equal(v.originalHelperCloseFacts[0].killRequested, true);
});
test('live-handoff rejection recorded after wait end remains valid before original expiry', () => {
  const f = fixture(); mutateRecord(f, 'parent-review-rejected.json', v => {v.reason = 'LIVE_HANDOFF_REJECTED'; v.parentRejectedAt = '2026-12-19T21:20:00Z';});
  assert.equal(evaluate(f).status, 'GENERATED_PREDICATE_VERIFIED');
});
const negative = (name, change) => test(name, () => {const f = fixture(); change(f); assert.equal(evaluate(f).status, 'HOLD');});
negative('a started child cannot be converted to NoJob', f => mutateRecord(f, 'parent-review-rejected.json', v => {v.childStarted = true;}));
negative('root PID mismatch holds', f => mutateRecord(f, 'parent-review-rejected.json', v => {v.rootPid++;}));
negative('wrong waiting raw digest holds', f => mutateRecord(f, 'parent-review-rejected.json', v => {v.waitingReceiptSha256 = 'f'.repeat(64);}));
negative('wrong packet core digest holds', f => mutateRecord(f, 'parent-waiting.json', v => {v.packetCoreSha256 = 'f'.repeat(64);}));
negative('extended original wait holds', f => mutateRecord(f, 'parent-waiting.json', v => {v.waitDeadline = '2026-12-19T21:20:00Z';}));
negative('deadline rejection before wait end holds', f => mutateRecord(f, 'parent-review-rejected.json', v => {v.parentRejectedAt = '2026-12-19T21:15:00Z';}));
negative('original rejection at expiry holds', f => mutateRecord(f, 'parent-review-rejected.json', v => {v.parentRejectedAt = '2026-12-19T21:30:28.759Z';}));
negative('unknown producer key cannot enter metadata', f => mutateRecord(f, 'parent-review-rejected.json', v => {v.secret = 'never publish';}));
negative('prototype/accessor metadata is rejected without running getter', f => {Object.defineProperty(f.observation, 'boot', {get() {throw Error('getter must not run');}, enumerable: true});});
negative('invalid UTF8 and noncanonical framing hold', f => {f.observation.records['parent-review-rejected.json'] = Buffer.from([255]);});
negative('record bytes above bound hold', f => {f.observation.records['parent-review-rejected.json'] = Buffer.alloc(131073);});
negative('missing required control holds', f => {delete f.observation.records['parent-waiting.json'];});
negative('any launch/artifact control present holds without opening its content', f => {f.observation.absent[1].state = 'PRESENT';});
negative('caller-selected absence root/name holds', f => {f.observation.absent[0].name = '../../elsewhere';});
negative('normal terminal conflict holds', f => {f.observation.absent[7].state = 'PRESENT';});
negative('missing conflict observation holds', f => {f.observation.absent.pop();});
negative('slot content or size change holds', f => {f.observation.pendingSlot.bytes = 1;});
negative('slot inode change holds', f => {f.observation.pendingSlot.inodeId = '2';});
negative('slot extra hardlink holds', f => {f.observation.pendingSlot.links = 2;});
negative('slot reparse/alias holds', f => {f.observation.pendingSlot.reparseFree = false;});
negative('slot final presence holds', f => {f.observation.finalAbsent = false;});
negative('file race or changed identity holds', f => {f.observation.recordAttributes[0].attributes.stablePreOpenPost = false;});
negative('nonprivate ACL holds', f => {f.observation.directories[0].ownerSystemOnly = false;});
negative('directory alias holds', f => {f.observation.directories[1].physicalPathMatches = false;});
negative('boot unknown holds', f => {f.observation.boot.kernelBootVerified = false;});
negative('boot equal to original expiry holds', f => {f.observation.boot.bootAt = '2026-12-19T21:30:28.759Z';});
negative('boot older than original expiry holds', f => {f.observation.boot.bootAt = '2026-12-18T00:00:00Z';});
negative('boot later than observation holds', f => {f.observation.boot.bootAt = '2026-12-20T13:00:00Z';});
negative('different host/account holds', f => {f.observation.boot.context.hostContextSha256 = 'f'.repeat(64);});
negative('additional OS property holds', f => {f.observation.boot.properties.push('Name');});
negative('multiple OS rows hold', f => {f.observation.boot.rowCount = 2;});
negative('low host reserve holds', f => {f.observation.headroom.availableBytes = 2147483647;});
negative('stale admission reserve holds', f => {f.observation.headroom.observedAt = '2026-12-20T11:59:29.999Z';});
negative('Linux guest memory cannot establish Windows custody headroom', f => {f.observation.headroom.platform = 'linux';});
negative('new helper unobserved actual closure holds', f => {f.observation.helperCloses[0].actualClose = false;});
negative('new helper stream not closed holds', f => {f.observation.helperCloses[0].stdoutEnded = false;});
negative('new helper late monotonic close holds', f => {f.observation.helperCloses[0].monotonicElapsedMs = 10000.001;});
negative('new helper output beyond cap holds', f => {f.observation.helperCloses[0].stdoutBytes = 131073;});
negative('new helper low memory holds', f => {f.observation.helperCloses[0].headroomAvailableBytes = 2147483647;});
negative('new helpers cannot overlap', f => {f.observation.helperCloses.push({...f.observation.helperCloses[0], pid: 101});});
negative('collection exceeding 30 minutes holds', f => {f.observation.auditWindow.expiresAt = '2026-12-20T12:30:00.001Z';});
negative('observation outside session holds', f => {f.observation.pendingSlot.observedAt = '2026-12-20T12:30:00Z';});
test('explicit prospective grant framing can never authorize this preparation-only module to dispatch', () => {
  const p = {schema: 'forge.inspection08.minimum-prospective-owner-authority.v1', owner: 'Joe', approved: true, approvedAt: '2026-12-20T10:00:00Z', packageSha256: 'a'.repeat(64), amendmentSha256: 'b'.repeat(64), metadataNotAfter: '2026-12-20T18:00:00Z', recordingNotAfter: '2026-12-21T01:00:00Z', custodyNotAfter: '2026-12-21T02:23:21.0365844Z', maximumCollections: 1, prohibited: Object.fromEntries(MINIMUM_CLOSURE_PROHIBITIONS.map(k => [k, false]))};
  const options = {at: '2026-12-20T12:00:00Z', expectedOwnerSha256: minimumClosureSha256(minimumClosureBytes(p)), expectedPackageSha256: p.packageSha256, expectedAmendmentSha256: p.amendmentSha256};
  assert.equal(validateMinimumClosureAuthority(p, options).liveDispatchAuthorized, false);
  assert.throws(() => validateMinimumClosureAuthority(p, {...options, expectedOwnerSha256: 'f'.repeat(64)}));
  assert.throws(() => validateMinimumClosureAuthority(p, {...options, at: p.metadataNotAfter}));
});
test('only source-only preparation and a public hash-bound generated proof option are accepted', () => {
  assert.deepEqual(parseMinimumPreparationArguments(['--prepare']), {generatedProofSha256: null});
  assert.equal(parseMinimumPreparationArguments(['--prepare', '--generated-proof-sha256=' + 'a'.repeat(64)]).generatedProofSha256, 'a'.repeat(64));
  for (const args of [[], ['--live'], ['--boot'], ['--prepare', '--root=D:/private'], ['--prepare', '--restore']]) assert.throws(() => parseMinimumPreparationArguments(args));
});
test('OS source has no live mode, unqualified command aliases, compiler, job or actual boot invocation', () => {
  assert.equal(minimumClosureSha256(Buffer.from(MINIMUM_CLOSURE_OS_QUERY_SCRIPT)), MINIMUM_CLOSURE_OS_QUERY_SHA256);
  assert.match(MINIMUM_CLOSURE_OS_QUERY_SCRIPT, /LIVE_EXECUTOR_NOT_ISSUED/);
  assert.match(MINIMUM_CLOSURE_OS_QUERY_SCRIPT, /Microsoft\.PowerShell\.Security\\Get-Acl/);
  assert.doesNotMatch(MINIMUM_CLOSURE_OS_QUERY_SCRIPT, /Add-Type|Get-Process|Get-CimInstance\s+-ClassName|ReadAllBytes|ReadAllText|Get-Content|CreateDirectory|FileMode|Remove-Item|\bH\s*\(/);
});
test('generated fixture rejects protected temp components before any filesystem call', () => {
  let reads = 0; const io = {lstatSync() {reads++; throw Error('must not query');}, realpathSync() {reads++; throw Error('must not query');}};
  for (const p of ['D:/nursery/nursery/.git/tmp', 'C:/safe/forge-private-evidence/tmp', 'C:/safe/accepted-inspection-08/tmp']) assert.throws(() => guardGeneratedTempParent(p, io));
  assert.equal(reads, 0);
});
test('generated fixture rejects symlink/physical aliases and changed cleanup identities', () => {
  const stat = {isDirectory: () => true, isFile: () => true, isSymbolicLink: () => false, dev: 1, ino: 2, nlink: 1, size: 36};
  const io = {lstatSync: () => stat, realpathSync: p => p}; assert.equal(guardGeneratedTempParent('C:/fixture/temp', io), 'C:\\fixture\\temp');
  assert.throws(() => guardGeneratedTempParent('C:/fixture/temp', {...io, realpathSync: () => 'C:/elsewhere'}));
  assert.throws(() => guardGeneratedTempParent('C:/fixture/temp', {...io, lstatSync: () => ({...stat, isSymbolicLink: () => true})}));
  sameGeneratedIdentity(stat, stat); assert.throws(() => sameGeneratedIdentity(stat, {...stat, ino: 3})); assert.throws(() => sameGeneratedIdentity(stat, {...stat, nlink: 2}));
});

// No Windows process executes during the ordinary pure suite. Root must review
// this exact source and command before explicitly selecting this fixture mode.
const runOs = process.argv.includes('--generated-os-fixture');
test('explicit generated ACL/cmdlet-resolution fixture observes actual close without querying boot', {skip: !runOs}, async t => {
  assert.equal(process.platform, 'win32'); assert.equal(process.version, 'v20.20.0');
  for (const pin of Object.values(MINIMUM_CLOSURE_RUNTIME_PINS)) assert.equal(minimumClosureSha256(fs.readFileSync(pin.path)), pin.sha256);
  assert.ok(freemem() >= 2147483648, 'GENERATED_OS_HOST_RESERVE');
  const parent = guardGeneratedTempParent(tmpdir());
  const runId = randomUUID(), dir = join(parent, 'forge-inspection08-minimum-generated-' + runId), file = join(dir, 'generated-control.json');
  const receipt = {schema: 'forge.inspection08.minimum-generated-os-observation.v1', runId, queryLiteralSha256: MINIMUM_CLOSURE_OS_QUERY_SHA256,
    status: 'HOLD', fixtureDirectoryCreatedAt: null, fixtureLeafCreatedAt: null, queryStartedAt: null, helper: null, queryVerifiedAt: null,
    cleanup: {status: 'NOT_STARTED', startedAt: null, finishedAt: null}, bootQueried: false, protectedAccess: false, certified: false};
  assert.equal(fs.existsSync(dir), false, 'GENERATED_NEW_DIRECTORY_ONLY');
  fs.mkdirSync(dir); receipt.fixtureDirectoryCreatedAt = new Date().toISOString(); const createdDirectory = fs.lstatSync(dir); assert.ok(createdDirectory.isDirectory() && !createdDirectory.isSymbolicLink());
  assert.equal(fs.realpathSync(dir).toLowerCase(), dir.toLowerCase()); guardGeneratedTempParent(parent);
  fs.writeFileSync(file, Buffer.alloc(36, 120), {flag: 'wx'}); receipt.fixtureLeafCreatedAt = new Date().toISOString(); const createdFile = fs.lstatSync(file);
  sameGeneratedIdentity(createdDirectory, fs.lstatSync(dir), true); assert.ok(createdFile.isFile() && !createdFile.isSymbolicLink() && createdFile.nlink === 1 && createdFile.size === 36);
  const started = performance.now(), absoluteEnd = Date.now() + 10000;
  let closed = false, queryVerified = false;
  try {
    const result = await new Promise(resolveDone => {
      const environment = Object.fromEntries(['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP'].filter(k => process.env[k]).map(k => [k, process.env[k]])); environment.PATH = 'C:/WINDOWS/System32';
      receipt.queryStartedAt = new Date().toISOString();
      const child = spawn(MINIMUM_CLOSURE_RUNTIME_PINS.powershell.path, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', MINIMUM_CLOSURE_OS_QUERY_SCRIPT], {windowsHide: true, env: environment, stdio: ['pipe', 'pipe', 'pipe']});
      receipt.helper = {pid: child.pid ?? null, stdoutEndedAt: null, stderrEndedAt: null, actualCloseAt: null, actualClose: false, code: null, signal: null, killRequested: false, stdoutBytes: 0, stdoutCapturedBytes: 0, stdoutLimitExceeded: false, stderrBytes: 0, stdoutCapturedSha256: null, monotonicElapsedMs: null};
      let out = Buffer.alloc(0), stdoutBytes = 0, stdoutLimitExceeded = false, stderrBytes = 0, killed = false, settled = false;
      const finish = (actualClose, code, signal) => {
        if (settled) return; settled = true; closed = actualClose; clearTimeout(timer); clearTimeout(endTimer); clearInterval(memory);
        Object.assign(receipt.helper, {actualClose, code, signal, killRequested: killed, stdoutBytes, stdoutCapturedBytes: out.length, stdoutLimitExceeded, stderrBytes, stdoutCapturedSha256: minimumClosureSha256(out), monotonicElapsedMs: performance.now() - started});
        if (!actualClose) {for (const stream of [child.stdin, child.stdout, child.stderr]) stream.destroy(); child.unref();}
        resolveDone({code, signal, out, stderrBytes, killed});
      };
      const stop = () => {if (settled || killed) return; killed = true; try {child.kill();} catch { /* Unknown close stays HOLD. */ }};
      const timer = setTimeout(stop, 8000), endTimer = setTimeout(() => finish(false, null, null), 10000);
      const memory = setInterval(() => {if (freemem() < 2147483648) stop();}, 25);
      child.stdout.on('data', b => {stdoutBytes += b.length; if (stdoutBytes > 4096) {stdoutLimitExceeded = true; stop();} else out = Buffer.concat([out, b]);});
      child.stderr.on('data', b => {stderrBytes += b.length; if (stderrBytes > 4096) stop();});
      child.stdout.on('end', () => {receipt.helper.stdoutEndedAt = new Date().toISOString();});
      child.stderr.on('end', () => {receipt.helper.stderrEndedAt = new Date().toISOString();});
      child.on('error', () => child.pid ? stop() : finish(false, null, null));
      child.on('close', (code, signal) => {receipt.helper.actualCloseAt = new Date().toISOString(); finish(true, code, signal);});
      child.stdin.on('error', stop);
      child.stdin.end(JSON.stringify({schema: 'forge.inspection08.minimum-generated-os-request.v1', mode: 'GENERATED_ACL_AND_COMMAND_RESOLUTION', runId, fixtureRoot: dir}));
    });
    assert.ok(closed && Date.now() <= absoluteEnd && performance.now() - started <= 10000); assert.equal(result.code, 0); assert.equal(result.signal, null); assert.equal(result.killed, false); assert.equal(result.stderrBytes, 0);
    assert.ok(receipt.helper.stdoutEndedAt !== null && receipt.helper.stderrEndedAt !== null && receipt.helper.actualCloseAt !== null);
    const value = JSON.parse(result.out); assert.equal(value.status, 'GENERATED_ONLY'); assert.equal(value.aclObserved, true); assert.equal(value.bootQueried, false); assert.equal(value.protectedPathRead, false); assert.equal(value.contentRead, false); assert.equal(value.certified, false);
    assert.deepEqual(value.commands.map(r => r.name), ['Get-Item', 'Get-Acl', 'Get-CimInstance']); assert.ok(value.commands.every(r => r.commandType === 'Cmdlet'));
    receipt.queryVerifiedAt = new Date().toISOString(); queryVerified = true;
  } finally {
    // Remove only the exact newly created disposable leaf/directory, after an
    // observed child close. No recursive or protected-path cleanup exists.
    receipt.cleanup.startedAt = new Date().toISOString(); receipt.cleanup.status = closed ? 'PRESERVED_IDENTITY_OR_CLEANUP_UNVERIFIED' : 'PRESERVED_CLOSURE_UNVERIFIED';
    try {
      if (closed) {
        guardGeneratedTempParent(parent); sameGeneratedIdentity(createdDirectory, fs.lstatSync(dir), true);
        sameGeneratedIdentity(createdFile, fs.lstatSync(file)); assert.equal(fs.realpathSync(file).toLowerCase(), file.toLowerCase());
        fs.unlinkSync(file); sameGeneratedIdentity(createdDirectory, fs.lstatSync(dir), true); fs.rmdirSync(dir);
        assert.equal(fs.existsSync(file), false); assert.equal(fs.existsSync(dir), false); receipt.cleanup.status = 'REMOVED_VERIFIED';
      }
    } finally {
      receipt.cleanup.finishedAt = new Date().toISOString();
      receipt.status = queryVerified && receipt.cleanup.status === 'REMOVED_VERIFIED' ? 'GENERATED_OS_FIXTURE_VERIFIED' : 'HOLD';
      t.diagnostic('MINIMUM_GENERATED_OS_OBSERVATION ' + JSON.stringify(receipt));
    }
  }
});
