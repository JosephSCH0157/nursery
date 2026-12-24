import type { MouseEvent as ReactMouseEvent } from "react";

let cancelActive: (() => void) | undefined;
export const manipulatingVisual = () => Boolean(cancelActive);

// The captured pointer owns a transient paint only. React and history see one
// final change, even if pointerup precedes the next animation frame.
export function beginVisualGesture<T>(
  event: ReactMouseEvent<Element>,
  project: (point: PointerEvent) => T | null,
  paint: (value: T) => void,
  restore: () => void,
  commit: (value: T) => void,
) {
  const target = event.currentTarget;
  const id = (event.nativeEvent as PointerEvent).pointerId;
  if (cancelActive || event.button !== 0 || !target.setPointerCapture) return;
  // Timeline clip buttons need native mouse focus even when a drag is armed.
  if (!target.matches(".hammer-visual-clip-block")) event.preventDefault();
  event.stopPropagation();
  const x = event.clientX, y = event.clientY;
  let frame = 0;
  let latest: PointerEvent;
  const moved = (p: PointerEvent) => Math.hypot(p.clientX - x, p.clientY - y) >= 3;
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true };
  function cancel() {
    if (cancelActive !== cancel) return;
    listeners.abort();
    cancelAnimationFrame(frame);
    cancelActive = undefined;
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    restore();
    window.dispatchEvent(new Event("hammer-gesture-ended"));
  }
  target.setPointerCapture(id);
  cancelActive = cancel;
  window.addEventListener("pointermove", p => {
    if (p.pointerId !== id) return;
    if (!p.buttons) return cancel();
    latest = p;
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      const draft = moved(latest) ? project(latest) : null;
      if (draft) paint(draft);
      else restore();
    });
  }, options);
  window.addEventListener("pointerup", p => {
    if (p.pointerId !== id) return;
    if (!target.isConnected) return cancel();
    const final = moved(p) ? project(p) : null;
    cancel();
    if (final) commit(final);
  }, options);
  for (const name of ["lostpointercapture", "pointercancel"] as const) {
    window.addEventListener(name, p => { if (p.pointerId === id) cancel(); }, options);
  }
  window.addEventListener("keydown", p => { if (p.key === "Escape") cancel(); }, options);
  window.addEventListener("blur", cancel, options);
  return cancel;
}

export function visualWindow(start: number, end: number, delta: number, limit: number,
  mode: "move" | "resize_start" | "resize_end", coarse = false) {
  const scale = coarse ? 10 : 100;
  const snap = (value: number) => Math.round(value * scale) / scale;
  const duration = end - start;
  if (!Number.isFinite(delta) || duration <= 0 || limit <= 0) return null;
  if (mode === "move") {
    if (duration > limit) return null;
    const startSec = Math.max(0, Math.min(limit - duration, snap(start + delta)));
    return { startSec, endSec: startSec + duration };
  }
  if (mode === "resize_start") return { startSec: Math.max(0, Math.min(end - 0.5, snap(start + delta))), endSec: end };
  return { startSec: start, endSec: Math.min(limit, Math.max(start + 0.5, snap(end + delta))) };
}

export function timelinePaint(id: string, offset: number, duration: number) {
  const nodes = Array.from(document.querySelectorAll<HTMLElement | SVGGElement>("[data-clip-id]"))
    .filter(node => node.dataset.clipId === id);
  const styles = nodes.map(node => [node, node.style.cssText] as const);
  const rects = nodes.flatMap(node => Array.from(node.querySelectorAll("rect")))
    .map(rect => [rect, rect.getAttribute("width"), rect.getAttribute("x")] as const);
  return {
    paint(value: { startSec: number; endSec: number }) {
      const left = (value.startSec + offset) / duration;
      const width = (value.endSec - value.startSec) / duration;
      for (const node of nodes) {
        if (node instanceof SVGElement) {
          node.style.transform = `translate(${1000 * left}px,5px)`;
          const unit = Number(node.dataset.zoomUnit ?? 1);
          const w = Math.max(14 * unit, width * 1000);
          node.querySelector("rect")?.setAttribute("width", String(w));
          node.querySelector(".hammer-timeline-block__resize--end")?.setAttribute("x", String(w - 2 * unit));
        } else {
          node.style.left = left * 100 + "%";
          node.style.width = width * 100 + "%";
        }
      }
    },
    restore() {
      for (const [node, style] of styles) node.style.cssText = style;
      for (const [rect, width, x] of rects) {
        if (width) rect.setAttribute("width", width);
        if (x) rect.setAttribute("x", x);
      }
    },
  };
}
