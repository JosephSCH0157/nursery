import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { overlayMotion } from "../model/hammerOverlayMotion";
import type { HammerVisualAnimationPreset } from "../model/hammerVisualTypes";
import VisualOverlayHandles from "./VisualOverlayHandles";

export interface VisualPreviewOverlayModel {
  clip_id: string;
  label: string;
  kind: "image" | "broll";
  src: string | null;
  startSec?: number;
  endSec?: number;
  localTime?: number;
  extension?: "hold" | "loop";
  sourceSeconds?: number;
  playing?: boolean;
  rate?: number;
  failed?: boolean;
  previewOnly?: boolean;
  preload?: boolean;
  asset_path?: string | null;
  asset_id?: string | null;
  left_pct: number;
  top_pct: number;
  width_pct: number;
  height_pct: number;
  z_index: number;
  opacity: number;
  fit_mode: "contain" | "cover";
  animation_class: string;
  motion?: HammerVisualAnimationPreset;
  selected: boolean;
  locked?: boolean;
  positionSource?: "draft" | "automatic" | "saved";
  fullFrame?: boolean;
  dimmed: boolean;
}

interface VisualPreviewComposerProps {
  overlays: VisualPreviewOverlayModel[];
  emptyStateMessage?: string;
  baseLabel?: string;
  editable: boolean;
  restriction?: string;
  onSelectClip: (clipId: string) => void;
  onBeginMove: (event: MouseEvent<HTMLElement>, clipId: string) => void;
  onBeginResize: (event: MouseEvent<HTMLButtonElement>, clipId: string) => void;
  onRegisterBrollVideoRef: (clipId: string, node: HTMLVideoElement | null) => void;
}

function VideoLayer({ overlay, register, report }: {
  overlay: VisualPreviewOverlayModel;
  register: VisualPreviewComposerProps["onRegisterBrollVideoRef"];
  report: (ready: boolean) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const reportRef = useRef(report);
  useLayoutEffect(() => { reportRef.current = report; }, [report]);
  const { localTime = 0, playing, rate = 1 } = overlay;
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const sync = () => {
      if (!node.readyState) return;
      const length = overlay.sourceSeconds || node.duration;
      const time = overlay.extension === "loop" && length > 0 ? localTime % length
        : Number.isFinite(node.duration) ? Math.min(node.duration, localTime) : localTime;
      if (Math.abs(node.currentTime - time) > (playing ? 0.075 : 0.001) && (!playing || !node.seeking)) node.currentTime = time;
      node.playbackRate = rate;
      if (!playing || time >= node.duration) node.pause();
      else if (node.paused) void node.play().catch((error: Error) => {
        if (error.name !== "AbortError" && node.isConnected) reportRef.current(false);
      });
    };
    sync();
    node.addEventListener("loadedmetadata", sync);
    return () => node.removeEventListener("loadedmetadata", sync);
  }, [localTime, playing, rate, overlay.extension, overlay.sourceSeconds]);
  return <video ref={node => { ref.current = node; register(overlay.clip_id, node); }}
    src={overlay.src ?? undefined} muted playsInline preload="auto"
    onLoadedData={() => report(true)} onError={() => report(false)}
    className="hammer-preview-canvas__video" style={{ objectFit: overlay.fit_mode }} />;
}

export default function VisualPreviewComposer(props: VisualPreviewComposerProps) {
  const [decoded, setDecoded] = useState<Record<string, boolean>>({});
  const visible = props.overlays.filter(o => !o.preload && o.opacity > 0);
  const top = visible.filter(o => o.src && decoded[o.src]).at(-1);
  const insets = visible.filter(o => !o.fullFrame && o.src && decoded[o.src]);
  const overlap = insets.some((a, i) => insets.slice(i + 1).some(b =>
    a.left_pct < b.left_pct + b.width_pct && b.left_pct < a.left_pct + a.width_pct
    && a.top_pct < b.top_pct + b.height_pct && b.top_pct < a.top_pct + a.height_pct));
  const pending = visible.find(o => !o.src || !decoded[o.src]);
  const failed = pending?.failed || (pending?.src && decoded[pending.src] === false);
  const interval = (item: VisualPreviewOverlayModel) => item.startSec != null && item.endSec != null
    ? ` (${item.startSec.toFixed(2)}s–${item.endSec.toFixed(2)}s)` : "";
  const label = top ? `Active visual · ${top.label}${interval(top)}${top.previewOnly ? " · Preview only" : ""}` : props.baseLabel;
  const report = (src: string, ready: boolean) => setDecoded(current => current[src] === ready ? current :
    { ...Object.fromEntries(Object.entries(current).filter(([url]) => props.overlays.some(o => o.src === url))), [src]: ready });
  const emptyStateMessage = props.emptyStateMessage ?? "No active visual overlay at this playhead time.";

  const applyOverlayLayout = (node: HTMLDivElement | null, overlay: VisualPreviewOverlayModel) => {
    if (!node) return;
    node.style.left = `${overlay.left_pct}%`;
    node.style.top = `${overlay.top_pct}%`;
    node.style.width = `${overlay.width_pct}%`;
    node.style.height = `${overlay.height_pct}%`;
    node.style.zIndex = String(overlay.z_index);
    const frames = Math.max(1,Math.round((overlay.endSec ?? 0)*30) - Math.round((overlay.startSec ?? 0)*30));
    const [alpha,width,inset] = overlayMotion(overlay.motion ?? "none",Math.floor((overlay.localTime ?? 0)*30),frames);
    node.style.opacity = String(overlay.opacity * alpha);
    node.style.transform = width === 1 ? "" : `scaleX(${width})`;
    node.style.clipPath = inset ? `inset(0 ${inset*100}%)` : "";
  };

  return (
    <>
    <div className="hammer-preview-surface__label">
      {label}
      {top?.positionSource === "automatic" && " · Auto position preview"}
      {overlap && !top?.playing && (props.editable ? " · Overlap. Drag to separate." : " · Overlapping visuals")}
      {visible.length > 0 && props.restriction && !visible.some(o => o.playing) && ` · ${props.restriction}`}
      {pending && (failed ? ` · Cannot display ${pending.label}${interval(pending)}. Check the asset in Source Desk.`
        : ` · Loading ${pending.label}${interval(pending)}`)}
    </div>
    <div className="hammer-preview-canvas" aria-label="Visual composition canvas">
      {props.overlays.filter(o => o.src && decoded[o.src] !== false && o.opacity > 0).map((overlay) => (
        <div
          key={JSON.stringify([overlay.clip_id, overlay.src])}
          style={{ visibility: !overlay.preload && decoded[overlay.src!] ? "visible" : "hidden" }}
          aria-hidden={overlay.preload}
          data-position-source={overlay.positionSource}
          className={[
            "hammer-preview-canvas__bbox",
            !overlay.motion && !overlay.preload && overlay.animation_class,
            overlay.playing || overlay.locked || !props.editable ? "is-monitor" : "",
            props.editable && !overlay.locked && !overlay.playing && overlay.selected ? "is-selected" : "",
            props.editable && !overlay.locked && !overlay.playing && overlay.dimmed ? "is-dimmed" : "",
          ].filter(Boolean).join(" ")}
          ref={(node) => {
            applyOverlayLayout(node, overlay);
          }}
          role="button"
          tabIndex={0}
          aria-label={`Select ${overlay.label}`}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            props.onSelectClip(overlay.clip_id);
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || overlay.playing || overlay.preload) return;
            event.preventDefault();
            if (!overlay.selected) props.onSelectClip(overlay.clip_id);
            if (props.editable && !overlay.locked) props.onBeginMove(event, overlay.clip_id);
          }}
        >
          {overlay.kind === "broll" ? (
            <VideoLayer overlay={overlay} register={props.onRegisterBrollVideoRef}
              report={ready => report(overlay.src!, ready)} />
          ) : (
            <img draggable={false} src={overlay.src!} alt={overlay.label} onLoad={() => report(overlay.src!, true)}
              onError={() => report(overlay.src!, false)}
              className={`hammer-preview-canvas__image hammer-preview-canvas__image--${overlay.fit_mode}`} />
          )}
          {props.editable && !overlay.locked && !overlay.playing && overlay.selected ? (
            <VisualOverlayHandles onResizePointerDown={(event) => props.onBeginResize(event, overlay.clip_id)} />
          ) : null}
        </div>
      ))}
      {visible.length === 0 ? (
        <div className="hammer-preview-canvas__empty-badge">
          {emptyStateMessage}
        </div>
      ) : null}
    </div>
    </>
  );
}
