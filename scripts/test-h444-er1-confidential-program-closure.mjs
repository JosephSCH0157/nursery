// AST/policy regressions only. These tests do not inspect accepted data, launch
// a confidential Job, execute PowerShell, or certify a real dependency closure.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {collectConfidentialJavaScriptEdges,CONFIDENTIAL_PARSER_TOOL,verifyConfidentialProgramClosure,validateConfidentialSourceInventoryObservation,
  CONFIDENTIAL_GRAPH_ENTRIES,CONFIDENTIAL_SYNTHETIC_GRAPH_ENTRIES,CONFIDENTIAL_SYNTHETIC_GRAPH_EVIDENCE_KIND,
  prepareSyntheticConfidentialProgramGraph,verifySyntheticConfidentialProgramClosure} from './lib/h444-er1-confidential-program-closure.mjs';
import {assertConfidentialSourceRoot,runConfidentialObservationHelper} from './lib/h444-er1-confidential-host-identity.mjs';
const root=process.cwd(),sha=b=>createHash('sha256').update(b).digest('hex');
const parse=(source,path='scripts/lib/synthetic-graph-unit.mjs')=>collectConfidentialJavaScriptEdges(root,path,Buffer.from(source));

test('actual AST tool is exact physical pnpm source, not the junction alias',()=>{
  for(const [path,digest]of [[CONFIDENTIAL_PARSER_TOOL.path,CONFIDENTIAL_PARSER_TOOL.sha256],[CONFIDENTIAL_PARSER_TOOL.packagePath,CONFIDENTIAL_PARSER_TOOL.packageSha256]]){
    assert.equal(realpathSync(path).toLowerCase(),resolve(path).toLowerCase());assert.equal(sha(readFileSync(path)),digest);
  }
  assert.equal(JSON.parse(readFileSync(CONFIDENTIAL_PARSER_TOOL.packagePath)).version,'5.9.3');
});
test('actual TypeScript AST finds imports/exports/literal dynamic edges and avoids SQL-string false positives',async()=>{
  const value=await parse("import fs from 'node:fs';export {x} from './storage-h444-secret-screen.mjs';const q=\"import('https://unrelated.invalid')\";await import('./storage-h444-process.mjs');");
  assert.deepEqual(value.builtins,[{from:'scripts/lib/synthetic-graph-unit.mjs',specifier:'node:fs'}]);
  assert.deepEqual(value.edges.map(edge=>[edge.to,edge.kind]),[['scripts/lib/storage-h444-secret-screen.mjs','static-import'],['scripts/lib/storage-h444-process.mjs','literal-dynamic-import']]);
});
test('unreviewed computed, bare, remote and malformed imports fail closed',async()=>{
  for(const source of ["await import(target);","import x from 'unreviewed-package';","await import('https://example.invalid/module.mjs');","import {bad from './file.mjs'"])
    await assert.rejects(parse(source));
});
test('only the exact gated bootstrap expression yields a finite accepted processor edge',async()=>{
  const value=await parse('await import(pathToFileURL(processor.absolutePath).href);','scripts/lib/h444-er1-confidential-worker.mjs');
  assert.equal(value.edges[0].to,'scripts/lib/h444-er1-confidential-inspection-worker.mjs');assert.equal(value.witnesses.length,1);
  await assert.rejects(parse('await import(pathToFileURL(processor.absolutePath).href);'),/unreviewed_computed_import/);
  await assert.rejects(parse('await import(pathToFileURL(other.absolutePath).href);','scripts/lib/h444-er1-confidential-worker.mjs'),/unreviewed_computed_import/);
});
test('literal public resources are closed, computed resources and obvious code loaders are rejected',async()=>{
  const value=await parse("new URL('../../docs/database/certification/storage-full-tail-446.json',import.meta.url);new URL('../../',import.meta.url);");
  assert.equal(value.edges[0].kind,'literal-module-resource');assert.equal(value.edges[1].kind,'fixed-directory-anchor');
  for(const source of ["new URL(target,import.meta.url);","new URL('../../.env',import.meta.url);","eval(source);","new Function(source);","require(source);"])
    await assert.rejects(parse(source));
});
test('raw graph record bytes and a real Job handshake are mandatory before executable verification',async()=>{
  await assert.rejects(verifyConfidentialProgramClosure({}),/Job_drain/);
  await assert.rejects(verifyConfidentialProgramClosure({terminationReceipt:async()=>({allClosed:true,observation:'actual-close'}),graphProofBytes:Buffer.from('{}'),expectedGraphProofSha256:'0'.repeat(64)}),/graph_proof_file_changed/);
});
test('identity transport cannot invoke arbitrary helpers or use public-preparation mode for private paths',async()=>{
  assert.throws(()=>assertConfidentialSourceRoot('\\\\outside\\share'),/drive_local/);
  assert.throws(()=>assertConfidentialSourceRoot('C:/unreviewed'),/canonical_source/);
  await assert.rejects(runConfidentialObservationHelper('scripts/lib/unreviewed.ps1',{},{}),/fixed_observation/);
  await assert.rejects(runConfidentialObservationHelper('scripts/lib/h444-er1-confidential-host-observation.ps1',{action:'identity'},{publicSourcePreparation:true}),/only_public_source/);
});
test('Windows inventory order and canonical row digest must agree without corrective re-sorting',()=>{
  const programs=[{path:'scripts/lib/h444-er1-inventory-slot.mjs',sha256:'a'.repeat(64)},{path:'scripts/lib/h444-er1-inventory-slot-policy.mjs',sha256:'b'.repeat(64)}].sort((a,b)=>a.path.localeCompare(b.path));
  const valid={schema:'forge.h444-er1-source-file-observation.v1',verified:true,fileCount:2,programs,sourceInventorySha256:sha(JSON.stringify(programs))};
  assert.equal(validateConfidentialSourceInventoryObservation(valid,programs).verified,true);
  assert.throws(()=>validateConfidentialSourceInventoryObservation({...valid,programs:[...programs].reverse()},programs),/inventory_or_order/);
  assert.throws(()=>validateConfidentialSourceInventoryObservation({...valid,sourceInventorySha256:'c'.repeat(64)},programs),/inventory_serialization/);
  const helper=readFileSync('scripts/lib/h444-er1-confidential-source-parser.ps1','utf8');
  assert.match(helper,/foreach\(\$p in \$request\.programs\)/);assert.match(helper,/\$ordered=@\(\$observed\)/);
  assert.doesNotMatch(helper,/\$observed\s*\|\s*Sort-Object/);
});
test('synthetic source preparation has exactly authentic roots plus the two fixed task modules',()=>{
  assert.equal(typeof prepareSyntheticConfidentialProgramGraph,'function');
  assert.equal(Object.isFrozen(CONFIDENTIAL_SYNTHETIC_GRAPH_ENTRIES),true);
  assert.deepEqual(CONFIDENTIAL_SYNTHETIC_GRAPH_ENTRIES,[...CONFIDENTIAL_GRAPH_ENTRIES,
    'scripts/lib/h444-er1-confidential-synthetic-worker.mjs','scripts/lib/h444-er1-inventory-slot.mjs']);
  assert.ok(!CONFIDENTIAL_GRAPH_ENTRIES.includes('scripts/lib/h444-er1-confidential-synthetic-worker.mjs'));
  assert.ok(!CONFIDENTIAL_GRAPH_ENTRIES.includes('scripts/lib/h444-er1-inventory-slot.mjs'));
});
test('authentic AST collector cannot be caller-toggled into synthetic bootstrap targets',async()=>{
  const v=await collectConfidentialJavaScriptEdges(root,'scripts/lib/h444-er1-confidential-worker.mjs',
    Buffer.from('await import(pathToFileURL(processor.absolutePath).href);'),{syntheticProfile:true});
  assert.deepEqual(v.witnesses[0].targets,['scripts/lib/h444-er1-confidential-inspection-worker.mjs']);
});
test('authentic and synthetic verification reject each other profile before source helpers or fake handshakes',async()=>{
  let calls=0;const terminationReceipt=async()=>{calls++;return{allClosed:true};};
  for(const [verify,graphProof,message]of [[verifyConfidentialProgramClosure,{evidenceKind:CONFIDENTIAL_SYNTHETIC_GRAPH_EVIDENCE_KIND},/cannot_use_synthetic_roots/],
    [verifySyntheticConfidentialProgramClosure,{schema:'forge.h444-er1-confidential-module-graph.v2'},/synthetic_source_graph_required/]]){
    const graphProofBytes=Buffer.from(JSON.stringify(graphProof));
    await assert.rejects(verify({graphProof,graphProofBytes,expectedGraphProofSha256:sha(graphProofBytes),terminationReceipt}),message);
  }
  assert.equal(calls,0);
  await assert.rejects(verifySyntheticConfidentialProgramClosure({}),/Job_drain/);
});
test('synthetic graph verification still rejects changed proof bytes before observing source',async()=>{
  await assert.rejects(verifySyntheticConfidentialProgramClosure({terminationReceipt:async()=>({allClosed:true}),
    graphProofBytes:Buffer.from('{}'),expectedGraphProofSha256:'0'.repeat(64)}),/graph_proof_file_changed/);
});
test('both parsers allow only the exact two current fixture paths, not arbitrary fixture source',async()=>{
  const paths=['scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs'];
  const helper=readFileSync('scripts/lib/h444-er1-confidential-source-parser.ps1','utf8');
  for(const path of paths){assert.ok(helper.includes("'"+path+"'"));
    const v=await parse("import '../fixtures/"+path.split('/').at(-1)+"';");assert.equal(v.edges[0].to,path);}
  await assert.rejects(parse("import '../fixtures/unreviewed-other-fixture.mjs';"),/closed_public_source_member/);
  assert.doesNotMatch(helper,/\^scripts\/fixtures|scripts\/fixtures\/\*/);
});
