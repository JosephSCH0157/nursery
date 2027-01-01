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
assert.ok(['476','477','478'].includes(stage) && process.argv.length === 4);
assert.equal(dirname(realpathSync(dir)),realpathSync(join(root,'.git/forge-private-evidence')));
assert.match(dir.slice(dirname(dir).length+1),new RegExp('^inspection-'+stage+'-[a-f0-9-]{36}$'));
assert.ok(!lstatSync(dir).isSymbolicLink() && !readdirSync(dir).length);
const {repositoryMigrations: files, blobs, head} = readPinned(root);
import {checkPrefix,surfaces,hostedSurfaces,longFormSurface} from './lib/hammer-delivery-gate.mjs';
checkPrefix(head,head,files,stage);
assert.equal(files[473].path,'supabase/migrations/20261231164803_henry_governed_model_configuration.sql');
assert.equal(files[473].sha256,'6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f');
assert.equal(files[472].path,'supabase/migrations/20261231091702_henry_operating_authority.sql');
assert.equal(files[472].sha256,'86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b');
assert.equal(files[467].version,'20261211234322');
assert.equal(files[471].path,'supabase/migrations/20261230112521_anvil_customer_accounting.sql');
assert.equal(files[471].sha256,'5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22');
assert.deepEqual(files.slice(468,471).map(f=>[f.path,f.sha256]),[
  ['supabase/migrations/20261229180953_hammer_retained_take_selection.sql','192e92da76432bd347fd364cbdb716ce3e1885b263de81f5c25641c04651aece'],
  ['supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql','eef141d9b28d586993e5cb0e87862c94db0770c5bbacfcfd4e12ab033d25c2d4'],
  ['supabase/migrations/20261230022736_canonical_platform_owner_entitlements.sql','79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8'],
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
console.log(JSON.stringify({head,project,surfaces,hostedSurfaces,longFormSurface,versions:prefix.map(f=>f.version),migration:prefix.at(-1)}));
