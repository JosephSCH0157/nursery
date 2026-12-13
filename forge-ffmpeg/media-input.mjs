// Container selection comes from bytes only. Playlists, manifests, concat and
// image-sequence demuxers are not accepted inputs, regardless of MIME/filename.
const invalid = () => Object.assign(new Error('Unsupported self-contained media container.'), {statusCode:415});
export function identifyMedia(bytes, {image=false, wavOnly=false}={}) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12) throw invalid();
  const at=(s,n=0)=>bytes.subarray(n,n+s.length).equals(Buffer.from(s,'binary'));
  let type;
  if (at('RIFF') && at('WAVE',8)) type={extension:'.wav',format:'wav'};
  else if (!wavOnly) {
    if (at('\x89PNG\r\n\x1a\n')) type={extension:'.png',format:'png_pipe',image:true};
    else if (at('\xff\xd8\xff')) type={extension:'.jpg',format:'jpeg_pipe',image:true};
    else if (at('RIFF') && at('WEBP',8)) type={extension:'.webp',format:'webp_pipe',image:true};
    else if (at('\x1a\x45\xdf\xa3')) type={extension:'.webm',format:'matroska'};
    else if (['ftyp','moov','mdat','wide','free','skip'].some(s=>at(s,4))
      && (bytes.readUInt32BE(0)===0 || bytes.readUInt32BE(0)===1 || bytes.readUInt32BE(0)>=8 && bytes.readUInt32BE(0)<=bytes.length)) type={extension:'.mp4',format:'mov'};
    else if (at('RIFF') && at('AVI ',8)) type={extension:'.avi',format:'avi'};
    else if (at('fLaC')) type={extension:'.flac',format:'flac'};
    else if (at('OggS')) type={extension:'.ogg',format:'ogg'};
    else if (at('FORM') && (at('AIFF',8)||at('AIFC',8))) type={extension:'.aiff',format:'aiff'};
    else if (at('caff')) type={extension:'.caf',format:'caf'};
    else if (bytes[0]===0xff && (bytes[1]&0xf6)===0xf0) type={extension:'.aac',format:'aac'};
    else if (at('ID3') || bytes[0]===0xff && (bytes[1]&0xe0)===0xe0 && (bytes[1]&6)!==0) type={extension:'.mp3',format:'mp3'};
    else if (bytes.length>=376 && bytes[0]===0x47 && bytes[188]===0x47) type={extension:'.ts',format:'mpegts'};
    else if (at('\x00\x00\x01\xba')) type={extension:'.mpeg',format:'mpeg'};
  }
  if (!type || Boolean(type.image)!==image) throw invalid();
  return Object.freeze(type);
}
export function mediaInputArgs(input) {
  // input is a server-created descriptor. Still reject unknown formats here.
  const formats=['wav','matroska','mov','avi','flac','ogg','aiff','caf','aac','mp3','mpegts','mpeg','png_pipe','jpeg_pipe','webp_pipe'];
  if (!formats.includes(input.format)) throw invalid();
  return ['-protocol_whitelist','file,pipe','-format_whitelist',input.format,'-f',input.format,
    ...(input.format==='mov'?['-enable_drefs','0','-use_absolute_path','0']:[])];
}
