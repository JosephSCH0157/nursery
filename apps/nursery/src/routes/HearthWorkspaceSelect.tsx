import { useEffect, useState } from "react";
import type { Workspace } from "@barstock/lib/tongs-api";
import { WorkspaceSelect } from "../components/WorkspaceSelect";
import { buildForgeRouteHref } from "../lib/forge-route-context";
import { saveActiveWorkspaceId } from "../lib/workspaces/activeWorkspace";

async function readMemberships() {
  const { listMyWorkspaces } = await import("@barstock/lib/tongs-api");
  return listMyWorkspaces();
}

function hearthWorkspaceHref(id: string, search: string) {
  // A new workspace cannot inherit an episode, intake, draft or return link.
  const current = new URLSearchParams(search);
  const options = new URLSearchParams();
  if (current.has("dev")) options.set("dev", current.get("dev") ?? "");
  const store = current.get("store");
  if (store === "local" || store === "tongs") options.set("store", store);
  return buildForgeRouteHref("/apps/hearth", { search: options.toString(), workspaceId: id });
}

type Props = { workspaceId: string | null; search: string; blocked: string | null };

export function HearthWorkspaceSelect({ workspaceId, search, blocked }: Props) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [showBlock, setShowBlock] = useState(false);

  // Cancel a pending switch immediately if an edit starts during verification.
  // Clearing the block later must never resume that old request.
  if (blocked && pending) {
    setPending(null);
    setShowBlock(true);
  } else if (!blocked && showBlock) {
    setShowBlock(false);
  }

  useEffect(() => {
    let active = true;
    void readMemberships().then(rows => {
      if (!active) return;
      setWorkspaces(rows);
      // Update the shared preference only after arrival. A cancelled unload
      // must leave Home and Bar-Stock on the original workspace.
      if (workspaceId && rows.some(row => row.id === workspaceId)) saveActiveWorkspaceId(workspaceId);
    }).catch(() => {
      if (active) setError("Could not load workspace access.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [workspaceId, retry]);

  useEffect(() => {
    if (!pending) return;
    let active = true;
    void readMemberships().then(rows => {
      if (!active) return;
      setWorkspaces(rows);
      const href = hearthWorkspaceHref(pending, search);
      if (!rows.some(row => row.id === pending) || new URL(href, window.location.origin).searchParams.get("workspace_id") !== pending) {
        setError("That workspace is no longer available.");
        return;
      }
      // Use a document navigation so Hearth's unload guards run and the old
      // session, subscriptions and in-flight UI updates cannot follow us.
      window.location.replace(href);
    }).catch(() => {
      if (active) setError("Could not verify workspace access.");
    }).finally(() => {
      if (active) setPending(null);
    });
    return () => { active = false; };
  }, [pending, search]);

  const current = workspaces.find(row => row.id === workspaceId);
  return (
    <div className="hearth-standalone__workspace">
      <span className="appshell-workspace-label">Workspace</span>
      <WorkspaceSelect
        workspaces={workspaces}
        value={current?.id ?? ""}
        disabled={loading || !!pending || !workspaces.length}
        placeholder={loading ? "Loading..." : workspaces.length ? "Select workspace" : "No workspaces available"}
        onSelect={id => {
          setError("");
          if (blocked) setShowBlock(true);
          else setPending(id);
        }}
      />
      <span role="status">{error || (pending ? "Checking access…" : showBlock ? blocked : null)}</span>
      {error && <button type="button" onClick={() => {
        setLoading(true);
        setError("");
        setRetry(n => n + 1);
      }}>Retry</button>}
    </div>
  );
}
