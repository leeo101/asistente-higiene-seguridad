import React, { useState } from 'react';
import { CloudCheck, CloudSlash, ArrowsClockwise, WifiHigh } from '@phosphor-icons/react';
import { useSync } from '../contexts/SyncContext';
import { useLanguage } from '../contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function SyncStatusIndicator() {
  const { syncing, lastSync, isOnline, pendingCount, forceSyncNow } = useSync();
  const { t } = useLanguage();
  const [isHovered, setIsHovered] = useState(false);

  const handleManualSync = async () => {
    if (!isOnline || syncing) return;
    const toastId = toast.loading('Sincronizando datos desde la nube...');
    try {
      const count = await forceSyncNow();
      toast.success(
        count > 0
          ? `Sincronización completa (${count} módulos actualizados)`
          : 'Sincronización al día',
        { id: toastId }
      );
    } catch (err: any) {
      toast.error(
        `No se pudo sincronizar: ${err?.message || 'revisá tu conexión'}`,
        { id: toastId }
      );
    }
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative inline-flex items-center"
    >
      <button
        type="button"
        onClick={handleManualSync}
        title="Hacé clic para sincronizar tus datos desde la nube"
        style={{ marginBottom: 0, boxShadow: 'none' }}
        className={`flex items-center justify-center gap-1.5 h-9 sm:h-10 px-2.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
          !isOnline
            ? 'bg-rose-950/80 border-rose-600/60 text-rose-300'
            : syncing
            ? 'bg-amber-950/80 border-amber-500/60 text-amber-300'
            : 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
        }`}
      >
        {!isOnline ? (
          <>
            <CloudSlash size={14} className="text-rose-400" />
            <span className="hidden sm:inline font-mono">{t('status.offline')}</span>
          </>
        ) : syncing ? (
          <>
            <ArrowsClockwise size={14} className="text-amber-400 animate-spin" />
            <span className="hidden sm:inline font-mono">{t('status.syncing')}</span>
          </>
        ) : (
          <>
            <CloudCheck size={14} className="text-emerald-400" />
            <span className="hidden sm:inline font-mono">{t('status.online')}</span>
          </>
        )}

        {pendingCount > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
            {pendingCount}
          </span>
        )}
      </button>

      {/* Popover on hover (solo escritorio para no quedar pegado en touch/iOS) */}
      {isHovered && (
        <div className="hidden md:block absolute right-0 top-full mt-2 w-56 p-3 rounded-lg bg-[#13161B] border border-[#232830] shadow-lg text-xs text-slate-300 z-50 space-y-1.5">
          <div className="flex items-center justify-between font-bold text-white border-b border-[#232830] pb-1">
            <span>Sincronización Nube</span>
            <WifiHigh size={14} className={isOnline ? 'text-emerald-400' : 'text-rose-400'} />
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Estado Conexión:</span>
            <span className={isOnline ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
              {isOnline ? 'Conectado' : 'Sin señal (Offline)'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">En Cola Offline:</span>
            <span className="font-mono text-amber-400">{pendingCount} registro(s)</span>
          </div>
          {lastSync && (
            <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-[#232830]">
              <span>Última Sincro:</span>
              <span>{new Date(lastSync).toLocaleTimeString()}</span>
            </div>
          )}
          <div className="text-[10px] font-mono text-slate-400 pt-1 border-t border-[#232830]">
            Clic en el botón para forzar sincronización.
          </div>
        </div>
      )}
    </div>
  );
}
