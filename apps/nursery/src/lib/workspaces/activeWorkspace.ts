// Navigation preference only. Access always comes from listMyWorkspaces.
const ACTIVE_WORKSPACE_KEY = "forge_workspace_id_v1";
const LEGACY_BARSTOCK_WORKSPACE_KEY = "barstock_workspace_id";

export function loadActiveWorkspaceId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_WORKSPACE_KEY)
      ?? localStorage.getItem(LEGACY_BARSTOCK_WORKSPACE_KEY);
  } catch {
    return null;
  }
}

export function saveActiveWorkspaceId(id: string | null) {
  try {
    for (const key of [ACTIVE_WORKSPACE_KEY, LEGACY_BARSTOCK_WORKSPACE_KEY]) {
      if (id) localStorage.setItem(key, id);
      else localStorage.removeItem(key);
    }
  } catch {
    // The workspace in the route remains usable with browser storage disabled.
  }
}
