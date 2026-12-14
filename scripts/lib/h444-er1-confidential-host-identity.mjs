// Fixed, read-only Windows observation adapters. No accepted content, DPAPI,
// credential, restoration or host-configuration implementation exists here.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {requireH444HostHeadroom} from './h444-er1-host-headroom.mjs';

export const CONFIDENTIAL_SOURCE_ROOT='D:/nursery/nursery';
export const CONFIDENTIAL_HOST_HELPER='scripts/lib/h444-er1-confidential-host-observation.ps1';
export const CONFIDENTIAL_PARSER_HELPER='scripts/lib/h444-er1-confidential-source-parser.ps1';
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=x=>assert.match(x??'',/^[a-f0-9]{64}$/,'reviewed_observation_hash');
export function assertConfidentialSourceRoot(sourceRoot){
  assert.equal(process.platform,'win32','Windows_observation_required');
  assert.ok(typeof sourceRoot==='string'&&/^[A-Za-z]:[\\/][^:\r\n\0]+$/.test(sourceRoot),'drive_local_source_only');
  assert.equal(resolve(sourceRoot).toLowerCase(),resolve(CONFIDENTIAL_SOURCE_ROOT).toLowerCase(),'canonical_source_root_only');
  return resolve(sourceRoot);
}

/** Every invocation is private stdin and a fixed reviewed helper. Actual child
 * close is necessary; a kill request alone never establishes process closure.
 * The parent Job handshake is mandatory before an observation becomes usable. */
export async function runConfidentialObservationHelper(relativePath,payload,{sourceRoot=CONFIDENTIAL_SOURCE_ROOT,programs,terminationReceipt,publicSourcePreparation=false}={}){
  const root=assertConfidentialSourceRoot(sourceRoot);
  assert.ok([CONFIDENTIAL_HOST_HELPER,CONFIDENTIAL_PARSER_HELPER].includes(relativePath),'fixed_observation_helper_only');
  assert.equal(typeof publicSourcePreparation,'boolean');
  const publicParserOnly=publicSourcePreparation&&relativePath===CONFIDENTIAL_PARSER_HELPER&&['parse','verifySources'].includes(payload?.action);
  if(publicSourcePreparation)assert.equal(publicParserOnly,true,'only_public_source_preparation_may_run_without_Job');
  else assert.equal(typeof terminationReceipt,'function','actual_parent_Job_handshake_required');
  assert.ok(Array.isArray(programs),'reviewed_program_inventory_required');
  const matches=programs.filter(p=>p.path===relativePath);assert.equal(matches.length,1);digest(matches[0].sha256);
  const file=resolve(root,relativePath),stat=lstatSync(file);assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=262144);
  assert.equal(realpathSync(file).toLowerCase(),file.toLowerCase(),'helper_path_substitution');
  assert.equal(sha(readFileSync(file)),matches[0].sha256,'reviewed_helper_source_changed');
  const systemRoot=process.env.SystemRoot;assert.ok(typeof systemRoot==='string'&&/^[A-Za-z]:[\\/][^:\r\n\0]+$/.test(systemRoot));
  const executable=join(systemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
  const input=Buffer.from(JSON.stringify(payload));assert.ok(input.length<=2*1024*1024,'bounded_observation_input');
  const env=Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  env.PATH=join(systemRoot,'System32');
  let output,actualChildClosed=false;
  try{
    requireH444HostHeadroom();
    output=await new Promise((resolveDone,rejectDone)=>{
      const child=spawn(executable,['-NoLogo','-NoProfile','-NonInteractive','-File',file],{env,windowsHide:true,stdio:['pipe','pipe','pipe'],cwd:root});
      let bytes=0,diagnostics=0,settled=false,failure=false,chunks=[],killTimer;
      const finish=(ok,value)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(killTimer);ok?resolveDone(value):rejectDone(Error('CONFIDENTIAL_OBSERVATION_PROCESS_REJECTED'));};
      const stop=()=>{if(settled)return;failure=true;try{child.kill();}catch{};killTimer??=setTimeout(()=>{
        for(const stream of [child.stdin,child.stdout,child.stderr])try{stream.destroy();}catch{}
        try{child.unref();}catch{};finish(false);
      },1000);};
      const timer=setTimeout(stop,10000);
      child.stdin.on('error',stop);
      child.stdout.on('data',b=>{if(failure)return;bytes+=b.length;if(bytes>131072)stop();else chunks.push(b);});
      child.stderr.on('data',b=>{diagnostics+=b.length;stop();});
      child.on('error',()=>{failure=true;if(!child.pid)finish(false);else stop();});
      child.on('close',code=>{actualChildClosed=true;finish(code===0&&!failure&&diagnostics===0,Buffer.concat(chunks));});
      child.stdin.end(input);
    });
  }finally{
    input.fill(0);
    if(publicParserOnly)assert.equal(actualChildClosed,true,'actual_public_parser_close_required');
    else{
      const receipt=await terminationReceipt();
      assert.equal(receipt?.allClosed,true,'actual_Job_child_closure_required');
      assert.equal(receipt?.observation,'actual-close','kill_is_not_closure_proof');
    }
  }
  assert.ok(Buffer.isBuffer(output)&&output.length>0&&output.length<=131072);
  try{return JSON.parse(output.toString('utf8'));}catch{throw Error('CONFIDENTIAL_OBSERVATION_RESULT_REJECTED');}
}

export async function observeConfidentialWindowsIdentity(options){
  const value=await runConfidentialObservationHelper(CONFIDENTIAL_HOST_HELPER,{action:'identity'},options);
  assert.deepEqual(Object.keys(value).sort(),['schema','verified','accountContextSha256','hostContextSha256'].sort());
  assert.equal(value.schema,'forge.h444-er1-windows-context.v1');assert.equal(value.verified,true);
  digest(value.accountContextSha256);digest(value.hostContextSha256);
  return {verified:true,accountContextSha256:value.accountContextSha256,hostContextSha256:value.hostContextSha256};
}
export async function verifyConfidentialFileAcl(paths,options){
  assert.ok(Array.isArray(paths)&&paths.length>0&&paths.length<=80,'bounded_private_path_inventory');
  const value=await runConfidentialObservationHelper(CONFIDENTIAL_HOST_HELPER,{action:'verifyFiles',paths},options);
  assert.deepEqual(Object.keys(value).sort(),['schema','verified','fileCount','accountContextSha256','metadataSha256'].sort());
  assert.equal(value.schema,'forge.h444-er1-file-acl-observation.v1');assert.equal(value.verified,true);assert.equal(value.fileCount,paths.length);
  digest(value.accountContextSha256);digest(value.metadataSha256);
  return {verified:true,fileCount:value.fileCount,accountContextSha256:value.accountContextSha256,metadataSha256:value.metadataSha256};
}
