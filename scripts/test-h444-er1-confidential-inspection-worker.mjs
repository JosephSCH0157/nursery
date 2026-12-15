// No accepted input or cryptographic API invocation. Early gates only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runConfidentialInspectionWorker} from './lib/h444-er1-confidential-inspection-worker.mjs';
test('real cipher worker rejects synthetic relabeling and missing job assignment before crypto',async()=>{
  for(const [payload,context]of [[{input:{request:{evidenceKind:'synthetic-offline'}}},{}],[{input:{request:{evidenceKind:'accepted-read-only'}}},{}]]){
    const result=await runConfidentialInspectionWorker(payload,context);
    assert.equal(result.status,'HOLD');assert.equal(result.certified,false);assert.equal(result.automaticRetries,0);
  }
});
test('worker calls only existing envelope/publisher APIs and never publishes plaintext diagnostics',()=>{
  const s=readFileSync('scripts/lib/h444-er1-confidential-inspection-worker.mjs','utf8');
  assert.match(s,/authenticateEnvelope:decryptExportBundle,clearEnvelope:clearExportBundle/);
  assert.match(s,/return createEncryptedInventoryPublication/);assert.match(s,/await verifyOutputDirectory/);
  assert.doesNotMatch(s,/\b(?:createCipheriv|createDecipheriv|spawn|fetch|writeFile|readFile|console\.log|process\.exit)\s*\(/);
  assert.doesNotMatch(s,/plaintextSha256\s*:/);assert.match(s,/\.\.\.bridge.adapters/);
});
