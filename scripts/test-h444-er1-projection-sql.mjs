import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseH444ProjectionInsert,probeLegacyProjectionInsert} from './lib/h444-er1-projection-sql.mjs';
import {inventoryAuthenticatedBundle} from './lib/h444-er1-accepted-inspector.mjs';
import {extractExpandedRecoveryDependencies,measureExpandedContainerFraming,splitExpandedDependencySql,stripDependencySqlPrefix} from './lib/h444-er1-expanded-dependency-extractor.mjs';
import {encodeRecoveryInventory,decodeRecoveryInventory,buildRecoverySourceFieldCoverage} from './lib/h444-er1-inventory-encoding.mjs';
import {buildExpandedDependencyFixture,buildLargeProjectionDependencyFixture,syntheticProjectionInsert,verifySyntheticSuppliedCommitments} from './fixtures/h444-er1-expanded-dependency.mjs';
import {sealSyntheticCryptoBundle} from './fixtures/h444-er1-inspection-request.mjs';
import {inventoryRejectionCode} from './lib/h444-er1-inventory-rejection.mjs';

const sha256=value=>createHash('sha256').update(value).digest('hex');
// Frozen original grammar, used only on disposable generated values. Keeping
// this independent oracle prevents an input-language expansion in the fix.
const ident='"[a-z_][a-z0-9_]*"',qualified=ident+'\\.'+ident,columns=ident+'(?:\\s*,\\s*'+ident+')*';
const legacy=new RegExp('^INSERT INTO ('+qualified+') \\(('+columns+')\\) OVERRIDING SYSTEM VALUE SELECT ('+columns+') FROM jsonb_populate_record\\(NULL::('+qualified+'),\'((?:[^\']|\'\')*)\'::jsonb\\);$','i');
function legacyParse(sql){const m=legacy.exec(sql);if(!m||m[1]!==m[4]||m[2]!==m[3])return null;return{table:m[1].replaceAll('"',''),columns:m[2].split(',').map(c=>c.trim().replaceAll('"','')),rawJson:m[5].replaceAll("''","'")};}
function clear(bundle){for(const value of [...bundle.files.values(),...bundle.auxiliary.values(),bundle.sourceObservationBytes])value.fill(0);}

test('linear projection recognition matches original grammar and exact raw equality on exporter-shaped rows',()=>{
  const bundle=buildExpandedDependencyFixture({sha256});
  try{
    const valid=syntheticProjectionInsert('tongs.example',['id','payload'],{id:'synthetic',payload:"O'Brien; \\ quoted \" text\nλ"}).trim();
    const corpus=[valid,valid.toLowerCase(),valid.replaceAll('", "','","'),valid+'\n',
      valid.replace('OVERRIDING SYSTEM VALUE','OVERRIDING  SYSTEM VALUE'),
      valid.replace('NULL::"tongs"."example"','NULL::"tongs"."different"'),
      valid.replace('SELECT "id", "payload"','SELECT "id","payload"'),
      valid.replace('::jsonb);','::text);'),valid+' SELECT 1;',valid.slice(0,-1),
      'COPY "tongs"."example" FROM stdin;',
      syntheticProjectionInsert('tongs.example',['id','payload'],{},JSON.stringify({id:'synthetic',payload:"'' doubled O'Brien"},null,2)).trim()];
    for(const artifact of ['data.sql','supabase-migrations-data.sql'])for(const raw of splitExpandedDependencySql(bundle.files.get(artifact)))corpus.push(stripDependencySqlPrefix(raw));
    for(const sql of corpus)assert.deepEqual(parseH444ProjectionInsert(sql),legacyParse(sql));
  }finally{clear(bundle);}
});

test('legal 16MiB JSON projection reproduces the original regex stack failure and parses linearly',()=>{
  const row={version:'synthetic-large-migration',statements:['a'.repeat(16*1024*1024)]};
  const sql=syntheticProjectionInsert('supabase_migrations.schema_migrations',['version','statements'],row).trim();
  assert.throws(()=>legacyParse(sql),RangeError);
  assert.equal(probeLegacyProjectionInsert(sql),'RANGE_ERROR_REPRODUCED');
  const parsed=parseH444ProjectionInsert(sql);assert.ok(parsed);
  assert.equal(parsed.table,'supabase_migrations.schema_migrations');assert.deepEqual(parsed.columns,['version','statements']);
  assert.equal(sha256(parsed.rawJson),sha256(JSON.stringify(row)));assert.deepEqual(JSON.parse(parsed.rawJson),row);
});

test('legacy diagnostic exposes only its fixed result and rethrows unexpected errors',()=>{
  const sql=syntheticProjectionInsert('tongs.example',['id'],{id:'synthetic-small'}).trim();
  assert.equal(probeLegacyProjectionInsert(sql),'NO_RANGE_ERROR_OBSERVED');
  assert.equal(probeLegacyProjectionInsert('UNSUPPORTED SYNTHETIC SQL'),'NO_RANGE_ERROR_OBSERVED');
  assert.throws(()=>probeLegacyProjectionInsert(null),/projection_SQL_text_required/);
  const original=RegExp.prototype.exec,error=new TypeError('synthetic unexpected error must not become success');
  try{
    RegExp.prototype.exec=function(value){if(this.source===legacy.source)throw error;return original.call(this,value);};
    assert.throws(()=>probeLegacyProjectionInsert(sql),observed=>observed===error);
  }finally{RegExp.prototype.exec=original;}
});

test('large quote-rich and escaped JSON projection preserves the original source value',()=>{
  const row={id:'synthetic-quote-boundary',payload:("O'Brien; /*literal*/ \\ \"\n").repeat(300000)};
  const sql=syntheticProjectionInsert('tongs.example',['id','payload'],row).trim();
  const parsed=parseH444ProjectionInsert(sql);assert.ok(parsed);assert.deepEqual(JSON.parse(parsed.rawJson),row);
  assert.equal(sha256(parsed.rawJson),sha256(JSON.stringify(row)));
});

test('native inventory corruption reaches the exact expanded artifact receipt hash rejection',()=>{
  const bundle=sealSyntheticCryptoBundle(buildExpandedDependencyFixture({sha256}));
  try{
    bundle.files.get('schema.sql').fill(0);
    const baseInventory=inventoryAuthenticatedBundle(bundle);
    assert.throws(()=>extractExpandedRecoveryDependencies(bundle,{sha256,baseInventory,
      evidenceKind:'synthetic-offline',representation:'lossless-deflate-v1'}),error=>
      inventoryRejectionCode(error,'EXPANDED_EXTRACTION')==='EXPANDED_EXTRACTION_ARTIFACT_RECEIPT_HASH');
  }finally{clear(bundle);}
});

test('whole inventory pipeline retains all44 supplied synthetic commitments for a packed input above recorded acquisition size',()=>{
  const bundle=buildLargeProjectionDependencyFixture({sha256});let encoded;
  try{
    const rows=[0,1].map(i=>({version:'synthetic-large-history-'+i,statements:['-- generated retained migration body\n'+String(i).repeat(16*1024*1024)]}));
    const framing=measureExpandedContainerFraming(bundle,{sha256});assert.ok(framing.packedBytes>=77146614);assert.ok(framing.logicalArtifactBytes<=128*1024*1024);
    assert.equal(bundle.auxiliary.size,478);
    const base=inventoryAuthenticatedBundle(bundle);
    const expanded=extractExpandedRecoveryDependencies(bundle,{sha256,baseInventory:base,representation:'lossless-deflate-v1'});
    encoded=encodeRecoveryInventory(expanded);assert.ok(encoded.length<=32*1024*1024);
    const decoded=decodeRecoveryInventory(encoded);assert.deepEqual(decoded.sourceFieldCoverage,buildRecoverySourceFieldCoverage(decoded));
    assert.deepEqual(verifySyntheticSuppliedCommitments(decoded,{sha256}),{groups:8,fields:44,verified:true});
    const history=decoded.projectionRows.find(p=>p.name==='supabase_migrations.schema_migrations');assert.equal(history.rowsParsed,2);
    assert.deepEqual(history.rowCommitments.map(r=>r.rawJsonSha256),rows.map(row=>sha256(JSON.stringify(row))));
    assert.equal(decoded.storage.bodyCount,475);assert.equal(decoded.storage.bodyBytes,447475);
    for(const key of ['complete','restored','certified','executionAuthorized'])assert.equal(decoded[key],false);
    for(const hold of base.holds)assert.ok(decoded.holds.includes(hold));
    console.log(JSON.stringify({schema:'forge.h444-er1-synthetic-large-projection-metrics.v1',syntheticOnly:true,packedBytes:framing.packedBytes,logicalArtifactBytes:framing.logicalArtifactBytes,auxiliaryMembers:478,encodedBytes:encoded.length,suppliedGroups:8,suppliedFields:44,authenticInputRead:false,certified:false}));
  }finally{encoded?.fill(0);clear(bundle);}
});
