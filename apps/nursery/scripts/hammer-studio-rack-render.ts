import {inspectWave,waveLimit,type WaveReceipt} from "../server/hammer-wave-file";
import { checkCrossfades, mixCrossfades } from "../../hammer/src/editor/hammerCrossfadeAudio";
import { checkFades, fadeFilters } from "../../hammer/src/editor/hammerAudioFade";
import { checkedBookends, matchesBookends, type Bookend } from "../../hammer/src/lib/hammerAudioBookends";
import { pcmData, speechEnvelope, writeSpeechEnvelope, speechFilter } from "./hammer-speech-envelope";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import type { IncomingMessage } from "node:http";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AdmittedLocalMediaReader } from "./hammer-dev-media-guard";
import { detectHammerMediaRuntime } from "./hammer-media-runtime";
import type {
  HammerStudioRackRenderRequest,
  HammerStudioRackRenderResponse,
} from "../../hammer/src/editor/hammerStudioRackRenderApi";
import { normalizeHammerStudioRackState, isHammerStudioRackIdentity, type HammerStudioRackState } from "../../hammer/src/editor/hammerStudioRack";
import {
  buildHammerTimelineAudioRenderPlan,
  type HammerAudioTimelineSegmentInput,
} from "../../hammer/src/editor/hammerAudioTimelineRenderPlan";
import { buildHammerExactDspFfmpegPlan, buildHammerStudioRackFfmpegPlan } from "../../hammer/src/editor/hammerStudioRackFfmpegPlan";
import type { HammerFinalAudioMasterAuthority, HammerFinalAudioRenderIdentity } from "../../hammer/src/composition/hammerFinalAudioAuthority";
import { buildHammerExactAudioRenderReceipt, HAMMER_AUDIO_ALGORITHM_VERSIONS, type HammerExactAudioLoudnessReceiptV1, type HammerLoudnessMeasurementV1 } from "../../hammer/src/editor/hammerExactAudioReceipt";
import { buildHammerAudioDspPlan, buildHammerAudioRenderIdentity, canonicalHammerAudioJson, type HammerAudioDspPlanV1, type HammerAudioRenderIdentityV1 } from "../../hammer/src/editor/hammerAudioDspPlan";

type HammerStudioRackRenderRouteResult = {
  status: number;
  payload: {
    ok: boolean;
    data?: HammerStudioRackRenderResponse;
    error?: { message: string };
  };
};

export type HammerRackNativeRunner = {
  runtime: ReturnType<typeof detectHammerMediaRuntime>;
  run: (command: "ffmpeg" | "ffprobe", args: string[], timeout: number) => Promise<{ stdout: string; stderr: string }>;
  input: (bytes: Buffer) => string[];
  // Internal references only. Buffer identity is issued by the verified Linux
  // stager and can never come from a JSON request or creator-supplied path.
  staged?: ReadonlyMap<Buffer,{path:string;sha256:string}>;
  // Temporary files are owned by the enclosing request and removed together.
  waves?: {dir:string;signal:AbortSignal;limit:number;outputs:Map<Buffer,WaveReceipt>};
};

export type HammerFileReference = {url:string;path:string;bytes:number;sha256:string};
export type VerifiedWave={checkTime:()=>void;file:Blob;sha256:string;durationMs:number;signal:AbortSignal};
export type HammerRenderRequestContext = {
  commitWave?: (request:NormalizedStudioRackRenderRequest,path:string,wave:VerifiedWave,payload:Record<string,string|number|null>,checkOnly:boolean)=>Promise<void>;
  fileInputs?: (request:NormalizedStudioRackRenderRequest)=>Promise<HammerFileReference[]>;
  native?: HammerRackNativeRunner;
  packagePath?: (scope: {workspace_id: string; workpiece_id: string}, part: Bookend) => Promise<string>;
  workerInput?: { extras?: Buffer[]; bytes: Buffer; capture: (bytes: Buffer) => void };
  tongs?: (url: URL, init: RequestInit) => Promise<Response>;
  origin: string;
  authorization: string | null;
  userAuthorization: string | null;
  readLocalMedia?: AdmittedLocalMediaReader;
  commitFinalAudioMaster?: (args: {
    request: NormalizedStudioRackRenderRequest;
    identity: HammerFinalAudioRenderIdentity;
    outputWorkpiecePath: string;
    bytes: Buffer | VerifiedWave;
    publishWave?:(checkOnly:boolean)=>Promise<void>;
    durationMs: number;
    mimeType: string;
    renderEvidence: Record<string, unknown>;
  }) => Promise<HammerFinalAudioMasterAuthority>;
};

type NormalizedStudioRackRenderRequest = Omit<
  HammerStudioRackRenderRequest,
  "local_root_abs" | "local_relpath" | "canonical_workpiece_path" | "mime_type"
> & {
  timeline_segments: HammerAudioTimelineSegmentInput[];
  local_root_abs: string | null;
  local_relpath: string | null;
  canonical_workpiece_path: string | null;
  mime_type: string | null;
};

type LoadedSourceMedia = {
  sourceLabel: string;
  sourceExtension: string;
  sourceBytes: Buffer;
  canonicalWorkpiecePath: string | null;
  localRootAbs: string | null;
};

const OUTPUT_MIME_TYPE = "audio/wav";
const MAX_SOURCE_BYTES = 256 * 1024 * 1024;
const CANONICAL_MEDIA_FETCH_TIMEOUT_MS = 60_000;
const FFMPEG_PROCESS_TIMEOUT_MS = 2 * 60 * 1000;
const FFPROBE_PROCESS_TIMEOUT_MS = 30_000;
const CUT_SEAM_FADE_SEC = 0.006;

function readTrimmed(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function readBitRate(value: unknown): number | null {
  const parsed = toFiniteNumberOrNull(value);
  return parsed != null && parsed > 0 ? Math.round(parsed) : null;
}

async function probeInputAudioWithFfprobe(args: {
  native?: HammerRackNativeRunner;
  ffprobeBin: string;
  bytes: Buffer;
  sourceExtension: string;
  sourceLabel: string;
}): Promise<{
  codec: string | null;
  sampleRate: number | null;
  channels: number | null;
  durationSec: number | null;
  bitRate: number | null;
}> {
  const tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "hammer-studio-rack-ffprobe-"));
  const safeExtension = args.sourceExtension || ".bin";
  const staged=args.native?.staged?.get(args.bytes);
  const inputPath = staged?.path ?? path.join(tempRoot, `input${safeExtension}`);
  try {
    if(!staged) await fsPromises.writeFile(inputPath, args.bytes);
    const probeJson = args.native ? (await args.native.run("ffprobe", [
      "-v", "error", ...args.native.input(args.bytes), "-select_streams", "a:0",
      "-show_entries", "stream=codec_name,sample_rate,channels,duration,bit_rate:format=duration,bit_rate",
      "-of", "json", inputPath,
    ], FFPROBE_PROCESS_TIMEOUT_MS)).stdout : await new Promise<string>((resolve, reject) => {
      const child = spawn(
        args.ffprobeBin,
        [
          "-v",
          "error",
          "-select_streams",
          "a:0",
          "-show_entries",
          "stream=codec_name,sample_rate,channels,duration,bit_rate:format=duration,bit_rate",
          "-of",
          "json",
          inputPath,
        ],
        {
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        },
      );

      let stdout = "";
      let stderr = "";
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, FFPROBE_PROCESS_TIMEOUT_MS);

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        const next = chunk.toString("utf8");
        if (stderr.length < 16_384) {
          stderr += next.slice(0, 16_384 - stderr.length);
        }
      });
      child.on("error", (error: unknown) => {
        clearTimeout(timeoutId);
        reject(error);
      });
      child.on("close", (code: number | null) => {
        clearTimeout(timeoutId);
        if (timedOut) {
          reject(new Error("Hammer Studio Rack ffprobe timed out."));
          return;
        }
        if (code === 0) {
          resolve(stdout);
          return;
        }
        reject(new Error(stderr.trim() || `Hammer Studio Rack ffprobe failed for ${args.sourceLabel}.`));
      });
    });

    const parsed = JSON.parse(probeJson) as {
      streams?: Array<Record<string, unknown>>;
      format?: Record<string, unknown>;
    };
    const stream = Array.isArray(parsed.streams) ? parsed.streams[0] ?? {} : {};
    const format = parsed.format ?? {};
    const streamDuration = toFiniteNumberOrNull(stream.duration);
    const formatDuration = toFiniteNumberOrNull(format.duration);
    return {
      codec: readTrimmed(stream.codec_name),
      sampleRate: toFiniteNumberOrNull(stream.sample_rate),
      channels: toFiniteNumberOrNull(stream.channels),
      durationSec: streamDuration ?? formatDuration,
      bitRate: readBitRate(stream.bit_rate) ?? readBitRate(format.bit_rate),
    };
  } finally {
    await fsPromises.rm(tempRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}

function readObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readErrorMessage(payload: unknown, fallback: string): string {
  const row = readObject(payload);
  const error = readObject(row?.error);
  return readTrimmed(error?.message)
    ?? readTrimmed(row?.message)
    ?? readTrimmed(row?.detail)
    ?? fallback;
}

function readHeaderString(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return readTrimmed(value[0]);
  }
  return readTrimmed(value);
}

function createTimeoutAbortController(timeoutMs: number): {
  controller: AbortController;
  dispose: () => void;
} {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  return {
    controller,
    dispose: () => clearTimeout(timeoutId),
  };
}

function createFailedResponse(args: {
  request: NormalizedStudioRackRenderRequest;
  resolvedBackend: "native" | "ffmpeg";
  reason: string;
  summary?: Record<string, string | number | boolean | null>;
}): HammerStudioRackRenderResponse {
  return {
    status: "failed",
    requested_backend: args.request.requested_backend,
    resolved_backend: args.resolvedBackend,
    processed_at: null,
    output_local_relpath: null,
    output_workpiece_path: null,
    output_mime_type: null,
    output_duration_ms: null,
    failure_reason: args.reason,
    settings_summary: {
      ...args.summary,
    },
    canonical_audio_master: null,
    exact_audio_receipt: null,
  };
}

function createSkippedResponse(args: {
  request: NormalizedStudioRackRenderRequest;
  resolvedBackend: "native" | "ffmpeg";
  reason: string;
  summary?: Record<string, string | number | boolean | null>;
}): HammerStudioRackRenderResponse {
  return {
    status: "skipped",
    requested_backend: args.request.requested_backend,
    resolved_backend: args.resolvedBackend,
    processed_at: null,
    output_local_relpath: null,
    output_workpiece_path: null,
    output_mime_type: null,
    output_duration_ms: null,
    failure_reason: args.reason,
    settings_summary: {
      ...args.summary,
    },
    canonical_audio_master: null,
    exact_audio_receipt: null,
  };
}

export function normalizeStudioRackRenderRequest(body: unknown): NormalizedStudioRackRenderRequest | null {
  const row = readObject(body);
  if (!row) return null;
  const workspaceId = readTrimmed(row.workspace_id);
  const workpieceId = readTrimmed(row.workpiece_id);
  const mediaKind = readTrimmed(row.media_kind);
  const requestedBackend = readTrimmed(row.requested_backend);
  const timelineSegments: HammerAudioTimelineSegmentInput[] = Array.isArray(row.timeline_segments)
    ? row.timeline_segments.reduce<HammerAudioTimelineSegmentInput[]>((acc, value) => {
      const segment = readObject(value);
      const segmentId = readTrimmed(segment?.segment_id);
      const startSec = readNumber(segment?.start_sec);
      const endSec = readNumber(segment?.end_sec);
      if (!segmentId || startSec == null || endSec == null) return acc;
      acc.push({
        segment_id: segmentId,
        start_sec: startSec,
        end_sec: endSec,
        is_disabled: segment?.is_disabled === true,
        ...(segment?.is_muted === true ? { is_muted: true } : {}),
        gain_db: readNumber(segment?.gain_db) ?? 0,
      });
      return acc;
    }, [])
    : [];
  const rackState = row.rack_state ? normalizeHammerStudioRackState(row.rack_state) : null;
  const dspPlan = readObject(row.dsp_plan) as unknown as HammerAudioDspPlanV1 | null;
  const renderIdentity = readObject(row.render_identity) as unknown as HammerAudioRenderIdentityV1 | null;
  const renderPurpose = readTrimmed(row.render_purpose);
  const identityRow = readObject(row.final_audio_identity);
  const podcastMasterRow = readObject(row.podcast_master);
  const finalAudioIdentity = identityRow ? {
    recording_revision_id: readTrimmed(identityRow.recording_revision_id) ?? "",
    composition_revision: readNumber(identityRow.composition_revision) ?? 0,
    composition_fingerprint: readTrimmed(identityRow.composition_fingerprint) ?? "",
    render_job_id: readTrimmed(identityRow.render_job_id) ?? "",
    render_plan_fingerprint: readTrimmed(identityRow.render_plan_fingerprint) ?? "",
    operation_fingerprint: readTrimmed(identityRow.operation_fingerprint) ?? "",
    renderer_version: readTrimmed(identityRow.renderer_version) ?? "",
    output_profile_id: readTrimmed(identityRow.output_profile_id) ?? "",
  } satisfies HammerFinalAudioRenderIdentity : null;
  const podcastMaster = podcastMasterRow ? {
    noise_cleanup: readTrimmed(podcastMasterRow.noise_cleanup) === "light" ? "light" as const : "off" as const,
    normalization_lufs: readNumber(podcastMasterRow.normalization_lufs) ?? -16,
    compression_amount: readTrimmed(podcastMasterRow.compression_amount) === "light" ? "light" as const : "medium" as const,
    limiter_ceiling_dbtp: readNumber(podcastMasterRow.limiter_ceiling_dbtp) ?? -1,
  } : null;
  if (
    !workspaceId
    || !workpieceId
    || !mediaKind
    || (requestedBackend !== "native" && requestedBackend !== "ffmpeg")
    || timelineSegments.length === 0
    || !rackState || !dspPlan || !renderIdentity || !readTrimmed(dspPlan.dspFingerprint) || !readTrimmed(renderIdentity.renderFingerprint)
    || (renderPurpose === "final" && (!finalAudioIdentity || !finalAudioIdentity.recording_revision_id || finalAudioIdentity.composition_revision <= 0 || !/^[0-9a-f]{64}$/.test(finalAudioIdentity.operation_fingerprint)))
  ) {
    return null;
  }

  const plan = buildHammerAudioDspPlan(rackState, { podcastMaster });
  const identity = buildHammerAudioRenderIdentity({
    sourceIdentity: renderIdentity.sourceIdentity, historyHead: renderIdentity.historyHead,
    timelineIdentity: renderIdentity.timelineIdentity, dspFingerprint: plan.dspFingerprint,
  });
  if (!readTrimmed(identity.sourceIdentity) || !readTrimmed(identity.historyHead) || !readTrimmed(identity.timelineIdentity)
    || canonicalHammerAudioJson(plan) !== canonicalHammerAudioJson(dspPlan)
    || canonicalHammerAudioJson(identity) !== canonicalHammerAudioJson(renderIdentity)
    || (renderPurpose === "final" && (finalAudioIdentity?.recording_revision_id !== identity.sourceIdentity
      || finalAudioIdentity?.render_plan_fingerprint !== identity.timelineIdentity
      || finalAudioIdentity?.renderer_version !== identity.rendererVersion))) return null;
  return {
    workspace_id: workspaceId,
    workpiece_id: workpieceId,
    media_kind: mediaKind as HammerStudioRackRenderRequest["media_kind"],
    requested_backend: requestedBackend,
    timeline_segments: timelineSegments,
    rack_state: rackState as HammerStudioRackState,
    dsp_plan: plan,
    render_identity: identity,
    source_sha256: readTrimmed(row.source_sha256),
    monitor_only: row.monitor_only === true && renderPurpose !== "final",
    render_purpose: renderPurpose === "final" ? "final" : "preview",
    ...(row.crossfades !== undefined ? {crossfades:checkCrossfades(row.crossfades)} : {}),
    ...(row.fades !== undefined ? { fades: checkFades(row.fades) } : {}),
    ...(row.bookends !== undefined ? { bookends: checkedBookends(row.bookends) } : {}),
    final_audio_identity: finalAudioIdentity,
    podcast_master: podcastMaster,
    local_root_abs: readTrimmed(row.local_root_abs),
    local_relpath: readTrimmed(row.local_relpath),
    canonical_workpiece_path: readTrimmed(row.canonical_workpiece_path),
    mime_type: readTrimmed(row.mime_type),
  };
}

function sanitizeSlug(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function buildArtifactRelpath(request: NormalizedStudioRackRenderRequest, sourceLabel: string): string {
  const sourceToken = request.canonical_workpiece_path
    ?? request.local_relpath
    ?? sourceLabel;
  const extensionless = path.basename(sourceToken, path.extname(sourceToken));
  const hash = crypto
    .createHash("sha1")
    .update(`${request.workpiece_id}:${sourceToken}:${request.render_identity.renderFingerprint}`)
    .digest("hex")
    .slice(0, 12);
  const filename = `${sanitizeSlug(extensionless) || "source"}--${hash}.wav`;
  return ["hammer", "render", "studio-rack", sanitizeSlug(request.workpiece_id) || "workpiece", filename].join("/");
}

async function renderWaveBufferWithFfmpeg(args: {
  native?: HammerRackNativeRunner;
  sourceBytes: Buffer;
  sourceExtension: string;
  sourceLabel: string;
  ffmpegBin: string;
  filterComplex: string;
  outputLabel: string;
  floating?: boolean;
  extras?: Buffer[];
  mask?: Buffer | "file";
}): Promise<Buffer> {
  const tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "hammer-studio-rack-render-"));
  const safeExtension = args.sourceExtension || ".bin";
  const waves=args.native?.waves;
  const staged=waves?.outputs.get(args.sourceBytes) ?? args.native?.staged?.get(args.sourceBytes);
  const inputPath = staged?.path ?? path.join(tempRoot, `input${safeExtension}`);
  const outputPath = waves ? path.join(waves.dir,"program-"+crypto.randomUUID()+".wav") : path.join(tempRoot, "studio-rack-render.wav");
  try {
    if(!staged) await fsPromises.writeFile(inputPath, args.sourceBytes);

    const control = path.join(tempRoot, "control.f32");
    if(waves && (waves.outputs.size>=2 || !staged))throw Error("Unexpected audio pass.");
    if(args.mask==="file"){
      const track=waves?.outputs.get(args.sourceBytes);
      if(!waves || !track)throw Error("Unverified control source.");
      await writeSpeechEnvelope(track,control,waves.signal);
    }else if(args.mask)await fsPromises.writeFile(control,args.mask);
    const extraInputs: string[] = [];
    for (const [index, bytes] of (args.extras ?? []).entries()) {
      if (!args.native) throw Error("Bookends require the authenticated Linux worker");
      const extra=args.native.staged?.get(bytes);
      const file = extra?.path ?? path.join(tempRoot, "part" + index);
      if(!extra) await fsPromises.writeFile(file, bytes);
      extraInputs.push(...args.native.input(bytes), "-i", file);
    }
    const ffmpegArgs = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      ...(args.native?.input(args.sourceBytes) ?? []),
      "-i",
      inputPath,
      ...extraInputs,
      ...(args.mask ? ["-f", "f32le", "-ar", "48000", "-ac", "1", "-i", control] : []),
      "-vn",
      ...(args.filterComplex ? ["-filter_complex", args.filterComplex] : []),
      ...(args.filterComplex ? ["-map", `[${args.outputLabel}]`] : ["-map", "0:a:0"]),
      "-acodec",
      args.floating ? "pcm_f32le" : "pcm_s16le",
      "-ar",
      "48000",
      "-ac",
      "2",
      ...(waves ? ["-fs",String(waves.limit*(args.floating?2:1))] : []),
      outputPath,
    ];

    if (args.native) await args.native.run("ffmpeg", ffmpegArgs, FFMPEG_PROCESS_TIMEOUT_MS);
    else await new Promise<void>((resolve, reject) => {
      const child = spawn(args.ffmpegBin, ffmpegArgs, {
        windowsHide: true,
        stdio: ["ignore", "ignore", "pipe"],
      });

      let stderr = "";
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, FFMPEG_PROCESS_TIMEOUT_MS);

      child.stderr.on("data", (chunk) => {
        const next = chunk.toString("utf8");
        if (stderr.length < 16_384) {
          stderr += next.slice(0, 16_384 - stderr.length);
        }
      });
      child.on("error", (error) => {
        clearTimeout(timeoutId);
        reject(error);
      });
      child.on("close", (code) => {
        clearTimeout(timeoutId);
        if (timedOut) {
          reject(new Error("Hammer Studio Rack FFmpeg render timed out."));
          return;
        }
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(
          stderr.trim() || `Hammer Studio Rack FFmpeg render failed for ${args.sourceLabel}.`,
        ));
      });
    });

    if(waves){
      const result=await inspectWave(outputPath,waves.signal,args.floating);
      if(result.bytes>=waves.limit*(args.floating?2:1))throw Error("Audio working space exhausted.");
      waves.outputs.set(result.head,result);
      return result.head;
    }
    return await fsPromises.readFile(outputPath);
  } finally {
    await fsPromises.rm(tempRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}

function parseLoudnormMeasurement(stderr: string): HammerLoudnessMeasurementV1 {
  const matches = stderr.match(/\{[\s\S]*?\}/g) ?? [];
  const row = matches.length > 0 ? JSON.parse(matches[matches.length - 1]!) as Record<string, unknown> : null;
  const number = (key: string): number => {
    const parsed = Number(row?.[key]);
    if (!Number.isFinite(parsed)) throw new Error(`FFmpeg loudnorm measurement is missing ${key}.`);
    return parsed;
  };
  return Object.freeze({
    integrated_lufs: number("input_i"), loudness_range_lu: number("input_lra"),
    true_peak_dbtp: number("input_tp"), threshold_lufs: number("input_thresh"),
    offset_lu: number("target_offset"),
  });
}

async function measureAudio(args: { native?: HammerRackNativeRunner; ffmpegBin: string; bytes: Buffer; targetLufs: number; targetLra: number; truePeak: number }, meter = false): Promise<string> {
  const tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "hammer-loudnorm-analysis-"));
  const staged=args.native?.waves?.outputs.get(args.bytes);
  const inputPath = staged?.path ?? path.join(tempRoot, "input.wav");
  try {
    if(!staged)await fsPromises.writeFile(inputPath, args.bytes);
    const analysisArgs = ["-hide_banner", "-nostats", ...(args.native?.input(args.bytes) ?? []), "-i", inputPath, "-af",
      meter ? "ebur128=peak=true:framelog=verbose" : `loudnorm=I=${args.targetLufs}:TP=${args.truePeak}:LRA=${args.targetLra}:print_format=json`, "-f", "null", "-"];
    const stderr = args.native ? (await args.native.run("ffmpeg", analysisArgs, FFMPEG_PROCESS_TIMEOUT_MS)).stderr : await new Promise<string>((resolve, reject) => {
      const child = spawn(args.ffmpegBin, analysisArgs, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
      let output = ""; const timeoutId = setTimeout(() => child.kill(), FFMPEG_PROCESS_TIMEOUT_MS);
      child.stderr.on("data", (chunk) => { output += chunk.toString("utf8"); });
      child.on("error", (error) => { clearTimeout(timeoutId); reject(error); });
      child.on("close", (code) => {
        clearTimeout(timeoutId);
        if (code === 0) resolve(output);
        else reject(new Error(output.trim() || "FFmpeg loudnorm analysis failed."));
      });
    });
    return stderr;
  } finally { await fsPromises.rm(tempRoot, { recursive: true, force: true }).catch(() => undefined); }
}

async function analyzeLoudnessWithFfmpeg(args: Parameters<typeof measureAudio>[0]) {
  return parseLoudnormMeasurement(await measureAudio(args));
}

async function integrated(args: Parameters<typeof measureAudio>[0]) {
  const summary = (await measureAudio(args, true)).split("Summary:").pop();
  const value = Number(summary?.match(/I:\s+([-\d.]+) LUFS/)?.[1]);
  if (!Number.isFinite(value) || value <= -70) throw new Error("Could not measure speech loudness.");
  return value;
}

function readPcm16SamplePeakDbfs(buffer: Buffer): number | null {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF") return null;
  let peak = 0;
  buffer = pcmData(buffer);
  for (let offset = 0; offset + 1 < buffer.length; offset += 2) peak = Math.max(peak, Math.abs(buffer.readInt16LE(offset)));
  return peak === 0 ? null : 20 * Math.log10(peak / 32768);
}

function readWavDurationMs(buffer: Buffer): number | null {
  if (buffer.length < 44) return null;
  if (buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") return null;
  const byteRate = buffer.readUInt32LE(28);
  if (!Number.isFinite(byteRate) || byteRate <= 0) return null;

  let dataSize: number | null = null;
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkSize;
    if (chunkEnd > buffer.length) break;
    if (chunkId === "data") {
      dataSize = chunkSize;
      break;
    }
    offset = chunkEnd + (chunkSize % 2);
  }
  if (dataSize == null) return null;
  return Math.round((dataSize / byteRate) * 1000);
}

export async function loadCanonicalWorkpieceFile(args: {
  context: HammerRenderRequestContext;
  request: NormalizedStudioRackRenderRequest;
  workpiecePath: string;
}): Promise<Buffer> {
  const url = new URL(`/tongs/workpieces/${encodeURIComponent(args.request.workpiece_id)}/read-file`, args.context.origin);
  url.searchParams.set("path", args.workpiecePath);
  url.searchParams.set("encoding", "binary");

  const fetchTimeout = createTimeoutAbortController(CANONICAL_MEDIA_FETCH_TIMEOUT_MS);
  try {
    const response = await (args.context.tongs ?? fetch)(url, {
      method: "GET",
      headers: {
        accept: "application/octet-stream, application/json",
        ...(args.context.authorization ? { authorization: args.context.authorization } : {}),
        ...(args.context.userAuthorization ? { "x-forge-user-authorization": args.context.userAuthorization } : {}),
      },
      signal: fetchTimeout.controller.signal,
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(readErrorMessage(payload, "Hammer could not read canonical workpiece media for Studio Rack render."));
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > MAX_SOURCE_BYTES) {
      throw new Error(`Hammer Studio Rack render supports source media up to ${Math.round(MAX_SOURCE_BYTES / (1024 * 1024))} MiB.`);
    }
    return bytes;
  } catch (error) {
    if (fetchTimeout.controller.signal.aborted) {
      throw new Error("Hammer Studio Rack render timed out while reading canonical workpiece media.");
    }
    throw error;
  } finally {
    fetchTimeout.dispose();
  }
}

function canUseCanonicalTongsContext(context: HammerRenderRequestContext | undefined): context is HammerRenderRequestContext {
  return Boolean(
    context
    && context.origin
    && (context.authorization || context.userAuthorization),
  );
}

async function commitCanonicalWorkpieceFile(args: {
  context: HammerRenderRequestContext;
  request: NormalizedStudioRackRenderRequest;
  workpiecePath: string;
  bytes: Buffer;
  contentType: string;
  eventPayload: Record<string, unknown>;
}): Promise<void> {
  const url = new URL(`/tongs/workpieces/${encodeURIComponent(args.request.workpiece_id)}/commit-file`, args.context.origin);
  const response = await (args.context.tongs ?? fetch)(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...(args.context.authorization ? { authorization: args.context.authorization } : {}),
      ...(args.context.userAuthorization ? { "x-forge-user-authorization": args.context.userAuthorization } : {}),
    },
    body: JSON.stringify({
      path: args.workpiecePath,
      bytes_base64: args.bytes.toString("base64"),
      content_type: args.contentType,
      event_name: "hammer.studio-rack.render.committed",
      event_payload: args.eventPayload,
      written_by: {
        tool: "hammer",
        tool_version: "forge-v1.2.0/studio-rack-render.v1",
        lane: "render",
      },
    }),
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(readErrorMessage(payload, "Hammer could not commit canonical Studio Rack render output."));
  }
}

async function loadSourceMedia(
  request: NormalizedStudioRackRenderRequest,
  context?: HammerRenderRequestContext,
): Promise<LoadedSourceMedia> {
  if (request.local_root_abs || request.local_relpath) {
    if (!context?.readLocalMedia) throw new Error("Hammer local media access is unavailable.");
    let admitted;
    try {
      admitted = await context.readLocalMedia({
        root: request.local_root_abs,
        relativePath: request.local_relpath,
        maximumBytes: MAX_SOURCE_BYTES,
      });
    } catch (error) {
      if (error && typeof error === "object" && "status" in error && error.status === 413) {
        throw new Error(`Hammer Studio Rack render supports source media up to ${Math.round(MAX_SOURCE_BYTES / (1024 * 1024))} MiB.`);
      }
      throw new Error("Hammer local media access was denied.");
    }
    if (!Buffer.isBuffer(admitted.bytes)) throw new Error("Hammer local media access was denied.");
    if (admitted.bytes.byteLength > MAX_SOURCE_BYTES) {
      throw new Error(`Hammer Studio Rack render supports source media up to ${Math.round(MAX_SOURCE_BYTES / (1024 * 1024))} MiB.`);
    }
    return {
      sourceLabel: admitted.absolutePath,
      sourceExtension: path.extname(admitted.absolutePath).toLowerCase(),
      sourceBytes: admitted.bytes,
      canonicalWorkpiecePath: request.canonical_workpiece_path,
      localRootAbs: admitted.root,
    };
  }

  if (!request.canonical_workpiece_path) {
    throw new Error("Hammer could not locate source media for Studio Rack render.");
  }
  if (!canUseCanonicalTongsContext(context)) {
    throw new Error("Hammer Studio Rack render needs authenticated Tongs access to read canonical media.");
  }

  const bytes = await loadCanonicalWorkpieceFile({
    context,
    request,
    workpiecePath: request.canonical_workpiece_path,
  });
  return {
    sourceLabel: request.canonical_workpiece_path,
    sourceExtension: path.extname(request.canonical_workpiece_path).toLowerCase(),
    sourceBytes: bytes,
    canonicalWorkpiecePath: request.canonical_workpiece_path,
    // Canonical cloud access does not authorize an optional local mirror.
    localRootAbs: null,
  };
}

export function createHammerStudioRackRenderRequestContext(
  req: IncomingMessage,
  commitFinalAudioMaster?: HammerRenderRequestContext["commitFinalAudioMaster"],
  readLocalMedia?: AdmittedLocalMediaReader,
): HammerRenderRequestContext {
  const forwardedProto = readHeaderString(req.headers["x-forwarded-proto"]);
  const host = readHeaderString(req.headers.host) ?? "localhost";
  return {
    origin: `${forwardedProto ?? "http"}://${host}`,
    authorization: readHeaderString(req.headers.authorization),
    userAuthorization: readHeaderString(req.headers["x-forge-user-authorization"]),
    commitFinalAudioMaster,
    readLocalMedia,
  };
}

export async function handleHammerStudioRackRenderRequest(
  body: unknown,
  context?: HammerRenderRequestContext,
): Promise<HammerStudioRackRenderRouteResult> {
  const request = normalizeStudioRackRenderRequest(body);
  if (!request) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: { message: "Invalid Hammer Studio Rack render payload." },
      },
    };
  }

  const mediaRuntime = context?.native?.runtime ?? detectHammerMediaRuntime();
  const ffmpegBin = readTrimmed(mediaRuntime.ffmpeg.ffmpeg_bin);
  if (!mediaRuntime.ffmpeg.ffmpeg_available || !ffmpegBin) {
    return {
      status: 200,
      payload: {
        ok: true,
        data: createSkippedResponse({
          request,
          resolvedBackend: "native",
          reason: request.requested_backend === "ffmpeg"
            ? "FFmpeg is unavailable. Studio Rack render stayed on native lane and did not process."
            : "FFmpeg is unavailable. Timeline audio render could not produce a derived artifact in this runtime.",
          summary: {
            requested_backend: request.requested_backend,
            media_runtime_ffmpeg_install_state: mediaRuntime.ffmpeg.install_state,
            media_runtime_ffmpeg_available: mediaRuntime.ffmpeg.ffmpeg_available,
          },
        }),
      },
    };
  }

  if (request.render_purpose !== "final" && !request.fades?.length && !request.crossfades?.length
    && (!request.rack_state.is_enabled || request.rack_state.is_bypassed || isHammerStudioRackIdentity(request.rack_state))) {
    return {
      status: 200,
      payload: {
        ok: true,
        data: createSkippedResponse({
          request,
          resolvedBackend: "ffmpeg",
          reason: "Studio Rack is disabled or identity. Render lane left source audio unchanged.",
          summary: {
            requested_backend: request.requested_backend,
          },
        }),
      },
    };
  }

  let sourceMedia: LoadedSourceMedia;
  try {
    if (!context?.workerInput && request.render_purpose === "final" && (!context?.commitFinalAudioMaster || !context.userAuthorization && !context.authorization))
      throw new Error("Final audio render authority is unavailable.");
    sourceMedia = context?.workerInput ? { sourceLabel: "canonical", sourceExtension: ".bin", sourceBytes: context.workerInput.bytes,
      canonicalWorkpiecePath: request.canonical_workpiece_path, localRootAbs: null } : await loadSourceMedia(request, context);
    if (request.source_sha256 && (context?.native?.staged?.get(sourceMedia.sourceBytes)?.sha256 ?? crypto.createHash("sha256").update(sourceMedia.sourceBytes).digest("hex")) !== request.source_sha256.toLowerCase())
      throw new Error("Recording changed. Reload before rendering audio.");
  } catch (error) {
    return {
      status: 200,
      payload: {
        ok: true,
        data: createFailedResponse({
          request,
          resolvedBackend: "ffmpeg",
          reason: error instanceof Error && error.message.trim()
            ? error.message
            : "Hammer could not load source media for Studio Rack render.",
        }),
      },
    };
  }

  try {
    const ffprobeBin = readTrimmed(mediaRuntime.ffmpeg.ffprobe_bin);
    let inputProbe: Awaited<ReturnType<typeof probeInputAudioWithFfprobe>> | null = null;
    let inputProbeError: string | null = null;
    if (mediaRuntime.ffmpeg.ffprobe_available && ffprobeBin) {
      try {
        inputProbe = await probeInputAudioWithFfprobe({ native: context?.native,
          ffprobeBin,
          bytes: sourceMedia.sourceBytes,
          sourceExtension: sourceMedia.sourceExtension,
          sourceLabel: sourceMedia.sourceLabel,
        });
      } catch (error) {
        inputProbeError = error instanceof Error && error.message.trim()
          ? error.message
          : "Input audio probe failed.";
      }
    } else {
      inputProbeError = "ffprobe unavailable";
    }

    if (context?.native && (!inputProbe?.durationSec || inputProbe.durationSec <= 0 || inputProbe.durationSec > (context.native.staged?.has(sourceMedia.sourceBytes) ? 7200 : 30 * 60))) {
      throw new Error("A valid audio duration of up to 30 minutes is required for in-memory rendering.");
    }
    const chain = buildHammerStudioRackFfmpegPlan(request.rack_state);
    const unsupportedRequestedModules = chain.decisions.filter((decision) => decision.requested && !decision.applied);
    if (request.render_purpose === "final" && unsupportedRequestedModules.length > 0) {
      return {
        status: 200,
        payload: {
          ok: true,
          data: createFailedResponse({
            request,
            resolvedBackend: "ffmpeg",
            reason: `Final audio render cannot silently omit active modules: ${unsupportedRequestedModules.map((decision) => decision.moduleId).join(", ")}.`,
            summary: chain.summary,
          }),
        },
      };
    }
    const shouldApplyRack = request.requested_backend === "ffmpeg" && request.dsp_plan.operations.some(op => op.enabled);
    const exactDspPlan = buildHammerExactDspFfmpegPlan(request.dsp_plan);
    // Report the chain that actually ran, including any separate mastering instruction.
    chain.summary.filter_chain = exactDspPlan.preLoudnessFilters.join(",");
    chain.summary.filter_count = exactDspPlan.preLoudnessFilters.length;
    chain.summary.dsp_fingerprint = request.dsp_plan.dspFingerprint;
    const postFilterChain = shouldApplyRack ? exactDspPlan.preLoudnessFilters.join(",") : "";
    const timelinePlan = buildHammerTimelineAudioRenderPlan({
      segments: request.timeline_segments,
      // Both preview sources feed the same rack after their gain envelopes.
      postFilterChain: null,
      seamFadeSec: CUT_SEAM_FADE_SEC,
    });
    if (!timelinePlan) {
      return {
        status: 200,
        payload: {
          ok: true,
          data: createSkippedResponse({
            request,
            resolvedBackend: request.requested_backend === "ffmpeg" ? "ffmpeg" : "native",
            reason: "All timeline segments were disabled or invalid. No audio artifact was produced.",
            summary: {
              total_segments: request.timeline_segments.length,
              active_segments: 0,
            },
          }),
        },
      };
    }

    const parts = request.bookends ?? [];
    if (parts.length !== (context?.workerInput?.extras?.length ?? 0) || parts.length && request.render_purpose !== "final")
      throw Error("Unverified audio package inputs");
    const channels = "aresample=48000,aformat=channel_layouts=stereo";
    const packageGraph = parts.length ? [
      `[${timelinePlan.outputLabel}]${channels},asetpts=PTS-STARTPTS[program]`,
      ...parts.map((p,i) => `[${i+1}:a:0]${channels},atrim=end_sample=${p.durationMs*48},asetpts=PTS-STARTPTS[${p.role}]`),
      (parts[0]?.role === "intro" ? "[intro]" : "") + "[program]" + (parts.at(-1)?.role === "outro" ? "[outro]" : "")
        + `concat=n=${parts.length+1}:v=0:a=1[packaged]`,
    ] : [];
    const mix = mixCrossfades(timelinePlan.filterComplex,request.crossfades ?? [],
      timelinePlan.activeSegments.reduce((s,p)=>s+p.end_sec-p.start_sec,0));
    const fade = fadeFilters(request.fades ?? [],mix.seconds);
    const filters = postFilterChain ? [postFilterChain] : [];
    // Echo produces an extra decay tail. Confine it to the selected program,
    // never trim the source to a fixed duration or extend into a bookend.
    if (postFilterChain && request.dsp_plan.operations.some(op=>op.id==="reverb" && op.enabled && !op.bypassed))
      filters.push("aresample=48000","atrim=end_sample="+Math.round(mix.seconds*48000));
    filters.push(...fade);
    const programGraph = filters.length ? mix.source.replace(/\[outa\]$/, ","+filters.join(",")+"[outa]") : mix.source;
    const graph = [programGraph, ...packageGraph].join(";");
    const label = parts.length ? "packaged" : timelinePlan.outputLabel;
    const seconds = parts.reduce((sum,p) => sum+p.durationMs/1000,0) + mix.seconds;
    const waves=context?.native?.waves;
    const peakOf=(bytes:Buffer)=>{
      const tracked=waves?.outputs.get(bytes);
      return tracked ? tracked.peak : readPcm16SamplePeakDbfs(bytes);
    };
    const maxWave=waves ? Math.min(waveLimit,waves.limit)-4096 : (request.monitor_only ? 96 : 256) * 1024 * 1024;
    if (timelinePlan.activeSegments.length > 1000 || Buffer.byteLength(graph) > 120000
      || seconds * 48000 * 4 > maxWave) {
      throw new Error("Audio exceeds the bounded render size. Use live preview and render a shorter section.");
    }
    // Never allocate an unbounded float on the original memory route.
    const staticGain = request.dsp_plan.operations.some(op => op.enabled && op.parameters.static_gain);
    const selective = request.dsp_plan.operations.some(op => op.enabled && op.parameters.selective);
    if(!waves && context?.native?.staged && staticGain && seconds*48000*8>MAX_SOURCE_BYTES)
      throw Error("Floating-point audio exceeds the verified working space.");
    const preLoudnessWaveBytes = await renderWaveBufferWithFfmpeg({ native: context?.native,
      sourceBytes: sourceMedia.sourceBytes,
      sourceExtension: sourceMedia.sourceExtension,
      sourceLabel: sourceMedia.sourceLabel,
      ffmpegBin,
      extras: context?.workerInput?.extras,
      filterComplex: graph,
      outputLabel: label, floating: staticGain,
    });
    const loudnessOperation = request.dsp_plan.operations.find((operation) => operation.id === "loudness_normalization" && operation.enabled) ?? null;
    const limiterOperation = request.dsp_plan.operations.find((operation) => operation.id === "output_limiter" && operation.enabled) ?? null;
    async function retire(input:Buffer){
      if(!waves)return;
      const receipt=waves.outputs.get(input);
      if(!receipt)throw Error("Missing intermediate.");
      await fsPromises.unlink(receipt.path);
      waves.outputs.delete(input);
    }
    async function refine(input: Buffer) {
      if(input!==preLoudnessWaveBytes)await retire(preLoudnessWaveBytes);
      const mask = waves ? "file" : await speechEnvelope(input);
      return renderWaveBufferWithFfmpeg({ native: context?.native, sourceBytes: input, sourceExtension: ".wav",
        sourceLabel: "selective speech", ffmpegBin: ffmpegBin!, filterComplex: speechFilter, outputLabel: "out", mask });
    }
    let loudnessReceipt: HammerExactAudioLoudnessReceiptV1 = Object.freeze({ status: "not_requested", target_lufs: null, target_lra_lu: null, true_peak_ceiling_dbtp: null, first_pass: null, second_pass_parameters: null, verification: null, sample_peak_dbfs: peakOf(preLoudnessWaveBytes) });
    let renderedWaveBytes = preLoudnessWaveBytes;
    let exactLoudnessFilter = "";
    if (loudnessOperation) {
      const targetLufs = Number(loudnessOperation.parameters.target_lufs);
      const targetLra = Number(loudnessOperation.parameters.lra);
      const truePeak = Number(loudnessOperation.parameters.true_peak_dbtp);
      if (![targetLufs, targetLra, truePeak].every(Number.isFinite)) throw new Error("Canonical loudness targets are invalid.");
      const firstPass = await analyzeLoudnessWithFfmpeg({ native: context?.native, ffmpegBin, bytes: preLoudnessWaveBytes, targetLufs, targetLra, truePeak });
      let secondPassParameters: Record<string, number> = Object.freeze({ measured_I: firstPass.integrated_lufs, measured_LRA: firstPass.loudness_range_lu, measured_TP: firstPass.true_peak_dbtp, measured_thresh: firstPass.threshold_lufs, offset: firstPass.offset_lu });
      const loudnorm = `loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=${targetLra}:measured_I=${firstPass.integrated_lufs}:measured_LRA=${firstPass.loudness_range_lu}:measured_TP=${firstPass.true_peak_dbtp}:measured_thresh=${firstPass.threshold_lufs}:offset=${firstPass.offset_lu}:linear=true:print_format=summary`;
      const limiter = limiterOperation ? `,alimiter=limit=${Math.pow(10, Number(limiterOperation.parameters.ceiling_dbfs) / 20).toFixed(6)}:level=false` : "";
      if (staticGain) {
        const analysis = { native: context?.native, ffmpegBin, targetLufs, targetLra, truePeak };
        let gain = 0;
        for (let pass = 0; pass < 4; pass++) {
          if(pass)await retire(renderedWaveBytes);
          secondPassParameters = { gain_db: gain };
          exactLoudnessFilter = "volume=" + gain + "dB,alimiter=limit=0.80:level=false:attack=5:release=100,aresample=48000";
          renderedWaveBytes = await renderWaveBufferWithFfmpeg({ native: context?.native, sourceBytes: preLoudnessWaveBytes,
            sourceExtension: ".wav", sourceLabel: "speech leveling", ffmpegBin, filterComplex: "[0:a]" + exactLoudnessFilter + "[outa]",
            outputLabel: "outa", floating: selective });
          const error = targetLufs - await integrated({ ...analysis, bytes: renderedWaveBytes });
          if (Math.abs(error) < .15) break;
          gain = Number((gain + error).toFixed(2));
        }
      } else {
        exactLoudnessFilter = loudnorm + limiter;
        renderedWaveBytes = await renderWaveBufferWithFfmpeg({ native: context?.native, sourceBytes: preLoudnessWaveBytes, sourceExtension: ".wav", sourceLabel: "pre-loudness exact audio", ffmpegBin, filterComplex: `[0:a:0]${exactLoudnessFilter}[outa]`, outputLabel: "outa" });
      }
      if (selective) renderedWaveBytes = await refine(renderedWaveBytes);
      const verification = await analyzeLoudnessWithFfmpeg({ native: context?.native, ffmpegBin, bytes: renderedWaveBytes, targetLufs, targetLra, truePeak });
      const verified = Math.abs(verification.integrated_lufs - targetLufs) <= 1 && verification.true_peak_dbtp <= truePeak;
      loudnessReceipt = Object.freeze({ status: verified ? "verified" : "failed", target_lufs: targetLufs, target_lra_lu: targetLra, true_peak_ceiling_dbtp: truePeak, first_pass: firstPass, second_pass_parameters: secondPassParameters, verification, sample_peak_dbfs: peakOf(renderedWaveBytes) });
      if (!verified) throw new Error(`Exact loudness verification failed (I=${verification.integrated_lufs} LUFS, TP=${verification.true_peak_dbtp} dBTP).`);
    } else if (limiterOperation) {
      const ceiling = Number(limiterOperation.parameters.ceiling_dbfs);
      if (!Number.isFinite(ceiling)) throw new Error("Canonical sample-limiter ceiling is invalid.");
      exactLoudnessFilter = `alimiter=limit=${Math.pow(10, ceiling / 20).toFixed(6)}:level=false`;
      renderedWaveBytes = await renderWaveBufferWithFfmpeg({ native: context?.native, sourceBytes: preLoudnessWaveBytes, sourceExtension: ".wav", sourceLabel: "pre-limiter exact audio", ffmpegBin, filterComplex: `[0:a:0]${exactLoudnessFilter}[outa]`, outputLabel: "outa" });
      loudnessReceipt = Object.freeze({ ...loudnessReceipt, sample_peak_dbfs: peakOf(renderedWaveBytes) });
    }
    if (selective) {
      if (!loudnessOperation) {
        renderedWaveBytes = await refine(renderedWaveBytes);
        loudnessReceipt = Object.freeze({ ...loudnessReceipt, sample_peak_dbfs: peakOf(renderedWaveBytes) });
      }
      exactLoudnessFilter += ";selective-speech-v1:" + speechFilter;
    }
    const outputWorkpiecePath = buildArtifactRelpath(request, sourceMedia.sourceLabel);
    const verified=waves?.outputs.get(renderedWaveBytes);
    if(waves && verified?.stride!==4)throw Error("Missing WAV evidence.");
    const outputDurationMs = verified?.durationMs ?? readWavDurationMs(renderedWaveBytes);
    const outputContentHash = verified?.sha256 ?? crypto.createHash("sha256").update(renderedWaveBytes).digest("hex");
    if ((context?.native?.staged || parts.length || request.crossfades?.length) && (!outputDurationMs || Math.abs(outputDurationMs - seconds*1000) > 2))
      throw Error("Incomplete bookend audio or unexpected package duration");
    const operationDecisions = request.dsp_plan.operations.map((operation) => ({ id: operation.id, order: operation.order, state: operation.enabled ? (shouldApplyRack ? "applied" as const : "failed" as const) : "bypassed" as const, detail: operation.enabled && !shouldApplyRack ? "ffmpeg_exact_lane_not_selected" : operation.enabled ? null : operation.bypassed ? "rack_bypassed" : "operation_disabled" }));
    let exactAudioReceipt = buildHammerExactAudioRenderReceipt({
      dspImplementationVersion: request.dsp_plan.implementationVersion,
      rendererVersion: request.render_identity.rendererVersion,
      algorithmVersions: HAMMER_AUDIO_ALGORITHM_VERSIONS,
      dspFingerprint: request.dsp_plan.dspFingerprint,
      renderIdentity: request.render_identity,
      operations: operationDecisions,
      ...(parts.length ? {bookends: parts} : {}),
      ffmpegFilterPlan: `${graph}${exactLoudnessFilter ? `;[${label}]${exactLoudnessFilter}[exact_out]` : ""}`,
      loudness: loudnessReceipt,
      output: { canonicalAssetId: null, contentHash: outputContentHash, workpiecePath: outputWorkpiecePath, mimeType: OUTPUT_MIME_TYPE, durationMs: outputDurationMs ?? 0, sampleRate: 48000, channels: 2 },
    });

    const monitor = request.monitor_only && request.render_purpose === "preview";
    if (monitor && renderedWaveBytes.length > 96 * 1024 * 1024) throw new Error("Exact preview exceeds the in-memory limit. Use live preview.");
    const committed = context?.workerInput ? null : await registerHammerOutput(request, context, renderedWaveBytes, {
      exact_audio_receipt: exactAudioReceipt, resolved_backend: shouldApplyRack ? "ffmpeg" : "native",
      settings_summary: { ...timelinePlan.summary, ...chain.summary, post_filter_chain_applied:Boolean(postFilterChain) },
    });
    const commitError = committed?.commitError ?? null;
    const canonicalAudioMaster = committed?.canonicalAudioMaster ?? null;
    exactAudioReceipt = committed?.exactAudioReceipt ?? exactAudioReceipt;
    context?.workerInput?.capture(renderedWaveBytes);

    // Read admission does not authorize a local output path. Tongs remains the
    // canonical output and playback authority.
    const localArtifactWrite: { outputLocalRelpath: string | null; writeFailed: boolean; writeFailureReason: string | null } = {
      outputLocalRelpath: null,
      writeFailed: false,
      writeFailureReason: null,
    };

    return {
      status: 200,
      payload: {
        ok: true,
        data: {
          status: commitError ? "failed" : "processed",
          requested_backend: request.requested_backend,
          resolved_backend: shouldApplyRack ? "ffmpeg" : "native",
          processed_at: new Date().toISOString(),
          output_local_relpath: localArtifactWrite.outputLocalRelpath,
          monitor_wav: monitor && !context?.workerInput ? renderedWaveBytes.toString("base64") : undefined,
          output_workpiece_path: monitor || commitError ? null : outputWorkpiecePath,
          output_mime_type: OUTPUT_MIME_TYPE,
          output_duration_ms: outputDurationMs,
          failure_reason: commitError ?? localArtifactWrite.writeFailureReason,
          settings_summary: {
            source_extension: sourceMedia.sourceExtension,
            source_canonical_workpiece_path: sourceMedia.canonicalWorkpiecePath,
            local_output_write_failed: localArtifactWrite.writeFailed,
            local_output_write_failure_reason: localArtifactWrite.writeFailureReason,
            canonical_commit_failed: Boolean(commitError),
            canonical_commit_failure_reason: commitError,
            media_runtime_ffmpeg_install_state: mediaRuntime.ffmpeg.install_state,
            media_runtime_ffmpeg_available: mediaRuntime.ffmpeg.ffmpeg_available,
            source_path_unchanged: sourceMedia.canonicalWorkpiecePath ?? sourceMedia.sourceLabel,
            derived_output_path: outputWorkpiecePath,
            requested_backend: request.requested_backend,
            resolved_backend: shouldApplyRack ? "ffmpeg" : "native",
            preview_audio_processing_active: Boolean(monitor && shouldApplyRack),
            export_audio_processing_active: request.render_purpose === "final" && shouldApplyRack,
            preview_audio_filter_chain: monitor ? postFilterChain : null,
            export_audio_filter_mode: "filter_complex",
            export_audio_filter_chain: graph,
            exact_audio_post_filter_chain: exactLoudnessFilter || null,
            exact_audio_receipt_fingerprint: exactAudioReceipt.receiptFingerprint,
            export_audio_filter_args: `-filter_complex <graph> -map [${timelinePlan.outputLabel}]`,
            export_audio_mapped_stream: `[${timelinePlan.outputLabel}]`,
            export_audio_source_stream: "0:a:0",
            voice_cleanup_enabled: request.rack_state.voice_polish?.voice_cleanup_enabled === true,
            export_input_codec: inputProbe?.codec ?? null,
            export_input_sample_rate: inputProbe?.sampleRate ?? null,
            export_input_channels: inputProbe?.channels ?? null,
            export_input_duration: inputProbe?.durationSec ?? null,
            export_input_bit_rate: inputProbe?.bitRate ?? null,
            export_input_probe_error: inputProbeError,
            export_output_codec: "pcm_s16le",
            export_output_sample_rate: 48000,
            export_output_channels: 2,
            export_output_mime_type: OUTPUT_MIME_TYPE,
            timeline_order_preserved: true,
            ...timelinePlan.summary,
            post_filter_chain_applied:Boolean(postFilterChain),
            ...chain.summary,
          },
          canonical_audio_master: canonicalAudioMaster,
          exact_audio_receipt: exactAudioReceipt,
        },
      },
    };
  } catch (error) {
    return {
      status: 200,
      payload: {
        ok: true,
        data: createFailedResponse({
          request,
          resolvedBackend: "ffmpeg",
          reason: error instanceof Error && error.message.trim()
            ? error.message
            : "Hammer could not render Studio Rack output with FFmpeg.",
        }),
      },
    };
  }
}

export async function registerHammerOutput(request: NormalizedStudioRackRenderRequest, context: HammerRenderRequestContext | undefined,
  renderedWaveBytes: Buffer | VerifiedWave, data: Pick<HammerStudioRackRenderResponse, "settings_summary" | "exact_audio_receipt" | "resolved_backend">) {
    const monitor = request.monitor_only && request.render_purpose === "preview";
    const outputWorkpiecePath = buildArtifactRelpath(request, request.local_relpath ?? "");
    const outputDurationMs = Buffer.isBuffer(renderedWaveBytes) ? readWavDurationMs(renderedWaveBytes) : renderedWaveBytes.durationMs;
    const outputContentHash = Buffer.isBuffer(renderedWaveBytes) ? crypto.createHash("sha256").update(renderedWaveBytes).digest("hex") : renderedWaveBytes.sha256;
    let exactAudioReceipt = data.exact_audio_receipt;
    const { total_segments, active_segments, disabled_segments_excluded, post_filter_chain_applied, seam_fade_sec, ...rackSummary } = data.settings_summary;
    if (!exactAudioReceipt || !matchesBookends(request.bookends,exactAudioReceipt.bookends) || exactAudioReceipt.output.contentHash !== outputContentHash ||
        exactAudioReceipt.output.workpiecePath !== outputWorkpiecePath || !outputDurationMs ||
        exactAudioReceipt.output.durationMs !== outputDurationMs ||
        canonicalHammerAudioJson(exactAudioReceipt.renderIdentity) !== canonicalHammerAudioJson(request.render_identity))
      throw new Error("Rendered artifact does not match the requested Hammer identity.");
    let commitError: string | null = monitor || canUseCanonicalTongsContext(context)
      ? null
      : "Canonical Studio Rack output authority is unavailable.";
    let canonicalAudioMaster: HammerFinalAudioMasterAuthority | null = null;
    if (!monitor && canUseCanonicalTongsContext(context)) {
      try {
        let publishWave:((checkOnly:boolean)=>Promise<void>)|undefined;
        if(!Buffer.isBuffer(renderedWaveBytes)){
          const commit=context.commitWave;
          if(!commit || request.render_purpose!=="final")throw Error("Missing Tongs output authority.");
          publishWave=checkOnly=>commit(request,outputWorkpiecePath,renderedWaveBytes,{
            source_path:request.canonical_workpiece_path ?? null,requested_backend:request.requested_backend,
            resolved_backend:data.resolved_backend,filter_count:Number(data.settings_summary.filter_count),
          },checkOnly);
        }else await commitCanonicalWorkpieceFile({
          context,
          request,
          workpiecePath: outputWorkpiecePath,
          bytes: renderedWaveBytes,
          contentType: OUTPUT_MIME_TYPE,
          eventPayload: {
            source_path: request.canonical_workpiece_path,
            requested_backend: request.requested_backend,
            resolved_backend: data.resolved_backend,
            filter_count: Number(data.settings_summary.filter_count),
          },
        });
        if (request.render_purpose === "final") {
          if (!request.final_audio_identity || !context?.commitFinalAudioMaster) {
            throw new Error("Final audio render authority is unavailable.");
          }
          canonicalAudioMaster = await context.commitFinalAudioMaster({
            request,
            identity: request.final_audio_identity,
            outputWorkpiecePath,
            bytes: renderedWaveBytes,
            publishWave,
            durationMs: outputDurationMs ?? 0,
            mimeType: OUTPUT_MIME_TYPE,
            renderEvidence: {
              timeline_summary: { total_segments, active_segments, disabled_segments_excluded, post_filter_chain_applied, seam_fade_sec },
              rack_summary: rackSummary,
              exact_audio_receipt: exactAudioReceipt,
              output_sample_rate: 48000,
              output_channels: 2,
            },
          });
          if (canonicalAudioMaster.canonical_content_hash !== outputContentHash || !canonicalAudioMaster.canonical_asset_id)
            throw new Error("Final master identity does not match the rendered audio.");
          const { receiptFingerprint: priorFingerprint, ...receiptBody } = exactAudioReceipt;
          if (!priorFingerprint) throw new Error("Missing pre-registration audio receipt.");
          exactAudioReceipt = buildHammerExactAudioRenderReceipt({
            ...receiptBody,
            output: { ...exactAudioReceipt.output, canonicalAssetId: canonicalAudioMaster.canonical_asset_id },
          });
          canonicalAudioMaster = { ...canonicalAudioMaster, exact_audio_receipt_fingerprint: exactAudioReceipt.receiptFingerprint };
        }
      } catch (error) {
        commitError = error instanceof Error && error.message.trim()
          ? error.message
          : "Hammer could not commit canonical Studio Rack render output.";
      }
    }

    return { commitError, canonicalAudioMaster, exactAudioReceipt };
}
