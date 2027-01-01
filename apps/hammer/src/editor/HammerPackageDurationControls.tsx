import type { HammerPackagingToolBayContext } from "./hammerToolBayContext";

export function HammerPackageDurationControls({ context }: { context: HammerPackagingToolBayContext }) {
  const { data, commands } = context;
  return <>{(["intro", "outro"] as const).map(role => {
    const id = role === "intro" ? data.selectedIntroAssetId : data.selectedOutroAssetId;
    if (!id) return null;
    const apply = role === "intro" ? commands.applyIntro : commands.applyOutro;
    return <form key={role + id} onSubmit={event => {
      event.preventDefault();
      const seconds = Number(new FormData(event.currentTarget).get("seconds"));
      if (seconds > 0) apply(seconds);
    }}>
      {data.standalone && (role === "intro" ? data.introPlaced : data.outroPlaced) &&
        <label className="hammer-tool-field">Standalone WAV {role}
          <select value={data.standalone[role] ?? ""} onChange={event => commands.setPackageAudio?.(role,event.currentTarget.value)}>
            <option value="">Use original soundtrack</option>
            {data.standalone[role] && !data.standalone.choices.some(item => item.assetId === data.standalone?.[role]) &&
              <option value={data.standalone[role]} disabled>Check missing audio</option>}
            {data.standalone.choices.map(item => <option key={item.assetId} value={item.assetId}>{item.name} (full audio)</option>)}
          </select>
        </label>}
      <label className="hammer-tool-field">Keep first seconds of {role}
        <input type="number" name="seconds" required min="0.001" step="0.001" />
      </label>
      <button type="submit">Trim {role}</button>
      <button type="button" onClick={() => apply()}>Use full {role}</button>
    </form>;
  })}</>;
}
