import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { buildHammerHistoryAtomicComponentStoragePath, coordinateHammerHistoryAtomicComponentHead, fingerprintHammerHistoryAtomicRequest } from "../dist/hammer-history-atomic-coordinator.js";

const enc = (value) => new TextEncoder().encode(JSON.stringify(value));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const token = "2026-08-21 18:22:33.123456+00";
const components = ["audio", "editorial_authority", "transcript", "visual_placements", "visual_timeline"];

test("head bytes must describe the validated envelope even with a matching digest", async () => {
  const f = await fixture();
  const { request } = f;
  request.head.serialized_bytes = enc({ ...request.envelope, sequence: 99 });
  request.head.bytes = request.head.serialized_bytes.length;
  request.head.sha256 = sha(request.head.serialized_bytes);
  request.operation_fingerprint = await fingerprintHammerHistoryAtomicRequest(request);
  assert.equal((await coordinateHammerHistoryAtomicComponentHead(f)).code, "history_epoch_atomic_envelope_conflict");
  assert.equal(f.state.writes, 0);
});

test("a correctly fingerprinted but divergent active head fails before staging", async () => {
  const f = await fixture();
  const { request } = f;
  const id = randomUUID();
  const patch = { op: "replace", path: "/playheadSec", value: 1 };
  request.history.entries.push({
    id, parentEntryId: null, timestamp: request.history.createdAt, label: "Fixture", kind: "editor_state_change",
    forwardPatch: [patch], inversePatch: [{ ...patch, value: 0 }], resultStateHash: "hammer-state:33333333",
  });
  request.history.headEntryId = id;
  request.history.undoStack.push(id);
  request.head.serialized_bytes = enc(request.envelope);
  request.head.bytes = request.head.serialized_bytes.length;
  request.head.sha256 = sha(request.head.serialized_bytes);
  request.operation_fingerprint = await fingerprintHammerHistoryAtomicRequest(request);
  const result = await coordinateHammerHistoryAtomicComponentHead(f);
  assert.equal(result.code, "history_epoch_atomic_history_invalid");
  assert.equal(f.state.writes, 0);
  assert.equal(f.state.commits, 0);
});

async function fixture(options = {}) {
  const ids = Object.fromEntries(["workspace","workpiece","recording","revision","user","epoch","head","transition"].map((key) => [key, randomUUID()]));
  const parentPath = `hammer/revisions/${ids.revision}/history/epochs/${ids.epoch}.v1.json`;
  const authority = {};
  for (const [index, component] of components.entries()) authority[component] = { workpiece_id: ids.workpiece, path: `hammer/revisions/${ids.revision}/${component}.v1.json`, sha256: String(index + 1).repeat(64), bytes: 100 + index, registry_revision: 4, registry_updated_at: token, content_type: "application/json" };
  const lanes = options.multiple ? ["transcript", "visual_placements"] : ["visual_placements"];
  const changes = lanes.map((component, index) => {
    const bytes = enc({ schema: `synthetic.${component}`, workspace_id: ids.workspace, workpiece_id: ids.workpiece, recording_revision_id: ids.revision, value: index + 1 });
    const current = authority[component];
    return { component, path: current.path, expected: { sha256: current.sha256, bytes: current.bytes, revision: current.registry_revision, updated_at: current.registry_updated_at, storage_bucket: "forge-workpieces", storage_key: options.expectedStorageKey?.(component, ids, current) ?? `workpieces/${ids.workpiece}/${current.path}` }, next: { sha256: sha(bytes), bytes: bytes.length, revision: current.registry_revision + 1, updated_at: "2026-08-21T18:22:34.999999Z", storage_bucket: "forge-workpieces", storage_key: `workpieces/${ids.workpiece}/${buildHammerHistoryAtomicComponentStoragePath(ids.head, component)}` }, content_type: "application/json", serialized_bytes: bytes };
  });
  const frozenChanges = changes.map(({ serialized_bytes: _bytes, content_type: _content, ...change }) => { void _bytes; void _content; return change; });
  const resultAuthority = structuredClone(authority);
  for (const change of changes) resultAuthority[change.component] = { workpiece_id: ids.workpiece, path: change.path, sha256: change.next.sha256, bytes: change.next.bytes, registry_revision: change.next.revision, registry_updated_at: change.next.updated_at, content_type: "application/json" };
  const history = { version:1,workpieceId:ids.workpiece,sessionId:randomUUID(),baseRevisionId:"hammer-state:11111111",createdAt:"2026-08-21T18:00:00.000001Z",updatedAt:"2026-08-21T18:01:00.000001Z",headEntryId:null,entries:[],checkpoints:[],undoStack:[],redoStack:[] };
  const headPath = `hammer/revisions/${ids.revision}/history/epochs/${ids.epoch}/heads/${ids.head}.history.v1.json`;
  const envelope = { schema:"forge.hammer-history-epoch-head",schema_version:1,workspace_id:ids.workspace,workpiece_id:ids.workpiece,canonical_recording_id:ids.recording,recording_revision_id:ids.revision,epoch_id:ids.epoch,head_id:ids.head,sequence:1,creation:{created_at:"2026-08-21T18:01:00.000001Z",initiating_user_id:ids.user},epoch_anchor:{path:parentPath,sha256:"a".repeat(64)},parent:{head_id:null,path:parentPath,sha256:"a".repeat(64),registry_revision:7,registry_updated_at:token},base:{editor_state_hash:"hammer-state:11111111",component_sha256:Object.fromEntries(components.map((c)=>[c,authority[c].sha256]))},result:{editor_state_hash:"hammer-state:22222222",component_authority:resultAuthority,hash_algorithm:"canonical-json-v1"},history,boundary:{prior_history_status:"unavailable",merged:false,traversable:false,statement:"Prior undo history is unavailable and was not merged into this epoch."},component_changes:frozenChanges,artifact:{} };
  const headBytes = enc(envelope); envelope.artifact = { path:headPath,sha256:sha(headBytes),bytes:headBytes.length,registry_revision:1,registry_updated_at:"2026-08-21T18:22:35.888888Z" };
  const finalHeadBytes = enc(envelope); envelope.artifact = { ...envelope.artifact, sha256:sha(finalHeadBytes), bytes:finalHeadBytes.length };
  const serialized = enc(envelope); envelope.artifact = { ...envelope.artifact, sha256:sha(serialized), bytes:serialized.length };
  // The artifact projection is metadata about these exact bytes; freeze once after its final deterministic value.
  const head = { head_id:ids.head,path:headPath,sha256:sha(enc(envelope)),bytes:enc(envelope).length,registry_revision:1,registry_updated_at:"2026-08-21T18:22:35.888888Z",content_type:"application/json",serialized_bytes:enc(envelope) };
  envelope.artifact = { path:head.path,sha256:head.sha256,bytes:head.bytes,registry_revision:head.registry_revision,registry_updated_at:head.registry_updated_at };
  head.serialized_bytes = enc(envelope); head.sha256 = sha(head.serialized_bytes); head.bytes = head.serialized_bytes.length;
  envelope.artifact = { path:head.path,sha256:head.sha256,bytes:head.bytes,registry_revision:head.registry_revision,registry_updated_at:head.registry_updated_at };
  head.serialized_bytes = enc(envelope); head.sha256 = sha(head.serialized_bytes); head.bytes = head.serialized_bytes.length;
  // Coordinator authenticates the supplied immutable bytes, while the database validates the envelope fields.
  const request = { workspace_id:ids.workspace,workpiece_id:ids.workpiece,canonical_recording_id:ids.recording,recording_revision_id:ids.revision,initiating_user_id:ids.user,idempotency_key:`history-atomic:${ids.head}`,operation_fingerprint:"0".repeat(64),expected_revision_updated_at:token,expected_history_path:parentPath,parent:{head_id:null,path:parentPath,sequence:0,sha256:"a".repeat(64),bytes:2048,registry_revision:7,registry_updated_at:token,content_type:"application/json"},component_authority:authority,component_changes:changes,head,envelope,history };
  request.operation_fingerprint = await fingerprintHammerHistoryAtomicRequest(request);
  const state = { objects:new Map(), committed:false, writes:0, commits:0, reads:0, compensations:0, replace:false };
  const readback = () => state.committed ? { outcome:"committed",idempotency_key:request.idempotency_key,operation_fingerprint:request.operation_fingerprint,transition_id:ids.transition,epoch_id:ids.epoch,head_id:ids.head,workspace_id:ids.workspace,workpiece_id:ids.workpiece,canonical_recording_id:ids.recording,recording_revision_id:ids.revision,sequence:1,envelope:request.envelope,component_changes:frozenChanges,result_component_authority:resultAuthority,result_editor_state_hash:"hammer-state:22222222",parent:{head_id:null,path:parentPath,sequence:0,sha256:"a".repeat(64),bytes:2048,registry_revision:7,registry_updated_at:token,content_type:"application/json"},head:{head_id:ids.head,path:headPath,sha256:head.sha256,bytes:head.bytes,registry_revision:1,registry_updated_at:head.registry_updated_at,content_type:"application/json"},history_path:headPath,revision_updated_at:"2026-08-21 18:22:36.777777+00" } : { outcome:"absent",conclusive:true };
  const adapter = { async readOperation(){state.reads++; if(options.readbackMismatch && state.committed) return {...readback(),operation_fingerprint:"f".repeat(64)}; return readback();},async readStagedObject(expected){return state.objects.get(expected.storage_key)??null;},async createStagedObject(expected){state.writes++;state.objects.set(expected.storage_key,structuredClone(expected));return structuredClone(expected);},async commit(){state.commits++;if(options.ambiguous){if(options.commitBeforeThrow)state.committed=true;throw new Error("timeout");}if(options.conflict)return {outcome:"conflict",code:options.conflict,terminal:true,retryable:false};state.committed=true;return {outcome:"committed"};},async compensate({object}){state.compensations++;if(options.refuseCompensation)return "referenced";if(state.replace)return "replacement";state.objects.delete(object.storage_key);return "removed";} };
  return { request,adapter,state,ids };
}

test("successful single and multiple component plans stage and commit atomically",async()=>{for(const multiple of [false,true]){const f=await fixture({multiple});const result=await coordinateHammerHistoryAtomicComponentHead(f);assert.equal(result.outcome,"committed");assert.equal(f.state.writes,f.request.component_changes.length+1);assert.equal(f.state.commits,1);}});
test("canonical authority and promoted operation-owned authority support first edit, reopen, undo, and redo",async()=>{
  const canonical=await fixture();assert.equal((await coordinateHammerHistoryAtomicComponentHead(canonical)).outcome,"committed");
  for(const phase of ["second-edit","undo","redo"]){const priorOperation=randomUUID();const f=await fixture({expectedStorageKey:(component,ids)=>`workpieces/${ids.workpiece}/${buildHammerHistoryAtomicComponentStoragePath(priorOperation,component)}`});assert.equal((await coordinateHammerHistoryAtomicComponentHead(f)).outcome,"committed",phase);}
});
test("promoted authority grammar rejects foreign identities, operations, traversal, reserved paths, and wrong lanes",async()=>{
  const invalid=[
    ()=>`workpieces/${randomUUID()}/hammer/staging/history-atomic/${randomUUID()}/visual_placements.json`,
    (_component,ids)=>`workpieces/${ids.workpiece}/hammer/staging/history-atomic/not-an-operation/visual_placements.json`,
    (_component,ids)=>`workpieces/${ids.workpiece}/hammer/staging/history-atomic/${randomUUID()}/../visual_placements.json`,
    (_component,ids)=>`workpieces/${ids.workpiece}/hammer/revisions/${ids.revision}/history/epochs/${randomUUID()}.v1.json`,
    (_component,ids)=>`workpieces/${ids.workpiece}/hammer/staging/history-atomic/${randomUUID()}/transcript.json`,
    (_component,ids)=>`workpieces/${ids.workpiece}/arbitrary/${randomUUID()}.json`,
  ];
  for(const expectedStorageKey of invalid){const f=await fixture({expectedStorageKey});const result=await coordinateHammerHistoryAtomicComponentHead(f);assert.equal(result.code,"history_epoch_atomic_component_plan_invalid");assert.equal(f.state.writes,0);}
  const foreignRevision=await fixture();foreignRevision.request.component_changes[0].path=`hammer/revisions/${randomUUID()}/visual_placements.v1.json`;assert.equal((await coordinateHammerHistoryAtomicComponentHead(foreignRevision)).code,"history_epoch_atomic_component_plan_invalid");
  for(const path of [`hammer/revisions/${randomUUID()}/history/archive/file.json`,`hammer/revisions/${randomUUID()}/../visual_placements.json`]){const f=await fixture();const revision=f.ids.revision;const invalidPath=path.replace(/^hammer\/revisions\/[^/]+/,`hammer/revisions/${revision}`);const change=f.request.component_changes[0];f.request.component_authority[change.component].path=invalidPath;change.path=invalidPath;change.expected.storage_key=`workpieces/${f.ids.workpiece}/${invalidPath}`;assert.equal((await coordinateHammerHistoryAtomicComponentHead(f)).code,"history_epoch_atomic_component_authority_invalid");}
});
test("stale promoted tuples fail at CAS and compensation never removes prior promoted authority",async()=>{
  const priorKeyHolder={key:""};const f=await fixture({conflict:"history_epoch_atomic_component_conflict",expectedStorageKey:(component,ids)=>{priorKeyHolder.key=`workpieces/${ids.workpiece}/${buildHammerHistoryAtomicComponentStoragePath(randomUUID(),component)}`;return priorKeyHolder.key;}});
  const marker={path:"prior-authority",operation_id:"prior"};f.state.objects.set(priorKeyHolder.key,marker);const result=await coordinateHammerHistoryAtomicComponentHead(f);assert.equal(result.code,"history_epoch_atomic_component_conflict");assert.equal(f.state.objects.get(priorKeyHolder.key),marker);assert.equal(f.state.objects.size,1);
});
test("exact independent replay is already committed with no further write or RPC",async()=>{const f=await fixture();assert.equal((await coordinateHammerHistoryAtomicComponentHead(f)).outcome,"committed");const counts=[f.state.writes,f.state.commits];assert.equal((await coordinateHammerHistoryAtomicComponentHead({request:structuredClone(f.request),adapter:f.adapter})).outcome,"already_committed");assert.deepEqual([f.state.writes,f.state.commits],counts);});
test("changed replay and parent byte changes fail closed through readback",async()=>{const f=await fixture();await coordinateHammerHistoryAtomicComponentHead(f);const changed=structuredClone(f.request);changed.parent.bytes++;assert.equal((await coordinateHammerHistoryAtomicComponentHead({request:changed,adapter:f.adapter})).code,"history_epoch_atomic_fingerprint_conflict");});
test("unchanged, duplicate lane, and duplicate path plans are rejected before staging",async()=>{for(const mutate of [r=>r.component_changes[0].next.sha256=r.component_changes[0].expected.sha256,r=>r.component_changes.push(structuredClone(r.component_changes[0])),r=>{const x=structuredClone(r.component_changes[0]);x.component="transcript";r.component_changes.push(x);}]){const f=await fixture();mutate(f.request);const result=await coordinateHammerHistoryAtomicComponentHead(f);assert.equal(result.code,"history_epoch_atomic_component_plan_invalid");assert.equal(f.state.writes,0);}});
test("timezone-free and malformed microsecond tokens fail while exact PostgreSQL tokens survive",async()=>{const bad=await fixture();bad.request.expected_revision_updated_at="2026-08-21T18:22:33";assert.equal((await coordinateHammerHistoryAtomicComponentHead(bad)).code,"history_epoch_atomic_request_invalid");const good=await fixture();assert.equal((await coordinateHammerHistoryAtomicComponentHead(good)).outcome,"committed");assert.equal(good.request.parent.registry_updated_at,token);});
test("create-only exact reuse writes nothing and mismatches fail closed",async()=>{const exact=await fixture();for(const change of exact.request.component_changes){const expected={path:buildHammerHistoryAtomicComponentStoragePath(exact.request.head.head_id,change.component),storage_bucket:change.next.storage_bucket,storage_key:change.next.storage_key,content_type:"application/json",sha256:change.next.sha256,bytes:change.next.bytes,serialized_bytes:change.serialized_bytes,operation_id:exact.request.idempotency_key};exact.state.objects.set(expected.storage_key,expected);}assert.equal((await coordinateHammerHistoryAtomicComponentHead(exact)).outcome,"committed");assert.equal(exact.state.writes,1);const bad=await fixture();const c=bad.request.component_changes[0];bad.state.objects.set(c.next.storage_key,{path:"foreign",storage_bucket:c.next.storage_bucket,storage_key:c.next.storage_key,content_type:"application/json",sha256:c.next.sha256,bytes:c.next.bytes,serialized_bytes:c.serialized_bytes,operation_id:bad.request.idempotency_key});assert.equal((await coordinateHammerHistoryAtomicComponentHead(bad)).code,"history_epoch_atomic_staged_object_conflict");});
test("ambiguous commit resolves only through expanded readback and never retries",async()=>{const committed=await fixture({ambiguous:true,commitBeforeThrow:true});assert.equal((await coordinateHammerHistoryAtomicComponentHead(committed)).outcome,"committed");assert.equal(committed.state.commits,1);const absent=await fixture({ambiguous:true});assert.equal((await coordinateHammerHistoryAtomicComponentHead(absent)).outcome,"ambiguous_unresolved");assert.equal(absent.state.compensations,0);});
test("mismatched readback is terminal and never reconstructed from tables",async()=>{const f=await fixture({ambiguous:true,commitBeforeThrow:true,readbackMismatch:true});assert.equal((await coordinateHammerHistoryAtomicComponentHead(f)).code,"history_epoch_atomic_readback_mismatch");assert.equal(f.state.commits,1);});
test("terminal outcomes compensate owned objects and preserve referenced replacements",async()=>{const safe=await fixture({conflict:"history_epoch_atomic_pointer_conflict"});assert.equal((await coordinateHammerHistoryAtomicComponentHead(safe)).code,"history_epoch_atomic_pointer_conflict");assert.equal(safe.state.objects.size,0);const guarded=await fixture({conflict:"history_epoch_atomic_pointer_conflict",refuseCompensation:true});assert.equal((await coordinateHammerHistoryAtomicComponentHead(guarded)).code,"history_epoch_atomic_compensation_conflict");assert.ok(guarded.state.objects.size>0);});
test("complete canonical component authority and revision-scoped paths are mandatory",async()=>{
  const missing=await fixture();delete missing.request.component_authority.audio;assert.equal((await coordinateHammerHistoryAtomicComponentHead(missing)).code,"history_epoch_atomic_component_authority_invalid");
  const foreign=await fixture();foreign.request.component_authority.audio.path="hammer/revisions/foreign/audio.json";assert.equal((await coordinateHammerHistoryAtomicComponentHead(foreign)).code,"history_epoch_atomic_component_authority_invalid");
  const mutable=await fixture();mutable.request.component_changes[0].next.storage_key=`workpieces/${mutable.ids.workpiece}/hammer/revisions/mutable.json`;assert.equal((await coordinateHammerHistoryAtomicComponentHead(mutable)).code,"history_epoch_atomic_component_plan_invalid");
});
test("every frozen CAS conflict is terminal and leaves canonical mutation to the database boundary",async()=>{for(const code of ["history_epoch_atomic_revision_conflict","history_epoch_atomic_pointer_conflict","history_epoch_atomic_parent_conflict","history_epoch_atomic_component_conflict"]){const f=await fixture({conflict:code});const result=await coordinateHammerHistoryAtomicComponentHead(f);assert.equal(result.code,code);assert.equal(f.state.commits,1);assert.equal(f.state.objects.size,0);}});
test("post-commit readback loss is ambiguous and never compensates committed candidates",async()=>{const f=await fixture();let calls=0;const read=f.adapter.readOperation;f.adapter.readOperation=async(...args)=>{calls++;if(calls>1)throw new Error("readback unavailable");return read(...args);};const result=await coordinateHammerHistoryAtomicComponentHead(f);assert.equal(result.outcome,"ambiguous_unresolved");assert.equal(f.state.compensations,0);assert.equal(f.state.commits,1);assert.ok(f.state.objects.size>0);});
test("staged object reuse requires exact operation ownership",async()=>{const f=await fixture();const change=f.request.component_changes[0];const expected={path:buildHammerHistoryAtomicComponentStoragePath(f.request.head.head_id,change.component),storage_bucket:change.next.storage_bucket,storage_key:change.next.storage_key,content_type:"application/json",sha256:change.next.sha256,bytes:change.next.bytes,serialized_bytes:change.serialized_bytes,operation_id:null};f.state.objects.set(expected.storage_key,expected);assert.equal((await coordinateHammerHistoryAtomicComponentHead(f)).code,"history_epoch_atomic_staged_object_conflict");assert.equal(f.state.commits,0);});
