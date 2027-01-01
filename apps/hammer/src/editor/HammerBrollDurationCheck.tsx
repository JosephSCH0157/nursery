import { useState } from "react";
import type { CanonicalAssetId, CanonicalAssetAuthority } from "@forge/tongs/canonical-asset-authority";
import { requireReadyHammerCanonicalAssetAuthority } from "../lib/hammerCanonicalAssetAuthority";
import { visualPlaybackId } from "../lib/hammerVisualPlayback";
import type { HammerVisualClip, HammerVisualTimelineState } from "../visuals/model/hammerVisualTypes";
import { verifiedVideoSeconds } from "./hammerBrollDuration";
import type { useHammerWorkspaceShellVisualEditing } from "./useHammerWorkspaceShellVisualEditing";

export function HammerBrollDurationCheck(props: {
  clip: HammerVisualClip | null; timeline: HammerVisualTimelineState | null;
  workspaceId: string; workpieceId: string; editable: boolean;
  commit: ReturnType<typeof useHammerWorkspaceShellVisualEditing>["commitVisualPlacementWindow"];
}) {
  const [original, setOriginal] = useState<{ seconds: number; authority: CanonicalAssetAuthority }>();
  const seconds = original?.seconds;
  const [trim, setTrim] = useState("");
  const [status, setStatus] = useState("");
  const clip = props.timeline?.clips.find(c => c.clip_id === props.clip?.clip_id);
  const asset = props.timeline?.assets.find(a => a.asset_id === clip?.asset_id);
  if (!clip || !asset || !["broll", "reference_clip"].includes(asset.kind)) return null;
  const duration = Number((clip.end_sec - clip.start_sec).toFixed(3));
  async function check() {
    if (!clip || !asset) return;
    setStatus("Checking…");
    try {
      const id = visualPlaybackId(clip, asset);
      if (!id || !asset.path) throw Error("Check the video identity in Source Desk.");
      const authority = await requireReadyHammerCanonicalAssetAuthority({
        workspaceId: props.workspaceId, workpieceId: props.workpieceId,
        expectedPath: asset.path, canonicalAssetId: id as CanonicalAssetId,
      });
      if (asset.authority_content_hash && authority.contentHash !== asset.authority_content_hash)
        throw Error("Original video identity changed. Check Source Desk.");
      setOriginal({ seconds: await verifiedVideoSeconds(authority, props.workpieceId, asset.path), authority });
      setStatus("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Cannot verify original video.");
    }
  }
  return <div className="hammer-tool-hint">
    B-roll · {duration}s placed {status}
    {!original || seconds == null ? <button type="button" disabled={status === "Checking…"} onClick={() => void check()}>
      Check original duration
    </button> : duration === seconds ? " · Full video" : <>
      · {duration < seconds ? "Shortened" : "Extended"} · Original {seconds}s
      <button type="button" disabled={!props.editable || clip.locked}
        onClick={() => props.commit(clip.clip_id, { startSec: clip.start_sec, endSec: clip.start_sec + seconds,
          restore: { assetId: asset.asset_id, ...original }, label: "Restore original video duration" })}>
        Restore full duration
      </button>
    </>}
    {original && seconds != null && props.editable && !clip.locked && <>
      {!clip.system_type && (["hold","loop"] as const).map(extension => {
        const span = trim ? Number(trim) : duration;
        return <button type="button" key={extension} disabled={!(span > seconds)}
          onClick={() => props.commit(clip.clip_id, {startSec:clip.start_sec,endSec:clip.start_sec+span,
            restore:{assetId:asset.asset_id,...original,extension}, label:extension === "hold" ? "Hold last frame" : "Loop footage"})}>
          {extension === "hold" ? "Hold last frame" : "Loop footage"}{clip.footage_extension === extension ? " (selected)" : ""}
        </button>;
      })}
      <label>Placement seconds
        <input type="number" min="0.001" placeholder={String(duration)} step="0.001" value={trim}
          onChange={event => setTrim(event.currentTarget.value)} />
      </label>
      <button type="button" disabled={!(Number(trim)>0 && Number(trim)<=seconds)}
        onClick={() => props.commit(clip.clip_id, { startSec:clip.start_sec, endSec:clip.start_sec + Number(trim),
          restore:{assetId:asset.asset_id,...original,trimEndMs:Math.round(Number(trim)*1000)}, label:"Trim footage" })}>
        Apply trim
      </button>
    </>}
  </div>;
}
