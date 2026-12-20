// Pure fictional control records only. Never compile or execute a verifier.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as query from './lib/h444-er1-metadata-verifier.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const clone=v=>structuredClone(v);
const h='a'.repeat(64);
const plan=()=>query.makeGeneratedMetadataQueryBuildPlan();
const after=(p,ms)=>new Date(Date.parse(p.preparedAt)+ms).toISOString();

function reviewFixture(p=plan()){
 const value={schema:'forge.h444-er1.metadata-query-build-review.v1',reviewAgent:'/root/reform_deadline_inventory',reviewedAt:after(p,1000),verdict:'APPROVED_BOUNDED_GENERATED_BUILD',planSha256:sha(bytes(p)),sourceSha256:p.source.sha256,builderSha256:p.builder.sha256,controllerSha256:p.controllerSha256,enforcementSha256:p.enforcementSha256,compileAuthorized:true,helperExecutionAuthorized:false,authenticInputRead:false,certified:false};
 return{plan:p,value,at:after(p,2000)};
}
function checkReview(f){const raw=bytes(f.value);return query.validateMetadataQueryBuildReview(raw,{plan:f.plan,expectedReviewSha256:sha(raw),at:f.at});}
function closeFixture(){
 const p=plan(),review=reviewFixture(p),reviewSha256=sha(bytes(review.value)),planSha256=sha(bytes(p));
 const window={notBefore:after(p,10000),workStopsAt:after(p,30000),cleanupNotAfter:after(p,40000)};
 const receipt={schema:'forge.h444-er1.metadata-query-build-controller.v1',status:'BUILD_SUCCEEDED',phase:'CLOSED',buildId:p.buildId,planSha256,reviewSha256,bootstrapCompleted:true,compilerPid:12345,compilerStarted:true,jobAssigned:true,compilerResumed:true,compilerExitObserved:true,compilerExitCode:0,jobZeroVerified:true,activeProcessesAtClose:0,maximumActiveProcessesObserved:2,jobKillRequested:false,stdoutBytes:0,stderrBytes:0,stdoutSha256:sha(Buffer.alloc(0)),stderrSha256:sha(Buffer.alloc(0)),outputComplete:true,startedAt:after(p,10500),finishedAt:after(p,12500),monotonicElapsedMs:2000,monotonicLimitMs:25000,authenticInputRead:false,helperExecuted:false,certified:false};
 const output=Buffer.from(JSON.stringify(receipt)+'\r\n');
 const close={schema:'forge.h444-er1.metadata-query-build-close.v1',status:'VERIFIED_BUILD_CLOSE',pid:12344,startedAt:after(p,10000),finishedAt:after(p,13000),monotonicElapsedMs:3000,monotonicLimitMs:25000,actualClose:true,code:0,signal:null,killRequested:false,resourcePressureObserved:false,stdoutEnded:true,stderrEnded:true,stderrBytes:0,stdoutBytes:output.length,stdoutSha256:sha(output),withinDeadline:true,window,preparationHelperCloses:[],receipt};
 return{plan:p,planSha256,reviewSha256,window,close};
}
function checkClose(f){return query.validateMetadataQueryBuildClose(f.close,f);}

function pe(){
 const b=Buffer.alloc(1024),p=0x80,o=p+24,s=o+240,cli=0x200,meta=0x280;
 b.writeUInt16LE(0x5a4d,0);b.writeUInt32LE(p,0x3c);b.writeUInt32LE(0x4550,p);b.writeUInt16LE(0x8664,p+4);b.writeUInt16LE(1,p+6);b.writeUInt16LE(240,p+20);
 b.writeUInt16LE(0x20b,o);b.writeUInt16LE(2,o+68);b.writeUInt32LE(0x2000,o+112+14*8);b.writeUInt32LE(72,o+116+14*8);
 b.writeUInt32LE(512,s+8);b.writeUInt32LE(0x2000,s+12);b.writeUInt32LE(512,s+16);b.writeUInt32LE(512,s+20);
 b.writeUInt32LE(72,cli);b.writeUInt32LE(0x2080,cli+8);b.writeUInt32LE(128,cli+12);b.writeUInt32LE(1,cli+16);b.writeUInt32LE(0x06000001,cli+20);
 b.writeUInt32LE(0x424a5342,meta);const v=Buffer.from('v4.0.30319\0\0','ascii');b.writeUInt32LE(v.length,meta+12);v.copy(b,meta+16);
 return b;
}

test('fixed Windows query paths stay canonical on Windows and POSIX test hosts',()=>{
 assert.equal(query.METADATA_QUERY_ROOT,'D:\\nursery\\nursery');
 assert.equal(query.METADATA_QUERY_PUBLIC,'C:\\Users\\Iam11\\.codex\\visualizations\\2026\\12\\11\\01a2664d-135c-7661-b437-4098433a12bc');
});
test('fictional binding is immutable and cannot authorize a real artifact',()=>{
 const source=query.makeGeneratedMetadataQueryBinding(),bound=query.validateMetadataQueryBinding(source);
 assert.notEqual(bound,source);assert.ok(Object.isFrozen(bound)&&Object.isFrozen(bound.framework)&&Object.isFrozen(bound.binary));
 const digest=bound.binary.sha256;source.binary.sha256=h;assert.equal(bound.binary.sha256,digest);
});
test('binding rejects caller roots, substituted source/runtime members and executable authority flags',()=>{
 const changes=[v=>v.binary.path='C:/unapproved/query.exe',v=>v.binary.path='../query.exe',v=>v.buildReceipt.path=v.binary.path,v=>v.source.path='scripts/lib/other.cs',v=>v.builder.path='scripts/lib/other.mjs',v=>v.compiler.path='C:/other/csc.exe',v=>v.compiler.configSha256='not-a-hash',v=>v.framework.reverse(),v=>v.framework.push(clone(v.framework[0])),v=>v.helperExecutionAuthorized=true,v=>v.binary.bytes=1048577,v=>v.binary.bytes=1.5,v=>v.binary.sha256='bad'];
 for(const change of changes){const v=query.makeGeneratedMetadataQueryBinding();change(v);assert.throws(()=>query.validateMetadataQueryBinding(v));}
});
test('accessor-bearing bindings are rejected without evaluating getters',()=>{
 const v=query.makeGeneratedMetadataQueryBinding();let read=false;Object.defineProperty(v,'schema',{enumerable:true,get(){read=true;return 'source';}});
 assert.throws(()=>query.validateMetadataQueryBinding(v));assert.equal(read,false);
});
test('a minimal managed x64 GUI image is inspectable without execution',()=>{
 assert.deepEqual(query.inspectMetadataQueryPe(pe()),{machine:'AMD64',subsystem:'WINDOWS_GUI',clrVersion:'v4.0.30319'});
});
test('PE admission rejects console, x86, native entry points and malformed metadata',()=>{
 const p=0x80,o=p+24,cli=0x200,meta=0x280;
 for(const change of [b=>b.writeUInt16LE(0x14c,p+4),b=>b.writeUInt16LE(3,o+68),b=>b.writeUInt32LE(0x11,cli+16),b=>b.writeUInt32LE(0x02000001,cli+20),b=>b.writeUInt32LE(0,o+112+14*8),b=>b.writeUInt32LE(0,meta),b=>b.writeUInt32LE(65,meta+12),b=>b.writeUInt32LE(0x7fffffff,0x3c),b=>b.write('v2.0.50727',meta+16,'ascii')]){const b=pe();change(b);assert.throws(()=>query.inspectMetadataQueryPe(b));}
 assert.throws(()=>query.inspectMetadataQueryPe(Buffer.alloc(257)));assert.throws(()=>query.inspectMetadataQueryPe(Buffer.alloc(1048577)));
});
test('build plan fixes GUI/x64/no-config compilation and the existing resource envelope',()=>{
 const p=plan();assert.equal(query.validateMetadataQueryBuildPlan(p),p);
 for(const flag of ['/noconfig','/nostdlib+','/target:winexe','/platform:x64','/warnaserror+'])assert.ok(p.arguments.includes(flag));
 assert.equal(p.maximumBuildMilliseconds,30000);assert.equal(p.terminationReserveMilliseconds,10000);assert.equal(p.requiredAvailableBytes,3221225472);assert.equal(p.runningReserveBytes,2147483648);
 assert.deepEqual(p.jobLimits,{flags:8712,memoryBytes:1073741824,processes:4,maximumLogicalCpus:3});
});
test('build plan rejects alternate compiler arguments, raised limits or execution permission',()=>{
 for(const change of [p=>p.arguments.push('/reference:C:/other.dll'),p=>p.arguments=p.arguments.filter(x=>x!=='/noconfig'),p=>p.arguments[p.arguments.indexOf('/target:winexe')]='/target:exe',p=>p.maximumBuildMilliseconds++,p=>p.terminationReserveMilliseconds--,p=>p.requiredAvailableBytes--,p=>p.runningReserveBytes--,p=>p.jobLimits.processes=5,p=>p.jobLimits.memoryBytes*=2,p=>p.jobLimits.maximumLogicalCpus=4,p=>p.helperExecutionAuthorized=true,p=>p.authenticInputRead=true,p=>p.certified=true,p=>p.unlisted=true]){const p=plan();change(p);assert.throws(()=>query.validateMetadataQueryBuildPlan(p));}
});
test('a bound independent review authorizes compilation only',()=>{
 const f=reviewFixture();assert.equal(checkReview(f).compileAuthorized,true);assert.equal(checkReview(f).helperExecutionAuthorized,false);
});
test('build review rejects substituted identities, authority, hashes and future or pre-plan timestamps',()=>{
 for(const change of [r=>r.reviewAgent='/root',r=>r.verdict='PASS',r=>r.planSha256=h,r=>r.sourceSha256=h,r=>r.builderSha256=h,r=>r.controllerSha256=h,r=>r.enforcementSha256=h,r=>r.compileAuthorized=false,r=>r.helperExecutionAuthorized=true,r=>r.authenticInputRead=true,r=>r.certified=true,r=>r.reviewedAt='2099-01-01T00:00:00Z',r=>r.reviewedAt='2000-01-01T00:00:00Z']){const f=reviewFixture();change(f.value);assert.throws(()=>checkReview(f));}
 const f=reviewFixture(),raw=bytes(f.value);assert.throws(()=>query.validateMetadataQueryBuildReview(raw,{plan:f.plan,expectedReviewSha256:h,at:f.at}));
});
test('build review requires an unambiguous raw record',()=>{
 const f=reviewFixture(),raw=Buffer.from(JSON.stringify(f.value));assert.throws(()=>query.validateMetadataQueryBuildReview(raw,{plan:f.plan,expectedReviewSha256:sha(raw),at:f.at}));
});
test('verified compiler closure and Job zero do not claim helper execution or certification',()=>{
 const f=closeFixture();assert.equal(checkClose(f),f.close);assert.equal(f.close.receipt.helperExecuted,false);assert.equal(f.close.receipt.authenticInputRead,false);assert.equal(f.close.receipt.certified,false);
});
test('uncertain, killed, noisy or late parent closes cannot seal a binary',()=>{
 for(const change of [c=>c.actualClose=false,c=>c.stdoutEnded=false,c=>c.stderrEnded=false,c=>c.withinDeadline=false,c=>c.killRequested=true,c=>c.resourcePressureObserved=true,c=>c.code=1,c=>c.stderrBytes=1,c=>c.finishedAt='2099-01-01T00:00:00Z']){const f=closeFixture();change(f.close);assert.throws(()=>checkClose(f));}
});
test('compiler and Job failures remain failures instead of producing an accepted receipt',()=>{
 for(const change of [r=>r.compilerStarted=false,r=>r.jobAssigned=false,r=>r.compilerResumed=false,r=>r.compilerExitObserved=false,r=>r.compilerExitCode=1,r=>r.jobZeroVerified=false,r=>r.activeProcessesAtClose=1,r=>r.maximumActiveProcessesObserved=5,r=>r.outputComplete=false,r=>r.jobKillRequested=true,r=>r.stderrBytes=1,r=>r.stdoutBytes=8193,r=>r.helperExecuted=true,r=>r.authenticInputRead=true,r=>r.certified=true,r=>r.planSha256=h,r=>r.reviewSha256=h]){const f=closeFixture();change(f.close.receipt);assert.throws(()=>checkClose(f));}
});
test('build closure rejects noninteger byte counters',()=>{
 for(const key of ['stdoutBytes','stderrBytes']){const f=closeFixture();f.close.receipt[key]=0.5;assert.throws(()=>checkClose(f));}
});
test('build closure cannot accept an oversized or malformed process window',()=>{
 for(const change of [w=>w.cleanupNotAfter=new Date(Date.parse(w.cleanupNotAfter)+1).toISOString(),w=>w.workStopsAt=w.cleanupNotAfter,w=>w.notBefore='2000-01-01T00:00:00Z']){const f=closeFixture();change(f.window);assert.throws(()=>checkClose(f));}
});
test('monotonic expiry cannot be hidden by a within-deadline Boolean or wall-clock rollback',()=>{
 for(const target of ['close','receipt']){const f=closeFixture(),v=target==='close'?f.close:f.close.receipt;v.monotonicElapsedMs=v.monotonicLimitMs+1;assert.throws(()=>checkClose(f));}
 const f=closeFixture();f.close.monotonicLimitMs=30001;assert.throws(()=>checkClose(f));
});
