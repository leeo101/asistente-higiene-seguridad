import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';

export function useHardwareBackButton() {
  const navigate = useNavigate();

  useEffect(() => {
    // El botón físico de retroceso solo existe en la app nativa (Capacitor Android/iOS).
    // Evita que @capacitor/app cargue el proxy AppWeb en navegadores web/PWA y dispare TypeError.
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    let removeListener: (() => Promise<void> | void) | null = null;

    import('@capacitor/app')
      .then(async ({ App: CapacitorApp }) => {
        if (cancelled) return;
        const handle = await CapacitorApp.addListener('backButton', () => {
          const path = window.location.pathname;
          const isRoot = path === '/' || path === '/login' || path === '/dashboard';

          if (isRoot) {
            CapacitorApp.exitApp();
            return;
          }

          // Si estamos en un formulario "nuevo" o detalle, intentar volver a la lista del módulo
          if (path.endsWith('/nuevo') || path.endsWith('/new')) {
            const parentPath = path.replace(/\/nuevo$/, '').replace(/\/new$/, '');
            navigate(parentPath, { replace: true });
          } else if (path.includes('/inspect/')) {
            const parentPath = path.split('/inspect/')[0];
            navigate(parentPath, { replace: true });
          } else if (path.includes('/editar/')) {
            const parentPath = path.split('/editar/')[0];
            navigate(parentPath, { replace: true });
          } else {
            const pathParts = path.split('/').filter(Boolean);
            if (pathParts.length === 1) {
              navigate('/', { state: { scrollTo: pathParts[0] } });
            } else {
              // En cualquier otro caso, ir a la pantalla anterior en el historial
              navigate(-1);
            }
          }
        });

        if (cancelled) {
          await handle.remove();
        } else {
          removeListener = () => handle.remove();
        }
      })
      .catch((err) => {
        console.warn('[useHardwareBackButton] No se pudo registrar listener nativo:', err);
      });

    return () => {
      cancelled = true;
      if (removeListener) {
        Promise.resolve(removeListener()).catch(() => {});
      }
    };
  }, [navigate]);
}
