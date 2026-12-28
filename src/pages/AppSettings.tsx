import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Moon, Sun, Smartphone, Bell, Shield, Info, ChevronRight, Cloud,
  RefreshCw, CheckCircle, Lock, Download, Upload, TriangleAlert,
  Globe, User, PenTool, Image as ImageIcon,
  Building2, Zap, Volume2, FileCheck2, RotateCcw, Check, Wrench
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useCompany } from '../contexts/CompanyContext';
import { countryList } from '../data/legislationData';
import { Language } from '../utils/i18n';
import {
  pushAllToCloud,
  SYNC_COLLECTIONS,
  SYNC_DOCUMENTS,
  SYNC_VALUES
} from '../services/cloudSync';
import ModuleHeader from '../components/ModuleHeader';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { setOfflineItem } from '../utils/offlineStore';
import {
  getOfflineFieldStatus,
  prefetchFieldModules,
  type OfflineFieldStatus
} from '../utils/offlineFieldCache';

const STORAGE_KEY_LABELS: Record<string, string> = {
  ai_camera_history: 'Cámara IA (EPP)',
  ai_general_camera_history: 'Cámara IA (Riesgos)',
  ehs_extinguisher_ai_history: 'Extintor IA',
  inspections_history: 'Inspecciones y Checklists',
  ehs_risk_maps: 'Mapas de Riesgo',
  ehs_photos_db: 'Galería de Fotos',
  ats_history: 'ATS',
  reports_history: 'Informes Técnicos',
  work_permits_history: 'Permisos de Trabajo',
  signatureStampData: 'Firma y Sello',
  companyLogo: 'Logo de Empresa',
  personalData: 'Datos Personales',
  ehs_companies_list: 'Empresas y Logos',
  hys_companies_list: 'Empresas y Logos',
  ehs_corporate_branding: 'Identidad Corporativa',
  fireload_history: 'Carga de Fuego',
  training_history: 'Capacitaciones',
  ops_cistern_pins_db: 'Coordenadas / Cisternas'
};

function formatStorageKeyLabel(key: string): string {
  if (STORAGE_KEY_LABELS[key]) return STORAGE_KEY_LABELS[key];
  if (key.startsWith('ai_report_full_')) return 'Caché temporal IA';
  if (key.startsWith('checklist_')) return 'Borrador de Checklist';
  if (key.startsWith('draft_') || key.startsWith('temp_') || key.startsWith('cache_')) return 'Caché temporal';
  return key.replace(/^ehs_|^hys_/i, '').replace(/_/g, ' ');
}

async function compressDataUrlImage(dataUrl: string, maxDim = 900, quality = 0.72): Promise<string> {
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/')) return dataUrl;
  if (dataUrl.startsWith('data:image/svg') || dataUrl.length < 80000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        const keepPng = dataUrl.startsWith('data:image/png') && width <= 500 && height <= 500;
        if (!keepPng) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = keepPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function compressImagesDeep(value: any): Promise<{ value: any; changed: boolean }> {
  if (typeof value === 'string') {
    if (value.startsWith('data:image/') && value.length >= 80000) {
      const next = await compressDataUrlImage(value);
      return { value: next, changed: next !== value };
    }
    return { value, changed: false };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const out = [];
    for (const item of value) {
      const res = await compressImagesDeep(item);
      if (res.changed) changed = true;
      out.push(res.value);
    }
    return { value: out, changed };
  }
  if (value && typeof value === 'object') {
    let changed = false;
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      const res = await compressImagesDeep(v);
      if (res.changed) changed = true;
      out[k] = res.value;
    }
    return { value: out, changed };
  }
  return { value, changed: false };
}

const BACKUP_KEYS = [
  ...SYNC_COLLECTIONS,
  ...SYNC_DOCUMENTS,
  ...SYNC_VALUES,
  'ehs_assets',
  'safety_calendar_events',
  'hys_companies_list',
  'ehs_corporate_branding',
  'ehs_system_preferences'
];

interface SystemPreferences {
  notifications: boolean;
  offlineSync: boolean;
  dataSaver: boolean;
  scannerSound: boolean;
  autoBrandingPdf: boolean;
}

const DEFAULT_PREFS: SystemPreferences = {
  notifications: true,
  offlineSync: true,
  dataSaver: false,
  scannerSound: true,
  autoBrandingPdf: true
};

export default function AppSettings(): React.ReactElement | null {
  useDocumentTitle('Configuración del Sistema');
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncing, lastSync, isOnline, pendingCount, syncPulse, forceSyncNow } = useSync();
  const { language, setLanguage, selectedFramework, setSelectedFramework, countryNorms } = useLanguage();
  const { activeCompany, companies } = useCompany();

  const [theme, setTheme] = useState<string>(() => localStorage.getItem('theme') || 'dark');
  const [manualSyncing, setManualSyncing] = useState(false);
  const [repairingCache, setRepairingCache] = useState(false);
  const [prefs, setPrefs] = useState<SystemPreferences>(() => {
    try {
      const saved = localStorage.getItem('ehs_system_preferences');
      if (saved) return { ...DEFAULT_PREFS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_PREFS;
  });
  const [storageVersion, setStorageVersion] = useState(0);
  const [optimizingStorage, setOptimizingStorage] = useState(false);
  const [offlineFieldStatus, setOfflineFieldStatus] = useState<OfflineFieldStatus>(() => getOfflineFieldStatus());
  const [preparingOffline, setPreparingOffline] = useState(false);
  const [offlineProgress, setOfflineProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const handlePrepareOfflineField = async () => {
    if (!navigator.onLine) {
      toast.error('Necesitás conexión (Wi-Fi o datos) para descargar los módulos de obra.');
      return;
    }
    setPreparingOffline(true);
    setOfflineProgress({ done: 0, total: offlineFieldStatus.totalCount, label: 'Iniciando descarga...' });
    try {
      const nextStatus = await prefetchFieldModules((done, total, label) => {
        setOfflineProgress({ done, total, label });
      });
      setOfflineFieldStatus(nextStatus);
      toast.success(`¡Listo para obra! ${nextStatus.cachedCount}/${nextStatus.totalCount} módulos disponibles sin señal.`);
    } catch (err: any) {
      toast.error(err?.message || 'No se pudieron precargar los módulos de obra.');
    } finally {
      setPreparingOffline(false);
    }
  };

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    setTheme(savedTheme);
    const bump = () => setStorageVersion((v) => v + 1);
    window.addEventListener('storage', bump);
    window.addEventListener('signatureStampUpdated', bump);
    return () => {
      window.removeEventListener('storage', bump);
      window.removeEventListener('signatureStampUpdated', bump);
    };
  }, []);

  const toggleTheme = (newTheme: string) => {
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    localStorage.setItem('fieldMode', 'false');
    document.documentElement.classList.remove('field-mode');
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
    document.documentElement.classList.toggle('high-contrast', newTheme === 'high-contrast');
    if (newTheme === 'high-contrast') {
      document.documentElement.setAttribute('data-theme', 'high-contrast');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    toast.success(
      newTheme === 'dark'
        ? 'Modo Oscuro activado'
        : newTheme === 'high-contrast'
        ? 'Modo Alto Contraste Industrial activado'
        : 'Modo Claro activado'
    );
  };

  const handleTogglePref = async (key: keyof SystemPreferences) => {
    const nextValue = !prefs[key];
    if (key === 'notifications' && nextValue && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') {
            toast.error('Permiso de notificaciones denegado por el navegador');
          }
        } catch {
          // ignore
        }
      }
    }
    const updated = { ...prefs, [key]: nextValue };
    setPrefs(updated);
    localStorage.setItem('ehs_system_preferences', JSON.stringify(updated));
    toast.success('Preferencia actualizada');
  };

  const handleTestNotification = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        new Notification('Asistente HYS', {
          body: 'Las alertas preventivas y recordatorios de vencimientos están activos.',
          icon: '/logo.png'
        });
      } else if (Notification.permission !== 'denied') {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          new Notification('Asistente HYS', {
            body: 'Notificaciones activadas correctamente.',
            icon: '/logo.png'
          });
        }
      }
    }
    toast.success('Alerta de prueba enviada correctamente');
  };

  const handleManualSync = async () => {
    if (!currentUser) {
      toast.error('Iniciá sesión para sincronizar tus datos en la nube.');
      return;
    }
    setManualSyncing(true);
    try {
      await pushAllToCloud(currentUser.uid);
      const count = await forceSyncNow();
      setStorageVersion((v) => v + 1);
      toast.success(
        count > 0
          ? `Sincronización completa (${count} módulos actualizados desde la nube)`
          : 'Datos sincronizados correctamente con la nube'
      );
    } catch {
      toast.error('Error al sincronizar. Verificá tu conexión a internet.');
    } finally {
      setManualSyncing(false);
    }
  };

  const handleRepairAppCache = async () => {
    setRepairingCache(true);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      toast.success('Caché de la aplicación limpiada. Recargando versión actualizada...');
      setTimeout(() => window.location.reload(), 700);
    } catch {
      toast.error('No se pudo limpiar la caché automáticamente. Probá con Ctrl + Shift + R.');
      setRepairingCache(false);
    }
  };

  // Optimizar almacenamiento local sin borrar registros de texto ni datos en la nube
  const handleOptimizeStorage = async () => {
    setOptimizingStorage(true);
    try {
      const measureBytes = () => {
        let sum = 0;
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          const v = localStorage.getItem(k) || '';
          sum += (k.length + v.length) * 2;
        }
        return sum;
      };

      const beforeBytes = measureBytes();
      const allKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) allKeys.push(k);
      }

      // 1. Eliminar temporales / cachés huérfanas y duplicados de firma
      for (const k of allKeys) {
        if (
          k.startsWith('ai_report_full_') ||
          k.startsWith('temp_') ||
          k.startsWith('draft_') ||
          k.startsWith('cache_') ||
          (k.startsWith('checklist_') && k !== 'checklist_tutorial_seen' && !k.includes('history'))
        ) {
          localStorage.removeItem(k);
        }
      }

      // Si ya existe signatureStampData, evitar duplicado gigante en capturedSignature
      if (localStorage.getItem('signatureStampData') && localStorage.getItem('capturedSignature')) {
        const cap = localStorage.getItem('capturedSignature') || '';
        if (cap.length > 40000) {
          localStorage.removeItem('capturedSignature');
        }
      }

      // 2. Comprimir imágenes base64 pesadas (>80 KB) dentro de historiales y logos (respaldando original en IndexedDB)
      for (const k of allKeys) {
        if (k === 'signatureStampData') continue;
        const raw = localStorage.getItem(k);
        if (!raw || raw.length < 80000) continue;

        if (raw.startsWith('data:image/')) {
          await setOfflineItem(`backup_${k}`, raw).catch(() => {});
          const compressed = await compressDataUrlImage(raw, 900, 0.72);
          if (compressed.length < raw.length) {
            try {
              localStorage.setItem(k, compressed);
            } catch {
              // ignore
            }
          }
        } else if (raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
          try {
            const parsed = JSON.parse(raw);
            const res = await compressImagesDeep(parsed);
            if (res.changed) {
              const serialized = JSON.stringify(res.value);
              if (serialized.length < raw.length) {
                await setOfflineItem(`backup_${k}`, raw).catch(() => {});
                localStorage.setItem(k, serialized);
              }
            }
          } catch {
            // ignore non-JSON
          }
        }
      }

      const afterBytes = measureBytes();
      const freedKb = Math.max(0, Math.round((beforeBytes - afterBytes) / 1024));
      setStorageVersion((v) => v + 1);

      if (freedKb > 0) {
        toast.success(`Memoria optimizada: se liberaron ${freedKb} KB sin perder registros.`);
      } else {
        toast.success('La memoria local ya está optimizada.');
      }
    } catch {
      toast.error('No se pudo optimizar el almacenamiento local.');
    } finally {
      setOptimizingStorage(false);
    }
  };

  // Diagnóstico de almacenamiento local y perfil
  const systemDiagnostics = useMemo(() => {
    let totalBytes = 0;
    let totalRecords = 0;
    let activeModules = 0;
    const keySizes: { key: string; label: string; kb: number }[] = [];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        const val = localStorage.getItem(key) || '';
        const bytes = (key.length + val.length) * 2;
        totalBytes += bytes;
        const kb = Math.round(bytes / 1024);
        if (kb >= 10) {
          keySizes.push({ key, label: formatStorageKeyLabel(key), kb });
        }
      }

      const uniqueKeys = Array.from(new Set(BACKUP_KEYS));
      uniqueKeys.forEach((key) => {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        activeModules++;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) totalRecords += parsed.length;
          else if (parsed && typeof parsed === 'object') totalRecords += 1;
        } catch {
          totalRecords += 1;
        }
      });
    } catch {
      // ignore
    }

    let personalData: any = null;
    let hasSignature = false;
    let hasLogo = false;
    try {
      personalData = safeGetLocalStorage<any>('personalData', null);
      const sigStampRaw = localStorage.getItem('signatureStampData');
      let hasSigStamp = false;
      if (sigStampRaw) {
        const trimmed = sigStampRaw.trim();
        if (trimmed.startsWith('data:')) {
          hasSigStamp = true;
        } else {
          const parsedSig = JSON.parse(trimmed);
          hasSigStamp = Boolean(parsedSig?.signature || parsedSig?.stamp);
        }
      }
      const capturedSig = localStorage.getItem('capturedSignature');
      hasSignature = Boolean(
        hasSigStamp ||
        (capturedSig && capturedSig.trim() !== '' && capturedSig !== 'null' && capturedSig !== 'undefined')
      );
      const rawLogo = localStorage.getItem('companyLogo');
      const hasValidLocalLogo = Boolean(
        rawLogo && rawLogo.trim() !== '' && rawLogo !== 'null' && rawLogo !== 'undefined'
      );
      hasLogo = hasValidLocalLogo || Boolean(activeCompany?.logo);
    } catch {
      // ignore
    }

    const kbUsed = Math.max(1, Math.round(totalBytes / 1024));
    const quotaPercent = Math.min(100, Math.round((kbUsed / 5120) * 100));
    const topStorageItems = keySizes.sort((a, b) => b.kb - a.kb).slice(0, 4);

    return {
      kbUsed,
      quotaPercent,
      totalRecords,
      activeModules,
      topStorageItems,
      personalData,
      hasSignature,
      hasLogo
    };
  }, [storageVersion, activeCompany, syncPulse]);

  // Exportar JSON completo
  const handleExport = () => {
    const backup: { version: number; exportedAt: string; framework: string; data: Record<string, any> } = {
      version: 3,
      exportedAt: new Date().toISOString(),
      framework: selectedFramework,
      data: {}
    };
    const uniqueKeys = Array.from(new Set(BACKUP_KEYS));
    uniqueKeys.forEach((k) => {
      const val = localStorage.getItem(k);
      if (val !== null) {
        try {
          backup.data[k] = JSON.parse(val);
        } catch {
          backup.data[k] = val;
        }
      }
    });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_hys_${getLocalTodayIso()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Copia de seguridad (.JSON) descargada');
  };

  // Importar JSON
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (!parsed.data || typeof parsed.data !== 'object') throw new Error('Formato inválido');
        let imported = 0;
        const allowedKeys = new Set(BACKUP_KEYS.filter((k) => k !== 'subscriptionData'));
        Object.entries(parsed.data).forEach(([k, v]) => {
          if (allowedKeys.has(k)) {
            localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
            imported++;
          }
        });
        setStorageVersion((v) => v + 1);
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new Event('signatureStampUpdated'));
        if (currentUser) {
          pushAllToCloud(currentUser.uid).catch(() => {});
        }
        toast.success(`Backup restaurado (${imported} módulos actualizados)`);
      } catch {
        toast.error('El archivo seleccionado no es un backup válido de Asistente HYS.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetPreferences = () => {
    setPrefs(DEFAULT_PREFS);
    localStorage.setItem('ehs_system_preferences', JSON.stringify(DEFAULT_PREFS));
    toggleTheme('dark');
    toast.success('Preferencias restauradas a los valores recomendados');
  };

  const activeCountryInfo = useMemo(() => {
    return countryList.find((c) => c.code === selectedFramework) || countryList[0];
  }, [selectedFramework]);

  return (
    <div
      className="container max-w-7xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{ paddingTop: '6rem', paddingBottom: '6rem' }}
    >
      {/* Encabezado plano y técnico */}
      <ModuleHeader
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: 'Configuración' }]}
        title="Configuración y Preferencias"
        subtitle="Personalización de interfaz, marco normativo, sincronización en la nube, respaldos JSON y mantenimiento."
        action={
          currentUser ? (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={manualSyncing || syncing}
              style={{
                backgroundColor: '#F59E0B',
                color: '#0B0D10',
                border: 'none',
                padding: '0.55rem 1rem',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                cursor: manualSyncing || syncing ? 'wait' : 'pointer',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <RefreshCw className={`w-4 h-4 ${manualSyncing || syncing ? 'animate-spin' : ''}`} />
              <span>{manualSyncing || syncing ? 'Sincronizando...' : 'Sincronizar Nube'}</span>
            </button>
          ) : undefined
        }
      />

      {/* ── 4 KPIs UNIFORMES ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div
          style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          className="p-3.5 sm:p-4 rounded-lg border min-w-0 text-left"
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: currentUser ? (isOnline ? '#16A34A' : '#F59E0B') : '#64748B' }}
            />
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider m-0 truncate" style={{ color: 'var(--color-text-muted)' }}>
              Estado Cloud
            </p>
          </div>
          <p
            className="text-sm sm:text-base font-bold mt-0.5 mb-0 truncate"
            style={{ color: currentUser ? (isOnline ? '#16A34A' : '#D97706') : 'var(--color-text)' }}
          >
            {currentUser ? (isOnline ? 'Sincronizado' : 'Modo Offline') : 'Solo Local'}
          </p>
          <p className="text-[11px] font-mono m-0 mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
            {lastSync
              ? `Últ. sync: ${lastSync.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`
              : currentUser
              ? 'Nube activa'
              : 'Sin sesión activa'}
          </p>
        </div>

        <div
          style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          className="p-3.5 sm:p-4 rounded-lg border min-w-0 text-left"
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#64748B' }} />
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider m-0 truncate" style={{ color: 'var(--color-text-muted)' }}>
              Marco Normativo
            </p>
          </div>
          <p className="text-sm sm:text-base font-bold mt-0.5 mb-0 truncate" style={{ color: 'var(--color-text)' }}>
            {activeCountryInfo.shortName}
          </p>
          <p className="text-[11px] font-mono m-0 mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
            {countryNorms.general}
          </p>
        </div>

        <div
          style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          className="p-3.5 sm:p-4 rounded-lg border min-w-0 text-left"
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor:
                  systemDiagnostics.quotaPercent > 85
                    ? '#dc2626'
                    : systemDiagnostics.quotaPercent > 65
                    ? '#F59E0B'
                    : '#16A34A'
              }}
            />
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider m-0 truncate" style={{ color: 'var(--color-text-muted)' }}>
              Datos Locales
            </p>
          </div>
          <p className="text-sm sm:text-base font-bold mt-0.5 mb-0 truncate" style={{ color: 'var(--color-text)' }}>
            {systemDiagnostics.totalRecords} registros
          </p>
          <p className="text-[11px] font-mono m-0 mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
            {systemDiagnostics.kbUsed} KB · {systemDiagnostics.activeModules} mód.
          </p>
        </div>

        <div
          style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          className="p-3.5 sm:p-4 rounded-lg border min-w-0 text-left"
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#F59E0B' }} />
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider m-0 truncate" style={{ color: 'var(--color-text-muted)' }}>
              Apariencia Activa
            </p>
          </div>
          <p className="text-sm sm:text-base font-bold mt-0.5 mb-0 truncate" style={{ color: 'var(--color-text)' }}>
            {theme === 'dark' ? 'Modo Oscuro' : theme === 'high-contrast' ? 'Alto Contraste' : 'Modo Claro'}
          </p>
          <p className="text-[11px] font-mono m-0 mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
            Idioma: {language === 'es' ? 'Español' : language === 'en' ? 'English' : 'Português'}
          </p>
        </div>
      </div>

      {/* ── GRILLA PRINCIPAL DE 2 COLUMNAS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* COLUMNA IZQUIERDA (7 COLUMNAS) */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 1. APARIENCIA Y TEMA VISUAL */}
          <div
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            className="rounded-lg border p-4 sm:p-5"
          >
            <div className="flex items-center gap-2.5 pb-3.5 mb-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
              <div
                className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text)'
                }}
              >
                {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <div className="text-left">
                <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Tema de Interfaz y Visualización
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                  Adaptá el contraste según trabajes en oficina o en planta bajo luz solar intensa.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  key: 'light',
                  title: 'Modo Claro',
                  sub: 'Ideal para obra/día y lectura',
                  icon: <Sun className="w-4 h-4" />
                },
                {
                  key: 'dark',
                  title: 'Modo Oscuro',
                  sub: 'Oficina/noche y ahorro de batería',
                  icon: <Moon className="w-4 h-4" />
                },
                {
                  key: 'high-contrast',
                  title: 'Alto Contraste',
                  sub: 'Uso industrial al aire libre',
                  icon: <Zap className="w-4 h-4" />
                }
              ].map((item) => {
                const isSelected = theme === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleTheme(item.key)}
                    style={{
                      backgroundColor: 'var(--color-background)',
                      borderColor: isSelected ? '#F59E0B' : 'var(--color-border)',
                      color: 'var(--color-text)',
                      padding: '0.85rem',
                      borderRadius: '8px',
                      borderWidth: isSelected ? '2px' : '1px',
                      borderStyle: 'solid',
                      textAlign: 'left',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="flex sm:flex-col items-center sm:items-start justify-between gap-2.5 cursor-pointer transition-colors w-full"
                  >
                    <div className="flex items-center gap-2.5 sm:justify-between sm:w-full">
                      <div
                        className="w-8 h-8 rounded flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isSelected ? '#F59E0B' : 'var(--color-surface)',
                          color: isSelected ? '#0B0D10' : 'var(--color-text)',
                          border: isSelected ? 'none' : '1px solid var(--color-border)'
                        }}
                      >
                        {item.icon}
                      </div>
                      <div className="sm:hidden">
                        <p className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                          {item.title}
                        </p>
                        <p className="text-[11px] m-0 mt-0.5 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                          {item.sub}
                        </p>
                      </div>
                      {isSelected && (
                        <span
                          style={{ backgroundColor: '#F59E0B', color: '#0B0D10' }}
                          className="hidden sm:inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase items-center gap-1"
                        >
                          <Check className="w-3 h-3" /> Activo
                        </span>
                      )}
                    </div>
                    <div className="hidden sm:block">
                      <p className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                        {item.title}
                      </p>
                      <p className="text-[11px] m-0 mt-0.5 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                        {item.sub}
                      </p>
                    </div>
                    {isSelected && (
                      <span
                        style={{ backgroundColor: '#F59E0B', color: '#0B0D10' }}
                        className="sm:hidden px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase flex items-center gap-1 shrink-0"
                      >
                        <Check className="w-3 h-3" /> Activo
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. IDIOMA Y MARCO NORMATIVO MULTINACIONAL */}
          <div
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            className="rounded-lg border p-4 sm:p-5"
          >
            <div className="flex items-center gap-2.5 pb-3.5 mb-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
              <div
                className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text)'
                }}
              >
                <Globe className="w-4 h-4" />
              </div>
              <div className="text-left">
                <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Idioma y Marco Legal de Higiene y Seguridad
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                  Adapta automáticamente todas las leyes, decretos y protocolos técnicos en informes y calculadoras.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4 text-left">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--color-text-muted)' }}>
                  Idioma de la Plataforma
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { code: 'es' as Language, label: 'Español' },
                    { code: 'en' as Language, label: 'English' },
                    { code: 'pt' as Language, label: 'Português' }
                  ].map((lang) => {
                    const active = language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => {
                          setLanguage(lang.code);
                          toast.success(`Idioma cambiado a ${lang.label}`);
                        }}
                        style={{
                          backgroundColor: active ? '#F59E0B' : 'var(--color-background)',
                          color: active ? '#0B0D10' : 'var(--color-text)',
                          borderColor: active ? '#F59E0B' : 'var(--color-border)',
                          padding: '0.5rem 0.35rem',
                          borderRadius: '6px',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          boxShadow: 'none',
                          marginBottom: 0
                        }}
                        className="text-xs font-bold cursor-pointer transition-colors flex items-center justify-center truncate"
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--color-text-muted)' }}>
                  País / Jurisdicción Legal
                </label>
                <select
                  value={selectedFramework}
                  onChange={(e) => {
                    setSelectedFramework(e.target.value);
                    toast.success('Marco normativo actualizado en toda la aplicación');
                  }}
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    borderColor: 'var(--color-border)',
                    marginBottom: 0,
                    padding: '0.52rem 0.8rem',
                    borderRadius: '6px'
                  }}
                  className="w-full text-xs font-semibold border focus:outline-none"
                >
                  {countryList.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Vista previa de normas activas */}
            <div
              style={{
                backgroundColor: 'var(--color-background)',
                borderColor: 'var(--color-border)'
              }}
              className="rounded-md border p-3.5 text-left"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
                  Normativa Vigente ({countryNorms.name})
                </span>
                <span
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text-muted)',
                    border: '1px solid var(--color-border)'
                  }}
                  className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase"
                >
                  Ente: {countryNorms.authority}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  { label: 'Ley General', val: countryNorms.general },
                  { label: 'Incendio / Fuego', val: countryNorms.fire },
                  { label: 'Riesgo Eléctrico', val: countryNorms.grounding },
                  { label: 'Ergonomía', val: countryNorms.ergo },
                  { label: 'Ruido Laboral', val: countryNorms.noise },
                  { label: 'Iluminación', val: countryNorms.lighting }
                ].map((n) => (
                  <div
                    key={n.label}
                    className="p-2 rounded min-w-0"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)'
                    }}
                  >
                    <span className="block text-[10px] font-mono" style={{ color: 'var(--color-text-muted)' }}>
                      {n.label}
                    </span>
                    <span className="font-bold block truncate mt-0.5" style={{ color: 'var(--color-text)' }}>
                      {n.val}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3. PREFERENCIAS OPERATIVAS Y DE CAMPO */}
          <div
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            className="rounded-lg border p-4 sm:p-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 mb-2 border-b" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex items-center gap-2.5 text-left">
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text)'
                  }}
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                    Preferencias Operativas y Notificaciones
                  </h2>
                  <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                    Comportamiento en inspecciones de campo, avisos de vencimientos y generación de PDF.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTestNotification}
                style={{
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  borderColor: 'var(--color-border)',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '6px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="w-full sm:w-auto text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Bell className="w-3.5 h-3.5" /> Probar Alerta
              </button>
            </div>

            <div className="flex flex-col divide-y" style={{ borderColor: 'var(--color-border)' }}>
              {[
                {
                  key: 'notifications' as keyof SystemPreferences,
                  icon: <Bell className="w-4 h-4" />,
                  title: 'Alertas de Vencimientos y Agenda H&S',
                  desc: 'Notificar extintores por vencer, estudios anuales y capacitaciones programadas'
                },
                {
                  key: 'offlineSync' as keyof SystemPreferences,
                  icon: <Smartphone className="w-4 h-4" />,
                  title: 'Modo Offline en Planta',
                  desc: 'Guardar relevamientos sin señal y sincronizar automáticamente al recuperar conexión'
                },
                {
                  key: 'autoBrandingPdf' as keyof SystemPreferences,
                  icon: <FileCheck2 className="w-4 h-4" />,
                  title: 'Incluir Firma, Sello y Logo automáticamente en PDFs',
                  desc: 'Inserta tu membrete corporativo y firma profesional en todas las actas exportadas'
                },
                {
                  key: 'scannerSound' as keyof SystemPreferences,
                  icon: <Volume2 className="w-4 h-4" />,
                  title: 'Confirmación Sonora/Vibración en Escáner QR',
                  desc: 'Emitir señal al detectar etiquetas QR de activos y extintores en campo'
                },
                {
                  key: 'dataSaver' as keyof SystemPreferences,
                  icon: <Zap className="w-4 h-4" />,
                  title: 'Optimización de Fotos en Evidencias (Ahorro de Datos)',
                  desc: 'Comprimir capturas fotográficas para acelerar la subida con redes móviles 3G/4G'
                }
              ].map((item) => {
                const enabled = prefs[item.key];
                return (
                  <div
                    key={item.key}
                    className="py-3.5 flex items-center justify-between gap-3 sm:gap-4 text-left"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: 'var(--color-background)',
                          border: '1px solid var(--color-border)',
                          color: enabled ? 'var(--color-text)' : 'var(--color-text-muted)'
                        }}
                      >
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold m-0 leading-snug" style={{ color: 'var(--color-text)' }}>
                          {item.title}
                        </p>
                        <p className="text-[11px] sm:text-xs m-0 mt-0.5 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                          {item.desc}
                        </p>
                      </div>
                    </div>

                    {/* Custom Toggle Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => handleTogglePref(item.key)}
                      style={{
                        width: '46px',
                        height: '24px',
                        minHeight: '24px',
                        backgroundColor: enabled ? '#16A34A' : '#64748B',
                        padding: '2px',
                        borderRadius: '9999px',
                        border: 'none',
                        position: 'relative',
                        boxShadow: 'none',
                        marginBottom: 0
                      }}
                      className="shrink-0 cursor-pointer transition-colors flex items-center"
                    >
                      <span
                        style={{
                          width: '20px',
                          height: '20px',
                          backgroundColor: '#ffffff',
                          borderRadius: '9999px',
                          transform: enabled ? 'translateX(22px)' : 'translateX(0px)',
                          transition: 'transform 0.2s ease',
                          display: 'block'
                        }}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* COLUMNA DERECHA (5 COLUMNAS) */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* 1. SINCRONIZACIÓN EN LA NUBE & RESPALDOS */}
          <div
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            className="rounded-lg border p-4 sm:p-5 text-left"
          >
            <div className="flex items-center gap-3 pb-3.5 mb-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
              <div
                className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: currentUser ? '#16A34A' : 'var(--color-text-muted)'
                }}
              >
                <Cloud className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm sm:text-base font-bold m-0 truncate" style={{ color: 'var(--color-text)' }}>
                    {currentUser ? 'Sincronización Cloud Activa' : 'Sincronización en la Nube'}
                  </h2>
                  {currentUser && <CheckCircle className="w-4 h-4 text-[#16A34A] shrink-0" />}
                </div>
                <p className="text-xs m-0 mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
                  {currentUser
                    ? currentUser.email
                    : 'Iniciá sesión para respaldar tus datos en todos tus dispositivos'}
                </p>
              </div>
            </div>

            {currentUser ? (
              <div className="flex flex-col gap-3">
                <div
                  style={{ backgroundColor: 'var(--color-background)', borderColor: 'var(--color-border)' }}
                  className="p-3 rounded-md border text-xs leading-relaxed"
                >
                  <span style={{ color: 'var(--color-text-muted)' }}>
                    <strong style={{ color: 'var(--color-text)' }}>Respaldo continuo:</strong> Tus inspecciones, ATS, matrices de riesgo, extintores, activos QR, coordenadas y legajos se sincronizan automáticamente.
                  </span>
                  {pendingCount > 0 && (
                    <div className="mt-2 font-mono font-bold" style={{ color: '#D97706' }}>
                      {pendingCount} cambio(s) pendiente(s) de subir.
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={manualSyncing || syncing}
                  style={{
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    padding: '0.68rem 1rem',
                    borderRadius: '6px',
                    border: 'none',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="w-full font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${manualSyncing || syncing ? 'animate-spin' : ''}`} />
                  {manualSyncing || syncing ? 'Sincronizando con la nube...' : 'Sincronizar Ahora'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/login')}
                style={{
                  backgroundColor: '#F59E0B',
                  color: '#0B0D10',
                  padding: '0.68rem 1rem',
                  borderRadius: '6px',
                  border: 'none',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="w-full font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" /> Iniciar Sesión para Activar la Nube
              </button>
            )}

            {/* Preparar para Obra (Modo Offline sin señal) */}
            <div className="mt-4 pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider m-0" style={{ color: 'var(--color-text-muted)' }}>
                  Modo Obra sin Señal (Offline)
                </p>
                {offlineFieldStatus.ready && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                    style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10B981' }}
                  >
                    <CheckCircle className="w-3 h-3" />
                    {offlineFieldStatus.cachedCount}/{offlineFieldStatus.totalCount} listos
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed m-0 mb-2.5" style={{ color: 'var(--color-text-muted)' }}>
                Descargá los {offlineFieldStatus.totalCount} formularios clave de campo (ATS, Permisos, Extintores, Checklists, STOP, EPP, Charlas, Ruido, Iluminación, LOTO) para abrirlos en planta sin señal.
              </p>

              {preparingOffline && offlineProgress && (
                <div className="mb-2.5">
                  <div className="flex items-center justify-between text-[11px] font-mono mb-1" style={{ color: 'var(--color-text-muted)' }}>
                    <span className="truncate pr-2">{offlineProgress.label}</span>
                    <span className="shrink-0 font-bold" style={{ color: '#F59E0B' }}>
                      {offlineProgress.done}/{offlineProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-background)' }}>
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${Math.round((offlineProgress.done / Math.max(offlineProgress.total, 1)) * 100)}%`,
                        background: '#F59E0B'
                      }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handlePrepareOfflineField}
                disabled={preparingOffline || !isOnline}
                style={{
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  padding: '0.62rem 1rem',
                  borderRadius: '6px',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="w-full font-bold text-xs flex items-center justify-center gap-2 cursor-pointer hover:border-[#F59E0B] disabled:opacity-50"
              >
                <Download className={`w-4 h-4 text-[#F59E0B] ${preparingOffline ? 'animate-bounce' : ''}`} />
                {preparingOffline
                  ? 'Descargando módulos de obra...'
                  : offlineFieldStatus.ready
                  ? 'Actualizar módulos de obra (Offline)'
                  : 'Preparar celular para obra (Offline)'}
              </button>

              {offlineFieldStatus.updatedAt && (
                <p className="text-[10px] font-mono m-0 mt-1.5" style={{ color: 'var(--color-text-muted)' }}>
                  Última descarga offline: {new Date(offlineFieldStatus.updatedAt).toLocaleString('es-AR')}
                </p>
              )}
            </div>

            {/* Respaldo Local JSON */}
            <div className="mt-4 pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider m-0 mb-2.5" style={{ color: 'var(--color-text-muted)' }}>
                Copia de Seguridad Manual (.JSON)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    borderColor: 'var(--color-border)',
                    padding: '0.58rem 0.75rem',
                    borderRadius: '6px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Exportar (.JSON)
                </button>
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    borderColor: 'var(--color-border)',
                    padding: '0.58rem 0.75rem',
                    borderRadius: '6px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Importar (.JSON)
                </button>
                <input ref={importRef} type="file" accept=".json" hidden onChange={handleImport} />
              </div>
              <div
                style={{
                  backgroundColor: 'var(--color-background)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-text-muted)'
                }}
                className="mt-2.5 p-2.5 rounded-md border flex items-start gap-2 text-[11px]"
              >
                <TriangleAlert className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                <span>Importar un archivo JSON restaura y reemplaza las colecciones locales actuales.</span>
              </div>
            </div>
          </div>

          {/* 2. ACCESOS RÁPIDOS DE CONFIGURACIÓN PROFESIONAL */}
          <div
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            className="rounded-lg border p-4 sm:p-5 text-left"
          >
            <h2 className="text-sm sm:text-base font-bold m-0 mb-1" style={{ color: 'var(--color-text)' }}>
              Identidad Profesional y Seguridad
            </h2>
            <p className="text-xs m-0 mb-4" style={{ color: 'var(--color-text-muted)' }}>
              Configurá tus credenciales para firmas de reportes PDF, membretes y accesos de cuenta.
            </p>

            <div className="flex flex-col gap-2">
              {[
                {
                  title: 'Datos Personales y Matrícula',
                  desc: systemDiagnostics.personalData?.name
                    ? `${systemDiagnostics.personalData.name} · Mat: ${systemDiagnostics.personalData.license || 'S/N'}`
                    : 'Nombre completo, título habilitante y matrícula profesional',
                  icon: <User className="w-4 h-4" />,
                  path: '/personal-data',
                  badge: systemDiagnostics.personalData?.name ? 'Configurado' : 'Pendiente'
                },
                {
                  title: 'Firma Digital y Sello Profesional',
                  desc: 'Trazo ológrafo y sello para inserción automática en informes',
                  icon: <PenTool className="w-4 h-4" />,
                  path: '/signature-stamp',
                  badge: systemDiagnostics.hasSignature ? 'Lista' : 'Configurar'
                },
                {
                  title: 'Logo e Identidad Corporativa',
                  desc: activeCompany
                    ? `Empresa activa: ${activeCompany.name}`
                    : `${companies.length} empresas registradas · Membrete para reportes`,
                  icon: <ImageIcon className="w-4 h-4" />,
                  path: '/logo-settings',
                  badge: systemDiagnostics.hasLogo ? 'Activo' : 'Subir Logo'
                },
                {
                  title: 'Seguridad, Contraseña y 2FA',
                  desc: 'Cambio de clave por correo, biometría y protección de cuenta',
                  icon: <Shield className="w-4 h-4" />,
                  path: '/security',
                  badge: 'Protegido'
                },
                {
                  title: 'Trust Center & Privacidad',
                  desc: 'Encriptación, políticas de datos y estándares de cumplimiento',
                  icon: <Building2 className="w-4 h-4" />,
                  path: '/security-trust',
                  badge: 'ISO / SOC2'
                }
              ].map((link) => (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => navigate(link.path)}
                  style={{
                    backgroundColor: 'var(--color-background)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-text)',
                    padding: '0.7rem 0.85rem',
                    borderRadius: '6px',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    textAlign: 'left',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="w-full flex items-center justify-between gap-2.5 cursor-pointer hover:border-[#F59E0B] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)'
                      }}
                    >
                      {link.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold" style={{ color: 'var(--color-text)' }}>
                          {link.title}
                        </span>
                        <span
                          style={{
                            backgroundColor: 'var(--color-surface)',
                            color: 'var(--color-text-muted)',
                            border: '1px solid var(--color-border)'
                          }}
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold"
                        >
                          {link.badge}
                        </span>
                      </div>
                      <p className="text-[11px] m-0 mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }}>
                        {link.desc}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--color-text-muted)' }} />
                </button>
              ))}
            </div>
          </div>

          {/* 3. DIAGNÓSTICO DE ALMACENAMIENTO Y MANTENIMIENTO */}
          <div
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            className="rounded-lg border p-4 sm:p-5 text-left"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
                Uso de Almacenamiento Local
              </span>
              <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--color-text)' }}>
                {systemDiagnostics.kbUsed} KB / 5,120 KB ({systemDiagnostics.quotaPercent}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full overflow-hidden mb-3" style={{ backgroundColor: 'var(--color-background)' }}>
              <div
                style={{
                  width: `${Math.max(4, systemDiagnostics.quotaPercent)}%`,
                  backgroundColor:
                    systemDiagnostics.quotaPercent > 85
                      ? '#dc2626'
                      : systemDiagnostics.quotaPercent > 65
                      ? '#F59E0B'
                      : '#16A34A'
                }}
                className="h-full rounded-full transition-all"
              />
            </div>

            {systemDiagnostics.topStorageItems.length > 0 && (
              <div
                className="rounded-md p-2.5 mb-3.5 space-y-1.5"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase" style={{ color: 'var(--color-text-muted)' }}>
                  <span>Mayor consumo local</span>
                  <span>Tamaño</span>
                </div>
                {systemDiagnostics.topStorageItems.map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-medium" style={{ color: 'var(--color-text)' }} title={item.key}>
                      {item.label}
                    </span>
                    <span className="font-mono font-bold shrink-0" style={{ color: item.kb > 800 ? '#DC2626' : 'var(--color-text-muted)' }}>
                      {item.kb} KB
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleOptimizeStorage}
              disabled={optimizingStorage}
              style={{
                backgroundColor: systemDiagnostics.quotaPercent > 70 ? '#F59E0B' : 'var(--color-background)',
                color: systemDiagnostics.quotaPercent > 70 ? '#0B0D10' : 'var(--color-text)',
                borderColor: systemDiagnostics.quotaPercent > 70 ? '#D97706' : 'var(--color-border)',
                padding: '0.55rem 0.85rem',
                borderRadius: '6px',
                borderWidth: '1px',
                borderStyle: 'solid',
                boxShadow: 'none',
                marginBottom: '0.5rem'
              }}
              className="w-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              {optimizingStorage ? 'Optimizando fotos y caché...' : 'Optimizar Memoria Local (Sin borrar datos)'}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3.5">
              <button
                type="button"
                onClick={handleRepairAppCache}
                disabled={repairingCache}
                style={{
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  borderColor: 'var(--color-border)',
                  padding: '0.52rem 0.75rem',
                  borderRadius: '6px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                {repairingCache ? 'Limpiando caché...' : 'Actualizar Caché App'}
              </button>

              <button
                type="button"
                onClick={handleResetPreferences}
                style={{
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text-muted)',
                  borderColor: 'var(--color-border)',
                  padding: '0.52rem 0.75rem',
                  borderRadius: '6px',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restaurar Ajustes
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-mono" style={{ color: 'var(--color-text-muted)' }}>
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Asistente HYS · Suite v2.4</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
