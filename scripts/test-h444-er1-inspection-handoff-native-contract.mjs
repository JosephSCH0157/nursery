// Pure tooling contracts only. No main, filesystem fixtures, native process,
// Job, DPAPI, crypto, accepted data, private source or resource is invoked.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {readFileSync} from 'node:fs';
import ts from '../node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js';
import {HANDOFF_CASES,HANDOFF_BASE,syntheticHandoffDirectory,handoffPrecise,validateHandoffWindow,planSyntheticEmptyFixtureCleanup} from './test-h444-er1-inspection-handoff-native.mjs';
import {validateSyntheticHandoffDisposition,validateSyntheticHandoffTiming} from './lib/h444-er1-synthetic-handoff-observer.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),op='11111111-2222-4333-8444-555555555555';
const window={notBefore:'2026-12-16T12:00:00.000Z',dispatchBefore:'2026-12-16T12:25:00.000Z',expiresAt:'2026-12-16T12:30:00.000Z'};
const at='2026-12-16T12:06:00.000Z',directory=syntheticHandoffDirectory(op);
const slot={schema:'forge.h444-er1-inventory-slot.v1',operationId:op,outputDirectorySha256:sha(directory),pendingName:'partial-'+op+'.h444enc',finalName:'h444-er1-inspection-'+op+'.h444enc',deviceId:'9007199254740992',inodeId:'9007199254740993'};
function fixture(){return {scope:'SYNTHETIC_ONLY_NOT_AUTHORITY',operationId:op,outputDirectory:directory,window:{...window},slot:{...slot},parentClose:{pid:12345,actualClose:true,finishedAt:'2026-12-16T12:05:58.000Z'},
 pidObservation:{pid:12345,observedAt:'2026-12-16T12:05:59.000Z',absent:true},jobMetadata:{launchBindingPresent:false,supervisorObservationPresent:false,attemptJournalPresent:false},
 pending:{state:'PRESENT',isFile:true,isSymbolicLink:false,deviceId:slot.deviceId,inodeId:slot.inodeId,bytes:'0',links:'1'},final:{state:'ABSENT'}};}
const reject=change=>{const v=fixture();change(v);assert.throws(()=>planSyntheticEmptyFixtureCleanup(v,at));};
test('preparation JSON serializer keeps its module binding through runtime scopes',()=>{
 const file=ts.createSourceFile('driver.mjs',readFileSync(new URL('./test-h444-er1-inspection-handoff-native.mjs',import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const moduleBindings=[],nestedBindings=[];
 function walk(node,depth=0){let next=depth;if(ts.isFunctionLike(node))next++;
  if((ts.isVariableDeclaration(node)||ts.isFunctionDeclaration(node)||ts.isParameter(node))&&node.name?.getText(file)==='canonical')(depth===0?moduleBindings:nestedBindings).push(node);
  ts.forEachChild(node,n=>walk(n,next));}
 walk(file);assert.equal(moduleBindings.length,1);assert.equal(nestedBindings.length,0,'runtime controller must not shadow the metadata serializer');
});
test('exact four cases reuse existing modes and include the real late case',()=>{assert.deepEqual(HANDOFF_CASES.map(x=>x.name),['timely-large','timely-after-write','invalid-review','late-review']);assert.deepEqual([...new Set(HANDOFF_CASES.map(x=>x.syntheticMode))],['inspector-large','inspector-after-write']);});
test('synthetic fixture cleanup returns only the captured pending name',()=>{const result=planSyntheticEmptyFixtureCleanup(fixture(),at);assert.equal(result.scope,'SYNTHETIC_ONLY_NOT_AUTHORITY');assert.equal(result.pendingName,slot.pendingName);assert.equal(result.inodeId,'9007199254740993');assert.equal(result.outputDirectory,directory);});
test('fixture cleanup rejects every accepted/acquisition directory',()=>{for(const p of ['accepted-inspection-03','accepted-inspection-04','acquisition','offline-inspector-'+op+'/..'])reject(v=>v.outputDirectory=resolve(HANDOFF_BASE,p));reject(v=>v.scope='ACCEPTED');});
test('fixture paths and descriptor cannot be substituted',()=>{for(const f of [v=>v.operationId='../bad',v=>v.slot.pendingName='evidence.h444enc',v=>v.slot.finalName='other.h444enc',v=>v.slot.operationId='bad',v=>v.slot.outputDirectorySha256='a'.repeat(64)])reject(f);});
test('actual parent close and same exact PID absence are mandatory',()=>{for(const f of [v=>v.parentClose.actualClose=false,v=>v.parentClose.pid=0,v=>v.pidObservation.pid=12346,v=>v.pidObservation.absent=false])reject(f);});
test('unknown Job state is preserved rather than called a prelaunch fixture',()=>{for(const key of Object.keys(fixture().jobMetadata)){reject(v=>v.jobMetadata[key]=true);reject(v=>v.jobMetadata[key]=null);}reject(v=>delete v.jobMetadata.attemptJournalPresent);});
test('nonempty, hardlinked, foreign or symbolic pending files cannot be removed',()=>{for(const f of [v=>v.pending.bytes='1',v=>v.pending.links='2',v=>v.pending.isFile=false,v=>v.pending.isSymbolicLink=true,v=>v.pending.state='UNKNOWN',v=>v.pending.inodeId='9007199254740992',v=>v.pending.deviceId='9007199254740993'])reject(f);});
test('final present or unknown prevents every fixture unlink',()=>{reject(v=>v.final={state:'PRESENT'});reject(v=>v.final={state:'UNKNOWN'});});
test('stale, future or pre-close PID observations cannot authorize disposal',()=>{for(const t of ['2026-12-16T12:05:00Z','2026-12-16T12:06:01Z','2026-12-16T12:05:57Z'])reject(v=>v.pidObservation.observedAt=t);});
test('original cleanup expiry and exact reserve are not extended',()=>{assert.throws(()=>planSyntheticEmptyFixtureCleanup(fixture(),window.expiresAt));assert.throws(()=>validateHandoffWindow({...window,expiresAt:'2026-12-16T12:30:00.000000001Z'},at));assert.throws(()=>validateHandoffWindow({...window,dispatchBefore:'2026-12-16T12:25:00.000000001Z'},at));assert.equal(handoffPrecise('2026-12-16T12:00:00.123456700Z')-handoffPrecise(window.notBefore),123456700n);});
const absent={state:'ABSENT'},present={state:'PRESENT',isFile:true,isSymbolicLink:false,deviceId:slot.deviceId,inodeId:slot.inodeId,bytes:'42',links:'1'};
function retained(){return {caseName:'timely-large',slot,pending:absent,final:{...present},jobValidated:true,parentClosed:true,proofValidated:true,fixtureCleanup:null};}
test('large retention requires actual Job proof and exact final identity',()=>{assert.equal(validateSyntheticHandoffDisposition(retained()),'RETAINED_SYNTHETIC_INVENTORY');for(const f of [v=>v.jobValidated=false,v=>v.proofValidated=false,v=>v.parentClosed=false,v=>v.final.inodeId='9007199254740992',v=>v.final.links='2',v=>v.final.bytes='0',v=>v.pending=present]){const v=retained();f(v);assert.throws(()=>validateSyntheticHandoffDisposition(v));}});
test('after-write cleanup requires actual Job proof and both paths absent',()=>{const v={...retained(),caseName:'timely-after-write',final:absent};assert.equal(validateSyntheticHandoffDisposition(v),'ACTUAL_JOB_FAILURE_KNOWN_PATHS_ABSENT');assert.throws(()=>validateSyntheticHandoffDisposition({...v,jobValidated:false}));assert.throws(()=>validateSyntheticHandoffDisposition({...v,final:present}));});
test('negative fixture disposal cannot masquerade as actual Job cleanup',()=>{for(const caseName of ['invalid-review','late-review']){const v={...retained(),caseName,jobValidated:false,proofValidated:false,final:absent,fixtureCleanup:{scope:'SYNTHETIC_ONLY_NOT_AUTHORITY',status:'KNOWN_EMPTY_FIXTURE_PATHS_ABSENT'}};assert.equal(validateSyntheticHandoffDisposition(v),'SYNTHETIC_PRELAUNCH_FIXTURE_DISPOSED');assert.throws(()=>validateSyntheticHandoffDisposition({...v,jobValidated:true}));assert.throws(()=>validateSyntheticHandoffDisposition({...v,fixtureCleanup:null}));}});
const waiting={parentWaitingAt:'2026-12-16T12:00:00.000Z',waitDeadline:'2026-12-16T12:05:00.000Z'};
test('timely approval has a strict under60s acceptance and at least240s margin',()=>{for(const name of ['timely-large','timely-after-write']){assert.deepEqual(validateSyntheticHandoffTiming(name,waiting,{parentAcceptedAt:'2026-12-16T12:00:10.000Z'}),{acceptanceElapsedMs:10000,timeToSpareMs:290000});for(const t of ['2026-12-16T11:59:59Z','2026-12-16T12:01:00Z','2026-12-16T12:05:00Z'])assert.throws(()=>validateSyntheticHandoffTiming(name,waiting,{parentAcceptedAt:t}));}});
test('late fixture must actually pass the full five minutes plus1s',()=>{assert.equal(validateSyntheticHandoffTiming('late-review',waiting,{actualPublicationCompletedAt:'2026-12-16T12:05:01Z'}).actualLatePublicationElapsedMs,301000);for(const t of ['2026-12-16T12:00:01Z','2026-12-16T12:04:59Z','2026-12-16T12:05:00.999Z'])assert.throws(()=>validateSyntheticHandoffTiming('late-review',waiting,{actualPublicationCompletedAt:t}));});
test('clipped or fake-short waits never satisfy native timing proof',()=>{for(const d of ['2026-12-16T12:00:01Z','2026-12-16T12:04:59Z','2026-12-16T12:05:01Z'])assert.throws(()=>validateSyntheticHandoffTiming('late-review',{...waiting,waitDeadline:d},{actualPublicationCompletedAt:'2026-12-16T12:05:02Z'}));});
