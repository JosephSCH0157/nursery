import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const src=readFileSync(new URL('scripts/invoke-hammer-anvil-release.ps1',root),'utf8').replaceAll('\r\n','\n');
const gov=readFileSync(new URL('scripts/verify-hammer-anvil-release.mjs',root),'utf8');
test('one bounded normal push between preflight, immutable claim and automatic postflight',()=>{
 const lines=src.split('\n').filter(x=>x.includes("'db','push'"));
 assert.equal(lines.length,2);
 assert.ok(lines[0].includes("'--dry-run'"));
 assert.ok(lines[1].includes("'--linked','--yes','--workdir',$dir"));
 const order=['Test-HammerAnvilState ($Stage-1) $true',"Read-HammerAnvilGate 'consume'",lines[1],'Test-HammerAnvilState $Stage $false',"Read-HammerAnvilGate 'close'"];
 const positions=order.map(x=>src.indexOf(x));
 assert.ok(positions.every((p,i)=>p>=0&&(!i||p>positions[i-1])));
 assert.doesNotMatch(src,/--include-all|migration repair|--db-url|--file|--password|Invoke-Expression/i);
 assert.match(gov,/if\(index===1\)assert.deepEqual\(load\(receipt\(0,'verified'\)\),release\(0\)\)/);
 assert.equal((gov.match(/flag:'wx'/g)||[]).length,2);
});
test('no credentials needed to reject swapped tokens or a wrong candidate on Windows',()=>{
 if(process.platform!=='win32')return;
 for(const stage of [469,470]){
  const tokens=['APPLY-HAMMER-469-192e92da','APPLY-ANVIL-470-eef141d9'];
  for(const swapped of [true,false]){
   assert.throws(()=>execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-File','scripts/invoke-hammer-anvil-release.ps1',
    '-Stage',String(stage),'-Action','Apply','-Candidate','0'.repeat(40),'-Authorization',tokens[swapped?470-stage:stage-469]],
    {stdio:'pipe',windowsHide:true}),e=>String(e.stderr).includes(swapped?'Exact owner authorization required':'Unexpected release candidate'));
  }
 }
});
