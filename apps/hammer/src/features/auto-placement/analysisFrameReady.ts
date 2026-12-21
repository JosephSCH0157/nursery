// The graph infers a full-frame ROI. Check backing pixels, not CSS layout.
export function analysisFrameReady(source: CanvasImageSource, time: number): boolean {
  if (!Number.isFinite(time) || time < 0) return false;
  if ("videoWidth" in source) {
    return !source.error && !source.seeking && source.readyState >= 2
      && validSize(source.videoWidth, source.videoHeight);
  }
  if ("naturalWidth" in source) return source.complete && validSize(source.naturalWidth, source.naturalHeight);
  if ("displayWidth" in source) return validSize(source.displayWidth, source.displayHeight);
  return validSize(Number(source.width), Number(source.height));
}

function validSize(width: number, height: number) {
  return Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0;
}
