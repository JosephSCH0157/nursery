import type { HammerLocalPlayback } from "./useHammerLocalPlayback";

export function HammerLocalPlaybackControl({ playback }: { playback: HammerLocalPlayback }) {
  if (!playback.available && !playback.active) return null;
  return <section aria-label="Playback source" className="flex flex-wrap items-center gap-2 p-2 text-sm">
    <label>Select local recording <input type="file" accept="audio/*,video/*" disabled={!playback.available} onChange={(event) => {
      const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
      if (file) void playback.selectFile(file);
    }} /></label>
    {playback.active && <button type="button" onClick={playback.useCloud}>Use cloud playback</button>}
    <span role="status">{playback.message}</span>
    {playback.mode === "verifying" && <progress aria-label="Verifying local recording" value={playback.progress} max={1} />}
  </section>;
}
