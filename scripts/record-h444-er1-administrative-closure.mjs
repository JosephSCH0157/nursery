// Records supplied, already-acquired sanitized CONTROL metadata. Never opens
// private evidence, grants authority, launches a process or writes a ledger.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createAdministrativeTerminal,administrativeBytes,administrativeSha256,H444_ADMIN_LIMITS} from './lib/h444-er1-administrative-closure.mjs';

export async function recordAdministrativeInput(stream,{clock=()=>new Date().toISOString()}={}){
 const bytes=await new Promise((yes,no)=>{let size=0,parts=[],settled=false;const timer=setTimeout(()=>finish(Error('admin_input_timeout')),10000);function finish(e){if(settled)return;settled=true;clearTimeout(timer);stream.off('data',take);stream.off('end',end);stream.off('error',finish);if(e){parts.forEach(b=>b.fill(0));parts=[];stream.destroy();no(e);}else{const b=Buffer.concat(parts);parts.forEach(x=>x.fill(0));parts=[];yes(b);}}function take(b){size+=b.length;if(size>H444_ADMIN_LIMITS.maximumMetadataBytes)return finish(Error('admin_input_size'));parts.push(Buffer.from(b));}function end(){finish();}stream.on('data',take);stream.once('end',end);stream.once('error',finish);});
 try{const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),value=JSON.parse(text);assert.equal(text,JSON.stringify(value)+'\n');assert.deepEqual(Object.keys(value).sort(),['bundle','reservation','reservationSha256','approvedPackageSha256','packagePolicy','historicalTerminalSha256'].sort());const record=createAdministrativeTerminal(value.bundle,{...value,recordedAt:clock()});return{schema:'forge.h444-er1-administrative-record-output.v1',artifactKind:'VALIDATED_SUPPLIED_CONTROL_METADATA_NOT_LIVE_VERIFICATION',record,recordSha256:administrativeSha256(record),recordBytes:administrativeBytes(record).length,privateEvidenceRead:false,authenticAccessAuthorized:false,authorityRenewed:false,certified:false};}finally{bytes.fill(0);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3||process.argv[2]!=='--record-supplied-metadata'){process.stdout.write(JSON.stringify({status:'HOLD',reason:'EXPLICIT_METADATA_RECORDING_MODE_REQUIRED',privateEvidenceRead:false,certified:false})+'\n');process.exitCode=1;}
 else recordAdministrativeInput(process.stdin).then(v=>process.stdout.write(JSON.stringify(v)+'\n')).catch(()=>{process.stdout.write(JSON.stringify({status:'HOLD',reason:'INVALID_OR_UNBOUND_CONTROL_METADATA',privateEvidenceRead:false,certified:false})+'\n');process.exitCode=1;});
}
