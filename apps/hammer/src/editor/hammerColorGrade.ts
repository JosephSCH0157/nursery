import type { HammerLookPreset } from "../../../../packages/contracts/hammer/edit-instruction.contract";
type HammerVisualLutPreset = HammerLookPreset | "neutral";

export function resolveHammerVisualPresetFilter(preset: HammerVisualLutPreset): string {
  switch (preset) {
    case "clean_daylight": return "contrast(1.03) saturate(1.05)";
    case "warm_studio": return "sepia(0.08) saturate(1.08)";
    case "cool_evening": return "hue-rotate(-8deg) saturate(0.95) contrast(1.02)";
    case "high_contrast": return "contrast(1.12) saturate(1.04)";
    case "soft_documentary": return "brightness(1.02) contrast(0.96) saturate(0.92)";
    case "neutral":
    default: return "none";
  }
}

export function buildHammerVisualPreviewFilter(args: {
  lookPreset: HammerVisualLutPreset | null;
  exposureAdjustment: number | null;
  whiteBalance: number;
  colorAmount: number;
}): string {
  const base = resolveHammerVisualPresetFilter(args.lookPreset ?? "neutral");
  const exposureBoost = 1 + ((args.exposureAdjustment ?? 0) / 100) * 0.35;
  const temperatureShift = args.whiteBalance / 3;
  const colorBoost = 1 + (args.colorAmount / 100) * 0.25;
  return [
    base !== "none" ? base : "",
    `brightness(${exposureBoost.toFixed(2)})`,
    `hue-rotate(${temperatureShift.toFixed(1)}deg)`,
    `saturate(${colorBoost.toFixed(2)})`,
  ].filter(Boolean).join(" ");
}


export function renderColorSteps(args: Parameters<typeof buildHammerVisualPreviewFilter>[0]) {
  if (![args.exposureAdjustment ?? 0, args.colorAmount, args.whiteBalance].every(v => Number.isFinite(v) && Math.abs(v)<=100))
    throw Error("Review the saved color settings.");
  if (args.lookPreset && args.lookPreset !== "neutral" && resolveHammerVisualPresetFilter(args.lookPreset) === "none")
    throw Error("Unknown production look.");
  return buildHammerVisualPreviewFilter(args).split(" ").flatMap(step => {
    const match = /^(contrast|saturate|brightness|sepia|hue-rotate)\((-?\d+(?:\.\d+)?)(?:deg)?\)$/.exec(step);
    if (!match) throw Error("Unsupported production color adjustment.");
    const kind = match[1], value = Number(match[2]);
    return value === (kind === "hue-rotate" || kind === "sepia" ? 0 : 1) ? [] : [{kind, value}];
  });
}
