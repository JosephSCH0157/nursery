import {releaseBaseline} from "../releaseBaseline";
import "./AboutForge.css";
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

export function AboutForge() {
  const baseline = import.meta.env.VITE_FORGE_BASELINE || releaseBaseline;
  return (
    <section className="forge-about">
      <h1>About the Forge</h1>
      <article>
        <div className="forge-about-brand">
          <span><img src="/forge-favicon.png" alt="Podcasters Forge" /></span>
          <div><strong>Podcasters Forge</strong><small>Black Anvil Studios</small></div>
        </div>
        <h2>From a first idea to a finished <em>episode.</em></h2>
        <p>Bring your script, teleprompter, recordings and edits together in one workspace. Work on your own or with a production team.</p>
        <p className="forge-about-note">The Forge recommends. You decide what to write, which take to keep and when your episode is ready to share.</p>
        <div className="forge-about-credits">
          <strong>Founder · Joe Schramer</strong>
          {baseline && baseline !== "Version unavailable" && <span>Release baseline · {baseline}</span>}
        </div>
        <nav aria-label="Forge support and legal">
          <Link to="/app/help">Help &amp; Support</Link>
          <Link to="/app/iron-mine">Iron Mine community</Link>
          <a href="mailto:support@podcastersforge.com">support@podcastersforge.com</a>
          <a href="/privacy">Privacy policy</a>
          <a href="/terms">Terms of service</a>
        </nav>
      </article>
    </section>
  );
}

export function Help() {
  const shell = useOutletContext<AppShellContext>();
  const { search } = useLocation();
  const route = (path: string) =>
    buildForgeRouteHref(path, {
      workspaceId: shell.workspaceId,
      workpieceId: parseForgeRouteContext(search).workpieceId,
    });
  return (
    <section className="forge-directory">
      <h1>Help &amp; Support</h1>
      <div className="forge-directory-grid">
        <article>
          <h2>Start a production</h2>
          <p>
            Capture an idea in Bar-Stock, write in Hearth or bring an existing recording straight into Hammer.
          </p>
          <Link to={route("/app")}>Production Dashboard</Link>
          <Link to={route("/app/tongs?mode=calendar")}>Schedule a recording</Link>
        </article>
        <article>
          <h2>Ideas &amp; scripts</h2>
          <p>
            Save an idea in Bar-Stock. Open Hearth to draft your episode and approve the script you want to
            record.
          </p>
          <Link to={route("/app/barstock")}>Bar-Stock · Capture ideas</Link>
          <Link to={route("/app/hearth")}>Hearth · Prepare a script</Link>
        </article>
        <article>
          <h2>Plan &amp; organize</h2>
          <p>
            Schedule a session in Tongs. Use the library to check files, recover archived episodes and manage
            storage.
          </p>
          <Link to={route("/app/tongs?mode=storage")}>Tongs · Episode library</Link>
          <Link to={route("/apps/bellows")}>Bellows · Remote recording</Link>
          <p>
            Before a remote session, check browser permissions and confirm guest access and device
            availability in Bellows.
          </p>
        </article>
        <article>
          <h2>About Anvil</h2>
          <p>
            Anvil is the teleprompter and recorder. Open Settings in Anvil for microphones, cameras, display,
            speakers and OBS. Help inside the recorder lists keyboard shortcuts.
          </p>
          <p>
            If recognition stops, keep recording. Select Timed or Manual when ready. Check that your take is
            saved before leaving.
          </p>
          <Link to={route("/app/anvil")}>Open Anvil</Link>
          <Link to={route("/app/settings/storage")}>Check device folders</Link>
        </article>
        <article>
          <h2>Find a recording</h2>
          <p>
            A pending take needs a Keep or Discard decision in the original Anvil session. Use Keep to make it
            available for editing. If the prompt is gone, contact support with the episode name before making
            another take.
          </p>
          <p>
            For an interrupted upload, keep the recording tab open and use its recovery action. Confirm the
            workspace and take before editing.
          </p>
          <Link to={route("/app/tongs?mode=storage")}>Library &amp; storage</Link>
          <Link to={route("/app/hammer")}>Hammer projects</Link>
        </article>
        <article>
          <h2>Edit &amp; render</h2>
          <p>
            Select a retained take in Hammer. Check the source, review your cuts, then render and preview the
            master before delivery.
          </p>
          <Link to={route("/app/hammer")}>Hammer · Review an edit</Link>
        </article>
        <article>
          <h2>Publishing &amp; export</h2>
          <p>
            Review the edited master and destination in Quench. For Rumble and Transistor, complete the manual
            upload separately. Local export never publishes.
          </p>
          <Link to={route("/app/quench")}>Quench · Check delivery</Link>
        </article>
        <article>
          <h2>Review results</h2>
          <p>
            Use Ledger to review available analytics. If results are missing, check the workspace and whether
            the episode has observations.
          </p>
          <Link to={route("/app/ledger")}>Ledger · Analytics</Link>
        </article>
        <article>
          <h2>Troubleshooting</h2>
          <p>
            Save your work before switching workspaces. If a tool is missing, check your membership. For
            missing files, verify the selected workspace and reconnect the correct device folder.
          </p>
          <Link to={route("/app/settings")}>Check settings</Link>
          <Link to={route("/app/about")}>About the Forge</Link>
        </article>
        <article>
          <h2>Community &amp; support</h2>
          <a href="mailto:support@podcastersforge.com">support@podcastersforge.com</a>
          <Link to={route("/app/iron-mine")}>Iron Mine · Discord community</Link>
          <a href="/privacy">Privacy policy</a>
          <a href="/terms">Terms of service</a>
        </article>
      </div>
    </section>
  );
}
