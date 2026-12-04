import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {validateStorageCiProvenance,cleanupSuccessor,digest} from './lib/forge-storage-full-tail.mjs';
import {readAdmissionSuccessor} from './lib/storage-admission-successor.mjs';
// Only the existing GitHub-owned guarded baseline. Never a hosted target or an
// environment-variable supplied connection string.
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.ok(process.env.RUNNER_TEMP);
const container='supabase_db_nursery';
const query=q=>execFileSync('docker',['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input:`begin read only;${q};commit;`,encoding:'utf8'}).trim();
const provenance=JSON.parse(query("select json_build_object('lineage',(select lineage from forge_meta.database_lineage where singleton),'head',(select max(version) from supabase_migrations.schema_migrations),'versions',(select json_agg(version order by version) from supabase_migrations.schema_migrations where version>='20261111180013'))"));
const {contract:admission}=readAdmissionSuccessor();
validateStorageCiProvenance(JSON.parse(readFileSync('docs/database/certification/storage-full-tail-446.json','utf8')),provenance,{includeCleanup:true});
const sql=readFileSync('supabase/tests/storage_billing_hosted_release_contract.sql','utf8').trim().replace(/;$/,'');
const contract=JSON.parse(query(`select row_to_json(s) from (${sql}) s`));
assert.equal(contract.storage_stage,4);assert.equal(contract.storage_contract_ok,true);assert.equal(contract.financial_mode,'test');
const successorSql=readFileSync('supabase/tests/storage_successor_hosted_release_contract.sql','utf8').trim().replace(/;$/,'');
const successorContract=JSON.parse(query(`select row_to_json(s) from (${successorSql}) s`));
assert.equal(successorContract.storage_stage,6);assert.equal(successorContract.storage_contract_ok,true);assert.equal(successorContract.financial_mode,'test');
const admissionSql=readFileSync(admission.executionContract,'utf8').trim().replace(/;$/,'');
const admissionContract=JSON.parse(query(`select row_to_json(s) from (${admissionSql}) s`));
assert.equal(admissionContract.storage_stage,7);assert.equal(admissionContract.storage_contract_ok,true);
const quenchSql=readFileSync('supabase/tests/quench_public_execute_448_contract.sql','utf8').trim().replace(/;$/,'');
const quenchContract=JSON.parse(query(`select row_to_json(s) from (${quenchSql}) s`));
assert.equal(quenchContract.storage_stage,8);assert.equal(quenchContract.storage_contract_ok,true);
// Pin the active 449 body as well as its history: a version row alone is not certification.
const cleanupBytes=readFileSync(cleanupSuccessor.path);
assert.equal(digest(cleanupBytes),cleanupSuccessor.sha256);
const cleanupBody=cleanupBytes.toString('utf8').split('$$')[1];
assert.ok(cleanupBody);
const cleanupContract=JSON.parse(query(`select json_build_object(
 'bodySha256',encode(extensions.digest(convert_to(p.prosrc,'UTF8'),'sha256'),'hex'),
 'owner',pg_get_userbyid(p.proowner),'securityDefiner',p.prosecdef,'settings',p.proconfig,
 'anonymousExecute',has_function_privilege('anon',p.oid,'EXECUTE'),
 'authenticatedExecute',has_function_privilege('authenticated',p.oid,'EXECUTE'),
 'serviceExecute',has_function_privilege('service_role',p.oid,'EXECUTE'))
 from pg_proc p where p.oid='tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean)'::regprocedure`));
assert.deepEqual(cleanupContract,{bodySha256:digest(cleanupBody),owner:'postgres',securityDefiner:true,
 settings:['search_path=pg_catalog, tongs'],anonymousExecute:false,authenticatedExecute:false,serviceExecute:true});
assert.equal(query("select current_setting('transaction_read_only')"),'on');
console.log(JSON.stringify({result:'PASS',provenance,contract,successorContract,admissionContract,quenchContract,cleanupContract,readOnly:true,historicalStateEquivalence:false}));
