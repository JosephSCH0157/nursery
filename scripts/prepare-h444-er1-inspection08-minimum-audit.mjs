// Default: public source preparation only. Neither a grant nor a live window is
// issued here. --worker and --execute both enforce the new authorization gate.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {AUDIT_FILES, AUDIT_LIMITS, AUDIT_ADOPTIONS, AUDIT_RUNTIME_PINS, AUDIT_READ_MAP_SHA256,
  AUDIT_QUERY_SHA256, AUDIT_PUBLIC, auditBytes, auditSha256,
  runAuditWorker, collectMinimumAudit, unwireAuditAuthorization} from './lib/h444-er1-inspection08-minimum-audit.mjs';

export function prepareMinimumAudit({root = process.cwd(), generatedProofSha256 = null, generatedReviewSha256 = null} = {}) {
  assert.equal(resolve(root).toLowerCase(), resolve('D:/nursery/nursery').toLowerCase());
  const git = (...a) => execFileSync('git', ['-C', root, ...a], {timeout: 10000, windowsHide: true, maxBuffer: 1048576});
  const candidate = git('rev-parse', 'HEAD').toString().trim();
  const programs = AUDIT_FILES.map(path => { const body = fs.readFileSync(resolve(root, path)); let gitSha256 = null;
    try { gitSha256 = auditSha256(git('show', candidate + ':' + path)); } catch { /* Uncommitted preparation is reported, never dispatchable. */ }
    return {path, sha256: auditSha256(body), gitSha256}; });
  for (const p of Object.values(AUDIT_RUNTIME_PINS)) assert.equal(auditSha256(fs.readFileSync(p.path)), p.sha256);
  for (const h of [generatedProofSha256, generatedReviewSha256]) if (h !== null) assert.match(h, /^[a-f0-9]{64}$/);
  return {schema: 'forge.inspection08.minimum-audit-package.v1', candidate, programs,
    sourceVectorSha256: auditSha256(Buffer.from(JSON.stringify(programs.map(({path, sha256}) => ({path, sha256}))))),
    runtimePins: AUDIT_RUNTIME_PINS, querySha256: AUDIT_QUERY_SHA256, readMapSha256: AUDIT_READ_MAP_SHA256,
    limits: AUDIT_LIMITS, adoptions: AUDIT_ADOPTIONS, generatedProofSha256, generatedReviewSha256,
    authorityIssued: false, executionReady: false};
}
function readPublicAuthority(path, sha256) {
  assert.match(sha256, /^[a-f0-9]{64}$/);
  const full = resolve(path); assert.equal(full.toLowerCase(), resolve(AUDIT_PUBLIC, 'forge-inspection08-minimum-audit-authority-' + sha256 + '.json').toLowerCase());
  for (let p = full;; p = dirname(p)) { const s = fs.lstatSync(p); assert.equal(s.isSymbolicLink(), false); assert.equal(fs.realpathSync(p).toLowerCase(), p.toLowerCase()); if (dirname(p) === p) break; }
  const s = fs.lstatSync(full); assert.ok(s.isFile() && s.nlink === 1 && s.size > 0 && s.size <= 65536);
  const body = fs.readFileSync(full); assert.equal(auditSha256(body), sha256); return unwireAuditAuthorization(JSON.parse(body));
}
async function readWorkerInput() {
  let total = 0; const chunks = [];
  for await (const b of process.stdin) { total += b.length; assert.ok(total <= 65536); chunks.push(b); }
  return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks)));
}
export function parseAuditArguments(argv) {
  if (argv.length === 0 || argv.length === 1 && argv[0] === '--prepare') return {mode: 'PREPARE'};
  if (argv.length === 1 && argv[0] === '--worker') return {mode: 'WORKER'};
  if (argv.length === 3 && argv[0] === '--execute' && argv[1].startsWith('--authorization=') && /^--authorization-sha256=[a-f0-9]{64}$/.test(argv[2])) return {mode: 'EXECUTE', path: argv[1].slice(16), sha256: argv[2].slice(23)};
  throw Error('AUDIT_ARGUMENTS_REJECTED');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const a = parseAuditArguments(process.argv.slice(2));
    const result = a.mode === 'PREPARE' ? prepareMinimumAudit() : a.mode === 'WORKER' ? await runAuditWorker(await readWorkerInput()) : await collectMinimumAudit({authorization: readPublicAuthority(a.path, a.sha256)});
    process.stdout.write(auditBytes(result)); if (result.status === 'HOLD') process.exitCode = 1;
  } catch { process.stdout.write('{"status":"HOLD","reason":"MINIMUM_AUDIT_AUTHORITY_OR_REQUIRED_FACT_UNVERIFIED","originalStatus":"HOLD","originalTimeliness":"LATE","standingGateCleared":false,"certified":false}\n'); process.exitCode = 1; }
}
