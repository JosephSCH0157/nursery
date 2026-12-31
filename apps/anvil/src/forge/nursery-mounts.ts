import { authorizedScope, selectedFolder, resolveFolder, currentFolderWorkspace } from "@forge/shared/device-folders";
import { supabase } from "./supabaseClient";
type ManagedRole = "scripts" | "recordings";

export type NurseryManagedDirectory = {
  managed: boolean;
  scope?: import("@forge/shared/device-folders").FolderScope;
  localPersistenceExpected: boolean;
  role: ManagedRole;
  workspaceId: string | null;
  vaultKey?: string;
  hint?: string;
  handle: FileSystemDirectoryHandle | null;
};

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function getForgeHubOrigin(): string {
  try {
    const w = window as any;
    const fromEnv = readString(w.FORGE_HUB_ORIGIN);
    if (fromEnv) return fromEnv;
    const fromForgeConfig = readString(w.__forgeAppOrigin);
    if (fromForgeConfig) return fromForgeConfig;
  } catch {
    // ignore
  }
  return "";
}

export function getNurseryStorageSettingsUrl(): string {
  const origin = getForgeHubOrigin();
  if (!origin) return "/app/settings/storage";
  try {
    return new URL("/app/settings/storage", origin).toString();
  } catch {
    return "/app/settings/storage";
  }
}

export async function getNurseryManagedDirectory(role: ManagedRole): Promise<NurseryManagedDirectory> {
  const unavailable = { role, managed: true, localPersistenceExpected: false, workspaceId: null, handle: null };
  try {
    const workspaceId = currentFolderWorkspace();
    if (!workspaceId) {
      const standalone = !localStorage.getItem("forge_mount_registry_v2")
        && !localStorage.getItem("forge_workspace_id_v1") && !localStorage.getItem("barstock_workspace_id")
        && !localStorage.getItem("forge-auth") && !location.search;
      return { ...unavailable, managed: !standalone };
    }
    if (!localStorage.getItem("forge_folder_device_v1")) return { ...unavailable, workspaceId };
    const scope = await authorizedScope(workspaceId, supabase);
    const folder = selectedFolder(scope, role);
    if (!folder) return { ...unavailable, workspaceId };
    const handle = await resolveFolder(scope, role, folder.key, supabase).catch(() => null);
    return { role, scope, managed: true, localPersistenceExpected: true, workspaceId,
      vaultKey: folder.key, hint: folder.hint, handle };
  } catch {
    return { ...unavailable, localPersistenceExpected: true };
  }
}
