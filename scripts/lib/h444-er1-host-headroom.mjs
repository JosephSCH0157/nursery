// Observe the Windows host itself. Linux guest MemAvailable cannot prove that
// the host retains the owner-required reserve. No allocation/remediation here.
import assert from 'node:assert/strict';
import {freemem,totalmem} from 'node:os';

export const H444_HOST_RESERVE_BYTES=2048*1024**2;
export const H444_HOST_OBSERVATION_MAX_AGE_MS=30000;

export function observeH444HostHeadroom(){
  return {schema:'forge.h444-er1-windows-host-headroom.v1',source:'node:os.freemem/totalmem',
    platform:process.platform,observedAt:new Date().toISOString(),availableBytes:freemem(),totalBytes:totalmem(),
    reserveBytes:H444_HOST_RESERVE_BYTES};
}

export function validateH444HostHeadroom(value,now=Date.now()){
  assert.equal(value?.schema,'forge.h444-er1-windows-host-headroom.v1');
  assert.equal(value.source,'node:os.freemem/totalmem');assert.equal(value.platform,'win32','Windows_host_observation_required');
  assert.equal(value.reserveBytes,H444_HOST_RESERVE_BYTES,'fixed_owner_host_reserve');
  assert.ok(Number.isSafeInteger(value.totalBytes)&&value.totalBytes>0,'valid_host_total_memory');
  assert.ok(Number.isSafeInteger(value.availableBytes)&&value.availableBytes>=0&&value.availableBytes<=value.totalBytes,'valid_host_available_memory');
  const at=Date.parse(value.observedAt);
  assert.ok(Number.isFinite(at)&&new Date(at).toISOString()===value.observedAt,'explicit_UTC_host_observation');
  assert.ok(Number.isFinite(now)&&now>=at&&now-at<=H444_HOST_OBSERVATION_MAX_AGE_MS,'fresh_host_headroom_required');
  assert.ok(value.availableBytes>=H444_HOST_RESERVE_BYTES,'HOLD_Windows_host_below_2GiB_reserve');
  return {hostReserveVerified:true,reserveBytes:H444_HOST_RESERVE_BYTES,availableBytes:value.availableBytes,observedAt:value.observedAt};
}

export function requireH444HostHeadroom(){
  const observation=observeH444HostHeadroom();validateH444HostHeadroom(observation);return observation;
}
