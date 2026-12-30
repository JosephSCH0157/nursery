// Operator-only offline projections. Inputs must be scoped to the same
// financial environment. No feature activation, purchases or ledger writes.
import assert from 'node:assert/strict';
const amount=x=>{assert.ok(Number.isSafeInteger(x)&&x>=0,'invalid units');return x;};

export function offer({priceCents,minutes,feesMicros,asrMicrosPerMinute=3000,credits,
  creditCostMicros,otherDirectMicros}) {
 const revenue=amount(priceCents)*10000;
 const fees=feesMicros===undefined?revenue*36/1000+300000:amount(feesMicros);
 const residual=amount(revenue)-revenue/10-fees-amount(minutes)*amount(asrMicrosPerMinute);
 if ([credits,creditCostMicros,otherDirectMicros,feesMicros].some(x=>x==null))
   return {residual,status:'unverified'};
 const remaining=residual-amount(otherDirectMicros)-amount(credits)*amount(creditCostMicros);
 return {residual,remaining,status:remaining<0?'shortfall':'covered',
  maxCredits:creditCostMicros?Math.max(0,Math.floor((residual-otherDirectMicros)/creditCostMicros)):null};
}

// Delayed invoice evidence belongs to original operating time. A revision
// supersedes the preceding estimate for reporting only.
export function baseline(rows,boundaries=[],environment) {
 assert.ok(['test','live'].includes(environment),'explicit financial environment required');
 const phases=['beta','commercial'];
 let last=-Infinity;
 for(const [i,b] of boundaries.entries()){
  const time=Date.parse(b.effective_at);
  assert.ok(b.phase===phases[i]&&Number.isFinite(time)&&time>last,'invalid phase order');
  last=time;
 }
 const result=Object.fromEntries(['pre-beta','beta','commercial'].map(s=>[s,
   {expenseMicros:0,usageUnits:0,transferBytes:0,processingMs:0,events:0}]));
 const latest=new Map();
 for(const row of rows){
  if(row.classification==='fixture')continue;
  const r=row.evidence;
  assert.ok(['test','live'].includes(r.environment),'missing financial environment');
  if(r.environment!==environment)continue;
  if(r.attempt && r.recognition!=='journal_recognized')continue;
  const key=r.attempt?JSON.stringify([r.attempt,r.component]):row.source_key;
  assert.ok(key);
  const previous=latest.get(key);
  if(previous && previous.evidence.revision===r.revision){assert.deepEqual(previous,row);continue;}
  if(!previous||previous.evidence.revision<r.revision)latest.set(key,row);
 }
 for(const row of latest.values()){
  const at=Date.parse(row.occurred);
  assert.ok(Number.isFinite(at));
  const scope=boundaries.filter(x=>Date.parse(x.effective_at)<=at)
    .sort((a,b)=>Date.parse(b.effective_at)-Date.parse(a.effective_at))[0]?.phase??'pre-beta';
  const totals=result[scope],r=row.evidence;
  if(r.micros!=null && r.recognition==='journal_recognized'){
   assert.equal(r.currency,'USD');totals.expenseMicros+=amount(r.micros);
  }
  totals.usageUnits+=amount(r.usage_units??0);
  totals.transferBytes+=amount(r.transfer_bytes??0);
  totals.processingMs+=amount(r.processing_ms??0);
  totals.events++;
 }
 return result;
}

// Normalize through openai-organization-reconciliation.mjs first. Explicit
// supplier line-item scope avoids attributing unrelated model costs to ASR.
export function reconcile(evidence,scope,internal){
 const matches=b=>b.project_id===scope.project && b.api_key_id===scope.key &&
   b.evidence.start_time>=scope.start && b.evidence.end_time<=scope.end;
 assert.ok(scope.project && scope.key && scope.model && scope.line && scope.start<scope.end);
 const costs=evidence.costBuckets.filter(b=>matches(b)&&b.line_item===scope.line);
 const usage=evidence.usageBuckets.filter(b=>matches(b)&&b.model===scope.model&&b.evidence.operation_kind==='audio_transcriptions');
 const complete=rows=>{
  let cursor=scope.start;
  for(const {evidence:e} of rows.sort((a,b)=>a.evidence.start_time-b.evidence.start_time)){
   if(e.start_time!==cursor||e.end_time<=cursor)return false;
   cursor=e.end_time;
  }
  return cursor===scope.end;
 };
 if(!complete(costs)||!complete(usage))return {status:'missing evidence',operatorReview:true};
 const sum=(rows,get)=>rows.reduce((v,b)=>amount(v+amount(get(b))),0);
 const delta={micros:sum(costs,b=>b.amount_micros)-amount(internal.micros),
   requests:sum(usage,b=>b.request_count)-amount(internal.requests),
   seconds:sum(usage,b=>b.evidence.duration_seconds)-amount(internal.seconds)};
 return {delta,status:Object.values(delta).some(Boolean)?'investigate':'aggregate match',operatorReview:true};
}

export function notificationSink(events,canManage){
 const seen=new Set(),messages=[];
 for(const e of events){
  const key=JSON.stringify([e.pool,e.recipient,e.threshold,e.channel]);
  if(e.delivered || seen.has(key) || !canManage(e.pool,e.recipient))continue;
  assert.ok([75,90,100].includes(e.threshold));
  assert.ok(e.channel==='app'||(e.channel==='email'&&e.threshold>=90));
  seen.add(key);
  messages.push({key,channel:e.channel,recipient:e.recipient,
   text:'Studio recognition usage reached '+e.threshold+'%. Recording can continue in Timed or Manual mode.'});
 }
 return messages;
}

// Return an operator preview only. The caller must supply canonical opening
// balances. Counters can start at zero while real exposure stays intact.
export function previewBeta({rows,effectiveAt,opening,boundaries=[],environment}){
 assert.equal(boundaries.length,0,'a reporting transition already exists');
 assert.ok(Number.isFinite(Date.parse(effectiveAt)));
 for(const key of ['storageBytes','outstandingMicros','reservedUnits','creditUnits'])amount(opening[key]);
 const before=baseline(rows,[],environment),after=baseline(rows,[{phase:'beta',effective_at:effectiveAt}],environment);
 return {before,after,opening:structuredClone(opening),effectiveAt,previewOnly:true};
}

// Never infer abandonment from a missing canonical link. Compare two
// independent inventories including object version, revision and hash.
export function recordingReview(previous,current){
 const old=new Map(previous.map(r=>[r.id,r]));
 const summary={occupiedBytes:0,unknownSizes:0,changed:[],review:[],protected:[]};
 const seen=new Set();
 for(const r of current){
  assert.ok(r.id&&!seen.has(r.id),'duplicate or missing storage identity');
  seen.add(r.id);
  if(!/^\d+$/.test(String(r.bytes)))summary.unknownSizes++;
  else summary.occupiedBytes=amount(summary.occupiedBytes+amount(Number(r.bytes)));
  if(['retained','canonical'].includes(r.disposition)){summary.protected.push(r.id);continue;}
  const prior=old.get(r.id);
  if(!prior||!r.version||['version','updated_at','name','bucket_id','workspace_id','project','hash_value','revision','bytes','disposition']
      .some(k=>prior[k]!==r[k])){
    summary.changed.push(r.id);continue;
  }
  summary.review.push(r.id);
 }
 return summary;
}
