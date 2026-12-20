import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {prepareCurrentTail} from './prepare-current-tail-certification.mjs';
test('current-tail preparation distinguishes H444 continuation from backdated legacy450 adoption',()=>{
  const p=prepareCurrentTail();
  assert.equal(p.target.historicalCount,468);assert.equal(p.target.baselineCount,55);assert.equal(p.target.head,'20261211234322');
  assert.equal(p.connected,false);assert.equal(p.executionAuthorized,false);assert.equal(p.certified,false);
  assert.equal(p.historical.plannedMissing.length,24);
  assert.equal(p.historical.backdatedRelativeToReferenceHead.length,0);
  assert.equal(p.legacy450.additionalFiles.length,18);
  assert.deepEqual(p.legacy450.backdatedRelativeToLegacyHead.map(m=>m.version),['20261206050000']);
  assert.equal(p.historical.membershipBasis,'FROZEN_H444_REFERENCE_NOT_AN_AUTHENTIC_SOURCE_OBSERVATION');
  assert.equal(p.baseline.migrations.length,55);
  assert.equal(new Set(p.baseline.migrations.map(m=>m.version)).size,55);
  assert(p.baseline.migrations.every(m=>/^[a-f0-9]{64}$/.test(m.sha256)));
  assert.match(p.historical.execution,/HOLD/);assert.equal(p.frozenExecutionScopesUnchanged,true);
  assert.equal(p.configuration.length,2);
  const recovery=p.requiredEvidence.find(x=>x.includes('generation-translation'));
  assert.match(recovery,/separately approved H444-ER-1/);
  assert.match(recovery,/all six controls proven for the actual source and target/);
});
test('no credential, target, authorization or upgrade argument can turn preparation into execution',()=>{
  for(const flag of ['--connection-file','--action','--authorization','--upgrade']){
    const r=spawnSync(process.execPath,['scripts/prepare-current-tail-certification.mjs',flag,'inert'],{encoding:'utf8',timeout:5000});
    assert.notEqual(r.status,0);assert.match(r.stderr,/accepts no target, credentials, approvals or execution flags/);
  }
});
