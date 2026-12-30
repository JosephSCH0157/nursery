// Single 472 window. Only the independently reviewed candidate may apply.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateHostedRecoveryEvidence} from './lib/hosted-recovery-readiness-policy.mjs';
import {databaseSha} from './lib/production-certification-database.mjs';
import {readPinned} from './lib/forge-storage-full-tail.mjs';
import {readRepositoryConfiguration} from './lib/storage-repository-snapshot.mjs';

const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();
const [stage,phase,workdir]=process.argv.slice(2);
assert.ok(stage==='472'&&['inspect','check','consume','verify','close'].includes(phase));

const projectRef='wtvdjndyxegudufrompx';
const version='20261230112521';
const migrationSha256='5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22';
const window='APPLY-ANVIL-472-5af0f120';
const dir=join(root,'.git/forge-private-evidence/anvil-472');
const load=(file,sha)=>{
 const s=lstatSync(file);
 assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1);
 const bytes=readFileSync(file);
 if(sha)assert.equal(databaseSha(bytes),sha,'evidence identity');
 return JSON.parse(bytes);
};
assert.equal(git('branch','--show-current'),'codex/development');
assert.equal(git('status','--porcelain=v1'),'');
const candidate=git('rev-parse','HEAD');

import {source,checkProof,checkReview} from './lib/anvil-472-proof.mjs';
const proof=checkProof(readFileSync(join(root,'docs/database/certification/anvil-472-targeted.json')),migrationSha256);
git('merge-base','--is-ancestor',source,candidate);
git('diff','--exit-code',source,candidate,'--','apps','supabase/migrations','scripts/lib/anvil-472-surface.sql',
 'scripts/test-anvil-customer-linux.mjs','scripts/lib/anvil-customer-accounting.mjs');
const plan=readPinned(root);
const files=plan.repositoryMigrations;
assert.equal(plan.head,candidate);
assert.equal(files.length,472);
assert.equal(files.at(-1).sha256,migrationSha256);
assert.equal(files.at(-1).version,version);
const identity={candidate,projectRef,version,migrationSha256,window};
const receipt=kind=>join(dir,window+'-'+kind+'.json');
const fresh=(value,hours)=>{
 const age=Date.now()-Date.parse(value);
 assert.ok(age>=0&&age<hours*3600000,'Invalid timestamp or stale evidence');
};
let protectedSha256=null;
if(phase==='verify'||phase==='close'){
 const {release}=load(receipt('consumed'));
 protectedSha256=release.protectedSha256;
 assert.match(protectedSha256,/^[a-f0-9]{64}$/);
 assert.deepEqual(release,{...identity,protectedSha256});
 if(phase==='close')writeFileSync(receipt('verified'),JSON.stringify({release,verifiedAt:new Date().toISOString()}),{flag:'wx'});
}else{
 assert.ok(!readdirSync(dir).includes(window+'-consumed.json'),'window already consumed');
 const review=load(join(dir,'independent-'+candidate+'.json'));
 checkReview(review,identity,proof);
 const approval=load(receipt('owner'));
 assert.deepEqual(approval.identity,identity);
 assert.equal(approval.owner,'Joe');
 assert.equal(approval.decision,'APPROVE_TARGETED_472_ONLY');
 fresh(approval.approvedAt,24);
 assert.ok(Date.parse(approval.approvedAt)>=Date.parse(proof.completedAt));
 const evidence=load(join(dir,'recovery.json'));
 const custody=load(join(dir,'custody.json'));
 assert.equal(custody.restoreAuthorized,false);
 assert.equal(custody.storageBodiesExcluded,true);
 assert.equal(custody.imageSha256,databaseSha(readFileSync(join(dir,'dashboard.png'))));
 assert.equal(custody.observedAt,evidence.verified_at);
 assert.equal(evidence.recovery_operator,'Joe');
 assert.equal(evidence.restore_authorizer,'Joe');
 assert.equal(evidence.owner_approval_reference,window+':'+migrationSha256);
 const validated=validateHostedRecoveryEvidence(evidence,{projectRef,approvalPrefix:window+':',targetVersion:version});
 fresh(evidence.latest_restorable_at,48);
 if(phase!=='inspect'){
  const before=load(receipt('preflight'));
  assert.deepEqual(before.identity,identity);
  fresh(before.checkedAt,1);
  protectedSha256=before.protectedSha256;
  assert.match(protectedSha256,/^[a-f0-9]{64}$/);
 }
 if(phase==='consume'){
  assert.equal(process.argv[5],protectedSha256);
  const base=join(root,'.git/forge-private-evidence');
  assert.equal(resolve(workdir),realpathSync(workdir));
  assert.ok(resolve(workdir).startsWith(join(base,'inspection-'+stage+'-')));
  const check=(path,bytes)=>{
   const f=join(workdir,path);
   assert.ok(lstatSync(f).isFile()&&realpathSync(f)===f);
   assert.ok(readFileSync(f).equals(bytes),'staged content changed');
  };
  assert.deepEqual(readdirSync(join(workdir,'supabase/migrations')).sort(),files.map(f=>f.path.split('/').at(-1)));
  for(const f of files)check(f.path,plan.blobs.get(f.path));
  for(const [p,b] of readRepositoryConfiguration(root))check(p,b);
  check('supabase/.temp/project-ref',Buffer.from(projectRef));
  check('supabase/.temp/pooler-url',Buffer.from(new URL(readFileSync(join(root,'supabase/.temp/pooler-url'),'utf8').trim()).href));

  writeFileSync(receipt('consumed'),JSON.stringify({release:{...identity,protectedSha256},evidence,validated,review,approval,custody,consumedAt:new Date().toISOString()}),{flag:'wx'});
 }
}
console.log(JSON.stringify({candidate,protectedSha256,identity}));
