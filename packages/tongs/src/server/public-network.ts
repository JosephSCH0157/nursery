import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";
import { checkServerIdentity } from "node:tls";
import { Readable } from "node:stream";
import { createGunzip, createInflate, createBrotliDecompress } from "node:zlib";

export function isPublicNetworkAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const n = address.split('.').reduce((value, part) => (value * 256) + Number(part), 0);
    return ![
      [0x00000000, 8], [0x0a000000, 8], [0x64400000, 10], [0x7f000000, 8],
      [0xa9fe0000, 16], [0xac100000, 12], [0xc0000000, 24], [0xc0000200, 24],
      [0xc0586300, 24], [0xc0a80000, 16], [0xc6120000, 15], [0xc6336400, 24],
      [0xcb007100, 24], [0xe0000000, 3],
    ].some(([base, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits)));
  }
  if (isIP(address) !== 6) return false;
  // Only native global unicast. Exclude tunnelling, special-purpose and docs.
  try {
    const value = new URL(`http://[${address}]/`).hostname.slice(1, -1).toLowerCase();
    const [first, second] = value.split(":").map(part => parseInt(part || "0", 16));
    return /^[23]/.test(value) && !(first === 0x2001 && (second! < 0x0200 || second === 0x0db8))
      && first !== 0x2002 && first !== 0x3fff;
  } catch { return false; }
}

export function validatePublicNetworkUrl(input: string): URL {
  const url = new URL(input);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')))
    throw new Error('public_network_destination_denied');
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(?:localhost|local|internal|home|lan)$/.test(host)
    || (isIP(host) && !isPublicNetworkAddress(host))) throw new Error('public_network_destination_denied');
  return url;
}

export type PublicAddress = { address: string; family: number };
export async function resolvePublicNetworkDestination(url: URL, resolver: (host: string) => Promise<PublicAddress[]> = host => lookup(host, { all: true, verbatim: true })): Promise<PublicAddress> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolver(host);
  if (!addresses.length || addresses.some(item => !isPublicNetworkAddress(item.address) || isIP(item.address) !== item.family))
    throw new Error('public_network_destination_denied');
  return addresses[0];
}


function canonicalPeer(address:string):string {
 if(isIP(address)===4)return address;
 if(isIP(address)!==6)return "";
 let canonical:string;try{canonical=new URL(`http://[${address}]/`).hostname.slice(1,-1).toLowerCase();}catch{return "";}
 const mapped=/^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
 if(mapped){const high=parseInt(mapped[1]!,16),low=parseInt(mapped[2]!,16);return `${high>>>8}.${high&255}.${low>>>8}.${low&255}`;}
 return canonical;
}

/** One HTTPS hop. Redirect policy stays with the route, so every hop must pass
 * the same pinned transport. No proxy/shared agent or second resolver is used. */
export function createPublicMediaFetch(dependencies:{
 resolve?:typeof resolvePublicNetworkDestination;
 request?:typeof httpsRequest;
}={}):typeof fetch {
 return async(input,init)=>{
  const initial=input instanceof Request?input:null;
  const url=validatePublicNetworkUrl(String(initial?.url??input));
  if(url.protocol!=="https:")throw new Error("external_url_scheme_unsupported");
  const method=(init?.method??initial?.method??"GET").toUpperCase();
  if(method!=="GET"&&method!=="HEAD")throw new Error("external_method_denied");
  const headers=new Headers(init?.headers??initial?.headers);
  for(const name of ["host","cookie","authorization","proxy-authorization"])headers.delete(name);
  headers.set("accept-encoding","identity");
  const signal=AbortSignal.any([init?.signal??initial?.signal??new AbortController().signal,AbortSignal.timeout(30_000)]);
  const pinned=await new Promise<PublicAddress>((resolve,reject)=>{
   const abort=()=>reject(signal.reason);signal.addEventListener("abort",abort,{once:true});
   if(signal.aborted){abort();return;}
   (dependencies.resolve??resolvePublicNetworkDestination)(url).then(resolve,reject).finally(()=>signal.removeEventListener("abort",abort));
  });
  signal.throwIfAborted();
  if(!isPublicNetworkAddress(pinned.address)||isIP(pinned.address)!==pinned.family)throw new Error("public_network_destination_denied");
  const host=url.hostname.replace(/^\[|\]$/g,"").replace(/\.$/,"");
  return new Promise<Response>((resolve,reject)=>{
   let verified=false;
   const request=(dependencies.request??httpsRequest)(url,{
    method,headers:Object.fromEntries(headers),agent:false,signal,family:pinned.family,
    lookup:(_host,_options,callback)=>callback(null,pinned.address,pinned.family),
    rejectUnauthorized:true,servername:isIP(host)?undefined:host,
    checkServerIdentity:(_name,certificate)=>checkServerIdentity(host,certificate),
   },incoming=>{
    if(!verified){incoming.destroy();reject(new Error("external_peer_mismatch"));return;}
    const status=incoming.statusCode??502;
    if(status<200||status>599){incoming.destroy();reject(new Error("external_status_invalid"));return;}
    const responseHeaders=new Headers();
    for(const [name,value] of Object.entries(incoming.headers))if(value!=null&&!['content-encoding','transfer-encoding'].includes(name))responseHeaders.set(name,Array.isArray(value)?value.join(', '):value);
    if(method==="HEAD"||[204,205,304].includes(status)||status>=300&&status<400){incoming.destroy();resolve(new Response(null,{status,headers:responseHeaders}));return;}
    const encoding=String(incoming.headers['content-encoding']??'identity').toLowerCase();
    const decoder=encoding==='gzip'?createGunzip():encoding==='deflate'?createInflate():encoding==='br'?createBrotliDecompress():null;
    if(!decoder&&encoding!=='identity'){incoming.destroy();reject(new Error('external_encoding_unsupported'));return;}
    if(decoder)responseHeaders.delete('content-length');
    const body=decoder?incoming.pipe(decoder):incoming;
    if(decoder)incoming.on('error',error=>decoder.destroy(error));
    incoming.on('aborted',()=>body.destroy(new Error('external_response_aborted')));
    const source=Readable.toWeb(body,{strategy:{highWaterMark:64*1024,size:chunk=>(chunk as Uint8Array).byteLength}}) as ReadableStream<Uint8Array>;
    const reader=source.getReader();
    const stream=new ReadableStream<Uint8Array>({
     async pull(controller){try{const next=await reader.read();if(next.done){controller.close();reader.releaseLock();}else controller.enqueue(next.value);}catch(error){controller.error(error);incoming.destroy();decoder?.destroy();request.destroy();}},
     async cancel(reason){incoming.destroy();decoder?.destroy();request.destroy();try{await reader.cancel(reason);}catch{/* Cancellation is best effort after the stream is already closed. */}try{reader.releaseLock();}catch{/* Cancellation is best effort after the stream is already closed. */}}
    },{highWaterMark:0});
    const response=new Response(stream,{status,headers:responseHeaders});
    Object.defineProperty(response,'url',{value:url.href});resolve(response);
   });
   request.on('socket',socket=>socket.once('connect',()=>{
    const peer=socket.remoteAddress;
    if(!peer||!canonicalPeer(peer)||canonicalPeer(peer)!==canonicalPeer(pinned.address))request.destroy(new Error('external_peer_mismatch'));
    else verified=true;
   }));
   request.on('error',reject);request.end();
  });
 };
}
export const publicMediaFetch=createPublicMediaFetch();
