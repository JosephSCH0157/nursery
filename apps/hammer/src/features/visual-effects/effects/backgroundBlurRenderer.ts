import type { BackgroundEffectRenderer, BackgroundEffectFrameResult, BackgroundBlurSettings, ForegroundMatte } from "../types";
import { drawSourceContained, drawSourceInContentRect, resolvePreviewContentGeometry, type HammerPreviewContentGeometry } from "./mediaFrameGeometry";

function nowMs(): number {
  return (typeof performance !== "undefined" && typeof performance.now === "function") ? performance.now() : Date.now();
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function kernelSigma(radius: number, longEdge: number): number {
  return clamp(radius, 0, 64) * longEdge / (3 * 960);
}

function buildMatteCanvas(args: { matte: ForegroundMatte; featherPx: number }): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = args.matte.width;
  canvas.height = args.matte.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D not available for matte compositing.");
  const image = ctx.createImageData(args.matte.width, args.matte.height);
  const confidence = Math.max(0, Math.min(1, args.matte.metadata.confidenceScore || 0));
  const alphaFloor = Math.max(2, Math.min(10, Math.round(2 + (args.featherPx * 0.12))));
  const gamma = 1.0 + ((1 - confidence) * 0.05);
  const edgeTighten = 0.02 + ((1 - confidence) * 0.05);
  const lowAlphaBand = Math.max(8, Math.min(26, Math.round(10 + (args.featherPx * 0.35))));
  for (let i = 0, px = 0; i < image.data.length; i += 4, px += 1) {
    const raw = args.matte.alphaMask[px] ?? 0;
    let a = raw < alphaFloor ? 0 : raw;
    if (a > 0) {
      if (a < lowAlphaBand) {
        const t = (a - alphaFloor) / Math.max(1, lowAlphaBand - alphaFloor);
        a = Math.max(0, Math.min(255, Math.round(a * Math.max(0, t))));
      }
      const normalized = Math.max(0, Math.min(1, a / 255));
      a = Math.max(0, Math.min(255, Math.round((normalized ** gamma) * 255)));
      if (a >= 18 && a <= 206) {
        const centered = 1 - (Math.abs(a - 120) / 120);
        const tighten = Math.max(0, centered) * edgeTighten;
        a = Math.round(a * (1 - tighten));
      }
    }
    image.data[i] = 255;
    image.data[i + 1] = 255;
    image.data[i + 2] = 255;
    image.data[i + 3] = a;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export class BackgroundBlurRenderer implements BackgroundEffectRenderer {
  private subjectCanvas: HTMLCanvasElement | null = null;
  private backgroundCanvas: HTMLCanvasElement | null = null;
  private matteCanvas: HTMLCanvasElement | null = null;

  private cachedMatte?: ForegroundMatte;
  private cachedFeather?: number;

  public render(args: {
    source: CanvasImageSource;
    matte: ForegroundMatte;
    settings: BackgroundBlurSettings;
    output: HTMLCanvasElement;
    geometry?: HammerPreviewContentGeometry | null;
  }): BackgroundEffectFrameResult {
    const started = nowMs();

    if (!args.settings.enabled) {
      return { compositingMs: 0, droppedFrame: false, degradedReason: "disabled", warnings: [] };
    }

    const confidence = args.matte.metadata.confidenceScore;
    if (confidence < 0.25) {
      const degradedReason = "segmentation_low_confidence";
      const outputCtx = args.output.getContext("2d");
      if (outputCtx && args.settings.fallbackMode === "passthrough") {
        drawSourceContained({
          ctx: outputCtx,
          source: args.source,
          destWidth: args.output.width,
          destHeight: args.output.height,
        });
      }
      return { compositingMs: 0, droppedFrame: false, degradedReason, warnings: [...args.matte.metadata.warnings] };
    }

    const outputCtx = args.output.getContext("2d");
    if (!outputCtx) {
      return { compositingMs: 0, droppedFrame: true, degradedReason: "canvas_2d_unavailable", warnings: [] };
    }

    const w = args.output.width;
    const h = args.output.height;
    if (w <= 0 || h <= 0) {
      return { compositingMs: 0, droppedFrame: true, degradedReason: "canvas_size_unavailable", warnings: [] };
    }
    const geometry = args.geometry ?? resolvePreviewContentGeometry({ source: args.source, destWidth: w, destHeight: h });
    if (!geometry) {
      return { compositingMs: 0, droppedFrame: true, degradedReason: "canvas_size_unavailable", warnings: [] };
    }

    const blurPx = clamp(args.settings.blurPx, 0, 64);
    if (blurPx <= 0.1) {
      drawSourceContained({ ctx: outputCtx, source: args.source, destWidth: w, destHeight: h, geometry });
      return { compositingMs: nowMs() - started, droppedFrame: false, degradedReason: null, warnings: [] };
    }

    if (!this.subjectCanvas || this.subjectCanvas.width !== w || this.subjectCanvas.height !== h) {
      this.subjectCanvas = document.createElement("canvas");
      this.subjectCanvas.width = w;
      this.subjectCanvas.height = h;
    }

    // Filter the soft layer only. Keep the presenter at full canvas resolution.
    const { dx, dy, dw, dh } = geometry.contentRect;
    const scale = Math.min(1, (blurPx >= 10 ? 480 : 960) / Math.max(dw, dh));
    const bw = Math.max(1, Math.round(dw * scale));
    const bh = Math.max(1, Math.round(dh * scale));
    this.backgroundCanvas ??= document.createElement("canvas");
    if (this.backgroundCanvas.width !== bw) this.backgroundCanvas.width = bw;
    if (this.backgroundCanvas.height !== bh) this.backgroundCanvas.height = bh;
    if (!this.matteCanvas || this.cachedMatte !== args.matte || this.cachedFeather !== args.settings.edgeFeatherPx) {
      this.matteCanvas = buildMatteCanvas({ matte: args.matte, featherPx: args.settings.edgeFeatherPx });
      this.cachedMatte = args.matte;
      this.cachedFeather = args.settings.edgeFeatherPx;
    }

    const subjCtx = this.subjectCanvas.getContext("2d");
    const bgCtx = this.backgroundCanvas.getContext("2d");
    if (!subjCtx || !bgCtx) {
      return { compositingMs: 0, droppedFrame: true, degradedReason: "canvas_2d_unavailable", warnings: [] };
    }
    subjCtx.clearRect(0, 0, this.subjectCanvas.width, this.subjectCanvas.height);
    const subjectRect = drawSourceContained({
      ctx: subjCtx,
      source: args.source,
      destWidth: this.subjectCanvas.width,
      destHeight: this.subjectCanvas.height,
      clear: false,
      geometry,
    });
    if (!subjectRect) {
      return { compositingMs: 0, droppedFrame: true, degradedReason: "canvas_size_unavailable", warnings: [] };
    }
    bgCtx.clearRect(0, 0, bw, bh);
    bgCtx.save();
    bgCtx.filter = "blur(" + kernelSigma(blurPx, Math.max(bw, bh)).toFixed(3) + "px)";
    bgCtx.drawImage(this.subjectCanvas, dx, dy, dw, dh, 0, 0, bw, bh);
    bgCtx.restore();

    subjCtx.globalCompositeOperation = "destination-in";
    drawSourceInContentRect({ ctx: subjCtx, source: this.matteCanvas, rect: geometry.contentRect });
    subjCtx.globalCompositeOperation = "source-over";

    outputCtx.clearRect(0, 0, w, h);
    outputCtx.drawImage(this.backgroundCanvas, dx, dy, dw, dh);
    outputCtx.drawImage(this.subjectCanvas, 0, 0, w, h);

    const finished = nowMs();
    return {
      compositingMs: Math.max(0, Math.round((finished - started) * 10) / 10),
      droppedFrame: false,
      degradedReason: null,
      warnings: [...new Set(args.matte.metadata.warnings)],
    };
  }
}
