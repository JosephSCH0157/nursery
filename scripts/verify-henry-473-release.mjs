// Only the version-specific PowerShell entrypoint may drive this verifier.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync,readdirSync,existsSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPinned} from './lib/forge-storage-full-tail.mjs';
import {readRepositoryConfiguration} from './lib/storage-repository-snapshot.mjs';
import {checkReceipts,recordOnce,identityFor,source,version,projectRef,
  migrationSha256} from './lib/henry-473-gate.mjs';

function main(){
 const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();
 const [stage,phase,workdir,binding,expected,authorization]=process.argv.slice(2);
 assert.ok(stage==='473' && ['inspect','preflight','check','consume','verify','close','confirm'].includes(phase));
 assert.equal(git('branch','--show-current'),'codex/development');
 // Only the two byte-pinned pre-existing operator notes may remain unstaged.
 const notes=new Map([
   ['docs/billing/BILLING_CURRENT.md','887f8086ece5e25431eec3200f77ec9bc6ba238ccae586ebbb8a9817e171c0b9'],
   ['docs/ops/PRODUCTION_CURRENT.md','80e449b3ffeda7858a518d4261a559b669f910926434272cd2fcee98703a8569']
 ]);
 git('diff','--cached','--exit-code','--quiet');
 for(const line of git('status','--porcelain=v1','--untracked-files=all').split(/\r?\n/).filter(Boolean)){
   const path=line.trim().slice(2);
   assert.ok(line.trim().startsWith('M ') && notes.has(path));
   assert.equal(createHash('sha256').update(readFileSync(join(root,path))).digest('hex'),notes.get(path));
 }
 const candidate=git('rev-parse','HEAD');
 assert.equal(expected,candidate);
 git('merge-base','--is-ancestor',source,candidate);
 git('diff','--exit-code',source,candidate,'--','supabase/migrations','scripts/lib/anvil-472-surface.sql');
 const plan=readPinned(root),files=plan.repositoryMigrations;
 assert.equal(plan.head,candidate);
 assert.equal(files.length,473);
 assert.equal(files.at(-1).sha256,migrationSha256);
 assert.equal(files.at(-1).version,version);
 const identity=identityFor(candidate);
 const base=join(root,'.git/forge-private-evidence'),dir=join(base,'henry-473');
 const raw=file=>{
   const st=lstatSync(file);
   assert.ok(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&realpathSync(file)===file);
   return readFileSync(file);
 };
 const load=file=>JSON.parse(raw(file));
 assert.equal(realpathSync(dir),dir);
 assert.equal(resolve(workdir),realpathSync(workdir));
 assert.equal(dirname(workdir),base);
 assert.match(workdir.slice(base.length+1),/^inspection-473-[a-f0-9-]{36}$/);
 const check=(path,bytes)=>assert.ok(raw(join(workdir,path)).equals(bytes),'Staged content changed');
 assert.deepEqual(readdirSync(join(workdir,'supabase/migrations')).sort(),files.map(f=>f.path.split('/').at(-1)));
 for(const f of files)check(f.path,plan.blobs.get(f.path));
 for(const [p,b] of readRepositoryConfiguration(root))check(p,b);
 check('supabase/.temp/project-ref',Buffer.from(projectRef));
 assert.equal(readFileSync(join(root,'supabase/.temp/project-ref'),'utf8').trim(),projectRef);
 const pool=new URL(readFileSync(join(root,'supabase/.temp/pooler-url'),'utf8').trim());
 assert.ok(pool.protocol==='postgresql:' && !pool.password && !pool.search && !pool.hash && pool.pathname==='/postgres' &&
  ((pool.username==='postgres.'+projectRef&&pool.hostname.endsWith('.pooler.supabase.com'))||
   (pool.username==='postgres'&&pool.hostname==='db.'+projectRef+'.supabase.co')));
 check('supabase/.temp/pooler-url',Buffer.from(pool.href));
 const receipt=checkReceipts({candidate,phase,binding,authorization},{
   load:name=>load(join(dir,name)),
   exists:name=>existsSync(join(dir,name)),
   record:(name,value)=>recordOnce(join(dir,name),value)
 });
 console.log(JSON.stringify({candidate,...receipt,identity}));
}
try{main();}catch{
 // Assertion input may contain private custody or approval evidence.
 console.error('Henry 473 release gate rejected the supplied stage, tree, evidence or window.');
 process.exitCode=1;
}
