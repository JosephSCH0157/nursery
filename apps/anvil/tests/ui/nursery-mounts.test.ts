import { getNurseryManagedDirectory } from '../../src/forge/nursery-mounts';

jest.mock('../../src/forge/supabaseClient', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'creator' } } }) },
    schema: () => ({ rpc: async () => ({ data: [{ workspace_id: 'workspace-1' }] }) }),
  },
}));

type VaultRecord = { key: string; handle: FileSystemDirectoryHandle };

function installVault(records: VaultRecord[] = [], openError?: Error): jest.Mock {
  const byKey = new Map(records.map((record) => [record.key, record]));
  const get = jest.fn((key: string) => {
    const request: any = {};
    queueMicrotask(() => {
      request.result = byKey.get(key);
      request.onsuccess?.({ target: request });
    });
    return request;
  });
  const open = jest.fn(() => {
    const request: any = {};
    queueMicrotask(() => {
      if (openError) {
        request.error = openError;
        request.onerror?.({ target: request });
        return;
      }
      request.result = {
        objectStoreNames: { contains: () => true },
        transaction: () => ({ objectStore: () => ({ get }) }),
      };
      request.onsuccess?.({ target: request });
    });
    return request;
  });
  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    value: { open },
  });
  return get;
}

function setRegistry(mounts: unknown[]): void {
  localStorage.setItem('forge_workspace_id_v1', 'workspace-1');
  localStorage.setItem('forge_folder_device_v1', 'browser');
  localStorage.setItem('forge_mount_registry_v3:browser:creator:workspace-1', JSON.stringify({
    workspaceId: 'workspace-1',
    mounts,
  }));
}

describe('Nursery managed directory resolution', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('never opens an unverified legacy handle or a mismatched binding', async () => {
    const get = installVault();
    localStorage.setItem('forge_mount_registry_v2', JSON.stringify({ workspaceId: 'workspace-1', mounts: [] }));
    expect((await getNurseryManagedDirectory('scripts')).handle).toBeNull();
    for (const key of ['mount:workspace-1:scripts:mirror', 'forge_mount_registry_v3:browser:other:workspace-1:scripts:mirror:x',
      'forge_mount_registry_v3:browser:creator:other:scripts:mirror:x', 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:x']) {
      setRegistry([{ role: 'scripts', target: 'tongs_cloud', mirror: { enabled: true, vaultKey: key } }]);
      expect((await getNurseryManagedDirectory('scripts')).handle).toBeNull();
    }
    expect(get).not.toHaveBeenCalled();
    expect(localStorage.getItem('forge_mount_registry_v2')).toBeTruthy();
  });

  test('cloud-canonical Recordings resolves the enabled recordings:mirror handle before a stale local handle', async () => {
    const localHandle = { name: 'OldLocal' } as FileSystemDirectoryHandle;
    const mirrorHandle = { name: 'ConfiguredRecordings' } as FileSystemDirectoryHandle;
    const get = installVault([
      { key: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen', handle: localHandle },
      { key: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen', handle: mirrorHandle },
    ]);
    setRegistry([{
      role: 'recordings',
      target: 'tongs_cloud',
      local: { vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen', hint: 'OldLocal' },
      mirror: {
        enabled: true,
        vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen',
        hint: 'ConfiguredRecordings',
      },
    }]);

    await expect(getNurseryManagedDirectory('recordings')).resolves.toEqual(expect.objectContaining({
      managed: true,
      localPersistenceExpected: true,
      vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen',
      hint: 'ConfiguredRecordings',
      handle: mirrorHandle,
    }));
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen');
  });

  test('cloud-canonical Recordings with its mirror disabled does not resolve either stored local handle', async () => {
    const get = installVault([
      { key: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen', handle: { name: 'OldLocal' } as FileSystemDirectoryHandle },
      { key: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen', handle: { name: 'DisabledMirror' } as FileSystemDirectoryHandle },
    ]);
    setRegistry([{
      role: 'recordings',
      target: 'tongs_cloud',
      local: { vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen' },
      mirror: { enabled: false, vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen' },
    }]);

    await expect(getNurseryManagedDirectory('recordings')).resolves.toEqual(expect.objectContaining({
      managed: true,
      localPersistenceExpected: false,
      handle: null,
    }));
    expect(get).not.toHaveBeenCalled();
  });

  test('enabled cloud-canonical Recordings reports a missing mirror handle without falling back to recordings:local', async () => {
    const get = installVault([
      { key: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen', handle: { name: 'OldLocal' } as FileSystemDirectoryHandle },
    ]);
    setRegistry([{
      role: 'recordings',
      target: 'tongs_cloud',
      local: { vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen' },
      mirror: { enabled: true, vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen', hint: 'ConfiguredRecordings' },
    }]);

    await expect(getNurseryManagedDirectory('recordings')).resolves.toEqual(expect.objectContaining({
      localPersistenceExpected: true,
      vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen',
      hint: 'ConfiguredRecordings',
      handle: null,
    }));
    expect(get).toHaveBeenCalledWith('forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen');
    expect(get).not.toHaveBeenCalledWith('forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen');
  });

  test('an inaccessible handle vault is reported as an unavailable enabled mirror without throwing', async () => {
    installVault([], new Error('IndexedDB unavailable for this origin'));
    setRegistry([{
      role: 'recordings',
      target: 'tongs_cloud',
      mirror: {
        enabled: true,
        vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen',
        hint: 'ConfiguredRecordings',
      },
    }]);

    await expect(getNurseryManagedDirectory('recordings')).resolves.toEqual(expect.objectContaining({
      localPersistenceExpected: true,
      vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:mirror:chosen',
      hint: 'ConfiguredRecordings',
      handle: null,
    }));
  });

  test('local-canonical Recordings and cloud-mirrored Scripts retain their existing bindings', async () => {
    const recordingsHandle = { name: 'LocalRecordings' } as FileSystemDirectoryHandle;
    const scriptsHandle = { name: 'MirroredScripts' } as FileSystemDirectoryHandle;
    installVault([
      { key: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen', handle: recordingsHandle },
      { key: 'forge_mount_registry_v3:browser:creator:workspace-1:scripts:mirror:chosen', handle: scriptsHandle },
    ]);
    setRegistry([
      {
        role: 'recordings',
        target: 'local',
        local: { vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen', hint: 'LocalRecordings' },
      },
      {
        role: 'scripts',
        target: 'tongs_cloud',
        mirror: { enabled: true, vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:scripts:mirror:chosen', hint: 'MirroredScripts' },
      },
    ]);

    await expect(getNurseryManagedDirectory('recordings')).resolves.toEqual(expect.objectContaining({
      vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:recordings:local:chosen',
      handle: recordingsHandle,
    }));
    await expect(getNurseryManagedDirectory('scripts')).resolves.toEqual(expect.objectContaining({
      vaultKey: 'forge_mount_registry_v3:browser:creator:workspace-1:scripts:mirror:chosen',
      handle: scriptsHandle,
    }));
  });
});
