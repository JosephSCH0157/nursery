import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { useLayoutMode } from "@forge/ui-mobile";
import {
  ALL_MOUNT_ROLES,
  MOUNT_ROLE_POLICY,
  getMountRolePolicy,
  type MountRole,
  type WorkspaceCanonicalRecordingListing,
  type WorkspaceStorageListing,
  type WorkspaceStorageTreeNode,
  type WorkpieceStorageListing,
} from "@forge/tongs";
import { useMountRegistry } from "../hooks/useMountRegistry";
import { buildForgeRouteHref, parseForgeRouteContext } from "../lib/forge-route-context";
import { authorizedScope, resolveFolder, confirmFolder } from "@forge/shared/device-folders";
import { loadLastMirrorStatus, type MirrorLastStatus } from "../lib/mirror";
import { tongsApiRequest } from "../lib/tongs-api";
import type { AppShellContext } from "./AppShell";
import WorkspaceRequiredNotice from "./WorkspaceRequiredNotice";
import DownloadRecordingButton from "@hammer/app/DownloadRecordingButton";
import { selectedSource,savedSource,loadLibrary,type LibraryRow } from "./episodeInventory";
import { formatStorageBytes } from "./storageCapacity";
import {useEpisodeOpen,episodeDestination,stage} from "./episodeNavigation";
import {EpisodeLibrary} from "./EpisodeLibrary";
import SettingsStorage from "./SettingsStorage";
import "./TongsStorage.css";

type WorkspaceRole = "viewer" | "editor" | "admin" | "owner";

type StorageTreeNode = {
  name: string;
  kind: "directory" | "file";
  path: string;
  bytes?: number | null;
  updated_at?: string | null;
  children?: StorageTreeNode[];
  note?: string;
};

type ListingSource = {
  episode?: string;
  kind: "local" | "mirror" | "cloud_role_root" | "cloud_workpiece" | "cloud_workpiece_recordings";
  label: string;
  badgeLabel: string;
  vaultKey?: string;
  hint?: string;
  bucket?: string;
  rootPath?: string;
};

type TreeState = {
  status: "idle" | "loading" | "ready" | "unavailable" | "error";
  source: ListingSource | null;
  nodes: StorageTreeNode[];
  message: string | null;
};

function storageLabel(target: string) {
  return target === "local" ? "Device folder" : "Forge Cloud";
}

type RootViewModel = {
  role: MountRole;
  label: string;
  resolvedTargetType: "local" | "tongs_cloud";
  eligibleTargets: readonly ("local" | "tongs_cloud")[];
  canonicalKind: "local" | "cloud";
  canonicalVaultKey?: string;
  canonicalHint?: string;
  mirrorEnabled: boolean;
  mirrorPolicy?: string;
  mirrorVaultKey?: string;
  mirrorHint?: string;
  mirrorStatus: MirrorLastStatus | null;
};

type StorageListingPanelProps = {
  title: string;
  treeState: TreeState;
  emptyMessage: string;
  loadingPlaceholder: string;
  errorPlaceholder: string;
  unavailablePlaceholder: string;
  footnote?: string;
  emptyAction?: ReactNode;
};

const ROLE_POLICY_MAP = new Map(MOUNT_ROLE_POLICY.map((policy) => [policy.role, policy] as const));
const MAX_TREE_DEPTH = 3;
const MAX_TREE_ITEMS_PER_DIRECTORY = 80;
const READ_ONLY_FOOTNOTE =
  "Preview only. Manage episodes in the library above.";

function normalizeWorkspaceRole(value: unknown): WorkspaceRole | null {
  if (value === "viewer" || value === "editor" || value === "admin" || value === "owner") {
    return value;
  }
  return null;
}

function workspaceRoleLabel(role: WorkspaceRole | null): string {
  if (!role) return "Unknown";
  return `${role.slice(0, 1).toUpperCase()}${role.slice(1)}`;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString();
}

function formatBytes(bytes: number | null | undefined): string | null {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function summarizeMirrorStatus(root: RootViewModel): string {
  if (!root.mirrorEnabled) return "Disabled";
  const base = `Enabled${root.mirrorPolicy ? ` (${root.mirrorPolicy})` : ""}`;
  if (!root.mirrorStatus) return base;
  return `${base} • last ${root.mirrorStatus.ok ? "ok" : "failed"} ${formatDateTime(root.mirrorStatus.at)}`;
}

function describeEmptyRoleRootListing(root: RootViewModel, source: ListingSource | null): string {
  if (root.resolvedTargetType === "tongs_cloud") {
    if (source?.kind === "cloud_role_root") {
      return "This workspace folder is currently empty.";
    }
    if (source?.kind === "mirror") {
      return "Local mirror connected, but no mirrored files are visible here yet. cloud files may still exist outside this local inspection view.";
    }
    return "This folder uses Forge Cloud.";
  }
  return "This root is currently empty.";
}

function EpisodeUsage({row,tree}:{row:LibraryRow;tree:TreeState}) {
  const inventory=row.inventory;
  const sizes=inventory?.categoryBytes;
  const categories=sizes ? [
    ["Scripts and revisions",sizes.scripts],["Recordings",sizes.recordings],
    ["Editing projects",sizes.editing],["Images and assets",sizes.assets],
    ["Rendered exports",sizes.renders+sizes.exports],["Other",sizes.other],
  ] as const : [];
  const files: StorageTreeNode[]=[];
  function collect(nodes:StorageTreeNode[]){
    for(const node of nodes){
      if(node.children) collect(node.children);
      if(node.kind==="file" && !node.name.startsWith(".") &&
        /\.(?:wav|mp3|mp4|mov|m4a|webm|ogg|flac|png|jpe?g|webp|pdf|md|txt)$/i.test(node.name)) files.push(node);
    }
  }
  if(tree.status==="ready" && tree.source?.episode===row.id) collect(tree.nodes);
  return <>
    <p>{row.archived_at ? "Archived" : stage(row)} · Forge Cloud · <strong>{inventory?.bytes==null ? "Total unavailable" : formatStorageBytes(inventory.bytes)}</strong></p>
    {sizes && <dl className="episode-usage">{categories.map(([label,bytes])=>
      <div key={label}><dt>{label}</dt><dd>{formatStorageBytes(bytes)}</dd></div>)}</dl>}
    {(!sizes || inventory?.bytes==null) && <p>Only verified sizes are shown. Some file details are unavailable.</p>}
    {files.length>0 && <details><summary>Preview files and recordings</summary>
      <ul>{files.map((file,i)=><li key={i}>{friendlyFile(file.name)} · {formatStorageBytes(file.bytes??null)}</li>)}</ul>
      <small>The preview may omit nested files. Totals use the episode inventory.</small>
    </details>}
    {tree.status==="error" && <p>File preview unavailable. Refresh storage to check again.</p>}
    <p>Device folders and local copies are separate from Forge Cloud.</p>
  </>;
}

function describeEmptyWorkpieceListing(): string {
  return "This episode root is currently empty.";
}

function describeEmptyCanonicalRecordingListing(): string {
  return "No kept takes are visible for active episodes in this workspace yet.";
}

function buildListingSource(root: RootViewModel): { source: ListingSource | null; message: string } {
  if (root.canonicalKind === "local") {
    if (!root.canonicalVaultKey) {
      return {
        source: null,
        message: "Local listing unavailable. No local folder is configured for this root yet.",
      };
    }
    return {
      source: {
        kind: "local",
        label: "local target",
        badgeLabel: "local",
        vaultKey: root.canonicalVaultKey,
        hint: root.canonicalHint,
      },
      message: "",
    };
  }

  if (root.mirrorEnabled && root.mirrorVaultKey) {
    return {
      source: {
        kind: "mirror",
        label: "Local mirror target",
        badgeLabel: "local mirror",
        vaultKey: root.mirrorVaultKey,
        hint: root.mirrorHint,
      },
      message: "",
    };
  }

  return {
    source: null,
    message: "Cloud-backed folder. Local mirror is not currently connected, so local tree inspection is unavailable here.",
  };
}

function compareNodes(left: StorageTreeNode, right: StorageTreeNode): number {
  if (left.kind !== right.kind) return left.kind === "directory" ? -1 : 1;
  return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
}

async function listDirectoryTree(
  handle: FileSystemDirectoryHandle,
  basePath: string,
  depth: number,
): Promise<StorageTreeNode[]> {
  const nodes: StorageTreeNode[] = [];
  let count = 0;
  const entrySource = handle as FileSystemDirectoryHandle & {
    entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    values?: () => AsyncIterable<FileSystemHandle>;
  };
  const iterator =
    typeof entrySource.entries === "function"
      ? entrySource.entries()
      : typeof entrySource.values === "function"
      ? (async function* () {
          for await (const child of entrySource.values!()) {
            yield [child.name, child] as const;
          }
        })()
      : null;

  if (!iterator) return nodes;

  for await (const [name, child] of iterator) {
    count += 1;
    if (count > MAX_TREE_ITEMS_PER_DIRECTORY) {
      nodes.push({
        name: "+ more items",
        kind: "file",
        path: `${basePath}/__truncated__`,
        note: `Directory listing truncated after ${MAX_TREE_ITEMS_PER_DIRECTORY} entries.`,
      });
      break;
    }

    if(name===".emptyFolderPlaceholder") continue;
    const path = `${basePath}/${name}`;
    if (child.kind === "directory") {
      const node: StorageTreeNode = {
        name,
        kind: "directory",
        path,
      };
      if (depth < MAX_TREE_DEPTH) {
        node.children = await listDirectoryTree(child as FileSystemDirectoryHandle, path, depth + 1);
      } else {
        node.note = `Nested listing stops after depth ${MAX_TREE_DEPTH}.`;
      }
      nodes.push(node);
      continue;
    }

    nodes.push({
      name,
      kind: "file",
      path,
    });
  }

  nodes.sort(compareNodes);
  return nodes;
}

function readErrorMessage(error: unknown, fallback: string): string {
  void error;
  return fallback;
}

function buildCloudNodeNote(node: WorkspaceStorageTreeNode): string | undefined {


  const parts: string[] = [];
  const bytes = formatBytes(node.bytes);
  if (bytes) parts.push(`Size: ${bytes}`);
  if (node.updated_at) parts.push(`updated ${formatDateTime(node.updated_at)}`);
  return parts.length > 0 ? parts.join(" • ") : undefined;
}

function mapCloudNodes(nodes: WorkspaceStorageTreeNode[]): StorageTreeNode[] {
  return nodes.filter(node=>!/^\.|^\+ \d+ more items|\.json$/i.test(node.name)).map((node) => ({
    name: node.name,
    kind: node.kind,
    path: node.path,
    bytes: node.bytes ?? null,
    updated_at: node.updated_at ?? null,
    note: buildCloudNodeNote(node),
    children: node.children ? mapCloudNodes(node.children) : undefined,
  }));
}

type StorageUsageSummary = {
  fileCount: number;
  directoryCount: number;
  knownSizeFileCount: number;
  unknownSizeFileCount: number;
  totalBytes: number;
  largestFiles: Array<{
    path: string;
    name: string;
    bytes: number;
    updated_at: string | null;
  }>;
};

function buildStorageUsageSummary(nodes: StorageTreeNode[]): StorageUsageSummary {
  const stack = [...nodes];
  const fileRows: StorageUsageSummary["largestFiles"] = [];
  let fileCount = 0;
  let directoryCount = 0;
  let knownSizeFileCount = 0;
  let unknownSizeFileCount = 0;
  let totalBytes = 0;

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;
    if (node.kind === "directory") {
      directoryCount += 1;
      if (node.children?.length) {
        for (const child of node.children) stack.push(child);
      }
      continue;
    }

    fileCount += 1;
    const bytes = typeof node.bytes === "number" && Number.isFinite(node.bytes) && node.bytes >= 0
      ? node.bytes
      : null;
    if (bytes == null) {
      unknownSizeFileCount += 1;
      continue;
    }

    knownSizeFileCount += 1;
    totalBytes += bytes;
    fileRows.push({
      path: node.path,
      name: node.name,
      bytes,
      updated_at: node.updated_at ?? null,
    });
  }

  fileRows.sort((left, right) => right.bytes - left.bytes);
  return {
    fileCount,
    directoryCount,
    knownSizeFileCount,
    unknownSizeFileCount,
    totalBytes,
    largestFiles: fileRows.slice(0, 5),
  };
}

function friendlyFile(value:string){
  return value.split(/[\\/]/).pop()!.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|[0-9a-f]{32,}/gi,"Episode").replace(/_/g," ");
}

function StorageTree({ nodes, depth = 0 }: { nodes: StorageTreeNode[]; depth?: number }) {
  return (
    <ul className="tongs-storage__tree-list">
      {nodes.map((node) => {
        if (node.kind === "directory") {
          return (
            <li key={node.path} className="tongs-storage__tree-node">
              <details open={depth < 1}>
                <summary className="tongs-storage__tree-summary">
                  <span className="tongs-storage__tree-icon">Folder</span>
                  <span>{friendlyFile(node.name)}</span>
                </summary>
                {node.note ? <div className="tongs-storage__tree-note">{node.note}</div> : null}
                {node.children && node.children.length > 0 ? (
                  <StorageTree nodes={node.children} depth={depth + 1} />
                ) : (
                  <div className="tongs-storage__tree-empty">Empty folder</div>
                )}
              </details>
            </li>
          );
        }

        return (
          <li key={node.path} className="tongs-storage__tree-node tongs-storage__tree-node--file">
            <div className="tongs-storage__tree-entry">
              <span className="tongs-storage__tree-icon">File</span>
              <span>{friendlyFile(node.name)}</span>
            </div>
            {node.note ? <div className="tongs-storage__tree-note">{node.note}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}

function StorageListingPanel({
  title,
  treeState,
  emptyMessage,
  loadingPlaceholder,
  errorPlaceholder,
  unavailablePlaceholder,
  footnote,
  emptyAction,
}: StorageListingPanelProps) {
  const messageClass =
    treeState.status === "error"
      ? "tongs-storage__message tongs-storage__message--error"
      : "tongs-storage__message tongs-storage__message--subtle";

  const placeholder =
    treeState.status === "loading"
      ? loadingPlaceholder
      : treeState.status === "ready"
      ? emptyMessage
      : treeState.status === "error"
      ? errorPlaceholder
      : unavailablePlaceholder;
  const usageSummary = useMemo(() => {
    if (treeState.status !== "ready" || treeState.nodes.length === 0) return null;
    return buildStorageUsageSummary(treeState.nodes);
  }, [treeState.nodes, treeState.status]);

  return (
    <div className="tongs-storage__tree-panel">
      <div className="tongs-storage__tree-header">
        <h4 className="tongs-storage__tree-title">{title}</h4>
        <div className="tongs-storage__tree-source">
          {treeState.source ? (
            <>
              <span className="tongs-storage__badge tongs-storage__badge--source">
                {treeState.source.badgeLabel}
              </span>
              <span>
                {treeState.source.label}
                {treeState.source.hint ? ` • ${treeState.source.hint}` : ""}


              </span>
            </>
          ) : (
            "No readable source"
          )}
        </div>
      </div>

      {treeState.message ? <div className={messageClass}>{treeState.message}</div> : null}

      {usageSummary ? (
        <section className="tongs-storage__usage-summary">
          <div className="tongs-storage__usage-grid">
            <div className="tongs-storage__usage-card">
              <div className="tongs-storage__usage-label">Total size (known)</div>
              <div className="tongs-storage__usage-value">{formatBytes(usageSummary.totalBytes) ?? "0 B"}</div>
            </div>
            <div className="tongs-storage__usage-card">
              <div className="tongs-storage__usage-label">Files</div>
              <div className="tongs-storage__usage-value">
                {usageSummary.fileCount}
                {usageSummary.unknownSizeFileCount > 0
                  ? ` (${usageSummary.unknownSizeFileCount} without size metadata)`
                  : ""}
              </div>
            </div>
            <div className="tongs-storage__usage-card">
              <div className="tongs-storage__usage-label">Folders</div>
              <div className="tongs-storage__usage-value">{usageSummary.directoryCount}</div>
            </div>
          </div>
          {usageSummary.largestFiles.length > 0 ? (
            <div className="tongs-storage__largest-files">
              <h5 className="tongs-storage__largest-files-title">Largest Files</h5>
              <ul className="tongs-storage__largest-files-list">
                {usageSummary.largestFiles.map((row) => (
                  <li key={row.path} className="tongs-storage__largest-files-item">
                    <span className="tongs-storage__largest-files-name">{friendlyFile(row.name)}</span>
                    <span className="tongs-storage__largest-files-meta">
                      {formatBytes(row.bytes) ?? "Unknown"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {treeState.status === "ready" && treeState.nodes.length > 0 ? <StorageTree nodes={treeState.nodes} /> : null}

      {treeState.status !== "ready" || treeState.nodes.length === 0 ? (
        <div className="tongs-storage__tree-placeholder">{placeholder}</div>
      ) : null}
      {emptyAction && (treeState.status !== "ready" || treeState.nodes.length === 0) ? (
        <div className="tongs-storage__tree-action">{emptyAction}</div>
      ) : null}

      {footnote ? <div className="tongs-storage__tree-footnote">{footnote}</div> : null}
    </div>
  );
}

export default function TongsStorage() {
  const shell=useOutletContext<AppShellContext>();
  const workspace=shell.workspaces.find(row=>row.id===shell.workspaceId);
  if(!workspace || !shell.session || shell.workspaceAccessDeniedId) return <WorkspaceRequiredNotice toolName="Tongs Storage"/>;
  return <StorageView key={shell.session.user.id+workspace.id+workspace.role}/>;
}
function StorageView() {
  const shell = useOutletContext<AppShellContext>();
  const location = useLocation();
  const navigate = useNavigate();
  const routeContext = useMemo(() => parseForgeRouteContext(location.search), [location.search]);
  const workspaceId = shell?.workspaceId ?? null;
  const [workspaceEpisodes,setWorkspaceEpisodes]=useState<LibraryRow[]>([]);
  const [libraryState,setLibraryState]=useState<"loading"|"ready"|"error">("loading");
  const titles = useEpisodeOpen(shell.session!.user.id,()=>setLibraryState("error"));
  const archiveRequested = new URLSearchParams(location.search).get("archive")==="1";
  const selected=workspaceEpisodes.find(r=>r.id===routeContext.workpieceId && (!archiveRequested || r.archived_at));
  const workpieceId=selected?.id??null;
  const activeWorkspace = useMemo(
    () => shell?.workspaces?.find((workspace) => workspace.id === workspaceId) ?? null,
    [shell?.workspaces, workspaceId],
  );
  const workspaceRole = useMemo(
    () => normalizeWorkspaceRole(activeWorkspace?.role ?? null),
    [activeWorkspace?.role],
  );
  const { seeded, issues, reload, resolveMount } = useMountRegistry(workspaceId ?? "default", workspaceRole ? shell.session?.user.id : undefined);
  const layoutMode = useLayoutMode();
  const isMobile = layoutMode === "mobile";
  const [selectedRole, setSelectedRole] = useState<MountRole>(ALL_MOUNT_ROLES[0]);
  const [roleRootTreeState, setRoleRootTreeState] = useState<TreeState>({
    status: "idle",
    source: null,
    nodes: [],
    message: null,
  });
  const [workpieceTreeState, setWorkpieceTreeState] = useState<TreeState>({
    status: "idle",
    source: null,
    nodes: [],
    message: null,
  });
  const [canonicalRecordingsTreeState, setCanonicalRecordingsTreeState] = useState<TreeState>({
    status: "idle",
    source: null,
    nodes: [],
    message: null,
  });
  const applyWorkpieceTreeState = useCallback((nextState: TreeState) => {
    setWorkpieceTreeState(nextState);
  }, []);
  const applyRoleRootTreeState = useCallback((nextState: TreeState) => {
    setRoleRootTreeState(nextState);
  }, []);
  const applyCanonicalRecordingsTreeState = useCallback((nextState: TreeState) => {
    setCanonicalRecordingsTreeState(nextState);
  }, []);
  const [refreshNonce,setRefreshNonce]=useState(0);
  const roots = useMemo<RootViewModel[]>(() => {
    return ALL_MOUNT_ROLES.map((role) => {
      const policy = ROLE_POLICY_MAP.get(role);
      const rolePolicy = getMountRolePolicy(role);
      const resolved = resolveMount(role);
      const mirrorVaultKey = resolved.mirrorTarget?.vaultKey;
      return {
        role,
        label: role === "barstock" ? "Bar-Stock" : policy?.label ?? role,
        resolvedTargetType: resolved.canonicalTarget.target,
        eligibleTargets: rolePolicy.eligibleTargets,
        canonicalKind: resolved.canonicalTarget.type,
        canonicalVaultKey: resolved.canonicalTarget.vaultKey,
        canonicalHint: resolved.canonicalTarget.hint,
        mirrorEnabled: Boolean(resolved.mirrorTarget),
        mirrorPolicy: resolved.mirrorPolicy,
        mirrorVaultKey,
        mirrorHint: resolved.mirrorTarget?.hint,
        mirrorStatus: workspaceId ? loadLastMirrorStatus(workspaceId, role, mirrorVaultKey) : null,
      };
    });
  }, [resolveMount, workspaceId]);

  const selectedRoot = useMemo(
    () => roots.find((root) => root.role === selectedRole) ?? roots[0] ?? null,
    [roots, selectedRole],
  );

  useEffect(()=>{
    if(!workspaceId || !workspaceRole)return;
    let cancelled=false;
    void loadLibrary(workspaceId).then(rows=>{
      if(!cancelled){setWorkspaceEpisodes(rows);setLibraryState("ready");}
    },()=>{if(!cancelled){setWorkspaceEpisodes([]);setLibraryState("error");}});
    return ()=>{cancelled=true;};
  },[workspaceId, workspaceRole, refreshNonce]);

  useEffect(() => {
    if (!workpieceId) {
      queueMicrotask(() => {
        applyWorkpieceTreeState({
          status: "unavailable",
          source: null,
          nodes: [],
          message: routeContext.hasInvalidWorkpieceId
            ? "Select an episode from the library."
            : "Select an episode from the library.",
        });
      });
      return;
    }

    const workpieceSource: ListingSource = {
      kind: "cloud_workpiece",
      label: "episode cloud target",
      badgeLabel: "episode",
    };

    let cancelled = false;
    queueMicrotask(() => {
      applyWorkpieceTreeState({
        status: "loading",
        source: workpieceSource,
        nodes: [],
        message: "Loading episode listing...",
      });
    });

    void (async () => {
      try {
        const data = await tongsApiRequest<{ listing: WorkpieceStorageListing }>(
          `/tongs/workpieces/${encodeURIComponent(workpieceId)}/storage`,
        );
        if (cancelled) return;

        if(data.listing.source.workpiece_id!==workpieceId || data.listing.source.workspace_id!==workspaceId) throw Error();
        const source: ListingSource = {
          kind: "cloud_workpiece",
          episode: workpieceId,
          label: "episode cloud target",
          badgeLabel: "episode",
          bucket: data.listing.source.bucket,
          rootPath: data.listing.source.root_path,
        };
        const nodes = mapCloudNodes(data.listing.nodes);
        applyWorkpieceTreeState({
          status: "ready",
          source,
          nodes,
          message: nodes.length === 0 ? describeEmptyWorkpieceListing() : null,
        });
      } catch (error: unknown) {
        if (cancelled) return;
        applyWorkpieceTreeState({
          status: "error",
          source: workpieceSource,
          nodes: [],
          message: readErrorMessage(error, "episode listing could not be loaded for this episode."),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyWorkpieceTreeState, routeContext.hasInvalidWorkpieceId, workspaceId, workpieceId, refreshNonce]);

  useEffect(() => {
    if (!selectedRoot) {
      queueMicrotask(() => {
        applyRoleRootTreeState({
          status: "unavailable",
          source: null,
          nodes: [],
          message: "Workspace folder unavailable.",
        });
      });
      return;
    }

    if (selectedRoot.resolvedTargetType === "tongs_cloud") {
      if (!workspaceId) {
        queueMicrotask(() => {
          applyRoleRootTreeState({
            status: "unavailable",
            source: null,
            nodes: [],
            message: "Workspace context is required to inspect workspace folders.",
          });
        });
        return;
      }

      const cloudSource: ListingSource = {
        kind: "cloud_role_root",
        label: "Workspace folder cloud target",
        badgeLabel: "workspace folder",
      };

      let cancelled = false;
      queueMicrotask(() => {
        applyRoleRootTreeState({
          status: "loading",
          source: cloudSource,
          nodes: [],
          message: "Loading workspace folder listing...",
        });
      });

      void (async () => {
        try {
          const data = await tongsApiRequest<{ listing: WorkspaceStorageListing }>(
            `/tongs/workspaces/${encodeURIComponent(workspaceId)}/storage/${encodeURIComponent(selectedRoot.role)}`,
          );
          if (cancelled) return;

          const source: ListingSource = {
            kind: "cloud_role_root",
            label: "Workspace folder cloud target",
            badgeLabel: "workspace folder",
            bucket: data.listing.source.bucket,
            rootPath: data.listing.source.root_path,
          };
          const nodes = mapCloudNodes(data.listing.nodes);
          applyRoleRootTreeState({
            status: "ready",
            source,
            nodes,
            message: nodes.length === 0 ? describeEmptyRoleRootListing(selectedRoot, source) : null,
          });
        } catch (error: unknown) {
          if (cancelled) return;
          applyRoleRootTreeState({
            status: "error",
            source: cloudSource,
            nodes: [],
            message: readErrorMessage(error, "Workspace folder listing could not be loaded for this root."),
          });
        }
      })();

      return () => {
        cancelled = true;
      };
    }

    const listing = buildListingSource(selectedRoot);
    if (!listing.source) {
      queueMicrotask(() => {
        applyRoleRootTreeState({
          status: "unavailable",
          source: null,
          nodes: [],
          message: listing.message,
        });
      });
      return;
    }

    const source = listing.source;
    if (!source.vaultKey) {
      queueMicrotask(() => {
        applyRoleRootTreeState({
          status: "unavailable",
          source,
          nodes: [],
          message: "Local listing is unavailable because this folder is disconnected.",
        });
      });
      return;
    }
    const sourceVaultKey = source.vaultKey;

    let cancelled = false;
    queueMicrotask(() => {
      applyRoleRootTreeState({
        status: "loading",
        source,
        nodes: [],
        message: "Loading read-only listing...",
      });
    });

    void (async () => {
      try {
        if (cancelled || !workspaceId || !shell.session) return;
        const scope = await authorizedScope(workspaceId, undefined, shell.session.user.id);
        const handle = await resolveFolder(scope, selectedRoot.role, sourceVaultKey);
        if (!handle) {
          if (!cancelled) {
            applyRoleRootTreeState({
              status: "unavailable",
              source,
              nodes: [],
              message:
                "Reconnect this device folder to inspect its files.",
            });
          }
          return;
        }

        if (cancelled) return;
        const nodes = await listDirectoryTree(handle, selectedRoot.role, 0);
        await confirmFolder(scope, selectedRoot.role, sourceVaultKey);
        if (cancelled) return;
        applyRoleRootTreeState({
          status: "ready",
          source,
          nodes,
          message: nodes.length === 0 ? describeEmptyRoleRootListing(selectedRoot, source) : null,
        });
      } catch (error: unknown) {
        if (cancelled) return;
        applyRoleRootTreeState({
          status: "error",
          source,
          nodes: [],
          message: readErrorMessage(
            error,
            "The browser does not currently have permission to inspect this local folder handle.",
          ),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyRoleRootTreeState, selectedRoot, workspaceId, refreshNonce, shell.session]);

  useEffect(() => {
    if (!workspaceId || selectedRoot?.role !== "recordings") {
      queueMicrotask(() => {
        applyCanonicalRecordingsTreeState({
          status: "unavailable",
          source: null,
          nodes: [],
          message: "Select the Recordings folder to inspect kept takes across episodes.",
        });
      });
      return;
    }

    const canonicalRecordingSource: ListingSource = {
      kind: "cloud_workpiece_recordings",
      label: "kept takes from episode storage",
      badgeLabel: "kept takes",
    };

    let cancelled = false;
    queueMicrotask(() => {
      applyCanonicalRecordingsTreeState({
        status: "loading",
        source: canonicalRecordingSource,
        nodes: [],
        message: "Loading recording inventory...",
      });
    });

    void (async () => {
      try {
        const data = await tongsApiRequest<{ listing: WorkspaceCanonicalRecordingListing }>(
          `/tongs/workspaces/${encodeURIComponent(workspaceId)}/canonical-recordings`,
        );
        if (cancelled) return;

        const source: ListingSource = {
          kind: "cloud_workpiece_recordings",
          label: "kept takes from episode storage",
          badgeLabel: "kept takes",
          bucket: data.listing.source.bucket,
          rootPath: data.listing.source.root_path,
        };
        const nodes = mapCloudNodes(data.listing.nodes);
        applyCanonicalRecordingsTreeState({
          status: "ready",
          source,
          nodes,
          message: nodes.length === 0 ? describeEmptyCanonicalRecordingListing() : null,
        });
      } catch (error: unknown) {
        if (cancelled) return;
        applyCanonicalRecordingsTreeState({
          status: "error",
          source: canonicalRecordingSource,
          nodes: [],
          message: readErrorMessage(
            error,
            "The recording list could not be loaded for this workspace.",
          ),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyCanonicalRecordingsTreeState, selectedRoot?.role, workspaceId, refreshNonce]);

  if (!workspaceId) {
    return <WorkspaceRequiredNotice toolName="Tongs Storage" />;
  }

  if (!selectedRoot) {
    return (
      <section className="tongs-storage">
        <div className="tongs-storage__panel">
          <div className="tongs-storage__message tongs-storage__message--error">
            Storage roles are unavailable for this workspace.
          </div>
        </div>
      </section>
    );
  }

  const diagnostics = issues
    ? "Check your device folder settings."
    : seeded
    ? "Using default storage. Choose device folders to keep local copies."
    : null;

  function inspect(id:string|null) {
    const params=new URLSearchParams(location.search);
    params.delete("archive");
    navigate(buildForgeRouteHref(location.pathname,{search:params.toString(),workspaceId,workpieceId:id}));
    if(id) requestAnimationFrame(()=>document.getElementById("episode-inspection")?.focus());
  }
  return (
    <section className={`tongs-storage${isMobile ? " tongs-storage--mobile" : ""}`}>
      <header className="tongs-storage__header">
        <div className="tongs-storage__title-wrap">
          <h2 className="tongs-storage__title">Tongs · Library &amp; storage</h2>
          <p className="tongs-storage__subtitle">
            Browse saved episodes, kept recordings and workspace folders. Check capacity under Settings → Billing &amp; Usage.
          </p>
        </div>
        <div className="tongs-storage__header-actions">
          <div className="tongs-storage__workspace-pill">
            <span className="tongs-storage__workspace-name">{activeWorkspace?.name ?? "Workspace"}</span>
            <span className="tongs-storage__workspace-role">Role: {workspaceRoleLabel(workspaceRole)}</span>
          </div>
          <button type="button" onClick={()=>{reload();setRefreshNonce(n=>n+1);}}>Refresh storage</button>
          <Link className="tongs-storage__action-link" to={buildForgeRouteHref("/app/settings/storage",{workspaceId,workpieceId})}>Device folder settings</Link>
        </div>
      </header>
      {diagnostics && <p>{diagnostics}</p>}
      {titles.message && <p role="alert">{titles.message}</p>}
      {libraryState==="loading"?<p role="status">Checking episode library…</p>:libraryState==="error"?<p role="alert">Could not verify the library. Refresh storage to check access again.</p>:
        <EpisodeLibrary rows={workspaceEpisodes} workspace={workspaceId} user={shell.session!.user.id} title={activeWorkspace?.name||"Current workspace"}
          openTitle={row=>{if(activeWorkspace) void titles.open(activeWorkspace,row,episodeDestination(row));}}
          canDelete={workspaceRole==="owner" || workspaceRole==="editor"} focusArchive={archiveRequested}
          editable={!!workspaceRole && workspaceRole!=="viewer"} selected={workpieceId} inspect={inspect} refresh={()=>setRefreshNonce(n=>n+1)}/>}
      {libraryState==="ready" && (routeContext.hasInvalidWorkpieceId || (routeContext.workpieceId && !selected)) &&
        <p role="alert">Episode unavailable or moved. Refresh the library to check its current status.</p>}
      {libraryState==="ready" && selected && <section className="tongs-storage__panel" id="episode-inspection" tabIndex={-1}>
        <h3>{selected.label || "Untitled episode"} · Episode files</h3>
        {selectedSource(selected) && <DownloadRecordingButton workspaceId={workspaceId} workpieceId={selected.id}/>}
        <EpisodeUsage row={selected} tree={workpieceTreeState}/>
        {!selected.archived_at && workspaceRole && workspaceRole!=="viewer" &&
          (selectedSource(selected)||savedSource(selected)) && <Link to={buildForgeRouteHref("/app/hammer",{workspaceId,workpieceId})}>Review retained takes</Link>}
      </section>}
      <details className="tongs-storage__panel"><summary>Manage device folders</summary>
        <SettingsStorage onSaved={reload}/>
      </details>
      <section className="tongs-storage__panel">
        <div className="tongs-storage__panel-header">
          <div>
            <h3 className="tongs-storage__panel-title">Workspace folders</h3>
            <p className="tongs-storage__panel-subtitle">
              Browse Forge Cloud and connected folders by purpose.
            </p>
          </div>
        </div>

        <div className="tongs-storage__layout">
          <section className="tongs-storage__panel tongs-storage__panel--roots">
            <div className="tongs-storage__panel-header">
              <h4 className="tongs-storage__panel-title">Folder purpose</h4>
              <span className="tongs-storage__panel-subtitle">Browse by purpose</span>
            </div>
            <div className="tongs-storage__roots-list" aria-label="Workspace library folders">
              {roots.map((root) => {
                const isActive = root.role === selectedRoot.role;
                return (
                  <button
                    key={root.role}
                    type="button"
                    className={`tongs-storage__root-button${isActive ? " tongs-storage__root-button--active" : ""}`}
                    onClick={() => setSelectedRole(root.role)}
                  >
                    <div className="tongs-storage__root-title-row">
                      <span className="tongs-storage__root-title">{root.label}</span>
                      <span className="tongs-storage__root-target">{storageLabel(root.resolvedTargetType)}</span>
                    </div>
                    <div className="tongs-storage__root-meta-row">
                      <span className="tongs-storage__root-meta">{root.eligibleTargets.map(storageLabel).join(" / ")}</span>
                      <span className="tongs-storage__root-meta">
                        {root.mirrorEnabled ? "Mirror on" : "Mirror off"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="tongs-storage__panel tongs-storage__panel--detail">
            <div className="tongs-storage__panel-header">
              <div>
                <h4 className="tongs-storage__panel-title">{selectedRoot.label}</h4>
                <p className="tongs-storage__panel-subtitle">
                  {selectedRoot.role === "recordings"
                    ? "Kept takes appear above the workspace folder listing."
                    : storageLabel(selectedRoot.resolvedTargetType)}
                </p>
              </div>
            </div>

            <div className="tongs-storage__detail-groups">
              <section className="tongs-storage__detail-group">
                <h5 className="tongs-storage__detail-group-title">Storage</h5>
                <div className="tongs-storage__meta-grid">
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Purpose</div>
                    <div className="tongs-storage__meta-value">{selectedRoot.label}</div>
                  </div>
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Save location</div>
                    <div className="tongs-storage__meta-value">{storageLabel(selectedRoot.resolvedTargetType)}</div>
                  </div>
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Supported locations</div>
                    <div className="tongs-storage__meta-value">{selectedRoot.eligibleTargets.map(storageLabel).join(", ")}</div>
                  </div>
                </div>
              </section>
              <section className="tongs-storage__detail-group">
                <h5 className="tongs-storage__detail-group-title">Local copies</h5>
                <div className="tongs-storage__meta-grid">
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Availability</div>
                    <div className="tongs-storage__meta-value">Depends on folder access and workspace permissions</div>
                  </div>
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Mirror status</div>
                    <div className="tongs-storage__meta-value">{summarizeMirrorStatus(selectedRoot)}</div>
                  </div>
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Primary folder name</div>
                    <div className="tongs-storage__meta-value">{selectedRoot.canonicalHint ?? "Not available"}</div>
                  </div>
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Copy folder name</div>
                    <div className="tongs-storage__meta-value">{selectedRoot.mirrorHint ?? "Not available"}</div>
                  </div>
                </div>
              </section>
              <section className="tongs-storage__detail-group">
                <h5 className="tongs-storage__detail-group-title">Folder connections</h5>
                <div className="tongs-storage__meta-grid">
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Primary folder</div>
                    <div className="tongs-storage__meta-value">{selectedRoot.canonicalVaultKey ? "Configured" : "Not available"}</div>
                  </div>
                  <div className="tongs-storage__meta-card">
                    <div className="tongs-storage__meta-label">Mirror folder</div>
                    <div className="tongs-storage__meta-value">{selectedRoot.mirrorVaultKey ? "Configured" : "Not available"}</div>
                  </div>
                </div>
              </section>
            </div>

            {selectedRoot.role === "recordings" ? (
              <>
              {workspaceEpisodes.filter((episode) => episode.canonical_recording).map((episode) => (
                <div key={episode.id} className="tongs-storage__tree-panel">
                  <h4>{episode.label || "Untitled episode"}</h4>
                  <DownloadRecordingButton key={`${workspaceId}:${episode.id}`} workspaceId={workspaceId!} workpieceId={episode.id} />
                </div>
              ))}
              <StorageListingPanel
                title="Kept episode recordings"
                treeState={canonicalRecordingsTreeState}
                emptyMessage={describeEmptyCanonicalRecordingListing()}
                loadingPlaceholder="Loading kept-take inventory..."
                errorPlaceholder="recording inventory could not be loaded for this workspace."
                unavailablePlaceholder="Open Recordings to see kept takes."
                footnote="Kept takes are saved with each episode. Device copies are listed separately."
              />
              </>
            ) : null}

            <StorageListingPanel
              title={selectedRoot.role === "recordings" ? "Workspace files" : "Contents"}
              treeState={roleRootTreeState}
              emptyMessage={describeEmptyRoleRootListing(selectedRoot, roleRootTreeState.source)}
              loadingPlaceholder="Loading workspace folder tree..."
              errorPlaceholder={
                selectedRoot.resolvedTargetType === "tongs_cloud"
                  ? "Workspace folder listing could not be loaded for this root."
                  : "Read-only local inspection could not be resolved from the current folder handle state."
              }
              unavailablePlaceholder={
                selectedRoot.resolvedTargetType === "tongs_cloud"
                  ? "Cloud-backed folder. Local inspection is not currently available."
                  : "Listing is unavailable for the current local target in this workspace context."
              }
              footnote={READ_ONLY_FOOTNOTE}
            />
          </section>
        </div>
      </section>
    </section>
  );
}
