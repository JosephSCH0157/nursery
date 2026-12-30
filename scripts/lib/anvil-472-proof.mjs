import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const source='15a49ae56b1dc10bd4c09d42aa8266399ba738f7';
export const proofSha256='6eaa2d4d755904259417b3d9e50e392035b4e149d9084c2b44785b67fdc72753';

export function checkProof(bytes,migration){
 const canonical=bytes.toString('utf8').replaceAll('\r\n','\n');
 assert.equal(createHash('sha256').update(canonical).digest('hex'),proofSha256);
 const proof=JSON.parse(canonical);
 assert.equal(proof.source,source);
 assert.equal(proof.predecessor,'384ab3e8c56384144b5c0083f7582a04d37df024');
 assert.equal(proof.migration,migration);
 assert.ok(Date.parse(proof.completedAt)<=Date.now());
 assert.deepEqual(proof.lanes,['permissive','restrictive'].map(lane=>({
   lane,pre:'0f6787e59921387d560bea61a537d4cff49537e2aed5b6cb2606e71077f1419d',
   post:'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825',
   prior:'f984373a8405c97bbfb82464ab6dd055f28aae816fe45c369b7b261acf4ae09c',
   catalog:'b2b98844dcb985d3d85eab68b728e97e9afe5e85891f1a35dd4161137c04b930',
   delta:'fd19f6e021aae16968a2a04f11c69a8bee4dd690462590177289d0246424a3d6',
   changes:209,count:17367,removedVerified:4
 })));
 return proof;
}
export function checkReview(review,identity,proof){
 assert.deepEqual(review.identity,identity);
 assert.equal(review.verdict,'APPROVED_472_ONLY');
 assert.equal(review.reviewer,'/root/linux_review');
 assert.equal(review.proofSha256,proofSha256);
 assert.ok(Date.parse(review.reviewedAt)>=Date.parse(proof.completedAt)&&Date.parse(review.reviewedAt)<=Date.now());
}
