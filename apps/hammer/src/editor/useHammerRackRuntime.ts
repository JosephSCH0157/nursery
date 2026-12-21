import { useEffect, useState } from "react";
import { buildHammerMediaBackboneRuntimeSummary } from "../media/hammerMediaBackbone";
import { HAMMER_STUDIO_RACK_RENDER_ROUTE } from "./hammerStudioRackRenderApi";

export async function detectHammerRackRuntime(signal: AbortSignal) {
  const response = await fetch(HAMMER_STUDIO_RACK_RENDER_ROUTE, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Audio rendering unavailable");
  const data = await response.json();
  if (data?.ok !== true || data.engine !== "hammer-studio-rack") throw new Error("Unknown audio runtime");
  return buildHammerMediaBackboneRuntimeSummary({
    ffmpegBin: "ffmpeg", ffprobeBin: "ffprobe",
    ffmpegAvailable: data.ffmpeg === true && data.ffprobe === true, ffprobeAvailable: data.ffprobe === true,
  });
}

export function useHammerRackRuntime() {
  const [runtime, setRuntime] = useState(() => buildHammerMediaBackboneRuntimeSummary());
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    void detectHammerRackRuntime(controller.signal).then(value => {
      if (!controller.signal.aborted) setRuntime(value);
    }).catch(() => { /* Live monitoring remains available. */ }).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, []);
  return runtime;
}
