// Historical parser and generated worker only. V1 issuance is retired.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditBytes, runAuditWorker} from './lib/h444-er1-inspection08-minimum-audit.mjs';

// Fail closed for external assemblers importing the old synchronous API.
export function prepareMinimumAudit() { throw Error('SUPERSEDED_MINIMUM_AUDIT_V1'); }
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
    assert.notEqual(a.mode, 'EXECUTE', 'SUPERSEDED_MINIMUM_AUDIT_V1');
    const result = a.mode === 'PREPARE'
      ? await (await import('./prepare-h444-certification.mjs')).prepareCertification('custody08')
      : await runAuditWorker(await readWorkerInput());
    process.stdout.write(auditBytes(result)); if (a.mode !== 'PREPARE' && result.status === 'HOLD') process.exitCode = 1;
  } catch { process.stdout.write('{"status":"HOLD","reason":"MINIMUM_AUDIT_AUTHORITY_OR_REQUIRED_FACT_UNVERIFIED","originalStatus":"HOLD","originalTimeliness":"LATE","standingGateCleared":false,"certified":false}\n'); process.exitCode = 1; }
}
