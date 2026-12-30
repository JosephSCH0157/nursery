import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const src=readFileSync(new URL('scripts/invoke-owner-471-release.ps1',root),'utf8').replaceAll('\r\n','\n');
const gov=readFileSync(new URL('scripts/verify-owner-471-release.mjs',root),'utf8');
test('one bounded normal push between preflight, immutable claim and automatic postflight',()=>{
 const lines=src.split('\n').filter(x=>x.includes("'db','push'"));
 assert.equal(lines.length,2);
 assert.ok(lines[0].includes("'--dry-run'"));
 assert.ok(lines[1].includes("'--linked','--yes','--workdir',$dir"));
 const order=['Test-Owner471State ($Stage-1) $true',"Read-Owner471Gate 'consume'",lines[1],'Test-Owner471State $Stage $false',"Read-Owner471Gate 'close'"];
 const positions=order.map(x=>src.indexOf(x));
 assert.ok(positions.every((p,i)=>p>=0&&(!i||p>positions[i-1])));
 assert.doesNotMatch(src,/--include-all|migration repair|--db-url|--file|--password|Invoke-Expression/i);
 assert.match(gov,/APPROVED_471_ONLY/);
 assert.match(gov,/assert.equal\(plan.repositoryMigrations.length,471\)/);
 assert.match(gov,/validateHostedRecoveryEvidence\(evidence/);
 assert.match(src,/ValidateSet\(471\)/);
 assert.equal((gov.match(/flag:'wx'/g)||[]).length,2);
});
test('no credentials needed to reject swapped tokens or a wrong candidate on Windows',()=>{
 if(process.platform!=='win32')return;
 for(const stage of [471]){
  const tokens=['APPLY-ANVIL-470-eef141d9','APPLY-OWNER-471-79513527'];
  for(const swapped of [true,false]){
   assert.throws(()=>execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-File','scripts/invoke-owner-471-release.ps1',
    '-Stage',String(stage),'-Action','Apply','-Candidate','0'.repeat(40),'-Authorization',tokens[swapped?0:1]],
    {stdio:'pipe',windowsHide:true}),e=>String(e.stderr).includes(swapped?'Exact owner authorization required':'Unexpected release candidate'));
  }
 }
});
