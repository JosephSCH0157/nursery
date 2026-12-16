// Disposable data-only policy fixtures. No ledger, namespace, accepted source,
// key, DPAPI, directory creator, slot allocator or processing Job is invoked.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {PassThrough} from 'node:stream';
import {resolve} from 'node:path';
import * as actual from './lib/h444-er1-standing-inspection-authority.mjs';
import {STANDING_METADATA_OUTPUT_KINDS,parseStandingMetadataArgs,parseStandingMetadataInput,readStandingMetadataInput,planStandingMetadataPublication,standingMetadataPostcondition,finishStandingMetadataPublication,validateStandingCustodyRetention} from './prepare-h444-er1-standing-metadata.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=v=>Buffer.from(JSON.stringify(v,null,2)+'\n'),h='a'.repeat(64),j='b'.repeat(64),candidate='c'.repeat(40);
const text='SYNTHETIC METADATA ORDER\r\n',source=readFileSync(new URL('./lib/h444-er1-standing-inspection-authority.mjs',import.meta.url),'utf8');
// Isolated pure policy only; production rejects this generated order unchanged.
const policy=await import('data:text/javascript;base64,'+Buffer.from(source.replace(actual.STANDING_ORDER_SHA256,sha(text))).toString('base64'));
const at='2026-12-16T01:00:00Z',now='2026-12-16T01:01:00Z',window={notBefore:at,dispatchBefore:'2026-12-16T01:25:00Z',expiresAt:'2026-12-16T01:30:00Z'};
function fixture(){
 const records=new Map(),outputs=new Map(),put=(kind,n,value)=>{const b=json(value);records.set(policy.standingLedgerName(kind,n),b);return sha(b);};
 const session=policy.createStandingSession({rawOwnerOrderText:text,ownerApprovalReference:'SYNTHETIC ONLY',context:{...policy.STANDING_CONTEXT},recordedAt:at}),sessionSha256=put('session',undefined,session);
 const rows=[{path:'scripts/run-h444-er1-inspection-dispatch.mjs',sha256:h}],programClosureSha256=sha(policy.standingCanonical(rows)),graph={schema:'SYNTHETIC GRAPH ONLY',programClosureSha256},moduleGraphProofSha256=sha(json(graph));
 const binding=policy.createStandingSourceBindings({sessionSha256,revisionOrdinal:1,repositoryCandidate:candidate,programClosureSha256,moduleGraphProofSha256,operatorProgramSha256:h,fullSourceVectorSha256:programClosureSha256,workerPrograms:rows,operatorPrograms:rows,publisherPrograms:rows,observerPrograms:rows,issuancePrograms:rows,programs:rows,runtimePins:{node:{absolutePath:'C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe',sha256:'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0'},powershell:{absolutePath:'C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe',sha256:'95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961'}}});
 const sourceBindingSha256=put('source-bindings',1,binding),pkg=policy.createStandingPackage({sessionSha256,revisionOrdinal:1,repositoryCandidate:candidate,sourceBindingSha256,validationEvidence:[{kind:'SYNTHETIC_CORRECTION',sha256:h}]});
 const fields={sessionSha256,revisionOrdinal:1,recordedAt:at,repositoryCandidate:candidate,packageSha256:put('package',1,pkg),sourceBindingSha256,programClosureSha256,moduleGraphProofSha256,operatorProgramSha256:h};
 const review=policy.createStandingCodeReview({...fields,reviewedAt:at});delete review.recordedAt;
 const revision=policy.createStandingRevision({...fields,independentCodeReviewSha256:put('independent-code-review',1,review),independentReviewAgent:'/root/final_stage_review',correctionClass:'TECHNICAL_CORRECTION_EQUIVALENT_AUTHORITY',reasonCode:'DIAGNOSTIC_CORRECTION'}),revisionSha256=put('revision',1,revision);
 const reservation=policy.createStandingReservation({sessionSha256,attemptOrdinal:1,operationId:'11111111-1111-4111-8111-111111111111',namespace:policy.standingNamespace(1),revisionOrdinal:1,revisionSha256,reservedAt:at,window,expectDifferentOutcomeEvidenceSha256:h,expectDifferentOutcomeReasonCode:'REVIEWED_DEMONSTRATED_CORRECTION'}),reservationSha256=put('reservation',1,reservation);
 const authority=policy.standingAuthorityFor({sessionSha256,reservation,reservationSha256,revisionSha256});
 const output=policy.standingOutput(1),owner={schema:'forge.h444-er1-inspection-operator-approval.v2',profile:policy.STANDING_PROFILE,standingAuthority:authority,standingOwnerT0:policy.STANDING_OWNER_T0,standingOrderSha256:policy.STANDING_ORDER_SHA256,ownerApprovalObservedAt:policy.STANDING_OWNER_T0,rawOwnerApprovalText:text,approvedPackageSha256:revision.packageSha256,operationId:reservation.operationId,window,outputDirectorySha256:sha(output),sourceCiphertextSha256:policy.STANDING_SOURCE_SHA256,scope:'read-only-dependency-inspection',operatorProgramSha256:h,programClosureSha256,moduleGraphProofSha256,...policy.STANDING_CONTEXT,inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',maximumAttempts:1,automaticRetries:0,abandonedSlotDisposalApproved:true,recordedAt:now,ownerApprovalReference:'SYNTHETIC ONLY'};
 for(const key of ['restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized','externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized'])owner[key]=false;
 outputs.set('owner-approval.json',json(owner));const ownerSha=sha(json(owner));return{records,outputs,put,session,binding,pkg,review,revision,reservation,authority,owner,ownerSha,graph,output,options:{policy,now,readRecord:name=>records.get(name)??null,readOutput:name=>{assert.ok(outputs.has(name));return outputs.get(name);}}};
}
const args=(area,kind,value,ordinal=1)=>({area,kind,ordinal,bodySha256:sha(json(value))});
const envelope=(f,value)=>({value,standingAuthority:f.authority,ownerApprovalSha256:f.ownerSha});
function terminalFixture(f,{jobLaunched=false,mutate=()=>{}}={}){
 const stamp='2026-12-16T01:00:30Z',save=(name,value)=>{mutate(name,value);const b=json(value);f.outputs.set(name,b);return sha(b);};
 const job={schema:'forge.h444-er1-confidential-job.v1',operationId:f.reservation.operationId,terminationVerified:true,workerExitObserved:true,activeProcessesAtClose:0,restored:false,certified:false,automaticRetries:0,result:{status:'HOLD'}};
 let supervisorObservationSha256=null,operatorDispositionSha256=null,observerReviewSha256=null,observerPostAclSha256=null;
 if(jobLaunched){supervisorObservationSha256=save('supervisor-observation.json',{schema:'forge.h444-er1-accepted-inspection-supervisor-observation.v2',operationId:f.reservation.operationId,actualSupervisorClose:true,exitCode:0,killRequested:false,stderrBytes:0,strictPublicReceiptParsed:true,finishedAt:stamp,receipt:job});
  operatorDispositionSha256=save('operator-disposition.json',{schema:'forge.h444-er1-inspection-operator-disposition.v1',operationId:f.reservation.operationId,observationSha256:supervisorObservationSha256,status:'HOLD',cleanupStatus:'KNOWN_PATHS_ABSENT',observedAt:stamp,restored:false,certified:false,automaticRetries:0});
  observerReviewSha256=save('independent-inspection-observer-review.json',{schema:'forge.h444-er1-inspection-metadata-observer-review.v1',profile:policy.STANDING_PROFILE,operationId:f.reservation.operationId,window,observedAt:stamp,status:'ABANDONED_KNOWN_PATH_METADATA_VERIFIED',jobValidated:true,actualJobReceipt:structuredClone(job),knownPidAbsence:{schema:'forge.h444-er1-observer-exact-processes.v1',rows:[],observedAt:stamp},supervisorObservationSha256,dispositionSha256:operatorDispositionSha256,pending:{state:'ABSENT'},final:{state:'ABSENT'}});
  observerPostAclSha256=save('independent-inspection-observer-post-acl.json',{schema:'forge.h444-er1-inspection-observer-post-acl.v1',profile:policy.STANDING_PROFILE,operationId:f.reservation.operationId,observedAt:stamp,reviewSha256:observerReviewSha256,actualAcl:{verified:true,accountContextSha256:policy.STANDING_CONTEXT.accountContextSha256},helperActualClose:{actualClose:true,code:0,killRequested:false,stderrBytes:0}});
 }
 const review={schema:'forge.h444-er1-standing-independent-terminal-review.v1',reviewAgent:'/root/final_stage_review',orderSha256:policy.STANDING_ORDER_SHA256,sessionSha256:f.authority.sessionSha256,attemptOrdinal:1,operationId:f.reservation.operationId,reservationSha256:f.authority.reservationSha256,window,reviewedAt:'2026-12-16T01:00:45Z',status:'HOLD',evidenceSha256:h,actualOwnedClosesVerified:true,knownProcessesAbsent:true,ownedOutputDisposition:jobLaunched?'ABANDONED_KNOWN_PATHS_ABSENT':'NO_OUTPUT_CREATED',jobLaunched,jobZeroVerified:jobLaunched?true:null,observerReviewSha256,observerPostAclSha256,operatorDispositionSha256,supervisorObservationSha256,observerProcessCloseEvidenceSha256:jobLaunched?j:null,noLaunchBinding:jobLaunched?null:true,noSupervisorObservation:jobLaunched?null:true,noAttemptJournal:jobLaunched?null:true,certified:false};
 const reviewSha=f.put('independent-terminal-review',1,review),value=policy.createStandingTerminal({sessionSha256:f.authority.sessionSha256,attemptOrdinal:1,operationId:f.reservation.operationId,reservationSha256:f.authority.reservationSha256,window,recordedAt:now,status:'HOLD',evidenceSha256:reviewSha,operationClosed:true,knownProcessesAbsent:true,ownedOutputDisposition:review.ownedOutputDisposition});return{value,review};
}
test('fixed CLI accepts only operator names and six unused namespaces, never review or arbitrary paths',()=>{
 const cli=['--area','base','--kind','session','--ordinal','0','--policy-sha256',h,'--body-sha256',h];assert.equal(parseStandingMetadataArgs(cli).ordinal,0);
 for(const kind of ['independent-code-review','precreation-review','independent-terminal-review','independent-review','publication-slot','../custody'])assert.throws(()=>parseStandingMetadataArgs(cli.map(v=>v==='session'?kind:v)));
 for(const ordinal of ['0','7','../05','01'])assert.throws(()=>parseStandingMetadataArgs(['--area','output','--kind','request','--ordinal',ordinal,'--policy-sha256',h,'--body-sha256',h]));
 assert.equal(STANDING_METADATA_OUTPUT_KINDS.length,10);assert.throws(()=>parseStandingMetadataArgs([...cli,'--directory','arbitrary']));
});
test('input is bounded unambiguous UTF8 and descriptor-safe before any supplied value is read',()=>{
 const value={value:{synthetic:true},standingAuthority:null,ownerApprovalSha256:null},input=Buffer.from(JSON.stringify(value)+'\n');assert.deepEqual(parseStandingMetadataInput(input),value);
 for(const invalid of [Buffer.from('{"value":1,"value":2,"standingAuthority":null,"ownerApprovalSha256":null}\n'),Buffer.from(JSON.stringify(value,null,2)+'\n'),Buffer.from([0xff]),Buffer.alloc(1048577)])assert.throws(()=>parseStandingMetadataInput(invalid));
 let called=0;const bad={standingAuthority:null,ownerApprovalSha256:null};Object.defineProperty(bad,'value',{enumerable:true,get(){called++;return{};}});assert.throws(()=>planStandingMetadataPublication(args('base','session',{}),bad,{policy,now,readRecord:()=>null}));assert.equal(called,0);
});
test('session cannot substitute generated text, false T0, authority or an existing record',()=>{
 const f=fixture(),base={value:f.session,standingAuthority:null,ownerApprovalSha256:null};const a=args('base','session',f.session,0);
 const p=planStandingMetadataPublication(a,base,{policy,now,readRecord:()=>null});assert.equal(p.name,'autonomous-standing-session.json');assert.equal(p.sha256,a.bodySha256);
 assert.throws(()=>actual.validateStandingSession(f.session,{now}));assert.throws(()=>planStandingMetadataPublication(a,base,f.options));
 for(const patch of [{ownerApprovalObservedAt:at},{maximumAttempts:7}]){const value={...f.session,...patch};assert.throws(()=>planStandingMetadataPublication(args('base','session',value,0),{...base,value},{policy,now,readRecord:()=>null}));}
});
test('base publication sequence seals only after independent raw review and requires reviewed evidence before reservation',()=>{
 const f=fixture(),records=new Map(),options={policy,now,readRecord:name=>records.get(name)??null};
 for(const[kind,value,n]of [['session',f.session,0],['source-bindings',f.binding,1],['package',f.pkg,1]]){const p=planStandingMetadataPublication(args('base',kind,value,n),{value,standingAuthority:null,ownerApprovalSha256:null},options);records.set(p.name,p.bytes);}
 assert.throws(()=>planStandingMetadataPublication(args('base','revision',f.revision),{value:f.revision,standingAuthority:null,ownerApprovalSha256:null},options));
 records.set(policy.standingLedgerName('independent-code-review',1),json(f.review));const p=planStandingMetadataPublication(args('base','revision',f.revision),{value:f.revision,standingAuthority:null,ownerApprovalSha256:null},options);records.set(p.name,p.bytes);
 const bad={...f.reservation,expectDifferentOutcomeEvidenceSha256:j};assert.throws(()=>planStandingMetadataPublication(args('base','reservation',bad),{value:bad,standingAuthority:null,ownerApprovalSha256:null},options));
 const r=planStandingMetadataPublication(args('base','reservation',f.reservation),{value:f.reservation,standingAuthority:null,ownerApprovalSha256:null},options);records.set(r.name,r.bytes);assert.throws(()=>planStandingMetadataPublication(args('base','reservation',f.reservation),{value:f.reservation,standingAuthority:null,ownerApprovalSha256:null},options));
});
test('owner first publication self-binds rawSHA while every later output rechecks the actual owner metadata',()=>{
 const f=fixture(),ownerPlan=planStandingMetadataPublication(args('output','owner-approval',f.owner),envelope(f,f.owner),{...f.options,readOutput:()=>{throw Error('owner must not read itself');}});assert.equal(ownerPlan.name,'owner-approval.json');assert.equal(ownerPlan.directory,f.output);
 const request={operationId:f.reservation.operationId,window,source:{ciphertextSha256:policy.STANDING_SOURCE_SHA256},programs:f.binding.workerPrograms,inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',maximumAttempts:1,automaticRetries:0};
 assert.equal(planStandingMetadataPublication(args('output','request',request),envelope(f,request),f.options).name,'request.json');
 for(const mutate of [v=>v.maximumAttempts=2,v=>v.restorationAuthorized=true,v=>v.standingOwnerT0=at,v=>v.ownerApprovalObservedAt=at,v=>v.rawOwnerApprovalText='invented fresh approval',v=>v.recordedAt='2026-12-16T00:50:00Z',v=>v.approvedPackageSha256=j]){const owner=structuredClone(f.owner);mutate(owner);f.outputs.set('owner-approval.json',json(owner));assert.throws(()=>planStandingMetadataPublication(args('output','request',request),envelope(f,request),f.options));}
});
test('output exact operation, window, six-field authority, owner hash and graph raw bytes are mandatory',()=>{
 const f=fixture(),request={operationId:f.reservation.operationId,window,source:{ciphertextSha256:policy.STANDING_SOURCE_SHA256},programs:f.binding.workerPrograms,inventoryProfile:'full-source-v2',inventoryRepresentation:'lossless-deflate-v1',maximumAttempts:1,automaticRetries:0};
 for(const change of [{operationId:'22222222-2222-4222-8222-222222222222'},{window:{...window,expiresAt:'2026-12-16T01:31:00Z'}},{programs:[]},{automaticRetries:1}]){const value={...request,...change};assert.throws(()=>planStandingMetadataPublication(args('output','request',value),envelope(f,value),f.options));}
 assert.throws(()=>planStandingMetadataPublication(args('output','request',request),{...envelope(f,request),standingAuthority:{...f.authority,attemptOrdinal:2}},f.options));assert.throws(()=>planStandingMetadataPublication(args('output','request',request),{...envelope(f,request),ownerApprovalSha256:j},f.options));
 assert.equal(planStandingMetadataPublication(args('output','module-graph-proof',f.graph),envelope(f,f.graph),f.options).sha256,f.revision.moduleGraphProofSha256);const graph={...f.graph,extra:true};assert.throws(()=>planStandingMetadataPublication(args('output','module-graph-proof',graph),envelope(f,graph),f.options));
 for(const moment of ['2026-12-16T00:59:59Z',window.dispatchBefore,window.expiresAt])assert.throws(()=>planStandingMetadataPublication(args('output','request',request),envelope(f,request),{...f.options,now:moment}));
});
test('publisher config binds actual final packet and independent gate without issuing either review',()=>{
 const f=fixture(),packet={syntheticMetadataOnly:true},gate={syntheticReviewerOnly:true};f.outputs.set('operator-packet.json',json(packet));f.outputs.set('prechecked-review.json',json(gate));
 const value={schema:'forge.h444-er1-inspection-review-publisher-config.v1',profile:policy.STANDING_PROFILE,operationId:f.reservation.operationId,outputDirectory:f.output,packetSha256:sha(json(packet)),precheckedReviewSha256:sha(json(gate)),publisherPrograms:f.binding.publisherPrograms,publisherScenario:'normal'};
 assert.equal(planStandingMetadataPublication(args('output','publisher-config',value),envelope(f,value),f.options).name,'publisher-config.json');for(const patch of [{packetSha256:j},{precheckedReviewSha256:j},{publisherScenario:'synthetic-invalid-review'},{publisherPrograms:[]},{standingAuthority:f.authority}]){const bad={...value,...patch};assert.throws(()=>planStandingMetadataPublication(args('output','publisher-config',bad),envelope(f,bad),f.options));}
});
test('retained custody may outlive the unchanged execution window only within the exact parent cap',()=>{
 const parent={schema:'forge.h444-er1-custody-renewal.v1',candidate:'2205f33d080581bea019728b64e63358b2a769f3',ciphertextSha256:policy.STANDING_SOURCE_SHA256,reuseApproved:true,reviewRetentionDeadline:'2026-12-21T02:23:21.0365844+00:00'},parentSha=sha(json(parent));
 const value={ciphertextSha256:policy.STANDING_SOURCE_SHA256,parentCustodySha256:parentSha,retentionDeadline:policy.STANDING_RETENTION_DEADLINE};
 assert.equal(validateStandingCustodyRetention(value,parent,{policy,window,parentCustodySha256:parentSha}),true);
 assert.equal(validateStandingCustodyRetention({...value,retentionDeadline:window.expiresAt},parent,{policy,window,parentCustodySha256:parentSha}),true);
 for(const patch of [{retentionDeadline:'2026-12-16T01:29:59Z'},{retentionDeadline:'2026-12-21T02:23:21.0365845Z'},{parentCustodySha256:j},{ciphertextSha256:j}])assert.throws(()=>validateStandingCustodyRetention({...value,...patch},parent,{policy,window,parentCustodySha256:parentSha}));
 for(const patch of [{reuseApproved:false},{candidate:candidate},{ciphertextSha256:j},{reviewRetentionDeadline:'2026-12-22T00:00:00Z'}])assert.throws(()=>validateStandingCustodyRetention(value,{...parent,...patch},{policy,window,parentCustodySha256:parentSha}));
 const f=fixture(),custody={...value,operationId:f.reservation.operationId,outputDirectorySha256:sha(f.output)};
 // A generated lookalike is never substituted for immutable parent1a1f.
 assert.throws(()=>planStandingMetadataPublication(args('output','custody',custody),envelope(f,custody),{...f.options,readParentCustody:()=>json(parent)}),/unchanged_original_parent_custody/);
});
test('post-publication deadline rejection retains actual created metadata facts without claiming timely success',()=>{
 const result={sha256:h,bytes:123,createOnly:true,dataFsyncCompletedBeforeVisibility:true},plan={window};
 assert.equal(standingMetadataPostcondition(plan,{policy,now}),true);
 const failed=finishStandingMetadataPublication(plan,result,{policy,now:window.dispatchBefore});assert.deepEqual(failed,{...result,status:'HOLD',publicationState:'METADATA_CREATED',postPublicationWindowVerified:false});
 const terminal={window,retention:true};assert.equal(standingMetadataPostcondition(terminal,{policy,now:window.dispatchBefore}),true);assert.throws(()=>standingMetadataPostcondition(terminal,{policy,now:window.expiresAt}));
});
test('no-Job terminal requires fixed independent original-window closure proof without manufacturing Job0',()=>{
 const f=fixture(),t=terminalFixture(f),request={value:t.value,standingAuthority:null,ownerApprovalSha256:null},options={...f.options,readOutput:()=>{throw Error('no output inspection is permitted for noJob closure');}};
 assert.equal(planStandingMetadataPublication(args('base','terminal',t.value),request,options).name,'autonomous-attempt-01-terminal.json');
 for(const patch of [{actualOwnedClosesVerified:false},{jobZeroVerified:true},{noAttemptJournal:false},{reviewedAt:window.expiresAt},{reviewAgent:'/root'}]){const bad={...t.review,...patch};f.put('independent-terminal-review',1,bad);const value={...t.value,evidenceSha256:sha(json(bad))};assert.throws(()=>planStandingMetadataPublication(args('base','terminal',value),{...request,value},options));}
});
test('Job terminal binds actual fixed observer, postACL, supervisor Job0 and independent handle-close evidence',()=>{
 const f=fixture(),t=terminalFixture(f,{jobLaunched:true});assert.equal(planStandingMetadataPublication(args('base','terminal',t.value),{value:t.value,standingAuthority:null,ownerApprovalSha256:null},f.options).retention,true);
 const changes=[['independent-inspection-observer-review.json',v=>v.actualJobReceipt.activeProcessesAtClose=1],['independent-inspection-observer-review.json',v=>v.knownPidAbsence.rows.push({pid:1})],['independent-inspection-observer-review.json',v=>v.final.state='PRESENT'],['independent-inspection-observer-post-acl.json',v=>v.actualAcl.verified=false],['supervisor-observation.json',v=>v.actualSupervisorClose=false],['operator-disposition.json',v=>v.cleanupStatus='ACKNOWLEDGED_FINAL_RETAINED']];
 for(const[name,change]of changes){const next=fixture(),proof=terminalFixture(next,{jobLaunched:true,mutate:(key,value)=>{if(key===name)change(value);}});assert.throws(()=>planStandingMetadataPublication(args('base','terminal',proof.value),{value:proof.value,standingAuthority:null,ownerApprovalSha256:null},next.options));}
 assert.throws(()=>planStandingMetadataPublication(args('base','terminal',t.value),{value:t.value,standingAuthority:null,ownerApprovalSha256:null},{...f.options,now:window.expiresAt}));
});
test('bounded stdin rejects oversized input without a write adapter',async()=>{const s=new PassThrough(),promise=readStandingMetadataInput(s);s.end(Buffer.alloc(1048577));await assert.rejects(promise,/bounded_metadata_input/);assert.equal(s.destroyed,true);});
test('actual CLI malformed input and never-EOF naturally close without reaching publication',async()=>{
 const node=resolve('C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe'),file=resolve('scripts/prepare-h444-er1-standing-metadata.mjs'),policySha=sha(readFileSync('scripts/lib/h444-er1-standing-inspection-authority.mjs'));
 const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.PATH='C:/WINDOWS/System32';
 async function child(neverEnd){return new Promise((yes,no)=>{const c=spawn(node,[file,'--area','base','--kind','session','--ordinal','0','--policy-sha256',policySha,'--body-sha256',h],{cwd:resolve('.'),env,windowsHide:true,stdio:['pipe','pipe','pipe']});let output='',stderr=0,kill=false;const timer=setTimeout(()=>{kill=true;c.kill();},15000);c.stdout.on('data',b=>{output+=b;assert.ok(output.length<=4096);});c.stderr.on('data',b=>{stderr+=b.length;});c.on('error',no);c.on('close',code=>{clearTimeout(timer);yes({code,output,stderr,kill});});if(!neverEnd)c.stdin.end('{}\n');});}
 for(const neverEnd of [false,true]){const observed=await child(neverEnd);assert.equal(observed.code,1);assert.equal(observed.stderr,0);assert.equal(observed.kill,false);assert.deepEqual(JSON.parse(observed.output),{schema:'forge.h444-er1-standing-metadata-publication.v1',status:'HOLD',publicationState:'UNOBSERVED',acceptedInputRead:false,automaticRetries:0,certified:false});}
});
