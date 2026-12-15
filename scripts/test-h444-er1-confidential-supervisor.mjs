// Pure/fake-observation proof. No Windows Job, subprocess, accepted input or DPAPI.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {compileConfidentialWorkerRequest,validateConfidentialJobReceipt,actualConfidentialChildrenClosed,sanitizeConfidentialSupervisorReceipt,assertSyntheticConfidentialFaultWitness,validateConfidentialLaunchProgramPath,CONFIDENTIAL_CANDIDATE,CONFIDENTIAL_SUPERVISOR_SCHEMA,CONFIDENTIAL_WORKER,CONFIDENTIAL_SUPERVISOR,CONFIDENTIAL_NODE_SHA256} from './lib/h444-er1-confidential-supervisor.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function fixture(){
 const paths=[CONFIDENTIAL_WORKER,CONFIDENTIAL_SUPERVISOR,'scripts/lib/h444-er1-confidential-synthetic-worker.mjs'];
 const bytes=new Map(paths.map(p=>[p,readFileSync(p)])),programs=[...bytes].map(([path,b])=>({path,sha256:sha(b)})).sort((a,b)=>a.path.localeCompare(b.path));
 const executables=Object.fromEntries(['bootstrap','supervisor','processor'].map((k,i)=>[k,{path:paths[i],absolutePath:'D:/nursery/nursery/'+paths[i],sha256:programs.find(p=>p.path===paths[i]).sha256}]));executables.node={absolutePath:'C:/synthetic/node.exe',sha256:CONFIDENTIAL_NODE_SHA256};
 return {bytes,binding:{candidate:CONFIDENTIAL_CANDIDATE,operationId:'00000000-0000-4000-8000-000000000001',sourceRoot:'D:/nursery/nursery',maximumAttempts:1,automaticRetries:0,evidenceKind:'synthetic-offline',
 packageSha256:'b'.repeat(64),independentReviewSha256:'c'.repeat(64),moduleGraphProofSha256:'d'.repeat(64),programClosureSha256:sha(canonical([...programs].sort((a,b)=>a.path.localeCompare(b.path)))),programs,executables,
 window:{notBefore:'2026-12-14T12:00:00Z',dispatchBefore:'2026-12-14T12:25:00Z',expiresAt:'2026-12-14T12:30:00Z'},limits:{memoryBytes:1073741824,activeProcesses:4,maximumLogicalCpus:3},payload:{synthetic:true,mode:'success'}}};
}
const now=new Date('2026-12-14T12:01:00Z');
test('launch is private stdin, bounded, closed source and fixed synthetic processor',()=>{
 const f=fixture(),v=compileConfidentialWorkerRequest(f.binding,f.bytes,now);assert.equal(v.sha256,sha(v.bytes));assert.equal(v.request.schema,CONFIDENTIAL_SUPERVISOR_SCHEMA);
 assert.ok(v.powershellArguments.includes('-NoProfile'));assert.ok(!v.powershellArguments.some(v=>v.includes('payload')));assert.equal(v.certified,false);
});
test('source drift, duplicate programs, arbitrary processors, absolute traversal and resource changes fail before launch',()=>{
 for(const change of [f=>f.bytes.set(CONFIDENTIAL_WORKER,Buffer.from('changed')),f=>f.binding.programs.push(f.binding.programs[0]),f=>f.binding.executables.processor.path='scripts/lib/unreviewed.mjs',f=>f.binding.programs[0].path='../escape.mjs',f=>f.binding.limits.memoryBytes++,f=>f.binding.automaticRetries=1]){
  const f=fixture();change(f);assert.throws(()=>compileConfidentialWorkerRequest(f.binding,f.bytes,now));
 }
});
test('accepted mode cannot use synthetic worker and dispatch/cleanup deadlines remain bounded',()=>{
 const f=fixture();f.binding.evidenceKind='accepted-read-only';assert.throws(()=>compileConfidentialWorkerRequest(f.binding,f.bytes,now));
 for(const at of ['2026-12-14T11:59:59Z','2026-12-14T12:25:00Z']){const f=fixture();assert.throws(()=>compileConfidentialWorkerRequest(f.binding,f.bytes,new Date(at)));}
 const g=fixture();g.binding.window.expiresAt='2026-12-14T12:29:00Z';assert.throws(()=>compileConfidentialWorkerRequest(g.binding,g.bytes,now));
});
test('full accepted inspection launch admits its exact reviewed resource closure with size caps',()=>{
 const f=fixture(),old=f.binding.executables.processor.path,path='scripts/lib/h444-er1-confidential-inspection-worker.mjs';
 f.bytes.delete(old);f.bytes.set(path,readFileSync(path));f.binding.executables.processor={path,absolutePath:'D:/nursery/nursery/'+path,sha256:sha(f.bytes.get(path))};f.binding.evidenceKind='accepted-read-only';
 const resource='node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js';f.bytes.set(resource,Buffer.alloc(2*1024*1024+1));
 const refresh=()=>{f.binding.programs=[...f.bytes].map(([path,b])=>({path,sha256:sha(b)})).sort((a,b)=>a.path.localeCompare(b.path));f.binding.programClosureSha256=sha(canonical([...f.binding.programs].sort((a,b)=>a.path.localeCompare(b.path))));};refresh();
 assert.doesNotThrow(()=>compileConfidentialWorkerRequest(f.binding,f.bytes,now));
 for(const p of ['docs/database/certification/storage-full-tail-446.json','supabase/tests/storage_authentic_predecessor.sql'])assert.equal(validateConfidentialLaunchProgramPath(p),p);
 for(const p of ['.env','docs/private.json','supabase/migrations/anything.sql','node_modules/typescript/lib/typescript.js','scripts/lib/../escape.mjs'])assert.throws(()=>validateConfidentialLaunchProgramPath(p));
 f.bytes.set(resource,Buffer.alloc(16*1024*1024+1));refresh();assert.throws(()=>compileConfidentialWorkerRequest(f.binding,f.bytes,now),/bounded_program_file/);
 f.bytes.set(resource,Buffer.from('public fixture'));f.bytes.set(CONFIDENTIAL_WORKER,Buffer.alloc(2*1024*1024+1));refresh();assert.throws(()=>compileConfidentialWorkerRequest(f.binding,f.bytes,now),/bounded_program_file/);
});
test('canonical source wire order is mandatory even when reversed or rotated rows have the same canonical hash',()=>{
 const f=fixture(),expected=f.binding.programClosureSha256;
 for(const programs of [[...f.binding.programs].reverse(),[...f.binding.programs.slice(1),f.binding.programs[0]]]){
  assert.equal(sha(canonical([...programs].sort((a,b)=>a.path.localeCompare(b.path)))),expected);
  assert.throws(()=>compileConfidentialWorkerRequest({...f.binding,programs},f.bytes,now),/canonical_program_wire_order/);
 }
});
test('slot-policy prefix rows preserve the exact Node canonical sequence and PowerShell hashes verified wire rows without culture sorting',()=>{
 const f=fixture();for(const path of ['scripts/lib/h444-er1-inventory-slot.mjs','scripts/lib/h444-er1-inventory-slot-policy.mjs'])f.bytes.set(path,Buffer.from('PUBLIC SYNTHETIC SOURCE ONLY'));
 f.binding.programs=[...f.bytes].map(([path,b])=>({path,sha256:sha(b)})).sort((a,b)=>a.path.localeCompare(b.path));f.binding.programClosureSha256=sha(canonical(f.binding.programs));
 const compiled=compileConfidentialWorkerRequest(f.binding,f.bytes,now),paths=compiled.request.programs.map(p=>p.path);
 assert.ok(paths.indexOf('scripts/lib/h444-er1-inventory-slot-policy.mjs')<paths.indexOf('scripts/lib/h444-er1-inventory-slot.mjs'));assert.deepEqual(JSON.parse(compiled.bytes).programs,f.binding.programs);
 const ps=readFileSync(CONFIDENTIAL_SUPERVISOR,'utf8'),producer=ps.slice(ps.indexOf('  $closureEntries='),ps.indexOf('  foreach($key in',ps.indexOf('  $closureEntries=')));
 assert.match(producer,/\$config\.programs\|ForEach-Object/);assert.doesNotMatch(producer,/Sort-Object/);assert.match(producer,/Ensure \(\$actualClosure -ceq \$config\.programClosureSha256\)/);
});
test('drain handshake requires actual only-worker job accounting, not kill flags or a zero guess',()=>{
 assert.equal(actualConfidentialChildrenClosed({jobAssigned:true,activeProcesses:1,processIds:[42]},42),true);
 for(const observation of [{jobAssigned:false,activeProcesses:1,processIds:[42]},{jobAssigned:true,activeProcesses:2,processIds:[42,43]},{jobAssigned:true,activeProcesses:0,processIds:[]},{jobAssigned:true,activeProcesses:1,processIds:[43]},{killRequested:true,allClosed:true}])assert.equal(actualConfidentialChildrenClosed(observation,42),false);
});
function receipt(binding){return {schema:CONFIDENTIAL_SUPERVISOR_SCHEMA,operationId:binding.operationId,candidate:binding.candidate,programClosureSha256:binding.programClosureSha256,jobAssigned:true,gateOpened:true,jobFlags:0x2208,jobMemoryLimit:1073741824,jobProcessLimit:4,logicalProcessors:16,cpuRate:1875,workerExitObserved:true,activeProcessesAtClose:0,terminationVerified:true,restored:false,certified:false,automaticRetries:0,status:'COMPLETED_WITH_HOLDS',workerExitCode:0,reason:'NATURAL_CLOSE',result:{status:'SYNTHETIC_ONLY'}};}
test('final observation must include actual worker exit AND zero descendants with exact observed job limits',()=>{
 const f=fixture(),r=receipt(f.binding);assert.deepEqual(validateConfidentialJobReceipt(r,f.binding),{terminationVerified:true,status:'COMPLETED_WITH_HOLDS',certified:false,restored:false});
 for(const change of [x=>x.workerExitObserved=false,x=>x.activeProcessesAtClose=1,x=>x.terminationVerified=false,x=>x.jobFlags|=0x800,x=>x.cpuRate++,x=>x.workerExitCode=2,x=>x.gateOpened=false]){const v=structuredClone(r);change(v);assert.throws(()=>validateConfidentialJobReceipt(v,f.binding));}
});
test('bounded actual cleanup HOLD is distinct from successful processing and never certification PASS',()=>{
 const f=fixture(),r=receipt(f.binding);r.status='HOLD';r.reason='CONFIDENTIAL_EXECUTION_REJECTED';r.workerExitCode=2;assert.equal(validateConfidentialJobReceipt(r,f.binding).status,'HOLD');
 r.activeProcessesAtClose=1;assert.throws(()=>validateConfidentialJobReceipt(r,f.binding));
});
test('PowerShell owns kill-on-close nonbreakaway job, bounded IO and process accounting; no broad host commands',()=>{
 const s=readFileSync(CONFIDENTIAL_SUPERVISOR,'utf8');assert.match(s,/e\.Basic\.Flags=0x2208/);assert.match(s,/cpu\.Flags!=5/);assert.match(s,/Get<Accounting>\(1\)\.Active/);assert.match(s,/QueryInformationJobObject\(handle,3/);
 assert.match(s,/\$job\.Assign\(\$child\.Handle\)/);assert.ok(s.indexOf('$job.Assign($child.Handle)')<s.indexOf('SendPrivate $packet'));
 assert.match(s,/\$child\.WaitForExit\(20\)/);assert.match(s,/\$zero=\(\$job\.Active\(\) -eq 0\)/);assert.match(s,/\.ReadAsync\(/);assert.match(s,/\.WriteLineAsync\(/);
 assert.doesNotMatch(s,/Stop-Process|taskkill|Set-ItemProperty|Set-MpPreference|Win32_PageFile|Suspend-BitLocker|BREAKAWAY_OK|SILENT_BREAKAWAY_OK|Write-Host|Start-Transcript/);
 assert.match(s,/ValidatePublicResult \$event\.result/);assert.match(s,/\$p\.Name -cin \$allowed/);assert.match(s,/\$inputDeadline=\[DateTimeOffset\]::UtcNow\.AddSeconds\(10\)/);
});
test('console-free worker launch restricts handle inheritance and stays suspended until Job assignment',()=>{
 const s=readFileSync(CONFIDENTIAL_SUPERVISOR,'utf8');
 assert.match(s,/const uint creationFlags=0x0008040C/);
 assert.match(s,/InitializeProcThreadAttributeList\(attributes,1,0,ref size\)/);
 assert.match(s,/new IntPtr\(0x00020002\),handles,new IntPtr\(3\*IntPtr\.Size\)/);
 assert.match(s,/Marshal\.WriteIntPtr\(handles,0,inputRead\)/);
 assert.match(s,/Marshal\.WriteIntPtr\(handles,IntPtr\.Size,outputWrite\)/);
 assert.match(s,/Marshal\.WriteIntPtr\(handles,2\*IntPtr\.Size,errorWrite\)/);
 assert.ok(s.indexOf('$child.StartSuspended($info)')<s.indexOf('$job.Assign($child.Handle)'));
 assert.ok(s.indexOf('$job.Assign($child.Handle)')<s.indexOf('Ensure ($child.Resume())'));
 assert.ok(s.indexOf('Ensure ($child.Resume())')<s.indexOf('SendPrivate $packet'));
 assert.match(s,/new StreamWriter\(input,new UTF8Encoding\(false\)\)/);
 assert.match(s,/Started=true;\s+var input=Pipe/);
 assert.match(s,/handle=IntPtr\.Zero;try\{return new FileStream/);
 assert.match(s,/catch\{owner\.Dispose\(\);throw;\}/);
 assert.match(s,/finally\{if\(\$child\.Started\)\{\$receipt\.workerCreated=\$true/);
 assert.match(s,/try\{if\(StandardInput!=null\)StandardInput\.Dispose\(\);\}finally\{try\{if\(StandardOutput!=null\)StandardOutput\.Dispose\(\);\}finally\{try\{if\(StandardError!=null\)StandardError\.Dispose\(\);\}finally\{Close\(ref inputWrite\)/);
});
test('public-helper success requires actual helper closure and two only-worker drain observations',()=>{
 const r={...receipt(fixture().binding),drainCheckCount:2,maximumDrainActiveProcessesObserved:1};
 assert.doesNotThrow(()=>assertSyntheticConfidentialFaultWitness(r,'public-helper'));
 for(const change of [v=>v.drainCheckCount=1,v=>v.maximumDrainActiveProcessesObserved=2,v=>v.terminationVerified=false]){const v=structuredClone(r);change(v);assert.throws(()=>assertSyntheticConfidentialFaultWitness(v,'public-helper'));}
 const worker=readFileSync('scripts/lib/h444-er1-confidential-synthetic-worker.mjs','utf8');
 assert.match(worker,/await observeConfidentialWindowsIdentity/);assert.match(worker,/programs:payload\.programs,terminationReceipt/);
 assert.doesNotMatch(worker,/decrypt|readAccepted|evidence\.h444enc|dpapiKey/);
 const driver=readFileSync('scripts/test-h444-er1-confidential-supervisor-native.mjs','utf8');
 for(const name of ['h444-er1-confidential-host-identity.mjs','h444-er1-host-headroom.mjs','h444-er1-confidential-host-observation.ps1','h444-er1-confidential-source-parser.ps1'])assert.ok(driver.includes(name));
 assert.match(driver,/\['success','public-helper','nested-active'/);
});
test('bootstrap imports no secret helper before gate and never exits over descendant handles',()=>{
 const s=readFileSync(CONFIDENTIAL_WORKER,'utf8');assert.ok(s.indexOf('const config=await gate')<s.indexOf('await import('));assert.ok(s.indexOf('const config=await gate')<s.indexOf('await readFile('));assert.doesNotMatch(s,/process\.exit\s*\(|storage-h444-output|decryptExportBundle/);
 assert.match(s,/PRIVATE_PROTOCOL_REJECTED/);assert.match(s,/pending\.set/);assert.match(s,/CONFIDENTIAL_WORKER_REJECTED/);
});
test('failed pre-gate facts survive sanitization before expected Job policy rejects them',()=>{
 const f=fixture(),r={...receipt(f.binding),phase:'SOURCE_VERIFICATION',workerCreated:false,noWorkerCreated:true,status:'HOLD',reason:'CONFIDENTIAL_EXECUTION_REJECTED',jobAssigned:false,gateOpened:false,workerExitObserved:false,activeProcessesAtClose:null,terminationVerified:false};delete r.result;
 const safe=sanitizeConfidentialSupervisorReceipt(r);assert.deepEqual(safe,r);assert.throws(()=>validateConfidentialJobReceipt(safe,f.binding));
 for(const change of [r=>r.rawDiagnostic='SYNTHETIC',r=>r.reason='UNREVIEWED_RAW_VALUE',r=>r.programClosureSha256=['a'.repeat(64),'SYNTHETIC'],r=>r.result={unknown:'SYNTHETIC'}]){const value=structuredClone(r);change(value);assert.throws(()=>sanitizeConfidentialSupervisorReceipt(value));}
});
test('native test journals launch and complete sanitized observation before policy validation',()=>{
 const s=readFileSync('scripts/test-h444-er1-confidential-supervisor-native.mjs','utf8');assert.match(s,/open\(file,'wx',0o600\)/);assert.match(s,/await handle\.sync\(\)/);
 assert.ok(s.indexOf("await writeEvidence(operationId,'intent'")<s.indexOf('const observed=await ownedProcess'));
 assert.ok(s.indexOf("writeEvidence(operationId,'observed'")<s.indexOf('validateConfidentialJobReceipt(receipt,binding)'));
});
test('unrelated cleanup HOLD cannot substitute for any intended native fault boundary',()=>{
 const base={...receipt(fixture().binding),status:'HOLD',reason:'CONFIDENTIAL_EXECUTION_REJECTED',phase:'GATED',jobKillRequested:true,drainCheckCount:0,maximumDrainActiveProcessesObserved:0,orphanActiveProcessesObserved:0,stdoutOverflowObserved:false,stdoutBytesObserved:0,stderrBytesObserved:0,publicResultRejected:false,deadlineReached:false};
 const witnesses={'nested-active':{drainCheckCount:1,maximumDrainActiveProcessesObserved:2},'nested-orphan':{phase:'PUBLIC_RESULT',workerExitCode:0,orphanActiveProcessesObserved:1},'stdout-overflow':{stdoutOverflowObserved:true,stdoutBytesObserved:8193},'stderr-fault':{stderrBytesObserved:1},'forged-result':{publicResultRejected:true},'forged-array-result':{publicResultRejected:true},'silent-stall':{deadlineReached:true}};
 for(const [mode,witness] of Object.entries(witnesses)){assert.throws(()=>assertSyntheticConfidentialFaultWitness(base,mode));assert.doesNotThrow(()=>assertSyntheticConfidentialFaultWitness({...base,...witness},mode));}
 assert.throws(()=>assertSyntheticConfidentialFaultWitness({...base,deadlineReached:true,terminationVerified:false},'silent-stall'));
});
test('actual supervisors and runners observe fixed host reserve before source work and child creation',()=>{
 const ps=readFileSync(CONFIDENTIAL_SUPERVISOR,'utf8');assert.match(ps,/GlobalMemoryStatusEx/);assert.match(ps,/\$available -ge \[uint64\]2147483648/);
 assert.ok(ps.indexOf('$receipt.initialHostAvailableBytes=RequireHostReserve')<ps.indexOf("$receipt.phase='SOURCE_VERIFICATION'"));
 assert.ok(ps.indexOf('$receipt.precreationHostAvailableBytes=RequireHostReserve')<ps.indexOf('$job=[H444OwnedJob]::new'));
 assert.ok(ps.indexOf('$receipt.preworkerHostAvailableBytes=RequireHostReserve')<ps.indexOf('$child.StartSuspended($info)'));
 for(const file of ['scripts/test-h444-er1-confidential-supervisor-native.mjs','scripts/test-h444-er1-confidential-gate-native.mjs']){
  const s=readFileSync(file,'utf8');assert.ok(s.indexOf('const initialHostHeadroom=requireH444HostHeadroom()')<s.indexOf('readFileSync(process.execPath)'));
  assert.match(s,/const hostHeadroom=requireH444HostHeadroom\(\);/);
 }
 const diag=readFileSync('scripts/lib/h444-er1-confidential-gate-diagnostic.ps1','utf8');assert.match(diag,/GlobalMemoryStatusEx/);assert.ok(diag.indexOf('$r.preworkerHostAvailableBytes=RequireHostReserve')<diag.indexOf('Require ($child.Start())'));
 // The new memory helper must not change which reviewed Job classes are extracted.
 assert.match(diag,/\$text\.IndexOf\(\$marker,\$compilation\)/);
});
test('Windows orphan fixture survives libuv parent-exit cleanup while keeping outer Job protection',()=>{
 const s=readFileSync('scripts/lib/h444-er1-confidential-synthetic-worker.mjs','utf8');
 assert.match(s,/stdio:'ignore',windowsHide:true,detached:payload\.mode==='nested-orphan'/);
 assert.match(s,/if\(payload\.mode==='nested-orphan'\)\{child\.unref\(\);return result;\}/);
 assert.doesNotMatch(s,/BREAKAWAY_FROM_JOB|BREAKAWAY_OK|taskkill|process\.exit\s*\(/);
});
