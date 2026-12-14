import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {H444_HOST_RESERVE_BYTES,validateH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';
const now=Date.parse('2026-12-14T06:20:00.000Z');
const observation=()=>({schema:'forge.h444-er1-windows-host-headroom.v1',source:'node:os.freemem/totalmem',platform:'win32',
  observedAt:new Date(now).toISOString(),availableBytes:H444_HOST_RESERVE_BYTES,totalBytes:32*1024**3,reserveBytes:H444_HOST_RESERVE_BYTES});
test('the fixed two-GiB host reserve admits its exact boundary without granting runtime authority',()=>{
  assert.equal(validateH444HostHeadroom(observation(),now).hostReserveVerified,true);
  assert.throws(()=>validateH444HostHeadroom({...observation(),availableBytes:H444_HOST_RESERVE_BYTES-1},now),/below_2GiB/);
  assert.throws(()=>validateH444HostHeadroom({...observation(),availableBytes:107364*1024},now),/below_2GiB/);
});
test('guest, stale, future, malformed or lowered-reserve evidence cannot substitute for host capacity',()=>{
  for(const patch of [{platform:'linux'},{source:'guest-MemAvailable'},{observedAt:new Date(now-30001).toISOString()},
    {observedAt:new Date(now+1).toISOString()},{observedAt:'invalid'},{availableBytes:NaN},{availableBytes:-1},
    {availableBytes:33*1024**3},{totalBytes:0},{reserveBytes:1024**3}])
    assert.throws(()=>validateH444HostHeadroom({...observation(),...patch},now));
});
test('host checks precede public archive work and are refreshed before resource creation',()=>{
  const source=readFileSync('scripts/run-h444-er1-native-proof.mjs','utf8');
  assert.ok(source.indexOf('const initialHostHeadroom=requireH444HostHeadroom()')<source.indexOf('const cliArchive = readFileSync'));
  assert.ok(source.indexOf('const precreationHostHeadroom=requireH444HostHeadroom()')<source.indexOf('const start = new Date()'));
  assert.ok(source.includes('function create(kind, anchorId) {\n    guard();\n    const hostHeadroom=requireH444HostHeadroom();'));
});
