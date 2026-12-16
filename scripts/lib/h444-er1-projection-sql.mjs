// Pure lexical recognition of the exporter's JSON projection INSERT. This does
// not execute SQL, accept a different projection language or certify row values.
import {inventoryAssertions} from './h444-er1-inventory-rejection.mjs';
const assert=inventoryAssertions();

const ident='"[a-z_][a-z0-9_]*"',qualified=ident+'\\.'+ident,columns=ident+'(?:\\s*,\\s*'+ident+')*';
const prefix=new RegExp('^INSERT INTO ('+qualified+') \\(('+columns+')\\) OVERRIDING SYSTEM VALUE SELECT ('+columns+') FROM jsonb_populate_record\\(NULL::('+qualified+'),\'', 'i');
const legacy=new RegExp('^INSERT INTO ('+qualified+') \\(('+columns+')\\) OVERRIDING SYSTEM VALUE SELECT ('+columns+') FROM jsonb_populate_record\\(NULL::('+qualified+'),\'((?:[^\']|\'\')*)\'::jsonb\\);$','i');
const unquote=value=>value.trim().replaceAll('"','');

/** Optional, same-statement diagnostic only. The caller must account each
 * original logical statement at most once and stop after the first reproduced
 * RangeError. No match/capture, source value or exception detail is returned;
 * unexpected exceptions remain fatal to the caller's fail-closed inspection. */
export function probeLegacyProjectionInsert(sql){
  assert.equal(typeof sql,'string','projection_SQL_text_required');
  assert.ok(sql.length<=128*1024*1024&&Buffer.byteLength(sql)<=128*1024*1024,'bounded_projection_SQL_text');
  try{legacy.exec(sql);return 'NO_RANGE_ERROR_OBSERVED';}
  catch(error){if(error instanceof RangeError)return 'RANGE_ERROR_REPRODUCED';throw error;}
  finally{/^$/.test('');}
}

/** Return null for unsupported forms, preserving the caller's explicit HOLD.
 * Scan the potentially large SQL string literal linearly: the former repeated
 * regex alternative exhausted V8's stack on a legal 16MiB exported JSON row.
 * Equality checks intentionally retain the original quoted-table and raw
 * column-list comparisons rather than normalizing a mismatched statement. */
export function parseH444ProjectionInsert(sql){
  assert.equal(typeof sql,'string','projection_SQL_text_required');
  assert.ok(sql.length<=128*1024*1024&&Buffer.byteLength(sql)<=128*1024*1024,'bounded_projection_SQL_text');
  const match=prefix.exec(sql);
  if(!match||match[1]!==match[4]||match[2]!==match[3])return null;
  const start=match[0].length;
  for(let cursor=start;cursor<sql.length;cursor++){
    if(sql.charCodeAt(cursor)!==39)continue;
    if(sql.charCodeAt(cursor+1)===39){cursor++;continue;}
    if(!/^::jsonb\);$/i.test(sql.slice(cursor+1)))return null;
    return{table:unquote(match[1]),columns:match[2].split(',').map(unquote),rawJson:sql.slice(start,cursor).replaceAll("''","'")};
  }
  return null;
}
