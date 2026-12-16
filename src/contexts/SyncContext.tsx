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
  listenToAllUserData
} from '../services/cloudSync';

export interface SyncActionsType {
  syncCollection: (key: string, items: unknown[]) => Promise<void>;
  syncDocument: (key: string, data: Record<string, unknown>) => Promise<void>;
  deleteFromCollection: (key: string, id: string | number) => Promise<unknown[]>;
  forceSyncNow: () => Promise<number>;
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

  // Escucha cambios en tiempo real desde otros dispositivos (1 sola suscripción unificada)
  useEffect(() => {
    if (!currentUser?.uid) return;
    const unsub = listenToAllUserData(currentUser.uid, () => {
      setSyncPulse(p => p + 1);
      window.dispatchEvent(new Event('storage'));
    });
    return () => unsub();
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

  const forceSyncNow = useCallback(async (): Promise<number> => {
    if (!uid) return 0;
    setSyncing(true);
    try {
      await processSyncQueue(uid);
      const count = await pullAllFromCloud(uid);
      setLastSync(new Date());
      setSyncPulse(p => p + 1);
      window.dispatchEvent(new Event('storage'));
      return count;
    } finally {
      setSyncing(false);
    }
  }, [uid]);

  const actionsValue = useMemo<SyncActionsType>(
    () => ({ syncCollection, syncDocument, deleteFromCollection, forceSyncNow }),
    [syncCollection, syncDocument, deleteFromCollection, forceSyncNow]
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
      forceSyncNow,
    }),
    [syncing, lastSync, syncReady, syncPulse, isOnline, pendingCount, syncCollection, syncDocument, deleteFromCollection, forceSyncNow]
  );

  return (
    <SyncActionsContext.Provider value={actionsValue}>
      <SyncContext.Provider value={contextValue}>
        {children}
      </SyncContext.Provider>
    </SyncActionsContext.Provider>
  );
};
