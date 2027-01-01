import { handleHammerStudioRackRenderRequest, type HammerRackNativeRunner } from "../scripts/hammer-studio-rack-render";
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
