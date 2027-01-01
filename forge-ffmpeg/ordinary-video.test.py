"""Offline Linux render and decode regression. Only synthetic frames and test tones."""
import json
import os
import runpy
import subprocess
import sys
import tempfile
from pathlib import Path
import numpy as np


# Compare the worker's BGR filter stack against actual Chromium canvas
# samples from rehearse-hammer-crossfade.mjs, before lossy encoding.
renderer = runpy.run_path(str(Path(__file__).with_name("background-effects-render.py")))
for row in json.loads(Path(__file__).with_name("color.test.json").read_text()):
    patch = np.array([[[158, 110, 76]]], dtype=np.uint8)
    patch = renderer["grade_frame"](patch, list(renderer["color_matrices"](row["steps"])))
    assert np.max(np.abs(patch[0, 0, ::-1].astype(int) - row["rgb"])) <= 2, (row, patch)


def ff(*args):
    return subprocess.check_output(["ffmpeg", "-nostdin", "-loglevel", "error", "-threads", "1", *args])


def tone(hz):
    return ["-f", "lavfi", "-i", f"sine=frequency={hz}:sample_rate=48000"]


def check_audio(path, at, hz):
    samples = np.frombuffer(ff("-ss", str(at), "-i", path, "-t", "0.1", "-ac", "1",
                               "-ar", "48000", "-f", "f32le", "-"), dtype="<f4")
    assert len(samples) == 4800 and np.abs(samples).max() > 0.01
    assert np.argmax(abs(np.fft.rfft(samples))) * 10 == hz


def check_color(frame, x, y, channel):
    pixel = frame[y, x]
    assert pixel[channel] > 200 and sum(map(int, pixel)) < 290, pixel


full_hd = os.getenv("HAMMER_FULL_HD") == "1"
width, height = (1920, 1080) if full_hd else (160, 96)

with tempfile.TemporaryDirectory() as td:
    root = Path(td)
    wav = root / "dialogue.wav"
    ff(*tone(700), "-t", "2", "-c:a", "pcm_s16le", wav)
    check_audio(wav, 1, 700)
    assets = []
    for name, color, length, hz in [("intro", "red", "7.168", 400), ("program", "blue", "2", 700),
                                    ("overlay", "lime", "2", 500), ("outro", "red", "1", 800)]:
        path = root / (name + ".mp4")
        ff("-f", "lavfi", "-i", f"color={color}:s={width}x{height}:r=30", *tone(hz), "-t", length,
           "-c:v", "libx264", "-threads:v", "1", "-c:a", "aac", path)
        assets.append({"path": str(path), "format": "mov", "image": False})
    picture = root / "still.png"
    ff("-f", "lavfi", "-i", "color=red:s=40x24", "-frames:v", "1", "-threads", "1", picture)
    assets.append({"path": str(picture), "format": "png_pipe", "image": True})
    # These exact clips must match the serialized Hammer save/reopen compiler regression.
    cases = json.loads(Path(__file__).with_name("packaging.test.json").read_text())
    assert [case["duration"] for case in cases] == [7168, 6000]
    assets[1], assets[3] = assets[3], assets[1]
    short = root / "short.mp4"
    ff("-f", "lavfi", "-i", "color=red:s=80x48:r=30:d=0.5", "-f", "lavfi", "-i",
       "color=lime:s=80x48:r=30:d=0.5", "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0",
       "-c:v", "libx264", "-threads:v", "1", short)
    assets.append({"path": str(short), "format":"mov", "image":False})
    for case, offset in [(cases[0], 0), (cases[1], 0), (cases[1], 12)]:
        ms = case["duration"]
        intro = round(ms * 30 / 1000)
        clips = [dict(c) for c in case["clips"]]
        clips[0]["offset"] = offset
        layers = [{"asset": asset, "start": intro, "end": intro + 30, "offset": 0,
                   "rect": [left, top, 25, 25], "cover": True}
                  for asset, left, top in [(2, 0, 0), (2, 75, 0), (4, 0, 75), (4, 75, 75), (4, 12.5, 0)]]
        layers.append({"asset": 4, "start": intro + 1, "end": intro + 30, "offset": 0,
                       "rect": [37.5, 37.5, 25, 25], "cover": True, "opacity": .5})
        for i, extension in enumerate(["loop", "hold"]):
            layers.append({"asset": 5, "start":intro,"end":intro+60,"offset":0,
                           "rect":[i*75,35,25,25],"extension":extension})
        if ms == 7168:
            # On this absolute 30 fps grid a 150 ms cut leaves 26 frames.
            # The short source has only 30, so a fifth skipped frame must fail.
            layers.append({"asset":5,"start":intro+30,"end":intro+56,"offset":0,
                           "rect":[75,0,25,25],"skips":[{"at":3,"frames":4}]})
        timeline = {"audioMix": "program", "clips": clips, "layers": layers, "assets": assets}
        timeline["dips"] = [{"start":intro+40, "end":intro+50}]
        if offset:
            # Skip eight frames after frame 5. Frame 10 must now show green.
            layers[-2]["skips"] = [{"at":6,"frames":8}]
            timeline["color"] = [{"kind": "brightness", "value": .85}]
        plan = root / "plan.json"
        plan.write_text(json.dumps({"effect_kind": "none", "timeline": timeline}))
        output = root / "master.mp4"
        cmd = [sys.executable, str(Path(__file__).with_name("background-effects-render.py")),
               "--input", assets[3]["path"], "--audio", str(wav), "--output", str(output),
               "--width", str(width), "--height", str(height), "--container", "mov", "--plan", str(plan)]
        evidence = json.loads(subprocess.check_output(cmd))["evidence"]
        assert evidence["frame_count"] == intro + 90 and evidence["model_sha256"] is None
        assert (evidence["width"], evidence["height"]) == (width, height)
        # Sample the same normalized coordinates without buffering gigabytes of raw frames.
        sample = ["-vf", "scale=160:96:flags=neighbor"] if full_hd else []
        decoded = np.frombuffer(ff("-i", output, *sample, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"),
                                dtype=np.uint8).reshape((-1, 96, 160, 3))
        assert len(decoded) == intro + 90 and evidence["kernel"] == 5
        if offset:
            assert 204 < decoded[intro, 48, 80, 2] < 226
        check_color(decoded[intro - 1], 80, 48, 0)
        check_color(decoded[intro], 80, 48, 2)
        for x, y, color in [(8, 8, 1), (150, 8, 1), (10, 90, 0), (150, 90, 0), (32, 8, 0)]:
            check_color(decoded[intro + 15], x, y, color)
        blend = decoded[intro + 15, 48, 80]
        assert abs(int(blend[0]) - (108 if offset else 127)) < 12 and abs(int(blend[2]) - (108 if offset else 127)) < 12 and blend[1] < 20, blend
        check_color(decoded[intro + 30], 8, 8, 2)
        for x in [16,144]:
            check_color(decoded[intro+3],x,44,0)
            check_color(decoded[intro+20],x,44,1)
        check_color(decoded[intro+10],16,44,1 if offset else 0)
        check_color(decoded[intro+35],16,44,0)
        check_color(decoded[intro+35],144,44,1)
        if ms == 7168:
            check_color(decoded[intro+32],144,8,0)
            check_color(decoded[intro+52],144,8,1)
        assert decoded[intro+45].max() < 12
        assert 65 < decoded[intro+42,48,80,2] < 175
        check_color(decoded[intro + 60], 80, 48, 0)
        check_audio(output, intro / 30 - 0.2, 400)
        check_audio(output, intro / 30 + 0.1, 700)
        check_audio(output, intro / 30 + 2.1, 800)
        print("Decoded WAV, MP4, eight simultaneous layers including hold and loop and package boundaries", ms, evidence)
