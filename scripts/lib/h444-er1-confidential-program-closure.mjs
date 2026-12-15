// Actual public-source reader and AST verifier. It never reads accepted
// evidence, authenticates, decrypts, restores or grants execution authority.
import assert from 'node:assert/strict';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {posix,resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {isBuiltin} from 'node:module';
import {assertConfidentialSourceRoot,runConfidentialObservationHelper,CONFIDENTIAL_PARSER_HELPER} from './h444-er1-confidential-host-identity.mjs';

export const CONFIDENTIAL_GRAPH_SCHEMA='forge.h444-er1-confidential-module-graph.v2';
export const CONFIDENTIAL_NODE_SHA256='fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0';
export const CONFIDENTIAL_PARSER_TOOL=Object.freeze({version:'5.9.3',
  path:'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js',sha256:'3ae902c92cc44dace175c0e69e13a4b0899f6983c6121d76b9ab8dd5795e7675',
  packagePath:'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json',packageSha256:'822ef7ca6452205657b6288b066481ecf508bfbf43455d715cf7d3ec457561e6'});
export const CONFIDENTIAL_PUBLIC_RESOURCES=Object.freeze([
  'docs/database/certification/storage-full-tail-446.json',
  'docs/database/proposals/h444-quench-public-execute-observation.sql',
  'docs/database/proposals/h444-temporary-role-create.sql',
  'docs/database/proposals/h444-temporary-role-cleanup.sql',
  'supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql',
  'supabase/tests/storage_authentic_predecessor.sql',
  'supabase/tests/storage_successor_hosted_release_contract.sql',
]);
export const CONFIDENTIAL_GRAPH_ENTRIES=Object.freeze([
  'scripts/lib/h444-er1-confidential-worker.mjs',
  'scripts/lib/h444-er1-confidential-supervisor.ps1',
  'scripts/lib/h444-er1-confidential-inspection-worker.mjs',
  'scripts/lib/h444-er1-confidential-program-closure.mjs',
  'scripts/lib/h444-er1-confidential-host-identity.mjs',
  CONFIDENTIAL_PARSER_HELPER,
  'scripts/lib/h444-er1-confidential-host-observation.ps1',
]);
export const CONFIDENTIAL_SYNTHETIC_GRAPH_EVIDENCE_KIND='synthetic-offline-source-graph';
export const CONFIDENTIAL_SYNTHETIC_GRAPH_ENTRIES=Object.freeze([
  ...CONFIDENTIAL_GRAPH_ENTRIES,
  'scripts/lib/h444-er1-confidential-synthetic-worker.mjs',
  'scripts/lib/h444-er1-inventory-slot.mjs',
]);
const AUTHENTIC_PROCESSOR_TARGETS=Object.freeze(['scripts/lib/h444-er1-confidential-inspection-worker.mjs']);
const SYNTHETIC_PROCESSOR_TARGETS=Object.freeze([...AUTHENTIC_PROCESSOR_TARGETS,'scripts/lib/h444-er1-confidential-synthetic-worker.mjs']);
const sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const sortedPrograms=programs=>[...programs].sort((a,b)=>a.path.localeCompare(b.path));
const allowed=p=>/^scripts\/lib\/[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$/.test(p)||CONFIDENTIAL_PUBLIC_RESOURCES.includes(p)||
  ['scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs',CONFIDENTIAL_PARSER_TOOL.path,CONFIDENTIAL_PARSER_TOOL.packagePath].includes(p);
const checkedPath=p=>{assert.ok(typeof p==='string'&&allowed(p)&&posix.normalize(p)===p&&!p.includes('\\'),'closed_public_source_member');return p;};
const exactKeys=(v,keys,label)=>{assert.ok(v&&Object.getPrototypeOf(v)===Object.prototype,label);assert.deepEqual(Object.keys(v).sort(),[...keys].sort(),label);};
const readActual=(root,path)=>{
  checkedPath(path);const file=resolve(root,path),stat=lstatSync(file),maximum=path===CONFIDENTIAL_PARSER_TOOL.path?16*1024*1024:2*1024*1024;
  assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=maximum,'bounded_regular_public_member');
  assert.equal(realpathSync(file).toLowerCase(),file.toLowerCase(),'public_member_path_substitution');
  return readFileSync(file);
};
export function validateConfidentialSourceInventoryObservation(observation,inventory){
  assert.equal(observation?.schema,'forge.h444-er1-source-file-observation.v1');assert.equal(observation.verified,true);assert.equal(observation.fileCount,inventory.length);
  // Do not normalize a misordered provider observation into apparent equality.
  // Its exact row order and bytes must match the launch compiler's closure.
  assert.deepEqual(observation.programs,inventory,'Windows_actual_file_inventory_or_order_changed');
  assert.equal(observation.sourceInventorySha256,sha(canonical(inventory)),'Windows_actual_inventory_serialization_changed');
  return{verified:true,sourceInventorySha256:observation.sourceInventorySha256};
}
let parser;
async function loadParser(root){
  assert.equal(sha(readActual(root,CONFIDENTIAL_PARSER_TOOL.path)),CONFIDENTIAL_PARSER_TOOL.sha256,'pinned_AST_tool_changed');
  const pkg=readActual(root,CONFIDENTIAL_PARSER_TOOL.packagePath);assert.equal(sha(pkg),CONFIDENTIAL_PARSER_TOOL.packageSha256);
  assert.equal(JSON.parse(pkg).version,CONFIDENTIAL_PARSER_TOOL.version);
  // The literal tool edge is part of the graph. Verify bytes before importing.
  parser??=(await import('../../node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js')).default;
  assert.equal(parser.version,CONFIDENTIAL_PARSER_TOOL.version);return parser;
}
function relativeTarget(from,specifier){
  assert.ok(typeof specifier==='string'&&specifier.startsWith('.')&&!specifier.includes('\\')&&!/[\0\r\n?#]/.test(specifier),'local_literal_module_only');
  return posix.normalize(posix.join(posix.dirname(from),specifier));
}

/** This is an AST extraction result, never an execution or confidentiality
 * certificate. Computed imports are held except the exact reviewed bootstrap
 * gate shape, whose finite target is separately in the closed source graph. */
async function collectJavaScriptEdges(root,relativePath,bytes,processorTargets){
  const ts=await loadParser(root),text=bytes.toString('utf8');
  const source=ts.createSourceFile(relativePath,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  assert.equal(source.parseDiagnostics.length,0,'JavaScript_source_parse_rejected');
  const edges=[],builtins=[],witnesses=[];
  const add=(specifier,kind)=>{
    if(specifier.startsWith('node:')){assert.ok(isBuiltin(specifier),'unknown_Node_builtin');builtins.push({from:relativePath,specifier});return;}
    const to=relativeTarget(relativePath,specifier);checkedPath(to);edges.push({from:relativePath,to,kind});
  };
  const literal=node=>node&&ts.isStringLiteralLike(node)?node.text:null;
  const walk=node=>{
    if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))&&node.moduleSpecifier){
      const value=literal(node.moduleSpecifier);assert.notEqual(value,null,'nonliteral_static_module');add(value,'static-import');
    }
    if(ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword){
      const value=node.arguments.length===1?literal(node.arguments[0]):null;
      if(value!==null)add(value,'literal-dynamic-import');
      else{
        const shape=node.getText(source).replace(/\s/g,'');
        assert.equal(relativePath,'scripts/lib/h444-er1-confidential-worker.mjs','unreviewed_computed_import');
        assert.equal(shape,'import(pathToFileURL(processor.absolutePath).href)','unreviewed_computed_import');
        for(const to of processorTargets)edges.push({from:relativePath,to,kind:'reviewed-gated-processor'});
        witnesses.push({from:relativePath,expressionSha256:sha(node.getText(source)),targets:[...processorTargets],authority:'fixed-reviewed-supervisor-gate'});
      }
    }
    if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&['eval','require','createRequire'].includes(node.expression.text))throw Error('unreviewed_runtime_code_loader');
    if(ts.isNewExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='Function')throw Error('unreviewed_runtime_code_loader');
    if(ts.isNewExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='URL'){
      const args=node.arguments??[];
      if(args.length===1&&args[0].getText(source)==='import.meta.url')edges.push({from:relativePath,to:relativePath,kind:'self-resource'});
      else if(args.length===2&&args[1].getText(source)==='import.meta.url'){
        const value=literal(args[0]);assert.notEqual(value,null,'computed_module_resource');
        const to=relativeTarget(relativePath,value),anchor=to.replace(/\/$/,'');
        if(['.','scripts','scripts/lib'].includes(anchor))edges.push({from:relativePath,to:anchor,kind:'fixed-directory-anchor'});
        else{checkedPath(to);edges.push({from:relativePath,to,kind:'literal-module-resource'});}
      }
    }
    ts.forEachChild(node,walk);
  };
  walk(source);return{edges,builtins,witnesses};
}
export async function collectConfidentialJavaScriptEdges(root,relativePath,bytes){
  return collectJavaScriptEdges(root,relativePath,bytes,AUTHENTIC_PROCESSOR_TARGETS);
}

async function observeGraph({sourceRoot,programs,programBytes,terminationReceipt,parserHelperSha256,publicSourcePreparation,syntheticProfile=false}){
  const root=assertConfidentialSourceRoot(sourceRoot),actual=new Map(),edges=[],builtins=[],witnesses=[],psVersions=new Set();
  assert.equal(process.version,'v20.20.0','pinned_graph_Node_runtime');
  const nodeSha256=sha(readFileSync(process.execPath));assert.equal(nodeSha256,CONFIDENTIAL_NODE_SHA256,'pinned_graph_Node_binary');
  assert.ok(typeof process.env.SystemRoot==='string'&&/^[A-Za-z]:[\\/][^:\r\n\0]+$/.test(process.env.SystemRoot));
  const powerShellBinarySha256=sha(readFileSync(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')));
  const expected=programs?new Map(programs.map(p=>{exactKeys(p,['path','sha256'],'closed_program_row');checkedPath(p.path);assert.match(p.sha256,/^[a-f0-9]{64}$/);return[p.path,p.sha256];})):null;
  if(expected)assert.equal(expected.size,programs.length,'duplicate_program_member');
  const helperBytes=readActual(root,CONFIDENTIAL_PARSER_HELPER),helperDigest=expected?.get(CONFIDENTIAL_PARSER_HELPER)??parserHelperSha256;
  assert.match(helperDigest??'',/^[a-f0-9]{64}$/,'independently_reviewed_parser_helper_required');assert.equal(sha(helperBytes),helperDigest);
  const helperPrograms=[{path:CONFIDENTIAL_PARSER_HELPER,sha256:helperDigest}];
  const call=payload=>runConfidentialObservationHelper(CONFIDENTIAL_PARSER_HELPER,payload,{sourceRoot,programs:helperPrograms,terminationReceipt,publicSourcePreparation});
  const todo=[...(syntheticProfile?CONFIDENTIAL_SYNTHETIC_GRAPH_ENTRIES:CONFIDENTIAL_GRAPH_ENTRIES),CONFIDENTIAL_PARSER_TOOL.path,CONFIDENTIAL_PARSER_TOOL.packagePath];let total=0;
  while(todo.length){
    const path=todo.shift();if(actual.has(path))continue;assert.ok(actual.size<100,'bounded_program_membership');
    const bytes=readActual(root,path);total+=bytes.length;assert.ok(total<=32*1024*1024,'bounded_source_graph_bytes');
    const digest=sha(bytes);if(expected)assert.equal(digest,expected.get(path),'missing_or_changed_public_member:'+path);
    if(programBytes){assert.ok(programBytes instanceof Map);assert.ok(Buffer.isBuffer(programBytes.get(path)));assert.ok(bytes.equals(programBytes.get(path)),'supplied_program_bytes_not_actual');}
    actual.set(path,{path,sha256:digest});
    if(path===CONFIDENTIAL_PARSER_TOOL.path){assert.equal(digest,CONFIDENTIAL_PARSER_TOOL.sha256);continue;}
    if(path===CONFIDENTIAL_PARSER_TOOL.packagePath){assert.equal(digest,CONFIDENTIAL_PARSER_TOOL.packageSha256);continue;}
    if(path.endsWith('.mjs')){
      const found=await collectJavaScriptEdges(root,path,bytes,syntheticProfile?SYNTHETIC_PROCESSOR_TARGETS:AUTHENTIC_PROCESSOR_TARGETS);edges.push(...found.edges);builtins.push(...found.builtins);witnesses.push(...found.witnesses);
      for(const edge of found.edges)if(edge.kind!=='fixed-directory-anchor')todo.push(edge.to);
    }else if(path.endsWith('.ps1')){
      assert.ok(bytes.length<=262144,'bounded_PowerShell_source');
      const found=await call({action:'parse',relativePath:path,sourceText:bytes.toString('utf8'),expectedSha256:digest});
      assert.equal(found.schema,'forge.h444-er1-powershell-source-ast.v1');assert.equal(found.verified,true);assert.equal(found.relativePath,path);assert.equal(found.sourceSha256,digest);assert.equal(typeof found.toolVersion,'string');psVersions.add(found.toolVersion);assert.ok(Array.isArray(found.dotSources));
      for(const dot of found.dotSources){assert.equal(dot.kind,'literal','computed_PowerShell_dot_source_held');assert.ok(typeof dot.literal==='string'&&dot.literal.startsWith('./'),'reviewed_root_relative_dot_source_required');const to=posix.normalize(dot.literal);checkedPath(to);edges.push({from:path,to,kind:'PowerShell-dot-source'});todo.push(to);}
    }
  }
  const inventory=sortedPrograms([...actual.values()]);
  if(expected)assert.deepEqual(inventory,sortedPrograms(programs),'complete_local_dependency_inventory_required');
  if(programBytes)assert.deepEqual([...programBytes.keys()].sort(),inventory.map(p=>p.path).sort(),'closed_actual_program_map');
  const observation=await call({action:'verifySources',sourceRoot:root,programs:inventory});
  validateConfidentialSourceInventoryObservation(observation,inventory);
  assert.equal(psVersions.size,1,'consistent_actual_PowerShell_AST_version');
  const unique=values=>[...new Map(values.map(v=>[canonical(v),v])).values()].sort((a,b)=>canonical(a).localeCompare(canonical(b)));
  const graph={schema:CONFIDENTIAL_GRAPH_SCHEMA,...(syntheticProfile?{evidenceKind:CONFIDENTIAL_SYNTHETIC_GRAPH_EVIDENCE_KIND}:{}),reviewer:'independent-native-reviewer',verdict:'CLOSED_STATIC_LOCAL_DEPENDENCY_GRAPH',
    scope:'actual-local-source-imports-and-literal-module-resources-only',sourceRoot:'D:/nursery/nursery',
    programClosureSha256:sha(canonical(inventory)),programs:inventory,
    bootstrapProgramPath:'scripts/lib/h444-er1-confidential-worker.mjs',supervisorProgramPath:'scripts/lib/h444-er1-confidential-supervisor.ps1',
    localImportsComplete:true,powerShellDotSourcesComplete:true,dynamicImportsClosed:true,literalModuleResourcesComplete:true,
    edges:unique(edges),nodeBuiltinImports:unique(builtins),dynamicWitnesses:unique(witnesses),
    fixedHelperDispatch:{from:'scripts/lib/h444-er1-confidential-host-identity.mjs',targets:[CONFIDENTIAL_PARSER_HELPER,'scripts/lib/h444-er1-confidential-host-observation.ps1']},
    tools:{node:{version:process.version,sha256:nodeSha256},typescript:{...CONFIDENTIAL_PARSER_TOOL},powerShell:{binarySha256:powerShellBinarySha256,helperPath:CONFIDENTIAL_PARSER_HELPER,helperSha256:helperDigest,version:[...psVersions][0]}},
    WindowsSourceMetadata:{allRegularNoReparseAncestors:true,inventorySha256:observation.sourceInventorySha256},
    authenticInputRead:false,restored:false,certified:false};
  return{graph,programClosureSha256:graph.programClosureSha256,programs:inventory};
}

/** Public offline preparation executes real read-only source parsers and actual
 * Windows metadata checks. It does not prove confidential Job safeguards. */
export async function prepareConfidentialProgramGraph({sourceRoot,parserHelperSha256}){
  return observeGraph({sourceRoot,parserHelperSha256,publicSourcePreparation:true});
}
export async function prepareSyntheticConfidentialProgramGraph({sourceRoot,parserHelperSha256}){
  return observeGraph({sourceRoot,parserHelperSha256,publicSourcePreparation:true,syntheticProfile:true});
}
async function verifyProgramClosure({sourceRoot,programs,programBytes,expectedClosureSha256,graphProof,graphProofBytes,expectedGraphProofSha256,terminationReceipt},syntheticProfile){
  assert.equal(typeof terminationReceipt,'function','actual_Job_drain_handshake_required');
  assert.ok(Buffer.isBuffer(graphProofBytes)&&graphProofBytes.length>0&&graphProofBytes.length<=1024*1024,'bounded_actual_graph_proof_bytes');
  assert.match(expectedGraphProofSha256??'',/^[a-f0-9]{64}$/);assert.equal(sha(graphProofBytes),expectedGraphProofSha256,'reviewed_graph_proof_file_changed');
  const parsed=JSON.parse(graphProofBytes.toString('utf8'));assert.deepEqual(parsed,graphProof,'actual_graph_proof_bytes_required');
  if(syntheticProfile)assert.equal(parsed.evidenceKind,CONFIDENTIAL_SYNTHETIC_GRAPH_EVIDENCE_KIND,'synthetic_source_graph_required');
  else assert.notEqual(parsed.evidenceKind,CONFIDENTIAL_SYNTHETIC_GRAPH_EVIDENCE_KIND,'authentic_source_graph_cannot_use_synthetic_roots');
  const observed=await observeGraph({sourceRoot,programs,programBytes,terminationReceipt,publicSourcePreparation:false,syntheticProfile});
  assert.equal(observed.programClosureSha256,expectedClosureSha256,'actual_program_closure_changed');
  assert.deepEqual(observed.graph,graphProof,'actual_AST_graph_does_not_match_reviewed_proof');
  return{verified:true,...(syntheticProfile?{evidenceKind:CONFIDENTIAL_SYNTHETIC_GRAPH_EVIDENCE_KIND}:{}),programClosureSha256:observed.programClosureSha256,moduleGraphProofSha256:expectedGraphProofSha256,
    actualSourceFiles:observed.programs.length,scope:observed.graph.scope,authenticInputRead:false,certified:false};
}
export async function verifyConfidentialProgramClosure({sourceRoot,programs,programBytes,expectedClosureSha256,graphProof,graphProofBytes,expectedGraphProofSha256,terminationReceipt}){
  return verifyProgramClosure({sourceRoot,programs,programBytes,expectedClosureSha256,graphProof,graphProofBytes,expectedGraphProofSha256,terminationReceipt},false);
}
export async function verifySyntheticConfidentialProgramClosure({sourceRoot,programs,programBytes,expectedClosureSha256,graphProof,graphProofBytes,expectedGraphProofSha256,terminationReceipt}){
  return verifyProgramClosure({sourceRoot,programs,programBytes,expectedClosureSha256,graphProof,graphProofBytes,expectedGraphProofSha256,terminationReceipt},true);
}
