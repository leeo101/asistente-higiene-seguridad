import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { safeJsonParse } from '../utils/storageHelper';
import {
  pullAllFromCloud,
  processSyncQueue,
  markAsDirty,
  getDirtyKeys,
  saveCollection,
  saveDocument,
  SYNC_COLLECTIONS,
  SYNC_DOCUMENTS,
  SYNC_VALUES,
  listenToCollection,
  listenToDocument,
  listenToValue
} from '../services/cloudSync';

export interface SyncActionsType {
  syncCollection: (key: string, items: unknown[]) => Promise<void>;
  syncDocument: (key: string, data: Record<string, unknown>) => Promise<void>;
  deleteFromCollection: (key: string, id: string | number) => Promise<unknown[]>;
}

interface SyncContextType extends SyncActionsType {
  syncing: boolean;
  lastSync: Date | null;
  syncReady: boolean;
  syncPulse: number;
  isOnline: boolean;
  pendingCount: number;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);
const SyncActionsContext = createContext<SyncActionsType | undefined>(undefined);

export const useSync = (): SyncContextType => {
  const context = useContext(SyncContext);
  if (context === undefined) {
    throw new Error('useSync debe ser usado dentro de un SyncProvider');
  }
  return context;
};

/**
 * Hook liviano que solo expone acciones de sincronización (referencias estables).
 * Los componentes que solo guardan datos no se re-renderizan cuando cambian syncing/syncPulse/pendingCount.
 */
export const useSyncActions = (): SyncActionsType => {
  const context = useContext(SyncActionsContext);
  if (context === undefined) {
    throw new Error('useSyncActions debe ser usado dentro de un SyncProvider');
  }
  return context;
};

interface SyncProviderProps {
  children: ReactNode;
}

export const SyncProvider: React.FC<SyncProviderProps> = ({ children }) => {
  const { currentUser } = useAuth();
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [syncReady, setSyncReady] = useState(false);
  const [syncPulse, setSyncPulse] = useState(0); 
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);

  // Monitoreo de conexión a internet
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Actualizar el contador de pendientes al cambiar syncPulse o isOnline
  useEffect(() => {
    setPendingCount(getDirtyKeys().length);
  }, [syncPulse, isOnline]);

  // Si recuperamos conexión, procesar cola
  useEffect(() => {
    if (isOnline && currentUser && syncReady) {
      const syncNow = async () => {
        setSyncing(true);
        try {
          await processSyncQueue(currentUser.uid);
          setSyncPulse(p => p + 1);
        } finally {
          setSyncing(false);
        }
      };
      syncNow();
    }
  }, [isOnline, currentUser, syncReady]);

  // Sincronización inicial al loguear
  useEffect(() => {
    if (!currentUser) {
      setSyncReady(true);
      return;
    }

    const syncOnLogin = async () => {
      setSyncing(true);
      try {
        if (navigator.onLine) {
          // 1. Subir pendientes de sesiones previas offline
          await processSyncQueue(currentUser.uid);
          // 2. Traer lo último del servidor
          await pullAllFromCloud(currentUser.uid);
          setLastSync(new Date());
          setSyncPulse(p => p + 1);
          window.dispatchEvent(new Event('storage'));
        }
      } catch (e) {
        console.warn('[SyncContext] sync error:', (e as Error).message);
      } finally {
        setSyncing(false);
        setSyncReady(true);
      }
    };

    syncOnLogin();
  }, [currentUser?.uid]);

  // Escucha cambios en tiempo real desde otros dispositivos
  useEffect(() => {
    if (!currentUser) return;
    const unsubscribes: (() => void)[] = [];

    SYNC_COLLECTIONS.forEach(key => {
      const unsub = listenToCollection(currentUser.uid, key, (items: unknown[]) => {
        // Ignorar snapshots si tenemos datos sucios locales pendientes de subir
        if (getDirtyKeys().includes(key)) return;

        let local: unknown[] = [];
        try {
          const raw = localStorage.getItem(key);
          local = safeJsonParse<unknown[]>(raw, []);
        } catch {
          local = [];
        }

        if (JSON.stringify(local) !== JSON.stringify(items)) {
          try {
            localStorage.setItem(key, JSON.stringify(items));
          } catch (e) {
            console.warn(`[SyncContext] Fallo setItem listener en ${key}:`, e);
          }
          setSyncPulse(p => p + 1);
          window.dispatchEvent(new Event('storage'));
        }
      });
      unsubscribes.push(unsub);
    });

    SYNC_DOCUMENTS.forEach(key => {
      const unsub = listenToDocument(currentUser.uid, key, (data: any) => {
        let local: any = null;
        try {
          const raw = localStorage.getItem(key);
          local = safeJsonParse<any>(raw, null);
        } catch {
          local = null;
        }

        if (key === 'signatureStampData') {
          const cloudSig =
            typeof data?.signature === 'string' && data.signature.length > 3500
              ? data.signature
              : null;
          const localSig =
            typeof local?.signature === 'string' && local.signature.length > 3500
              ? local.signature
              : null;
          const cloudStamp =
            typeof data?.stamp === 'string' &&
            data.stamp.length > 150 &&
            data.stamp.length !== 3058
              ? data.stamp
              : null;
          const localStamp =
            typeof local?.stamp === 'string' &&
            local.stamp.length > 150 &&
            local.stamp.length !== 3058
              ? local.stamp
              : null;
          const merged = {
            signature: cloudSig || localSig || null,
            stamp: cloudStamp || localStamp || null
          };
          if (JSON.stringify(local) !== JSON.stringify(merged)) {
            try {
              localStorage.setItem(key, JSON.stringify(merged));
              if (merged.signature) {
                localStorage.setItem('capturedSignature', merged.signature);
              }
            } catch (e) {
              console.warn(`[SyncContext] Fallo setItem listener doc en ${key}:`, e);
            }
            setSyncPulse(p => p + 1);
            window.dispatchEvent(new Event('signatureStampUpdated'));
            window.dispatchEvent(new Event('storage'));
          }
          return;
        }

        if (getDirtyKeys().includes(key)) return;

        if (JSON.stringify(local) !== JSON.stringify(data)) {
          try {
            if (data) localStorage.setItem(key, JSON.stringify(data));
            else localStorage.removeItem(key);
          } catch (e) {
            console.warn(`[SyncContext] Fallo setItem listener doc en ${key}:`, e);
          }
          setSyncPulse(p => p + 1);
          window.dispatchEvent(new Event('storage'));
        }
      });
      unsubscribes.push(unsub);
    });

    SYNC_VALUES.forEach(key => {
      const unsub = listenToValue(currentUser.uid, key, (val: any) => {
        if (getDirtyKeys().includes(key)) return;

        const local = localStorage.getItem(key);
        let incoming: string | null = null;
        if (val !== null && val !== undefined) {
          if (typeof val === 'object' && 'value' in val) {
            incoming = String(val.value);
          } else {
            incoming = String(val);
          }
        }

        if (local !== incoming) {
          try {
            if (incoming !== null) localStorage.setItem(key, incoming);
            else localStorage.removeItem(key);
          } catch (e) {
            console.warn(`[SyncContext] Fallo setItem listener val en ${key}:`, e);
          }
          setSyncPulse(p => p + 1);
        }
      });
      unsubscribes.push(unsub);
    });

    return () => unsubscribes.forEach(u => u());
  }, [currentUser?.uid]);

  const uid = currentUser?.uid ?? null;

  const syncCollection = useCallback(async (key: string, items: unknown[]): Promise<void> => {
    try {
      localStorage.setItem(key, JSON.stringify(items));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {
      console.warn(`[SyncContext] Cuota excedida al guardar localmente ${key}:`, e);
    }
    if (uid) {
      if (!navigator.onLine) {
        markAsDirty(key);
        setSyncPulse(p => p + 1);
      } else {
        try {
          await saveCollection(uid, key, items);
        } catch (e) {
          markAsDirty(key);
          setSyncPulse(p => p + 1);
        }
      }
    }
  }, [uid]);

  const syncDocument = useCallback(async (key: string, data: Record<string, unknown>): Promise<void> => {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
      console.warn(`[SyncContext] Cuota excedida al guardar doc localmente ${key}:`, e);
    }
    if (key === 'subscriptionData') return;
    if (uid) {
      if (!navigator.onLine) {
        markAsDirty(key);
        setSyncPulse(p => p + 1);
      } else {
        try {
          await saveDocument(uid, key, data);
        } catch (e) {
          markAsDirty(key);
          setSyncPulse(p => p + 1);
        }
      }
    }
  }, [uid]);

  const deleteFromCollection = useCallback(async (key: string, id: string | number): Promise<unknown[]> => {
    let current: any[] = [];
    try {
      const raw = localStorage.getItem(key);
      current = safeJsonParse<any[]>(raw, []);
    } catch {
      current = [];
    }
    const updated = current.filter((item: { id: string | number }) => String(item.id) !== String(id));
    await syncCollection(key, updated);
    return updated;
  }, [syncCollection]);

  const actionsValue = useMemo<SyncActionsType>(
    () => ({ syncCollection, syncDocument, deleteFromCollection }),
    [syncCollection, syncDocument, deleteFromCollection]
  );

  const contextValue = useMemo<SyncContextType>(
    () => ({
      syncing,
      lastSync,
      syncReady,
      syncPulse,
      isOnline,
      pendingCount,
      syncCollection,
      syncDocument,
      deleteFromCollection,
    }),
    [syncing, lastSync, syncReady, syncPulse, isOnline, pendingCount, syncCollection, syncDocument, deleteFromCollection]
  );

  return (
    <SyncActionsContext.Provider value={actionsValue}>
      <SyncContext.Provider value={contextValue}>
        {children}
      </SyncContext.Provider>
    </SyncActionsContext.Provider>
  );
};
