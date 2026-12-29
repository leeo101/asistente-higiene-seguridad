// ROLLBACK TO STABLE VERSION (MARCH 17TH) - TRIGGER VERCEL BUILD
import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import './index.css';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { installStorageQuotaGuard } from './utils/storageHelper';

installStorageQuotaGuard();

// Evitar crashes de React (NotFoundError: removeChild / insertBefore) cuando el traductor
// automático del navegador (Chrome/Google Translate) o extensiones mutan nodos de texto del DOM.
if (typeof Node === 'function' && Node.prototype) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child && child.parentNode !== this) {
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      return newNode;
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };
}

// Recuperación automática cuando un deploy nuevo reemplaza hashes de chunks JS/CSS
// mientras el usuario tenía una pestaña o Service Worker con el index.html anterior.
if (typeof window !== 'undefined') {
  const CHUNK_RELOAD_KEY = 'hys_chunk_reload_ts';
  const recoverFromChunkError = async () => {
    // Nunca borrar la caché de la PWA cuando el usuario está trabajando sin señal (offline)
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const lastTs = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
      if (Date.now() - lastTs < 15000) return;
      window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => r.unregister())));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void recoverFromChunkError();
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = (
      typeof reason === 'string'
        ? reason
        : reason?.message || reason?.name || ''
    );
    if (
      /Failed to fetch dynamically imported module/i.test(msg) ||
      /Importing a module script failed/i.test(msg) ||
      /Loading chunk [\d\w-]+ failed/i.test(msg)
    ) {
      event.preventDefault();
      void recoverFromChunkError();
      return;
    }
    if (
      /recaptcha/i.test(msg) ||
      /tiempo de espera agotado para recaptcha/i.test(msg) ||
      /recaptcha timeout/i.test(msg)
    ) {
      // Prevenir que se propague como error no manejado a la consola y a herramientas de reporte
      event.preventDefault();
      console.warn('[reCAPTCHA] Timeout transitorio de red ignorado:', msg);
    }
  });
}

// Soporta GlitchTip (compatible 100% con el SDK de Sentry) o Sentry vía DSN
const errorTrackingDsn =
  import.meta.env.VITE_GLITCHTIP_DSN || import.meta.env.VITE_SENTRY_DSN;

if (errorTrackingDsn) {
  Sentry.init({
    dsn: errorTrackingDsn,
    environment: import.meta.env.MODE || 'development',
    enabled: import.meta.env.PROD,
    // Desactivamos traces de rendimiento (tracesSampleRate: 0) para no consumir
    // la cuota gratuita mensual de GlitchTip (1.000 eventos/mes) con métricas de carga
    // y reservar el 100% para errores reales.
    tracesSampleRate: 0,
    sendDefaultPii: false,
    ignoreErrors: [
      'int64',
      /int64/i,
      'QuotaExceededError',
      'DOMException: QuotaExceededError',
      /QuotaExceededError/i,
      /excedió la cuota/i,
      /quota.*exceeded/i,
      'NS_ERROR_DOM_QUOTA_REACHED',
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
      'Non-Error promise rejection captured',
      /Script error/i,
      'reCAPTCHA Timeout',
      /reCAPTCHA Timeout/i,
      /Tiempo de espera agotado para reCAPTCHA/i,
      /recaptcha/i,
      'Error invoking postMessage: Java object is gone',
      /Error invoking postMessage: Java object is gone/i,
      /Java object is gone/i,
      /Failed to fetch dynamically imported module/i,
      /Importing a module script failed/i,
      /Loading chunk [\d\w-]+ failed/i,
      /Unable to preload CSS/i,
    ],
    denyUrls: [
      /googlesyndication\.com/i,
      /pagead2?\.googlesyndication\.com/i,
      /pagead/i,
      /doubleclick\.net/i,
      /clarity\.ms/i,
      /chrome-extension:\/\//i,
      /moz-extension:\/\//i,
      /gstatic\.com\/recaptcha/i,
      /google\.com\/recaptcha/i,
      /^iabjs:\/\//i,
      /navigation_performance_logger/i,
    ],
    beforeSend(event, hint) {
      // Ignorar crawlers/bots (ej. meta-webindexer) que abortan chunks JS al redirigir y consumen cuota de GlitchTip
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
      if (/meta-webindexer|facebookexternalhit|googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|applebot|semrushbot|ahrefsbot|mj12bot|bytespider|gptbot/i.test(ua)) {
        return null;
      }

      const error = hint?.originalException;
      const errorMsg =
        (typeof error === 'string'
          ? error
          : (error as any)?.message || (error as any)?.name) ||
        event?.message ||
        '';

      if (
        typeof errorMsg === 'string' &&
        (/int64/i.test(errorMsg) ||
         /quota/i.test(errorMsg) ||
         /excedió la cuota/i.test(errorMsg) ||
         /recaptcha/i.test(errorMsg) ||
         /tiempo de espera agotado/i.test(errorMsg) ||
         /java object is gone/i.test(errorMsg) ||
         /failed to fetch dynamically imported module/i.test(errorMsg) ||
         /importing a module script failed/i.test(errorMsg) ||
         /loading chunk .* failed/i.test(errorMsg))
      ) {
        return null;
      }

      // Filtrar errores causados por scripts externos (AdSense, Clarity, extensiones, reCAPTCHA, WebView de Facebook/Instagram)
      const frames = event.exception?.values?.[0]?.stacktrace?.frames || [];
      const isThirdParty = frames.some((f) => {
        const file = f.filename || '';
        return /googlesyndication|doubleclick|clarity|pagead|rum___|chrome-extension|moz-extension|recaptcha|gstatic\.com|iabjs:\/\/|navigation_performance_logger/i.test(file);
      });

      if (isThirdParty) {
        return null;
      }

      return event;
    },
  });
}

// Fix BFCache issues when returning from external gateways (e.g. MercadoPago)
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});

import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';

if (Capacitor.isNativePlatform()) {
  const originalPrint = window.print;
  window.print = async () => {
    const [{ Printer }, { generatePdfBlob }] = await Promise.all([
      import('@capgo/capacitor-printer'),
      import('./utils/pdfHelper'),
    ]);
    let target = document.querySelector('.isolated-print-target') as HTMLElement;
    
    // Si no hay target aislado, buscar por ID típico de reportes
    if (!target) {
        target = document.getElementById('pdf-content') as HTMLElement;
    }
    
    const targetId = target ? target.id : null;
    
    // Inmediatamente remover las clases visuales feas para que el usuario no vea el "pantallazo"
    // (los componentes agregan esto, nosotros lo sacamos al instante y usamos el clon en background)
    document.body.classList.remove('printing-isolated');
    if (target) {
        target.classList.remove('isolated-print-target');
    }
    
    if (targetId) {
        toast.loading('Generando vista previa...', { id: 'pdf-global' });
        try {
            await new Promise(resolve => setTimeout(resolve, 80));
            const pdfBlob = await generatePdfBlob(targetId);
            const base64Data = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onerror = reject;
                reader.onload = () => resolve(reader.result as string);
                reader.readAsDataURL(pdfBlob);
            });
            
            const base64String = base64Data.split(',')[1];
            toast.dismiss('pdf-global');
            
            await Printer.printBase64({
                data: base64String,
                mimeType: 'application/pdf',
                name: 'Documento.pdf'
            });
        } catch (err) {
            console.error("Global native print error:", err);
            toast.dismiss('pdf-global');
            toast.error("La vista previa falló.");
            originalPrint();
        }
    } else {
        // Fallback si no hay isolated-print-target
        try {
            await Printer.printWebView();
        } catch (err) {
            originalPrint();
        }
    }
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
