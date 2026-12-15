// Public, fixed-cardinality observations only. No IO, crypto, diagnostics,
// source values or state transitions. Callers attest completion only after
// the corresponding operation and required bindings have actually passed.
export const INSPECTION_STAGE_RECEIPTS_SCHEMA='forge.h444-er1-inspection-stage-receipts.v1';
export const INSPECTION_STAGE_FRAME_SCHEMA='forge.h444-er1-inspection-stage-frame.v1';
const KEYS=['schema','authentication','inventory','publication','cleanup'];
const STAGES=new Set(['NOT_STARTED','STARTED','COMPLETED','REJECTED']);
const CLEANUP=new Set(['NOT_REQUIRED','VERIFIED','UNVERIFIED']);

/** Validate a final public snapshot, never infer an operation's outcome.
 * REJECTED identifies a failed stage; it does not prove file absence.
 * The independent publication/cleanup contract must establish that fact.
 * Failure messages deliberately contain no supplied value. */
export function validateInspectionStageReceipts(value){
  try{
    if(!value||Object.getPrototypeOf(value)!==Object.prototype)throw Error();
    const keys=Reflect.ownKeys(value);
    if(keys.length!==KEYS.length||keys.some(k=>typeof k!=='string'||!KEYS.includes(k)))throw Error();
    const descriptors=Object.getOwnPropertyDescriptors(value),snapshot={};
    for(const key of KEYS){
      const property=descriptors[key];
      if(!property||!property.enumerable||!Object.hasOwn(property,'value')||typeof property.value!=='string')throw Error();
      snapshot[key]=property.value;
    }
    if(snapshot.schema!==INSPECTION_STAGE_RECEIPTS_SCHEMA)throw Error();
    for(const key of ['authentication','inventory','publication'])if(!STAGES.has(snapshot[key]))throw Error();
    if(!CLEANUP.has(snapshot.cleanup))throw Error();
    if(snapshot.inventory!=='NOT_STARTED'&&snapshot.authentication!=='COMPLETED')throw Error();
    if(snapshot.publication!=='NOT_STARTED'&&snapshot.inventory!=='COMPLETED')throw Error();
    return snapshot;
  }catch{
    throw Error('INSPECTION_STAGE_RECEIPTS_REJECTED');
  }
}

const milestones=[['STARTED','NOT_STARTED','NOT_STARTED'],['COMPLETED','NOT_STARTED','NOT_STARTED'],
 ['COMPLETED','STARTED','NOT_STARTED'],['COMPLETED','COMPLETED','NOT_STARTED'],['COMPLETED','COMPLETED','STARTED']];
const tuple=s=>['authentication','inventory','publication'].map(k=>s[k]);
const same=(a,b)=>a.every((v,i)=>v===b[i]);
/** Fixed progress only. A last STARTED frame is an observation of interruption,
 * never a fabricated rejection or evidence of successful final publication. */
export function validateInspectionStageReceiptFrame(value,previous=null){
 try{
  if(!value||Object.getPrototypeOf(value)!==Object.prototype)throw Error();
  const keys=Reflect.ownKeys(value),expected=['schema','sequence','final','stageReceipts'];
  if(keys.length!==4||keys.some(k=>typeof k!=='string'||!expected.includes(k)))throw Error();
  const d=Object.getOwnPropertyDescriptors(value);
  if(expected.some(k=>!d[k]?.enumerable||!Object.hasOwn(d[k],'value')))throw Error();
  const frame={schema:d.schema.value,sequence:d.sequence.value,final:d.final.value,stageReceipts:validateInspectionStageReceipts(d.stageReceipts.value)};
  if(frame.schema!==INSPECTION_STAGE_FRAME_SCHEMA||!Number.isSafeInteger(frame.sequence)||frame.sequence<1||frame.sequence>8||typeof frame.final!=='boolean')throw Error();
  let previousSequence=0;
  if(previous!==null){
   // Only a previously accepted nonfinal frame can have a successor. Validate
   // its fixed milestone again; do not trust a caller's unvalidated history.
   if(Object.getPrototypeOf(previous)!==Object.prototype||Reflect.ownKeys(previous).length!==4)throw Error();
   const p=Object.getOwnPropertyDescriptors(previous);
   if(expected.some(k=>!p[k]?.enumerable||!Object.hasOwn(p[k],'value')))throw Error();
   previousSequence=p.sequence.value;
   if(p.schema.value!==INSPECTION_STAGE_FRAME_SCHEMA||p.final.value!==false||!Number.isSafeInteger(previousSequence)||previousSequence<1||previousSequence>5)throw Error();
   const prior=validateInspectionStageReceipts(p.stageReceipts.value);
   if(prior.cleanup!=='UNVERIFIED'||!same(tuple(prior),milestones[previousSequence-1]))throw Error();
  }
  if(frame.sequence!==previousSequence+1)throw Error();
  const s=frame.stageReceipts,actual=tuple(s);
  if(!frame.final){
   if(frame.sequence>5||s.cleanup!=='UNVERIFIED'||!same(actual,milestones[frame.sequence-1]))throw Error();
  }else{
   if(previousSequence===0){if(!same(actual,['NOT_STARTED','NOT_STARTED','NOT_STARTED']))throw Error();}
   else{
    if(s.cleanup==='NOT_REQUIRED')throw Error();
    const expectedTuple=[...milestones[previousSequence-1]];
    if(previousSequence%2===1)expectedTuple[(previousSequence-1)/2]='REJECTED';
    const successful=previousSequence===5&&same(actual,['COMPLETED','COMPLETED','COMPLETED'])&&s.cleanup==='VERIFIED';
    if(!successful&&!same(actual,expectedTuple))throw Error();
   }
  }
  return frame;
 }catch{throw Error('INSPECTION_STAGE_FRAME_REJECTED');}
}

// Validate the bounded last-frame summary in an already sanitized parent
// observation. Reconstructing the fixed prior milestone checks shape only;
// the actual parent protocol separately checks every consecutive frame.
export function validateInspectionStageReceiptSummary(stageReceipts,stageReceiptCount,stageReceiptFinal){
 const sequence=stageReceiptCount;
 let previous=null;
 if(Number.isSafeInteger(sequence)&&sequence>1&&sequence<=6){
  const t=milestones[sequence-2];
  previous={schema:INSPECTION_STAGE_FRAME_SCHEMA,sequence:sequence-1,final:false,stageReceipts:{schema:INSPECTION_STAGE_RECEIPTS_SCHEMA,authentication:t[0],inventory:t[1],publication:t[2],cleanup:'UNVERIFIED'}};
 }
 return validateInspectionStageReceiptFrame({schema:INSPECTION_STAGE_FRAME_SCHEMA,sequence,final:stageReceiptFinal,stageReceipts},previous).stageReceipts;
}
