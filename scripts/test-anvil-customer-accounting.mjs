import {test} from 'node:test';
import assert from 'node:assert/strict';
import {offer,baseline,reconcile,notificationSink} from './lib/anvil-customer-accounting.mjs';

test('all proposed offers preserve the 10% reserve and require actual terms',()=>{
 for(const [monthly,quarterly,n,expected] of [[1900,4500,360,[1504,1178,683,530]],
  [2500,6500,1200,[1770,1502,690,566]],[4500,12000,2400,[3138,2726,1194,998]]]){
  [monthly,quarterly,monthly/2,quarterly/2].forEach((priceCents,i)=>{
   const months=i%2?3:1;
   const r=offer({priceCents,minutes:months*n});
   assert.equal(r.status,'unverified');assert.equal(Math.round(r.residual/months/10000),expected[i]);
  });
 }
 const model={priceCents:1000,minutes:100,credits:1000,creditCostMicros:4000,feesMicros:700000,otherDirectMicros:4000000};
 assert.equal(offer(model).status,'covered');
 assert.equal(offer({...model,otherDirectMicros:4000001}).status,'shortfall');
});

test('late evidence and replay leave the new reporting counters untouched',()=>{
 const cost={occurred:'2026-01-01T00:00Z',stage:'record',evidence:{environment:'test',attempt:'a',component:'asr',revision:1,
  recognition:'journal_recognized',currency:'USD',micros:350}};
 const revision={...cost,observed:'2026-03-01T00:00Z',evidence:{...cost.evidence,revision:2,micros:300}};
 const stages=['script','record','edit','render','publish'].map(source_key=>({source_key,occurred:'2026-02-01T00:00Z',
  evidence:{environment:'test',processing_ms:10,transfer_bytes:5}}));
 const result=baseline([cost,revision,cost,revision,...stages,{...revision,classification:'fixture'}],
 [{phase:'beta',effective_at:'2026-02-01T00:00Z'}],'test');
 assert.equal(result['pre-beta'].expenseMicros,300);
 assert.equal(result.beta.expenseMicros,0);assert.equal(result.beta.processingMs,50);
 assert.equal(result.beta.transferBytes,25);assert.equal(result.commercial.events,0);
});

test('compare only matching normalized supplier buckets and surface discrepancies',()=>{
 const scope={project:'p',key:'k',start:1,end:2,line:'asr',model:'m'};
 const bucket={project_id:'p',api_key_id:'k',evidence:{start_time:1,end_time:2,operation_kind:'audio_transcriptions',duration_seconds:4}};
 const evidence={costBuckets:[{...bucket,line_item:'asr',amount_micros:5},{...bucket,line_item:'other',amount_micros:100}],
  usageBuckets:[{...bucket,model:'m',request_count:2}]};
 const internal={micros:5,seconds:4,requests:2};
 assert.equal(reconcile(evidence,scope,internal).status,'aggregate match');
 assert.equal(reconcile(evidence,scope,{...internal,micros:3}).status,'investigate');
 assert.equal(reconcile(evidence,{...scope,project:'unknown'},internal).status,'missing evidence');
});

test('delivery sink rechecks management access and suppresses duplicate messages',()=>{
 const events=[75,90,100].flatMap(threshold=>(threshold===75?['app']:['app','email']).map(channel=>({pool:'studio',recipient:'owner',threshold,channel})));
 assert.equal(notificationSink([...events,...events],()=>true).length,5);
 assert.equal(notificationSink(events,()=>false).length,0);
});

import {previewBeta,recordingReview} from './lib/anvil-customer-accounting.mjs';
test('a reporting preview preserves real opening exposure, occupancy and history',()=>{
 const opening={storageBytes:52784,outstandingMicros:52000,reservedUnits:48000,creditUnits:22};
 const result=previewBeta({environment:'test',rows:[{source_key:'one',occurred:'2026-12-01T00:00Z',evidence:{environment:'test',usage_units:12}}],
  opening,effectiveAt:'2026-12-15T00:00Z'});
 assert.equal(result.after.beta.events,0);
 assert.deepEqual(result.opening,opening);
 assert.equal(result.after['pre-beta'].usageUnits,12);
 assert.equal(result.previewOnly,true);
});
test('unfinished recording generations stay counted through retry, save and review',()=>{
 const first={id:'one',version:'a',bytes:'26392',disposition:'canonical'};
 const second={id:'two',version:'b',bytes:'26392',disposition:'review'};
 const previous=[first,second];
 const review=recordingReview(previous,previous);
 assert.equal(review.occupiedBytes,52784);assert.deepEqual(review.review,['two']);
 assert.deepEqual(recordingReview(previous,[first,{...second,version:'c'}]).changed,['two']);
 assert.deepEqual(recordingReview(previous,[first,{...second,disposition:'retained'}]).protected,['one','two']);
});

test('later estimates cannot erase recognized charges or mix environments',()=>{
 const row={occurred:'2026-01-01T00:00Z',evidence:{environment:'test',attempt:'a',component:'asr',
  revision:1,recognition:'journal_recognized',currency:'USD',micros:350}};
 const rows=[row,{...row,evidence:{...row.evidence,revision:2,micros:300,recognition:'evidence_only'}},
   {...row,evidence:{...row.evidence,environment:'live',micros:800}}];
 assert.equal(baseline(rows,[],'test')['pre-beta'].expenseMicros,350);
 assert.equal(baseline(rows,[],'live')['pre-beta'].expenseMicros,800);
 assert.throws(()=>baseline(rows,[]));
});
test('daily cost and usage evidence must cover the entire interval exactly once',()=>{
 const scope={project:'p',key:'x',model:'m',line:'asr',start:0,end:172800};
 const days=[86400,0].map(start_time=>({project_id:'p',api_key_id:'x',line_item:'asr',model:'m',
  request_count:2,amount_micros:3,evidence:{operation_kind:'audio_transcriptions',duration_seconds:4,
    start_time,end_time:start_time+86400}}));
 const compare=costBuckets=>reconcile({costBuckets,usageBuckets:days},scope,{micros:6,requests:4,seconds:8}).status;
 assert.equal(compare(days),'aggregate match');
 assert.equal(compare(days.slice(1)),'missing evidence');
 assert.equal(compare([...days,days[0]]),'missing evidence');
});
