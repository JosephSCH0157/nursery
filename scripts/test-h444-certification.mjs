import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {administrativeBytes as raw, administrativeSha256 as digest, parseAdministrativeBytes,
  H444_ADMIN_CUSTODY_CAP} from './lib/h444-er1-administrative-closure.mjs';
import {checkProposedWindow, verifyCertification} from './prepare-h444-certification.mjs';
import {prepareMinimumClosure} from './prepare-h444-er1-inspection08-minimum-closure.mjs';
import {prepareMinimumAudit} from './prepare-h444-er1-inspection08-minimum-audit.mjs';
import {collectMinimumAudit, runAuditWorker, runAuditChild} from './lib/h444-er1-inspection08-minimum-audit.mjs';
import {verifyInspection09PreByteControls} from './lib/h444-er1-inspection09-authority.mjs';
import {administrativeFixture, rebindAdministrativeFixture} from './fixtures/h444-er1-administrative-closure-fixture.mjs';
import {recordAdministrativeInput} from './record-h444-er1-administrative-closure.mjs';
import {Readable} from 'node:stream';

const cli = 'scripts/prepare-h444-certification.mjs';
function run(args, input, status = 0) {
  const r = spawnSync(process.execPath,args,{input: input ?? Buffer.alloc(0),timeout: 20000,windowsHide: true});
  assert.ifError(r.error);
  assert.equal(r.status,status,r.stderr.toString()+r.stdout.toString().slice(0,180));
  return r.stdout;
}
const prepare = lane => run([cli,'--prepare',lane]);
for (const lane of ['linux','custody08','inspection09']) {
  test(lane + ' round trips through canonical CLI only', () => {
    const bytes = prepare(lane);
    const draft = parseAdministrativeBytes(bytes);
    assert.deepEqual(run([cli,'--verify',lane],bytes),bytes);
    assert.equal(draft.authorityIssued,false);
    assert.equal(draft.window,null);
    assert.equal(draft.certified,false);
    assert.doesNotMatch(bytes.toString(),/2026-12-20T(18:00:00|20:50:28|21:50:28)|2026-12-21T01:23:21/);
    if (lane === 'linux') {
      assert.equal(draft.status,'GENERATED_ONLY');
      const sql = draft.bindings.filter(x=>x.path.includes('/migrations/') && x.path.split('/').pop().slice(0,14)>='20261021000000');
      assert.equal(sql.filter(x=>x.path.split('/').pop().slice(0,14)<=draft.acceptanceSemantics.head).length,55);
      assert.equal(draft.acceptanceSemantics.migrationCount,55);
      assert.deepEqual(sql.slice(55).map(x=>x.path),[
        'supabase/migrations/20261229180953_hammer_retained_take_selection.sql',
        'supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql',
        'supabase/migrations/20261230022736_canonical_platform_owner_entitlements.sql',
      ]);
      assert.ok(draft.bindings.some(x=>x.path.endsWith('/forge-catalog-production-normalization.mjs')));
      assert.equal(draft.safeguards.databaseLimitsMiBAndCpu.db.memory,2560);
      assert.doesNotMatch(bytes.toString(),/windows|powershell|console|ownedprogramactors|inspection0[89]|custody08|DPAPI/i);
    } else {
      assert.equal(draft.status,'HOLD');
      assert.equal(draft.acceptanceSemantics.currentCessation,'CLOSURE_UNVERIFIED');
      assert.equal(draft.acceptanceSemantics.originalJobZeroVerified,null);
      assert.equal(draft.authorityContract.deadlines.retentionNotAfter,H444_ADMIN_CUSTODY_CAP);
    }
    draft.administrativeReviewDeadline = '2026-12-20T18:00:00Z';
    run([cli,'--verify',lane],raw(draft),1);
  });
}
test('old commands route to the current lanes, old assembly and live modes cannot run',async () => {
  const bytes = prepare('custody08');
  for (const name of ['08-minimum-audit','08-minimum-closure','09']) {
    const r = run(['scripts/prepare-h444-er1-inspection'+name+'.mjs','--prepare']);
    assert.deepEqual(r, name === '09' ? prepare('inspection09') : bytes);
  }
  assert.throws(()=>prepareMinimumClosure(),/SUPERSEDED/);
  assert.throws(()=>prepareMinimumAudit(),/SUPERSEDED/);
  await assert.rejects(collectMinimumAudit(),/RETIRED/);
  await assert.rejects(runAuditWorker({generatedOnly:false}),/RETIRED/);
  await assert.rejects(runAuditChild('NODE',{generatedOnly:false}),/RETIRED/);
  await assert.rejects(verifyInspection09PreByteControls({},'creator'),/SUPERSEDED/);
  run([cli,'--execute','custody08'],undefined,1);
  const historical = readFileSync(new URL('../docs/database/proposals/h444-er1-inspection09-one-shot-package.json',import.meta.url));
  run([cli,'--verify','inspection09'],historical,1);
});
test('edited launcher, closure, lane and fabricated grant cannot pass regeneration',async () => {
  const draft = JSON.parse(prepare('custody08'));
  assert.equal(draft.safeguards.maximumOwnedProgramActors,2);
  assert.equal(draft.safeguards.maximumConsoleHosts,0);
  for (const mutate of [
    d=>d.safeguards.maximumOwnedProgramActors++, d=>d.safeguards.maximumConsoleHosts++,
    d=>d.acceptanceSemantics.standingGateCleared=true, d=>d.grant={}, d=>d.lane='linux',
    d=>d.bindings.pop(),d=>d.safeguards.maximumCollections++,
  ]) {
    const v = structuredClone(draft); mutate(v);
    await assert.rejects(verifyCertification('custody08',raw(v)));
  }
});
for (const lane of ['custody08','inspection09']) {
  test(lane+' time checks preserve operational bounds, distinguish authority and reject expiry',async () => {
    const bytes = prepare(lane);
    const start = '2026-12-20T19:00:00Z';
    const p = {notBefore:start,workEndsAt:'2026-12-20T19:25:00Z',cleanupEndsAt:'2026-12-20T19:30:00Z',
      metadataNotAfter:'2026-12-20T20:00:00Z',privatePublicationNotAfter:H444_ADMIN_CUSTODY_CAP};
    if (lane === 'inspection09') p.confidentialAccessNotAfter = p.cleanupEndsAt;
    const check = (changes,at=start) => checkProposedWindow(lane,bytes,{...p,...changes},at);
    const result = await check({});
    assert.equal(result.reviewDeadline,null);
    assert.equal(result.authorityIssued,false);
    await assert.rejects(check({},p.workEndsAt),/EXPIRED/);
    const expired = Object.fromEntries(Object.entries(p).map(([k,v])=>[k,v.replace('2026-', '2000-')]));
    run([cli,'--check-bounds',lane],raw({draft:JSON.parse(bytes),proposal:expired}),1);
    await assert.rejects(check({privatePublicationNotAfter:'2026-12-21T02:23:21.036584401Z'}));
    await assert.rejects(check({cleanupEndsAt:'2026-12-20T19:30:00.000000001Z'}));
    await assert.rejects(check({metadataNotAfter:start}));
    await assert.rejects(check({confidentialAccessNotAfter:start}));
    await assert.rejects(check({reviewEndsAt:start}));
  });
}
test('recording supplied control evidence later cannot reopen authority or resolve a missing close',async () => {
  const f = administrativeFixture({late:true,noJob:true});
  const clock = ()=>'2026-12-22T12:00:00Z';
  async function record() {
    const {at,recordedAt,...options} = f.options;
    const stream = Readable.from([Buffer.from(JSON.stringify({...options,bundle:f.bundle,historicalTerminalSha256:null})+'\n')]);
    const v = await recordAdministrativeInput(stream,{clock});
    assert.equal(v.record.recordedAt,clock());
    assert.equal(v.record.recordingAuthorityValid,false);
    assert.equal(v.record.nextReservationAuthorized,false);
    assert.equal(v.authorityRenewed,false);
    return v.record;
  }
  assert.equal((await record()).state,'LATE_ADMINISTRATIVE_VERIFIED');
  f.bundle.observation.termination.ownedProcessesClosed = false;
  rebindAdministrativeFixture(f);
  assert.equal((await record()).state,'CLOSURE_UNVERIFIED');
});
test('reviewed binding-only correction vs changed scope through CLI',()=>{
  const current = JSON.parse(prepare('custody08'));
  const previous = structuredClone(current);
  previous.bindings[0].blob = 'a'.repeat(40);
  previous.bindingsSha256 = digest(previous.bindings);
  const review = {reviewAgent:'/root/final_stage_review',previousBindingsSha256:previous.bindingsSha256,
    replacementBindingsSha256:current.bindingsSha256,reviewedAt:'2020-01-01T00:00:00Z',
    verdict:'REVIEWED_EQUIVALENT_TECHNICAL_CORRECTION'};
  const assess = () => JSON.parse(run([cli,'--assess-replacement','custody08',digest(previous)],raw({previous,current,review})));
  assert.equal(assess().ownerDecisionRequired,false);
  assert.equal(assess().authenticDispatchAuthorized,false);
  review.verdict='PENDING';
  assert.equal(assess().technicalHold,true);
  previous.safeguards.maximumCollections++;
  assert.equal(assess().ownerDecisionRequired,true);
});
