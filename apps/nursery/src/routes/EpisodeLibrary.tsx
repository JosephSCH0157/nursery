import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { selectedSource, savedSource, loadLibrary, type LibraryRow } from "./episodeInventory";
import { resolveCanonicalSupabaseAccessToken, supabase, tongsSupabase } from "../lib/supabase";
import { tongsApiRequest } from "../lib/tongs-api";
import { parseStorageCapacity, formatStorageBytes as size, type StorageCapacity } from "./storageCapacity";
import { buildForgeRouteHref } from "../lib/forge-route-context";

const modes = {
  delete_keep_performance: "Keep published performance history where available",
  delete_keep_reusable_media: "Keep reusable media",
  full_delete: "Delete all eligible episode content and history",
};
type Mode = keyof typeof modes;
type Action = "archive" | "restore" | "delete";
const name = (row: LibraryRow) => row.label?.trim() || "Untitled episode";
const date = (value: string) =>
  Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : "Date unavailable";
const stage = (row: LibraryRow) =>
  row.recording_decision_status === "completed_pending"
    ? "Decision pending"
    : selectedSource(row)
      ? "Recording selected"
      : savedSource(row)
        ? "Take saved"
        : row.recording_decision_status === "discarded"
          ? "Take discarded"
          : "Episode saved";

function StorageSummary({ rows, workspace }: { rows: LibraryRow[]; workspace: string }) {
  const [capacity, setCapacity] = useState<StorageCapacity | null | undefined>();
  useEffect(() => {
    let live = true;
    queueMicrotask(() => {
      if (live) setCapacity(undefined);
    });
    void (async () => {
      try {
        const db = tongsSupabase as unknown as {
          rpc: (name: "read_my_storage_capacity") => Promise<{ data: unknown; error: unknown }>;
        };
        const { data, error } = await db.rpc("read_my_storage_capacity");
        if (live) setCapacity(error ? null : parseStorageCapacity(data));
      } catch {
        if (live) setCapacity(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [rows]);
  const known = rows.filter((row) => row.inventory?.bytes != null);
  const bytes = known.reduce((n, row) => n + (row.inventory?.bytes ?? 0), 0);
  return (
    <div className="library-capacity">
      <div>
        <strong>
          Workspace episode files · {known.length || !rows.length ? size(bytes) : "Unavailable"}
        </strong>
        <p>
          Registered files and ready assets across {known.length} of {rows.length} {rows.length === 1 ? "episode" : "episodes"}, including
          archives. Other workspace files may use additional space.
        </p>
      </div>
      <div>
        <strong>My account · Forge Cloud</strong>
        <p>
          {capacity === undefined
            ? "Checking capacity…"
            : capacity?.usedBytes == null
              ? "Usage unavailable"
              : size(capacity.usedBytes) +
                " used" +
                (capacity.platformOwner
                  ? " · Platform owner, no subscription limit"
                  : " of " +
                    size(capacity.totalBytes) +
                    " · " +
                    size(capacity.remainingBytes) +
                    " remaining")}
        </p>
        {capacity?.deleteOnly ? (
          <p role="alert">New uploads are paused. Review storage or contact support.</p>
        ) : capacity?.totalBytes &&
          capacity.remainingBytes != null &&
          capacity.remainingBytes <= capacity.totalBytes * 0.1 ? (
          <p role="status">10% or less of account storage remains.</p>
        ) : null}
        <small>Shared workspaces may use a different account. </small>
        <Link
          to={buildForgeRouteHref("/app/account?section=storage", {
            workspaceId: workspace,
            workpieceId: null,
          })}
        >
          Billing &amp; Usage
        </Link>
      </div>
    </div>
  );
}

export function EpisodeLibrary({
  rows,
  workspace,
  title,
  editable,
  user,
  selected,
  inspect,
  refresh,
}: {
  rows: LibraryRow[];
  workspace: string;
  title: string;
  editable: boolean;
  user: string;
  selected: string | null;
  inspect: (id: string | null) => void;
  refresh: () => void;
}) {
  const [archived, setArchived] = useState(() => Boolean(rows.find((r) => r.id === selected)?.archived_at));
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("Modified");
  const [limit, setLimit] = useState(30);
  const [checked, setChecked] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>("delete_keep_performance");
  const [confirm, setConfirm] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string[]>([]);
  const live = useRef(false);
  const lock = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const shown = useMemo(
    () =>
      rows
        .filter(
          (r) =>
            Boolean(r.archived_at) === archived &&
            name(r).toLowerCase().includes(filter.trim().toLowerCase()) &&
            (!status || stage(r) === status),
        )
        .sort((a, b) =>
          sort === "Name"
            ? name(a).localeCompare(name(b))
            : sort === "Storage"
              ? (b.inventory?.bytes ?? -1) - (a.inventory?.bytes ?? -1)
              : sort === "Created"
                ? b.created_at.localeCompare(a.created_at)
                : sort === "Status"
                  ? stage(a).localeCompare(stage(b))
                  : b.updated_at.localeCompare(a.updated_at),
        ),
    [rows, filter, archived, sort, status],
  );
  const [snapshot, setSnapshot] = useState<LibraryRow[]>([]);
  const targets = action ? snapshot : shown.filter((row) => checked.includes(row.id));
  function review(next: Action) {
    setSnapshot(targets);
    setAction(next);
    setReport([]);
  }
  const describe = (row: LibraryRow) => name(row) + " · created " + date(row.created_at) + " · " + stage(row);
  function reset() {
    setChecked([]);
    setAction(null);
    setConfirm("");
    setLimit(30);
  }
  const estimate = targets.every((r) => r.inventory?.bytes != null)
    ? targets.reduce(
        (n, r) =>
          n +
          Math.max(
            0,
            (r.inventory?.bytes ?? 0) -
              (mode === "delete_keep_reusable_media" ? (r.inventory?.reusableBytes ?? 0) : 0),
          ),
        0,
      )
    : null;
  async function apply() {
    if (
      !editable ||
      !action ||
      !targets.length ||
      lock.current ||
      (action === "delete" && (!archived || confirm !== "DELETE"))
    )
      return;
    lock.current = true;
    setBusy(true);
    const results: string[] = [];
    try {
      const fresh = await loadLibrary(workspace);
      for (const row of targets) {
        if (!live.current) break;
        const current = fresh.find((r) => r.id === row.id);
        if (
          !current ||
          current.updated_at !== row.updated_at ||
          current.archived_at !== row.archived_at ||
          current.label !== row.label ||
          JSON.stringify(current.inventory) !== JSON.stringify(row.inventory) ||
          Boolean(current.archived_at) !== (action !== "archive")
        ) {
          results.push(describe(row) + " · Changed since selection, skipped.");
          continue;
        }
        try {
          const token = await resolveCanonicalSupabaseAccessToken();
          if (!token) {
            results.push("Sign in again. Remaining actions stopped.");
            break;
          }
          const auth = await supabase.auth.getUser(token);
          if (!live.current || auth.error || auth.data.user?.id !== user) {
            results.push("Access changed. Remaining actions stopped.");
            break;
          }
          const data = await tongsApiRequest<{
            workpiece?: LibraryRow;
            result?: { workspace_id: string; workpiece_id: string; deletion_mode: Mode; warnings: string[] };
          }>("/tongs/workpieces/" + encodeURIComponent(row.id) + "/" + action, {
            method: "POST",
            headers: { "x-forge-user-authorization": "Bearer " + token },
            body: JSON.stringify({
              workspace_id: workspace,
              ...(action === "archive"
                ? { reason: "storage_review" }
                : action === "delete"
                  ? { deletion_mode: mode }
                  : {}),
            }),
          });
          const result = data.result;
          if (action === "delete") {
            if (
              !result ||
              result.workpiece_id !== row.id ||
              result.workspace_id !== workspace ||
              result.deletion_mode !== mode
            )
              throw Error();
            results.push(
              describe(row) +
                " · Deleted." +
                (result.warnings.length
                  ? " " +
                    result.warnings
                      .map((w) =>
                        w === "performance_stub_not_retained_no_publish_identity"
                          ? "No published performance history could be kept."
                          : "Some files may remain. Check storage or contact support.",
                      )
                      .join(" ")
                  : ""),
            );
            if (row.id === selected && live.current) inspect(null);
          } else {
            if (
              !data.workpiece ||
              data.workpiece.id !== row.id ||
              data.workpiece.workspace_id !== workspace ||
              Boolean(data.workpiece.archived_at) !== (action === "archive")
            )
              throw Error();
            results.push(describe(row) + (action === "archive" ? " · Archived." : " · Restored."));
          }
        } catch {
          results.push(
            describe(row) + " · Could not confirm. Review the refreshed library before trying again.",
          );
        }
        if (live.current) setReport([...results]);
      }
    } catch {
      results.push("Could not verify the library. No changes submitted.");
    } finally {
      lock.current = false;
      if (live.current) {
        reset();
        setBusy(false);
        setReport(results);
        refresh();
      }
    }
  }
  return (
    <section className="tongs-storage__panel episode-library">
      <StorageSummary rows={rows} workspace={workspace} />
      <h3>Episode library</h3>
      <fieldset disabled={busy || !!action}>
        <div className="library-tools">
          <button
            aria-pressed={!archived}
            onClick={() => {
              reset();
              setArchived(false);
            }}
          >
            Active episodes
          </button>
          <button
            aria-pressed={archived}
            onClick={() => {
              reset();
              setArchived(true);
            }}
          >
            Archived Episodes
          </button>
          <label>
            Find episode
            <input
              type="search"
              value={filter}
              onChange={(e) => {
                reset();
                setFilter(e.target.value);
              }}
            />
          </label>
          <label>
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {["Modified", "Created", "Name", "Storage", "Status"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Production status
            <select
              value={status}
              onChange={(e) => {
                reset();
                setStatus(e.target.value);
              }}
            >
              <option value="">All stages</option>
              {[...new Set(rows.map(stage))].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
        <p>
          {shown.length} {shown.length === 1 ? "episode" : "episodes"} · {targets.length} selected
        </p>
        {editable && !!shown.length && (
          <div className="library-tools">
            <button onClick={() => setChecked(targets.length === shown.length ? [] : shown.map((r) => r.id))}>
              {targets.length === shown.length ? "Clear selection" : "Select all matching"}
            </button>
            <button disabled={!targets.length} onClick={() => review(archived ? "restore" : "archive")}>
              {archived ? "Restore to active" : "Archive selected"}
            </button>
            {archived && (
              <button disabled={!targets.length} onClick={() => review("delete")}>
                Delete selected
              </button>
            )}
          </div>
        )}
      </fieldset>
      {action && (
        <section className="library-review" aria-label="Review selected episodes">
          <h4>
            {action === "delete" ? "Permanently delete" : action === "archive" ? "Archive" : "Restore"} ·{" "}
            {title} · {targets.length} {targets.length === 1 ? "episode" : "episodes"}
          </h4>
          <ul>
            {targets.map((row) => (
              <li key={row.id}>{describe(row)}</li>
            ))}
          </ul>
          {action === "delete" ? (
            <>
              <label>
                Deletion mode{" "}
                <select
                  disabled={busy}
                  value={mode}
                  onChange={(e) => {
                    setConfirm("");
                    setMode(e.target.value as Mode);
                  }}
                >
                  {Object.entries(modes).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                This permanently removes the selected episodes and their eligible files. This cannot be
                undone. Device copies remain. Estimated recoverable storage:{" "}
                {estimate == null ? "unavailable" : size(estimate)}. Actual space depends on retention and
                completed cleanup.
              </p>
              <label>
                Type DELETE to confirm{" "}
                <input disabled={busy} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
            </>
          ) : (
            <p>
              {action === "archive"
                ? "Archive removes these episodes from active lists. Files still count toward storage. Archive before deleting."
                : "Restore to active production. Recheck script approval before recording."}
            </p>
          )}
          <div className="library-tools">
            <button
              disabled={busy || (action === "delete" && confirm !== "DELETE")}
              onClick={() => void apply()}
            >
              Confirm {action}
            </button>
            <button disabled={busy} onClick={reset}>
              Cancel
            </button>
          </div>
        </section>
      )}
      <div role="status">
        {busy && "Updating library…"}
        {report.map((message, i) => (
          <p key={i}>{message}</p>
        ))}
      </div>
      {!shown.length && <p>No matching episodes.</p>}
      {shown.slice(0, limit).map((row) => (
        <div className="library-row" key={row.id}>
          {editable && (
            <input
              type="checkbox"
              aria-label={"Select " + describe(row)}
              disabled={busy || !!action}
              checked={checked.includes(row.id)}
              onChange={(e) =>
                setChecked(e.target.checked ? [...checked, row.id] : checked.filter((id) => id !== row.id))
              }
            />
          )}
          <div>
            <strong>{name(row)}</strong> · {stage(row)}
            <small>
              Created {date(row.created_at)} · Updated {date(row.updated_at)}
            </small>
            <small>
              {row.inventory
                ? row.inventory.recordings +
                  " recording files · " +
                  row.inventory.assets +
                  " assets · " +
                  row.inventory.scripts +
                  " script files · " +
                  row.inventory.renders +
                  " renders · " +
                  row.inventory.exports +
                  " exports · " +
                  row.inventory.other +
                  " other"
                : "File breakdown unavailable"}
            </small>
          </div>
          <strong>{row.inventory?.bytes == null ? "Size unknown" : size(row.inventory.bytes)}</strong>
          <button
            disabled={busy || !!action}
            aria-pressed={selected === row.id}
            aria-label={"Inspect " + describe(row)}
            onClick={() => inspect(row.id)}
          >
            Inspect files
          </button>
        </div>
      ))}
      {shown.length > limit && <button onClick={() => setLimit(limit + 30)}>Show more episodes</button>}
    </section>
  );
}
