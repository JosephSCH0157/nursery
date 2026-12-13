import { setImmediate } from 'node:timers';
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { extractPdfEvidenceBlocks } from '../dist/server/pdf-extraction.js';
import { inspectReferenceSourceEvidence,createReferenceEvidenceFetch } from '../dist/reference-source-ingestion.js';
import { inspectBrollMedia,fetchExternalMediaBytes } from '../dist/broll-acquisition.js';
import { TongsCommitService } from '../dist/workpiece-commit-api.js';
import { mediaRequestSignal } from '../dist/server/native-process.js';

function pdf(pages=2) {
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Kids [${Array.from({length:pages},(_,i)=>`${3+i*2} 0 R`).join(' ')}] /Count ${pages} >>`];
 for(let i=0;i<pages;i++) {const text=`BT /F1 12 Tf 50 750 Td (Report ${i+1}: revenue was $${10+i} million.) Tj ET`;
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents ${4+i*2} 0 R >>`);
  objects.push(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
 }
 let text='%PDF-1.4\n';const offsets=[0];objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(text));text+=`${i+1} 0 obj\n${o}\nendobj\n`;});
 const xref=Buffer.byteLength(text);text+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.slice(1).map(o=>`${String(o).padStart(10,'0')} 00000 n \n`).join('')+`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
 return new Uint8Array(Buffer.from(text));
}
test('bounded PDF worker preserves exact page/line provenance and reads each source once', async () => {
 const bytes=pdf();const blocks=await extractPdfEvidenceBlocks(bytes);
 assert.deepEqual(blocks.map(b=>b.page),[1,2]);assert.match(blocks[1].text,/revenue was \$11 million/);
 let fetches=0;const result=await inspectReferenceSourceEvidence('https://example.com/report.pdf',async()=>{fetches++;return new Response(bytes,{headers:{'content-type':'application/pdf'}})});
 assert.equal(fetches,1);assert.equal(result.claims[1].documentLocator.page,2);
});
test('PDF wire, expanded-work and page limits reject before unbounded parsing', async () => {
 await assert.rejects(extractPdfEvidenceBlocks(new Uint8Array(10*1024*1024+1)),/pdf_input_limit/);
 const compressed=deflateSync(Buffer.alloc(5*1024*1024,65));
 const stream=(dictionary,data=compressed,eol='\n')=>Buffer.concat([Buffer.from(`%PDF-1.7\n1 0 obj\n<< ${dictionary} /Length ${data.length} >>\nstream${eol}`),data,Buffer.from(`${eol}endstream\nendobj`)]);
 const bomb=stream('/Filter /FlateDecode');
 await assert.rejects(extractPdfEvidenceBlocks(bomb),/pdf_expansion_limit/);
 await assert.rejects(extractPdfEvidenceBlocks(stream('/Filter /FlateDecode',compressed,'\r')),/pdf_expansion_limit/);
 await assert.rejects(extractPdfEvidenceBlocks(pdf(201)),/pdf_(page|stream)_limit/);
 for(const dictionary of ['/Filter /LZWDecode','/Filter 5 0 R','/Filter [/FlateDecode /FlateDecode]'])
  await assert.rejects(extractPdfEvidenceBlocks(stream(dictionary)),/pdf_filter_unsupported/);
 await assert.rejects(extractPdfEvidenceBlocks(stream('/F#69lter /FlateDecode')),/pdf_stream_dictionary_unsupported/);
 await assert.rejects(extractPdfEvidenceBlocks(stream('/Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 1000000000 >>')),/pdf_stream_dictionary_unsupported/);
 await assert.rejects(extractPdfEvidenceBlocks(stream('/Padding ('+'a'.repeat(2000)+') /Filter /FlateDecode')),/pdf_stream_dictionary_unsupported/);
});
test('source inspection shares a hard request-wide response-byte budget', async () => {
 const fetcher=createReferenceEvidenceFetch(async()=>new Response(new Uint8Array(9*1024*1024)));
 for(let i=0;i<3;i++)await (await fetcher('https://example.com/')).arrayBuffer();
 await assert.rejects((await fetcher('https://example.com/')).arrayBuffer(),/reference_evidence_aggregate_limit/);
});
test('reference images use image-sized wire and decoded-pixel limits', async () => {
 const tiny=await sharp({create:{width:2,height:3,channels:3,background:'red'}}).png().toBuffer();
 const valid=await inspectBrollMedia(tiny,'poster');assert.equal(valid.width,2);assert.equal(valid.height,3);
 await assert.rejects(inspectBrollMedia(Buffer.alloc(16*1024*1024+1),'poster'),/reference_image_size_limit|broll_media_signature_invalid/);
 const oversized=Buffer.from(tiny);oversized.writeUInt32BE(100000,16);oversized.writeUInt32BE(100000,20);
 await assert.rejects(inspectBrollMedia(oversized,'poster'));
 await assert.rejects(fetchExternalMediaBytes('https://example.com/image',async()=>new Response(null,{headers:{'content-length':String(17*1024*1024)}}),undefined,16*1024*1024),/external_media_too_large/);
});

test('image acquisition and evidence inspection hold durable admission until all work finishes', async () => {
 for(const [boundary,implementation] of [['acquireReferenceVisual','acquireReferenceVisualAdmitted'],['extractReferenceVisualEvidence','extractReferenceVisualEvidenceAdmitted']]) {
  for(const failing of [false,true]){
   const events=[];let leased=false;
   const client={schema:()=>({rpc:(name)=>({abortSignal:async()=>{
    if(name==='acquire_native_media_inspection'){assert.equal(leased,false);leased=true;events.push('acquire');return {data:{acquired:true},error:null};}
    assert.equal(name,'release_native_media_inspection');assert.equal(leased,true);leased=false;events.push('release');return {data:null,error:null};
   }})})};
   const service=new TongsCommitService(client,'forge-workpieces');
   service.assertWorkpieceInWorkspace=async()=>undefined;
   service.assertWorkspaceRoleFromAccessToken=async()=>({userId:'actor'});
   service[implementation]=async()=>{
    assert.equal(leased,true);assert.ok(mediaRequestSignal.getStore());events.push('retained-work');
    await new Promise(resolve=>setImmediate(resolve));assert.equal(leased,true);
    if(failing)throw Error('bounded readback failed');return {ok:true};
   };
   const work=service[boundary]('workpiece',{workspace_id:'workspace'},{userAccessToken:'synthetic'});
   if(failing)await assert.rejects(work,/bounded readback failed/);else assert.deepEqual(await work,{ok:true});
   assert.deepEqual(events,['acquire','retained-work','release']);assert.equal(leased,false);
  }
 }
});
