#!/usr/bin/env python3
"""Deterministic CPU final-render compositor for Hammer background effects."""

from __future__ import annotations

import argparse
import hashlib
from contextlib import contextmanager
import json
import os
import stat
import time
import subprocess
import sys
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def clamp(value: float, low: float, high: float) -> float:
    return min(high, max(low, value))


def refine(mask: np.ndarray, settings: dict, previous: np.ndarray | None) -> np.ndarray:
    expansion = int(clamp(float(settings.get("subject_expansion_px", 0)), 0, 64))
    feather = int(clamp(float(settings.get("edge_feather_px", 0)), 0, 64))
    smoothing = clamp(float(settings.get("temporal_smoothing", 0)), 0, 1)
    result = np.clip(mask.astype(np.float32), 0, 1)
    if expansion:
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (expansion * 2 + 1, expansion * 2 + 1))
        result = cv2.dilate(result, kernel)
    if feather:
        size = feather * 2 + 1
        result = cv2.GaussianBlur(result, (size, size), max(0.1, feather / 3))
    if previous is not None and previous.shape == result.shape and smoothing:
        result = previous * smoothing + result * (1 - smoothing)
    return np.clip(result, 0, 1)


def background(frame: np.ndarray, effect: str, settings: dict, replacement: np.ndarray | None) -> np.ndarray:
    if effect == "blur":
        radius = max(0, min(64, int(settings.get("blur_px", 8))))
        if not radius:
            return frame
        size = radius * 2 + 1
        return cv2.GaussianBlur(frame, (size, size), max(0.1, radius / 3))
    if effect == "wash":
        dim = clamp(float(settings.get("dim_amount", 0.25)), 0, 1)
        desat = clamp(float(settings.get("desaturate_amount", 0.15)), 0, 1)
        gray = cv2.cvtColor(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
        return np.clip((frame * (1 - desat) + gray * desat) * (1 - dim), 0, 255).astype(np.uint8)
    if effect == "replacement_solid":
        color = str(settings.get("replacement_color", "#000000")).lstrip("#")
        if len(color) != 6:
            raise ValueError("background_effect_replacement_color_invalid")
        rgb = tuple(int(color[index:index + 2], 16) for index in (0, 2, 4))
        output = np.empty_like(frame)
        output[:] = rgb[::-1]
        return output
    if effect == "replacement_image" and replacement is not None:
        height, width = frame.shape[:2]
        h, w = replacement.shape[:2]
        fit = settings.get("fit", "cover")
        if fit not in ("cover", "contain"):
            raise ValueError("background_effect_fit_invalid")
        scale = (max if fit == "cover" else min)(width / w, height / h)
        # Crop before scaling so a panoramic input cannot allocate an enormous intermediate.
        if fit == "cover":
            x, y = max(1, round(width / scale)), max(1, round(height / scale))
            left, top = (w - x) // 2, (h - y) // 2
            return cv2.resize(replacement[top:top+y, left:left+x], (width, height), interpolation=cv2.INTER_AREA)
        x, y = max(1, round(w * scale)), max(1, round(h * scale))
        left, top = (width - x) // 2, (height - y) // 2
        output = np.zeros_like(frame)
        output[top:top+y, left:left+x] = cv2.resize(replacement, (x, y), interpolation=cv2.INTER_AREA)
        return output
    raise ValueError("background_effect_kind_unsupported")


def media_frames(asset, start, count, width, height, fps, layer=None):
    fmt = asset["format"]
    if fmt not in ("mov", "matroska", "avi", "ogg", "mpegts", "mpeg", "jpeg_pipe", "png_pipe", "webp_pipe"):
        raise ValueError("background_effect_media_format_invalid")
    decode = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-xerror", "-filter_threads", "1", "-threads", "2",
              "-protocol_whitelist", "file,pipe", "-format_whitelist", fmt, "-f", fmt]
    if fmt == "mov":
        decode += ["-enable_drefs", "0", "-use_absolute_path", "0"]
    if start:
        decode += ["-ss", str(start / fps)]
    image = asset.get("image", False)
    extension = (layer or {}).get("extension")
    if extension and (image or start or extension not in ("hold", "loop")):
        raise ValueError("invalid_footage_extension")
    if extension == "loop":
        decode += ["-stream_loop", "-1"]
    filters = f"scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2"
    channels = 4 if layer else 3
    if layer:
        if layer.get("cover"):
            filters = f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},format=bgra"
        else:
            filters = (f"scale={width}:{height}:force_original_aspect_ratio=decrease,format=bgra,"
                       f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black@0")
    if not image:
        filters = f"setpts=PTS-STARTPTS,fps={fps}:eof_action=pass," + filters
        if extension == "hold":
            filters += f",tpad=stop_mode=clone:stop={count}"
    decode += ["-noautorotate", "-i", asset["path"], "-map", "0:v:0", "-an", "-vf", filters,
               "-frames:v", str(1 if image else count), "-pix_fmt", "bgra" if layer else "bgr24", "-threads:v", "1", "-f", "rawvideo", "pipe:1"]
    with subprocess.Popen(decode, stdout=subprocess.PIPE) as source:
        try:
            raw = None
            for _ in range(count):
                if not image or raw is None:
                    raw = source.stdout.read(width * height * channels)
                if not raw:
                    break
                if len(raw) != width * height * channels:
                    raise ValueError("background_effect_invalid_frame")
                yield np.frombuffer(raw, np.uint8).reshape(height, width, channels)
            if source.wait():
                raise ValueError("background_effect_decode_failed")
        finally:
            if source.poll() is None:
                source.kill()


def overlay_frames(asset, layer, width, height, fps):
    count = layer["end"] - layer["start"]
    skips = {s["at"]: s["frames"] for s in layer.get("skips", [])}
    total = count + sum(skips.values())
    if total > 216000 or total < count:
        raise ValueError("invalid_layer_duration")
    cursor = 0
    output = 0
    next_frame = skips.get(0, 0)
    for frame in media_frames(asset, layer["offset"], total, width, height, fps, layer):
        if cursor == next_frame:
            yield frame, cursor, total - cursor - 1
            output += 1
            next_frame = cursor + 1 + skips.get(output, 0)
        cursor += 1
    if output != count or cursor != total:
        raise ValueError("incomplete_layer_cut")


def program_frames(args, timeline, fps):
    blends = iter((timeline or {}).get("blends", []))
    blend = next(blends, None)
    incoming = None
    source = {"format": args.container, "path": args.input}
    try:
        for index, (frame, presenter, reset) in enumerate(source_frames(args, timeline, fps)):
            if blend and index >= blend["start"]:
                count = blend["end"] - blend["start"]
                if not presenter or count < 2 or index >= blend["end"]:
                    raise ValueError("invalid_crossfade")
                if incoming is None:
                    incoming = media_frames(source, blend["offset"], count, args.width, args.height, fps)
                other = next(incoming, None)
                if other is None:
                    raise ValueError("incomplete_crossfade")
                alpha = (index - blend["start"]) / (count - 1)
                frame = cv2.addWeighted(frame, 1 - alpha, other, alpha, 0)
                if index + 1 == blend["end"]:
                    if next(incoming, None) is not None:
                        raise ValueError("unexpected_crossfade_frames")
                    incoming = None
                    blend = next(blends, None)
            yield frame, presenter, reset
        if blend:
            raise ValueError("missing_crossfade")
    finally:
        if incoming is not None:
            incoming.close()


def source_frames(args, timeline, fps):
    source = {"format": args.container, "path": args.input}
    if timeline is None:
        for index, frame in enumerate(media_frames(source, 0, 216001, args.width, args.height, fps)):
            if index >= 216000:
                raise ValueError("background_effect_duration_invalid")
            yield frame, True, index == 0
        return
    cursor = 0
    for clip in timeline["clips"]:
        index, start, end, offset = (clip[key] for key in ("asset", "start", "end", "offset"))
        if not all(type(n) is int for n in (index, start, end, offset)) or not (
                -1 <= index < len(timeline["assets"]) and start == cursor < end <= 216000 and 0 <= offset < 216000):
            raise ValueError("background_effect_timeline_invalid")
        asset = source if index == -1 else timeline["assets"][index]
        frame = None
        for frame in media_frames(asset, offset, end - start, args.width, args.height, fps):
            yield frame, index == -1, cursor == start
            cursor += 1
        # WebM may end with an Opus packet after the last video timestamp.
        # Hold only the final presenter frame, for at most two ticks, and
        # only when a verified master spans the requested single-shot timeline.
        if (index == -1 and len(timeline["clips"]) == 1 and offset == 0 and frame is not None
                and 0 < end - cursor <= 2 and args.audio and timeline.get("master_frames") == end):
            while cursor < end:
                yield frame, True, False
                cursor += 1
        if cursor != end:
            raise ValueError("background_effect_clip_incomplete")


def audio_inputs(args, timeline, fps):
    wav = ["-protocol_whitelist", "file,pipe", "-format_whitelist", "wav", "-f", "wav"]
    # Probe the admitted WAV (including extensible PCM) before any expensive inference.
    probe = subprocess.check_output(["ffprobe", "-v", "error", *wav, "-show_entries",
                                     "stream=duration", "-of", "json", args.audio])
    duration = float(json.loads(probe)["streams"][0]["duration"])
    inputs = wav + ["-i", args.audio]
    if not timeline:
        return inputs + ["-map", "0:v:0", "-map", "1:a:0"]
    clips = timeline["clips"]
    total = clips[-1]["end"]
    timeline["master_frames"] = round(duration * fps)
    mix = timeline.get("audioMix")
    if mix not in ("program", "packaged", None):
        raise ValueError("background_effect_audio_mix_invalid")
    if mix == "packaged" and abs(duration * fps - total) > 1:
        raise ValueError("background_effect_audio_timeline_mismatch")
    if mix == "packaged" or (mix is None and abs(duration * fps - total) <= 1):
        return inputs + ["-map", "0:v:0", "-map", "1:a:0"]
    program = sum(c["end"] - c["start"] for c in clips if c["asset"] == -1)
    if abs(duration * fps - program) > 1 or not program:
        raise ValueError("background_effect_audio_timeline_mismatch")
    # A dialogue-only master needs the registered package audio on either side.
    # Already packaged masters take the path above and are never doubled.
    ordered = []
    filters = []
    for clip in clips:
        if clip["asset"] == -1:
            if not ordered or ordered[-1] != "[program]":
                ordered.append("[program]")
            continue
        asset = timeline["assets"][clip["asset"]]
        fmt = asset["format"]
        if fmt not in ("mov", "matroska", "avi", "ogg", "mpegts", "mpeg"):
            raise ValueError("background_effect_package_invalid")
        inputs += ["-protocol_whitelist", "file,pipe", "-format_whitelist", fmt, "-f", fmt]
        if fmt == "mov":
            inputs += ["-enable_drefs", "0", "-use_absolute_path", "0"]
        inputs += ["-ss", str(clip["offset"] / fps), "-i", asset["path"]]
        n = len(filters) + 2
        length = (clip["end"] - clip["start"]) / fps
        filters.append(f"[{n}:a:0]atrim=duration={length},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo[p{n}]")
        ordered.append(f"[p{n}]")
    if ordered.count("[program]") != 1 or len(filters) > 2:
        raise ValueError("background_effect_package_order_invalid")
    filters.append("[1:a:0]aformat=sample_rates=48000:channel_layouts=stereo[program]")
    filters.append("".join(ordered) + f"concat=n={len(ordered)}:v=0:a=1[mix]")
    return inputs + ["-filter_complex", ";".join(filters), "-map", "0:v:0", "-map", "[mix]"]


def color_matrices(steps):
    # CSS filter functions run in sRGB on the completed preview surface.
    if not isinstance(steps, list) or len(steps) > 6:
        raise ValueError("invalid_color_steps")
    eye = np.eye(3)
    luma = np.tile([.213, .715, .072], (3, 1))
    sepia = np.array([[.393, .769, .189], [.349, .686, .168], [.272, .534, .131]])
    hue = np.array([[-.213, -.715, .928], [.143, .140, -.283], [-.787, .715, .072]])
    for step in steps:
        k, v = step["kind"], float(step["value"])
        if not np.isfinite(v) or (abs(v) > 180 if k == "hue-rotate" else not 0 <= v <= 2):
            raise ValueError("invalid_color_amount")
        offset = 0.
        if k == "brightness":
            m = eye * v
        elif k == "contrast":
            m = eye * v
            offset = 127.5 * (1 - v)
        elif k == "saturate":
            m = luma + v * (eye - luma)
        elif k == "sepia":
            m = eye + v * (sepia - eye)
        elif k == "hue-rotate":
            m = luma + np.cos(np.deg2rad(v)) * (eye - luma) + np.sin(np.deg2rad(v)) * hue
        else:
            raise ValueError("unknown_color_step")
        yield np.column_stack((m[::-1, ::-1], np.full(3, offset))).astype(np.float32)


def grade_frame(frame, grade):
    if not grade:
        return frame
    # Browser filters keep fractional channel values between steps.
    value = frame.astype(np.float32)
    for matrix in grade:
        value = cv2.transform(value, matrix)
        np.clip(value, 0, 255, out=value)
    return cv2.convertScaleAbs(value)


@contextmanager
def codec(args, fps, timeline):
    common = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-xerror", "-filter_threads", "1", "-threads", "2"]
    encode = common + ["-thread_queue_size", "1", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{args.width}x{args.height}",
                       "-framerate", str(fps), "-i", "pipe:0"]
    if args.audio:
        audio = audio_inputs(args, timeline, fps)
        if getattr(args, "picture_end", None) is None:
            encode += audio + ["-c:a", "aac"]
        else:
            encode += ["-an", "-bf", "0", "-f", "h264"]
    if args.bt709 or args.full_range:
        matrix = "bt709" if args.bt709 else "bt601"
        levels = "pc" if args.full_range else "tv"
        encode += ["-vf", f"scale=out_color_matrix={matrix}:out_range={levels}", "-color_range", levels]
        if args.bt709:
            encode += ["-colorspace", "bt709"]
    if getattr(args, "output_limit", None):
        encode += ["-fs", str(args.output_limit)]
    encode += ["-c:v", "libx264", "-threads", "2", "-preset", "veryfast", "-tune", "zerolatency", "-crf", "18",
               "-pix_fmt", "yuv420p", "-y", args.output]
    grade = list(color_matrices((timeline or {}).get("color", [])))
    layers = {}
    # Retain the decoder, layers, blend and matte state across closed GOPs.
    # Only a restart warms temporal history up to the first missing frame.
    interval = getattr(args, "picture_interval", None)
    if interval and (interval < 1 or not args.picture_end or not args.output_limit):
        raise ValueError("invalid_picture_interval")
    def encode_span(start):
        cmd = encode.copy()
        if interval:
            cmd[-1] = str(Path(args.output).with_name(f"part-{start}.h264"))
            if start != args.picture_start:
                permit = Path(cmd[-1] + ".permit")
                until = time.monotonic() + 120
                while not permit.exists():
                    if time.monotonic() >= until:
                        raise ValueError("picture_admission_timeout")
                    time.sleep(.05)
                cap = int(permit.read_text())
                if not 0 < cap <= args.output_limit:
                    raise ValueError("invalid_picture_cap")
                cmd[cmd.index("-fs")+1] = str(cap)
                permit.unlink()
        return subprocess.Popen(cmd, stdin=subprocess.PIPE)
    def finish(sink, start):
        sink.stdin.close()
        if sink.wait():
            raise ValueError("background_effect_encode_failed")
        if interval:
            Path(args.output).with_name(f"part-{start}.h264.ready").touch(exist_ok=False)
    start = getattr(args, "picture_start", 0)
    sink = encode_span(start)
    try:
        def write(frame, index):
            nonlocal sink, start
            for n, layer in enumerate((timeline or {}).get("layers", [])):
                if not layer["start"] <= index < layer["end"]:
                    continue
                x, y, w, h = [round(value * dim / 100) for value, dim in
                              zip(layer["rect"], (args.width, args.height, args.width, args.height))]
                if not (0 <= x < x + w <= args.width and 0 <= y < y + h <= args.height):
                    raise ValueError("background_effect_layer_invalid")
                if n not in layers:
                    if len(layers) >= 8:
                        raise ValueError("background_effect_layer_limit")
                    layers[n] = overlay_frames(timeline["assets"][layer["asset"]], layer, w, h, fps)
                decoded = next(layers[n], None)
                if decoded is None:
                    raise ValueError("background_effect_layer_incomplete")
                overlay, first, last = decoded
                if not frame.flags.writeable:
                    frame = frame.copy()
                region = frame[y:y+h, x:x+w]
                opacity = float(layer.get("opacity", 1))
                samples = layer.get("samples", [])
                alpha_scale, width_scale, inset = 1., 1., 0.
                if min(first, last) < len(samples):
                    alpha_scale, width_scale, inset = samples[min(first, last)][int(first > last)]
                if not (0 <= opacity <= 1 and 0 <= alpha_scale <= 1 and 0 < width_scale <= 1 and 0 <= inset <= .5):
                    raise ValueError("video_motion_invalid")
                if width_scale < 1:
                    target = max(1, round(w * width_scale))
                    left = (w - target) // 2
                    scaled = np.zeros_like(overlay)
                    scaled[:, left:left+target] = cv2.resize(overlay, (target, h))
                    overlay = scaled
                alpha = overlay[:, :, 3].astype(np.float32) * (opacity * alpha_scale / 255)
                edge = round(w * inset)
                if edge:
                    alpha[:, :edge] = 0
                    alpha[:, -edge:] = 0
                region[:] = cv2.blendLinear(overlay[:, :, :3], region, alpha, 1 - alpha)
                if index + 1 == layer["end"]:
                    if next(layers.pop(n), None) is not None:
                        raise ValueError("background_effect_layer_overrun")
            frame = grade_frame(frame, grade)
            for dip in (timeline or {}).get("dips", []):
                if dip["start"] <= index < dip["end"]:
                    center = (dip["start"] + dip["end"]) // 2
                    extent = center - dip["start"] if index < center else dip["end"] - center
                    frame = cv2.convertScaleAbs(frame, alpha=abs(index-center)/extent)
            # Reconstruct the exact upstream temporal state on restart.
            # Only emit the requested half-open interval to a fresh encoder.
            if index >= getattr(args, "picture_start", 0):
                if interval and index == start + interval:
                    finish(sink, start)
                    start = index
                    sink = encode_span(start)
                sink.stdin.write(memoryview(frame))
        yield write
        finish(sink, start)
    finally:
        for stream in layers.values():
            stream.close()
        if sink.poll() is None:
            sink.kill()
            sink.wait()


def render(args: argparse.Namespace) -> dict:
    plan = json.loads(Path(args.plan).read_text(encoding="utf-8"))
    stop = getattr(args, "picture_end", None)
    if stop is not None and not (args.audio and 0 <= args.picture_start < stop <= plan["timeline"]["clips"][-1]["end"] <= 216000):
        raise ValueError("invalid_picture_range")
    if plan.get("effect_kind") == "none":
        timeline = plan.get("timeline")
        if set(plan) != {"effect_kind", "timeline"} or not timeline or args.replacement or not args.audio:
            raise ValueError("ordinary_video_authority_invalid")
        width, height = args.width, args.height
        if min(width, height) < 2 or width * height > 4096 * 2160 or width % 2 or height % 2:
            raise ValueError("background_effect_dimensions_invalid")
        cv2.setNumThreads(1)
        count = 0
        with codec(args, 30, timeline) as write:
            for original, _, _ in program_frames(args, timeline, 30):
                write(original, count)
                count += 1
                if count == stop and stop < timeline["clips"][-1]["end"]:
                    break
        if count != (stop or timeline["clips"][-1]["end"]):
            raise ValueError("ordinary_video_incomplete")
        return {"frame_count": count, "fps": 30, "width": width, "height": height, "model_sha256": None}
    authority = plan["export_authority"]
    # Filesystem/model authority belongs exclusively to server configuration.
    if "model_path" in authority:
        raise ValueError("background_effect_model_path_forbidden")
    model = Path(os.environ["FORGE_SEGMENTATION_MODEL_PATH"])
    model_stat = model.stat()
    if not stat.S_ISREG(model_stat.st_mode) or not 0 < model_stat.st_size <= 32 * 1024 * 1024:
        raise ValueError("background_effect_model_file_invalid")
    expected_sha = authority["model_sha256"].lower()
    actual_sha = sha256(model)
    if actual_sha != expected_sha or actual_sha != os.environ.get("FORGE_SEGMENTATION_MODEL_SHA256", actual_sha).lower():
        raise ValueError("background_effect_model_sha_mismatch")
    if authority.get("failure_policy") != "fail_closed":
        raise ValueError("background_effect_failure_policy_invalid")

    effect = plan["effect_kind"]
    settings = plan["settings_v1"]
    replacement = cv2.imread(args.replacement, cv2.IMREAD_COLOR) if args.replacement else None
    if effect == "replacement_image" and replacement is None:
        raise ValueError("background_effect_replacement_unresolved")

    fps = float(authority["frame_policy"]["fps"])
    if fps != 30:
        raise ValueError("background_effect_frame_policy_mismatch")
    width, height = args.width, args.height
    if min(width, height) < 2 or width * height > 4096 * 2160 or width % 2 or height % 2:
        raise ValueError("background_effect_dimensions_invalid")
    cv2.setNumThreads(1)
    # Evaluate the landscape model and kernel in the reviewed 960px coordinate
    # system. Only the background and alpha are resampled, never the presenter.
    scale = min(1., 960 / max(width, height)) if effect == "blur" else 1.
    work_size = (round(width * scale), round(height * scale))
    if effect == "blur":
        factor = max(work_size) / 960
        settings = dict(settings)
        for key in ("blur_px", "edge_feather_px", "subject_expansion_px"):
            value = clamp(float(settings.get(key, 0)), 0, 64)
            settings[key] = max(1, round(value * factor)) if value else 0

    options = mp.tasks.vision.ImageSegmenterOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        output_category_mask=True,
        output_confidence_masks=True,
    )
    frame_count = 0
    previous = None
    confidence_min = 1.0
    threshold = float(authority.get("confidence_threshold", 0.35))
    reset_frames = {int(value) for value in plan.get("temporal_reset_frame_indices", [])}
    timeline = plan.get("timeline")
    with codec(args, fps, timeline) as write, mp.tasks.vision.ImageSegmenter.create_from_options(options) as segmenter:
        for original, program, reset in program_frames(args, timeline, fps):
            if frame_count == stop:
                break
            if reset:
                previous = None
            if not program or (effect == "blur" and not settings["blur_px"]):
                write(original, frame_count)
                frame_count += 1
                continue
            frame = cv2.resize(original, work_size, interpolation=cv2.INTER_LINEAR) if scale < 1 else original
            timestamp_ms = int(round(frame_count * 1000 / fps))
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            result = segmenter.segment_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), timestamp_ms)
            if not result.confidence_masks:
                raise ValueError("background_effect_mask_missing")
            confidence_masks = [item.numpy_view().copy() for item in result.confidence_masks]
            mask = confidence_masks[-1]
            score = float(np.mean(np.max(np.stack(confidence_masks), axis=0))) if len(confidence_masks) > 1 else float(np.mean(np.maximum(mask, 1 - mask)))
            confidence_min = min(confidence_min, score)
            if score < threshold:
                raise ValueError("background_effect_mask_confidence_low")
            if frame_count in reset_frames:
                previous = None
            matte = refine(mask, settings, previous)
            previous = matte
            bg = background(frame, effect, settings, replacement)
            if scale < 1:
                matte = cv2.resize(matte, (width, height))
                bg = cv2.resize(bg, (width, height))
            mixed = cv2.blendLinear(original, bg, matte, 1 - matte)
            write(mixed, frame_count)
            frame_count += 1
    if frame_count == 0 or (stop is not None and frame_count != stop):
        raise ValueError("background_effect_frames_missing")
    return {"frame_count": frame_count, "fps": fps, "width": width, "height": height, "minimum_confidence": confidence_min, "model_sha256": actual_sha}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--bt709", action="store_true")
    parser.add_argument("--full-range", action="store_true")
    parser.add_argument("--width", type=int, required=True)
    parser.add_argument("--height", type=int, required=True)
    parser.add_argument("--container", choices=("mov", "matroska", "avi", "ogg", "mpegts", "mpeg"), required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--output-limit", type=int)
    parser.add_argument("--plan", required=True)
    parser.add_argument("--replacement")
    parser.add_argument("--audio")
    parser.add_argument("--picture-start", type=int, default=0)
    parser.add_argument("--picture-end", type=int)
    parser.add_argument("--picture-interval", type=int)
    parser.add_argument("--assemble-picture")
    args = parser.parse_args()
    try:
        if args.assemble_picture:
            if args.picture_start or args.picture_end is not None or not args.output_limit:
                raise ValueError("invalid_assembly")
            timeline = json.loads(Path(args.plan).read_text(encoding="utf-8"))["timeline"]
            subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-xerror", "-fflags", "+genpts",
                            "-r", "30", "-protocol_whitelist", "file", "-f", "h264", "-i", args.assemble_picture,
                            *audio_inputs(args, timeline, 30), "-c:v", "copy", "-c:a", "aac",
                            "-fs", str(args.output_limit), "-n", args.output], check=True)
            evidence = {"frame_count": timeline["clips"][-1]["end"], "fps": 30}
        else:
            if args.picture_start and args.picture_end is None:
                raise ValueError("missing_picture_end")
            evidence = render(args)
            if args.picture_end is not None:
                evidence.update(frame_start=args.picture_start, frame_end=args.picture_end,
                                frame_count=args.picture_end - args.picture_start)
        print(json.dumps({"ok": True, "evidence": {**evidence, "kernel": 5}}, sort_keys=True))
        return 0
    except Exception as error:
        print(json.dumps({"ok": False, "error": str(error)}, sort_keys=True), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
