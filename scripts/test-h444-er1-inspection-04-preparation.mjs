// Public-source parser/ABI probes only. The creator's main body is NEVER run;
// no 03/04 path is observed, created, read, cleaned or otherwise touched.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {spawn,spawnSync} from 'node:child_process';import {EventEmitter} from 'node:events';
import {runInNewContext} from 'node:vm';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';
const file='scripts/prepare-h444-er1-inspection-04.ps1',source=readFileSync(file,'utf8').replaceAll('\r\n','\n'),sha=b=>createHash('sha256').update(b).digest('hex');
test('exact04 creator has only digest parameters and one protected-at-creation primitive',()=>{
 const param=source.slice(source.indexOf('param('),source.indexOf('\nSet-StrictMode'));assert.equal([...param.matchAll(/\[Parameter\(Mandatory=\$true\)\]\[string\]\$/g)].length,4);
 for(const name of ['ApprovedPackageSha256','OwnerApprovalSha256','ChoiceSha256','IndependentReviewSha256'])assert.ok(param.includes('$'+name));
 assert.match(source,/\$target=Join-Path \$base 'accepted-inspection-04'/);assert.equal([...source.matchAll(/::CreateDirectoryW\(/g)].length,1);
 assert.doesNotMatch(source,/accepted-inspection-03|ReadAllBytes\(\$(?:target|sourceCipher)|Remove-Item|DeleteFile|RemoveDirectory|Start-Process|Directory\]::CreateDirectory|New-Item|Unprotect|Protect\(/);
 assert.match(source,/SetAccessRuleProtection\(\$true,\$false\)/);assert.match(source,/if\(-not \[ForgeInspection04Preparation\]::CreateDirectoryW/);assert.match(source,/Require \(-not \(Test-Path -LiteralPath \$target\)\)/);
});
test('owner, path profile, actual metadata ACLs, runtime and one original window are prerequisites',()=>{
 for(const name of ['inspection04-owner-approval.json','inspection04-precreation-choice.json','inspection04-risk-preparation.json','inspection04-path-evidence.json','inspection04-precreation-independent-review.json'])assert.ok(source.includes(name));
 assert.match(source,/\$now-ge \$start-and \$now-lt \$cutoff/);assert.match(source,/\(\$cutoff-\$start\).TotalMinutes-le 25/);assert.match(source,/\(\$end-\$start\).TotalMinutes-le 30/);assert.match(source,/\(\$end-\$cutoff\).TotalMinutes-ge 5/);
 assert.ok(source.indexOf('$memory.ullAvailPhys-ge 2147483648')<source.indexOf('$creationInvoked=$true'));
 assert.match(source,/actualPs=\[Diagnostics.Process\]::GetCurrentProcess\(\).MainModule.FileName/);assert.ok(source.includes('95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961'));
 assert.match(source,/GetFullPath\(\$PSCommandPath\)-ceq \$creatorPath/);assert.ok(source.indexOf('NoReparse $creatorItem')<source.indexOf('[IO.File]::ReadAllBytes($creatorPath)'));assert.match(source,/\(Utc \$risk.approvedAt\)-eq \$approvalObserved/);
 const reader=source.slice(source.indexOf('function ReadMetadata'),source.indexOf('\nfunction PrivateAcl'));assert.ok(reader.indexOf('PrivateAcl $path')<reader.indexOf('[IO.File]::ReadAllBytes'));
 assert.ok(source.indexOf('PrivateAcl $base $script:approvedSid $true')<source.indexOf('$package=ReadMetadata'));
 assert.match(source,/canonicalCustodyNotYetIssued-eq \$true/);assert.match(source,/automaticFallbackAllowed-eq \$false/);assert.match(source,/relaxedProfileAllowed-eq \$false/);
});
test('exact issuance artifact keeps one unissued window, conditional actual custody binding, and operator/reviewer separation',()=>{
 const p=JSON.parse(readFileSync('docs/database/proposals/h444-er1-inspection-04-issuance-procedure.json','utf8'));assert.equal(p.operationId,null);assert.equal(p.window,null);assert.equal(p.authorityIssued,false);assert.equal(p.creator.sha256,sha(readFileSync(file)));assert.equal(p.creator.executionPermittedNow,false);
 assert.equal(p.originalLimits.windowMaximumMs,1800000);assert.equal(p.originalLimits.dispatchMaximumMs,1500000);assert.equal(p.originalLimits.cleanupReserveMinimumMs,300000);assert.equal(p.originalLimits.parentWaitMaximumMs,300000);assert.equal(p.originalLimits.reviewFreshnessMaximumMs,30000);
 assert.match(p.timingSemantics.conditionalBinding,/recordedAt and custodyBoundAt record the actual later/);assert.match(p.timingSemantics.resourceCreation,/No additional preparation window/);assert.match(p.timingSemantics.refusal,/Never backdate/);
 for(const c of ['prepareSlot','dispatch'])assert.ok(p.canonicalCommands[c].includes('accepted-inspection04-v1'));assert.ok(p.canonicalCommands.observer.includes('D:/nursery/nursery/scripts/run-h444-er1-inspection-observer.mjs'));
 const writer=p.metadataWriter.source;assert.doesNotMatch(writer,/core-independent-review|prechecked-review|independent-review[.]json|\.h444enc|decrypt|spawn|mkdir|unlink/);assert.ok(writer.includes('operator_cannot_issue_review_or_live_approval'));assert.ok(writer.includes('9d666b4bb37ac9b922e0cfed77a13645d197e8aa0c170cb3dcde45077dfb5607'));
 assert.ok(writer.includes("assert.equal(sha(ownerBytes),ownerSha)"));assert.ok(writer.includes("assert.equal(owner.approvedPackageSha256,packageSha)"));assert.ok(writer.includes('beforePublish:()=>{requireH444HostHeadroom();guard();}'));
 const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:writer,encoding:'utf8',timeout:10000,maxBuffer:131072,windowsHide:true,env:{}});assert.equal(result.error?.code,undefined);assert.equal(result.signal,null);assert.equal(result.status,0,result.stderr.slice(0,1024));
});
test('actual writer guard refuses early04 or late metadata both before preparation and at publication visibility',()=>{
 const writer=JSON.parse(readFileSync('docs/database/proposals/h444-er1-inspection-04-issuance-procedure.json','utf8')).metadataWriter.source,a=writer.indexOf('const guard=()=>'),b=writer.indexOf('\nguard();const file=',a);assert.ok(a>=0&&b>a);const fragment=writer.slice(a,b)+'\nglobalThis.actualGuard=guard;';assert.doesNotMatch(fragment,/fs\.|import|readFile|publish/);
 const context={assert,area:'output',name:'request.json',recorded:1000,start:2000,cutoff:25000,end:30000,Date:{now:()=>context.clock},clock:2000};runInNewContext(fragment,context);const guard=context.actualGuard;
 guard();context.clock=1999;assert.throws(guard,/all04_preparation_inside_original/);context.clock=24999;guard();context.clock=25000;assert.throws(guard,/all04_preparation_inside_original/);
 context.area='base';context.name='inspection04-directory-created.json';context.clock=29999;guard();context.clock=30000;assert.throws(guard,/directory_outcome_inside_original/);
 context.name='inspection04-risk-preparation.json';context.clock=1500;guard();context.clock=25000;assert.throws(guard,/base_preparation_before/);context.clock=999;assert.throws(guard,/actual_owner_record_precedes_write/);
});
function inputFunction(){const writer=JSON.parse(readFileSync('docs/database/proposals/h444-er1-inspection-04-issuance-procedure.json','utf8')).metadataWriter.source,a=writer.indexOf('async function readMetadataInput()'),b=writer.indexOf('\nconst raw=await readMetadataInput();',a);assert.ok(a>=0&&b>a);return writer.slice(a,b);}
test('actual bounded input function clears listeners/buffers and destroys stdin on timeout or overflow',async()=>{
 for(const mode of ['timeout','overflow','success']){const stdin=new EventEmitter();let destroyed=0,cleared=0,timerCallback;stdin.destroy=()=>{destroyed++;};stdin.resume=()=>{};
 const context={process:{stdin},Buffer,setTimeout:(f,ms)=>{assert.equal(ms,10000);timerCallback=f;return 1;},clearTimeout:id=>{assert.equal(id,1);cleared++;}};runInNewContext(inputFunction()+'\nglobalThis.reader=readMetadataInput;',context);const pending=context.reader();
 if(mode==='timeout'){timerCallback();await assert.rejects(pending,/METADATA_INPUT_REJECTED/);}else if(mode==='overflow'){const b=Buffer.alloc(1048577,1);stdin.emit('data',b);await assert.rejects(pending,/METADATA_INPUT_REJECTED/);assert.equal(b.every(x=>x===0),true);}else{const b=Buffer.from('{}');stdin.emit('data',b);stdin.emit('end');const result=await pending;assert.equal(result.toString(),'{}');assert.equal(b.every(x=>x===0),true);}
 assert.equal(destroyed,1);assert.equal(cleared,1);for(const name of ['data','end','error'])assert.equal(stdin.listenerCount(name),0);}
});
test('actual fixed10-second public input timeout closes its Node child while caller keeps stdin open',async()=>{
 const body=inputFunction()+"\ntry{await readMetadataInput();process.exitCode=2;}catch{process.stdout.write('PUBLIC_INPUT_HOLD_ONLY\\n');process.exitCode=1;}\n";assert.doesNotMatch(body,/fs\.|import|publish|accepted-inspection|\.h444enc/);
 const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.PATH='C:/WINDOWS/System32';if(process.platform==='win32')requireH444HostHeadroom();const started=Date.now();
 const actual=await new Promise((yes,no)=>{const child=spawn(process.execPath,['--input-type=module','--eval',body],{windowsHide:true,env,stdio:['pipe','pipe','pipe']});let stdout='',stderr='',killed=false;const timer=setTimeout(()=>{killed=true;child.kill();},13000);
 child.stdout.on('data',b=>{stdout+=b;assert.ok(stdout.length<=1024);});child.stderr.on('data',b=>{stderr+=b;});child.stdin.on('error',()=>{});child.on('error',no);child.on('close',(code,signal)=>{clearTimeout(timer);yes({code,signal,stdout,stderr,killed,actualClose:true});});});
 assert.equal(actual.actualClose,true);assert.equal(actual.killed,false);assert.equal(actual.signal,null);assert.equal(actual.code,1);assert.equal(actual.stderr,'');assert.equal(actual.stdout,'PUBLIC_INPUT_HOLD_ONLY\n');assert.ok(Date.now()-started>=10000);
});
test('actual PS5 parser and actual MEMORYSTATUSEX ABI succeed without running directory creation', {skip:process.platform!=='win32'?'Windows public parser/ABI probe':false},()=>{
 const ps='C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe';assert.equal(sha(readFileSync(ps)),'95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961');
 const match=/Add-Type -TypeDefinition @'\n([\s\S]*?)\n'@/.exec(source);assert.ok(match);const code=`Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$t=$null;$e=$null;[void][Management.Automation.Language.Parser]::ParseFile('D:/nursery/nursery/scripts/prepare-h444-er1-inspection-04.ps1',[ref]$t,[ref]$e);if(@($e).Count-ne 0){throw 'CREATOR_PARSE_REJECTED'}
Add-Type -TypeDefinition @'
${match[1]}
'@
$memory=New-Object ForgeInspection04Preparation+MEMORYSTATUSEX
if($memory.dwLength-ne 64-or -not [ForgeInspection04Preparation]::GlobalMemoryStatusEx($memory)-or $memory.ullAvailPhys-gt $memory.ullTotalPhys){throw 'MEMORY_ABI_REJECTED'}
$saSize=[Runtime.InteropServices.Marshal]::SizeOf([type][ForgeInspection04Preparation+SA]);if($saSize-ne 24){throw 'SA_ABI_REJECTED'}
[Console]::Out.WriteLine('PUBLIC_PARSE_AND_ABI_ONLY')
`;
 assert.doesNotMatch(code,/::CreateDirectoryW\(|Get-Acl|Get-Item|ReadAllBytes|Test-Path/);assert.ok(Buffer.byteLength(code)<65536);requireH444HostHeadroom();
 const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.PATH='C:/WINDOWS/System32';
 const result=spawnSync(ps,['-NoLogo','-NoProfile','-NonInteractive','-Command','$publicProbe=[Console]::In.ReadToEnd(); & ([scriptblock]::Create($publicProbe))'],{input:code,encoding:'utf8',timeout:10000,maxBuffer:131072,windowsHide:true,env});
 assert.equal(result.error?.code,undefined);assert.equal(result.signal,null);assert.equal(result.status,0,result.stderr.slice(0,2048));assert.equal(result.stderr,'');assert.equal(result.stdout.trim(),'PUBLIC_PARSE_AND_ABI_ONLY');
});
test('historical53 pins remain exact and legacy public verifier rejects changed current source', {skip:process.platform!=='win32'?'Windows public source verification probe':false},()=>{
 const bindingBytes=readFileSync('docs/database/proposals/h444-er1-inspection-04-source-bindings.json');assert.equal(sha(bindingBytes),'926c36a1676a7ce90b59b223cc75e80a3b145c23362a1c037b706003f8b4b243');
 const binding=JSON.parse(bindingBytes),rows=binding.fullUnion.programs;assert.equal(rows.length,53);
 const manifestBytes=readFileSync('scripts/fixtures/h444-er1-inspection04-historical-public-blobs.json');assert.equal(sha(manifestBytes),'442243f69480b6008b1b0a1a656cf2f3bd1d0fd9e9234aeea120c63363673714');const manifestText=new TextDecoder('utf-8',{fatal:true}).decode(manifestBytes),manifest=JSON.parse(manifestText);assert.equal(manifestText,JSON.stringify(manifest,null,2)+'\n');assert.deepEqual(Object.keys(manifest).sort(),['schema','originalSourceCommit','originalSourceBindingSha256','gitTrackedRows','externalDependencyRows'].sort());assert.equal(manifest.schema,'forge.h444-er1-inspection04-historical-public-blobs.v1');assert.equal(manifest.originalSourceCommit,'10d9158a6eaa15d43eb09420ac86f1cc9b0b0f6f');assert.equal(manifest.originalSourceBindingSha256,sha(bindingBytes));
 const tracked=[],changed=[];for(const row of rows){assert.ok(!row.path.includes('..')&&!/[\\\r\n\0]/.test(row.path));assert.match(row.path,/^(?:scripts\/|docs\/database\/|supabase\/tests\/|node_modules\/\.pnpm\/typescript@5\.9\.3\/node_modules\/typescript\/)/);const current=readFileSync(row.path);if(sha(current)!==row.sha256)changed.push(row.path);if(row.path.startsWith('node_modules/'))assert.equal(sha(current),row.sha256,'fixed external TypeScript dependency');else tracked.push(row);}
 assert.ok(changed.length>0,'standing candidate must not silently reuse the old exact04 source approval');
 assert.equal(manifest.gitTrackedRows.length,51);assert.equal(manifest.externalDependencyRows.length,2);for(const row of manifest.gitTrackedRows){assert.deepEqual(Object.keys(row).sort(),['path','sha256','gitBlobOid'].sort());assert.match(row.gitBlobOid,/^[a-f0-9]{40}$/);}assert.deepEqual(manifest.gitTrackedRows.map(({gitBlobOid,...row})=>row),[...tracked].sort((a,b)=>a.path.localeCompare(b.path)));assert.deepEqual(manifest.externalDependencyRows,rows.filter(row=>row.path.startsWith('node_modules/')));
 const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.PATH='C:/WINDOWS/System32';requireH444HostHeadroom();
 // Object IDs remain reachable through the reviewed clean successor trees;
 // CI does not need the superseded original commit or local recovery refs.
 // Read original public Git blobs in memory. The immutable raw SHA must match
 // the blob or its Windows CRLF checkout representation; no pin is replaced.
 // No checkout, runnable copy,
 // private evidence, output directory or inventory is created or inspected.
 const historical=spawnSync('C:/Program Files/Git/cmd/git.exe',['cat-file','--batch'],{input:manifest.gitTrackedRows.map(p=>p.gitBlobOid).join('\n')+'\n',timeout:10000,maxBuffer:33554432,windowsHide:true,env});assert.equal(historical.error?.code,undefined);assert.equal(historical.signal,null);assert.equal(historical.status,0,historical.stderr?.toString().slice(0,1024));assert.equal(historical.stderr.length,0);
 let offset=0;for(const row of manifest.gitTrackedRows){const end=historical.stdout.indexOf(10,offset);assert.ok(end>offset);const header=/^([a-f0-9]{40}) blob ([0-9]+)$/.exec(historical.stdout.subarray(offset,end).toString('ascii'));assert.ok(header,'original public blob exists: '+row.path);assert.equal(header[1],row.gitBlobOid);const size=Number(header[2]);assert.ok(size>0&&size<=2097152);offset=end+1;const bytes=historical.stdout.subarray(offset,offset+size);assert.equal(bytes.length,size);const originalText=new TextDecoder('utf-8',{fatal:true}).decode(bytes),checkoutCrLf=Buffer.from(originalText.replace(/\r?\n/g,'\r\n'),'utf8');assert.ok([sha(bytes),sha(checkoutCrLf)].includes(row.sha256),'exact original Git/Windows-checkout pin: '+row.path);offset+=size;assert.equal(historical.stdout[offset++],10);}assert.equal(offset,historical.stdout.length);
 const chunks=[];for(const [start,end]of [['function Require','\nfunction HashBytes'],['function HashBytes','\nfunction HashText'],['function NoReparse','\nfunction Utc'],['function VerifyPublicSource','\ntry{']]){const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);chunks.push(source.slice(a,b));}
 const code=`Set-StrictMode -Version Latest\n$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'\n${chunks.join('\n')}\n$binding=[IO.File]::ReadAllText('D:/nursery/nursery/docs/database/proposals/h444-er1-inspection-04-source-bindings.json')|ConvertFrom-Json\ntry{VerifyPublicSource $binding;throw 'UNEXPECTED_LEGACY_SOURCE_APPROVAL'}catch{if($_.Exception.Message -cne 'EXACT_04_PREPARATION_REJECTED'){throw}}\n[Console]::Out.WriteLine('PUBLIC_53_CHANGED_SOURCE_REJECTED')\n`;
 assert.doesNotMatch(code,/::CreateDirectoryW\(|accepted-inspection-04|inspection04-owner|DPAPI|Get-Acl/);assert.ok(Buffer.byteLength(code)<65536);requireH444HostHeadroom();
 const ps='C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe';assert.equal(sha(readFileSync(ps)),'95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961');
 const r=spawnSync(ps,['-NoLogo','-NoProfile','-NonInteractive','-Command','$publicProbe=[Console]::In.ReadToEnd(); & ([scriptblock]::Create($publicProbe))'],{input:code,encoding:'utf8',timeout:10000,maxBuffer:131072,windowsHide:true,env});assert.equal(r.error?.code,undefined);assert.equal(r.signal,null);assert.equal(r.status,0,r.stderr.slice(0,2048));assert.equal(r.stderr,'');assert.equal(r.stdout.trim(),'PUBLIC_53_CHANGED_SOURCE_REJECTED');
});
