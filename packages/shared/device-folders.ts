// Device-only preferences. A stored scope is a selector, never proof of access.
export type FolderScope = { userId: string; workspaceId: string; device: string };
type FolderSide = "local" | "mirror";
type FolderRef = { vaultKey?: string; hint?: string; enabled?: boolean };
type Entry = { role: string; target: string; local?: FolderRef; mirror?: FolderRef };
type Registry = { workspaceId: string; mounts: Entry[] };
type Client = {
  auth: { getUser(): Promise<{ data: { user: { id: string } | null }; error: unknown }> };
  schema(name: string): { rpc(name: string): PromiseLike<{ data: unknown; error: unknown }> };
};
const DEVICE = "forge_folder_device_v1";
export const REGISTRY = "forge_mount_registry_v3:";
export function currentFolderWorkspace() {
  const query = new URLSearchParams(location.search);
  const ids = [...query.getAll("workspace_id"), ...query.getAll("workspaceId"), ...query.getAll("workspace"),
    localStorage.getItem("forge_workspace_id_v1"), localStorage.getItem("barstock_workspace_id")].filter(Boolean);
  return ids.length && ids.every(id => id === ids[0]) ? ids[0] : null;
}
export function folderScope(userId: string, workspaceId: string, create = false): FolderScope | null {
  try {
    if (!userId || !workspaceId || workspaceId === "default") return null;
    let device = localStorage.getItem(DEVICE);
    if (!device && create) {
      device = crypto.randomUUID();
      localStorage.setItem(DEVICE, device);
    }
    return device && [device, userId, workspaceId].every(id => /^[\w-]+$/.test(id))
      ? { userId, workspaceId, device } : null;
  } catch { return null; }
}
export function registryKey(scope: FolderScope) {
  return REGISTRY + [scope.device, scope.userId, scope.workspaceId].join(":");
}
export function folderPrefix(scope: FolderScope, role: string, side: FolderSide) {
  return registryKey(scope) + ":" + role + ":" + side + ":";
}
export function validBinding(scope: FolderScope, role: string, side: FolderSide, key: string) {
  const prefix = folderPrefix(scope, role, side);
  return key.startsWith(prefix) && /^[\w-]+$/.test(key.slice(prefix.length));
}
export function readDeviceRegistry(scope: FolderScope): Registry | null {
  const raw = localStorage.getItem(registryKey(scope));
  if (!raw) return null;
  const record = JSON.parse(raw) as Registry;
  if (record.workspaceId !== scope.workspaceId || !Array.isArray(record.mounts)
    || new Set(record.mounts.map(m => m.role)).size !== record.mounts.length
    || record.mounts.some(m => (["local", "mirror"] as const).some(side => {
      const key = m[side]?.vaultKey;
      return key !== undefined && (typeof key !== "string" || !validBinding(scope, m.role, side, key));
    }))) throw new Error("Verify device folders for this workspace.");
  return record;
}
export function selectedFolder(scope: FolderScope, role: string) {
  const entry = readDeviceRegistry(scope)?.mounts.find(m => m.role === role);
  if (!entry) return null;
  const side = entry.target === "local" ? "local" : entry.target === "tongs_cloud" && entry.mirror?.enabled ? "mirror" : null;
  if (!side || !entry[side]?.vaultKey) return null;
  return { side, key: entry[side].vaultKey, hint: entry[side].hint };
}
function clientFor(runtime?: unknown) {
  return (runtime ?? (globalThis as { __forge_supabase_client__?: unknown }).__forge_supabase_client__) as Client;
}
export async function authorizedScope(workspaceId: string, runtime?: unknown, expectedUser?: string, create = false) {
  const client = clientFor(runtime);
  const identity = await client.auth.getUser();
  const userId = identity.data.user?.id;
  if (identity.error || !userId || (expectedUser && expectedUser !== userId) || workspaceId !== currentFolderWorkspace()) {
    throw new Error("Sign in and verify the active workspace first.");
  }
  const result = await client.schema("tongs").rpc("list_my_workspace_access");
  const again = await client.auth.getUser();
  if (result.error || !Array.isArray(result.data) || !result.data.some(row => row.workspace_id === workspaceId)
    || again.error || again.data.user?.id !== userId || currentFolderWorkspace() !== workspaceId) {
    throw new Error("Workspace access changed. Reopen your device settings.");
  }
  const scope = folderScope(userId, workspaceId, create);
  if (!scope) throw new Error("No device folders configured.");
  return scope;
}
export async function confirmFolder(scope: FolderScope, role: string, key: string, runtime?: unknown) {
  const current = await authorizedScope(scope.workspaceId, runtime, scope.userId);
  if (current.device !== scope.device || selectedFolder(current, role)?.key !== key) {
    throw new Error("Device folder changed. Select it again.");
  }
}

const DB_NAME = "forge_handle_vault";
const STORE_NAME = "handles";
const DB_VERSION = 1;

type VaultRecord = {
  key: string;
  handle: FileSystemDirectoryHandle;
  hint?: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}


export async function storeFolder(scope: FolderScope, role: string, side: FolderSide, handle: FileSystemDirectoryHandle) {
  const checked = await authorizedScope(scope.workspaceId, undefined, scope.userId, true);
  if (checked.device !== scope.device) throw new Error("Device changed.");
  // Selecting a replacement must never overwrite a still-active or legacy handle.
  const key = folderPrefix(scope, role, side) + crypto.randomUUID();
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).add({ key, handle, hint: handle.name } satisfies VaultRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
    return key;
  } finally { db.close(); }
}

export async function resolveFolder(scope: FolderScope, role: string, key: string, runtime?: unknown) {
  await confirmFolder(scope, role, key, runtime);
  const db = await openDb();
  try {
    if (selectedFolder(scope, role)?.key !== key || scope.workspaceId !== currentFolderWorkspace()) return null;
    const record = await new Promise<VaultRecord | undefined>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result as VaultRecord | undefined);
      request.onerror = () => reject(request.error);
    });
    if (!record || record.key !== key) return null;
    await confirmFolder(scope, role, key, runtime);
    return record.handle;
  } finally { db.close?.(); }
}
