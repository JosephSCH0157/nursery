import assert from 'node:assert/strict';
import test from 'node:test';
import {readPinned,validateRepositoryStorageCiProvenance,validateStorageCiProvenance} from './lib/forge-storage-full-tail.mjs';

import {readFileSync} from 'node:fs';
import {currentAdmissionSql} from './lib/storage-current-admission-ci.mjs';

const root=process.cwd();
const pinned=readPinned(root);
const versions=['20261021020814',...pinned.repositoryMigrations.filter(file=>file.version>='20261022000000').map(file=>file.version)];
const valid={lineage:'baseline-v1',head:versions.at(-1),versions};
test('current admission changes only the 471 body pin and rejects drift',()=>{
 const expected=readFileSync('supabase/tests/storage_admission_447_contract.sql','utf8').trim().replace(/;$/,'')
  .replace('7f5e696e47478221534810e84b263473d02141e65320d67ddf5a022dc60ea33d','2602fe661db57cc6785b66fde6e1382ed27fe7fbae50678f73e94a924f0ded61');
 assert.equal(currentAdmissionSql(root,pinned),expected);
 for (const offset of [-1,-2,-3,-4,-5,-6,-7]) {
  const blobs=new Map(pinned.blobs);
  blobs.set(pinned.repositoryMigrations.at(offset).path,Buffer.from('changed'));
  assert.throws(()=>currentAdmissionSql(root,{...pinned,blobs}),assert.AssertionError);
 }
 assert.throws(()=>currentAdmissionSql(root,{...pinned,repositoryMigrations:pinned.repositoryMigrations.slice(0,-1)}),assert.AssertionError);
});
test('current CI requires the exact pinned 477-source/64-baseline inventory',()=>{
 assert.equal(versions.length,64);
 assert.equal(valid.head,'20270101113000');
 assert.deepEqual(validateRepositoryStorageCiProvenance(root,valid),{scope:'current-repository',head:valid.head,baselineVersionCount:64,repositoryMigrationCount:477});
});
for(const [name,changed] of [
 ['historical marker',{...valid,lineage:'historical-v1'}],
 ['old head',{...valid,head:'20261210003101'}],
 ['missing version',{...valid,versions:versions.slice(1)}],
 ['extra version',{...valid,versions:[...versions,'20261213000000']}],
 ['duplicate version',{...valid,versions:[...versions,versions.at(-1)]}],
 ['reordered versions',{...valid,versions:[...versions].reverse()}],
])test(`current CI rejects ${name}`,()=>{
 assert.throws(()=>validateRepositoryStorageCiProvenance(root,changed),/Wrong current-repository CI lineage\/head|Full-tail pending prefix differs/);
});
test('current inventory cannot silently widen the legacy through-449 certificate',()=>{
 assert.throws(()=>validateStorageCiProvenance(pinned.contract,valid,{includeCleanup:true}),/Wrong full-tail CI lineage\/head/);
});
