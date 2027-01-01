import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {digest} from './forge-storage-full-tail.mjs';
import {readAdmissionSuccessor} from './storage-admission-successor.mjs';

// The historical 447 contract remains byte-for-byte intact. Only current
// repository CI has 471's replacement trigger function.
export function currentAdmissionSql(root, pinned) {
  const {contract} = readAdmissionSuccessor(root);
  const frozen = readFileSync(join(root, contract.executionContract));
  assert.equal(digest(frozen), contract.executionContractSha256);
  const repair = pinned.repositoryMigrations.at(-1);
  assert.equal(repair.version, '20270101113000');
  assert.equal(digest(pinned.blobs.get(repair.path)), 'e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3');
  const groups = pinned.repositoryMigrations.at(-2);
  assert.equal(groups.version, '20270101064809');
  assert.equal(digest(pinned.blobs.get(groups.path)), '60abb48a1ff4011b46c1090ffa15735461e9b178be2f2cfcd1faf0c4f5866af8');
  const editorial = pinned.repositoryMigrations.at(-3);
  assert.equal(editorial.version, '20270101041326');
  assert.equal(digest(pinned.blobs.get(editorial.path)), 'add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae');
  const models = pinned.repositoryMigrations.at(-4);
  assert.equal(models.version, '20261231164803');
  assert.equal(digest(pinned.blobs.get(models.path)), '6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f');
  const henry = pinned.repositoryMigrations.at(-5);
  assert.equal(henry.version, '20261231091702');
  assert.equal(digest(pinned.blobs.get(henry.path)), '86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b');
  const candidate = pinned.repositoryMigrations.at(-6);
  assert.equal(candidate.version, '20261230112521');
  assert.equal(digest(pinned.blobs.get(candidate.path)), '5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22');
  const migration = pinned.repositoryMigrations.at(-7);
  assert.equal(migration.version, '20261230022736');
  const source = pinned.blobs.get(migration.path);
  assert.equal(digest(source), '79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8');
  const parts = source.toString('utf8').split('create or replace function tongs._enforce_storage_capacity()');
  assert.equal(parts.length, 2);
  const body = parts[1].split('$$')[1];
  assert.ok(body);
  const oldHash = '7f5e696e47478221534810e84b263473d02141e65320d67ddf5a022dc60ea33d';
  const sql = frozen.toString('utf8').trim().replace(/;$/, '');
  assert.equal(sql.split(oldHash).length, 2);
  return sql.replace(oldHash, digest(body));
}
