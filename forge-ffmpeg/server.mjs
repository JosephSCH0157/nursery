import {stage,hashFile} from "./hammer-file.mjs";
import {storageSource,transferLane} from "./hammer-transfer.mjs";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fsPromises from "node:fs/promises";
import crypto from "node:crypto";
import { parseFfprobeMedia } from "./media-probe.mjs";
import {identifyMedia,mediaInputArgs} from './media-input.mjs';
import {runMediaCommand as runCommand} from './media-command.mjs';
const RUNTIME_CONTRACT=JSON.parse(await fsPromises.readFile(new URL('./runtime-contract.json',import.meta.url),'utf8'));

const PORT = readPositiveInteger(process.env.PORT) ?? 8080;
const HOST = process.env.HOST?.trim() || "0.0.0.0";
// A separate worker process reserves its capacity exclusively for short audio.
const ASR_ONLY = process.env.FORGE_FFMPEG_ASR_ONLY === "1";
function transcodeLimit(name, general, dedicated) {
  const configured = readPositiveInteger(process.env[name]);
  return ASR_ONLY ? Math.min(configured ?? dedicated, dedicated) : configured ?? general;
}
const MAX_INPUT_BYTES = readPositiveInteger(process.env.MAX_INPUT_BYTES) ?? 64 * 1024 * 1024;
const MAX_TRANSCODE_INPUT_BYTES = transcodeLimit("MAX_TRANSCODE_INPUT_BYTES", MAX_INPUT_BYTES, 512 * 1024);
const MAX_PROBE_INPUT_BYTES = readPositiveInteger(process.env.MAX_PROBE_INPUT_BYTES) ?? MAX_INPUT_BYTES;
const MAX_POSTER_INPUT_BYTES = readPositiveInteger(process.env.MAX_POSTER_INPUT_BYTES) ?? MAX_INPUT_BYTES;
const MAX_BACKGROUND_EFFECT_INPUT_BYTES = readPositiveInteger(process.env.MAX_BACKGROUND_EFFECT_INPUT_BYTES) ?? MAX_INPUT_BYTES;
const MAX_TRANSCODE_OUTPUT_BYTES = transcodeLimit("MAX_TRANSCODE_OUTPUT_BYTES", 512 * 1024 * 1024, 192 * 1024);
const MAX_BACKGROUND_EFFECT_OUTPUT_BYTES = readPositiveInteger(process.env.MAX_BACKGROUND_EFFECT_OUTPUT_BYTES) ?? 1024 * 1024 * 1024;
const MAX_POSTER_OUTPUT_BYTES = readPositiveInteger(process.env.MAX_POSTER_OUTPUT_BYTES) ?? 10 * 1024 * 1024;
const MAX_TRANSCODE_DURATION_MS = transcodeLimit("MAX_TRANSCODE_DURATION_MS", 4 * 60 * 60_000, 2000);
const MAX_PROBE_DURATION_MS = readPositiveInteger(process.env.MAX_PROBE_DURATION_MS) ?? 4 * 60 * 60_000;
const MAX_POSTER_DURATION_MS = readPositiveInteger(process.env.MAX_POSTER_DURATION_MS) ?? 10 * 60_000;
const MAX_BACKGROUND_EFFECT_DURATION_MS = readPositiveInteger(process.env.MAX_BACKGROUND_EFFECT_DURATION_MS) ?? 2 * 60 * 60_000;
const FFMPEG_TIMEOUT_MS = transcodeLimit("FFMPEG_TIMEOUT_MS", 120_000, 10_000);
const BACKGROUND_EFFECT_TIMEOUT_MS = readPositiveInteger(process.env.BACKGROUND_EFFECT_TIMEOUT_MS) ?? 30 * 60_000;
const RATE_LIMIT_WINDOW_MS = 60_000;

const FILE_ONLY = process.env.FORGE_HAMMER_FILE_ONLY==="1" && !ASR_ONLY;
const fileLane=transferLane({
  renderAudio:processStudioFinal,
  deadlineMs:BACKGROUND_EFFECT_TIMEOUT_MS,
  origin:process.env.FORGE_HAMMER_STORAGE_ORIGIN,
  scratchBytes:readPositiveInteger(process.env.FORGE_HAMMER_SCRATCH_BYTES),
  maxDuration:MAX_BACKGROUND_EFFECT_DURATION_MS,
  maxOutput:MAX_BACKGROUND_EFFECT_OUTPUT_BYTES
});
const transferKey="POST /render/hammer-transfer";
const PROTECTED_ROUTE_CONFIG = new Map([
  [transferKey, {concurrency:2,requestsPerWindow:120}],
  ["GET /ffmpeg/version", { concurrency: 2, requestsPerWindow: readPositiveInteger(process.env.MAX_VERSION_REQUESTS_PER_MINUTE) ?? 20 }],
  ["POST /transcode/wav", { concurrency: transcodeLimit("MAX_CONCURRENT_TRANSCODES", 2, 1), requestsPerWindow: transcodeLimit("MAX_TRANSCODE_REQUESTS_PER_MINUTE", 30, 110) }],
  ["POST /probe/media", { concurrency: readPositiveInteger(process.env.MAX_CONCURRENT_PROBES) ?? 4, requestsPerWindow: readPositiveInteger(process.env.MAX_PROBE_REQUESTS_PER_MINUTE) ?? 60 }],
  ["POST /render/studio-rack", { concurrency: 1, requestsPerWindow: 12 }],
  ["GET /render/studio-rack", { concurrency: 2, requestsPerWindow: 60 }],
  ["POST /derive/poster", { concurrency: readPositiveInteger(process.env.MAX_CONCURRENT_POSTERS) ?? 2, requestsPerWindow: readPositiveInteger(process.env.MAX_POSTER_REQUESTS_PER_MINUTE) ?? 30 }],
  ["POST /render/background-effect", { concurrency: readPositiveInteger(process.env.MAX_CONCURRENT_BACKGROUND_EFFECTS) ?? 1, requestsPerWindow: readPositiveInteger(process.env.MAX_BACKGROUND_EFFECT_REQUESTS_PER_MINUTE) ?? 6 }],
]);

const activeRouteCounts = new Map();
const rateLimitWindows = new Map();

function readPositiveInteger(value) {
  if (!value) return null;
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function sendJson(res, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload, null, 2));
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": body.byteLength,
    "cache-control": "no-store",
  });
  res.end(body);
}

function readRequestBuffer(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let rejected = false;

    req.on("data", (chunk) => {
      if (rejected) return;
      totalBytes += chunk.length;
      if (req.forgeContext) req.forgeContext.inputBytes = totalBytes;
      if (totalBytes > maxBytes) {
        rejected = true;
        reject(Object.assign(new Error(`Request body exceeds ${maxBytes} bytes.`), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => { if (!rejected) resolve(Buffer.concat(chunks)); });
    req.on("error", (error) => { if (!rejected) reject(error); });
    req.on("aborted", () => { if (!rejected) reject(Object.assign(new Error("Request aborted."), { statusCode: 499 })); });
  });
}

async function withTempDir(fn) {
  const root = await fsPromises.mkdtemp(path.join(os.tmpdir(), "forge-ffmpeg-"));
  try {
    return await fn(root);
  } finally {
    await fsPromises.rm(root, { recursive: true, force: true });
  }
}

function buildRequestId() {
  return crypto.randomBytes(8).toString("hex");
}

async function handleHealth(_req, res) {
  sendJson(res, 200, {
    ok: true,
    service: "forge-ffmpeg",
  });
}

async function stageMediaInput(bytes,directory,stem,options) {
  const type=identifyMedia(bytes,options);
  const filePath=path.join(directory,stem+type.extension);
  await fsPromises.writeFile(filePath,bytes,{mode:0o600});
  return {...type,path:filePath};
}
async function probeStreams(input, signal) {
  const result = await runCommand(
    "ffprobe",
    ["-v", "error", ...mediaInputArgs(input), "-show_streams", "-show_format", "-of", "json", input.path],
    Math.min(FFMPEG_TIMEOUT_MS, 30_000), signal,
  );
  return JSON.parse(result.stdout);
}

async function inspectAudioForTranscode(input) {
  const data = await probeStreams(input);
  const audio = data.streams?.find(stream => stream.codec_type === "audio");
  const invalid = () => Object.assign(new Error("Audio duration could not be verified."), { statusCode: 422 });
  if (!audio) throw invalid();
  const seconds = Number(data.format?.duration ?? audio.duration);
  if (Number.isFinite(seconds) && seconds > 0) return { duration_ms: Math.ceil(seconds * 1000) };
  // MediaRecorder streams WebM without a final container duration. Count decoded
  // samples under the same sandbox, timeout and stdout cap as the initial probe.
  const rate = Number(audio.sample_rate);
  if (input.format !== "matroska" || !Number.isSafeInteger(rate) || rate <= 0) throw invalid();
  const result = await runCommand("ffprobe", [
    "-v", "error", ...mediaInputArgs(input), "-select_streams", "a:0",
    "-show_frames", "-show_entries", "frame=nb_samples", "-of", "json", input.path,
  ], Math.min(FFMPEG_TIMEOUT_MS, 30_000));
  const frames = JSON.parse(result.stdout).frames;
  if (!Array.isArray(frames) || !frames.length) throw invalid();
  let samples = 0;
  for (const frame of frames) {
    if (!Number.isSafeInteger(frame.nb_samples) || frame.nb_samples <= 0) throw invalid();
    samples += frame.nb_samples;
  }
  return { duration_ms: Math.ceil(samples * 1000 / rate) };
}

async function inspectMediaFile(input, withColor = false, signal) {
  const data = await probeStreams(input,signal);
  const inspection = parseFfprobeMedia(data);
  if (!withColor) return inspection;
  const stream = data.streams.find(s => s.codec_type === "video");
  return { ...inspection, bt709: stream.color_space === "bt709", fullRange: stream.color_range === "pc" };
}

function assertDurationWithinLimit(inspection, maximumDurationMs, routeLabel) {
  const durationMs = Number(inspection?.duration_ms);
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    throw Object.assign(new Error(`${routeLabel} input duration could not be verified.`), { statusCode: 422 });
  }
  if (durationMs > maximumDurationMs) {
    throw Object.assign(new Error(`${routeLabel} input exceeds the ${maximumDurationMs}ms duration limit.`), { statusCode: 413 });
  }
}

function assertOutputWithinLimit(bytes, maximumBytes, routeLabel) {
  if (bytes.byteLength > maximumBytes) {
    throw Object.assign(new Error(`${routeLabel} output exceeds the ${maximumBytes}-byte limit.`), { statusCode: 413 });
  }
}

function readSecret(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= 32 ? trimmed : null;
}

function tokenDigest(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function loadServiceCredentials() {
  const credentials = [];
  const definitions = [
    ["netlify", "FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT", "FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_NEXT"],
    ["supabase", "FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_CURRENT", "FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_NEXT"],
    ["worker", "FORGE_FFMPEG_WORKER_SERVICE_TOKEN_CURRENT", "FORGE_FFMPEG_WORKER_SERVICE_TOKEN_NEXT"],
  ];
  for (const [callerId, currentName, nextName] of definitions) {
    for (const [generation, name] of [["current", currentName], ["next", nextName]]) {
      const token = readSecret(process.env[name]);
      if (token) credentials.push({ callerId, generation, digest: tokenDigest(token) });
    }
  }

  const seen = new Set();
  for (const credential of credentials) {
    const encoded = credential.digest.toString("hex");
    if (seen.has(encoded)) {
      return { credentials: [], error: "Service credentials must be unique per caller and rotation slot." };
    }
    seen.add(encoded);
  }
  return credentials.length > 0
    ? { credentials, error: null }
    : { credentials: [], error: "No valid service credentials are configured." };
}

const SERVICE_AUTH = loadServiceCredentials();

function authenticateServiceRequest(req) {
  if (SERVICE_AUTH.error) {
    throw Object.assign(new Error("Forge FFmpeg service authentication is unavailable."), { statusCode: 503 });
  }
  const authorization = req.headers.authorization;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
    throw Object.assign(new Error("Service authentication required."), { statusCode: 401 });
  }
  const token = readSecret(authorization.slice("Bearer ".length));
  if (!token) throw Object.assign(new Error("Invalid service credential."), { statusCode: 401 });
  const candidate = tokenDigest(token);
  const match = SERVICE_AUTH.credentials.find((credential) => crypto.timingSafeEqual(credential.digest, candidate));
  if (!match) throw Object.assign(new Error("Invalid service credential."), { statusCode: 401 });
  return { callerId: match.callerId, generation: match.generation };
}

function consumeRateLimit(callerId, routeKey, maximum) {
  const now = Date.now();
  const key = `${callerId}:${routeKey}`;
  const existing = rateLimitWindows.get(key);
  if (!existing || now - existing.startedAt >= RATE_LIMIT_WINDOW_MS) {
    rateLimitWindows.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (existing.count >= maximum) return false;
  existing.count += 1;
  return true;
}

async function runProtectedRoute(req, res, routeKey, handler) {
  let identity;
  try {
    identity = authenticateServiceRequest(req);
  } catch (error) {
    sendJson(res, error.statusCode ?? 401, { ok: false, error: { message: error.message } });
    return;
  }
  req.forgeContext.callerId = identity.callerId;
  res.setHeader("x-forge-caller-id", identity.callerId);

  const config = PROTECTED_ROUTE_CONFIG.get(routeKey);
  if (!config) {
    sendJson(res, 500, { ok: false, error: { message: "Protected route configuration is missing." } });
    return;
  }
  if (!consumeRateLimit(identity.callerId, routeKey, config.requestsPerWindow)) {
    sendJson(res, 429, { ok: false, retryable: true, error: { message: "Caller rate limit exceeded." } });
    return;
  }
  const active = activeRouteCounts.get(routeKey) ?? 0;
  if (active >= config.concurrency) {
    sendJson(res, 429, { ok: false, retryable: true, error: { message: "Route concurrency limit reached." } });
    return;
  }
  activeRouteCounts.set(routeKey, active + 1);
  try {
    await handler(req, res);
  } finally {
    const remaining = Math.max(0, (activeRouteCounts.get(routeKey) ?? 1) - 1);
    if (remaining === 0) activeRouteCounts.delete(routeKey);
    else activeRouteCounts.set(routeKey, remaining);
  }
}

function decodeBase64Field(payload, field, required = true) {
  const value = payload?.[field];
  if (typeof value !== "string" || value.length === 0) {
    if (!required) return null;
    throw Object.assign(new Error(`${field} is required.`), { statusCode: 400 });
  }
  const bytes = Buffer.from(value, "base64");
  if (bytes.byteLength === 0) throw Object.assign(new Error(`${field} is empty.`), { statusCode: 400 });
  return bytes;
}

// Versioned binary transport avoids base64 and whole-episode JSON copies.
// Explicit operator limits always take precedence over the binary default.
const binaryLimit = readPositiveInteger(process.env.MAX_BACKGROUND_EFFECT_INPUT_BYTES)
  ?? readPositiveInteger(process.env.MAX_INPUT_BYTES) ?? 192 * 1024 * 1024;

export function unpackBackgroundRender(body, total = body.length) {
  const invalid = () => Object.assign(new Error("Invalid background render envelope."), { statusCode: 400 });
  if (body.length < 4) throw invalid();
  const size = body.readUInt32BE(0);
  if (!size || size > 1024 * 1024 || size + 4 > body.length) throw invalid();
  let header;
  try { header = JSON.parse(body.toString("utf8", 4, 4 + size)); } catch { throw invalid(); }
  if (!Array.isArray(header?.lengths) || header.lengths.length < 3 || header.lengths.length > 67) throw invalid();
  let cursor = 4 + size;
  const parts = header.lengths.map((length, i) => {
    if (!Number.isSafeInteger(length) || length < 0 || (!length && i !== 2) || cursor + length > total) throw invalid();
    cursor += length;
    return length;
  });
  const t = header.timeline;
  if (cursor !== total || !Array.isArray(t?.clips) || !t.clips.length || t.clips.length > 2048
      || !Array.isArray(t.layers) || t.layers.length > 512 || !Array.isArray(t.images)
      || t.images.length !== parts.length - 3 || t.images.some(i => typeof i !== "boolean")) throw invalid();
  let end = 0;
  for (const clip of t.clips) {
    if (!clip || clip.start !== end || !Number.isInteger(clip.end) || clip.end <= end || clip.end > 216000
        || !Number.isInteger(clip.offset) || clip.offset < 0 || clip.offset >= 216000
        || !Number.isInteger(clip.asset) || clip.asset < -1 || clip.asset >= t.images.length || t.images[clip.asset]) throw invalid();
    end = clip.end;
  }
  if (t.blends !== undefined && (!Array.isArray(t.blends) || t.blends.length > 1000 || t.blends.some((b,i) =>
      !Number.isInteger(b?.start) || !Number.isInteger(b.end) || !Number.isInteger(b.offset)
      || b.start < (t.blends[i-1]?.end ?? 0) || b.end > end || b.end-b.start < 2
      || b.offset < 0 || b.offset+b.end-b.start > 216000
      || !t.clips.some(c=>c.asset===-1 && c.start<=b.start && b.end===c.end)))) throw invalid();
  if (t.dips !== undefined && (!Array.isArray(t.dips) || t.dips.length > 2048 || t.dips.some(d =>
      !Number.isInteger(d?.start) || !Number.isInteger(d.end) || d.start < 0 || d.end > end || d.end-d.start < 2))) throw invalid();
  for (const layer of t.layers) {
    if (!layer || !Number.isInteger(layer.asset) || layer.asset < 0 || layer.asset >= t.images.length
        || !Number.isInteger(layer.start) || !Number.isInteger(layer.end) || layer.start < 0 || layer.end > end
        || layer.start >= layer.end || !Number.isInteger(layer.offset) || layer.offset < 0 || layer.offset >= 216000
        || (layer.extension != null && (!["hold","loop"].includes(layer.extension) || t.images[layer.asset] || layer.offset))
        || !Array.isArray(layer.rect) || layer.rect.length !== 4
        || layer.rect.some(v => !Number.isFinite(v) || v < 0 || v > 100)) throw invalid();
    if (layer.skips !== undefined) {
      const steps = layer.skips;
      if (!Array.isArray(steps) || steps.length > 1000 || steps.some((s,i) =>
        !Number.isInteger(s?.at) || s.at <= (steps[i-1]?.at ?? -1) || s.at > layer.end-layer.start ||
        !Number.isSafeInteger(s.frames) || s.frames <= 0)
        || steps.reduce((sum,s)=>sum+s.frames,layer.end-layer.start)>216000) throw invalid();
    }
  }
  if (header.deliveryHeight !== undefined && ![720,1080].includes(header.deliveryHeight)) throw invalid();
  return { plan: header.plan, timeline: header.timeline, deliveryHeight: header.deliveryHeight, parts };
}

// Stage one part at a time. The request may contain both a long VP9 recording
// and a PCM master; neither needs to remain resident during segmentation.
async function stageBinaryRender(req, directory) {
  const total = Number(req.headers["content-length"]);
  if (!Number.isSafeInteger(total) || total < 4)
    throw Object.assign(new Error("A render content length is required."), { statusCode: 400 });
  if (total > binaryLimit) throw Object.assign(new Error("Render request too large."), { statusCode: 413 });
  const chunks = req.iterator({ destroyOnReturn: false });
  let buffer = Buffer.alloc(0);
  async function* take(count) {
    while (count > 0) {
      if (!buffer.length) {
        const next = await chunks.next();
        if (next.done) throw Object.assign(new Error("Incomplete render upload."), { statusCode: 400 });
        buffer = next.value;
        req.forgeContext.inputBytes += buffer.length;
      }
      const piece = buffer.subarray(0, count);
      buffer = buffer.subarray(piece.length);
      count -= piece.length;
      yield piece;
    }
  }
  async function read(count) {
    const pieces = [];
    for await (const piece of take(count)) pieces.push(piece);
    return Buffer.concat(pieces);
  }
  try {
    const prefix = await read(4);
    const size = prefix.readUInt32BE();
    if (size > 1024 * 1024 || size + 4 > total)
      throw Object.assign(new Error("Invalid render header."), { statusCode: 400 });
    const payload = unpackBackgroundRender(Buffer.concat([prefix, await read(size)]), total);
    const files = [];
    for (const [index, length] of payload.parts.entries()) {
      if (!length) { files.push(null); continue; }
      const head = await read(Math.min(length, 376));
      const type = identifyMedia(head, { wavOnly: index === 1, image: index === 2 || payload.timeline.images[index - 3] === true });
      const file = path.join(directory, "part-" + index + type.extension);
      const handle = await fsPromises.open(file, "wx", 0o600);
      try {
        await handle.writeFile(head);
        for await (const chunk of take(length - head.length)) await handle.writeFile(chunk);
      } finally { await handle.close(); }
      files.push({ ...type, path: file });
    }
    return { payload, files };
  } finally { await chunks.return(); }
}

async function stageLegacyRender(req, directory) {
  const body = await readRequestBuffer(req, MAX_BACKGROUND_EFFECT_INPUT_BYTES);
  const payload = JSON.parse(body.toString("utf8"));
  const source = decodeBase64Field(payload, "source_base64");
  const audio = decodeBase64Field(payload, "audio_master_base64", false);
  const replacement = decodeBase64Field(payload, "replacement_asset_base64", false);
  return { payload, files: [
    await stageMediaInput(source, directory, "source"),
    audio && await stageMediaInput(audio, directory, "audio-master", { wavOnly: true }),
    replacement && await stageMediaInput(replacement, directory, "replacement", { image: true }),
  ] };
}

const audioReferenceType="application/vnd.forge.hammer-audio-references-v1";
// Same exact Studio Rack engine as the synchronous reference route. Only
// the transfer service may retain the scratch until the gateway confirms it.
async function processStudioFinal({source,edit,signal,deliver,report}){
  const {metadata,references}=edit;
  if(!Array.isArray(references)||references.length>3||references.length!==1+(metadata.bookends?.length??0)||
    metadata.render_purpose!=="final"||metadata.monitor_only||metadata.local_root_abs||metadata.local_relpath||
    !metadata.final_audio_identity||metadata.canonical_workpiece_path!==references[0].path||
    !references[0].path.startsWith("recordings/")||references[0].sha256!==metadata.source_sha256||
    references[0].sha256!==source.sha256||references[0].bytes!==source.bytes||
    references.slice(1).some((r,i)=>r.sha256!==metadata.bookends[i].hash))throw Error("Audio source conflict.");
  return withTempDir(async dir=>{
    const inputs=references.map(r=>storageSource(process.env.FORGE_HAMMER_STORAGE_ORIGIN,metadata.workpiece_id,r));
    const free=await fsPromises.statfs(dir),scratch=readPositiveInteger(process.env.FORGE_HAMMER_SCRATCH_BYTES);
    const available=scratch-inputs.reduce((n,s)=>n+s.bytes,0);
    if(!Number.isSafeInteger(available)||available<1024**3||scratch>free.bavail*free.bsize)throw Object.assign(Error("Insufficient audio space."),{statusCode:413});
    const files=[];
    const staging=AbortSignal.any([signal,AbortSignal.timeout(120000)]);
    for(const [i,input] of inputs.entries()){
      const file=path.join(dir,"verified-"+i);
      await stage(input,file,staging,(_,n,total)=>report("input",n,total));
      const fd=await fsPromises.open(file,"r");
      const head=Buffer.alloc(Math.min(input.bytes,65536));
      try{await fd.read(head,0,head.length,0);}finally{await fd.close();}
      files.push({head,path:file,sha256:input.sha256});
    }
    report("mix",0,1);
    const {computeReferencedAudio}=await import("./hammer-audio.mjs");
    const {header,wave}=await computeReferencedAudio(metadata,files,signal,dir,available,true);
    if(!wave||wave.stride!==4)throw Error("Expected stereo master.");
    await deliver({kind:"wave",bytes:wave.bytes,sha256:wave.sha256,metadata:JSON.parse(header.toString("utf8",4))},
      ({start,end})=>createReadStream(wave.path,{start,end,signal}));
  });
}

async function handleReferencedAudio(req,res) {
  if(req.forgeContext.callerId!=="netlify")return sendJson(res,403,{ok:false});
  if(fileLane.busy() || (activeRouteCounts.get("POST /render/background-effect")??0)>0)
    return sendJson(res,429,{ok:false});
  const disconnect=new AbortController();
  res.once("close",()=>{if(!res.writableFinished)disconnect.abort();});
  const deadline=Date.now()+FFMPEG_TIMEOUT_MS;
  const timer=setTimeout(()=>disconnect.abort(),FFMPEG_TIMEOUT_MS);
  const signal=disconnect.signal;
  const checkTime=()=>{
    if(Date.now()>=deadline)disconnect.abort();
    signal.throwIfAborted();
  };
  try {
    const {metadata,references}=JSON.parse((await readRequestBuffer(req,512*1024)).toString("utf8"));
    if(!Array.isArray(references) || references.length>3 || references.length!==1+(metadata.bookends?.length??0) ||
       metadata.render_purpose!=="final" || metadata.monitor_only || metadata.local_root_abs || metadata.local_relpath ||
       !metadata.final_audio_identity || metadata.canonical_workpiece_path!==references[0].path ||
       !references[0].path.startsWith("recordings/") || references[0].sha256!==metadata.source_sha256 ||
       references.slice(1).some((r,i)=>r.sha256!==metadata.bookends[i].hash))throw Error();
    await withTempDir(async dir=>{
      const scratch=readPositiveInteger(process.env.FORGE_HAMMER_SCRATCH_BYTES);
      const {bavail,bsize}=await fsPromises.statfs(dir);
      const sources=references.map(source=>storageSource(process.env.FORGE_HAMMER_STORAGE_ORIGIN,metadata.workpiece_id,source));
      const required=sources.reduce((n,s)=>n+s.bytes,0)+1024**3;
      if(!scratch || scratch>bavail*bsize || !Number.isSafeInteger(required) || required>scratch)
        return sendJson(res,413,{ok:false});
      const files=[];
      for(const [i,source] of sources.entries()){
        const file=path.join(dir,"verified-"+i);
        await stage(source,file,signal,()=>{if(Date.now()>=deadline)disconnect.abort();});
        checkTime();
        const fd=await fsPromises.open(file,"r");
        const head=Buffer.alloc(Math.min(source.bytes,65536));
        try{await fd.read(head,0,head.length,0);}finally{await fd.close();}
        files.push({head,path:file,sha256:source.sha256});
      }
      const {computeReferencedAudio}=await import("./hammer-audio.mjs");
      const {header,output,wave}=await computeReferencedAudio(metadata,files,signal,dir,scratch-required+1024**3);
      checkTime();
      res.writeHead(200,{"content-type":"application/octet-stream","content-length":header.length+(wave?.bytes ?? output.length),"cache-control":"no-store"});
      if(wave){
        res.write(header);
        await pipeline(createReadStream(wave.path),res,{signal});
      }else await pipeline([header,output],res,{signal});
    });
  }catch(error){
    if(res.headersSent)res.destroy();
    else sendJson(res,signal.aborted?504:error.statusCode??422,{ok:false});
  }finally{clearTimeout(timer);}
}

const referenceType="application/vnd.forge.hammer-references-v1";
async function stageReferences(req,directory,signal) {
  const raw=await readRequestBuffer(req,1024*1024);
  const header=JSON.parse(raw.toString("utf8"));
  const invalid=()=>{throw Object.assign(Error("Invalid media references."),{statusCode:400});};
  if(![720,1080].includes(header.deliveryHeight)||!Array.isArray(header.references) ||
     header.references.length>67 || !header.references[0]?.path?.startsWith("recordings/"))invalid();
  const sources=header.references.map((ref,i)=>i===2&&ref===null?null:
    storageSource(process.env.FORGE_HAMMER_STORAGE_ORIGIN,header.episode,ref));
  const lengths=sources.map(source=>source?.bytes??0);
  const scratch=readPositiveInteger(process.env.FORGE_HAMMER_SCRATCH_BYTES);
  const {bavail,bsize}=await fsPromises.statfs(directory);
  const required=lengths.reduce((s,n)=>s+n,0)+MAX_BACKGROUND_EFFECT_OUTPUT_BYTES;
  if(!scratch || scratch>bavail*bsize || !Number.isSafeInteger(required) || required>scratch)
    throw Object.assign(Error("Insufficient reserved scratch."),{statusCode:413});
  const prefix=Buffer.alloc(4);
  const envelope=Buffer.from(JSON.stringify({plan:header.plan,timeline:header.timeline,deliveryHeight:header.deliveryHeight,lengths}));
  prefix.writeUInt32BE(envelope.length);
  const payload=unpackBackgroundRender(Buffer.concat([prefix,envelope]),4+envelope.length+required-MAX_BACKGROUND_EFFECT_OUTPUT_BYTES);
  const files=[];
  // Limit the entire retrieval phase, including the last sequential input.
  const staging=AbortSignal.any([signal,AbortSignal.timeout(240_000)]);
  for(const [i,source] of sources.entries()){
    if(!source){files.push(null);continue;}
    const file=path.join(directory,"input-"+i);
    const type=await stage(source,file,staging,()=>{}, {wavOnly:i===1,image:i===2||payload.timeline.images[i-3]===true});
    files.push({...type,path:file});
  }
  return {payload,files};
}

async function handleBackgroundEffectRender(req, res) {
  try {
    const referenced=req.headers["content-type"]===referenceType;
    if(referenced && (!FILE_ONLY || req.forgeContext.callerId!=="worker"))return sendJson(res,403,{ok:false});
    const cancelled=new AbortController();
    res.once("close",()=>{if(!res.writableFinished)cancelled.abort();});
    const signal=AbortSignal.any([cancelled.signal,AbortSignal.timeout(BACKGROUND_EFFECT_TIMEOUT_MS)]);
    const binary = referenced || req.headers["content-type"] === "application/vnd.forge.background-v1";
    await withTempDir(async (tempDir) => {
      const { payload, files } = referenced ? await stageReferences(req,tempDir,signal) : await (binary ? stageBinaryRender : stageLegacyRender)(req, tempDir);
      if (!payload?.plan || typeof payload.plan !== "object") throw Object.assign(new Error("plan is required."), { statusCode: 400 });
      const [input, audio, replacement, ...layers] = files;
      const sourcePath = input.path;
      const audioPath = audio?.path;
      const replacementPath = replacement?.path;
      const planPath = path.join(tempDir, "background-effect-plan.json");
      const outputPath = path.join(tempDir, "video-master.mp4");
      const sourceInspection = await inspectMediaFile(input, true,signal);
      assertDurationWithinLimit(sourceInspection, MAX_BACKGROUND_EFFECT_DURATION_MS, "Background-effect render");
      const plan = { ...payload.plan };
      delete plan.timeline;
      if (binary) {
        const assets = [];
        for (const [index, staged] of layers.entries()) {
          const image = payload.timeline?.images?.[index] === true;
          if (!image) assertDurationWithinLimit(await inspectMediaFile(staged,false,signal), MAX_BACKGROUND_EFFECT_DURATION_MS, "Video layer");
          assets.push({ format: staged.format, path: staged.path, image });
        }
        plan.timeline = { ...payload.timeline, assets };
      }
      await fsPromises.writeFile(planPath, JSON.stringify(plan));
      const height = binary && payload.deliveryHeight;
      if(height) {
        for(const staged of [input,...layers.filter(layer=>!layer.image)]) {
          const tracks=(await probeStreams(staged,signal)).streams.filter(track=>track.codec_type==="video");
          if(tracks.length!==1 || tracks[0].disposition?.attached_pic || tracks[0].side_data_list?.some(side=>side.rotation) ||
             Number(tracks[0].tags?.rotate || 0)!==0 || ![undefined,"N/A","1:1"].includes(tracks[0].sample_aspect_ratio))
            throw Object.assign(Error("Unsupported source orientation or pixel aspect ratio."),{statusCode:422});
        }
      }
      const width = height === 720 ? 1280 : 1920;
      const args = ["background-effects-render.py", "--input", sourcePath, "--output", outputPath, "--plan", planPath,
        "--container", input.format, "--width", String(height ? width : sourceInspection.width), "--height", String(height || sourceInspection.height)];
      if(referenced)args.push("--output-limit",String(MAX_BACKGROUND_EFFECT_OUTPUT_BYTES));
      if (sourceInspection.bt709) args.push("--bt709");
      if (sourceInspection.fullRange) args.push("--full-range");
      if (audioPath) args.push("--audio", audioPath);
      if (replacementPath) args.push("--replacement", replacementPath);
      const executed = await runCommand("python", args, BACKGROUND_EFFECT_TIMEOUT_MS,signal);
      const report = JSON.parse(executed.stdout.trim());
      if (!report?.ok || !report.evidence) throw new Error("Background-effect renderer returned invalid evidence.");
      const probe = await runCommand("ffprobe", ["-v", "error", ...mediaInputArgs({ format: "mov" }),
        "-show_streams", "-show_format", "-of", "json", outputPath], Math.min(FFMPEG_TIMEOUT_MS, 30_000),signal);
      const inspection = JSON.parse(probe.stdout);
      const verified = parseFfprobeMedia(inspection);
      if (height) {
        const video = inspection.streams.filter(s=>s.codec_type==="video");
        if (video.length!==1 || verified.width!==width || verified.height!==height ||
            video[0].avg_frame_rate!=="30/1" || Number(video[0].nb_frames)!==report.evidence.frame_count)
          throw Error("Delivery profile verification failed.");
        report.evidence.output_profile_id="hammer-video-"+height+"p30-v1";
      }
      if(referenced) {
        await runCommand("ffmpeg",["-nostdin","-v","error","-xerror","-threads","2",...mediaInputArgs({format:"mov"}),"-i",outputPath,
          "-map","0:v","-map","0:a","-f","null","-"],BACKGROUND_EFFECT_TIMEOUT_MS,signal);
        report.evidence.output_sha256=await hashFile(outputPath,signal);
      }
      const expected = report.evidence.frame_count / report.evidence.fps;
      if (!inspection.streams.every(stream => Math.abs(Number(stream.duration) - expected) <= 0.05
        && Math.abs(Number(stream.start_time)) <= 0.035)) throw new Error("Video and audio durations do not agree.");
      if ((audio && !verified.has_audio) || verified.width !== report.evidence.width || verified.height !== report.evidence.height
          || Math.abs(verified.duration_ms - report.evidence.frame_count * 1000 / report.evidence.fps) > 50)
        throw new Error("Background render output does not match its frame or audio evidence.");
      const { size } = await fsPromises.stat(outputPath);
      assertOutputWithinLimit({ byteLength: size }, MAX_BACKGROUND_EFFECT_OUTPUT_BYTES, "Background-effect render");
      res.writeHead(200, {
        "content-type": "video/mp4",
        "content-length": size,
        "cache-control": "no-store",
        "x-forge-request-id": req.forgeContext.requestId,
        "x-forge-render-evidence": Buffer.from(JSON.stringify(report.evidence)).toString("base64url"),
      });
      await pipeline(createReadStream(outputPath), res,{signal});
    });
  } catch (error) {
    if (res.headersSent) return res.destroy();
    if(req.headers["content-type"]===referenceType)return sendJson(res,error.statusCode??500,{ok:false});
    sendJson(res, error.statusCode ?? 500, { ok: false, error: { message: error.message, stderr: error.stderr ?? null } });
  }
}

async function handleFfmpegVersion(_req, res) {
  try {
    const result = await runCommand("ffmpeg", ["-version"], FFMPEG_TIMEOUT_MS);
    const lines = result.stdout.split(/\r?\n/).filter(Boolean);
    const version=/^ffmpeg version ([^ ]+)/.exec(lines[0]??'')?.[1];
    if(version!==RUNTIME_CONTRACT.version)throw Object.assign(new Error('Native FFmpeg runtime version does not match its build contract.'),{statusCode:503});
    sendJson(res, 200, {
      ok: true,
      service: "forge-ffmpeg",
      ffmpeg: {
        version,
        source_sha256:RUNTIME_CONTRACT.sourceSha256,
        first_line: lines[0] ?? null,
        lines,
      },
    });
  } catch (error) {
    sendJson(res, error.statusCode ?? 500, {
      ok: false,
      error: {
        message: error.message,
        stderr: error.stderr ?? null,
      },
    });
  }
}

async function handleTranscodeWav(req, res) {
  try {
    const inputBuffer = await readRequestBuffer(req, MAX_TRANSCODE_INPUT_BYTES);
    if (inputBuffer.byteLength === 0) {
      sendJson(res, 400, {
        ok: false,
        error: { message: "POST /transcode/wav requires a non-empty binary body." },
      });
      return;
    }

    const requestId = req.forgeContext.requestId;
    const output = await withTempDir(async (tempDir) => {
      const input=await stageMediaInput(inputBuffer,tempDir,'input');
      const inputPath=input.path;
      const outputPath = path.join(tempDir, "output.wav");
      const sourceInspection = await inspectAudioForTranscode(input);
      assertDurationWithinLimit(sourceInspection, MAX_TRANSCODE_DURATION_MS, "WAV transcode");
      await runCommand("ffmpeg", [
        "-hide_banner",
        "-loglevel", "error",
        "-y",
        ...mediaInputArgs(input), "-i", inputPath,
        "-map", "0:a:0",
        "-vn",
        "-acodec", "pcm_s16le",
        "-ar", "48000",
        "-ac", "1",
        outputPath,
      ], FFMPEG_TIMEOUT_MS);
      assertDurationWithinLimit(await inspectAudioForTranscode({path: outputPath, format: "wav"}),
        MAX_TRANSCODE_DURATION_MS, "Normalized WAV");
      const bytes = await fsPromises.readFile(outputPath);
      assertOutputWithinLimit(bytes, MAX_TRANSCODE_OUTPUT_BYTES, "WAV transcode");
      return { bytes };
    });

    res.writeHead(200, {
      "content-type": "audio/wav",
      "content-length": output.bytes.byteLength,
      "cache-control": "no-store",
      "x-forge-request-id": requestId,
      "x-forge-output-format": "wav",
      "x-forge-output-sample-rate": "48000",
      "x-forge-output-channels": "1",
    });
    res.end(output.bytes);
  } catch (error) {
    sendJson(res, error.statusCode ?? 500, {
      ok: false,
      error: {
        message: error.message,
        stderr: error.stderr ?? null,
      },
    });
  }
}

async function handleProbeMedia(req, res) {
  try {
    const brandInspection = req.headers["x-forge-brand-inspection"] === "1";
    const cap = brandInspection ? Math.min(MAX_PROBE_INPUT_BYTES, 32 * 1024 * 1024) : MAX_PROBE_INPUT_BYTES;
    if (Number(req.headers["content-length"]) > cap) throw Object.assign(new Error("Probe input exceeds byte limit."), { statusCode: 413 });
    const inputBuffer = await readRequestBuffer(req, cap);
    if (inputBuffer.byteLength === 0) {
      sendJson(res, 400, { ok: false, error: { message: "POST /probe/media requires a non-empty binary body." } });
      return;
    }
    const result = await withTempDir(async (tempDir) => {
      return inspectMediaFile(await stageMediaInput(inputBuffer,tempDir,'input'));
    });
    assertDurationWithinLimit(result, MAX_PROBE_DURATION_MS, "Media probe");
    sendJson(res, 200, { ok: true, inspection: result });
  } catch (error) {
    sendJson(res, error.statusCode ?? 500, { ok: false, error: { message: error.message, stderr: error.stderr ?? null } });
  }
}

async function handleDerivePoster(req, res) {
  try {
    const inputBuffer = await readRequestBuffer(req, MAX_POSTER_INPUT_BYTES);
    if (inputBuffer.byteLength === 0) {
      sendJson(res, 400, { ok: false, error: { message: "POST /derive/poster requires a non-empty binary body." } });
      return;
    }
    const output = await withTempDir(async (tempDir) => {
      const input=await stageMediaInput(inputBuffer,tempDir,'input');
      const inputPath=input.path;
      const outputPath = path.join(tempDir, "poster.jpg");
      const inspection = await inspectMediaFile(input);
      assertDurationWithinLimit(inspection, MAX_POSTER_DURATION_MS, "Poster extraction");
      await runCommand("ffmpeg", [
        "-hide_banner",
        "-loglevel", "error",
        "-ss", "0.1",
        ...mediaInputArgs(input), "-i", inputPath,
        "-frames:v", "1",
        "-vf", "scale='min(1280,iw)':-2",
        "-y",
        outputPath,
      ], FFMPEG_TIMEOUT_MS);
      const bytes = await fsPromises.readFile(outputPath);
      assertOutputWithinLimit(bytes, MAX_POSTER_OUTPUT_BYTES, "Poster extraction");
      return bytes;
    });
    res.writeHead(200, {
      "content-type": "image/jpeg",
      "content-length": output.byteLength,
      "cache-control": "no-store",
      "x-forge-request-id": req.forgeContext.requestId,
      "x-forge-output-format": "jpeg",
    });
    res.end(output);
  } catch (error) {
    sendJson(res, error.statusCode ?? 500, { ok: false, error: { message: error.message, stderr: error.stderr ?? null } });
  }
}

const server = http.createServer(async (req, res) => {
  const method = req.method ?? "GET";
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const requestId = buildRequestId();
  const startedAt = Date.now();
  req.forgeContext = { requestId, callerId: "public", inputBytes: 0 };
  res.setHeader("x-forge-request-id", requestId);
  res.on("finish", () => {
    const outputLength = Number(res.getHeader("content-length"));
    console.log(JSON.stringify({
      event: "forge_ffmpeg_request",
      request_id: requestId,
      caller_id: req.forgeContext.callerId,
      method,
      route: url.pathname,
      status: res.statusCode,
      input_bytes: req.forgeContext.inputBytes,
      output_bytes: Number.isFinite(outputLength) ? outputLength : null,
      duration_ms: Date.now() - startedAt,
    }));
  });

  try {
    if (method === "GET" && url.pathname === "/health") {
      await handleHealth(req, res);
      return;
    }

    // Match the gateway's release mode. Only new requests are fenced.
    const releaseMode = process.env.FORGE_STORAGE_RELEASE_MODE;
    if (releaseMode !== undefined && releaseMode !== "open") {
      res.setHeader("Retry-After", "60");
      res.setHeader("Cache-Control", "no-store");
      return sendJson(res, 503, { ok: false, error: { message: "Media processing paused." } });
    }

    if (ASR_ONLY && !(method === "POST" && url.pathname === "/transcode/wav")) {
      return sendJson(res, 404, {ok:false,error:{message:"Route unavailable."}});
    }
    if (FILE_ONLY && method==="POST" && url.pathname==="/render/studio-rack" && req.headers["content-type"]===audioReferenceType) {
      await runProtectedRoute(req,res,"POST /render/studio-rack",handleReferencedAudio);
      return;
    }
    if (FILE_ONLY && method==="POST" && url.pathname==="/render/background-effect" && req.headers["content-type"]===referenceType) {
      await runProtectedRoute(req,res,"POST /render/background-effect",async()=>{
        if(fileLane.busy() || activeRouteCounts.get("POST /render/background-effect")>1 || activeRouteCounts.get("POST /render/studio-rack")>0)return sendJson(res,429,{ok:false});
        await handleBackgroundEffectRender(req,res);
      });
      return;
    }
    if (FILE_ONLY && method==="POST" && method+" "+url.pathname!==transferKey)
      return sendJson(res,404,{ok:false});
    if (FILE_ONLY && method+" "+url.pathname===transferKey) {
      await runProtectedRoute(req,res,transferKey,async()=>{
        try {
          const audioRequest=req.headers["content-type"]==="application/vnd.forge.hammer-async-audio-v1";
          const data=JSON.parse((await readRequestBuffer(req,audioRequest?512*1024:32*1024)).toString("utf8"));
          if(audioRequest){
            if(data?.action!=="start"||data?.edit?.kind!=="studio-v1"||data.source!==undefined)return sendJson(res,400,{ok:false});
            data.source=data.edit.references?.[0];
          }
          if(data?.action==="start"&&data.edit?.kind==="studio-v1"&&(
            data.episode!==data.edit.metadata?.workpiece_id || data.workspace!==data.edit.metadata?.workspace_id ||
            data.revision!==data.edit.metadata?.final_audio_identity?.recording_revision_id ||
            data.source?.path!==data.edit.references?.[0]?.path))return sendJson(res,400,{ok:false});
          if(data?.action==="start" && !fileLane.busy() && [...activeRouteCounts].some(([k,n])=>k!==transferKey && k.startsWith("POST ") && n>0))
            return sendJson(res,429,{ok:false,retryable:true});
          if(data?.action==="start" && !consumeRateLimit(req.forgeContext.callerId,"transfer-start",6))
            return sendJson(res,429,{ok:false,retryable:true});
          const result=await fileLane.execute(data,req.forgeContext.callerId,res);
          if(result)sendJson(res,200,result);
        } catch(error) {
          if(res.headersSent)res.destroy();
          else sendJson(res,error.statusCode??400,{ok:false});
        }
      });
      return;
    }
    if (method === "GET" && url.pathname === "/ffmpeg/version") {
      await runProtectedRoute(req, res, "GET /ffmpeg/version", handleFfmpegVersion);
      return;
    }

    if ((method === "POST" || method === "GET") && url.pathname === "/render/studio-rack") {
      await runProtectedRoute(req, res, method + " /render/studio-rack", async () => {
        if (req.forgeContext.callerId !== "netlify") return sendJson(res, 403, { ok: false });
        const audio = await import("./hammer-audio.mjs");
        if (method === "GET") {
          await audio.loadHammerLinuxRunner();
          return sendJson(res, 200, { ok: true, engine: "hammer-studio-rack", ffmpeg: true, ffprobe: true });
        }
        let input;
        try {
          input = await readRequestBuffer(req, MAX_INPUT_BYTES);
        } catch (error) {
          if (error.statusCode !== 413) throw error;
          return sendJson(res, 413, { ok: false, error: { message: "Studio Rack input exceeds the configured byte limit." } });
        }
        try {
          const result = await audio.computeAudio(input);
          res.writeHead(200, { "content-type": "application/octet-stream", "content-length": result.length, "cache-control": "no-store" });
          res.end(result);
        } catch {
          sendJson(res, 422, { ok: false, error: { message: "Unable to verify or render this audio." } });
        }
      });
      return;
    }

    if (method === "POST" && url.pathname === "/transcode/wav") {
      await runProtectedRoute(req, res, "POST /transcode/wav", handleTranscodeWav);
      return;
    }
    if (method === "POST" && url.pathname === "/probe/media") {
      await runProtectedRoute(req, res, "POST /probe/media", handleProbeMedia);
      return;
    }
    if (method === "POST" && url.pathname === "/derive/poster") {
      await runProtectedRoute(req, res, "POST /derive/poster", handleDerivePoster);
      return;
    }
    if (method === "POST" && url.pathname === "/render/background-effect") {
      await runProtectedRoute(req, res, "POST /render/background-effect", handleBackgroundEffectRender);
      return;
    }

    sendJson(res, 404, {
      ok: false,
      error: {
        message: `No route for ${method} ${url.pathname}`,
      },
    });
  } catch (error) {
    sendJson(res, 500, {
      ok: false,
      error: {
        message: error instanceof Error ? error.message : "Unknown server error.",
      },
    });
  }
});

export { server };

if (process.env.FORGE_FFMPEG_DISABLE_LISTEN !== "1") {
  server.listen(PORT, HOST, () => {
    console.log(`forge-ffmpeg listening on http://${HOST}:${PORT}`);
  });

  process.on("SIGTERM", () => {
    server.close(() => process.exit(0));
  });

  process.on("SIGINT", () => {
    server.close(() => process.exit(0));
  });
}
