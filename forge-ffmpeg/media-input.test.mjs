import test from 'node:test';
import assert from 'node:assert/strict';
import {identifyMedia,mediaInputArgs} from './media-input.mjs';
import {runMediaCommand} from './media-command.mjs';
test('inert manifest, text, JSON, BOM and unknown binary bodies cannot select a native container',()=>{
  for(const value of ['#EXTM3U\n#EXT-X-VERSION:3\n','[playlist]\nNumberOfEntries=0\n','ffconcat version 1.0\n','<MPD></MPD>','{"format":"mov"}','\ufeff#EXTM3U\n',Buffer.alloc(80)])
    assert.throws(()=>identifyMedia(Buffer.from(value)),e=>e.statusCode===415);
});
test('binary media admission and native restrictions preserve common self-contained containers',()=>{
  for(const [header,format] of [['RIFF1234WAVE','wav'],['RIFF1234AVI ','avi'],['fLaC12345678','flac'],['OggS12345678','ogg'],['ID3123456789','mp3'],['FORM1234AIFF','aiff'],['caff12345678','caf'],['\x1a\x45\xdf\xa312345678','matroska']]){
    const input=identifyMedia(Buffer.from(header,'binary'));
    assert.equal(input.format,format);
    assert.deepEqual(mediaInputArgs(input).slice(0,6),['-protocol_whitelist','file,pipe','-format_whitelist',format,'-f',format]);
  }
  const mov=Buffer.alloc(32);mov.writeUInt32BE(32);mov.write('ftyp',4);
  assert.deepEqual(mediaInputArgs(identifyMedia(mov)).slice(-4),['-enable_drefs','0','-use_absolute_path','0']);
  assert.throws(()=>mediaInputArgs({format:'hls'}));
});
test('replacement images and canonical audio cannot be interchanged',()=>{
  const png=Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n','binary'),Buffer.alloc(20)]);
  const wav=Buffer.from('RIFF1234WAVE');
  assert.equal(identifyMedia(png,{image:true}).format,'png_pipe');
  assert.equal(identifyMedia(wav,{wavOnly:true}).format,'wav');
  assert.throws(()=>identifyMedia(png));assert.throws(()=>identifyMedia(wav,{image:true}));
  assert.throws(()=>identifyMedia(png,{wavOnly:true}));
});
test('native work has no platform or command fallback',async()=>{
  await assert.rejects(runMediaCommand('unknown',[],100),e=>e.statusCode===503);
  if(process.platform!=='linux')await assert.rejects(runMediaCommand('ffprobe',[],100),e=>e.statusCode===503);
});
