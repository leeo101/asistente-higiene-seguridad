import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowLeft, ShieldCheck, Check } from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { auth } from '../firebase';
import { confirmPasswordReset, verifyPasswordResetCode, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import toast from 'react-hot-toast';
import { getErrorCode } from '../utils/errorUtils';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ResetPassword(): React.ReactElement | null {
  useDocumentTitle('Restablecer Contraseña');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const oobCode = searchParams.get('oobCode') || searchParams.get('token');

  const [verifiedEmail, setVerifiedEmail] = useState<string>('');
  const [checkingCode, setCheckingCode] = useState<boolean>(!!oobCode);
  const [codeInvalid, setCodeInvalid] = useState<boolean>(!oobCode);

  const [passwords, setPasswords] = useState({ new: '', confirm: '' });
  const [showPass, setShowPass] = useState({ new: false, confirm: false });
  const [status, setStatus] = useState<{ type: string; message: string }>({ type: '', message: '' });

  useEffect(() => {
    if (!oobCode) {
      setCodeInvalid(true);
      setCheckingCode(false);
      setStatus({ type: 'error', message: 'El enlace de recuperación no es válido o ya venció.' });
      return;
    }

    let mounted = true;
    verifyPasswordResetCode(auth, oobCode)
      .then((email) => {
        if (!mounted) return;
        setVerifiedEmail(email);
        setCodeInvalid(false);
      })
      .catch(() => {
        if (!mounted) return;
        setCodeInvalid(true);
        setStatus({
          type: 'error',
          message: 'Este enlace ya fue utilizado o expiró. Solicitá uno nuevo desde el inicio de sesión.'
        });
      })
      .finally(() => {
        if (mounted) setCheckingCode(false);
      });

    return () => {
      mounted = false;
    };
  }, [oobCode]);

  const rules = {
    length: passwords.new.length >= 8,
    upper: /[A-Z]/.test(passwords.new),
    lower: /[a-z]/.test(passwords.new),
    num: /[0-9]/.test(passwords.new),
    special: /[!@#$%^&*(),.?":{}|<>_\-+=[\]\\;'`~]/.test(passwords.new)
  };
  const allRulesOk = rules.length && rules.upper && rules.lower && rules.num && rules.special;

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oobCode) return;

    if (passwords.new !== passwords.confirm) {
      setStatus({ type: 'error', message: 'Las contraseñas no coinciden.' });
      return;
    }
    if (!allRulesOk) {
      setStatus({ type: 'error', message: 'Completá todos los requisitos de seguridad de la contraseña.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Actualizando tu contraseña...' });

    try {
      const email = verifiedEmail || (await verifyPasswordResetCode(auth, oobCode));
      await confirmPasswordReset(auth, oobCode, passwords.new);

      const userName = auth.currentUser?.displayName || (() => {
        try {
          const pd = JSON.parse(localStorage.getItem('personalData') || '{}');
          return pd.name || '';
        } catch {
          return '';
        }
      })();

      // Notificar por correo usando un token Firebase autenticado (previene open relay)
      try {
        const cred = await signInWithEmailAndPassword(auth, email, passwords.new);
        const idToken = await cred.user.getIdToken();
        await apiFetch('/api/send-password-changed-email', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
          body: { name: cred.user.displayName || userName }
        }).catch(() => {});
        await signOut(auth).catch(() => {});
      } catch {
        // Si falla la notificación secundaria, no bloquear el éxito del cambio de clave
      }

      setStatus({ type: 'success', message: 'Tu contraseña se actualizó correctamente. Redirigiendo...' });
      toast.success('Contraseña actualizada con éxito');
      setTimeout(() => navigate('/login'), 2200);
    } catch (error) {
      console.error('Firebase Reset Error:', error);
      const code = getErrorCode(error);
      let errorMessage = 'El enlace expiró o ya fue utilizado.';
      if (code === 'auth/weak-password') {
        errorMessage =
          'La contraseña es muy débil. Usá al menos 8 caracteres con mayúscula, minúscula, número y símbolo.';
      } else if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
        errorMessage = 'El enlace de recuperación es inválido o caducó. Pedí uno nuevo.';
      }
      setStatus({ type: 'error', message: errorMessage });
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 sm:p-6"
      style={{
        backgroundColor: 'var(--color-background)',
        color: 'var(--color-text)'
      }}
    >
      <div
        className="w-full max-w-[440px] rounded-lg overflow-hidden"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        {/* Franja superior Industrial Técnico */}
        <div
          className="px-6 py-5 text-center"
          style={{
            backgroundColor: '#0F172A',
            borderBottom: '3px solid #F59E0B',
            color: '#F8FAFC'
          }}
        >
          <div className="inline-flex items-center justify-center mb-3">
            <img
              src="/logo.png?v=3"
              alt="Asistente HYS"
              className="h-11 w-auto object-contain"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>
          <div
            className="font-mono text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded mb-2"
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.14)',
              color: '#F59E0B',
              border: '1px solid rgba(245, 158, 11, 0.3)'
            }}
          >
            <ShieldCheck size={12} /> SEGURIDAD DE CUENTA · ASISTENTE HYS
          </div>
          <h1 className="text-xl font-black m-0" style={{ color: '#F8FAFC' }}>
            Nueva Contraseña
          </h1>
          {verifiedEmail ? (
            <p className="text-xs mt-1.5 m-0" style={{ color: '#CBD5E1' }}>
              Cuenta: <strong style={{ color: '#F59E0B' }}>{verifiedEmail}</strong>
            </p>
          ) : (
            <p className="text-xs mt-1.5 m-0" style={{ color: '#94A3B8' }}>
              Definí una clave segura para acceder a tu cuenta
            </p>
          )}
        </div>

        <div className="p-6">
          {checkingCode ? (
            <div className="py-10 text-center text-sm font-semibold" style={{ color: 'var(--color-text-light)' }}>
              Verificando enlace de seguridad...
            </div>
          ) : codeInvalid ? (
            <div
              className="p-5 rounded-lg text-center space-y-3"
              style={{
                backgroundColor: 'rgba(220, 38, 38, 0.08)',
                border: '1px solid rgba(220, 38, 38, 0.3)'
              }}
            >
              <AlertCircle size={30} className="mx-auto" style={{ color: '#DC2626' }} />
              <p className="text-sm font-semibold m-0 leading-relaxed" style={{ color: 'var(--color-text)' }}>
                {status.message || 'El enlace de restablecimiento no es válido o venció.'}
              </p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="w-full rounded-lg text-sm font-bold"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  padding: '0.7rem 1rem',
                  backgroundColor: '#F59E0B',
                  color: '#0B0D10',
                  border: '1px solid #D97706',
                  cursor: 'pointer'
                }}
              >
                Solicitar un nuevo enlace
              </button>
            </div>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label
                  className="block font-mono text-[11px] font-bold uppercase mb-1.5"
                  style={{ color: 'var(--color-text-light)' }}
                >
                  Nueva contraseña
                </label>
                <div className="relative">
                  <Lock
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--color-text-light)' }}
                  />
                  <input
                    type={showPass.new ? 'text' : 'password'}
                    value={passwords.new}
                    onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
                    required
                    autoComplete="new-password"
                    placeholder="Ingresá tu nueva contraseña"
                    className="w-full rounded-lg text-sm outline-none"
                    style={{
                      padding: '0.68rem 2.5rem 0.68rem 2.35rem',
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass({ ...showPass, new: !showPass.new })}
                    aria-label="Mostrar u ocultar nueva contraseña"
                    style={{
                      position: 'absolute',
                      right: '0.5rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      padding: '0.25rem',
                      marginBottom: 0,
                      boxShadow: 'none',
                      color: 'var(--color-text-light)',
                      cursor: 'pointer'
                    }}
                  >
                    {showPass.new ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  className="block font-mono text-[11px] font-bold uppercase mb-1.5"
                  style={{ color: 'var(--color-text-light)' }}
                >
                  Confirmar contraseña
                </label>
                <div className="relative">
                  <Lock
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--color-text-light)' }}
                  />
                  <input
                    type={showPass.confirm ? 'text' : 'password'}
                    value={passwords.confirm}
                    onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                    required
                    autoComplete="new-password"
                    placeholder="Repetí tu nueva contraseña"
                    className="w-full rounded-lg text-sm outline-none"
                    style={{
                      padding: '0.68rem 2.5rem 0.68rem 2.35rem',
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass({ ...showPass, confirm: !showPass.confirm })}
                    aria-label="Mostrar u ocultar confirmación"
                    style={{
                      position: 'absolute',
                      right: '0.5rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      padding: '0.25rem',
                      marginBottom: 0,
                      boxShadow: 'none',
                      color: 'var(--color-text-light)',
                      cursor: 'pointer'
                    }}
                  >
                    {showPass.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Requisitos de contraseña */}
              <div
                className="p-3 rounded-lg grid grid-cols-2 gap-1.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                {[
                  { ok: rules.length, label: 'Mínimo 8 caracteres' },
                  { ok: rules.upper, label: 'Una mayúscula (A-Z)' },
                  { ok: rules.lower, label: 'Una minúscula (a-z)' },
                  { ok: rules.num, label: 'Un número (0-9)' },
                  { ok: rules.special, label: 'Un símbolo (!@#$%...)' }
                ].map((r) => (
                  <div
                    key={r.label}
                    className="flex items-center gap-1.5"
                    style={{ color: r.ok ? '#16A34A' : 'var(--color-text-light)' }}
                  >
                    <Check size={13} style={{ color: r.ok ? '#16A34A' : 'var(--color-border)' }} />
                    <span>{r.label}</span>
                  </div>
                ))}
              </div>

              {status.message && (
                <div
                  className="p-3 rounded-lg text-xs font-semibold flex items-center gap-2 border"
                  style={{
                    backgroundColor:
                      status.type === 'error'
                        ? 'rgba(220, 38, 38, 0.08)'
                        : status.type === 'success'
                        ? 'rgba(22, 163, 74, 0.08)'
                        : 'var(--color-background)',
                    borderColor:
                      status.type === 'error'
                        ? 'rgba(220, 38, 38, 0.3)'
                        : status.type === 'success'
                        ? 'rgba(22, 163, 74, 0.3)'
                        : 'var(--color-border)',
                    color:
                      status.type === 'error'
                        ? '#DC2626'
                        : status.type === 'success'
                        ? '#16A34A'
                        : 'var(--color-text)'
                  }}
                >
                  {status.type === 'success' ? (
                    <CheckCircle2 size={15} className="shrink-0" />
                  ) : (
                    <AlertCircle size={15} className="shrink-0" />
                  )}
                  <span>{status.message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={status.type === 'loading' || status.type === 'success'}
                className="w-full rounded-lg text-sm font-bold transition-colors"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  padding: '0.75rem 1rem',
                  backgroundColor: status.type === 'success' ? '#16A34A' : '#F59E0B',
                  color: status.type === 'success' ? '#FFFFFF' : '#0B0D10',
                  border: status.type === 'success' ? '1px solid #15803D' : '1px solid #D97706',
                  cursor: status.type === 'loading' || status.type === 'success' ? 'not-allowed' : 'pointer',
                  opacity: status.type === 'loading' ? 0.7 : 1
                }}
              >
                {status.type === 'loading' ? 'Guardando...' : 'Guardar nueva contraseña'}
              </button>
            </form>
          )}

          <div
            className="mt-5 pt-4 text-center"
            style={{ borderTop: '1px solid var(--color-border)' }}
          >
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-1.5 text-xs font-bold"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                padding: '0.25rem 0.5rem',
                background: 'transparent',
                border: 'none',
                color: 'var(--color-text-light)',
                cursor: 'pointer'
              }}
            >
              <ArrowLeft size={14} /> Volver al inicio de sesión
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
