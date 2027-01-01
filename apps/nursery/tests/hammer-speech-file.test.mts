import assert from "node:assert/strict";
import test from "node:test";
import {mkdtemp,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {speechEnvelope,writeSpeechEnvelope} from "../scripts/hammer-speech-envelope";
import {inspectWave,waveLayout} from "../server/hammer-wave-file";

for(const stride of [4,8])test("File-backed selective de-essing preserves block edges for stride "+stride,async()=>{
  const samples=135173,header=stride===4?44:68;
  const wav=Buffer.alloc(header+stride*samples);
  wav.write("RIFF");wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);
  wav.writeUInt32LE(header-28,16);wav.writeUInt16LE(stride===4?1:65534,20);
  wav.writeUInt16LE(2,22);wav.writeUInt32LE(48000,24);wav.writeUInt32LE(stride*48000,28);
  wav.writeUInt16LE(stride,32);wav.writeUInt16LE(stride*4,34);
  if(stride===8){
    wav.writeUInt16LE(22,36);wav.writeUInt16LE(32,38);
    wav.write("0300000000001000800000aa00389b71",44,"hex");
    assert.throws(()=>waveLayout(wav,wav.length));
  }
  wav.write("data",header-8);wav.writeUInt32LE(samples*stride,header-4);
  for(let i=0;i<samples;i++){
    const hz=(i>59000&&i<70000)||i>=129000?6800:300;
    const v=Math.round(22000*Math.sin(2*Math.PI*i*hz/48000));
    if(stride===4)wav.writeInt16LE(v,header+i*stride);
    else wav.writeFloatLE(v/32768,header+i*stride);
  }
  const dir=await mkdtemp(join(tmpdir(),"hammer-mask-test-"));
  const path=join(dir,"wave"),target=join(dir,"mask");
  try{
    const signal=new AbortController().signal;
    await writeFile(path,wav);
    const receipt=await inspectWave(path,signal,stride===8);
    assert.equal(receipt.sha256,createHash("sha256").update(wav).digest("hex"));
    await writeSpeechEnvelope(receipt,target,signal);
    const result=await readFile(target);
    assert.deepEqual(result,await speechEnvelope(wav));
    assert.equal(result.length,samples*4);
    for(const i of [61439,61440,65535,65536,131072])assert.ok(result.readFloatLE(i*4)>.95);
    assert.equal(result.readFloatLE(35000*4),0);
    await assert.rejects(writeSpeechEnvelope(receipt,target+".cancelled",AbortSignal.abort()));
  }finally{await rm(dir,{recursive:true,force:true});}
});
