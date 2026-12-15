// One task-owned encrypted inventory transaction. No source acquisition, SQL,
// network or plaintext staging. The existing envelope and DPAPI APIs are used.
import assert from 'node:assert/strict';
import {open,lstat,readFile,link,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {encryptMetadataEvidence,decryptMetadataEvidence,verifyOutputDirectory} from './storage-h444-output.mjs';
import {validateInventorySlot} from './h444-er1-inventory-slot-policy.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const absent=async p=>{try{await lstat(p);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}};

export async function verifyPreallocatedInventorySlot(directory,slot,{verifyFileAcl,operationId}={}){
  const root=await verifyOutputDirectory(directory);
  slot=validateInventorySlot(slot,{operationId,outputDirectorySha256:sha(root)});
  assert.equal(typeof verifyFileAcl,'function');
  const pending=join(root,slot.pendingName),final=join(root,slot.finalName);
  const check=async()=>{const s=await lstat(pending,{bigint:true});assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size===0n&&s.nlink===1n&&s.dev.toString()===slot.deviceId&&s.ino.toString()===slot.inodeId,'preallocated_inventory_slot_changed');assert.equal(await absent(final),true);};
  await check();await verifyFileAcl(pending);await check();return true;
}

/** Construction performs no IO. The inspector retains abort ownership before
 * prepare can fail. checkpoint receives fixed labels only, used by synthetic
 * fault tests; the real worker never supplies a hook from payload/configuration.
 * Abort never deletes a pre-existing destination or a changed file identity. */
export function createEncryptedInventoryPublication(bytes,directory,name,{slot,verifyFileAcl,checkpoint=()=>{},signal}={}){
  assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=32*1024*1024);
  assert.match(name,/^h444-er1-inspection-[a-f0-9-]{36}[.]h444enc$/);
  assert.equal(typeof checkpoint,'function');
  assert.equal(typeof verifyFileAcl,'function','actual_inventory_file_acl_required');
  const operationId=name.slice('h444-er1-inspection-'.length,-'.h444enc'.length),root=resolve(directory);
  slot=validateInventorySlot(slot,{operationId,outputDirectorySha256:sha(root)});
  assert.equal(name,slot.finalName);
  const pending=join(root,slot.pendingName),destination=join(root,slot.finalName),identity={dev:BigInt(slot.deviceId),ino:BigInt(slot.inodeId)};
  let preparationAttempted=false,prepared=false,committed=false,linked=false,receipt;
  const own=async p=>{const s=await lstat(p,{bigint:true});assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.dev===identity.dev&&s.ino===identity.ino,'owned_inventory_identity_changed');return s;};
  const remove=async p=>{if(await absent(p))return;await verifyOutputDirectory(root);await own(p);await unlink(p);assert.equal(await absent(p),true);};
  return {
    async prepare({closureChallenge}={}){
      assert.match(closureChallenge??'',/^[a-f0-9]{64}$/,'current_prepare_challenge_required');
      assert.equal(preparationAttempted,false);preparationAttempted=true;
      assert.equal(await verifyOutputDirectory(directory),root);
      await verifyPreallocatedInventorySlot(directory,slot,{verifyFileAcl,operationId});
      assert.equal(await absent(destination),true,'inventory_destination_exists');
      let envelope,stored,recovered,handle;
      try{
        await checkpoint('BEFORE_ENCRYPTION');
        envelope=await encryptMetadataEvidence(bytes);
        await checkpoint('BEFORE_WRITE');
        handle=await open(pending,'r+');const actual=await handle.stat({bigint:true});
        assert.ok(actual.dev===identity.dev&&actual.ino===identity.ino&&actual.size===0n,'preallocated_inventory_slot_changed');
        await checkpoint('AFTER_CREATE');
        await handle.writeFile(envelope);await handle.sync();await handle.close();handle=undefined;
        await checkpoint('AFTER_WRITE');await own(pending);await verifyOutputDirectory(root);
        stored=await readFile(pending);assert.equal(sha(stored),sha(envelope),'inventory_disk_hash');
        recovered=await decryptMetadataEvidence(stored);assert.ok(recovered.equals(bytes),'inventory_disk_roundtrip');
        const readbackAcl=await verifyFileAcl(pending);await checkpoint('AFTER_READBACK');assert.equal(signal?.aborted===true,false);
        const close=readbackAcl?.terminationReceipt;
        assert.ok(close?.scope==='all-owned-confidential-children'&&close.allClosed===true&&close.observation==='actual-close','actual_prepare_close_required');
        assert.match(close.sha256??'',/^[a-f0-9]{64}$/,'actual_prepare_close_digest');
        receipt={format:'H444ENC1/AES-256-GCM/DPAPI-CurrentUser',sha256:sha(envelope),sizeBytes:envelope.length,
          durable:true,readbackVerified:true,restrictedAclVerified:true,noPlaintextPublished:true};
        prepared=true;return {...receipt,preparedClose:{operationId,closureChallenge,receipt:{...close}}};
      }finally{if(handle)await handle.close();envelope?.fill(0);stored?.fill(0);recovered?.fill(0);}
    },
    async commit(){
      assert.ok(prepared&&!committed);assert.equal(signal?.aborted===true,false);
      await checkpoint('BEFORE_LINK');await own(pending);await verifyOutputDirectory(root);
      await link(pending,destination);await checkpoint('LINK_EFFECT_BEFORE_ACK');linked=true;
      await checkpoint('AFTER_LINK');await own(destination);
      const stored=await readFile(destination);try{assert.equal(sha(stored),receipt.sha256);}finally{stored.fill(0);}
      await verifyOutputDirectory(root);await verifyFileAcl(destination);await checkpoint('BEFORE_PENDING_REMOVE');await remove(pending);
      assert.equal((await own(destination)).nlink,1n,'unexpected_inventory_link');committed=true;return {...receipt};
    },
    async abort(){
      let cleanupRejected=false;
      if(identity){
        // Resolve an effect-before-ack link as well as an acknowledged link.
        // A foreign racing/pre-existing destination was never ours to delete.
        try{if(!await absent(destination)){
          const s=await lstat(destination,{bigint:true});
          if(s.isFile()&&!s.isSymbolicLink()&&s.dev===identity.dev&&s.ino===identity.ino)await remove(destination);
          else assert.equal(linked,false,'owned_inventory_destination_changed');
        }}catch{cleanupRejected=true;}
        try{await remove(pending);}catch{cleanupRejected=true;}
      }
      assert.equal(cleanupRejected,false,'owned_inventory_cleanup_unverified');
      assert.ok(!pending||await absent(pending));
      // A pre-existing/racing destination was never owned and must be preserved.
      if(linked)assert.equal(await absent(destination),true);
      prepared=false;committed=false;
      return {ownedInventoryAbsent:true,cleanupVerified:true};
    },
  };
}
