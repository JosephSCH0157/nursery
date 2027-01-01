import { useCallback, useEffect, useRef, useState } from "react";
import type { Episode } from "./episodeInventory";
import {choices, episodeDestination, inventory, memberships, same, stage, useEpisodeOpen, type Workspace, type Group, type Entry} from "./episodeNavigation";
import "./ForgeSearch.css";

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
  const { message, checking, open } = useEpisodeOpen(user, invalidate);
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
  const { message, checking, open } = useEpisodeOpen(user, invalidate);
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
                    onClick={() => void open(w, row, episodeDestination(row))}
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
export function ForgeSearch({ user, disabled }: { user: string; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState(false);
  const close = useCallback(() => dialog.current?.close(), []);
  return (
    <>
      <button
        type="button"
        className="forge-search-trigger"
        disabled={disabled}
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
