import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
const path=process.cwd().replaceAll("'","''")+'/scripts/lib/forge-historical-manifest-result.ps1';
const good={ok:true,migrationCount:414,cutoff:'20261020171522',manifestSha256:'66a094037af456e95b34ec0ca3fb18bcc791d296fa6c2619af9639a87f7d7f40'};
function check(value,code=0,raw=false){
  const input=(raw?value:JSON.stringify(value)).replaceAll("'","''");
  return execFileSync('pwsh',['-NoProfile','-Command',`. '${path}'; try { $null=Assert-ForgeHistoricalManifestResult -StandardOutput '${input}' -ExitCode ${code}; 'ADMITTED' } catch { 'HELD' }`],{encoding:'utf8',timeout:10000,windowsHide:true}).trim();
}
test('successful structured historical result retains the exact governed contract',()=>{assert.equal(check(good),'ADMITTED');});
test('failure exit remains blocking even with a successful-looking JSON body',()=>{assert.equal(check(good,1),'HELD');});
test('zero exit cannot admit false, malformed, missing or changed historical evidence',()=>{
  for(const value of [{...good,ok:false},{...good,ok:'true'},{...good,migrationCount:413},{...good,cutoff:'20261020171523'},{...good,manifestSha256:'a'.repeat(64)},{}])assert.equal(check(value),'HELD');
  assert.equal(check('PASS: text followed by JSON',0,true),'HELD');
});
