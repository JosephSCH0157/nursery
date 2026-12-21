import { handleHammerStudioRackRenderRequest, type HammerRackNativeRunner, type HammerRenderRequestContext } from "../scripts/hammer-studio-rack-render";
import { detectHammerMediaRuntime } from "../scripts/hammer-media-runtime";

// Internal worker entry point only. The caller supplies an authenticated Tongs context,
// never paths, provider credentials, arbitrary FFmpeg arguments or a client-supplied origin.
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

export async function renderHammerLinuxAudio(body: unknown, context: Pick<HammerRenderRequestContext,
  "origin" | "authorization" | "userAuthorization" | "commitFinalAudioMaster">) {
  if (!context.userAuthorization || !context.origin) throw new Error("Authenticated Tongs audio context required");
  return handleHammerStudioRackRenderRequest(body, {
    origin: context.origin, authorization: context.authorization, userAuthorization: context.userAuthorization,
    commitFinalAudioMaster: context.commitFinalAudioMaster, native: await loadHammerLinuxRunner(),
  });
}
