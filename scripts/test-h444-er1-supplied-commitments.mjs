// Complete supplied-value transport proof, SYNTHETIC ONLY. No accepted data,
// DPAPI/envelope crypto, process, filesystem evidence or execution authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inventoryAuthenticatedBundle} from './lib/h444-er1-accepted-inspector.mjs';
import {extractExpandedRecoveryDependencies} from './lib/h444-er1-expanded-dependency-extractor.mjs';
import {encodeRecoveryInventory,decodeRecoveryInventory,recoveryInventoryEncodingMetrics,
 buildRecoverySourceFieldCoverage,MAX_ENCODED_INVENTORY_BYTES,MAX_DECODED_INVENTORY_BYTES} from './lib/h444-er1-inventory-encoding.mjs';
import {SOURCE_READBACK_FIELDS} from './lib/h444-er1-authentic-executor-package.mjs';
import {buildLargeExpandedDependencyFixture,verifySyntheticSuppliedCommitments,
 SYNTHETIC_SUPPLIED_COMMITMENTS_SCHEMA} from './fixtures/h444-er1-expanded-dependency.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const ROOT=['roleAndAclManifest','syntheticSuppliedCommitments'];
const resolveValue=(value,path)=>{for(const key of path){assert.ok(Object.hasOwn(value,key));value=value[key];}return value;};
function sourceCoverageCounts(v){
 let retained=0,unobserved=0;
 for(const[group,fields]of Object.entries(SOURCE_READBACK_FIELDS))for(const field of fields){
  const binding=v.sourceFieldCoverage.groups[group][field];
  if(binding.status==='UNOBSERVED'){unobserved++;assert.equal(binding.sourceValueSha256,null);}
  else{retained++;assert.equal(binding.status,'SOURCE_MATERIAL_RETAINED_REQUIRES_REVIEW');}
 }
 return{retained,unobserved};
}
function release(bundle){
 for(const b of bundle.files.values())b.fill(0);
 for(const b of bundle.auxiliary.values())b.fill(0);
 bundle.sourceObservationBytes.fill(0);
}
test('large real extraction+codec preserves all44 concrete fake values without filling authentic source gaps',()=>{
 const bundle=buildLargeExpandedDependencyFixture({sha256:sha}),manifest=bundle.files.get('role-and-acl-manifest.json');
 let encoded;
 try{
  assert.ok(manifest.length>=49882640);const originalRole=JSON.parse(manifest),original=originalRole.syntheticSuppliedCommitments;
  assert.equal(original.schema,SYNTHETIC_SUPPLIED_COMMITMENTS_SCHEMA);assert.equal(original.evidenceKind,'SYNTHETIC_ONLY_NOT_AUTHORITY');
  const inventory=extractExpandedRecoveryDependencies(bundle,{sha256:sha,baseInventory:inventoryAuthenticatedBundle(bundle),representation:'lossless-deflate-v1'});
  encoded=encodeRecoveryInventory(inventory);const metrics=recoveryInventoryEncodingMetrics(encoded),decoded=decodeRecoveryInventory(encoded);
  assert.ok(metrics.decodedBytes>32*1024*1024&&metrics.decodedBytes<=MAX_DECODED_INVENTORY_BYTES);
  assert.ok(encoded.length<=MAX_ENCODED_INVENTORY_BYTES);assert.deepEqual(decoded,inventory);
  assert.deepEqual(decoded.holds,inventory.holds);assert.ok(decoded.holds.includes('SOURCE_FIELD_COVERAGE_INCOMPLETE'));
  for(const flag of ['complete','restored','certified','executionAuthorized'])assert.equal(decoded[flag],false);
  assert.equal(decoded.sourceFieldCoverage.completenessCertified,false);
  assert.equal(decoded.sourceFieldCoverage.allSourceValuesRetained,false);
  assert.equal(decoded.sourceFieldCoverage.originalProjectionSourceRequired,true);
  assert.deepEqual(sourceCoverageCounts(decoded),{retained:22,unobserved:22});
  assert.deepEqual(decoded.sourceFieldCoverage,buildRecoverySourceFieldCoverage(decoded));
  const appendix=decoded.roleAndAclManifest.syntheticSuppliedCommitments;
  assert.deepEqual(appendix,original);let matched=0;
  assert.deepEqual(Object.keys(appendix.groups).sort(),Object.keys(SOURCE_READBACK_FIELDS).sort());
  // Independent reference resolver: compare actual original fake SOURCE values
  // to every decoded locator and recompute each SHA from that exact JSON value.
  for(const[group,fields]of Object.entries(SOURCE_READBACK_FIELDS)){
   assert.deepEqual(Object.keys(appendix.groups[group]).sort(),[...fields].sort());
   for(const field of fields){const e=appendix.groups[group][field],source=original.groups[group][field];
    const exactPath=[...ROOT,'groups',group,field,'value'];
    assert.deepEqual(e.sourceLocator,exactPath);assert.deepEqual(resolveValue(decoded,exactPath),source.value);
    assert.equal(e.valueSha256,sha(canonical(source.value)));assert.equal(sha(canonical(resolveValue(decoded,e.sourceLocator))),source.valueSha256);
    assert.equal(e.evidenceKind,'SYNTHETIC_ONLY_NOT_AUTHORITY');assert.ok(e.value!==null&&typeof e.value==='object');matched++;
   }
  }
  assert.equal(matched,44);let actualHashCalls=0;
  assert.deepEqual(verifySyntheticSuppliedCommitments(decoded,{sha256:value=>{actualHashCalls++;return sha(value);}}),{groups:8,fields:44,verified:true});
  assert.equal(actualHashCalls,44,'each supplied value must actually be hashed');
  // Exact numeric strings survive, including values beyond Number precision.
  assert.equal(appendix.groups['history-financial-projections'].financialPredecessors.value.creditMicros,'9007199254740993000001');
  assert.equal(appendix.groups['roles-acls-sequences'].sequenceState.value.lastValue,'9007199254740993');
  // All44 drop and mutation cases operate on only the small appendix, avoiding
  //44 copies of the50MiB source. No mutation is resealed as replacement evidence.
  let drops=0,mutations=0;
  for(const[group,fields]of Object.entries(SOURCE_READBACK_FIELDS))for(const field of fields){
   const owner=appendix.groups[group],saved=owner[field];delete owner[field];
   assert.throws(()=>verifySyntheticSuppliedCommitments(decoded,{sha256:sha}));owner[field]=saved;drops++;
   const value=saved.value;saved.value={mutatedSyntheticValue:true};
   assert.throws(()=>verifySyntheticSuppliedCommitments(decoded,{sha256:sha}),/synthetic_supplied_value_commitment/);
   saved.value=value;mutations++;
  }
  assert.equal(drops,44);assert.equal(mutations,44);assert.deepEqual(verifySyntheticSuppliedCommitments(decoded,{sha256:sha}),{groups:8,fields:44,verified:true});
  const slot=appendix.groups['schema-dependencies'].catalogCollisionPlan;
  const locator=slot.sourceLocator;slot.sourceLocator=[...ROOT,'groups','schema-dependencies','statementInventory','value'];
  assert.throws(()=>verifySyntheticSuppliedCommitments(decoded,{sha256:sha}),/exact_decoded_source_locator/);slot.sourceLocator=locator;
  const added=appendix.groups['schema-dependencies'];added.unreviewedExtra={value:{plan:'unapproved'}};
  assert.throws(()=>verifySyntheticSuppliedCommitments(decoded,{sha256:sha}));delete added.unreviewedExtra;
  for(const flag of ['authenticEvidence','executionAuthorized','certified']){appendix[flag]=true;
   assert.throws(()=>verifySyntheticSuppliedCommitments(decoded,{sha256:sha}),/synthetic_authority_closed/);appendix[flag]=false;}
  const project=decoded.exportReceipt.sourceProject;decoded.exportReceipt.sourceProject='wtvdjndyxegudufrompx';
  assert.throws(()=>verifySyntheticSuppliedCommitments(decoded,{sha256:sha}),/synthetic_project_only/);decoded.exportReceipt.sourceProject=project;
  assert.deepEqual(sourceCoverageCounts(decoded),{retained:22,unobserved:22});
  process.stdout.write('# SYNTHETIC-supplied-commitments '+JSON.stringify({sourceRoleManifestBytes:manifest.length,...metrics,
   groups:8,suppliedFields:matched,dropCases:drops,mutationCases:mutations,sourceCoverage:sourceCoverageCounts(decoded),
   appendixSha256:sha(canonical(original)),rssBytes:process.memoryUsage().rss,authenticEvidence:false})+'\n');
 }finally{encoded?.fill(0);release(bundle);}
});

