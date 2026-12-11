import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import {createBellowsPresenceConnection,exchangeBellowsPresence} from '../src/lib/bellows/bellowsPresenceConnection';

test('guest capability goes to the checked RPC and revocation clears all presence and signals',async()=>{
  let denied=false;const calls:any[]=[];
  const client={rpc:async(name:string,args:any)=>{calls.push({name,args});return denied?{data:null,error:{message:'revoked'}}:{data:{resolved:{},presences:{guest:[{participantKind:'guest'}]},host_signal:null},error:null}}};
  const c=createBellowsPresenceConnection(client,'room','server-issued-capability');
  let state:unknown=null;
  c.on('presence',{},()=>{state=c.presenceState()});
  const statuses:string[]=[];
  await new Promise<void>(resolve=>{c.subscribe(status=>{statuses.push(status);if(status==='SUBSCRIBED')resolve()})});
  await c.track({roleCode:'S1'});
  assert.equal(calls[0].name,'resolve_bellows_join_link');assert.equal(calls[0].args.p_action,'guest');
  assert.equal(calls[0].args.p_connection_token,'server-issued-capability');
  assert.deepEqual(state,{guest:[{participantKind:'guest'}]});
  denied=true;await assert.rejects(c.track({}),/expired or revoked/);
  assert.deepEqual(c.presenceState(),{});assert.ok(statuses.includes('CHANNEL_ERROR'));await c.unsubscribe();
});

test('host operations use caller authentication and never a guest capability',async()=>{
 const observed:any[]=[];
 const client={rpc:async(_name:string,args:any)=>{observed.push(args);return {data:{presences:{},host_signal:null},error:null}}};
 const c=createBellowsPresenceConnection(client,'room');
 await c.track({displayName:'Host'});await c.send({payload:{kind:'waiting_room'}});await c.unsubscribe();
 assert.equal(observed[0].p_action,'host');assert.equal(observed[0].p_connection_token,null);
 assert.equal(observed[1].p_host_signal.kind,'waiting_room');
 await assert.rejects(exchangeBellowsPresence({rpc:async()=>({data:null,error:{}})},'room','forged','guest'));
});

test('both join aliases scrub legacy and fragment tokens before analytics can initialize',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const scripts=[...html.matchAll(/<script(?: type="module")?>\s*([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.equal(scripts.length,2);
 for(const path of ['/apps/bellows/join/room','/bellows/join/room','/APPS/BELLOWS/JOIN/room','/%62ellows/join/room'])for(const suffix of ['?token=secret&keep=value','#token=secret']){
  const location=new URL('https://forge.invalid'+path+suffix);let appended=0;
  const context:any={location,URL,URLSearchParams,Date,history:{state:null,replaceState:(_s:unknown,_t:string,path:string)=>{location.href=new URL(path,location).href}},document:{createElement:()=>({}),head:{appendChild:()=>appended++}}};
  context.window=context;
  for(const script of scripts)runInNewContext(script.replaceAll('import.meta.env.PROD','true'),context);
  assert.equal(context.__forgeBellowsJoinToken,'secret');assert.equal(location.searchParams.has('token'),false);assert.equal(location.hash,'');assert.equal(appended,0);
 }
 const route=readFileSync(new URL('../src/routes/BellowsStandalone.tsx',import.meta.url),'utf8');
 assert.match(route,/#token=/);assert.doesNotMatch(route,/searchParams\.set\("token"/);
 const join=readFileSync(new URL('../src/routes/BellowsJoin.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(join,/supabase\.channel\(/);assert.doesNotMatch(route,/supabase\.channel\(/);
});
