import { Link, Navigate, useLocation, useOutletContext } from "react-router-dom";
import { buildForgeRouteHref, parseForgeRouteContext } from "../lib/forge-route-context";
import type { AppShellContext } from "./AppShell";

export function ToolAlias({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: to, search, hash }} />;
}

export function CalendarAlias() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("mode", "calendar");
  return <Navigate replace to={"/app/tongs?" + params} />;
}

export function Help() {
  const shell = useOutletContext<AppShellContext>();
  const { search } = useLocation();
  const route = (path: string) => buildForgeRouteHref(path, {
    workspaceId: shell.workspaceId, workpieceId: parseForgeRouteContext(search).workpieceId,
  });
  return <section className="forge-directory">
    <h1>Help &amp; Support</h1>
    <div className="forge-directory-grid">
      <article><h2>Start a production</h2>
        <p>Capture an idea in Bar-Stock, write in Hearth or bring an existing recording straight into Hammer.</p>
        <Link to={route("/app")}>Production Dashboard</Link>
        <Link to={route("/app/tongs?mode=calendar")}>Schedule a recording</Link>
      </article>
      <article><h2>About Anvil</h2>
        <p>Anvil is the teleprompter and recorder. Open Settings in Anvil for microphones, cameras, display, speakers and OBS. Help inside the recorder lists keyboard shortcuts.</p>
        <p>If recognition stops, keep recording. Select Timed or Manual when ready. Check that your take is saved before leaving.</p>
        <Link to={route("/app/anvil")}>Open Anvil</Link>
        <Link to={route("/app/settings/storage")}>Check device folders</Link>
      </article>
      <article><h2>Find a recording</h2>
        <p>A pending take needs a Keep or Discard decision in the original Anvil session. Use Keep to make it available for editing. If the prompt is gone, contact support with the episode name before making another take.</p>
        <p>For an interrupted upload, keep the recording tab open and use its recovery action. Confirm the workspace and take before editing.</p>
        <Link to={route("/app/tongs?mode=storage")}>Library &amp; storage</Link>
        <Link to={route("/app/hammer")}>Hammer projects</Link>
      </article>
      <article><h2>Publishing &amp; export</h2>
        <p>Review the edited master and destination in Quench. For Rumble and Transistor, complete the manual upload separately. Local export never publishes.</p>
        <Link to={route("/app/quench")}>Check delivery</Link>
      </article>
      <article><h2>Community &amp; support</h2>
        <a href="mailto:support@podcastersforge.com">support@podcastersforge.com</a>
        <Link to={route("/app/iron-mine")}>Iron Mine · Discord community</Link>
        <a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a>
      </article>
    </div>
  </section>;
}
