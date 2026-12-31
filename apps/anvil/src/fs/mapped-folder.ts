// src/fs/mapped-folder.ts
// Manage a user-mapped scripts folder using the File System Access API.
// Persists directory handle in IndexedDB, lists script files, and syncs across tabs.
import { getNurseryManagedDirectory } from '../forge/nursery-mounts';

export type ScriptEntry = {
  name: string;
  handle: FileSystemFileHandle;
  kind: 'file';
};

const DB_NAME = 'tp-db';
const STORE = 'fs-handles';
const KEY = 'scriptsRoot';
const BCAST = 'tp-mapped-folder';
const STORAGE_KEY = 'tp_mapped_folder_bcast';

let binding: string | undefined;
let _dir: FileSystemDirectoryHandle | null = null;
let _bc: BroadcastChannel | null = null;
const _listeners = new Set<(_h: FileSystemDirectoryHandle | null, _why: 'init'|'pick'|'clear'|'sync'|'error') => void>();
let _initPromise: Promise<void> | null = null;
let _managedByNursery = false;
let _managedHint: string | null = null;

// ---------------- IndexedDB helpers ----------------
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        } catch {}
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) { reject(e as any); }
  });
}
async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE, 'readonly');
        const st = tx.objectStore(STORE);
        const req = st.get(key);
        req.onsuccess = () => resolve((req.result as T) || null);
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e as any); }
    });
  } catch { return null; }
}
async function idbSet<T>(key: string, val: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        const st = tx.objectStore(STORE);
        const req = st.put(val as any, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e as any); }
    });
  } catch {}
}
async function idbDel(key: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        const st = tx.objectStore(STORE);
        const req = st.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e as any); }
    });
  } catch {}
}

// ---------------- Permissions ----------------
async function verifyPermission(handle: FileSystemHandle, mode: 'read'|'readwrite'='read'): Promise<boolean> {
  try {
    // @ts-ignore - not yet typed in all TS lib versions
    const state = await (handle as any).queryPermission?.({ mode });
    if (state === 'granted') return true;
    // @ts-ignore
    const req = await (handle as any).requestPermission?.({ mode });
    return req === 'granted';
  } catch { return false; }
}

// ---------------- Public API ----------------
export function onMappedFolder(cb: (_h: FileSystemDirectoryHandle | null, _why: 'init'|'pick'|'clear'|'sync'|'error') => void): () => void {
  _listeners.add(cb); return () => _listeners.delete(cb);
}
function emit(why: 'init'|'pick'|'clear'|'sync'|'error') {
  for (const cb of _listeners) { try { cb(_dir, why); } catch {} }
  try { window.dispatchEvent(new CustomEvent('tp:mapped-folder', { detail: { dir: _dir, why, ts: Date.now() } })); } catch {}
}
export function getMappedFolder(): FileSystemDirectoryHandle | null { return _dir; }
export function isMappedFolderManagedByNursery(): boolean { return _managedByNursery; }
export function getMappedFolderManagerHint(): string | null { return _managedHint; }
export function refreshMappedFolder(): void {
  try { console.debug('[mapped-folder] refresh requested'); } catch {}
  if (_managedByNursery) {
    void syncManagedFromNursery('sync');
  }
  broadcast();
  emit('sync');
}

async function syncManagedFromNursery(why: 'init'|'sync'): Promise<boolean> {
  try {
    const managed = await getNurseryManagedDirectory('scripts');
    if (!managed.managed) {
      _managedByNursery = false;
      _managedHint = null;
      _dir = null;
      return false;
    }
    _managedByNursery = true;
    binding = managed.vaultKey;
    _managedHint = managed.hint ?? null;
    _dir = managed.handle ?? null;
    ensureBroadcast();
    emit(why);
    return true;
  } catch {
    _dir = null;
    _managedByNursery = true;
    return true;
  }
}

export async function initMappedFolder(): Promise<void> {
  if (_initPromise) return _initPromise;
  _initPromise = (async () => {
    if (await syncManagedFromNursery('init')) return;
    try {
      // Best-effort: request persistent storage once so directory handles survive eviction
      try {
        const FLAG = 'tp_persist_req_v1';
        if (!(localStorage.getItem(FLAG) === '1') && (navigator as any)?.storage?.persist) {
          (navigator as any).storage.persist().then((ok: boolean) => {
            try { localStorage.setItem(FLAG, ok ? '1' : '0'); } catch {}
          }).catch(() => { try { localStorage.setItem(FLAG, '0'); } catch {} });
        }
      } catch {}

      const h = await idbGet<FileSystemDirectoryHandle>(KEY);
      if (h && await verifyPermission(h, 'read')) { _dir = h; ensureBroadcast(); emit('init'); return; }
    } catch {}
    _managedByNursery = false;
    _managedHint = null;
    _dir = null; ensureBroadcast(); emit('init');
  })();
  try {
    await _initPromise;
  } catch (err) {
    _initPromise = null;
    throw err;
  }
  return _initPromise;
}

export async function pickMappedFolder(): Promise<boolean> {
  if (_managedByNursery) {
    emit('sync');
    return false;
  }
  try {
    const hasPicker = typeof (window as any).showDirectoryPicker === 'function';
    if (!hasPicker) return false; // fallback handled externally
    const h: FileSystemDirectoryHandle = await (window as any).showDirectoryPicker({ id: 'tp-scripts' });
    if (await verifyPermission(h, 'read')) { _dir = h; await idbSet(KEY, h); broadcast(); emit('pick'); return true; }
    return false;
  } catch (e) {
    try { console.warn('[mapped-folder] pick failed', e); } catch {}
    emit('error');
    return false;
  }
}

export async function clearMappedFolder(): Promise<void> {
  if (_managedByNursery) {
    emit('sync');
    return;
  }
  _dir = null; await idbDel(KEY); broadcast(); emit('clear');
}

// Never replace a captured script directory with a newly selected one.
export async function verifiedScriptsFolder(file?: FileSystemFileHandle | null) {
  if (!_managedByNursery) return _dir;
  const original = binding;
  if (!original) return null;
  const current = await getNurseryManagedDirectory('scripts');
  if (binding !== original || current.vaultKey !== original || !current.handle) return null;
  if (file && !(await current.handle.resolve(file))) return null;
  return current.handle;
}

export async function listScripts(extensions = ['.txt', '.docx', '.doc', '.md']): Promise<ScriptEntry[]> {
  const out: ScriptEntry[] = [];
  const dir = await verifiedScriptsFolder(); if (!dir) return out;
  try {
    if (!(await verifyPermission(dir, 'read'))) {
      return out;
    }
    // Iterate directory entries; FileSystemDirectoryHandle implements values() async iterator in supporting browsers
    // @ts-ignore
    for await (const entry of (dir as any).values?.() || []) {
      if (entry?.kind === 'file') {
        const name: string = entry.name || '';
        const lower = name.toLowerCase();
        const hasExt = extensions.some(ext => lower.endsWith(ext));
        const noExt = !lower.includes('.');
        if (hasExt || noExt) out.push({ name, handle: entry, kind: 'file' });
      }
    }
  } catch {}
  out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return out;
}

// ---------------- Cross-tab sync ----------------
function ensureBroadcast() {
  try {
    if (!_bc) {
      _bc = new BroadcastChannel(BCAST);
      _bc.onmessage = async (e) => {
        try {
          if (!e?.data) return;
          if (e.data.type === 'tp-mapped-folder:refresh') {
            const managedSynced = await syncManagedFromNursery('sync');
            if (managedSynced) return;
            const h = await idbGet<FileSystemDirectoryHandle>(KEY);
            if (h && await verifyPermission(h, 'read')) { _dir = h; emit('sync'); }
          }
        } catch {}
      };
      window.addEventListener('storage', async (ev) => {
        try {
          if (ev.key === STORAGE_KEY && ev.newValue) {
            const managedSynced = await syncManagedFromNursery('sync');
            if (managedSynced) return;
            const h = await idbGet<FileSystemDirectoryHandle>(KEY);
            if (h && await verifyPermission(h, 'read')) { _dir = h; emit('sync'); }
          }
        } catch {}
      });
    }
  } catch {}
}
function broadcast() {
  try { _bc?.postMessage({ type: 'tp-mapped-folder:refresh' }); } catch {}
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setTimeout(() => { try { localStorage.removeItem(STORAGE_KEY); } catch {} }, 500);
  } catch {}
}

// Optional global shim
try {
  (window as any).__tpFolder = {
    get: getMappedFolder,
    pick: pickMappedFolder,
    clear: clearMappedFolder,
    list: listScripts,
    isManaged: isMappedFolderManagedByNursery,
    getManagedHint: getMappedFolderManagerHint,
  };
} catch {}

export const _internals = { _listeners }; // test/debug only
