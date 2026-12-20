// Compile generated PowerShell text only. The parser NEVER executes that text,
// so neither helper can touch a real inspection namespace during this check.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LATE08_READ_DEFINITIONS,buildLate08NativeScript,buildLate08PublicationScript,buildLate08PublicSnapshotScript,buildLate08GeneratedFileIdentityProbeScript,runLate08Native} from './lib/h444-er1-inspection08-late-runtime.mjs';
const compiler="$text=[Console]::In.ReadToEnd();$tokens=$null;$errors=$null;$null=[Management.Automation.Language.Parser]::ParseInput($text,[ref]$tokens,[ref]$errors);[Console]::Out.Write(([ordered]@{schema='generated-powershell-parse-only.v1';errors=@($errors).Count;executed=$false}|ConvertTo-Json -Compress))";
for(const [name,source]of [
 ['fixed ACL and exact PID metadata helper',()=>buildLate08NativeScript(LATE08_READ_DEFINITIONS.filter(r=>r.mode!=='ABSENCE_ONLY').map(r=>r.area+'/'+r.name))],
 ['fixed five-record protected CreateNew publisher',buildLate08PublicationScript],
 ['successor physical ACL SHA exact-reuse publisher',()=>buildLate08PublicationScript({allowExactReuse:true})],
 ['create-only public collection snapshot',()=>buildLate08PublicSnapshotScript('audit')],
 ['create-only per-session publication receipt',()=>buildLate08PublicSnapshotScript('publication',{auditOperationId:'12345678-1234-4234-9234-123456789abc',publicationAttemptOrdinal:16})],
 ['in-process file identity on a fixed generated-only fixture',()=>buildLate08GeneratedFileIdentityProbeScript('12345678-1234-4234-9234-123456789abc')],
])test('compile only: '+name,{skip:process.platform!=='win32'},async()=>{
 const started=Date.now(),window={notBefore:new Date(started-1).toISOString(),expiresAt:new Date(started+30000).toISOString()},input=Buffer.from(source());
 let n;try{n=await runLate08Native(compiler,{window,inputBytes:input,compileOnly:true});}finally{input.fill(0);}
 assert.equal(n.helper.actualClose,true);assert.equal(n.helper.code,0);assert.equal(n.helper.signal,null);assert.equal(n.helper.killRequested,false);assert.equal(n.helper.stderrBytes,0);
 let result;try{result=JSON.parse(n.out);}finally{n.out.fill(0);}assert.equal(result.schema,'generated-powershell-parse-only.v1');assert.equal(result.errors,0);assert.equal(result.executed,false);
});
