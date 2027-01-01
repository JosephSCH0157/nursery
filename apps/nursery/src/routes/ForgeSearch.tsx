import { useCallback, useEffect, useRef, useState } from "react";
import { buildForgeRouteHref } from "../lib/forge-route-context";
import { supabase } from "../lib/supabase";
import { tongsApiRequest } from "../lib/tongs-api";
import { hasUnsavedChanges } from "../hooks/useUnsavedChanges";
import type { AppShellContext } from "./AppShell";
import "./ForgeSearch.css";

type Workspace = AppShellContext["workspaces"][number];
type Group = Workspace & { orgId?: string | null; orgName?: string | null };
import { selectedSource, savedSource, type Episode } from "./episodeInventory";
function stage(row: Episode) {
  return row.archived_at
    ? "Archived"
    : row.recording_decision_status === "completed_pending"
      ? "Decision pending"
      : selectedSource(row)
        ? "Recording selected"
        : savedSource(row)
          ? "Take saved"
          : row.recording_decision_status === "discarded"
            ? "Take discarded"
            : "Episode saved";
}
const canEdit = (w: Workspace) => ["editor", "admin", "owner"].includes(w.role ?? "");
const library = "/app/tongs?mode=storage";
const paths = {
  script: "/app/hearth",
  record: "/app/anvil",
  edit: "/app/hammer/editor",
  takes: "/app/hammer",
  files: library,
  publish: "/app/quench",
  analytics: "/app/ledger",
  help: "/app/help",
  dashboard: "/app",
};
type Destination = keyof typeof paths;
function choices(row: Episode, w: Workspace): [Destination, string][] {
  const options: [Destination, string][] = [["files", "Manage episode files · Tongs"]];
  if (row.archived_at) return options;
  options.push(["script", canEdit(w) ? "Review or revise script · Hearth" : "Review script · Hearth"]);
  if (canEdit(w)) {
    if (row.recording_decision_status === "completed_pending")
      options.push(["help", "Resolve recording decision"]);
    else
      options.push([
        "record",
        selectedSource(row) || savedSource(row)
          ? "Record another take · Anvil"
          : "Record from script · Anvil",
      ]);
    if (selectedSource(row)) options.push(["edit", "Open existing edit · Hammer"]);
    options.push([
      "takes",
      savedSource(row) || selectedSource(row)
        ? "Review retained takes · Hammer"
        : "Import recording · Hammer",
    ]);
    if (selectedSource(row)) options.push(["publish", "Review publishing readiness · Quench"]);
  }
  options.push(["analytics", "Review workspace results · Ledger"]);
  return options;
}
async function memberships(user: string): Promise<Group[]> {
  const { listMyWorkspaces } = await import("@barstock/lib/tongs-api");
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== user) throw Error();
  return listMyWorkspaces();
}
function same(a: Group, b: Group) {
  return (
    a.id === b.id && a.role === b.role && a.name === b.name && a.orgId === b.orgId && a.orgName === b.orgName
  );
}
async function inventory(w: Workspace) {
  const { episodes } = await tongsApiRequest<{ episodes: Episode[] }>(
    "/tongs/workspaces/" + encodeURIComponent(w.id) + "/episodes?include_archived=1",
    { method: "GET" },
  );
  if (!Array.isArray(episodes) || episodes.some((e) => !e.id || e.workspace_id !== w.id)) throw Error();
  return episodes;
}
type Entry = { workspace: Group; episodes: Episode[] };
function useOpen(user: string, invalidate: () => void) {
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [user],
  );
  async function open(w: Workspace, row?: Episode, action: Destination = "dashboard") {
    if (checking) return;
    if (hasUnsavedChanges()) {
      setMessage("Save your changes before leaving this tool.");
      return;
    }
    const id = ++generation.current;
    setChecking(true);
    setMessage("");
    try {
      const current = (await memberships(user)).find((item) => item.id === w.id && item.role === w.role);
      if (!current || !same(current, w)) throw Error();
      let path = paths[action];
      if (row) {
        const fresh = (await inventory(w)).find((item) => item.id === row.id);
        if (
          !fresh ||
          fresh.label !== row.label ||
          fresh.updated_at !== row.updated_at ||
          !choices(fresh, current).some(([key]) => key === action)
        )
          throw Error();
        if (action === "record") {
          const script = await tongsApiRequest<{
            workspace_id: string;
            workpiece_id: string;
            script_approval_id: string;
            ready_transition_id: string;
            source_file_path: string;
          }>("/tongs/workpieces/" + encodeURIComponent(row.id) + "/production-script", {
            method: "GET",
          }).catch(() => null);
          if (
            !script ||
            script.workspace_id !== w.id ||
            script.workpiece_id !== fresh.id ||
            !script.script_approval_id ||
            !script.ready_transition_id ||
            script.source_file_path !== "script/script.md"
          ) {
            if (!(await memberships(user)).some((item) => same(item, current))) throw Error();
            setMessage("Check access and approve the current script in Hearth before recording.");
            return;
          }
          path += "?script_path=" + encodeURIComponent(script.source_file_path);
        }
      }
      if (!(await memberships(user)).some((item) => same(item, current))) throw Error();
      if (id !== generation.current || document.hidden || hasUnsavedChanges()) return;
      // A full document transition also respects the recorder's beforeunload guard.
      window.location.assign(buildForgeRouteHref(path, { workspaceId: w.id, workpieceId: row?.id ?? null }));
    } catch {
      if (id === generation.current) {
        setMessage("Access or episode details changed. Refresh and try again.");
        invalidate();
      }
    } finally {
      if (id === generation.current) setChecking(false);
    }
  }
  return { message, checking, open };
}

export function EpisodeOptions({
  row,
  workspace,
  user,
  invalidate,
}: {
  row: Episode;
  workspace: Workspace;
  user: string;
  invalidate: () => void;
}) {
  const { message, checking, open } = useOpen(user, invalidate);
  return (
    <details className="episode-options">
      <summary aria-label={"Other actions for " + (row.label || "Untitled episode")}>
        Other actions ···
      </summary>
      {choices(row, workspace).map(([key, label]) => (
        <button type="button" disabled={checking} key={key} onClick={() => void open(workspace, row, key)}>
          {label}
        </button>
      ))}
      {message && <p role="alert">{message}</p>}
    </details>
  );
}

function Results({ user, close }: { user: string; close: () => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [data, setData] = useState<Entry[] | null>();
  const [limit, setLimit] = useState(30);
  const invalidate = () => setData(null);
  const { message, checking, open } = useOpen(user, invalidate);
  useEffect(() => {
    let live = true;
    const clear = () => {
      live = false;
      close();
    };
    document.addEventListener("visibilitychange", clear);
    void (async () => {
      const before = await memberships(user);
      const entries: Entry[] = [];
      for (const workspace of before) {
        if (!live) return;
        entries.push({ workspace, episodes: await inventory(workspace) });
      }
      const after = await memberships(user);
      if (live) setData(entries.filter((e) => after.some((a) => same(a, e.workspace))));
    })().catch(() => {
      if (live) setData(null);
    });
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", clear);
    };
  }, [user, close]);
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const group = (name: string) => category === "All" || category === name;
  const episodes = (data ?? []).flatMap(({ workspace, episodes }) =>
    episodes.filter((e) => matches(e.label || "Untitled episode")).map((row) => ({ workspace, row })),
  );
  const work = (data ?? []).map((e) => e.workspace);
  const spaces = work.filter((w) => matches(w.name));
  const orgs = [
    ...new Map(
      work.filter((w) => w.orgId && w.orgName && matches(w.orgName)).map((w) => [w.orgId, w.orgName]),
    ).entries(),
  ];
  const space = (w: Group) => (
    <button key={w.id} disabled={checking} onClick={() => void open(w)}>
      {w.name} · {w.role}
      {w.orgName ? " · " + w.orgName : ""}
    </button>
  );
  return (
    <>
      <label>
        Search by name
        <input
          autoFocus
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(30);
          }}
        />
      </label>
      <label>
        Show
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {["All", "Episodes", "Workspaces", "Organizations"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <p>Search all your workspaces. Series are not tracked separately.</p>
      {message && <p role="alert">{message}</p>}
      {data === undefined ? (
        <p role="status">Checking your workspaces…</p>
      ) : !data ? (
        <p role="alert">Search unavailable. Reopen to verify access.</p>
      ) : (
        <>
          {group("Episodes") && (
            <section>
              <h3>Episodes</h3>
              {!episodes.length && <p>No matching episodes.</p>}
              {episodes.slice(0, limit).map(({ row, workspace: w }) => (
                <article key={w.id + row.id}>
                  <button
                    disabled={checking}
                    onClick={() =>
                      void open(
                        w,
                        row,
                        row.archived_at || !canEdit(w)
                          ? "files"
                          : row.recording_decision_status === "completed_pending"
                            ? "help"
                            : canEdit(w) && selectedSource(row)
                              ? "edit"
                              : "script",
                      )
                    }
                  >
                    {row.label || "Untitled episode"}
                  </button>
                  <small>
                    {w.name} · {w.orgName || w.role} · {stage(row)} · Updated{" "}
                    {new Date(row.updated_at).toLocaleString()}
                  </small>
                  <EpisodeOptions row={row} workspace={w} user={user} invalidate={invalidate} />
                </article>
              ))}
              {episodes.length > limit && (
                <button onClick={() => setLimit(limit + 30)}>Show more episodes</button>
              )}
            </section>
          )}
          {group("Workspaces") && (
            <section>
              <h3>Workspaces</h3>
              {spaces.length ? spaces.map(space) : "No matching workspaces."}
            </section>
          )}
          {group("Organizations") && (
            <section>
              <h3>Organizations</h3>
              {!orgs.length && "No matching organizations."}
              {orgs.map(([id, name]) => (
                <article key={id}>
                  <strong>{name}</strong>
                  {work.filter((w) => w.orgId === id).map(space)}
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </>
  );
}
export function ForgeSearch({ user }: { user: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState(false);
  const close = useCallback(() => dialog.current?.close(), []);
  return (
    <>
      <button
        type="button"
        className="forge-search-trigger"
        onClick={() => {
          setShown(true);
          dialog.current?.showModal();
        }}
      >
        Search Forge
      </button>
      <dialog className="forge-search" aria-label="Search Forge" ref={dialog} onClose={() => setShown(false)}>
        <button type="button" onClick={close}>
          Close search
        </button>
        {shown && <Results user={user} close={close} />}
      </dialog>
    </>
  );
}
