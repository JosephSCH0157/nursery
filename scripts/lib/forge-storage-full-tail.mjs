import {readFileSync,writeFileSync,readdirSync,existsSync,unlinkSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join,basename,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {readAdmissionSuccessor,admissionSuccessor} from './storage-admission-successor.mjs';
import {readConvergenceSuccessor,convergenceSuccessor} from './storage-quench-successor.mjs';
import {INTERVENTION_CATALOG_CAPTURE_SQL,catalogDocument} from './storage-quench-intervention.mjs';
import {readRepositorySnapshot,readRepositoryConfiguration,assertRepositoryMembership,verifyWorkingMigrations} from './storage-repository-snapshot.mjs';
// Explicit successor: old through-446/448 scopes remain pinned.
export const cleanupSuccessor=Object.freeze({version:'20261203234235',path:'supabase/migrations/20261203234235_tongs_cleanup_review_bounded_conflicts.sql',sha256:'0a731582f7724a8a0c4f85053c17161406cce5222324e0873a115c62353b6d82'});
export const tongsAuthorizationSuccessor=Object.freeze({version:'20261206100519',path:'supabase/migrations/20261206100519_tongs_authorization_boundary.sql',sha256:'52b1e18d19f544174c06ac9d940f997f665b5ed9213bccf6950c749c20f9ce46'});
export const digest=b=>createHash('sha256').update(b).digest('hex');
export function validateContract(c){
 if(c.sourceCandidate!=='674011bf88f8f6d179e362fd394dda49b38e155f'||c.historicalAnchor!=='20261018120000'||c.historicalAnchorCount!==411||c.schema!=='forge.storage-full-tail-contract.v1'||c.target!=='20261113214832'||c.migrations.length!==446||c.baselineCount!==33)throw Error('Unreviewed full-tail contract');
 const versions=c.migrations.map(x=>x.version);
 if(new Set(versions).size!==446||JSON.stringify([...versions].sort())!==JSON.stringify(versions)||versions.at(-1)!==c.target)throw Error('Invalid migration membership/order');
 for(const f of c.migrations)if(!/^supabase\/migrations\/\d{8,14}_[a-zA-Z0-9_]+\.sql$/.test(f.path)||!f.path.split('/').at(-1).startsWith(f.version+'_')||!/^[0-9a-f]{64}$/.test(f.sha256))throw Error('Invalid migration identity');
 return c;
}
export function pendingVersions(c,lineage,after,through=c.target){
 if(!['historical','baseline'].includes(lineage))throw Error('Explicit supported lineage required');
 return c.migrations.filter(f=>f.version>after&&f.version<=through&&(lineage==='historical'||f.version>='20261022000000')).map(f=>f.version);
}
export function exactPending(actual,expected){if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Full-tail pending prefix differs: '+actual.join(','));}
export function validateStorageCiProvenance(c,p,{includeAdmission=false,includeConvergence=false,includeCleanup=false}={}){
 validateContract(c);
 const suffix=includeCleanup?[admissionSuccessor.migration.version,convergenceSuccessor.migration.version,cleanupSuccessor.version]:includeConvergence?[admissionSuccessor.migration.version,convergenceSuccessor.migration.version]:includeAdmission?[admissionSuccessor.migration.version]:[];
 if(p.lineage!=='baseline-v1'||p.head!==(suffix.at(-1)??c.target))throw Error('Wrong full-tail CI lineage/head');
 exactPending(p.versions,[...pendingVersions(c,'baseline','20261105025313'),...suffix]);
}
// Current CI is an explicit, independently pinned repository scope. Never add
// later versions to the immutable through-446/448/449 execution contracts.
export function validateRepositoryStorageCiProvenance(root,p){
 const pinned=readPinned(root);
 const versions=['20261021020814',...pinned.repositoryMigrations.filter(f=>f.version>='20261022000000').map(f=>f.version)];
 if(p.lineage!=='baseline-v1'||p.head!==versions.at(-1))throw Error('Wrong current-repository CI lineage/head');
 exactPending(p.versions,versions);
 return {scope:'current-repository',head:versions.at(-1),baselineVersionCount:versions.length,repositoryMigrationCount:pinned.repository.migrationCount};
}
export function readPinned(root){
 const git=(...a)=>execFileSync('git',['-C',root,...a],{env:{...process.env,GIT_OPTIONAL_LOCKS:'0'},maxBuffer:150*1024*1024});
 const c=validateContract(JSON.parse(readFileSync(join(root,'docs/database/certification/storage-full-tail-446.json'))));
 const {contract:admission}=readAdmissionSuccessor(root);
 const convergence=readConvergenceSuccessor(root);
 git('merge-base','--is-ancestor',c.sourceCandidate,'HEAD');
 git('merge-base','--is-ancestor',admission.sourceCandidate,'HEAD');
 git('merge-base','--is-ancestor',convergence.sourceCandidate,'HEAD');
 const listed=git('ls-tree','-r','--name-only','HEAD','--','supabase/migrations').toString().trim().split('\n').filter(p=>/\/\d{8,14}_[^/]+\.sql$/.test(p));
 const repository=readRepositorySnapshot(root);
 const legacyMigrations=[...c.migrations,admission.migration,convergence.migration,cleanupSuccessor,tongsAuthorizationSuccessor];
 const repositoryMigrations=[...legacyMigrations,...repository.additionalMigrations].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 if(repositoryMigrations.length!==repository.migrationCount)throw Error('Pinned repository count differs');
 assertRepositoryMembership(listed,repositoryMigrations.map(f=>f.path));
 verifyWorkingMigrations(root,repositoryMigrations);
 readRepositoryConfiguration(root);
 const all=[...repositoryMigrations,...Object.entries(c.templatesAndFixtures).map(([path,sha256])=>({path,sha256}))];
 const raw=execFileSync('git',['-C',root,'cat-file','--batch'],{input:all.map(f=>'HEAD:'+f.path+'\n').join(''),env:{...process.env,GIT_OPTIONAL_LOCKS:'0'},maxBuffer:150*1024*1024});
 let offset=0;const blobs=new Map();
 for(const f of all){const end=raw.indexOf(10,offset),header=raw.subarray(offset,end).toString();const match=/^[0-9a-f]{40} blob (\d+)$/.exec(header);if(!match)throw Error('Missing pinned Git blob: '+f.path);const size=Number(match[1]),bytes=raw.subarray(end+1,end+1+size);offset=end+size+2;if(digest(bytes)!==f.sha256)throw Error('Frozen byte identity differs: '+f.path);blobs.set(f.path,bytes);}
 // Legacy callers keep their exact through-446 scope. The repository suffix is
 // still verified, and must be explicitly selected by current CI consumers.
 return {contract:c,admission,convergence,cleanup:cleanupSuccessor,authorization:tongsAuthorizationSuccessor,repository,repositoryMigrations,blobs,head:git('rev-parse','HEAD').toString().trim()};
}
export function stage(root,workdir,lineage,through){
 const {contract:c,admission,convergence,repositoryMigrations,blobs}=readPinned(root);const real=realpathSync(workdir);
 if(!real.startsWith(realpathSync(tmpdir())+sep)||!/(forge-baseline-v1-cert-|forge-gate5d-lane-)/.test(real)||realpathSync(root)===real)throw Error('Only governed disposable migration workdirs are allowed');
 const migrations=[...c.migrations,admission.migration,convergence.migration,cleanupSuccessor,tongsAuthorizationSuccessor];
 if(!['historical','baseline'].includes(lineage)||!migrations.some(f=>f.version===through))throw Error('Unpinned lineage/stage');
 const directory=join(real,'supabase/migrations');const baseline='database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql';
 // Verify all known pre-staged files, but select only the original execution set.
 // A later-adopted migration may sort before an old head; timestamps do not
 // authorize adding it to that old certified scope.
 const all=repositoryMigrations.filter(f=>lineage==='historical'||f.version>='20261022000000');
 const selected=migrations.filter(f=>(lineage==='historical'||f.version>='20261022000000')&&f.version<=through);
 if(lineage==='baseline'){const b={path:baseline,version:'20261021020814',sha256:c.templatesAndFixtures[baseline]};all.unshift(b);selected.unshift(b);}
 if(!lstatSync(directory).isDirectory()||lstatSync(directory).isSymbolicLink())throw Error('Invalid staged migration directory');
 const names=new Set(all.map(f=>basename(f.path)));
 for(const n of readdirSync(directory)){if(!/\.sql$/i.test(n))continue;if(!names.has(n))throw Error('Unexpected staged SQL: '+n);if(!lstatSync(join(directory,n)).isFile())throw Error('Invalid staged migration file: '+n);const f=all.find(x=>basename(x.path)===n);if(digest(readFileSync(join(directory,n)))!==f.sha256)throw Error('Staged bytes changed: '+n);}
 const selectedPaths=new Set(selected.map(f=>f.path));
 for(const f of all){const target=join(directory,basename(f.path));if(selectedPaths.has(f.path))writeFileSync(target,blobs.get(f.path));else if(existsSync(target))unlinkSync(target);}
 const expected=selected.map(f=>basename(f.path)).sort();exactPending(readdirSync(directory).filter(n=>n.endsWith('.sql')).sort(),expected);
 return {lineage,through,count:expected.length,versions:selected.map(f=>f.version)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=Object.fromEntries(process.argv.slice(2).reduce((a,x,i,v)=>i%2?a:[...a,[x.replace(/^--/,''),v[i+1]]],[]));
 const root=resolve(args.root??process.cwd());
 if(args.action==='convergence-catalog-query'){readConvergenceSuccessor(root);process.stdout.write(INTERVENTION_CATALOG_CAPTURE_SQL);}
 else if(args.action==='convergence-catalog-format'){readConvergenceSuccessor(root);const rows=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(args.input)));writeFileSync(args.output,JSON.stringify(catalogDocument(rows))+'\n',{flag:'wx'});}
 else if(args.action==='stage')console.log(JSON.stringify(stage(root,args.workdir,args.lineage,args.through)));
 else if(args.action==='template'){const p=readPinned(root);if(!Object.hasOwn(p.contract.templatesAndFixtures,args.path))throw Error('Unpinned template');writeFileSync(args.output,p.blobs.get(args.path));}
 else if(args.action==='pending'){const c=readPinned(root).contract;console.log(JSON.stringify(pendingVersions(c,args.lineage,args.after,args.through)));}
 else {const p=readPinned(root);console.log(JSON.stringify({ok:true,head:p.head,scope:'legacy-through-446',target:p.contract.target,historicalCount:446,baselineCount:33,repositoryTarget:p.repositoryMigrations.at(-1).version,repositoryHistoricalCount:p.repository.migrationCount,repositoryVerificationOnly:true,legacyStagingMaximum:p.authorization.version}));}
}
