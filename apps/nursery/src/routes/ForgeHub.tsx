import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useOutletContext } from "react-router-dom";
import { listCalendarEvents, type CalendarEventRow } from "@forge/tongs";
import { buildForgeRouteHref, parseForgeRouteContext } from "../lib/forge-route-context";
import { supabase, tongsSupabase } from "../lib/supabase";
import { tongsApiRequest } from "../lib/tongs-api";
import { forgeNavTree } from "../nav/forgeNavTree";
import type { AppShellContext } from "./AppShell";
import { EpisodeOptions } from "./ForgeSearch";
import { useEpisodeOpen, episodeDestination } from "./episodeNavigation";
import { savedSource, selectedSource, type Episode } from "./episodeInventory";
import "./ForgeHub.css";

type Workspace = AppShellContext["workspaces"][number];
type Script = {
  workspace_id: string; workpiece_id: string; script_revision: number; script_hash: string;
  primary_script_path: string; transition_id: string;
};
type Work = {
  episodes: Episode[];
  scripts: Script[] | null;
  events: CalendarEventRow[] | null;
};
function nextStep(row: Episode, work: Work) {
  if (row.recording_decision_status === "completed_pending") return {
    label: "Recording decision pending", path: "/app/help", action: "Recovery help", attention: true,
  };
  if (selectedSource(row)) return {
    label: "Recording selected", path: "/app/hammer/editor", action: "Open edit",
  };
  if (savedSource(row)) return {
    label: "Take saved", path: "/app/hammer", action: "Choose take",
  };
  if (row.selection_unavailable || row.canonical_recording || row.latest_kept_take || row.recording_decision_status==="discarded") return {
    label: "Check recording or record another take", path: "/app/help", action: "Recording help",
  };
  const script = work.scripts?.find(item => item.workpiece_id === row.id);
  if (script) return {
    label: "Ready to record · Revision " + script.script_revision,
    path: "/app/anvil?script_path=" + encodeURIComponent(script.primary_script_path), action: "Open Anvil",
  };
  return { label: work.scripts ? "Episode saved" : "Script readiness unknown", path: "/app/hearth", action: "Review script" };
}

async function readWork(workspace: Workspace, userId: string): Promise<Work> {
  const { listMyWorkspaces } = await import("@barstock/lib/tongs-api");
  const id = workspace.id;
  async function verify() {
    const { data, error } = await supabase.auth.getUser();
    if (error || data.user?.id !== userId || !(await listMyWorkspaces()).some(w => w.id === id && w.role === workspace.role)) {
      throw new Error("Access changed");
    }
  }
  await verify();
  const base = "/tongs/workspaces/" + encodeURIComponent(id);
  const start = Date.now();
  const [result, ready, events] = await Promise.all([
    tongsApiRequest<{ episodes: Episode[] }>(base + "/episodes", { method: "GET" }),
    tongsApiRequest<{ scripts: Script[] }>(base + "/ready-scripts", { method: "GET" }).catch(() => null),
    listCalendarEvents(tongsSupabase, id, {
      startAt: new Date(start).toISOString(), endAt: new Date(start + 30 * 86400000).toISOString(),
    }).catch(() => null),
  ]);
  await verify();
  if (!Array.isArray(result.episodes) || result.episodes.some(row => row.workspace_id !== id)) throw new Error("Check workspace");
  return {
    episodes: result.episodes.filter(row => !row.archived_at && parseForgeRouteContext("?workpiece_id=" + row.id).workpieceId === row.id)
      .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)),
    scripts: Array.isArray(ready?.scripts) ? ready.scripts.filter(row => row.workspace_id === id && row.script_revision > 0
      && row.transition_id && row.primary_script_path && /^[a-f0-9]{64}$/i.test(row.script_hash)) : null,
    events: events?.filter(row => row.workspace_id === id && Date.parse(row.start_at) >= start)
      .sort((a,b) => Date.parse(a.start_at) - Date.parse(b.start_at)) ?? null,
  };
}

function date(value: string) {
  return Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Time unavailable";
}

function Production({ workspace, userId, secondary = false }: { workspace: Workspace; userId: string; secondary?: boolean }) {
  const { search } = useLocation();
  const [data, setData] = useState<Work | null | undefined>(undefined);
  const titles = useEpisodeOpen(userId, () => setData(null));
  const [all, setAll] = useState(false);
  const [checking, setChecking] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    function refresh() {
      const token = ++generation.current;
      setData(undefined);
      setChecking(false);
      if (document.hidden) return;
      void readWork(workspace, userId).then(value => {
        if (token === generation.current) setData(value);
      }, () => { if (token === generation.current) setData(null); });
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      generation.current += 1;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [workspace, userId]);

  if (data === undefined) return <p role="status">Checking production…</p>;
  if (!data) return <p role="alert">Couldn’t verify workspace access or load production. <button onClick={() => window.location.reload()}>Check again</button></p>;
  const work = data;
  const canProduce = ["admin","owner","editor"].includes(workspace.role ?? "");
  const destination = (row: Episode, snapshot: Work) => canProduce ? nextStep(row, snapshot)
    : {action:"Inspect files", path:"/app/tongs?mode=storage"};
  const route = parseForgeRouteContext(search);
  const current = secondary ? null : route.workpieceId;
  const unavailable = !secondary && (route.hasInvalidWorkpieceId ||
    (current && (route.workspaceId && route.workspaceId!==workspace.id || !work.episodes.some(item => item.id===current))));
  const lead = unavailable ? undefined : current ? work.episodes.find(item => item.id === current) : work.episodes[0];
  const others = work.episodes.filter(item => item !== lead);
  const attention = work.episodes.filter(row => nextStep(row, work).attention);
  const href = (path: string, workpieceId?: string) => buildForgeRouteHref(path, { workspaceId: workspace.id, workpieceId: workpieceId ?? null });
  async function enter(row?: Episode) {
    const token = ++generation.current;
    setChecking(true);
    try {
      const fresh = await readWork(workspace, userId);
      if (token !== generation.current) return;
      const match = row && fresh.episodes.find(item => item.id === row.id);
      if (row && (!match || match.updated_at !== row.updated_at || destination(match,fresh).path !== destination(row,work).path)) { setData(fresh); setChecking(false); return; }
      window.location.assign(match ? href(destination(match, fresh).path, match.id) : href("/app"));
    } catch { if (token === generation.current) setData(null); }
  }
  function action(row: Episode) {
    const step = destination(row, work);
    const name = step.action + " · " + (row.label || "Untitled episode");
    return <>{secondary ? <button aria-label={name} disabled={checking} onClick={() => void enter(row)}>{step.action}</button>
      : <Link aria-label={name} to={href(step.path, row.id)}>{step.action} →</Link>}
      <EpisodeOptions user={userId} workspace={workspace} row={row} invalidate={()=>setData(null)}/></>;
  }
  function line(row: Episode) {
    return <li key={row.id}><div><button className="production-title" disabled={titles.checking} onClick={()=>void titles.open(workspace,row,episodeDestination(row))}>{row.label || "Untitled episode"}</button><small>{nextStep(row, work).label} · {date(row.updated_at)}</small></div>{action(row)}</li>;
  }
  if (secondary) return <details>
    <summary>{workspace.name} · {workspace.role} · {work.episodes.length} episodes · {attention.length} pending decisions</summary>
    {titles.message && <p role="alert">{titles.message}</p>}
    <ul>{work.episodes.map(line)}</ul>
    <button disabled={checking} onClick={() => void enter()}>Open {workspace.name}</button>
  </details>;
  return <div className="production-columns">
    <div>
      <article className="production-lead">
        {titles.message && <p role="alert">{titles.message}</p>}
        {unavailable ? <><span className="production-label">Continue production</span>
          <h2>Episode unavailable</h2><p role="alert">Check your workspace access or look in the Tongs archive.</p></> : <>
        <span className="production-label">{lead ? "Continue production" : "Your first episode"}</span>
        <h2>{lead ? lead.label || "Untitled episode" : "Start where you are"}</h2>
        {lead ? <>
          <p>{nextStep(lead, work).label} · Updated {date(lead.updated_at)}</p>
          <div className="production-actions">{action(lead)}
            {canProduce && <><Link to={href("/app/hearth",lead.id)}>Hearth</Link>
            <Link to={href("/app/hammer",lead.id)}>Hammer</Link>
            <Link to={href("/app/quench",lead.id)}>Check release</Link></>}
          </div>
        </> : <p>Save a thought in Bar-Stock, start a script in Hearth or import a recording directly into Hammer.</p>}
        </>}
      </article>
      {others.length > 0 && <article><h2>Recent episodes</h2>
        <ul>{(all ? others : others.slice(0,4)).map(line)}</ul>
        {others.length > 4 && <button onClick={() => setAll(!all)}>{all ? "Show recent" : "Show all episodes"}</button>}
      </article>}
    </div>
    <div>
      <article><h2>Upcoming · 30 days</h2>
        {!work.events ? <p>Calendar unavailable.</p> : !work.events.length ? <p>No upcoming events in this period.</p> :
          <ul>{work.events.slice(0,4).map(event => {
            const day = new Date(event.start_at);
            const key = [day.getFullYear(), String(day.getMonth()+1).padStart(2,"0"), String(day.getDate()).padStart(2,"0")].join("-");
            return <li key={event.id}><Link to={href("/app/tongs?mode=calendar&date=" + key)}>{event.title}<small>{event.session_id ? "Recording · " : ""}{date(event.start_at)}</small></Link></li>;
          })}</ul>}
        <Link to={href("/app/tongs?mode=calendar")}>Open Calendar →</Link>
      </article>
      <article><h2>Needs attention</h2>
        {attention.length ? <ul>{attention.map(line)}</ul> : <p>No pending recording decisions reported.</p>}
        <small>Only saved records appear here. For interrupted uploads, keep the recording tab open and check recovery there.</small>
        <Link to={href("/app/help")}>Recording help</Link>
      </article>
    </div>
  </div>;
}

export default function ForgeHub() {
  const shell = useOutletContext<AppShellContext>();
  const { search } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const active = shell.workspaces.find(item => item.id === shell.workspaceId);
  const others = shell.workspaces.filter(item => item.id !== shell.workspaceId);
  const userId = shell.session?.user.id;
  const href = (path: string, resume = false) => buildForgeRouteHref(path, {
    workspaceId: active?.id ?? null, workpieceId: resume ? parseForgeRouteContext(search).workpieceId : null,
  });
  return <section className="production-dashboard">
    <header><div>
      <span className="production-label">{active ? active.name + " · " + active.role : "Podcasters Forge"}</span>
      <h1>Production Dashboard</h1>
    </div>
    {userId && active && ["admin","owner","editor"].includes(active.role ?? "") && <div className="production-actions">
      <Link to={href("/app/barstock/sparks/new")}>New idea</Link>
      <Link to={href("/app/hearth?action=new")}>New episode</Link>
      <Link to={href("/app/hammer?action=import")}>Import recording</Link>
    </div>}</header>
    {!userId ? <article><h2>Welcome to Podcasters Forge</h2>
      <p>Explore the tools below. Sign in with an admitted account to save work and access production.</p>
      <Link to="/login">Sign in</Link> · <a href="/beta/">Request access</a></article>
      : shell.loadingWorkspaces ? <p role="status">Loading workspaces…</p> : !shell.hasWorkspaceFetchSucceeded ?
        <button onClick={() => void shell.refreshWorkspaces({ force: true })}>Retry workspace access</button>
      : !active ? <article><h2>Choose or create a workspace above</h2><p>For team access, open the invitation from your administrator.</p></article>
      : <>
        <Production key={active.id} workspace={active} userId={userId} />
        {others.length > 0 && <div className="other-productions">
          <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Hide" : "Show"} other workspaces</button>
          {expanded && others.map(workspace => <Production key={workspace.id} secondary workspace={workspace} userId={userId} />)}
        </div>}
      </>}
    <nav aria-label="Production tools">{forgeNavTree.filter(group => group.id !== "forge").map(group =>
      <div key={group.id}><h2>{group.title}</h2>
        {group.items.map(item => item.to && <Link key={item.id} to={href(item.to, true)}>{item.label}</Link>)}
      </div>)}</nav>
  </section>;
}
