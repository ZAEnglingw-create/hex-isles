// Persistent storage for player statistics.
//
// Primary: a folder on the player's PC, linked once with Chrome's File System Access API.
// The game keeps its data in a ".hexisles" subfolder there. The folder link is remembered in
// IndexedDB; Chrome may ask the player to re-allow access (one click) in a new session.
// Backup: a copy in the browser (localStorage), so statistics work even without a folder.

const DB_NAME = 'hex-isles';
const STORE = 'handles';
const DIR_KEY = 'data-dir';
export const DATA_SUBFOLDER = '.hexisles';

type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
};

export function folderSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window && typeof indexedDB !== 'undefined';
}

function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => resolve(undefined);
      open.onsuccess = () => {
        try {
          const tx = open.result.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          req.onsuccess = () => resolve(req.result as T);
          req.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      };
    } catch {
      resolve(undefined);
    }
  });
}

export type FolderStatus =
  | { state: 'unsupported' }
  | { state: 'none' }
  | { state: 'needs-permission'; name: string }
  | { state: 'linked'; name: string };

async function storedHandle(): Promise<DirHandle | undefined> {
  return idb<DirHandle>('readonly', (s) => s.get(DIR_KEY));
}

export async function folderStatus(): Promise<FolderStatus> {
  if (!folderSupported()) return { state: 'unsupported' };
  const h = await storedHandle();
  if (!h) return { state: 'none' };
  const perm = (await h.queryPermission?.({ mode: 'readwrite' })) ?? 'prompt';
  return perm === 'granted' ? { state: 'linked', name: h.name } : { state: 'needs-permission', name: h.name };
}

/** Ask the player to choose a folder (must be called from a click). */
export async function linkFolder(): Promise<FolderStatus> {
  const picker = (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker;
  const h = await picker({ id: 'hexisles', mode: 'readwrite', startIn: 'documents' });
  await idb('readwrite', (s) => s.put(h, DIR_KEY));
  await dataDir(h);
  return { state: 'linked', name: h.name };
}

/** Re-allow access to the remembered folder (must be called from a click). */
export async function reconnectFolder(): Promise<FolderStatus> {
  const h = await storedHandle();
  if (!h) return { state: 'none' };
  const perm = (await h.requestPermission?.({ mode: 'readwrite' })) ?? 'denied';
  return perm === 'granted' ? { state: 'linked', name: h.name } : { state: 'needs-permission', name: h.name };
}

export async function unlinkFolder() {
  await idb('readwrite', (s) => s.delete(DIR_KEY));
}

async function dataDir(h?: DirHandle): Promise<FileSystemDirectoryHandle | null> {
  const root = h ?? (await storedHandle());
  if (!root) return null;
  const perm = (await root.queryPermission?.({ mode: 'readwrite' })) ?? 'prompt';
  if (perm !== 'granted') return null;
  return root.getDirectoryHandle(DATA_SUBFOLDER, { create: true });
}

export async function readFolderJSON<T>(name: string): Promise<T | null> {
  try {
    const dir = await dataDir();
    if (!dir) return null;
    const f = await (await dir.getFileHandle(name)).getFile();
    return JSON.parse(await f.text()) as T;
  } catch {
    return null;
  }
}

export async function writeFolderJSON(name: string, data: unknown): Promise<boolean> {
  try {
    const dir = await dataDir();
    if (!dir) return false;
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await (fh as FileSystemFileHandle & { createWritable: () => Promise<FileSystemWritableFileStream> }).createWritable();
    await w.write(JSON.stringify(data, null, 2));
    await w.close();
    return true;
  } catch {
    return false;
  }
}

export function readLocal<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

export function writeLocal(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* storage unavailable */
  }
}
