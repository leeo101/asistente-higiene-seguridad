/**
 * offlineStore.ts
 * Almacenamiento offline de alta capacidad basado en IndexedDB (sin el tope de ~5 MB de localStorage),
 * con fallback transparente a localStorage en entornos donde IndexedDB no esté disponible.
 */

const DB_NAME = 'AsistenteHysOfflineDB';
const STORE_NAME = 'kv_store';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openOfflineDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = (event: Event) => {
        resolve((event.target as IDBOpenDBRequest).result);
      };

      request.onerror = (event: Event) => {
        dbPromise = null;
        reject((event.target as IDBOpenDBRequest).error || new Error('IndexedDB open error'));
      };
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });

  return dbPromise;
}

/**
 * Guarda cualquier valor serializable (objetos, arrays, strings, base64, etc.) en IndexedDB.
 */
export async function setOfflineItem<T>(key: string, value: T): Promise<boolean> {
  if (!isIndexedDBAvailable()) {
    try {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      localStorage.setItem(key, serialized);
      return true;
    } catch {
      return false;
    }
  }

  try {
    const db = await openOfflineDB();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction([STORE_NAME], 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);

      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn(`[offlineStore] Error guardando '${key}' en IndexedDB:`, err);
    return false;
  }
}

/**
 * Recupera un valor guardado en IndexedDB. Devuelve fallback si no existe o falla.
 */
export async function getOfflineItem<T>(key: string, fallback: T): Promise<T> {
  if (!isIndexedDBAvailable()) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return raw as unknown as T;
      }
    } catch {
      return fallback;
    }
  }

  try {
    const db = await openOfflineDB();
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([STORE_NAME], 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);

      req.onsuccess = () => {
        resolve(req.result !== undefined ? (req.result as T) : fallback);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn(`[offlineStore] Error leyendo '${key}' de IndexedDB:`, err);
    return fallback;
  }
}

/**
 * Elimina una clave de IndexedDB.
 */
export async function removeOfflineItem(key: string): Promise<void> {
  if (!isIndexedDBAvailable()) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }

  try {
    const db = await openOfflineDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_NAME], 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(key);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn(`[offlineStore] Error eliminando '${key}' de IndexedDB:`, err);
  }
}

/**
 * Limpia todas las claves del store offline en IndexedDB.
 */
export async function clearOfflineStore(): Promise<void> {
  if (!isIndexedDBAvailable()) return;

  try {
    const db = await openOfflineDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_NAME], 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[offlineStore] Error limpiando IndexedDB:', err);
  }
}
