// Two one-use windows. Only the independently reviewed candidate may apply.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateHostedRecoveryEvidence} from './lib/hosted-recovery-readiness-policy.mjs';
import {databaseSha,readDatabaseSources} from './lib/production-certification-database.mjs';
import {readPinned} from './lib/forge-storage-full-tail.mjs';
import {readRepositoryConfiguration} from './lib/storage-repository-snapshot.mjs';

const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();
const [stage,phase,workdir]=process.argv.slice(2);
assert.ok(['469','470'].includes(stage)&&['check','consume','verify','close'].includes(phase));
const index=Number(stage)-469;
const projectRef='wtvdjndyxegudufrompx';
const ids=['20261229180953','20261229193408'];
const hashes=['192e92da76432bd347fd364cbdb716ce3e1885b263de81f5c25641c04651aece','eef141d9b28d586993e5cb0e87862c94db0770c5bbacfcfd4e12ab033d25c2d4'];
const windows=['APPLY-HAMMER-469-192e92da','APPLY-ANVIL-470-eef141d9'];
const protectedSha256='7b3d984c885832a965fed9e705acd93634d71968d410275bc37897d2c1587a7f';
const dir=join(root,'.git/forge-private-evidence/hammer-469-20261229T191300Z');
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
const proof=load(join(root,'artifacts/tmp/production-certification/hammer-anvil-02.json'),'0155130872a9d91d4a40de733443902a52816c3fbb7911ae99e5bf964a3eaaed');
assert.equal(proof.status,'GENERATED_VERIFIED');
assert.equal(proof.sourceBindingSha256,databaseSha(JSON.stringify(readDatabaseSources(root))));
git('merge-base','--is-ancestor',proof.candidateSha,candidate);
assert.ok(proof.current55CatalogQualified&&proof.canonicalPrefixQualified&&proof.finalSourceAndMigrationGuard.exactUnchanged);
assert.deepEqual(proof.lanes.map(l=>l.lane),['permissive','restrictive']);
for(const l of proof.lanes){
 assert.equal(l.status,'GENERATED_VERIFIED');
 assert.deepEqual(l.hammerAnvil.map(r=>r.sha256),hashes);
}
assert.deepEqual(proof.lanes[0].hammerAnvil,proof.lanes[1].hammerAnvil);
const review=load(join(dir,'independent-'+candidate+'.json'));
assert.equal(review.candidate,candidate);
assert.equal(review.proofSha256,'0155130872a9d91d4a40de733443902a52816c3fbb7911ae99e5bf964a3eaaed');
assert.equal(review.verdict,'APPROVED_469_470_ONLY');
assert.equal(review.reviewer,'/root/linux_review');
assert.ok(Date.parse(review.reviewedAt)<=Date.now());
const approvalPrefix=windows[index]+':';
const original=load(join(dir,'recovery.json'),'964ad194ff2e986d2e91279d3118b7a4c68c2edd3a019e34923e259d778a267b');
const image='03492a8cb1c277e1484b8b5d8be74a3df1091c6140d910f32ca64250d30e8f32';
assert.equal(databaseSha(readFileSync(join(dir,'dashboard.png'))),image);
const custody=load(join(dir,'custody.json'));
assert.equal(custody.restoreAuthorized,false);assert.equal(custody.imageSha256,image);
// Same owner observation, original timestamps. Each explicit decision has its own use key.
const evidence={...original,owner_approval_reference:approvalPrefix+hashes[index]};
const release=i=>({candidate,projectRef,version:ids[i],migrationSha256:hashes[i],window:windows[i],protectedSha256});
const receipt=(i,kind)=>join(dir,windows[i]+'-'+kind+'.json');
if(index===1)assert.deepEqual(load(receipt(0,'verified')),release(0));
if(phase==='verify'||phase==='close'){
 assert.deepEqual(load(receipt(index,'consumed')).release,release(index));
 if(phase==='close')writeFileSync(receipt(index,'verified'),JSON.stringify(release(index)),{flag:'wx'});
}else{
 const validated=validateHostedRecoveryEvidence(evidence,{projectRef,approvalPrefix,targetVersion:ids[index]});
 assert.ok(Date.now()-Date.parse(original.latest_restorable_at)<48*3600000);
 assert.ok(!readdirSync(dir).includes(windows[index]+'-consumed.json'),'window already consumed');
 if(phase==='consume'){
  const plan=readPinned(root);
  assert.equal(plan.head,candidate);
  const files=plan.repositoryMigrations.slice(0,Number(stage));
  assert.equal(files.at(-1).sha256,hashes[index]);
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
  writeFileSync(receipt(index,'consumed'),JSON.stringify({release:release(index),evidence,validated,consumedAt:new Date().toISOString()}),{flag:'wx'});
 }
}
console.log(JSON.stringify({candidate,functions:proof.lanes[0].hammerAnvil.map(s=>s.functions),protectedSha256}));
