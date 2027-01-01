// Tongs chooses the physical location. No user tokens go to the media route.
export async function uploadCloudRecording(file:File,signal:AbortSignal,progress:((n:number)=>void)|undefined,
  coordinate:(step:Record<string,unknown>)=>Promise<Record<string,unknown>>){
 const digest=async(data:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await data.arrayBuffer())),
  x=>x.toString(16).padStart(2,'0')).join('');
 const fail=()=>new Error('Recording verification paused. Select the same recording to resume.');
 let state=await coordinate({action:'begin'});
 while(state.outcome==='transferring'){
  signal.throwIfAborted();
  const offset=Number(state.offset),length=Number(state.length);
  if(!Number.isSafeInteger(offset)||offset<0||offset>file.size)throw fail();
  progress?.(offset);
  if(offset===file.size)return coordinate({action:'finish'});
  if(!Number.isSafeInteger(length)||length<1||length>8*1024**2||length+offset>file.size)throw fail();
  const part=file.slice(offset,offset+length);
  const hash=await digest(part);
  const grant=await coordinate({action:'claim',offset,hash});
  if(grant.outcome!=='granted'||typeof grant.endpoint!=='string'||typeof grant.ticket!=='string')throw fail();
  const url=new URL(grant.endpoint);
  if(url.protocol!=='https:'||url.href!==url.origin+'/transfer')throw fail();
  const response=await fetch(url,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    headers:{authorization:'Bearer '+grant.ticket,'content-type':'application/octet-stream'},body:part,
    signal:AbortSignal.any([signal,AbortSignal.timeout(90000)])});
  if(!response.ok)throw fail();
  const receipt=await response.json();
  if(typeof receipt.proof!=='string'||receipt.proof.length>2048)throw fail();
  state=await coordinate({action:'ack',offset,proof:receipt.proof});
  if(state.outcome==='transferring'&&Number(state.offset)<=offset)throw fail();
 }
 return state;
}
