import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';

export const repositorySnapshotPath='docs/database/certification/storage-repository-snapshot-20270102-hearth-authority-477.json';
export const repositorySnapshotSha256='331d5f135ca881e6624a19784d2ba46f3d44ca14430a7a03c540d521eb0b8ca2';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{env:{...process.env,GIT_OPTIONAL_LOCKS:'0'},maxBuffer:100*1024*1024});

export function validateRepositorySnapshot(bytes){
  const canonical=Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n'));
  assert.equal(sha256(canonical),repositorySnapshotSha256,'Unreviewed Storage repository snapshot');
  const document=JSON.parse(canonical);
  assert.equal(document.schema,'forge.storage-repository-snapshot.v1');
  assert.equal(document.migrationCount,477);
  assert.equal(document.legacyMigrationCount,450);
  assert.equal(document.additionalMigrations.length,27);
  for(const file of document.additionalMigrations){
    assert.match(file.version,/^\d{14}$/);
    assert.ok(file.version>='20261022000000','Only shared forward-tail additions may be reconciled');
    assert.ok(file.path.startsWith('supabase/migrations/'+file.version+'_'));
    assert.match(file.sha256,/^[a-f0-9]{64}$/);
  }
  assert.deepEqual(document.configuration.map(f=>f.path),['supabase/config.toml','supabase/templates/password_changed_notification.html']);
  return document;
}

export function readRepositorySnapshot(root){
  assert.ok(lstatSync(join(root,repositorySnapshotPath)).isFile(),'repository_snapshot_regular_file');
  const document=validateRepositorySnapshot(readFileSync(join(root,repositorySnapshotPath)));
  git(root,'merge-base','--is-ancestor',document.sourceCandidate,'HEAD');
  return document;
}

export function assertRepositoryMembership(actual,expected){
  assert.deepEqual(actual,[...expected].sort(),'Full migration set differs from pinned contract plus reviewed repository snapshot');
}

export function verifyWorkingMigrations(root,migrations){
  const directory=join(root,'supabase/migrations');
  assert.ok(lstatSync(directory).isDirectory()&&!lstatSync(directory).isSymbolicLink(),'migration_directory');
  const working=readdirSync(directory).filter(p=>/\.sql$/i.test(p)).map(p=>'supabase/migrations/'+p).sort();
  assertRepositoryMembership(working,migrations.map(f=>f.path));
  for(const file of migrations){
    assert.ok(lstatSync(join(root,file.path)).isFile(),'migration_source_regular_file');
    assert.equal(sha256(readFileSync(join(root,file.path))),file.sha256,'Working migration bytes differ: '+file.path);
  }
}

export function readRepositoryConfiguration(root){
  const snapshot=readRepositorySnapshot(root),files=new Map();
  for(const file of snapshot.configuration){
    assert.ok(lstatSync(join(root,file.path)).isFile(),'configuration_source_regular_file');
    const committed=git(root,'show','HEAD:'+file.path);
    assert.equal(sha256(committed),file.sha256,'configuration_source_commit');
    // Checkout EOL conversion is allowed; generated packages use exact Git bytes.
    const working=Buffer.from(readFileSync(join(root,file.path),'utf8').replaceAll('\r\n','\n'));
    assert.equal(sha256(working),file.sha256,'configuration_source_bytes');
    files.set(file.path,committed);
  }
  return files;
}
