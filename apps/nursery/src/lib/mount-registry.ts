import {
  buildDefaultRegistry,
  normalizeRegistry,
  resolveMount as resolveMountFromRegistry,
  validateRegistry,
} from "@forge/tongs";
import type { MountRegistryEntry, MountRole, MountTargetType, ResolvedMount, WorkspaceMountRegistry } from "@forge/tongs";

import { authorizedScope, folderScope, readDeviceRegistry, registryKey, validBinding } from "@forge/shared/device-folders";

export type LoadResult =
  | { ok: true; registry: WorkspaceMountRegistry; seeded: boolean; issues: null }
  | { ok: false; registry: WorkspaceMountRegistry; seeded: boolean; issues: unknown };

export function loadMountRegistry(workspaceId = "default", userId = ""): LoadResult {
  const fallback = buildDefaultRegistry(workspaceId);
  try {
    const scope = folderScope(userId, workspaceId);
    const raw = scope && readDeviceRegistry(scope);
    if (!raw) return { ok: true, registry: fallback, seeded: true, issues: null };
    const registry = normalizeRegistry(raw, workspaceId);
    const result = validateRegistry(registry);
    if (!result.ok) throw new Error("Verify local device folders.");
    return { ok: true, registry, seeded: false, issues: null };
  } catch (issues) {
    return { ok: false, registry: fallback, seeded: false, issues };
  }
}

export function getMount(
  registry: WorkspaceMountRegistry | null | undefined,
  role: MountRole,
): MountRegistryEntry {
  const entry = registry?.mounts.find((mount) => mount.role === role);
  return entry ?? { role, target: "local" };
}

export function getMountTarget(role: MountRole): MountTargetType {
  const { registry } = loadMountRegistry("default");
  return resolveMount(registry, role).canonicalTarget.target;
}

export function getMountMeta(role: MountRole): Record<string, unknown> | undefined {
  const { registry } = loadMountRegistry("default");
  return getMount(registry, role).meta;
}

export function resolveMount(
  registry: WorkspaceMountRegistry | null | undefined,
  role: MountRole,
): ResolvedMount {
  return resolveMountFromRegistry(registry, role);
}

export function folderVersion(workspace: string, user: string) {
  const scope = folderScope(user, workspace);
  return scope ? localStorage.getItem(registryKey(scope)) : null;
}

async function commitSelection(key: string, expected: string | null, next: string | null) {
  const commit = () => {
    if (localStorage.getItem(key) !== expected) throw new Error("Folder settings changed in another tab. Reload before editing.");
    if (next === null) localStorage.removeItem(key);
    else localStorage.setItem(key, next);
  };
  if (navigator.locks) await navigator.locks.request(key, commit);
  else commit();
}

export async function saveMountRegistry(registry: WorkspaceMountRegistry, userId: string, expected: string | null) {
  try {
    const scope = await authorizedScope(registry.workspaceId, undefined, userId, true);
    const normalized = normalizeRegistry(registry, scope.workspaceId);
    const v = validateRegistry(normalized);
    if (!v.ok) throw new Error("Invalid folder configuration");
    for (const mount of normalized.mounts) {
      for (const side of ["local", "mirror"] as const) {
        const key = mount[side]?.vaultKey;
        if (key && !validBinding(scope, mount.role, side, key)) throw new Error("Choose this folder again.");
      }
    }
    const version = JSON.stringify(normalized);
    await commitSelection(registryKey(scope), expected, version);
    return { ok: true, version } as const;
  } catch (error) {
    return { ok: false, error } as const;
  }
}

export async function clearMountRegistry(workspaceId: string, userId: string, expected: string | null) {
  const scope = await authorizedScope(workspaceId, undefined, userId, true);
  await commitSelection(registryKey(scope), expected, null);
}
