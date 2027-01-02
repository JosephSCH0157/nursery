// Targeted B1 + shared tail. No external endpoints or credential inputs.
import {deriveNativeInactiveRouteInsert,NATIVE_INACTIVE_ROUTE_SOURCE} from './lib/h444-er1-native-inactive-route-fixture.mjs';
import {testStoredRepair} from './lib/hammer-delivery-media.mjs';
import {surfaces as expectedSurfaces,hostedSurfaces,longFormSurface} from './lib/hammer-delivery-gate.mjs';
import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {nativeAuthMigrationScript} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {buildFiniteSyntheticCapacitySeed,buildSyntheticNativeIdentitySeed} from './lib/h444-er1-native-execution.mjs';
import {databaseContainerArgs,verifyDatabaseContainer,databaseSha,databaseJwt,
  DATABASE_CATALOG_ROLE_COMMITMENTS_SQL,nativeGeneratedNormalCatalogCapture,
  DATABASE_RESTRICT_DEFAULTS_SQL,DATABASE_INSTALL_FILES,DATABASE_NORMAL_CLI,
  DATABASE_TOOL_CHUNK_WRITER,publicDatabaseToolChunks,verifyPublicDatabaseCli} from './lib/production-certification-database.mjs';

const run=(cmd,args,input)=>execFileSync(cmd,args,{input,timeout:150000,maxBuffer:16<<20,stdio:['pipe','pipe','pipe']});
const git=(...args)=>run('git',args).toString().trim();
const predecessor='79b309d0d1a2cd43b1532ce17597c0544c3d777f';
const provider=process.argv[2]==='--long-form' && process.argv[3]==='--provider';
const candidateSha=git('rev-parse','HEAD');
function requireReviewedTree(){
 const paths=['scripts/test-visual-groups-linux.mjs','supabase/migrations','scripts/lib'];
 if(process.argv[2]==='--long-form')paths.push('scripts/hammer-long-form-fixture.mjs','packages/tongs/src/server/hammer-resume.ts','docs/database/proposals/20270101200200_hammer_long_form_authority.sql');
 if(provider)paths.push('docs/database/proposals/20270101200200_tongs_media_authority.sql','scripts/tongs-provider-fixture.mjs','scripts/test-forge-r2.mjs','packages/tongs/src/server/media-r2.mjs','packages/tongs/src/server/media-cloud.ts','packages/tongs/src/server/media-checkpoint.ts','packages/tongs/src/server/media-transfer.ts');
 assert.equal(git('status','--porcelain','--',...paths),'','Commit certification inputs before running');
 assert.equal(candidateSha,git('rev-parse','HEAD'));
}
requireReviewedTree();
run(process.execPath,['scripts/verify-frozen-git-evidence.mjs','--scope','all','--require-exact-worktree-bytes']);
const name='20270101064809_hearth_visual_group_decisions.sql';
const dir='supabase/migrations/';
const repairName='20270101113000_tongs_missing_asset_metadata.sql';
const raw=readFileSync(dir+repairName);
const repair={name:repairName,base64:raw.toString('base64'),sha256:databaseSha(raw)};
assert.equal(repair.sha256,'e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3');
assert.equal(repair.sha256,databaseSha(run('git',['show','HEAD:'+dir+repairName])));
const b1='database/canonical-baseline-v1/supabase/';
const base='20261021020814_canonical_baseline_v1.sql';
assert.equal(git('rev-parse',predecessor+':supabase/migrations'),'984818f8f55e45f5cb99a153cc2f7585576fe67c');
const names=git('ls-tree','--name-only',predecessor+':supabase/migrations').split(/\r?\n/).filter(n=>n.endsWith('.sql'));
const successorName='20270101200200_hammer_long_form_authority.sql';
const promoted=process.argv[2]==='--long-form' && readdirSync(dir).includes(successorName);
assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.sql')).sort(),[...names,name,repairName,...(promoted?[successorName]:[])]);
const files=[base,...names.filter(n=>n>='20261022000000'),name].map(n=>{
 const bytes=n===name?readFileSync(dir+n):
 run('git',['show',predecessor+':'+(n===base?b1+'migrations/':dir)+n]);
 return {name:n,base64:bytes.toString('base64'),sha256:databaseSha(bytes)};
});
assert.equal(files.length,63);
assert.equal(files.at(-1).sha256,'52903cf267651137d95605bfdfb9e7b6f6212e7ab7bfa06d0a5ee8907dd428a5');
assert.equal(files.at(-2).sha256,'add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae');
assert.equal(files.at(-3).sha256,'6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f');
assert.equal(files.at(-4).sha256,'86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b');
assert.equal(files.at(-5).sha256,'5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22');
assert.equal(files.at(-6).sha256,'79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8');
assert.equal(files.at(-1).sha256,databaseSha(run('git',['show','HEAD:'+dir+name])));
const config=run('git',['show',predecessor+':'+b1+'config.toml']).toString().replace(/^port = 55322$/m,'port = 5432');
const cli=verifyPublicDatabaseCli(process.cwd());
const docker=(args,input)=>run('docker',args,input).toString().trim();
assert.equal(docker(['info','--format','{{.OSType}}']),'linux');
assert.match(docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']),/^(npipe:|unix:)/);
assert.ok(!process.env.DOCKER_HOST);
console.log('baseline-v1',name,files.at(-1).sha256);
const capture=sql=>nativeGeneratedNormalCatalogCapture(JSON.parse(Buffer.from(
 sql("set statement_timeout='100s';"+DATABASE_CATALOG_ROLE_COMMITMENTS_SQL).replaceAll('\n',''),'base64'))).catalog;
const proof={source:candidateSha,predecessor,migration:files.at(-1).sha256,lanes:[]};
async function testRepairs({sql,pg,access,actor,otherActor,workspace,episode}) {
  const service="begin;set local role service_role;set local request.jwt.claims='{\"role\":\"service_role\"}';";
  const asService=stmt=>sql(service+stmt+';commit;');
  const denied=(stmt,pattern)=>assert.throws(()=>asService(stmt),e=>pattern.test(String(e.stderr)));
  const quote=value=>"'"+JSON.stringify(value)+"'::jsonb";
  const fixture=(image,width=null,duration=false,excluded=false)=>{
    const id=randomUUID(), kind=excluded?'thumbnail_image':image?'image_map_candidate_image':'broll_candidate_video';
    const path='media/'+id, key=workspace+'/'+episode+'/'+path, mime=image?'image/png':'video/mp4';
    const meta=duration?{other:true,duration_ms:null}:{other:true};
    sql(`insert into tongs.assets(id,workspace_id,workpiece_id,path,mime_type,bytes,storage_key,provider,created_by,
      asset_kind,ready_at,metadata_json,width,content_hash)
      values('${id}','${workspace}','${episode}','${path}','${mime}',128,'${key}','creator_upload','${actor}',
        '${kind}',now(),${quote(meta)},${width},repeat('f',64));`);
    const identity={workspace_id:workspace,workpiece_id:episode,id,asset_kind:kind,storage_bucket:'forge-workpieces',
      storage_key:key,path,mime_type:mime,bytes:128,content_hash:'f'.repeat(64)};
    const original={width,height:null,duration_ms:null,has_duration:duration};
    const measured=image?{width:1536,height:1024}:{duration_ms:7168};
    const call=({op=randomUUID(),user=actor,scope=workspace,asset={},before={},data=measured}={})=>
      `select tongs.repair_missing_asset_metadata('${op}','${user}','${scope}','${episode}','${id}',
        ${quote({...identity,...asset})},${quote({...original,...before})},${quote(data)})`;
    return {id,call};
  };
  assert.equal(sql("select relrowsecurity from pg_class where oid='tongs.asset_metadata_repairs'::regclass"),'t');
  for(const role of ['anon','authenticated','service_role']){
    assert.equal(sql(`select has_table_privilege('${role}','tongs.asset_metadata_repairs','select,insert,update,delete,truncate')`),'f');
    assert.equal(sql(`select has_function_privilege('${role}','tongs.repair_missing_asset_metadata(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb)','execute')`),role==='service_role'?'t':'f');
  }
  const {call,id}=fixture(true,1536),op=randomUUID();
  assert.throws(()=>access(actor,call()),e=>/permission denied/.test(String(e.stderr)));
  denied(fixture(true,null,false,true).call(),/evidence mismatch/);
  denied(call({user:otherActor}),/Editor required/);
  denied(call({user:randomUUID()}),/admission required/);
  denied(call({scope:randomUUID()}),/Editor required/);
  for(const asset of [{bytes:127},{content_hash:'0'.repeat(64)},{path:'bad'},{storage_key:'bad'},{storage_bucket:'bad'},
    {asset_kind:'thumbnail_image'},{workpiece_id:randomUUID()}])denied(call({asset}),/evidence mismatch/);
  denied(call({data:{width:10,height:1024}}),/Invalid image/);
  denied(call({before:{width:null}}),/Stale/);
  assert.equal(asService(call({op})),op);
  assert.equal(asService(call({op})),op);
  denied(call({op,data:{width:1536,height:999}}),/operation conflict/);
  denied(call(),/Stale/);
  assert.equal(sql(`select width||'x'||height from tongs.assets where id='${id}'`),'1536x1024');
  for(const duration of [false,true]){
    const v=fixture(false,null,duration);
    denied(v.call({data:{duration_ms:0}}),/Invalid duration/);
    asService(v.call());
    assert.deepEqual(JSON.parse(sql(`select metadata_json from tongs.assets where id='${v.id}'`)),{other:true,duration_ms:7168});
  }
  const race=fixture(true);
  const compete=()=>new Promise((resolve,reject)=>{
    const child=execFile('docker',pg(),(err,out,stderr)=>err&&!/Stale asset/.test(stderr)?reject(Error(stderr)):resolve(!err));
    child.stdin.end(service+race.call()+';select pg_sleep(0.35);commit;');
  });
  assert.deepEqual((await Promise.all([compete(),compete()])).sort(),[false,true]);
  assert.equal(sql('select count(*) from tongs.asset_metadata_repairs'),'4');
}

// Disposable Linux database only. Wait for server-observed lock dependencies,
// never infer a race from elapsed time or a particular client start order.
async function testDecisionLocks({sql,pg,actor,otherActor,workspace,episode,call,basis,approved,reject}){
  const member="workspace_id='"+workspace+"' and user_id='"+otherActor+"'";
  const role=value=>"update tongs.workspace_members set role='"+value+"' where "+member;
  const event=kind=>`insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,reason,actor_id)
    select user_id,event_revision+1,gen_random_uuid(),'${kind}','legacy',user_id,'synthetic contention','${actor}'
    from tongs.account_admissions where user_id='${otherActor}'`;
  const proposal=()=>call(basis,randomUUID(),"'"+approved+"'","declined");
  const asEditor=stmt=>"set local role authenticated;set local request.jwt.claims='"+JSON.stringify({sub:otherActor,role:'authenticated'})+"';"+stmt+";";
  const session=()=>{
    const name='decision-'+randomUUID();
    let child,ended=false;
    const done=new Promise(resolve=>{
      child=execFile('docker',pg(),{timeout:60000},(err,out,stderr)=>{ended=true;resolve({err,out,stderr});});
    });
    child.stdin.on('error',err=>{if(err.code!=='EPIPE')throw err});
    let prefix="set application_name='"+name+"';set statement_timeout='35s';begin;";
    const request=s=>{const text=prefix+s+';\n';prefix='';return text};
    // Signal completion on the server after the final statement. The last
    // query text may be truncated or just an empty psql terminator.
    let observed=name;
    return {done,send:s=>{
        observed=name+'-ready';
        child.stdin.write(request(s+";set local application_name='"+observed+"'"));
      },end:s=>{if(child.stdin.writable)child.stdin.end(request(s))},
      async until(condition){
        for(let i=0;i<80&&!ended;i++){
          if(sql("select exists(select 1 from pg_stat_activity where application_name='"+observed+"' and "+condition+")")==='t')return;
          await wait(60);
        }
        throw Error(ended?(await done).stderr:'decision lock condition not reached: '+condition);
      }};
  };
  const idle="state='idle in transaction'";
  const queued="wait_event_type='Lock' and wait_event='advisory' and cardinality(pg_blocking_pids(pid))>0";
  const ok=async s=>{const r=await s.done;assert.equal(r.err,null,r.stderr);return r.out.trim()};
  const count=()=>sql("select count(*) from tongs.visual_group_decisions where workpiece_id='"+episode+"'");
  sql(role('editor'));
  for(const [change,restore] of [
    [role('viewer'),role('editor')],
    ['delete from tongs.workspace_members where '+member,
      `insert into tongs.workspace_members(workspace_id,user_id,role,created_by) values ('${workspace}','${otherActor}','editor','${actor}')`],
    [event('revoke'),event('restore')]
  ]){
    const holder=session(),writer=session();
    try{
      holder.send("select pg_advisory_xact_lock(hashtextextended('"+episode+"',476));"+change);
      await holder.until(idle);
      writer.end(asEditor(proposal())+'commit');
      await writer.until(queued);
      holder.end('commit');await ok(holder);
      const result=await writer.done;
      assert.ok(result.err);assert.match(result.stderr,/Editor required/);
      assert.equal(count(),'1');
      sql(restore);
    }finally{holder.end('rollback');writer.end('rollback');await Promise.all([holder.done,writer.done]);}
  }
  // A writer holding the authority row causes a fail-closed busy response.
  const busy=session();
  try{
    busy.send(role('viewer'));await busy.until(idle);
    reject(otherActor,proposal(),/Visual group busy/);
    assert.equal(count(),'1');
  }finally{busy.end('rollback');await ok(busy);}
  // Conversely, after a successful decision, authority cannot change until
  // transaction end. Roll back the synthetic decision to retain fixture state.
  const active=session();
  try{
    active.send(asEditor(proposal()));await active.until(idle);
    for(const target of ['workspace_members where '+member,"workspaces where id='"+workspace+"'",
      "account_admissions where user_id='"+otherActor+"'","workpiece_script_approval_sequences where workpiece_id='"+episode+"'"]){
      assert.throws(()=>sql("select 1 from tongs."+target+" for no key update nowait"),e=>/could not obtain lock/.test(String(e.stderr)));
    }
  }finally{active.end('rollback');assert.match(await ok(active),/^[a-f0-9-]{36}$/);}
  assert.equal(count(),'1');
  const first=session(),second=session();
  try{
    first.send(asEditor(proposal()));await first.until(idle);
    second.end(asEditor(proposal())+'commit');await second.until(queued);
    first.end('commit');assert.match(await ok(first),/^[a-f0-9-]{36}$/);
    const outcome=await second.done;assert.ok(outcome.err);assert.match(outcome.stderr,/Visual group changed/);
    assert.equal(count(),'2');
  }finally{first.end('rollback');second.end('rollback');await Promise.all([first.done,second.done]);}
  sql(role('viewer'));
  reject(otherActor,proposal(),/Editor required/);
}

let agreed,agreedInstalled;
lanes: for(const lane of ['permissive','restrictive']){
 const operationId=randomUUID(),owned=[];
 let db;
 function create(kind){
  const opts={kind,operationId,lane,candidateSha,anchorId:db};
  const id=docker(databaseContainerArgs(opts));
  assert.match(id,/^[a-f0-9]{64}$/);
  const verify=()=>verifyDatabaseContainer(JSON.parse(docker(['inspect',id]))[0],{...opts,id});
  verify(); owned.unshift({verify,id}); docker(['start',id]);return id;
 }
 const exec=(id,args,input)=>docker(['exec','-i',id,...args],input);
 const pg=(user='postgres')=>['exec','-i',db,'psql','-XqAt','--no-password','-v','ON_ERROR_STOP=1','-U',user,'-d','postgres'];
 const sql=(s,user)=>docker(pg(user),s);
 async function ready(check){
  for(let i=0;i<120;i++){try{check();return;}catch{await wait(500);}}
  throw Error('isolated bootstrap timeout');
 }
 const password=randomBytes(32).toString('hex'),secret=randomBytes(32).toString('hex');
 try{
  db=create('db');
  assert.equal(exec(db,['ls','/sys/class/net']),'lo');
  exec(db,['touch','/tmp/forge-generated-isolation-approved']);
  await ready(()=>exec(db,['test','-f','/tmp/forge-generated-provider-ready']));
  assert.equal(sql("select current_setting('cron.launch_active_jobs');",'supabase_admin'),'off');
  sql(['supabase_storage_admin','postgres','supabase_auth_admin'].map(r=>"alter role "+r+" password '"+password+"';").join(''),'supabase_admin');
  exec(create('auth'),['sh','-s'],nativeAuthMigrationScript({password,secret}));
  const storage=create('storage'),runner=create('runner');
  const settings={DATABASE_URL:'postgresql://supabase_storage_admin:'+password+'@127.0.0.1:5432/postgres',AUTH_JWT_SECRET:secret,
   ANON_KEY:databaseJwt(secret,'anon'),SERVICE_KEY:databaseJwt(secret,'service_role'),STORAGE_BACKEND:'file',FILE_STORAGE_BACKEND_PATH:'/data',
   TENANT_ID:'forge-generated-'+operationId,GLOBAL_S3_BUCKET:'forge-generated',REGION:'local',STORAGE_S3_REGION:'local',
   FILE_SIZE_LIMIT:'33554432',ENABLE_IMAGE_TRANSFORMATION:'false',S3_PROTOCOL_ENABLED:'false',DB_INSTALL_ROLES:'false',LOG_LEVEL:'fatal'};
  exec(storage,['sh','-c','umask 077; cat >/tmp/start.part; mv /tmp/start.part /tmp/forge-generated-storage-start'],
    Object.entries(settings).map(([k,v])=>"export "+k+"='"+v+"'").join('\n')+'\ncd /app\nexec node dist/start/server.js\n');
  const js=(code,data)=>exec(runner,['node','-e',code],JSON.stringify(data));
  await ready(()=>js("fetch('http://127.0.0.1:5000/status').then(r=>process.exit(r.ok?0:1))",{}));
  for(const chunk of publicDatabaseToolChunks(readFileSync(cli.path)))js(DATABASE_TOOL_CHUNK_WRITER,chunk);
  exec(runner,['tar','-xzf','/tools/supabase.tar.gz','-C','/tools','supabase']);
  assert.equal(exec(runner,['/tools/supabase','--version']),'2.84.2');
  if(lane==='restrictive')sql(DATABASE_RESTRICT_DEFAULTS_SQL,'supabase_admin');
  js(DATABASE_INSTALL_FILES,{config,files:files.filter(f=>f.name.slice(0,14)<='20261104071802')});
  js(DATABASE_NORMAL_CLI,{password});
  assert.match(sql('select row_to_json(x) from forge_meta.database_lineage x'),/baseline-v1/);
  sql('begin;'+deriveNativeInactiveRouteInsert(run('git',['show',predecessor+':'+NATIVE_INACTIVE_ROUTE_SOURCE.path]))+'commit;');
  sql("set forge.provider_alignment_fixture='disposable-baseline-v1';\n"+run('git',['show',predecessor+':supabase/tests/fixtures/canonical_luna_provider_alignment_authority.sql']));
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(0,-1)});
  js(DATABASE_NORMAL_CLI,{password});
  const versions=()=>sql('select version from supabase_migrations.schema_migrations order by version').split('\n');
  assert.deepEqual(versions(),files.slice(0,-1).map(f=>f.name.slice(0,14)));

  const surface=()=>sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/anvil-472-surface.sql','utf8'));
  const pre=surface();assert.equal(pre,'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825');
  // Exercise actual restrictive policies in the disposable database only.
  const query="set search_path=pg_catalog;"+readFileSync('scripts/lib/henry-473-surface.sql','utf8');
  const activate=['henry_events','henry_message_state','henry_user_preferences'].map(rel=>
    'create policy forge_account_admission_required_v1 on tongs.'+rel+
    ' as restrictive for all to authenticated using (tongs.current_request_is_admitted()) with check (tongs.current_request_is_admitted());').join('\n');

  sql(activate);
  const before=capture(sql);
  assert.equal(before.objectCount,17453);
  assert.equal(before.contractSha256,'f09b03f8e4b97056e4fce59ae871eaeb7b235b42f45443f5bcbe4387f9ccc488');
  const henrySurface='259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d';
  const inspect=n=>sql(readFileSync('scripts/lib/henry-474-'+n+'.sql','utf8'));
  assert.equal(sql(query),henrySurface);
  assert.equal(inspect('post'),'1');
  const inspectHammer = name => sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/hammer-475-'+name+'.sql','utf8'));
  assert.equal(inspectHammer('predecessor'),'1');
  assert.equal(inspectHammer('surface'),'475');
  const observe=stage=>{
    assert.equal(inspectHammer('surface'),'475');
    assert.equal(inspectHammer('predecessor'),'1');
    const result=inspectHammerDelivery('surface');
    assert.equal(result,expectedSurfaces[stage-475]);
    {
      const raw=readFileSync('scripts/lib/hammer-delivery-surface.sql','utf8');
      const hosted='d22ca2539c5f6f12a0fb8b3d80b093fdb38a7344fbd19c4fbdd10eca888f0aac';
      const variants=['tongs.has_workspace_role(uuid,text[])','tongs.has_workspace_role(uuid,text)'].map(fn=>{
        const query=raw.replace('pg_get_functiondef(p.oid)',"case when p.oid='"+fn+"'::regprocedure then replace(pg_get_functiondef(p.oid),p.prosrc,replace(p.prosrc,chr(10),chr(13)||chr(10))) else pg_get_functiondef(p.oid) end");
        return [fn,sql('set search_path=pg_catalog;'+query)];
      });
      assert.equal(variants[0][1],hostedSurfaces[stage-475]);
      assert.notEqual(variants[1][1],hostedSurfaces[stage-475]);
      console.log('Historical overload',stage,variants[0][1]);
      if(stage===475)assert.equal(variants.filter(v=>v[1]===hosted).length,1);
    }
    console.log('DELIVERY',stage,result);
    return result;
  };
  const inspectHammerDelivery=key=>sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/hammer-delivery-'+key+'.sql','utf8'));
  const extra=readFileSync('scripts/lib/hammer-delivery-extra.sql','utf8').trim().split(/\r?\n/);
  const protectedData=stage=>sql("set search_path=pg_catalog;"+readFileSync('scripts/lib/hammer-475-protected.sql','utf8')
    .replace(/\)\s*select encode\(sha256\(convert_to\(coalesce\(string_agg/,m=>extra.slice(0,stage===476?-1:undefined).join('\n')+'\n'+m));
  const surfaces=[observe(475)];
  const before476=protectedData(476);
  const snapshot=inspectHammer('protected');
  js(DATABASE_INSTALL_FILES,{config,files:files.slice(-1)});
  js(DATABASE_NORMAL_CLI,{password});
  assert.deepEqual(versions(),files.map(f=>f.name.slice(0,14)));
  const after=capture(sql);
  surfaces.push(observe(476));
  assert.equal(protectedData(476),before476);
  assert.equal(sql("select count(*) from tongs.visual_group_decisions"),"0");
  assert.equal(inspectHammer('protected'),snapshot);
  assert.equal(surface(),pre);
  assert.equal(sql(query),henrySurface);
  const prior=new Map(before.entries.map(r=>[r.category+'|'+r.identity,r.sha256]));
  const changes=after.entries.filter(r=>{
    const key=r.category+'|'+r.identity;
    if(!prior.has(key)) return true;
    if(key==='dependency_set|public+tongs'){
      assert.equal(prior.get(key),'da3834e06f20c7fbaa8d2bc8eddd60e8919efb81850dc41d153284a032959fd3');
      assert.equal(r.sha256,'27f29a7d8ff28c152e934061763bbb973b82a2f865885dc9d123e89b6964dcaa');
    }else assert.equal(prior.get(key),r.sha256,key);
    prior.delete(key);return false;
  });
  assert.equal(prior.size,0);
  const delta=databaseSha(JSON.stringify(changes));
  assert.equal(after.objectCount,17479);
  assert.equal(after.contractSha256,'23e2630473e78b8841ef79a3b1efd64b55b63b70b6115986db28b20c0a9ab617');
  assert.equal(delta,'3a4ac6c6eab2e17da0c23f81c8cb47fc71a086a14e4d3f83655d367d81cb2518');
  assert.ok(changes.length && changes.every(r=>r.identity.includes('visual_group')));
  if(agreed)assert.deepEqual(agreed,after.entries);
  agreed=after.entries;
  const fixtureId=randomUUID(),seed=buildSyntheticNativeIdentitySeed(fixtureId);
  const {actor,otherActor,workspace}=seed.ids;
  const episode=randomUUID(),approval=randomUUID(),map=randomUUID();
  const access=(id,statement,rollback=false)=>sql("begin;set local role authenticated;set local request.jwt.claims='"+JSON.stringify({sub:id,role:'authenticated'})+"';"+statement+(rollback?";rollback;":";commit;"));
  const ctx="tongs.visual_group_context('"+workspace+"','"+episode+"')";
  const ids="'"+workspace+"','"+episode+"'";
  sql(seed.sql);
  sql(`insert into tongs.legacy_account_admission_cohort(user_id) values ('${actor}'),('${otherActor}') on conflict do nothing;
    insert into tongs.account_admission_events(user_id,revision,operation_id,event_type,origin_kind,origin_legacy_user_id,reason)
    select user_id,1,gen_random_uuid(),'grant','legacy',user_id,'synthetic visual grouping'
    from tongs.legacy_account_admission_cohort where user_id in ('${actor}','${otherActor}') and user_id not in(select user_id from tongs.account_admissions);
    insert into tongs.episodes(id,workspace_id,label,created_by) values('${episode}','${workspace}','Synthetic visual group','${actor}');
    insert into tongs.script_approval_revisions(id,workspace_id,workpiece_id,approval_revision,source_file_path,source_file_revision,
      script_content_hash,semantic_state_hash,immutable_revision_hash,script_text,approval_contract_version,created_by)
      values('${approval}',${ids},1,'script/script.md',1,repeat('1',64),repeat('2',64),repeat('3',64),'The map and the photo and chart.','fixture','${actor}');
    insert into tongs.workpiece_script_approval_sequences(workspace_id,workpiece_id,current_approval_id,current_revision) values(${ids},'${approval}',1);
    insert into tongs.image_map_revisions(id,workspace_id,workpiece_id,revision,source_script_approval_id,source_script_approval_revision,
      source_script_content_hash,anchor_contract_version,provenance_state,document_json,document_content_hash,semantic_state_hash,immutable_revision_hash,created_by)
      values('${map}',${ids},1,'${approval}',1,repeat('1',64),'fixture','current','{"entries":[{"id":"a","anchor":"map"},{"id":"b","anchor":"photo"},{"id":"c","anchor":"chart"}]}',
      repeat('4',64),repeat('5',64),repeat('6',64),'${actor}');
    insert into tongs.workpiece_image_map_sequences(workspace_id,workpiece_id,current_revision_id,current_revision) values(${ids},'${map}',1);`);
  const items=JSON.parse(access(actor,'select '+ctx)).items;
  assert.equal(items.length,3);
  const basis=items.slice(0,2);
  const call=(items,op,prior='null',state='approved')=>"select tongs.decide_visual_group("+ids+",'"+JSON.stringify(items)+"',"+prior+",'"+state+"','"+op+"')";
  const op=randomUUID();
  const approved=access(actor,call(basis,op));
  assert.match(approved,/^[a-f0-9-]{36}$/);
  assert.equal(access(actor,call(basis,op)),approved);
  const reject=(id,stmt,pattern)=>assert.throws(()=>access(id,stmt),err=>pattern.test(String(err.stderr)));
  reject(actor,call(basis,randomUUID()),/Visual group changed/);
  reject(actor,call([basis[0],basis[0]],randomUUID()),/Stale visual group/);
  reject(otherActor,'select '+ctx,/access denied/);
  assert.equal(access(otherActor,'select count(*) from tongs.visual_group_decisions'),'0');
  sql(`insert into tongs.workspace_members(workspace_id,user_id,role,created_by) values ('${workspace}','${otherActor}','viewer','${actor}')`);
  reject(otherActor,call(basis,randomUUID()),/Editor required/);
  reject(actor,'delete from tongs.visual_group_decisions',/permission denied/);
  // Keep the original creator decline path, then exercise the same transition
  // with competing delegated editors against the unchanged predecessor.
  assert.match(access(actor,call(basis,randomUUID(),"'"+approved+"'","declined"),true),/^[a-f0-9-]{36}$/);
  await testDecisionLocks({sql,pg,actor,otherActor,workspace,episode,call,basis,approved,reject});
  console.log('AUTHORITY_LOCKS',lane,'passed');
  const read=JSON.parse(access(otherActor,'select '+ctx));
  assert.equal(read.decisions.length,1);
  assert.equal(read.decisions[0].state,'declined');
  access(actor,call(basis,randomUUID(),"'"+read.decisions[0].id+"'"));
  const disposition=(state,n)=>sql(`with r as (
    insert into tongs.visual_opportunity_disposition_revisions(workspace_id,workpiece_id,child_kind,opportunity_id,opportunity_revision_identity,
      child_plan_revision_id,child_plan_revision,revision,disposition,skip_reason,operation_id,operation_fingerprint,content_hash,created_by)
      values(${ids},'image','b','b','${map}',1,${n},'${state}',${n===1?"'other'":"null"},gen_random_uuid()::text,repeat('4',64),repeat('5',64),'${actor}') returning id)
    insert into tongs.visual_opportunity_disposition_sequences(workspace_id,workpiece_id,child_kind,opportunity_id,current_revision_id,current_revision)
    select ${ids},'image','b',id,${n} from r on conflict (workspace_id,workpiece_id,child_kind,opportunity_id)
    do update set current_revision_id=excluded.current_revision_id,current_revision=excluded.current_revision;`);
  disposition('skipped',1);
  const ac=access(actor,call([items[0],items[2]],randomUUID()));
  disposition('active',2);
  assert.deepEqual(JSON.parse(access(actor,'select '+ctx)).decisions.map(d=>d.id),[ac]);
  reject(actor,call(basis,randomUUID()),/Stale visual group/);
  access(actor,call([items[0],items[2]],randomUUID(),"'"+ac+"'","declined"));
  const families=readFileSync('scripts/lib/hammer-delivery-families.sql','utf8');
  sql(families.replace(/\{(workspace|episode|approval|actor)\}/g,(_,key)=>({workspace,episode,approval,actor})[key]));
  const all=JSON.parse(access(actor,'select '+ctx)).items;
  assert.deepEqual([...new Set(all.map(i=>i.kind))].sort(),['broll','image','reference_clip','reference_visual']);
  for(const pair of [['reference_clip','reference_visual'],['image','broll']]){
    const companions=all.filter(i=>pair.includes(i.kind)&&i.start===(pair[0]==='image'?4:16));
    assert.equal(companions.length,2);
    const request=call(companions,randomUUID());
    reject(otherActor,request,/Editor required/);
    const group=access(actor,request);
    assert.equal(access(actor,request),group);
    assert.ok(JSON.parse(access(otherActor,'select '+ctx)).decisions.some(d=>d.id===group&&d.state==='approved'));
  }
  const decisionState=access(actor,'select '+ctx);
  const before477=protectedData(477),populated=inspectHammer('protected');
  js(DATABASE_INSTALL_FILES,{config,files:[repair]});
  js(DATABASE_NORMAL_CLI,{password});
  assert.deepEqual(versions(),[...files,repair].map(f=>f.name.slice(0,14)));
  const repaired=capture(sql);
  surfaces.push(observe(477));
  assert.equal(protectedData(477),before477);
  assert.equal(sql("select count(*) from tongs.asset_metadata_repairs"),"0");
  assert.equal(inspectHammer('protected'),populated);
  assert.equal(surface(),pre);
  assert.equal(sql(query),henrySurface);
  const known=new Map(after.entries.map(r=>[r.category+'|'+r.identity,r.sha256]));
  const added=repaired.entries.filter(r=>{
    const key=r.category+'|'+r.identity;
    if(!known.has(key))return true;
    if(key==='dependency_set|public+tongs') assert.equal(r.sha256,'6d01e56dd70cbba2511f665885d8d4d8e5e140fdd6a18656f4ce318e527a3686');
    else assert.equal(known.get(key),r.sha256,key);
    known.delete(key);return false;
  });
  assert.equal(known.size,0);
  const repairDelta=databaseSha(JSON.stringify(added));
  assert.equal(repaired.objectCount,17491);
  assert.equal(repaired.contractSha256,'a83af95a1e2fe42bb29c76cf9d562547fd1a2c4d5c57742d0755beedffb75a2d');
  assert.equal(repairDelta,'b1becc90cde10dc32205f8963972df71f66068272c2551778272f7a00d459d1d');
  assert.ok(added.length && added.every(r=>r.identity.includes('asset_metadata')));
  if(agreedInstalled)assert.deepEqual(agreedInstalled,repaired.entries);
  agreedInstalled=repaired.entries;
  assert.deepEqual(JSON.parse(access(actor,'select '+ctx)),JSON.parse(decisionState));
  await testRepairs({sql,pg,access,actor,otherActor,workspace,episode});
  const finite=buildFiniteSyntheticCapacitySeed(fixtureId,{environmentProfile:'canonical-baseline-test-seed-v1'});
  sql(finite.sql);
  const usage=()=>JSON.parse(access(actor,'select tongs.read_my_storage_capacity()'));
  assert.equal(usage().used_bytes,0);
  await testStoredRepair({sql,js,token:settings.SERVICE_KEY,actor,otherActor,workspace,episode});
  assert.ok(usage().used_bytes>0);
  if(process.argv[2]==='--long-form'){
    if(provider)assert.equal(promoted,false);
    const pending=provider?'docs/database/proposals/20270101200200_tongs_media_authority.sql':promoted?dir+successorName:'docs/database/proposals/'+successorName;
    const raw=readFileSync(pending);
    assert.equal(databaseSha(raw),databaseSha(run('git',['show','HEAD:'+pending])));
    const migration={name:pending.split('/').at(-1),base64:raw.toString('base64'),sha256:databaseSha(raw)};
    const baseline=protectedData(477);
    const control=()=>sql("set search_path=pg_catalog;"+readFileSync(provider?'scripts/lib/tongs-478-surface.sql':'scripts/lib/hammer-478-surface.sql','utf8'));
    assert.equal(control(),databaseSha(''));
    const checkJobs=()=>sql("select encode(sha256(convert_to(coalesce(string_agg(v,chr(10) order by v collate \"C\"),''),'UTF8')),'hex') from ("+
      ['hammer_video_render_attempts','hammer_video_render_operations','workpiece_jobs','asset_metadata_repairs'].map(t=>
         "select '"+t+"'||to_jsonb(r)::text v from tongs."+t+" r").join(' union all ')+") s");
    const priorJobs=checkJobs();
    js(DATABASE_INSTALL_FILES,{config,files:[migration]});
    js(DATABASE_NORMAL_CLI,{password});
    assert.equal(versions().at(-1),migration.name.slice(0,14));
    assert.equal(protectedData(477),baseline);
    assert.equal(checkJobs(),priorJobs);
    const observed=capture(sql).contractSha256;
    if(provider){
      assert.equal(migration.sha256,'11549ed081d0c6ba6df526a63b133e1fe4288d178facf8c7a152093e42cd1da5');
      assert.equal(observed,'ce745b82919934078af4f2415062c96b84ca555b55ac910ba40bcfc4fbb536e3');
      assert.equal(control(),'07d5a4b5bb5dbf862e59e6a0dd95bec263ba946392953b7b373fe2d4c035cace');
    }
    else {
    assert.equal(migration.sha256,'c2f4fd18146d597f9063951d845a67e42372bd2391814d619f36ea2edd16b923');
    assert.equal(capture(sql).contractSha256,'bf506e9776a5aa33690e328f76a7081300f7294757e4d191827e852f47cf3e5d');
    assert.equal(control(),longFormSurface);
    }
    console.log('SCOPED',lane,control());
    // The operation failure fence is the sole trigger added to the
    // pre-existing financial surface. Pin both the raw and prior projections.
    assert.equal(surface(),'1506c0a8f6f8fde8e801f3e23a225af1fba9b597255df4978e954c40d2729826');
    const priorSurface=readFileSync('scripts/lib/anvil-472-surface.sql','utf8')
      .replace("and not t.tgisinternal","and not t.tgisinternal and not (r.relname='hammer_video_render_operations' and t.tgname='hammer_operation_transition')");
    assert.equal(sql("set search_path=pg_catalog;"+priorSurface),pre);
    assert.equal(sql(query),henrySurface);
    assert.equal(observe(477),expectedSurfaces[2]);
    const {verifyLongForm}=await import('./hammer-long-form-fixture.mjs');
    await verifyLongForm({sql,js,token:settings.SERVICE_KEY,actor,otherActor,workspace,episode,access,usage});
    if(provider){
      const {verifyProvider}=await import('./tongs-provider-fixture.mjs');
      await verifyProvider({sql,js,token:settings.SERVICE_KEY,actor,otherActor,workspace,episode,access,usage});
    }
    const catalog=capture(sql).contractSha256;
    if(provider)assert.equal(catalog,observed);
    else assert.equal(catalog,'bf506e9776a5aa33690e328f76a7081300f7294757e4d191827e852f47cf3e5d');
    if(provider){
      assert.equal(control(),'07d5a4b5bb5dbf862e59e6a0dd95bec263ba946392953b7b373fe2d4c035cace');
      (proof.privateMedia??=[]).push({lane,migrationSha256:migration.sha256,catalog,surface:control(),
        protectedUnchanged:true,interruptedUpload:true,fencedPublication:true});
    }
    else (proof.longForm??=[]).push({lane,migrationSha256:migration.sha256,catalog,surface:control(),protectedUnchanged:true,interruptedUpload:true,fencedPublication:true});
    console.log('LONG_FORM',lane,migration.sha256,catalog);
  }
  proof.lanes.push({lane,surfaces,editorLocks:true,masters:true,storedRepair:true,preservedDecisions:true,crossFamily:true,protectedUnchanged:true,repair:repair.sha256,repairDelta,successor:repaired.contractSha256,prior:before.contractSha256,catalog:after.contractSha256,delta,changes:changes.length});
 }catch(e){
  console.error((e.stderr?.toString()||e.stack||e.message).replaceAll(password,'[private]').replaceAll(secret,'[private]').replace(/Applying migration.*\n/g,'').slice(0,1100));
  process.exitCode=1;break lanes;
 }finally{
  for(const {verify,id} of owned){verify();docker(['rm','-f',id]);assert.equal(docker(['ps','-a','--no-trunc','--filter','id='+id,'--format','{{.ID}}']),'');}
  if(!process.exitCode){assert.equal(owned.length,4);proof.lanes.at(-1).removedVerified=(proof.lanes.at(-1).removedVerified??0)+owned.length;}
 }
}
if(!process.exitCode){
 assert.equal(proof.lanes.length,2);
 assert.ok(proof.lanes.every(l=>l.removedVerified===4));
 assert.equal(candidateSha,git('rev-parse','HEAD'));
 requireReviewedTree();
 assert.equal(databaseSha(readFileSync(dir+name)),proof.migration);
 assert.equal(databaseSha(readFileSync(dir+repairName)),repair.sha256);
 console.log('VISUAL_GROUP_FIXTURE '+JSON.stringify({...proof,completedAt:new Date().toISOString()}));
}
