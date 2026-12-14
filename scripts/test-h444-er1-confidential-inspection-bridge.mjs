// Path/early-gate tests only. No accepted files, helper processes or writes.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {validateConfidentialInspectionPath,validateConfidentialInspectionProgramPath,loadConfidentialInspectionBridge} from './lib/h444-er1-confidential-inspection-bridge.mjs';
const base='D:\\nursery\\nursery\\.git\\forge-private-evidence\\';
test('private metadata and output paths are exact current H444 evidence, with no traversal or remote path',()=>{
  assert.equal(validateConfidentialInspectionPath(base+'h444-er1-inspection-unit\\risk-renewal.json','record'),base+'h444-er1-inspection-unit\\risk-renewal.json');
  for(const p of ['\\\\remote\\secret.json','C:\\other\\risk.json',base+'h444-er1-unit\\..\\other.json',base+'old-acquisition\\source-data.json',base+'h444-er1-unit\\source.h444enc'])assert.throws(()=>validateConfidentialInspectionPath(p,'record'));
});
test('only accepted attempt02 envelope and explicitly reviewed public program/resources are readable',()=>{
  const cipher=base+'h444-acquisition\\managed-owner-supervised-7b72ae06-attempt-02\\evidence.h444enc';
  assert.equal(validateConfidentialInspectionPath(cipher,'cipher'),cipher);
  assert.throws(()=>validateConfidentialInspectionPath(cipher.replace('attempt-02','attempt-03'),'cipher'));
  assert.match(validateConfidentialInspectionProgramPath('scripts/lib/storage-h444-output.mjs'),/storage-h444-output[.]mjs$/);
  assert.match(validateConfidentialInspectionProgramPath('node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js'),/typescript[.]js$/);
  for(const p of ['.env','.git/forge-private-evidence/private.json','docs/anything.json','scripts/lib/../../secret.mjs','C:/secret.mjs',
    'node_modules/typescript/lib/typescript.js','node_modules/typescript/package.json'])assert.throws(()=>validateConfidentialInspectionProgramPath(p));
});
test('unassigned Job or wrong binding fails before any real file is opened',async()=>{
  await assert.rejects(loadConfidentialInspectionBridge({schema:'forge.h444-er1-inspection-worker-payload.v1',sourceRoot:'D:\\nursery\\nursery'},{}));
});
test('actual bridge uses no-overwrite fsynced journals, actual helper checks and lazy cipher read',()=>{
  const s=readFileSync('scripts/lib/h444-er1-confidential-inspection-bridge.mjs','utf8');
  assert.match(s,/await open\(file,'wx',0o600\)/);assert.match(s,/await handle.sync\(\)/);
  assert.match(s,/await verifyConfidentialProgramClosure/);assert.match(s,/await observeConfidentialWindowsIdentity/);assert.match(s,/await verifyConfidentialFileAcl/);
  assert.match(s,/const readAcceptedCiphertext=async/);assert.doesNotMatch(s,/\b(?:mkdir|unlink|rm|decryptExportBundle|fetch|process\.exit)\s*\(/);
  assert.match(s,/p\.path===TYPESCRIPT_TOOL\?16\*1024\*1024:2\*1024\*1024/);assert.match(s,/total<=32\*1024\*1024/);
  assert.match(s,/files\.accountContextSha256,payload\.expected\.accountContextSha256/);
});
