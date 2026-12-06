import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTongsCommitService, createTongsCommitApiHandlerWithService } from '../packages/tongs/src/workpiece-commit-api.ts';
import { withAdmissionEnforcement } from '../apps/nursery/server/auth/admission-enforcement.ts';
import { silentWav } from '../packages/tongs/tests/fixtures/recording-upload.mjs';

const root = resolve(import.meta.dirname, '..');
const args = Object.fromEntries(process.argv.slice(2).map((value, i, all) => i % 2 ? null : [value, all[i + 1]]).filter(Boolean) as string[][]);
assert.deepEqual(Object.keys(args).sort(), ['--container', '--evidence', '--lane', '--workdir']);
const workdir = realpathSync(args['--workdir']);
assert.ok(workdir.startsWith(realpathSync(tmpdir())));
const project = /project_id\s*=\s*"([^"]+)"/.exec(readFileSync(join(workdir, 'supabase/config.toml'), 'utf8'))?.[1];
assert.match(project ?? '', /^forge-baseline-v1-[a-f0-9]{12}$/);
assert.equal(args['--container'], `supabase_db_${project}`);
const run = (exe: string, command: string[], input?: string) => execFileSync(exe, command, { cwd: root, input, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
const sql = (query: string) => run('docker', ['exec', '-i', args['--container'], 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], query).trim();
assert.equal(sql('select lineage from forge_meta.database_lineage where singleton'), 'baseline-v1');
assert.equal(sql('select max(version) from supabase_migrations.schema_migrations'), '20261206100519');
const status = JSON.parse(run('supabase.exe', ['status', '--workdir', workdir, '--output', 'json', '--agent=no']));
const apiUrl = new URL(status.API_URL);
assert.ok(['127.0.0.1', 'localhost'].includes(apiUrl.hostname));
const originalFetch = globalThis.fetch;
let beforeManifest: (() => Promise<void>) | null = null;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  assert.equal(url.origin, apiUrl.origin, 'Isolated certification cannot access hosted services');
  if (beforeManifest && url.pathname.includes('/storage/v1/object/') && url.pathname.endsWith('/manifest.json') && init?.method === 'POST') {
    const revoke = beforeManifest; beforeManifest = null; await revoke();
  }
  return originalFetch(input, init);
};
const require = createRequire(join(root, 'packages/tongs/package.json'));
const { createClient } = require('@supabase/supabase-js');
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const db = admin.schema('tongs');
const sourceSha = run('git', ['rev-parse', 'HEAD']).trim();
const records: { test: string; status: string; detail?: unknown }[] = [];
const pass = (name: string, detail?: unknown) => { records.push({ test: name, status: 'PASS', ...(detail === undefined ? {} : { detail }) }); };
function must(result: any, context: string) { assert.equal(result.error, null, `${context}: ${result.error?.message}`); return result.data; }
function statementAsService(query: string) { return sql(`begin;set local request.jwt.claims='{"role":"service_role"}';${query}commit;`); }
const names = ['owner', 'admin', 'editor', 'viewer', 'revoked', 'unrelated', 'nonmember', 'nonadmitted'];
const users: Record<string, { id: string; token: string }> = {};
const written_by = { tool: 'tongs-authorization-cert', tool_version: '1', lane: 'forge-managed' };
let failure: unknown;

try {
  // Compare full catalog rows, not only counts or selected policy names.
  const before = JSON.parse(readFileSync(join(args['--evidence'], `${args['--lane']}-before-catalog.json`), 'utf8'));
  const after = JSON.parse(readFileSync(join(args['--evidence'], `${args['--lane']}-after-catalog.json`), 'utf8'));
  const key = (row: any) => `${row.category}|${row.identity}`;
  const oldMap = new Map(before.map((row: any) => [key(row), JSON.stringify(row)]));
  const newMap = new Map(after.map((row: any) => [key(row), JSON.stringify(row)]));
  const changed = [...new Set([...oldMap.keys(), ...newMap.keys()])].filter(k => oldMap.get(k) !== newMap.get(k));
  const allowed = /register_verified_workpiece_files_v1|tongs_boundary_|create_recording_session\(|replace_recording_session_items\(|enforce_browser_record_attribution_v1|enforce_browser_session_attribution_v1|enforce_browser_event_attribution_v1|assert_verified_storage_actor_v1|enforce_storage_actor_publication_v1|tongs_storage_actor_publication_v1|lock_browser_artifact_authority_v1|lock_browser_file_authority_v1|lock_browser_event_authority_v1/;
  // pg_depend is represented by one aggregate catalog row. Pin its exact
  // reviewed additions rather than allowing arbitrary changes to that row.
  const dependencies = (rows: any[]) => new Set<string>(JSON.parse(rows.find(row => row.category === 'dependency_set' && row.identity === 'public+tongs').canonical)
    .map((row: any) => JSON.stringify([row.object, row.referenced_object, row.type])));
  const oldDependencies = dependencies(before), newDependencies = dependencies(after);
  assert.deepEqual([...oldDependencies].filter(row => !newDependencies.has(row)), [], 'Existing dependencies must remain intact');
  const addedDependencies = [...newDependencies].filter(row => !oldDependencies.has(row)).sort();
  assert.equal(addedDependencies.length, 154);
  assert.equal(createHash('sha256').update(addedDependencies.join('\n')).digest('hex'),
    '29a8011a64237b1359ebafc1b4e437610571f68ae6f5a6b4390ad4aace61db35', 'Unapproved dependency additions');
  assert.ok(changed.length > 0);
  assert.deepEqual(changed.filter(k => k !== 'dependency_set|public+tongs' && !allowed.test(String(k))), [], 'Unapproved catalog differences');
  pass('full catalog delta constrained to the reviewed authorization objects', changed);

  for (const name of names) {
    const password = randomBytes(24).toString('hex');
    const email = `tongs-auth-${randomUUID()}@example.test`;
    const created = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), 'create synthetic identity');
    const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const login = must(await client.auth.signInWithPassword({ email, password }), 'sign in synthetic identity');
    users[name] = { id: created.user.id, token: login.session.access_token };
    if (name !== 'nonadmitted') {
      // Same canonical legacy-grant fixture as account_admission_authority.sql;
      // synthetic identities only, on this disposable database.
      sql(`insert into tongs.legacy_account_admission_cohort(user_id) values('${created.user.id}');
        insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,reason,actor_id)
        values('${created.user.id}',1,'${randomUUID()}','grant','legacy','${created.user.id}','Disposable Tongs authorization fixture',null);`);
    }
  }
  const orgA = randomUUID(), orgB = randomUUID(), workspaceA = randomUUID(), workspaceB = randomUUID();
  must(await db.from('orgs').insert([{ id: orgA, name: 'Authorization tenant A', created_by: users.owner.id }, { id: orgB, name: 'Authorization tenant B', created_by: users.unrelated.id }]), 'create synthetic orgs');
  must(await db.from('workspaces').insert([{ id: workspaceA, org_id: orgA, name: 'Tenant A', created_by: users.owner.id }, { id: workspaceB, org_id: orgB, name: 'Tenant B', created_by: users.unrelated.id }]), 'create synthetic workspaces');
  for (const role of ['owner', 'admin', 'editor', 'viewer', 'revoked', 'nonadmitted']) {
    must(await db.from('workspace_members').upsert({ workspace_id: workspaceA, user_id: users[role].id, role: role === 'revoked' || role === 'nonadmitted' ? 'editor' : role }, { onConflict: 'workspace_id,user_id' }), 'add canonical member');
  }
  must(await db.from('workspace_members').delete().eq('workspace_id', workspaceA).eq('user_id', users.revoked.id), 'revoke collaborator');
  const workpieceA = randomUUID(), workpieceB = randomUUID();
  must(await db.from('episodes').insert([{ id: workpieceA, workspace_id: workspaceA, label: 'Tenant A synthetic workpiece' }, { id: workpieceB, workspace_id: workspaceB, label: 'Tenant B synthetic workpiece' }]), 'create canonical workpieces');

  // Canonical storage Test fixtures: subscription status alone grants no paid
  // capacity; the matching Test receipt supplies the existing storage contract.
  for (const user of [users.owner, users.unrelated]) {
    const sub = `sub_tongs_auth_${randomUUID()}`, cycle = randomUUID();
    statementAsService(`select tongs.upsert_billing_subscription('${user.id}','cus_disposable','${sub}','subscription','creator','monthly','active',null,now()-interval '1 day',now()+interval '29 days',false,null,'{}');
      select tongs.record_subscription_cycle_receipt('${cycle}','${user.id}','evt_${cycle}','in_${cycle}','${sub}',null,false,'subscription','creator',1000000,'USD',date_trunc('day',now())-interval '1 day',date_trunc('day',now())+interval '29 days',now(),'{}');`);
  }
  const service = createTongsCommitService({ supabaseUrl: status.API_URL, supabaseServiceRoleKey: status.SERVICE_ROLE_KEY, bucket: 'forge-workpieces' });
  const handler = createTongsCommitApiHandlerWithService(service, 'disposable-api-token');
  const request = async (actor: string, method: string, path: string, body?: any) => {
    const headers: Record<string, string> = { authorization: 'Bearer disposable-api-token', 'content-type': 'application/json' };
    if (actor !== 'anonymous') headers['x-forge-user-authorization'] = `Bearer ${actor === 'fabricated' ? 'fabricated.invalid.token' : users[actor].token}`;
    const req = new Request(`http://127.0.0.1${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const response = await withAdmissionEnforcement(req, 'new_customer_operation', () => handler(req), { enabled: true, supabaseUrl: status.API_URL, serviceRoleKey: status.SERVICE_ROLE_KEY });
    const payload = await response.json().catch(() => null);
    return { status: response.status, payload };
  };
  const readWorkspace = `/tongs/workspaces/${workspaceA}/read-file?path=settings/authorization.json`;
  const commitWorkspace = `/tongs/workspaces/${workspaceA}/commit-file`;
  const commit = `/tongs/workpieces/${workpieceA}/commit-file`;
  let result = await request('owner', 'POST', commitWorkspace, { path: 'settings/authorization.json', json: { tenant: 'A' }, written_by });
  assert.equal(result.status, 200, JSON.stringify(result.payload));
  result = await request('editor', 'POST', commit, { path: 'notes/authorization.json', json: { tenant: 'A' }, written_by, event_payload: { actor_user_id: users.unrelated.id } });
  assert.equal(result.status, 200, JSON.stringify(result.payload));
  const event = must(await db.from('workpiece_events').select('payload').eq('workpiece_id', workpieceA).order('created_at', { ascending: false }).limit(1).single(), 'read synthetic event');
  assert.equal(event.payload.actor_user_id, users.editor.id);
  pass('authorized workspace/file commit, manifest publication and unforgeable event attribution');

  const actors = ['anonymous', 'fabricated', 'nonadmitted', 'nonmember', 'unrelated', 'viewer', 'editor', 'admin', 'owner', 'revoked'];
  for (const actor of actors) {
    const reader = ['viewer', 'editor', 'admin', 'owner'].includes(actor);
    const editor = ['editor', 'admin', 'owner'].includes(actor);
    const denied = actor === 'anonymous' || actor === 'fabricated' ? 401 : 403;
    for (const operation of [
      { name: 'workspace read', method: 'GET', path: readWorkspace, allowed: reader },
      { name: 'registered media signing', method: 'GET', path: `/tongs/workpieces/${workpieceA}/media-url?path=notes/authorization.json`, allowed: reader },
      { name: 'recording truth', method: 'GET', path: `/tongs/workpieces/${workpieceA}/recording-truth`, allowed: reader },
      { name: 'scoped planner', method: 'GET', path: `/tongs/recording-sessions?workspace_id=${workspaceA}`, allowed: reader },
      { name: 'workspace mutation', method: 'POST', path: commitWorkspace, allowed: editor, body: { path: 'settings/authorization.json', json: { tenant: 'A' }, written_by } },
      { name: 'generic file mutation', method: 'POST', path: commit, allowed: editor, body: { path: 'notes/matrix.json', json: { actor }, written_by } },
      { name: 'event insertion', method: 'POST', path: `/tongs/workpieces/${workpieceA}/append-event`, allowed: editor, body: { event_name: 'authorization.synthetic', payload: { actor_user_id: users.unrelated.id }, written_by } },
    ]) {
      const response = await request(actor, operation.method, operation.path, operation.body);
      assert.equal(operation.allowed ? response.status >= 200 && response.status < 300 : response.status === denied, true, `${actor}/${operation.name}: ${response.status} ${JSON.stringify(response.payload)}`);
      pass(`${actor}: ${operation.name}`, response.status);
    }
  }
  result = await request('viewer', 'GET', `/tongs/workpieces/${workpieceA}/media-url?path=_uploads/unregistered/session.v1.json`);
  assert.equal(result.status, 404);
  result = await request('owner', 'GET', '/tongs/recording-sessions'); assert.equal(result.status, 400);
  pass('unregistered object signing and unscoped planner fail closed');
  const signed = await request('viewer', 'GET', `/tongs/workpieces/${workpieceA}/media-url?path=notes/authorization.json`);
  assert.equal(signed.status, 200);
  const media = await fetch(signed.payload.data.url); assert.equal(media.status, 200); assert.deepEqual(await media.json(), { tenant: 'A' });
  pass('authorized signed URL retrieves actual stored bytes');

  const sessionResponse = await request('editor', 'POST', '/tongs/recording-sessions', { workspace_id: workspaceA, title: 'Synthetic session' });
  assert.equal(sessionResponse.status, 201, JSON.stringify(sessionResponse.payload));
  const session = sessionResponse.payload.data.id;
  assert.equal(sessionResponse.payload.data.created_by, users.editor.id);
  for (const actor of actors) {
    const canRead = ['viewer','editor','admin','owner'].includes(actor), canEdit = ['editor','admin','owner'].includes(actor);
    for (const op of [
      { name:'session read', method:'GET', path:`/tongs/recording-sessions/${session}`, allow:canRead },
      { name:'session edit', method:'PATCH', path:`/tongs/recording-sessions/${session}`, allow:canEdit, body:{title:'Synthetic edited session'} },
      { name:'session items', method:'PUT', path:`/tongs/recording-sessions/${session}/items`, allow:canEdit, body:{items:[{episode_id:workpieceA,script_path:'notes/authorization.json'}]} },
      { name:'episode attach', method:'POST', path:`/tongs/recording-sessions/${session}/episodes`, allow:canEdit, body:{episode_id:workpieceA} },
    ]) {
      const response = await request(actor,op.method,op.path,op.body);
      assert.equal(op.allow ? response.status>=200&&response.status<300 : response.status===(['anonymous','fabricated'].includes(actor)?401:403),true,`${actor}/${op.name}: ${JSON.stringify(response)}`);
      pass(`${actor}: ${op.name}`,response.status);
    }
  }
  const mismatch = await request('editor','POST',`/tongs/recording-sessions/${session}/episodes`,{episode_id:workpieceB});
  assert.equal(mismatch.status,400); pass('session/workpiece tenant mismatch rejected');
  for(const actor of ['viewer','editor']) { assert.equal((await request(actor,'DELETE',`/tongs/recording-sessions/${session}`)).status,403); }
  assert.equal((await request('admin','DELETE',`/tongs/recording-sessions/${session}`)).status,200); pass('session deletion requires admin');

  const attachmentId = randomUUID();
  must(await db.from('hearth_attachments').insert({id:attachmentId,workspace_id:workspaceA,episode_id:workpieceA,
    filename:'synthetic.txt',mime_type:'text/plain',size_bytes:0,storage_path:'attachments/synthetic.txt',
    storage_key:`workpieces/${workpieceA}/attachments/synthetic.txt`,created_by:users.owner.id}), 'seed synthetic attachment');
  for (const actor of actors) {
    const allowed = ['editor','admin','owner'].includes(actor), denied = ['anonymous','fabricated'].includes(actor) ? 401 : 403;
    const creation = await request(actor,'POST','/tongs/cradles',{workspace_id:workspaceA,metadata:{title:'Synthetic created workpiece'},created_by:{user_id:users.unrelated.id},written_by});
    assert.equal(allowed ? creation.status===201 : creation.status===denied,true,`${actor}/workpiece creation: ${JSON.stringify(creation)}`);
    const attachment = await request(actor,'PATCH',`/tongs/hearth/attachments/${attachmentId}/extracted-text`,{workspace_id:workspaceA,extracted_text:'Synthetic creator text'});
    assert.equal(allowed ? attachment.status===200 : attachment.status===denied,true,`${actor}/attachment mutation: ${JSON.stringify(attachment)}`);
    pass(`${actor}: workpiece creation and attachment mutation`);
  }
  // Follow the real Hearth approval -> Ready -> Anvil capture lifecycle.
  // No capture, approval, Ready or lineage rows are forged.
  const editorDb=createClient(status.API_URL,status.ANON_KEY,{global:{headers:{Authorization:`Bearer ${users.editor.token}`}},auth:{persistSession:false,autoRefreshToken:false}}).schema('tongs');
  const scriptText='Synthetic authorization recording.';
  const scriptCommit=await request('editor','POST',commit,{path:'script/script.md',text:scriptText,written_by});
  assert.equal(scriptCommit.status,200,JSON.stringify(scriptCommit));
  const scriptFile=must(await db.from('workpiece_files').select('revision,hash_value').eq('workpiece_id',workpieceA).eq('path','script/script.md').single(),'read canonical synthetic script identity');
  const approved=must(await editorDb.rpc('approve_canonical_script_v4',{p_workspace_id:workspaceA,p_workpiece_id:workpieceA,p_expected_current_approval_revision:0,p_expected_source_file_revision:scriptFile.revision,p_expected_source_content_hash:scriptFile.hash_value,p_script_text:scriptText,p_creator_version_label:'Synthetic certification',p_operation_id:`forge:script-approval:${randomUUID()}`}), 'approve synthetic script');
  assert.ok(!['denied','stale_source','invalid_script'].includes(approved.disposition),JSON.stringify(approved));
  const approval=must(await db.from('script_approval_revisions').select('id,approval_revision,script_content_hash').eq('workpiece_id',workpieceA).single(),'read canonical synthetic approval');
  const ready=must(await editorDb.rpc('hearth_transition_approved_script_ready_v4',{p_workspace_id:workspaceA,p_workpiece_id:workpieceA,p_script_approval_id:approval.id,p_idempotency_key:`ready-${randomUUID()}`,p_publish_evidence:{transition:'hearth.approved-script.ready.v4',script_approval_id:approval.id,script_approval_revision:approval.approval_revision,script_approval_hash:approval.script_content_hash}}),'publish canonical Ready transition');
  assert.equal(ready.outcome,'saved',JSON.stringify(ready));
  const captureResponse=await request('editor','POST',`/tongs/workpieces/${workpieceA}/recording-capture-authority`,{workspace_id:workspaceA,capture_session_id:randomUUID(),operation_key:`authorization-${randomUUID()}`});
  assert.equal(captureResponse.status,200,JSON.stringify(captureResponse));
  const capture=captureResponse.payload.data;
  assert.equal(capture.outcome,'established',JSON.stringify(capture));
  pass('Hearth canonical script approval and Ready transition establish an authentic Anvil capture');
  const wav=silentWav(), uploadId=`obs_${randomUUID()}`;
  const uploadBody={capture_authority_id:capture.capture_authority.id,upload_id:uploadId,path:'recordings/authorization.wav',content_type:'audio/wav',written_by,total_bytes:wav.length,total_chunks:1,chunk_size_bytes:3145728};
  const beginPath=`/tongs/workpieces/${workpieceA}/recording-upload/begin`;
  const actorUploads:Record<string,typeof uploadBody>={};
  for (const actor of actors) {
    const allowed=['editor','admin','owner'].includes(actor), denied=['anonymous','fabricated'].includes(actor)?401:403;
    const body=allowed?{...uploadBody,upload_id:`obs_${randomUUID()}`,path:`recordings/authorization-${actor}.wav`}:uploadBody;
    if(allowed)actorUploads[actor]=body;
    const response=await request(actor,'POST',beginPath,body);
    assert.equal(allowed?response.status===200:response.status===denied,true,`${actor}/upload begin: ${JSON.stringify(response)}`);
    pass(`${actor}: real Storage upload initiation and resumption`,response.status);
  }
  for (const phase of ['chunk','finalize']) for (const actor of actors) {
    const allowed=['editor','admin','owner'].includes(actor), denied=['anonymous','fabricated'].includes(actor)?401:403;
    const id=(actorUploads[actor]??actorUploads.editor).upload_id;
    const response=await request(actor,'POST',`/tongs/workpieces/${workpieceA}/recording-upload/${id}/${phase}`,phase==='chunk'?{index:0,total_chunks:1,bytes_base64:wav.toString('base64')}:{});
    assert.equal(allowed?response.status===200:response.status===denied,true,`${actor}/upload ${phase}: ${JSON.stringify(response)}`);
    pass(`${actor}: real Storage upload ${phase}`,response.status);
  }
  const resumed=await request('editor','POST',beginPath,actorUploads.editor);
  assert.equal(resumed.status,200,JSON.stringify(resumed));
  assert.equal(resumed.payload.data.finalized_result.hash,createHash('sha256').update(wav).digest('hex'));
  pass('finalized upload recovery preserves canonical byte hash and receipt');
  const mismatchedCapture=await request('unrelated','POST',`/tongs/workpieces/${workpieceB}/recording-upload/begin`,uploadBody);
  assert.equal(mismatchedCapture.status,409,JSON.stringify(mismatchedCapture));
  pass('canonical capture/workpiece mismatch is rejected for an otherwise authorized owner');
  must(await db.from('workspace_members').insert({workspace_id:workspaceA,user_id:users.revoked.id,role:'editor'}),'admit synthetic active collaborator');
  const activeId=`obs_${randomUUID()}`;
  const active=await request('revoked','POST',beginPath,{...uploadBody,upload_id:activeId,path:'recordings/revoked.wav'});
  assert.equal(active.status,200,JSON.stringify(active));
  must(await db.from('workspace_members').delete().eq('workspace_id',workspaceA).eq('user_id',users.revoked.id),'remove active upload collaborator');
  for(const phase of ['chunk','finalize']) {
    const rejected=await request('revoked','POST',`/tongs/workpieces/${workpieceA}/recording-upload/${activeId}/${phase}`,phase==='chunk'?{index:0,total_chunks:1,bytes_base64:wav.toString('base64')}:{});
    assert.equal(rejected.status,403,JSON.stringify(rejected));
  }
  pass('membership revocation during active capture denies continuation and finalization');

  for(const role of ['viewer','unrelated']) {
    const client=createClient(status.API_URL,status.ANON_KEY,{global:{headers:{Authorization:`Bearer ${users[role].token}`}},auth:{persistSession:false,autoRefreshToken:false}}).schema('tongs');
    const direct=await client.from('recording_sessions').insert({workspace_id:workspaceA,title:'Forbidden',created_by:users[role].id,starts_at:new Date().toISOString()});
    assert.ok(direct.error,`Direct Data API denied ${role}`);
    const rpc=await client.rpc('create_recording_session',{p_workspace_id:workspaceA,p_title:'Forbidden',p_created_by:users[role].id,p_calendar_event_id:null});
    assert.ok(rpc.error,`Direct RPC denied ${role}`);
    const registry=await client.rpc('register_verified_workpiece_files_v1',{p_actor_user_id:users.owner.id,p_files:[]});
    assert.ok(registry.error,'Untrusted clients cannot invoke the service-only registry contract');
  }
  pass('direct Data API/RPC viewer and other-tenant writes denied');

  for(const role of ['viewer','unrelated']) {
    const direct=createClient(status.API_URL,status.ANON_KEY,{global:{headers:{Authorization:`Bearer ${users[role].token}`}},auth:{persistSession:false,autoRefreshToken:false}});
    const denied=await direct.storage.from('forge-workpieces').upload(`workpieces/${workpieceA}/notes/direct-forbidden-${role}.json`,Buffer.from('{}'),{contentType:'application/json'});
    assert.ok(denied.error,`Direct Storage write denied ${role}`);
  }
  pass('direct Storage viewer and other-tenant writes denied by real policies');

  // Force two real writers to load the same manifest version. Both successful
  // updates must survive the existing CAS retry rather than losing a file.
  const originalLoad=(service as any).loadManifestOrDefault.bind(service);
  let arrivals=0,release!:()=>void;const barrier=new Promise<void>(resolve=>{release=resolve;});
  (service as any).loadManifestOrDefault=async(cradle:any)=>{
    const manifest=await originalLoad(cradle);
    if(arrivals<2){if(++arrivals===2)release();await barrier;}
    return manifest;
  };
  try {
    const concurrent=await Promise.all(['a','b'].map(suffix=>request('editor','POST',commit,{path:`notes/concurrency-${suffix}.json`,json:{synthetic:suffix},written_by})));
    assert.ok(concurrent.every(response=>response.status===200),JSON.stringify(concurrent));
  } finally {(service as any).loadManifestOrDefault=originalLoad;}
  const mergedBlob=must(await admin.storage.from('forge-workpieces').download(`workpieces/${workpieceA}/manifest.json`),'read concurrent synthetic manifest');
  const mergedBytes=Buffer.from(await mergedBlob.arrayBuffer()),merged=JSON.parse(mergedBytes.toString());
  for(const suffix of ['a','b'])assert.ok(merged.files[`notes/concurrency-${suffix}.json`]);
  const manifestRow=must(await db.from('workpiece_files').select('hash_value,bytes').eq('workpiece_id',workpieceA).eq('path','manifest.json').single(),'read concurrent manifest registry');
  assert.equal(manifestRow.hash_value,createHash('sha256').update(mergedBytes).digest('hex'));
  assert.equal(Number(manifestRow.bytes),mergedBytes.length);
  pass('forced concurrent real Storage commits preserve both files and exact manifest registry hash');

  const ownerDb=createClient(status.API_URL,status.ANON_KEY,{global:{headers:{Authorization:`Bearer ${users.owner.token}`}},auth:{persistSession:false,autoRefreshToken:false}}).schema('tongs');
  const capacity=()=>ownerDb.rpc('read_my_storage_capacity');
  const startCapacity=must(await capacity(),'read synthetic Test storage capacity');
  assert.equal(startCapacity.usage_complete,true);
  const fillerBytes=Number(startCapacity.total_bytes)-Number(startCapacity.used_bytes)-1;
  assert.ok(Number.isSafeInteger(fillerBytes)&&fillerBytes>1024);
  // Synthetic quota metadata only; no large physical file or customer content.
  const fillerKey=`workpieces/${workpieceA}/notes/synthetic-quota-filler.bin`;
  statementAsService(`insert into storage.objects(bucket_id,name,metadata,version) values('forge-workpieces','${fillerKey}',jsonb_build_object('size',${fillerBytes}),'${randomUUID()}');`);
  try {
    const rejected=await request('owner','POST',commit,{path:'notes/over-quota.json',json:{synthetic:'x'.repeat(4096)},written_by});
    assert.equal(rejected.status,409,JSON.stringify(rejected));
    assert.equal(rejected.payload.details.error_code,'storage_capacity_exceeded');
    const full=must(await capacity(),'read enforced synthetic quota');
    assert.ok(Number(full.used_bytes)<=Number(full.total_bytes));
  } finally {statementAsService(`set local storage.allow_delete_query='true';delete from storage.objects where bucket_id='forge-workpieces' and name='${fillerKey}';`);}
  const recovered=await request('owner','POST',commit,{path:'notes/quota-recovered.json',json:{value:1},written_by});
  assert.equal(recovered.status,200,JSON.stringify(recovered));
  const firstUsage=must(await capacity(),'read post-quota recovery usage');
  const overwrite=await request('owner','POST',commit,{path:'notes/quota-recovered.json',json:{value:2},written_by});
  assert.equal(overwrite.status,200,JSON.stringify(overwrite));
  const nextUsage=must(await capacity(),'read overwrite accounting');
  assert.equal(Number(nextUsage.used_bytes),Number(firstUsage.used_bytes),'Equal-sized replacement must not double count retained bytes');
  pass('real Storage quota fails closed, recovers after cleanup and counts replacement bytes once');

  // Revoke after the app check, immediately before the real Storage manifest
  // request. The deferred database guard must reject publication atomically.
  const manifestBefore=must(await admin.storage.from('forge-workpieces').download(`workpieces/${workpieceA}/manifest.json`),'read synthetic manifest');
  const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
  const originalHash=hash(new Uint8Array(await manifestBefore.arrayBuffer()));
  beforeManifest=async()=>{must(await db.from('workspace_members').delete().eq('workspace_id',workspaceA).eq('user_id',users.editor.id),'revoke at publication');};
  const revoked=await request('editor','POST',commit,{path:'notes/revocation.json',json:{synthetic:true},written_by});
  assert.notEqual(revoked.status,200,JSON.stringify(revoked.payload)); assert.equal(beforeManifest,null,'The publication revocation seam was reached');
  const manifestAfter=must(await admin.storage.from('forge-workpieces').download(`workpieces/${workpieceA}/manifest.json`),'read preserved synthetic manifest');
  assert.equal(hash(new Uint8Array(await manifestAfter.arrayBuffer())),originalHash);
  pass('revocation at real Storage publication rejects commit and preserves manifest bytes');
} catch(error) { failure=error; }
finally {
  globalThis.fetch=originalFetch;
  const receipt={schema:'forge.tongs-authorization-certification.v1',candidate:sourceSha,diagnosticOnly:process.env.FORGE_TONGS_AUTH_DIAGNOSTIC==='1',lane:args['--lane'],lineage:'baseline-v1',migration:'20261206100519',status:failure?'FAILED':'PASSED',checks:records,error:failure instanceof Error?failure.message:failure?String(failure):null,hostedExecution:false,financialActivation:false};
  writeFileSync(join(args['--evidence'],`${args['--lane']}-authorization-result.json`),JSON.stringify(receipt,null,2));
  console.log(JSON.stringify({status:receipt.status,candidate:sourceSha,lane:receipt.lane,passed:records.length,error:receipt.error}));
}
if(failure) throw failure;
