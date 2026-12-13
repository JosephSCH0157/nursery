import assert from "node:assert/strict";
import test from "node:test";
import {createBoundedBodyReader} from "../dist/server/bounded-response.js";
test("one-byte chunks do not retain one object or abort reaction per chunk",async()=>{
 assert.equal(typeof globalThis.gc,"function","Run with --expose-gc");
 const count=200000;let sent=0,growth=0;
 const response=new Response(new globalThis.ReadableStream({pull(controller){if(sent===count){globalThis.gc();growth=process.memoryUsage().heapUsed-baseline;controller.close();return;}sent++;controller.enqueue(new Uint8Array([1]));}},{highWaterMark:0}));
 globalThis.gc();const baseline=process.memoryUsage().heapUsed;
 const bytes=await createBoundedBodyReader({active:1,bufferedBytes:count*2})(response,count);
 assert.equal(bytes.length,count);assert.ok(growth<32*1024*1024,`Retained heap grew ${growth} bytes for ${count} bytes`);
});
