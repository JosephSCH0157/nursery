import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runNativePhaseNegatives,NATIVE_PHASE_LEDGER_FINGERPRINT_SQL} from './lib/h444-er1-native-phase-negatives.mjs';
import {NATIVE_FINANCIAL_FINGERPRINT_SQL} from './lib/h444-er1-native-cases.mjs';

const run='ee444111-1111-4111-8111-111111111111',snapshot='ee444222-2222-4222-8222-222222222222';
const context=()=>({fixtureOnly:true,candidate:'2205f33d080581bea019728b64e63358b2a769f3',runId:run,snapshotId:snapshot,
  actorId:'ee444333-3333-4333-8333-333333333333',newOperationId:'ee444444-4444-4444-8444-444444444444',postgresSystemId:'123456'});
function fixture(phase='prepared'){
  const calls=[];
  const sql=async text=>{
    calls.push(text);
    if(text.includes("jsonb_build_object('systemId'"))return JSON.stringify({systemId:'123456',lineage:'baseline-v1',head:'20261211234322',count:55,origin:'origin',runBound:true,snapshot});
    if([NATIVE_PHASE_LEDGER_FINGERPRINT_SQL,NATIVE_FINANCIAL_FINGERPRINT_SQL].includes(text))return 'a'.repeat(64);
    if(text.includes("jsonb_build_object('relations'"))return JSON.stringify({relations:12,ordinaryPrivilege:false,ordinaryFunction:false});
    if(text.includes("jsonb_build_object('phaseCount'"))return JSON.stringify({phaseCount:1,onlyPrepared:true,attempts:0,intents:475,bytes:447475,digest:'b'.repeat(64)});
    if(text.startsWith('select count(*) from tongs.storage_recovery_seals'))return '1';
    if(text.startsWith('begin;')){
      const state=phase==='prepared'&&(text.includes("'verified',repeat")||text.includes('insert into tongs.storage_recovery_attempts('))?'23514':'42501';
      throw Object.assign(new Error('UNIT_EXPECTED_REJECTION'),{sqlState:state});
    }
    throw new Error('UNIT_UNEXPECTED_SQL');
  };
  return {calls,sql};
}

test('phase helper is adapter-only and rejects authentic or unapproved contexts before dispatch',async()=>{
  const source=readFileSync('scripts/lib/h444-er1-native-phase-negatives.mjs','utf8');
  assert.doesNotMatch(source,/from ['"]node:(?:fs|child_process|http|https|net)['"]|\b(?:fetch|spawn|readFile|writeFile|decrypt)\s*\(/);
  for(const change of [{fixtureOnly:false},{candidate:'0'.repeat(40)},{runId:"';drop all"},{postgresSystemId:'not-observed'}]){
    const f=fixture();await assert.rejects(runNativePhaseNegatives({sql:f.sql,context:{...context(),...change},phase:'prepared'}));assert.equal(f.calls.length,0);
  }
});

test('prepared tests actually target exact phase-skip and complete-inventory digest before journal',async()=>{
  const f=fixture(),result=await runNativePhaseNegatives({sql:f.sql,context:context(),phase:'prepared'});
  assert.equal(result.status,'SYNTHETIC_OBSERVED');assert.equal(result.certified,false);assert.equal(result.authenticRestoration,false);
  for(const id of ['prepared-phase-skip-rejected','prepared-closed-intent-digest-rejected','placement-before-journal-rejected'])assert.ok(result.outcomes.some(row=>row.id===id&&row.observed));
  assert.equal(result.privateLedgerUnchanged,true);assert.equal(result.financialUnchanged,true);
  assert.ok(f.calls.some(sql=>sql.includes('jsonb_populate_record')&&sql.includes('target_id')));
  for(const sql of f.calls.filter(sql=>sql.startsWith('begin;')))assert.match(sql,/rollback;$/);
  assert.doesNotMatch(f.calls.join('\n'),/\btruncate[^;]*cascade|set\s+(?:local\s+)?session_replication_role|disable trigger|insert into supabase_migrations|insert into forge_meta/i);
});

test('sealed cases do not claim the prepared digest comparator was exercised',async()=>{
  const f=fixture('sealed'),result=await runNativePhaseNegatives({sql:f.sql,context:context(),phase:'sealed'});
  assert.ok(result.outcomes.some(row=>row.id==='sealed-intent-edit-rejected'));
  assert.ok(result.outcomes.some(row=>row.id==='private-ledger-TRUNCATE-immutable'));
  assert.ok(!result.outcomes.some(row=>row.id.startsWith('prepared-')));
});

test('native SQLSTATE mismatch and missing rejection are hard failures',async()=>{
  for(const mode of ['wrong-code','no-error']){
    const f=fixture(),sql=async text=>text.startsWith('begin;')?(mode==='wrong-code'?Promise.reject(Object.assign(new Error('UNIT_WRONG'),{sqlState:'23503'})):''):f.sql(text);
    await assert.rejects(runNativePhaseNegatives({sql,context:context(),phase:'prepared'}),mode==='wrong-code'?/unexpected_SQLSTATE/:/rejection_missing/);
  }
});

test('prepared commitment requires complete475/447475 inventory and exact observed target',async()=>{
  for(const bad of ['target','inventory']){
    const f=fixture(),sql=async text=>{
      const raw=await f.sql(text);
      if(bad==='target'&&text.includes("jsonb_build_object('systemId'"))return JSON.stringify({...JSON.parse(raw),systemId:'999'});
      if(bad==='inventory'&&text.includes("jsonb_build_object('phaseCount'"))return JSON.stringify({...JSON.parse(raw),intents:474});
      return raw;
    };
    await assert.rejects(runNativePhaseNegatives({sql,context:context(),phase:'prepared'}));
  }
});
