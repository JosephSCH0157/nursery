// Synthetic metadata only. The caller provides a private psql connection to the generated B1 database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {buildSyntheticNativeIdentitySeed} from './h444-er1-native-execution.mjs';
import {databaseSha} from './production-certification-database.mjs';

const rpc = 'tongs.commit_hammer_history_epoch_head_with_components';
const bucket = 'forge-workpieces';
const graph = 'editorial_authority';
const hash = n => String(n).repeat(64);
const json = value => "'" + JSON.stringify(value).replaceAll("'", "''") + "'::jsonb";

export function verifyRpc(sql) {
  const meta = JSON.parse(sql(`select json_build_object('id',oid,'owner',proowner::regrole::text,
    'args',pg_get_function_identity_arguments(oid),'config',proconfig,'acl',proacl,'definer',prosecdef,
    'anon',has_function_privilege('anon',oid,'execute'),
    'authenticated',has_function_privilege('authenticated',oid,'execute'),
    'service_role',has_function_privilege('service_role',oid,'execute'))
    from pg_proc where pronamespace='tongs'::regnamespace and proname='${rpc.slice(6)}';`));
  assert.equal(meta.owner,'postgres');
  assert.equal(meta.definer,true);
  assert.deepEqual(meta.config,['search_path=pg_catalog, tongs']);
  assert.equal(meta.anon,false);
  assert.equal(meta.authenticated,true);
  assert.equal(meta.service_role,true);
  return meta;
}

export function hammerFixture(sql) {
  const seed = buildSyntheticNativeIdentitySeed(randomUUID());
  const {actor:owner,otherActor:editor,workspace} = seed.ids;
  const viewer = randomUUID(), outsider = randomUUID();
  sql(seed.sql);
  sql(`insert into auth.users(id,email) values ('${viewer}','viewer475@example.invalid'),('${outsider}','outsider475@example.invalid');
    insert into tongs.workspace_members(workspace_id,user_id,role,created_by)
    values ('${workspace}','${editor}','editor','${owner}'),('${workspace}','${viewer}','viewer','${owner}');
    insert into tongs.legacy_account_admission_cohort(user_id)
    values ('${owner}'),('${editor}'),('${viewer}'),('${outsider}') on conflict do nothing;
    insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,reason)
    select user_id,1,gen_random_uuid(),'grant','legacy',user_id,'synthetic 475 fixture'
    from tongs.legacy_account_admission_cohort where user_id in ('${owner}','${editor}','${viewer}','${outsider}')
    and user_id not in(select user_id from tongs.account_admissions);`);

  function create() {
    const episode=randomUUID(), recording=randomUUID(), revision=randomUUID(), epoch=randomUUID();
    const prefix=`hammer/revisions/${revision}`;
    const anchor=`${prefix}/history/epochs/${epoch}.v1.json`;
    const paths={transcript:'transcript',visual_timeline:'visual-timeline',visual_placements:'visual-placements',
      audio:'audio-polish',editorial_authority:'editorial-authority'};
    for(const k in paths) paths[k]=prefix+'/'+paths[k]+'.v1.json';
    const identity={workspace_id:workspace,workpiece_id:episode,canonical_recording_id:recording,recording_revision_id:revision};
    const artifact = version=>JSON.stringify({schema_version:1,...identity,authority:{graph_id:'synthetic',
      schema_version:1,graph_version:version,operations:[],operation_order:[],created_at:'2026-08-21T00:00:00Z',updated_at:'2026-08-21T00:00:00Z'}});
    const hashes={transcript:hash(1),visual_timeline:hash(2),visual_placements:hash(3),audio:hash(4),editorial_authority:databaseSha(artifact(1))};
    const state=JSON.parse(sql(`
      insert into tongs.episodes(id,workspace_id,label,created_by) values('${episode}','${workspace}','Synthetic history','${owner}');
      insert into tongs.canonical_recordings(id,workspace_id,workpiece_id,status,media_path,media_id,created_by,updated_by)
        values('${recording}','${workspace}','${episode}','draft','recordings/synthetic.wav','synthetic:${recording}','${owner}','${owner}');
      insert into tongs.recording_revisions(id,workspace_id,workpiece_id,canonical_recording_id,status,history_path,revision_transcript_path,
        visual_timeline_path,visual_placements_path,audio_polish_path,editorial_authority_path,editorial_authority_fingerprint,
        editorial_authority_revision,created_by,updated_by)
        values('${revision}','${workspace}','${episode}','${recording}','active','${anchor}','${paths.transcript}','${paths.visual_timeline}',
          '${paths.visual_placements}','${paths.audio}','${paths[graph]}','${hashes[graph]}',3,'${owner}','${owner}');
      update tongs.episodes set canonical_recording_id='${recording}',active_revision_id='${revision}' where id='${episode}';
      insert into tongs.workpiece_files(workpiece_id,path,file_type,content_type,bytes,hash_value,storage_bucket,storage_key,
        written_by_tool,written_by_tool_version,written_by_lane) values
        ('${episode}','${anchor}','hammer_history_epoch','application/json',2048,'${hash('a')}','${bucket}',
         'workpieces/${episode}/${anchor}','tongs','history-epoch-v1','forge-managed'),
        ${Object.entries(paths).map(([k,p])=>`('${episode}','${p}','hammer_revision_artifact','application/json',
        ${k===graph ? Buffer.byteLength(artifact(1)):100},'${hashes[k]}','${bucket}','workpieces/${episode}/${p}','hammer','forge-v1.2.0','forge-managed')`).join(',')};
      insert into tongs.hammer_history_epochs(epoch_id,workspace_id,workpiece_id,canonical_recording_id,recording_revision_id,artifact_path,
        artifact_sha256,artifact_bytes,artifact_registry_revision,artifact_registry_updated_at,base_editor_state_hash,base_component_sha256,
        creation_reason,predecessor_original_path,predecessor_archive_path,predecessor_sha256,predecessor_bytes,predecessor_registry_revision,
        predecessor_registry_updated_at,archive_registry_revision,archive_registry_updated_at,initiating_user_id)
      select '${epoch}','${workspace}','${episode}','${recording}','${revision}',path,hash_value,bytes,revision,updated_at,
        'hammer-state:1234abcd',${json(hashes)},'legacy_history_unrecoverable','${prefix}/history.v1.json',
        '${prefix}/history/archive/${hash('f')}.history.v1.json','${hash('f')}',99,1,updated_at,1,updated_at,'${editor}'
        from tongs.workpiece_files where workpiece_id='${episode}' and path='${anchor}';
      select json_build_object('token',(select updated_at from tongs.recording_revisions where id='${revision}'),
        'next',clock_timestamp()+interval '1 second','files',json_object_agg(path,json_build_object('workpiece_id',workpiece_id,
        'path',path,'sha256',hash_value,'bytes',bytes,'registry_revision',revision,'registry_updated_at',updated_at,'content_type',content_type)))
        from tongs.workpiece_files where workpiece_id='${episode}';`));
    return {episode,revision,recording,epoch,prefix,identity,anchor,paths,hashes,artifact,state};
  }

  function prepare(f,components=[graph],actor=editor) {
    const head=randomUUID(), headPath=`${f.prefix}/history/epochs/${f.epoch}/heads/${head}.history.v1.json`;
    const {state,artifact}=f, token=state.next;
    const authority=Object.fromEntries(Object.entries(f.paths).map(([k,p])=>[k,state.files[p]]));
    const changes=components.map(component=>{
      const row=authority[component], path=row.path;
      const expected={sha256:row.sha256,bytes:row.bytes,revision:row.registry_revision,updated_at:row.registry_updated_at,
        storage_bucket:bucket,storage_key:`workpieces/${f.episode}/${path}`};
      const next={sha256:component===graph ? databaseSha(artifact(2)):hash(6),bytes:component===graph ? Buffer.byteLength(artifact(2)):101,
        revision:expected.revision+1,updated_at:token,storage_bucket:bucket,storage_key:`workpieces/${f.episode}/hammer/staging/history-atomic/${head}/${component}.json`};
      authority[component]={...row,sha256:next.sha256,bytes:next.bytes,registry_revision:next.revision,registry_updated_at:token};
      return {component,path,expected,next};
    });
    const parent={...state.files[f.anchor],head_id:null};
    const envelope={schema:'forge.hammer-history-epoch-head',schema_version:1,...f.identity,epoch_id:f.epoch,head_id:head,sequence:1,
      creation:{initiating_user_id:actor},parent,artifact:{path:headPath,sha256:hash(7),bytes:3001,registry_revision:1,registry_updated_at:token},
      epoch_anchor:{path:f.anchor,sha256:parent.sha256},base:{editor_state_hash:'hammer-state:1234abcd',component_sha256:f.hashes},
      result:{editor_state_hash:'hammer-state:87654321',component_authority:authority},component_changes:changes,
      history:{entries:[],undo_stack:[],redo_stack:[],checkpoints:[]},boundary:{prior_history_status:'unavailable',merged:false,traversable:false}};
    return {...f,actor,head,headPath,token,parent,envelope,changes,authority,key:'history-atomic:'+head,fingerprint:databaseSha(JSON.stringify(envelope))};
  }

  const auth=(user,query)=>sql(`begin;set local role authenticated;
    set local request.jwt.claims='{"role":"authenticated","sub":"${user}"}';${query};commit;`);
  const statement=f=>`select ${rpc}('${workspace}','${f.episode}','${f.recording}','${f.revision}','${f.epoch}','${f.head}',1,
    '${f.key}','${f.fingerprint}','${f.state.token}','${f.anchor}',null,'${f.parent.sha256}',${f.parent.bytes},${f.parent.registry_revision},
    '${f.parent.registry_updated_at}',${json(f.changes)},'${f.headPath}','${hash(7)}',3001,1,'${f.token}','${bucket}',
    'workpieces/${f.episode}/${f.headPath}','hammer-state:87654321',${json(f.authority)},${json(f.envelope)})`;
  const call=(f,user=f.actor)=>JSON.parse(auth(user,statement(f)));
  const snapshot=f=>JSON.parse(sql(`select json_build_object('token',r.updated_at,'pointer',r.editorial_authority_fingerprint,
    'counter',r.editorial_authority_revision,'history',r.history_path,
    'files',(select json_object_agg(path,to_jsonb(w)) from tongs.workpiece_files w where workpiece_id=r.workpiece_id),
    'heads',(select count(*) from tongs.hammer_history_epoch_heads where recording_revision_id=r.id),
    'transitions',(select count(*) from tongs.hammer_history_epoch_head_transitions where recording_revision_id=r.id),
    'receipts',(select count(*) from tongs.hammer_history_epoch_atomic_parent_evidence where recording_revision_id=r.id))
    from tongs.recording_revisions r where id='${f.revision}';`));
  const reject=(result,code)=>assert.deepEqual(result,{outcome:'conflict',code,terminal:true,retryable:false});

  const old=prepare(create());
  assert.equal(call(old).outcome,'committed');
  const stale=snapshot(old);
  assert.equal(stale.pointer,old.hashes[graph]);
  assert.equal(stale.files[old.paths[graph]].hash_value,old.authority[graph].sha256);
  assert.notEqual(stale.pointer,stale.files[old.paths[graph]].hash_value);
  console.log('474 reproduced editorial mismatch on synthetic save');

  return function verify() {
    assert.deepEqual(snapshot(old),stale);
    assert.equal(call(old).outcome,'already_committed');
    assert.deepEqual(snapshot(old),stale);
    const f=create(), edit=prepare(f,['audio',graph]);
    const before=snapshot(f);
    for(const user of [viewer,outsider]) reject(call(edit,user),'history_epoch_atomic_forbidden');
    assert.throws(()=>sql('set role anon;'+statement(edit)+';'),e=>/permission denied/.test(e.stderr.toString()));
    for(const [mutate,code] of [
      [r=>{r.state.token='2000-01-01T00:00:00Z';},'history_epoch_atomic_revision_token_conflict'],
      [r=>{r.changes[1].expected.sha256=hash(0);},'history_epoch_atomic_component_conflict'],
      [r=>{r.changes[1].next.storage_key=r.changes[0].next.storage_key;},'history_epoch_atomic_editorial_conflict'],
      [r=>{r.authority[graph].sha256=hash(0);},'history_epoch_atomic_editorial_conflict'],
      [r=>{r.envelope.result.editor_state_hash='hammer-state:deadbeef';},'history_epoch_head_envelope_conflict'],
    ]) {
      const invalid=prepare({...f,state:structuredClone(f.state)},['audio',graph]);
      mutate(invalid);
      reject(call(invalid),code);
      assert.deepEqual(snapshot(f),before);
    }
    const receipt=call(edit);
    assert.equal(receipt.outcome,'committed',JSON.stringify(receipt));
    const after=snapshot(f);
    assert.equal(after.pointer,edit.authority[graph].sha256);
    assert.equal(after.files[f.paths[graph]].hash_value,after.pointer);
    assert.equal(after.files[f.paths.audio].hash_value,edit.authority.audio.sha256);
    assert.equal(after.counter,before.counter+1);
    assert.equal(after.token,receipt.revision_updated_at);
    assert.equal(after.history,edit.headPath);
    assert.deepEqual([after.heads,after.transitions,after.receipts],[1,1,1]);
    const readback=JSON.parse(auth(viewer,`select tongs.read_hammer_history_epoch_head_with_components_operation(
      '${workspace}','${f.episode}','${f.revision}','${edit.key}','${edit.fingerprint}','${edit.head}')`));
    assert.equal(readback.transition_id,receipt.transition_id);
    assert.equal(readback.revision_updated_at,after.token);
    assert.deepEqual(readback.result_component_authority,edit.authority);
    const replay=call(edit);
    assert.equal(replay.outcome,'already_committed');
    assert.equal(replay.transition_id,receipt.transition_id);
    reject(call({...edit,fingerprint:hash(9)}),'history_epoch_atomic_idempotency_conflict');
    reject(call(prepare(f)),'history_epoch_atomic_revision_token_conflict');
    assert.deepEqual(snapshot(f),after);
    const audio=prepare(create(),['audio'],owner);
    assert.equal(call(audio).outcome,'committed');
    assert.equal(snapshot(audio).counter,3);
    assert.equal(snapshot(audio).pointer,audio.hashes[graph]);
    for(const broken of ["editorial_authority_fingerprint=repeat('e',64)",'editorial_authority_revision=0','editorial_authority_fingerprint=null']){
      const invalid=create();
      invalid.state.token=sql(`update tongs.recording_revisions set ${broken} where id='${invalid.revision}' returning updated_at;`);
      const previous=snapshot(invalid);
      for(const component of [graph,'audio']) reject(call(prepare(invalid,[component])),'history_epoch_atomic_editorial_conflict');
      assert.deepEqual(snapshot(invalid),previous);
    }
  };
}
