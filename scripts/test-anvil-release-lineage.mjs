import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root=path.resolve(import.meta.dirname,'..');
const entry=path.join(root,'scripts/certify-anvil-migration-chain.mjs');
for(const args of [[],['--lineage','historical'],['--lineage','baseline','--scope','all']]){
 test(`Anvil release rejects unsupported selection ${args.join(' ')||'(missing)'}`,()=>{
  const result=spawnSync(process.execPath,[entry,...args],{cwd:root,encoding:'utf8',timeout:10000});
  assert.equal(result.status,1);
  assert.match(result.stderr,/Explicit baseline lineage required/);
 });
}
test('Anvil release cannot certify a prefix as the current tail',()=>{
 const current=readdirSync(path.join(root,'supabase/migrations')).filter(name=>name.endsWith('.sql')).sort().at(-1).split('_')[0];
 assert.notEqual(current,'20261104071802');
 const result=spawnSync(process.execPath,[entry,'--lineage','baseline'],{cwd:root,env:{...process.env,GITHUB_ACTIONS:'false'},encoding:'utf8',timeout:10000});
 assert.equal(result.status,1);
 assert.match(result.stderr,/BLOCKED: Anvil release requires governed full-tail certification/);
 assert(result.stderr.includes(current));
});
test('recording database verifier rejects a shared or unspecified target before executing SQL',()=>{
 for(const target of ['', 'supabase_db_nursery']){
  const result=spawnSync(process.execPath,[path.join(root,'scripts/verify-venue-neutral-recording-authority-db.mjs')],
   {cwd:root,env:{...process.env,SUPABASE_DB_CONTAINER:target},encoding:'utf8',timeout:10000});
  assert.equal(result.status,1);
  assert.match(result.stderr,/Explicit task-owned Anvil certification database required/);
 }
});
test('governed prefix fixture preserves audit triggers and verifies installed lineage',()=>{
 const runner=readFileSync(path.join(root,'scripts/certify-anvil-baseline.ps1'),'utf8');
 const contract=readFileSync(path.join(root,'scripts/verify-venue-neutral-recording-authority-db.mjs'),'utf8');
 assert.doesNotMatch(runner+'\n'+contract,/--include-all|migration\s+repair|disable\s+trigger/i);
 assert(runner.indexOf('verify-frozen-git-evidence.mjs')<runner.indexOf('& supabase start'));
 assert(runner.indexOf('Installed Anvil certification prefix differs')<runner.indexOf('& node (Join-Path $repo \'scripts/verify-venue-neutral-recording-authority-db.mjs\')'));
 assert.match(runner,/forge_meta\.database_lineage/);
 assert.match(runner,/finally\{/);
 assert.match(runner,/supabase stop --workdir \$workdir --no-backup/);
 assert.match(runner,/historicalCertified=\$false/);
});
