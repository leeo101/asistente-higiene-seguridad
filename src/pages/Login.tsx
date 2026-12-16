import { useNavigate, useLocation, NavigateFunction, Location } from 'react-router-dom';
import React, { useEffect, useState, useRef, ChangeEvent, FormEvent } from 'react';
import { User, Lock, LogIn, Mail, ArrowLeft, ArrowRight, CheckCircle2, AlertCircle, ShieldCheck, CreditCard, Award, GraduationCap, Phone, MapPin, Smartphone, ExternalLink, Eye, EyeOff, Shield, LucideIcon, Check, ChevronDown, ChevronUp, Sparkles, Sun, Moon } from 'lucide-react';
import CadGridWaveCanvas from '../components/landing/CadGridWaveCanvas';

// ─── Brute-force protection constants ────────────────────────────────────────
const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutos
const ATTEMPTS_KEY = 'login_attempts';
const LOCKOUT_KEY = 'login_lockout_until';
import { User as FirebaseUser, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../services/apiClient';
import { countryList } from '../data/legislationData';
import { PROFESSION_GROUPS, DEFAULT_PROFESSION } from '../data/professionOptions';
import { trackMetaRegistration } from '../utils/metaPixel';
import toast from 'react-hot-toast';

// Tipos
interface PasswordStrength {
  length: boolean;
  uppercase: boolean;
  lowercase: boolean;
  number: boolean;
  special: boolean;
}

interface Status {
  type: 'loading' | 'error' | 'success' | '';
  message: string;
  resetLink?: string;
  code?: string;
  details?: string;
  suggestion?: string;
}

interface PersonalData {
  name: string;
  email: string;
  dni?: string;
  license?: string;
  profession?: string;
  phone?: string;
  address?: string;
  country: string;
  photo: string | null;
  profileComplete: boolean;
}

type ViewType = 'login' | 'register' | 'forgot';

export default function Login(): React.ReactElement {
  const { login, signup, signInWithGoogle, currentUser } = useAuth();
  const navigate: NavigateFunction = useNavigate();
  const location: Location = useLocation();

  // ─── Brute-force protection state ──────────────────────────────────────────
  const [loginAttempts, setLoginAttempts] = useState<number>(() => {
    return parseInt(sessionStorage.getItem(ATTEMPTS_KEY) || '0', 10);
  });
  const [lockoutUntil, setLockoutUntil] = useState<number>(() => {
    return parseInt(sessionStorage.getItem(LOCKOUT_KEY) || '0', 10);
  });
  const [lockoutSecondsLeft, setLockoutSecondsLeft] = useState<number>(0);
  const lockoutTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Countdown timer para el bloqueo
  useEffect(() => {
    const updateCountdown = () => {
      const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (remaining > 0) {
        setLockoutSecondsLeft(remaining);
      } else {
        setLockoutSecondsLeft(0);
        if (lockoutTimerRef.current) clearInterval(lockoutTimerRef.current);
      }
    };
    if (lockoutUntil > Date.now()) {
      updateCountdown();
      lockoutTimerRef.current = setInterval(updateCountdown, 1000);
    }
    return () => { if (lockoutTimerRef.current) clearInterval(lockoutTimerRef.current); };
  }, [lockoutUntil]);

  const isLockedOut = lockoutUntil > Date.now() && lockoutSecondsLeft > 0;

  const recordFailedAttempt = () => {
    const newAttempts = loginAttempts + 1;
    setLoginAttempts(newAttempts);
    sessionStorage.setItem(ATTEMPTS_KEY, String(newAttempts));
    if (newAttempts >= MAX_ATTEMPTS) {
      const until = Date.now() + LOCKOUT_DURATION_MS;
      setLockoutUntil(until);
      sessionStorage.setItem(LOCKOUT_KEY, String(until));
    }
  };

  const clearAttempts = () => {
    setLoginAttempts(0);
    setLockoutUntil(0);
    sessionStorage.removeItem(ATTEMPTS_KEY);
    sessionStorage.removeItem(LOCKOUT_KEY);
  };

  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    return localStorage.getItem('remember_user') === 'true' || localStorage.getItem('remembered_email') !== null;
  });
  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>(() => localStorage.getItem('remembered_email') || '');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [dni, setDni] = useState<string>('');
  const [license, setLicense] = useState<string>('');
  const [profession, setProfession] = useState<string>(DEFAULT_PROFESSION);
  const [isCustomTitle, setIsCustomTitle] = useState<boolean>(false);
  const [phone, setPhone] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [country, setCountry] = useState<string>('argentina');
  const [view, setView] = useState<ViewType>(location.state?.view || 'login');
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [showOptionalProfile, setShowOptionalProfile] = useState<boolean>(false);
  const [status, setStatus] = useState<Status>({ type: '', message: '', resetLink: '', code: '' });
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [passwordStrength, setPasswordStrength] = useState<PasswordStrength>({
    length: false,
    uppercase: false,
    lowercase: false,
    number: false,
    special: false
  });

  // Password strength validator
  const validatePasswordStrength = (pwd: string): PasswordStrength => {
    return {
      length: pwd.length >= 8,
      uppercase: /[A-Z]/.test(pwd),
      lowercase: /[a-z]/.test(pwd),
      number: /[0-9]/.test(pwd),
      special: /[!@#$%^&*(),.?":{}|<>_\-+=[\]\\;'`~]/.test(pwd)
    };
  };

  const handlePasswordChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const pwd = e.target.value;
    setPassword(pwd);
    setPasswordStrength(validatePasswordStrength(pwd));
  };

  const isPasswordStrong = (): boolean => {
    return passwordStrength.length && passwordStrength.uppercase &&
    passwordStrength.lowercase && passwordStrength.number && passwordStrength.special;
  };

  // Redirect if already logged in
  useEffect(() => {
    if (currentUser) {
      if (localStorage.getItem('active_promo') === 'cybermonday') {
        navigate('/subscribe?promo=cybermonday');
      } else {
        navigate('/');
      }
    }
  }, [currentUser, navigate]);

  const handleLogin = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();

    // Verificar bloqueo por intentos fallidos
    if (isLockedOut) {
      const mins = Math.ceil(lockoutSecondsLeft / 60);
      setStatus({ type: 'error', message: `Cuenta bloqueada temporalmente. Intentá en ${lockoutSecondsLeft}s.` });
      return;
    }

    setStatus({ type: 'loading', message: 'Iniciando sesión...' });
    try {
      await login(email, password);
      if (rememberMe) {
        localStorage.setItem('remembered_email', email);
        localStorage.setItem('remember_user', 'true');
      } else {
        localStorage.removeItem('remembered_email');
        localStorage.removeItem('remember_user');
      }
      clearAttempts(); // Limpiar contadores en login exitoso
      navigate('/');
    } catch (error: any) {
      recordFailedAttempt();
      const remaining = MAX_ATTEMPTS - (loginAttempts + 1);
      const errCode = error?.code || '';
      console.error('[Login error]', error);

      let detailMsg = 'Correo o contraseña incorrectos.';
      if (errCode === 'auth/user-not-found') {
        detailMsg = 'El correo no está registrado. Podés crear tu cuenta gratis haciendo clic en Registrate.';
      } else if (errCode === 'auth/wrong-password' || errCode === 'auth/invalid-credential') {
        detailMsg = 'Credenciales incorrectas. Si tu cuenta fue creada con Google, hacé clic en "Continuar con Google".';
      } else if (errCode === 'auth/too-many-requests') {
        detailMsg = 'Demasiados intentos fallidos. Usá "¿Olvidaste tu contraseña?" para restablecerla.';
      }

      if (loginAttempts + 1 >= MAX_ATTEMPTS) {
        setStatus({ type: 'error', message: `Demasiados intentos fallidos. Cuenta bloqueada por 5 minutos.` });
      } else {
        setStatus({
          type: 'error',
          message: `${detailMsg} Te quedan ${remaining} intento${remaining !== 1 ? 's' : ''}.`
        });
      }
    }
  };

  const handleGoogleSignIn = async (): Promise<void> => {
    try {
      toast.loading('Iniciando sesión con Google...', { duration: 1000 });
      await signInWithGoogle();
      toast.success('¡Bienvenido! 🎉');
      navigate('/');
    } catch (error: any) {
      console.error('Google Sign-In Error:', error);
      if (error.code === 'auth/unauthorized-domain') {
        toast.error('Dominio no autorizado en Firebase. Agregá asistentehs.com en Firebase Console -> Authentication -> Dominios Autorizados.', { duration: 6000 });
      } else if (error.code === 'auth/popup-closed-by-user') {
        toast.error('Inicio de sesión cancelado');
      } else if (error.code === 'auth/account-exists-with-different-credential') {
        toast.error('Este email ya está registrado. Usá tu contraseña habitual.');
      } else {
        toast.error('Error al iniciar con Google: ' + (error.message || 'Intente nuevamente'));
      }
    }
  };

  const handleRegister = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();

    // Validations
    if (!name || !email || !password || !confirmPassword) {
      setStatus({ type: 'error', message: 'Nombre, email y contraseña son obligatorios.' });
      return;
    }

    // Validar formato de email explícitamente
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setStatus({ type: 'error', message: 'El formato del correo electrónico no es válido.' });
      return;
    }

    if (!acceptedTerms) {
      setStatus({ type: 'error', message: 'Debes aceptar las Políticas de Privacidad.' });
      return;
    }

    // Password validation
    if (password.length < 8) {
      setStatus({ type: 'error', message: 'La contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setStatus({ type: 'error', message: 'La contraseña debe incluir una mayúscula.' });
      return;
    }
    if (!/[a-z]/.test(password)) {
      setStatus({ type: 'error', message: 'La contraseña debe incluir una minúscula.' });
      return;
    }
    if (!/[0-9]/.test(password)) {
      setStatus({ type: 'error', message: 'La contraseña debe incluir un número.' });
      return;
    }
    if (!/[!@#$%^&*(),.?":{}|<>_\-+=[\]\\;'`~]/.test(password)) {
      setStatus({ type: 'error', message: 'La contraseña debe incluir un carácter especial.' });
      return;
    }
    if (password !== confirmPassword) {
      setStatus({ type: 'error', message: 'Las contraseñas no coinciden.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Creando cuenta...' });
    try {
      await signup(email, password, name);
      trackMetaRegistration('email');

      // Send Welcome Email (authenticated with Firebase ID token)
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (idToken) {
          apiFetch('/api/welcome-email', {
            method: 'POST',
            body: { name }
          }).catch((err) => console.error('[WELCOME EMAIL ERR]', err));
        }
      } catch (error) {
        console.warn('Welcome email call failed', error);
      }

      // Save personal data
      const personalData: PersonalData = {
        name,
        email,
        dni: dni || '',
        license: license || '',
        profession: profession || '',
        phone: phone || '',
        address: address || '',
        country: country || 'argentina',
        photo: null,
        profileComplete: false
      };
      localStorage.setItem('personalData', JSON.stringify(personalData));

      toast.success('¡Cuenta creada! 🎉');
      navigate('/');
    } catch (error: any) {
      console.error(error);
      if (error.code === 'auth/email-already-in-use') {
        setStatus({ type: 'error', message: 'Ese correo ya está registrado.' });
      } else if (error.code === 'auth/weak-password') {
        setStatus({ type: 'error', message: 'Contraseña débil.' });
      } else {
        setStatus({ type: 'error', message: `Error: ${error.message}` });
      }
    }
  };

  const handleForgotPassword = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!email) {
      setStatus({ type: 'error', message: 'Ingresá tu correo electrónico para enviarte el enlace de recuperación.' });
      return;
    }
    setStatus({ type: 'loading', message: 'Enviando enlace de recuperación...' });

    try {
      // 1. Priorizar nuestro endpoint propio (/api/forgot-password) que envía email con logo Asistente HYS
      //    y enlace directo a https://asistentehs.com/reset-password?oobCode=...
      const apiRes = await apiFetch('/api/forgot-password', {
        method: 'POST',
        auth: false,
        body: { email: email.trim() }
      });

      if (apiRes.ok) {
        setStatus({
          type: 'success',
          message: '¡Enlace enviado! Revisá tu correo (y spam) para crear tu nueva contraseña en asistentehs.com.'
        });
        return;
      }

      // 2. Fallback a Firebase Auth en español si el endpoint propio no responde
      auth.languageCode = 'es';
      await sendPasswordResetEmail(auth, email.trim(), {
        url: 'https://asistentehs.com/login',
        handleCodeInApp: false
      });
      setStatus({
        type: 'success',
        message: '¡Enlace enviado! Te enviamos un correo para restablecer tu contraseña. Revisá tu casilla (y la carpeta de spam).'
      });
    } catch (error: any) {
      console.error('Password Reset Error:', error);
      if (error.code === 'auth/user-not-found') {
        setStatus({ type: 'error', message: 'El correo ingresado no se encuentra registrado.' });
      } else {
        setStatus({ type: 'error', message: 'Error al enviar enlace: ' + (error.message || 'Intente nuevamente.') });
      }
    }
  };

  const strengthScore = [
    passwordStrength.length,
    passwordStrength.uppercase,
    passwordStrength.lowercase,
    passwordStrength.number,
    passwordStrength.special
  ].filter(Boolean).length;

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem('hys_landing_theme');
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
    } catch {
      // ignore
    }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem('hys_landing_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  const pageBg = isDark ? 'bg-[#0B0D10] text-[#F8FAFC]' : 'bg-[#F8FAFC] text-[#0F172A]';
  const cardBg = isDark ? 'bg-[#13161B] border-[#232830]' : 'bg-[#FFFFFF] border-[#E2E8F0]';
  const insetBg = isDark ? 'bg-[#0B0D10] border-[#232830]' : 'bg-[#F8FAFC] border-[#E2E8F0]';
  const textPrimary = isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]';
  const textSecondary = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const divider = isDark ? 'border-[#232830]' : 'border-[#E2E8F0]';
  const inputColorHex = isDark ? '#F8FAFC' : '#0F172A';
  const optionClass = isDark ? 'bg-[#13161B] text-[#F8FAFC]' : 'bg-[#FFFFFF] text-[#0F172A]';

  return (
    <div
      className={`landing-industrial ${isDark ? 'landing-dark' : 'landing-light'} min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8 relative overflow-hidden transition-colors duration-200 ${pageBg}`}
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
    >
      <CadGridWaveCanvas isDark={isDark} />

      {/* Main Centered Container */}
      <div className={`relative z-10 w-full max-w-[480px] mx-auto rounded-lg border p-5 sm:p-8 my-4 sm:my-6 ${cardBg}`}>
        {/* Top Brand Logo + Theme Toggle + Back */}
        <div className="flex items-center justify-between gap-2 mb-5 sm:mb-6">
          <div
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => navigate('/')}
          >
            <img
              src="/logo-nav.png"
              alt="Logo Asistente HYS"
              className="h-7 sm:h-8 w-auto object-contain"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <span className={`font-extrabold text-base sm:text-lg tracking-tight flex items-center gap-1.5 ${textPrimary}`}>
              Asistente HYS
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              title={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              aria-label={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-[11px] font-mono uppercase tracking-wider cursor-pointer transition-colors ${insetBg} ${textPrimary}`}
            >
              {isDark ? <Sun size={13} /> : <Moon size={13} />}
              <span className="hidden sm:inline">{isDark ? 'Claro' : 'Oscuro'}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              className={`text-xs font-semibold flex items-center gap-1 transition-colors px-2.5 py-1.5 rounded-md border cursor-pointer ${insetBg} ${textSecondary}`}
            >
              <span>Inicio</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* View Switcher Tabs (Only if not in forgot view) */}
        {view !== 'forgot' && (
          <div className={`grid grid-cols-2 p-1 rounded-md border mb-5 sm:mb-6 ${insetBg}`}>
            <button
              type="button"
              onClick={() => { setView('login'); setStatus({ type: '', message: '' }); }}
              className={`py-2 sm:py-2.5 text-xs sm:text-sm font-bold rounded-md transition-colors cursor-pointer border-0 flex items-center justify-center gap-1.5 ${
                view === 'login'
                  ? 'bg-[#F59E0B] text-[#0B0D10]'
                  : `bg-transparent ${textSecondary}`
              }`}
            >
              <LogIn size={15} />
              <span>Iniciar Sesión</span>
            </button>
            <button
              type="button"
              onClick={() => { setView('register'); setStatus({ type: '', message: '' }); }}
              className={`py-2 sm:py-2.5 text-xs sm:text-sm font-bold rounded-md transition-colors cursor-pointer border-0 flex items-center justify-center gap-1.5 ${
                view === 'register'
                  ? 'bg-[#F59E0B] text-[#0B0D10]'
                  : `bg-transparent ${textSecondary}`
              }`}
            >
              <User size={15} />
              <span>Crear Cuenta</span>
            </button>
          </div>
        )}

        {/* Back Button for Forgot Password */}
        {view === 'forgot' && (
          <button
            type="button"
            onClick={() => { setView('login'); setStatus({ type: '', message: '' }); }}
            className={`inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-bold mb-5 px-3 py-1.5 rounded-md border cursor-pointer ${insetBg} ${textPrimary}`}
          >
            <ArrowLeft size={14} />
            <span>Volver a Iniciar Sesión</span>
          </button>
        )}

        {/* HEADINGS BY VIEW */}
        {view === 'login' && (
          <div className="mb-5 text-left">
            <span className={`font-mono text-[10px] uppercase tracking-wider font-semibold ${textSecondary}`}>
              ACCESO A PLATAFORMA · H&S
            </span>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-1 mb-1 ${textPrimary}`}>
              Ingresá a tu cuenta
            </h1>
            <p className={`text-xs sm:text-sm m-0 ${textSecondary}`}>
              Continuá con tus ATS, protocolos SRT e informes mensuales.
            </p>
          </div>
        )}

        {view === 'register' && (
          <div className="mb-5 text-left">
            <span className={`font-mono text-[10px] uppercase tracking-wider font-semibold ${textSecondary}`}>
              4 MÓDULOS LIBRES · SIN PUBLICIDAD
            </span>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-1 mb-1 ${textPrimary}`}>
              Creá tu cuenta gratis
            </h1>
            <p className={`text-xs sm:text-sm m-0 ${textSecondary}`}>
              Empezá en 30 segundos. Sin tarjeta requerida.
            </p>
          </div>
        )}

        {view === 'forgot' && (
          <div className="mb-5 text-left">
            <span className={`font-mono text-[10px] uppercase tracking-wider font-semibold ${textSecondary}`}>
              RECUPERACIÓN SEGURA
            </span>
            <h1 className={`text-xl sm:text-2xl font-extrabold tracking-tight mt-1 mb-1 ${textPrimary}`}>
              Recuperar contraseña
            </h1>
            <p className={`text-xs sm:text-sm m-0 ${textSecondary}`}>
              Te enviamos un enlace a tu correo para crear una clave nueva.
            </p>
          </div>
        )}

        {/* GOOGLE SIGN IN BUTTON (Only for login and register) */}
        {view !== 'forgot' && (
          <div className="mb-5">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className={`w-full py-2.5 px-4 rounded-md border font-bold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[#0B0D10] border-[#232830]'
                  : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#0F172A] border-[#CBD5E1]'
              }`}
            >
              <svg width="17" height="17" viewBox="0 0 20 20" fill="none">
                <path d="M18.125 8.125H10V11.875H14.6875C14.3125 13.875 12.875 15.5 10 15.5C6.6875 15.5 4.0625 12.8125 4.0625 10C4.0625 7.1875 6.6875 4.5 10 4.5C11.5625 4.5 12.875 5.0625 13.875 6.0625L16.5625 3.375C14.875 1.8125 12.5625 1 10 1C4.5625 1 0 5.5625 0 11C0 16.4375 4.5625 21 10 21C15.4375 21 19.375 17 19.375 12.5C19.375 11.6875 19.3125 10.9375 19.1875 10.1875H18.125V8.125Z" fill="#4285F4" />
              </svg>
              <span>Continuar con Google</span>
            </button>

            <div className={`flex items-center gap-3 my-4 font-mono text-[10px] uppercase tracking-wider ${textSecondary}`}>
              <div className={`flex-1 border-t ${divider}`} />
              <span>o con tu correo</span>
              <div className={`flex-1 border-t ${divider}`} />
            </div>
          </div>
        )}

        {/* FORM 1: LOGIN */}
        {view === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Lockout banner */}
            {isLockedOut && (
              <div className="p-3.5 rounded-md bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-left">
                <Shield size={20} className="text-red-500 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-red-500">Cuenta bloqueada temporalmente</div>
                  <div className={`text-xs mt-0.5 ${textSecondary}`}>
                    Demasiados intentos fallidos. Reintentá en{' '}
                    <strong className="text-red-500 font-mono">
                      {Math.floor(lockoutSecondsLeft / 60)}:{String(lockoutSecondsLeft % 60).padStart(2, '0')}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* Remaining attempts indicator */}
            {!isLockedOut && loginAttempts > 0 && loginAttempts < MAX_ATTEMPTS && (
              <div className="p-2.5 px-3 rounded-md bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#D97706] text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>Te quedan {MAX_ATTEMPTS - loginAttempts} intento{MAX_ATTEMPTS - loginAttempts !== 1 ? 's' : ''} antes del bloqueo temporal.</span>
              </div>
            )}

            <div>
              <label htmlFor="email" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                Correo Electrónico
              </label>
              <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                <Mail size={16} className={`shrink-0 mr-2.5 ${textSecondary}`} />
                <input
                  type="email"
                  id="email"
                  placeholder="nombre@empresa.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none"
                  style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                Contraseña
              </label>
              <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                <Lock size={16} className={`shrink-0 mr-2.5 ${textSecondary}`} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={handlePasswordChange}
                  required
                  className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none"
                  style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`p-1 bg-transparent border-0 cursor-pointer shrink-0 ml-1 ${textSecondary}`}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Remember Me and Forgot Password */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#F59E0B] cursor-pointer"
                />
                <span className={`text-xs font-medium ${textSecondary}`}>Recordarme</span>
              </label>

              <button
                type="button"
                onClick={() => { setView('forgot'); setStatus({ type: '', message: '' }); }}
                className="text-xs font-bold text-[#F59E0B] hover:underline bg-transparent border-0 cursor-pointer p-0"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>

            {/* Status Message */}
            {status.message && (
              <div className={`p-3 rounded-md text-xs flex items-center gap-2 border ${
                status.type === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-500' : `${insetBg} ${textSecondary}`
              }`}>
                {status.type === 'error' && <AlertCircle size={15} className="shrink-0" />}
                <span>{status.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={status.type === 'loading' || isLockedOut}
              className="w-full py-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-sm transition-colors cursor-pointer border-0 disabled:opacity-50 disabled:cursor-not-allowed mt-1"
            >
              {isLockedOut ? `Bloqueado (${lockoutSecondsLeft}s)` : status.type === 'loading' ? 'Iniciando sesión...' : 'Ingresar a mi cuenta'}
            </button>
          </form>
        )}

        {/* FORM 2: REGISTER */}
        {view === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="name" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                Nombre Completo
              </label>
              <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                <User size={16} className={`shrink-0 mr-2.5 ${textSecondary}`} />
                <input
                  type="text"
                  id="name"
                  placeholder="Tu Nombre y Apellido"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none"
                  style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="email" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                Correo Electrónico
              </label>
              <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                <Mail size={16} className={`shrink-0 mr-2.5 ${textSecondary}`} />
                <input
                  type="email"
                  id="email"
                  placeholder="tu@empresa.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none"
                  style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="password" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                  Contraseña
                </label>
                <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                  <Lock size={16} className={`shrink-0 mr-2 ${textSecondary}`} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={handlePasswordChange}
                    required
                    className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none"
                    style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className={`p-1 bg-transparent border-0 cursor-pointer shrink-0 ml-1 ${textSecondary}`}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirmPassword" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                  Confirmar
                </label>
                <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                  <Lock size={16} className={`shrink-0 mr-2 ${textSecondary}`} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="confirmPassword"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none"
                    style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                  />
                </div>
              </div>
            </div>

            {/* Password Strength Meter */}
            {password && (
              <div className={`p-3 rounded-md border space-y-2 ${insetBg}`}>
                <div className="flex items-center justify-between text-xs">
                  <span className={textSecondary}>Seguridad de la clave:</span>
                  <span className={`font-mono font-bold uppercase text-[11px] ${
                    strengthScore <= 2 ? 'text-red-500' : strengthScore <= 4 ? 'text-[#F59E0B]' : 'text-[#16A34A]'
                  }`}>
                    {strengthScore <= 2 ? 'Débil' : strengthScore <= 4 ? 'Media' : 'Segura'}
                  </span>
                </div>
                <div className={`w-full h-1.5 rounded-sm overflow-hidden ${isDark ? 'bg-[#232830]' : 'bg-[#E2E8F0]'}`}>
                  <div
                    className={`h-full transition-all duration-300 ${
                      strengthScore <= 2 ? 'w-2/5 bg-red-500' : strengthScore <= 4 ? 'w-4/5 bg-[#F59E0B]' : 'w-full bg-[#16A34A]'
                    }`}
                  />
                </div>
                <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                  <span className={passwordStrength.length ? 'text-[#16A34A]' : textSecondary}>8+ car.</span>
                  <span className={passwordStrength.uppercase ? 'text-[#16A34A]' : textSecondary}>Mayúscula</span>
                  <span className={passwordStrength.lowercase ? 'text-[#16A34A]' : textSecondary}>Minúscula</span>
                  <span className={passwordStrength.number ? 'text-[#16A34A]' : textSecondary}>Número</span>
                  <span className={passwordStrength.special ? 'text-[#16A34A]' : textSecondary}>Símbolo</span>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="country" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                País & Normativa Aplicable
              </label>
              <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                <MapPin size={16} className={`shrink-0 mr-2.5 ${textSecondary}`} />
                <select
                  id="country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  required
                  className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none cursor-pointer"
                  style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                >
                  {countryList.map((c) => (
                    <option key={c.code} value={c.code} className={optionClass}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Collapsible Profile Block */}
            <div className={`rounded-md border overflow-hidden ${insetBg}`}>
              <button
                type="button"
                onClick={() => setShowOptionalProfile(!showOptionalProfile)}
                className={`w-full p-3 flex items-center justify-between text-left text-xs font-bold bg-transparent border-0 cursor-pointer ${textPrimary}`}
              >
                <span className="flex items-center gap-2">
                  <Award size={15} className="text-[#F59E0B]" />
                  <span>Preconfigurar Matrícula y Membrete (Opcional)</span>
                </span>
                {showOptionalProfile ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showOptionalProfile && (
                <div className={`p-3.5 pt-3 space-y-3 border-t text-left ${divider}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={`block font-mono text-[10px] uppercase font-semibold mb-1 ${textSecondary}`}>Título Profesional</label>
                      <div className={`flex items-center rounded-md border px-2.5 py-0.5 ${cardBg}`}>
                        <Award size={14} className={`shrink-0 mr-2 ${textSecondary}`} />
                        <select
                          value={isCustomTitle ? 'CUSTOM_OPTION' : profession}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'CUSTOM_OPTION') {
                              setIsCustomTitle(true);
                              setProfession('');
                            } else {
                              setIsCustomTitle(false);
                              setProfession(val);
                            }
                          }}
                          className="w-full py-1.5 bg-transparent text-xs focus:outline-none border-none"
                          style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', margin: 0, padding: '0.4rem 0' }}
                        >
                          <option value="" className={optionClass}>Seleccione su rama o título...</option>
                          {PROFESSION_GROUPS.map((grp) => (
                            <optgroup key={grp.label} label={grp.label} className={optionClass}>
                              {grp.options.map((opt) => (
                                <option key={opt} value={opt} className={optionClass}>
                                  {opt}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                          <option value="CUSTOM_OPTION" className={optionClass}>
                            Otra especialidad / Título personalizado...
                          </option>
                        </select>
                      </div>
                      {isCustomTitle && (
                        <input
                          type="text"
                          placeholder="Escriba su título profesional completo..."
                          value={profession}
                          onChange={(e) => setProfession(e.target.value)}
                          className={`w-full mt-2 py-1.5 px-2.5 border rounded-md text-xs focus:outline-none focus:border-[#F59E0B] ${cardBg} ${textPrimary}`}
                        />
                      )}
                    </div>
                    <div>
                      <label className={`block font-mono text-[10px] uppercase font-semibold mb-1 ${textSecondary}`}>Matrícula Profesional</label>
                      <div className={`flex items-center rounded-md border px-2.5 py-0.5 ${cardBg}`}>
                        <Award size={14} className={`shrink-0 mr-2 ${textSecondary}`} />
                        <input
                          type="text"
                          placeholder="Ej: Matrícula N° XXXX"
                          value={license}
                          onChange={(e) => setLicense(e.target.value)}
                          className="w-full py-1.5 bg-transparent text-xs focus:outline-none border-none"
                          style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', margin: 0, padding: '0.4rem 0' }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={`block font-mono text-[10px] uppercase font-semibold mb-1 ${textSecondary}`}>DNI / Cédula</label>
                      <div className={`flex items-center rounded-md border px-2.5 py-0.5 ${cardBg}`}>
                        <CreditCard size={14} className={`shrink-0 mr-2 ${textSecondary}`} />
                        <input
                          type="text"
                          placeholder="Identificación"
                          value={dni}
                          onChange={(e) => setDni(e.target.value)}
                          className="w-full py-1.5 bg-transparent text-xs focus:outline-none border-none"
                          style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', margin: 0, padding: '0.4rem 0' }}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={`block font-mono text-[10px] uppercase font-semibold mb-1 ${textSecondary}`}>Teléfono</label>
                      <div className={`flex items-center rounded-md border px-2.5 py-0.5 ${cardBg}`}>
                        <Phone size={14} className={`shrink-0 mr-2 ${textSecondary}`} />
                        <input
                          type="tel"
                          placeholder="+54 9..."
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="w-full py-1.5 bg-transparent text-xs focus:outline-none border-none"
                          style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', margin: 0, padding: '0.4rem 0' }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Terms and Privacy Checkbox */}
            <label className={`flex items-center gap-3 p-3 rounded-md border cursor-pointer select-none ${insetBg}`}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="w-4 h-4 rounded accent-[#F59E0B] cursor-pointer"
              />
              <span className={`text-xs font-medium ${textSecondary}`}>
                Acepto los Términos de Servicio y las{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="landing-accent-link font-bold hover:underline"
                >
                  Políticas de Privacidad
                </a>
              </span>
            </label>

            {/* Status Message */}
            {status.message && (
              <div className={`p-3 rounded-md text-xs flex items-center gap-2 border ${
                status.type === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-500' : `${insetBg} ${textSecondary}`
              }`}>
                {status.type === 'error' && <AlertCircle size={15} className="shrink-0" />}
                <span>{status.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={status.type === 'loading'}
              className="w-full py-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-sm transition-colors cursor-pointer border-0 disabled:opacity-50 mt-1"
            >
              {status.type === 'loading' ? 'Creando cuenta...' : 'Crear Cuenta Gratis'}
            </button>
          </form>
        )}

        {/* FORM 3: FORGOT PASSWORD */}
        {view === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div>
              <label htmlFor="email" className={`block font-mono text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${textSecondary}`}>
                Correo Electrónico
              </label>
              <div className={`flex items-center rounded-md border focus-within:border-[#F59E0B] transition-colors overflow-hidden px-3 py-0.5 ${insetBg}`}>
                <Mail size={16} className={`shrink-0 mr-2.5 ${textSecondary}`} />
                <input
                  type="email"
                  id="email"
                  placeholder="nombre@empresa.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full py-2 bg-transparent text-sm focus:outline-none border-none shadow-none"
                  style={{ background: 'transparent', border: 'none', color: inputColorHex, outline: 'none', boxShadow: 'none', margin: 0, padding: '0.55rem 0' }}
                />
              </div>
            </div>

            {status.message && (
              <div className={`p-3 rounded-md text-xs flex items-start gap-2.5 border ${
                status.type === 'error'
                  ? 'bg-red-500/10 border-red-500/30 text-red-500'
                  : 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#16A34A]'
              }`}>
                {status.type === 'error' ? <AlertCircle size={15} className="shrink-0 mt-0.5" /> : <CheckCircle2 size={15} className="shrink-0 mt-0.5" />}
                <span className="leading-relaxed">{status.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={status.type === 'loading'}
              className="w-full py-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-sm transition-colors cursor-pointer border-0 disabled:opacity-50 mt-1"
            >
              {status.type === 'loading' ? 'Enviando...' : 'Enviar Enlace de Recuperación'}
            </button>
          </form>
        )}

        {/* Form Bottom Micro-copy & Trust */}
        <div className={`pt-5 mt-6 border-t text-center font-mono text-[10px] uppercase tracking-wider flex items-center justify-center gap-3 ${divider} ${textSecondary}`}>
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-[#16A34A]" />
            <span>Conexión TLS 256-bit</span>
          </span>
          <span>·</span>
          <span>Asistente HYS</span>
        </div>
      </div>
    </div>
  );
}
