// Native-proof metadata only. Callers verify custody ACLs and retain their
// existing execution/approval clocks. No copy/rename fallback or overwrite.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {resolve,dirname,basename,join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';

const sha=value=>createHash('sha256').update(value).digest('hex');
const regular=path=>{
  const stat=fs.lstatSync(path);
  assert.ok(stat.isFile()&&!stat.isSymbolicLink(),'regular_private_evidence_required');
  return stat;
};

/** Publish a complete, fsynced JSON inode under a create-only final name. Failed
 * unpublished pending files remain private evidence. A post-link failure also
 * propagates; a valid final file is never overwritten, removed or retried.
 * This is not a power-loss durability or confidential-output certification. */
export function publishNativeEvidenceJson(directory,path,value,{beforePublish=()=>{}}={}){
  assert.equal(typeof beforePublish,'function','publication_guard_required');
  const base=resolve(directory),final=resolve(path);
  assert.equal(dirname(final),base,'exact_private_publication_parent');
  assert.match(basename(final),/^[a-zA-Z0-9-]+[.]json$/,'closed_private_evidence_name');
  const parent=fs.lstatSync(base);
  assert.ok(parent.isDirectory()&&!parent.isSymbolicLink(),'private_parent_must_be_regular_directory');
  const text=JSON.stringify(value,null,2);
  assert.equal(typeof text,'string','JSON_evidence_required');
  const bytes=Buffer.from(text+'\n','utf8');
  assert.ok(bytes.length>0&&bytes.length<=1024*1024,'bounded_private_evidence');
  const pending=join(base,'.pending-'+basename(final)+'-'+randomUUID());
  assert.equal(dirname(pending),base);
  beforePublish();
  const fd=fs.openSync(pending,'wx',0o600);
  try{
    regular(pending);
    fs.writeFileSync(fd,bytes);
    fs.fsyncSync(fd);
  }finally{fs.closeSync(fd);}
  assert.equal(regular(pending).size,bytes.length,'pending_evidence_size');
  assert.ok(fs.readFileSync(pending).equals(bytes),'pending_evidence_readback');
  beforePublish();
  // linkSync fails if final exists. Readers cannot discover final before the
  // already-complete inode is linked; pending is never a dispatch/approval name.
  fs.linkSync(pending,final);
  assert.ok(fs.readFileSync(final).equals(bytes),'published_evidence_readback');
  assert.equal(regular(final).size,bytes.length,'published_evidence_size');
  assert.equal(regular(pending).size,bytes.length,'owned_pending_evidence_changed');
  fs.unlinkSync(pending);
  return {bytes:bytes.length,sha256:sha(bytes),createOnly:true,dataFsyncCompletedBeforeVisibility:true};
}
