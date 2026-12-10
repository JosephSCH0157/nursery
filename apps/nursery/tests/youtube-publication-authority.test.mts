import assert from 'node:assert/strict';
import test from 'node:test';
import { YoutubePublicationWorker } from '../server/publishing/youtube-publication-worker';
import { encryptPublishingCredential } from '../../../packages/tongs/src/server/publishing-credential-crypto';

process.env.FORGE_PUBLISHING_CREDENTIAL_ENCRYPTION_SECRET = 'synthetic-publication-key';
process.env.FORGE_PUBLISHING_CREDENTIAL_KEY_VERSION = 'synthetic';
const generationId = '11111111-1111-4111-8111-111111111111';

function fixture(t: any, options: { state?: string; denyAt?: number; revokeAfterToken?: boolean; transitionDenied?: boolean } = {}) {
  const state = options.state ?? 'queued';
  let guards = 0; let revoked = false;
  const network: string[] = []; const checkpoints: Record<string, any>[] = []; const transitions: Record<string, any>[] = [];
  const refresh = encryptPublishingCredential('synthetic-refresh-token');
  const session = encryptPublishingCredential('https://www.googleapis.com/upload/session/synthetic');
  const claim = {
    disposition: 'claimed', job_id: 'job-1', publication_operation_id: 'operation-1', publication_attempt_id: 'attempt-1',
    connection_id: 'connection-1', state, current_stage: state, transferred_bytes: 0, total_bytes: state === 'queued' ? 0 : 4, attempt_count: 1,
    external_object_id: ['provider_processing','thumbnail','captions'].includes(state) ? 'video-1' : null,
    secret: state === 'video_upload' ? { encrypted_resumable_session_uri: session.ciphertext, session_encryption_key_version: session.encryptionKeyVersion, session_ciphertext_version: session.ciphertextVersion } : {},
    resolved_package: { workpiece_id: 'workpiece-1', title: { text: 'Synthetic title' }, description: { text: 'Synthetic description' }, visibility: 'private',
      assets: [{ kind: 'video', canonical_path: 'media/final.mp4' }, ...(state === 'thumbnail' ? [{ kind: 'thumbnail', canonical_path: 'media/thumbnail.png' }] : []), ...(state === 'captions' ? [{ kind: 'caption', canonical_path: 'media/captions.vtt' }] : [])] },
  };
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)); const body = JSON.parse(String(init?.body ?? '{}'));
    const fn = url.pathname.split('/').at(-1);
    if (fn === 'claim_youtube_publication_job') return Response.json(claim);
    if (fn === 'authorize_youtube_publication_job_dispatch') {
      guards++;
      assert.equal(body.p_job_id, 'job-1'); assert.equal(body.p_worker_id, 'worker-1'); assert.equal(body.p_expected_connection_id, 'connection-1');
      if (guards > 1) assert.equal(body.p_credential_generation_id, generationId);
      return Response.json({ authorized: !revoked && guards !== options.denyAt });
    }
    if (fn === 'get_publishing_credential_execution_authority') return Response.json({ encrypted_refresh_token: refresh.ciphertext, encryption_key_version: refresh.encryptionKeyVersion, ciphertext_version: refresh.ciphertextVersion, credential_generation_id: generationId });
    if (fn === 'checkpoint_youtube_publication_job') { checkpoints.push(body); return Response.json({ disposition: 'checkpointed' }); }
    if (fn === 'record_publication_attempt_transition') { transitions.push(body); return Response.json({ disposition: options.transitionDenied ? 'blocked' : 'recorded' }); }
    if (fn === 'workpiece_files') return Response.json({ storage_bucket: 'synthetic', storage_key: 'final.mp4', bytes: 4, content_type: 'video/mp4', hash_value: 'synthetic' });
    throw new Error(`Unexpected DB request ${url.pathname}`);
  });
  const providerFetch: typeof fetch = async (input, init) => {
    const url = String(input); assert.equal(init?.redirect, 'error');
    if (url === 'https://oauth2.googleapis.com/token') { network.push('token'); if (options.revokeAfterToken) revoked = true; return Response.json({ access_token: 'synthetic-access-token' }); }
    if (url.startsWith('https://db.invalid/storage/')) {
      network.push('storage'); const range = new Headers(init?.headers).get('range')?.match(/^bytes=(\d+)-(\d+)$/);
      assert.ok(range); return new Response(new Uint8Array([1,2,3,4]).slice(Number(range[1]), Number(range[2]) + 1));
    }
    if (url.includes('/videos?part=processingDetails')) { network.push('processing'); return Response.json({ items: [{ processingDetails: { processingStatus: 'succeeded' } }] }); }
    if (url.includes('/thumbnails/set')) { network.push('thumbnail'); return Response.json({}); }
    if (url.includes('/captions?')) { network.push('captions'); return Response.json({}); }
    if (url.includes('/videos?uploadType=resumable')) { network.push('init'); return new Response(null, { status: 200, headers: { location: 'https://www.googleapis.com/upload/session/synthetic' } }); }
    if (url.includes('/upload/session/synthetic')) {
      if (new Headers(init?.headers).get('content-range') === 'bytes */4') { network.push('reconcile'); return new Response(null, { status: 308, headers: { range: 'bytes=0-0' } }); }
      assert.equal(new Headers(init?.headers).get('content-range'), 'bytes 1-3/4');
      assert.equal((init?.body as Uint8Array).byteLength, 3);
      network.push('upload'); return Response.json({ id: 'video-1' });
    }
    throw new Error(`Unexpected provider request ${url}`);
  };
  const worker = new YoutubePublicationWorker({ supabaseUrl: 'https://db.invalid', serviceRoleKey: 'synthetic-service-key', googleClientId: 'synthetic-client', googleClientSecret: 'synthetic-secret', fetchImpl: providerFetch });
  return { worker, network, checkpoints, transitions, guards: () => guards };
}

for (const state of ['queued','video_upload','provider_processing','thumbnail','captions']) {
  test(`legitimate ${state} publishing stage retains authority checks`, async t => {
    const f = fixture(t, { state });
    assert.deepEqual(await f.worker.runOne('worker-1'), { worked: true, jobId: 'job-1' });
    assert.ok(f.network.length >= 2);
    assert.equal(f.guards(), f.network.length + 1);
    assert.equal(f.checkpoints.at(-1)?.p_retryable, false);
    assert.notEqual(f.checkpoints.at(-1)?.p_state, 'blocked');
  });
  test(`revoked authority denies ${state} before any provider or Storage request`, async t => {
    const f = fixture(t, { state, denyAt: 1 });
    await f.worker.runOne('worker-1');
    assert.deepEqual(f.network, []);
    assert.equal(f.checkpoints.at(-1)?.p_state, 'blocked');
    assert.equal(f.checkpoints.at(-1)?.p_retryable, false);
  });
}

test('revocation following token refresh prevents all subsequent Storage/upload calls', async t => {
  const f = fixture(t, { revokeAfterToken: true });
  await f.worker.runOne('worker-1');
  assert.deepEqual(f.network, ['token']);
  assert.equal(f.checkpoints.at(-1)?.p_state, 'blocked');
});

test('rejected operation/attempt transition prevents publication dispatch', async t => {
  const f = fixture(t, { transitionDenied: true });
  await f.worker.runOne('worker-1');
  assert.deepEqual(f.network, ['token']);
  assert.equal(f.transitions.length, 1);
});
