// Pure offline negative checks. No credentials, linked workdir or database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const read=p=>readFileSync('scripts/'+p,'utf8');
const entry=read('invoke-anvil-472-release.ps1');
const gate=read('verify-anvil-472-release.mjs');
const sha=createHash('sha256').update(readFileSync('supabase/migrations/20261230112521_anvil_customer_accounting.sql')).digest('hex');
test('the same single version is bound throughout 472',()=>{
 for(const s of [gate,read('prepare-anvil-472-prefix.mjs'),read('test-anvil-customer-linux.mjs')]){
  assert.ok(s.includes(sha)&&s.includes('20261230112521'));
 }
 for(const s of [entry,gate])assert.ok(s.includes('APPLY-ANVIL-472-'+sha.slice(0,8)));
 assert.equal(entry.match(/'--yes'/g)?.length,1);
 assert.ok(entry.indexOf("Read-Anvil472Gate 'consume'")<entry.indexOf("'--yes'"));
 assert.ok(entry.indexOf("Test-Anvil472State $Stage $false")>entry.indexOf("'--yes'"));
 assert.match(gate,/writeFileSync\(receipt\('consumed'\).*flag:'wx'/);
});
test('wrong stage and wrong action rejected before private evidence',()=>{
 for(const args of [['471','check'],['472','apply']]){
  const result=spawnSync(process.execPath,['scripts/verify-anvil-472-release.mjs',...args],{encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/AssertionError/);
 }
});
test('PowerShell entry rejects incorrect authorization before setup',()=>{
 const run=spawnSync('pwsh',['-NoProfile','-File','scripts/invoke-anvil-472-release.ps1','-Stage','472','-Candidate','0'.repeat(40),'-Action','Apply','-Authorization','invalid'],{encoding:'utf8'});
 assert.equal(run.status,1);
 assert.match(run.stderr,/Exact owner authorization required/);
});
test('history, surface, protected rows and post-activation drift all stop the state check',()=>{
 // Run only the state function with offline doubles. Refuse any real external command.
 const fn=entry.slice(entry.indexOf('function Test-Anvil472State'),entry.indexOf('$previousOptions='))
  .replace(/^  & .*verify-supabase-lineage.*$/m,'');
 assert.doesNotMatch(fn,/verify-supabase-lineage|\bnode\b|^\s*&/m);
 const script=`
 $ErrorActionPreference='Stop'
 $plan=@{versions=(1..472);migration=@{path='migration.sql'}}
 $dir='unused'
 $ExpectedProtectedSha256='a'*64
 function Read-InspectionRows($sql,$column){
  switch($column){
   'version' {1..($expected-[int]($case -eq 'history'))|ForEach-Object {@{version=$_}}}
   'protected' {@{protected=if($case -eq 'protected'){'b'*64}else{'a'*64}}}
   'surface' {@{surface=if($case -eq 'surface'){'x'}
       elseif($case -eq 'inactiveBaseline'){'0f6787e59921387d560bea61a537d4cff49537e2aed5b6cb2606e71077f1419d'}
       elseif($expected -eq 471){'6afb685073a3b121a17cfa1b15bb73fb74adc917b64c1401d7bb46b3328c7114'}
       elseif($case -eq 'lostPolicies'){'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825'}
       else{'138b762f164d68bf2744129b2c23c725036c1227a19b8fd130a198885b89271b'}}}
   'ok' {@{ok='1'}}
   'inactive' {@{inactive=[int]($case -ne 'active')}}
   default {throw 'unknown projection'}
  }
 }
 function Invoke-ForgeSupabaseCli {return 'offline'}
 function Assert-ForgeSupabaseDryRunPlan {return $true}
 ${fn.replaceAll('$PSScriptRoot','scripts')}
 foreach($case in 'history','protected','surface','inactiveBaseline','lostPolicies','active','good'){
  $failed=$false
  try {Test-Anvil472State 471 $true; Test-Anvil472State 472 $false}
  catch {if($_.Exception.Message -notmatch 'Unexpected hosted|Protected state|Accounting dependency|Unexpected exposure'){throw};$failed=$true}
  if($failed -ne ($case -ne 'good')){throw "Unexpected outcome $case"}
 }
 `;
 const r=spawnSync('pwsh',['-NoProfile','-Command',script],{encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);
});
import {checkProof,checkReview,proofSha256} from './lib/anvil-472-proof.mjs';
test('paired catalog and cleanup evidence rejects changed results or different migration',()=>{
 const bytes=readFileSync('docs/database/certification/anvil-472-targeted.json');
 const proof=checkProof(bytes,sha);
 assert.throws(()=>checkProof(bytes,'0'.repeat(64)));
 assert.throws(()=>checkProof(Buffer.from(bytes.toString().replace('restrictive','permissive')),sha));
 assert.throws(()=>checkProof(Buffer.from(bytes.toString().replace('removedVerified','missing')),sha));
 const identity={candidate:'synthetic',migrationSha256:sha};
 const review={identity,reviewer:'/root/linux_review',proofSha256,reviewedAt:proof.completedAt,verdict:'APPROVED_472_ONLY'};
 checkReview(review,identity,proof);
 assert.throws(()=>checkReview({...review,reviewer:''},identity,proof));
 assert.throws(()=>checkReview({...review,proofSha256:'changed'},identity,proof));
 assert.throws(()=>checkReview(review,{...identity,candidate:'different'},proof));
});
