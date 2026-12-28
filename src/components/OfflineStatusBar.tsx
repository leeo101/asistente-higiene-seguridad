import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw, CloudUpload, X } from 'lucide-react';
import { useSync } from '../contexts/SyncContext';
import { useAuth } from '../contexts/AuthContext';
import { processSyncQueue } from '../services/cloudSync';
import toast from 'react-hot-toast';

export default function OfflineStatusBar(): React.ReactElement | null {
  const { isOnline, pendingCount, syncing } = useSync();
  const { currentUser } = useAuth();
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  // Si vuelve a cambiar el estado de conexión, permitir mostrar el aviso si pasa a offline
  useEffect(() => {
    if (!isOnline) {
      setIsDismissed(false);
    }
  }, [isOnline]);

  // Si está online y no hay cambios pendientes, o si el usuario lo cerró con la X (tanto online como offline), ocultarlo
  if (isOnline && pendingCount === 0) return null;
  if (isDismissed) return null;

  const handleManualSync = async () => {
    if (!currentUser) return;
    if (!isOnline) {
      toast.error('No hay conexión a internet disponible en este momento');
      return;
    }

    setIsManualSyncing(true);
    const toastId = toast.loading('Sincronizando cambios con la nube...');
    try {
      await processSyncQueue(currentUser.uid);
      toast.success('¡Todos los datos han sido sincronizados correctamente! ☁️', { id: toastId });
      setIsDismissed(true);
    } catch (e) {
      console.error('Error during manual sync:', e);
      toast.error('Hubo un error al sincronizar. Se reintentará automáticamente.', { id: toastId });
    } finally {
      setIsManualSyncing(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 'calc(104px + env(safe-area-inset-top, 0px))',
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'calc(100% - 24px)',
        maxWidth: '480px',
        zIndex: 10050
      }}
      className="no-print animate-in fade-in duration-200"
    >
      <div
        className={`p-3 sm:p-3.5 rounded-2xl shadow-2xl border backdrop-blur-md flex items-center justify-between gap-2.5 text-xs ${
          !isOnline
            ? 'bg-amber-950/95 text-amber-100 border-amber-500/60 shadow-amber-950/50'
            : 'bg-slate-900/95 text-blue-100 border-blue-500/60 shadow-slate-950/50'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              !isOnline ? 'bg-amber-500/20 text-amber-400' : 'bg-blue-500/20 text-blue-400'
            }`}
          >
            {!isOnline ? (
              <WifiOff size={18} className="animate-pulse" />
            ) : (
              <CloudUpload size={18} className={isManualSyncing || syncing ? 'animate-bounce' : ''} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-black text-white text-xs">
                {!isOnline ? 'Modo Fuera de Línea' : 'Sincronización Pendiente'}
              </span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-white/15 text-white">
                  {pendingCount} en cola
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 m-0 mt-0.5 truncate">
              {!isOnline
                ? 'Tus datos se guardan en el dispositivo'
                : 'Conexión lista. Podés sincronizar ahora.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOnline && pendingCount > 0 && (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isManualSyncing || syncing}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-extrabold text-[11px] flex items-center gap-1.5 transition-all cursor-pointer border-none shadow-sm disabled:opacity-50"
            >
              <RefreshCw size={12} className={isManualSyncing || syncing ? 'animate-spin' : ''} />
              Subir
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsDismissed(true)}
            title="Cerrar aviso"
            aria-label="Ocultar aviso"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15 shrink-0"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
