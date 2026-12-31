// Type-check roots only (tsconfig.hammer-integration.json). Production size
// checks use index.html. Bundling this unused export would discard the editor.
import HammerRoute from "./routes/Hammer";
import HammerEditorRoute from "./routes/HammerEditor";
import HammerStandalone from "./routes/HammerStandalone";

export const hammerProductionRoutes = Object.freeze({
  library: HammerRoute,
  editor: HammerEditorRoute,
  standalone: HammerStandalone,
});
