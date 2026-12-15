import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import fsPromises from "node:fs/promises";
import { handleHammerStudioRackRenderRequest } from "../scripts/hammer-studio-rack-render";
import { createRecordingGuard, type AdmittedLocalMediaReader } from "../scripts/hammer-dev-media-guard";
import { createDefaultHammerStudioRackState } from "../../hammer/src/editor/hammerStudioRack";
import { buildHammerAudioDspPlan, buildHammerAudioRenderIdentity } from "../../hammer/src/editor/hammerAudioDspPlan";

function commandAvailable(command: string): boolean {
  try {
    const result = spawnSync(command, ["-version"], {
      stdio: "ignore",
      windowsHide: true,
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

function runCommand(command: string, args: string[]): void {
  const result = spawnSync(command, args, {
    stdio: "pipe",
    windowsHide: true,
  });
  if (result.status === 0) return;
  throw new Error(result.stderr?.toString("utf8") || `${command} failed`);
}

function readWavDataChunk(buffer: Buffer): Buffer {
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkSize;
    if (chunkEnd > buffer.length) break;
    if (chunkId === "data") {
      return buffer.subarray(chunkStart, chunkEnd);
    }
    offset = chunkEnd + (chunkSize % 2);
  }
  throw new Error("WAV data chunk not found.");
}

function readWavPcmPeak(buffer: Buffer): number {
  const data = readWavDataChunk(buffer);
  let peak = 0;
  for (let index = 0; index + 1 < data.length; index += 2) {
    const sample = Math.abs(data.readInt16LE(index));
    if (sample > peak) peak = sample;
  }
  return peak / 32768;
}

function readWavPcmSamples(buffer: Buffer): Float32Array {
  const data = readWavDataChunk(buffer);
  const samples = new Float32Array(Math.floor(data.length / 2));
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = data.readInt16LE(index * 2) / 32768;
  }
  return samples;
}

function readMeanAbsDifference(a: Float32Array, b: Float32Array): number {
  const length = Math.min(a.length, b.length);
  if (length <= 0) return 0;
  let sum = 0;
  for (let index = 0; index < length; index += 1) {
    sum += Math.abs(a[index] - b[index]);
  }
  return sum / length;
}

async function run() {
  if (!commandAvailable("ffmpeg")) {
    console.log("Skipping hammer studio-rack route test (ffmpeg unavailable).");
    return;
  }
  const hasFfprobe = commandAvailable("ffprobe");

  const tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "hammer-studio-rack-route-test-"));
  const originalFetch = globalThis.fetch;
  let fixtureGuard: ReturnType<typeof createRecordingGuard> | undefined;
  try {
    const inputRelpath = "input.wav";
    const inputAbs = path.join(tempRoot, inputRelpath);
    runCommand("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=880:duration=1.8",
      "-ac",
      "2",
      "-ar",
      "48000",
      inputAbs,
    ]);
    if (process.platform === "win32") fixtureGuard = createRecordingGuard([tempRoot]);
    const fixtureNames = new Set([inputRelpath, "loudness-input.wav"]);
    // The portable branch is an algorithm-test fixture, not a substitute for
    // physical admission. Windows uses the actual guarded reader.
    const readLocalMedia: AdmittedLocalMediaReader = fixtureGuard?.readMedia ?? (async (request) => {
      assert.equal(request.root, tempRoot);
      assert.equal(typeof request.relativePath, "string");
      const absolutePath = path.resolve(tempRoot, request.relativePath!);
      assert.equal(path.dirname(absolutePath), tempRoot);
      assert.ok(fixtureNames.has(path.basename(absolutePath)));
      if (request.absolutePath) assert.equal(path.resolve(request.absolutePath), absolutePath);
      const bytes = await fsPromises.readFile(absolutePath);
      assert.ok(bytes.length <= request.maximumBytes);
      return { bytes, absolutePath, root: tempRoot, relativePath: path.basename(absolutePath) };
    });
    const canonicalOrigin = "https://studio-rack-canonical-fixture.invalid";
    const canonicalWrites: Array<{ path: string; bytes: Buffer; acknowledged: boolean }> = [];
    let rejectNextCommit = false;
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      assert.equal(url.origin, canonicalOrigin, "unexpected network target in Studio Rack fixture");
      assert.equal(url.pathname, "/tongs/workpieces/wp_hammer_studio_rack_test/commit-file");
      assert.equal(init?.method, "POST");
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer fixture-canonical-output");
      assert.equal(typeof init?.body, "string");
      const payload = JSON.parse(init!.body as string) as { path: string; bytes_base64: string; content_type: string; event_name: string };
      assert.equal(payload.content_type, "audio/wav");
      assert.equal(payload.event_name, "hammer.studio-rack.render.committed");
      const acknowledged = !rejectNextCommit;
      rejectNextCommit = false;
      canonicalWrites.push({ path: payload.path, bytes: Buffer.from(payload.bytes_base64, "base64"), acknowledged });
      return new Response(JSON.stringify(acknowledged ? { ok: true, data: {} } : { ok: false, error: { message: "Fixture commit rejected." } }), {
        status: acknowledged ? 200 : 500, headers: { "content-type": "application/json" },
      });
    };
    const context = { origin: canonicalOrigin, authorization: "Bearer fixture-canonical-output", userAuthorization: null, readLocalMedia };

    const rackState = createDefaultHammerStudioRackState();
    rackState.is_enabled = true;
    rackState.backend_preference = "ffmpeg";
    rackState.modules.eq.is_enabled = true;
    rackState.modules.eq.mid_gain_db = 5;

    const commonRequest = {
      workspace_id: "ws_hammer_studio_rack_test",
      workpiece_id: "wp_hammer_studio_rack_test",
      media_kind: "recording_audio" as const,
      timeline_segments: [
        {
          segment_id: "seg_1",
          start_sec: 0,
          end_sec: 1.8,
          gain_db: 0,
        },
      ],
      rack_state: rackState,
      dsp_plan: buildHammerAudioDspPlan(rackState),
      render_identity: buildHammerAudioRenderIdentity({ sourceIdentity: "recordings/input.wav", timelineIdentity: "timeline:test", historyHead: "head:test", dspFingerprint: buildHammerAudioDspPlan(rackState).dspFingerprint }),
      local_root_abs: tempRoot,
      local_relpath: inputRelpath,
      canonical_workpiece_path: "recordings/input.wav",
      mime_type: "audio/wav",
    };

    const nativeResult = await handleHammerStudioRackRenderRequest({
      ...commonRequest,
      requested_backend: "native",
    }, context);
    assert.equal(nativeResult.status, 200);
    assert.equal(nativeResult.payload.ok, true);
    assert.equal(nativeResult.payload.data?.status, "processed", nativeResult.payload.data?.failure_reason ?? "native render failed");

    assert.equal(nativeResult.payload.data?.output_local_relpath, null);
    const nativeOutRelpath = nativeResult.payload.data?.output_workpiece_path;
    assert.equal(typeof nativeOutRelpath, "string");
    const nativeCommit = canonicalWrites.at(-1);
    assert.equal(nativeCommit?.path, nativeOutRelpath);
    assert.equal(nativeCommit?.acknowledged, true);
    assert.ok(nativeCommit?.bytes.length);
    const nativeBytes = nativeCommit.bytes;
    const nativePeak = readWavPcmPeak(nativeBytes);

    const ffmpegResult = await handleHammerStudioRackRenderRequest({
      ...commonRequest,
      requested_backend: "ffmpeg",
    }, context);
    assert.equal(ffmpegResult.status, 200);
    assert.equal(ffmpegResult.payload.ok, true);
    assert.equal(
      ffmpegResult.payload.data?.status,
      "processed",
      `ffmpeg render failed: ${ffmpegResult.payload.data?.failure_reason ?? "unknown"}`,
    );
    assert.equal(ffmpegResult.payload.data?.settings_summary.export_audio_filter_mode, "filter_complex");
    assert.equal(ffmpegResult.payload.data?.settings_summary.export_audio_mapped_stream, "[outa]");
    assert.equal(ffmpegResult.payload.data?.settings_summary.export_output_codec, "pcm_s16le");
    assert.equal(ffmpegResult.payload.data?.settings_summary.export_output_sample_rate, 48000);
    assert.equal(ffmpegResult.payload.data?.settings_summary.export_output_channels, 2);
    assert.equal(ffmpegResult.payload.data?.settings_summary.export_output_mime_type, "audio/wav");
    assert.equal(ffmpegResult.payload.data?.settings_summary.voice_cleanup_enabled, false);
    if (hasFfprobe) {
      assert.equal(typeof ffmpegResult.payload.data?.settings_summary.export_input_codec, "string");
      assert.equal(typeof ffmpegResult.payload.data?.settings_summary.export_input_sample_rate, "number");
      assert.equal(typeof ffmpegResult.payload.data?.settings_summary.export_input_channels, "number");
      assert.equal(typeof ffmpegResult.payload.data?.settings_summary.export_input_duration, "number");
      const bitRate = ffmpegResult.payload.data?.settings_summary.export_input_bit_rate;
      if (bitRate != null) {
        assert.equal(typeof bitRate, "number");
      }
      assert.equal(ffmpegResult.payload.data?.settings_summary.export_input_probe_error, null);
    }

    assert.equal(ffmpegResult.payload.data?.output_local_relpath, null);
    const ffmpegOutRelpath = ffmpegResult.payload.data?.output_workpiece_path;
    assert.equal(typeof ffmpegOutRelpath, "string");
    const ffmpegCommit = canonicalWrites.at(-1);
    assert.equal(ffmpegCommit?.path, ffmpegOutRelpath);
    assert.equal(ffmpegCommit?.acknowledged, true);
    assert.ok(ffmpegCommit?.bytes.length);
    const ffmpegBytes = ffmpegCommit.bytes;
    const ffmpegPeak = readWavPcmPeak(ffmpegBytes);
    const diff = readMeanAbsDifference(readWavPcmSamples(nativeBytes), readWavPcmSamples(ffmpegBytes));

    assert.ok(
      diff > 0.01,
      `expected processed export to differ measurably from native/raw (mean_abs_diff=${diff}, native_peak=${nativePeak}, ffmpeg_peak=${ffmpegPeak})`,
    );

    const loudInputRelpath = "loudness-input.wav";
    runCommand("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-filter:a", "volume=0.08", "-ac", "2", "-ar", "48000", path.join(tempRoot, loudInputRelpath)]);
    const loudRack = createDefaultHammerStudioRackState(); loudRack.is_enabled = true; loudRack.backend_preference = "ffmpeg"; loudRack.voice_polish!.fixes.level_volume = true;
    const loudPlan = buildHammerAudioDspPlan(loudRack);
    const loudResult = await handleHammerStudioRackRenderRequest({ ...commonRequest, requested_backend: "ffmpeg", timeline_segments: [{ segment_id: "loud", start_sec: 0, end_sec: 12, gain_db: 0 }], rack_state: loudRack, dsp_plan: loudPlan, render_identity: buildHammerAudioRenderIdentity({ sourceIdentity: "recordings/loudness-input.wav", timelineIdentity: "timeline:loudness", historyHead: "head:loudness", dspFingerprint: loudPlan.dspFingerprint }), local_relpath: loudInputRelpath, canonical_workpiece_path: "recordings/loudness-input.wav" }, context);
    assert.equal(loudResult.payload.data?.status, "processed", loudResult.payload.data?.failure_reason ?? "loudness render failed");
    assert.equal(loudResult.payload.data?.exact_audio_receipt?.loudness.status, "verified");
    assert.equal(typeof loudResult.payload.data?.exact_audio_receipt?.loudness.first_pass?.integrated_lufs, "number");
    assert.equal(typeof loudResult.payload.data?.exact_audio_receipt?.loudness.second_pass_parameters?.measured_I, "number");
    assert.equal(typeof loudResult.payload.data?.exact_audio_receipt?.loudness.verification?.true_peak_dbtp, "number");
    assert.match(loudResult.payload.data?.settings_summary.exact_audio_post_filter_chain as string, /loudnorm=.*alimiter=/);
    const acknowledgedWrites = canonicalWrites.length;
    const unavailable = await handleHammerStudioRackRenderRequest({ ...commonRequest, requested_backend: "native" }, {
      ...context, origin: "", authorization: null,
    });
    assert.equal(unavailable.payload.data?.status, "failed");
    assert.equal(unavailable.payload.data?.output_workpiece_path, null);
    assert.equal(unavailable.payload.data?.output_local_relpath, null);
    assert.match(unavailable.payload.data?.failure_reason ?? "", /authority is unavailable/);
    assert.equal(canonicalWrites.length, acknowledgedWrites, "missing authority must not attempt a commit");
    rejectNextCommit = true;
    const rejected = await handleHammerStudioRackRenderRequest({ ...commonRequest, requested_backend: "native" }, context);
    assert.equal(rejected.payload.data?.status, "failed");
    assert.equal(rejected.payload.data?.output_workpiece_path, null);
    assert.equal(rejected.payload.data?.output_local_relpath, null);
    assert.equal(canonicalWrites.at(-1)?.acknowledged, false);
    assert.match(rejected.payload.data?.failure_reason ?? "", /Fixture commit rejected/);
    await assert.rejects(fsPromises.access(path.join(tempRoot, "hammer")), { code: "ENOENT" });
    console.log("Hammer studio-rack render route tests passed.");
  } finally {
    globalThis.fetch = originalFetch;
    await fixtureGuard?.dispose();
    await fsPromises.rm(tempRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}

run().catch((error) => {
  console.error("Hammer studio-rack render route tests failed:", error);
  process.exitCode = 1;
});
