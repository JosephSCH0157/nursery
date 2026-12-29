// Disposable PostgreSQL contract test. No connection string or hosted execution.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
// --native always creates a private, socket-only cluster. Never use a supplied database.
async function openFixture() {
  if (!process.argv.includes('--native')) {
    const require = createRequire(resolve(process.env.FORGE_PGLITE_ROOT || '.', 'package.json'));
    return new (require('@electric-sql/pglite').PGlite)();
  }
  assert.equal(process.platform,'linux');
  const {Client} = createRequire(resolve(process.env.FORGE_PG_ROOT || '.', 'package.json'))('pg');
  const dir = mkdtempSync('/tmp/forge-hammer-');
  const data = dir + '/data';
  const client = new Client({host:dir,port:5432,user:'postgres',database:'postgres',ssl:false});
  let started = false;
  async function close() {
    try { await client.end(); } finally {
      if (started) execFileSync('pg_ctl',['-D',data,'-m','fast','-w','stop']);
      rmSync(dir,{recursive:true,force:true});
    }
  }
  try {
    execFileSync('initdb',['-D',data,'-U','postgres','--auth-local=trust','--auth-host=reject','--no-locale','-E','UTF8']);
    execFileSync('pg_ctl',['-D',data,'-l',dir+'/log','-o',`-k ${dir} -h '' -p 5432`,'-w','start']);
    started = true;
    await client.connect();
    const query = client.query.bind(client);
    console.log((await query('show server_version')).rows[0]);
    return {query,exec:query,close};
  } catch (error) { await close(); throw error; }
}
const baseline = readFileSync('database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql','utf8');
const table = name => {
  const i = baseline.indexOf('CREATE TABLE IF NOT EXISTS "tongs"."' + name + '" (');
  assert.ok(i > 0);
  return baseline.slice(i, baseline.indexOf('\n);',i)+3);
};
const migration = readFileSync('supabase/migrations/20261229180953_hammer_retained_take_selection.sql','utf8');
const [user,other,workspace,episode,foreign] = Array.from({length:5},()=>randomUUID());
const one = async (q,params=[]) => (await db.query(q,params)).rows[0];
const db = await openFixture();
try {
  await db.exec(`create schema tongs; create schema auth;
    create role authenticated;create role anon;create role service_role;
    grant usage on schema tongs to authenticated;
    create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
    create function tongs.has_workspace_role(uuid,text) returns boolean language sql as $$
      select auth.uid()='${user}' and $1='${workspace}' and $2='editor'$$;
    create table tongs.episodes(id uuid primary key, workspace_id uuid, canonical_recording_id uuid, active_revision_id uuid, updated_at timestamptz);
    insert into tongs.episodes values('${episode}','${workspace}');
    ${['canonical_recordings','recording_revisions','hammer_workpiece_state','hammer_take_adoption_receipts'].map(table).join('\n')}
    alter table tongs.canonical_recordings add primary key(id);
    alter table tongs.recording_revisions add primary key(id);
    alter table tongs.hammer_take_adoption_receipts add unique(workspace_id,operation_key);
    create table tongs.hammer_preparation_attempts(workspace_id uuid,workpiece_id uuid,state text);
    create table tongs.anvil_recording_completion_requests(id uuid,capture_authority_id uuid,media_verification_receipt_id uuid);
    create table tongs.recording_media_verification_receipts(id uuid,duration_ms bigint);
    create table tongs.current_workpiece_recorded_takes(workspace_id uuid, workpiece_id uuid, keep_id uuid primary key,
      completion_id uuid, completed_at timestamptz, source_kind text, source_authority_id uuid,media_path text,media_hash text,
      media_content_type text,media_bytes bigint,recording_session_id uuid,capture_session_id uuid,kept_at timestamptz);
    insert into tongs.hammer_workpiece_state(workspace_id,workpiece_id,updated_by,prep_status) values('${workspace}','${episode}','${user}','idle');
    create table assets(workpiece_id uuid, name text);
    create table tongs.workpiece_files(workpiece_id uuid,path text,storage_bucket text,storage_key text,
      bytes bigint,hash_algo text,hash_value text,primary key(workpiece_id,path));
    create table tongs.hammer_recording_import_requests(id uuid primary key,workspace_id uuid,workpiece_id uuid,
      state text,media_path text,storage_bucket text,storage_key text,verified_media_bytes bigint,verified_media_hash text);
    insert into assets select '${episode}',unnest(array['script','visual','intro','outro']);
    set test.actor='${user}';`);
  await db.exec(migration);
  for (let i=1;i<=4;i++) {
    const id=randomUUID();
    await db.exec(`insert into tongs.recording_media_verification_receipts values('${id}',${i*10000});
      insert into tongs.anvil_recording_completion_requests values('${id}',gen_random_uuid(),'${id}');
      insert into tongs.current_workpiece_recorded_takes values('${i===4?foreign:workspace}','${episode}',gen_random_uuid(),
        '${id}',now()+interval '${i} second','anvil_capture','${id}','take-${i}',repeat('${i}',64),'video/webm',500,gen_random_uuid(),gen_random_uuid());`);
  }
  const list=async()=> (await one('select tongs.list_hammer_retained_takes($1,$2) as data',[workspace,episode])).data;
  const select=async(id,current,key=randomUUID())=>(await one('select tongs.select_hammer_retained_take($1,$2,$3,$4,$5) as data',[workspace,episode,id,current,key])).data;
  const before=(await db.query('select * from tongs.current_workpiece_recorded_takes order by keep_id')).rows;
  const foreignId=before.find(r=>r.workspace_id===foreign).keep_id;
  await db.exec('set role authenticated');
  const {takes}=await list();
  assert.equal(takes.length,3);
  const [a,b,c]=takes.map(t=>t.keep_id);
  assert.equal(takes[1].duration_ms,20000);
  assert.equal((await select(foreignId,null)).outcome,'blocked');
  const first=await select(a,null);
  const key=randomUUID();
  const second=await select(b,first.canonical_recording.id,key);
  assert.equal(second.canonical_recording.media_path,'take-2');
  assert.equal((await select(b,first.canonical_recording.id,key)).outcome,'duplicate');
  assert.equal((await select(c,null)).outcome,'conflict');
  const secondId=second.canonical_recording.id;
  await db.exec(`reset role;
    update tongs.recording_revisions set history_path='history-2',revision_transcript_path='transcript-2',visual_timeline_path='timeline-2' where status='active';
    update tongs.hammer_workpiece_state set edit_plan_artifact_path='edit-2',prep_status='prepared';
    set role authenticated;`);
  await db.exec(`begin;`);
  await select(c,secondId);
  await db.exec('rollback');
  assert.equal((await list()).current_id,secondId);
  const third=await select(c,secondId);
  await db.exec('reset role');
  assert.equal((await one("select history_path from tongs.recording_revisions where status='active'")).history_path,null);
  assert.equal((await one("select edit_plan_artifact_path from tongs.hammer_workpiece_state")).edit_plan_artifact_path,null);
  await db.exec(`update tongs.recording_revisions set history_path='history-3' where status='active';
    update tongs.hammer_workpiece_state set edit_plan_artifact_path='edit-3';
    set role authenticated; set test.actor='${other}';`);
  assert.equal(await list(),null);
  assert.equal((await select(b,third.canonical_recording.id)).outcome,'denied');
  await db.exec(`set test.actor='${user}'`);
  assert.equal((await select(b,third.canonical_recording.id)).canonical_recording.id,secondId);
  assert.equal((await list()).takes[1].selected,true);
  await db.exec('reset role');
  assert.deepEqual(await one("select history_path,revision_transcript_path,visual_timeline_path from tongs.recording_revisions where status='active'"),
    {history_path:'history-2',revision_transcript_path:'transcript-2',visual_timeline_path:'timeline-2'});
  assert.equal((await one("select edit_plan_artifact_path from tongs.hammer_workpiece_state")).edit_plan_artifact_path,'edit-2');
  await db.exec('set role authenticated');
  const latest = async () => (await one('select tongs.adopt_latest_kept_take_for_hammer($1,$2,$3) as data',[workspace,episode,'latest-operation'])).data;
  assert.equal((await latest()).canonical_recording.id,third.canonical_recording.id);
  assert.equal((await latest()).outcome,'duplicate');
  await db.exec('reset role');
  assert.equal((await one("select history_path from tongs.recording_revisions where status='active'")).history_path,'history-3');
  assert.equal((await one("select count(*)::int n from tongs.canonical_recordings")).n,3);
  assert.equal((await one("select count(*)::int n from assets")).n,4);
  assert.deepEqual((await db.query('select * from tongs.current_workpiece_recorded_takes order by keep_id')).rows,before);
  // Model a pre-signature sealed import in this disposable fixture only.
  await db.exec(`update tongs.current_workpiece_recorded_takes set source_kind='hammer_import' where keep_id='${b}';
    update tongs.canonical_recordings set status='sealed',sealed_at=now(),media_signature=null,source_kind='hammer_import'
      where id='${secondId}';
    insert into tongs.workpiece_files values('${episode}','take-2','forge-workpieces','workpieces/${episode}/take-2',500,'sha256',repeat('2',64));
    insert into tongs.hammer_recording_import_requests
      select source_authority_id,workspace_id,workpiece_id,'committed',media_path,'forge-workpieces','workpieces/${episode}/take-2',500,media_hash
      from tongs.current_workpiece_recorded_takes where keep_id='${b}';`);
  for(const change of ["workpiece_files set hash_value=repeat('0',64)","workpiece_files set storage_key='wrong'",
    "hammer_recording_import_requests set verified_media_bytes=501","hammer_recording_import_requests set state='pending'",
    "hammer_recording_import_requests set workspace_id=gen_random_uuid()","hammer_recording_import_requests set verified_media_hash=null"]) {
    await db.exec('begin;update tongs.'+change+';set local role authenticated;');
    assert.equal((await select(b,third.canonical_recording.id)).reason,'recording_identity_mismatch');
    assert.equal((await list()).current_id,third.canonical_recording.id);
    await db.exec('rollback');
  }
  await db.exec('set role authenticated');
  const restored=await select(b,third.canonical_recording.id);
  assert.equal(restored.canonical_recording.id,secondId);
  assert.equal(restored.canonical_recording.media_signature,null);
  assert.equal((await select(c,secondId)).canonical_recording.id,third.canonical_recording.id);
  assert.equal((await select(b,third.canonical_recording.id)).canonical_recording.id,secondId);
  console.log('PASS sealed import round trip and six registry/receipt mismatch denials');
  console.log('PASS three retained takes, selection, replay, rollback, isolation, revision restore and source preservation');
} catch(e) {console.error(e.message,e.where,e.detail);process.exitCode=1;}
finally {await db.close();}
