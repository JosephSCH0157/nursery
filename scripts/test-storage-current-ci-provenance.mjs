import assert from 'node:assert/strict';
import test from 'node:test';
import {readPinned,validateRepositoryStorageCiProvenance,validateStorageCiProvenance} from './lib/forge-storage-full-tail.mjs';

const root=process.cwd();
const pinned=readPinned(root);
const versions=['20261021020814',...pinned.repositoryMigrations.filter(file=>file.version>='20261022000000').map(file=>file.version)];
const valid={lineage:'baseline-v1',head:versions.at(-1),versions};
test('current CI requires the exact approved 470-source/57-baseline inventory',()=>{
 assert.equal(versions.length,57);
 assert.equal(valid.head,'20261229193408');
 assert.deepEqual(validateRepositoryStorageCiProvenance(root,valid),{scope:'current-repository',head:valid.head,baselineVersionCount:57,repositoryMigrationCount:470});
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
