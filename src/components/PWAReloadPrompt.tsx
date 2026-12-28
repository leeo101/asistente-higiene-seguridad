import React, { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X, Sparkles, CheckCircle2 } from 'lucide-react';

const DISMISSED_SW_KEY = 'pwa_last_handled_sw_url';
const UPDATE_COOLDOWN_KEY = 'pwa_just_updated_ts';

export default function PWAReloadPrompt(): React.ReactElement | null {
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      const ts = Number(sessionStorage.getItem(UPDATE_COOLDOWN_KEY) || '0');
      // Si acabamos de actualizar hace menos de 30 segundos, no volver a mostrar el cartel
      if (ts && Date.now() - ts < 30000) return true;
    } catch {}
    return false;
  });

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(swUrl, registration) {
      if (registration) {
        swRegistrationRef.current = registration;
      }
      // Si este SW en espera ya fue aplicado o descartado en esta sesión, no mostrar de nuevo
      try {
        const waitingUrl = registration?.waiting?.scriptURL || swUrl;
        const alreadyHandled = sessionStorage.getItem(DISMISSED_SW_KEY);
        if (alreadyHandled && waitingUrl && alreadyHandled === waitingUrl) {
          setNeedRefresh(false);
        }
      } catch {}
    },
    onRegisterError(error) {
      console.error('[PWA] SW registration error', error);
    }
  });

  useEffect(() => {
    if (!needRefresh) return;
    // Verificar que realmente exista un Service Worker en estado "waiting" (nueva versión real)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration('/').then((reg) => {
        if (reg) {
          swRegistrationRef.current = reg;
          const waitingUrl = reg.waiting?.scriptURL;
          const alreadyHandled = sessionStorage.getItem(DISMISSED_SW_KEY);
          if (waitingUrl && alreadyHandled === waitingUrl) {
            setHidden(true);
            setNeedRefresh(false);
          }
        }
      }).catch(() => {});
    }
  }, [needRefresh, setNeedRefresh]);

  if (!needRefresh || hidden) return null;

  const markHandled = () => {
    try {
      sessionStorage.setItem(UPDATE_COOLDOWN_KEY, String(Date.now()));
      const waitingUrl = swRegistrationRef.current?.waiting?.scriptURL;
      if (waitingUrl) {
        sessionStorage.setItem(DISMISSED_SW_KEY, waitingUrl);
      }
    } catch {}
  };

  const handleDismiss = () => {
    markHandled();
    setHidden(true);
    setNeedRefresh(false);
  };

  const handleUpdate = async () => {
    // 1. Ocultar el cartel en el acto al hacer clic
    markHandled();
    setHidden(true);
    setNeedRefresh(false);

    try {
      // 2. Enviar SKIP_WAITING al Service Worker en espera para que active la nueva versión
      const reg = swRegistrationRef.current || (await navigator.serviceWorker?.getRegistration('/'));
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      await updateServiceWorker(true);
    } catch {
      // ignore
    }

    // 3. Recargar la página con la versión nueva activa
    setTimeout(() => {
      window.location.reload();
    }, 250);
  };

  return (
    <div
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 right-4 md:right-6 z-[9999999] p-4 flex flex-col gap-3"
      style={{
        width: 'calc(100% - 32px)',
        maxWidth: '370px',
        background: 'rgba(15, 23, 42, 0.97)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        border: '1.5px solid rgba(59, 130, 246, 0.55)',
        borderRadius: '20px',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55), 0 0 25px rgba(59, 130, 246, 0.25)',
        color: '#ffffff',
        animation: 'slideUpBounce 0.35s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      <style>{`
        @keyframes slideUpBounce {
          from { opacity: 0; transform: translateY(20px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="flex items-center justify-center text-blue-400 shrink-0"
            style={{
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.25), rgba(37, 99, 235, 0.1))',
              border: '1px solid rgba(59, 130, 246, 0.4)',
              width: '42px',
              height: '42px',
              borderRadius: '12px'
            }}
          >
            <RefreshCw size={20} />
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-[0.62rem] font-black tracking-widest text-blue-400 uppercase flex items-center gap-1">
                 ACTUALIZACIÓN DEL SISTEMA
              </span>
            </div>
            <h4 className="m-0 text-white text-[0.92rem] font-black leading-tight">
              Nueva versión disponible
            </h4>
            <p className="m-0 text-slate-300 text-[0.75rem] leading-snug mt-0.5 font-medium">
              Tocá actualizar para aplicar los últimos cambios y mejoras.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          title="Cerrar aviso"
          className="bg-transparent border-none text-slate-400 hover:text-white cursor-pointer p-1 transition-colors shrink-0"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleDismiss}
          className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700 cursor-pointer transition-colors"
        >
          Más tarde
        </button>
        <button
          type="button"
          onClick={handleUpdate}
          style={{
            background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
            color: '#ffffff',
            boxShadow: '0 4px 15px rgba(59, 130, 246, 0.4)'
          }}
          className="flex-1 border-none py-2.5 px-4 rounded-xl font-black text-xs cursor-pointer flex items-center justify-center gap-1.5 tracking-wide uppercase hover:brightness-110 transition-all"
        >
          <CheckCircle2 size={15} />
          <span>Actualizar ahora</span>
        </button>
      </div>
    </div>
  );
}
