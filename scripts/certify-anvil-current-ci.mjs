import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {validateRepositoryStorageCiProvenance} from './lib/forge-storage-full-tail.mjs';

assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(process.env.GITHUB_REPOSITORY,'JosephSCH0157/nursery');
assert.match(process.env.GITHUB_RUN_ID??'',/^\d+$/);
assert.match(process.env.GITHUB_RUN_ATTEMPT??'',/^\d+$/);
const project=`forge-he3-browser-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`;
const container=`supabase_db_${project}`;
assert.equal(process.env.SUPABASE_DB_CONTAINER,container);
const run=(command,args,options={})=>execFileSync(command,args,{encoding:'utf8',windowsHide:true,timeout:30000,...options});
assert.equal(run('supabase',['--version']).trim().split(/\r?\n/)[0],'2.84.2');
const info=JSON.parse(run('docker',['inspect',container]))[0];
assert.equal(info.Config.Labels['com.supabase.cli.project'],project);
const provenance=JSON.parse(run('docker',['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],
 {input:"begin read only; select json_build_object('lineage',(select lineage from forge_meta.database_lineage where singleton),'head',(select max(version) from supabase_migrations.schema_migrations),'versions',(select json_agg(version order by version) from supabase_migrations.schema_migrations)); rollback;"}));
const sourceScope=validateRepositoryStorageCiProvenance(process.cwd(),provenance);
// Only the genuinely job-owned, exact-current baseline reaches the write fixture.
execFileSync(process.execPath,['scripts/verify-venue-neutral-recording-authority-db.mjs'],{
 stdio:'inherit',env:{...process.env,FORGE_ANVIL_CURRENT_CI_SOURCE:'verified'},windowsHide:true,
});
console.log(JSON.stringify({ok:true,sourceScope,scope:'current-tail-recording-contract',historicalCertified:false,
 fullIntegratedReleaseCertified:false,cleanup:'Owned by the guarded browser job teardown'}));
