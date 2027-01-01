// Only the version-specific PowerShell entrypoint may drive this verifier.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync,readdirSync,existsSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPinned} from './lib/forge-storage-full-tail.mjs';
import {readRepositoryConfiguration} from './lib/storage-repository-snapshot.mjs';
import {stageGate,source,projectRef,checkPrefix} from './lib/hammer-delivery-gate.mjs';

function main(){
 const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();
 const [stage,phase,workdir,binding,expected,authorization]=process.argv.slice(2);
 assert.ok(['476','477','478'].includes(stage) && ['observe','inspect','preflight','check','consume','verify','close','confirm'].includes(phase));
 assert.equal(git('branch','--show-current'),'codex/development');
 // Only the two byte-pinned pre-existing operator notes may remain unstaged.
 const notes=new Map([
   ['docs/billing/BILLING_CURRENT.md','8a68a82885b5b9e2241081e498b117c374024c6e11565eae9100c47aad4043b0'],
   ['docs/ops/PRODUCTION_CURRENT.md','98a0444d284edefc0abb6fa8fbebefa976c1d51c12f5db80d7cba645d11da79a']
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
 if(stage==='478'){
   const changed=git('diff','--name-status',source,candidate,'--','supabase/migrations');
   assert.equal(changed,'A\tsupabase/migrations/20270101200200_hammer_long_form_authority.sql');
 }else git('diff','--exit-code',source,candidate,'--','supabase/migrations');
 git('diff','--exit-code',source,candidate,'--','scripts/lib/anvil-472-surface.sql','scripts/lib/henry-473-surface.sql','scripts/lib/henry-474-protected.sql','scripts/lib/hammer-475-surface.sql','scripts/lib/hammer-475-protected.sql','scripts/lib/hammer-475-predecessor.sql','scripts/lib/hammer-475-fixture.mjs','docs/database/HAMMER_475_CANDIDATE.md');
 const plan=readPinned(root),files=plan.repositoryMigrations;
 checkPrefix(plan.head,candidate,files,stage);
 const {identityFor,recordOnce,checkReceipts}=stageGate(stage);
 const identity=identityFor(candidate);
 const base=join(root,'.git/forge-private-evidence'),dir=join(base,'hammer-delivery');
 const raw=file=>{
   const st=lstatSync(file);
   assert.ok(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&realpathSync(file)===file);
   return readFileSync(file);
 };
 const load=file=>JSON.parse(raw(file));
 assert.equal(realpathSync(dir),dir);
 assert.equal(resolve(workdir),realpathSync(workdir));
 assert.equal(dirname(workdir),base);
 assert.match(workdir.slice(base.length+1),new RegExp('^inspection-'+stage+'-[a-f0-9-]{36}$'));
 const check=(path,bytes)=>assert.ok(raw(join(workdir,path)).equals(bytes),'Staged content changed');
 assert.deepEqual(readdirSync(join(workdir,'supabase/migrations')).sort(),files.slice(0,Number(stage)).map(f=>f.path.split('/').at(-1)));
 for(const f of files.slice(0,Number(stage)))check(f.path,plan.blobs.get(f.path));
 for(const [p,b] of readRepositoryConfiguration(root))check(p,b);
 check('supabase/.temp/project-ref',Buffer.from(projectRef));
 assert.equal(readFileSync(join(root,'supabase/.temp/project-ref'),'utf8').trim(),projectRef);
 const pool=new URL(readFileSync(join(root,'supabase/.temp/pooler-url'),'utf8').trim());
 assert.ok(pool.protocol==='postgresql:' && !pool.password && !pool.search && !pool.hash && pool.pathname==='/postgres' &&
  ((pool.username==='postgres.'+projectRef&&pool.hostname.endsWith('.pooler.supabase.com'))||
   (pool.username==='postgres'&&pool.hostname==='db.'+projectRef+'.supabase.co')));
 check('supabase/.temp/pooler-url',Buffer.from(pool.href));
 for(const path of ['supabase','supabase/.temp','supabase/migrations']){
   const child=join(workdir,path);
   assert.equal(realpathSync(child),child);
   assert.ok(!lstatSync(child).isSymbolicLink());
 }
 // The version notifier can write cli-latest even during a read-only query.
 // It is never used for CLI selection, authentication or target discovery.
 const temp=join(workdir,'supabase/.temp');
 const metadata=readdirSync(temp);
 if(metadata.includes('cli-latest')){
   const marker=raw(join(temp,'cli-latest'));
   assert.ok(marker.length<=48);
   assert.match(marker.toString('utf8'),/^v?\d+\.\d+\.\d+(?:\r?\n)?$/);
 }
 assert.deepEqual(metadata.filter(n=>n!=='cli-latest').sort(),['pooler-url','project-ref']);
 if(stage==='478' && phase!=='observe'){
   const previous=load(join(dir,stageGate('477').windowId+'-consumed.json')).before.identity.candidate;
   assert.match(previous,/^[a-f0-9]{40}$/);
   git('merge-base','--is-ancestor',previous,candidate);
 }
 const receipt=phase==='observe'?{protectedSha256:null}:checkReceipts({candidate,phase,binding,authorization},{
   load:name=>load(join(dir,name)),
   exists:name=>existsSync(join(dir,name)),
   record:(name,value)=>recordOnce(join(dir,name),value)
 });
 console.log(JSON.stringify({candidate,...receipt,identity}));
}
try{main();}catch{
 // Assertion input may contain private custody or approval evidence.
 console.error('Hammer delivery release gate rejected the supplied stage, tree, evidence or window.');
 process.exitCode=1;
}
