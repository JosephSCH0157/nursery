// Read-only release inspection. No credentials, target selection or SQL execution.
import assert from 'node:assert/strict';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync, writeFileSync, mkdirSync, realpathSync, readdirSync, lstatSync} from 'node:fs';
import {readPinned} from './lib/forge-storage-full-tail.mjs';
import {readRepositoryConfiguration} from './lib/storage-repository-snapshot.mjs';

const root = realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const project = 'wtvdjndyxegudufrompx';
const [stage, dir] = process.argv.slice(2);
assert.ok(['469','470'].includes(stage) && process.argv.length === 4);
assert.equal(dirname(realpathSync(dir)),realpathSync(join(root,'.git/forge-private-evidence')));
assert.ok(!lstatSync(dir).isSymbolicLink() && !readdirSync(dir).length);
const {repositoryMigrations: files, blobs, head} = readPinned(root);
assert.equal(files.length,470);
assert.equal(files[467].version,'20261211234322');
assert.deepEqual(files.slice(468).map(f=>[f.path,f.sha256]),[
  ['supabase/migrations/20261229180953_hammer_retained_take_selection.sql','7190a0474e485aef26ff1902b3baba9a8ae224ecc9679371c0e89e8bb73b0579'],
  ['supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql','eef141d9b28d586993e5cb0e87862c94db0770c5bbacfcfd4e12ab033d25c2d4'],
]);
const config = readRepositoryConfiguration(root);
const link = name => readFileSync(join(root,'supabase/.temp',name),'utf8').trim();
assert.equal(link('project-ref'),project);
const pool = new URL(link('pooler-url'));
assert.ok(pool.protocol==='postgresql:' && !pool.password && !pool.search && !pool.hash &&
  pool.pathname==='/postgres' && ((pool.username==='postgres.'+project && pool.hostname.endsWith('.pooler.supabase.com')) ||
  (pool.username==='postgres' && pool.hostname==='db.'+project+'.supabase.co')));
const prefix = files.slice(0,Number(stage));
function stageFile(path,bytes) {
  const dest = join(dir,path);
  mkdirSync(dirname(dest),{recursive:true});
  writeFileSync(dest,bytes,{flag:'wx'});
  assert.deepEqual(readFileSync(dest),Buffer.from(bytes));
}
for(const f of prefix) stageFile(f.path,blobs.get(f.path));
for(const [path,bytes] of config) stageFile(path,bytes);
stageFile('supabase/.temp/project-ref',project);
stageFile('supabase/.temp/pooler-url',pool.href);
assert.equal(readdirSync(join(dir,'supabase/migrations')).length,prefix.length);
console.log(JSON.stringify({head,project,versions:prefix.map(f=>f.version),migration:prefix.at(-1)}));
