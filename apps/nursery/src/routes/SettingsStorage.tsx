import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import type {
  MirrorPolicy,
  MountRegistryEntry,
  MountRole,
  MountTargetType,
  WorkspaceMountRegistry,
} from "@forge/tongs";
import {
  DEFAULT_MIRROR_POLICY,
  MOUNT_ROLE_POLICY,
  getDefaultMountTarget,
  getMountRolePolicy,
  resolveMount,
} from "@forge/tongs";
import { folderVersion, clearMountRegistry, loadMountRegistry, saveMountRegistry } from "../lib/mount-registry";
import { authorizedScope, resolveFolder, confirmFolder, folderScope, storeFolder } from "@forge/shared/device-folders";
import { useUnsavedChanges } from "../hooks/useUnsavedChanges";
import { isAutoMirrorEnabled, loadLastMirrorStatus, mirrorRoleSnapshot, setAutoMirrorEnabled } from "../lib/mirror";
import type { AppShellContext } from "./AppShell";
import "./SettingsStorage.css";

type PickerWindow = Window & {
  showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
};

function toFriendly(value: unknown) {
  if(value instanceof DOMException && value.name==="AbortError") return "Folder selection canceled.";
  return "Check folder access and reload saved preferences.";
}

function formatMirrorTime(iso?: string): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return d.toLocaleString();
}

function defaultTargetForRole(role: MountRole): MountTargetType {
  return getDefaultMountTarget(role);
}

function buildMirrorConfig(
  enabled: boolean,
  policy: MirrorPolicy,
  vaultKey?: string,
  hint?: string,
) {
  const mirror = { enabled, policy } as { enabled: boolean; policy: MirrorPolicy; vaultKey?: string; hint?: string };
  if (typeof vaultKey === "string" && vaultKey.length > 0) mirror.vaultKey = vaultKey;
  if (typeof hint === "string" && hint.length > 0) mirror.hint = hint;
  return mirror;
}

export default function SettingsStorage({onSaved}:{onSaved?:()=>void}={}) {
  const shell = useOutletContext<AppShellContext>();
  const session = shell?.session ?? null;
  const workspace = shell.workspaces.find(item => item.id === shell.workspaceId);
  if (!session || !workspace || shell.workspaceAccessDeniedId) return <p>Sign in and select an authorized workspace to configure folders.</p>;
  return <DeviceFolders onSaved={onSaved} key={session.user.id + workspace.id} userId={session.user.id} preferredWorkspaceId={workspace.id} name={workspace.name} />;
}

function DeviceFolders({ userId, preferredWorkspaceId, name, onSaved }: { onSaved?:()=>void; userId: string; preferredWorkspaceId: string; name: string }) {

  const initialState = useMemo(() => {
    const res = loadMountRegistry(preferredWorkspaceId, userId);
    let statusMessage = "Device folders loaded.";
    if (!res.ok) {
      statusMessage = `Check your device folders.  ${toFriendly(res.issues)}`;
    } else if (res.seeded) {
      statusMessage = "No device folders selected yet.";
    }
    return { registry: res.registry, status: statusMessage };
  }, [preferredWorkspaceId, userId]);

  const [version, setVersion] = useState(() => folderVersion(preferredWorkspaceId, userId));
  const [registry, setRegistry] = useState<WorkspaceMountRegistry | null>(initialState.registry);
  const [status, setStatus] = useState<string | null>(initialState.status);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [mirroringRole, setMirroringRole] = useState<MountRole | null>(null);

  const activeWorkspaceId = preferredWorkspaceId;
  useUnsavedChanges(hasChanges || isSaving || !!mirroringRole);

  const updateRegistryEntry = (role: MountRole, updater: (entry: MountRegistryEntry) => MountRegistryEntry) => {
    setRegistry((prev) => {
      if (!prev) return prev;
      const existing = prev.mounts.find((entry) => entry.role === role);
      const base: MountRegistryEntry = existing ?? { role, target: defaultTargetForRole(role) };
      const nextEntry = updater(base);
      const mounts = existing
        ? prev.mounts.map((entry) => (entry.role === role ? nextEntry : entry))
        : [...prev.mounts, nextEntry];
      return {
        ...prev,
        workspaceId: activeWorkspaceId ?? prev.workspaceId,
        mounts,
        updatedAtIso: new Date().toISOString(),
      };
    });
    setHasChanges(true);
  };

  const pickDirectory = async () => {
    const picker = (window as PickerWindow).showDirectoryPicker;
    if (!picker) {
      setStatus("Local folder picker is not supported in this browser.");
      return null;
    }

    try {
      return await picker();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return null;
      setStatus(`Folder pick failed: ${toFriendly(err)}`);
      return null;
    }
  };

  const setLocalFolder = async (role: MountRole) => {
    if (!registry) return;
    const handle = await pickDirectory();
    if (!handle) return;

    const workspaceId = activeWorkspaceId ?? registry.workspaceId;
    let vaultKey: string;
    try {
      const scope = folderScope(userId, workspaceId, true);
      if (!scope) throw new Error("Device storage unavailable");
      vaultKey = await storeFolder(scope, role, "local", handle);
    } catch (err) {
      setStatus(`Failed to store local handle: ${toFriendly(err)}`);
      return;
    }

    updateRegistryEntry(role, (entry) => ({
      ...entry,
      target: "local",
      local: { vaultKey, hint: handle.name },
      mirror: undefined,
    }));
    setStatus(`Local folder set for ${role}.`);
  };

  const clearLocalFolder = (role: MountRole) => {
    updateRegistryEntry(role, (entry) => ({
      ...entry,
      target: "local",
      local: undefined,
      mirror: undefined,
    }));
    setStatus(`Local folder cleared for ${role}.`);
  };

  const toggleMirror = (role: MountRole, enabled: boolean) => {
    updateRegistryEntry(role, (entry) => {
      const mirror = entry.mirror ?? { enabled: false, policy: DEFAULT_MIRROR_POLICY };
      return {
        ...entry,
        target: "tongs_cloud",
        mirror: buildMirrorConfig(
          enabled,
          mirror.policy ?? DEFAULT_MIRROR_POLICY,
          mirror.vaultKey,
          mirror.hint,
        ),
      };
    });
    setStatus(enabled ? `Mirror enabled for ${role}.` : `Mirror disabled for ${role}.`);
  };

  const setMirrorFolder = async (role: MountRole) => {
    if (!registry) return;
    const handle = await pickDirectory();
    if (!handle) return;

    const workspaceId = activeWorkspaceId ?? registry.workspaceId;
    let vaultKey: string;
    try {
      const scope = folderScope(userId, workspaceId, true);
      if (!scope) throw new Error("Device storage unavailable");
      vaultKey = await storeFolder(scope, role, "mirror", handle);
    } catch (err) {
      setStatus(`Failed to store mirror handle: ${toFriendly(err)}`);
      return;
    }

    updateRegistryEntry(role, (entry) => ({
      ...entry,
      target: "tongs_cloud",
      mirror: buildMirrorConfig(
        true,
        entry.mirror?.policy ?? DEFAULT_MIRROR_POLICY,
        vaultKey,
        handle.name,
      ),
    }));
    setStatus(`Mirror folder set for ${role}.`);
  };

  const clearMirrorFolder = (role: MountRole) => {
    updateRegistryEntry(role, (entry) => ({
      ...entry,
      target: "tongs_cloud",
      mirror: buildMirrorConfig(false, entry.mirror?.policy ?? DEFAULT_MIRROR_POLICY),
    }));
    setStatus(`Mirror folder cleared for ${role}.`);
  };

  async function checkAccess(role: MountRole, key:string) {
    setIsSaving(true);
    try {
      const scope=await authorizedScope(preferredWorkspaceId,undefined,userId);
      const handle=await resolveFolder(scope,role,key) as (FileSystemDirectoryHandle & {
        queryPermission:(options:{mode:"readwrite"})=>Promise<PermissionState>;
        requestPermission:(options:{mode:"readwrite"})=>Promise<PermissionState>;
      })|null;
      if(!handle)throw Error();
      const options={mode:"readwrite"} as const;
      const allowed=await handle.queryPermission(options)==="granted" || await handle.requestPermission(options)==="granted";
      await confirmFolder(scope,role,key);
      setStatus(allowed?"Folder access confirmed.":"Access denied. Choose the folder again or check browser permissions.");
      if(allowed)onSaved?.();
    }catch{setStatus("Could not confirm access. Reconnect the folder in this workspace.");}
    finally{setIsSaving(false);}
  }

  const handleSave = async () => {
    if (!registry) return;
    setIsSaving(true);
    const result = await saveMountRegistry(registry, userId, version);
    setIsSaving(false);
    if (result.ok) {
      setVersion(result.version); onSaved?.();
      setStatus("Storage preferences saved.");
      setHasChanges(false);
      return;
    }
    setStatus(`Failed to save: ${toFriendly(result.error)}`);
  };

  const handleReset = async () => {
    setIsSaving(true);
    try { await clearMountRegistry(activeWorkspaceId, userId, version); setVersion(null);onSaved?.(); }
    catch (error) { setStatus(toFriendly(error)); return; }
    finally { setIsSaving(false); }
    const res = loadMountRegistry(activeWorkspaceId, userId);
    setRegistry(res.registry);
    setHasChanges(false);
    setStatus("Storage preferences reset to defaults.");
  };

  const handleMirrorNow = async (role: MountRole) => {
    if (!activeWorkspaceId) {
      setStatus("Pick a workspace first.");
      return;
    }
    setMirroringRole(role);
    try {
      const res = await mirrorRoleSnapshot(role, activeWorkspaceId, "manual", undefined, userId);
      if (res.ok) {
        setStatus("Local copy updated.");
      } else {
        setStatus("Local copy failed. Check folder permissions.");
      }
    } catch (err) {
      setStatus(`Mirror failed for ${role}: ${toFriendly(err)}`);
    } finally {
      setMirroringRole(null);
    }
  };

  const handleAutoMirrorToggle = (role: MountRole, enabled: boolean) => {
    if (!activeWorkspaceId) {
      setStatus("Pick a workspace first.");
      return;
    }
    setAutoMirrorEnabled(userId + ":" + activeWorkspaceId, role, enabled);
    setStatus(enabled ? `Auto mirror enabled for ${role}.` : `Auto mirror disabled for ${role}.`);
  };

  const setTarget = (role: MountRole, target: MountTargetType) => {
    const rolePolicy = getMountRolePolicy(role);
    updateRegistryEntry(role, (entry) => ({
      ...entry,
      target,
      mirror: target === "tongs_cloud"
        ? buildMirrorConfig(
            entry.mirror?.enabled ?? rolePolicy.defaultMirrorEnabled,
            entry.mirror?.policy ?? DEFAULT_MIRROR_POLICY,
            entry.mirror?.vaultKey,
            entry.mirror?.hint,
          )
        : entry.mirror,
    }));
    setStatus("Save location changed. Save your preferences to apply it.");
  };

  if (!registry) {
    return <p>Loading device folders...</p>;
  }

  return (
    <div className="settings-storage">
      <h3 className="settings-storage__title">Device folders · {name}</h3>
      <p className="settings-storage__copy">
        These folder choices apply only to you in this browser and workspace. Save before mirroring. Forge Cloud stores the original when selected. A local mirror is an extra copy. Disconnecting a folder leaves its files in place.
        Re-select any folders from older versions to confirm ownership. Existing files and previous mappings are preserved.
      </p>

      {status && (
        <div role="status" className="settings-storage__status">
          <strong>Status:</strong> {status}
        </div>
      )}

      <fieldset disabled={isSaving || !!mirroringRole} style={{border:0,padding:0,minWidth:0,overflowX:"auto"}}>
      <table className="settings-storage__table">
        <thead>
          <tr>
            <th className="settings-storage__th">Role</th>
            <th className="settings-storage__th">Storage target</th>
          </tr>
        </thead>
        <tbody>
          {MOUNT_ROLE_POLICY.map((policy) => {
            const entry = registry.mounts.find((item) => item.role === policy.role);
            const resolved = resolveMount(registry, policy.role);
            const rolePolicy = getMountRolePolicy(policy.role);
            const supportsCloud = rolePolicy.eligibleTargets.includes("tongs_cloud");
            const mirrorEnabled = entry?.mirror?.enabled ?? false;
            const mirrorHint = entry?.mirror?.hint;
            const mirrorVaultKey = entry?.mirror?.vaultKey;
            const localHint = entry?.local?.hint;
            const localVaultKey = entry?.local?.vaultKey;
            const lastMirror = activeWorkspaceId
              ? loadLastMirrorStatus(activeWorkspaceId, policy.role, mirrorVaultKey)
              : null;
            const autoMirrorEnabled = activeWorkspaceId
              ? isAutoMirrorEnabled(userId + ":" + activeWorkspaceId, policy.role)
              : false;

            return (
              <tr key={policy.role} className="settings-storage__row">
                <td className="settings-storage__cell">
                  {policy.role === 'barstock' ? 'Bar-Stock' : policy.label}
                  <span className="settings-storage__role-tag">
                    {rolePolicy.eligibleTargets.map(target => target === "local" ? "Device" : "Forge Cloud").join(" / ")}
                  </span>
                </td>
                <td className="settings-storage__cell">
                  <div className="settings-storage__target-title">
                    {resolved.canonicalTarget.target === "tongs_cloud" ? "Forge Cloud" : "Local"}
                  </div>

                  <div className="settings-storage__inline-row">
                    <div className="settings-storage__muted">Save location</div>
                    <select
                      aria-label={`${policy.label} save location`}
                      value={resolved.canonicalTarget.target}
                      onChange={(event) => setTarget(policy.role, event.target.value as MountTargetType)}
                    >
                      {rolePolicy.eligibleTargets.map((target) => (
                        <option key={target} value={target}>
                          {target === "tongs_cloud" ? "Forge Cloud" : "Local"}
                        </option>
                      ))}
                    </select>
                  </div>

                  {resolved.canonicalTarget.target === "local" ? (
                    <div className="settings-storage__inline-row">
                      <div className="settings-storage__muted">
                        Folder: {localHint ?? "not set"}
                      </div>
                      <button onClick={() => { setIsSaving(true); void setLocalFolder(policy.role).finally(() => setIsSaving(false)); }}>Choose folder</button>
                      {localVaultKey && (
                        <><button disabled={isSaving || hasChanges} onClick={()=>void checkAccess(policy.role,localVaultKey)}>Check or renew access</button>
                        <button onClick={() => clearLocalFolder(policy.role)}>Disconnect</button></>
                      )}
                    </div>
                  ) : null}

                  {resolved.canonicalTarget.target === "tongs_cloud" && supportsCloud ? (
                    <div className="settings-storage__section">
                      <label className="settings-storage__label-inline">
                        <input
                          type="checkbox"
                          checked={mirrorEnabled}
                          onChange={(event) => toggleMirror(policy.role, event.target.checked)}
                        />
                        <span>Keep a device copy</span>
                      </label>
                      {mirrorEnabled && (
                        <div className="settings-storage__inline-row">
                          <div className="settings-storage__muted">
                            Mirror folder: {mirrorHint ?? "not set"}
                          </div>
                          {!mirrorVaultKey ? (
                            <div className="settings-storage__muted">
                              Local mirror is enabled but not connected yet.
                            </div>
                          ) : null}
                          <button onClick={() => { setIsSaving(true); void setMirrorFolder(policy.role).finally(() => setIsSaving(false)); }}>Choose folder</button>
                          {mirrorVaultKey && (
                            <><button disabled={isSaving || hasChanges} onClick={()=>void checkAccess(policy.role,mirrorVaultKey)}>Check or renew access</button>
                        <button onClick={() => clearMirrorFolder(policy.role)}>Disconnect</button></>
                          )}
                          {(policy.role === "barstock" || policy.role === "scripts") && (
                            <button
                              onClick={() => handleMirrorNow(policy.role)}
                              disabled={hasChanges || !!mirroringRole || !mirrorVaultKey}
                            >
                              {mirroringRole === policy.role ? "Mirroring..." : "Mirror now"}
                            </button>
                          )}
                        </div>
                      )}
                      {mirrorEnabled && (policy.role === "barstock" || policy.role === "scripts") && (
                        <div className="settings-storage__auto-row">
                          {policy.role === "barstock" && (
                            <label className="settings-storage__label-inline">
                              <input
                                type="checkbox"
                                checked={autoMirrorEnabled}
                                onChange={(event) => handleAutoMirrorToggle(policy.role, event.target.checked)}
                              />
                              <span>Auto mirror at session end</span>
                            </label>
                          )}
                          <div className="settings-storage__muted">
                            Last mirrored: {formatMirrorTime(lastMirror?.at)}{" "}
                            {lastMirror
                              ? `(${lastMirror.reason}, ${lastMirror.ok ? "ok" : "failed"})`
                              : ""}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="settings-storage__actions">
        <button onClick={handleSave} disabled={!registry || isSaving || !hasChanges}>
          {isSaving ? "Working…" : "Save changes"}
        </button>
        <button onClick={handleReset} disabled={isSaving}>
          Reset defaults
        </button>
        <button onClick={() => {setRegistry(loadMountRegistry(activeWorkspaceId, userId).registry); setVersion(folderVersion(activeWorkspaceId, userId)); setHasChanges(false); setStatus("Saved device settings reloaded.");}}>Discard changes &amp; reload</button>
      </div>
      </fieldset>
    </div>
  );
}
