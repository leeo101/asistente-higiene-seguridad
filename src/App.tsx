import { Routes, Route, useLocation, Navigate, Link, useNavigationType } from 'react-router-dom';
import React, { useEffect, useState, Suspense, lazy, ReactNode } from 'react';
import { AnimatePresence } from 'framer-motion';
import { List as Menu, MagnifyingGlass as Search } from '@phosphor-icons/react';
import { requestAndSaveToken } from './services/notificationService';
import { Capacitor } from '@capacitor/core';
import { useNotificationScheduler } from './hooks/useNotificationScheduler';
import { useHardwareBackButton } from './hooks/useHardwareBackButton';
import Sidebar from './components/Sidebar';
import Footer from './components/Footer';
import LoadingScreen from './components/LoadingScreen';
import NetworkBadge from './components/NetworkBadge';
import OfflineIndicator from './components/OfflineIndicator';
import InstallBanner from './components/InstallBanner';
import BottomNav from './components/BottomNav';
import HeaderNotifications from './components/HeaderNotifications';
import PWAReloadPrompt from './components/PWAReloadPrompt';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { listenToValue } from './services/cloudSync';
import { SyncProvider, useSync } from './contexts/SyncContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { CompanyProvider, useCompany } from './contexts/CompanyContext';
import CompanySelectorModal from './components/CompanySelectorModal';
import OfflineStatusBar from './components/OfflineStatusBar';
import LanguageSelector from './components/LanguageSelector';
import SyncStatusIndicator from './components/SyncStatusIndicator';
import { Toaster, toast } from 'react-hot-toast';
import SubscriptionRenewalBanner from './components/SubscriptionRenewalBanner';
import { usePaywall } from './hooks/usePaywall';
import NativePermissionRequester from './components/NativePermissionRequester';
import AutoAdsManager from './components/ads/AutoAdsManager';
import { Building2, HardHat, ChevronDown } from 'lucide-react';

// Custom lazy loader that validates default export, retries once on transient errors,
// and clears stale PWA caches + reloads once on post-deploy chunk errors
const lazyWithRetry = (componentImport: () => Promise<any>) =>
  lazy(async () => {
    const RELOAD_KEY = 'hys_chunk_reload_ts';
    const isValidModule = (mod: any) =>
      Boolean(mod && typeof mod === 'object' && typeof mod.default === 'function');

    const loadOnce = async () => {
      const mod = await componentImport();
      if (!isValidModule(mod)) {
        throw new Error('Chunk cargado sin export default válido');
      }
      return mod;
    };

    let recentlyReloaded = false;
    try {
      const lastTs = Number(window.sessionStorage.getItem(RELOAD_KEY) || '0');
      recentlyReloaded = Date.now() - lastTs < 15000;
    } catch {
      recentlyReloaded = false;
    }

    try {
      return await loadOnce();
    } catch (firstError) {
      // Si el dispositivo está offline, NO borrar la caché de la PWA ni recargar en bucle
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        console.warn('[LAZY] Sin conexión para cargar este módulo:', firstError);
        throw firstError instanceof Error
          ? firstError
          : new Error(String(firstError || 'Sin conexión para cargar el módulo'));
      }

      // Un reintento silencioso antes de recargar (muy efectivo en iOS Safari / 4G)
      try {
        await new Promise((resolve) => setTimeout(resolve, 350));
        return await loadOnce();
      } catch (error) {
        console.warn('[LAZY] Chunk desactualizado tras deploy, recargando versión nueva...', error);
        if (!recentlyReloaded) {
          try {
            window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
            if ('caches' in window) {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
            }
            if ('serviceWorker' in navigator) {
              const regs = await navigator.serviceWorker.getRegistrations();
              await Promise.all(regs.map((r) => r.update().catch(() => r.unregister().catch(() => false))));
            }
          } catch {
            // ignore
          }
          window.location.reload();
          return { default: () => null };
        }
        throw error instanceof Error
          ? error
          : new Error(String(error || 'No se pudo cargar el módulo'));
      }
    }
  });

// Lazy-load heavy global overlays so initial 4G paint stays fast
const GlobalSearch = lazyWithRetry(() => import('./components/GlobalSearch'));
const FloatingAssistant = lazyWithRetry(() => import('./components/FloatingAssistant'));
const PaywallModal = lazyWithRetry(() => import('./components/PaywallModal'));
const OnboardingTour = lazyWithRetry(() => import('./components/OnboardingTour'));

// LAZY LOADED PAGES — incluyendo Home y Login para reducir bundle inicial
const Home = lazyWithRetry(() => import('./pages/Home'));
const PublicCalculators = lazyWithRetry(() => import('./pages/PublicCalculators'));
const Login = lazyWithRetry(() => import('./pages/Login'));
const CreateInspection = lazyWithRetry(() => import('./pages/CreateInspection'));
const Checklist = lazyWithRetry(() => import('./pages/Checklist'));
const Observation = lazyWithRetry(() => import('./pages/Observation'));
const Photos = lazyWithRetry(() => import('./pages/Photos'));
const RiskAssessment = lazyWithRetry(() => import('./pages/RiskAssessment'));
const History = lazyWithRetry(() => import('./pages/History'));
const Report = lazyWithRetry(() => import('./pages/Report'));
const Profile = lazyWithRetry(() => import('./pages/Profile'));
const PersonalData = lazyWithRetry(() => import('./pages/PersonalData'));
const SignatureStamp = lazyWithRetry(() => import('./pages/SignatureStamp'));
const Security = lazyWithRetry(() => import('./pages/Security'));
const AppSettings = lazyWithRetry(() => import('./pages/AppSettings'));
const ATS = lazyWithRetry(() => import('./pages/ATS'));
const FireLoad = lazyWithRetry(() => import('./pages/FireLoad'));
const RiskMatrix = lazyWithRetry(() => import('./pages/RiskMatrix'));
const RiskMatrixReport = lazyWithRetry(() => import('./pages/RiskMatrixReport'));
const Reports = lazyWithRetry(() => import('./pages/Reports'));
const ReportsReport = lazyWithRetry(() => import('./pages/ReportsReport'));
const AICamera = lazyWithRetry(() => import('./pages/AICamera'));
const AIGeneralCamera = lazyWithRetry(() => import('./pages/AIGeneralCamera'));
const AIChatAdvisor = lazyWithRetry(() => import('./pages/AIChatAdvisor'));
const AIReport = lazyWithRetry(() => import('./pages/AIReport'));
const Legislation = lazyWithRetry(() => import('./pages/Legislation'));
const Ergonomics = lazyWithRetry(() => import('./pages/Ergonomics'));
const ErgonomicsForm = lazyWithRetry(() => import('./pages/ErgonomicsForm'));
const ErgonomicsReport = lazyWithRetry(() => import('./pages/ErgonomicsReport'));
const SafetyCalendar = lazyWithRetry(() => import('./pages/SafetyCalendar'));
const ResetPassword = lazyWithRetry(() => import('./pages/ResetPassword'));
const AdminRequests = lazyWithRetry(() => import('./pages/AdminRequests'));
const AdminUsers = lazyWithRetry(() => import('./pages/AdminUsers'));
const PrivacyPolicy = lazyWithRetry(() => import('./pages/PrivacyPolicy'));
const LightingReport = lazyWithRetry(() => import('./pages/LightingReport'));
const WorkPermit = lazyWithRetry(() => import('./pages/WorkPermit'));
const RiskAssessmentHistory = lazyWithRetry(() => import('./pages/RiskAssessmentHistory'));
const NotFound = lazyWithRetry(() => import('./pages/NotFound'));
const Terms = lazyWithRetry(() => import('./pages/Terms'));
const PPETracker = lazyWithRetry(() => import('./pages/PPETracker'));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const ChecklistManager = lazyWithRetry(() => import('./pages/ChecklistManager'));
const Subscription = lazyWithRetry(() => import('./pages/Subscription'));
const AICameraManager = lazyWithRetry(() => import('./pages/AICameraManager'));
const AIGeneralCameraManager = lazyWithRetry(() => import('./pages/AIGeneralCameraManager'));
const ManagementReport = lazyWithRetry(() => import('./pages/ManagementReport'));
const AccidentInvestigation = lazyWithRetry(() => import('./pages/AccidentInvestigation'));
const TrainingManagement = lazyWithRetry(() => import('./pages/TrainingManagement'));
const MedicalAptitudes = lazyWithRetry(() => import('./pages/MedicalAptitudes'));
const AlcoholDrugControl = lazyWithRetry(() => import('./pages/AlcoholDrugControl'));
const EmergencyPlan = lazyWithRetry(() => import('./pages/EmergencyPlan'));
const WorkerPortal = lazyWithRetry(() => import('./pages/WorkerPortal'));

const ExtintoresManager = lazyWithRetry(() => import('./pages/ExtintoresManager'));
const ExtinguisherInspection = lazyWithRetry(() => import('./pages/ExtinguisherInspection'));
const ThermalStress = lazyWithRetry(() => import('./pages/ThermalStress'));
const Drills = lazyWithRetry(() => import('./pages/Drills'));
const DrillsForm = lazyWithRetry(() => import('./pages/DrillsForm'));
const RiskMapGenerator = lazyWithRetry(() => import('./pages/RiskMapGenerator'));
const RiskMapHistory = lazyWithRetry(() => import('./pages/RiskMapHistory'));
const StopCardsForm = lazyWithRetry(() => import('./pages/StopCardsForm'));
const StopCards = lazyWithRetry(() => import('./pages/StopCards'));
const LogoSettings = lazyWithRetry(() => import('./pages/LogoSettings'));
const PublicView = lazyWithRetry(() => import('./pages/PublicView'));
const MobileSignView = lazyWithRetry(() => import('./pages/MobileSignView'));
const ProfessionalChat = lazyWithRetry(() => import('./pages/ProfessionalChat'));
const ExtinguisherAI = lazyWithRetry(() => import('./pages/ExtinguisherAI'));
const ChemicalSafety = lazyWithRetry(() => import('./pages/ChemicalSafety'));
const NoiseAssessment = lazyWithRetry(() => import('./pages/NoiseAssessment'));
const LOTOManager = lazyWithRetry(() => import('./pages/LOTOManager'));
const ConfinedSpace = lazyWithRetry(() => import('./pages/ConfinedSpace'));
const WorkingAtHeight = lazyWithRetry(() => import('./pages/WorkingAtHeight'));
const AuditManager = lazyWithRetry(() => import('./pages/AuditManager'));
const CAPAManager = lazyWithRetry(() => import('./pages/CAPAManager'));
const EnvironmentalMonitor = lazyWithRetry(() => import('./pages/EnvironmentalMonitor'));
const EnvironmentalIncidents = lazyWithRetry(() => import('./pages/EnvironmentalIncidents'));
const SafetyKPIs = lazyWithRetry(() => import('./pages/SafetyKPIs'));
const ToolboxTalk = lazyWithRetry(() => import('./pages/ToolboxTalk'));
const ContractorMatrix = lazyWithRetry(() => import('./pages/ContractorMatrix'));
const Legajos = lazyWithRetry(() => import('./pages/Legajos'));
const LegajoForm = lazyWithRetry(() => import('./pages/LegajoForm'));
const IncidentHeatmap = lazyWithRetry(() => import('./pages/IncidentHeatmap'));
const AccidentHistory = lazyWithRetry(() => import('./pages/AccidentHistory'));
const TrustCenter = lazyWithRetry(() => import('./pages/TrustCenter'));
const AssetQRScanner = lazyWithRetry(() => import('./pages/AssetQRScanner'));
const AuditorPortal = lazyWithRetry(() => import('./pages/AuditorPortal'));

// 8 NUEVOS MÓDULOS SUITE INTEGRAL
const HotWorkPermit = lazyWithRetry(() => import('./pages/HotWorkPermit'));
const HotWorkPermitForm = lazyWithRetry(() => import('./pages/HotWorkPermitForm'));
const ConstructionSafetyProgram = lazyWithRetry(() => import('./pages/ConstructionSafetyProgram'));
const ConstructionSafetyProgramForm = lazyWithRetry(() => import('./pages/ConstructionSafetyProgramForm'));
const HazardousWasteManager = lazyWithRetry(() => import('./pages/HazardousWasteManager'));
const HazardousWasteForm = lazyWithRetry(() => import('./pages/HazardousWasteForm'));
const ExcavationSafetyManager = lazyWithRetry(() => import('./pages/ExcavationSafetyManager'));
const ExcavationSafetyForm = lazyWithRetry(() => import('./pages/ExcavationSafetyForm'));
const ATEXManager = lazyWithRetry(() => import('./pages/ATEXManager'));
const ATEXAssessmentForm = lazyWithRetry(() => import('./pages/ATEXAssessmentForm'));
const FirstAidAEDManager = lazyWithRetry(() => import('./pages/FirstAidAEDManager'));
const ArcFlashManager = lazyWithRetry(() => import('./pages/ArcFlashManager'));
const ArcFlashPermitForm = lazyWithRetry(() => import('./pages/ArcFlashPermitForm'));
const IndustrialEnvironmentManager = lazyWithRetry(() => import('./pages/IndustrialEnvironmentManager'));
const IndustrialEnvironmentForm = lazyWithRetry(() => import('./pages/IndustrialEnvironmentForm'));
const ForkliftSrt960Manager = lazyWithRetry(() => import('./pages/ForkliftSrt960Manager'));
const OperationsControlBoard = lazyWithRetry(() => import('./pages/OperationsControlBoard'));
const ForkliftDailyCheckForm = lazyWithRetry(() => import('./pages/ForkliftDailyCheckForm'));
const LegalComplianceMatrix = lazyWithRetry(() => import('./pages/LegalComplianceMatrix'));
const VentilationStudyManager = lazyWithRetry(() => import('./pages/VentilationStudyManager'));
const PTSProcedureManager = lazyWithRetry(() => import('./pages/PTSProcedureManager'));
const RackInspectionManager = lazyWithRetry(() => import('./pages/RackInspectionManager'));
const DossierZipManager = lazyWithRetry(() => import('./pages/DossierZipManager'));

// SAFETY MODULE FORMS
const AuditForm = lazyWithRetry(() => import('./pages/AuditForm'));
const AuditDetail = lazyWithRetry(() => import('./pages/AuditDetail'));
const CAPAForm = lazyWithRetry(() => import('./pages/CAPAForm'));
const EnvironmentalForm = lazyWithRetry(() => import('./pages/EnvironmentalForm'));
const LOTOForm = lazyWithRetry(() => import('./pages/LOTOForm'));
const NoiseAssessmentForm = lazyWithRetry(() => import('./pages/NoiseAssessmentForm'));
const WorkingAtHeightForm = lazyWithRetry(() => import('./pages/WorkingAtHeightForm'));
const ConfinedSpaceForm = lazyWithRetry(() => import('./pages/ConfinedSpaceForm'));
const ChemicalSafetyForm = lazyWithRetry(() => import('./pages/ChemicalSafetyForm'));
const LiftingForm = lazyWithRetry(() => import('./pages/LiftingForm'));
const FleetForm = lazyWithRetry(() => import('./pages/FleetForm'));
const EvacuationSimulatorForm = lazyWithRetry(() => import('./pages/EvacuationSimulatorForm'));
const EvacuationSimulatorHistory = lazyWithRetry(() => import('./pages/EvacuationSimulatorHistory'));
const GroundingProtocol = lazyWithRetry(() => import('./pages/GroundingProtocol'));
const GroundingProtocolForm = lazyWithRetry(() => import('./pages/GroundingProtocolForm'));
const RGRLManager = lazyWithRetry(() => import('./pages/RGRLManager'));
const RGRLForm = lazyWithRetry(() => import('./pages/RGRLForm'));
const RARManager = lazyWithRetry(() => import('./pages/RARManager'));
const RARForm = lazyWithRetry(() => import('./pages/RARForm'));
const ClientPortalManager = lazyWithRetry(() => import('./pages/ClientPortalManager'));
const ClientPortalPublic = lazyWithRetry(() => import('./pages/ClientPortalPublic'));

import { initMetaPixel, trackMetaPageView } from './utils/metaPixel';
import { openPrintOptionsModal, applyPrintOptionsToClone } from './utils/printOptions';

function GlobalPrintGuard() {
  const { isPro } = usePaywall();
  const location = useLocation();

  const isPublicQrRoute =
    location.pathname.startsWith('/v/') ||
    location.pathname.startsWith('/verify') ||
    location.pathname.startsWith('/worker-portal') ||
    location.pathname.startsWith('/portal/') ||
    location.pathname.startsWith('/sign');

  useEffect(() => {
    initMetaPixel();
    trackMetaPageView();
  }, [location.pathname]);

  useEffect(() => {
    // Aplicar clase al body para el bloqueo por CSS (@media print), excepto en vistas públicas QR
    if (typeof document !== 'undefined') {
      if (!isPro && !isPublicQrRoute) {
        document.body.classList.add('not-pro-user');
      } else {
        document.body.classList.remove('not-pro-user');
      }
    }

    const originalPrint = typeof window !== 'undefined' ? window.print.bind(window) : null;
    if (typeof window !== 'undefined') {
      if (!isPro && !isPublicQrRoute) {
        window.print = () => {
          window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'print' } }));
        };
      } else if (originalPrint) {
        // Interceptar window.print() en todos los módulos para ofrecer impresión en blanco y selección de firma
        window.print = () => {
          void (async () => {
            const chosen = await openPrintOptionsModal(document.title || 'Documento H&S');
            if (!chosen) return;

            const needsTransform = chosen.contentMode === 'blank' || chosen.signatureMode !== 'include';
            if (!needsTransform) {
              originalPrint();
              return;
            }

            // Clonar el contenido principal visible para aplicar modo en blanco/firmas sin alterar React
            const rootEl =
              (document.querySelector('.print-area, .pdf-container, main') as HTMLElement | null) ||
              document.getElementById('root');
            if (!rootEl) {
              originalPrint();
              return;
            }

            const existingClone = document.getElementById('hys-direct-print-root');
            if (existingClone) existingClone.remove();

            const cloneWrap = document.createElement('div');
            cloneWrap.id = 'hys-direct-print-root';
            const clonedNode = rootEl.cloneNode(true) as HTMLElement;
            applyPrintOptionsToClone(clonedNode, chosen);
            cloneWrap.appendChild(clonedNode);

            const styleEl = document.createElement('style');
            styleEl.id = 'hys-direct-print-style';
            styleEl.textContent = `
              #hys-direct-print-root { display: none; }
              @media print {
                body > *:not(#hys-direct-print-root) { display: none !important; }
                #hys-direct-print-root { display: block !important; background: #ffffff !important; color: #0f172a !important; }
              }
            `;
            document.head.appendChild(styleEl);
            document.body.appendChild(cloneWrap);

            const cleanup = () => {
              cloneWrap.remove();
              styleEl.remove();
              window.removeEventListener('afterprint', cleanup);
            };
            window.addEventListener('afterprint', cleanup);
            setTimeout(() => {
              originalPrint();
              setTimeout(cleanup, 60000);
            }, 60);
          })();
        };
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      // Bloquear Ctrl+P y Cmd+P (excepto en vistas públicas QR) y derivar al Paywall
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (!isPro && !isPublicQrRoute) {
          e.preventDefault();
          e.stopPropagation();
          window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'print' } }));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      if (typeof window !== 'undefined' && originalPrint) {
        window.print = originalPrint;
      }
      if (typeof document !== 'undefined') {
        document.body.classList.remove('not-pro-user');
      }
    };
  }, [isPro, isPublicQrRoute]);

  return null;
}

function PushNotificationEnabler() {
  const { currentUser } = useAuth();

  // Dispara notificaciones nativas diarias de vencimientos (EPP, matafuegos, etc.)
  useNotificationScheduler();

  useEffect(() => {
    // Native push is handled by NativePermissionRequester with auth context
    if (Capacitor.isNativePlatform()) return;
    if (currentUser?.uid) {
      requestAndSaveToken(currentUser.uid);
    }
  }, [currentUser]);

  return null;
}


function ThemeApplier() {
  const { currentUser } = useAuth();

  useEffect(() => {
    const applyColors = (primary: string | null, secondary: string | null) => {
        if (typeof document === 'undefined') return;
        if (primary) {
           document.documentElement.style.setProperty('--color-primary', primary);
           const hex = primary.replace('#', '');
           if (hex.length === 6) {
               const r = parseInt(hex.substring(0, 2), 16);
               const g = parseInt(hex.substring(2, 4), 16);
               const b = parseInt(hex.substring(4, 6), 16);
               document.documentElement.style.setProperty('--color-primary-rgb', `${r}, ${g}, ${b}`);
           }
        } else {
           document.documentElement.style.removeProperty('--color-primary');
           document.documentElement.style.removeProperty('--color-primary-rgb');
        }
        if (secondary) {
           document.documentElement.style.setProperty('--color-secondary', secondary);
        } else {
           document.documentElement.style.removeProperty('--color-secondary');
        }
    };

    const localPrimary = localStorage.getItem('primaryColor');
    const localSecondary = localStorage.getItem('secondaryColor');
    applyColors(localPrimary, localSecondary);

    // Sanitizar formato legado de companyLogo si quedó guardado como JSON { value: ... }
    try {
      const rawLogo = localStorage.getItem('companyLogo');
      if (rawLogo && rawLogo.startsWith('{')) {
        const parsed = JSON.parse(rawLogo);
        if (parsed && typeof parsed === 'object') {
          if (parsed.value) localStorage.setItem('companyLogo', String(parsed.value));
          else if (parsed.logo) localStorage.setItem('companyLogo', String(parsed.logo));
        }
      }
    } catch {}

    if (currentUser?.uid) {
      const unsubPrimary = listenToValue<string>(currentUser.uid, 'primaryColor', (val) => {
        const strVal = val ? String(val) : null;
        if (strVal) localStorage.setItem('primaryColor', strVal);
        else localStorage.removeItem('primaryColor');
        applyColors(strVal, localStorage.getItem('secondaryColor'));
      });
      const unsubSecondary = listenToValue<string>(currentUser.uid, 'secondaryColor', (val) => {
        const strVal = val ? String(val) : null;
        if (strVal) localStorage.setItem('secondaryColor', strVal);
        else localStorage.removeItem('secondaryColor');
        applyColors(localStorage.getItem('primaryColor'), strVal);
      });
      return () => {
        unsubPrimary?.();
        unsubSecondary?.();
      };
    }
  }, [currentUser]);

  return null;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { currentUser } = useAuth();
  if (!currentUser) {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('promo') === 'cybermonday') {
        localStorage.setItem('active_promo', 'cybermonday');
      }
    } catch {}
    return <Navigate to="/login" replace />;
  }
  return children;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  const navType = useNavigationType();

  useEffect(() => {
    // Solo scrollear arriba si es una nueva navegación, no si volvemos atrás
    if (navType !== 'POP') {
      window.scrollTo(0, 0);
      const timeout = setTimeout(() => {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: 'instant'
        });
      }, 10);
      return () => clearTimeout(timeout);
    }
  }, [pathname, navType]);

  return null;
}

/** Mantiene canonical y og:url sincronizados con la ruta actual (SEO). */
function CanonicalUpdater() {
  const { pathname } = useLocation();
  useEffect(() => {
    const url = `https://asistentehs.com${pathname === '/' ? '/' : pathname.replace(/\/+$/, '')}`;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
  }, [pathname]);
  return null;
}

function TopHeader({ setIsSidebarOpen, setIsSearchOpen }: { setIsSidebarOpen: (v: boolean) => void, setIsSearchOpen: (v: boolean) => void }) {
  const { currentUser } = useAuth();
  const { activeCompany } = useCompany();
  const { t } = useLanguage();
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [fieldMode, setFieldMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('fieldMode') === 'true';
  });
  const location = useLocation();
  const showMenuButton = !!currentUser && location.pathname !== '/login' && location.pathname !== '/ai-camera';

  const toggleFieldMode = () => {
    const next = !fieldMode;
    setFieldMode(next);
    localStorage.setItem('fieldMode', String(next));
    document.documentElement.classList.toggle('field-mode', next);
    if (next) {
      document.documentElement.classList.remove('dark', 'high-contrast');
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(25);
      toast.success('Modo Obra activado: alto contraste luz-día y ahorro de batería', { duration: 2200 });
    } else {
      const savedTheme = localStorage.getItem('theme');
      document.documentElement.classList.toggle('dark', savedTheme === 'dark');
      document.documentElement.classList.toggle('high-contrast', savedTheme === 'high-contrast');
      toast('Modo Obra desactivado', { duration: 1800 });
    }
  };
  
  const isDashboard = location.pathname === '/';

  if (!showMenuButton) return null;

  return (
    <>
      <div
        className="top-header-panel no-print"
        style={{
          position: 'fixed',
          top: 'max(0.6rem, env(safe-area-inset-top))',
          left: '0.65rem',
          right: '0.65rem',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 40,
          background: 'var(--color-header-bg)',
          borderRadius: '10px',
          border: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-sm)',
          transition: 'background-color var(--transition-base), border-color var(--transition-base)'
        }}>
        <div className="flex items-center gap-1.5 sm:gap-2.5 w-full">
        <button
          className="hide-on-mobile"
          onClick={() => setIsSidebarOpen(true)}
          aria-label={t('header.open_menu')}
          style={{
            background: 'var(--color-background)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            width: '40px',
            height: '40px',
            padding: '0',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--color-text)',
            transition: 'all var(--transition-fast)'
          }}
        >
          <Menu weight="bold" size={20} />
        </button>
        <Link to="/" className="min-w-0 flex-1 sm:flex-initial" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none', color: 'var(--color-text)', marginRight: 'auto', transition: 'opacity var(--transition-fast)' }}>
          <img src={localStorage.getItem('companyLogo') || "/logo.png?v=3"} alt="Logo" className="header-logo-img" style={{ height: '32px', width: 'auto', maxWidth: '92px', flexShrink: 0, objectFit: 'contain' }} />
          <h1 className="header-title hidden sm:block" style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--color-text)', letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('app.short_name')}</h1>
        </Link>

        {/* Global Company Selector Chip (Desktop) */}
        <button
          type="button"
          onClick={() => setIsCompanyModalOpen(true)}
          className="hide-on-mobile"
          style={{
            background: 'var(--color-background)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            height: '40px',
            padding: '0 0.75rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            color: 'var(--color-text)',
            fontSize: '0.78rem',
            fontWeight: 700,
            maxWidth: '220px',
            transition: 'all var(--transition-fast)'
          }}
          title={t('header.change_company')}
        >
          <Building2 size={15} style={{ flexShrink: 0, color: '#F59E0B' }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {activeCompany ? activeCompany.name : t('header.all_companies')}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleFieldMode}
          className="header-icon-btn"
          aria-label={fieldMode ? 'Desactivar Modo Obra' : 'Activar Modo Obra (sol directo)'}
          aria-pressed={fieldMode}
          title={fieldMode ? 'Modo Obra activo (clic para desactivar)' : 'Activar Modo Obra (alto contraste sol directo + guantes)'}
          style={{
            background: fieldMode ? '#F59E0B' : 'var(--color-background)',
            border: fieldMode ? '1px solid #F59E0B' : '1px solid var(--color-border)',
            borderRadius: '8px',
            height: '40px',
            padding: '0 0.7rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            color: fieldMode ? '#0B0D10' : 'var(--color-text)',
            fontSize: '0.78rem',
            fontWeight: 800,
            flexShrink: 0,
            transition: 'all var(--transition-fast)'
          }}
        >
          <HardHat size={17} style={{ color: fieldMode ? '#0B0D10' : '#F59E0B' }} />
          <span className="hide-on-mobile">{fieldMode ? 'Obra ON' : 'Obra'}</span>
        </button>

        <button
          onClick={() => setIsSearchOpen(true)}
          aria-label={t('btn.search')}
          title={`${t('btn.search')} (Ctrl+K)`}
          style={{
            background: 'var(--color-background)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            height: '40px',
            padding: '0 0.75rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            color: 'var(--color-text-muted)',
            flexShrink: 0,
            transition: 'all var(--transition-fast)'
          }}
          className="header-search-btn"
        >
          <Search weight="bold" size={18} />
          <span className="hide-on-mobile text-[0.8rem] font-semibold">{t('header.search')}</span>
          <kbd className="hide-on-mobile ml-1 px-1.5 py-0.5 font-mono text-[0.65rem] font-bold rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]">
            Ctrl K
          </kbd>
        </button>
        <HeaderNotifications />
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguageSelector />
          <SyncStatusIndicator />
        </div>
        </div>

        {/* Barra compacta de Empresa Activa (solo móvil) */}
        <button
          type="button"
          onClick={() => setIsCompanyModalOpen(true)}
          className="hide-on-desktop w-full flex items-center justify-between gap-2 mt-1.5 pt-1.5 border-t border-[var(--color-border)] bg-transparent text-left cursor-pointer"
          style={{
            paddingLeft: '0.15rem',
            paddingRight: '0.15rem',
            paddingBottom: '0.05rem',
            boxShadow: 'none',
            borderRadius: 0,
            borderLeft: 'none',
            borderRight: 'none',
            borderBottom: 'none'
          }}
          aria-label={t('header.change_company')}
        >
          <span className="flex items-center gap-1.5 min-w-0 flex-1">
            <Building2 size={14} className="text-[#F59E0B] shrink-0" />
            <span className="text-[11px] font-semibold text-[var(--color-text-muted)] shrink-0">
              Cliente:
            </span>
            <span className="text-xs font-extrabold text-[var(--color-text)] truncate">
              {activeCompany ? activeCompany.name : t('header.all_companies')}
            </span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#F59E0B] shrink-0">
            <span>Cambiar</span>
            <ChevronDown size={13} />
          </span>
        </button>
      </div>

      <CompanySelectorModal
        isOpen={isCompanyModalOpen}
        onClose={() => setIsCompanyModalOpen(false)}
      />
    </>
  );
}

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showPaywallModal, setShowPaywallModal] = useState(false);
  const [paywallReason, setPaywallReason] = useState<'print' | 'ai' | 'module' | undefined>(undefined);
  const location = useLocation();

  // Habilitar el botón de retroceso físico en Android
  useHardwareBackButton();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const syncThemeColor = () => {
      const root = document.documentElement;
      const color = root.classList.contains('high-contrast')
        ? '#000000'
        : root.classList.contains('dark')
        ? '#0B0D10'
        : '#F8FAFC';
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', color);
    };

    const isField = localStorage.getItem('fieldMode') === 'true';
    document.documentElement.classList.toggle('field-mode', isField);
    if (!isField) {
      const savedTheme = localStorage.getItem('theme');
      document.documentElement.classList.toggle('dark', savedTheme === 'dark');
      document.documentElement.classList.toggle('high-contrast', savedTheme === 'high-contrast');
    }
    syncThemeColor();

    const observer = new MutationObserver(syncThemeColor);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(s => !s);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    const handleShowPaywall = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      setPaywallReason(detail?.reason);
      setShowPaywallModal(true);
    };
    window.addEventListener('show-paywall', handleShowPaywall);
    return () => window.removeEventListener('show-paywall', handleShowPaywall);
  }, []);

  return (
    <LanguageProvider>
      <AuthProvider>
        <CompanyProvider>
          <NativePermissionRequester />
          <SyncProvider>
            <ScrollToTop />
            <CanonicalUpdater />
            <GlobalPrintGuard />
            <PushNotificationEnabler />
            <ThemeApplier />
            <Suspense fallback={null}>
              <OnboardingTour />
            </Suspense>
            <OfflineStatusBar />
        <Toaster
          position="top-center"
          reverseOrder={false}
          gutter={8}
          toastOptions={{
            duration: 3000,
            style: {
              borderRadius: '12px',
              background: '#fff',
              color: '#1e293b',
              fontSize: '14px',
              fontWeight: '600',
              boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
              padding: '12px 20px',
            },
            success: { style: { background: '#10b981', color: '#fff' } },
            error: { style: { background: '#ef4444', color: '#fff' } },
          }}
        />
        <PWAReloadPrompt />
        <div className="app-container flex flex-col min-h-screen" style={{ position: 'relative' }}>
          <TopHeader setIsSidebarOpen={setIsSidebarOpen} setIsSearchOpen={setIsSearchOpen} />

          {isSearchOpen && (
            <Suspense fallback={null}>
              <GlobalSearch onClose={() => setIsSearchOpen(false)} />
            </Suspense>
          )}

          <div className="no-print">
            <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
          </div>

          <Suspense fallback={<LoadingScreen />}>
            <div className="main-content flex-1 flex flex-col page-transition">
              <SubscriptionRenewalBanner />
              <Routes location={location}>
                  <Route path="/login" element={<Login />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/__/auth/action" element={<ResetPassword />} />
                  <Route path="/subscribe" element={<ProtectedRoute><Subscription /></ProtectedRoute>} />
                  <Route path="/privacy" element={<PrivacyPolicy />} />
                  <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
                  <Route path="/terms" element={<Terms />} />
                  <Route path="/terminos" element={<Navigate to="/terms" replace />} />
                  <Route path="/v/:uid/:cat/:id" element={<PublicView />} />
                  <Route path="/v/:cat/:id" element={<PublicView />} />
                  <Route path="/v/:id" element={<PublicView />} />
                  <Route path="/portal/:portalId" element={<ClientPortalPublic />} />
                  <Route path="/client-portals" element={<ProtectedRoute><ClientPortalManager /></ProtectedRoute>} />
                  <Route path="/chat" element={<ProtectedRoute><ProfessionalChat /></ProtectedRoute>} />
                  <Route path="/mensajes" element={<ProtectedRoute><ProfessionalChat /></ProtectedRoute>} />

                  {/* Public Routes */}
                  <Route path="/" element={<Home />} />
                  <Route path="/calculadoras" element={<PublicCalculators />} />
                  <Route path="/calculadora-carga-de-fuego" element={<PublicCalculators />} />
                  <Route path="/calculadora-iluminacion-srt-84" element={<PublicCalculators />} />
                  <Route path="/calculadora-dlc-altura" element={<PublicCalculators />} />
                  <Route path="/calculadora-ruido-srt-85" element={<PublicCalculators />} />
                  <Route path="/calculadora-estres-termico-tgbh" element={<PublicCalculators />} />
                  <Route path="/calculadora-dotacion-extintores" element={<PublicCalculators />} />
                  <Route path="/calculadora-indices-siniestralidad-srt" element={<PublicCalculators />} />
                  <Route path="/calculadora-ventilacion-dec-351" element={<PublicCalculators />} />
                  {/* 4 Módulos Libres para Probar (sin IA, bloquea al imprimir/PDF) */}
                  <Route path="/ats" element={<ATS />} />
                  <Route path="/ats/nuevo" element={<ATS />} />
                  <Route path="/fire-load" element={<ProtectedRoute><FireLoad /></ProtectedRoute>} />

                  <Route path="/legislation" element={<Legislation />} />
                  <Route path="/checklists" element={<ChecklistManager />} />
                  <Route path="/create-inspection" element={<CreateInspection />} />
                  <Route path="/checklist" element={<Checklist />} />
                  <Route path="/observation" element={<Observation />} />
                  <Route path="/photos" element={<Photos />} />
                  <Route path="/ai-camera" element={<ProtectedRoute><AICamera /></ProtectedRoute>} />
                  <Route path="/ai-general-camera" element={<ProtectedRoute><AIGeneralCamera /></ProtectedRoute>} />
                  <Route path="/ai-advisor" element={<ProtectedRoute><AIChatAdvisor /></ProtectedRoute>} />
                  <Route path="/ai-advisor/nueva" element={<ProtectedRoute><AIChatAdvisor /></ProtectedRoute>} />
                  <Route path="/ai-report" element={<ProtectedRoute><AIReport /></ProtectedRoute>} />
                  <Route path="/extinguisher-ai" element={<ProtectedRoute><ExtinguisherAI /></ProtectedRoute>} />

                  {/* Safety Modules */}
                  <Route path="/audit" element={<ProtectedRoute><AuditManager /></ProtectedRoute>} />
                  <Route path="/audit/new" element={<ProtectedRoute><AuditForm /></ProtectedRoute>} />
                  <Route path="/audit/:id" element={<ProtectedRoute><AuditDetail /></ProtectedRoute>} />
                  
                  <Route path="/capa" element={<ProtectedRoute><CAPAManager /></ProtectedRoute>} />
                  <Route path="/capa/new" element={<ProtectedRoute><CAPAForm /></ProtectedRoute>} />
                  
                  <Route path="/environmental" element={<ProtectedRoute><EnvironmentalMonitor /></ProtectedRoute>} />
                  <Route path="/environmental-incidents" element={<ProtectedRoute><EnvironmentalIncidents /></ProtectedRoute>} />
                  <Route path="/environmental/new" element={<ProtectedRoute><EnvironmentalForm /></ProtectedRoute>} />
                  
                  <Route path="/loto" element={<ProtectedRoute><LOTOManager /></ProtectedRoute>} />
                  <Route path="/loto/new" element={<ProtectedRoute><LOTOForm /></ProtectedRoute>} />
                  
                  <Route path="/noise-assessment" element={<ProtectedRoute><NoiseAssessment /></ProtectedRoute>} />
                  <Route path="/noise-assessment/new" element={<ProtectedRoute><NoiseAssessmentForm /></ProtectedRoute>} />
                  
                  <Route path="/working-at-height" element={<ProtectedRoute><WorkingAtHeight /></ProtectedRoute>} />
                  <Route path="/working-at-height/new" element={<ProtectedRoute><WorkingAtHeightForm /></ProtectedRoute>} />
                  
                  <Route path="/confined-space" element={<ProtectedRoute><ConfinedSpace /></ProtectedRoute>} />
                  <Route path="/confined-space/new" element={<ProtectedRoute><ConfinedSpaceForm /></ProtectedRoute>} />
                  
                  <Route path="/chemical-safety" element={<ProtectedRoute><ChemicalSafety /></ProtectedRoute>} />
                  <Route path="/chemical-safety/new" element={<ProtectedRoute><ChemicalSafetyForm /></ProtectedRoute>} />
                  
                  <Route path="/grounding" element={<ProtectedRoute><GroundingProtocol /></ProtectedRoute>} />
                  <Route path="/grounding/new" element={<ProtectedRoute><GroundingProtocolForm /></ProtectedRoute>} />
                  <Route path="/grounding/edit/:id" element={<ProtectedRoute><GroundingProtocolForm /></ProtectedRoute>} />
                  
                  <Route path="/rgrl" element={<ProtectedRoute><RGRLManager /></ProtectedRoute>} />
                  <Route path="/rgrl/new" element={<ProtectedRoute><RGRLForm /></ProtectedRoute>} />
                  <Route path="/rgrl/edit/:id" element={<ProtectedRoute><RGRLForm /></ProtectedRoute>} />

                  <Route path="/rar" element={<ProtectedRoute><RARManager /></ProtectedRoute>} />
                  <Route path="/rar/new" element={<ProtectedRoute><RARForm /></ProtectedRoute>} />
                  <Route path="/rar/edit/:id" element={<ProtectedRoute><RARForm /></ProtectedRoute>} />

                  <Route path="/safety-kpis" element={<ProtectedRoute><SafetyKPIs /></ProtectedRoute>} />
                  <Route path="/toolbox-talk" element={<ProtectedRoute><ToolboxTalk /></ProtectedRoute>} />
                  <Route path="/calendar" element={<ProtectedRoute><SafetyCalendar /></ProtectedRoute>} />
                  <Route path="/ai-camera-manager" element={<ProtectedRoute><AICameraManager /></ProtectedRoute>} />
                  <Route path="/ai-general-camera-manager" element={<ProtectedRoute><AIGeneralCameraManager /></ProtectedRoute>} />
                  <Route path="/lighting" element={<ProtectedRoute><LightingReport /></ProtectedRoute>} />

                  {/* 8 NUEVOS MÓDULOS SUITE INTEGRAL */}
                  <Route path="/hot-work" element={<ProtectedRoute><HotWorkPermit /></ProtectedRoute>} />
                  <Route path="/hot-work/new" element={<ProtectedRoute><HotWorkPermitForm /></ProtectedRoute>} />

                  <Route path="/construction-safety-program" element={<ProtectedRoute><ConstructionSafetyProgram /></ProtectedRoute>} />
                  <Route path="/construction-safety-program/new" element={<ProtectedRoute><ConstructionSafetyProgramForm /></ProtectedRoute>} />

                  <Route path="/hazardous-waste" element={<ProtectedRoute><HazardousWasteManager /></ProtectedRoute>} />
                  <Route path="/hazardous-waste/new" element={<ProtectedRoute><HazardousWasteForm /></ProtectedRoute>} />

                  <Route path="/excavations" element={<ProtectedRoute><ExcavationSafetyManager /></ProtectedRoute>} />
                  <Route path="/excavations/new" element={<ProtectedRoute><ExcavationSafetyForm /></ProtectedRoute>} />

                  <Route path="/atex" element={<ProtectedRoute><ATEXManager /></ProtectedRoute>} />
                  <Route path="/atex/new" element={<ProtectedRoute><ATEXAssessmentForm /></ProtectedRoute>} />

                  <Route path="/first-aid-aed" element={<ProtectedRoute><FirstAidAEDManager /></ProtectedRoute>} />

                  <Route path="/arc-flash" element={<ProtectedRoute><ArcFlashManager /></ProtectedRoute>} />
                  <Route path="/arc-flash/new" element={<ProtectedRoute><ArcFlashPermitForm /></ProtectedRoute>} />

                  <Route path="/industrial-environment" element={<ProtectedRoute><IndustrialEnvironmentManager /></ProtectedRoute>} />
                  <Route path="/industrial-environment/new" element={<ProtectedRoute><IndustrialEnvironmentForm /></ProtectedRoute>} />

                  <Route path="/forklifts" element={<ProtectedRoute><ForkliftSrt960Manager /></ProtectedRoute>} />
                  <Route path="/forklifts/check" element={<ProtectedRoute><ForkliftDailyCheckForm /></ProtectedRoute>} />
                  <Route path="/autoelevadores" element={<ProtectedRoute><ForkliftSrt960Manager /></ProtectedRoute>} />
                  <Route path="/operations-control" element={<ProtectedRoute><OperationsControlBoard /></ProtectedRoute>} />
                  <Route path="/hidrogruas-tanques" element={<ProtectedRoute><OperationsControlBoard /></ProtectedRoute>} />
                  <Route path="/autoelevadores/check" element={<ProtectedRoute><ForkliftDailyCheckForm /></ProtectedRoute>} />

                  <Route path="/legal-matrix" element={<ProtectedRoute><LegalComplianceMatrix /></ProtectedRoute>} />
                  <Route path="/matriz-legal" element={<ProtectedRoute><LegalComplianceMatrix /></ProtectedRoute>} />

                  <Route path="/ventilation" element={<ProtectedRoute><VentilationStudyManager /></ProtectedRoute>} />
                  <Route path="/ventilacion" element={<ProtectedRoute><VentilationStudyManager /></ProtectedRoute>} />

                  <Route path="/pts" element={<ProtectedRoute><PTSProcedureManager /></ProtectedRoute>} />
                  <Route path="/procedimientos-seguros" element={<ProtectedRoute><PTSProcedureManager /></ProtectedRoute>} />

                  <Route path="/racks" element={<ProtectedRoute><RackInspectionManager /></ProtectedRoute>} />
                  <Route path="/estanterias-iram-38500" element={<ProtectedRoute><RackInspectionManager /></ProtectedRoute>} />

                  <Route path="/dossier" element={<ProtectedRoute><DossierZipManager /></ProtectedRoute>} />
                  <Route path="/dossier-inspeccion" element={<ProtectedRoute><DossierZipManager /></ProtectedRoute>} />

                  {/* Dashboard & Tools */}
                  <Route path="/risk" element={<RiskAssessment />} />
                  <Route path="/report" element={<Report />} />
                  <Route path="/risk-matrix" element={<RiskMatrix />} />
                  <Route path="/risk-matrix-report" element={<RiskMatrixReport />} />
                  <Route path="/incident-heatmap" element={<ProtectedRoute><IncidentHeatmap /></ProtectedRoute>} />
                  <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
                  <Route path="/reports-report" element={<ProtectedRoute><ReportsReport /></ProtectedRoute>} />
                  <Route path="/entrenamientos" element={<ProtectedRoute><TrainingManagement /></ProtectedRoute>} />
                  <Route path="/medical" element={<ProtectedRoute><MedicalAptitudes /></ProtectedRoute>} />
                  <Route path="/alcohol-drug-control" element={<ProtectedRoute><AlcoholDrugControl /></ProtectedRoute>} />
                  <Route path="/alcoholemia" element={<ProtectedRoute><AlcoholDrugControl /></ProtectedRoute>} />
                  <Route path="/emergency-plan" element={<ProtectedRoute><EmergencyPlan /></ProtectedRoute>} />
                  <Route path="/worker-portal" element={<ProtectedRoute><WorkerPortal /></ProtectedRoute>} />
                  <Route path="/worker-portal/:dni" element={<ProtectedRoute><WorkerPortal /></ProtectedRoute>} />
                  <Route path="/accident-history" element={<ProtectedRoute><AccidentHistory /></ProtectedRoute>} />
                  <Route path="/ergonomics" element={<ProtectedRoute><Ergonomics /></ProtectedRoute>} />
                  <Route path="/ergonomics-form" element={<ProtectedRoute><ErgonomicsForm /></ProtectedRoute>} />
                  <Route path="/ergonomics-report" element={<ProtectedRoute><ErgonomicsReport /></ProtectedRoute>} />

                  {/* Protected Private Routes */}
                  <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                  <Route path="/personal-data" element={<ProtectedRoute><PersonalData /></ProtectedRoute>} />
                  <Route path="/signature-stamp" element={<ProtectedRoute><SignatureStamp /></ProtectedRoute>} />
                  <Route path="/security" element={<ProtectedRoute><Security /></ProtectedRoute>} />
                  <Route path="/settings" element={<ProtectedRoute><AppSettings /></ProtectedRoute>} />
                  <Route path="/history" element={<ProtectedRoute><History /></ProtectedRoute>} />



                  <Route path="/work-permit" element={<ProtectedRoute><WorkPermit /></ProtectedRoute>} />
                  <Route path="/work-permit-history" element={<Navigate to="/work-permit" replace />} />
                  <Route path="/risk-assessment-history" element={<ProtectedRoute><RiskAssessmentHistory /></ProtectedRoute>} />
                  <Route path="/admin/requests" element={<ProtectedRoute><AdminRequests /></ProtectedRoute>} />
                  <Route path="/admin/users" element={<ProtectedRoute><AdminUsers /></ProtectedRoute>} />
                  <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
                  <Route path="/ppe-tracker" element={<ProtectedRoute><PPETracker /></ProtectedRoute>} />
                  <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                  <Route path="/management-report" element={<ProtectedRoute><ManagementReport /></ProtectedRoute>} />
                  <Route path="/accident-investigation" element={<ProtectedRoute><AccidentInvestigation /></ProtectedRoute>} />
                  <Route path="/training-management" element={<ProtectedRoute><TrainingManagement /></ProtectedRoute>} />


                  <Route path="/extintores" element={<ProtectedRoute><ExtintoresManager /></ProtectedRoute>} />
                  <Route path="/extintores/inspect/:id" element={<ProtectedRoute><ExtinguisherInspection /></ProtectedRoute>} />
                  <Route path="/verify" element={<PublicView />} />
                  <Route path="/verify/:id" element={<PublicView />} />
                  <Route path="/sign" element={<MobileSignView />} />
                  <Route path="/sign/:permitId/:role" element={<MobileSignView />} />
                  <Route path="/thermal-stress" element={<ProtectedRoute><ThermalStress /></ProtectedRoute>} />
                  <Route path="/drills" element={<ProtectedRoute><Drills /></ProtectedRoute>} />
                  <Route path="/drills/new" element={<ProtectedRoute><DrillsForm /></ProtectedRoute>} />
                  <Route path="/risk-maps" element={<ProtectedRoute><RiskMapGenerator /></ProtectedRoute>} />
                  <Route path="/risk-maps-history" element={<ProtectedRoute><RiskMapHistory /></ProtectedRoute>} />
                  <Route path="/stop-cards" element={<ProtectedRoute><StopCards /></ProtectedRoute>} />
                  <Route path="/stop-cards/new" element={<ProtectedRoute><StopCardsForm /></ProtectedRoute>} />
                  <Route path="/logo-settings" element={<ProtectedRoute><LogoSettings /></ProtectedRoute>} />
                  <Route path="/contractors" element={<ProtectedRoute><ContractorMatrix /></ProtectedRoute>} />
                  <Route path="/contractor-matrix" element={<ProtectedRoute><ContractorMatrix /></ProtectedRoute>} />
                  <Route path="/lifting-form" element={<ProtectedRoute><LiftingForm /></ProtectedRoute>} />
                  <Route path="/fleet-form" element={<ProtectedRoute><FleetForm /></ProtectedRoute>} />
                  <Route path="/evacuation-form" element={<ProtectedRoute><EvacuationSimulatorForm /></ProtectedRoute>} />
                  <Route path="/evacuation-history" element={<ProtectedRoute><EvacuationSimulatorHistory /></ProtectedRoute>} />
                  <Route path="/security-trust" element={<TrustCenter />} />
                  <Route path="/asset-scanner" element={<ProtectedRoute><AssetQRScanner /></ProtectedRoute>} />
                  <Route path="/legajos" element={<ProtectedRoute><Legajos /></ProtectedRoute>} />
                  <Route path="/legajos/nuevo" element={<ProtectedRoute><LegajoForm /></ProtectedRoute>} />
                  <Route path="/legajos/editar/:id" element={<ProtectedRoute><LegajoForm /></ProtectedRoute>} />

                  <Route path="/auditor/:token" element={<AuditorPortal />} />
                  <Route path="/risk-matrix-history" element={<ProtectedRoute><History view="matrices" /></ProtectedRoute>} />
                  <Route path="/matrices" element={<Navigate to="/risk-matrix" replace />} />
                  <Route path="*" element={<NotFound />} />
              </Routes>
            </div>
          </Suspense>
          <div className="no-print w-full">
            <Footer />
            <InstallBanner />
          </div>
          <Suspense fallback={null}>
            <FloatingAssistant />
          </Suspense>
          <BottomNav onMenuClick={() => setIsSidebarOpen(true)} />
          {showPaywallModal && (
            <Suspense fallback={null}>
              <PaywallModal
                isOpen={showPaywallModal}
                reason={paywallReason}
                onClose={() => {
                  setShowPaywallModal(false);
                  setPaywallReason(undefined);
                }}
              />
            </Suspense>
          )}
          {/* Sin publicidad para mejorar retención y conversión a PRO */}
        </div>
      </SyncProvider>
    </CompanyProvider>
  </AuthProvider>
</LanguageProvider>
  );
}

export default App;
