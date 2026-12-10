export interface PersistedGLBRecord {
  slotKey: string;
  name: string;
  sourceType: 'file' | 'url';
  buffer?: ArrayBuffer;
  url?: string;
  cloudVersion?: number;
  updatedAt: number;
}

const DB_NAME = 'milliy_kurash_glb_db';
const DB_VERSION = 1;
const STORE_NAME = 'custom_glbs';

function openGLBDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slotKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function savePersistedGLB(record: PersistedGLBRecord): Promise<void> {
  try {
    const db = await openGLBDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to save GLB to IndexedDB'));
      };
    });
  } catch {
    // Gracefully ignore storage quota/private-mode limits
  }
}

export async function getPersistedGLB(slotKey: string): Promise<PersistedGLBRecord | null> {
  try {
    const db = await openGLBDB();
    return await new Promise<PersistedGLBRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(slotKey);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as PersistedGLBRecord | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to read GLB from IndexedDB'));
      };
    });
  } catch {
    return null;
  }
}

export async function loadAllPersistedGLBs(): Promise<PersistedGLBRecord[]> {
  try {
    const db = await openGLBDB();
    return await new Promise<PersistedGLBRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        resolve(Array.isArray(req.result) ? (req.result as PersistedGLBRecord[]) : []);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to read GLBs from IndexedDB'));
      };
    });
  } catch {
    return [];
  }
}

export async function deletePersistedGLB(slotKey: string): Promise<void> {
  try {
    const db = await openGLBDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(slotKey);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete GLB from IndexedDB'));
      };
    });
  } catch {
    // Ignore cleanup errors
  }
}
