import { Hymn } from './hymns';

const DB_NAME = 'jtstudio-hymns-db';
const DB_VERSION = 1;
const STORE_HYMNS = 'hymns';
const STORE_META = 'meta';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openHymnsDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_HYMNS)) {
          db.createObjectStore(STORE_HYMNS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/**
 * Persists an entire hymnbook (thousands of songs with zero 5 MB localStorage limit)
 * inside IndexedDB so all imported collections stay available offline permanently.
 */
export async function saveAllHymnsOffline(hymns: Hymn[]): Promise<boolean> {
  const db = await openHymnsDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_HYMNS, 'readwrite');
      const store = tx.objectStore(STORE_HYMNS);
      store.clear();
      for (const h of hymns) {
        if (h && h.id) store.put(h);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadAllHymnsOffline(): Promise<Hymn[] | null> {
  const db = await openHymnsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_HYMNS, 'readonly');
      const req = tx.objectStore(STORE_HYMNS).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as Hymn[];
        resolve(rows.length > 0 ? rows : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadCustomCollections(): Promise<string[]> {
  const db = await openHymnsDb();
  if (!db) {
    try {
      const raw = localStorage.getItem('jtstudio-custom-hymn-cols');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('collections');
      req.onsuccess = () => {
        const row = req.result as { key: string; values?: string[] } | undefined;
        resolve(Array.isArray(row?.values) ? row.values : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveCustomCollections(cols: string[]): Promise<void> {
  const unique = Array.from(new Set(cols.map((c) => c.trim()).filter(Boolean)));
  try {
    localStorage.setItem('jtstudio-custom-hymn-cols', JSON.stringify(unique));
  } catch {
    // ignore
  }
  const db = await openHymnsDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: 'collections', values: unique });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
