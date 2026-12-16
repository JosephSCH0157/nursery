import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {validateInventoryDiagnosticFields} from './lib/h444-er1-inventory-rejection.mjs';
import {INSPECTION_STAGE_RECEIPTS_SCHEMA as schema,validateInspectionStageReceipts as validate,
 INSPECTION_STAGE_FRAME_SCHEMA as frameSchema,validateInspectionStageReceiptFrame as validateFrame,validateInspectionStageReceiptSummary as validateSummary}
  from './lib/h444-er1-inspection-stage-receipts.mjs';
import {sanitizeConfidentialSupervisorReceipt,validateConfidentialLaunchProgramPath}
  from './lib/h444-er1-confidential-supervisor.mjs';

const initial=()=>({schema,authentication:'NOT_STARTED',inventory:'NOT_STARTED',publication:'NOT_STARTED',cleanup:'NOT_REQUIRED'});
const complete=()=>({schema,authentication:'COMPLETED',inventory:'COMPLETED',publication:'COMPLETED',cleanup:'VERIFIED'});
const milestones=[['STARTED','NOT_STARTED','NOT_STARTED'],['COMPLETED','NOT_STARTED','NOT_STARTED'],['COMPLETED','STARTED','NOT_STARTED'],['COMPLETED','COMPLETED','NOT_STARTED'],['COMPLETED','COMPLETED','STARTED']];
const snapshot=(t,cleanup='UNVERIFIED')=>({schema,authentication:t[0],inventory:t[1],publication:t[2],cleanup});
const frame=(sequence,final,stageReceipts)=>({schema:frameSchema,sequence,final,stageReceipts});
test('fixed public snapshots distinguish unstarted, completed and rejected stages',()=>{
  for(const value of [initial(),complete(),
    {...initial(),authentication:'STARTED',cleanup:'UNVERIFIED'},
    {...initial(),authentication:'REJECTED',cleanup:'VERIFIED'},
    {...initial(),authentication:'COMPLETED',inventory:'REJECTED',cleanup:'VERIFIED'},
    {...complete(),publication:'REJECTED'},
    {...complete(),publication:'STARTED',cleanup:'UNVERIFIED'}])assert.deepEqual(validate(value),value);
});
test('unknown fields, hidden fields, arrays, accessors and prototype substitutions are rejected',()=>{
  for(const value of [null,[],new Date(),Object.create(null),Object.assign(Object.create({}),initial()),
    {...initial(),error:'SYNTHETIC-SENSITIVE-ERROR'},
    {...initial(),path:'SYNTHETIC-SENSITIVE-PATH'},
    {...initial(),digest:'a'.repeat(64)},
    {...initial(),timestamp:'2026-12-15T00:00:00Z'},
    {...initial(),count:1}])assert.throws(()=>validate(value),/^Error: INSPECTION_STAGE_RECEIPTS_REJECTED$/);
  const hidden=initial();Object.defineProperty(hidden,'hidden',{value:'SYNTHETIC',enumerable:false});
  const symbol=initial();symbol[Symbol('SYNTHETIC')]='SYNTHETIC';
  const accessor=initial();Object.defineProperty(accessor,'authentication',{enumerable:true,get(){throw Error('SYNTHETIC-SECRET-MESSAGE');}});
  for(const value of [hidden,symbol,accessor])assert.throws(()=>validate(value),/^Error: INSPECTION_STAGE_RECEIPTS_REJECTED$/);
});
test('every receipt field is an exact primitive allowlisted string',()=>{
  for(const key of ['schema','authentication','inventory','publication','cleanup']){
    for(const invalid of [undefined,null,false,0,[],{},new String('COMPLETED'),'completed','SYNTHETIC-SECRET'])
      assert.throws(()=>validate({...initial(),[key]:invalid}),/^Error: INSPECTION_STAGE_RECEIPTS_REJECTED$/);
    const missing=initial();delete missing[key];assert.throws(()=>validate(missing));
  }
});
test('causal receipts cannot claim inventory or publication before prerequisites completed',()=>{
  for(const authentication of ['NOT_STARTED','STARTED','REJECTED'])
    for(const inventory of ['STARTED','COMPLETED','REJECTED'])
      assert.throws(()=>validate({...initial(),authentication,inventory}));
  for(const inventory of ['NOT_STARTED','STARTED','REJECTED'])
    for(const publication of ['STARTED','COMPLETED','REJECTED'])
      assert.throws(()=>validate({...initial(),authentication:'COMPLETED',inventory,publication}));
});
test('all finite enum combinations obey the stated causal contract without invented transitions',()=>{
  const stages=['NOT_STARTED','STARTED','COMPLETED','REJECTED'],cleanup=['NOT_REQUIRED','VERIFIED','UNVERIFIED'];let accepted=0;
  for(const authentication of stages)for(const inventory of stages)for(const publication of stages)for(const cleaned of cleanup){
    const value={schema,authentication,inventory,publication,cleanup:cleaned};
    const valid=(inventory==='NOT_STARTED'||authentication==='COMPLETED')&&(publication==='NOT_STARTED'||inventory==='COMPLETED');
    if(valid){assert.deepEqual(validate(value),value);accepted++;}else assert.throws(()=>validate(value));
  }
  assert.equal(accepted,30);
});
test('returned snapshots cannot be changed through caller mutation and contain no source-shaped payload',()=>{
  const value=complete(),before=structuredClone(value),snapshot=validate(value);
  assert.deepEqual(value,before);assert.notEqual(snapshot,value);value.authentication='REJECTED';
  assert.equal(snapshot.authentication,'COMPLETED');assert.deepEqual(Object.keys(snapshot),['schema','authentication','inventory','publication','cleanup']);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<512);
});

const bootstrap=readFileSync('scripts/lib/h444-er1-confidential-worker.mjs','utf8');
const validationStart=bootstrap.indexOf('  const allowed=new Set(');
const validationEnd=bootstrap.indexOf("  send({type:'RESULT',result})",validationStart);
assert.ok(validationStart>0&&validationEnd>validationStart);
const bootstrapValidation=bootstrap.slice(validationStart,validationEnd);
const inspect=result=>{
 const stage=Object.getOwnPropertyDescriptor(result,'stageReceipts')?.value;
 const sequence=!stage?null:stage.authentication==='NOT_STARTED'?1:stage.authentication==='REJECTED'?2:stage.inventory==='NOT_STARTED'?3:stage.inventory==='REJECTED'?4:stage.publication==='NOT_STARTED'?5:6;
 return {schema:'forge.h444-er1-confidential-job.v1',status:'HOLD',reason:'CONFIDENTIAL_EXECUTION_REJECTED',phase:'GATED',restored:false,certified:false,automaticRetries:0,result,
  ...(stage?{stageReceipts:stage,stageReceiptCount:sequence,stageReceiptFinal:true}:{})};
};
const held=()=>({schema:'forge.h444-er1-accepted-dependency-inspection.v1',status:'HOLD',
  reason:'INSPECTION_OR_SAFEGUARD_REJECTED',restored:false,certified:false,plaintextPublished:false,
  automaticRetries:0,stageReceipts:initial()});
const success=()=>({...held(),status:'INSPECTED_WITH_EXPLICIT_HOLDS',reason:undefined,
  evidenceKind:'synthetic-offline',stageReceipts:complete(),encryptedInventorySha256:'a'.repeat(64),
  foreignKeyCount:0,projectionCount:0,holdCodes:['SYNTHETIC_ONLY'],complete:false});
function throughBoth(result){
  runInNewContext(bootstrapValidation,{result,validateInventoryDiagnosticFields,validateInspectionStageReceipts:validate,recordStageReceipt:()=>{},Buffer,Object,Reflect},{timeout:1000});
  return sanitizeConfidentialSupervisorReceipt(inspect(result));
}
test('actual bootstrap and host sanitizer preserve bounded stage facts on HOLD and completion',()=>{
  const legacy={schema:'forge.h444-er1-synthetic-confidential-worker.v1',status:'SYNTHETIC_ONLY',
    evidenceKind:'synthetic-offline',restored:false,certified:false,automaticRetries:0};
  for(const result of [held(),success(),legacy,
    {...held(),schema:'forge.h444-er1-confidential-worker.v1',reason:'WORKER_BINDING_OR_PREREQUISITE_REJECTED'},
    {...held(),stageReceipts:{...complete(),publication:'REJECTED',cleanup:'UNVERIFIED'},encryptedPublication:'MAY_HAVE_OCCURRED'}])
    assert.deepEqual(throughBoth(result).result,result);
});
test('both public boundaries reject invented facts, failure payloads and premature publication success',()=>{
  const noStages=held();delete noStages.stageReceipts;
  const noDigest=success();delete noDigest.encryptedInventorySha256;
  const array=Object.assign([],held()),hidden=held();
  Object.defineProperty(hidden,'rawDiagnostic',{value:'SYNTHETIC-SENSITIVE',enumerable:false});
  for(const result of [noStages,noDigest,array,hidden,
    {...held(),stageReceipts:[]},
    {...held(),stageReceipts:{...initial(),sourcePath:'SYNTHETIC-SENSITIVE-PATH'}},
    {...held(),stageReceipts:{...initial(),inventory:'COMPLETED'}},
    {...held(),stageReceipts:complete()},
    {...held(),encryptedInventorySha256:'a'.repeat(64)},
    {...held(),foreignKeyCount:1},
    {...held(),projectionCount:1},
    {...held(),holdCodes:['SOURCE_DETAIL']},
    {...held(),errorMessage:'SYNTHETIC-SENSITIVE-ERROR'},
    {...success(),stageReceipts:{...complete(),publication:'STARTED'}},
    {...success(),stageReceipts:{...complete(),cleanup:'UNVERIFIED'}}]){
    assert.throws(()=>runInNewContext(bootstrapValidation,{result,validateInventoryDiagnosticFields,validateInspectionStageReceipts:validate,recordStageReceipt:()=>{},Buffer,Object,Reflect},{timeout:1000}));
    assert.throws(()=>sanitizeConfidentialSupervisorReceipt(inspect(result)));
  }
});

test('public result boundaries reject accessors before invoking any supplied getter',()=>{
 for(const key of ['schema','stageReceipts']){
  let calls=0;const result=held();Object.defineProperty(result,key,{enumerable:true,get(){calls++;return calls===1?(key==='schema'?'forge.h444-er1-accepted-dependency-inspection.v1':initial()):'SYNTHETIC_UNEXPECTED';}});
  assert.throws(()=>runInNewContext(bootstrapValidation,{result,validateInventoryDiagnosticFields,validateInspectionStageReceipts:validate,recordStageReceipt:()=>{},Buffer,Object,Reflect},{timeout:1000}));assert.equal(calls,0);
  assert.throws(()=>sanitizeConfidentialSupervisorReceipt(inspect(result)));assert.equal(calls,0);
 }
 const outer=inspect(held());let calls=0;Object.defineProperty(outer,'result',{enumerable:true,get(){calls++;throw Error('SYNTHETIC');}});
 assert.throws(()=>sanitizeConfidentialSupervisorReceipt(outer));assert.equal(calls,0);
});

test('progress frames require every real milestone in order then one post-finally snapshot',()=>{
 let previous=null;
 for(let i=0;i<5;i++){previous=validateFrame(frame(i+1,false,snapshot(milestones[i])),previous);assert.deepEqual(validateSummary(previous.stageReceipts,i+1,false),previous.stageReceipts);}
 const final=validateFrame(frame(6,true,complete()),previous);assert.deepEqual(final.stageReceipts,complete());assert.deepEqual(validateSummary(final.stageReceipts,6,true),complete());
 assert.throws(()=>validateFrame(frame(7,true,complete()),final));
 for(const cleanup of ['NOT_REQUIRED','VERIFIED','UNVERIFIED'])assert.doesNotThrow(()=>validateFrame(frame(1,true,{...initial(),cleanup})));
});

test('failure final snapshots and interrupted STARTED observations never invent success',()=>{
 let previous=null;
 for(let i=0;i<5;i++){
  previous=validateFrame(frame(i+1,false,snapshot(milestones[i])),previous);
  const t=[...milestones[i]];if(i%2===0)t[i/2]='REJECTED';
  for(const cleanup of ['VERIFIED','UNVERIFIED'])assert.doesNotThrow(()=>validateFrame(frame(i+2,true,snapshot(t,cleanup)),previous));
  assert.throws(()=>validateFrame(frame(i+2,true,snapshot(t,'NOT_REQUIRED')),previous));
  // Only the last genuine worker milestone is retained on interruption.
  assert.deepEqual(validateSummary(previous.stageReceipts,i+1,false),previous.stageReceipts);
 }
 assert.throws(()=>validateFrame(frame(1,true,complete())));
 assert.throws(()=>validateFrame(frame(1,false,snapshot(milestones[1]))));
 assert.throws(()=>validateSummary(snapshot(milestones[4]),4,false));
});

test('frame guards reject skipped counters, early completion, payload fields and getters without evaluation',()=>{
 const first=validateFrame(frame(1,false,snapshot(milestones[0])));
 for(const value of [frame(3,false,snapshot(milestones[2])),frame(2,false,snapshot(milestones[1],'VERIFIED')),
  frame(2,true,complete()),{...frame(2,false,snapshot(milestones[1])),detail:'SYNTHETIC'},frame(9,true,initial()),frame('2',false,snapshot(milestones[1]))])assert.throws(()=>validateFrame(value,first));
 for(const key of ['schema','sequence','final','stageReceipts']){let calls=0;const v=frame(2,false,snapshot(milestones[1]));Object.defineProperty(v,key,{enumerable:true,get(){calls++;throw Error('SYNTHETIC');}});assert.throws(()=>validateFrame(v,first));assert.equal(calls,0);}
 const hidden=frame(2,false,snapshot(milestones[1]));Object.defineProperty(hidden,'sequence',{value:2,enumerable:false});assert.throws(()=>validateFrame(hidden,first));
 const symbol=frame(2,false,snapshot(milestones[1]));symbol[Symbol('synthetic')]=1;assert.throws(()=>validateFrame(symbol,first));
});

test('parent summaries must match a real final result and retain an interrupted snapshot separately',()=>{
 const observed=inspect(success());assert.deepEqual(sanitizeConfidentialSupervisorReceipt(observed),observed);
 for(const mutate of [v=>delete v.stageReceipts,v=>v.stageReceiptFinal=false,v=>v.stageReceiptCount=5,v=>v.stageReceipts={...complete(),publication:'REJECTED'}]){const v=structuredClone(observed);mutate(v);assert.throws(()=>sanitizeConfidentialSupervisorReceipt(v));}
 const interrupted=inspect(held());delete interrupted.result;Object.assign(interrupted,{stageReceipts:snapshot(milestones[4]),stageReceiptCount:5,stageReceiptFinal:false});assert.deepEqual(sanitizeConfidentialSupervisorReceipt(interrupted),interrupted);
});
test('receipt import stays behind the real OPEN_GATE and native source membership includes it',()=>{
  const imported=bootstrap.indexOf("await import('./h444-er1-inspection-stage-receipts.mjs')");
  assert.ok(imported>bootstrap.indexOf('const config=await gate'));
  assert.ok(imported>bootstrap.indexOf("config.binding?.jobAssignedBeforeImport"));
  const driver=readFileSync('scripts/test-h444-er1-confidential-supervisor-native.mjs','utf8');
  assert.ok(driver.includes("'scripts/lib/h444-er1-inspection-stage-receipts.mjs'"));
});
test('PowerShell mirrors exact receipt names, enums, causal rules and success/failure restrictions',()=>{
  const ps=readFileSync('scripts/lib/h444-er1-confidential-supervisor.ps1','utf8');
  const stage=ps.slice(ps.indexOf('function ValidateInspectionStageReceipts('),ps.indexOf('function ValidatePublicResult('));
  assert.match(stage,/\$keys=@\('schema','authentication','inventory','publication','cleanup'\)/);
  assert.match(stage,/\$names\.Count -eq 5/);assert.match(stage,/-isnot \[Array\]/);
  assert.match(stage,/'NOT_STARTED','STARTED','COMPLETED','REJECTED'/);
  const resultBranch=ps.slice(ps.indexOf("}elseif($event.type -ceq 'RESULT')"),ps.indexOf("else {throw 'PRIVATE_PROTOCOL_REJECTED'}",ps.indexOf("}elseif($event.type -ceq 'RESULT')")));
  assert.match(resultBranch,/@\(\$event\.result\.PSObject\.Properties\.Name\) -ccontains 'stageReceipts'/);
  assert.doesNotMatch(resultBranch,/if\(\$null -ne \$event\.result\.stageReceipts\)/);
  assert.match(stage,/'NOT_REQUIRED','VERIFIED','UNVERIFIED'/);
  assert.match(stage,/\$value\.inventory -ceq 'NOT_STARTED' -or \$value\.authentication -ceq 'COMPLETED'/);
  assert.match(stage,/\$value\.publication -ceq 'NOT_STARTED' -or \$value\.inventory -ceq 'COMPLETED'/);
  assert.match(ps,/'stageReceipts' \{ValidateInspectionStageReceipts \$p\.Value\}/);
  assert.match(ps,/if\(\$value\.status -ceq 'INSPECTED_WITH_EXPLICIT_HOLDS'\)/);
  assert.match(ps,/if\(\$value\.status -ceq 'HOLD'\)/);
  assert.match(ps,/\$value\.stageReceipts\.publication -cne 'COMPLETED'/);
});
test('only the two exact public synthetic fixture resources are additionally permitted',()=>{
  for(const path of ['scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs'])
    assert.equal(validateConfidentialLaunchProgramPath(path),path);
  for(const path of ['scripts/fixtures/unreviewed.mjs','scripts/fixtures/h444-er1-expanded-dependency.json',
    'scripts/fixtures/../lib/h444-er1-accepted-inspector.mjs'])assert.throws(()=>validateConfidentialLaunchProgramPath(path));
});
