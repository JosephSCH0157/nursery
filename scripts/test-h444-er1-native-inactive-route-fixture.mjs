import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compileNativeInactiveRouteFixture,deriveNativeInactiveRouteInsert,validateNativeInactiveRouteReceipt,NATIVE_INACTIVE_ROUTE_SOURCE,NATIVE_INACTIVE_ROUTE_ROW} from './lib/h444-er1-native-inactive-route-fixture.mjs';
const source=Buffer.from(readFileSync(NATIVE_INACTIVE_ROUTE_SOURCE.path,'utf8').replaceAll('\r\n','\n'));
const sha=x=>createHash('sha256').update(x).digest('hex'),h=x=>x.repeat(64),now=Date.parse('2026-12-14T05:20:00Z');
function binding(){return {candidate:NATIVE_INACTIVE_ROUTE_SOURCE.candidate,ownerAuthorizationReference:'owner-20261213-h444-er1-native-proof-stage',operationId:'00000000-0000-4000-8000-000000000001',operator:'root-native-operator',reviewer:'independent-native-reviewer',target:{containerId:h('a'),name:'forge-h444-er1-2205f33d-native-00000000-db',systemIdentifier:'1234567890123456789',database:'postgres'},sourceReviewSha256:h('b'),prefixIndependentReviewSha256:h('c'),prefixStateReceiptSha256:h('d'),prefixFinancialFingerprintSha256:h('e'),window:{notBefore:'2026-12-14T05:19:00Z',dispatchBefore:'2026-12-14T05:44:00Z',expiresAt:'2026-12-14T05:49:00Z'}};}
function receipt(b){return {schema:'forge.h444-er1-native-inactive-route-receipt.v1',operationId:b.operationId,candidate:b.candidate,systemIdentifier:b.target.systemIdentifier,target:{...b.target},postCommitObserved:true,sourceReviewSha256:b.sourceReviewSha256,prefixIndependentReviewSha256:b.prefixIndependentReviewSha256,prefixStateReceiptSha256:b.prefixStateReceiptSha256,sourceSha256:NATIVE_INACTIVE_ROUTE_SOURCE.sha256,fragmentSha256:NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256,routeRow:{...NATIVE_INACTIVE_ROUTE_ROW,created_at:'2026-12-14T05:20:00.123456Z'},beforeFinancialSha256:b.prefixFinancialFingerprintSha256,afterFinancialSha256:b.prefixFinancialFingerprintSha256,scope:'one-verbatim-inactive-route-subset',fullCanonicalFixtureApplied:false,financialActivation:false,authenticEvidence:false,certified:false};}
test('pinned public fixture derives one unchanged inactive INSERT without the active beta family',()=>{
 const s=deriveNativeInactiveRouteInsert(source);assert.equal(source.length,14555);assert.equal(sha(source),NATIVE_INACTIVE_ROUTE_SOURCE.sha256);assert.equal(Buffer.byteLength(s),433);assert.equal(sha(s),NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256);assert.ok(source.toString().includes(s));
 assert.match(s,/'inactive'/);assert.doesNotMatch(s,/restricted_beta|cost_policy_revisions|'active'|'enforce'/);assert.equal((s.match(/insert into/g)??[]).length,1);assert.throws(()=>deriveNativeInactiveRouteInsert(Buffer.from(source.toString().replace("true,'inactive'","true,'enforce'"))));
});
test('actual target,prefix24,review/window and canonical Test seed guard precede all DML',()=>{
 const v=compileNativeInactiveRouteFixture(source,binding(),now),s=v.sql;assert.equal(v.sqlSha256,sha(s));assert.match(s,/pg_control_system\(\)/);assert.match(s,/1234567890123456789/);assert.match(s,/count\(\*\) from supabase_migrations.schema_migrations\)<>24/);assert.match(s,/20261104071802/);assert.match(s,/d1a55abb45ac2eecc23c1646a4757fcdaf0e83aac6ed3fde2e5adf6727421390/);
 assert.ok(s.indexOf('Exact canonical non-spending Test seed required')<s.indexOf(deriveNativeInactiveRouteInsert(source)));assert.ok(s.indexOf('Exact reviewed B1 prefix target/window required')<s.indexOf('CREATE TEMP TABLE'));
 assert.doesNotMatch(s,/insert into supabase_migrations|migration repair|include-all|disable trigger|session_replication_role/i);assert.equal(v.fullCanonicalFixtureApplied,false);assert.equal(v.financialActivation,false);
});
test('postcommit receipt preserves protected55 fingerprint around only one route DML',()=>{
 const s=compileNativeInactiveRouteFixture(source,binding(),now).sql;assert.ok(s.indexOf('COMMIT;')<s.indexOf('SELECT body'));assert.ok(s.indexOf('INSERT INTO h444_er1_inactive_route_receipt')<s.indexOf(deriveNativeInactiveRouteInsert(source)));assert.ok(s.indexOf('DO $inactive_route_after$')>s.indexOf(deriveNativeInactiveRouteInsert(source)));
 assert.match(s,/after_hash IS DISTINCT FROM \(select before_hash/);assert.match(s,/statement_timeout='15s'/);assert.match(s,/lock_timeout='2s'/);assert.match(s,/transaction_timeout='30s'/);assert.equal((s.match(/insert into tongs\./gi)??[]).length,1);
 assert.match(s,/REVOKE ALL ON TABLE h444_er1_inactive_route_receipt FROM PUBLIC,anon,authenticated,service_role/);assert.ok(s.indexOf("'postCommitObserved',true")>s.indexOf('COMMIT;'));
});
test('unsafe target,authority,review,fingerprint and expired bindings fail purely',()=>{
 for(const mutate of [b=>b.target.systemIdentifier="1';select 1",b=>b.target.name='other',b=>b.ownerAuthorizationReference='other',b=>b.operator='other',b=>b.sourceReviewSha256='bad',b=>b.prefixFinancialFingerprintSha256='bad',b=>b.window.expiresAt='2026-12-14T06:00:00Z']){const b=binding();mutate(b);assert.throws(()=>compileNativeInactiveRouteFixture(source,b,now));}assert.throws(()=>compileNativeInactiveRouteFixture(source,binding(),Date.parse('2026-12-14T05:44:00Z')));
});
test('observed full route and financial identity validate only exact inert state',()=>{
 const b=binding(),r=receipt(b);assert.equal(validateNativeInactiveRouteReceipt(r,b).protected55Unchanged,true);
 for(const mutate of [r=>r.routeRow.rollout_mode='enforce',r=>r.routeRow.maximum_attempts=4,r=>r.routeRow.extra='unknown',r=>r.routeRow.created_at=null,r=>r.afterFinancialSha256=h('f'),r=>r.prefixIndependentReviewSha256=h('f'),r=>r.systemIdentifier='2',r=>r.target.containerId=h('f'),r=>r.postCommitObserved=false,r=>r.fullCanonicalFixtureApplied=true,r=>r.financialActivation=true]){const x=structuredClone(r);mutate(x);assert.throws(()=>validateNativeInactiveRouteReceipt(x,b));}
});
