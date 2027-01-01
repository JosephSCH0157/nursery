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
      <label className="hammer-tool-field">Keep first seconds of {role}
        <input type="number" name="seconds" required min="0.001" step="0.001" />
      </label>
      <button type="submit">Trim {role}</button>
      <button type="button" onClick={() => apply()}>Use full {role}</button>
    </form>;
  })}</>;
}
