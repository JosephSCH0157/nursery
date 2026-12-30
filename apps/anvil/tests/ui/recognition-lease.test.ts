/** @jest-environment jsdom */
import { RecognitionLease } from '../../src/speech/engines/recognition-lease';
import { supabase } from '../../src/forge/supabaseClient';
jest.mock('../../src/forge/supabaseClient',()=>({supabase:{schema:jest.fn()}}));

describe('Anvil session availability',()=>{
 const rpc=jest.fn();
 beforeEach(()=>{
  document.body.replaceChildren();
  jest.useFakeTimers();
  rpc.mockReset();
  (supabase.schema as jest.Mock).mockReturnValue({rpc});
 });
 afterEach(()=>jest.useRealTimers());
 const reply=(data:unknown)=>rpc.mockResolvedValueOnce({data,error:null});
 const usage={remaining_ms:12345,reset_at:'2027-01-01'};
 test('no capture or admission during a wait and explicit offer acceptance',async()=>{
  reply(usage);reply({state:'full'});reply({state:'waiting',ticket:'t'});
  reply({state:'offered',ticket:'t',expires:new Date(Date.now()+62000).toISOString()});
  reply({state:'active',ticket:'t'});reply({state:'full'});
  const lease=new RecognitionLease('w');
  let started=false;
  const pending=lease.start(jest.fn()).then(()=>{started=true;});
  await jest.advanceTimersByTimeAsync(0);
  expect(document.body.textContent).toContain('Wait for a slot');
  document.querySelector('button')!.click();
  await jest.advanceTimersByTimeAsync(2001);
  expect(document.body.textContent).toContain('Accept');
  expect(started).toBe(false);
  expect(rpc.mock.calls.map(([,args])=>args.p_action)).toEqual([undefined,'join','wait','poll']);
  document.querySelector('button')!.click();
  await pending;
  expect(started).toBe(true);
  const form=new FormData();lease.attach(form);
  expect(form.get('anvil_session_ticket')).toEqual('t');
  lease.stop();
  expect(rpc.mock.calls[rpc.mock.calls.length-1]?.[1].p_action).toBe('leave');
 });
 test('owner uses no commercial lease and zero balance never starts one',async()=>{
  reply({owner:true});reply({remaining_ms:0});
  await new RecognitionLease('w').start(jest.fn());
  await expect(new RecognitionLease('w').start(jest.fn())).rejects.toThrow('No recognition');
  expect(rpc.mock.calls.map(([name])=>name)).toEqual(['read_my_anvil_usage','read_my_anvil_usage']);
 });
 test('a retry uses the same delivery receipt',async()=>{
  rpc.mockResolvedValueOnce({error:{message:'network'}});reply(true);
  const pending=new RecognitionLease('w').acknowledge('original');
  await jest.advanceTimersByTimeAsync(500);await pending;
  expect(rpc.mock.calls).toEqual(Array(2).fill(['ack_anvil_result',{p_operation:'original'}]));
 });
 test('repeated unconfirmed delivery pauses recognition without claiming a charge',async()=>{
  reply(usage);reply({state:'active',ticket:'t'});reply(false);reply(false);reply(false);reply({state:'full'});
  const lease=new RecognitionLease('w'),lost=jest.fn();
  await lease.start(lost);
  const pending=lease.acknowledge('operation');
  await jest.advanceTimersByTimeAsync(2500);await pending;
  expect(lost).toHaveBeenCalledTimes(1);lease.stop();
 });
});
