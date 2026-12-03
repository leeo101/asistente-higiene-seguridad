import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowLeft, ShieldCheck, Check } from 'lucide-react';
import { API_BASE_URL } from '../config';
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
        setStatus({ type: 'error', message: 'Este enlace ya fue utilizado o expiró. Solicitá uno nuevo desde el inicio de sesión.' });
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
        } catch { return ''; }
      })();

      // Notificar por correo usando un token Firebase autenticado (previene open relay)
      try {
        const cred = await signInWithEmailAndPassword(auth, email, passwords.new);
        const idToken = await cred.user.getIdToken();
        await fetch(`${API_BASE_URL}/api/send-password-changed-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken}`
          },
          body: JSON.stringify({ name: cred.user.displayName || userName })
        }).catch(() => {});
        await signOut(auth).catch(() => {});
      } catch {
        // Si falla la notificación secundaria, no bloquear el éxito del cambio de clave
      }

      setStatus({ type: 'success', message: '¡Listo! Tu contraseña se actualizó correctamente. Redirigiendo...' });
      toast.success('Contraseña actualizada con éxito');
      setTimeout(() => navigate('/login'), 2200);
    } catch (error) {
      console.error('Firebase Reset Error:', error);
      const code = getErrorCode(error);
      let errorMessage = 'El enlace expiró o ya fue utilizado.';
      if (code === 'auth/weak-password') {
        errorMessage = 'La contraseña es muy débil. Usá al menos 8 caracteres con mayúscula, minúscula, número y símbolo.';
      } else if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
        errorMessage = 'El enlace de recuperación es inválido o caducó. Pedí uno nuevo.';
      }
      setStatus({ type: 'error', message: errorMessage });
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-white flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Glow ambiental */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[440px] bg-blue-600/15 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 translate-y-1/2 w-[480px] h-[360px] bg-indigo-600/15 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-[440px] relative z-10 bg-slate-900/85 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl">
        {/* Encabezado con Logo Asistente HYS */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-white/5 border border-white/10 mb-4 shadow-lg">
            <img
              src="/logo.png?v=3"
              alt="Asistente HYS"
              className="h-12 w-auto object-contain"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
            />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[11px] font-black uppercase tracking-wider mb-2">
            <ShieldCheck size={13} /> Seguridad de Cuenta · Asistente HYS
          </div>
          <h1 className="text-2xl font-black text-white m-0 tracking-tight">
            Nueva Contraseña
          </h1>
          {verifiedEmail ? (
            <p className="text-slate-300 text-xs sm:text-sm mt-1.5 m-0">
              Cuenta: <strong className="text-blue-300">{verifiedEmail}</strong>
            </p>
          ) : (
            <p className="text-slate-400 text-xs sm:text-sm mt-1.5 m-0">
              Creá una clave segura para acceder a tu cuenta
            </p>
          )}
        </div>

        {checkingCode ? (
          <div className="py-10 text-center text-slate-300 text-sm font-semibold">
            Verificando enlace de seguridad...
          </div>
        ) : codeInvalid ? (
          <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 text-center space-y-3">
            <AlertCircle size={34} className="text-red-400 mx-auto" />
            <p className="text-red-200 text-sm font-semibold m-0 leading-relaxed">
              {status.message || 'El enlace de restablecimiento no es válido o venció.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-sm border-none cursor-pointer shadow-lg"
            >
              Solicitar un nuevo enlace
            </button>
          </div>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-1.5">
                Nueva Contraseña
              </label>
              <div className="relative">
                <Lock size={16} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPass.new ? 'text' : 'password'}
                  value={passwords.new}
                  onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
                  required
                  placeholder="Ingresá tu nueva contraseña"
                  className="w-full py-3 pl-10 pr-11 rounded-xl bg-slate-950/80 border border-white/15 focus:border-blue-500 outline-none text-sm font-semibold text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPass({ ...showPass, new: !showPass.new })}
                  className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-none text-slate-400 hover:text-white cursor-pointer p-1"
                >
                  {showPass.new ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-1.5">
                Confirmar Contraseña
              </label>
              <div className="relative">
                <Lock size={16} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPass.confirm ? 'text' : 'password'}
                  value={passwords.confirm}
                  onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                  required
                  placeholder="Repetí tu nueva contraseña"
                  className="w-full py-3 pl-10 pr-11 rounded-xl bg-slate-950/80 border border-white/15 focus:border-blue-500 outline-none text-sm font-semibold text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPass({ ...showPass, confirm: !showPass.confirm })}
                  className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-none text-slate-400 hover:text-white cursor-pointer p-1"
                >
                  {showPass.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Indicador visual de requisitos */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10 grid grid-cols-2 gap-1.5 text-[11px] font-semibold">
              {[
                { ok: rules.length, label: 'Mínimo 8 caracteres' },
                { ok: rules.upper, label: 'Una mayúscula (A-Z)' },
                { ok: rules.lower, label: 'Una minúscula (a-z)' },
                { ok: rules.num, label: 'Un número (0-9)' },
                { ok: rules.special, label: 'Un símbolo (!@#$%...)' }
              ].map((r) => (
                <div key={r.label} className={`flex items-center gap-1.5 ${r.ok ? 'text-emerald-400' : 'text-slate-400'}`}>
                  <Check size={13} className={r.ok ? 'text-emerald-400' : 'text-slate-600'} />
                  <span>{r.label}</span>
                </div>
              ))}
            </div>

            {status.message && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  status.type === 'error'
                    ? 'bg-red-500/15 border-red-500/35 text-red-200'
                    : status.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                    : 'bg-blue-500/15 border-blue-500/35 text-blue-200'
                }`}
              >
                {status.type === 'success' ? <CheckCircle2 size={16} className="shrink-0" /> : <AlertCircle size={16} className="shrink-0" />}
                <span>{status.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={status.type === 'loading' || status.type === 'success'}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 text-white font-black text-sm border-none cursor-pointer shadow-lg shadow-blue-600/25 transition-all"
            >
              {status.type === 'loading' ? 'Guardando...' : 'Guardar Nueva Contraseña'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-white/10 text-center">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white bg-transparent border-none cursor-pointer transition-colors"
          >
            <ArrowLeft size={14} /> Volver al inicio de sesión
          </button>
        </div>
      </div>
    </div>
  );
}
