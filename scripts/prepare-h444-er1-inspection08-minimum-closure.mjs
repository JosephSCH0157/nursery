// Public source preparation ONLY. No private reader, boot query or OS dispatch.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// The old proposal and its proof inputs remain historical evidence only.
export function prepareMinimumClosure() { throw Error('SUPERSEDED_MINIMUM_CLOSURE_V1'); }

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
