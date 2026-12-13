import assert from "node:assert/strict";
import test from "node:test";
import {EventEmitter,once} from "node:events";
import {Readable} from "node:stream";
import https from "node:https";
import {createServer} from "node:http";
import {syncBuiltinESMExports} from "node:module";
import {readFile} from "node:fs/promises";
import {gzipSync} from "node:zlib";
import {createPublicMediaFetch,isPublicNetworkAddress,validatePublicNetworkUrl,resolvePublicNetworkDestination} from "../../../packages/tongs/src/server/public-network";
import {fetchExternalMediaBytes} from "../../../packages/tongs/src/broll-acquisition";
import {ingestReferenceSourceUrl} from "../../../packages/tongs/src/reference-source-ingestion";

type Reply={status?:number;location?:string;peer?:string;body?:Buffer|string;headers?:Record<string,string>};
function transport(replies:Reply[],calls:any[]) {
 return ((url:URL,options:any,callback:(response:any)=>void)=>{
  const reply=replies.shift();assert.ok(reply,"unexpected dispatch");calls.push({url,options});
  const request=new EventEmitter() as any;let destroyed=false;
  request.destroy=(error:Error)=>{destroyed=true;request.emit("error",error);};
  request.end=()=>queueMicrotask(()=>{
   let pin="";options.lookup(url.hostname,{},(error:unknown,address:string)=>{assert.equal(error,null);pin=address;});
   const socket=new EventEmitter() as any;socket.remoteAddress=reply.peer??pin;request.emit("socket",socket);socket.emit("connect");if(destroyed)return;
   const incoming=Readable.from([Buffer.isBuffer(reply.body)?reply.body:Buffer.from(reply.body??"media")]) as any;
   incoming.statusCode=reply.status??200;incoming.headers={"content-type":"application/octet-stream",...reply.headers,...(reply.location?{location:reply.location}:{})};callback(incoming);
  });return request;
 }) as unknown as typeof https.request;
}
const publicPin={address:"93.184.216.34",family:4};
test("public-only classification covers reserved, mapped and compressed IPv6 ranges",()=>{
 for(const address of ["0.0.0.1","10.1.2.3","100.64.0.1","127.0.0.1","169.254.169.254","172.31.1.1","192.0.0.9","192.0.2.1","192.88.99.1","192.168.1.1","198.18.0.1","198.51.100.1","203.0.113.1","224.0.0.1","240.0.0.1","255.255.255.255","::","::1","::ffff:7f00:1","::ffff:93.184.216.34","64:ff9b::a00:1","fc00::1","fe80::1","2001::1","2001:1ff::1","2001:db8::1","2002:7f00:1::","3fff::1","2606:4700::1%eth0"])
  assert.equal(isPublicNetworkAddress(address),false,address);
 for(const address of ["93.184.216.34","8.8.8.8","2606:4700:4700::1111","2001:4860:4860::8888"])assert.equal(isPublicNetworkAddress(address),true,address);
 for(const url of ["https://2130706433/","https://0x7f000001/","https://localhost./","https://foo.internal/","https://user:pass@media.invalid/","https://media.invalid:8443/","file:///etc/passwd"])assert.throws(()=>validatePublicNetworkUrl(url));
});
test("every DNS answer must be public and have the declared family",async()=>{
 for(const answers of [[],[publicPin,{address:"127.0.0.1",family:4}],[{address:"93.184.216.34",family:6}],[{address:"::ffff:7f00:1",family:6}]])
  await assert.rejects(resolvePublicNetworkDestination(new URL("https://media.invalid/"),async()=>answers),/destination_denied/);
});
test("fixed lookup cannot resolve a second, private DNS answer",async()=>{
 let resolutions=0;const calls:any[]=[];
 const fetcher=createPublicMediaFetch({resolve:url=>resolvePublicNetworkDestination(url,async()=>[{address:++resolutions===1?publicPin.address:"127.0.0.1",family:4}]),request:transport([{}],calls)});
 assert.equal(await(await fetcher("https://media.invalid/")).text(),"media");assert.equal(resolutions,1);
 const options=calls[0].options;for(let i=0;i<3;i++)options.lookup("media.invalid",{},(_error:unknown,address:string)=>assert.equal(address,publicPin.address));
 assert.equal(resolutions,1);assert.equal(options.agent,false);assert.equal(options.rejectUnauthorized,true);assert.equal(options.servername,"media.invalid");
 assert.equal(options.checkServerIdentity("ignored-attacker-host",{subjectaltname:"DNS:media.invalid",subject:{CN:"media.invalid"}}),undefined);
 assert.ok(options.checkServerIdentity("media.invalid",{subjectaltname:"DNS:other.invalid",subject:{CN:"other.invalid"}}) instanceof Error);
});
test("unsafe injected resolution is denied before dispatch",async()=>{
 let calls=0;const fetcher=createPublicMediaFetch({resolve:async()=>({address:"127.0.0.1",family:4}),request:(()=>{calls++;throw Error("must not connect");}) as any});
 await assert.rejects(fetcher("https://media.invalid/"),/destination_denied/);assert.equal(calls,0);
});
for(const peer of ["127.0.0.1","10.0.0.1","8.8.8.8","::ffff:7f00:1","fe80::1%eth0"]){
 test(`unexpected connected peer ${peer} is rejected`,async()=>{
  const fetcher=createPublicMediaFetch({resolve:async()=>publicPin,request:transport([{peer}],[])});await assert.rejects(fetcher("https://media.invalid/"),/peer_mismatch/);
 });
}
test("public mapped socket peer and equivalent native IPv6 are accepted",async()=>{
 for(const [pin,peer] of [[publicPin,"::ffff:93.184.216.34"],[{address:"2606:4700:4700::1111",family:6},"2606:4700:4700:0:0:0:0:1111"]] as const){const f=createPublicMediaFetch({resolve:async()=>pin,request:transport([{peer}],[])});assert.equal(await(await f("https://media.invalid/")).text(),"media");}
});
test("each redirect uses the pinned transport and private/nonstandard destinations never dispatch",async()=>{
 for(const target of ["https://127.0.0.1/","https://public.invalid:8443/","http://public.invalid/"]){
  const calls:any[]=[];const f=createPublicMediaFetch({resolve:async()=>publicPin,request:transport([{status:302,location:target}],calls)});
  await assert.rejects(fetchExternalMediaBytes("https://media.invalid/",f));assert.equal(calls.length,1);
 }
 let lookups=0;const calls:any[]=[];const f=createPublicMediaFetch({resolve:async()=>{lookups++;if(lookups===2)throw Error("private DNS rejected");return publicPin;},request:transport([{status:302,location:"https://other.invalid/"}],calls)});
 await assert.rejects(fetchExternalMediaBytes("https://media.invalid/",f),/private DNS/);assert.equal(calls.length,1);
});
test("public HTTPS redirects, decoded bodies and stripped credentials retain normal behavior",async()=>{
 const calls:any[]=[];const f=createPublicMediaFetch({resolve:async()=>publicPin,request:transport([{status:302,location:"https://other.invalid/result"},{body:gzipSync("public content"),headers:{"content-encoding":"gzip"}}],calls)});
 const result=await fetchExternalMediaBytes("https://media.invalid/",f);assert.equal(new TextDecoder().decode(result.bytes),"public content");assert.equal(result.finalUrl,"https://other.invalid/result");
 const g=createPublicMediaFetch({resolve:async()=>publicPin,request:transport([{}],calls)});await(await g("https://media.invalid/",{headers:{authorization:"secret",cookie:"session",host:"forged",accept:"video/mp4"}})).arrayBuffer();
 assert.equal(calls.at(-1).options.headers.authorization,undefined);assert.equal(calls.at(-1).options.headers.cookie,undefined);assert.equal(calls.at(-1).options.headers.host,undefined);
});
test("cancelled DNS cannot dispatch later",async()=>{
 const controller=new AbortController();let release!:(value:typeof publicPin)=>void;let calls=0;
 const f=createPublicMediaFetch({resolve:()=>new Promise(resolve=>{release=resolve;}),request:(()=>{calls++;throw Error("unexpected");}) as any});
 const pending=f("https://media.invalid/",{signal:controller.signal});controller.abort();await assert.rejects(pending);release(publicPin);await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,0);
});
test("real Node socket rejects an injected connection that ignores its public pin",async()=>{
 const server=createServer((_req,res)=>res.end("synthetic"));server.listen(0,"127.0.0.1");await once(server,"listening");
 try{const port=(server.address() as any).port;const f=createPublicMediaFetch({resolve:async()=>publicPin,request:((url,options,callback)=>https.request(url,{...options,port,lookup:(_host:any,_opts:any,callback:any)=>callback(null,"127.0.0.1",4)},callback)) as typeof https.request});await assert.rejects(f("https://media.invalid/"),/peer_mismatch/);}finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
test("production B-roll and reference defaults do not call global fetch",async()=>{
 const original=https.request,globalFetch=globalThis.fetch;const calls:any[]=[];const pdf=Buffer.alloc(9*1024*1024);pdf.set([37,80,68,70]);
 https.request=transport([{body:"media"},{body:"<title>Florida citrus</title>",headers:{"content-type":"text/html"}},{body:pdf,headers:{"content-type":"application/pdf","content-length":String(pdf.length)}}],calls);syncBuiltinESMExports();globalThis.fetch=async()=>{throw Error("unsafe global fetch used");};
 try{assert.equal((await fetchExternalMediaBytes("https://93.184.216.34/media")).bytes.length,5);assert.equal((await ingestReferenceSourceUrl("https://93.184.216.34/report")).title,"Florida citrus");assert.equal((await ingestReferenceSourceUrl("https://93.184.216.34/report.pdf")).contentType,"application/pdf");assert.equal(calls.length,3);}finally{https.request=original;syncBuiltinESMExports();globalThis.fetch=globalFetch;}
});
test("both evidence API callers preserve the pinned default",async()=>{
 const source=await readFile(new URL("../../../packages/tongs/src/workpiece-commit-api.ts",import.meta.url),"utf8");
 assert.match(source,/const sourceFetch = createReferenceEvidenceFetch\(\)/);
 assert.equal((source.match(/inspectReferenceSourceEvidence\(url, sourceFetch, \{/g)??[]).length,1);
 assert.equal((source.match(/await inspectSource\(url\)/g)??[]).length,2,'both evidence consumers use the same pinned, cached inspection');
 assert.match(source,/inspectedSources\.set\(url,result\)/);
 assert.doesNotMatch(source,/inspectReferenceSourceEvidence\(url, fetch,/);
});
