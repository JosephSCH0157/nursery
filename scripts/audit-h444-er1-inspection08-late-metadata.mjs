import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareLate08Execution,executeLate08Audit,executeLate08Publication,persistLate08SanitizedHold} from './lib/h444-er1-inspection08-late-runtime.mjs';
import {prepareLate08SuccessorContract} from './lib/h444-er1-inspection08-late-reform.mjs';

export async function inspection08LateMain(argv,options={}){
 if(argv.length===1&&argv[0]==='--prepare')return prepareLate08Execution();
 if(argv.length===1&&argv[0]==='--prepare-successor')return prepareLate08SuccessorContract();
 const successor=['--execute-successor','--publish-successor'].includes(argv[0]),publish=['--publish','--publish-successor'].includes(argv[0]),fields=publish?['owner','execution','preflight','plan','audit','review','terminal']:['owner','execution','preflight','plan'];
 if(argv.length!==fields.length*2+1||!['--execute','--publish','--execute-successor','--publish-successor'].includes(argv[0]))throw new Error('L08_ADMISSION');
 const expected={};for(let n=0;n<fields.length;n++){if(argv[1+n*2]!=='--'+fields[n]+'-sha256')throw new Error('L08_ADMISSION');expected[fields[n]]=argv[2+n*2];}
 return publish?executeLate08Publication(expected,{...options,successor}):executeLate08Audit(expected,{...options,successor});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const stages=[],helperCloses=[];let admission;
 try{const result=await inspection08LateMain(process.argv.slice(2),{onProgress:(stage,observedAt)=>stages.push({stage,observedAt}),onHelper:fact=>helperCloses.push(fact),onAdmission:a=>{admission=a;}});process.stdout.write(JSON.stringify(result)+'\n');}
 catch{if(process.argv.some(x=>['--execute-successor','--publish-successor'].includes(x))){const phase=process.argv.includes('--publish-successor')?'record':'collect';let recordSha256=null;try{if(admission)recordSha256=persistLate08SanitizedHold(admission,{phase,stages,helperCloses});}catch{}process.stdout.write(JSON.stringify({schema:'forge.h444-er1.metadata-child-summary.v1',status:'HOLD',phase,auditOperationId:admission?.plan.auditOperationId??null,recordSha256,authenticInputRead:false,certified:false})+'\n');}else process.stdout.write(JSON.stringify({schema:'forge.h444-er1.inspection08.late-audit-hold.v1',observedAt:new Date().toISOString(),status:'HOLD',reason:'EXACT_AUTHORITY_BINDING_RESOURCE_OR_METADATA_UNVERIFIED',stages,helperCloses,authorityGranted:false,certified:false})+'\n');process.exitCode=1;}
}
