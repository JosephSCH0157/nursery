// Native phase negatives through an already reviewed synthetic-target adapter.
// No process, filesystem, credential, authentic evidence or network access.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {RECOVERY_PRIVATE_RELATIONS,NATIVE_FINANCIAL_FINGERPRINT_SQL} from './h444-er1-native-cases.mjs';

const lit=value=>"'"+String(value).replaceAll("'","''")+"'";
const parse=value=>JSON.parse(String(value).trim().split(/\r?\n/).at(-1));
const scalar=value=>String(value).trim().split(/\r?\n/).at(-1);
const uuid=(value,name)=>assert.match(value??'',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,name);
const derived=(run,label)=>{const h=createHash('sha256').update('SYNTHETIC-PHASE-NEGATIVE:'+run+':'+label).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;};
const transaction=text=>`begin;${text};set constraints all immediate;rollback;`;
export const NATIVE_PHASE_LEDGER_FINGERPRINT_SQL=`with ledger_rows as(
${RECOVERY_PRIVATE_RELATIONS.map(name=>`select ${lit(name+'|')}||to_jsonb(r)::text value from tongs.${name} r`).join('\nunion all\n')}
) select encode(extensions.digest(convert_to(coalesce(string_agg(value,E'\\n' order by value),''),'UTF8'),'sha256'),'hex') from ledger_rows;`;

/** Prepared invocation belongs immediately AFTER all 475 closed intents and
 * BEFORE journal/attempt creation. Sealed invocation cannot substitute for that
 * exact commitment test. Each expected failure rolls its own transaction back. */
export async function runNativePhaseNegatives({sql,context,phase,guard=()=>{}}){
  assert.equal(typeof sql,'function','reviewed_native_SQL_adapter_required');
  assert.equal(typeof guard,'function');assert.equal(context?.fixtureOnly,true,'synthetic_phase_context_required');
  assert.equal(context.candidate,'2205f33d080581bea019728b64e63358b2a769f3','approved_phase_candidate');
  assert.ok(['prepared','sealed'].includes(phase),'reviewed_native_phase');
  for(const field of ['runId','snapshotId','actorId','newOperationId'])uuid(context[field],field);
  assert.match(context.postgresSystemId??'',/^[0-9]{1,20}$/,'observed_phase_target');
  const call=async text=>{guard();const result=await sql(text,'postgres');guard();return result;};
  const outcomes=[];
  const reject=async(id,text,state)=>{
    try{await call(text);}catch(error){assert.equal(error?.sqlState,state,id+'_unexpected_SQLSTATE');outcomes.push({id,sqlState:state,observed:true});return;}
    throw new Error(id+'_native_rejection_missing');
  };
  const actual=parse(await call(`select jsonb_build_object('systemId',(select system_identifier::text from pg_control_system()),'lineage',(select lineage from forge_meta.database_lineage where singleton),'head',(select max(version) from supabase_migrations.schema_migrations),'count',(select count(*) from supabase_migrations.schema_migrations),'origin',current_setting('session_replication_role'),'runBound',tongs._storage_recovery_run_bound(${lit(context.runId)}),'snapshot',(select snapshot_id from tongs.storage_recovery_runs where run_id=${lit(context.runId)}));`));
  assert.equal(actual.systemId,context.postgresSystemId);assert.equal(actual.lineage,'baseline-v1');assert.equal(actual.head,'20261211234322');assert.equal(actual.count,55);assert.equal(actual.origin,'origin');assert.equal(actual.runBound,true);assert.equal(actual.snapshot,context.snapshotId);
  const ledgerBefore=scalar(await call(NATIVE_PHASE_LEDGER_FINGERPRINT_SQL));
  const financialBefore=scalar(await call(NATIVE_FINANCIAL_FINGERPRINT_SQL));
  const names=RECOVERY_PRIVATE_RELATIONS.map(lit).join(',');
  const acl=parse(await call(`select jsonb_build_object('relations',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='tongs' and c.relname=any(array[${names}]) and c.relrowsecurity and c.relforcerowsecurity and pg_get_userbyid(c.relowner)='postgres'),'ordinaryPrivilege',exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join(values('anon'),('authenticated'),('service_role')) role(name) where n.nspname='tongs' and c.relname=any(array[${names}]) and has_table_privilege(role.name::name,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),'ordinaryFunction',exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join(values('anon'),('authenticated'),('service_role')) role(name) where n.nspname='tongs' and p.proname like '%storage_recovery%' and has_function_privilege(role.name::name,p.oid,'EXECUTE')));`));
  assert.equal(acl.relations,RECOVERY_PRIVATE_RELATIONS.length,'private_forced_RLS_owner');assert.equal(acl.ordinaryPrivilege,false,'ordinary_private_table_privilege');assert.equal(acl.ordinaryFunction,false,'ordinary_private_function_execution');
  outcomes.push({id:'all-private-relations-and-functions-ACL',observed:true,relations:acl.relations});
  await reject('snapshot-row-immutable',transaction(`update tongs.storage_recovery_snapshots set source_snapshot_ref=source_snapshot_ref where snapshot_id=${lit(context.snapshotId)}`),'42501');
  // Whole FK closure, without CASCADE. A canonical BEFORE TRUNCATE immutable
  // trigger must reject; FK dependency errors do not count as evidence.
  await reject('private-ledger-TRUNCATE-immutable',transaction('truncate '+RECOVERY_PRIVATE_RELATIONS.map(name=>'tongs.'+name).join(',')),'42501');
  for(const role of ['anon','authenticated','service_role'])await reject('private-evidence-write-denied-'+role,transaction(`set local role ${role};set local request.jwt.claims=${lit(JSON.stringify({role,sub:context.actorId}))};update tongs.storage_recovery_snapshots set source_snapshot_ref='SYNTHETIC-forgery' where snapshot_id=${lit(context.snapshotId)}`),'42501');
  const unbound=derived(context.runId,'unbound-run'),wrongTarget=derived(context.runId,'unbound-target');
  await reject('wrong-target-binding-rejected',transaction(`insert into tongs.storage_recovery_runs select (jsonb_populate_record(null::tongs.storage_recovery_runs,to_jsonb(r)||jsonb_build_object('run_id',${lit(unbound)},'target_id',${lit(wrongTarget)},'target_binding_sha256',repeat('0',64)))).* from tongs.storage_recovery_runs r where run_id=${lit(context.runId)};insert into tongs.storage_recovery_run_phases(run_id,phase,receipt_sha256) values(${lit(unbound)},'prepared',repeat('a',64))`),'42501');
  if(phase==='prepared'){
    const preparation=parse(await call(`select jsonb_build_object('phaseCount',(select count(*) from tongs.storage_recovery_run_phases where run_id=${lit(context.runId)}),'onlyPrepared',(select bool_and(phase='prepared') from tongs.storage_recovery_run_phases where run_id=${lit(context.runId)}),'attempts',(select count(*) from tongs.storage_recovery_attempts where run_id=${lit(context.runId)}),'intents',count(*),'bytes',sum(expected_bytes),'digest',encode(extensions.digest(convert_to(jsonb_agg(to_jsonb(i) order by intent_id)::text,'UTF8'),'sha256'),'hex')) from tongs.storage_recovery_candidate_intents i where run_id=${lit(context.runId)};`));
    assert.equal(preparation.phaseCount,1);assert.equal(preparation.onlyPrepared,true);assert.equal(preparation.attempts,0);assert.equal(preparation.intents,475);assert.equal(preparation.bytes,447475);assert.match(preparation.digest,/^[a-f0-9]{64}$/);assert.notEqual(preparation.digest,'0'.repeat(64));
    await reject('prepared-phase-skip-rejected',transaction(`insert into tongs.storage_recovery_run_phases(run_id,phase,receipt_sha256) values(${lit(context.runId)},'verified',repeat('a',64))`),'23514');
    await reject('prepared-closed-intent-digest-rejected',transaction(`insert into tongs.storage_recovery_attempts(run_id,attempt_id,closed_intent_inventory_sha256,independently_reviewed_attempt_journal_sha256) values(${lit(context.runId)},${lit(context.newOperationId)},repeat('0',64),repeat('a',64))`),'23514');
    await reject('placement-before-journal-rejected',transaction(`insert into tongs.storage_recovery_run_phases(run_id,phase,receipt_sha256) values(${lit(context.runId)},'placement-open',repeat('a',64))`),'42501');
  }else{
    const sealCount=Number(scalar(await call(`select count(*) from tongs.storage_recovery_seals where run_id=${lit(context.runId)};`)));assert.equal(sealCount,1,'synthetic_seal_fixture_missing');
    await reject('sealed-intent-edit-rejected',transaction(`update tongs.storage_recovery_candidate_intents set expected_bytes=expected_bytes+1 where run_id=${lit(context.runId)}`),'42501');
    await reject('sealed-attempt-write-rejected',transaction(`insert into tongs.storage_recovery_attempts(run_id,attempt_id,closed_intent_inventory_sha256,independently_reviewed_attempt_journal_sha256) values(${lit(context.runId)},${lit(context.newOperationId)},repeat('0',64),repeat('a',64))`),'42501');
  }
  assert.equal(scalar(await call(NATIVE_PHASE_LEDGER_FINGERPRINT_SQL)),ledgerBefore,'negative_cases_mutated_private_ledger');
  assert.equal(scalar(await call(NATIVE_FINANCIAL_FINGERPRINT_SQL)),financialBefore,'negative_cases_mutated_financial_authority');
  return {schema:'forge.h444-er1-native-phase-negatives.v1',status:'SYNTHETIC_OBSERVED',phase,outcomes,privateLedgerUnchanged:true,financialUnchanged:true,fixtureOnly:true,authenticRestoration:false,certified:false};
}
