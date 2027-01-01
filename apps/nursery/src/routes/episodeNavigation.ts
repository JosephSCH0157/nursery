import { useEffect, useRef, useState } from "react";
import { buildForgeRouteHref } from "../lib/forge-route-context";
import { supabase } from "../lib/supabase";
import { tongsApiRequest } from "../lib/tongs-api";
import { hasUnsavedChanges } from "../hooks/useUnsavedChanges";
import type { AppShellContext } from "./AppShell";
import { selectedSource, savedSource, type Episode } from "./episodeInventory";

export type Workspace = AppShellContext["workspaces"][number];
export type Group = Workspace & { orgId?: string | null; orgName?: string | null };
export function stage(row: Episode) {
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
export function choices(row: Episode, w: Workspace): [Destination, string][] {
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
export async function memberships(user: string): Promise<Group[]> {
  const { listMyWorkspaces } = await import("@barstock/lib/tongs-api");
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== user) throw Error();
  return listMyWorkspaces();
}
export function same(a: Group, b: Group) {
  return (
    a.id === b.id && a.role === b.role && a.name === b.name && a.orgId === b.orgId && a.orgName === b.orgName
  );
}
export async function inventory(w: Workspace) {
  const { episodes } = await tongsApiRequest<{ episodes: Episode[] }>(
    "/tongs/workspaces/" + encodeURIComponent(w.id) + "/episodes?include_archived=1",
    { method: "GET" },
  );
  if (!Array.isArray(episodes) || episodes.some((e) => !e.id || e.workspace_id !== w.id)) throw Error();
  return episodes;
}
export function episodeDestination(row: Episode): Destination {
  return row.archived_at ? "files" : "dashboard";
}
export type Entry = { workspace: Group; episodes: Episode[] };
export function useEpisodeOpen(user: string, invalidate: () => void) {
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
          fresh.archived_at !== row.archived_at ||
          (action === "dashboard" ? !!fresh.archived_at : !choices(fresh, current).some(([key]) => key === action))
        )
          throw Error();
        if (fresh.archived_at) path += "&archive=1";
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
