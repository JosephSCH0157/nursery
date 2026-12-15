// Actual Windows PowerShell policy replay only. No Job construction, workers,
// accepted inputs, inventory/output03 access, DPAPI, crypto calls or resources.
// JSON stdin contains fixed synthetic data, never code or function source.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {resolve,join} from 'node:path';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';

const ROOT=resolve('D:/nursery/nursery');
const SOURCE=join(ROOT,'scripts/lib/h444-er1-confidential-supervisor.ps1');
const PS=resolve('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe');
const PS_SHA='95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961';
const NODE=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe');
const NODE_SHA='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0';
const sha=b=>createHash('sha256').update(b).digest('hex');
function boundedPublicFile(file,max){
 const s=lstatSync(file);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max);
 assert.equal(realpathSync(file).toLowerCase(),file.toLowerCase());return readFileSync(file);
}
function span(source,start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&source.indexOf(start,a+start.length)===-1&&b>a,'fixed_public_policy_span');
 return source.slice(a,b);
}
export function extractSupervisorPublicPolicy(source){
 assert.equal(typeof source,'string');assert.ok(Buffer.byteLength(source)<=262144);
 const text=source.replace(/\r\n/g,'\n');
 const ensure=span(text,'function Ensure($condition) {','function RequireHostReserve {');
 const validators=span(text,'function ValidateInspectionStageReceipts($value) {','function FileHash(');
 assert.deepEqual([...validators.matchAll(/^function ([A-Za-z]+)\(/gm)].map(m=>m[1]),
  ['ValidateInspectionStageReceipts','ValidatePublicResult','ValidateInspectionStageFrame']);
 const marker="      }elseif($event.type -ceq 'RESULT'){";
 const result=span(text,marker,"\n      }\n      else {throw 'PRIVATE_PROTOCOL_REJECTED'}").slice(marker.length);
 assert.match(result,/ValidatePublicResult \$event\.result/);
 assert.match(result,/\$result=\$event\.result;\$receipt\.phase='PUBLIC_RESULT'/);
 const policy=ensure+validators+result;
 assert.doesNotMatch(policy,/\$(?:job|child|config|outPump|errPump)\b|New-Object|Add-Type|Start-Process|Invoke-Expression|ScriptBlock|FileHash|SafeFile|RequireHostReserve|\[IO\./i);
 return Object.freeze({ensure,validators,result,policySha256:sha(policy)});
}
const STAGE='forge.h444-er1-inspection-stage-receipts.v1',FRAME='forge.h444-er1-inspection-stage-frame.v1';
const initial=()=>({schema:STAGE,authentication:'NOT_STARTED',inventory:'NOT_STARTED',publication:'NOT_STARTED',cleanup:'NOT_REQUIRED'});
const stage=(authentication,inventory,publication,cleanup='UNVERIFIED')=>({schema:STAGE,authentication,inventory,publication,cleanup});
const frame=(sequence,final,stageReceipts)=>({schema:FRAME,sequence,final,stageReceipts});
const milestones=[['STARTED','NOT_STARTED','NOT_STARTED'],['COMPLETED','NOT_STARTED','NOT_STARTED'],
 ['COMPLETED','STARTED','NOT_STARTED'],['COMPLETED','COMPLETED','NOT_STARTED'],['COMPLETED','COMPLETED','STARTED']];
const successFrames=()=>[...milestones.map((m,i)=>frame(i+1,false,stage(...m))),frame(6,true,stage('COMPLETED','COMPLETED','COMPLETED','VERIFIED'))];
const synthetic=()=>({schema:'forge.h444-er1-synthetic-confidential-worker.v1',status:'SYNTHETIC_ONLY',evidenceKind:'synthetic-offline',restored:false,certified:false,automaticRetries:0});
const held=()=>({schema:'forge.h444-er1-accepted-dependency-inspection.v1',status:'HOLD',reason:'INSPECTION_OR_SAFEGUARD_REJECTED',
 restored:false,certified:false,plaintextPublished:false,automaticRetries:0,stageReceipts:initial()});
const complete=()=>({schema:'forge.h444-er1-accepted-dependency-inspection.v1',status:'INSPECTED_WITH_EXPLICIT_HOLDS',
 evidenceKind:'synthetic-offline',restored:false,certified:false,plaintextPublished:false,automaticRetries:0,complete:false,
 stageReceipts:stage('COMPLETED','COMPLETED','COMPLETED','VERIFIED'),encryptedInventorySha256:'a'.repeat(64),
 foreignKeyCount:0,projectionCount:0,holdCodes:['SYNTHETIC_ONLY']});
export function buildSupervisorPublicPolicyProbes(){
 const cases=[],add=(id,result,frames,accept)=>cases.push({id,event:{type:'RESULT',result},frames,accept});
 add('legacy-synthetic-absent-stages',synthetic(),[],true);
 add('real-initial-hold',held(),[frame(1,true,initial())],true);
 const rejected=stage('REJECTED','NOT_STARTED','NOT_STARTED','VERIFIED');
 add('real-authentication-hold',{...held(),stageReceipts:rejected},[frame(1,false,stage('STARTED','NOT_STARTED','NOT_STARTED')),frame(2,true,rejected)],true);
 add('real-inspected-complete',complete(),successFrames(),true);
 add('bootstrap-hold',{...held(),schema:'forge.h444-er1-confidential-worker.v1',reason:'WORKER_BINDING_OR_PREREQUISITE_REJECTED'},[frame(1,true,initial())],true);
 add('synthetic-explicit-stages',{...synthetic(),stageReceipts:initial()},[frame(1,true,initial())],true);
 const missing=held();delete missing.stageReceipts;add('real-mandatory-stage-missing',missing,[],false);
 const missingSuccess=complete();delete missingSuccess.stageReceipts;add('real-success-mandatory-stage-missing',missingSuccess,successFrames(),false);
 add('synthetic-prior-frame-without-stages',synthetic(),[frame(1,true,initial())],false);
 add('synthetic-null-stage',{...synthetic(),stageReceipts:null},[],false);
 add('unknown-result-field',{...synthetic(),sourcePath:'SYNTHETIC-PUBLIC-INVALID'},[],false);
 add('array-result',[synthetic()],[],false);
 add('null-result',null,[],false);
 add('scalar-result','SYNTHETIC-PUBLIC-INVALID',[],false);
 add('prototype-equivalent-result',JSON.parse(JSON.stringify(synthetic()).slice(0,-1)+',"__proto__":{"status":"SYNTHETIC_ONLY"}}'),[],false);
 add('constructor-equivalent-result',{...synthetic(),constructor:{prototype:{}}},[],false);
 add('wrong-case-field',{...synthetic(),StageReceipts:initial()},[],false);
 add('array-stage',{...held(),stageReceipts:[initial()]},[frame(1,true,initial())],false);
 add('prototype-equivalent-stage',{...held(),stageReceipts:{...initial(),constructor:'SYNTHETIC'}},[frame(1,true,initial())],false);
 add('causal-inventory-before-auth',{...held(),stageReceipts:stage('NOT_STARTED','COMPLETED','NOT_STARTED','VERIFIED')},
  [frame(1,true,stage('NOT_STARTED','COMPLETED','NOT_STARTED','VERIFIED'))],false);
 add('causal-publication-before-inventory',{...held(),stageReceipts:stage('COMPLETED','NOT_STARTED','STARTED','VERIFIED')},
  [frame(1,true,stage('COMPLETED','NOT_STARTED','STARTED','VERIFIED'))],false);
 add('final-frame-mismatch',held(),[frame(1,false,stage('STARTED','NOT_STARTED','NOT_STARTED')),frame(2,true,rejected)],false);
 add('unfinalized-frame',{...held(),stageReceipts:stage('STARTED','NOT_STARTED','NOT_STARTED')},
  [frame(1,false,stage('STARTED','NOT_STARTED','NOT_STARTED'))],false);
 add('missing-final-frame',held(),[],false);
 add('skipped-frame',held(),[frame(2,true,initial())],false);
 add('frame-after-final',held(),[frame(1,true,initial()),frame(2,true,initial())],false);
 add('unknown-frame-field',held(),[{...frame(1,true,initial()),raw:'SYNTHETIC'}],false);
 add('success-without-completed-stages',{...complete(),stageReceipts:initial()},[frame(1,true,initial())],false);
 const noDigest=complete();delete noDigest.encryptedInventorySha256;add('success-without-digest',noDigest,successFrames(),false);
 add('hold-with-success-digest',{...held(),encryptedInventorySha256:'a'.repeat(64)},[frame(1,true,initial())],false);
 add('hold-with-completed-publication',{...held(),stageReceipts:complete().stageReceipts},successFrames(),false);
 add('automatic-retry',{...synthetic(),automaticRetries:1},[],false);
 add('restoration-claim',{...synthetic(),restored:true},[],false);
 add('unknown-stage-enum',{...held(),stageReceipts:{...initial(),authentication:'SYNTHETIC'}},[frame(1,true,initial())],false);
 return cases;
}
function powershellProgram(policy){
 // Only fixed reviewed source spans enter the program. No stdin member is ever
 // evaluated as code, used as a path, or interpolated into command text.
 return `Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
${policy.ensure}
${policy.validators}
Ensure ($PSVersionTable.PSVersion.Major -eq 5 -and $PSVersionTable.PSVersion.Minor -eq 1)
$stream=[Console]::OpenStandardInput();$all=New-Object IO.MemoryStream;$part=New-Object byte[] 4096;$deadline=[DateTimeOffset]::UtcNow.AddSeconds(5)
try{
 while($true){$left=[int]($deadline-[DateTimeOffset]::UtcNow).TotalMilliseconds;Ensure ($left -gt 0);$read=$stream.ReadAsync($part,0,$part.Length);Ensure ($read.Wait($left));$n=$read.Result;if($n -eq 0){break};Ensure ($all.Length+$n -le 131072);$all.Write($part,0,$n)}
 $decoder=New-Object Text.UTF8Encoding($false,$true);$payload=$decoder.GetString($all.ToArray())|ConvertFrom-Json
}finally{$all.Dispose();[Array]::Clear($part,0,$part.Length)}
Ensure ($payload.schema -ceq 'forge.h444-er1-public-ps-protocol-input.v1' -and $payload.cases -is [Array] -and $payload.cases.Count -le 64)
$passed=0;$failed=0;$accepted=0;$rejected=0
foreach($case in $payload.cases){
 $receipt=[ordered]@{publicResultRejected=$false;phase='PUBLIC_POLICY_PROBE'}
 $result=$null;$lastStageFrame=$null;$actual=$false
 try{
  foreach($f in $case.frames){ValidateInspectionStageFrame $f $lastStageFrame;$lastStageFrame=$f}
  $event=$case.event
${policy.result}
  Ensure ($null -ne $result);$actual=$true
 }catch{}
 if($actual){$accepted++}else{$rejected++}
 if($actual -eq $case.accept){$passed++}else{$failed++}
}
[Console]::Out.WriteLine(([ordered]@{schema='forge.h444-er1-public-ps-protocol-output.v1';passed=$passed;failed=$failed;accepted=$accepted;rejected=$rejected;cases=$payload.cases.Count}|ConvertTo-Json -Compress))
if($failed -gt 0){exit 1}
`;
}
function closedEnvironment(){
 const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 env.PATH=resolve('C:/WINDOWS/System32');return env;
}
async function runPolicyProbe(program,input){
 assert.ok(Buffer.isBuffer(input)&&input.length<=131072);
 const command=Buffer.from(program,'utf16le').toString('base64');assert.ok(command.length<=30000,'bounded_public_PS_command');
 const headroom=requireH444HostHeadroom();
 return new Promise(done=>{
  const child=spawn(PS,['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',command],
   {cwd:ROOT,env:closedEnvironment(),windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output=Buffer.alloc(0),stderrBytes=0,stdoutBytes=0,killRequested=false,settled=false,cleanupTimer;
  const finish=(actualClose,code)=>{
   if(settled)return;settled=true;clearTimeout(timer);clearTimeout(cleanupTimer);
   if(!actualClose){for(const s of [child.stdin,child.stdout,child.stderr])try{s.destroy();}catch{};child.unref();}
   done({actualClose,code,killRequested,stderrBytes,stdoutBytes,output,headroom});
  };
  const stop=()=>{if(killRequested)return;killRequested=true;try{child.kill();}catch{};cleanupTimer=setTimeout(()=>finish(false,null),1000);};
  // Nine seconds of public policy work plus one second actual-close reserve.
  // Unknown close is failure; killing is never reported as actual termination.
  const timer=setTimeout(stop,9000);
  child.stdin.on('error',stop);child.stdout.on('data',b=>{stdoutBytes+=b.length;if(stdoutBytes>131072)stop();else output=Buffer.concat([output,b]);});
  child.stderr.on('data',b=>{stderrBytes+=b.length;stop();});child.on('error',()=>{if(!child.pid)finish(false,null);else stop();});
  child.on('close',code=>finish(true,code));child.stdin.end(input);
 });
}
test('fixed public source spans exclude supervisor initialization, Jobs and worker/run body',()=>{
 const source=boundedPublicFile(SOURCE,262144).toString('utf8'),policy=extractSupervisorPublicPolicy(source);
 assert.match(policy.result,/ValidatePublicResult \$event\.result/);assert.ok(policy.ensure.includes('CONFIDENTIAL_POLICY_REJECTED'));
 assert.ok(policy.validators.includes('function ValidateInspectionStageFrame'));
 for(const marker of ['function Ensure($condition) {','function ValidateInspectionStageReceipts($value) {',"      }elseif($event.type -ceq 'RESULT'){"])
  assert.throws(()=>extractSupervisorPublicPolicy(source.replace(marker,'CHANGED_FIXED_SPAN')));
 const probes=buildSupervisorPublicPolicyProbes();assert.equal(probes.length,34);assert.equal(probes.filter(p=>p.accept).length,6);
 assert.ok(Buffer.byteLength(JSON.stringify(probes))<131072);
});
test('actual pinned PS5.1 StrictMode replays current policy functions and exact RESULT guard',{
 skip:process.platform!=='win32'?'Windows PowerShell5.1 public-policy replay requires Windows':false,
},async()=>{
 assert.equal(process.version,'v20.20.0');assert.equal(resolve(process.execPath).toLowerCase(),NODE.toLowerCase());
 assert.equal(sha(boundedPublicFile(NODE,128*1024*1024)),NODE_SHA);assert.equal(sha(boundedPublicFile(PS,4*1024*1024)),PS_SHA);
 const sourceBytes=boundedPublicFile(SOURCE,262144),before=sha(sourceBytes),policy=extractSupervisorPublicPolicy(sourceBytes.toString('utf8'));
 const probes=buildSupervisorPublicPolicyProbes(),input=Buffer.from(JSON.stringify({schema:'forge.h444-er1-public-ps-protocol-input.v1',cases:probes}));
 let observed;
 try{observed=await runPolicyProbe(powershellProgram(policy),input);}finally{input.fill(0);}
 try{
  assert.equal(observed.actualClose,true,'actual_public_PS_close_required');assert.equal(observed.killRequested,false);
  assert.equal(observed.stderrBytes,0);assert.equal(observed.code,0,'all_actual_PS_policy_expectations');
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(observed.output));
  assert.deepEqual(Object.keys(value).sort(),['schema','passed','failed','accepted','rejected','cases'].sort());
  assert.equal(value.schema,'forge.h444-er1-public-ps-protocol-output.v1');assert.equal(value.failed,0);
  assert.equal(value.cases,probes.length);assert.equal(value.passed,probes.length);
  assert.equal(value.accepted,probes.filter(p=>p.accept).length);assert.equal(value.rejected,probes.filter(p=>!p.accept).length);
  assert.equal(sha(boundedPublicFile(SOURCE,262144)),before,'reviewed_public_source_changed_during_probe');
 }finally{observed.output.fill(0);}
});

