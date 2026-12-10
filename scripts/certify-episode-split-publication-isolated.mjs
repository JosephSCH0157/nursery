import { spawnSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import assert from 'node:assert/strict';

// Same schema-only adapter contract as certify-script-publication-isolated.mjs.
// Never reads hosted data or changes the source database. Not historical equivalence.
const container = process.env.SUPABASE_DB_CONTAINER;
assert.match(container ?? '', /^supabase_db_forge-/);
const database = `forge_recovery_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const run = (args, input) => {
  const r = spawnSync('docker', args, { input, encoding: 'utf8', maxBuffer: 100 * 1024 * 1024 });
  if (r.status !== 0) throw Error(r.stderr || r.stdout);
  return r.stdout;
};
const info = JSON.parse(run(['inspect', container]))[0];
assert.ok(info.Config.Labels['com.supabase.cli.project']);
const source = q => run(['exec', container, 'psql', '-X', '-qAt', '-U', 'postgres', '-d', 'postgres', '-c', q]).trim();
const lineage = source('select lineage from forge_meta.database_lineage');
assert.equal(lineage, 'baseline-v1');
const sourceHead = source('select max(version) from supabase_migrations.schema_migrations');
assert.equal(sourceHead, '20261104071802');
const args = ['exec', '-i', container, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', database];
const sql = q => run(args, q);
const quote = s => `'${String(s).replaceAll("'", "''")}'`;
const hash = s => createHash('sha256').update(s).digest('hex');
const parse = s => JSON.parse(s.trim().split('\n').at(-1));
const owner = randomUUID(), workspace = randomUUID(), project = randomUUID(), org = randomUUID();
const textA = 'Synthetic original script.\n', textB = 'Synthetic split script.\n';
const ha = hash(textA), hb = hash(textB), hc = hash('{}');
const service = q => `set role service_role;set request.jwt.claims='{"role":"service_role"}';${q}`;
const authenticated = q => `set role authenticated;set request.jwt.claims='{"role":"authenticated","sub":"${owner}"}';${q}`;
const call = (m, key, actor = owner, suppliedHash) => {
  const j = `${quote(JSON.stringify(m))}::jsonb`;
  return `select tongs.apply_episode_split_recovery(${j},${suppliedHash ? quote(suppliedHash) : `tongs.episode_split_recovery_manifest_hash(${j})`},${quote(key)},'${actor}')::text;`;
};
const command = (m, action, id, next = ha) => `select tongs.script_publication_command('${action}','${owner}','${workspace}','${m.source_workpiece_id}','${id}',1,'${hb}','${next}',${Buffer.byteLength(textA)})::text;`;
const cases = [];
function seed() {
  const sourceWp = randomUUID(), destinationWp = randomUUID(), approvalA = randomUUID(), approvalB = randomUUID();
  const sourceOp = randomUUID(), destinationOp = randomUUID();
  sql(`insert into tongs.episodes(id,workspace_id,label) values('${sourceWp}','${workspace}','Synthetic recovery');
    insert into tongs.barstock_project_episode_links(id,workspace_id,project_id,workpiece_id,creation_operation_key,created_by)
    values('${randomUUID()}','${workspace}','${project}','${sourceWp}','${randomUUID()}','${owner}');
    insert into tongs.workpiece_files(workpiece_id,path,file_type,content_type,bytes,hash_value,storage_key,written_by_tool,written_by_tool_version,written_by_lane)
    values('${sourceWp}','script/script.md','script','text/markdown',${Buffer.byteLength(textB)},'${hb}','workpieces/${sourceWp}/script/script.md','fixture','1','fixture'),
    ('${sourceWp}','hearth/chat.v1.json','json','application/json',2,'${hc}','workpieces/${sourceWp}/hearth/chat.v1.json','fixture','1','fixture');`);
  for (const [id, rev, text, h] of [[approvalA, 1, textA, ha], [approvalB, 2, textB, hb]]) {
    sql(`insert into tongs.script_approval_revisions(id,workspace_id,workpiece_id,approval_revision,source_file_path,source_file_revision,script_content_hash,semantic_state_hash,immutable_revision_hash,script_text,approval_contract_version,created_by)
    values('${id}','${workspace}','${sourceWp}',${rev},'script/script.md',1,'${h}','${h}','${h}',${quote(text)},'synthetic-v1','${owner}');`);
  }
  sql(`insert into tongs.workpiece_script_approval_sequences(workspace_id,workpiece_id,current_approval_id,current_revision) values('${workspace}','${sourceWp}','${approvalB}',2);`);
  const image = randomUUID();
  sql(`insert into tongs.image_map_revisions(id,workspace_id,workpiece_id,revision,source_script_approval_id,source_script_approval_revision,source_script_content_hash,anchor_contract_version,provenance_state,document_json,document_content_hash,semantic_state_hash,immutable_revision_hash,created_by)
    values('${image}','${workspace}','${sourceWp}',1,'${approvalB}',2,'${hb}','synthetic-v1','current','{}','${hc}','${hc}','${hc}','${owner}');
    insert into tongs.workpiece_image_map_sequences(workspace_id,workpiece_id,current_revision_id,current_revision) values('${workspace}','${sourceWp}','${image}',1);`);
  const plans = {};
  for (const name of ['broll', 'reference_clip', 'reference_visual']) {
    const id = randomUUID(); plans[name] = id;
    const contract = name === 'broll' ? 'source_context_contract_version' : 'contract_version';
    sql(`insert into tongs.${name}_plan_revisions(id,workspace_id,workpiece_id,revision,script_approval_id,script_approval_revision,script_content_hash,${contract},content_hash,immutable_revision_hash,created_by)
      values('${id}','${workspace}','${sourceWp}',1,'${approvalB}',2,'${hb}','synthetic-v1','${hc}','${hc}','${owner}');
      insert into tongs.${name}_plan_sequences(workspace_id,workpiece_id,current_plan_revision_id,current_plan_revision) values('${workspace}','${sourceWp}','${id}',1);`);
  }
  const staged = (wp, op, text) => ({ storage_bucket: 'forge-workpieces', storage_key: `workpieces/${wp}/script/publications/${op}/script.md`, bytes: Buffer.byteLength(text), hash_value: hash(text) });
  const m = {
    workspace_id: workspace, project_id: project, source_workpiece_id: sourceWp, destination_workpiece_id: destinationWp,
    source_restore_approval_id: approvalA, destination_source_approval_id: approvalB, destination_approval_id: randomUUID(), destination_link_id: randomUUID(), destination_label: 'Synthetic destination',
    source_restore_script_hash: ha, destination_script_hash: hb, expected_source_approval_revision: 2,
    expected_source_script_revision: 1, expected_source_script_hash: hb, source_publication_operation_id: sourceOp, destination_publication_operation_id: destinationOp,
    expected_chat_revision: 1, expected_chat_hash: hc, expected_image_revision_id: image, restore_image_revision_id: image, restore_image_revision: 1,
    staged_files: { source_script: staged(sourceWp, sourceOp, textA), destination_script: staged(destinationWp, destinationOp, textB),
      source_chat: { storage_bucket: 'forge-workpieces', storage_key: `recovery/${sourceOp}/chat`, bytes: 2, hash_value: hc },
      destination_chat: { storage_bucket: 'forge-workpieces', storage_key: `recovery/${destinationOp}/chat`, bytes: 2, hash_value: hc } },
  };
  for (const name of Object.keys(plans)) {
    m[`expected_${name}_revision_id`] = plans[name]; m[`restore_${name}_revision_id`] = plans[name]; m[`restore_${name}_revision`] = 1;
  }
  return { m, key: `synthetic-recovery:${randomUUID()}` };
}
let created = false;
try {
  run(['exec', container, 'createdb', '-U', 'postgres', database]); created = true;
  const dump = run(['exec', container, 'pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema-only', '--no-owner', '--schema=tongs', '--schema=auth', '--schema=extensions', '--schema=public'])
    .replace(/^CREATE SCHEMA public;\r?\n/m, '').replace(/^CREATE SCHEMA extensions;\r?\n/m, '').replace(/^ALTER DEFAULT PRIVILEGES[\s\S]*?;\r?\n/gm, '');
  sql('create schema extensions;create extension pgcrypto with schema extensions;create extension "uuid-ossp" with schema extensions;'); sql(dump);
  sql(`insert into auth.users(id) values('${owner}');insert into tongs.orgs(id,name,created_by) values('${org}','Synthetic recovery','${owner}');
    insert into tongs.workspaces(id,name,created_by,org_id) values('${workspace}','Synthetic recovery','${owner}','${org}');
    insert into tongs.barstock_assignments(id,workspace_id,created_by,title) values('${project}','${workspace}','${owner}','Synthetic recovery');
    insert into tongs.legacy_account_admission_cohort(user_id) values('${owner}');
    insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,actor_id,reason) values('${owner}',1,'${randomUUID()}','grant','legacy','${owner}',null,'Disposable recovery certification');`);
  // Legacy rows are seeded before the guard is installed, never through a bypass.
  for (let i = 0; i < 8; i++) cases.push(seed());
  const legacy = cases[6];
  // Genuine pre-upgrade manifest shape: no atomic publication/basis fields.
  for (const field of ['source_publication_operation_id','destination_publication_operation_id','expected_source_script_revision','expected_source_script_hash']) delete legacy.m[field];
  const legacyReceipt = parse(sql(service(call(legacy.m, legacy.key)))); assert.equal(legacyReceipt.outcome, 'applied');
  sql(readFileSync('supabase/migrations/20261210003101_tongs_atomic_script_publication_forward.sql', 'utf8'));
  const invariantFunctions = () => sql("select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='tongs' and p.prokind='f' and p.proname<>'apply_episode_split_recovery' order by p.oid;");
  const invariantBefore = invariantFunctions();
  const financialQueries = sql(`select format($fmt$select %L, coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),'[]'::jsonb)::text from tongs.%I r;$fmt$, tablename, tablename)
    from pg_tables where schemaname='tongs' and tablename ~ '(financial|pricing|cost_policy|rate_condition|credit|funding|budget|rollout|provider_request)' order by tablename;`);
  const financialBefore = sql(financialQueries);
  const guardBefore = sql("select pg_get_functiondef('tongs.guard_canonical_script_publication()'::regprocedure)");
  sql(readFileSync('supabase/migrations/20261210003434_tongs_episode_split_atomic_publication_forward.sql', 'utf8'));
  assert.equal(sql("select pg_get_functiondef('tongs.guard_canonical_script_publication()'::regprocedure)"), guardBefore);
  assert.equal(invariantFunctions(), invariantBefore);
  console.log('Migration preserves all other Tongs function definitions.');
  assert.deepEqual(parse(sql(service(call(legacy.m, legacy.key)))), legacyReceipt);
  const [success, stale, interrupted, concurrent, revoked, invalid] = cases;
  assert.throws(() => sql(authenticated(call(invalid.m,invalid.key,randomUUID()))), /owner authority/);
  assert.throws(() => sql(`set role anon;${call(invalid.m,invalid.key)}`), /permission denied/);
  const applied = parse(sql(authenticated(call(success.m, success.key)))); assert.equal(applied.outcome, 'applied');
  assert.equal(applied.source_publication.revision, 2); assert.equal(applied.destination_publication.revision, 1);
  assert.equal(applied.source_publication.sha256, ha); assert.equal(applied.destination_publication.sha256, hb);
  assert.equal(applied.source_publication.storage_key, success.m.staged_files.source_script.storage_key);
  assert.deepEqual(parse(sql(authenticated(call(success.m, success.key)))), applied);
  assert.equal(parse(sql(service(call({ ...success.m, destination_label: 'changed' }, success.key)))).outcome, 'operation_identity_conflict');
  assert.equal(parse(sql(service(call(invalid.m, invalid.key, owner, '0'.repeat(64))))).outcome, 'manifest_hash_mismatch');
  for (const changed of [
    { expected_source_script_revision: 2 }, { expected_source_script_hash: ha }, { expected_source_script_hash: null },
  ]) assert.equal(parse(sql(service(call({ ...invalid.m, ...changed }, invalid.key)))).outcome, 'script_basis_changed');
  for (const field of ['storage_key', 'hash_value', 'bytes']) {
    const m = structuredClone(invalid.m); m.staged_files.source_script[field] = field === 'bytes' ? 1 : field === 'hash_value' ? hb : 'invalid';
    assert.equal(parse(sql(service(call(m, invalid.key)))).outcome, 'staged_script_evidence_invalid');
  }
  const staleOp = randomUUID(); sql(service(command(stale.m, 'prepare', staleOp))); sql(service(command(stale.m, 'finalize', staleOp)));
  assert.equal(parse(sql(service(call(stale.m, stale.key)))).outcome, 'script_basis_changed');
  assert.equal(sql(`select count(*) from tongs.episodes where id='${stale.m.destination_workpiece_id}';`).trim(), '0');
  // Transaction interruption after all writes: rollback must remove destination,
  // publication operations, sequence changes and recovery receipt atomically.
  sql(`begin;${service(call(interrupted.m, interrupted.key))}rollback;`);
  assert.equal(sql(`select count(*) from tongs.episodes where id='${interrupted.m.destination_workpiece_id}';`).trim(), '0');
  assert.equal(sql(`select count(*) from tongs.script_publication_operations where operation_id='${interrupted.m.source_publication_operation_id}';`).trim(), '0');
  assert.equal(sql(`select revision from tongs.workpiece_files where workpiece_id='${interrupted.m.source_workpiece_id}' and path='script/script.md';`).trim(),'1');
  assert.equal(sql(`select current_revision from tongs.workpiece_script_approval_sequences where workpiece_id='${interrupted.m.source_workpiece_id}';`).trim(),'2');
  assert.equal(parse(sql(service(call(interrupted.m, interrupted.key)))).outcome, 'applied');
  sql(`update tongs.workspace_members set role='viewer' where workspace_id='${workspace}' and user_id='${owner}';`);
  assert.throws(() => sql(service(call(revoked.m, revoked.key))), /owner authority/);
  sql(`update tongs.workspace_members set role='owner' where workspace_id='${workspace}' and user_id='${owner}';`);
  // Hold the actual parent lock in a separate PostgreSQL process; start recovery
  // only after publication has finalized but is still uncommitted.
  const raceOp = randomUUID(); sql(service(command(concurrent.m, 'prepare', raceOp)));
  const writer = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '', error = '';
  const complete = new Promise((resolve, reject) => { writer.on('error', reject); writer.on('close', code => code ? reject(Error(error)) : resolve()); });
  writer.stdout.on('data', b => output += b); writer.stderr.on('data', b => error += b);
  writer.stdin.write(`begin;${service(command(concurrent.m, 'finalize', raceOp))}select 'LOCK_HELD';\n`);
  const waitFor = async predicate => { const end = Date.now() + 10000; while (!predicate()) { if (Date.now() > end) throw Error('Concurrency synchronization timeout'); await new Promise(r => setTimeout(r, 20)); } };
  await waitFor(() => output.includes('LOCK_HELD'));
  const reader = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] }); let result = '', readerError = '';
  const recovery = new Promise((resolve, reject) => { reader.on('error', reject); reader.on('close', code => code ? reject(Error(readerError)) : resolve(parse(result))); });
  reader.stdout.on('data', b => result += b); reader.stderr.on('data', b => readerError += b);
  reader.stdin.end(service(call(concurrent.m, concurrent.key)));
  await waitFor(() => Number(sql("select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%apply_episode_split_recovery%';").trim()) === 1);
  writer.stdin.end('commit;\n'); await complete;
  assert.equal((await recovery).outcome, 'script_basis_changed');
  // Reverse lock ordering: recovery commits first, an already-prepared ordinary
  // publication must wait on the same parent and then return a terminal conflict.
  const reverse = cases[7], reverseOp = randomUUID();
  sql(service(command(reverse.m, 'prepare', reverseOp)));
  const holder = spawn('docker', args, { stdio: ['pipe','pipe','pipe'] }); let held = '', heldError = '';
  const heldDone = new Promise((resolve,reject) => { holder.on('error',reject);holder.on('close',code=>code?reject(Error(heldError)):resolve()); });
  holder.stdout.on('data',b=>held+=b);holder.stderr.on('data',b=>heldError+=b);
  holder.stdin.write(`begin;${service(call(reverse.m,reverse.key))}select 'RECOVERY_HELD';\n`);
  await waitFor(()=>held.includes('RECOVERY_HELD'));
  const contender = spawn('docker',args,{stdio:['pipe','pipe','pipe']});let contenderOut='',contenderError='';
  const contenderDone = new Promise((resolve,reject)=>{contender.on('error',reject);contender.on('close',code=>code?reject(Error(contenderError)):resolve(parse(contenderOut)));});
  contender.stdout.on('data',b=>contenderOut+=b);contender.stderr.on('data',b=>contenderError+=b);
  contender.stdin.end(service(command(reverse.m,'finalize',reverseOp)));
  await waitFor(()=>Number(sql("select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%script_publication_command%';").trim())===1);
  holder.stdin.end('commit;\n');await heldDone;
  assert.equal((await contenderDone).state,'conflict');
  assert.equal(sql(financialQueries),financialBefore);
  assert.throws(() => sql(service(`update tongs.workpiece_files set hash_value='${ha}' where workpiece_id='${invalid.m.source_workpiece_id}' and path='script/script.md';`)), /permission denied|conditional script publication/);
  assert.equal(sql("select pg_get_userbyid(proowner) from pg_proc where oid='tongs.apply_episode_split_recovery(jsonb,text,text,uuid)'::regprocedure;").trim(), 'postgres');
  assert.equal(sql("select has_function_privilege('anon','tongs.apply_episode_split_recovery(jsonb,text,text,uuid)','execute');").trim(), 'f');
  assert.equal(sql("select count(*) from tongs.episode_split_recovery_receipts;").trim(), '4');
  assert.throws(()=>sql(`set role service_role;update tongs.script_publication_operations set receipt='{}';`),/permission denied/);
  assert.throws(()=>sql(`update tongs.script_publication_operations set receipt='{}' where state='committed';`),/immutable/);
  assert.equal(sql(`select storage_key from tongs.workpiece_files where workpiece_id='${invalid.m.source_workpiece_id}' and path='script/script.md';`).trim(),`workpieces/${invalid.m.source_workpiece_id}/script/script.md`);
  console.log(JSON.stringify({ result: 'PASS', sourceLineage: lineage, sourceHead, schemaOnly: true, fixtureDatabase: database,
    checks: ['authorized recovery', 'canonical revision/hash/path', 'new and legacy receipt replay', 'manifest identity', 'stale revision/hash', 'staged evidence', 'rollback and retry', 'revoked owner', 'real concurrent publication blocks recovery then rejects stale basis', 'reverse concurrency returns publication conflict', 'financial rows and functions unchanged', 'unchanged guard', 'legacy write denied', 'owner and grants'],
    limitation: 'Synthetic schema adapter, no Storage writes; not full-tail or authentic historical-state equivalence.' }, null, 2));
} finally { if (created) run(['exec', container, 'dropdb', '-U', 'postgres', database]); }
