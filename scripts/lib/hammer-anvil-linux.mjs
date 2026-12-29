// Generated B1 only. Called after the unchanged strict-55 gates and fixtures.
import assert from 'node:assert/strict';

const names=['list_hammer_retained_takes','select_hammer_retained_take','adopt_latest_kept_take_for_hammer',
  'read_anvil_operating_allowance','_assert_anvil_operating_allowance'];
function delta(previous,next,stage){
 const before=new Map(previous.entries.map(r=>[r.category+'|'+r.identity,r.sha256]));
 const changed=[];
 for(const r of next.entries){
  const key=r.category+'|'+r.identity,prior=before.get(key);
  before.delete(key);
  if(prior===r.sha256)continue;
  const fn=names.indexOf(r.identity.split('(')[0].replace(/^tongs\./,''));
  const approvedFunction=r.category==='function' && (stage===469?fn>=0&&fn<3:fn>=3);
  const approvedTable=stage===469 && !prior && ['column','constraint','relation','index','type'].includes(r.category)
    && /^tongs\._?hammer_parked_revisions($|[._])/.test(r.identity);
  assert.ok(approvedFunction||approvedTable||(stage===469&&key==='dependency_set|public+tongs'),'unexpected change '+key);
  changed.push({key,previous:prior??null,sha256:r.sha256});
 }
 assert.equal(before.size,0,'removed catalog identities');
 assert.equal(changed.filter(c=>c.key.startsWith('function|')).length,stage===469?3:2);
 return changed;
}

export async function exerciseHammerAnvil({sql,install,migrate,normalCapture,plan,ids,financialSql}){
 const files=[...plan.all],results=[];
 const finance=await sql(financialSql);
 let prior=(await normalCapture('pre-469')).catalog;
 for(const [i,row] of plan.successors.entries()){
  files.push(row);
  await install(files);await migrate();
  assert.deepEqual((await sql('select version from supabase_migrations.schema_migrations order by version;')).split('\n'),files.map(f=>f.version));
  const catalog=(await normalCapture('post-'+row.version)).catalog;
  const changes=delta(prior,catalog,469+i);
  const selected=names.slice(i===0?0:3,i===0?3:5);
  const functions=JSON.parse(await sql(`select json_agg(json_build_array(proname,pg_get_userbyid(proowner),prosecdef,proconfig,
   has_function_privilege('anon',oid,'execute'),has_function_privilege('authenticated',oid,'execute'),
   has_function_privilege('service_role',oid,'execute'),encode(sha256(convert_to(pg_get_functiondef(oid),'UTF8')),'hex')) order by proname)
   from pg_proc where pronamespace='tongs'::regnamespace and proname in ('${selected.join("','")}');`));
  assert.deepEqual(functions.map(f=>f[0]).sort(),selected.sort());
  for(const [name,...fields] of functions){
   assert.deepEqual(fields.slice(0,6),['postgres',true,['search_path=pg_catalog'],false,i===0,
     ['adopt_latest_kept_take_for_hammer','read_anvil_operating_allowance'].includes(name)],name);
  }
  assert.equal(await sql(financialSql),finance,'financial authority unchanged');
  results.push({version:row.version,sha256:row.sha256,count:catalog.objectCount,aggregate:catalog.contractSha256,changes,functions});
  prior=catalog;
 }
 assert.equal(await sql(`select relrowsecurity and relowner='postgres'::regrole and
  not exists(select from unnest(array['anon','authenticated','service_role']) x
   where has_table_privilege(x,oid,'select,insert,update,delete,truncate,references,trigger'))
  from pg_class where oid='tongs.hammer_parked_revisions'::regclass;`),'t');
 await sql(hammerFixture(ids),{label:'real-roles-retained-imports-and-allowance-denials'});
 await sql(settlementFixture(ids),{label:'real-roles-generated-ambiguous-and-journaled-settlement'});
 assert.equal(await sql(financialSql),finance,'fixture rollback');
 return results;
}

function hammerFixture({workspace:w,workpiece:p,actor:u,otherActor:o}){
 return `begin;
 set local statement_timeout='15s';
 set local lock_timeout='2s';
 insert into tongs.hammer_recording_import_requests
 (id,workspace_id,workpiece_id,operation_id,request_fingerprint,state,media_path,original_filename,
 expected_media_hash,expected_media_bytes,expected_media_content_type,verified_media_hash,verified_media_bytes,verified_media_content_type,
 storage_bucket,storage_key,hammer_version,imported_by,committed_at)
 select id,'${w}','${p}',id,h,'committed',path,'fixture.webm',h,500,'video/webm',h,500,'video/webm',
 'forge-workpieces','workpieces/${p}/'||path,'fixture','${u}',now()+i*interval '1 second'
 from (select i,gen_random_uuid() id,repeat(i::text,64) h,'recordings/imports/generated/'||repeat(i::text,64)||'.webm' path from generate_series(1,3)i) s;
 insert into tongs.hammer_workpiece_state(workspace_id,workpiece_id,updated_by,prep_status)
 values('${w}','${p}','${u}','idle') on conflict do nothing;
 set local role authenticated;
 set local request.jwt.claims='{"role":"authenticated","sub":"${o}"}';
 do $test$
 declare a uuid;b uuid; first_id uuid;second_id uuid;r jsonb;
 begin
 if tongs.list_hammer_retained_takes('${w}','${p}') is not null or
  (tongs.select_hammer_retained_take('${w}','${p}',gen_random_uuid(),null,'foreign-op')->>'outcome') is distinct from 'denied' then
   raise exception 'foreign selection'; end if;
 begin
  perform tongs.read_anvil_operating_allowance('${u}','test','development','gpt-4o-mini-transcribe');
  raise exception 'authenticated ASR allowance read';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims','{"role":"authenticated","sub":"${u}"}',true);
 r:=tongs.list_hammer_retained_takes('${w}','${p}');
 if jsonb_array_length(r->'takes') is distinct from 3 then raise exception 'take count'; end if;
 a:=(r#>>'{takes,0,keep_id}')::uuid;b:=(r#>>'{takes,1,keep_id}')::uuid;
 r:=tongs.select_hammer_retained_take('${w}','${p}',a,null,'choose-first');
 first_id:=(r#>>'{canonical_recording,id}')::uuid;
 if first_id is null then raise exception 'first take'; end if;
 begin
  perform tongs.select_hammer_retained_take('${w}','${p}',b,first_id,'rollback-switch');
  raise exception sqlstate 'P0099';
 exception when sqlstate 'P0099' then null;end;
 if (tongs.list_hammer_retained_takes('${w}','${p}')->>'current_id')::uuid is distinct from first_id then raise exception 'switch rollback';end if;
 r:=tongs.select_hammer_retained_take('${w}','${p}',b,first_id,'choose-second');
 second_id:=(r#>>'{canonical_recording,id}')::uuid;
 if second_id is null or second_id=first_id then raise exception 'second take';end if;
 if (tongs.select_hammer_retained_take('${w}','${p}',b,first_id,'choose-second')->>'outcome') is distinct from 'duplicate'
 or (tongs.select_hammer_retained_take('${w}','${p}',a,first_id,'stale-editor')->>'outcome') is distinct from 'conflict' then raise exception 'CAS or replay';end if;
 r:=tongs.select_hammer_retained_take('${w}','${p}',a,second_id,'restore-first');
 if (r#>>'{canonical_recording,id}')::uuid is distinct from first_id then raise exception 'restore';end if;
 if (tongs.adopt_latest_kept_take_for_hammer('${w}','${p}','adopt-newest')->>'outcome') is distinct from 'adopted' then raise exception 'latest';end if;
 end $test$;
 reset role;
 set local role service_role;
 set local request.jwt.claims='{"role":"service_role"}';
 do $test$ begin
 begin
 perform tongs.read_anvil_operating_allowance('${u}','test','development','gpt-4o-mini-transcribe');
 raise exception 'unfunded ASR';
 exception when insufficient_privilege then
 if sqlerrm <> 'approved platform and account Anvil allowances required' then raise; end if;
 end;
 end $test$;
 rollback;`;
}

// Generated identities from this isolated runner only. No real service keys.
function settlementFixture({workspace:w,workpiece:p,actor:u,operator}){
 return `begin;
 set local statement_timeout='20s';
 set local lock_timeout='2s';
 do $test$
 declare platform uuid:=gen_random_uuid();account uuid:=gen_random_uuid();
 begin
 perform set_config('fixture.platform',platform::text,true);
 perform set_config('fixture.account',account::text,true);
 insert into tongs.owner_operating_budgets(id,environment,provider,route,sku,currency,period_start,period_end,created_by)
 select b,'development','openai','anvil.realtime_transcription','gpt-4o-mini-transcribe','USD',now()-interval '1 minute',now()+interval '1 hour','${operator}'
 from unnest(array[platform,account]) b;
 end $test$;
 set local role authenticated;
 set local request.jwt.claims='{"role":"authenticated","sub":"${operator}"}';
 do $test$
 declare b uuid;
 begin
 foreach b in array array[current_setting('fixture.platform')::uuid,current_setting('fixture.account')::uuid] loop
 perform tongs.revise_anvil_operating_allowance(b,'active',52350,
  jsonb_build_object('financial_environment','test','beneficiary_user_id',case when b=current_setting('fixture.account')::uuid then '${u}' end,
   'request_ceiling_micros',52000,'maximum_duration_ms',2000,'maximum_prompt_bytes',0),'generated fixture only');
 end loop;
 end $test$;
 reset role;
 set local role service_role;
 set local request.jwt.claims='{"role":"service_role"}';
 do $test$
 declare platform uuid:=current_setting('fixture.platform')::uuid;account uuid:=current_setting('fixture.account')::uuid;
 op uuid:=gen_random_uuid();attempt uuid:=gen_random_uuid();
 evidence jsonb:=jsonb_build_object('model','gpt-4o-mini-transcribe','operating_user_id','${u}','account_operating_budget_id',account,
  'verified_duration_ms',1000,'verified_prompt_bytes',0,'reservation_contract','anvil-single-block-v1');
 usage_json jsonb:='{"audio_input_tokens":100,"text_input_tokens":0,"output_tokens":10,"provider_reported_usage":true}';
 begin
 perform tongs.read_anvil_operating_allowance('${u}','test','development','gpt-4o-mini-transcribe');
 perform tongs.establish_owner_cost_operation(op,'synthetic-operation-'||op,repeat('a',64),'test','development','anvil','openai_asr_chunk',
  '${w}','${p}',null,null,null,platform,evidence,now());
 perform tongs.authorize_owner_cost_provider_attempt(attempt,op,1,'synthetic-attempt-'||attempt,repeat('c',64),'openai','audio_transcriptions','gpt-4o-mini-transcribe','gpt-4o-mini-transcribe',repeat('d',64),'{}',now());
 perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),attempt,2,'submitted',null,'{}','{}',now());
 begin
  perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),attempt,3,'submission_unknown','synthetic',usage_json,'{}',now());
  begin
   perform tongs.establish_owner_cost_operation(gen_random_uuid(),'synthetic-unknown-blocked',repeat('b',64),'test','development','anvil','openai_asr_chunk',
    '${w}','${p}',null,null,null,platform,evidence,now());
   raise exception 'ambiguous hold released';
  exception when insufficient_privilege then if sqlerrm <> 'Anvil operating allowance exhausted' then raise;end if; end;
  raise exception sqlstate 'P0098';
 exception when sqlstate 'P0098' then null;end;
 perform tongs.append_owner_cost_attempt_event(gen_random_uuid(),attempt,3,'response_captured','synthetic',usage_json,'{"http_status":200}',now());
 begin
  perform tongs.establish_owner_cost_operation(gen_random_uuid(),'synthetic-unjournaled-blocked',repeat('e',64),'test','development','anvil','openai_asr_chunk',
   '${w}','${p}',null,null,null,platform,evidence,now());
  raise exception 'unjournaled hold released';
 exception when insufficient_privilege then if sqlerrm <> 'Anvil operating allowance exhausted' then raise;end if;end;
 perform tongs.record_owner_cost_valuation(gen_random_uuid(),'synthetic-valuation-'||attempt,attempt,'openai_asr',null,
  'usage_calculated',350,'USD','journal_recognized',null,usage_json,'{"reservation_contract":"anvil-single-block-v1"}',now());
 perform tongs.establish_owner_cost_operation(gen_random_uuid(),'synthetic-new-admission',repeat('f',64),'test','development','anvil','openai_asr_chunk',
  '${w}','${p}',null,null,null,platform,evidence,now());
 end $test$;
 rollback;`;
}
