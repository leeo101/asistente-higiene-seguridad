import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Crown, ArrowRight, Clock, ShieldAlert, Sparkles, X } from 'lucide-react';
import { usePaywall } from '../hooks/usePaywall';
import { useAuth } from '../contexts/AuthContext';

export default function SubscriptionRenewalBanner() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { isPro, isAdmin, daysRemaining, isExpiringSoon, isExpired, expiryDate } = usePaywall();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isDismissed = sessionStorage.getItem('dismissed_renewal_banner') === 'true';
    setDismissed(isDismissed);
  }, []);

  if (!currentUser || isAdmin || dismissed || location.pathname === '/subscribe' || location.pathname === '/login') {
    return null;
  }

  const shouldShow = isExpiringSoon || isExpired;
  if (!shouldShow) return null;

  const handleDismiss = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    sessionStorage.setItem('dismissed_renewal_banner', 'true');
    setDismissed(true);
  };

  const formattedExpiry = expiryDate
    ? expiryDate.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'próximamente';

  // Porcentaje visual de la barra de tiempo restante (sobre ventana de 7 días)
  const progressPct = isExpiringSoon
    ? Math.max(8, Math.min(100, Math.round((daysRemaining / 7) * 100)))
    : 0;

  return (
    <div
      className="no-print w-full z-[9990] px-3 sm:px-6"
      style={{
        display: 'flex',
        justifyContent: 'center',
        paddingTop: '5.5rem',
        paddingBottom: '0.25rem'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '960px',
          margin: '0 auto',
          background: isExpiringSoon
            ? 'linear-gradient(135deg, #0b1120 0%, #172554 55%, #1e1b4b 100%)'
            : 'linear-gradient(135deg, #1a0b12 0%, #450a0a 55%, #1e1b4b 100%)',
          color: '#ffffff',
          border: isExpiringSoon
            ? '1.5px solid rgba(251, 191, 36, 0.55)'
            : '1.5px solid rgba(248, 113, 113, 0.65)',
          borderRadius: '20px',
          padding: '16px 20px',
          boxShadow: isExpiringSoon
            ? '0 18px 40px -10px rgba(245, 158, 11, 0.25), 0 8px 20px rgba(0,0,0,0.45)'
            : '0 18px 40px -10px rgba(239, 68, 68, 0.3), 0 8px 20px rgba(0,0,0,0.5)',
          position: 'relative',
          overflow: 'hidden'
        }}
        className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        {/* Brillo ambiental sutil */}
        <div
          style={{
            position: 'absolute',
            top: '-40px',
            right: '-20px',
            width: '180px',
            height: '180px',
            background: isExpiringSoon
              ? 'radial-gradient(circle, rgba(251,191,36,0.18) 0%, transparent 70%)'
              : 'radial-gradient(circle, rgba(248,113,113,0.2) 0%, transparent 70%)',
            pointerEvents: 'none'
          }}
        />

        {/* Icono y Contenido */}
        <div className="flex items-start sm:items-center gap-3.5 w-full sm:w-auto text-left relative z-10 flex-1 min-w-0">
          <div
            style={{
              background: isExpiringSoon
                ? 'linear-gradient(135deg, rgba(251, 191, 36, 0.25), rgba(245, 158, 11, 0.12))'
                : 'linear-gradient(135deg, rgba(248, 113, 113, 0.28), rgba(220, 38, 38, 0.14))',
              border: isExpiringSoon
                ? '1px solid rgba(251, 191, 36, 0.5)'
                : '1px solid rgba(248, 113, 113, 0.55)',
              borderRadius: '14px',
              width: '46px',
              height: '46px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 6px 14px rgba(0,0,0,0.25)'
            }}
          >
            {isExpiringSoon ? <Crown size={23} color="#fbbf24" /> : <ShieldAlert size={23} color="#f87171" />}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span
                style={{
                  color: isExpiringSoon ? '#fde68a' : '#fecaca',
                  fontSize: '0.95rem',
                  fontWeight: 900,
                  letterSpacing: '-0.01em'
                }}
              >
                {isExpiringSoon
                  ? 'Tu versión PRO está por finalizar'
                  : 'Tu mes de versión PRO ha finalizado'}
              </span>
              <span
                style={{
                  backgroundColor: isExpiringSoon ? 'rgba(251, 191, 36, 0.2)' : 'rgba(239, 68, 68, 0.25)',
                  border: isExpiringSoon
                    ? '1px solid rgba(251, 191, 36, 0.45)'
                    : '1px solid rgba(248, 113, 113, 0.5)',
                  color: isExpiringSoon ? '#fef3c7' : '#fee2e2',
                  fontSize: '0.68rem',
                  fontWeight: 900,
                  padding: '2px 9px',
                  borderRadius: '9999px',
                  textTransform: 'uppercase',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Clock size={11} />
                {isExpiringSoon
                  ? daysRemaining === 1
                    ? 'Último día'
                    : `Quedan ${daysRemaining} días`
                  : 'Plan vencido'}
              </span>
            </div>

            <p style={{ color: '#cbd5e1', fontSize: '0.79rem', fontWeight: 500, margin: 0, lineHeight: 1.45 }}>
              {isExpiringSoon ? (
                <>
                  Vence el <strong style={{ color: '#fbbf24' }}>{formattedExpiry}</strong>. Renová tu plan por{' '}
                  <strong style={{ color: '#ffffff' }}>$2 USD/mes (en Pesos al cambio del día)</strong> para seguir exportando PDFs con tu logo, QR y herramientas IA sin interrupciones.
                </>
              ) : (
                <>
                  Tu suscripción venció el <strong style={{ color: '#fca5a5' }}>{formattedExpiry}</strong>. Tus archivos siguen guardados de forma segura; reactivá tu plan PRO para volver a exportar PDFs oficiales y usar la IA.
                </>
              )}
            </p>

            {/* Barra de progreso visual cuando está por vencer */}
            {isExpiringSoon && (
              <div
                style={{
                  marginTop: '8px',
                  height: '5px',
                  width: '100%',
                  maxWidth: '320px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${progressPct}%`,
                    borderRadius: '999px',
                    background: daysRemaining <= 2
                      ? 'linear-gradient(90deg, #ef4444, #f97316)'
                      : 'linear-gradient(90deg, #f59e0b, #fde047)',
                    transition: 'width 0.4s ease'
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Botones de Acción */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0 justify-end relative z-10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate('/subscribe');
            }}
            style={{
              marginBottom: 0,
              background: isExpiringSoon
                ? 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)'
                : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              color: isExpiringSoon ? '#0f172a' : '#ffffff',
              fontWeight: 900,
              fontSize: '0.8rem',
              padding: '0.65rem 1.15rem',
              borderRadius: '12px',
              border: 'none',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.45rem',
              boxShadow: isExpiringSoon
                ? '0 6px 18px rgba(245, 158, 11, 0.35)'
                : '0 6px 18px rgba(239, 68, 68, 0.35)',
              whiteSpace: 'nowrap'
            }}
            className="flex-1 sm:flex-initial hover:brightness-110 transition-all"
          >
            <Sparkles size={15} />
            <span>{isExpiringSoon ? 'Renovar PRO ahora' : 'Reactivar PRO'}</span>
            <ArrowRight size={14} />
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            title="Ocultar aviso por esta sesión"
            aria-label="Cerrar aviso"
            style={{
              marginBottom: 0,
              backgroundColor: 'rgba(255,255,255,0.08)',
              color: '#cbd5e1',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: '12px',
              width: '38px',
              height: '38px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
            className="hover:bg-white/15 hover:text-white transition-colors"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
