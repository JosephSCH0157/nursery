import type { HammerVisualAnimationPreset } from "./hammerVisualTypes";

// Frame samples shared by the editor and the server. No CSS clock, filter
// expressions or client-provided programs cross the worker boundary.
export function overlayMotion(preset: HammerVisualAnimationPreset, index: number, frames: number) {
  const progress = (n: number, seconds: number) => {
    const ratio = Math.min(1, Math.max(0, n / Math.max(1, Math.min(frames - 1, seconds * 30))));
    return ratio * ratio * (3 - 2 * ratio);
  };
  const remaining = frames - index - 1;
  const opening = (s:number) => 1 - progress(index,s);
  const closing = (s:number) => 1 - progress(remaining,s);
  const fadeIn = preset === "fade_in" || preset === "fade_in_out";
  const fadeOut = preset === "fade_out" || preset === "fade_in_out" || preset === "shutter_in_fade_out";
  const flipIn = preset === "flip_in" ? opening(.52) : 0;
  const flipOut = preset === "flip_out" ? closing(.52) : 0;
  const shutterIn = preset === "shutter_in" || preset === "shutter_in_fade_out" ? opening(.52) : 0;
  const shutterOut = preset === "shutter_out" ? closing(.52) : 0;
  const opacity = Math.min(1 - (fadeIn ? .9 * opening(.42) : 0), 1 - (fadeOut ? .75 * closing(.42) : 0),
    1 - .85 * flipIn, 1 - .75 * flipOut, 1 - .75 * shutterIn, 1 - .7 * shutterOut);
  const width = Math.cos((75 * flipIn + 80 * flipOut) * Math.PI / 180);
  return [opacity, width, .48 * Math.max(shutterIn,shutterOut)].map(x => Number(x.toFixed(5)));
}

export function overlaySamples(preset: HammerVisualAnimationPreset, frames: number) {
  if (!preset || preset === "none") return undefined;
  if (!["fade_in","fade_out","fade_in_out","flip_in","flip_out","shutter_in","shutter_out","shutter_in_fade_out"].includes(preset))
    throw Error("Unknown visual animation.");
  // All presets reach their steady state in at most 16 frames.
  return Array.from({length:Math.min(16,frames)}, (_,i) =>
    [overlayMotion(preset,i,frames),overlayMotion(preset,frames-1-i,frames)]);
}
