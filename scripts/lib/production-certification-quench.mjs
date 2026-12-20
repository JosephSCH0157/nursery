// Generated prerequisites on an actual governed full-tail database. No provider dispatch.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const quote=x=>"'"+String(x).replaceAll("'","''")+"'";
const hash=x=>createHash('sha256').update(x).digest('hex');
export function quenchFixtureIds(operationId,lane){
 assert.match(operationId,/^[a-f0-9-]{36}$/);assert.ok(['permissive','restrictive'].includes(lane));
 const id=label=>{const h=hash(operationId+':'+lane+':quench:'+label);return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;};
 return Object.fromEntries(['owner','outsider','workspace','workpiece','binding','set','asset1','asset2','asset3','candidate1','candidate2','candidate3'].map(k=>[k,id(k)]));
}

export async function runProductionQuenchFixture({sql,record,operationId,lane,target}){
 assert.equal(typeof sql,'function');assert.equal(typeof record,'function');
 assert.match(target.containerId,/^[a-f0-9]{64}$/);assert.match(target.systemIdentifier,/^\d+$/);assert.equal(target.database,'postgres');
 const x=quenchFixtureIds(operationId,lane),q=Object.fromEntries(Object.entries(x).map(([k,v])=>[k,quote(v)]));
 const op=quote(operationId+':'+lane+':quench-decision'),dest="'81000000-0000-4000-8000-000000000001'",cap="'82000000-0000-4000-8000-000000000001'";
 const metadataHash=hash('generated metadata'),assetHash=hash('generated thumbnail fixture');
 const recipe=i=>quote(JSON.stringify({id:x['candidate'+i],revision:1,concept_revision_id:x['candidate'+i],title_id:x['candidate'+i],title_revision:1,title_text:'Generated Quench title '+i}))+'::jsonb';
 const recipeDigest=i=>`encode(extensions.digest(convert_to((${recipe(i)})::text,'UTF8'),'sha256'),'hex')`;
 const manifest=JSON.stringify({packet_kind:'quench_release_packet',workspace_id:x.workspace,workpiece_id:x.workpiece});
 const manifestHash=hash(manifest),hex=Buffer.from(manifest).toString('hex');
 // Seeds are explicitly generated prerequisites, not a claim that candidate creation or
 // thumbnail rendering was exercised. All real table constraints/triggers remain on.
 await sql(`begin;
 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
 values(${q.owner},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(x.owner+'@example.test')},'',now(),now(),now()),
 (${q.outsider},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(x.outsider+'@example.test')},'',now(),now(),now());
 insert into tongs.workspaces(id,name,created_by,org_id) values(${q.workspace},'Generated Quench workspace',${q.owner},(select id from tongs.orgs where personal_owner_user_id=${q.owner}));
 insert into tongs.episodes(id,workspace_id,label) values(${q.workpiece},${q.workspace},'Generated Quench certification');
 insert into tongs.workpiece_brand_bindings(id,workspace_id,workpiece_id,revision,state,mutation_reason,operation_id,operation_fingerprint,created_by)
 values(${q.binding},${q.workspace},${q.workpiece},1,'disabled','disable',${quote(operationId+':'+lane+':binding')},repeat('b',64),${q.owner});
 ${[1,2,3].map(i=>`insert into tongs.assets(id,workspace_id,workpiece_id,path,mime_type,bytes,storage_key,provider,prompt,created_by,asset_kind,status,content_hash,ready_at,metadata_json)
 values(${q['asset'+i]},${q.workspace},${q.workpiece},'generated/quench-${i}.png','image/png',1,${quote(x.workpiece+'/generated/quench-'+i+'.png')},'generated-fixture','Generated fixture',${q.owner},'thumbnail_composite','ready','${assetHash}',now(),jsonb_build_object('recipe_snapshot',${recipe(i)},'recipe_snapshot_hash',${recipeDigest(i)}));
 insert into tongs.thumbnail_candidate_revisions(id,workspace_id,workpiece_id,recipe_id,recipe_revision,recipe_hash,title_revision_id,title_revision,concept_revision_id,base_artwork_asset_id,base_artwork_content_hash,structural_composition_fingerprint,structural_fingerprint_version,composite_asset_id,composite_content_hash,candidate_binding_id,candidate_binding_revision,readability_contract_version,readability_evaluator_version,readability_evidence_hash,compositor_version,canonical_content_hash,committed_by)
 values(${q['candidate'+i]},${q.workspace},${q.workpiece},${q['candidate'+i]},1,${recipeDigest(i)},tongs.thumbnail_title_revision_identity(${recipe(i)}),1,${q['candidate'+i]},${q['asset'+i]},'${assetHash}',repeat('${i}',64),'forge.thumbnail-structural-composition.v1',${q['asset'+i]},'${assetHash}',${q.binding},1,'forge.thumbnail-readability.v1','generated-fixture',repeat('a',64),'generated-fixture',repeat('${i}',64),${q.owner});`).join('\n')}
 insert into tongs.thumbnail_candidate_sets(id,workspace_id,workpiece_id,revision,candidate_count,content_hash,distinction_contract_version,operation_id,operation_fingerprint,committed_by)
 values(${q.set},${q.workspace},${q.workpiece},1,3,repeat('c',64),'forge.thumbnail-candidate-distinction.v1',${quote(operationId+':'+lane+':set')},repeat('d',64),${q.owner});
 ${[1,2,3].map(i=>`insert into tongs.thumbnail_candidate_set_members(workspace_id,workpiece_id,candidate_set_id,candidate_revision_id,candidate_ordinal,created_by) values(${q.workspace},${q.workpiece},${q.set},${q['candidate'+i]},${i},${q.owner});`).join('\n')}
 insert into tongs.workpiece_files(workpiece_id,path,content_type,bytes,hash_value,storage_key,written_by_tool,written_by_tool_version,written_by_lane,revision)
 values(${q.workpiece},'hammer/release-packet/manifest.v1.json','application/json',${Buffer.byteLength(manifest)},'${manifestHash}',${quote(x.workpiece+'/manifest.json')},'generated-fixture','1','synthetic',1),
 (${q.workpiece},'metadata.json','application/json',1,'${metadataHash}',${quote(x.workpiece+'/metadata.json')},'generated-fixture','1','synthetic',1);
 commit;`,{label:'quench-generated-prerequisites'});
 const json=async(text,label)=>JSON.parse(await sql(text,{label}));
 const derived=await json(`select jsonb_build_object('count',count(*),'styleDerived',coalesce(bool_and(style_source='forge_standard' and style_provenance_hash ~ '^[a-f0-9]{64}$' and canonical_hash_version='v2'),false),'workspaceOwner',(select count(*)=1 from tongs.workspace_members where workspace_id=${q.workspace} and user_id=${q.owner} and role='owner'),'organizationOwner',exists(select 1 from tongs.workspaces w join tongs.org_members m on m.org_id=w.org_id where w.id=${q.workspace} and m.user_id=${q.owner} and m.org_role='owner')) from tongs.thumbnail_candidate_revisions where workspace_id=${q.workspace} and workpiece_id=${q.workpiece};`,'quench-trigger-derived-style-and-ownership');
 assert.deepEqual(derived,{count:3,styleDerived:true,workspaceOwner:true,organizationOwner:true});
 const snap=await json(`select tongs.snapshot_quench_release_manifest(${q.workspace},${q.workpiece},1,decode('${hex}','hex'),'${manifestHash}',${quote(manifest)}::jsonb,'{"valid":true}'::jsonb,'ready',true);`,'quench-real-manifest-snapshot');
 assert.equal(snap.disposition,'verified');assert.match(snap.manifest_snapshot_id,/^[a-f0-9-]{36}$/);
 const assignments=quote(JSON.stringify([{candidate_revision_id:x.candidate1,assignment_role:'selected',assignment_ordinal:1}]));
 const call=(fingerprint,expected='null',revision=0)=>`tongs.commit_quench_release_decision(${q.workspace},${q.workpiece},${dest},${expected},${revision},'single_candidate','selected',${quote(snap.manifest_snapshot_id)},1,'${metadataHash}',${q.set},${q.binding},${cap},${assignments}::jsonb,${op},${quote(fingerprint)})`;
 const actor=(id,expression)=>`begin;set local role authenticated;set local request.jwt.claim.sub=${quote(id)};select ${expression};commit;`;
 // The public RPC supplies the canonical retry fingerprint on mismatch; this
 // first call may initialize the decision sequence, but must commit no decision
 // or receipt. It is not a claim that every internal row was rolled back.
 const mismatch=await json(actor(x.owner,call('0'.repeat(64))),'quench-fingerprint-rejection');
 assert.equal(mismatch.disposition,'operation_conflict');assert.equal(mismatch.code,'operation_fingerprint_mismatch');assert.match(mismatch.canonical_fingerprint,/^[a-f0-9]{64}$/);
 assert.equal(await sql(`select count(*) from tongs.quench_release_operation_receipts where operation_id=${op};`,{label:'quench-no-partial-receipt'}),'0');
 assert.equal(await sql(`select count(*) from tongs.quench_release_decision_revisions where workspace_id=${q.workspace} and workpiece_id=${q.workpiece};`,{label:'quench-no-decision-on-conflict'}),'0');
 const fingerprint=mismatch.canonical_fingerprint;
 const committed=await json(actor(x.owner,call(fingerprint)),'quench-authorized-commit');
 assert.equal(committed.disposition,'committed');assert.equal(committed.decision_revision,1);assert.equal(committed.applicability.state,'current');
 assert.match(committed.decision_id,/^[a-f0-9-]{36}$/);
 // sql() opens a fresh psql connection each time, proving committed persistence
 // and reload applicability rather than reading within an uncommitted test txn.
 const persisted=await json(actor(x.owner,`jsonb_build_object('receipt_count',(select count(*) from tongs.quench_release_operation_receipts where operation_id=${op}),'decision_count',(select count(*) from tongs.quench_release_decision_revisions where id=${quote(committed.decision_id)}),'applicability',tongs.quench_release_decision_applicability(${quote(committed.decision_id)}))`),'quench-fresh-session-persistence');
 assert.equal(persisted.receipt_count,1);assert.equal(persisted.decision_count,1);assert.equal(persisted.applicability.state,'current');
 const replay=await json(actor(x.owner,call(fingerprint)),'quench-fresh-session-replay');assert.equal(replay.disposition,'replayed');assert.equal(replay.decision_id,committed.decision_id);
 const denied=await json(actor(x.outsider,call(fingerprint)),'quench-nonmember-replay-denied');assert.deepEqual(denied,{disposition:'denied',code:'editor_required'});
 const hidden=await sql(actor(x.outsider,`count(*) from tongs.quench_release_operation_receipts where operation_id=${op}`),{label:'quench-nonmember-RLS'});assert.equal(hidden,'0');
 await sql(`do $$begin begin update tongs.quench_release_operation_receipts set immutable_result_json='{}' where operation_id=${op};raise exception 'fixture mutation unexpectedly accepted';exception when sqlstate '55000' then null;end;end$$;`,{label:'quench-receipt-immutable'});
 await sql(`begin;update tongs.workpiece_files set revision=revision+1,hash_value=repeat('e',64) where workpiece_id=${q.workpiece} and path='metadata.json';commit;`,{label:'quench-metadata-advance'});
 const stale=await json(actor(x.owner,call(fingerprint)),'quench-stale-replay');assert.equal(stale.disposition,'replayed');assert.equal(stale.applicability.state,'requires_review');assert.deepEqual(stale.applicability.reason_codes,['metadata_advanced']);
 // Advancing the manifest takes precedence and invalidates the same immutable receipt.
 await sql(`begin;update tongs.workpiece_files set revision=revision+1,hash_value=repeat('f',64) where workpiece_id=${q.workpiece} and path='hammer/release-packet/manifest.v1.json';commit;`,{label:'quench-manifest-advance'});
 const advanced=await json(actor(x.owner,call(fingerprint)),'quench-manifest-stale-replay');assert.deepEqual(advanced.applicability.reason_codes,['manifest_advanced']);
 const finalCount=await sql(`select count(*) from tongs.quench_release_operation_receipts where operation_id=${op};`,{label:'quench-final-receipt-count'});assert.equal(finalCount,'1');
 const verifiedCases=['trigger-derived-style','trigger-derived-ownership','manifest-snapshot','fingerprint-rejection','no-receipt-on-conflict','no-decision-on-conflict','authorized-commit','fresh-session-persistence','fresh-session-replay','nonmember-replay-denied','nonmember-receipt-RLS','immutable-receipt','stale-metadata','stale-manifest','single-final-receipt'];
 const result={schema:'forge.production-generated-quench-proof.v1',lane,prerequisites:'privileged generated rows with real constraints; no candidate-rendering claim',verifiedCases,checks:verifiedCases.length,canonicalDecisionCommitted:true,freshSessionPersistence:true,replayImmutable:true,authorizationBeforeReplay:true,nonmemberRls:true,staleMetadataRequiresReview:true,staleManifestRequiresReview:true,externalDispatch:false,authenticCertification:false};
 record('quench-release-decision',result);return result;
}
