import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {INVENTORY_REJECTION_CODES,INVENTORY_DIAGNOSTIC_PHASES,inventoryAssertions,
 inventoryRejectionCode,validateInventoryDiagnosticFields} from './lib/h444-er1-inventory-rejection.mjs';
import {validateInspectionStageReceipts} from './lib/h444-er1-inspection-stage-receipts.mjs';
import {sanitizeConfidentialSupervisorReceipt} from './lib/h444-er1-confidential-supervisor.mjs';

const stages=()=>({schema:'forge.h444-er1-inspection-stage-receipts.v1',authentication:'COMPLETED',inventory:'REJECTED',publication:'NOT_STARTED',cleanup:'VERIFIED'});
const result=code=>({schema:'forge.h444-er1-accepted-dependency-inspection.v1',status:'HOLD',reason:'INSPECTION_OR_SAFEGUARD_REJECTED',
 restored:false,certified:false,plaintextPublished:false,automaticRetries:0,stageReceipts:stages(),inventoryRejectionCode:code,legacyProjectionDiagnostic:'RANGE_ERROR_REPRODUCED'});
const receipt=value=>({schema:'forge.h444-er1-confidential-job.v1',status:'HOLD',reason:'CONFIDENTIAL_EXECUTION_REJECTED',phase:'GATED',
 restored:false,certified:false,automaticRetries:0,result:value,stageReceipts:value.stageReceipts,stageReceiptCount:4,stageReceiptFinal:true});
const source=readFileSync('scripts/lib/h444-er1-confidential-worker.mjs','utf8');
const from=source.indexOf('  const allowed=new Set('),to=source.indexOf("  send({type:'RESULT',result})",from);
assert.ok(from>0&&to>from);const validation=source.slice(from,to);
function bootstrap(value){runInNewContext(validation,{result:value,validateInspectionStageReceipts,validateInventoryDiagnosticFields,recordStageReceipt:()=>{},Buffer,Object,Reflect},{timeout:1000});}

test('every closed diagnostic is admitted consistently by bootstrap and supervisor',()=>{
 assert.equal(new Set(INVENTORY_REJECTION_CODES).size,INVENTORY_REJECTION_CODES.length);
 for(const code of INVENTORY_REJECTION_CODES){
  const value=result(code);bootstrap(value);assert.equal(sanitizeConfidentialSupervisorReceipt(receipt(value)).result.inventoryRejectionCode,code);
 }
});
test('raw errors, forged IDs, values and getters cannot enter diagnostic output',()=>{
 for(const invalid of ['PRIVATE-SYNTHETIC-ROW',{},[],null,12,new String(INVENTORY_REJECTION_CODES[0]),'BASE_INVENTORY_UNKNOWN\nPRIVATE']){
  const value=result(invalid);assert.throws(()=>bootstrap(value));assert.throws(()=>sanitizeConfidentialSupervisorReceipt(receipt(value)));
 }
 let calls=0;const value=result(INVENTORY_REJECTION_CODES[0]);Object.defineProperty(value,'inventoryRejectionCode',{enumerable:true,get(){calls++;throw Error('PRIVATE-SYNTHETIC');}});
 assert.throws(()=>bootstrap(value));assert.throws(()=>sanitizeConfidentialSupervisorReceipt(receipt(value)));assert.throws(()=>validateInventoryDiagnosticFields(value,stages()));assert.equal(calls,0);
});
test('safe assertion IDs and error classes never inspect Error text or values',()=>{
 const checks=inventoryAssertions();let error;try{checks.equal('PRIVATE-A','PRIVATE-B','projection_column_set');}catch(e){error=e;}
 assert.equal(inventoryRejectionCode(error,'EXPANDED_EXTRACTION'),'EXPANDED_EXTRACTION_PROJECTION_COLUMN_SET');
 for(const phase of INVENTORY_DIAGNOSTIC_PHASES){
  const privateError=new RangeError('PRIVATE-SYNTHETIC-STATEMENT');assert.equal(inventoryRejectionCode(privateError,phase),phase+'_RANGE_ERROR');
  const malicious={get message(){throw Error('getter');},get stack(){throw Error('getter');}};
  assert.equal(inventoryRejectionCode(malicious,phase),phase+'_UNKNOWN');
  let traps=0;const proxy=new Proxy({},{getPrototypeOf(){traps++;throw Error('PRIVATE');}});
  assert.equal(inventoryRejectionCode(proxy,phase),phase+'_UNKNOWN');assert.equal(traps,0);
  assert.equal(inventoryRejectionCode('PRIVATE-THROWN-TEXT',phase),phase+'_UNKNOWN');
 }
});
test('diagnostic evidence cannot claim an unstarted stage or relax HOLD/success causality',()=>{
 for(const mutate of [v=>v.status='INSPECTED_WITH_EXPLICIT_HOLDS',v=>v.stageReceipts.inventory='NOT_STARTED',v=>v.stageReceipts.authentication='REJECTED']){
  const v=result(INVENTORY_REJECTION_CODES[0]);mutate(v);assert.throws(()=>bootstrap(v));assert.throws(()=>sanitizeConfidentialSupervisorReceipt(receipt(v)));
 }
 const v=result(INVENTORY_REJECTION_CODES[0]);v.legacyProjectionDiagnostic='PRIVATE-SYNTHETIC';assert.throws(()=>bootstrap(v));
});
test('native PowerShell public-result validator accepts every exact code and rejects unknown data', {skip:process.platform!=='win32'},()=>{
 const ps=readFileSync('scripts/lib/h444-er1-confidential-supervisor.ps1','utf8');const end=ps.indexOf('function FileHash(');assert.ok(end>0);
 const valid=INVENTORY_REJECTION_CODES.map(result),bad=[result('PRIVATE-SYNTHETIC'),{...result(INVENTORY_REJECTION_CODES[0]),legacyProjectionDiagnostic:'PRIVATE-SYNTHETIC'}];
 const command="$ProgressPreference='SilentlyContinue';$all=[Console]::In.ReadToEnd()|ConvertFrom-Json; . ([scriptblock]::Create([string]$all.source)); $out=@(); foreach($v in $all.cases){try{ValidatePublicResult $v;$out+=,$true}catch{$out+=,$false}};[Console]::Out.Write((ConvertTo-Json -InputObject $out -Compress))";
 const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.PATH=join(process.env.SystemRoot,'System32');
 const r=spawnSync('C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],{env,windowsHide:true,input:JSON.stringify({source:ps.slice(0,end),cases:[...valid,...bad]}),encoding:'utf8',timeout:10000,maxBuffer:131072});
 assert.equal(r.status,0);assert.equal(r.stderr,'');assert.deepEqual(JSON.parse(r.stdout),[...valid.map(()=>true),...bad.map(()=>false)]);
});
