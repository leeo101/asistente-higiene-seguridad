import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Bug } from 'lucide-react';
import * as Sentry from '@sentry/react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  isResetting: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    isResetting: false
  };

  public static getDerivedStateFromError(error: unknown): Partial<State> {
    const normalized = error instanceof Error ? error : new Error(String(error || 'Error inesperado'));
    return { hasError: true, error: normalized };
  }

  public override componentDidCatch(error: unknown, errorInfo: ErrorInfo) {
    const normalized = error instanceof Error ? error : new Error(String(error || 'Error inesperado'));
    console.error('Uncaught error:', normalized, errorInfo);
    this.setState({ errorInfo });

    // Reportar a servicio de monitoreo Sentry / GlitchTip
    Sentry.captureException(normalized, {
      extra: { componentStack: errorInfo.componentStack }
    });
  }

  public handleReset = async () => {
    // NO limpiar hasError antes de recargar: desmontar el fallback antes de reload()
    // provoca que React 18 re-renderice un React.lazy roto (TypeError: C._result.default en Safari iOS).
    if (this.state.isResetting) return;
    this.setState({ isResetting: true });

    try {
      const cleanup = async () => {
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
        }
        if (typeof window !== 'undefined' && 'caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
        }
      };
      // Timeout de seguridad para que iOS Safari nunca quede colgado esperando SW/caches
      await Promise.race([
        cleanup(),
        new Promise((resolve) => setTimeout(resolve, 1500))
      ]);
    } catch {
      // ignore
    }
    window.location.reload();
  };

  public override render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#0B0D10] text-white">
          <div className="max-w-lg w-full text-center bg-[#14181F] rounded-lg p-8 sm:p-10 shadow-2xl border border-white/10">
            <div className="w-16 h-16 mx-auto mb-5 bg-[#DC2626]/15 border border-[#DC2626]/35 rounded-lg flex items-center justify-center">
              <AlertTriangle size={32} className="text-[#DC2626]" />
            </div>

            <h1 className="text-2xl font-black mb-2.5 m-0 text-white">
              Oops! Algo salió mal
            </h1>

            <p className="text-sm leading-relaxed mb-7 text-slate-300">
              Ha ocurrido un error inesperado al cargar este módulo. No te preocupes, nuestro equipo ha sido notificado.
            </p>

            {import.meta.env.DEV && this.state.error && (
              <div className="bg-[#0B0D10] border border-white/10 rounded-md p-4 mb-6 text-left text-xs font-mono max-h-[50dvh] overflow-auto">
                <div className="text-[#DC2626] mb-2">
                  <Bug size={14} className="inline mr-1.5" />
                  {this.state.error.toString()}
                </div>
                {this.state.errorInfo && (
                  <div className="text-slate-400 mt-2 whitespace-pre-wrap">
                    {this.state.errorInfo.componentStack}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-3 justify-center">
              <button
                type="button"
                disabled={this.state.isResetting}
                onClick={this.handleReset}
                className="px-5 py-3 bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-70 text-[#0B0D10] border-none rounded-md font-black text-xs uppercase tracking-wider cursor-pointer flex items-center gap-2 transition-colors"
              >
                <RefreshCw size={16} className={this.state.isResetting ? 'animate-spin' : ''} />
                {this.state.isResetting ? 'Recargando...' : 'Recargar página'}
              </button>

              <button
                type="button"
                disabled={this.state.isResetting}
                onClick={() => window.history.back()}
                className="px-5 py-3 bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white border border-white/15 rounded-md font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors"
              >
                Volver atrás
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
