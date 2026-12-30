import {readBoundedResponse,discardResponse} from "./server/bounded-response.js";
import {publicMediaFetch,validatePublicNetworkUrl,resolvePublicNetworkDestination} from "./server/public-network.js";
import {nativeBudget,runBoundedNative,mediaRequestSignal,type NativeBudget} from "./server/native-process.js";
import { mkdtemp, readFile, rm, writeFile, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,dirname,basename } from "node:path";
import sharp from "sharp";

const MAX_BROLL_BYTES = 250 * 1024 * 1024;
export const MAX_REFERENCE_IMAGE_BYTES = 16 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 30_000;
const MAX_FFPROBE_LINE_BYTES = 8 * 1024;

export type FetchedExternalMedia = {
  bytes: Uint8Array;
  finalUrl: string;
};

export type VerifiedBrollMedia = {
  bytes: Uint8Array;
  mimeType: string;
  width: number;
  height: number;
  durationMs: number | null;
  hasAudioStream?: boolean;
  hasVideoStream?: boolean;
};

export function validateExternalMediaUrl(value: string): URL {
  const url=new URL(value);
  if(url.protocol!=="https:")throw new Error("external_url_scheme_unsupported");
  if(url.username||url.password)throw new Error("external_url_credentials_unsupported");
  try{validatePublicNetworkUrl(value);}catch{throw new Error("external_url_private_network_denied");}
  return url;
}

// Compatibility preflight only; the native transport resolves/pins independently.
export async function assertSafeExternalMediaUrl(value:string):Promise<URL>{
 const url=validateExternalMediaUrl(value);await resolvePublicNetworkDestination(url);return url;
}

function detectMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp") return "video/mp4";
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  if (bytes.length >= 8 && bytes[0] === 0x89 && String.fromCharCode(...bytes.slice(1, 4)) === "PNG") return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WAVE") return "audio/wav";
  if (bytes.length >= 3 && String.fromCharCode(...bytes.slice(0, 3)) === "ID3") return "audio/mpeg";
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return "audio/mpeg";
  return null;
}

async function derivePacketDurationMs(path:string,budget:NativeBudget):Promise<number>{
 let carry="",packetCount=0,maxEndSeconds=0;
 const inspectLine=(raw:string)=>{const line=raw.trim();if(!line)return;if(Buffer.byteLength(line)>MAX_FFPROBE_LINE_BYTES)throw new Error("ffprobe_packet_line_too_large");if(++packetCount>250_000)throw new Error("ffprobe_packet_count_limit");
  const fields=new Map(line.split("|").map(field=>{const at=field.indexOf("=");return[field.slice(0,at),field.slice(at+1)];}));
  const pts=Number(fields.get("pts_time")),dts=Number(fields.get("dts_time")),duration=Number(fields.get("duration_time"));const start=Number.isFinite(pts)?pts:dts;
  if(!Number.isFinite(start)||start<0)return;const end=start+(Number.isFinite(duration)&&duration>=0?duration:0);if(Number.isFinite(end))maxEndSeconds=Math.max(maxEndSeconds,end);
 };
 await runBoundedNative("ffprobe",["-v","error","-max_alloc","67108864","-probesize","10485760","-analyzeduration","10000000","-protocol_whitelist","file,pipe","-show_entries","packet=pts_time,dts_time,duration_time","-of","compact=p=0:nk=0",path],budget,{stdoutBytes:16*1024*1024,onStdout:chunk=>{carry+=chunk.toString("utf8");const lines=carry.split(/\r?\n/);carry=lines.pop()??"";if(Buffer.byteLength(carry)>MAX_FFPROBE_LINE_BYTES)throw new Error("ffprobe_packet_line_too_large");for(const line of lines)inspectLine(line);}});
 if(carry)inspectLine(carry);if(!packetCount||maxEndSeconds<=0)throw new Error("ffprobe_packet_duration_invalid");return Math.round(maxEndSeconds*1000);
}

async function removeOwnedTempMedia(dir:string):Promise<void>{
  const owned=await realpath(dir),parent=await realpath(tmpdir());
  if(dirname(owned)!==parent||!basename(owned).startsWith("forge-broll-"))throw new Error("native_temp_scope_invalid");
  await rm(owned, { recursive: true, force: true,maxRetries:2,retryDelay:25 });
}
async function withTempMedia<T>(bytes: Uint8Array, extension: string, budget:NativeBudget, work: (path: string, dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "forge-broll-"));
  const path = join(dir, `media.${extension}`);
  try {
    budget.signal.throwIfAborted();await writeFile(path, bytes,{signal:budget.signal});
    return await work(path, dir);
  } finally {
    await removeOwnedTempMedia(dir);
  }
}

export async function inspectBrollMedia(bytes: Uint8Array, expected: "video" | "poster" | "audio", signal?:AbortSignal): Promise<VerifiedBrollMedia> {
  if (!bytes.length || bytes.length > MAX_BROLL_BYTES) throw new Error("broll_media_size_invalid");
  const mimeType = detectMime(bytes);
  // Browser recordings use the same EBML signature for audio and video.
  // Treat the requested type as provisional until the bounded stream probe.
  const audioWebm = expected === "audio" && mimeType === "video/webm";
  const effectiveMime = audioWebm ? "audio/webm"
    : expected === "audio" && mimeType === "video/mp4" ? "audio/mp4" : mimeType;
  if (!effectiveMime || (expected === "video" ? !effectiveMime.startsWith("video/") : expected === "audio" ? !effectiveMime.startsWith("audio/") : !effectiveMime.startsWith("image/"))) throw new Error("broll_media_signature_invalid");
  if (expected === "poster") {
    if (bytes.byteLength > MAX_REFERENCE_IMAGE_BYTES) throw new Error("reference_image_size_limit");
    const metadata = await sharp(bytes, { limitInputPixels: 16 * 1024 * 1024, sequentialRead: true }).metadata();
    if (!metadata.width || !metadata.height) throw new Error("broll_poster_metadata_invalid");
    if (metadata.width > 8192 || metadata.height > 8192 || metadata.width * metadata.height > 16 * 1024 * 1024
      || (metadata.pages ?? 1) !== 1) throw new Error("reference_image_pixel_limit");
    return { bytes, mimeType: effectiveMime, width: metadata.width, height: metadata.height, durationMs: null };
  }
  const extension = effectiveMime === "video/mp4" || effectiveMime === "audio/mp4" ? "mp4"
    : effectiveMime === "audio/wav" ? "wav" : effectiveMime === "audio/mpeg" ? "mp3" : "webm";
  const budget=nativeBudget(signal);
  return await withTempMedia(bytes, extension,budget, async (path) => {
    const output = await runBoundedNative("ffprobe", ["-v", "error", "-max_alloc","134217728","-protocol_whitelist","file,pipe","-show_entries", "stream=codec_type,codec_name,width,height:format=duration,format_name", "-of", "json", path],budget);
    const parsed = JSON.parse(output) as { streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>; format?: { duration?: string; format_name?: string } };
    const streams = parsed.streams ?? [];
    const videoStream = streams.find((stream) => stream.codec_type === "video");
    const hasAudioStream = streams.some((stream) => stream.codec_type === "audio");
    const hasVideoStream = Boolean(videoStream);
    if (audioWebm && (!parsed.format?.format_name?.split(",").includes("webm") ||
      !hasAudioStream || streams.some(s => s.codec_type !== "audio" || !["opus", "vorbis"].includes(s.codec_name ?? "")))) {
      throw new Error("broll_timed_media_metadata_invalid");
    }
    const containerDurationSeconds = Number(parsed.format?.duration ?? 0);
    const durationMs = Number.isFinite(containerDurationSeconds) && containerDurationSeconds > 0
      ? Math.round(containerDurationSeconds * 1000)
      : effectiveMime === "video/webm" || audioWebm
        ? await derivePacketDurationMs(path,budget)
        : 0;
    if (!Number.isFinite(durationMs) || durationMs <= 0
      || (expected === "audio" && !hasAudioStream)
      || (expected === "video" && (!hasVideoStream || !videoStream?.width || !videoStream.height))) {
      throw new Error("broll_timed_media_metadata_invalid");
    }
    return {
      bytes, mimeType: effectiveMime, width: videoStream?.width ?? 0, height: videoStream?.height ?? 0,
      durationMs, hasAudioStream, hasVideoStream,
    };
  });
}

export async function deriveBrollPoster(video: VerifiedBrollMedia, signal?:AbortSignal): Promise<VerifiedBrollMedia> {
  if (!video.mimeType.startsWith("video/")) throw new Error("broll_video_required");
  const budget=nativeBudget(signal);
  return await withTempMedia(video.bytes, video.mimeType === "video/mp4" ? "mp4" : "webm",budget, async (path, dir) => {
    const posterPath = join(dir, "poster.jpg");
    await runBoundedNative("ffmpeg", ["-v", "error", "-max_alloc","134217728","-protocol_whitelist","file,pipe","-threads","1","-ss", "0.1", "-i", path, "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-y", posterPath],budget);
    return inspectBrollMedia(new Uint8Array(await readFile(posterPath)), "poster");
  });
}

export async function fetchExternalBrollMedia(value: string, fetchImpl: typeof fetch = publicMediaFetch, signal?:AbortSignal): Promise<VerifiedBrollMedia> {
  const fetched = await fetchExternalMediaBytes(value, fetchImpl,signal);
  return inspectBrollMedia(fetched.bytes, "video",signal);
}

export async function fetchExternalMediaBytes(value: string, fetchImpl: typeof fetch = publicMediaFetch, requestSignal?:AbortSignal, maxBytes=MAX_BROLL_BYTES): Promise<FetchedExternalMedia> {
  let url = validateExternalMediaUrl(value);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const signal=AbortSignal.any([requestSignal??mediaRequestSignal.getStore()??new AbortController().signal,AbortSignal.timeout(FETCH_TIMEOUT_MS)]);
    const response = await fetchImpl(url, { redirect: "manual", signal });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await discardResponse(response);
      if (!location || redirects === 3) throw new Error("external_redirect_invalid");
      url = validateExternalMediaUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) {await discardResponse(response);throw new Error(`external_fetch_failed:${response.status}`);}
    const bytes=await readBoundedResponse(response,Math.min(maxBytes,MAX_BROLL_BYTES),{signal,errorCode:"external_media_too_large"});
    return { bytes, finalUrl: url.toString() };
  }
  throw new Error("external_redirect_invalid");
}
