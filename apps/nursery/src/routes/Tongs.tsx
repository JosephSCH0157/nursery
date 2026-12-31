
import type { AppShellContext } from "./AppShell";
import { Navigate, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import TongsCalendar from "./TongsCalendar";
import TongsReleasePrep from "./TongsReleasePrep";
import TongsRecordingSessions from "./TongsRecordingSessions";
import TongsStorage from "./TongsStorage";
import TongsBranding from "./TongsBranding";
import "./Tongs.css";

type TongsMode = "calendar" | "sessions" | "release" | "storage" | "branding";
type TongsRouteMode = TongsMode | "team";

const MODE_STORAGE_KEY = "forge_tongs_mode_v1";

function readStoredMode(): TongsMode {
  if (typeof window === "undefined") return "sessions";
  try {
    const raw = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (raw === "calendar" || raw === "sessions" || raw === "release" || raw === "storage" || raw === "branding") {
      return raw;
    }
    if (raw === "team") return "sessions";
  } catch {
    // ignore storage failures
  }
  return "sessions";
}

function writeStoredMode(mode: TongsMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage failures
  }
}

function readModeFromSearch(search: string): TongsRouteMode | null {
  const params = new URLSearchParams(search);
  const raw = params.get("mode")?.trim().toLowerCase() ?? "";
  if (raw === "calendar" || raw === "sessions" || raw === "team" || raw === "release" || raw === "storage" || raw === "branding") {
    return raw;
  }
  return null;
}

function ModeButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  const className = active ? "tongs-mode-button tongs-mode-button--active" : "tongs-mode-button";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={className}
    >
      {label}
    </button>
  );
}

export default function TongsRoute() {
  const location = useLocation();
  const routeMode = readModeFromSearch(location.search);
  const navigate = useNavigate();
  const activeMode = routeMode ?? readStoredMode();

  const { workspaceId } = useOutletContext<AppShellContext>();
  const orgTeamsHref = "/app/settings/org/teams" + location.search.replace(/([?&])mode=team(&|$)/, "$1");
  const setModeAndPersist = (nextMode: TongsMode) => {
    const params = new URLSearchParams(location.search);
    params.set("mode", nextMode);
    navigate({ pathname: location.pathname, search: params.toString() });
    writeStoredMode(nextMode);
  };

  if (!routeMode) {
    const params = new URLSearchParams(location.search);
    params.set("mode", activeMode);
    return <Navigate to={{ pathname: location.pathname, search: params.toString() }} replace />;
  }
  if (routeMode === "team") {
    return <Navigate to={orgTeamsHref} replace />;
  }

  return (
    <div className="tongs-page" key={workspaceId}>
      <div className="tongs-mode-row">
        <ModeButton
          active={activeMode === "branding"}
          label="Branding"
          onClick={() => setModeAndPersist("branding")}
        />
        <ModeButton
          active={activeMode === "sessions"}
          label="Recording Sessions"
          onClick={() => setModeAndPersist("sessions")}
        />
        <ModeButton
          active={activeMode === "calendar"}
          label="Calendar"
          onClick={() => setModeAndPersist("calendar")}
        />
        <ModeButton
          active={activeMode === "storage"}
          label="Library & storage"
          onClick={() => setModeAndPersist("storage")}
        />
        <ModeButton
          active={activeMode === "release"}
          label="Release Prep"
          onClick={() => setModeAndPersist("release")}
        />

      </div>
      {activeMode === "calendar"
        ? <TongsCalendar />
        : activeMode === "storage"
        ? <TongsStorage />
        : activeMode === "release"
        ? <TongsReleasePrep />
        : activeMode === "branding"
        ? <TongsBranding />
        : <TongsRecordingSessions />}
    </div>
  );
}
