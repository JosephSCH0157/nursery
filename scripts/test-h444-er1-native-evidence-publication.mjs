// Execute the actual publisher with only its filesystem boundary replaced.
// Native NTFS/concurrent-process behavior is proved separately, not simulated here.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve,join,basename} from 'node:path';
import {createHash} from 'node:crypto';

let sequence=0;
const base=resolve('D:/synthetic-private-evidence'),final=join(base,'synthetic-record.json');
const error=code=>Object.assign(Error(code),{code});
function fixture(fault=null){
  const files=new Map(),handles=new Map(),events=[];let fd=10;
  const hit=name=>{events.push(name);if(fault===name)throw error('SYNTHETIC_'+name);};
  const fs={
    lstatSync:path=>path===base?{isDirectory:()=>true,isSymbolicLink:()=>false}:{
      isFile:()=>files.has(path),isSymbolicLink:()=>false,size:files.get(path)?.bytes.length??0},
    openSync:(path,flags,mode)=>{hit('open');assert.equal(flags,'wx');assert.equal(mode,0o600);if(files.has(path))throw error('EEXIST');files.set(path,{bytes:Buffer.alloc(0),synced:false,closed:false});handles.set(++fd,path);return fd;},
    writeFileSync:(fd,bytes)=>{hit('write');assert.equal(files.has(final),false,'final invisible while writing');files.get(handles.get(fd)).bytes=Buffer.from(bytes);},
    fsyncSync:fd=>{hit('fsync');assert.equal(files.has(final),false,'final invisible before fsync');files.get(handles.get(fd)).synced=true;},
    closeSync:fd=>{files.get(handles.get(fd)).closed=true;hit('close');},
    readFileSync:path=>{hit(path===final?'read-final':'read-pending');if(!files.has(path))throw error('ENOENT');return Buffer.from(files.get(path).bytes);},
    linkSync:(pending,path)=>{hit('link');if(files.has(path))throw error('EEXIST');assert.ok(files.get(pending).synced&&files.get(pending).closed,'link only after fsync and close');files.set(path,files.get(pending));},
    unlinkSync:path=>{hit('unlink');assert.notEqual(path,final);assert.ok(basename(path).startsWith('.pending-synthetic-record.json-'));files.delete(path);},
  };
  return {fs,files,events};
}
async function load(fs){
  const key='__H444_EVIDENCE_TEST_'+(++sequence);globalThis[key]=fs;
  const needle="import * as fs from 'node:fs';";
  const source=readFileSync('scripts/lib/h444-er1-native-evidence-publication.mjs','utf8');
  assert.equal(source.split(needle).length,2);
  const text=source.replace(needle,`const fs=globalThis[${JSON.stringify(key)}];`);
  try{return await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'));}finally{delete globalThis[key];}
}
test('actual publisher exposes final only after complete data fsync and close',async()=>{
  const f=fixture(),{publishNativeEvidenceJson:publish}=await load(f.fs),value={synthetic:true,payload:'x'.repeat(4096)};
  let guards=0;const result=publish(base,final,value,{beforePublish:()=>{guards++;assert.equal(f.files.has(final),false);}});
  const bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');
  assert.deepEqual(f.files.get(final).bytes,bytes);assert.equal(f.files.size,1);assert.equal(guards,2);
  assert.equal(result.sha256,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(result.dataFsyncCompletedBeforeVisibility,true);
  assert.ok(f.events.indexOf('fsync')<f.events.indexOf('close')&&f.events.indexOf('close')<f.events.indexOf('link'));
});
test('existing final is never opened, truncated or replaced by another publisher',async()=>{
  const f=fixture(),existing={bytes:Buffer.from('EXISTING_SYNTHETIC'),synced:true,closed:true};f.files.set(final,existing);
  // Existing-final visibility is expected here; observe write ordering separately.
  f.fs.writeFileSync=(fd,bytes)=>{f.events.push('write');const pending=[...f.files.keys()].find(p=>p!==final);f.files.get(pending).bytes=Buffer.from(bytes);};
  f.fs.fsyncSync=()=>{f.events.push('fsync');[...f.files.values()].find(p=>p!==existing).synced=true;};
  const {publishNativeEvidenceJson:publish}=await load(f.fs);
  assert.throws(()=>publish(base,final,{different:true}),e=>e.code==='EEXIST');
  assert.equal(f.files.get(final),existing);assert.equal(existing.bytes.toString(),'EXISTING_SYNTHETIC');
  assert.equal(f.files.size,2,'failed unpublished pending retained');assert.ok(!f.events.includes('unlink'));
});
for(const fault of ['open','write','fsync','close','read-pending','link'])test('pre-publication '+fault+' failure never exposes final or retries',async()=>{
  const f=fixture(fault),{publishNativeEvidenceJson:publish}=await load(f.fs);
  assert.throws(()=>publish(base,final,{synthetic:true}),/SYNTHETIC_/);assert.equal(f.files.has(final),false);
  assert.equal(f.events.filter(e=>e==='open').length,1);assert.ok(!f.events.includes('unlink'));
});
for(const fault of ['read-final','unlink'])test('post-link '+fault+' failure propagates and preserves final',async()=>{
  const f=fixture(fault),{publishNativeEvidenceJson:publish}=await load(f.fs),value={synthetic:true};
  assert.throws(()=>publish(base,final,value),/SYNTHETIC_/);
  assert.equal(f.files.get(final).bytes.toString(),JSON.stringify(value,null,2)+'\n');
  assert.equal(f.files.size,2,'owned pending retained when post-link validation/cleanup fails');
});
test('deadline rejection immediately before link cannot publish approval',async()=>{
  const f=fixture(),{publishNativeEvidenceJson:publish}=await load(f.fs);let guards=0;
  assert.throws(()=>publish(base,final,{synthetic:true},{beforePublish:()=>{if(++guards===2)throw Error('ORIGINAL_DEADLINE');}}),/ORIGINAL_DEADLINE/);
  assert.equal(f.files.has(final),false);assert.ok(f.events.includes('fsync'));assert.ok(!f.events.includes('link'));
});
test('wrong parent, unsafe name and oversized JSON reject before file creation',async()=>{
  const f=fixture(),{publishNativeEvidenceJson:publish}=await load(f.fs);
  for(const [path,value]of [[join(base,'..','outside.json'),{}],[join(base,'bad.name.json'),{}],[final,undefined],[final,{large:'x'.repeat(1024*1024)}]])
    assert.throws(()=>publish(base,path,value));
  assert.equal(f.events.length,0);assert.equal(f.files.size,0);
});
