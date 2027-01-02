/**
 * The plain photos behind each station (no frame on them) and the second before
 * the shutter, for the moving wrap. They stay on this phone, in IndexedDB:
 * localStorage only has room for the finished picture.
 */
export type StationShots = {
  /** Plain photos, 1 or 4 (photobooth). */
  photos: string[];
  /** Small frames from the second before the shutter, oldest first. */
  burst: string[];
};

const DB = "taptap_offday_shots";
const STORE = "shots";

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function run<R>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<R>): Promise<R | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result ?? null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  }).then((value) => {
    db.close();
    return value as R | null;
  });
}

export async function saveShots(id: string, shots: StationShots): Promise<void> {
  await run("readwrite", (store) => store.put(shots, id));
}

export async function loadShots(id: string): Promise<StationShots | null> {
  const value = (await run("readonly", (store) => store.get(id))) as StationShots | null;
  return value && Array.isArray(value.photos) && Array.isArray(value.burst) ? value : null;
}

export async function clearShots(): Promise<void> {
  await run("readwrite", (store) => store.clear());
}
