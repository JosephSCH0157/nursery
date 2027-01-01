import { normalizeStudioRackRenderRequest, handleHammerStudioRackRenderRequest, type HammerRackNativeRunner } from "../scripts/hammer-studio-rack-render";
import { detectHammerMediaRuntime } from "../scripts/hammer-media-runtime";

// Internal compute only. No Tongs credentials, filesystem paths or registration rights.
export async function loadHammerLinuxRunner(): Promise<HammerRackNativeRunner> {
  if (process.platform !== "linux") throw new Error("Forge media worker requires Linux");
  const commandPath = "/app/media-command.mjs";
  const inputPath = "/app/media-input.mjs";
  const { runMediaCommand: run } = await import(commandPath) as { runMediaCommand: HammerRackNativeRunner["run"] };
  const { identifyMedia, mediaInputArgs } = await import(inputPath) as {
    identifyMedia: (bytes: Buffer) => unknown; mediaInputArgs: (descriptor: unknown) => string[];
  };
  const verified = new Set<string>();
  for (const name of ["ffmpeg", "ffprobe"] as const) {
    const result = await run(name, ["-version"], 5000);
    if (!result.stdout.startsWith(name + " version 6.1.6 ")) throw new Error("Unexpected Forge audio runtime");
    verified.add(name);
  }
  return { run, input: bytes => mediaInputArgs(identifyMedia(bytes)),
    runtime: detectHammerMediaRuntime({}, { probeBinary: name => verified.has(name) }) };
}


import { packAudio, unpackAudio } from "./hammer-audio-wire";

export async function computeReferencedAudio(metadata:unknown,files:{head:Buffer;path:string;sha256:string}[],signal:AbortSignal,dir:string,available:number,asyncJob=false) {
  const native=await loadHammerLinuxRunner();
  const run=native.run as (cmd:string,args:string[],limit:number,signal:AbortSignal,watchProgress:boolean)=>ReturnType<HammerRackNativeRunner["run"]>;
  native.run=(cmd,args,limit)=>run(cmd,args,limit,signal,asyncJob && cmd==='ffmpeg' && limit===120000);
  native.staged=new Map(files.map(file=>[file.head,file]));
  const request=normalizeStudioRackRenderRequest(metadata);
  if(!request || request.render_purpose!=="final" || request.monitor_only)throw Error("Expected a final.");
  const enabled=request.dsp_plan.operations.filter(op=>op.enabled);
  // Units of one complete PCM16 pass. A float uses two. At most two
  // passes coexist, or one float input, one control track and one final.
  const gain=enabled.some(op=>op.parameters.static_gain);
  const selective=enabled.some(op=>op.parameters.selective);
  const passes= gain && selective ? 4 : gain || selective ? 3 :
    enabled.some(op=>op.id==="loudness_normalization"||op.id==="output_limiter") ? 2 : 1;
  native.waves={dir,signal,limit:Math.min(1024**3,Math.floor((available-1024**2)/passes)),outputs:new Map()};
  let output:Buffer|undefined;
  const result=await handleHammerStudioRackRenderRequest(metadata,{
    origin:"",authorization:null,userAuthorization:null,native,
    workerInput:{bytes:files[0]!.head,extras:files.slice(1).map(file=>file.head),capture:bytes=>{output=bytes;}},
  });
  const data=result.payload.data;
  if(!output || data?.status!=="processed" || output.length>256*1024**2){
    if(/exceeds the (?:bounded render size|verified working space)/.test(data?.failure_reason ?? ""))
      throw Object.assign(Error("Audio capacity"),{statusCode:413});
    throw Error("Exact file render failed.");
  }
  const wave=native.waves?.outputs.get(output);
  if(native.waves && !wave)throw Error("Missing audio file.");
  return {header:packAudio(data,Buffer.alloc(0)),output,wave};
}

export async function computeAudio(input: Buffer) {
  const { metadata, bytes } = unpackAudio(input);
  const { lengths = [bytes.length], bookends = [] } = metadata as {lengths?: number[];bookends?: unknown[]};
  if (!Array.isArray(lengths) || !Array.isArray(bookends) || lengths.length > 3 || lengths.length !== 1 + bookends.length
    || lengths.some(n => !Number.isSafeInteger(n) || n <= 0) || lengths.reduce((a,b)=>a+b,0) !== bytes.length)
    throw Error("Invalid package boundaries");
  let offset = lengths[0]!;
  const extras = lengths.slice(1).map(size => bytes.subarray(offset, offset += size));
  let output: Buffer | undefined;
  const result = await handleHammerStudioRackRenderRequest(metadata, {
    origin: "", authorization: null, userAuthorization: null,
    native: await loadHammerLinuxRunner(),
    workerInput: { bytes: bytes.subarray(0,lengths[0]), extras, capture: value => { output = value; } },
  });
  const data = result.payload.data;
  if (!output || data?.status !== "processed") throw new Error("Exact render failed.");
  return packAudio(data, output);
}
