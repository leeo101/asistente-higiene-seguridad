import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  Key,
  Fingerprint,
  Smartphone,
  Lock,
  CheckCircle2,
  Mail,
  LogOut,
  RefreshCw,
  AlertTriangle,
  Clock,
  Globe,
  ShieldCheck,
  Send
} from 'lucide-react';
import { sendEmailVerification } from 'firebase/auth';
import toast from 'react-hot-toast';
import { apiFetch } from '../services/apiClient';
import { useAuth } from '../contexts/AuthContext';
import { isError, getErrorMessage } from '../utils/errorUtils';
import ModuleHeader from '../components/ModuleHeader';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

function formatAuthDate(dateStr?: string | null): string {
  if (!dateStr) return 'Sin registro';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'Sin registro';
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getDeviceSummary(): string {
  if (typeof navigator === 'undefined') return 'Navegador web';
  const ua = navigator.userAgent || '';
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Mac OS/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Dispositivo';

  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
    ? 'Chrome'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : /Safari\//i.test(ua)
    ? 'Safari'
    : 'WebView';

  return `${browser} · ${os}`;
}

export default function Security(): React.ReactElement | null {
  useDocumentTitle('Seguridad y Protección de Cuenta');
  const navigate = useNavigate();
  const { currentUser, logout } = useAuth();

  // Estado para enlace de recuperación/cambio de contraseña por email
  const [resetStatus, setResetStatus] = useState({
    type: '' as '' | 'loading' | 'success' | 'error',
    message: '',
    details: '',
    suggestion: ''
  });

  // Estado para verificación de email y refresco de sesión
  const [sendingVerify, setSendingVerify] = useState(false);
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [emailVerifiedState, setEmailVerifiedState] = useState<boolean>(
    Boolean(currentUser?.emailVerified)
  );

  const providers = useMemo(() => {
    const list = currentUser?.providerData?.map((p) => p.providerId) || [];
    return Array.from(new Set(list));
  }, [currentUser]);

  const hasPasswordProvider = providers.includes('password');
  const hasGoogleProvider = providers.includes('google.com');

  const accessMethodLabel = useMemo(() => {
    if (hasGoogleProvider && hasPasswordProvider) return 'Google + Clave';
    if (hasGoogleProvider) return 'Google OAuth';
    if (hasPasswordProvider) return 'Email y Clave';
    return currentUser ? 'Sesión activa' : 'Invitado';
  }, [hasGoogleProvider, hasPasswordProvider, currentUser]);

  const deviceSummary = useMemo(() => getDeviceSummary(), []);

  const handleSendVerificationEmail = async () => {
    if (!currentUser) {
      toast.error('Iniciá sesión para verificar tu correo');
      return;
    }
    setSendingVerify(true);
    try {
      await sendEmailVerification(currentUser);
      toast.success('Correo de verificación enviado. Revisá tu bandeja de entrada o spam.');
    } catch (error: any) {
      const code = error?.code || '';
      if (code === 'auth/too-many-requests') {
        toast.error('Ya enviamos un correo hace poco. Esperá unos minutos antes de reintentar.');
      } else {
        toast.error('No se pudo enviar el correo de verificación.');
      }
    } finally {
      setSendingVerify(false);
    }
  };

  const handleRefreshSession = async () => {
    if (!currentUser) return;
    setRefreshingSession(true);
    try {
      await currentUser.reload();
      await currentUser.getIdToken(true);
      setEmailVerifiedState(Boolean(currentUser.emailVerified));
      toast.success('Credenciales de sesión actualizadas');
    } catch {
      toast.error('No se pudo refrescar la sesión. Verificá tu conexión.');
    } finally {
      setRefreshingSession(false);
    }
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetStatus({
      type: 'loading',
      message: 'Enviando enlace seguro...',
      details: '',
      suggestion: ''
    });

    try {
      const userEmail = currentUser?.email;
      if (!userEmail) throw new Error('Iniciá sesión primero para recuperar o cambiar tu contraseña');

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 40000);

      const response = await apiFetch('/api/forgot-password', {
        method: 'POST',
        auth: false,
        timeoutMs: 40000,
        body: { email: userEmail },
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      const data = await response.json();

      if (response.ok) {
        setResetStatus({
          type: 'success',
          message: 'Enlace enviado con éxito. Revisá tu bandeja de entrada (o spam) para establecer tu nueva contraseña.',
          details: '',
          suggestion: ''
        });
        toast.success('Enlace de cambio de contraseña enviado');
      } else {
        setResetStatus({
          type: 'error',
          message: data.error || 'Error al enviar el enlace de recuperación.',
          details: data.details || '',
          suggestion: data.suggestion || ''
        });
      }
    } catch (error) {
      console.error('[SECURITY] Password reset error:', error);
      const isAbort = isError(error) && error.name === 'AbortError';
      const errorMsg = isAbort
        ? 'El servidor tardó demasiado en responder.'
        : 'Error de conexión con el servidor.';
      setResetStatus({
        type: 'error',
        message: errorMsg,
        details: getErrorMessage(error),
        suggestion: 'Verificá tu conexión a internet o intentá nuevamente en unos instantes.'
      });
    }
  };

  const handleSignOut = async () => {
    try {
      await logout();
      toast.success('Sesión cerrada');
      navigate('/login');
    } catch {
      toast.error('No se pudo cerrar la sesión');
    }
  };

  const isVerified = emailVerifiedState || Boolean(currentUser?.emailVerified);

  return (
    <div
      className="container max-w-5xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{ paddingTop: '6.5rem', paddingBottom: '6.5rem' }}
    >
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Configuración', to: '/settings' },
          { label: 'Seguridad' }
        ]}
        title="Seguridad y Protección de Cuenta"
        subtitle="Gestioná tu contraseña por enlace verificado, verificación de correo, proveedores de acceso y sesión activa."
        action={
          currentUser ? (
            <button
              type="button"
              onClick={handleRefreshSession}
              disabled={refreshingSession}
              className="rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                padding: '0.58rem 0.9rem',
                backgroundColor: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                cursor: refreshingSession ? 'wait' : 'pointer'
              }}
            >
              <RefreshCw size={14} className={refreshingSession ? 'animate-spin' : ''} />
              Refrescar sesión
            </button>
          ) : undefined
        }
      />

      {/* 4 KPIs de Estado de Seguridad */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: isVerified ? '#16A34A' : '#F59E0B' }}
            />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Correo electrónico
            </span>
          </div>
          <p
            className="text-base sm:text-lg font-black m-0"
            style={{ color: isVerified ? '#16A34A' : '#D97706' }}
          >
            {isVerified ? 'Verificado' : 'Sin verificar'}
          </p>
          <span
            className="text-xs block mt-1 truncate"
            style={{ color: 'var(--color-text-light)' }}
            title={currentUser?.email || ''}
          >
            {currentUser?.email || 'Sin sesión'}
          </span>
        </div>

        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#64748B' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Método de acceso
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            {accessMethodLabel}
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Firebase Authentication
          </span>
        </div>

        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#64748B' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Último ingreso
            </span>
          </div>
          <p className="text-sm sm:text-base font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            {formatAuthDate(currentUser?.metadata?.lastSignInTime)}
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            {deviceSummary}
          </span>
        </div>

        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#16A34A' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Conexión y respaldo
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0" style={{ color: '#16A34A' }}>
            TLS / HTTPS
          </p>
          <span className="font-mono text-[11px] block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            UID: {currentUser?.uid ? `${currentUser.uid.slice(0, 10)}...` : '—'}
          </span>
        </div>
      </div>

      {/* Alerta de Verificación de Correo (solo si falta verificar) */}
      {currentUser && !isVerified && (
        <div
          className="rounded-lg p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.08)',
            border: '1px solid rgba(245, 158, 11, 0.35)'
          }}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" style={{ color: '#D97706' }} />
            <div>
              <p className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Tu correo electrónico todavía no está verificado
              </p>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-light)' }}>
                Verificá <strong>{currentUser.email}</strong> para proteger la recuperación de tu cuenta y asegurar tus respaldos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSendVerificationEmail}
            disabled={sendingVerify}
            className="rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
            style={{
              marginBottom: 0,
              boxShadow: 'none',
              padding: '0.55rem 0.95rem',
              backgroundColor: '#F59E0B',
              color: '#0B0D10',
              border: '1px solid #D97706',
              cursor: sendingVerify ? 'wait' : 'pointer'
            }}
          >
            <Send size={13} />
            {sendingVerify ? 'Enviando...' : 'Enviar verificación'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Columna Izquierda: Cambio de Contraseña por Enlace + Protección Adicional */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Cambio de Contraseña mediante Enlace al Correo */}
          <div
            className="rounded-lg p-5"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text-light)'
                }}
              >
                <Key size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Cambiar o restablecer contraseña
                </h2>
                <p className="text-xs m-0" style={{ color: 'var(--color-text-light)' }}>
                  Validación por enlace seguro de un solo uso enviado a tu correo electrónico
                </p>
              </div>
            </div>

            <div
              className="rounded-md p-3.5 mb-4 flex items-center justify-between gap-3 flex-wrap"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)'
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Mail size={15} className="shrink-0" style={{ color: 'var(--color-text-light)' }} />
                <div className="min-w-0">
                  <span
                    className="font-mono text-[10px] font-bold uppercase block"
                    style={{ color: 'var(--color-text-light)' }}
                  >
                    Casilla de destino
                  </span>
                  <strong className="text-xs sm:text-sm block truncate" style={{ color: 'var(--color-text)' }}>
                    {currentUser?.email || 'Modo sin conexión / Invitado'}
                  </strong>
                </div>
              </div>
              <span
                className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text-light)'
                }}
              >
                EXPIRA EN 1 HORA
              </span>
            </div>

            <p className="text-xs leading-relaxed m-0 mb-4" style={{ color: 'var(--color-text-light)' }}>
              Al tocar el botón, te enviamos un correo con un enlace verificado hacia{' '}
              <span className="font-mono">asistentehs.com/reset-password</span> donde podrás definir tu nueva contraseña cumpliendo los requisitos de seguridad.
            </p>

            <form onSubmit={handleSendResetEmail}>
              {resetStatus.message && (
                <div
                  className="p-3.5 rounded-lg border text-xs font-semibold mb-4 flex flex-col gap-1"
                  style={{
                    backgroundColor:
                      resetStatus.type === 'error'
                        ? 'rgba(220, 38, 38, 0.08)'
                        : resetStatus.type === 'success'
                        ? 'rgba(22, 163, 74, 0.08)'
                        : 'var(--color-background)',
                    color:
                      resetStatus.type === 'error'
                        ? '#DC2626'
                        : resetStatus.type === 'success'
                        ? '#16A34A'
                        : 'var(--color-text)',
                    borderColor:
                      resetStatus.type === 'error'
                        ? 'rgba(220, 38, 38, 0.3)'
                        : resetStatus.type === 'success'
                        ? 'rgba(22, 163, 74, 0.3)'
                        : 'var(--color-border)'
                  }}
                >
                  <div className="flex items-center gap-2">
                    {resetStatus.type === 'success' && <CheckCircle2 size={14} className="shrink-0" />}
                    <span>{resetStatus.message}</span>
                  </div>
                  {resetStatus.details && <p className="m-0 opacity-80">Detalle: {resetStatus.details}</p>}
                  {resetStatus.suggestion && <p className="m-0 opacity-90">{resetStatus.suggestion}</p>}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={!currentUser?.email || resetStatus.type === 'loading' || resetStatus.type === 'success'}
                  className="rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2"
                  style={{
                    marginBottom: 0,
                    boxShadow: 'none',
                    padding: '0.65rem 1.15rem',
                    backgroundColor: resetStatus.type === 'success' ? '#16A34A' : '#F59E0B',
                    color: resetStatus.type === 'success' ? '#FFFFFF' : '#0B0D10',
                    border: resetStatus.type === 'success' ? '1px solid #15803D' : '1px solid #D97706',
                    cursor:
                      !currentUser?.email || resetStatus.type === 'loading' || resetStatus.type === 'success'
                        ? 'not-allowed'
                        : 'pointer',
                    opacity: !currentUser?.email ? 0.5 : 1
                  }}
                >
                  {resetStatus.type === 'loading' ? (
                    'Enviando enlace...'
                  ) : resetStatus.type === 'success' ? (
                    <>
                      <CheckCircle2 size={15} /> Enlace enviado
                    </>
                  ) : (
                    <>
                      <Send size={15} /> Enviar enlace por correo
                    </>
                  )}
                </button>

                {resetStatus.type === 'success' && (
                  <button
                    type="button"
                    onClick={() =>
                      setResetStatus({ type: '', message: '', details: '', suggestion: '' })
                    }
                    className="rounded-lg text-xs font-bold"
                    style={{
                      marginBottom: 0,
                      boxShadow: 'none',
                      padding: '0.6rem 0.9rem',
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      cursor: 'pointer'
                    }}
                  >
                    Reenviar enlace
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Seguridad Avanzada del Dispositivo */}
          <div
            className="rounded-lg p-5"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text-light)'
                }}
              >
                <Smartphone size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Protección adicional del dispositivo
                </h2>
                <p className="text-xs m-0" style={{ color: 'var(--color-text-light)' }}>
                  Controles planificados para teléfonos y tablets corporativas
                </p>
              </div>
            </div>

            <div className="flex flex-col divide-y" style={{ borderColor: 'var(--color-border)' }}>
              {[
                {
                  key: 'biometrics',
                  Icon: Fingerprint,
                  title: 'Desbloqueo biométrico',
                  desc: 'Validación nativa con huella o rostro en la app móvil'
                },
                {
                  key: 'twoFactor',
                  Icon: Lock,
                  title: 'Verificación en dos pasos (2FA)',
                  desc: 'Autenticación multifactor (TOTP / SMS) en Firebase Auth'
                }
              ].map(({ key, Icon, title, desc }) => (
                <div key={key} className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-light)'
                      }}
                    >
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold m-0 truncate" style={{ color: 'var(--color-text)' }}>
                        {title}
                      </p>
                      <p className="text-[11px] m-0 mt-0.5 leading-snug" style={{ color: 'var(--color-text-light)' }}>
                        {desc}
                      </p>
                    </div>
                  </div>

                  <span
                    className="font-mono shrink-0 px-2 py-0.5 rounded text-[10px] font-bold uppercase"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text-light)'
                    }}
                  >
                    Próximamente
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Columna Derecha: Sesión Activa y Proveedores */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div
            className="rounded-lg p-5"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="flex items-center gap-2.5 mb-4">
              <div
                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text-light)'
                }}
              >
                <ShieldCheck size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Sesión y proveedores vinculados
                </h2>
                <p className="text-xs m-0" style={{ color: 'var(--color-text-light)' }}>
                  Información técnica del acceso actual
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs mb-4">
              <div
                className="flex items-center justify-between gap-2 p-2.5 rounded-md"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <span className="flex items-center gap-1.5" style={{ color: 'var(--color-text-light)' }}>
                  <Globe size={13} /> Dispositivo actual
                </span>
                <strong style={{ color: 'var(--color-text)' }}>{deviceSummary}</strong>
              </div>

              <div
                className="flex items-center justify-between gap-2 p-2.5 rounded-md"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <span className="flex items-center gap-1.5" style={{ color: 'var(--color-text-light)' }}>
                  <Clock size={13} /> Cuenta creada
                </span>
                <strong style={{ color: 'var(--color-text)' }}>
                  {formatAuthDate(currentUser?.metadata?.creationTime)}
                </strong>
              </div>

              <div
                className="flex items-center justify-between gap-2 p-2.5 rounded-md"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <span className="flex items-center gap-1.5" style={{ color: 'var(--color-text-light)' }}>
                  <Shield size={13} /> Proveedores activos
                </span>
                <div className="flex items-center gap-1.5">
                  {hasGoogleProvider && (
                    <span
                      className="font-mono text-[10px] font-bold px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)'
                      }}
                    >
                      GOOGLE
                    </span>
                  )}
                  {hasPasswordProvider && (
                    <span
                      className="font-mono text-[10px] font-bold px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)'
                      }}
                    >
                      CLAVE
                    </span>
                  )}
                  {!hasGoogleProvider && !hasPasswordProvider && (
                    <span className="font-mono text-[10px]" style={{ color: 'var(--color-text-light)' }}>
                      —
                    </span>
                  )}
                </div>
              </div>
            </div>

            {currentUser && (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  padding: '0.6rem 0.9rem',
                  backgroundColor: 'var(--color-background)',
                  color: '#DC2626',
                  border: '1px solid rgba(220, 38, 38, 0.35)',
                  cursor: 'pointer'
                }}
              >
                <LogOut size={14} /> Cerrar sesión en este dispositivo
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Nota sobria de cifrado */}
      <div
        className="mt-5 p-3.5 rounded-lg flex items-center justify-center gap-2 text-center"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <Lock size={14} className="shrink-0" style={{ color: 'var(--color-text-light)' }} />
        <p className="text-xs m-0" style={{ color: 'var(--color-text-light)' }}>
          Todas las comunicaciones, credenciales y respaldos en la nube se transmiten mediante conexiones cifradas TLS / HTTPS.
        </p>
      </div>
    </div>
  );
}
