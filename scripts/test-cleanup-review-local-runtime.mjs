// Integration regression against an explicitly selected disposable baseline.
// Fixture edits are rolled back. The serialization probe uses its own private schema.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';
const args = Object.fromEntries(process.argv.slice(2).map((v,i,a) => i % 2 ? null : [v,a[i+1]]).filter(Boolean));
assert.deepEqual(Object.keys(args).sort(), ['--container','--evidence','--workpiece']);
const container=args['--container'], workpiece=args['--workpiece'];
assert.match(container,/^supabase_db_forge-baseline-v1-[a-f0-9]{12}$/);
assert.match(workpiece,/^[a-f0-9-]{36}$/);
const evidence=realpathSync(args['--evidence']);
assert.ok(evidence.startsWith(realpathSync(join(process.cwd(),'.git'))+sep));
const psql=['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'];
const sql=q=>execFileSync('docker',psql,{input:q,encoding:'utf8',maxBuffer:20*1024*1024}).trim();
assert.equal(sql('select lineage from forge_meta.database_lineage'),'baseline-v1');
assert.equal(sql('select max(version) from supabase_migrations.schema_migrations'),'20261203234235');
const f=JSON.parse(sql(`select jsonb_build_object('actor',w.created_by,'workspace',e.workspace_id,'workpiece',e.id,'revision',r.id) from tongs.episodes e join tongs.workspaces w on w.id=e.workspace_id join tongs.recording_revisions r on r.id=e.active_revision_id where e.id='${workpiece}';`));
const call=(actor=f.actor,revision=f.revision,write=false)=>`tongs.read_cleanup_review_basis('${actor}','${f.workspace}','${f.workpiece}','${revision}',${write})`;
const tests=[];
function conflict(name,setup,expression,code,message){
  const start=performance.now();
  sql(`begin; set local statement_timeout='2s'; ${setup} do $$ begin begin perform ${expression}; raise exception 'expected conflict was not raised'; exception when sqlstate '${code}' then if SQLERRM <> '${message}' then raise; end if; end; end $$; rollback;`);
  tests.push({name,pass:true,sqlstate:code,elapsedMs:Math.round(performance.now()-start)});
}
conflict('Foreign actor remains forbidden','',call('00000000-0000-4000-8000-000000000001'),'42501','cleanup_review_forbidden');
conflict('Stale identity is a bounded deterministic conflict','',call(f.actor,'00000000-0000-4000-8000-000000000001'),'PT409','cleanup_review_identity_conflict');
conflict('Missing transcript basis is a bounded deterministic conflict',`update tongs.recording_revisions set revision_transcript_path=null where id='${f.revision}';`,call(),'PT409','cleanup_review_basis_unavailable');
conflict('Unregistered evidence remains fail closed',`update tongs.recording_revisions set revision_transcript_path='cleanup-review-test-unregistered.json' where id='${f.revision}';`,call(),'PT409','cleanup_review_evidence_unavailable');
const acl=JSON.parse(sql(`select jsonb_build_object('anon',has_function_privilege('anon','tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean)','EXECUTE'),'authenticated',has_function_privilege('authenticated','tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean)','EXECUTE'),'service',has_function_privilege('service_role','tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean)','EXECUTE'));`));
assert.deepEqual(acl,{anon:false,authenticated:false,service:true});tests.push({name:'Service-only execution ACL',pass:true});
const schema='cleanup_cert_'+randomBytes(8).toString('hex');
sql(`create schema ${schema}; revoke all on schema ${schema} from public; create table ${schema}.probe(id integer primary key, value integer); insert into ${schema}.probe values(1,0);`);
try{
  const result=await new Promise((resolve,reject)=>{
    const child=spawn('docker',psql);let out='',err='',writer=false;
    child.stdout.on('data',b=>{out+=b;if(!writer&&out.includes('snapshot_ready')){writer=true;try{sql(`update ${schema}.probe set value=1 where id=1;`);}catch(e){reject(e);}}});
    child.stderr.on('data',b=>err+=b);child.on('error',reject);child.on('close',code=>resolve({code,out,err,writer}));
    child.stdin.end(String.raw`\set VERBOSITY verbose
begin isolation level repeatable read; select value from ${schema}.probe where id=1; select 'snapshot_ready'; select pg_sleep(1); update ${schema}.probe set value=value+1 where id=1; commit;`);
  });
  assert.ok(result.writer,JSON.stringify(result));assert.notEqual(result.code,0);assert.match(result.err,/40001/);assert.doesNotMatch(result.err,/PT409/);
  assert.equal(sql(`begin isolation level repeatable read; update ${schema}.probe set value=value+1 where id=1 returning value; commit;`),'2');
  tests.push({name:'Genuine concurrent-update serialization failure remains40001; fresh transaction retry succeeds',pass:true,sqlstate:'40001'});
}finally{sql(`drop schema ${schema} cascade;`);}
// Check the active function still propagates engine failures rather than catching them.
const definition=sql("select pg_get_functiondef('tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean)'::regprocedure)");
assert.doesNotMatch(definition,/exception\s+when/i);
const result={candidate:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),tests,fixtureEditsRolledBack:true,serializationProbeRemoved:true};
writeFileSync(join(evidence,'cleanup-review-runtime-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
