import assert from 'node:assert/strict';
import {readPinned,digest} from './forge-storage-full-tail.mjs';

// The frozen 448 contract remains unchanged. Its enqueue implementation was
// deliberately superseded by the approved publication-authority migration.
export function currentQuenchCiContractSql(root){
 const pinned=readPinned(root);
 const source=pinned.blobs.get('supabase/migrations/20261210060536_quench_publication_execution_authority.sql').toString('utf8');
 const declaration='create or replace function tongs.enqueue_youtube_publication_job(';
 assert.equal(source.split(declaration).length,2);
 const start=source.indexOf('as $$',source.indexOf(declaration))+5;
 const end=source.indexOf('$$;',start);
 assert(start>5&&end>start);
 const body=source.slice(start,end);
 // PostgreSQL's canonical definition framing, with the exact approved body.
 // No observed database hash is promoted into an expected value.
 const definition="CREATE OR REPLACE FUNCTION tongs.enqueue_youtube_publication_job(p_publication_operation_id uuid, p_publication_attempt_id uuid, p_finalized_package_id uuid)\n RETURNS jsonb\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'tongs'\nAS $function$"+body+'$function$\n';
 const enqueueHash=digest(definition);
 return `WITH targets(identity,hash,service_execute) AS (VALUES
 ('tongs.enqueue_youtube_publication_job(uuid,uuid,uuid)','${enqueueHash}',false),
 ('tongs.finalize_quench_destination_package(uuid,uuid,uuid,uuid,uuid,text,integer,text,uuid,jsonb)','f535a58d9c2787b83810ce0d980427f345e45dc31d161553130191a54f89267d',true),
 ('tongs.retry_youtube_publication_stage(uuid,uuid,uuid)','d9cae8b90990d02245a74a2b527134ef03c046712f2dab75852d7229cd0e992f',true)), checked AS (
 SELECT p.oid,p.proowner='postgres'::regrole AND p.prosecdef AND p.prokind='f'
 AND encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')=t.hash
 AND (SELECT array_agg(x::text ORDER BY x::text COLLATE "C") FROM unnest(p.proacl) x)
 = CASE WHEN t.service_execute THEN ARRAY['authenticated=X/postgres','postgres=X/postgres','service_role=X/postgres']::text[]
 ELSE ARRAY['authenticated=X/postgres','postgres=X/postgres']::text[] END
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')
 AND has_function_privilege('service_role',p.oid,'EXECUTE')=t.service_execute
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND NOT has_function_privilege('pg_read_all_data',p.oid,'EXECUTE') AS ok
 FROM targets t LEFT JOIN pg_proc p ON p.oid=to_regprocedure(t.identity))
 SELECT 'forge.quench-current-ci.v1' AS contract_schema,count(oid)=3 AND coalesce(bool_and(coalesce(ok,false)),false) AS storage_contract_ok FROM checked`;
}
