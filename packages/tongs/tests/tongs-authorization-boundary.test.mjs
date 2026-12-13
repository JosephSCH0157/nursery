import test from 'node:test';
import assert from 'node:assert/strict';
import { TongsCommitService, createTongsCommitApiHandlerWithService } from '../dist/workpiece-commit-api.js';

const workspace = '11111111-1111-4111-8111-111111111111';
const workpiece = '22222222-2222-4222-8222-222222222222';
const session = '33333333-3333-4333-8333-333333333333';
const written_by = { tool: 'anvil', tool_version: 'test', lane: 'forge-managed' };

function fixture(role = 'editor', media = {}) {
  const effects = [];
  const client = {
    auth: { getUser: async token => token === 'valid'
      ? { data: { user: { id: role === 'owner' ? 'owner' : 'caller' } }, error: null }
      : { data: { user: null }, error: { message: 'invalid token' } } },
    schema: () => ({ from(table) {
      let single = false;
      const filters = [];
      const rows = () => table === 'assets' ? (media.asset && filters.every(([key,value]) => media.asset[key] === value) ? media.asset : null)
        : table === 'workspaces' ? { id: workspace, created_by: 'owner' }
        : table === 'workspace_members' ? (['viewer', 'editor', 'admin'].includes(role) ? { role } : null)
        : table === 'workpiece_files' ? (media.registryMissing ? null : { storage_bucket: 'forge-workpieces', storage_key: `workpieces/${workpiece}/recordings/test.wav`, content_type: 'audio/wav' })
        : { id: session, workspace_id: workspace, starts_at: '2026-01-01T00:00:00Z' };
      let query;
      query = new Proxy({}, { get(_, key) {
        if (key === 'then') return (resolve, reject) => Promise.resolve({ data: single ? rows() : [rows()], error: null }).then(resolve, reject);
        return (...args) => {
          if (key === 'eq') filters.push(args);
          if (key === 'single' || key === 'maybeSingle') single = true;
          if (['insert', 'update', 'delete', 'upsert'].includes(key)) effects.push(`db:${key}`);
          return query;
        };
      } });
      return query;
    } }),
    storage: { from: () => ({
      upload: async () => { effects.push('upload'); return { data: {}, error: null }; },
      download: async () => { effects.push('download'); return { data: new Blob(['{}']), error: null }; },
      createSignedUrl: async () => { effects.push('sign'); return { data: { signedUrl: 'https://synthetic.invalid' }, error: null }; },
    }) },
  };
  const service = new TongsCommitService(client, 'forge-workpieces', null, () => client);
  service.getCradleOrThrow = async () => ({ id: workpiece, workspace_id: workspace });
  service.getRecordingSessionOrThrow = async () => ({ id: session, workspace_id: workspace, starts_at: '2026-01-01T00:00:00Z' });
  service.commitFileBytes = async () => { effects.push('publish'); return {}; };
  service.insertEvent = async () => { effects.push('event'); return {}; };
  return { service, effects };
}

const mutations = [
  ['generic file', s => s.commitFile(workpiece, { path: 'metadata.json', json: {}, written_by })],
  ['workspace file', s => s.commitWorkspaceFile(workspace, { path: 'settings/workspace.json', json: {}, written_by })],
  ['event', s => s.appendEvent(workpiece, { event_name: 'test.event', payload: {}, written_by })],
  ['session update', s => s.updateRecordingSession(session, { title: 'changed' })],
  ['session delete', s => s.deleteRecordingSession(session)],
  ['signing', s => s.createWorkpieceMediaUrl(workpiece, 'recordings/test.wav')],
  ['workspace read', s => s.readWorkspaceJson(workspace, 'settings/workspace.json')],
];
for (const [name, invoke] of mutations) test(`${name}: missing identity is denied before protected effects`, async () => {
  const f = fixture();
  await assert.rejects(invoke(f.service), error => error.status === 401);
  assert.deepEqual(f.effects, []);
});

test('registered ready assets preserve media playback; foreign, pending and unregistered objects cannot be signed', async () => {
  const asset = {id:'asset',workspace_id:workspace,workpiece_id:workpiece,path:'assets/reference.mp4',storage_bucket:'forge-workpieces',storage_key:`workpieces/${workpiece}/assets/reference.mp4`,status:'ready'};
  for (const candidate of [asset,{...asset,workspace_id:'foreign'},{...asset,status:'pending'},null]) {
    const f=fixture('viewer',{registryMissing:true,asset:candidate});
    const operation=f.service.createWorkpieceMediaUrl(workpiece,asset.path,undefined,{userAccessToken:'valid'});
    if(candidate===asset){await operation;assert.deepEqual(f.effects,['sign']);}
    else{await assert.rejects(operation,error=>error.status===404);assert.deepEqual(f.effects,[]);}
  }
});

for (const role of ['nonmember', 'revoked', 'viewer', 'editor', 'admin', 'owner']) {
  test(`generic file: canonical ${role} authority`, async () => {
    const f = fixture(role);
    const operation = f.service.commitFile(workpiece, { path: 'metadata.json', json: {}, written_by, user_access_token: 'valid' });
    if (['editor', 'admin', 'owner'].includes(role)) { await operation; assert.deepEqual(f.effects, ['publish']); }
    else { await assert.rejects(operation, error => error.status === 403); assert.deepEqual(f.effects, []); }
  });
}

test('public dispatcher never accepts a deployment token without end-user identity', async () => {
  let dispatched = false;
  const handler = createTongsCommitApiHandlerWithService({ listRecordingSessionsForPlanner: async () => { dispatched = true; return []; } }, 'deployment');
  const response = await handler(new globalThis.Request('https://synthetic.invalid/tongs/recording-sessions', { headers: { authorization: 'Bearer deployment' } }));
  assert.equal(response.status, 401);
  assert.equal(dispatched, false);
});

test('fabricated identity fails before a generic file effect', async () => {
  const f = fixture('editor');
  await assert.rejects(f.service.commitFile(workpiece, { path: 'metadata.json', json: {}, written_by, user_access_token: 'fabricated' }), error => error.status === 401);
  assert.deepEqual(f.effects, []);
});

for (const role of ['viewer', 'editor', 'admin', 'owner', 'nonmember', 'revoked']) {
  test(`session deletion enforces admin authority for ${role}`, async () => {
    const f = fixture(role);
    const operation = f.service.deleteRecordingSession(session, { userAccessToken: 'valid' });
    if (['admin', 'owner'].includes(role)) { await operation; assert.deepEqual(f.effects, ['db:delete']); }
    else { await assert.rejects(operation, error => error.status === 403); assert.deepEqual(f.effects, []); }
  });
}

test('planner cannot enumerate without a workspace scope', async () => {
  const f = fixture('owner');
  await assert.rejects(f.service.listRecordingSessionsForPlanner({}, { userAccessToken: 'valid' }), error => error.code === 'workspace_scope_required');
  assert.deepEqual(f.effects, []);
});

test('conflicting user headers cannot dispatch an operation', async () => {
  let called = false;
  const handler = createTongsCommitApiHandlerWithService({ listRecordingSessionsForPlanner: async () => { called = true; return []; } });
  const response = await handler(new globalThis.Request('https://synthetic.invalid/tongs/recording-sessions', {
    headers: { 'x-forge-user-token': 'first', 'x-forge-user-authorization': 'Bearer second' },
  }));
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

for (const name of ['getReadyProductionScript','getCanonicalScriptApproval','getWorkpieceImageMap','getWorkpieceVisualPackage','listWorkpieceStorage']) {
  test(`${name}: identity precedes private episode content`,async()=>{
    const f=fixture();
    f.service.getCradleOrThrow=async()=>{f.effects.push('private episode content');throw Error('Protected read reached');};
    await assert.rejects(f.service[name](workpiece),error=>error.status===401);
    assert.deepEqual(f.effects,[]);
  });
}
for(const name of ['transitionAnvilTakeCompletedV2','establishAnvilCaptureAuthority','importHammerRecording']) {
  test(`${name}: fabricated identity cannot reach recording content`,async()=>{
    const f=fixture();
    f.service.getCradleOrThrow=async()=>{f.effects.push('private episode content');throw Error('Protected read reached');};
    await assert.rejects(f.service[name](workpiece,{user_access_token:'fabricated'}),error=>error.status===401);
    assert.deepEqual(f.effects,[]);
  });
}
